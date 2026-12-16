import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openDB } from "../server/sqlite.mjs";
import { api } from "../server/api.mjs";
import { empty, newTask, id } from "../src/plan.mjs";
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nse-spec-")),
    db = openDB(dir);
  const origin = "http://localhost",
    key = id(),
    user = { name: "用例", password: "only-for-test", zone: "UTC", key };
  let cookie = "";
  t.after(() => {
    db.sql.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  async function send(route, data, site = origin) {
    const r = await api(
      new Request(origin + "/api/" + route, {
        method: data ? "POST" : "GET",
        headers: { cookie, origin: site, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }),
      db,
      key,
    );
    if (r.headers.has("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    return { code: r.status, ...(await r.json()) };
  }
  return { send, user };
}
test("两个实例独立，认领必须有凭据，重复认领不会覆盖", async (t) => {
  const { send, user } = fixture(t),
    b = fixture(t);
  assert.equal((await send("state")).code, 401);
  assert.equal((await send("setup", { ...user, key: "" })).code, 403);
  const responses = await Promise.all([
    send("setup", user),
    send("setup", user),
  ]);
  assert.deepEqual(responses.map((r) => r.code).sort(), [200, 409]);
  assert.equal((await send("state")).name, user.name);
  assert.equal((await b.send("status")).setup, true);
  assert.equal((await b.send("setup", user)).code, 403);
  assert.equal((await b.send("setup", b.user)).code, 200);
});
test("F 并发修改、重试、撤销及拒绝旧版本", async (t) => {
  const { send, user } = fixture(t);
  await send("setup", user);
  const plan = empty("UTC");
  plan.tasks.push(newTask({ title: "测试" }));
  const request = { requestId: id(), plan, version: 0 };
  assert.equal(
    (await send("save", request, "https://other.invalid")).code,
    403,
  );
  assert.equal((await send("save", request)).version, 1);
  assert.equal((await send("save", request)).version, 1);
  assert.equal((await send("save", { ...request, requestId: id() })).code, 409);
  assert.equal(
    (await send("save", { version: 1, requestId: id(), plan: {} })).code,
    422,
  );
  assert.equal((await send("state")).plan.tasks.length, 1);
  assert.equal(
    (await send("undo", { version: 1, requestId: id() })).version,
    2,
  );
  assert.equal((await send("state")).plan.tasks.length, 0);
  assert.equal((await send("save", request)).code, 409);
});
test("回执区分同编号不同正文，撤销重发只生效一次", async (t) => {
  const { send, user } = fixture(t);
  await send("setup", user);
  const request = { version: 0, requestId: id(), plan: empty("UTC") };
  assert.equal((await send("save", request)).version, 1);
  assert.equal(
    (await send("save", { ...request, plan: empty("Asia/Shanghai") })).code,
    409,
  );
  const undo = { version: 1, requestId: id() };
  const ack = { code: 200, version: 2, undo: false };
  assert.deepEqual(await send("undo", undo), ack);
  assert.deepEqual(await send("undo", undo), ack);
  assert.equal((await send("undo", { version: 2, requestId: id() })).code, 409);
  assert.equal((await send("state")).version, 2);
});
test("改密撤销旧登录，退出后拒绝读写", async (t) => {
  const { send, user } = fixture(t);
  await send("setup", user);
  const password = id();
  assert.equal(
    (await send("password", { old: user.password, password })).code,
    200,
  );
  assert.equal((await send("state")).code, 401);
  assert.equal((await send("login", user)).code, 401);
  assert.equal((await send("login", { ...user, password })).code, 200);
  await send("logout", {});
  assert.equal((await send("state")).code, 401);
});
