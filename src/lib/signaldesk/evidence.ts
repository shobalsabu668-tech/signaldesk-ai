import {
  EvidenceItemSchema,
  type EvidenceItem,
  type InvestigationInput,
} from "./contracts";

const MAX_LOG_EVIDENCE_ITEMS = 400;
const MAX_EVIDENCE_EXCERPT = 2_400;

function extractTimestamp(line: string): string | undefined {
  const match = line.match(
    /\b(?:\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?|\d{2}:\d{2}:\d{2}(?:\.\d+)?)\b/,
  );
  return match?.[0];
}

function ref(prefix: "LOG" | "RUNBOOK" | "META", index: number): string {
  return `${prefix}-${String(index).padStart(3, "0")}`;
}

export function createEvidenceSet(input: InvestigationInput): EvidenceItem[] {
  const items: EvidenceItem[] = [];
  const metadata = [
    `Incident: ${input.title}`,
    `Description: ${input.description.slice(0, 1_000)}`,
    `Environment: ${input.environment}`,
    input.service ? `Service: ${input.service}` : undefined,
    input.occurredAt ? `Reported time: ${input.occurredAt}` : undefined,
    input.businessImpact ? `Reported impact: ${input.businessImpact.slice(0, 400)}` : undefined,
    input.context ? `Additional context: ${input.context.slice(0, 400)}` : undefined,
  ]
    .filter((part): part is string => Boolean(part))
    .join("\n");

  items.push(
    EvidenceItemSchema.parse({
      id: ref("META", 1),
      sourceType: "metadata",
      sourceId: input.incidentId ?? "submission",
      sourceLabel: "Incident submission",
      excerpt: metadata.slice(0, MAX_EVIDENCE_EXCERPT),
    }),
  );

  const nonEmptyLines = input.logs
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line, index) => ({ line: line.trim(), lineNumber: index + 1 }))
    .filter(({ line }) => line.length > 0)
    .slice(0, MAX_LOG_EVIDENCE_ITEMS);

  nonEmptyLines.forEach(({ line, lineNumber }, index) => {
    items.push(
      EvidenceItemSchema.parse({
        id: ref("LOG", index + 1),
        sourceType: "log",
        sourceId: input.incidentId ?? "submission",
        sourceLabel: "Submitted logs",
        excerpt: line.slice(0, MAX_EVIDENCE_EXCERPT),
        lineNumber,
        timestamp: extractTimestamp(line),
      }),
    );
  });

  input.runbooks.forEach((runbook, index) => {
    items.push(
      EvidenceItemSchema.parse({
        id: ref("RUNBOOK", index + 1),
        sourceType: "runbook",
        sourceId: runbook.id,
        sourceLabel: runbook.title,
        excerpt: runbook.content.slice(0, MAX_EVIDENCE_EXCERPT),
      }),
    );
  });

  return items;
}

export function getEvidenceExcerpt(
  ids: readonly string[],
  evidence: readonly EvidenceItem[],
): EvidenceItem[] {
  const requested = new Set(ids);
  return evidence.filter((item) => requested.has(item.id));
}

/** Whether a field holds a list of evidence IDs (evidenceRefs, supportingEvidenceRefs, ...). */
function isEvidenceRefsKey(key: string | undefined): boolean {
  return key === "evidenceRefs" || Boolean(key?.endsWith("EvidenceRefs"));
}

/** Returns every evidence ID cited anywhere in an agent output, without duplicates. */
export function collectEvidenceReferences(value: unknown): string[] {
  const found: string[] = [];

  const visit = (current: unknown, key?: string): void => {
    if (isEvidenceRefsKey(key) && Array.isArray(current)) {
      for (const reference of current) {
        if (typeof reference === "string") found.push(reference);
      }
      return;
    }
    if (key === "evidenceId" && typeof current === "string") {
      found.push(current);
      return;
    }
    if (Array.isArray(current)) {
      current.forEach((item) => visit(item));
      return;
    }
    if (current && typeof current === "object") {
      Object.entries(current).forEach(([childKey, value]) => visit(value, childKey));
    }
  };

  visit(value);
  return [...new Set(found)];
}

export function assertValidEvidenceReferences(
  value: unknown,
  evidence: readonly EvidenceItem[],
  additionalAllowedIds: readonly string[] = [],
): void {
  const allowed = new Set([...evidence.map((item) => item.id), ...additionalAllowedIds]);
  const invalid = collectEvidenceReferences(value).filter((id) => !allowed.has(id));
  if (invalid.length > 0) {
    throw new EvidenceReferenceError(invalid);
  }
}

export class EvidenceReferenceError extends Error {
  readonly code = "INVALID_EVIDENCE_REFERENCE";
  readonly invalidIds: string[];

  constructor(invalidIds: string[]) {
    super("An agent returned evidence references that are not in the supplied evidence set.");
    this.name = "EvidenceReferenceError";
    this.invalidIds = invalidIds;
  }
}
