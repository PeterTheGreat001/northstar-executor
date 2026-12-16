import { openDB } from "./sqlite.mjs";
import { derive } from "./api.mjs";
if (!process.argv.includes("--confirm")) {
  console.error("确认重置本地密码并注销所有设备，请追加 --confirm");
  process.exit(1);
}
const db = openDB(process.env.NSE_DATA_DIR || ".data");
const password = crypto.randomUUID(),
  salt = crypto.randomUUID();
const result = db.sql
  .prepare(
    "UPDATE owner SET salt=?,password=?,generation=generation+1 WHERE id=1 RETURNING name",
  )
  .get(salt, await derive(password, salt));
console.log(
  result
    ? "本地账号 " + result.name + " 的新密码为 " + password + "。登录后请修改。"
    : "还没有设置账号",
);
