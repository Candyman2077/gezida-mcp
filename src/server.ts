import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { compact, title } from "./format.js";
import { safeDownloadPath, writeNewFile } from "./files.js";
import { GezidaClient, GezidaError } from "./http.js";
import { isReadEndpoint } from "./endpoints.js";
import { loadConfig } from "./config.js";

const page = z.object({ pageNo: z.number().int().min(1).max(100_000).default(1), pageSize: z.number().int().min(1).max(100).default(20) });
const id = z.string().trim().min(1).max(200);

const DEFAULT_DOCUMENT_TYPES: Array<{ code: string; label: string }> = [
  { code: "task_book", label: "任务书" },
  { code: "open_report", label: "开题报告" },
  { code: "literature", label: "文献综述" },
  { code: "foreign_translation", label: "外文译文" },
  { code: "middle_check", label: "中期检查" },
  { code: "before_draft", label: "答辩前定稿" },
  { code: "papers_review", label: "答辩前论文" },
  { code: "final_papers", label: "答辩后终稿" },
  { code: "defense_student", label: "论文答辩" },
  { code: "defense_audit", label: "答辩资格审批" }
];

export function createServer(client: GezidaClient): McpServer {
  const server = new McpServer({ name: "gezida-mcp", version: "0.1.0" });
  const text = (value: string) => ({ content: [{ type: "text" as const, text: value }] });
  const run = async (fn: () => Promise<string>) => { try { return text(await fn()); } catch (error) { throw new Error(error instanceof GezidaError ? error.message : `操作失败：${error instanceof Error ? error.message : "未知错误"}`); } };

  server.tool("gezida_whoami", "查看当前格子达登录用户，不返回 token。", {}, () => run(async () => {
    const data = await client.request("/user/info/current", "GET");
    return `${title("当前登录用户")}\n${compact(data)}`;
  }));

  server.tool("gezida_workbench", "查看我的毕设流程、环节状态和待办。", {}, () => run(async () => {
    const [process, tasks, waitNum] = await Promise.allSettled([
      client.request("/user/workbench/getStudentProcess", "GET"),
      client.request("/assistant/waitTask/list", "GET"),
      client.request("/assistant/getStudentWorkbenchWaitNum", "GET")
    ]);
    const part = (result: PromiseSettledResult<unknown>, heading: string) =>
      result.status === "fulfilled" ? `### ${heading}\n${compact(result.value)}` : `### ${heading}\n- 查询失败：${result.reason instanceof Error ? result.reason.message : String(result.reason)}`;
    return `${title("我的毕设工作台")}\n${part(process, "流程")}\n${part(tasks, "待办")}\n${part(waitNum, "待办数量")}`;
  }));

  server.tool("gezida_submissions", "列出我已提交的材料，可按环节(documentType)筛选。不传 documentType 时按常见环节逐项查询汇总。", {
    pageNo: page.shape.pageNo, pageSize: page.shape.pageSize,
    documentType: z.string().trim().max(100).optional(),
    templateId: z.string().trim().max(200).optional(),
    processId: z.string().trim().max(200).optional(),
    processName: z.string().trim().max(200).optional()
  }, (args) => run(async () => {
    if (args.documentType) {
      const params = {
        documentType: args.documentType,
        templateId: args.templateId,
        pageNo: args.pageNo,
        pageSize: args.pageSize,
        processId: args.processId,
        processName: args.processName
      };
      const result = await client.request("/process/processDocument/querySubmitted", "POST", params);
      return `${title("我的提交")}\n${compact(result)}`;
    }
    const sections: string[] = [];
    for (const type of DEFAULT_DOCUMENT_TYPES) {
      try {
        const result = await client.request("/process/processDocument/querySubmitted", "POST", {
          documentType: type.code,
          pageNo: args.pageNo,
          pageSize: args.pageSize
        });
        sections.push(`### ${type.label}（${type.code}）\n${compact(result, 4000)}`);
      } catch (error) {
        sections.push(`### ${type.label}（${type.code}）\n- 查询失败：${error instanceof Error ? error.message : "未知错误"}`);
      }
    }
    return `${title("我的提交")}\n${sections.join("\n\n")}`;
  }));

  server.tool("gezida_submission_detail", "查看一条提交的详情、提交历史和老师批注。", {
    documentId: id, processId: z.string().trim().max(200).optional(), documentType: z.string().trim().max(100).optional()
  }, (args) => run(async () => {
    const params = { documentId: args.documentId, processId: args.processId, documentType: args.documentType };
    const [detail, history, postils] = await Promise.all([
      client.request("/process/processDocument/getDocumentDetail", "GET", params),
      client.request("/process/processDocument/querySubmitHistory", "POST", params),
      client.request("/process/processDocument/queryPostilList", "GET", params)
    ]);
    return `${title("提交详情")}\n### 基本信息\n${compact(detail)}\n### 提交历史\n${compact(history)}\n### 老师批注\n${compact(postils)}`;
  }));

  server.tool("gezida_topics", "查看我的选题申报和分配情况。", {}, () => run(async () => {
    const result = await client.request("/topic/studentTopic/queryMyDeclareTopics", "GET");
    return `${title("我的选题")}\n${compact(result)}`;
  }));

  const downloadShape = {
    fileKey: z.string().trim().max(1000).optional(),
    submissionId: z.string().trim().max(200).optional(),
    attachmentId: z.string().trim().max(200).optional(),
    filename: z.string().trim().max(300).optional()
  };
  server.tool("gezida_download", "下载已提交材料的附件或报告到配置的下载目录，返回本地路径。不会覆盖已有文件。", downloadShape, (args) => run(async () => {
    if (!args.fileKey && !args.submissionId && !args.attachmentId) throw new GezidaError("fileKey、submissionId、attachmentId 至少提供一个");
    const config = await loadConfig();
    let endpoint: string;
    let params: Record<string, string>;
    if (args.fileKey) { endpoint = "/sys/common/downloadFileByKey"; params = { fileKey: args.fileKey, key: args.fileKey }; }
    else { endpoint = "/process/processDocument/previewAttachment"; params = { documentId: args.submissionId || args.attachmentId || "" }; }
    const file = await client.download(endpoint, params);
    const fallback = args.filename || file.filename || `gezida-${args.submissionId || args.attachmentId || "attachment"}`;
    const output = await safeDownloadPath(config.downloadDir, fallback, "gezida-download");
    await writeNewFile(output, file.bytes);
    return `${title("下载完成")}\n- 文件：${output}\n- 大小：${file.bytes.byteLength} 字节`;
  }));

  server.tool("gezida_api", "只读调试接口。path 必须是内置白名单中的精确路径。", {
    path: z.string().trim().refine(isReadEndpoint, "path 不在只读接口白名单中"),
    method: z.enum(["GET", "POST"]).default("POST"),
    params: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).optional()
  }, (args) => run(async () => {
    const result = await client.request(args.path, args.method, args.params);
    return `${title(`只读接口 ${args.path}`)}\n${compact(result)}`;
  }));

  return server;
}
