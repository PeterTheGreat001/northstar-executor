import fs from "node:fs";
import path from "node:path";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { api } from "./api.mjs";
import { openDB } from "./sqlite.mjs";
const dir = path.resolve(process.env.NSE_DATA_DIR || ".data");
const db = openDB(dir);
const port = Number(process.env.PORT || 4180);
const origin = "http://127.0.0.1:" + port;
const keyFile = path.join(dir, "setup-key.txt");
const unclaimed = () => !db.sql.prepare("SELECT id FROM owner").get();
if (unclaimed() && !fs.existsSync(keyFile))
  fs.writeFileSync(keyFile, crypto.randomUUID(), { mode: 0o600, flag: "wx" });
let key = unclaimed() ? fs.readFileSync(keyFile, "utf8").trim() : "";
const root = path.resolve("dist/web");
const files = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript"],
  "/app.css": ["app.css", "text/css"],
  "/favicon.svg": ["favicon.svg", "image/svg+xml"],
};
if (!fs.existsSync(path.join(root, "index.html")))
  throw Error("请先执行 npm run build");
const app = createServer(async (req, res) => {
  try {
    if (req.headers.host !== "127.0.0.1:" + port) {
      res.writeHead(403).end();
      return;
    }
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    );
    const url = new URL(req.url, origin);
    if (url.origin !== origin) {
      res.writeHead(403).end();
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      let size = 0,
        parts = [];
      for await (const part of req) {
        size += part.length;
        if (size > 1600000) {
          res.writeHead(413).end();
          return;
        }
        parts.push(part);
      }
      const request = new Request(url, {
        method: req.method,
        headers: req.headers,
        ...(parts.length ? { body: Buffer.concat(parts) } : {}),
      });
      const out = await api(request, db, key);
      if (key && !unclaimed()) {
        key = "";
        fs.rmSync(keyFile, { force: true });
      }
      res.writeHead(out.status, Object.fromEntries(out.headers));
      res.end(Buffer.from(await out.arrayBuffer()));
      return;
    }
    const f = files[url.pathname];
    if (!f) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "Content-Type": f[1], "Cache-Control": "no-cache" });
    fs.createReadStream(path.join(root, f[0])).pipe(res);
  } catch {
    res.writeHead(500).end();
  }
});
function launch() {
  const link = origin + "/" + (key ? "#setup=" + key : "");
  console.log("Northstar Executor  -  " + link);
  if (
    (process.argv.includes("--open") || process.argv.includes("--world")) &&
    process.platform === "win32"
  )
    spawn(
      "rundll32.exe",
      [
        "url.dll,FileProtocolHandler",
        process.argv.includes("--world") ? origin + "/?view=world" : link,
      ],
      {
        windowsHide: true,
        stdio: "ignore",
      },
    ).unref();
}
app.on("error", async (e) => {
  if (e.code === "EADDRINUSE" && process.argv.includes("--open")) {
    const status = await fetch(origin + "/api/status")
      .then((r) => r.json())
      .catch(() => null);
    if (status && typeof status.setup === "boolean" && !key) {
      launch();
      return;
    }
    if (status && key) {
      console.log("请使用已运行窗口中的首次设置链接。");
      return;
    }
  }
  console.error("端口不可用，请检查是否已启动或设置 PORT。");
  process.exitCode = 1;
});
app.listen(port, "127.0.0.1", launch);
