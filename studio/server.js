import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRemoteJWKSet, jwtVerify } from "jose";
import {
  readContent,
  writeFiles,
  serialize,
  mediaPattern,
} from "../src/content.js";
import { render } from "../src/render.js";
import { commitContent } from "./publish.js";

const env = process.env;
const production = env.NODE_ENV === "production";
const port = Number(env.PORT || 3000);
if (!production && process.env.STUDIO_ORIGIN)
  throw Error("部署 Studio 需要 NODE_ENV=production");
const origin = production ? env.STUDIO_ORIGIN : "http://127.0.0.1:" + port;
const store = production ? "/opt/leaftech/shared" : ".studio";
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
let keys;
if (production) {
  for (const name of [
    "STUDIO_ORIGIN",
    "CF_ISSUER",
    "CF_AUD",
    "GH_TOKEN",
    "GH_REPO",
  ])
    if (!env[name]) throw Error("缺少配置 " + name);
  if (
    !/^https:\/\/[\w.-]+$/.test(origin) ||
    !/^https:\/\/[\w-]+\.cloudflareaccess\.com$/.test(env.CF_ISSUER)
  )
    throw Error("Studio 或 Access 域名无效");
  keys = createRemoteJWKSet(new URL(env.CF_ISSUER + "/cdn-cgi/access/certs"));
}
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
function version() {
  return production
    ? fs.readFileSync(".build/revision", "utf8").trim()
    : sha(JSON.stringify(readContent()));
}
const draftPath = store + "/draft.json";
fs.mkdirSync(store + "/media", { recursive: true });
const assets = () => readJson(".build/assets.json");
const draft = () => (fs.existsSync(draftPath) ? readJson(draftPath) : null);
const stamp = () => draft()?.id || version();
function save(data, base) {
  const id = randomUUID();
  fs.writeFileSync(draftPath + ".tmp", JSON.stringify({ base, id, data }), {
    mode: 0o600,
  });
  fs.renameSync(draftPath + ".tmp", draftPath);
  return id;
}
const staged = () =>
  fs
    .readdirSync(store + "/media")
    .map((n) => "media/" + n)
    .filter((n) => mediaPattern.test(n));
