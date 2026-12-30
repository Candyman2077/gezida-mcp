import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { compact, title } from "./format.js";
import { safeDownloadPath, writeNewFile } from "./files.js";
import { GezidaClient, GezidaError } from "./http.js";
import { isReadEndpoint } from "./endpoints.js";
import { loadConfig } from "./config.js";

const page = z.object({ pageNo: z.number().int().min(1).max(100_000).default(1), pageSize: z.number().int().min(1).max(100).default(20) });
const id = z.string().trim().min(1).max(200);

const DOCUMENT_TYPES: Array<{ code: string; label: string; aliases: string[] }> = [
  { code: "ASSIGNMENT_BOOK", label: "任务书", aliases: ["task_book", "assignment_book"] },
  { code: "THESIS_PROPOSAL", label: "开题报告", aliases: ["open_report", "thesis_proposal"] },
  { code: "LITERATURE_REVIEW", label: "文献综述", aliases: ["literature", "literature_review"] },
  { code: "FOREIGN_BOOK", label: "外文译文", aliases: ["foreign_translation", "foreign_book"] },
  { code: "MIDTERM_INSPECTION", label: "中期检查", aliases: ["middle_check", "midterm_inspection"] },
  { code: "ARCHIVE_FORM", label: "其它文档", aliases: ["archive_form"] },
  { code: "GUIDE_RECORD", label: "过程指导记录", aliases: ["guide_record"] }
];

const AUDIT_STATUS_LABELS: Record<number, string> = { 0: "待提交", 1: "审批中", 2: "审批通过", 3: "审批不通过" };

function resolveDocumentType(input?: string): { code: string; label: string; aliases: string[] } {
  if (!input) throw new GezidaError(`documentType 必填。可用值：${DOCUMENT_TYPES.map((item) => item.code).join("、")}`);
  const normalized = input.trim();
  const found = DOCUMENT_TYPES.find((item) => item.code === normalized.toUpperCase() || item.aliases.includes(normalized.toLowerCase()));
  if (!found) throw new GezidaError(`不支持的 documentType：${input}。可用值：${DOCUMENT_TYPES.map((item) => item.code).join("、")}`);
  return found;
}

function summarizeDocument(documentType: { code: string; label: string }, value: unknown): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return compact(value, 4000);
  const doc = value as Record<string, unknown>;
  if (!doc.id) return `- **${documentType.label}（${documentType.code}）**：未提交`;
  const status = typeof doc.auditStatus === "number" ? `${doc.auditStatus}（${AUDIT_STATUS_LABELS[doc.auditStatus] || "未知"}）` : "-";
  const lines = [
    `- **文档ID**：${String(doc.id)}`,
    `- **模板**：${String(doc.templateName ?? "-")}`,
    `- **审核状态**：${status}`,
    `- **创建时间**：${String(doc.createTime ?? "-")}`,
    `- **更新时间**：${String(doc.updateTime ?? "-")}`,
    `- **通过时间**：${String(doc.passTime ?? "-")}`
  ];
  if (doc.hasAttachment) lines.push(`- **附件**：${String(doc.attachmentName ?? "有")}`);
  return lines.join("\n");
}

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

  server.tool("gezida_submissions", "列出我已提交的材料，可按环节(documentType)筛选。支持 ASSIGNMENT_BOOK/THESIS_PROPOSAL/LITERATURE_REVIEW/FOREIGN_BOOK/MIDTERM_INSPECTION/ARCHIVE_FORM/GUIDE_RECORD 或中文别名；不传时逐项查询汇总。", {
    documentType: z.string().trim().max(100).optional()
  }, (args) => run(async () => {
    if (args.documentType) {
      const type = resolveDocumentType(args.documentType);
      const result = await client.request("/process/processDocument/getDocumentByUser", "POST", { documentType: type.code });
      return `${title(`我的提交：${type.label}`)}\n### ${type.label}（${type.code}）\n${summarizeDocument(type, result)}`;
    }
    const sections: string[] = [];
    for (const type of DOCUMENT_TYPES) {
      try {
        const result = await client.request("/process/processDocument/getDocumentByUser", "POST", { documentType: type.code });
        sections.push(`### ${type.label}（${type.code}）\n${summarizeDocument(type, result)}`);
      } catch (error) {
        sections.push(`### ${type.label}（${type.code}）\n- 查询失败：${error instanceof Error ? error.message : "未知错误"}`);
      }
    }
    return `${title("我的提交")}\n${sections.join("\n\n")}`;
  }));

  server.tool("gezida_submission_detail", "查看一条提交的详情、提交历史和老师批注。需要 documentType（如 THESIS_PROPOSAL）和 businessId（或 documentId，来自 gezida_submissions 返回的文档ID）。", {
    documentType: z.string().trim().max(100),
    businessId: z.string().trim().max(200).optional(),
    documentId: z.string().trim().max(200).optional()
  }, (args) => run(async () => {
    const businessId = args.businessId || args.documentId;
    if (!businessId) throw new GezidaError("businessId 或 documentId 至少提供一个");
    const type = resolveDocumentType(args.documentType);
    const params = { documentType: type.code, businessId };
    const [detail, history, postils] = await Promise.allSettled([
      client.request("/process/processDocument/getDocumentDetail", "GET", params),
      client.request("/process/processDocument/querySubmitHistory", "POST", params),
      client.request("/process/processDocument/queryPostilList", "GET", params)
    ]);
    const part = (result: PromiseSettledResult<unknown>, heading: string, limit = 8000) =>
      result.status === "fulfilled" ? `### ${heading}\n${compact(result.value, limit)}` : `### ${heading}\n- 查询失败：${result.reason instanceof Error ? result.reason.message : String(result.reason)}`;
    return `${title(`提交详情：${type.label}`)}\n文档ID：${businessId}\n${part(detail, "基本信息")}\n${part(history, "提交历史")}\n${part(postils, "老师批注")}`;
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
