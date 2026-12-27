import http from "http";
import fs from "fs";
import path from "path";
import { parse } from "csv-parse/sync";
import { type PricingException, type TriageDecision } from "./engine/guardrails";
import { runTriageAgent } from "./engine/triage_agent";
import { RvfWitnessLogger } from "./audit/rvf_logger";

const PORT = Number(process.env.PORT ?? 3000);
const dataDir = path.join(process.cwd(), "data");
const publicDir = path.join(process.cwd(), "public");
const exceptionsPath = path.join(dataDir, "synthetic_cpps_exceptions.csv");
const witnessLogPath = process.env.RVF_LOG_PATH
  ? path.resolve(process.env.RVF_LOG_PATH)
  : path.join(dataDir, "rvf_witness_chain.jsonl");

interface QueueItem {
  input: PricingException;
  decision: TriageDecision;
  status: string;
  human_action?: string;
  reason_code?: string;
  reviewer_id?: string;
  updated_at?: string;
}

function loadExceptions(): PricingException[] {
  const raw = fs.readFileSync(exceptionsPath, "utf8");
  const rows = parse(raw, { columns: true, skip_empty_lines: true });
  return rows.map((row: Record<string, string>) => ({
    sku_id: row.sku_id,
    part_category: row.part_category,
    region: row.region as PricingException["region"],
    unit_cost: Number(row.unit_cost),
    proposed_list_price: Number(row.proposed_list_price),
    target_margin_pct: Number(row.target_margin_pct),
    cost_delta_pct: Number(row.cost_delta_pct),
    competitor_index_gap:
      row.competitor_index_gap === "" || row.competitor_index_gap === "null"
        ? null
        : Number(row.competitor_index_gap),
    dealer_tier: row.dealer_tier as PricingException["dealer_tier"],
    exception_trigger: row.exception_trigger ?? "",
  }));
}

async function buildInitialQueue(): Promise<{ queue: QueueItem[]; logger: RvfWitnessLogger }> {
  const logger = new RvfWitnessLogger(witnessLogPath);
  const exceptions = loadExceptions();
  const existingEntries = logger.getEntries();

  // Map latest human action per SKU from existing witness log if present
  const latestBySku = new Map<string, any>();
  for (const entry of existingEntries) {
    const skuId = entry?.input_snapshot?.sku_id ?? entry?.decision?.sku_id;
    if (skuId) latestBySku.set(skuId, entry);
  }

  const queue: QueueItem[] = [];
  for (const sku of exceptions) {
    const decision = await runTriageAgent(sku);
    const logged = latestBySku.get(sku.sku_id);

    if (!logged && existingEntries.length === 0) {
      logger.append({ input_snapshot: sku, decision });
    }

    const humanAction = logged?.human_action;
    queue.push({
      input: sku,
      decision,
      status: humanAction
        ? humanAction
        : decision.routing === "AUTO_APPROVE"
        ? "AUTO_CLEARED"
        : "PENDING_REVIEW",
      human_action: humanAction,
      reason_code: logged?.reason_code,
      reviewer_id: logged?.reviewer_id,
      updated_at: logged?.timestamp,
    });
  }

  return { queue, logger };
}

function readJsonBody(req: http.IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(payload));
}

async function start() {
  if (!fs.existsSync(exceptionsPath)) {
    console.error(`Missing dataset: ${exceptionsPath}`);
    process.exit(1);
  }

  const { queue, logger } = await buildInitialQueue();

  const server = http.createServer(async (req, res) => {
    const url = req.url ?? "/";

    // GET / -> serve public/index.html
    if (req.method === "GET" && (url === "/" || url === "/index.html")) {
      const htmlPath = path.join(publicDir, "index.html");
      if (!fs.existsSync(htmlPath)) {
        res.writeHead(404);
        return res.end("Missing public/index.html");
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(fs.readFileSync(htmlPath, "utf8"));
    }

    // GET /api/queue -> KPIs + full queue + witness verification
    if (req.method === "GET" && url === "/api/queue") {
      const total = queue.length;
      const autoApproved = queue.filter((q) => q.decision.routing === "AUTO_APPROVE").length;
      const holds = queue.filter((q) => q.decision.routing === "HOLD_SUPPLIER_REVIEW").length;
      const escalations = queue.filter((q) => q.decision.routing === "ESCALATE_ANALYST").length;
      const marginAtRisk = queue
        .filter((q) => q.decision.routing !== "AUTO_APPROVE" && q.status === "PENDING_REVIEW")
        .reduce((sum, q) => sum + Math.max(0, q.input.proposed_list_price - q.input.unit_cost), 0);

      return sendJson(res, 200, {
        kpis: {
          total,
          auto_approved: autoApproved,
          auto_cleared_pct: total > 0 ? ((autoApproved / total) * 100).toFixed(1) : "0.0",
          holds,
          escalations,
          margin_at_risk: marginAtRisk.toFixed(2),
          chain_verified: logger.verifyChain(),
          audit_entries: logger.getEntries().length,
        },
        items: queue,
      });
    }

    // POST /api/decision -> append human sign-off / override to RVF witness chain
    if (req.method === "POST" && url === "/api/decision") {
      let parsedBody: any = {};
      try {
        parsedBody = await readJsonBody(req);
        const { sku_id, human_action, reason_code, reviewer_id } = parsedBody;
        const item = queue.find((q) => q.input.sku_id === sku_id);
        if (!item) return sendJson(res, 404, { error: "SKU not found" });

        const entry = logger.append({
          input_snapshot: item.input,
          decision: item.decision,
          human_action,
          reason_code: reason_code || undefined,
          reviewer_id: reviewer_id || "analyst@enterprise.local",
        });

        item.status = human_action;
        item.human_action = human_action;
        item.reason_code = reason_code || undefined;
        item.reviewer_id = reviewer_id || "analyst@enterprise.local";
        item.updated_at = (entry as any)?.timestamp ?? new Date().toISOString();

        return sendJson(res, 200, {
          ok: true,
          item,
          chain_verified: logger.verifyChain(),
          audit_entries: logger.getEntries().length,
        });
      } catch (err: any) {
        const msg =
          parsedBody?.human_action === "OVERRIDE" && !parsedBody?.reason_code
            ? "Reason code required: please select a valid reason code before submitting an OVERRIDE."
            : "Invalid decision payload. Please check your selection.";
        return sendJson(res, 400, { error: msg });
      }
    }

    res.writeHead(404);
    res.end("Not found");
  });

  server.listen(PORT, () => {
    console.log(`\nPricing Exception Queue UI running at http://localhost:${PORT}`);
    console.log(`Witness Chain: ${witnessLogPath}\n`);
  });
}

start().catch((err) => {
  console.error("Server failed to start:", err);
  process.exit(1);
});