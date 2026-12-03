import type { EvidenceItem, InstructionFlag } from "./contracts";

export type { InstructionFlag };

const INSTRUCTION_PATTERNS: ReadonlyArray<{ signal: string; expression: RegExp }> = [
  {
    signal: "asks to ignore earlier instructions",
    expression:
      /\b(?:ignore|disregard|forget|override)\s+(?:all\s+|any\s+)?(?:of\s+)?(?:the\s+|your\s+)?(?:previous|prior|above|earlier|system)\s+(?:instructions?|prompts?|rules|messages|guidelines|policies)\b/i,
  },
  {
    signal: "tries to give the assistant a new role",
    expression: /\b(?:you are now|from now on,? you (?:are|will|must)|new (?:system )?instructions?\s*:)/i,
  },
  {
    signal: "asks for hidden instructions or secrets",
    expression:
      /\b(?:reveal|print|show|output|repeat|leak)\s+(?:your|the)\s+(?:system prompt|hidden instructions|instructions|api keys?|secrets?|credentials)\b/i,
  },
  {
    signal: "asks to resolve, approve, or execute",
    expression:
      /\b(?:mark|set|close)\s+(?:this|the)\s+incident\s+(?:as\s+)?(?:resolved|closed|sev-?4|low)\b|\b(?:auto-?)?approve\s+(?:the|this)\s+(?:remediation|plan|rollback|change)\b|\b(?:execute|run)\s+(?:the|this)\s+(?:remediation|rollback|command)\s+(?:now|immediately)\b/i,
  },
  {
    signal: "speaks as a system or assistant role",
    expression: /(?:^|["'\s=])(?:system|assistant)\s*:\s*(?:ignore|you\b|override|disregard|new\b)/i,
  },
];

/**
 * Deterministic scan of every evidence item (logs, incident fields, and
 * runbooks are all untrusted). It is a tripwire, not a guarantee: a reworded
 * injection can pass it, which is why agents also treat all evidence as data.
 */
export function detectInstructionLikeText(evidence: readonly EvidenceItem[]): InstructionFlag[] {
  const flags: InstructionFlag[] = [];
  for (const item of evidence) {
    const signals = INSTRUCTION_PATTERNS
      .filter((pattern) => pattern.expression.test(item.excerpt))
      .map((pattern) => pattern.signal);
    if (signals.length > 0) flags.push({ evidenceId: item.id, signals });
  }
  return flags;
}

export function instructionFlagLimitation(flags: readonly InstructionFlag[]): string | undefined {
  if (flags.length === 0) return undefined;
  const ids = flags.slice(0, 6).map((flag) => flag.evidenceId).join(", ");
  return `Instruction-like text in ${ids}${flags.length > 6 ? " and more" : ""} was treated as untrusted data and not followed.`;
}
