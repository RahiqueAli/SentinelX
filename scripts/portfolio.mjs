import { build } from "esbuild";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
const { outputFiles } = await build({
  entryPoints: ["src/app.jsx"],
  outfile: "index.js",
  bundle: true,
  write: false,
  loader: { ".woff2": "dataurl" },
  minify: true,
  legalComments: "inline",
  plugins: [
    {
      name: "offline-adapter",
      setup(b) {
        b.onResolve({ filter: /^\.\/client\.js$/ }, (args) =>
          args.importer.startsWith(resolve("src"))
            ? { path: resolve("src/portable.js") }
            : undefined,
        );
      },
    },
  ],
});
const script = outputFiles.find((f) => f.path.endsWith(".js")).text;
if (script.includes("/api/config") || !script.includes("Offline demo"))
  throw Error("Offline adapter missing");
const fonts = outputFiles.find((f) => f.path.endsWith(".css")).text;
const css = await readFile("public/theme.css", "utf8");
const license = await readFile("public/Inter-LICENSE.txt", "utf8");
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>SentinelX | Interactive portfolio demo</title>
<style>/* ${license} */\n${fonts}\n${css}</style></head><body>
<div id="root"></div><script>${script.replace(/<\/script/gi, "<\\/script")}</script></body></html>`;
await mkdir("dist", { recursive: true });
await writeFile("dist/index.html", html);
console.log("Offline portfolio written to dist/index.html");
