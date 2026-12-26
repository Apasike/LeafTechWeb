import { stringify } from "yaml";
export const sections = ["site", "home", "departments"];
export const slugPattern = /^[a-z0-9\u4e00-\u9fff_-]{1,96}$/;
export const mediaPattern = /^media\/[a-f0-9]{32}\.(webp|png|jpg|gif)$/;
const yaml = (v) => stringify(v, { lineWidth: 0 });
export function serialize(data) {
  const files = {};
  for (const key of sections) files[key + ".yaml"] = yaml(data[key]);
  for (const group of ["posts", "works"]) {
    const used = new Set();
    for (const { slug, body, ...meta } of data[group]) {
      if (
        typeof slug !== "string" ||
        !slugPattern.test(slug) ||
        used.has(slug) ||
        /^(con|prn|aux|nul|com\d|lpt\d)$/.test(slug)
      )
        throw Error("重复或无效的短网址 " + slug);
      used.add(slug);
      if (!meta.title?.trim()) throw Error("请填写标题");
      if (meta.date && !/^\d{4}-\d{2}-\d{2}$/.test(meta.date))
        throw Error("日期格式应为 YYYY-MM-DD");
      if (group === "posts") {
        if (
          !Array.isArray(meta.tags) ||
          !meta.tags.every((s) => typeof s === "string")
        )
          throw Error("文章标签格式不正确");
        files["posts/" + slug + ".md"] =
          "---\n" + yaml(meta) + "---\n" + body.trimEnd() + "\n";
      } else files["works/" + slug + ".yaml"] = yaml(meta);
    }
  }
  return files;
}
