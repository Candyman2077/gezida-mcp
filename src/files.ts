import { access, mkdir, open, realpath } from "node:fs/promises";
import path from "node:path";
import { GezidaError } from "./http.js";

export async function safeDownloadPath(root: string, requestedName: string | undefined, fallbackName: string): Promise<string> {
  await mkdir(root, { recursive: true, mode: 0o700 });
  const rootReal = await realpath(root);
  const name = requestedName?.trim() || fallbackName;
  if (path.isAbsolute(name) || name.includes("\\")) throw new GezidaError("下载文件名必须是下载目录内的相对路径。");
  const target = path.resolve(rootReal, name);
  if (target === rootReal || !target.startsWith(rootReal + path.sep)) throw new GezidaError("下载路径越出配置的下载目录。");
  const parent = path.dirname(target);
  await mkdir(parent, { recursive: true, mode: 0o700 });
  const parentReal = await realpath(parent);
  if (parentReal !== rootReal && !parentReal.startsWith(rootReal + path.sep)) throw new GezidaError("下载路径包含越出下载目录的符号链接。");
  return unusedPath(target);
}

async function unusedPath(target: string): Promise<string> {
  try { await access(target); } catch (error: unknown) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return target;
    throw error;
  }
  const ext = path.extname(target);
  const stem = target.slice(0, target.length - ext.length);
  for (let i = 1; i < 10_000; i++) {
    const candidate = `${stem} (${i})${ext}`;
    try { await access(candidate); } catch (error: unknown) {
      if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return candidate;
    }
  }
  throw new GezidaError("下载目录中同名文件过多，无法选择安全文件名。");
}

export async function writeNewFile(filePath: string, data: Uint8Array): Promise<void> {
  const handle = await open(filePath, "wx", 0o600);
  try { await handle.writeFile(data); } finally { await handle.close(); }
}
