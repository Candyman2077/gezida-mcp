import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { safeDownloadPath, writeNewFile } from "../src/files.js";
import { isReadEndpoint } from "../src/endpoints.js";

test("safeDownloadPath keeps output inside the root and avoids overwrite", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "gezida-mcp-"));
  try {
    const first = await safeDownloadPath(root, "report.pdf", "fallback");
    await writeNewFile(first, new Uint8Array([1, 2, 3]));
    const second = await safeDownloadPath(root, "report.pdf", "fallback");
    assert.equal(path.basename(second), "report (1).pdf");
    await assert.rejects(() => safeDownloadPath(root, "../escape.txt", "fallback"), /越出/);
    assert.deepEqual([...await readFile(first)], [1, 2, 3]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("read API whitelist is exact", () => {
  assert.equal(isReadEndpoint("/process/processDocument/querySubmitted"), true);
  assert.equal(isReadEndpoint("/process/processDocument/querySubmitted/evil"), false);
  assert.equal(isReadEndpoint("/process/processDocument/submit"), false);
});
