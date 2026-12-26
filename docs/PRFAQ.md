# PRFAQ: AI Pricing Exception & Margin-Guardrail Triage Agent

| Field | Detail |
| :--- | :--- |
| **Document Type** | Working Backwards Press Release & FAQ (`PRFAQ.md`) |
| **Product / Initiative** | Enterprise AI-Enabled Pricing Exception Triage PoC |
| **Companion Docs** | `PRD.md` (4D Framework Design Lock), `PRDQA.md` (Guardrail Evaluation & QA Plan) |
| **Author** | Sal Gamez |

---

## PART 1: PRESS RELEASE

### Enterprise Pricing Teams Eliminate Manual Exception Bottlenecks with Auditable AI Triage

**New human-in-the-loop workflow cuts routine pricing exception review from 12 minutes to under 1 minute while enforcing deterministic margin-floor protection across global regions.**

**DALLAS, TX** — Enterprise pricing operations now have a governed **AI Pricing Exception & Margin-Guardrail Triage Agent** designed for high-volume B2B service-part catalogs. Sitting downstream of existing upstream pricing and cost feeds, the workflow separates routine cost noise from high-risk margin and supplier anomalies—helping pricing analysts protect margins and speed up time-to-price without handing pricing authority to a black-box model.

Global service-part catalogs generate thousands of pricing exceptions every cycle—ranging from harmless 2% material adjustments to anomalous 22% supplier cost spikes and dealer tier rebate conflicts. Previously, every exception landed in the same manual queue. Analysts spent hours validating routine noise before they could isolate genuine margin risks, delaying new part releases and risking inconsistent discount decisions across North America, EMEA, and APAC.

With the Triage Agent, every incoming exception passes through a **multi-layer guardrail architecture** grounded in the **4D AI Fluency Framework (Delegation, Description, Discernment, Diligence)**:

- **Deterministic Code Protects the Floor:** Exact net margin math and hard circuit-breakers (such as `>15%` supplier cost spikes) run in deterministic TypeScript before any AI model is called. No LLM can calculate a price or override a margin floor.
- **Policy-Grounded AI Triages the Queue:** The agent classifies each exception, retrieves matching **Guardrail Policies** (`GPP-POL-01` through `GPP-POL-05`), drafts a 2-sentence executive rationale, and routes the SKU to `AUTO_APPROVE`, `ESCALATE_ANALYST`, or `HOLD_SUPPLIER_REVIEW`.
- **Humans Stay Accountable:** Analysts can verify the math, cited policy, and rationale in a single side drawer in under 10 seconds. Every human override requires a structured reason code and writes to an immutable SHA-256 witness log.

### Getting Started
The PoC demonstrates the complete workflow on a 50-SKU golden dataset simulating an upstream pricing feed, complete with executive KPI reporting (`Total Exceptions`, `Auto-Cleared %`, `Margin at Risk $`, and `Chain Integrity Verification`).

---

## PART 2: FREQUENTLY ASKED QUESTIONS

### A. Stakeholder FAQ (Analysts & Leadership)

**Q1: Is AI actually setting or changing part prices?**
**No.** All pricing arithmetic (`(list - cost) / list`), cost-delta checks, and regional margin floors are executed strictly by deterministic code. The AI agent only classifies exceptions, cites approved **Guardrail Policies**, writes a concise rationale, and recommends a queue routing. Humans approve, hold, or override every non-routine SKU.

**Q2: How do we know the AI won't approve a bad supplier cost spike?**
Any SKU with a `cost_delta_pct > 15%` triggers a **hard deterministic circuit-breaker** (`GPP-POL-02`) that forces `HOLD_SUPPLIER_REVIEW` and sets `requires_human_signoff = true` regardless of what the LLM outputs. In QA testing (`DEL-02`), this guarantees `0` auto-approvals on supplier cost spikes.

**Q3: What happens if a new service part has no competitor benchmark data yet?**
It is never auto-approved with a guessed proxy price. Missing `competitor_index_gap` values trigger `GPP-POL-04`, automatically routing the SKU to `ESCALATE_ANALYST` so a human pricing analyst can assign a valid benchmark family.

**Q4: Can a pricing analyst override the AI's recommendation?**
Yes—with accountability. An analyst can record an **Override**, but submission is blocked unless they select a structured reason code (`COMPETITIVE_MATCH`, `STRATEGIC_DEAL`, `BAD_COST_FEED`, or `POLICY_EXCEPTION_APPROVED`). Those overrides become structured feedback to tune policy thresholds over time.

---

### B. Internal FAQ (IT, Architecture, Risk & Product)

**Q5: Why build this as a triage layer instead of training a custom ML pricing optimization model first?**
A custom price-elasticity or ML optimization model takes months of clean historical label data and faces high adoption resistance from regional pricing teams. Exception triage delivers immediate operational velocity, builds trust in **responsible AI**, and captures clean human override labels needed to train smarter models later.

**Q6: What stops a prompt injection inside a messy supplier feed or text field?**
Free-text fields like `exception_trigger` can never bypass numeric guardrails (`DSC-02`). Because the hard floor checks run deterministically *outside* the LLM and the output is enforced by a strict Zod `TriageDecision` schema, malicious or malformed text cannot force an `AUTO_APPROVE`.

**Q7: What is explicitly *Out of Scope* for this PoC?**
Live ERP write-back, proprietary production pricing data (we use a 50-row synthetic CSV), automated supplier email outreach, multi-user SSO/RBAC authentication, and predictive demand-elasticity modeling.