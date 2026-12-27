# PPS AI Pricing Exception & Margin-Guardrail Triage Agent

A governance-first proof-of-concept (PoC) demonstrating how Parts Pricing System (PPS)launch—can evolve from a flat manual exception queue into an **auditable, AI-assisted pricing triage workflow**.

Built on **TypeScript**, **Zod**, **RuvStack** (`ruvector`, `@ruvector/rvf`), and the **4D AI Fluency Framework** (*Delegation, Description, Discernment, Diligence*).

---

## The 4D AI Fluency Framework in Practice

Rather than treating AI as a black box, every file in this PoC maps directly to one of the four pillars of the **4D Framework** and is verified by **`tests/prdqa.test.ts`** (`8/8` passing):

| 4D Pillar | Architectural Role | Implementation | Verified By |
| :--- | :--- | :--- | :--- |
| **Delegation** | Separates deterministic math & hard policy circuit-breakers from probabilistic AI | `src/engine/guardrails.ts` (`calculateNetMarginPct`, `GPP-POL-01`–`05` precedence) | `DEL-01`, `DEL-02`, `DEL-03` |
| **Description** | Enforces strict input/output contracts so no LLM can invent fields or policy IDs | Zod schemas (`PricingExceptionSchema`, `TriageDecisionSchema`) + 50-SKU golden dataset | `DES-01` |
| **Discernment** | Defends against prompt injection and escalates missing-benchmark edge cases | Numeric-only rule gating + `null` competitor index check (`GPP-POL-04`) | `DSC-01`, `DSC-02` |
| **Diligence** | Seals every decision in a tamper-evident audit trail with mandatory override reasons | `src/audit/rvf_logger.ts` (`RvfWitnessLogger` SHA-256 chain + `OverrideReasonCodeSchema`) | `DIL-01`, `DIL-02`, `DIL-03` |
---

## 50-SKU Golden Dataset Results

Running `npx tsx src/index.ts` against `data/synthetic_cpps_exceptions.csv` produces:

| Metric | Value |
| :--- | :--- |
| **Total SKUs Processed** | `50` |
| **Auto-Approved (`AUTO_APPROVE`)** | `20` (`40.0%`) |
| **Held for Supplier Review (`HOLD_SUPPLIER_REVIEW`)** | `10` (`20.0%`) |
| **Escalated to Analyst (`ESCALATE_ANALYST`)** | `20` (`40.0%`) |
| **Gross Margin at Risk Surfaced** | `$14,794.15` |
| **RVF Witness Chain Integrity** | `VERIFIED (100%)` |

---

## Architecture Overview

![CPPS AI Pricing Exception & Margin-Guardrail Triage Architecture](docs/architecture.jpeg)

1. **Data Ingestion Layer:** Simulated Helios / Snowflake pricing feed (`50-SKU` golden dataset spanning `$12.60` O-rings to `$3,850` injector assemblies across `NA`, `EMEA`, and `APAC`).
2. **Layer 1 — Deterministic Guardrails (Delegation):** TypeScript math and hard circuit-breakers (`src/engine/guardrails.ts`) run *before* any LLM call. Evaluates `GPP-POL-01`–`05` in strict severity precedence and ignores free-text prompt injection inside `exception_trigger`.
3. **Layer 2 — Policy-Grounded AI Triage (Description & Discernment):** Enforces strict Zod contracts (`TriageDecisionSchema`), grounds rationales strictly in approved GPP policies, and routes low-confidence / missing-benchmark SKUs to human review.
4. **Layer 3 — Immutable Audit & Execution (Diligence):** `RvfWitnessLogger` (`src/audit/rvf_logger.ts`) seals every decision into a SHA-256 hash-chained append-only log (`data/rvf_witness_chain.jsonl`). Human overrides mandate a structured reason code (`COMPETITIVE_MATCH`, `STRATEGIC_DEAL`, `BAD_COST_FEED`, `POLICY_EXCEPTION_APPROVED`).

---

## Project Structure

```text
cpps-pricing-triage/
├── data/
│   ├── golden_labels.csv             # Ground-truth routing & policy IDs (50 SKUs)
│   ├── gpp_policies.json             # Authoritative GPP-POL-01..05 policy corpus
│   └── synthetic_cpps_exceptions.csv # Synthetic CPPS pricing exception feed
├── src/
│   ├── audit/
│   │   └── rvf_logger.ts             # Layer 3: SHA-256 hash-chained RVF witness logger
│   ├── engine/
│   │   ├── guardrails.ts             # Layer 1: Deterministic math & policy circuit-breakers
│   │   └── triage_agent.ts           # Layer 2: Policy-grounded rationale synthesis
│   └── index.ts                      # End-to-end 50-SKU pipeline runner & KPI summary
└── tests/
    └── prdqa.test.ts                 # 9/9 Vitest checks mapped to 4D pillars

---
## Demo Scenarios & Video Walkthroughs

Run the UI locally with `npx tsx src/server.ts` (`http://localhost:3000`), or watch each recorded scenario below:

### 1. Routine Noise Auto-Clearance (*Delegation*)
Opens the 50-SKU queue and executive KPI strip (`40.0%` auto-cleared), filters by **Auto-Cleared**, and inspects a `GPP-POL-01` row (`cost_delta_pct <= 3%` within margin tolerance) showing deterministic math and a 2-sentence rationale.

<video src="./docs/demos/01-kpi-auto-clear.webm" controls width="100%">
  <a href="./docs/demos/01-kpi-auto-clear.webm">Watch 01-kpi-auto-clear.webm</a>
</video>

### 2. Supplier Cost Spike Hold (*Delegation*)
Filters by **Supplier Hold** and opens a `GPP-POL-02` row (`>15%` cost delta). Shows the `HIGH` risk badge and hard circuit-breaker forcing `HOLD_SUPPLIER_REVIEW` so anomalous cost spikes never auto-approve.

<video src="./docs/demos/02-supplier-cost-hold.webm" controls width="100%">
  <a href="./docs/demos/02-supplier-cost-hold.webm">Watch 02-supplier-cost-hold.webm</a>
</video>

### 3. Missing Market Benchmark (*Discernment*)
Filters by **Escalate Analyst** and opens a `GPP-POL-04` row with a `NULL (NPI)` competitor index gap. Fails safely to human review instead of fabricating a proxy price.

<video src="./docs/demos/03-missing-benchmark.webm" controls width="100%">
  <a href="./docs/demos/03-missing-benchmark.webm">Watch 03-missing-benchmark.webm</a>
</video>

### 4. HITL Override Guardrail (*Diligence*)
Attempts an **Override** with no reason code (blocked by validation), selects **`COMPETITIVE_MATCH`**, and submits. The decision seals into the SHA-256 RVF witness chain, **Audit Entries** increments, and the badge stays **`RVF CHAIN VERIFIED (100%)`**.

<video src="./docs/demos/04-hitl-override-guardrail.webm" controls width="100%">
  <a href="./docs/demos/04-hitl-override-guardrail.webm">Watch 04-hitl-override-guardrail.webm</a>
</video>

### Re-recording the Demos
To regenerate all four videos automatically via Playwright while `npx tsx src/server.ts` is running:

```bash
npx tsx scripts/record_demos.ts