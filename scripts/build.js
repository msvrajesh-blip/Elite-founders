/* EliteFounders production build.
   Run by Vercel (see vercel.json) or by hand:  npm install  then  npm run build
   Reads the source files in this folder and writes the public website to ./dist.
   Only ./dist is published. Nothing else (lib/, scripts/, README files, source JS/CSS) is reachable from the internet.

   What it does:
     - minifies the JavaScript, renames local variables, removes comments, console.* calls and debugger statements
     - groups the 43 script files into a few bundles, keeping the exact original load order
     - minifies the CSS and the HTML (inline scripts and styles too)
     - gives every changed file a new ?v= number so phones never keep old copies, and rewrites the
       service-worker file list to match
     - writes NO source maps
     - checks the result before finishing; if anything looks wrong the build fails and the previous
       deployment stays live

   Set EF_KEEP_CONSOLE=1 to keep console messages while testing a build. */
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const vm = require("vm");

let esbuild;
try { esbuild = require("esbuild"); }
catch (e) { console.error("esbuild is not installed. Run:  npm install"); process.exit(1); }

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "dist");
const KEEP_CONSOLE = process.env.EF_KEEP_CONSOLE === "1";
const JS_TARGET = "es2020";

const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const fail = (msg) => { console.error("\nBUILD FAILED: " + msg); process.exit(1); };
const kb = (n) => (n / 1024).toFixed(1) + " KB";

function minJs(code, label) {
  try {
    return esbuild.transformSync(code, {
      loader: "js",
      minify: true,
      target: JS_TARGET,
      legalComments: "none",
      charset: "utf8",
      drop: KEEP_CONSOLE ? ["debugger"] : ["console", "debugger"],
      sourcemap: false
    }).code;
  } catch (e) { fail("could not minify " + label + ": " + e.message); }
}
function minCss(code, label) {
  try {
    return esbuild.transformSync(code, { loader: "css", minify: true, legalComments: "none", charset: "utf8" }).code;
  } catch (e) { fail("could not minify " + label + ": " + e.message); }
}
function syntaxCheck(code, label) {
  try { new vm.Script(code, { filename: label }); } catch (e) { fail("syntax error in " + label + ": " + e.message); }
}

/* ---------- 0. clean ---------- */
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "js"), { recursive: true });
fs.mkdirSync(path.join(OUT, "css"), { recursive: true });

/* ---------- 1. find the script order in index.html ---------- */
let html = read("index.html");
const SCRIPT_RE = /[ \t]*<script src="(js\/[A-Za-z0-9_.-]+\.js)(?:\?v=[^"]*)?"><\/script>[ \t]*\r?\n?/g;
const scripts = [];
let firstPos = -1, lastEnd = -1, m;
while ((m = SCRIPT_RE.exec(html))) {
  if (firstPos < 0) firstPos = m.index;
  else if (html.slice(lastEnd, m.index).trim() !== "") fail("local <script> tags in index.html are not in one block (found other content between them). Build script needs updating.");
  lastEnd = m.index + m[0].length;
  scripts.push(m[1]);
}
if (!scripts.length) fail("no local <script src=\"js/...\"> tags found in index.html");
let srcBytes = 0;

/* ---------- 2. split into bundles ----------
   Files that only contain one self-running function ( (function(){ ... })(); ) are safe to join together; each one is
   wrapped in try/catch so that, exactly like separate script files, one failing file cannot stop the next one.
   Files with top-level functions or variables (data.js, render.js, auth.js, main.js) stay in their own bundle, unwrapped,
   because wrapping would change what is visible to the other files. */
