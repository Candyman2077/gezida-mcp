export const BIG_DATA_ENDPOINTS = [
  "/user/workbench/getStudentProcess",
  "/user/workbench/allProcessFlow",
  "/user/workbench/allProcessData",
  "/user/workbench/getTeacherArchiveForms"
] as const;

export const READ_ENDPOINTS = [
  "/user/info/current",
  "/personalCenter/personalInfo/studentInfo",
  "/user/workbench/getStudentProcess",
  "/user/workbench/allProcessFlow",
  "/user/workbench/allProcessData",
  "/user/workbench/getTeacherArchiveForms",
  "/process/processDocument/querySubmitted",
  "/process/processDocument/queryToSubmit",
  "/process/processDocument/getDocumentByUser",
  "/process/flow/findFlow",
  "/check/teacherReview/getReferenceDetail",
  "/process/processDocument/count",
  "/process/processDocument/getDocumentDetail",
  "/process/processDocument/querySubmitHistory",
  "/process/processDocument/queryPostilList",
  "/process/processDocument/queryPage",
  "/process/processDocument/studentQueryArchiveFormList",
  "/process/processDocument/previewAttachment",
  "/process/processDocument/previewFormDocument",
  "/sys/common/preview/",
  "/sys/common/downloadFileByKey",
  "/check/studentCheck/downloadDocument",
  "/check/checkReport/downloadReport",
  "/topic/studentTopic/queryMyDeclareTopics",
  "/topic/studentTopic/getTopicStatus",
  "/topic/getStudentTopicInfo",
  "/assistant/waitTask/list",
  "/assistant/getStudentWorkbenchWaitNum",
  "/process/link/getProcessLink"
] as const;

export function isReadEndpoint(path: string): boolean {
  return (READ_ENDPOINTS as readonly string[]).includes(path);
}

export function endpointService(path: string): "data" | "main" {
  return (BIG_DATA_ENDPOINTS as readonly string[]).includes(path) ? "data" : "main";
}
