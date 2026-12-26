import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { build, transform } from "esbuild";
import { readContent, writeFiles, mediaPattern } from "../src/content.js";
import { render } from "../src/render.js";
import templates from "../src/templates.js";

const root = process.argv[2] || "content";
const map = {};
const files = {};
function add(key, bytes, ext = path.extname(key)) {
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 24);
  const out = "assets/" + hash + ext;
  files[out] = bytes;
  map[key] = "/" + out;
}
for (const [dir, prefix] of [
  ["src/assets/img", "img"],
  [root + "/media", "media"],
]) {
  if (!fs.existsSync(dir)) continue;
  for (const entry of fs.readdirSync(dir, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue;
    const input = path.join(entry.parentPath, entry.name);
    const key =
      prefix + "/" + path.relative(dir, input).split(path.sep).join("/");
    if (prefix === "media" && !mediaPattern.test(key)) continue;
    if (key.endsWith(".ico") || key.endsWith(".gif"))
      add(key, fs.readFileSync(input));
    else {
      const original = fs.readFileSync(input);
      const buf = await sharp(original, { limitInputPixels: 40000000 })
        .rotate()
        .resize({
          width: 1800,
          height: 2000,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 84 })
        .toBuffer();
      if (buf.length >= original.length && key.startsWith("img/"))
        add(key, original);
      else add(key, buf, ".webp");
    }
  }
}
add(
  "highlight.css",
  fs.readFileSync(
    new URL(import.meta.resolve("highlight.js/styles/github.min.css")),
  ),
);
for (const name of fs.readdirSync("src/assets")) {
  if (!/\.(js|css)$/.test(name)) continue;
  const loader = path.extname(name).slice(1);
  const code = fs
    .readFileSync("src/assets/" + name, "utf8")
    .replace(/url\("(img\/[^"]+)"\)/g, (_, key) => {
      if (!map[key]) throw Error("图片不存在 " + key);
      return 'url("' + map[key] + '")';
    });
  add(
    name,
    (await transform(code, { loader, minify: true, charset: "utf8" })).code,
  );
}
const data = readContent(root);
const pages = render(data, map);
// Old bookmarks in the form /articles?slug=... still work without an API.
add(
  "redirect.js",
  `const id=new URLSearchParams(location.search).get("slug");location.replace(id&&/^[a-z0-9_一-龥-]+$/.test(id)?"/articles/"+encodeURIComponent(id)+"/":"/#articles")`,
);
const redirect = `<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><title>社团动态</title><a href="/#articles">返回动态</a><script src="${map["redirect.js"]}"></script></html>`;
pages["articles/index.html"] = pages["articles.html"] = redirect;
if (!process.argv[2]) {
  fs.mkdirSync(".build", { recursive: true });
  await build({
    entryPoints: ["studio/client/app.js"],
    bundle: true,
    minify: true,
    format: "esm",
    plugins: [
      {
        name: "inline-templates",
        setup(ctx) {
          ctx.onLoad({ filter: /[\\/]templates\.js$/ }, () => ({
            contents: JSON.stringify(templates),
            loader: "json",
          }));
        },
      },
    ],
    outfile: ".build/studio.js",
  });
  fs.writeFileSync(".build/assets.json", JSON.stringify(map));
  // Never infer a publishable GitHub revision from an uncommitted local tree.
  const id = process.env.GITHUB_SHA || process.env.WORKERS_CI_COMMIT_SHA || "";
  const branch =
    process.env.GITHUB_REF_NAME || process.env.WORKERS_CI_BRANCH || "";
  fs.writeFileSync(
    ".build/snapshot.json",
    JSON.stringify({ id, branch, data, map }),
  );
  fs.rmSync(".build/cloud", { recursive: true, force: true });
  writeFiles(".build/cloud", {
    ...files,
    "studio/app.js": fs.readFileSync(".build/studio.js"),
    "studio/index.html": fs.readFileSync("studio/client/index.html"),
    "studio/style.css": fs.readFileSync("studio/client/style.css"),
    "favicon.ico": fs.readFileSync("src/assets/img/logo.ico"),
  });
}
fs.rmSync("dist", { recursive: true, force: true });
writeFiles("dist", { ...files, ...pages });
fs.copyFileSync("src/_headers", "dist/_headers");
console.log(
  "生成",
  Object.keys(pages).length,
  "个页面，",
  Object.keys(files).length,
  "个静态资源",
);
