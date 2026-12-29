#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { lazyClientFromConfig } from "./http.js";
import { createServer } from "./server.js";
import { interactiveLogin } from "./auth.js";

async function main(): Promise<void> {
  if (process.argv.includes("--login")) {
    await interactiveLogin();
    return;
  }
  // 每次工具调用时再读取配置：登录/重新登录后无需重启 MCP 进程。
  const client = lazyClientFromConfig();
  if (process.argv.includes("--check")) {
    const data = await client.request<Record<string, unknown>>("/user/info/current", "GET");
    const name = data?.realname || data?.name || data?.username || "未知用户";
    const studentNo = data?.studentNo || data?.studentNumber || data?.username;
    console.log(`已登录为 ${String(name)}${studentNo ? `（${String(studentNo)}）` : ""}`);
    return;
  }
  const server = createServer(client);
  await server.connect(new StdioServerTransport());
}

main().catch((error) => { console.error(error instanceof Error ? error.message : "启动失败"); process.exitCode = 1; });
