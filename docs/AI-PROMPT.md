# 给 AI 助手的提示词

把下面内容直接复制给你自己的 AI 助手（OpenCode / Claude Code / Cursor 等），让它帮你安装并接入格子达只读 MCP。

## 首次安装 / 接入提示词

```text
请帮我安装并接入格子达 MCP（npm 包名 gezida-mcp）。

要求：
1. 先检查本机是否有 Node.js 20+；没有就告诉我怎么安装。
2. 运行 npx -y gezida-mcp login，打开浏览器窗口让我完成格子达登录（选学校、账号密码或微信扫码、验证码/统一认证）。
   如果提示找不到浏览器，告诉我需要设置 GEZIDA_BROWSER 指向本机 Chrome/Chromium/Edge 的可执行文件。
3. 运行 npx -y gezida-mcp check，确认输出“已登录为 姓名（学号）”。
   不要打印、上传或提交 token 和 ~/.config/gezida-mcp/config.json。
4. 在我的 MCP 客户端配置里添加本地 stdio MCP：
   通用客户端：
   {
     "mcpServers": {
       "gezida": {
         "command": "npx",
         "args": ["-y", "gezida-mcp"]
       }
     }
   }
   如果我用的是 OpenCode，请把下面内容加到 opencode.jsonc 的 mcp 字段：
   {
     "mcp": {
       "gezida": {
         "type": "local",
         "enabled": true,
         "command": ["npx", "-y", "gezida-mcp"]
       }
     }
   }
5. 重启/刷新客户端后，调用 gezida_whoami 验证能返回我的格子达姓名和学号。

说明：
- 这个 MCP 是只读的，只能查毕设流程、待办、选题、已提交材料、提交详情、老师批注和附件下载，不能提交、审批或修改任何内容。
- 如果之后提示 token 失效，重新运行 npx -y gezida-mcp login 即可，不需要重启 MCP。
- 不要把保存下来的 token 再拿去走格子达网页的“选角色”流程，否则旧 token 会失效。
```

## 日常使用提示词

```text
用格子达 MCP 看一下我现在毕设到哪个阶段了，有哪些待办？任务书和开题报告通过了吗？
```

```text
用格子达 MCP 列出我已提交的过程文档，哪些审批通过、哪些还没提交？
```

```text
用格子达 MCP 读取我的开题报告详情、提交历史和老师批注。
```

```text
用格子达 MCP 看一下我的选题申报和分配情况。
```

```text
用格子达 MCP 把任务书附件下载到本地，并告诉我保存路径。
```
