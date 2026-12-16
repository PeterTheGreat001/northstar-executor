/** WMO codes supplied by the existing weather providers. Unknown data stays neutral. */
export function weatherScene(code?: number) {
  if (code === 0) return "clear";
  if (code === 1 || code === 2) return "partly";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code ?? -1))
    return "rain";
  if ([71, 73, 75, 77, 85, 86].includes(code ?? -1)) return "snow";
  if ([95, 96, 97, 99].includes(code ?? -1)) return "storm";
  return "unknown";
}
