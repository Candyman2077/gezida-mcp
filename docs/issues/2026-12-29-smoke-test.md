# 2026-12-29 真实登录冒烟测试问题记录

测试方式：`npm run login` 人工登录后，通过 MCP 工具与直接 HTTP 请求对照前端真实抓包验证。
结论：登录链路可用；`gezida_whoami` 正常；其余工具暴露出一批实现问题，已逐项修复/记录。

## 问题列表

| # | 严重度 | 现象 | 根因 | 处理 |
|---|--------|------|------|------|
| 1 | 高 | 登录后不重启 OpenCode，MCP 仍报“尚未配置 token” | `index.ts` 仅在进程启动时 `clientFromConfig()` 一次；启动时无 token 会得到永久 `unavailable()` 客户端，且不会再读配置 | 已修复：改为懒加载，每次调用读取配置，登录后无需重启 MCP |
| 2 | 高 | `gezida_submissions` / `gezida_topics` 等接口返回业务失败时，一律提示“token 已失效”，误导排查 | `http.ts` 把任意 `success:false` 都当成 token 失效 | 已修复：仅 `token非法无效/登录已过期/未登录/token.*失效` 归为登录失效，其余透传服务端 `message` |
| 3 | 高 | `gezida_topics` 报 token 失效，实际接口返回 HTTP 200 + `{"success":false,"message":"不支持POST请求方法，支持以下GET、"}` | `/topic/studentTopic/queryMyDeclareTopics` 真实方法是 GET，代码用了 POST | 已修复：改为 GET，实测可返回选题申报记录 |
| 4 | 高 | `gezida_workbench` 报 HTTP 404（`/user/workbench/getStudentProcess`） | 前端把 `getStudentProcess`、`allProcessFlow`、`allProcessData` 归为“大数据查询”，拦截器切换到 `https://data.gocheck.cn/pm-gezida`，不是主站 `https://pm.gocheck.cn/pm-gezida` | 已修复：按接口路由到 data 基地址；`getStudentProcess` 实测返回流程数据 |
| 5 | 中 | `allProcessFlow` / `allProcessData` 返回“无权限” | 这两个接口对当前 student 角色无权限，前端学生工作台实际只调 `getStudentProcess` 和 `/assistant/waitTask/list` | 已修复：工作台工具改用学生真实调用接口 |
| 6 | 高 | `gezida_submissions` 报 token 失效，实际返回“无法识别文档类型：null” | `/process/processDocument/querySubmitted` 需要 `documentType`（前端调用为 `{documentType, templateId?, pageNo, pageSize}`），原实现只传了 `pageNo/pageSize/processId/processName` | 已修复：增加 `documentType` 参数并透传；未指定时按常见环节编码逐项查询汇总（以真实 token 复测为准） |
| 7 | 中 | 登录成功拿到的 token 过一会儿失效；`--check` 报 token 已失效 | 前端在 `/login/SelectRole` 会调用 `PUT /user/selectRoleAndOrg`，服务端会轮换 token，使旧 token 失效。若登录助手在前端完成选角色前就抓取 token，或用户后开浏览器再次走选角色流程，配置里的 token 会被作废 | 部分修复：登录助手改为等待 token 稳定后再保存；文档记录不要复用配置 token 去重走前端选角色流程。待再次登录后复测 |
| 8 | 中 | 登录后需要重启 MCP，README 中已说明但体验差 | 同 #1 | 已修复并同步文档 |
| 9 | 信息 | 前端权限接口 `GET /sys/permission/getUserPermissionByToken?token=...` 会把 token 放在 URL 查询串 | 外部系统实现 | MCP 不调用该接口；日志与调试输出不得打印完整 URL 查询串或 token |
| 10 | 低 | `gezida_whoami` 输出包含大量空字段/内部字段（`shiroCacheKey` 等） | `compact` 直接展开全部字段 | 待优化：过滤空值和敏感内部字段（后续迭代） |

## 已确认的真实接口事实

- 主 API 基地址：`https://pm.gocheck.cn/pm-gezida`
- 大数据查询基地址：`https://data.gocheck.cn/pm-gezida`
- 学生工作台：
  - `GET https://data.gocheck.cn/pm-gezida/user/workbench/getStudentProcess`
  - `GET https://pm.gocheck.cn/pm-gezida/assistant/waitTask/list`
  - `GET https://pm.gocheck.cn/pm-gezida/assistant/getStudentWorkbenchWaitNum`
- 选题：`GET /topic/studentTopic/queryMyDeclareTopics`
- 提交列表：`POST /process/processDocument/querySubmitted`，body 需要 `{ documentType, templateId?, pageNo, pageSize }`
- 文档详情：`GET /process/processDocument/getDocumentDetail`（query 参数），前端原实现此处用 POST 也是错的，已修复
- 老师批注：`GET /process/processDocument/queryPostilList`（query 参数）
- 提交历史：`POST /process/processDocument/querySubmitHistory`
- 附件/表单预览：`GET /process/processDocument/previewAttachment`、`GET /process/processDocument/previewFormDocument`
- `documentType` 常见取值（与环节 code 一致）：`topic` / `task_book` / `open_report` / `literature` / `foreign_translation` / `middle_check` / `before_draft` / `papers_review` / `final_papers` / `defense_student` / `defense_audit` / `guide_record` / `mid_stage`
