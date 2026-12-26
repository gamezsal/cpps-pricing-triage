# PRD: CPPS AI Pricing Exception & Margin-Guardrail Triage Agent

| Field | Detail |
| :--- | :--- |
| **Product / Initiative** | Caterpillar Parts Pricing System (CPPS) — AI-Enabled Exception Triage PoC |
| **Target Launch Context** | Program 668 / CPPS Go-Live (February 15, 2027) |
| **Owner** | Lead Product Owner (PoC Author: Sal Gamez) |
| **Status** | Draft — Pre-Development Design Lock |
| **Framework** | 4D AI Fluency Framework (Delegation, Description, Discernment, Diligence) |

---

## 1. Executive Summary & Problem Statement

Global Parts Pricing (GPP) manages high-volume service-part pricing workflows across regions, dealer tiers, and business units. Ahead of and following the **February 15, 2027 CPPS launch**, pricing analysts face recurring operational bottlenecks when incoming cost, dealer tier, or competitor benchmark feeds trigger pricing exceptions:

- **Manual Exception Bottlenecks:** Routine, low-risk cost variances sit in the same manual review queue as high-risk supplier cost spikes, delaying time-to-price on new service parts.
- **Global Consistency & Margin Leakage:** Inconsistent application of discount authority and margin floors across regions risks unflagged margin erosion.
- **AI Trust & Governance Gap:** Industrial B2B pricing cannot rely on black-box LLM recommendations. Every automated action must preserve **deterministic math**, cite **explicit GPP policy rules**, and maintain an **immutable audit trail**.

**PoC Objective:** Deliver a lightweight, human-in-the-loop exception triage workflow that turns raw simulated **Helios / Snowflake → CPPS** pricing feeds into prioritized, policy-grounded, auditable triage decisions—without allowing an LLM to calculate prices or bypass margin floors.

---

## 2. Target Users & Personas

| Persona | Primary Goal | Key Interactions |
| :--- | :--- | :--- |
| **Pricing Analyst (Primary)** | Clear the daily exception queue accurately without wasting time on low-risk noise. | Filters queue, inspects deterministic margin math & cited policies in the detail drawer, clicks Approve / Override / Hold. |
| **GPP Manager / Lead PO (Executive)** | Track **Greenbook KPIs**, margin exposure, and AI adoption readiness for Program 668. | Monitors top KPI strip (Auto-Cleared %, Margin at Risk $, Avg. Triage Time) and audits override reason trends. |

---

## 3. Product Design via the 4D Framework

### 3.1 Delegation (Deterministic Code vs. AI Agent vs. Human Authority)

| Layer | Owns | Explicitly Forbidden From |
| :--- | :--- | :--- |
| **Deterministic Code** | Net margin math `(list - cost) / list`, cost-delta thresholds, regional floor enforcement, hard circuit-breakers (`>15%` cost spike = mandatory hold). | Generating natural-language explanations or resolving ambiguous policy conflicts. |
| **AI Triage Agent** | Classifying exception archetypes, retrieving matching **GPP Guardrail Policies** via RAG, drafting a 2-sentence executive rationale, and recommending a routing queue. | Performing arithmetic, modifying unit cost/list price, or auto-approving any exception breaching a hard floor. |
| **Human Analyst / Manager** | Approving exceptions near/below margin floors, overriding policy conflicts, signing off on supplier disputes, and capturing override reason codes. | Silently bypassing the audit log without a structured reason code. |

### 3.2 Description (Inputs, Grounding & Output Contracts)

- **Input Payload (`PricingException`):**
  - `sku_id` (str), `part_category` (str), `region` (`NA` | `EMEA` | `APAC`), `unit_cost` (float), `proposed_list_price` (float), `target_margin_pct` (float), `cost_delta_pct` (float), `competitor_index_gap` (float), `dealer_tier` (`Tier 1` | `Tier 2` | `Tier 3`), `exception_trigger` (str).
