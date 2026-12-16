import { empty, validate, zoneSchema } from "../src/plan.mjs";
import { weather } from "./weather.mjs";
const enc = new TextEncoder();
const hex = (b) =>
  Array.from(new Uint8Array(b), (v) => v.toString(16).padStart(2, "0")).join(
    "",
  );
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const hash = async (s) =>
  hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
export async function derive(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: enc.encode(salt),
        iterations: 100000,
        hash: "SHA-256",
      },
      key,
      256,
    ),
  );
}
function equal(a, b) {
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return !d;
}
const reply = (value, status = 200, cookie) =>
  Response.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...(cookie ? { "Set-Cookie": cookie } : {}),
    },
  });
const err = (s, n = 400) => reply({ error: s }, n);
const conflict = () =>
  err("日程已在另一窗口更新。请先导出草稿或刷新后重试。", 409);
export async function api(req, db, setupKey) {
  try {
    const url = new URL(req.url),
      path = url.pathname.slice(5),
      post = req.method === "POST";
    if (req.method !== "GET" && !post) return err("方法无效", 405);
    const cookie = (token, ttl = 604800) =>
      "nse_session=" +
      token +
      "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
      ttl +
      (url.protocol === "https:" ? "; Secure" : "");
    if (
      post &&
      (req.headers.get("origin") !== url.origin ||
        !req.headers.get("content-type")?.startsWith("application/json"))
    )
      return err("请从本应用提交", 403);
    if (!post && path === "weather")
      return weather(
        url.searchParams.get("city"),
        url.searchParams.get("refresh") === "1",
      );
    const first = (sql, ...args) =>
      db
        .prepare(sql)
        .bind(...args)
        .first();
    const run = (sql, ...args) =>
      db
        .prepare(sql)
        .bind(...args)
        .run();
    const owner = await first(
      "SELECT name,salt,password,generation,version FROM owner WHERE id=?",
      1,
    );
    const token = req.headers
      .get("cookie")
      ?.match(/(?:^|;\s*)nse_session=([\da-f]{64})\b/)?.[1];
    const valid =
      owner &&
      token &&
      (await first(
        "SELECT 1 AS ok FROM sessions WHERE token=? AND generation=? AND expires>?",
        await hash(token),
        owner.generation,
        Date.now(),
      ));
    if (!post && path === "status")
      return reply({ setup: !owner, authenticated: !!valid });
    if (!post && path === "state" && valid) {
      const row = await first(
        "SELECT plan,version,previous IS NOT NULL AS undo FROM owner WHERE id=1 AND generation=?",
        owner.generation,
      );
      if (!row) return err("请重新登录", 401);
      return reply({
        name: owner.name,
        version: row.version,
        plan: JSON.parse(row.plan),
        undo: !!row.undo,
      });
    }
    if (!post) return err("请重新登录", 401);
    const raw = await req.text();
    if (enc.encode(raw).length > 1600000)
      return err("数据过大，请先导出备份", 413);
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return err("无效请求");
    }
    if (!data || typeof data !== "object") return err("无效请求");
    if (path === "login" || path === "setup") {
      const win = Math.floor(Date.now() / 600000);
      const counter = await first(
        "INSERT INTO attempts(period,total) VALUES(?,1) ON CONFLICT(period) DO UPDATE SET total=total+1 RETURNING total",
        win,
      );
      if (counter.total > 25) return err("尝试次数较多，请稍后再试", 429);
      const { name, password, key, zone } = data;
      if (
        typeof name !== "string" ||
        !name.trim() ||
        name.length > 50 ||
        typeof password !== "string" ||
        password.length < 8 ||
        password.length > 128
      )
        return err("请输入账号及 8 至 128 位密码");
      if (path === "setup") {
        if (owner) return err("此实例已设置，请登录", 409);
        if (
          !setupKey ||
          typeof key !== "string" ||
          !equal(await hash(key.trim()), await hash(setupKey))
        )
          return err("初始化凭据不正确，请使用启动窗口提供的链接", 403);
        if (!zoneSchema.safeParse(zone).success) return err("时区无效");
        const salt = random();
        const ok = await run(
          "INSERT OR IGNORE INTO owner(id,name,salt,password,plan) VALUES(1,?,?,?,?)",
          name.trim(),
          salt,
          await derive(password, salt),
          JSON.stringify(empty(zone)),
        );
        if (!ok.meta.changes) return err("此实例已被认领", 409);
      } else if (
        !owner ||
        !equal(await derive(password, owner.salt), owner.password) ||
        owner.name !== name.trim()
      )
        return err("账号或密码不正确", 401);
      const session = random();
      await run(
        "INSERT INTO sessions(token,generation,expires) VALUES(?,?,?)",
        await hash(session),
        owner?.generation || 1,
        Date.now() + 604800000,
      );
      await run("DELETE FROM sessions WHERE expires<?", Date.now());
      await run("DELETE FROM attempts WHERE period<=?", win);
      return reply({ ok: true }, 200, cookie(session));
    }
    if (!valid) return err("登录已过期，请重新登录", 401);
    if (path === "logout") {
      await run("DELETE FROM sessions WHERE token=?", await hash(token));
      return reply({ ok: true }, 200, cookie("", 0));
    }
    if (path === "password") {
      if (
        typeof data.old !== "string" ||
        !equal(await derive(data.old, owner.salt), owner.password)
      )
        return err("原密码错误");
      if (
        typeof data.password !== "string" ||
        data.password.length < 8 ||
        data.password.length > 128
      )
        return err("新密码需要 8 至 128 位");
      const salt = random();
      const result = await run(
        "UPDATE owner SET salt=?,password=?,generation=generation+1 WHERE id=1 AND generation=?",
        salt,
        await derive(data.password, salt),
        owner.generation,
      );
      return result.meta.changes
        ? reply({ ok: true }, 200, cookie("", 0))
        : conflict();
    }
    if (
      !["save", "undo"].includes(path) ||
      !Number.isInteger(data.version) ||
      typeof data.requestId !== "string" ||
      data.requestId.length > 64
    )
      return err("请求无效");
    const receipt = await hash(path + raw);
    let plan;
    if (path === "save") {
      try {
        plan = JSON.stringify(validate(data.plan));
      } catch (e) {
        return err(e.message, 422);
      }
      if (enc.encode(plan).length > 1500000)
        return err("日程容量已满，请先导出备份", 413);
    }
    const query =
      path === "undo"
        ? "UPDATE owner SET plan=previous,previous=NULL,version=version+1,receipt=? WHERE previous IS NOT NULL AND version=? AND generation=?"
        : "UPDATE owner SET previous=plan,plan=?,version=version+1,receipt=? WHERE version=? AND generation=?";
    const r = await run(
      query,
      ...(path === "save" ? [plan] : []),
      receipt,
      data.version,
      owner.generation,
    );
    if (!r.meta.changes) {
      const row = await first(
        "SELECT receipt FROM owner WHERE generation=?",
        owner.generation,
      );
      if (row?.receipt !== receipt) return conflict();
    }
    return reply({ version: data.version + 1, undo: path === "save" });
  } catch (e) {
    console.error("API error", e.name);
    return err("服务暂时不可用，原数据已保留。", 503);
  }
}
