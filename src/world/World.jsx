import { useEffect, useState, useRef } from "react";
import {
  ChevronDown,
  SunMoon,
  Moon,
  Sun,
  Maximize2,
  Minimize2,
  ArrowLeft,
  CloudSun,
  Globe2,
  Search,
} from "lucide-react";
import { Brand, Modal, initialZone } from "../ui";
import Sky from "../Sky";
import { worldCities, localClock } from "./world.mjs";
import { validWeather } from "./weather.mjs";
import { TimeStage, styleOptions } from "./TimeStage";
import WeatherScene from "./WeatherScene";
import "./clock.css";
import "./weather.css";
import "./world.css";

const keyPrefix = "nse-world-";
const prefs = {
  style: styleOptions.map((o) => o.value),
  mode: ["auto", "night", "day"],
  city: [...worldCities.map((c) => c.id), ""],
  weather: ["on", "off"],
};
function read(key) {
  try {
    return localStorage.getItem(keyPrefix + key);
  } catch {
    return null;
  }
}
function usePref(key, initial) {
  const values = prefs[key];
  const [v, set] = useState(() => {
    const value = read(key);
    return values.includes(value) ? value : initial;
  });
  useEffect(() => {
    function sync(event) {
      if (event.key === keyPrefix + key) {
        set(values.includes(event.newValue) ? event.newValue : initial);
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key, initial, values]);
  return [
    v,
    (next) => {
      set(next);
      try {
        localStorage.setItem(keyPrefix + key, next);
      } catch {}
    },
  ];
}

function CityList({ pick, close, city }) {
  const [q, filter] = useState("");
  const found = worldCities.filter((c) =>
    [c.en, c.name, c.id].some((a) =>
      a.toLowerCase().includes(q.trim().toLowerCase()),
    ),
  );
  return (
    <Modal title="切换城市" close={close}>
      <div className="control">
        <Search />
        <input
          autoFocus
          aria-label="搜索城市"
          placeholder="搜索中文或英文城市名"
          value={q}
          onChange={(e) => filter(e.target.value)}
        />
      </div>
      {!found.length && <p>未找到这个城市，请试试其他名称。</p>}
      {[...new Set(found.map((c) => c.group))].map((group) => (
        <div key={group}>
          <h4>{group}</h4>
          <div className="cityGrid">
            {found
              .filter((c) => c.group === group)
              .map((c) => (
                <button
                  key={c.id}
                  aria-pressed={city?.id === c.id}
                  onClick={() => pick(c.id)}
                >
                  {c.name}
                  <small>{c.en}</small>
                </button>
              ))}
          </div>
        </div>
      ))}
    </Modal>
  );
}

function Clock({ zone }) {
  const [instant, tick] = useState(() => new Date());
  const [style, setStyle] = usePref("style", "float");
  const [mode, setMode] = usePref("mode", "auto");
  const t = localClock(instant, zone);
  const night =
    mode === "night" || (mode === "auto" && (+t.hour >= 22 || +t.hour < 7));
  const Icon = mode === "auto" ? SunMoon : night ? Moon : Sun;
  useEffect(() => {
    let timer;
    function sync() {
      clearInterval(timer);
      if (!document.hidden) {
        tick(new Date());
        timer = setInterval(() => tick(new Date()), 1000);
      }
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return (
    <div className="watch-body">
      <div className="standby-panel" data-style={style} data-night={night}>
        <div className="standby-head">
          <span className="clock-offset">
            {t.offset} · {zone}
          </span>
          <button
            className="standby-mode"
            title="切换日夜配色"
            onClick={() =>
              setMode({ auto: "day", day: "night", night: "auto" }[mode])
            }
          >
            <Icon />
            {{ auto: "自动", day: "日间", night: "夜间" }[mode]}
          </button>
        </div>
        <TimeStage time={t} night={night} style={style} />
        <div className="standby-footer">
          <p className="clock-date">{t.date}</p>
          <span className="standby-seconds">
            {t.second}
            <small>秒</small>
          </span>
        </div>
        <div className="tabs">
          {styleOptions.map((a) => (
            <button
              key={a.value}
              className={style === a.value ? "active" : ""}
              aria-pressed={a.value === style}
              onClick={() => setStyle(a.value)}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Forecast({ city }) {
  const [report, set] = useState(null),
    [busy, wait] = useState(true),
    [error, warn] = useState(""),
    [message, notify] = useState("");
  const fetchNow = useRef(null);
  useEffect(() => {
    let active = true,
      controller,
      previous;
    async function sync(manual = false) {
      if (document.hidden && !manual) return;
      if (controller) return;
      controller = new AbortController();
      wait(true);
      warn("");
      notify("");
      const timeout = setTimeout(() => controller.abort(), 12500);
      try {
        const r = await fetch(
          "/api/weather?city=" + city.id + (manual ? "&refresh=1" : ""),
          { signal: controller.signal, cache: "no-store" },
        );
        const data = await r.json();
        if (!active) return;
        if (!r.ok || !validWeather(data, city.id)) throw Error();
        if (data.stale) warn("天气服务暂不可用，显示上次结果");
        else if (manual)
          notify(
            previous?.fetchedAt === data.fetchedAt
              ? "已是最近缓存，请稍后再试"
              : "天气已更新",
          );
        previous = data;
        set(data);
      } catch {
        if (active) {
          const usable = validWeather(previous, city.id);
          set(usable ? { ...previous, stale: true } : null);
          warn(usable ? "连接失败，显示上次结果" : "天气暂不可用，请稍后重试");
        }
      } finally {
        clearTimeout(timeout);
        controller = null;
        if (active) wait(false);
      }
    }
    fetchNow.current = () => sync(true);
    const update = () => sync();
    update();
    const timer = setInterval(update, 10 * 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      controller?.abort();
    };
  }, [city.id]);
  const source = report?.provider === "met-no";
  const local = report && localClock(new Date(report.observedAt), city.zone);
  return (
    <div className="forecast">
      <WeatherScene
        weather={report}
        city={city.name}
        busy={busy}
        error={error}
        refresh={() => fetchNow.current?.()}
      />
      <div className="source">
        <span>
          {report
            ? local.date + " " + local.hour + ":" + local.minute
            : "城市中心预报"}
        </span>
        {report && (
          <a
            href={source ? "https://www.met.no/" : "https://open-meteo.com/"}
            target="_blank"
            rel="noreferrer"
          >
            {source ? "MET Norway" : "Open-Meteo"}
          </a>
        )}
      </div>
      <small role="status">{(report && error) || message}</small>
    </div>
  );
}

const automatic =
  worldCities.find(
    (c) =>
      c.zone === initialZone &&
      c.en.replaceAll(" ", "_").toLowerCase() ===
        initialZone.split("/").at(-1).toLowerCase(),
  ) || worldCities.find((c) => c.zone === initialZone);
export default function World({ embedded = false }) {
  const root = useRef(null);
  const [cityId, select] = usePref("city", "");
  const [enabled, enable] = usePref("weather", "on");
  const [choose, setChoose] = useState(false),
    [full, expand] = useState(false);
  const city = worldCities.find((c) => c.id === cityId) || automatic;
  useEffect(() => {
    if (!embedded) document.title = "时钟与天气 · NSE";
    const sync = () => expand(document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [embedded]);
  useEffect(() => {
    if (!full) return;
    function onKey(e) {
      if (e.key === "Escape" && !document.fullscreenElement && !choose)
        expand(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full, choose]);
  async function toggle() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (!full && document.fullscreenEnabled)
        await root.current.requestFullscreen();
      else expand(!full);
    } catch {
      expand(!full);
    }
  }
  return (
    <div
      ref={root}
      role="region"
      aria-label="世界时钟与天气"
      className={
        "world" + (embedded ? " world-inline" : "") + (full ? " full" : "")
      }
    >
      {(!embedded || full) && (
        <>
          <Sky />
          <div className="world-shade" />
          {!embedded && (
            <div className="world-bar">
              <Brand />
              <a href="/" className="worldLink">
                <ArrowLeft />
                返回工作区
              </a>
            </div>
          )}
        </>
      )}
      <div className="world-card">
        <div className="worldTop">
          <div>
            <div className="over">
              <Globe2 />
              世界此刻
            </div>
            <button
              className="pick"
              aria-label="切换城市"
              onClick={() => setChoose(true)}
            >
              {city?.name || "选择城市"}
              <ChevronDown />
            </button>
          </div>
          <button
            className="soft"
            aria-label={full ? "退出全屏" : "全屏"}
            title={full ? "退出全屏" : "全屏查看时钟与天气"}
            onClick={toggle}
          >
            {full ? <Minimize2 /> : <Maximize2 />}
            {full ? "退出全屏" : !embedded && "全屏"}
          </button>
        </div>
        <div className="worldGrid">
          <Clock zone={city?.zone || initialZone} />
          {enabled === "on" && city ? (
            <Forecast city={city} key={city.id} />
          ) : (
            <div className="offlineWeather">
              <CloudSun />
              <p>{city ? "天气已关闭，时钟继续运行" : "选择城市以读取天气"}</p>
              <button
                className="soft"
                onClick={() => (city ? enable("on") : setChoose(true))}
              >
                {city ? "开启天气" : "选择城市"}
              </button>
            </div>
          )}
        </div>
        <div className="worldBottom">
          <small>
            {embedded && !full ? (
              !cityId && city ? (
                "按时区显示，未使用定位"
              ) : (
                "城市切换不影响日程时区"
              )
            ) : (
              <>
                {!cityId && city
                  ? "按浏览器时区显示示例城市，未使用定位。"
                  : "切换城市不会更改日程时区。"}
                {enabled === "on" && city ? "天气按城市中心坐标查询。" : ""}
              </>
            )}
          </small>
          {city && enabled === "on" && (
            <button className="text" onClick={() => enable("off")}>
              关闭天气
            </button>
          )}
        </div>
      </div>
      {choose && (
        <CityList
          city={city}
          close={() => setChoose(false)}
          pick={(id) => {
            select(id);
            setChoose(false);
          }}
        />
      )}
    </div>
  );
}
