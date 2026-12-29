const DEFAULT_LIMIT = 12_000;

export function compact(value: unknown, limit = DEFAULT_LIMIT): string {
  const text = render(value, 0);
  if (text.length <= limit) return text;
  return text.slice(0, Math.max(0, limit - 80)) + `\n\n…（内容过长，已截断；原始长度约 ${text.length} 字符）`;
}

function render(value: unknown, depth: number): string {
  if (value === null || value === undefined) return "-";
  if (typeof value === "string") return clean(value);
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    if (!value.length) return "-";
    return value.slice(0, 100).map((item, index) => `${index + 1}. ${render(item, depth + 1).replace(/\n/g, "\n   ")}`).join("\n");
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (!entries.length) return "-";
    return entries.slice(0, 80).map(([key, item]) => `- **${label(key)}**：${render(item, depth + 1).replace(/\n/g, "\n  ")}`).join("\n");
  }
  return String(value);
}

function clean(value: string): string {
  return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() || "-";
}
function label(key: string): string {
  const names: Record<string, string> = {
    processName: "环节", documentName: "材料", fileName: "文件", submitTime: "提交时间", createTime: "创建时间",
    updateTime: "更新时间", status: "状态", auditStatus: "审核状态", remark: "备注", content: "内容",
    studentName: "学生", studentNo: "学号", schoolName: "学校", collegeName: "院系", majorName: "专业",
    teacherName: "教师", postil: "批注", score: "评分", pageNo: "页码", total: "总数"
  };
  return names[key] || key;
}

export function title(text: string): string { return `## ${text}`; }
