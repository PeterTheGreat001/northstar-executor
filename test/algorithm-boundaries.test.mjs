import test from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  blocked,
  empty,
  length,
  newTask,
  place,
  suggest,
  validate,
} from "../src/plan.mjs";

const day = "2027-03-08";
const tomorrow = addDays(day, 1);
const now = { day, minute: 480 };
const slot = (start, end, date = day, locked = false) => ({
  day: date,
  start,
  end,
  locked,
});
const fixed = (start, end, date) => {
  const s = slot(start, end, date, true);
  return newTask({
    title: "会议",
    kind: "event",
    duration: length(s),
    slots: [s],
  });
};
const record = { day, minutes: 10, note: "" };

test("当前分钟不能起排，只有起点对齐五分钟，整块允许短于 15 分钟", () => {
  const plan = empty("UTC");
  const task = newTask({ title: "回信", duration: 7 });
  assert.deepEqual(suggest(plan, task, day, { day, minute: 540 }), [
    slot("09:05", "09:12"),
  ]);
});

test("前置工作排满可以预排，标记完成之前后续任务仍受阻", () => {
  const plan = empty("UTC");
  const parent = newTask({
    title: "整理材料",
    duration: 60,
    slots: [slot("09:00", "09:30")],
  });
  const task = newTask({ title: "汇报", parent: parent.id });
  plan.tasks.push(parent, task);
  assert.throws(() => suggest(plan, task, day, now), /请先安排前置任务/);
  parent.slots.push(slot("10:00", "10:30"));
  task.slots = suggest(plan, task, day, now);
  assert.deepEqual(task.slots, [slot("10:30", "11:00")]);
  assert.ok(blocked(validate(plan), task));
  parent.doneOn = day;
  assert.ok(!blocked(validate(plan), task));
});

test("续做额度只扣除其他有记录任务的未锁定块，锁定块仍然占用时间", () => {
  const plan = empty("UTC");
  plan.tasks.push(
    newTask({
      title: "复习",
      duration: 55,
      records: [record],
      slots: [slot("09:00", "09:15"), slot("09:15", "09:45", day, true)],
    }),
  );
  const task = newTask({
    title: "练习",
    duration: 40,
    records: [record],
    split: true,
    due: day,
  });
  assert.throws(() => suggest(validate(plan), task, day, now), /最长空档 15/);
  assert.deepEqual(suggest(plan, { ...task, duration: 25 }, day, now), [
    slot("09:45", "10:00"),
  ]);
});

test("直接冲突中后一个任务被锁定，前一个任务的试排也不会写回", () => {
  const plan = empty("UTC");
  plan.tasks.push(
    newTask({ title: "草拟", slots: [slot("10:00", "10:30")] }),
    fixed("10:30", "11:00"),
  );
  const before = validate(plan);
  assert.throws(() => place(plan, fixed("10:15", "10:45"), true, now), /会议/);
  assert.deepEqual(plan, before);
});

test("已知局限示例：贪心拆分可能漏掉先跳过短空档的解", () => {
  const plan = empty("UTC");
  plan.windows = [{ start: "09:00", end: "10:00" }];
  plan.tasks.push(fixed("09:20", "09:35"), fixed("09:15", "10:00", tomorrow));
  const task = newTask({
    title: "复习",
    records: [record],
    duration: 50,
    split: true,
    due: tomorrow,
  });
  assert.throws(() => suggest(plan, task, day, now), /最长空档 25/);
  const slots = [slot("09:35", "10:00"), slot("09:00", "09:15", tomorrow)];
  assert.equal(
    slots.reduce((total, s) => total + length(s), 0),
    40,
  );
  assert.doesNotThrow(() => place(plan, { ...task, slots }, false, now));
});
