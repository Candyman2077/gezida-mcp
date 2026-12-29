# 格子达只读 MCP（gezida-mcp）设计文档

日期：2026-12-29
状态：已批准；v1 代码与本地人工登录辅助已实现，待真实 token/微信登录冒烟验证

## 意图与原因

用户希望 AI 助手能直接读取自己在格子达（毕业论文/设计管理系统 `co.gocheck.cn`）里提交的各类材料
（开题、中期、论文稿、附件等）、老师批注与审核结果，避免每次在对话里手动
复制粘贴内容。MCP 面向的是 AI 助手本身（用户本机 OpenCode 等客户端），不是给人点的 UI。

## 目标

- 本地 stdio MCP，工具以只读方式列出并读取“我提交的东西”。
- 通过本地人工登录辅助命令复用 token：账号密码、微信扫码、验证码和学校统一认证均由用户在浏览器窗口中完成，程序只读取成功登录后的 token。
- 输出面向 LLM 的紧凑文本（Markdown），控制体积，适合放进上下文。
- token 失效时给出明确、可操作的提示（如何刷新）。

## 非目标

- 不做提交、审批、修改、删除、上传等任何写操作。
- 不由 MCP/模型自动登录，不破解或绕过验证码；登录辅助命令只负责打开浏览器、等待用户完成认证并读取登录成功后的 token。
- 不覆盖 `www.gocheck.cn` 个人查重入口、`课程作业系统`、`抽检系统`（后续可扩展）。
- 不做查重/AIGC/格式检测的报告摘要工具（用户 2026-12-29 确认：不需要，只看自己提交的材料/报告）。
- 不做降重/绕过检测类功能。

## 反面目标（即使能跑也算失败）

- 把用户 token 打到日志或输出里。
- 一次调用把整篇文档/整页 HTML 无上限塞进上下文。
- 任何工具在参数错误时意外触发写接口。

## 约束与已确认事实（来自 2026-12-29 前端逆向）

- 前端：Vue 2 SPA，Jeecg 风格后端。
- API 基地址：`https://pm.gocheck.cn/pm-gezida`（前端常量 `baseURL`）。
- 鉴权：请求头 `X-Access-Token: <token>`。无效 token 实测返回 HTTP 200 +
  `{"code":500,"success":false,"message":"token非法无效!"}`。
- 响应包格式：`{success, message, result, code?, timestamp?}`，业务数据在 `result`。
- 登录相关接口（仅作参考，不实现）：`/user/login`、`/sys/phoneLogin`、`/cas/login`、
  `/login/SelectRole`、`/user/info/current`、`/user/logout`、`/v2/user/updateToken`。
- 已从前端 JS 发现的只读业务接口（参数待实现时对照页面请求确认）：
  - 身份/工作台：`/user/info/current`、`/personalCenter/personalInfo/studentInfo`、
    `/user/workbench/getStudentProcess`、`/user/workbench/allProcessFlow`、
    `/user/workbench/allProcessData`
  - 提交的文档：`/process/processDocument/querySubmitted`、
    `/process/processDocument/queryToSubmit`、`/process/processDocument/count`、
    `/process/processDocument/getDocumentDetail`、`/process/processDocument/querySubmitHistory`、
    `/process/processDocument/queryPostilList`、`/process/processDocument/queryPage`、
    `/process/processDocument/studentQueryArchiveFormList`
  - 预览/下载：`/process/processDocument/previewAttachment`、`/sys/common/preview/`、
    `/sys/common/downloadFileByKey`、`/check/studentCheck/downloadDocument`、
    `/check/checkReport/downloadReport`
  - 选题：`/topic/studentTopic/queryMyDeclareTopics`
- 浏览器端 token 存于前端状态（`SET_TOKEN`，持久化机制和 localStorage 键名待实现时确认）。
- 运行环境：本机有 Node v22.17.1、npm/npx、Python 3.12。

## 已考虑的路线

1. **A：Playwright 持久化浏览器 MCP** — 稳，但重，要带界面登录。
2. **B：纯 HTTP + cookie/token 复用 MCP（已选）** — 直接调后端 JSON 接口，轻、快、省上下文；
   代价是需要逆向接口和参数，token 过期需用户重新取一次。
3. **C：只读抓取命令 + 本地 Markdown** — 最简单，但非交互式。

用户明确选择 B（“要逆向咱就逆向”）。

## 设计

### 登录辅助与形态

- `npm run login`（即 `node dist/index.js --login`）启动带独立 profile 的 Chromium，用户在窗口中选择学校并完成账号密码登录或微信扫码、滑块/图片验证码、短信/统一认证。
- 登录成功后读取当前页面 `sessionStorage["Access-Token"]`，仅写入 `~/.config/gezida-mcp/config.json`；密码和二维码流程不进入 MCP 参数或 OpenCode 历史。
- MCP 本身仍只做数据查询；无 token 时正常启动，调用工具时返回配置提示。

