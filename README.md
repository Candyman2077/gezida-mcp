# gezida-mcp

[![npm version](https://img.shields.io/npm/v/gezida-mcp)](https://www.npmjs.com/package/gezida-mcp)

格子达毕业论文/设计管理系统的本地只读 MCP。它通过 `X-Access-Token` 调用格子达接口，只读取当前用户的毕设流程、待办、选题、已提交材料、提交详情、老师批注，并把附件下载到受控的本地目录。

所有工具只读，不提供提交、审批、修改、删除、上传等写操作。

## 快速开始（通过 npm / npx，推荐）

已发布到 npm：[gezida-mcp](https://www.npmjs.com/package/gezida-mcp)。需要 Node.js 20+，以及本机安装的 Chrome/Chromium（用于首次人工登录）。

也可以全局安装后直接使用 `gezida-mcp` 命令：

```bash
npm install -g gezida-mcp
gezida-mcp login
gezida-mcp check
```

### 1. 登录一次

```bash
npx -y gezida-mcp login
```

也可以写成 `npx -y gezida-mcp --login`。命令会打开一个专用浏览器窗口，由你完成选学校、账号密码或微信扫码、验证码/统一认证；登录成功后程序自动把 token 写入 `~/.config/gezida-mcp/config.json`，不会保存密码。

如果找不到浏览器，可以指定路径：

```bash
GEZIDA_BROWSER=/path/to/chrome npx -y gezida-mcp login
```

### 2. 检查登录态

```bash
npx -y gezida-mcp check
```

只输出姓名/学号，不输出 token。看到 `已登录为 姓名（学号）` 即成功。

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

重启/刷新客户端后即可使用。后续如果提示 token 失效，重新运行一次 `npx -y gezida-mcp login` 即可，无需重启 MCP。

> 注意：登录后不要拿配置里的 token 再走格子达网页 `/login/SelectRole` 选角色流程，前端调用 `user/selectRoleAndOrg` 会轮换 token 使旧 token 失效。

## 提供的 MCP 工具

- `gezida_whoami`：当前登录用户（姓名/学号/学校/院系/专业/角色）。
- `gezida_workbench`：毕设流程、环节状态、待办。
- `gezida_submissions`：我已提交的过程文档汇总；可传 `documentType` 筛选（如 `THESIS_PROPOSAL`、`ASSIGNMENT_BOOK`、`MIDTERM_INSPECTION`、`LITERATURE_REVIEW`、`FOREIGN_BOOK`，也支持 `open_report`、`task_book` 等别名）。
- `gezida_submission_detail`：指定一条提交的详情、提交历史和老师批注，需要 `documentType` + `businessId`（或 `documentId`）。
- `gezida_topics`：我的选题申报/分配情况。
- `gezida_download`：下载附件或报告到配置的下载目录，返回本地路径；不会输出文件内容，也不会覆盖已有文件。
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
- `GEZIDA_BROWSER`：登录时使用的 Chrome/Chromium 可执行文件路径。
- `GEZIDA_BASE_URL`：覆盖主 API 基地址（默认 `https://pm.gocheck.cn/pm-gezida`）。
- `GEZIDA_DATA_BASE_URL`：覆盖大数据查询基地址（默认 `https://data.gocheck.cn/pm-gezida`）。
- `GEZIDA_DOWNLOAD_DIR`：覆盖附件下载目录。

MCP 每次调用都会重新读取配置，登录或重新登录后无需重启客户端。

## 说明

- 工作台的大数据类查询接口（如 `getStudentProcess`）走 `https://data.gocheck.cn/pm-gezida`，其余走主站 `https://pm.gocheck.cn/pm-gezida`，客户端会按接口自动选择。
- 登录命令不作为 MCP 工具暴露，避免账号密码或扫码流程进入对话历史。
- 服务不会自动破解验证码，也不会调用提交/审批/修改/删除/上传接口。
- 真实登录冒烟测试发现的问题记录在 `docs/issues/2026-12-29-smoke-test.md`。
