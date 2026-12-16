import { build } from "esbuild";
import fs from "node:fs";
fs.mkdirSync("dist/web", { recursive: true });
for (const name of ["index.html", "favicon.svg"])
  fs.copyFileSync("public/" + name, "dist/web/" + name);
await build({
  entryPoints: ["src/app.jsx"],
  bundle: true,
  outfile: "dist/web/app.js",
  minify: true,
  jsx: "automatic",
  loader: { ".woff2": "dataurl" },
  define: { "process.env.NODE_ENV": '"production"' },
});
for (const name of ["local", "reset"])
  await build({
    entryPoints: ["server/" + name + ".mjs"],
    bundle: true,
    outfile: "dist/" + name + ".mjs",
    format: "esm",
    platform: "node",
    target: "node22",
  });
fs.copyFileSync("server/schema.sql", "dist/schema.sql");
