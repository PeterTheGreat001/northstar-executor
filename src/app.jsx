import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef } from "react";
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  ChartNoAxesCombined,
  Settings2,
  Layers3,
  LogOut,
  Check,
  ArrowRight,
  ArrowUpRight,
  Clock3,
  Target,
  Undo2,
  Download,
  Upload,
  Trash2,
  LockKeyhole,
  PencilLine,
  Inbox,
  Sunrise,
  Compass,
  Sparkles,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  localNow,
  monday,
  items,
  weekday,
  addDays,
  id,
  empty,
  newTask,
  validate,
  remaining,
  readBackup,
  blocked,
  ended,
  clockTime,
} from "./plan.mjs";
import {
  Modal,
  Login,
  Brand,
  Zone,
  Field,
  Notice,
  api,
  dayNames,
  fmt,
  initialZone,
  stamp,
} from "./ui";
import { TaskEditor, Details, Templates, Goal } from "./Editors";
import Sky from "./Sky";
import "./style.css";

const nav = [
  ["today", "日程", CalendarDays],
  ["plan", "计划", CalendarRange],
  ["goals", "目标", Target],
  ["review", "复盘", ChartNoAxesCombined],
  ["settings", "设置", Settings2],
];
const range = (n = 7) => Array.from({ length: n }, (_, i) => i);
function demo() {
  const p = empty(initialZone),
    { day } = localNow(p.zone),
    goal = id();
  p.goals = [
    {
      id: goal,
      title: "完成个人作品集",
      steps: [
        { label: "整理素材", done: true },
        { label: "完成第一版", done: false },
        { label: "收集反馈", done: false },
      ],
    },
  ];
  p.tasks = [
    ["整理本周计划", "08:30", "09:00"],
    ["设计作品集首页", "09:30", "11:00"],
    ["项目进度同步", "14:00", "14:45"],
    ["阅读与笔记", "16:00", "16:45"],
    ["户外散步", "19:00", "19:30"],
  ].map(([title, start, end], i) =>
    newTask({
      title,
      duration: [30, 90, 45, 45, 30][i],
      slots: [{ day, start, end, locked: i === 2 }],
      kind: i === 2 ? "event" : "task",
      goal: i === 1 ? goal : "",
      doneOn: i === 0 ? day : "",
    }),
  );
  p.tasks.push(
    newTask({ title: "预订周末车票" }),
    newTask({ title: "整理参考资料", goal, due: addDays(day, 2) }),
  );
  return { plan: p, demo: true, name: "体验者", version: 0 };
}
function download(plan) {
  const a = document.createElement("a");
  a.download = "northstar-" + localNow(plan.zone).day + ".json";
  a.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          {
            format: "northstar",
            version: 1,
            exported: new Date().toISOString(),
            plan,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function App() {
  const [auth, setAuth] = useState(null),
    [state, set] = useState(null),
    [error, warn] = useState(""),
    [welcome, guide] = useState(false);
  async function enter(newOwner = false) {
    const s = await api("state");
    guide(newOwner);
    set(s);
  }
  async function init() {
    set(null);
    setAuth(null);
    warn("");
    try {
      const status = await api("status");
      if (status.authenticated) await enter();
      else setAuth(status);
    } catch {
      warn("暂时无法连接工作区，请检查本地服务。");
    }
  }
  useEffect(() => {
    init();
  }, []);
  if (state) return <Workspace first={state} welcome={welcome} exit={init} />;
  if (auth)
    return (
      <Login
        setup={auth.setup}
        onSuccess={enter}
        example={() => {
          guide(false);
          set(demo());
        }}
      />
    );
  return (
    <div className="loading">
      <Brand />
      {error ? (
        <>
          <Notice error={error} />
          <button onClick={init}>重试</button>
        </>
      ) : (
        "正在打开工作区…"
      )}
    </div>
  );
}
function Workspace({ first, welcome, exit }) {
  const [data, set] = useState(first),
    [page, go] = useState("today"),
    [modal, dialog] = useState(welcome ? { type: "welcome" } : null),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [message, tell] = useState(""),
    [instant, tick] = useState(new Date()),
    [selected, date] = useState(localNow(first.plan.zone).day),
    [draft, hold] = useState(null);
  const p = data.plan,
    now = localNow(p.zone, instant),
    timer = useRef(),
    lock = useRef(false);
  useEffect(() => {
    const i = setInterval(() => tick(new Date()), 15000);
    return () => {
      clearInterval(i);
      clearTimeout(timer.current);
    };
  }, []);
  const open = (type, props = {}) => {
      warn("");
      dialog({ type, ...props });
    },
    close = () => {
      if (!lock.current) {
        dialog(null);
        warn("");
      }
    };
  function toast(s) {
    tell(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => tell(""), 3200);
  }
  function navigate(v) {
    go(v);
    warn("");
    window.scrollTo(0, 0);
  }
  const showDay = (d) => {
    date(d);
    navigate("today");
  };
  async function save(plan, view, undo = false) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    warn("");
    try {
      let validated;
      try {
        validated = undo ? null : validate(plan);
      } catch (e) {
        warn(e.message);
        return;
      }
      let result;
      if (data.demo)
        result = {
          ...data,
          plan: undo ? data.previous : validated,
          previous: undo ? null : p,
          undo: !undo,
          version: data.version + 1,
        };
      else {
        const payload = {
          version: data.version,
          requestId: id(),
          ...(!undo ? { plan: validated } : {}),
        };
        let ack;
        try {
          ack = await api(undo ? "undo" : "save", payload);
        } catch (e) {
          if (e instanceof TypeError)
            ack = await api(undo ? "undo" : "save", payload);
          else throw e;
        }
        result = undo
          ? await api("state")
          : { ...data, ...ack, plan: validated };
      }
      set(result);
      hold(null);
      dialog(null);
      if (view) showDay(view);
      toast(
        undo
          ? "已撤销上一次修改"
          : data.demo
            ? "示例已更新，退出后不保留"
            : "已保存",
      );
    } catch (e) {
      warn(
        e instanceof TypeError
          ? "连接失败，当前输入已保留，请检查服务。"
          : e.message,
      );
      if (plan) hold(plan);
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  function toggle(t, actual = 0) {
    if (!t.doneOn && blocked(p, t)) {
      toast("请先完成前置任务");
      return;
    }
    const next = structuredClone(p),
      a = next.tasks.find((x) => x.id === t.id);
    a.doneOn = t.doneOn ? "" : now.day;
    if (actual > 0 && a.doneOn)
      a.records.push({
        day: now.day,
        minutes: actual,
        note: "完成记录",
        final: true,
      });
    if (!a.doneOn) a.records = a.records.filter((r) => !r.final);
    if (a.doneOn && a.kind === "task" && a.slots.length > 1) {
      const past = a.slots.filter((s) => s.day <= now.day);
      a.slots = past.length ? past : a.slots.slice(0, 1);
    }
    save(next);
  }
  const ctx = {
    p,
    data,
    now,
    selected,
    open,
    save,
    close,
    busy,
    error,
    toggle,
    exit,
    toast,
    showDay,
  };
  const add = () =>
    open("task", { day: selected < now.day ? now.day : selected });
  const undo = () => {
    if (confirm("撤销上一次保存的计划修改？")) save(null, null, true);
  };
  async function logout() {
    if (!data.demo) {
      try {
        await api("logout", {});
      } catch {
        toast("退出失败，请检查服务");
        return;
      }
    }
    exit();
  }
  useEffect(() => {
    const hotkey = (e) => {
      if (
        modal ||
        document.querySelector("dialog[open], .world.full") ||
        /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)
      )
        return;
      if (e.key === "n" && !e.ctrlKey && !e.metaKey) add();
      if (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key === "k")) {
        e.preventDefault();
        open("search");
      }
    };
    window.addEventListener("keydown", hotkey);
    return () => window.removeEventListener("keydown", hotkey);
  });
  return (
    <div className="shell">
      <aside>
        <Brand />
        <nav>
          {nav.map(([key, label, Icon]) => (
            <button
              key={key}
              className={page === key ? "active" : ""}
              onClick={() =>
                key === "today" ? showDay(now.day) : navigate(key)
              }
            >
              <Icon />
              {label}
            </button>
          ))}
        </nav>
        <div className="sideEnd">
          <button onClick={() => open("templates")}>
            <Layers3 />
            模板库
          </button>
          <div className="account">
            <b>{data.name[0].toUpperCase()}</b>
            <span>
              {data.name}
              <small>{data.demo ? "演示工作区" : "个人工作区"}</small>
            </span>
            <button
              className="icon"
              title="退出"
              aria-label="退出"
              onClick={logout}
            >
              <LogOut />
            </button>
          </div>
        </div>
      </aside>
      <main>
        {data.demo && (
          <div className="demo">
            <span>示例模式 · 修改仅在当前页面保留</span>
            <button onClick={logout}>
              退出体验 <ArrowRight />
            </button>
          </div>
        )}
        <header>
          <div className="headName">
            <Compass />
            {nav.find((n) => n[0] === page)[1]}
            <span>/</span>
            <time>
              {now.day.replaceAll("-", ".")}　{clockTime(now.minute)}
            </time>
          </div>
          <div className="tools">
            {page !== "today" && <WorldLink />}
            <button
              title="搜索任务 (/)"
              aria-label="搜索任务"
              className="icon"
              onClick={() => open("search")}
            >
              <Search />
            </button>
            <button
              title="撤销上次修改"
              aria-label="撤销上次修改"
              className="icon"
              disabled={!data.undo || busy}
              onClick={undo}
            >
              <Undo2 />
            </button>
            <button className="primary" onClick={add}>
              <Plus />
              新建任务
            </button>
          </div>
        </header>
        {error && (
          <div className="error" role="alert">
            {error}
            {draft && <button onClick={() => download(draft)}>导出草稿</button>}
            <button onClick={() => location.reload()}>重新载入</button>
          </div>
        )}
        {draft && !modal && !error && (
          <div className="error">
            上次保存失败，输入仍可导出。
            <button onClick={() => download(draft)}>导出草稿</button>
            <button onClick={() => location.reload()}>重新载入</button>
          </div>
        )}
        {page === "today" && <Today ctx={ctx} date={date} />}
        {page === "plan" && <Week ctx={ctx} date={date} />}
        {page === "goals" && <Goals ctx={ctx} />}
        {page === "review" && <Review ctx={ctx} date={date} />}
        {page === "settings" && (
          <Settings key={data.version} ctx={ctx} logout={logout} />
        )}
      </main>
      {modal?.type === "task" && <TaskEditor ctx={ctx} {...modal} />}
      {modal?.type === "detail" && <Details ctx={ctx} t={modal.t} />}
      {modal?.type === "goal" && <Goal ctx={ctx} goal={modal.g} />}
      {["welcome", "templates"].includes(modal?.type) && (
        <Templates ctx={ctx} welcome={modal.type === "welcome"} />
      )}
      {modal?.type === "search" && <SearchDialog ctx={ctx} />}
      {modal?.type === "assistant" && <Assistant ctx={ctx} />}
      {message && (
        <div role="status" className="toast">
          <Check />
          {message}
        </div>
      )}
    </div>
  );
}
function Row({ t, s, ctx }) {
  const { p, open, now, toggle } = ctx;
  const done = !!t.doneOn,
    late = !done && s && ended(s, now),
    event = t.kind === "event";
  const goal = p.goals.find((g) => g.id === t.goal);
  return (
    <div className={"row " + (done ? "complete" : "")}>
      <button
        className="check"
        aria-label={(done ? "重新打开" : "完成") + t.title}
        onClick={() => toggle(t)}
      >
        {done && <Check />}
      </button>
      <button className="rowBody" onClick={() => open("detail", { t })}>
        <span>
          {t.priority === "high" && <b className="urgent">优先 </b>}
          {t.title}
        </span>
        <small>
          {s ? s.start + " – " + s.end : remaining(t) + " 分钟"}
          {goal ? "　·　" + goal.title : ""}
          {t.due ? "　·　" + fmt(t.due) + " 截止" : ""}
        </small>
      </button>
      {done ? (
        <span className="badge done">完成</span>
      ) : blocked(p, t) ? (
        <span className="badge">等前置</span>
      ) : late ? (
        <span className="badge amber">待确认</span>
      ) : event ? (
        <span className="badge violet">固定</span>
      ) : s?.locked ? (
        <LockKeyhole size={14} />
      ) : null}
      <button
        className="icon"
        aria-label={"查看" + t.title}
        onClick={() => open("detail", { t })}
      >
        <ChevronRight />
      </button>
    </div>
  );
}
function pending(p) {
  return p.tasks
    .filter((t) => !t.slots.length && !t.doneOn)
    .sort(
      (a, b) =>
        (a.due || "9999").localeCompare(b.due || "9999") ||
        { high: 0, normal: 1, low: 2 }[a.priority] -
          { high: 0, normal: 1, low: 2 }[b.priority],
    );
}
function InboxPanel({ ctx }) {
  const arr = pending(ctx.p);
  return (
    <section>
      <h3>
        <Inbox />
        待安排 <em>{arr.length}</em>
        <button
          title="添加待办"
          aria-label="添加待办"
          className="icon push"
          onClick={() =>
            ctx.open("task", { day: ctx.now.day, defaultMode: "later" })
          }
        >
          <Plus />
        </button>
      </h3>
      {arr.map((t) => (
        <Row key={t.id} t={t} ctx={ctx} />
      ))}
      {!arr.length && <p className="hint">先记下要做的事，稍后再找时间。</p>}
    </section>
  );
}
function Dates({ selected, date, now }) {
  const a = monday(selected);
  return (
    <div className="dates">
      <button
        aria-label="上周"
        className="icon"
        onClick={() => date(addDays(selected, -7))}
      >
        <ChevronLeft />
      </button>
      {range().map((i) => {
        const day = addDays(a, i);
        return (
          <button
            className={
              (selected === day ? "chosen " : "") +
              (now.day === day ? "current" : "")
            }
            key={day}
            onClick={() => date(day)}
          >
            <small>{dayNames[i]}</small>
            {Number(day.slice(-2))}
          </button>
        );
      })}
      <button
        aria-label="下周"
        className="icon"
        onClick={() => date(addDays(selected, 7))}
      >
        <ChevronRight />
      </button>
    </div>
  );
}
function Today({ ctx, date }) {
  const { p, selected, now, open, data } = ctx,
    arr = items(p, selected);
  const done = arr.filter((a) => a.t.doneOn).length;
  const next = arr.find(
    (a) => !a.t.doneOn && !blocked(p, a.t) && !ended(a.s, now),
  );
  return (
    <>
      <div className="daily-horizon">
        <div className="hero">
          <Sky compact />
          <div className="heroContent">
            <div className="over">
              <span className="beam" />{" "}
              {selected === now.day ? "TODAY" : "DAILY PLAN"}　/　星期
              {dayNames[weekday(selected)]}
            </div>
            <h1>{fmt(selected)}</h1>
            {next ? (
              <button onClick={() => open("detail", { t: next.t })}>
                {next.s.start}　{next.t.title}
                <ArrowUpRight />
              </button>
            ) : (
              <p>
                {arr.length
                  ? done === arr.length
                    ? "当天的安排已全部完成。"
                    : "查看当天的执行情况。"
                  : "这一天想留时间给什么？"}
              </p>
            )}
          </div>
          <div className="counter">
            <small>完成进度</small>
            <strong>
              {done}
              <span> / {arr.length}</span>
            </strong>
            <progress max={arr.length || 1} value={done} />
          </div>
        </div>
        <World embedded />
      </div>
      <div className="columns">
        <div className="stack">
          <section className="timeline">
            <h3>
              <CalendarDays />
              当日安排{" "}
              <div className="push">
                <button className="text" onClick={() => date(now.day)}>
                  今天
                </button>
                <label className="datePick" title="选择日期">
                  <CalendarRange />
                  <input
                    aria-label="选择日期"
                    type="date"
                    value={selected}
                    onChange={(e) => e.target.value && date(e.target.value)}
                    onClick={(e) => e.target.showPicker?.()}
                  />
                </label>
              </div>
            </h3>
            <Dates {...{ selected, date, now }} />
            {arr.map(({ t, s }) => (
              <Row ctx={ctx} t={t} s={s} key={t.id + s.start} />
            ))}
            {!arr.length && (
              <div className="blank">
                <Sunrise />
                <h3>还没有安排</h3>
                <button
                  className="text"
                  onClick={() => open("task", { day: selected })}
                >
                  <Plus />
                  安排第一项任务
                </button>
              </div>
            )}
            <button
              className="dashed"
              onClick={() =>
                open("task", { day: selected, defaultMode: "event" })
              }
            >
              <CalendarPlus />
              添加固定事件
            </button>
          </section>
        </div>
        <div className="stack">
          <InboxPanel ctx={ctx} />
          <section className="shortcuts">
            <h3>
              <Compass />
              快捷操作
            </h3>
            <button onClick={() => open("templates")}>
              <Layers3 />
              学生与职场模板
              <ChevronRight />
            </button>
            <button onClick={() => open("goal")}>
              <Target />
              设定目标
              <ChevronRight />
            </button>
            <button onClick={() => open("assistant")}>
              <Sparkles />
              Penelope 日程助手
              <ChevronRight />
            </button>
          </section>
        </div>
      </div>
    </>
  );
}
function Title({ children, action }) {
  return (
    <div className="title">
      <h1>{children}</h1>
      {action}
    </div>
  );
}
function Week({ ctx, date }) {
  const { p, now, selected, open, showDay } = ctx;
  const start = monday(selected);
  return (
    <>
      <Title
        action={
          <button className="soft" onClick={() => open("templates")}>
            <Layers3 />
            模板库
          </button>
        }
      >
        每周计划
      </Title>
      <div className="columns">
        <section>
          <h3>
            {fmt(start)} — {fmt(addDays(start, 6))}
            <button className="text push" onClick={() => date(now.day)}>
              本周
            </button>
          </h3>
          <Dates {...{ selected, date, now }} />
          {range().map((i) => {
            const d = addDays(start, i),
              list = items(p, d);
            return (
              <div className="week" key={d}>
                <button onClick={() => showDay(d)}>
                  周{dayNames[i]}　{fmt(d)}
                  <ChevronRight />
                </button>
                {list.map(({ t, s }) => (
                  <button
                    className={"eventLine " + (t.doneOn ? "faded" : "")}
                    key={t.id + s.start}
                    onClick={() => open("detail", { t })}
                  >
                    {s.start} – {s.end}　{t.title}
                  </button>
                ))}
                {!list.length && (
                  <button
                    className="text"
                    onClick={() => open("task", { day: d })}
                  >
                    <Plus />
                    添加安排
                  </button>
                )}
              </div>
            );
          })}
        </section>
        <div className="stack">
          <InboxPanel ctx={ctx} />
          <section>
            <h3>每周固定安排</h3>
            {p.templates.map((t) => (
              <p key={t.id}>
                {t.title}　·　{t.weeks} 周
              </p>
            ))}
            <button className="text" onClick={() => open("templates")}>
              管理课程与例会
              <ArrowRight />
            </button>
          </section>
        </div>
      </div>
    </>
  );
}
function Goals({ ctx }) {
  const { p, open, save } = ctx;
  return (
    <>
      <Title
        action={
          <button className="soft" onClick={() => open("goal")}>
            <Plus />
            添加目标
          </button>
        }
      >
        长期目标
      </Title>
      <div className="cards">
        {!p.goals.length && (
          <section className="blank">
            <Target />
            <h3>给下一阶段定个目标</h3>
            <p>用里程碑跟踪进展，将任务关联到目标。</p>
            <button className="text" onClick={() => open("goal")}>
              创建目标
              <ArrowRight />
            </button>
          </section>
        )}
        {p.goals.map((g) => {
          const n = g.steps.filter((s) => s.done).length;
          return (
            <section key={g.id}>
              <h3>
                {g.title}
                <button
                  className="icon push"
                  aria-label="编辑目标"
                  onClick={() => open("goal", { g })}
                >
                  <PencilLine />
                </button>
              </h3>
              <p>
                里程碑　{n} / {g.steps.length}
              </p>
              <progress max={g.steps.length || 1} value={n} />
              {g.steps.map((s, i) => (
                <label className="inline" key={i}>
                  <input
                    type="checkbox"
                    checked={s.done}
                    onChange={() => {
                      const next = structuredClone(p);
                      next.goals.find((a) => a.id === g.id).steps[i].done =
                        !s.done;
                      save(next);
                    }}
                  />
                  {s.label}
                </label>
              ))}
              {p.tasks
                .filter((t) => t.goal === g.id)
                .map((t) => (
                  <Row ctx={ctx} key={t.id} t={t} />
                ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
function Review({ ctx, date }) {
  const { p, now, selected } = ctx,
    start = monday(selected),
    end = addDays(start, 6),
    within = (d) => d >= start && d <= end;
  const done = p.tasks.filter((t) => t.kind === "task" && within(t.doneOn)),
    due = p.tasks.filter(
      (t) => t.kind === "task" && within(t.due) && t.due < now.day,
    );
  const spentTime = p.tasks
    .flatMap((t) => t.records)
    .filter((r) => within(r.day))
    .reduce((a, b) => a + b.minutes, 0);
  const late = p.tasks.filter(
    (t) => !t.doneOn && t.slots.some((s) => within(s.day) && ended(s, now)),
  );
  const nums = range().map(
    (i) => done.filter((t) => t.doneOn === addDays(start, i)).length,
  );
  return (
    <>
      <Title>每周复盘</Title>
      <section>
        <h3>
          <button
            aria-label="上一周"
            className="icon"
            onClick={() => date(addDays(start, -7))}
          >
            <ChevronLeft />
          </button>
          {fmt(start)} — {fmt(end)}
          <button
            aria-label="下一周"
            className="icon"
            onClick={() => date(addDays(start, 7))}
          >
            <ChevronRight />
          </button>
          <button className="text push" onClick={() => date(now.day)}>
            本周
          </button>
        </h3>
        <div className="metrics">
          {[
            ["完成任务", done.length + " 项"],
            ["已记录投入", spentTime + " 分钟"],
            [
              "按期完成率",
              due.length
                ? Math.round(
                    (due.filter((t) => t.doneOn && t.doneOn <= t.due).length /
                      due.length) *
                      100,
                  ) + "%"
                : "—",
            ],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
        <div className="bars">
          {nums.map((n, i) => (
            <div key={i}>
              {n}
              <i style={{ height: 4 + (n / Math.max(1, ...nums)) * 85 }} />周
              {dayNames[i]}
            </div>
          ))}
        </div>
        <p className="hint">
          按期完成率只统计本周已过截止日的任务。投入仅累计手动记录的分钟数。
        </p>
      </section>
      <div className="columns">
        <section>
          <h3>已完成</h3>
          {!done.length && <p>本周暂无已完成的任务。</p>}
          {done.map((t) => (
            <Row ctx={ctx} key={t.id} t={t} />
          ))}
        </section>
        <section>
          <h3>待确认</h3>
          {!late.length && <p>没有需要补记的安排。</p>}
          {late.map((t) => (
            <Row ctx={ctx} key={t.id} t={t} />
          ))}
        </section>
      </div>
    </>
  );
}
function Settings({ ctx, logout }) {
  const { p, open, data, save, exit, toast, busy } = ctx;
  const [prefs, edit] = useState({
      zone: p.zone,
      days: p.days,
      windows: p.windows,
      carryLimit: p.carryLimit,
    }),
    [backup, restore] = useState(null),
    [err, warn] = useState(""),
    [pwd, pw] = useState("");
  async function read(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 12000000) throw Error("备份过大");
      restore(readBackup(JSON.parse(await file.text())));
      warn("");
    } catch {
      warn("无法读取备份，请检查格式、数据关联和可用时段。");
    }
  }
  async function password(e) {
    e.preventDefault();
    try {
      await api("password", Object.fromEntries(new FormData(e.target)));
      exit();
    } catch (e) {
      pw(e.message);
    }
  }
  return (
    <>
      <Title>工作区设置</Title>
      <div className="columns">
        <div className="stack">
          <section>
            <h3>
              <Clock3 />
              时间偏好
            </h3>
            <Field label="个人时区">
              <Zone
                value={prefs.zone}
                onChange={(zone) => edit({ ...prefs, zone })}
              />
            </Field>
            <p className="hint">
              修改后按新时区判断今天和当前时间，日程上的日期与钟点不变。
            </p>
            <h4>可用星期</h4>
            <div className="days">
              {range().map((i) => (
                <button
                  key={i}
                  aria-pressed={prefs.days.includes(i)}
                  className={prefs.days.includes(i) ? "chosen" : ""}
                  onClick={() =>
                    edit({
                      ...prefs,
                      days: prefs.days.includes(i)
                        ? prefs.days.filter((n) => n !== i)
                        : [...prefs.days, i],
                    })
                  }
                >
                  {dayNames[i]}
                </button>
              ))}
            </div>
            <h4>自动安排可用时段</h4>
            {prefs.windows.map((w, i) => (
              <div key={i} className="times">
                {["start", "end"].map((k) => (
                  <input
                    key={k}
                    type="time"
                    aria-label={k === "start" ? "开始时间" : "结束时间"}
                    value={w[k]}
                    onChange={(e) =>
                      edit({
                        ...prefs,
                        windows: prefs.windows.map((s, j) =>
                          j === i ? { ...s, [k]: e.target.value } : s,
                        ),
                      })
                    }
                  />
                ))}
                <button
                  aria-label="移除时段"
                  disabled={prefs.windows.length === 1}
                  className="icon"
                  onClick={() =>
                    edit({
                      ...prefs,
                      windows: prefs.windows.filter((_, j) => i !== j),
                    })
                  }
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            {prefs.windows.length < 4 && (
              <button
                className="text"
                onClick={() =>
                  edit({
                    ...prefs,
                    windows: [
                      ...prefs.windows,
                      { start: "19:00", end: "21:00" },
                    ],
                  })
                }
              >
                <Plus />
                添加时段
              </button>
            )}
            <Field label="部分完成后，每日自动续做上限（分钟）">
              <input
                type="number"
                min="15"
                max="720"
                value={prefs.carryLimit || ""}
                onChange={(e) =>
                  edit({ ...prefs, carryLimit: +e.target.value })
                }
              />
            </Field>
            <footer>
              <button
                disabled={busy}
                className="primary"
                onClick={() => save({ ...p, ...prefs })}
              >
                保存时间偏好
              </button>
            </footer>
          </section>
          <section>
            <h3>
              <Layers3 />
              安排模板
            </h3>
            <button className="text" onClick={() => open("templates")}>
              管理课程与例会 <ArrowRight />
            </button>
          </section>
        </div>
        <div className="stack">
          <section>
            <h3>
              <ShieldCheck />
              备份与恢复
            </h3>
            <p>
              导出所有计划、执行记录、目标和偏好，不包含账号和密码。请妥善保管文件。
            </p>
            <div className="actions">
              <button className="soft" onClick={() => download(p)}>
                <Download />
                导出备份
              </button>
              <label className="soft file">
                <Upload />
                恢复数据
                <input type="file" accept=".json" onChange={read} />
              </label>
            </div>
            <Notice error={err} />
            {backup && (
              <div className="preview">
                <h3>恢复前确认</h3>
                <p>
                  当前 {p.tasks.length} 项安排和 {p.goals.length} 个目标将替换为{" "}
                  {backup.tasks.length} 项安排和 {backup.goals.length}{" "}
                  个目标。建议先导出备份。
                </p>
                <footer>
                  <button className="soft" onClick={() => restore(null)}>
                    取消
                  </button>
                  <button
                    className="danger"
                    disabled={busy}
                    onClick={() => save(backup, localNow(backup.zone).day)}
                  >
                    确认替换
                  </button>
                </footer>
              </div>
            )}
          </section>
          <section>
            <h3>{data.name}</h3>
            <p>
              {data.demo ? "体验模式" : "个人工作区"} · 版本 {data.version}
            </p>
            {!data.demo && (
              <details>
                <summary>更改密码并退出所有设备</summary>
                <form onSubmit={password}>
                  <Field label="原密码">
                    <input
                      type="password"
                      name="old"
                      autoComplete="current-password"
                      required
                    />
                  </Field>
                  <Field label="新密码">
                    <input
                      minLength={8}
                      maxLength={128}
                      type="password"
                      name="password"
                      autoComplete="new-password"
                      required
                    />
                  </Field>
                  <Notice error={pwd} />
                  <button className="soft">更改密码</button>
                </form>
              </details>
            )}
            <button className="text red" onClick={logout}>
              <LogOut />
              {data.demo ? "退出示例" : "退出登录"}
            </button>
          </section>
        </div>
      </div>
    </>
  );
}
function SearchDialog({ ctx }) {
  const [q, type] = useState("");
  const matches = ctx.p.tasks.filter((t) =>
    (t.title + " " + t.note).toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <Modal title="搜索任务和事件" close={ctx.close}>
      <input
        autoFocus
        placeholder="输入名称或备注"
        value={q}
        onChange={(e) => type(e.target.value)}
      />
      <p>{matches.length} 项结果</p>
      {matches.slice(0, 100).map((t) => (
        <button
          key={t.id}
          className="choice"
          onClick={() => ctx.open("detail", { t })}
        >
          <span>
            {t.title}
            <small>
              {t.slots[0] ? stamp(t.slots[0]) : t.doneOn || "待安排"}
            </small>
          </span>
          <ChevronRight />
        </button>
      ))}
    </Modal>
  );
}
function Assistant({ ctx }) {
  const [q, ask] = useState("接下来做什么？");
  const { p, now } = ctx;
  const choices = [
    "接下来做什么？",
    "明天有什么安排？",
    "哪些任务快到期？",
    "还有什么没安排？",
  ];
  const list =
    q === choices[2]
      ? p.tasks
          .filter((t) => !t.doneOn && t.due && t.due <= addDays(now.day, 7))
          .sort((a, b) => a.due.localeCompare(b.due))
      : q === choices[3]
        ? pending(p)
        : items(p, addDays(now.day, q === choices[1] ? 1 : 0))
            .filter(({ t, s }) => !t.doneOn && !blocked(p, t) && !ended(s, now))
            .map((a) => a.t);
  return (
    <Modal title="Penelope" close={ctx.close}>
      <p>本地规则问答 · 仅使用当前工作区日程</p>
      <div className="actions">
        {choices.map((s) => (
          <button
            key={s}
            className={s === q ? "primary" : "soft"}
            onClick={() => ask(s)}
          >
            {s}
          </button>
        ))}
      </div>
      <h3>{q}</h3>
      {!list.length && <p>暂无符合条件的安排。</p>}
      {[...new Set(list)].map((t) => (
        <Row
          ctx={ctx}
          t={t}
          key={t.id}
          s={t.slots.find(
            (s) =>
              !ended(s, now) &&
              (q === choices[0]
                ? s.day === now.day
                : q === choices[1]
                  ? s.day === addDays(now.day, 1)
                  : true),
          )}
        />
      ))}{" "}
    </Modal>
  );
}
import { WorldLink } from "./ui";
import World from "./world/World";
createRoot(document.querySelector("#root")).render(
  new URLSearchParams(location.search).get("view") === "world" ? (
    <World />
  ) : (
    <App />
  ),
);
