import { daylight } from "./solar.mjs";
const numeric = (v) => typeof v === "number" && Number.isFinite(v);
export function weatherURL(city) {
  return (
    "https://api.open-meteo.com/v1/forecast?" +
    new URLSearchParams({
      latitude: String(city.lat),
      longitude: String(city.lon),
      current: "temperature_2m,apparent_temperature,is_day,weather_code",
      daily:
        "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      timezone: city.zone,
      timeformat: "unixtime",
      forecast_days: "1",
    })
  );
}
export function parseOpenWeather(j, city) {
  const c = j?.current,
    d = j?.daily;
  if (!c || ![c.temperature_2m, c.weather_code, c.time].every(numeric))
    throw Error("invalid weather data");
  const optional = (v) => (numeric(v) ? v : null);
  return {
    schema: 2,
    city: city.id,
    temperature: c.temperature_2m,
    feelsLike: optional(c.apparent_temperature),
    code: c.weather_code,
    isDay: daylight(city.lat, city.lon),
    high: optional(d?.temperature_2m_max?.[0]),
    low: optional(d?.temperature_2m_min?.[0]),
    rain: optional(d?.precipitation_probability_max?.[0]),
    observedAt: new Date(c.time * 1e3).toISOString(),
    fetchedAt: /* @__PURE__ */ new Date().toISOString(),
    provider: "open-meteo",
  };
}
export function validWeather(v, city) {
  return (
    v?.schema === 2 &&
    v?.city === city &&
    numeric(v.temperature) &&
    numeric(v.code) &&
    Number.isFinite(Date.parse(v.observedAt)) &&
    Number.isFinite(Date.parse(v.fetchedAt)) &&
    Date.now() - Date.parse(v.observedAt) < 3 * 36e5 &&
    Date.parse(v.observedAt) - Date.now() < 6e4
  );
}
export function freshUntil(v) {
  return Math.min(
    Date.parse(v.fetchedAt) + 20 * 6e4,
    Math.max(
      Date.parse(v.fetchedAt) + 10 * 6e4,
      Date.parse(v.expiresAt || "") || 0,
    ),
  );
}
export function parseMetWeather(j, city, expires) {
  const rows = j?.properties?.timeseries;
  if (!Array.isArray(rows)) throw Error("invalid weather data");
  const row = rows
    .filter(
      (r) =>
        Date.parse(r.time) <= Date.now() &&
        Date.now() - Date.parse(r.time) < 36e5,
    )
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time))[0];
  const temp = row?.data?.instant?.details?.air_temperature,
    symbol = row?.data?.next_1_hours?.summary?.symbol_code || "";
  if (!numeric(temp) || !symbol) throw Error("invalid weather data");
  const code = /thunder/.test(symbol)
    ? 95
    : /snow|sleet/.test(symbol)
      ? 71
      : /rain/.test(symbol)
        ? 61
        : /fog/.test(symbol)
          ? 45
          : /partlycloudy/.test(symbol)
            ? 2
            : /cloudy/.test(symbol)
              ? 3
              : /fair/.test(symbol)
                ? 1
                : /clearsky/.test(symbol)
                  ? 0
                  : -1;
  return {
    schema: 2,
    city: city.id,
    temperature: temp,
    feelsLike: null,
    code,
    isDay: daylight(city.lat, city.lon),
    high: null,
    low: null,
    rain: null,
    periodEnd: new Date(Date.parse(row.time) + 36e5).toISOString(),
    observedAt: row.time,
    fetchedAt: /* @__PURE__ */ new Date().toISOString(),
    provider: "met-no",
    expiresAt:
      expires && Number.isFinite(Date.parse(expires))
        ? new Date(Date.parse(expires)).toISOString()
        : void 0,
  };
}
export async function timedFetch(url, init = {}, milliseconds = 7e3) {
  const controller = new AbortController(),
    abort = () => controller.abort();
  if (init.signal?.aborted) controller.abort();
  init.signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, milliseconds);
  try {
    const r = await fetch(url, { ...init, signal: controller.signal });
    const body = await r.arrayBuffer();
    return new Response(body, {
      status: r.status,
      statusText: r.statusText,
      headers: r.headers,
    });
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", abort);
  }
}
