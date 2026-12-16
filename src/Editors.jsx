import { useState } from "react";
import {
  BookOpen,
  BriefcaseBusiness,
  Trash2,
  Clock,
  ArrowRight,
  ChevronRight,
} from "lucide-react";
import {
  newTask,
  minutes,
  spent,
  remaining,
  validate,
  id,
  addDays,
  place,
  suggest,
  applyTemplate,
  detach,
  blocked,
} from "./plan.mjs";
import { Modal, Bar, Notice, Field, stamp } from "./ui";
export function TaskEditor({ ctx, item, day, defaultMode }) {
  const { p, save, close, now, busy, error } = ctx;
  const [draft, set] = useState(() =>
    item
      ? structuredClone(item)
      : newTask({ kind: defaultMode === "event" ? "event" : "task" }),
  );
  const [mode, setMode] = useState(
    defaultMode || (item ? (item.slots.length ? "keep" : "later") : "auto"),
  );
  const [from, date] = useState(
      defaultMode === "auto" ? day : item?.slots[0]?.day || day,
    ),
    [start, time] = useState(item?.slots[0]?.start || "09:00"),
    [end, finish] = useState(item?.slots[0]?.end || "09:30");
  const [move, allow] = useState(false),
    [days, range] = useState(7),
    [preview, show] = useState(null),
    [err, warn] = useState("");
  const change = (patch) => set({ ...draft, ...patch });
  const event = draft.kind === "event";
  function prepare(e) {
    e.preventDefault();
    try {
      if (event && (!start || !end)) throw Error("请设置事件时间");
      if (!draft.title.trim()) throw Error("请填写标题");
      let t = {
        ...draft,
        changed: !!item || draft.changed,
        title: draft.title.trim(),
      };
      if (!event && t.duration <= spent(t))
        throw Error("预计用时必须大于已记录用时");
      if (mode === "auto") {
        t.slots = [];
        t.slots = suggest(p, t, from, now, days);
      }
      if (mode === "fixed" || mode === "event") {
        if (!from || !start || !end || end <= start)
          throw Error("结束时间须晚于开始时间");
        t.slots = [{ day: from, start, end, locked: true }];
        t.duration = minutes(end) - minutes(start) + spent(t);
      }
      if (mode === "later") t.slots = [];
      const { state, moved } = place(p, t, move, now);
      show({ t, state, moved, minute: now.minute, day: now.day });
      warn("");
    } catch (e) {
      warn(e.message);
    }
  }
  function submit(e) {
    e.preventDefault();
    if (
      preview.t.slots.some(
        (s) =>
          mode === "auto" &&
          s.day === now.day &&
          minutes(s.start) <= now.minute,
      ) ||
      preview.day !== now.day
    ) {
      show(null);
      warn("时间已变化，请重新预览");
      return;
    }
    save(preview.state, preview.t.slots[0]?.day);
  }
  return (
    <Modal
      close={close}
      title={
        preview
          ? "确认安排"
          : item
            ? "编辑安排"
            : event
              ? "添加固定事件"
              : "新建任务"
      }
    >
      {preview ? (
        <form onSubmit={submit}>
          <div className="preview">
            <h3>{preview.t.title}</h3>
            {!preview.t.slots.length && <p>放入待安排列表</p>}
            {preview.t.slots.map((s) => (
              <p key={stamp(s)}>
                <Clock />
                {stamp(s)} {s.locked ? " · 固定" : ""}
              </p>
            ))}
            {preview.moved.map((a) => (
              <div key={a.title}>
                将移动「{a.title}」
                <p>
                  {a.old.map(stamp).join("，")} →{" "}
                  {a.slots.map(stamp).join("，")}
                </p>
              </div>
            ))}
          </div>
          <p>
            {preview.moved.length
              ? "确认后将同时更新以上安排。"
              : mode === "auto"
                ? "已避开现有安排，优先选择完整空档。"
                : "其他安排保持原样。"}
          </p>
          <Notice error={error} />
          <footer>
            <button type="button" className="soft" onClick={() => show(null)}>
              返回修改
            </button>
            <button disabled={busy} className="primary">
              确认保存
            </button>
          </footer>
        </form>
      ) : (
        <form onSubmit={prepare}>
          <Field label={event ? "事件名称" : "任务名称"}>
            <input
              autoFocus
              required
              placeholder={event ? "例如　项目例会" : "接下来想完成什么？"}
              value={draft.title}
              maxLength={160}
              onChange={(e) => change({ title: e.target.value })}
            />
          </Field>
          {!event && (
            <div className="tabs">
              {[
                ...(item?.slots.length ? [["keep", "保留时段"]] : []),
                ["auto", "找时间"],
                ["fixed", "指定时间"],
                ["later", "待安排"],
              ].map(([v, l]) => (
                <button
                  type="button"
                  key={v}
                  className={mode === v ? "active" : ""}
                  onClick={() => setMode(v)}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          {mode === "keep" &&
            draft.slots.map((s, i) => (
              <label className="inline" key={i}>
                <input
                  type="checkbox"
                  checked={s.locked}
                  onChange={() =>
                    change({
                      slots: draft.slots.map((a, j) =>
                        i === j ? { ...a, locked: !a.locked } : a,
                      ),
                    })
                  }
                />
                锁定 {stamp(s)}
              </label>
            ))}
          <div className="grid">
            {["auto", "fixed", "event"].includes(mode) && (
              <Field label={mode === "auto" ? "最早日期" : "日期"}>
                <input
                  required
                  type="date"
                  value={from}
                  onChange={(e) => date(e.target.value)}
                />
              </Field>
            )}
            {mode === "auto" && (
              <Field label="搜索范围">
                <select value={days} onChange={(e) => range(+e.target.value)}>
                  {[1, 3, 7, 14, 30, 60].map((n) => (
                    <option key={n} value={n}>
                      {n} 天
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {["auto", "later"].includes(mode) && (
              <Field label="预计总用时（分钟）">
                <input
                  type="number"
                  required
                  min={spent(draft) + 1}
                  max="1440"
                  value={draft.duration || ""}
                  onChange={(e) => change({ duration: +e.target.value })}
                />
              </Field>
            )}
            {["fixed", "event"].includes(mode) && (
              <>
                <Field label="开始">
                  <input
                    type="time"
                    required
                    value={start}
                    onChange={(e) => time(e.target.value)}
                  />
                </Field>
                <Field label="结束">
                  <input
                    type="time"
                    required
                    value={end}
                    onChange={(e) => finish(e.target.value)}
                  />
                </Field>
              </>
            )}
            {!event && (
              <Field label="截止日期（可选）">
                <input
                  type="date"
                  value={draft.due}
                  onChange={(e) => change({ due: e.target.value })}
                />
              </Field>
            )}
          </div>
          {mode === "auto" && (
            <>
              <label className="inline">
                <input
                  type="checkbox"
                  checked={draft.split}
                  onChange={() => change({ split: !draft.split })}
                />
                允许拆分，每段至少 15 分钟
              </label>
              <p className="hint">
                可用时间　
                {p.windows.map((w) => w.start + " – " + w.end).join("，")}
                ，可在设置修改。
                {spent(draft) > 0
                  ? " 已做 " +
                    spent(draft) +
                    " 分钟，按剩余用时安排，每日上限 " +
                    p.carryLimit +
                    " 分钟。"
                  : ""}
              </p>
            </>
          )}
          {["fixed", "event"].includes(mode) && (
            <label className="inline">
              <input
                type="checkbox"
                checked={move}
                onChange={() => allow(!move)}
              />
              冲突时可以移动未开始、未锁定的任务
            </label>
          )}
          {!event && (
            <div className="grid">
              <Field label="优先级">
                <select
                  value={draft.priority}
                  onChange={(e) => change({ priority: e.target.value })}
                >
                  <option value="high">优先</option>
                  <option value="normal">普通</option>
                  <option value="low">稍后</option>
                </select>
              </Field>
              <Field label="所属目标">
                <select
                  value={draft.goal}
                  onChange={(e) => change({ goal: e.target.value })}
                >
                  <option value="">无</option>
                  {p.goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="前置任务">
                <select
                  value={draft.parent}
                  onChange={(e) => change({ parent: e.target.value })}
                >
                  <option value="">无</option>
                  {p.tasks
                    .filter((a) => a.id !== draft.id && a.kind === "task")
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title}
                      </option>
                    ))}
                </select>
              </Field>
            </div>
          )}
          <Field label="备注">
            <textarea
              rows={2}
              maxLength={4000}
              value={draft.note}
              onChange={(e) => change({ note: e.target.value })}
            />
          </Field>
          <Notice error={err || error} />
          <Bar cancel={close} submit="预览安排" />
        </form>
      )}
    </Modal>
  );
}

export function Details({ ctx, t }) {
  const { p, now, open, save, close, error, busy } = ctx;
  const [actual, log] = useState("");
  const [value, set] = useState(""),
    [note, record] = useState(""),
    [err, warn] = useState("");
  function partial() {
    const n = Number(value);
    if (!Number.isInteger(n) || n <= 0 || n >= remaining(t)) {
      warn("请输入小于剩余时间的正整数，全部完成请点完成按钮。");
      return;
    }
    const next = structuredClone(p),
      a = next.tasks.find((x) => x.id === t.id);
    a.records.push({ day: now.day, minutes: n, note });
    a.changed = true;
    a.slots = [];
    save(next);
  }
  const locked = blocked(p, t);
  return (
    <Modal title="安排详情" close={close}>
      <h2>{t.title}</h2>
      {t.slots.map((s) => (
        <p key={stamp(s)}>
          {stamp(s)} {s.locked ? " · 固定" : ""}
        </p>
      ))}
      {t.due && <p>截止日期　{t.due}</p>}
      {t.parent && (
        <p>
          前置任务　{p.tasks.find((a) => a.id === t.parent)?.title} ·{" "}
          {locked ? "等待完成" : "已完成"}
        </p>
      )}
      {t.note && <div className="preview note">{t.note}</div>}
      {t.records.map((r, i) => (
        <p key={i}>
          {r.day}　已做 {r.minutes} 分钟　{r.note}
        </p>
      ))}
      {t.doneOn ? (
        <p>{t.doneOn} 已完成</p>
      ) : (
        t.kind === "task" && (
          <>
            <p>剩余 {remaining(t)} 分钟</p>
            <Field label="完成时记录本次实际用时（选填，分钟）">
              <input
                type="number"
                min="1"
                max="1440"
                value={actual}
                placeholder="不填则仅记录完成状态"
                onChange={(e) => log(e.target.value)}
              />
            </Field>
            <details>
              <summary>记录部分进度</summary>
              <div className="grid">
                <input
                  type="number"
                  placeholder="本次用时（分钟）"
                  value={value}
                  onChange={(e) => set(e.target.value)}
                />
                <input
                  placeholder="进度备注"
                  maxLength={500}
                  value={note}
                  onChange={(e) => record(e.target.value)}
                />
              </div>
              <p className="hint">
                保留已做记录，释放原计划时段。余量回到待安排列表。
              </p>
              <button
                disabled={busy || !!locked}
                className="soft"
                onClick={partial}
              >
                记录并稍后续做
              </button>
            </details>
          </>
        )
      )}
      <Notice error={error || err} />
      <div className="actions">
        {!t.doneOn && (
          <button
            className="soft"
            onClick={() =>
              open("task", {
                item: t,
                day: now.day,
                defaultMode: t.kind === "event" ? "event" : undefined,
              })
            }
          >
            编辑 / 改期
          </button>
        )}
        {!t.doneOn && t.kind === "task" && (
          <button
            className="soft"
            onClick={() =>
              open("task", { item: t, defaultMode: "auto", day: now.day })
            }
          >
            重新找时间
          </button>
        )}
        <button
          className="primary"
          disabled={busy || !!locked}
          onClick={() => {
            if (
              actual &&
              (!Number.isInteger(+actual) || +actual < 1 || +actual > 1440)
            ) {
              warn("请填写 1 至 1440 的整数");
              return;
            }
            ctx.toggle(t, +actual);
          }}
        >
          {t.doneOn ? "重新打开" : "标记完成"}
        </button>
      </div>
      <button
        className="text red"
        onClick={() => {
          if (confirm("删除「" + t.title + "」及相关进度？"))
            save({ ...p, tasks: p.tasks.filter((a) => a.id !== t.id) });
        }}
      >
        <Trash2 />
        删除此项
      </button>
    </Modal>
  );
}
export function Templates({ ctx, welcome }) {
  const { p, save, close, now, busy, error } = ctx;
  const [type, choose] = useState(""),
    [title, name] = useState(""),
    [start, date] = useState(addDays(now.day, 1)),
    [weeks, count] = useState(4),
    [begin, setBegin] = useState("09:00"),
    [end, setEnd] = useState("10:00"),
    [next, set] = useState(),
    [err, warn] = useState("");
  const school = type === "student";
  function preview(e) {
    e.preventDefault();
    try {
      set(
        applyTemplate(p, {
          type,
          title: title.trim(),
          start,
          weeks,
          begin,
          end,
        }),
      );
      warn("");
    } catch (e) {
      warn(e.message);
    }
  }
  return (
    <Modal title={welcome ? "选择你的起点" : "模板库"} close={close}>
      {!type ? (
        <>
          <p>按需添加每周的固定安排。两种模板可以搭配使用。</p>
          {[
            [BookOpen, "student", "学生", "课程 · 自习 · 实验课"],
            [BriefcaseBusiness, "work", "职场", "周会 · 评审 · 固定办公"],
          ].map(([Icon, k, l, desc]) => (
            <button key={k} className="choice" onClick={() => choose(k)}>
              <Icon />
              <span>
                {l}
                <small>{desc}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
          {welcome && (
            <button className="sample" onClick={close}>
              从空白日程开始 <ArrowRight />
            </button>
          )}
          {p.templates.length > 0 && <h3>已应用</h3>}
          {p.templates.map((a) => (
            <div className="simple" key={a.id}>
              <div>
                {a.title}
                <small>
                  {a.start} 起 · {a.weeks} 周
                </small>
              </div>
              <button
                className="text"
                onClick={() => save(detach(p, a.id, now, false))}
              >
                解除关联
              </button>
              <button
                className="icon red"
                title="清理未来安排"
                onClick={() => {
                  if (
                    confirm(
                      "清理未修改且未开始的安排？已有记录和手动修改将保留。",
                    )
                  )
                    save(detach(p, a.id, now, true));
                }}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </>
      ) : next ? (
        <>
          <h3>将添加 {weeks} 项固定安排</h3>
          {next.tasks.slice(p.tasks.length).map((t) => (
            <p key={t.id}>
              {stamp(t.slots[0])}　{t.title}
            </p>
          ))}
          <footer>
            <button className="soft" onClick={() => set(null)}>
              返回
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() => save(next, start)}
            >
              应用模板
            </button>
          </footer>
        </>
      ) : (
        <form onSubmit={preview}>
          <Field label={school ? "课程名称" : "例会名称"}>
            <input
              required
              value={title}
              onChange={(e) => name(e.target.value)}
              placeholder={school ? "例如　设计基础" : "例如　周一例会"}
            />
          </Field>
          <div className="grid">
            <Field label="第一次日期">
              <input
                required
                type="date"
                min={now.day}
                value={start}
                onChange={(e) => date(e.target.value)}
              />
            </Field>
            <Field label="每周一次，共几周">
              <input
                required
                type="number"
                min="1"
                max="24"
                value={weeks || ""}
                onChange={(e) => count(+e.target.value)}
              />
            </Field>
            <Field label="开始">
              <input
                required
                type="time"
                value={begin}
                onChange={(e) => setBegin(e.target.value)}
              />
            </Field>
            <Field label="结束">
              <input
                required
                type="time"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </Field>
          </div>
          <Notice error={err} />
          <Bar cancel={() => choose("")} submit="预览模板" />
        </form>
      )}
      <Notice error={error} />
    </Modal>
  );
}

export function Goal({ ctx, goal }) {
  const { p, save, close, busy, error } = ctx;
  const [title, set] = useState(goal?.title || ""),
    [steps, list] = useState(goal?.steps.map((a) => a.label).join("\n") || "");
  function finish(e) {
    e.preventDefault();
    const g = {
      id: goal?.id || id(),
      title,
      steps: steps
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean)
        .map((label) => ({
          label,
          done: goal?.steps.find((s) => s.label === label)?.done || false,
        })),
    };
    save({ ...p, goals: [...p.goals.filter((a) => a.id !== g.id), g] });
  }
  return (
    <Modal title={goal ? "编辑目标" : "新建目标"} close={close}>
      <form onSubmit={finish}>
        <Field label="目标">
          <input required value={title} onChange={(e) => set(e.target.value)} />
        </Field>
        <Field label="里程碑（每行一项）">
          <textarea
            rows={6}
            value={steps}
            onChange={(e) => list(e.target.value)}
          />
        </Field>
        <Notice error={error} />
        <Bar cancel={close} disabled={busy} />
      </form>
      {goal && (
        <button
          className="text red"
          onClick={() => {
            if (confirm("移除目标和里程碑？关联的任务将保留。"))
              save({
                ...p,
                goals: p.goals.filter((g) => g.id !== goal.id),
                tasks: p.tasks.map((t) =>
                  t.goal === goal.id ? { ...t, goal: "" } : t,
                ),
              });
          }}
        >
          移除目标
        </button>
      )}
    </Modal>
  );
}
