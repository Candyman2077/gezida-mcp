import { spawn, type ChildProcess } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { existsSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DEFAULT_CONFIG_PATH, DEFAULT_DOWNLOAD_DIR, writeConfig } from "./config.js";

const LOGIN_URL = "https://co.gocheck.cn/";
const DEBUG_PORT = Number(process.env.GEZIDA_BROWSER_PORT || 9222);
const PROFILE_DIR = path.join(os.homedir(), ".config", "gezida-mcp", "browser-profile");

type BrowserInfo = { executable: string; source: "env" | "system" | "playwright" };

export async function interactiveLogin(): Promise<void> {
  const browserInfo = process.env.GEZIDA_BROWSER
    ? { executable: process.env.GEZIDA_BROWSER, source: "env" as const }
    : findBrowser();
  if (!browserInfo) {
    throw new Error("找不到 Chrome/Chromium/Edge。请安装系统浏览器，或设置 GEZIDA_BROWSER=/浏览器可执行文件路径。");
  }
  await mkdir(PROFILE_DIR, { recursive: true, mode: 0o700 });
  const browser = spawn(browserInfo.executable, [
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${PROFILE_DIR}`,
    "--no-first-run",
    "--no-default-browser-check",
    LOGIN_URL
  ], { stdio: ["ignore", "ignore", "pipe"], env: buildBrowserEnv(browserInfo) });
  let stderr = "";
  let spawnError = "";
  browser.stderr?.on("data", (chunk: Buffer | string) => {
    stderr = (stderr + String(chunk)).slice(-4000);
  });
  browser.once("error", (error) => { spawnError = error.message; });
  try {
    console.log("已打开格子达登录窗口。请在窗口中选择学校，使用账号密码或微信扫码登录，并完成验证码。程序会等待登录成功。\n");
    const token = await waitForToken(browser, () => spawnError || stderr);
    await writeConfig({ token, downloadDir: DEFAULT_DOWNLOAD_DIR });
    console.log(`登录成功，token 已保存到 ${DEFAULT_CONFIG_PATH}。密码不会保存。`);
  } finally {
    browser.kill();
  }
}

async function waitForToken(browser: ChildProcess, getDiagnostics: () => string): Promise<string> {
  const deadline = Date.now() + 10 * 60 * 1000;
  let candidate = "";
  let candidateSince = 0;
  while (Date.now() < deadline) {
    if (browser.exitCode !== null) {
      const detail = summarizeBrowserError(getDiagnostics());
      throw new Error(`登录浏览器提前退出${detail ? `：${detail}` : ""}\n请检查浏览器是否可用，或设置 GEZIDA_BROWSER 指向系统 Chrome/Chromium/Edge 的可执行文件。`);
    }
    try {
      const pages = await jsonRequest(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      for (const page of pages as Array<{ type?: string; webSocketDebuggerUrl?: string }>) {
        if (page.type !== "page" || !page.webSocketDebuggerUrl) continue;
        const state = await readPageAuth(page.webSocketDebuggerUrl);
        if (!state?.token) continue;
        const stillSelecting = /\/login\b|\/SelectRole\b/i.test(state.href);
        if (stillSelecting || state.token !== candidate) {
          candidate = state.token;
          candidateSince = Date.now();
          continue;
        }
        // 等待前端完成选角色等可能轮换 token 的流程，token 连续 3 秒不变才保存。
        if (Date.now() - candidateSince >= 3000) return candidate;
      }
    } catch { /* 浏览器尚未启动调试端口，继续等待 */ }
    await sleep(1000);
  }
  throw new Error("等待登录超过 10 分钟。请重新运行 gezida-mcp login。");
}

async function readPageAuth(wsUrl: string): Promise<{ token: string; href: string } | null> {
  const socket = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map<number, (value: unknown) => void>();
  const open = new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve());
    socket.addEventListener("error", () => reject(new Error("无法连接浏览器调试接口")));
  });
  socket.addEventListener("message", (event) => {
    try {
      const message = JSON.parse(String(event.data)) as { id?: number; result?: unknown };
      if (message.id) pending.get(message.id)?.(message.result);
    } catch { /* 忽略浏览器事件 */ }
  });
  try {
    await open;
    const result = await command(socket, pending, nextId++, "Runtime.evaluate", {
      expression: "(function(){return {token: sessionStorage.getItem('Access-Token') || localStorage.getItem('Access-Token') || '', href: location.href};})()",
      returnByValue: true
    }) as { result?: { value?: unknown } };
    const value = result?.result?.value as { token?: unknown; href?: unknown } | undefined;
    const token = typeof value?.token === "string" ? value.token.trim() : "";
    const href = typeof value?.href === "string" ? value.href : "";
    return token ? { token, href } : null;
  } finally { socket.close(); }
}

function command(socket: WebSocket, pending: Map<number, (value: unknown) => void>, id: number, method: string, params: unknown): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error("浏览器调试命令超时")); }, 5000);
    pending.set(id, (value) => { clearTimeout(timer); resolve(value); });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function jsonRequest(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}
function sleep(ms: number): Promise<void> { return new Promise((resolve) => setTimeout(resolve, ms)); }
export function summarizeBrowserError(raw: string): string {
  const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const relevant = lines.filter((line) => /error|lib|shared|librar|cannot|failed|denied|missing|not found/i.test(line));
  const picked = (relevant.length ? relevant : lines).slice(-3).join(" | ");
  const hint = /error while loading shared libraries|libnspr4|libnss3/i.test(raw)
    ? "（浏览器缺少系统依赖库；可运行 npx playwright install-deps chromium，或设置 GEZIDA_BROWSER 指向系统 Chrome/Chromium/Edge）"
    : "";
  return `${picked.slice(0, 500)}${hint}`;
}

function buildBrowserEnv(info: BrowserInfo): NodeJS.ProcessEnv {
  const env = { ...process.env };
  if (process.platform !== "linux") return env;
  const libDirs = (info.source === "playwright" || info.source === "env")
    ? [
        process.env.GEZIDA_BROWSER_LIBS,
        path.join(os.homedir(), ".local/share/pw-deps/root/usr/lib/x86_64-linux-gnu"),
        path.join(os.homedir(), ".local/share/pw-deps/root/usr/lib/aarch64-linux-gnu")
      ].filter((dir): dir is string => typeof dir === "string" && dir.length > 0 && existsSync(dir))
    : [];
  if (libDirs.length) env.LD_LIBRARY_PATH = [...libDirs, env.LD_LIBRARY_PATH].filter(Boolean).join(":");
  return env;
}

function findBrowser(): BrowserInfo | null {
  const binaries = [
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/microsoft-edge",
    "/snap/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
  ];
  if (process.platform === "win32") {
    const roots = [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter((item): item is string => Boolean(item));
    for (const root of roots) {
      binaries.push(
        path.join(root, "Google", "Chrome", "Application", "chrome.exe"),
        path.join(root, "Chromium", "Application", "chrome.exe"),
        path.join(root, "Microsoft", "Edge", "Application", "msedge.exe")
      );
    }
  }
  for (const candidate of binaries) if (candidate && existsSync(candidate)) return { executable: candidate, source: "system" };

  // Linux 上常见的 Playwright 自带 Chromium（~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome）
  try {
    const cacheDir = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.homedir(), ".cache", "ms-playwright");
    for (const entry of readdirSync(cacheDir).filter((name) => name.startsWith("chromium-")).sort().reverse()) {
      for (const sub of ["chrome-linux64/chrome", "chrome-linux/chrome"]) {
        const candidate = path.join(cacheDir, entry, sub);
        if (existsSync(candidate)) return { executable: candidate, source: "playwright" };
      }
    }
  } catch { /* 目录不存在或无权限 */ }
  return null;
}
