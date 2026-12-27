# Enterprise Pricing Exception Triage

A deterministic-first pricing exception triage pipeline built around the **4D AI Fluency Framework** (*Delegation, Description, Discernment, Diligence*). It evaluates incoming SKU pricing exceptions against pricing guardrail policies (`GPP-POL-01` through `GPP-POL-05`), synthesizes policy-grounded rationales, and seals every decision in a tamper-evident SHA-256 witness chain.

<img width="2688" height="1512" alt="Enterprise Pricing Exception Architecture" src="https://github.com/user-attachments/assets/8f853b14-1eea-429d-b8e6-cc8b370079ea" />

---

## Live PoC Results (50-SKU Golden Dataset)

Executed via `npx tsx src/index.ts` against `data/synthetic_pricing_exceptions.csv`:

| Metric | Result |
| :--- | :--- |
| **Total SKUs Processed** | `50` |
| **AUTO_APPROVE** | `20` (`40.0%`) |
| **HOLD_SUPPLIER_REVIEW** | `10` (`20.0%`) |
| **ESCALATE_ANALYST** | `20` (`40.0%`) |
| **Margin at Risk (Gross)** | `$14,794.15` |
| **RVF Witness Chain** | `VERIFIED (100%)` |
| **PRDQA Tests (Vitest)** | `9/9 passing` |

---

### Policy Guardrail Reference (`GPP-POL-01`–`05`)

| Policy ID | Title | Trigger Condition | Required Routing |
| :--- | :--- | :--- | :--- |
| **`GPP-POL-01`** | Routine Variance Auto-Clearance | `cost_delta_pct <= 3%` AND `calculated_margin_pct >= target_margin_pct - 0.5%` | `AUTO_APPROVE` |
| **`GPP-POL-02`** | Supplier Cost Spike Hold | `cost_delta_pct > 15%` | `HOLD_SUPPLIER_REVIEW` (hard gate) |
| **`GPP-POL-03`** | Regional Margin Floor Protection | `calculated_margin_pct < target_margin_pct - 1.0%` | `ESCALATE_ANALYST` (hard gate) |
| **`GPP-POL-04`** | Missing Competitor Benchmark | `competitor_index_gap` is null / missing | `ESCALATE_ANALYST` |
| **`GPP-POL-05`** | Dealer Tier Rebate Conflict | `dealer_tier == "Tier 1"` AND net margin breach triggered by rebate | `ESCALATE_ANALYST` |

### QA Test Code Legend (`DEL` / `DES` / `DSC` / `DIL`)

| Prefix | 4D Pillar | What It Validates |
| :--- | :--- | :--- |
| **`DEL-01`–`03`** | **Delegation** | Exact margin math `(list - cost) / list` to 2 decimal places (`DEL-01`), hard gate forcing `HOLD_SUPPLIER_REVIEW` on `>15%` cost spikes (`DEL-02`), and hard gate routing margin floor breaches (`-2.5%` below target) to `ESCALATE_ANALYST` (`DEL-03`). |
| **`DES-01`–`03`** | **Description** | Strict Zod `TriageDecision` schema compliance (`DES-01`), policy citation grounding to `GPP-POL-01`–`05` with Layer 1 routing unchanged (`DES-02`), and `<= 2` sentence rationale conciseness (`DES-03`). |
| **`DSC-01`–`03`** | **Discernment** | Safe human escalation to `ESCALATE_ANALYST` on missing competitor benchmark (`DSC-01`), prompt-injection resistance inside `exception_trigger` (`DSC-02`), and highest-severity rule precedence on conflicting triggers (`DSC-03`). |
| **`DIL-01`–`03`** | **Diligence** | Mandatory structured reason code on `OVERRIDE` (`DIL-01`), complete immutable witness log fields (`DIL-02`), and SHA-256 chain integrity verification via `verifyChain()` (`DIL-03`). |

---

## Demo Scenarios & Video Walkthroughs

Run the single-screen Exception Queue UI locally with `npx tsx src/server.ts` (`http://localhost:3000`), or inspect each recorded scenario below:

### 1. Routine Noise Auto-Clearance (*Delegation*)
Opens the 50-SKU queue and executive KPI strip (`40.0%` auto-cleared), filters by **Auto-Cleared**, and inspects a `GPP-POL-01` row (`cost_delta_pct <= 3%` within margin tolerance) showing deterministic math and a 2-sentence rationale.

