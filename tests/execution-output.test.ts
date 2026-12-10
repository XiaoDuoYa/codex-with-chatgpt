import { afterEach, describe, expect, it } from "vitest";
import { sanitizeExecutionOutput, MAX_OUTPUT_LINES } from "../src/execution/sanitize.js";
import { listExecutionOutputs, readExecutionOutput, saveExecutionOutput } from "../src/execution/output.js";
import { cleanup, isolateStateDir } from "./helpers.js";

describe("sanitizeExecutionOutput", () => {
  it("redacts bearer tokens and pairing-code shaped strings", () => {
    const result = sanitizeExecutionOutput(
      "Authorization: Bearer c2c_at_abcdefghijklmnopqrstuv\ncode ABCD-EFGH failed"
    );
    expect(result.allowed).toBe(true);
    if (result.allowed) {
      expect(result.text).not.toMatch(/c2c_at_/);
      expect(result.text).toContain("[REDACTED]");
      expect(result.text).not.toContain("ABCD-EFGH");
    }
  });

  it("redacts common provider key formats", () => {
    const secrets = [
      "sk_" + "live_51H8abcdEFGHijklMNOPqrstUV",
      "rk_" + "live_abcdefghijklmnopqrstuvwx",
      "sk-proj-" + "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789",
      "sk-svcacct-" + "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789",
      "sk-ant-api03-" + "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789",
      "eyJhbGciOiJIUzI1NiJ9." + "eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV",
      "gho_" + "B".repeat(36),
      "glpat-" + "C".repeat(20),
      "npm_" + "D".repeat(36),
      "hf_" + "E".repeat(34),
    ];
    const result = sanitizeExecutionOutput(secrets.map((s, i) => `value${i} ${s}`).join("\n"));
    expect(result.allowed).toBe(true);
    if (result.allowed) for (const s of secrets) expect(result.text).not.toContain(s);
  });

  it("redacts *_KEY / *_TOKEN assignments and URL credentials", () => {
    const result = sanitizeExecutionOutput(
      [
        "STRIPE_KEY=rk_" + "live_abcdefghijklmnopqrstuvwx",
        "AWS_SECRET_ACCESS_KEY=" + "wJalrXUtnFEMIK7MDENGbPxRfiCYzzzzzzzzzzzz",
        "GH_TOKEN=abcdEFGH1234",
        "authorization: Basic dXNlcjpwYXNzd29yZA==",
        "remote: https://user:hunter2secret@github.com/o/r.git",
      ].join("\n")
    );
    expect(result.allowed).toBe(true);
    if (result.allowed) {
      for (const s of ["live_abcdefghij", "wJalrXUtnFEMIK7MDENG", "abcdEFGH1234", "dXNlcjpwYXNzd29yZA", "hunter2secret"]) {
        expect(result.text).not.toContain(s);
      }
      expect(result.text).toContain("https://user:[REDACTED]@github.com/o/r.git");
    }
  });

  it("does not redact ordinary log lines", () => {
    const benign = [
      "task-runner-integration-suite-v2 passed",
      "risk_assessment_module ok",
      "primary key: user_id",
      "Using cache key: node-modules-abc",
      "keyboard=us",
    ].join("\n");
    const result = sanitizeExecutionOutput(benign);
    expect(result.allowed).toBe(true);
    if (result.allowed) expect(result.text).toBe(benign);
  });

  it("rejects private keys entirely", () => {
    const result = sanitizeExecutionOutput("oops\n-----BEGIN RSA PRIVATE KEY-----\nMIIE\n-----END RSA PRIVATE KEY-----");
    expect(result.allowed).toBe(false);
    if (!result.allowed) expect(result.reason).toBe("private_key");
  });

  it("rejects PGP private key blocks", () => {
    const result = sanitizeExecutionOutput("-----BEGIN PGP PRIVATE KEY BLOCK-----\nversion\n-----END PGP PRIVATE KEY BLOCK-----");
    expect(result.allowed).toBe(false);
  });

  it("redacts home paths", () => {
    const result = sanitizeExecutionOutput("wrote /Users/alice/proj/src/a.ts");
    expect(result.allowed).toBe(true);
    if (result.allowed) {
      expect(result.text).not.toContain("/Users/alice");
      expect(result.text).toContain("/Users/[user]");
    }
  });

  it("truncates giant logs", () => {
    const raw = Array.from({ length: MAX_OUTPUT_LINES + 50 }, (_, i) => `line ${i}`).join("\n");
    const result = sanitizeExecutionOutput(raw);
    expect(result.allowed).toBe(true);
    if (result.allowed) {
      expect(result.truncated).toBe(true);
      expect(result.text.split("\n").length).toBeLessThanOrEqual(MAX_OUTPUT_LINES + 2);
    }
  });
});

describe("execution output store", () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs) cleanup(dir);
    dirs.length = 0;
    delete process.env.C2C_STATE_DIR;
  });

  it("stores readable output and hides restricted bodies", () => {
    dirs.push(isolateStateDir());
    const okItem = saveExecutionOutput("ws1", {
      command: "pnpm test",
      raw: "2 failed\nAssertionError: expected 1 to be 2",
      exitCode: 1,
      taskId: "c2c_aa",
      iteration: 3,
    });
    expect(okItem.allowed).toBe(true);
    const listed = listExecutionOutputs("ws1");
    expect(listed.some((item) => item.id === okItem.id && item.allowed)).toBe(true);
    const read = readExecutionOutput("ws1", okItem.id);
    expect(read.ok).toBe(true);
    if (read.ok) expect(read.text).toContain("AssertionError");

    const blocked = saveExecutionOutput("ws1", {
      command: "cat key",
      raw: "-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----",
      exitCode: 0,
    });
    expect(blocked.allowed).toBe(false);
    const denied = readExecutionOutput("ws1", blocked.id);
    expect(denied).toEqual({ ok: false, error: "OUTPUT_RESTRICTED" });
  });

  it("redacts token-shaped text in the stored command", () => {
    dirs.push(isolateStateDir());
    const item = saveExecutionOutput("ws1", {
      command: "curl -H Bearer c2c_at_abcdefghijklmnopqrstuv",
      raw: "ok",
      exitCode: 0,
    });
    expect(item.command).not.toMatch(/c2c_at_/);
    expect(item.command).toContain("[REDACTED]");
  });
});