function previewMap() {
  const map = assets();
  for (const key of staged()) map[key] = "/studio/" + key;
  return map;
}
function publishLocal(data, uploads) {
  const files = serialize(data);
  const prev = serialize(readContent());
  // Preserve a complete recovery copy before changing local source files.
  const backup = store + "/backup-" + Date.now();
  fs.cpSync("content", backup, { recursive: true });
  try {
    writeFiles("content", { ...files, ...uploads });
    for (const key of Object.keys(prev))
      if (!(key in files)) fs.unlinkSync("content/" + key);
    execFileSync(process.execPath, ["scripts/build.js"], { stdio: "inherit" });
  } catch (err) {
    fs.renameSync("content", backup + "-failed");
    fs.cpSync(backup, "content", { recursive: true });
    throw err;
  }
}
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".gif": "image/gif",
};
function file(res, target, status = 200) {
  if (!fs.existsSync(target) || !fs.statSync(target).isFile())
    return res.writeHead(404).end();
  res.writeHead(status, {
    "Content-Type": types[path.extname(target)] || "application/octet-stream",
  });
  fs.createReadStream(target).pipe(res);
}
function json(res, value, status = 200) {
  res
    .writeHead(status, { "Content-Type": "application/json; charset=utf-8" })
    .end(JSON.stringify(value));
}
async function body(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Error("数据超过大小限制");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
let busy = false;
async function handle(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.headers.host !== new URL(origin).host)
    return res.writeHead(403).end();
  if (production) {
    try {
      await jwtVerify(req.headers["cf-access-jwt-assertion"], keys, {
        issuer: env.CF_ISSUER,
        audience: env.CF_AUD,
        algorithms: ["RS256"],
        requiredClaims: ["exp", "sub"],
      });
    } catch {
      return res.writeHead(403).end();
    }
  }
  const url = new URL(req.url, origin);
  const p = decodeURIComponent(url.pathname);
  if (p.startsWith("/studio"))
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'none'",
    );
  if (req.method === "GET") {
    if (p === "/studio" || (production && p === "/"))
      return res.writeHead(302, { Location: "/studio/" }).end();
    if (p === "/favicon.ico") return file(res, "src/assets/img/logo.ico");
    if (p === "/studio/") return file(res, "studio/client/index.html");
    if (p === "/studio/app.js") return file(res, ".build/studio.js");
    if (p === "/studio/style.css") return file(res, "studio/client/style.css");
    if (p.startsWith("/studio/") && mediaPattern.test(p.slice(8)))
      return file(res, store + "/" + p.slice(8));
    if (p === "/studio/state") {
      const d = draft();
      return json(res, {
        data: d?.data || readContent(),
        id: stamp(),
        conflict: !!d && d.base !== version(),
        production,
        map: previewMap(),
        saved: !!d,
      });
    }
    if (/^\/assets\/[a-f0-9]{24}\.[a-z]+$/.test(p))
      return file(res, "dist" + p);
    if (!production) {
      if (p === "/articles")
        return res
          .writeHead(302, { Location: "/articles/" + url.search })
          .end();
      if (/^\/(?:[\w一-龥-]+\/)*(?:[\w-]+\.html)?$/.test(p)) {
        const name = "dist" + p + (p.endsWith("/") ? "index.html" : "");
        if (fs.existsSync(name)) return file(res, name);
      }
      return file(res, "dist/404.html", 404);
    }
    return res.writeHead(404).end();
  }
  if (
    req.method !== "POST" ||
    req.headers.origin !== origin ||
    req.headers["x-leaf-studio"] !== "1"
  )
    return res.writeHead(403).end();
  if (p === "/studio/upload") {
    const bytes = await body(req, 4 * 1024 * 1024);
    if (
      bytes.toString("ascii", 0, 4) !== "RIFF" ||
      bytes.toString("ascii", 8, 12) !== "WEBP"
    )
      throw Error("仅接收 WebP 图片");
    const name = "media/" + sha(bytes).slice(0, 32) + ".webp";
    fs.writeFileSync(store + "/" + name, bytes);
    return json(res, { name, url: "/studio/" + name });
  }
  const { data, id, page } = JSON.parse(await body(req, 3 * 1024 * 1024));
  if (p === "/studio/preview") {
    const pages = render(data, previewMap(), true);
    if (!Object.hasOwn(pages, page)) throw Error("页面不存在");
    return json(res, { html: pages[page] });
  }
  if (busy || stamp() !== id)
    return json(res, { error: "另一个窗口或版本已更新，请刷新后重试。" }, 409);
  if (p === "/studio/discard") {
    fs.rmSync(draftPath, { force: true });
    return json(res, { ok: true });
  }
  if (draft() && draft().base !== version())
    throw Error("版本有变化，请先导出并核对草稿");
  if (p === "/studio/save") return json(res, { id: save(data, version()) });
  if (p !== "/studio/publish") return res.writeHead(404).end();
  busy = true;
  try {
    const map = previewMap();
    render(data, map);
    const uploads = {};
    const serialized = JSON.stringify(data);
    const existing = assets();
    let size = 0;
    for (const key of staged()) {
      if (serialized.includes(key) && !existing[key]) {
        const input = store + "/" + key;
        size += fs.statSync(input).size;
        if (size > 16 * 1024 * 1024)
          throw Error("单次发布图片总量不能超过 16 MiB");
        uploads[key] = fs.readFileSync(input);
      }
    }
    const base = version();
    let commit;
    if (production)
      commit = await commitContent({
        base,
        old: readContent(),
        data,
        uploads,
        repo: env.GH_REPO,
        token: env.GH_TOKEN,
      });
    else publishLocal(data, uploads);
    fs.rmSync(draftPath, { force: true });
    return json(res, { commit, changed: commit !== base });
  } finally {
    busy = false;
  }
}
http
  .createServer((req, res) =>
    handle(req, res).catch((e) => {
      if (!res.headersSent) json(res, { error: e.message }, 400);
      else res.destroy();
    }),
  )
  .listen(port, "127.0.0.1", () =>
    console.log("LeafTech Studio " + origin + "/studio/"),
  );
