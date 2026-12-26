import fs from "node:fs";
import MarkdownIt from "markdown-it";
import { serialize, mediaPattern } from "./content.js";

import hljs from "highlight.js/lib/common";
const md = new MarkdownIt({
  html: false,
  breaks: true,
  highlight(code, language) {
    if (!language || !hljs.getLanguage(language)) return "";
    return hljs.highlight(code, { language, ignoreIllegals: true }).value;
  },
});
const esc = md.utils.escapeHtml;
function link(url) {
  if (
    typeof url !== "string" ||
    !/^(https?:\/\/|#|\/(?!\/))/i.test(url) ||
    /[\s\\\x00-\x1f]/.test(url)
  )
    throw Error("链接须为 /路径、#锚点或 HTTP(S) 地址");
  return url;
}
function value(data, id) {
  const [section, key] = id.split(".");
  const v = data[section]?.[key];
  if (typeof v !== "string") throw Error("缺少文字字段 " + id);
  return key.endsWith("Url") ? link(v) : v;
}
function asset(map, key) {
  if (!Object.hasOwn(map, key)) throw Error("找不到资源 " + key);
  return map[key];
}
function image(map, key) {
  if (!key) key = "img/headerBack.jpg";
  if (/^https:\/\//i.test(key)) return link(key);
  if (!key.startsWith("img/") && !mediaPattern.test(key))
    throw Error("图片路径无效 " + key);
  return asset(map, key);
}
md.renderer.rules.image = (tokens, i, options, env, renderer) => {
  const token = tokens[i];
  token.attrSet("src", image(env.map, token.attrGet("src")));
  token.attrSet(
    "alt",
    renderer.renderInlineAsText(token.children, options, env),
  );
  token.attrSet("loading", "lazy");
  return renderer.renderToken(tokens, i, options);
};
function template(name, data, map, blocks, preview) {
  let html = fs.readFileSync("src/" + name + ".html", "utf8");
  if (!preview) html = html.replace(/ data-(edit|image|link)="[^"]+"/g, "");
  else
    html = html
      .replace(/<script[^>]*><\/script>/g, "")
      .replace(
        "</head>",
        "<style>*{animation:none!important;transition:none!important}.scroll-reveal,.scroll-reveal-stagger>*,.hero-copy,.hero-visual{opacity:1!important;transform:none!important}</style></head>",
      );
  return html.replace(/\{\{([^}]+)\}\}/g, (_, key) => {
    if (Object.hasOwn(blocks, key)) return blocks[key];
    if (key.startsWith("asset:")) return esc(asset(map, key.slice(6)));
    if (key.startsWith("image:"))
      return esc(image(map, value(data, key.slice(6))));
    return esc(value(data, key));
  });
}
const sorted = (list) =>
  list.toSorted(
    (a, b) =>
      (b.date || "").localeCompare(a.date || "") ||
      a.slug.localeCompare(b.slug),
  );
function meta(p) {
  return `<span class="article-meta">${[p.date?.slice(5).replace("-", "/"), p.author].filter(Boolean).map(esc).join(" · ")}</span>`;
}
const tags = (p) =>
  `<div class="tag-list">${p.tags.map((t) => "<span>" + esc(t) + "</span>").join("")}</div>`;
const cover = (map, p) =>
  `<img loading="lazy" src="${esc(image(map, p.cover))}" alt="${esc(p.title)}">`;
const empty = (msg) => `<p class="empty-state">${msg}</p>`;
export function render(data, map, preview = false) {
  serialize(data);
  const pages = {};
  const articles =
    sorted(data.posts)
      .map((p) => {
        const detail = `${cover(map, p)}<div class="article-body">${meta(p)}<h1>${esc(p.title)}</h1>${tags(p)}${md.render(p.body, { map })}</div>`;
        pages["articles/" + p.slug + "/index.html"] = template(
          "article",
          data,
          map,
          { detail, title: esc(p.title) },
          preview,
        );
        return `<a class="article-card" href="/articles/${encodeURIComponent(p.slug)}/">${cover(map, p)}<div>${meta(p)}<h3>${esc(p.title)}</h3><p>${esc(p.excerpt || "点击阅读完整内容。")}</p>${tags(p)}</div></a>`;
      })
      .join("") || empty("暂时还没有发布文章。");
  const works =
    sorted(data.works)
      .map((w) => {
        const department =
          data.departments[w.department + "Name"] || w.department;
        const el = w.link ? "a" : "div";
        const href = w.link
          ? ` href="${esc(link(w.link))}" target="_blank" rel="noopener noreferrer"`
          : "";
        return `<${el} class="work-card" data-category="${esc(department)}"${href}>${cover(map, w)}<div><span class="work-dept">${esc(department)}</span><h3>${esc(w.title)}</h3><p>${esc(w.description || "")}</p></div></${el}>`;
      })
      .join("") || empty("作品正在路上...");
  pages["index.html"] = template(
    "home",
    data,
    map,
    { articles, works },
    preview,
  );
  for (const name of ["404", "FAQ"])
    pages[name + ".html"] = template(name, data, map, {}, preview);
  return pages;
}
