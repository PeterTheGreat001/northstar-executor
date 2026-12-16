import { z } from "zod";

export const addDays = (d, n) => {
  const a = new Date(d + "T12:00:00Z");
  a.setUTCDate(a.getUTCDate() + n);
  return a.toISOString().slice(0, 10);
};
export const weekday = (d) => (new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7;
export const monday = (d) => addDays(d, -weekday(d));
export const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const clockTime = (n) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
export function localNow(zone, instant = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const { year, month, day, hour, minute } = Object.fromEntries(
    parts.map((p) => [p.type, p.value]),
  );
  return {
    day: [year, month, day].join("-"),
    minute: Number(hour) * 60 + Number(minute),
  };
}
export const id = () => crypto.randomUUID();
export const zoneSchema = z
  .string()
  .max(80)
  .refine((zone) => {
    try {
      localNow(zone);
      return true;
    } catch {
      return false;
    }
  });
const date = z
  .string()
  .date()
  .refine((d) => d >= "1900-01-01" && d <= "9999-01-01");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const uid = z.string().uuid();
const title = z.string().trim().min(1).max(160);
const span = z
  .object({ start: time, end: time })
  .strict()
  .refine((x) => x.start < x.end);
const slot = z
  .object({ day: date, start: time, end: time, locked: z.boolean() })
  .strict()
  .refine((x) => x.start < x.end);
const task = z
  .object({
    id: uid,
    title,
    kind: z.enum(["task", "event"]),
    duration: z.number().int().min(1).max(1440),
    slots: z.array(slot).max(100),
    note: z.string().max(4000),
    priority: z.enum(["normal", "high", "low"]).default("normal"),
    split: z.boolean(),
    due: date.or(z.literal("")),
    parent: uid.or(z.literal("")),
    goal: uid.or(z.literal("")),
    source: uid.or(z.literal("")),
    changed: z.boolean(),
    doneOn: date.or(z.literal("")),
    records: z
      .array(
        z
          .object({
            day: date,
            minutes: z.number().int().min(0).max(1440),
            note: z.string().max(500),
            final: z.boolean().optional(),
          })
          .strict(),
      )
      .max(500),
  })
  .strict();
const schema = z
  .object({
    zone: zoneSchema,
    carryLimit: z.number().int().min(15).max(720).default(30),
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    windows: z.array(span).min(1).max(4),
    tasks: z.array(task).max(2000),
    goals: z
      .array(
        z
          .object({
            id: uid,
            title,
            steps: z
              .array(z.object({ label: title, done: z.boolean() }).strict())
              .max(50),
          })
          .strict(),
      )
      .max(200),
    templates: z
      .array(
        z
          .object({
            id: uid,
            type: z.enum(["student", "work"]),
            title,
            start: date,
            weeks: z.number().int().min(1).max(24),
          })
          .strict(),
      )
      .max(100),
  })
  .strict();
export function empty(zone) {
  return {
    zone,
    carryLimit: 30,
    days: [0, 1, 2, 3, 4, 5, 6],
    windows: [
      { start: "09:00", end: "12:00" },
      { start: "14:00", end: "18:00" },
    ],
    tasks: [],
    goals: [],
    templates: [],
  };
}
export function newTask(props = {}) {
  return {
    id: id(),
    title: "",
    kind: "task",
    duration: 30,
    slots: [],
    note: "",
    priority: "normal",
    split: false,
    due: "",
    parent: "",
    goal: "",
    source: "",
    changed: false,
    doneOn: "",
    records: [],
    ...props,
  };
}
export const spent = (t) => t.records.reduce((a, r) => a + r.minutes, 0);
export const length = (s) => minutes(s.end) - minutes(s.start);
export const remaining = (t) =>
  t.doneOn ? 0 : Math.max(0, t.duration - spent(t));
export const overlaps = (a, b) => a.start < b.end && b.start < a.end;
export const ended = (s, now) =>
  s.day < now.day || (s.day === now.day && minutes(s.end) <= now.minute);
export const items = (p, d) =>
  p.tasks
    .flatMap((t) => t.slots.filter((s) => s.day === d).map((s) => ({ t, s })))
    .sort((a, b) => a.s.start.localeCompare(b.s.start));
export const blocked = (p, t) =>
  t.parent && !p.tasks.find((a) => a.id === t.parent)?.doneOn;
export function validate(input) {
  const result = schema.safeParse(input);
  if (!result.success)
    throw Error("数据格式有误，请检查日期、标题、时段和用时。");
  const p = result.data;
  const list = new Map(p.tasks.map((t) => [t.id, t])),
    goals = new Set(p.goals.map((g) => g.id)),
    templates = new Set(p.templates.map((g) => g.id));
  if (
    list.size !== p.tasks.length ||
    goals.size !== p.goals.length ||
    templates.size !== p.templates.length
  )
    throw Error("存在重复编号");
  if (
    p.windows.some((s, i) => p.windows.slice(i + 1).some((o) => overlaps(s, o)))
  )
    throw Error("可用时间不能重叠");
  const byDay = new Map();
  for (const t of p.tasks) {
    if (
      t.kind === "task" &&
      !t.doneOn &&
      t.slots.reduce((n, s) => n + length(s), 0) > remaining(t)
    )
      throw Error("已排时长超出剩余任务时长");
    if (
      (t.goal && !goals.has(t.goal)) ||
      (t.source && !templates.has(t.source))
    )
      throw Error("存在未关联的目标或模板");
    if (!t.doneOn && spent(t) >= t.duration)
      throw Error("已记录用时不能达到或超出未完成任务的总用时");
    if (t.kind === "event" && (t.slots.length !== 1 || !t.slots[0].locked))
      throw Error("固定事件需要一个明确的时间段");
    const seen = new Set([t.id]);
    let x = t;
    while (x.parent) {
      if (seen.has(x.parent)) throw Error("任务不能循环依赖");
      seen.add(x.parent);
      x = list.get(x.parent);
      if (!x) throw Error("请先解除其他任务对它的依赖");
    }
    const parent = list.get(t.parent);
    const last = parent?.slots
      .map((s) => s.day + s.end)
      .sort()
      .at(-1);
    if (
      !t.doneOn &&
      t.slots.length &&
      parent &&
      !parent.doneOn &&
      (!last ||
        parent.slots.reduce((a, s) => a + length(s), 0) < remaining(parent) ||
        t.slots.some((s) => s.day + s.start < last))
    )
      throw Error("请将后续任务安排在前置任务完成之后");
    for (const s of t.slots) {
      if (t.due && s.day > t.due && !t.doneOn) throw Error("时间超出截止日期");
      if (!byDay.has(s.day)) byDay.set(s.day, []);
      byDay.get(s.day).push({ s, t });
    }
  }
  for (const row of byDay.values()) {
    row.sort((a, b) => a.s.start.localeCompare(b.s.start));
    for (let i = 1; i < row.length; i++)
      if (overlaps(row[i - 1].s, row[i].s))
        throw Error("时间冲突：" + row[i - 1].t.title + " / " + row[i].t.title);
  }
  return p;
}
// All scheduling is in the owner's local calendar. An existing slot reserves its minutes once.
export function suggest(p, t, from, now, days = 7) {
  if (days < 1 || days > 60) throw Error("搜索范围为 1 至 60 天");
  const start = from < now.day ? now.day : from;
  const parent = p.tasks.find((a) => a.id === t.parent);
  const boundary =
    parent && !parent.doneOn
      ? parent.slots
          .map((s) => s.day + s.end)
          .sort()
          .at(-1)
      : "";
  if (
    parent &&
    !parent.doneOn &&
    (!boundary ||
      parent.slots.reduce((a, s) => a + length(s), 0) < remaining(parent))
  )
    throw Error("请先安排前置任务");
  let need = remaining(t) - t.slots.reduce((n, s) => n + length(s), 0);
  if (need <= 0) throw Error("剩余工作已全部安排");
  const gaps = [],
    limits = new Map();
  for (let n = 0; n < days; n++) {
    const day = addDays(start, n);
    if (t.due && day > t.due) break;
    if (!p.days.includes(weekday(day))) continue;
    const used = items(p, day)
      .filter((x) => x.t.id !== t.id && x.t.records.length && !x.s.locked)
      .reduce((n, x) => n + length(x.s), 0);
    const cap = t.records.length ? Math.max(0, p.carryLimit - used) : 1440;
    limits.set(day, cap);
    const busy = [
      ...items(p, day)
        .filter((o) => o.t.id !== t.id)
        .map((o) => o.s),
      ...t.slots.filter((s) => s.day === day),
    ].sort((a, b) => a.start.localeCompare(b.start));
    for (const w of [...p.windows].sort((a, b) =>
      a.start.localeCompare(b.start),
    )) {
      let cursor = Math.max(
        minutes(w.start),
        day === now.day ? now.minute + 1 : 0,
      );
      if (boundary) {
        if (day < boundary.slice(0, 10)) continue;
        if (day === boundary.slice(0, 10))
          cursor = Math.max(cursor, minutes(boundary.slice(10)));
      }
      for (const s of [...busy, { start: w.end, end: w.end }]) {
        cursor = Math.ceil(cursor / 5) * 5;
        const end = Math.min(minutes(w.end), minutes(s.start));
        if (end > cursor)
          gaps.push({ day, start: cursor, size: Math.min(end - cursor, cap) });
        cursor = Math.max(cursor, minutes(s.end));
        if (cursor >= minutes(w.end)) break;
      }
    }
  }
  const block = (g, size) => ({
    day: g.day,
    start: clockTime(g.start),
    end: clockTime(g.start + size),
    locked: false,
  });
  const whole = gaps.find((g) => g.size >= need);
  if (whole) return [block(whole, need)];
  const out = [];
  if (t.split)
    for (const g of gaps) {
      let size = Math.min(g.size, need, limits.get(g.day));
      if (need > size && need - size < 15) size = need - 15;
      if (size < 15) continue;
      out.push(block(g, size));
      limits.set(g.day, limits.get(g.day) - size);
      need -= size;
      if (!need) return out;
    }
  throw Error(
    "可用时间不足，最长空档 " +
      Math.max(0, ...gaps.map((g) => g.size)) +
      " 分钟。请调整窗口、允许拆分或先存为待安排。" +
      (t.records.length ? "续做每日上限可在设置中修改。" : ""),
  );
}
export function place(p, task, move, now) {
  const next = structuredClone(p);
  next.tasks = next.tasks.filter((a) => a.id !== task.id);
  const affected = next.tasks.filter((t) =>
    t.slots.some((s) =>
      task.slots.some((a) => a.day === s.day && overlaps(a, s)),
    ),
  );
  next.tasks.push(task);
  const moved = [];
  for (const other of affected) {
    const conflict = other.slots.filter((s) =>
      task.slots.some((a) => a.day === s.day && overlaps(a, s)),
    );
    if (
      !move ||
      other.doneOn ||
      other.records.length ||
      conflict.some(
        (s) =>
          s.locked ||
          s.day < now.day ||
          (s.day === now.day && minutes(s.start) <= now.minute),
      )
    )
      throw Error(
        "与「" + other.title + "」冲突，请调整时间或允许移动未锁定任务",
      );
    other.slots = other.slots.filter((s) => !conflict.includes(s));
    const slots = suggest(next, other, conflict[0].day, now);
    other.slots.push(...slots);
    moved.push({ title: other.title, old: conflict, slots });
  }
  return { state: validate(next), moved };
}
export function applyTemplate(p, { type, title, start, weeks, begin, end }) {
  const next = structuredClone(p);
  if (!title || begin >= end) throw Error("请检查名称和起止时间");
  if (
    next.templates.some(
      (a) => a.type === type && a.title === title && a.start === start,
    )
  )
    throw Error("该模板实例已添加");
  const source = id();
  next.templates.push({ id: source, type, title, start, weeks });
  for (let i = 0; i < weeks; i++)
    next.tasks.push(
      newTask({
        source,
        title,
        kind: "event",
        duration: minutes(end) - minutes(begin),
        slots: [
          { day: addDays(start, 7 * i), start: begin, end, locked: true },
        ],
      }),
    );
  return validate(next);
}
export function detach(p, source, now, clean) {
  const next = structuredClone(p);
  next.templates = next.templates.filter((x) => x.id !== source);
  next.tasks = next.tasks.filter((t) => {
    if (t.source !== source) return true;
    t.source = "";
    return (
      !clean ||
      t.changed ||
      t.doneOn ||
      t.note ||
      t.records.length ||
      next.tasks.some((x) => x.parent === t.id) ||
      t.slots.some(
        (s) =>
          s.day < now.day ||
          (s.day === now.day && minutes(s.start) <= now.minute),
      )
    );
  });
  return validate(next);
}
export function readBackup(data) {
  if (data?.format !== "northstar" || data.version !== 1)
    throw Error("请选择 NSE 通用版格式 1 的 JSON 备份");
  return validate(data.plan);
}
