import fs from "fs";
import path from "path";
import {
  calculateNetMarginPct,
  evaluateDeterministicGuardrails,
  TriageDecisionSchema,
  type PricingException,
  type TriageDecision,
} from "./guardrails";

// =============================================================================
// 1. POLICY CORPUS LOADER (4D Framework: Discernment)
// Loads GPP-POL-01 through GPP-POL-05 from data/gpp_policies.json so every
// agent rationale is grounded strictly in approved Caterpillar policy language.
// (Drop-in seam for RuVector hybrid search as the policy corpus grows.)
// =============================================================================

export interface GppPolicyRecord {
  policy_id: string;
  title: string;
  rule_summary: string;
  required_action?: string;
}

const DEFAULT_POLICY_PATH = path.join(process.cwd(), "data", "gpp_policies.json");

export function loadPolicyCorpus(policyPath = DEFAULT_POLICY_PATH): Map<string, GppPolicyRecord> {
  const map = new Map<string, GppPolicyRecord>();
  if (!fs.existsSync(policyPath)) {
    return map;
  }

  const raw = JSON.parse(fs.readFileSync(policyPath, "utf8"));
  const records: GppPolicyRecord[] = Array.isArray(raw) ? raw : raw.policies ?? [];

  for (const record of records) {
    if (record.policy_id) {
      map.set(record.policy_id, record);
    }
  }
  return map;
}

// =============================================================================
// 2. POLICY-GROUNDED RATIONALE SYNTHESIS (4D Framework: Description)
// Generates a concise 2-sentence executive rationale using ONLY verified
// Layer 1 numbers and retrieved policy text—never letting an LLM override
// routing, invent a policy ID, or recalculate margin math.
// =============================================================================

function buildGroundedRationale(
  input: PricingException,
  baseDecision: TriageDecision,
  matchedPolicies: GppPolicyRecord[]
): string {
  const primaryPolicy = matchedPolicies[0];
  const policyLabel = primaryPolicy
    ? `${primaryPolicy.policy_id} (${primaryPolicy.title})`
    : baseDecision.policy_refs.join(", ");

  const benchmarkClause =
    input.competitor_index_gap === null
      ? "competitor benchmark data is missing"
      : `competitor index gap is ${input.competitor_index_gap.toFixed(1)}%`;

  const marginPct = calculateNetMarginPct(input.unit_cost, input.proposed_list_price);

  // Sentence 1: Cite exact deterministic numbers & policy trigger
  const sentence1 =
    `SKU ${input.sku_id} (${input.part_category}, ${input.region}, ${input.dealer_tier}) ` +
    `triggered ${policyLabel} with a ${marginPct.toFixed(2)}% net margin ` +
    `(target ${input.target_margin_pct.toFixed(2)}%), ${input.cost_delta_pct.toFixed(1)}% cost delta, and ${benchmarkClause}.`;

  // Sentence 2: State exact locked routing & next step
  const sentence2 =
    baseDecision.routing === "AUTO_APPROVE"
      ? `Routine variance falls inside approved guardrails; routed to AUTO_APPROVE and logged to the RVF witness chain without manual touch.`
      : `Hard guardrail enforced: routed to ${baseDecision.routing} (${baseDecision.risk_level} risk) requiring human sign-off before publishing to CPPS.`;

  return `${sentence1} ${sentence2}`;
}

// =============================================================================
// 3. LAYER 2 ORCHESTRATOR (4D Framework: Delegation + Description + Discernment)
// Pipeline:
//   Input SKU -> Layer 1 Guardrail Gate -> Policy Retrieval -> Rationale Synthesis
//   -> Strict Zod Output Contract (`TriageDecisionSchema.parse`)
// =============================================================================

export interface TriageAgentOptions {
  policyPath?: string;
  useLlm?: boolean; // Kept false by default for deterministic CI/Vitest runs
}

export async function runTriageAgent(
  input: PricingException,
  options: TriageAgentOptions = {}
): Promise<TriageDecision> {
  // Step 1 (Delegation): Lock routing, risk_level, margin math & policy_refs
  const lockedDecision = evaluateDeterministicGuardrails(input);

  // Step 2 (Discernment): Retrieve authoritative policy records for grounding
  const corpus = loadPolicyCorpus(options.policyPath);
  const matchedPolicies = lockedDecision.policy_refs
    .map((id) => corpus.get(id))
    .filter((p): p is GppPolicyRecord => Boolean(p));

  // Step 3 (Description): Synthesize grounded 2-sentence rationale
  const rationale = buildGroundedRationale(input, lockedDecision, matchedPolicies);

  // Optional future hook: if options.useLlm && process.env.GEMINI_API_KEY,
  // rephrase `rationale` only—never allow the LLM to mutate lockedDecision fields.

  // Step 4 (Description Contract): Validate final output against strict Zod schema
  return TriageDecisionSchema.parse({
    ...lockedDecision,
    rationale,
  });
}