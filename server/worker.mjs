import { api } from "./api.mjs";
export default {
  fetch(request, env) {
    if (new URL(request.url).pathname.startsWith("/api/"))
      return api(request, env.DB, env.NSE_SETUP_KEY);
    return env.ASSETS.fetch(request);
  },
};
