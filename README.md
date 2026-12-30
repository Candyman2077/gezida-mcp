# gezida-mcp

[![npm version](https://img.shields.io/npm/v/gezida-mcp)](https://www.npmjs.com/package/gezida-mcp)

格子达毕业论文/设计管理系统的本地只读 MCP。它通过 `X-Access-Token` 调用格子达接口，只读取当前用户的毕设流程、待办、选题、已提交材料、提交详情、老师批注，并把附件下载到受控的本地目录。

所有工具只读，不提供提交、审批、修改、删除、上传等写操作；登录辅助命令会打开浏览器由你人工完成登录，不保存账号密码。

## 功能

- 查看当前登录用户（姓名、学号、学校、院系、专业、角色）
- 查看毕设流程、各环节状态和待办任务
- 查看我的选题申报/分配情况
- 查看我已提交的过程文档（任务书、开题报告、文献综述、外文译文、中期检查等）
- 查看某条提交的详情、提交历史、老师批注和参考文献
- 下载附件或报告到本地下载目录
- 提供受精确白名单保护的只读调试接口

## 快速开始（通过 npm / npx，推荐）

已发布到 npm：[gezida-mcp](https://www.npmjs.com/package/gezida-mcp)。

前置条件：

- Node.js 20+
- 本机已安装 Chrome / Chromium / Edge（用于首次人工登录格子达）

### 1. 登录一次格子达

```bash
npx -y gezida-mcp login
```

也可以写成 `npx -y gezida-mcp --login`。

命令会打开一个专用浏览器窗口，由你完成选学校、账号密码或微信扫码、验证码/统一认证；登录成功后程序自动把 token 写入 `~/.config/gezida-mcp/config.json`（权限 600），不会保存密码。

如果程序找不到浏览器，可以手动指定路径：

```bash
GEZIDA_BROWSER=/path/to/chrome npx -y gezida-mcp login
```

也可以全局安装后直接使用：

```bash
npm install -g gezida-mcp
gezida-mcp login
gezida-mcp check
```

### 2. 检查登录态

```bash
npx -y gezida-mcp check
```

只输出姓名/学号，不输出 token。看到 `已登录为 姓名（学号）` 即登录成功。

### 3. 配置 MCP 客户端

通用 stdio MCP 客户端配置（Claude Code、Cursor 等）：

```json
{
  "mcpServers": {
    "gezida": {
      "command": "npx",
      "args": ["-y", "gezida-mcp"]
    }
  }
}
```

OpenCode（`opencode.jsonc` 的 `mcp` 字段）：

```json
{
  "mcp": {
    "gezida": {
      "type": "local",
      "enabled": true,
      "command": ["npx", "-y", "gezida-mcp"]
    }
  }
}
```

保存配置后重启/刷新客户端，即可在对话中让 AI 调用格子达工具。

> 如果客户端提示找不到命令或首次 npx 询问是否安装，请在 `args` 里保留 `-y`，或先全局安装 `npm install -g gezida-mcp` 后把 `command`/`args` 改成 `["gezida-mcp"]`。

## 日常怎么用

配置好 MCP 后，直接用自然语言问 AI 即可，例如：

- “用格子达 MCP 看一下我现在毕设到哪个阶段了，有哪些待办？”
- “帮我列一下我已提交的过程文档，哪些已经审批通过、哪些还没提交？”
- “读一下我的开题报告详情、提交历史和老师批注。”
- “看一下我的选题申报和分配情况。”
- “把任务书的附件下载到本地。”
- “调用格子达 MCP 的 gezida_whoami，确认现在登录的是谁。”

## 给 AI 助手的提示词

如果你要把这个 MCP 推荐给别人，可以让对方把下面这段直接发给自己的 AI 助手（也可以使用 [`docs/AI-PROMPT.md`](https://github.com/Candyman2077/gezida-mcp/blob/main/docs/AI-PROMPT.md)）：

```text
请帮我安装并接入格子达 MCP（npm 包名 gezida-mcp）。

要求：
1. 先检查本机是否有 Node.js 20+；没有就告诉我怎么安装。
2. 运行 npx -y gezida-mcp login，打开浏览器窗口让我完成格子达登录（选学校、账号密码或微信扫码、验证码/统一认证）。如果提示找不到浏览器，告诉我需要设置 GEZIDA_BROWSER 指向本机 Chrome/Chromium/Edge 的可执行文件。
3. 运行 npx -y gezida-mcp check，确认输出“已登录为 姓名（学号）”。不要打印、上传或提交 token 和 ~/.config/gezida-mcp/config.json。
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

安好后可以继续对它说：

```text
用格子达 MCP 看一下我现在毕设到哪个阶段了，有哪些待办？任务书和开题报告通过了吗？
```

## 提供的 MCP 工具

- `gezida_whoami`：当前登录用户（姓名/学号/学校/院系/专业/角色）。
- `gezida_workbench`：毕设流程、环节状态、待办。
- `gezida_submissions`：我已提交的过程文档汇总；可传 `documentType` 筛选（如 `THESIS_PROPOSAL`、`ASSIGNMENT_BOOK`、`MIDTERM_INSPECTION`、`LITERATURE_REVIEW`、`FOREIGN_BOOK`，也支持 `open_report`、`task_book` 等别名）。
- `gezida_submission_detail`：指定一条提交的详情、提交历史和老师批注，需要 `documentType` + `businessId`（或 `documentId`）。
- `gezida_topics`：我的选题申报/分配情况。
- `gezida_download`：下载附件或报告到配置的下载目录（默认 `~/Downloads/gezida-mcp`），返回本地路径；不会输出文件内容，也不会覆盖已有文件。
- `gezida_api`：受精确白名单保护的只读调试接口。

## 从源码安装（开发者）

在 `gezida-mcp` 目录执行：

```bash
npm install
npm run build
npm run login   # 或 node dist/index.js login
npm run check   # 或 node dist/index.js check
```

MCP 客户端也可以直接指向本地构建产物：

```json
{
  "mcpServers": {
    "gezida": {
      "command": "node",
      "args": ["/绝对路径/gezida-mcp/dist/index.js"]
    }
  }
}
```

## 配置与手动设置 token

配置优先级：环境变量 `GEZIDA_TOKEN` > 配置文件 `~/.config/gezida-mcp/config.json`。

也可以手动从浏览器 DevTools 的 Network 请求头复制 `X-Access-Token`，写入配置文件：

```bash
mkdir -p ~/.config/gezida-mcp
chmod 700 ~/.config/gezida-mcp
cat > ~/.config/gezida-mcp/config.json <<'JSON'
{
  "token": "把 token 写在这里",
  "downloadDir": "~/Downloads/gezida-mcp"
}
JSON
chmod 600 ~/.config/gezida-mcp/config.json
```

可用环境变量：

- `GEZIDA_TOKEN`：直接提供 token。
- `GEZIDA_BROWSER`：登录时使用的 Chrome/Chromium/Edge 可执行文件路径。
- `GEZIDA_BASE_URL`：覆盖主 API 基地址（默认 `https://pm.gocheck.cn/pm-gezida`）。
- `GEZIDA_DATA_BASE_URL`：覆盖大数据查询基地址（默认 `https://data.gocheck.cn/pm-gezida`）。
- `GEZIDA_DOWNLOAD_DIR`：覆盖附件下载目录。

MCP 每次调用都会重新读取配置，登录或重新登录后无需重启客户端。

## 常见问题

**提示找不到 Chrome/Chromium/Edge**

设置 `GEZIDA_BROWSER` 指向浏览器可执行文件，例如：

```bash
GEZIDA_BROWSER="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npx -y gezida-mcp login
```

Windows 可在 PowerShell 中先执行：

```powershell
$env:GEZIDA_BROWSER="C:\Program Files\Google\Chrome\Application\chrome.exe"
npx -y gezida-mcp login
```

**提示 token 已失效或登录已过期**

重新运行 `npx -y gezida-mcp login` 即可，不需要重启 MCP。

**MCP 客户端里看不到工具**

确认客户端配置保存后已重启/刷新；确认 `npx -y gezida-mcp --help` 能正常输出；检查客户端日志是否因为网络问题导致第一次下载 npm 包失败。

**登录后过一会儿 token 又失效**

不要在登录成功后拿配置里的 token 再走格子达网页的 `/login/SelectRole` 选角色流程，前端调用 `user/selectRoleAndOrg` 会轮换 token 使旧 token 失效。遇到失效重新 `login` 一次即可。

## 说明

- 工作台的大数据类查询接口（如 `getStudentProcess`）走 `https://data.gocheck.cn/pm-gezida`，其余走主站 `https://pm.gocheck.cn/pm-gezida`，客户端会按接口自动选择。
- 登录命令不作为 MCP 工具暴露，避免账号密码或扫码流程进入对话历史。
- 服务不会自动破解验证码，也不会调用提交/审批/修改/删除/上传接口。
- token 与配置文件只保存在本机，不会上传；`~/.config/gezida-mcp/config.json` 不应提交到 git。
- 真实登录冒烟测试发现的问题记录在 `docs/issues/2026-12-29-smoke-test.md`。
