/**
 * Builds the single-file version of the hub (no backend needed):
 *   npm run build:standalone  ->  dist-standalone/tata-1mg-team-hub.html
 *
 * Same React UI as the full-stack build, but "@hub-service" points at
 * web/src/services/browserService.js, which stores data in the claude.ai
 * artifact database (when hosted there) or in localStorage (when opened as a file).
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "package.json"));
const esbuild = require("esbuild");
const { compile } = require("tailwindcss");

const webSrc = path.join(root, "web", "src");
const outDir = path.join(root, "dist-standalone");
const outFile = path.join(outDir, "tata-1mg-team-hub.html");

/* 1. Bundle the app (React included) into one IIFE. */
const js = await esbuild.build({
  entryPoints: [path.join(webSrc, "standalone.jsx")],
  bundle: true,
  format: "iife",
  minify: true,
  write: false,
  jsx: "automatic",
  target: ["es2020"],
  alias: { "@hub-service": path.join(webSrc, "services", "browserService.js") },
  loader: { ".png": "dataurl", ".svg": "dataurl" }, // images are inlined so the page stays one file
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "none",
  logLevel: "warning",
});
const script = js.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");

/* 2. Compile Tailwind for the classes the source uses. */
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));
const sources = [...walk(webSrc), ...walk(path.join(root, "shared"))].filter((f) => /\.(jsx?|mjs)$/.test(f)).map((f) => fs.readFileSync(f, "utf8")).join("\n");
const candidates = new Set(sources.match(/[^\s"'`{}()<>,;]+/g));
const twDir = path.dirname(require.resolve("tailwindcss/package.json"));
const cssInput = fs.readFileSync(path.join(webSrc, "styles.css"), "utf8").replace(/^@source.*$/m, "");
const compiler = await compile(cssInput, {
  base: webSrc,
  loadStylesheet: async (id) => {
    const file = id === "tailwindcss" ? path.join(twDir, "index.css") : require.resolve(id);
    return { path: file, base: path.dirname(file), content: fs.readFileSync(file, "utf8") };
  },
});
const css = (await esbuild.transform(compiler.build([...candidates]), { loader: "css", minify: true })).code;

/* 3. Write one HTML file. Figtree loads from jsDelivr (allowed on claude.ai artifacts). */
const font = (w) => `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/figtree@5.2.5/${w}.css">`;
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Tata 1mg Team Hub</title>
<meta name="claude:search" content="An internal sign-in hub for analytics and AI tools. People sign in with a work email and password, then open the tools their role allows from a grid of cards; locked tools offer a request-access dialog. Admins manage users, passwords, a shared team password and roles. A clean white and slate tool launcher, similar to an internal app portal or SSO dashboard.">
<meta name="robots" content="noindex, nofollow">
${font(400)}
${font(500)}
${font(700)}
<style>${css}</style>
</head>
<body>
<div id="root"><div style="min-height:100vh;display:flex;align-items:center;justify-content:center;font:500 14px/1.5 system-ui,sans-serif;color:#626a7a">Loading the Team Hub…</div></div>
<script>${script}</script>
</body>
</html>
`;
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outFile, html);
console.log(`Wrote ${path.relative(root, outFile)} (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB)`);
