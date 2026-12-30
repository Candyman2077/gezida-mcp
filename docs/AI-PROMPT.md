# 给 AI 助手的提示词

把下面内容复制给 AI 助手即可安装并使用格子达只读 MCP。

## 安装 / 接入提示词

```text
请帮我安装并使用格子达 MCP（gezida-mcp）。

先运行：
npx -y gezida-mcp login

然后把下面配置加入我的 MCP 客户端（OpenCode 请使用 mcp 字段）：
{
  "mcpServers": {
    "gezida": {
      "command": "npx",
      "args": ["-y", "gezida-mcp"]
    }
  }
}

重启客户端后调用 gezida_whoami 验证。该 MCP 为只读工具；如提示 token 失效，重新运行 login 即可。
```

OpenCode 用户可把配置替换为：

```json
{
  "mcp": {
    "gezida": {
      "type": "local",
      "command": ["npx", "-y", "gezida-mcp"]
    }
  }
}
```

## 日常使用提示词

```text
用格子达 MCP 看一下我现在的毕设进度和待办。
```

```text
用格子达 MCP 列出我提交的过程文档和老师批注。
```
