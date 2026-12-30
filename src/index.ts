#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { lazyClientFromConfig } from "./http.js";
import { createServer } from "./server.js";
import { interactiveLogin } from "./auth.js";

function printHelp(): void {
  console.log(`gezida-mcp - 格子达毕业论文/设计管理系统只读 MCP

用法：
  gezida-mcp                 启动 MCP stdio 服务（由 MCP 客户端调用）
  gezida-mcp login           打开浏览器人工登录并保存 token
  gezida-mcp check           检查当前登录态（输出姓名/学号）
  gezida-mcp --login         同 login
  gezida-mcp --check         同 check
  gezida-mcp --help          显示本帮助

环境变量：
  GEZIDA_TOKEN               直接提供 token（优先于配置文件）
  GEZIDA_BROWSER             登录时使用的 Chrome/Chromium/Edge 可执行文件路径
  GEZIDA_BROWSER_LIBS        Linux 下补充浏览器需要的动态库目录（拼入 LD_LIBRARY_PATH）
  GEZIDA_BASE_URL            覆盖主 API 基地址
  GEZIDA_DATA_BASE_URL       覆盖大数据查询 API 基地址
  GEZIDA_DOWNLOAD_DIR        覆盖附件下载目录`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0];
  if (args.includes("--help") || args.includes("-h") || command === "help") {
    printHelp();
    return;
  }
  if (args.includes("--login") || command === "login") {
    await interactiveLogin();
    return;
  }
  // 每次工具调用时再读取配置：登录/重新登录后无需重启 MCP 进程。
  const client = lazyClientFromConfig();
  if (args.includes("--check") || command === "check") {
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
