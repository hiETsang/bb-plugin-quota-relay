/**
 * [INPUT]: bb 官方测试宿主、模拟的额度与队列事件
 * [OUTPUT]: 接力顺序、权限、去重、重试与停止条件的回归验证
 * [POS]: 在隔离宿主中执行真实插件入口，不调用收费模型
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import {
  createFakePluginHost,
  makeThreadResponse,
} from "@get-bb/plugin-sdk/testing";
import plugin, { parseRoute, quotaText } from "./server.ts";

const route = ["codex", "claude-code", "acp-antigravity", "acp-grok"];
const failed = {
  threadId: "thr_0",
  requestId: "req",
  inputAccepted: false,
  attemptNumber: 1,
  originPluginId: null,
  turnId: null,
  errorInfo: null,
  rateLimits: { kind: "subscription-window", status: "blocked", windows: [] },
};
async function fixture(
  t: TestContext,
  opts = { enabled: true, thread: "thr_0", order: route.slice(1).join(",") },
) {
  const sent: Record<string, any>[] = [];
  const sendAt = Date.now() + 3600000;
  const queue = [
    {
      id: "q",
      sendAt,
      originPluginId: null,
      payload: { kind: "retry", retryOfTurnRequestId: "req" },
    },
  ];
  const state = { fail: false, skip: "", busy: false, stale: false };
  const current = (id: string) =>
    makeThreadResponse({
      id,
      providerId:
        id === "thr_0" ? "codex" : sent[Number(id.slice(4)) - 1].providerId,
      environmentId: "env",
      status: state.busy ? "active" : id === "thr_2" ? "idle" : "error",
      queuedMessageCount: queue.length,
      failedTurn: {
        turnRequestId: state.stale ? "old" : "req",
        retryQueued: !!queue.length,
        inputAccepted: false,
      },
    });
  const { bb, harness } = createFakePluginHost({
    pluginId: "quota-relay",
    settings: opts,
    sdk: {
      threads: {
        get: async ({ threadId }: { threadId: string }) => current(threadId),
        queue: { list: async () => queue.slice() },
        queuedMessages: { delete: async () => queue.pop() },
        spawn: async (args: Record<string, any>) => {
          sent.push(args);
          if (state.fail) throw Error("uncertain");
          return current("thr_" + sent.length);
        },
      },
      providers: {
        list: async () =>
          route.map((id) => ({
            id,
            available: state.skip !== id,
            capabilities: { permissionModes: ["accept-edits"] },
          })),
        models: async () => ({ models: [{ id: "opus" }] }),
      },
      plugins: {
        callRpc: async () => ({
          requestId: "req",
          decision: queue.length
            ? { kind: "retry", sendAt }
            : { kind: "decline" },
        }),
      },
    } as any,
  });
  t.after(() => harness.lifecycle.dispose());
  await plugin(bb);
  const fire = (overrides = {}) =>
    harness.behavior.emitThreadEvent("turn.failed", {
      ...failed,
      ...overrides,
    } as any);
  return { sent, state, queue, fire, harness, current };
}

test("subscription refusal -> Claude -> Google -> Grok, exactly once", async (t) => {
  const { sent, queue, fire, harness, current } = await fixture(t);
  await Promise.all([fire(), fire()]);
  assert.equal(sent.length, 1, JSON.stringify(harness.logEntries));
  assert.equal(queue.length, 0);
  assert.deepEqual(sent[0].environment, {
    type: "reuse",
    environmentId: "env",
  });
  assert.equal(sent[0].permissionMode, "accept-edits");
  await fire({ threadId: "thr_1", inputAccepted: true });
  await harness.behavior.emitThreadEvent("thread.idle", {
    thread: current("thr_2"),
    lastAssistantText: "⚠️ Individual quota reached. Resets in 3h 4m",
  });
  await fire({ threadId: "thr_3" });
  assert.deepEqual(
    sent.map((x) => x.providerId),
    route.slice(1),
  );
  assert.match(sent[2].prompt, /@thread:thr_0 @thread:thr_1 @thread:thr_2/);
});
test("disabled and unrelated threads stay untouched", async (t) => {
  const f = await fixture(t, {
    enabled: false,
    thread: "thr_0",
    order: "acp-grok",
  });
  await f.fire();
  assert.equal(f.sent.length, 0);
  const g = await fixture(t);
  await g.fire({ threadId: "other" });
  assert.equal(g.sent.length, 0);
});
test("suppress the old retry and never replay uncertain delivery", async (t) => {
  const f = await fixture(t);
  f.state.fail = true;
  await f.fire();
  await f.fire();
  assert.equal(f.sent.length, 1);
  assert.equal(f.queue.length, 0);
});
test("ignore auth, transient rate limit and stale or busy threads", async (t) => {
  const f = await fixture(t);
  await f.fire({ errorInfo: { category: "unauthorized" } });
  await f.fire({ rateLimits: { kind: "credits", status: "blocked" } });
  await f.fire({
    rateLimits: { kind: "spend-control", status: "blocked" },
    errorInfo: { category: "budget-exceeded" },
  });
  await f.fire({ rateLimits: null, errorInfo: { category: "rate-limit" } });
  f.state.stale = true;
  await f.fire();
  f.state.stale = false;
  f.state.busy = true;
  await f.fire();
  assert.equal(f.sent.length, 0);
  assert.equal(f.queue.length, 1);
});
test("unrelated queued messages and imminent retries block takeover", async (t) => {
  const f = await fixture(t);
  f.queue[0].payload.kind = "inline";
  await f.fire();
  f.queue[0].payload.kind = "retry";
  f.queue[0].sendAt = Date.now();
  await f.fire();
  assert.equal(f.sent.length, 0);
  assert.equal(f.queue.length, 1);
});
test("skip unavailable providers, never route back to the origin", async (t) => {
  const f = await fixture(t, {
    enabled: true,
    thread: "thr_0",
    order: "claude-code,acp-grok,codex",
  });
  f.state.skip = "claude-code";
  await f.fire();
  await f.fire({ threadId: "thr_1" });
  assert.deepEqual(
    f.sent.map((x) => x.providerId),
    ["acp-grok"],
  );
});
test("model pins and invalid configuration", async (t) => {
  assert.throws(() => parseRoute("codex,codex"));
  assert.throws(() => parseRoute("a,,b"));
  const f = await fixture(t, {
    enabled: true,
    thread: "thr_0",
    order: "claude-code/opus",
  });
  await f.fire();
  assert.equal(f.sent[0].model, "opus");
});
test("restrict text recognition to quota notices", () => {
  assert.ok(!quotaText("Explanation\nIndividual quota reached. Resets in 3h"));
  assert.ok(!quotaText(null));
  assert.ok(!quotaText("Individual quota reached"));
});
test("when no fallback is left, preserve the original scheduled retry", async (t) => {
  const f = await fixture(t, {
    enabled: true,
    thread: "thr_0",
    order: "codex",
  });
  await f.fire();
  assert.equal(f.sent.length, 0);
  assert.equal(f.queue.length, 1);
});
test("a specific unavailable model never silently falls back to default", async (t) => {
  const f = await fixture(t, {
    enabled: true,
    thread: "thr_0",
    order: "claude-code/missing",
  });
  await f.fire();
  assert.equal(f.sent.length, 0);
  assert.equal(f.queue.length, 1);
});
test("turning relay off prevents later links", async (t) => {
  const f = await fixture(t);
  await f.fire();
  await f.harness.behavior.setSettings({ enabled: false });
  await f.fire({ threadId: "thr_1" });
  assert.equal(f.sent.length, 1);
});
