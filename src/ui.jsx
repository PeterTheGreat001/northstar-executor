import { useEffect, useRef, useState } from "react";
import {
  X,
  ChevronRight,
  LockKeyhole,
  Check,
  UserRound,
  Globe2,
  ArrowRight,
  KeyRound,
  Eye,
  EyeOff,
  Orbit,
  CloudSun,
} from "lucide-react";
import { SFNorthstar } from "./star";
import Sky from "./Sky";

export const dayNames = "一二三四五六日";
export const fmt = (d) =>
  Number(d.slice(5, 7)) + "月" + Number(d.slice(8)) + "日";
export const stamp = (s) => fmt(s.day) + " " + s.start + " – " + s.end;
export const initialZone =
  Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
export function WorldLink() {
  return (
    <a
      href="/?view=world"
      className="worldLink"
      target="_blank"
      rel="noreferrer"
      title="时钟与天气"
      aria-label="时钟与天气"
    >
      <CloudSun />
      <span>时钟与天气</span>
    </a>
  );
}
export function Brand() {
  return (
    <div className="brand">
      <SFNorthstar size={37} />
      <div>
        Northstar<small>EXECUTOR</small>
      </div>
    </div>
  );
}
export function Zone({ value, onChange }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {[
        ...new Set([
          initialZone,
          value,
          "UTC",
          ...Intl.supportedValuesOf("timeZone"),
        ]),
      ].map((z) => (
        <option key={z}>{z}</option>
      ))}
    </select>
  );
}
export function Modal({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label={title}
    >
      <div className="modalHead">
        <h2>{title}</h2>
        <button
          type="button"
          className="icon"
          aria-label="关闭"
          onClick={close}
        >
          <X />
        </button>
      </div>
      <div className="body">{children}</div>
    </dialog>
  );
}
export function Field({ label, children, wide = false }) {
  return (
    <label className={wide ? "wide" : ""}>
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Bar({
  cancel,
  submit = "保存",
  disabled = false,
  danger = false,
}) {
  return (
    <footer>
      <button type="button" className="soft" onClick={cancel}>
        取消
      </button>
      <button className={danger ? "danger" : "primary"} disabled={disabled}>
        <Check />
        {submit}
      </button>
    </footer>
  );
}
export function Notice({ error }) {
  return error ? (
    <p role="alert" className="error">
      {error}
    </p>
  ) : null;
}
export async function api(path, body) {
  const r = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const data = await r
    .json()
    .catch(() => ({ error: "响应异常，请检查数据大小或服务状态" }));
  if (!r.ok) throw Error(data.error || "无法读取数据");
  return data;
}
const initKey = new URLSearchParams(location.hash.slice(1)).get("setup") || "";
if (initKey) {
  sessionStorage.setItem("setup", initKey);
  history.replaceState(null, "", location.pathname);
}
export function Login({ setup, onSuccess, example }) {
  const [zone, setZone] = useState(initialZone),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [show, setShow] = useState(false);
  const [secret, updateSecret] = useState(() =>
    sessionStorage.getItem("setup"),
  );
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { name, password, key } = Object.fromEntries(
        new FormData(e.currentTarget),
      );
      await api(setup ? "setup" : "login", {
        name,
        password,
        key: key || secret,
        zone,
      });
      sessionStorage.removeItem("setup");
      await onSuccess(setup);
    } catch (e) {
      if (setup && e.message.includes("凭据")) {
        sessionStorage.removeItem("setup");
        updateSecret("");
      }
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth">
      <Sky />
      <div className="shade" />
      <div className="authLogo">
        <Brand />
        <WorldLink />
      </div>
      <div className="authText">
        <div className="over">
          <span className="beam" /> NORTHSTAR EXECUTOR
        </div>
        <h1>
          今天的行动，
          <br />
          长期的方向。
        </h1>
        <p>把目标放进日程，给变化留出空间。</p>
      </div>
      <form className="authCard" onSubmit={submit}>
        <div className="over">
          <Orbit /> 个人工作区
        </div>
        <h2>{setup ? "创建你的账号" : "欢迎回来"}</h2>
        <p>
          {setup
            ? "首次设置后，只有你能登录这份工作区。"
            : "登录后继续你的计划。"}
        </p>
        <Field label="账号">
          <div className="control">
            <UserRound />
            <input
              required
              autoComplete="username"
              name="name"
              maxLength="50"
              placeholder="输入登录名"
            />
          </div>
        </Field>
        <Field label="密码">
          <div className="control">
            <LockKeyhole />
            <input
              type={show ? "text" : "password"}
              autoComplete={setup ? "new-password" : "current-password"}
              required
              name="password"
              minLength="8"
              maxLength="128"
              placeholder={setup ? "至少 8 位" : "输入密码"}
            />
            <button
              type="button"
              className="icon"
              aria-label="显示或隐藏密码"
              onClick={() => setShow(!show)}
            >
              {show ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </Field>
        {setup && !secret && (
          <Field label="初始化凭据">
            <div className="control">
              <KeyRound />
              <input
                name="key"
                type="password"
                required
                placeholder="启动窗口中 #setup= 后的内容"
              />
            </div>
          </Field>
        )}
        {setup && (
          <Field label="个人时区">
            <div className="control">
              <Globe2 />
              <Zone value={zone} onChange={setZone} />
            </div>
          </Field>
        )}
        <Notice error={error} />
        <button className="primary" disabled={busy}>
          {busy ? "正在连接…" : setup ? "创建并进入" : "登录"}
          <ArrowRight />
        </button>
        <button className="sample" type="button" onClick={example}>
          体验示例工作区 <ChevronRight />
        </button>
      </form>
      <div className="authFoot">
        <span>NSE　/　0.1 ALPHA</span>
        <span>
          <i /> 自托管工作区
        </span>
      </div>
    </div>
  );
}
