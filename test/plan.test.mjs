import test from "node:test";
import assert from "node:assert/strict";
import {
  newTask,
  id,
  minutes,
  validate,
  empty,
  place,
  suggest,
  applyTemplate,
  detach,
  items,
  addDays,
  localNow,
  readBackup,
  remaining,
} from "../src/plan.mjs";
const day = "2027-03-08",
  now = { day, minute: 440 };
const slot = (start, end, locked = true) => ({ day, start, end, locked });
function base(start, end) {
  const p = empty("UTC");
  p.windows = [{ start, end }];
  return p;
}
function event(start, end) {
  return newTask({
    title: "固定事件",
    kind: "event",
    duration: minutes(end) - minutes(start),
    slots: [slot(start, end)],
  });
}
test("A 手动窗口与半开边界", () => {
  const p = base("14:00", "15:30");
  p.tasks.push(event("14:30", "15:00"));
  assert.deepEqual(suggest(p, newTask(), day, now, 1), [
    slot("14:00", "14:30", false),
  ]);
  assert.throws(
    () => suggest(p, newTask({ duration: 45 }), day, now, 1),
    /最长空档 30/,
  );
});
test("B 学生作业拆分，不能越过截止日", () => {
  const p = base("18:00", "20:00");
  p.tasks.push(event("18:40", "19:20"));
  const t = newTask({ duration: 75, split: true, due: day });
  assert.deepEqual(suggest(p, t, day, now), [
    slot("18:00", "18:40", false),
    slot("19:20", "19:55", false),
  ]);
  assert.throws(() => suggest(p, { ...t, duration: 85 }, day, now));
});
test("C 临时加会不改原方案，保护锁定时间和手动记录", () => {
  const p = base("09:00", "12:00");
  const writing = newTask({
    title: "写作",
    duration: 60,
    slots: [slot("10:00", "11:00", false)],
  });
  p.tasks.push(event("09:00", "10:00"), writing);
  const add = event("10:15", "10:45");
  assert.throws(() => place(p, add, false, now));
  assert.equal(place(p, add, true, now).moved[0].slots[0].start, "10:45");
  assert.equal(writing.slots[0].start, "10:00");
  writing.slots[0].locked = true;
  assert.throws(() => place(p, add, true, now));
});
test("D 部分进度和已排余量不重复", () => {
  const p = base("09:00", "10:00"),
    t = newTask({
      title: "复习",
      duration: 90,
      split: true,
      records: [{ day, minutes: 35, note: "已读" }],
      slots: [slot("09:00", "09:20")],
    });
  p.tasks.push(t);
  assert.equal(remaining(t), 55);
  assert.deepEqual(suggest(p, t, day, now), [
    slot("09:20", "09:40", false),
    { ...slot("09:00", "09:15", false), day: addDays(day, 1) },
  ]);
});
test("E 前置依赖与循环检测", () => {
  const p = base("14:00", "15:20"),
    a = event("14:00", "15:00");
  const b = newTask({ title: "B", parent: a.id, due: day });
  p.tasks.push(a, b);
  assert.throws(() => suggest(p, b, day, now), /最长空档 20/);
  a.parent = b.id;
  assert.throws(() => validate(p), /循环/);
});
test("双模板叠加、去重、保留手动修改", () => {
  const obj = {
    type: "student",
    title: "课程",
    start: day,
    begin: "08:00",
    end: "09:00",
    weeks: 4,
  };
  const a = applyTemplate(empty("UTC"), obj);
  assert.throws(() => applyTemplate(a, obj), /已添加/);
  const b = applyTemplate(a, {
    ...obj,
    type: "work",
    title: "例会",
    begin: "15:00",
    end: "16:00",
  });
  b.tasks[1].note = "保留";
  const c = detach(b, a.templates[0].id, now, true);
  assert.equal(c.tasks.length, 5);
  assert.equal(c.tasks[0].note, "保留");
  assert.equal(items(c, day).length, 1);
});
test("跨年日期和时区", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(
    localNow("Asia/Shanghai", new Date("2026-12-31T18:00Z")).day,
    "2027-01-01",
  );
  assert.equal(
    localNow("America/New_York", new Date("2026-12-31T18:00Z")).day,
    "2026-12-31",
  );
});
test("备份往返及异常数据校验", () => {
  const plan = empty("UTC");
  plan.tasks.push(newTask({ title: "首项" }));
  const b = { format: "northstar", version: 1, plan };
  assert.deepEqual(readBackup(JSON.parse(JSON.stringify(b))), plan);
  assert.throws(() => readBackup({ ...b, version: 2 }));
  assert.throws(() => validate({ ...plan, zone: "not-a-zone" }));
  plan.tasks[0].goal = id();
  assert.throws(() => readBackup(b));
});
test("2000 项任务和窗口校验", () => {
  const p = empty("UTC");
  p.tasks = Array.from({ length: 2000 }, (_, i) =>
    newTask({ title: "示例" + i }),
  );
  assert.equal(validate(p).tasks.length, 2000);
  p.windows.push({ start: "10:00", end: "11:00" });
  assert.throws(() => validate(p), /重叠/);
});
