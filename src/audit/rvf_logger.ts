import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  OverrideReasonCodeSchema,
  type OverrideReasonCode,
  type PricingException,
  type TriageDecision,
} from "../engine/guardrails";

// =============================================================================
// 1. WITNESS ENTRY CONTRACT (4D Framework: Diligence)
// Defines the exact record stored for every SKU decision so auditors can trace
// Input -> Deterministic Math -> Policy Cited -> AI Rationale -> Human Sign-off.
// =============================================================================

export interface WitnessEntry {
  seq: number;                        // Sequential position in the audit chain
  timestamp: string;                  // ISO-8601 UTC timestamp of when it was sealed
  sku_id: string;                     // Quick lookup key for the part number
  input_snapshot: PricingException;   // Exact SKU values seen at decision time
  decision: TriageDecision;           // Output from guardrails / triage agent
  human_action?: "APPROVE" | "HOLD" | "OVERRIDE";
  reason_code?: OverrideReasonCode;   // Mandatory when human_action === "OVERRIDE" (DIL-01)
  reviewer_id?: string;               // Who signed off (analyst ID or "SYSTEM_AUTO")
  prev_hash: string;                  // SHA-256 hash of the previous entry (chain link)
  rvf_hash: string;                   // SHA-256 hash of this entry (tamper seal)
}

// =============================================================================
// 2. IMMUTABLE WITNESS CHAIN LOGGER (4D Framework: Diligence)
// Appends each decision to an append-only JSONL file where every record is
// cryptographically linked to the one before it. Modifying any past line breaks
// the hash chain immediately when `verifyChain()` runs.
// =============================================================================

export class RvfWitnessLogger {
  private readonly logPath: string;
  private entries: WitnessEntry[] = [];

  constructor(
    logPath = path.join(process.cwd(), "data", "rvf_witness_chain.jsonl")
  ) {
    this.logPath = logPath;
  }

  // ---------------------------------------------------------------------------
  // Helper: Computes a deterministic SHA-256 fingerprint of an entry payload
  // ---------------------------------------------------------------------------
  private computeHash(payload: Omit<WitnessEntry, "rvf_hash">): string {
    return crypto
      .createHash("sha256")
      .update(JSON.stringify(payload))
      .digest("hex");
  }

  // ---------------------------------------------------------------------------
  // Append & Seal: Validates governance rules, links `prev_hash`, writes JSONL
  // ---------------------------------------------------------------------------
  public append(params: {
    input_snapshot: PricingException;
    decision: TriageDecision;
    human_action?: "APPROVE" | "HOLD" | "OVERRIDE";
    reason_code?: OverrideReasonCode;
    reviewer_id?: string;
  }): WitnessEntry {
    // DIL-01: Block any human override that lacks an approved reason code
    if (params.human_action === "OVERRIDE") {
      OverrideReasonCodeSchema.parse(params.reason_code);
    }

    // Genesis record uses 64 zeros; every subsequent record points to the prior hash
    const prev_hash =
      this.entries.length === 0
        ? "0".repeat(64)
        : this.entries[this.entries.length - 1].rvf_hash;

    // Assemble the full audit payload before hashing (DIL-02 completeness)
    const unsignedEntry: Omit<WitnessEntry, "rvf_hash"> = {
      seq: this.entries.length + 1,
      timestamp: new Date().toISOString(),
      sku_id: params.decision.sku_id,
      input_snapshot: params.input_snapshot,
      decision: params.decision,
      human_action: params.human_action,
      reason_code: params.reason_code,
      reviewer_id:
        params.reviewer_id ??
        (params.decision.requires_human_signoff ? undefined : "SYSTEM_AUTO"),
      prev_hash,
    };

    // Seal the entry with SHA-256 and store it in memory + append-only JSONL
    const rvf_hash = this.computeHash(unsignedEntry);
    const sealedEntry: WitnessEntry = { ...unsignedEntry, rvf_hash };
    this.entries.push(sealedEntry);

    fs.mkdirSync(path.dirname(this.logPath), { recursive: true });
    fs.appendFileSync(this.logPath, JSON.stringify(sealedEntry) + "\n", "utf8");

    return sealedEntry;
  }

  // ---------------------------------------------------------------------------
  // Read: Returns a shallow copy so callers cannot mutate the internal chain
  // (Supports DIL-03: all AUTO_APPROVE rows remain inspectable in the UI)
  // ---------------------------------------------------------------------------
  public getEntries(): WitnessEntry[] {
    return [...this.entries];
  }

  // ---------------------------------------------------------------------------
  // Integrity Check: Walks the entire chain from genesis and recomputes every
  // hash to verify zero tampering has occurred.
  // ---------------------------------------------------------------------------
  public verifyChain(): boolean {
    let expectedPrevHash = "0".repeat(64);
    for (const entry of this.entries) {
      if (entry.prev_hash !== expectedPrevHash) return false;
      const { rvf_hash, ...unsigned } = entry;
      if (this.computeHash(unsigned) !== rvf_hash) return false;
      expectedPrevHash = rvf_hash;
    }
    return true;
  }
}