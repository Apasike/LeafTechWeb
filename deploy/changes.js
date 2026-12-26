import fs from "node:fs";
const prev = process.argv[2];
function html(root) {
  const path = root + "/dist/";
  if (!root || !fs.existsSync(path)) return {};
  return Object.fromEntries(
    fs
      .readdirSync(path, { recursive: true })
      .filter((name) => name.endsWith(".html"))
      .map((name) => [name, fs.readFileSync(path + name, "utf8")]),
  );
}
const a = html(prev),
  b = html("current");
const urls = new Set(["/", "/index.html"]);
for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
  if (a[name] === b[name]) continue;
  const url = "/" + name.split("/").map(encodeURIComponent).join("/");
  urls.add(url);
  if (url.endsWith("/index.html")) urls.add(url.slice(0, -10));
}
console.log(JSON.stringify([...urls]));
