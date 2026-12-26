import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  readContent,
  writeFiles,
  serialize,
  mediaPattern,
} from "../src/content.js";
import { render } from "../src/render.js";

if (process.env.NODE_ENV === "production")
  throw Error("此服务仅供本机预览，线上使用 Worker");
const port = Number(process.env.PORT || 3000);
const origin = "http://127.0.0.1:" + port;
const store = ".studio";
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const version = () => sha(JSON.stringify(readContent()));
const assets = () => readJson(".build/assets.json");
fs.mkdirSync(store + "/media", { recursive: true });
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

async function handle(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.headers.host !== new URL(origin).host)
    return res.writeHead(403).end();
  const url = new URL(req.url, origin);
  const p = decodeURIComponent(url.pathname);
  if (p.startsWith("/studio"))
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'none'",
    );
  if (req.method === "GET") {
    if (p === "/studio")
      return res.writeHead(302, { Location: "/studio/" }).end();
    if (p === "/favicon.ico") return file(res, "src/assets/img/logo.ico");
    if (p === "/studio/") return file(res, "studio/client/index.html");
    if (p === "/studio/app.js") return file(res, ".build/studio.js");
    if (p === "/studio/style.css") return file(res, "studio/client/style.css");
    if (p === "/studio/state")
      return json(res, {
        data: readContent(),
        id: version(),
        production: false,
        map: assets(),
      });
    if (/^\/assets\/[a-f0-9]{24}\.[a-z]+$/.test(p))
      return file(res, "dist" + p);
    {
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
  if (p !== "/studio/publish") return res.writeHead(404).end();
  const { data, id, names } = JSON.parse(await body(req, 3 * 1024 * 1024));
  if (id !== version())
    return json(res, { error: "内容发生变化，请刷新后核对。" }, 409);
  const map = assets(),
    uploads = {};
  let size = 0;
  for (const key of names) {
    if (!mediaPattern.test(key)) throw Error("无效图片");
    const file = store + "/" + key;
    size += fs.statSync(file).size;
    if (size > 16 * 1024 * 1024) throw Error("图片总量过大");
    uploads[key] = fs.readFileSync(file);
    map[key] = "/" + key;
  }
  render(data, map);
  publishLocal(data, uploads);
  return json(res, { ok: true });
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
