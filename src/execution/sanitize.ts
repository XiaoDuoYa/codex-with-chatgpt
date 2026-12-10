import { redact } from "../logger/index.js";

export const MAX_OUTPUT_BYTES = 64 * 1024;
export const MAX_OUTPUT_LINES = 200;

const HARD_REJECT: RegExp[] = [
  /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/,
  /-----BEGIN OPENSSH PRIVATE KEY-----/,
  /-----BEGIN PGP PRIVATE KEY BLOCK-----/,
];

const EXTRA_REDACT: RegExp[] = [
  // GitHub classic/OAuth/user/server/refresh tokens and fine-grained PATs
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  // sk-/rk-/pk- style provider keys: OpenAI (sk-proj-, sk-svcacct-),
  // Anthropic (sk-ant-api03-), Stripe (sk_live_, rk_live_, sk_test_) ...
  /\b(?:sk|rk|pk)[-_][A-Za-z0-9][A-Za-z0-9_-]{19,}/g,
  // JWTs (header.payload.signature, both JSON parts base64url "eyJ")
  /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
  /\bxox[abeoprs]-[A-Za-z0-9-]{10,}\b/g,
  /\bxapp-[A-Za-z0-9-]{10,}\b/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  /\bya29\.[A-Za-z0-9_-]{20,}/g,
  /\bglpat-[A-Za-z0-9_-]{20,}\b/g,
  /\bnpm_[A-Za-z0-9]{36}\b/g,
  /\bhf_[A-Za-z0-9]{30,}\b/g,
  /\bpypi-[A-Za-z0-9_-]{50,}/g,
  // Credentials embedded in URLs: scheme://user:SECRET@host
  /(\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:)[^\s@/]+(?=@)/gi,
  // Assignments: API_KEY=, STRIPE_KEY=, GH_TOKEN=, password: ..., Authorization: Bearer ...
  /((?:\b|_)(?:api[_-]?key|access[_-]?key|secret[_-]?key|private[_-]?key|[a-z0-9]+_key|token|secret|password|passwd|pwd|credentials?|authorization)\b["']?\s*[:=]\s*["']?)(?:bearer\s+|basic\s+)?[^\s"',]+/gi,
];

export type SanitizeResult =
  | { allowed: true; text: string; truncated: boolean }
  | { allowed: false; reason: string };

function redactHomePaths(text: string): string {
  return text
    .replace(/\/Users\/[^/\s"'`]+/g, "/Users/[user]")
    .replace(/\/home\/[^/\s"'`]+/g, "/home/[user]")
    .replace(/C:\\Users\\[^\\\s"'`]+/gi, String.raw`C:\Users\[user]`);
}

function applyExtraRedact(text: string): string {
  let out = text;
  for (const pattern of EXTRA_REDACT) {
    out = out.replace(pattern, (match, prefix) =>
      typeof prefix === "string" ? `${prefix}[REDACTED]` : "[REDACTED]"
    );
  }
  return out;
}

function truncate(text: string): { text: string; truncated: boolean } {
  const lines = text.split(/\r?\n/);
  let truncated = false;
  let next = text;
  if (lines.length > MAX_OUTPUT_LINES) {
    next = lines.slice(0, MAX_OUTPUT_LINES).join("\n") + "\n…[truncated]";
    truncated = true;
  }
  if (Buffer.byteLength(next, "utf8") > MAX_OUTPUT_BYTES) {
    let cut = next;
    while (Buffer.byteLength(cut, "utf8") > MAX_OUTPUT_BYTES && cut.length > 0) {
      cut = cut.slice(0, Math.floor(cut.length * 0.9));
    }
    next = `${cut}\n…[truncated]`;
    truncated = true;
  }
  return { text: next, truncated };
}

/** Deterministic gate. The harness may nominate output; this decides if ChatGPT may read it. */
export function sanitizeExecutionOutput(raw: string): SanitizeResult {
  if (HARD_REJECT.some((pattern) => pattern.test(raw))) {
    return { allowed: false, reason: "private_key" };
  }
  let text = redact(raw);
  text = applyExtraRedact(text);
  text = redactHomePaths(text);
  const { text: limited, truncated } = truncate(text);
  return { allowed: true, text: limited, truncated };
}
