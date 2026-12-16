import test from "node:test";
import assert from "node:assert/strict";
import { weatherService } from "../server/weather.mjs";
import { localClock, worldCities } from "../src/world/world.mjs";
test("时区切换、跨日与城市列表", () => {
  const d = new Date("2026-12-14T18:15:42Z");
  assert.equal(localClock(d, "Asia/Shanghai").hour, "02");
  assert.equal(localClock(d, "Europe/London").hour, "18");
  assert.equal(new Set(worldCities.map((c) => c.id)).size, worldCities.length);
  for (const city of worldCities)
    assert.equal(localClock(d, city.zone).second, "42");
});
test("仅接受内置城市、合并并发请求和缓存", async () => {
  let n = 0;
  const get = weatherService(async (url) => {
    n++;
    assert.ok(url.startsWith("https://api.open-meteo.com/"));
    return Response.json({
      current: {
        temperature_2m: 10,
        weather_code: 0,
        time: Math.floor(Date.now() / 1000),
      },
      daily: {
        temperature_2m_max: [20],
        temperature_2m_min: [6],
        precipitation_probability_max: [1],
      },
    });
  });
  assert.equal((await get("not-a-city")).status, 400);
  const [a, b] = await Promise.all([get("london"), get("london")]);
  assert.equal((await a.json()).high, 20);
  assert.equal((await b.json()).temperature, 10);
  await get("london", true);
  assert.equal(n, 1);
});
test("天气源回退和全部离线", async () => {
  const get = weatherService(async (url) => {
    if (!url.startsWith("https://api.met.no/")) throw Error();
    return Response.json({
      properties: {
        timeseries: [
          {
            time: new Date().toISOString(),
            data: {
              instant: { details: { air_temperature: 8 } },
              next_1_hours: { summary: { symbol_code: "cloudy" } },
            },
          },
        ],
      },
    });
  });
  assert.equal((await (await get("tokyo")).json()).provider, "met-no");
  const fail = weatherService(async () => {
    throw Error();
  });
  assert.equal((await fail("tokyo")).status, 503);
});
