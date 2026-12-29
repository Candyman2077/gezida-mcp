# gezida-mcp

格子达毕业论文/设计管理系统的本地只读 MCP。它通过 `X-Access-Token` 调用 `https://pm.gocheck.cn/pm-gezida`，只读取当前用户的流程、提交材料、详情、老师批注和选题，并把附件下载到受控的本地目录。

## 安装

需要 Node.js 20+（开发时使用 Node 22）。在 `gezida-mcp` 目录执行：

```bash
npm install
npm run build
```

推荐使用本地登录辅助命令，它支持账号密码、微信扫码、复杂验证码和学校统一认证：

```bash
npm run login
```

命令会打开专用浏览器窗口，登录成功后自动把 token 写入配置。也可以手动从 DevTools 的 Network 请求头复制 `X-Access-Token`，写入：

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

也可以只设置环境变量 `GEZIDA_TOKEN`。环境变量优先于配置文件；`GEZIDA_BASE_URL`、`GEZIDA_DATA_BASE_URL` 和 `GEZIDA_DOWNLOAD_DIR` 可覆盖对应配置。MCP 每次调用都会重新读取配置，登录或重新登录后无需重启客户端。

检查登录态（只输出姓名/学号，不输出 token）：

```bash
node dist/index.js --check
```

## MCP 客户端配置

把下面的命令加入支持 stdio MCP 的客户端配置，路径替换为本机绝对路径：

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

提供的工具是 `gezida_whoami`、`gezida_workbench`、`gezida_submissions`、`gezida_submission_detail`、`gezida_topics`、`gezida_download` 和受精确白名单保护的 `gezida_api`。所有工具都是只读查询；下载工具只在配置的下载根目录内新建文件，不覆盖已有文件。

如果返回 token 失效提示，再运行 `npm run login` 完成人工登录即可。注意：登录后不要拿配置里的 token 再走前端 `/login/SelectRole` 选角色流程，前端调用 `user/selectRoleAndOrg` 会轮换 token 使旧 token 失效。服务不会自动破解验证码或调用提交/审批/修改/删除/上传接口。

工作台的大数据类查询接口（如 `getStudentProcess`）走 `https://data.gocheck.cn/pm-gezida`，其余走主站 `https://pm.gocheck.cn/pm-gezida`，客户端会按接口自动选择。真实登录冒烟测试发现的问题记录在 `docs/issues/2026-12-29-smoke-test.md`。

## 登录（账号密码、微信扫码和验证码）

运行本地登录命令：

```bash
npm run build
npm run login
```

命令会打开一个专用 Chrome/Chromium 窗口。学校选择、账号密码、微信扫码、滑块/图片验证码和学校统一认证都由你在窗口中完成；程序只等待页面出现 `Access-Token`，然后把 token 写入 `~/.config/gezida-mcp/config.json`，不会保存密码。找不到浏览器时可设置 `GEZIDA_BROWSER`。

登录命令不作为 MCP 工具暴露，避免账号密码或扫码流程进入 OpenCode 对话历史。登录成功后无需重启客户端，查询工具会在下一次调用时自动读取新 token。
