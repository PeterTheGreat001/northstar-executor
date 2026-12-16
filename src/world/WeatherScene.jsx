"use client";
import { useEffect, useRef, useState } from "react";
import {
  Sun,
  Moon,
  Cloud,
  CloudSun,
  CloudMoon,
  CloudRain,
  CloudLightning,
  CloudFog,
  Snowflake,
  RefreshCw,
  Droplets,
  Pause,
  Play,
} from "lucide-react";
import { weatherLabel } from "./world.mjs";
import WeatherAtmosphere from "./weather-atmosphere";
import { weatherScene } from "./weather-scene";
export default function WeatherScene({ weather, city, busy, error, refresh }) {
  const root = useRef(null),
    [moving, setMoving] = useState(false),
    [paused, setPaused] = useState(false),
    [reduced, setReduced] = useState(false),
    [explicit, setExplicit] = useState(false);
  useEffect(() => {
    const apply = (mode) => {
      setPaused(mode === "paused");
      setExplicit(mode === "on");
    };
    try {
      apply(localStorage.getItem("nse-weather-motion"));
    } catch {}
    const update = (event) => apply(event.detail);
    window.addEventListener("nse-weather-motion", update);
    const sync = (event) => {
      if (event.key === "nse-weather-motion") apply(event.newValue);
    };
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("nse-weather-motion", update);
      window.removeEventListener("storage", sync);
    };
  }, []);
  useEffect(() => {
    let visible = false;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)"),
      sync = () => {
        setReduced(media.matches);
        setMoving(
          visible &&
            !paused &&
            (!media.matches || explicit) &&
            document.visibilityState === "visible",
        );
      };
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        sync();
      },
      { threshold: 0.05 },
    );
    if (root.current) observer.observe(root.current);
    document.addEventListener("visibilitychange", sync);
    media.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      media.removeEventListener("change", sync);
    };
  }, [paused, explicit]);
  const scene = weatherScene(weather?.code),
    night = !!weather && !weather.isDay,
    Icon =
      scene === "clear"
        ? night
          ? Moon
          : Sun
        : scene === "partly"
          ? night
            ? CloudMoon
            : CloudSun
          : scene === "fog"
            ? CloudFog
            : scene === "snow"
              ? Snowflake
              : scene === "storm"
                ? CloudLightning
                : scene === "rain"
                  ? CloudRain
                  : Cloud;
  const stopped = paused || (reduced && !explicit);
  const toggle = () => {
    const mode = stopped ? "on" : "paused";
    setPaused(mode === "paused");
    setExplicit(mode === "on");
    try {
      localStorage.setItem("nse-weather-motion", mode);
    } catch {}
    window.dispatchEvent(
      new CustomEvent("nse-weather-motion", { detail: mode }),
    );
  };
  return (
    <>
      <div
        ref={root}
        className="weather-strip weather-scene"
        data-weather={scene}
        data-night={night}
        data-moving={moving && !paused && !!weather}
        aria-label={`${city}天气`}
      >
        <WeatherAtmosphere
          code={weather?.code}
          scene={scene}
          night={night}
          moving={moving && !paused && !!weather}
        />
        <div className="weather-scene-head">
          <span>
            {city}
            <small>
              {weather?.stale || (weather && error)
                ? "缓存"
                : weather?.provider === "met-no"
                  ? "时段预报"
                  : weather
                    ? "当前估算"
                    : "天气"}
            </small>
          </span>
          <div className="weather-scene-controls">
            {weather && (
              <button
                type="button"
                className="weather-motion"
                aria-label={stopped ? "播放天气动效" : "暂停天气动效"}
                aria-pressed={stopped}
                onClick={toggle}
              >
                {stopped ? <Play size={12} /> : <Pause size={12} />}
              </button>
            )}
            <button
              className="weather-refresh"
              type="button"
              aria-label="刷新天气"
              disabled={busy}
              onClick={refresh}
            >
              <RefreshCw size={14} className={busy ? "spin" : ""} />
            </button>
          </div>
        </div>
        <div className="weather-scene-reading">
          <b>{weather ? Math.round(weather.temperature) + "°" : "—"}</b>
          <div>
            <span>
              <Icon size={18} />
              {weather
                ? weatherLabel(weather.code)
                : busy
                  ? "读取天气…"
                  : "暂无天气"}
            </span>
            {weather?.feelsLike != null && <small>城市中心 · °C</small>}
            {!weather && error && <small role="status">{error}</small>}
          </div>
        </div>
        {weather && (
          <div className="weather-scene-footer">
            {weather.feelsLike != null && (
              <div data-weather-surface>
                <small>体感</small>
                <strong>{Math.round(weather.feelsLike)}°</strong>
              </div>
            )}
            {weather.low != null && weather.high != null && (
              <div data-weather-surface>
                <small>今日温度</small>
                <strong>
                  {Math.round(weather.low)}°–{Math.round(weather.high)}°
                </strong>
              </div>
            )}
            {weather.rain != null && (
              <div
                data-weather-surface
                aria-label={`今日最高降水概率 ${weather.rain}%`}
              >
                <small>
                  <Droplets size={10} />
                  降水概率
                </small>
                <strong>{weather.rain}%</strong>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
