import fs from "fs";
import path from "path";
import { parse } from "csv-parse/sync";
import { type PricingException } from "./engine/guardrails";
import { runTriageAgent } from "./engine/triage_agent";
import { RvfWitnessLogger } from "./audit/rvf_logger";

// =============================================================================
// 1. DATA LOADER (Helios / Snowflake Feed Simulation)
// Reads the 50-SKU golden dataset from data/synthetic_cpps_exceptions.csv
// =============================================================================

const dataDir = path.join(process.cwd(), "data");
const exceptionsPath = path.join(dataDir, "synthetic_cpps_exceptions.csv");
const witnessLogPath = process.env.RVF_LOG_PATH
  ? path.resolve(process.env.RVF_LOG_PATH)
  : path.join(dataDir, "rvf_witness_chain.jsonl");

function loadExceptions(csvPath = exceptionsPath): PricingException[] {
  const raw = fs.readFileSync(csvPath, "utf8");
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

// =============================================================================
// 2. END-TO-END PIPELINE (Layers 1 -> 2 -> 3)
// Layer 1 (Delegation)   -> Deterministic math & hard circuit-breakers
// Layer 2 (Description)  -> Policy-grounded rationale synthesis + Zod contract
// Layer 3 (Diligence)    -> SHA-256 hash-chained RVF witness log
// =============================================================================

async function main() {
  if (!fs.existsSync(exceptionsPath)) {
    console.error(`Missing dataset: ${exceptionsPath}`);
    process.exit(1);
  }

  // Start from a clean chain for deterministic PoC runs
  if (fs.existsSync(witnessLogPath)) {
    fs.unlinkSync(witnessLogPath);
  }

  const exceptions = loadExceptions();
  const logger = new RvfWitnessLogger(witnessLogPath);

  const counts = {
    AUTO_APPROVE: 0,
    HOLD_SUPPLIER_REVIEW: 0,
    ESCALATE_ANALYST: 0,
  };
  let marginAtRisk = 0;

  for (const sku of exceptions) {
    // Runs Layer 1 guardrails -> Layer 2 grounded rationale -> Zod parse
    const decision = await runTriageAgent(sku);

    // Tallies KPI strip
    counts[decision.routing as keyof typeof counts] =
      (counts[decision.routing as keyof typeof counts] ?? 0) + 1;

    if (decision.routing !== "AUTO_APPROVE") {
      marginAtRisk += Math.max(0, sku.proposed_list_price - sku.unit_cost);
    }

    // Seals decision in Layer 3 tamper-evident chain
    logger.append({
      input_snapshot: sku,
      decision,
    });
  }

  const chainValid = logger.verifyChain();
  const total = exceptions.length;
  const autoClearPct = total > 0 ? ((counts.AUTO_APPROVE / total) * 100).toFixed(1) : "0.0";

  console.log("\n=== CPPS Pricing Exception Triage Summary ===");
  console.log(`Total SKUs Processed   : ${total}`);
  console.log(`AUTO_APPROVE           : ${counts.AUTO_APPROVE} (${autoClearPct}%)`);
  console.log(`HOLD_SUPPLIER_REVIEW   : ${counts.HOLD_SUPPLIER_REVIEW}`);
  console.log(`ESCALATE_ANALYST       : ${counts.ESCALATE_ANALYST}`);
  console.log(`Margin at Risk (Gross) : $${marginAtRisk.toFixed(2)}`);
  console.log(`RVF Witness Chain      : ${witnessLogPath}`);
  console.log(`Chain Integrity Check  : ${chainValid ? "VERIFIED (100%)" : "FAILED"}`);
  console.log("=============================================\n");

  if (!chainValid) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Pipeline failed:", err);
  process.exit(1);
});