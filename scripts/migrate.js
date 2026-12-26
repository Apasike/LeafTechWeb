import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { readContent, serialize, writeFiles } from "../src/content.js";
import { render } from "../src/render.js";
import sharp from "sharp";

// Only export public fields into a fresh, ignored staging directory.
const [dbFile, uploads] = process.argv.slice(2);
if (!dbFile || !uploads)
  throw Error("用法 npm run migrate -- <db.json> <uploads目录>");
const db = JSON.parse(fs.readFileSync(dbFile, "utf8"));
const data = readContent();
const settings = db.settings || {};
for (const [key, obj, field] of [
  ["siteName", "site", "name"],
  ["slogan", "home", "slogan"],
  ["heroNotice", "home", "notice"],
  ["locationText", "home", "location"],
  ["joinText", "home", "join"],
  ["qqGroup", "site", "qq"],
]) {
  if (settings[key]) data[obj][field] = String(settings[key]);
}
const assets = {};
function rewrite(text = "") {
  return text.replace(
    /(?<![\w.:/-])\/?uploads\/([a-zA-Z0-9_-]+\.(?:jpe?g|png|gif|webp))\b/gi,
    (_, name) => {
      const bytes = fs.readFileSync(path.join(uploads, name));
      const id = createHash("sha256").update(bytes).digest("hex").slice(0, 32);
      const key =
        "media/" + id + path.extname(name).toLowerCase().replace("jpeg", "jpg");
      assets[key] = bytes;
      return key;
    },
  );
}
const date = (p) => String(p.publishedAt || p.updatedAt || "").slice(0, 10);
const published = (p) => p.status === "published";
data.posts = db.articles.filter(published).map((p) => ({
  title: p.title,
  slug: p.slug,
  author: data.site.name,
  date: date(p),
  tags: p.tags || [],
  cover: rewrite(p.cover),
  excerpt: p.excerpt || "",
  body: rewrite(p.content),
}));
data.works = (db.works || []).filter(published).map((p, i) => ({
  slug: "work-" + (i + 1),
  title: p.title,
  department:
    { 编程部: "code", 画师部: "art", 视频部: "video" }[p.department] ||
    p.department ||
    "code",
  description: p.description || "",
  cover: rewrite(p.cover),
  link: p.link || "",
  date: date(p),
}));
for (const bytes of Object.values(assets)) await sharp(bytes).metadata();
const map = JSON.parse(fs.readFileSync(".build/assets.json", "utf8"));
for (const key of Object.keys(assets)) map[key] = "/" + key;
render(data, map);
const target = ".studio/import-" + Date.now();
writeFiles(target, { ...serialize(data), ...assets });
console.log(
  "仅导出已发布文章和作品到",
  target,
  "。替换 content 前请检查外部图片、旧 HTML 和视频。",
);
