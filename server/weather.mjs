import { worldCities } from "../src/world/world.mjs";
import {
  weatherURL,
  parseOpenWeather,
  parseMetWeather,
  validWeather,
  freshUntil,
  timedFetch,
} from "../src/world/weather.mjs";

// This route is independent of the account and SQLite. Only the listed city coordinates
// can be requested. No browser headers or application data go to either provider.
export function weatherService(request = timedFetch) {
  const cache = new Map(),
    pending = new Map();
  async function load(city, saved) {
    for (const source of ["open-meteo", "met-no"]) {
      try {
        const primary = source === "open-meteo";
        const url = primary
          ? weatherURL(city)
          : "https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=" +
            city.lat +
            "&lon=" +
            city.lon;
        const response = await request(
          url,
          {
            headers: {
              Accept: "application/json",
              "User-Agent":
                "NorthstarExecutor/0.1 (self-hosted local weather panel)",
            },
          },
          5000,
        );
        if (!response.ok) continue;
        const raw = await response.json();
        const data = primary
          ? parseOpenWeather(raw, city)
          : parseMetWeather(raw, city, response.headers.get("expires"));
        if (!validWeather(data, city.id)) continue;
        cache.set(city.id, {
          data,
          until: freshUntil(data),
          retry: Date.now() + 60000,
        });
        return data;
      } catch {
        continue;
      }
    }
    const data = validWeather(saved?.data, city.id)
      ? { ...saved.data, stale: true }
      : null;
    cache.set(city.id, {
      data,
      until: Date.now() + 30000,
      retry: Date.now() + 30000,
    });
    return data;
  }
  return async function get(cityId, refresh = false) {
    const city = worldCities.find((c) => c.id === cityId);
    if (!city)
      return Response.json({ error: "请选择列表中的城市" }, { status: 400 });
    const saved = cache.get(cityId);
    let data;
    if (
      saved &&
      Date.now() < (refresh ? saved.retry : saved.until) &&
      (!saved.data || validWeather(saved.data, cityId))
    )
      data = saved.data;
    else {
      if (!pending.has(cityId))
        pending.set(
          cityId,
          load(city, saved).finally(() => pending.delete(cityId)),
        );
      data = await pending.get(cityId);
    }
    return Response.json(data || { error: "暂时无法读取天气，请稍后刷新" }, {
      status: data ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    });
  };
}
export const weather = weatherService();