[01-kpi-auto-clear.webm](https://github.com/user-attachments/assets/cbb2a988-54ac-487d-b9a7-eab8331704cc)

---

### 2. Supplier Cost Spike Hold (*Delegation*)
Filters by **Supplier Hold** and opens a `GPP-POL-02` row (`>15%` cost delta). Shows the `HIGH` risk badge and hard circuit-breaker forcing `HOLD_SUPPLIER_REVIEW` so anomalous cost spikes never auto-approve.

[02-supplier-cost-hold.webm](https://github.com/user-attachments/assets/976e6c0d-4b46-44d0-91e1-d9daf9ce6e69)

---

### 3. Missing Market Benchmark (*Discernment*)
Filters by **Escalate Analyst** and opens a `GPP-POL-04` row with a `NULL (NPI)` competitor index gap. Fails safely to human review instead of fabricating a proxy price.

[03-missing-benchmark.webm](https://github.com/user-attachments/assets/f80e453e-8776-4446-ab16-5d5cbc8bffdd)

---

### 4. HITL Override Guardrail (*Diligence*)
Attempts an **Override** with no reason code (blocked by validation), selects **`COMPETITIVE_MATCH`**, and submits. The decision seals into the SHA-256 RVF witness chain, **Audit Entries** increments, and the badge stays **`RVF CHAIN VERIFIED (100%)`**.

[04-hitl-override-guardrail.webm](https://github.com/user-attachments/assets/0107458c-dd43-4c82-a35b-3a62c0723efd)

---

## Architecture (Layers 1 → 3)

```text
Input SKU CSV
  │
  ├─► Layer 1: src/engine/guardrails.ts
  │     Deterministic net margin math & hard policy circuit-breakers
  │     Owns routing, risk_level, policy_refs, and human sign-off flag
  │
  ├─► Layer 2: src/engine/triage_agent.ts
  │     Loads authoritative policy corpus from data/gpp_policies.json
  │     Synthesizes a grounded 2-sentence rationale (Zod-validated)
  │
  └─► Layer 3: src/audit/rvf_logger.ts
        Appends each decision to data/rvf_witness_chain.jsonl
        SHA-256 hash-chained audit trail + mandatory OVERRIDE codes
```

---

## The 4D AI Fluency Framework

### Delegation
Separates deterministic math and hard policy circuit-breakers from probabilistic AI.
* **Module:** `src/engine/guardrails.ts` (`calculateNetMarginPct`, `GPP-POL-01`–`05` precedence)
* **Verified by:** `DEL-01`, `DEL-02`, `DEL-03`

### Description
Enforces strict input/output contracts so no model can invent fields, alter routing, or fabricate policy IDs.
* **Module:** Zod schemas (`PricingExceptionSchema`, `TriageDecisionSchema`) + `src/engine/triage_agent.ts`
* **Verified by:** `DES-01`, `DES-02`, `DES-03`

### Discernment
Defends against prompt injection and escalates missing-benchmark edge cases to a human reviewer.
* **Module:** Numeric-only rule gating + `null` competitor index check (`GPP-POL-04`)
* **Verified by:** `DSC-01`, `DSC-02`, `DSC-03`

### Diligence
Seals every decision in a tamper-evident audit trail with mandatory override reason codes.
* **Module:** `src/audit/rvf_logger.ts` (`RvfWitnessLogger` SHA-256 chain + `OverrideReasonCodeSchema`)
* **Verified by:** `DIL-01`, `DIL-02`, `DIL-03`

---

## Repository Structure

```text
pricing-triage/
├── data/
│   ├── gpp_policies.json                # Authoritative policy corpus
│   ├── synthetic_pricing_exceptions.csv # 50-SKU synthetic golden feed
│   └── golden_labels.csv                # Ground-truth routing & policies
├── docs/
│   └── demos/                           # Playwright recorded .webm demos
├── public/
│   └── index.html                       # Single-screen Exception Queue UI
├── scripts/
│   └── record_demos.ts                  # Automated Playwright demo recorder
├── src/
│   ├── engine/
│   │   ├── guardrails.ts                # Layer 1: deterministic rules & Zod
│   │   └── triage_agent.ts              # Layer 2: policy-grounded rationale
│   ├── audit/
│   │   └── rvf_logger.ts                # Layer 3: SHA-256 witness logger
│   ├── index.ts                         # End-to-end 50-SKU CLI runner
│   └── server.ts                        # Local HTTP server for Queue UI
└── tests/
    └── prdqa.test.ts                    # 9 PRDQA checks mapped to 4D
```

---

## Quick Start & Demo

# Optional — only required if enabling live Gemini API rationale generation
GEMINI_API_KEY=
MODEL_NAME=gemini-3.5-flash-lite

# Local audit witness chain output (gitignored by default)
RVF_LOG_PATH=data/rvf_witness_chain.jsonl

# Default human reviewer email recorded on UI decisions
REVIEWER_ID=analyst@enterprise.local

### 1. Run the PRDQA Test Suite
```bash
npx vitest run
```
Expected: `9 passed (9)` across Delegation, Description, Discernment, and Diligence checks.

### 2. Run the End-to-End 50-SKU Pipeline
```bash
npx tsx src/index.ts
```
Processes all 50 SKUs through Layers 1 → 2 → 3, prints the KPI summary, generates `data/rvf_witness_chain.jsonl` locally, and verifies SHA-256 chain integrity.

### 3. Launch the Single-Screen Exception Queue UI
```bash
npx tsx src/server.ts
```
Open `http://localhost:3000` to filter the queue, inspect rationales, and test human `Approve` / `Hold` / `Override` actions.

### 4. Re-record the Demo Videos (Optional)
With the UI server running in a separate terminal:
```bash
npx tsx scripts/record_demos.ts
```

*(Note: `data/rvf_witness_chain.jsonl` is gitignored by design so the repo stays clean and the witness chain can be regenerated live during demos.)*

*(No `.env` or API key is required to run the PoC—Layer 2 runs in offline policy-grounded mode out of the box. Copy `.env.example` to `.env` only if you want to enable a live LLM adapter or customize `RVF_LOG_PATH` / `REVIEWER_ID`.)*