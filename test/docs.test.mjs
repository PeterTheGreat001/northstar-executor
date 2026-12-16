import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { readBackup } from "../src/plan.mjs";

const root = new URL("../", import.meta.url);
const read = (url) => readFileSync(url, "utf8");

test("接口文档中的 JSON 可以作为格式 1 备份直接导入", () => {
  const markdown = read(new URL("docs/api.md", root));
  const sample = markdown.match(/```json\r?\n([\s\S]*?)\r?\n```/);
  assert.ok(sample, "缺少 JSON 备份示例");
  const backup = JSON.parse(sample[1]);
  assert.deepEqual(readBackup(backup), backup.plan);
});

test("README 和开发文档的本地链接均指向随源码提供的文件", () => {
  const docs = new URL("docs/", root);
  const pages = readdirSync(docs)
    .filter((name) => name.endsWith(".md"))
    .map((name) => new URL(name, docs));
  pages.push(new URL("README.md", root));
  for (const page of pages) {
    for (const [, link] of read(page).matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = new URL(link, page);
      if (target.protocol !== "file:") continue;
      assert.ok(target.href.startsWith(root.href), "链接超出源码目录 " + link);
      assert.ok(statSync(target).isFile(), link);
    }
  }
});