function stripLeadingComments(s) {
  let t = s.replace(/^\uFEFF/, "");
  for (;;) {
    const before = t;
    t = t.replace(/^\s+/, "").replace(/^\/\*[\s\S]*?\*\//, "").replace(/^\/\/[^\n]*/, "");
    if (t === before) return t;
  }
}
function isPureIife(src) {
  const t = stripLeadingComments(src);
  if (!/^(?:;|!)?\(\s*(?:async\s+)?(?:function\b|\(|\w+\s*=>)/.test(t)) return false;
  if (/^(?:function|async\s+function|let|const|var|class)\b/m.test(src)) return false;   /* top-level declaration at column 0 */
  return true;
}
const segments = [];   /* { files: [], wrap: bool } */
for (const f of scripts) {
  const src = read(f);
  srcBytes += Buffer.byteLength(src);
  const pure = isPureIife(src);
  const last = segments[segments.length - 1];
  if (pure && last && last.wrap) last.files.push([f, src]);
  else segments.push({ wrap: pure, files: [[f, src]] });
}

const outJs = [];   /* { name, code } */
segments.forEach((seg, i) => {
  const name = "js/b" + i + ".js";
  const code = seg.files.map(([f, src]) => seg.wrap
    ? "try{\n" + src + "\n}catch(e){setTimeout(function(){throw e})}"
    : src).join(";\n");
  const min = minJs(code, name + " (" + seg.files.map((x) => x[0]).join(", ") + ")");
  syntaxCheck(min, name);
  outJs.push({ name, code: min, files: seg.files.map((x) => x[0]) });
});

/* ---------- 3. CSS ---------- */
const cssSrc = read("css/elitefounders.css");
const cssMin = minCss(cssSrc, "css/elitefounders.css");

/* ---------- 4. version number = fingerprint of everything that changes ---------- */
const hash = crypto.createHash("sha256");
outJs.forEach((o) => hash.update(o.code));
hash.update(cssMin);
const V = hash.digest("hex").slice(0, 8);

outJs.forEach((o) => fs.writeFileSync(path.join(OUT, o.name), o.code));
fs.writeFileSync(path.join(OUT, "css/elitefounders.css"), cssMin);

/* ---------- 5. index.html ---------- */
const tags = outJs.map((o) => '<script src="' + o.name + "?v=" + V + '"></script>').join("\n");
html = html.slice(0, firstPos) + tags + "\n" + html.slice(lastEnd);
html = html.replace(/(<link rel="stylesheet" href="css\/elitefounders\.css)\?v=[^"]*"/, '$1?v=' + V + '"');
if (html.indexOf("css/elitefounders.css?v=" + V) < 0) fail("could not find the stylesheet link in index.html");

function minifyHtml(h) {
  const PROTECT = /(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<pre\b[\s\S]*?<\/pre>|<textarea\b[\s\S]*?<\/textarea>)/gi;
  return h.split(PROTECT).map((part, i) => {
    if (i % 2 === 1) {
      const sm = /^<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>$/i.exec(part);
      if (!sm) return part;
      const tag = sm[1].toLowerCase(), attrs = sm[2], body = sm[3];
      if (tag === "script") {
        if (/\bsrc\s*=/.test(attrs)) return part;
        const type = (/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs) || [, ""])[1].toLowerCase();
        if (type === "application/ld+json") {
          try { return "<script" + attrs + ">" + JSON.stringify(JSON.parse(body)) + "</script>"; } catch (e) { return part; }
        }
        if (type && type !== "text/javascript" && type !== "module") return part;
        if (type === "module") return part;
        const min = minJs(body, "inline <script> in index.html");
        syntaxCheck(min, "inline script");
        return "<script" + attrs + ">" + min + "</script>";
      }
      return "<style" + attrs + ">" + minCss(body, "inline <style> in index.html").trim() + "</style>";
    }
    return part
      .replace(/<!--(?!\[if)[\s\S]*?-->/g, "")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n[ \t]+/g, "\n")
      .replace(/\n{2,}/g, "\n");
  }).join("");
}
const htmlMin = minifyHtml(html);
fs.writeFileSync(path.join(OUT, "index.html"), htmlMin);

/* ---------- 6. service worker ---------- */
let sw = read("sw.js");
const arrM = /const EF_ASSETS = (\[[\s\S]*?\n\]);/.exec(sw);
if (!arrM) fail("could not find EF_ASSETS in sw.js");
let oldAssets;
try { oldAssets = vm.runInNewContext(arrM[1]); } catch (e) { fail("could not read EF_ASSETS in sw.js: " + e.message); }
const keepAssets = oldAssets.filter((a) => !/^\.\/(js|css)\//.test(a));
const newAssets = keepAssets.concat(["./css/elitefounders.css?v=" + V], outJs.map((o) => "./" + o.name + "?v=" + V));
sw = sw.replace(arrM[0], "const EF_ASSETS = " + JSON.stringify(newAssets) + ";");
if (!/const EF_VERSION = '[^']*';/.test(sw)) fail("could not find EF_VERSION in sw.js");
sw = sw.replace(/const EF_VERSION = '[^']*';/, "const EF_VERSION = 'v" + V + "';");
const swMin = minJs(sw, "sw.js");
syntaxCheck(swMin, "sw.js");
fs.writeFileSync(path.join(OUT, "sw.js"), swMin);

/* ---------- 7. plain files (images, manifest, icons ...) ----------
   Only these kinds of files are copied, and only from the places listed. Anything else stays out of the public site. */
const PLAIN_EXT = /\.(png|jpe?g|webp|svg|ico|json|xml|txt)$/i;
const NEVER = new Set(["package.json", "package-lock.json", "vercel.json", "auth/sample.txt"]);
const copied = [];
function copyDir(rel) {
  const dir = path.join(ROOT, rel);
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!ent.isFile()) continue;
    const relPath = rel ? rel + "/" + ent.name : ent.name;
    if (NEVER.has(relPath) || /^README/i.test(ent.name) || !PLAIN_EXT.test(ent.name)) continue;
    fs.mkdirSync(path.join(OUT, rel), { recursive: true });
    fs.copyFileSync(path.join(ROOT, relPath), path.join(OUT, relPath));
    copied.push(relPath);
  }
}
["", "auth", ".well-known"].forEach(copyDir);
if (!fs.existsSync(path.join(OUT, "robots.txt"))) fail("robots.txt missing from the build");

/* ---------- 8. checks ---------- */
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const outFiles = walk(OUT).map((f) => path.relative(OUT, f).split(path.sep).join("/"));
if (outFiles.some((f) => /\.map$/i.test(f))) fail("a source map ended up in dist");
for (const f of outFiles.filter((f) => /\.(js|css|html)$/.test(f))) {
  if (/sourceMappingURL/.test(fs.readFileSync(path.join(OUT, f), "utf8"))) fail("sourceMappingURL found in " + f);
}
if (outFiles.some((f) => /^(lib|scripts|api|supabase)\//.test(f) || /^README/i.test(f))) fail("a server or developer file ended up in dist");

const exists = (u) => {
  const p = u.split("#")[0].split("?")[0].replace(/^\.?\//, "");
  return p === "" || fs.existsSync(path.join(OUT, p));
};
const missing = [];
for (const r of htmlMin.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
  const u = r[1];
  if (/^(https?:|\/\/|data:|mailto:|tel:|#|javascript:)/i.test(u)) continue;
  if (!exists(u)) missing.push("index.html -> " + u);
}
for (const r of cssMin.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
  const u = r[1];
  if (/^(https?:|\/\/|data:|#)/i.test(u)) continue;
  if (!exists(u)) missing.push("css -> " + u);
}
for (const a of newAssets) if (!exists(a)) missing.push("sw.js list -> " + a);
try {
  const man = JSON.parse(fs.readFileSync(path.join(OUT, "manifest.json"), "utf8"));
  (man.icons || []).concat((man.shortcuts || []).flatMap((s) => s.icons || [])).forEach((i) => { if (!exists(i.src)) missing.push("manifest.json -> " + i.src); });
} catch (e) { fail("manifest.json is missing or invalid"); }
if (missing.length) fail("these files are referenced but not in the build:\n  " + missing.join("\n  "));

/* ---------- 9. report ---------- */
const outJsBytes = outJs.reduce((n, o) => n + Buffer.byteLength(o.code), 0);
console.log("EliteFounders build OK  (version " + V + ")");
console.log("  JavaScript : " + scripts.length + " files, " + kb(srcBytes) + "  ->  " + outJs.length + " bundles, " + kb(outJsBytes));
segments.forEach((s, i) => console.log("    b" + i + ".js  " + (s.wrap ? s.files.length + " files (each isolated)" : s.files[0][0] + " (kept separate)")));
console.log("  CSS        : " + kb(Buffer.byteLength(cssSrc)) + "  ->  " + kb(Buffer.byteLength(cssMin)));
console.log("  index.html : " + kb(Buffer.byteLength(read("index.html"))) + "  ->  " + kb(Buffer.byteLength(htmlMin)));
console.log("  sw.js      : " + kb(Buffer.byteLength(read("sw.js"))) + "  ->  " + kb(Buffer.byteLength(swMin)));
console.log("  copied as-is: " + copied.length + " files (images, icons, manifest, robots, sitemap, assetlinks)");
console.log("  source maps : none      console calls : " + (KEEP_CONSOLE ? "kept" : "removed"));
