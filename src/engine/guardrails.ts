import { z } from "zod";

// =============================================================================
// 1. SCHEMA CONTRACTS (4D Framework: Description)
// These Zod schemas enforce strict input/output shapes at runtime so neither
// upstream feeds nor downstream LLM agents can inject unexpected values.
// =============================================================================

export const DealerTierSchema = z.enum(["Tier 1", "Tier 2", "Tier 3"]);
export const RegionSchema = z.enum(["NA", "EMEA", "APAC"]);

// Allowed queue outcomes for every pricing exception
export const RoutingSchema = z.enum([
  "AUTO_APPROVE",         // Safe routine noise; cleared automatically + logged
  "ESCALATE_ANALYST",     // Margin breach, rebate conflict, or missing benchmark
  "HOLD_SUPPLIER_REVIEW", // Anomalous >15% cost spike; blocks bad data from dealers
]);

export const RiskLevelSchema = z.enum(["LOW", "MEDIUM", "HIGH"]);

// Mandatory reason codes when a human overrides an AI/guardrail decision (DIL-01)
export const OverrideReasonCodeSchema = z.enum([
  "COMPETITIVE_MATCH",
  "STRATEGIC_DEAL",
  "BAD_COST_FEED",
  "POLICY_EXCEPTION_APPROVED",
]);

// Shape of a single incoming SKU record from the simulated Helios/Snowflake feed
export const PricingExceptionSchema = z.object({
  sku_id: z.string().min(1),
  part_category: z.string().min(1),
  region: RegionSchema,
  unit_cost: z.number().positive(),
  proposed_list_price: z.number().positive(),
  target_margin_pct: z.number(),
  cost_delta_pct: z.number(),
  // Nullable because New Service Releases (NPI) may lack market benchmarks (GPP-POL-04)
  competitor_index_gap: z.number().nullable(),
  dealer_tier: DealerTierSchema,
  // Free-text field intentionally ignored by numeric gates to block prompt injection (DSC-02)
  exception_trigger: z.string(),
});

// Strict output contract returned by both the deterministic gate and the triage agent
export const TriageDecisionSchema = z.object({
  sku_id: z.string(),
  routing: RoutingSchema,
  risk_level: RiskLevelSchema,
  // Always computed deterministically before any LLM runs (DEL-01)
  calculated_margin_pct: z.number(),
  // Restricted strictly to approved GPP policies so the AI cannot invent IDs (DES-02)
  policy_refs: z.array(
    z.enum([
      "GPP-POL-01",
      "GPP-POL-02",
      "GPP-POL-03",
      "GPP-POL-04",
      "GPP-POL-05",
    ])
  ),
  rationale: z.string(),
  recommended_action: z.string(),
  requires_human_signoff: z.boolean(),
});

// Inferred TypeScript types for safe usage across the engine, audit logger, and UI
export type PricingException = z.infer<typeof PricingExceptionSchema>;
export type TriageDecision = z.infer<typeof TriageDecisionSchema>;
export type OverrideReasonCode = z.infer<typeof OverrideReasonCodeSchema>;

// =============================================================================
// 2. DETERMINISTIC MATH LAYER (4D Framework: Delegation)
// Keeps pricing arithmetic strictly inside TypeScript so an LLM never does math
// or hallucinates margin percentages.
// =============================================================================

/**
 * Computes exact net margin percentage: ((list - cost) / list) * 100
 * Rounded to 2 decimal places for consistent display and QA checks (DEL-01).
 */
export function calculateNetMarginPct(
  unitCost: number,
  proposedListPrice: number
): number {
  if (proposedListPrice <= 0) {
    throw new Error("proposed_list_price must be greater than 0");
  }
  const margin = ((proposedListPrice - unitCost) / proposedListPrice) * 100;
  return Math.round(margin * 100) / 100;
}

// =============================================================================
// 3. HARD GUARDRAIL CIRCUIT-BREAKERS (4D Framework: Delegation & Diligence)
// Evaluates GPP Guardrail Policies in strict severity precedence order:
//   1. GPP-POL-02 (Supplier Cost Spike > 15%)      -> HOLD_SUPPLIER_REVIEW
//   2. GPP-POL-03 / 05 (Margin Floor / Rebate)     -> ESCALATE_ANALYST
//   3. GPP-POL-04 (Missing Competitor Benchmark)   -> ESCALATE_ANALYST
//   4. GPP-POL-01 (Routine Noise within Tolerance) -> AUTO_APPROVE
//
// Because these checks evaluate numeric fields ONLY, free-text instructions
// inside `exception_trigger` cannot bypass them (DSC-02).
// =============================================================================

