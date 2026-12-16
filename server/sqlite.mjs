import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
export function openDB(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const sql = new DatabaseSync(path.join(dir, "northstar.sqlite"));
  sql.exec("PRAGMA busy_timeout=5000;");
  sql.exec(fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  return {
    sql,
    prepare(query) {
      const stmt = sql.prepare(query);
      return {
        bind(...args) {
          return {
            first: () => stmt.get(...args),
            run: () => ({ meta: stmt.run(...args) }),
          };
        },
      };
    },
  };
}
