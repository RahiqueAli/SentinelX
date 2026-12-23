import { build } from "esbuild";
import { resolve } from "node:path";

// The public demo has no network client, session or live event source.
await build({
  entryPoints: ["src/app.jsx"],
  outfile: "public/demo.js",
  bundle: true,
  minify: true,
  loader: { ".woff2": "file" },
  plugins: [
    {
      name: "demo-client",
      setup(b) {
        b.onResolve({ filter: /^\.\/client\.js$/ }, () => ({
          path: resolve("src/portable.js"),
        }));
      },
    },
  ],
});
