import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { sections } from "./format.js";
export * from "./format.js";
export function readContent(root = "content") {
  const read = (name) =>
    fs.readFileSync(path.join(root, name), "utf8").replaceAll("\r\n", "\n");
  const data = Object.fromEntries(
    sections.map((k) => [k, parse(read(k + ".yaml"))]),
  );
  for (const group of ["posts", "works"]) {
    const ext = group === "posts" ? ".md" : ".yaml";
    const folder = path.join(root, group);
    data[group] = (fs.existsSync(folder) ? fs.readdirSync(folder) : [])
      .filter((n) => n.endsWith(ext))
      .sort()
      .map((name) => {
        const text = read(group + "/" + name);
        const slug = name.slice(0, -ext.length);
        if (group === "works") return { ...parse(text), slug };
        const match = text.match(/^---\n([^]*?)\n---\n([^]*)$/);
        if (!match) throw Error("缺少文章元数据 " + name);
        return { ...parse(match[1]), slug, body: match[2].trimEnd() };
      });
  }
  return data;
}

export function writeFiles(root, files) {
  for (const [name, value] of Object.entries(files)) {
    const output = path.join(root, name);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, value);
  }
}
