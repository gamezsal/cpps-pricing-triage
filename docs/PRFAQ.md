# PRFAQ: CPPS AI Pricing Exception & Margin-Guardrail Triage Agent

| Field | Detail |
| :--- | :--- |
| **Document Type** | Working Backwards Press Release & FAQ (`PRFAQ.md`) |
| **Product / Initiative** | Caterpillar Parts Pricing System (CPPS) — AI-Enabled Exception Triage PoC |
| **Target Launch Context** | Program 668 / CPPS Go-Live (February 15, 2027) |
| **Companion Docs** | `PRD.md` (4D Framework Design Lock), `PRDQA.md` (Guardrail Evaluation & QA Plan) |
| **Author** | Sal Gamez |

---

## PART 1: PRESS RELEASE

### Caterpillar Global Parts Pricing Eliminates Manual Exception Bottlenecks with Auditable AI Triage Inside CPPS

**New human-in-the-loop workflow cuts routine pricing exception review from 12 minutes to under 1 minute while enforcing 100% deterministic margin-floor protection across global regions.**

**IRVING, TX / PEORIA, IL — March 2027 (Simulated Launch Framing)** — Today, Global Parts Pricing (GPP) launched the **AI Pricing Exception & Margin-Guardrail Triage Agent** inside the **Caterpillar Parts Pricing System (CPPS)**. Built on top of existing Helios and Snowflake pricing feeds, the new capability separates routine cost noise from high-risk margin and supplier anomalies—helping pricing analysts protect aftermarket margins and speed up time-to-price for new service parts without handing pricing authority to a black-box model.

Global service-part catalogs generate thousands of pricing exceptions every cycle—ranging from harmless 2% material adjustments to anomalous 22% supplier cost spikes and dealer tier rebate conflicts. Previously, every exception landed in the same manual queue. Analysts spent hours validating routine noise before they could isolate genuine margin risks, delaying new part releases and risking inconsistent discount decisions across North America, EMEA, and APAC.

With the new CPPS Triage Agent, every incoming exception passes through a **two-layer guardrail architecture** grounded in the **4D AI Fluency Framework (Delegation, Description, Discernment, Diligence)**:

- **Deterministic Code Protects the Floor:** Exact net margin math and hard circuit-breakers (such as `>15%` supplier cost spikes) run in Python before any AI model is called. No LLM can calculate a price or override a margin floor.
- **Policy-Grounded AI Triages the Queue:** The agent classifies each exception, retrieves matching **GPP Guardrail Policies** (`GPP-POL-01` through `GPP-POL-05`), drafts a 2-sentence executive rationale, and routes the SKU to `AUTO_APPROVE`, `ESCALATE_ANALYST`, or `HOLD_SUPPLIER_REVIEW`.
- **Humans Stay Accountable:** Analysts can verify the math, cited policy, and rationale in a single side drawer in under 10 seconds. Every human override requires a structured reason code and writes to an immutable witness log.

> *"Commercial aftermarket pricing runs on dealer trust and disciplined margins. We didn't want an AI chatbot guessing part prices—we built a governed triage layer that clears the noise automatically, flags real supplier anomalies before they hit dealers, and leaves a clean audit trail behind every single decision."*
> — **Simulated Quote, Global Parts Pricing Leadership**

> *"Before this update, I spent half my morning double-checking tiny cost bumps in spreadsheets just to find the five SKUs that actually needed a phone call. Now those low-risk items are auto-cleared and documented, and the drawer immediately shows me the exact policy rule behind every escalation."*
> — **Simulated Quote, Senior Pricing Analyst, North America**

### Getting Started
The PoC demonstrates the complete workflow on a 50-SKU golden dataset simulating a Helios/Snowflake feed into CPPS, complete with dynamic Greenbook KPI tracking (`Total Exceptions`, `Auto-Cleared %`, `Margin at Risk $`, and `Avg. Triage Time`).

---

## PART 2: FREQUENTLY ASKED QUESTIONS

### A. External / Stakeholder FAQ (Analysts, GPP Leadership & Dealers)

