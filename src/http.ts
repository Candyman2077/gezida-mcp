import { loadConfig, type GezidaConfig } from "./config.js";
import { endpointService } from "./endpoints.js";

export type HttpMethod = "GET" | "POST";
export type ApiEnvelope<T = unknown> = {
  success?: boolean;
  message?: string;
  code?: number;
  result?: T;
  [key: string]: unknown;
};

export class GezidaError extends Error {
  constructor(message: string, public readonly status?: number) { super(message); }
}

export type FetchLike = typeof fetch;
type ConfigSource = GezidaConfig | null | (() => Promise<GezidaConfig>);

const NO_TOKEN_MESSAGE = "格子达 MCP 尚未配置 token。请设置 GEZIDA_TOKEN，或在 ~/.config/gezida-mcp/config.json 写入 {\"token\":\"...\"}。";
const TOKEN_EXPIRED_MESSAGE = "格子达 token 已失效，请重新登录后更新配置（可运行 npm run login）。";
const TOKEN_INVALID_PATTERN = /token非法无效|登录已过期|未登录|token.*失效/i;

export function isTokenInvalidMessage(message: unknown): boolean {
  return TOKEN_INVALID_PATTERN.test(String(message || ""));
}

export class GezidaClient {
  constructor(private readonly source: ConfigSource, private readonly fetcher: FetchLike = fetch) {}

  static unavailable(): GezidaClient {
    return new GezidaClient(null);
  }

  static lazy(loader: () => Promise<GezidaConfig>, fetcher: FetchLike = fetch): GezidaClient {
    return new GezidaClient(loader, fetcher);
  }

  private async resolveConfig(): Promise<GezidaConfig> {
    if (typeof this.source === "function") {
      try { return await this.source(); }
      catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (/缺少格子达 token/.test(message)) throw new GezidaError(NO_TOKEN_MESSAGE);
        throw new GezidaError(message || NO_TOKEN_MESSAGE);
      }
    }
    if (this.source) return this.source;
    throw new GezidaError(NO_TOKEN_MESSAGE);
  }

  private baseUrlFor(config: GezidaConfig, path: string): string {
    const base = endpointService(path) === "data" ? (config.dataBaseUrl || config.baseUrl) : config.baseUrl;
    return base.replace(/\/$/, "");
  }

  async request<T = unknown>(path: string, method: HttpMethod = "POST", params?: unknown, timeoutMs = 20_000): Promise<T> {
    const config = await this.resolveConfig();
    const url = new URL(this.baseUrlFor(config, path) + path);
    const init: RequestInit = {
      method,
      headers: {
        "Accept": "application/json, text/plain, */*",
        "Content-Type": "application/json;charset=UTF-8",
        "X-Access-Token": config.token,
        "Referer": "https://co.gocheck.cn/",
        "User-Agent": "gezida-mcp/0.1.0"
      },
      signal: AbortSignal.timeout(timeoutMs)
    };
    if (method === "GET" && params && typeof params === "object") {
      for (const [key, value] of Object.entries(params as Record<string, unknown>)) {
        if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
      }
    } else if (params !== undefined) {
      (init as RequestInit & { body: string }).body = JSON.stringify(params);
    }

    let response: Response;
    try { response = await this.fetcher(url, init); }
    catch (error) {
      if (error instanceof DOMException && error.name === "TimeoutError") throw new GezidaError("格子达请求超时，请稍后重试");
      throw new GezidaError(`格子达网络请求失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
    const text = await response.text();
    let payload: ApiEnvelope<T>;
    try { payload = text ? JSON.parse(text) as ApiEnvelope<T> : {}; }
    catch { throw new GezidaError(`格子达返回了无法解析的响应（HTTP ${response.status}）`, response.status); }
    if (!response.ok) throw new GezidaError(`格子达请求失败（HTTP ${response.status}）：${safeMessage(payload.message)}`, response.status);
    if (payload.code === 401 || isTokenInvalidMessage(payload.message)) {
      throw new GezidaError(TOKEN_EXPIRED_MESSAGE, response.status);
    }
    if (payload.success === false) {
      throw new GezidaError(`格子达接口返回错误：${safeMessage(payload.message)}`, response.status);
    }
    return (Object.prototype.hasOwnProperty.call(payload, "result") ? payload.result : payload) as T;
  }

  async download(path: string, params?: unknown): Promise<{ bytes: Uint8Array; contentType: string | null; filename: string | null }> {
    const config = await this.resolveConfig();
    const url = new URL(this.baseUrlFor(config, path) + path);
    if (params && typeof params === "object") for (const [key, value] of Object.entries(params as Record<string, unknown>)) {
      if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
    }
    let response: Response;
    try {
      response = await this.fetcher(url, { method: "GET", headers: { "X-Access-Token": config.token, "Referer": "https://co.gocheck.cn/", "User-Agent": "gezida-mcp/0.1.0" }, signal: AbortSignal.timeout(60_000) });
    } catch (error) { throw new GezidaError(`格子达下载失败：${error instanceof Error ? error.message : "未知错误"}`); }
    if (!response.ok) throw new GezidaError(`格子达下载失败（HTTP ${response.status}）`, response.status);
    const type = response.headers.get("content-type");
    if (type?.includes("application/json") || type?.includes("text/json")) {
      const payload = await response.json() as ApiEnvelope;
      if (isTokenInvalidMessage(payload.message)) throw new GezidaError(TOKEN_EXPIRED_MESSAGE);
      throw new GezidaError(`格子达没有返回文件：${safeMessage(payload.message)}`);
    }
    return { bytes: new Uint8Array(await response.arrayBuffer()), contentType: type, filename: filenameFromHeader(response.headers.get("content-disposition")) };
  }
}

function safeMessage(message: unknown): string { return typeof message === "string" ? message.slice(0, 300) : "未知错误"; }
function filenameFromHeader(value: string | null): string | null {
  if (!value) return null;
  const match = /filename\*?=(?:UTF-8''|\")?([^;\"]+)/i.exec(value);
  return match ? decodeURIComponent(match[1].trim()) : null;
}

export async function clientFromConfig(): Promise<GezidaClient> {
  return new GezidaClient(await loadConfig());
}

export function lazyClientFromConfig(): GezidaClient {
  return GezidaClient.lazy(loadConfig);
}
