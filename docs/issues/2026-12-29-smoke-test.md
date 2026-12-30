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
| 6 | 高 | `gezida_submissions` 报 token 失效，实际返回“无法识别文档类型：null”；补 `querySubmitted` 参数后又报“操作失败” | 学生“过程文档管理”真实接口是 `POST /process/processDocument/getDocumentByUser {documentType}`，不是 `querySubmitted`；`documentType` 是大写枚举 `ASSIGNMENT_BOOK/THESIS_PROPOSAL/LITERATURE_REVIEW/FOREIGN_BOOK/MIDTERM_INSPECTION/ARCHIVE_FORM/GUIDE_RECORD`，不是环节小写 code | 已修复并实测：`gezida_submissions` 改调 `getDocumentByUser` 逐项汇总，返回任务书/开题报告审批通过、其余未提交等真实数据；保留中文/小写别名解析 |
| 7 | 中 | 登录成功拿到的 token 过一会儿失效；`--check` 报 token 已失效 | 前端在 `/login/SelectRole` 会调用 `PUT /user/selectRoleAndOrg`，服务端会轮换 token，使旧 token 失效。若登录助手在前端完成选角色前就抓取 token，或用户后开浏览器再次走选角色流程，配置里的 token 会被作废 | 部分修复：登录助手改为等待 token 稳定后再保存；文档记录不要复用配置 token 去重走前端选角色流程。待再次登录后复测 |
| 8 | 中 | 登录后需要重启 MCP，README 中已说明但体验差 | 同 #1 | 已修复并同步文档 |
| 9 | 信息 | 前端权限接口 `GET /sys/permission/getUserPermissionByToken?token=...` 会把 token 放在 URL 查询串 | 外部系统实现 | MCP 不调用该接口；日志与调试输出不得打印完整 URL 查询串或 token |
| 10 | 低 | `gezida_whoami` 输出包含大量空字段/内部字段（`shiroCacheKey` 等） | `compact` 直接展开全部字段 | 待优化：过滤空值和敏感内部字段（后续迭代） |
| 11 | 高 | `login` 在无系统 Chrome/Chromium 的环境下回退到 Playwright 自带 Chromium 后立即退出，只提示“浏览器提前退出” | 回退到 Playwright Chromium 时未注入 Playwright 依赖库的 `LD_LIBRARY_PATH`（本机为 `~/.local/share/pw-deps/root/usr/lib/x86_64-linux-gnu`，缺 `libnspr4.so`）；且 `spawn` 使用 `stdio: "ignore"` 丢弃了浏览器 stderr，真实错误被掩盖 | 已修复：回退到 Playwright/自定义浏览器时自动补充 `GEZIDA_BROWSER_LIBS` 或 `~/.local/share/pw-deps/...` 运行库路径；捕获 stderr 并在提前退出时输出真实原因和解决提示（安装 Playwright 依赖或设置 `GEZIDA_BROWSER`） |

## 已确认的真实接口事实

- 主 API 基地址：`https://pm.gocheck.cn/pm-gezida`
- 大数据查询基地址：`https://data.gocheck.cn/pm-gezida`
- 学生工作台：
  - `GET https://data.gocheck.cn/pm-gezida/user/workbench/getStudentProcess`
  - `GET https://pm.gocheck.cn/pm-gezida/assistant/waitTask/list`
  - `GET https://pm.gocheck.cn/pm-gezida/assistant/getStudentWorkbenchWaitNum`
- 选题：`GET /topic/studentTopic/queryMyDeclareTopics`
- 学生过程文档（我的提交）：`POST /process/processDocument/getDocumentByUser`，body `{ documentType }`；返回单个文档对象，`id` 为空表示未提交；`ARCHIVE_FORM` 当前返回“模板不存在”，`GUIDE_RECORD` 返回“操作失败”
- `documentType` 学生过程文档枚举：`ASSIGNMENT_BOOK`（任务书）、`THESIS_PROPOSAL`（开题报告）、`LITERATURE_REVIEW`（文献综述）、`FOREIGN_BOOK`（外文译文）、`MIDTERM_INSPECTION`（中期检查）、`ARCHIVE_FORM`（其它文档）、`GUIDE_RECORD`（过程指导记录）、`TEACHER_ARCHIVE_FORM`
- 文档详情：`GET /process/processDocument/getDocumentDetail?documentType=THESIS_PROPOSAL&businessId=<文档ID>`
- 老师批注：`GET /process/processDocument/queryPostilList?businessId=<文档ID>`
- 提交历史：`POST /process/processDocument/querySubmitHistory`，body `{ documentType, businessId }`
- 流程图：`GET /process/flow/findFlow?businessId=<文档ID>`
- 参考文献：`GET /check/teacherReview/getReferenceDetail?businessId=<文档ID>`
- `querySubmitted` / `queryPage` 需要 `templateId` 等模板上下文，更偏教师/模板维度，当前学生版工具不使用
- 附件/表单预览：`GET /process/processDocument/previewAttachment`、`GET /process/processDocument/previewFormDocument`
- 注意：`getUserPermissionByToken?token=...` 等接口会把 token 放 URL；调试日志需剔除 query 中的 token
