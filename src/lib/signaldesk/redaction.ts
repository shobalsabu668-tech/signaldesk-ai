import {
  InvestigationInputSchema,
  type InvestigationInput,
} from "./contracts";

const REDACTED = "[REDACTED]";

type Pattern = {
  expression: RegExp;
  groupCount: number;
  replacement: string | ((captures: string[]) => string);
};

const SECRET_PATTERNS: Pattern[] = [
  {
    expression: /(authorization\s*[:=]\s*)([^\r\n,;]+)/gi,
    groupCount: 2,
    replacement: ([prefix]) => `${prefix}${REDACTED}`,
  },
  {
    expression: /\b(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi,
    groupCount: 1,
    replacement: ([prefix]) => `${prefix}${REDACTED}`,
  },
  {
    expression:
      /((?:api[_-]?key|x[_-]?api[_-]?key|access[_-]?token|refresh[_-]?token|session[_-]?token|client[_-]?secret|aws[_-]?secret[_-]?access[_-]?key|private[_-]?key|password|passwd|secret)\s*[:=]\s*)(["']?)([^\s,;"'{}]+)(["']?)/gi,
    groupCount: 4,
    replacement: ([prefix, opening, , closing]) => `${prefix}${opening}${REDACTED}${closing}`,
  },
  {
    expression: /\b(?:sk-(?:proj-|live-)?|sk_live_|sk_test_)[A-Za-z0-9_-]{12,}\b/g,
    groupCount: 0,
    replacement: REDACTED,
  },
  {
    expression: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
    groupCount: 0,
    replacement: REDACTED,
  },
  {
    expression: /\b(?:xox[baprs]-)[A-Za-z0-9-]{10,}\b/g,
    groupCount: 0,
    replacement: REDACTED,
  },
  {
    expression: /\bAKIA[0-9A-Z]{16}\b/g,
    groupCount: 0,
    replacement: REDACTED,
  },
  {
    expression: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    groupCount: 0,
    replacement: REDACTED,
  },
  {
    expression:
      /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
    groupCount: 0,
    replacement: "[REDACTED PRIVATE KEY]",
  },
];

export function redactSecrets(value: string): { text: string; count: number } {
  let text = value;
  let count = 0;

  for (const pattern of SECRET_PATTERNS) {
    text = text.replace(pattern.expression, (...parts: unknown[]) => {
      count += 1;
      if (typeof pattern.replacement === "string") return pattern.replacement;
      const captures = parts
        .slice(1, pattern.groupCount + 1)
        .map((part) => (typeof part === "string" ? part : ""));
      return pattern.replacement(captures);
    });
  }

  return { text, count };
}

export function sanitizeInvestigationInput(
  rawInput: unknown,
): { input: InvestigationInput; redactionsApplied: number } {
  const parsed = InvestigationInputSchema.parse(rawInput);
  let redactionsApplied = 0;

  const sanitize = (value: string | undefined): string | undefined => {
    if (value === undefined) return undefined;
    const result = redactSecrets(value);
    redactionsApplied += result.count;
    return result.text;
  };

  const input = InvestigationInputSchema.parse({
    ...parsed,
    title: sanitize(parsed.title) ?? parsed.title,
    description: sanitize(parsed.description) ?? parsed.description,
    service: sanitize(parsed.service),
    occurredAt: sanitize(parsed.occurredAt),
    businessImpact: sanitize(parsed.businessImpact),
    logs: sanitize(parsed.logs) ?? parsed.logs,
    context: sanitize(parsed.context),
    runbooks: parsed.runbooks.map((runbook) => ({
      ...runbook,
      title: sanitize(runbook.title) ?? runbook.title,
      content: sanitize(runbook.content) ?? runbook.content,
      tags: runbook.tags.map((tag) => sanitize(tag) ?? tag),
    })),
  });

  return { input, redactionsApplied };
}
