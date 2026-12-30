import test from "node:test";
import assert from "node:assert/strict";
import { summarizeBrowserError } from "../src/auth.js";

test("browser stderr is surfaced with an actionable hint when shared libraries are missing", () => {
  const raw = "chrome: error while loading shared libraries: libnspr4.so: cannot open shared object file: No such file or directory";
  const summary = summarizeBrowserError(raw);
  assert.match(summary, /libnspr4\.so/);
  assert.match(summary, /npx playwright install-deps chromium/);
});

test("browser stderr keeps a short useful message for other launch failures", () => {
  const summary = summarizeBrowserError("Failed to launch browser: display is not available\nsome noise\nmore noise");
  assert.match(summary, /display is not available/);
  assert.ok(summary.length <= 600);
});
