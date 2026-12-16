export function daylight(lat, lon, now = Date.now()) {
  const d = new Date(now),
    year = d.getUTCFullYear(),
    days = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 864e5;
  const day = Math.floor((now - Date.UTC(year, 0, 1)) / 864e5) + 1,
    hour = d.getUTCHours() + d.getUTCMinutes() / 60;
  const g = ((2 * Math.PI) / days) * (day - 1 + (hour - 12) / 24),
    c = Math.cos,
    s = Math.sin;
  const eq =
    229.18 *
    (75e-6 +
      1868e-6 * c(g) -
      0.032077 * s(g) -
      0.014615 * c(2 * g) -
      0.040849 * s(2 * g));
  const decl =
    6918e-6 -
    0.399912 * c(g) +
    0.070257 * s(g) -
    6758e-6 * c(2 * g) +
    907e-6 * s(2 * g) -
    2697e-6 * c(3 * g) +
    148e-5 * s(3 * g);
  const rad = Math.PI / 180,
    ha = (hour * 60 + eq + 4 * lon) / 4 - 180;
  return (
    s(lat * rad) * s(decl) + c(lat * rad) * c(decl) * c(ha * rad) >
    c(90.833 * rad)
  );
}
