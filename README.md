# CPPS AI Pricing Exception & Margin-Guardrail Triage Agent

A governance-first proof-of-concept (PoC) demonstrating how **Caterpillar's Parts Pricing System (CPPS)**—targeting its **February 15, 2027 (Program 668)** launch—can evolve from a flat manual exception queue into an **auditable, AI-assisted pricing triage workflow**.

Built on **TypeScript**, **Zod**, **RuvStack** (`ruvector`, `@ruvector/rvf`), and the **4D AI Fluency Framework** (*Delegation, Description, Discernment, Diligence*).

## The 4D AI Fluency Framework in Practice

Rather than treating AI as a black box, every file in this PoC maps directly to one of the four pillars of the **4D Framework** and is verified by **`tests/prdqa.test.ts`** (`8/8` passing):

| 4D Pillar | Architectural Role | Implementation | Verified By |
| :--- | :--- | :--- | :--- |
| **Delegation** | Separates deterministic math & hard policy circuit-breakers from probabilistic AI | `src/engine/guardrails.ts` (`calculateNetMarginPct`, `GPP-POL-01`–`05` precedence) | `DEL-01`, `DEL-02`, `DEL-03` |
| **Description** | Enforces strict input/output contracts so no LLM can invent fields or policy IDs | Zod schemas (`PricingExceptionSchema`, `TriageDecisionSchema`) + 50-SKU golden dataset | `DES-01` |
| **Discernment** | Defends against prompt injection and escalates missing-benchmark edge cases | Numeric-only rule gating + `null` competitor index check (`GPP-POL-04`) | `DSC-01`, `DSC-02` |
| **Diligence** | Seals every decision in a tamper-evident audit trail with mandatory override reasons | `src/audit/rvf_logger.ts` (`RvfWitnessLogger` SHA-256 chain + `OverrideReasonCodeSchema`) | `DIL-01`, `DIL-02`, `DIL-03` |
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
├── docs/
│   ├── architecture.jpg               # System architecture visual
│   ├── PRD.md                         # 4D Framework product requirements
│   ├── PRDQA.md                       # Guardrail & QA evaluation plan
│   └── PRFAQ.md                       # Working Backwards PR & FAQ
├── data/
│   ├── synthetic_cpps_exceptions.csv  # 50-SKU golden dataset
│   ├── golden_labels.csv              # Ground-truth labels for QA checks
│   └── gpp_policies.json              # GPP-POL-01 through GPP-POL-05 corpus
├── src/
│   ├── engine/
│   │   └── guardrails.ts              # Deterministic math & hard circuit-breakers
│   ├── audit/
│   │   └── rvf_logger.ts              # Tamper-evident witness chain logger
│   └── app/                           # Single-screen Queue UI (planned)
├── tests/
│   └── prdqa.test.ts                  # Automated DEL / DES / DSC / DIL suite
├── .env.example
├── .gitignore
├── package.json
└── tsconfig.json