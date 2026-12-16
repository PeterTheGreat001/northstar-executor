import assert from "node:assert/strict";
import { empty, newTask, place, suggest, validate } from "../src/plan.mjs";

// 固定时钟，只在内存中运行。调整截止日可对比整块和拆分结果。
const day = "2027-03-08";
const now = { day, minute: 8 * 60 };
const plan = empty("Asia/Shanghai");
plan.windows = [{ start: "18:00", end: "20:00" }];
plan.tasks.push(
  newTask({
    title: "讨论会",
    kind: "event",
    duration: 40,
    slots: [{ day, start: "18:40", end: "19:20", locked: true }],
  }),
);
const original = validate(plan);
const task = newTask({ title: "整理笔记", duration: 75, split: true });
const ranges = (slots) => slots.map((s) => [s.day, s.start, s.end].join(" "));

const whole = suggest(original, task, day, now);
assert.deepEqual(ranges(whole), ["2027-03-09 18:00 19:15"]);
console.log("允许跨日搜索", ranges(whole));

const urgent = { ...task, due: day };
const slots = suggest(original, urgent, day, now);
assert.deepEqual(ranges(slots), [day + " 18:00 18:40", day + " 19:20 19:55"]);
console.log("今天截止", ranges(slots));

const preview = place(original, { ...urgent, slots }, false, now);
assert.equal(preview.state.tasks.length, 2);
assert.deepEqual(original, plan);
assert.throws(
  () => suggest(original, { ...urgent, duration: 85 }, day, now),
  /最长空档 40/,
);
console.log("预览通过，原计划未改变。今天安排 85 分钟会失败。");