## 形态与运行

- 独立项目目录：`gezida-mcp/`（当前目录非 git 仓库，单独子目录）。
- Node 22 + TypeScript，`@modelcontextprotocol/sdk`，stdio transport。
- 构建产物 `dist/index.js`；通过 OpenCode 的 MCP 配置以 `node dist/index.js` 启动。
- 每个工具调用一次性读配置、发请求、返回文本，无后台常驻状态。

### 配置（token 交付方式）

- 优先级：环境变量 `GEZIDA_TOKEN` > 配置文件 `~/.config/gezida-mcp/config.json`
  （`{"token": "...", "baseUrl": "可选覆盖"}`）。
- 文件权限要求 `600`（读取时若过宽仅警告）。
- 提供 `gezida-mcp login` 本地命令：启动专用 Chromium 窗口，用户手动完成账号密码/微信扫码/验证码/统一认证，程序读取 `sessionStorage["Access-Token"]` 并以 600 权限写入配置；不保存密码。
- 提供 `gezida-mcp --check` 命令行自检：调 `/user/info/current` 打印“已登录为 姓名/学号/学校”，
  不打印 token。

### HTTP 客户端

- `baseUrl` 默认 `https://pm.gocheck.cn/pm-gezida`，超时 20s（下载类 60s）。
- 统一带 `X-Access-Token`，以及浏览器 UA、`Referer: https://co.gocheck.cn/` 等常规头。
- 解析响应包；`success===false` 或 message 含“token非法无效/登录已过期”时，
  抛出统一错误，MCP 输出人类可读提示：“token 已失效，请重新登录并更新配置”。
- 错误信息不得包含 token；日志/调试输出对 token 做打码。

### 工具（v1，全部只读）

1. `gezida_whoami` — 校验登录态，返回姓名、学号、学校/院系/专业、角色。
2. `gezida_workbench` — 我的毕设流程总览：各环节（选题/开题/中期/定稿等）当前状态与待办。
3. `gezida_submissions` — 列出我提交过的文档：环节名、材料名、提交时间、状态/审批结果；
   支持按环节筛选，分页参数，默认限 20 条。
4. `gezida_submission_detail` — 指定一条提交的详情：基本信息 + 提交历史 + 老师批注/评分
   （`querySubmitHistory` + `queryPostilList`）。
5. `gezida_topics` — 我的选题申报/分配情况。
6. `gezida_download` — 按提交 ID 或文件 key 下载附件/报告到指定本地目录，返回本地路径；
   不返回文件内容本身（避免撑爆上下文）。
7. `gezida_api` — 受白名单约束的只读调试逃生口：path 必须**精确命中**内置的只读接口白名单
   （逐条列出已知查询接口，如 `/user/workbench/getStudentProcess`、
   `/process/processDocument/querySubmitted`、`/process/processDocument/getDocumentDetail` 等），
   用于页面改版或未覆盖接口时兜底。
（`gezida_check_reports` 已按用户决定移出范围。）

所有返回为紧凑 Markdown，超长截断并注明；参数用 zod 校验；非法 ID/越界路径直接报错。

### 只读保证

- 工具层只暴露查询类接口。
- `gezida_api` 不用“路径含 submit/update 等子串就拒绝”的规则（会误伤 `querySubmitted`），
  改为**显式精确白名单**：仅允许枚举出的只读查询接口路径；方法允许 GET 或 POST（Jeecg 风格
  `query*` 接口常用 POST + JSON body，实现时按真实请求确认），只读性由白名单路径保证。
- `gezida_download` 只能写入配置的下载根目录（`~/.config/gezida-mcp/config.json` 的
  `downloadDir`，默认 `~/Downloads/gezida-mcp/`）；解析真实路径后必须仍在根目录内（防 `..` 与符号链接逃逸）。
  不覆盖已有文件（自动加序号）。
- token 更新路径：v1 不做自动续期/refresh，失效即提示用户重新复制；冒烟测试时观察 token 实际有效期，
  若过短再迭代 `updateToken` 相关方案（仍不做登录/验证码自动化）。

### 逆向待办（实现时做，写入实现计划）

- 打开页面 DevTools 对照真实请求，确认每个接口的 method、query/body 参数（如 documentId、processId、
  pageNo/pageSize、businessId 等）与 `result` 字段结构。
- 确认 token 在浏览器 localStorage/sessionStorage 的具体键名，并给出稳定的复制方法。
- 确认 `querySubmitted` 与工作台接口里哪些字段是“环节/材料/状态/时间/批注”。

## 留给实现者

- 接口参数与返回字段映射、分页默认值、预览/下载的二进制处理细节。
- 项目脚手架（package.json、tsconfig、构建脚本）与 MCP 客户端配置示例。
- 测试方式：用用户真实 token 做冒烟测试（只读接口），不把 token 写入测试夹具。