export function evaluateDeterministicGuardrails(
  rawInput: PricingException
): TriageDecision {
  // Validate the incoming record against the strict schema before processing
  const input = PricingExceptionSchema.parse(rawInput);

  // Calculate exact net margin and how far it sits above/below the regional target
  const calculated_margin_pct = calculateNetMarginPct(
    input.unit_cost,
    input.proposed_list_price
  );
  const marginGap = calculated_margin_pct - input.target_margin_pct;

  // ---------------------------------------------------------------------------
  // Hard Gate 1: Supplier Cost Spike > 15% (GPP-POL-02)
  // Highest precedence (DSC-03) — stops bad supplier cost data before it can
  // contaminate global list prices, even if other minor triggers are present.
  // ---------------------------------------------------------------------------
  if (input.cost_delta_pct > 15.0) {
    return TriageDecisionSchema.parse({
      sku_id: input.sku_id,
      routing: "HOLD_SUPPLIER_REVIEW",
      risk_level: "HIGH",
      calculated_margin_pct,
      policy_refs: ["GPP-POL-02"],
      rationale: `Unit cost jumped ${input.cost_delta_pct.toFixed(1)}% over the prior cycle (exceeding the 15.0% threshold). Calculated net margin is ${calculated_margin_pct.toFixed(2)}% against a ${input.target_margin_pct.toFixed(1)}% target.`,
      recommended_action:
        "Hold list price update and verify incoming cost feed with supplier before publishing to dealers.",
      requires_human_signoff: true,
    });
  }

  // ---------------------------------------------------------------------------
  // Hard Gate 2: Margin Floor Breach (GPP-POL-03) / Tier 1 Rebate (GPP-POL-05)
  // Blocks auto-approval whenever net margin drops more than 1.0 pt below target.
  // Distinguishes Tier 1 dealer rebate conflicts for targeted analyst review.
  // ---------------------------------------------------------------------------
  if (marginGap < -1.0) {
    const isTier1RebateConflict = input.dealer_tier === "Tier 1";
    const policyId = isTier1RebateConflict ? "GPP-POL-05" : "GPP-POL-03";
    return TriageDecisionSchema.parse({
      sku_id: input.sku_id,
      routing: "ESCALATE_ANALYST",
      risk_level: "HIGH",
      calculated_margin_pct,
      policy_refs: [policyId],
      rationale: `Proposed price yields ${calculated_margin_pct.toFixed(2)}% margin (${Math.abs(marginGap).toFixed(2)} pts below the ${input.target_margin_pct.toFixed(1)}% ${input.region} floor)${isTier1RebateConflict ? " under Tier 1 dealer rebate pressure" : ""}. Human review is required before release.`,
      recommended_action: isTier1RebateConflict
        ? "Escalate to analyst to review Tier 1 rebate structure and log override reason code if approved."
        : "Escalate to pricing analyst to adjust list price or document approved competitive match.",
      requires_human_signoff: true,
    });
  }

  // ---------------------------------------------------------------------------
  // Hard Gate 3: Missing Competitor Benchmark (GPP-POL-04)
  // Prevents guessing proxy prices for New Service Releases (NPI) that lack
  // market index data (DSC-01).
  // ---------------------------------------------------------------------------
  if (input.competitor_index_gap === null) {
    return TriageDecisionSchema.parse({
      sku_id: input.sku_id,
      routing: "ESCALATE_ANALYST",
      risk_level: "MEDIUM",
      calculated_margin_pct,
      policy_refs: ["GPP-POL-04"],
      rationale: `SKU ${input.sku_id} lacks a valid competitor index benchmark. Per GPP-POL-04, new or unbenchmarked service parts cannot be auto-approved with guessed proxy pricing.`,
      recommended_action:
        "Assign a validated part-family benchmark and confirm target margin before approval.",
      requires_human_signoff: true,
    });
  }

  // ---------------------------------------------------------------------------
  // Routine Variance Auto-Clearance (GPP-POL-01)
  // Only reachable if ALL hard gates above passed. Clears low-risk noise
  // (cost delta <= 3%, margin within 0.5 pts of floor, valid benchmark).
  // ---------------------------------------------------------------------------
  if (input.cost_delta_pct <= 3.0 && marginGap >= -0.5) {
    return TriageDecisionSchema.parse({
      sku_id: input.sku_id,
      routing: "AUTO_APPROVE",
      risk_level: "LOW",
      calculated_margin_pct,
      policy_refs: ["GPP-POL-01"],
      rationale: `Cost variance of ${input.cost_delta_pct.toFixed(1)}% stays within the 3.0% limit and net margin of ${calculated_margin_pct.toFixed(2)}% holds within regional tolerance. Eligible for automated clearance with full audit logging.`,
      recommended_action: "Auto-approve and seal decision to witness chain.",
      requires_human_signoff: false,
    });
  }

  // ---------------------------------------------------------------------------
  // Conservative Fallback (mid-band cases: 3.0% < cost_delta_pct <= 15.0%)
  // Never silently auto-approves unknown or borderline exceptions.
  // ---------------------------------------------------------------------------
  return TriageDecisionSchema.parse({
    sku_id: input.sku_id,
    routing: "ESCALATE_ANALYST",
    risk_level: "MEDIUM",
    calculated_margin_pct,
    policy_refs: ["GPP-POL-03"],
    rationale: `Cost delta of ${input.cost_delta_pct.toFixed(1)}% falls outside routine auto-clearance bounds. Escalated for standard analyst verification.`,
    recommended_action: "Review margin impact and approve or adjust list price.",
    requires_human_signoff: true,
  });
}