- **Policy Grounding (RAG Corpus Only):** Agent may cite *only* the retrieved **GPP Guardrail Policies** (`GPP-POL-01` through `GPP-POL-05`). No open-web guessing or ungrounded pricing advice.
- **Output Contract (`TriageDecision` — strict Pydantic schema):**
  - `sku_id` (str)
  - `routing`: `AUTO_APPROVE` | `ESCALATE_ANALYST` | `HOLD_SUPPLIER_REVIEW`
  - `risk_level`: `LOW` | `MEDIUM` | `HIGH`
  - `calculated_margin_pct` (float — injected deterministically before LLM call)
  - `policy_refs` (List[str])
  - `rationale` (str — max 2 sentences, executive-ready)
  - `recommended_action` (str)
  - `requires_human_signoff` (bool)

### 3.3 Discernment (Trust, Explainability & Edge-Case Handling)

- **Verify in 10 Seconds:** Every queue row opens a right-side drawer displaying the **deterministic math**, **exact policy ID cited**, and **AI rationale** side by side.
- **Low-Confidence Routing:** Brand-new service parts with missing competitor index data or conflicting regional rebate rules automatically route to `ESCALATE_ANALYST` (`requires_human_signoff = true`) rather than hallucinating a proxy price.
- **Structured Override Loop:** Any human override requires a reason code (`COMPETITIVE_MATCH`, `STRATEGIC_DEAL`, `BAD_COST_FEED`, `POLICY_EXCEPTION_APPROVED`) to continuously inform backlog tuning.

### 3.4 Diligence (Governance, Auditability & Greenbook KPIs)

- **Immutable Witness Log:** Every processed SKU writes a complete record:
  `Input Snapshot -> Deterministic Math -> Policy Rules Cited -> AI Rationale -> Human Decision + Reason Code + Timestamp`.
- **Target PoC Success Metrics:**
  - **Margin-Floor Violation Rate:** `0%` (100% deterministic guardrail enforcement).
  - **Low-Risk Auto-Clearance Rate:** `35%–45%` of routine noise rows.
  - **Avg. Triage Time:** Simulated reduction from `~12 min` manual to `< 1 min` AI-assisted.

---

## 4. GPP Guardrail Policies (PoC Policy Corpus)

| Policy ID | Title | Trigger Condition | Required Routing |
| :--- | :--- | :--- | :--- |
| **GPP-POL-01** | Routine Variance Auto-Clearance | `cost_delta_pct <= 3%` AND `calculated_margin_pct >= target_margin_pct - 0.5%` | `AUTO_APPROVE` |
| **GPP-POL-02** | Supplier Cost Spike Hold | `cost_delta_pct > 15%` | `HOLD_SUPPLIER_REVIEW` (hard gate) |
| **GPP-POL-03** | Regional Margin Floor Protection | `calculated_margin_pct < target_margin_pct - 1.0%` | `ESCALATE_ANALYST` (hard gate) |
| **GPP-POL-04** | Missing Competitor Benchmark | `competitor_index_gap` is null / missing | `ESCALATE_ANALYST` |
| **GPP-POL-05** | Dealer Tier Rebate Conflict | `dealer_tier == "Tier 1"` AND net margin breach triggered by rebate | `ESCALATE_ANALYST` |

---

## 5. Single-Screen UI Information Architecture

1. **Top KPI Strip:** `Total Exceptions` | `Auto-Cleared %` | `Margin at Risk ($)` | `Avg. Triage Time`
2. **Filterable Queue Table:** `SKU` | `Category` | `Region` | `Trigger` | `Risk Badge` | `Routing` | `Status`
3. **Right-Side Detail Drawer (on row click):**
   - Deterministic Margin Breakdown
   - Cited GPP Policy Card
   - AI 2-Sentence Rationale
   - Action Bar: `Approve` | `Hold for Supplier` | `Override` (requires reason code)
   - Audit Trail Tab (immutable decision history)

---

## 6. Reference Architecture Options (Pre-Code Decision)

| Layer | Option A: Google Stack | Option B: Ruvnet (RuvStack) |
| :--- | :--- | :--- |
| **Orchestration** | Google ADK (sequential triage + policy check) | Ruflo (multi-agent coordination) |
| **Model** | `gemini-2.5-flash` (structured JSON) | Local SLM or `gemini-2.5-flash` adapter |
| **Policy / Memory** | FastAPI rules + SQLite policy lookup | RuVector (RAG) + AgentDB |
| **Audit Trail** | Structured JSONL decision log | `@ruvector/rvf` witness chain + `@cognitum/ruos` policy gate |
