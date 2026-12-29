import { chmod, mkdir, readFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const DEFAULT_BASE_URL = "https://pm.gocheck.cn/pm-gezida";
export const DEFAULT_DATA_BASE_URL = "https://data.gocheck.cn/pm-gezida";
export const DEFAULT_CONFIG_PATH = path.join(os.homedir(), ".config", "gezida-mcp", "config.json");
export const DEFAULT_DOWNLOAD_DIR = path.join(os.homedir(), "Downloads", "gezida-mcp");

export type GezidaConfig = {
  token: string;
  baseUrl: string;
  dataBaseUrl: string;
  downloadDir: string;
};

type ConfigFile = Partial<Pick<GezidaConfig, "token" | "baseUrl" | "dataBaseUrl" | "downloadDir">>;

export async function loadConfig(): Promise<GezidaConfig> {
  let file: ConfigFile = {};
  try {
    const raw = await readFile(DEFAULT_CONFIG_PATH, "utf8");
    file = JSON.parse(raw) as ConfigFile;
    const mode = (await stat(DEFAULT_CONFIG_PATH)).mode & 0o777;
    if ((mode & 0o077) !== 0) {
      console.error(`警告：配置文件 ${DEFAULT_CONFIG_PATH} 权限为 ${mode.toString(8)}，建议执行 chmod 600。`);
    }
  } catch (error: unknown) {
    const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
    if (code !== "ENOENT") throw new Error(`无法读取配置文件 ${DEFAULT_CONFIG_PATH}`);
  }

  const token = process.env.GEZIDA_TOKEN?.trim() || file.token?.trim();
  if (!token) {
    throw new Error(`缺少格子达 token。请设置 GEZIDA_TOKEN，或在 ${DEFAULT_CONFIG_PATH} 写入 {"token":"..."}`);
  }
  const baseUrl = (process.env.GEZIDA_BASE_URL || file.baseUrl || DEFAULT_BASE_URL).replace(/\/$/, "");
  const dataBaseUrl = (process.env.GEZIDA_DATA_BASE_URL || file.dataBaseUrl || DEFAULT_DATA_BASE_URL).replace(/\/$/, "");
  const configuredDownloadDir = process.env.GEZIDA_DOWNLOAD_DIR || file.downloadDir || DEFAULT_DOWNLOAD_DIR;
  const downloadDir = path.resolve(configuredDownloadDir.startsWith("~/") ? path.join(os.homedir(), configuredDownloadDir.slice(2)) : configuredDownloadDir);
  return { token, baseUrl, dataBaseUrl, downloadDir };
}

export async function writeConfig(values: Partial<GezidaConfig>): Promise<void> {
  const dir = path.dirname(DEFAULT_CONFIG_PATH);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const existing: ConfigFile = {};
  try { Object.assign(existing, JSON.parse(await readFile(DEFAULT_CONFIG_PATH, "utf8"))); } catch { /* first write */ }
  const body = JSON.stringify({ ...existing, ...values }, null, 2) + "\n";
  const { writeFile } = await import("node:fs/promises");
  await writeFile(DEFAULT_CONFIG_PATH, body, { mode: 0o600 });
  await chmod(DEFAULT_CONFIG_PATH, 0o600);
}