**Q1: Is AI actually setting or changing Caterpillar part prices?**
**No.** All pricing arithmetic (`(list - cost) / list`), cost-delta checks, and regional margin floors are executed strictly by deterministic Python code. The AI agent only classifies exceptions, cites approved **GPP Guardrail Policies**, writes a concise rationale, and recommends a queue routing. Humans approve, hold, or override every non-routine SKU.

**Q2: How do we know the AI won't approve a bad supplier cost spike and leak it to dealers?**
Any SKU with a `cost_delta_pct > 15%` triggers a **hard deterministic circuit-breaker** (`GPP-POL-02`) that forces `HOLD_SUPPLIER_REVIEW` and sets `requires_human_signoff = true` regardless of what the LLM outputs. In QA testing (`DEL-02`), this guarantees `0` auto-approvals on supplier cost spikes.

**Q3: What happens if a new service part has no competitor benchmark data yet?**
It is **never** auto-approved with a guessed proxy price. Missing `competitor_index_gap` values trigger `GPP-POL-04`, automatically routing the SKU to `ESCALATE_ANALYST` so a human pricing analyst can assign a valid benchmark family.

**Q4: Can a pricing analyst override the AI's recommendation?**
Yes—with accountability. In the right-side detail drawer, an analyst can click **Override**, but submission is blocked unless they select a structured reason code (`COMPETITIVE_MATCH`, `STRATEGIC_DEAL`, `BAD_COST_FEED`, or `POLICY_EXCEPTION_APPROVED`). Those overrides become structured feedback to tune policy thresholds over time.

**Q5: How does this help hit Program 668 Greenbook KPIs after the February 15, 2027 launch?**
It directly accelerates **post-launch stabilization and value realization** across three KPIs: reducing average triage time (`~12 min` → `< 1 min`), auto-clearing `35%–45%` of low-risk routine noise, and maintaining a `0%` unflagged margin-floor violation rate with full auditability.

---

### B. Internal FAQ (IT, Architecture, Risk & Product)

**Q6: Why build this as a triage layer instead of training a custom ML pricing optimization model first?**
A custom price-elasticity or ML optimization model takes months of clean historical label data and faces high adoption resistance from regional pricing teams. Exception triage delivers immediate operational velocity right around the **February 15, 2027 CPPS launch**, builds trust in **responsible AI**, and captures clean human override labels needed to train smarter models later.

**Q7: What stops a prompt injection inside a messy supplier feed or text field?**
Free-text fields like `exception_trigger` can never bypass numeric guardrails (`DSC-02`). Because the hard floor checks run deterministically *outside* the LLM and the output is enforced by a strict Pydantic `TriageDecision` schema, malicious or malformed text cannot force an `AUTO_APPROVE`.

**Q8: How do we choose between the Google Stack (Option A) and RuvStack (Option B) for the PoC?**
Both stacks implement the exact same `PRD.md` contract and `PRDQA.md` test suite:
- **Option A (Google ADK + `gemini-2.5-flash`):** Emphasizes enterprise cloud readiness and straightforward integration with Helios/Snowflake pipelines.
- **Option B (RuvStack — Ruflo, RuVector, AgentDB, `@ruvector/rvf`):** Emphasizes built-in AI governance, tamper-evident witness chains, and zero-trust policy enforcement via `@cognitum/ruos`.

**Q9: What are the top three risks for this PoC, and how are they mitigated?**
1. **Risk:** Policy hallucinations (citing non-existent rules). → **Mitigation:** Strict grounding to `GPP-POL-01`–`05` verified by `DES-02` (`0` invented IDs allowed).
2. **Risk:** Over-automation fatigue or silent overrides. → **Mitigation:** `AUTO_APPROVE` rows stay inspectable under the `Auto-Cleared` filter (`DIL-03`), and overrides mandate reason codes (`DIL-01`).
3. **Risk:** Conflicting multi-trigger SKUs (e.g., tiny margin dip + `+18%` cost spike). → **Mitigation:** Deterministic severity precedence rules ensure `HOLD_SUPPLIER_REVIEW` always wins (`DSC-03`).

**Q10: What is explicitly *Out of Scope* for this 2-day PoC?**
Live ERP/OneFlow write-back, real Caterpillar pricing data (we use a 50-row synthetic CSV), automated supplier email outreach, multi-user SSO/RBAC authentication, and predictive demand-elasticity modeling.
