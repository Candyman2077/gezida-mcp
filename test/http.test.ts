import test from "node:test";
import assert from "node:assert/strict";
import { GezidaClient, GezidaError, isTokenInvalidMessage } from "../src/http.js";
import { endpointService, isReadEndpoint } from "../src/endpoints.js";
import type { GezidaConfig } from "../src/config.js";

const baseConfig: GezidaConfig = {
  token: "old-token",
  baseUrl: "https://pm.example/pm-gezida",
  dataBaseUrl: "https://data.example/pm-gezida",
  downloadDir: "/tmp/gezida-test"
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

test("endpoint service routes big-data workbench APIs to data host", () => {
  assert.equal(endpointService("/user/workbench/getStudentProcess"), "data");
  assert.equal(endpointService("/topic/studentTopic/queryMyDeclareTopics"), "main");
  assert.equal(endpointService("/assistant/waitTask/list"), "main");
  assert.equal(isReadEndpoint("/assistant/waitTask/list"), true);
  assert.equal(isReadEndpoint("/user/workbench/getTeacherArchiveForms"), true);
});

test("business error is surfaced instead of being misreported as token expiry", async () => {
  const fetcher = async () => jsonResponse({ success: false, message: "不支持POST请求方法，支持以下GET、", code: 405 });
  const client = new GezidaClient(baseConfig, fetcher as typeof fetch);
  await assert.rejects(
    () => client.request("/topic/studentTopic/queryMyDeclareTopics", "POST"),
    (error: unknown) => error instanceof GezidaError
      && /格子达接口返回错误：不支持POST请求方法/.test(error.message)
      && !/token 已失效/.test(error.message)
  );
});

test("token-invalid messages are still classified as token expiry", async () => {
  assert.equal(isTokenInvalidMessage("token非法无效!"), true);
  assert.equal(isTokenInvalidMessage("抱歉，登录已过期，请重新登录!"), true);
  assert.equal(isTokenInvalidMessage("无权限"), false);
  const fetcher = async () => jsonResponse({ success: false, message: "token非法无效!", code: 500 });
  const client = new GezidaClient(baseConfig, fetcher as typeof fetch);
  await assert.rejects(() => client.request("/user/info/current", "GET"), /token 已失效/);
});

test("lazy client reloads config on every request and routes data host", async () => {
  const urls: string[] = [];
  const tokens: string[] = [];
  let currentToken = "first-token";
  const fetcher = async (input: URL | RequestInfo, init?: RequestInit) => {
    urls.push(String(input));
    tokens.push(new Headers(init?.headers).get("X-Access-Token") || "");
    return jsonResponse({ success: true, result: { ok: true } });
  };
  const client = GezidaClient.lazy(async () => ({ ...baseConfig, token: currentToken }), fetcher as typeof fetch);
  await client.request("/user/workbench/getStudentProcess", "GET");
  currentToken = "second-token";
  await client.request("/user/info/current", "GET");
  assert.deepEqual(tokens, ["first-token", "second-token"]);
  assert.equal(urls[0], "https://data.example/pm-gezida/user/workbench/getStudentProcess");
  assert.equal(urls[1], "https://pm.example/pm-gezida/user/info/current");
});

test("lazy client reports missing token with actionable message", async () => {
  const client = GezidaClient.lazy(async () => { throw new Error("缺少格子达 token。请设置 GEZIDA_TOKEN"); });
  await assert.rejects(() => client.request("/user/info/current", "GET"), /尚未配置 token/);
});
