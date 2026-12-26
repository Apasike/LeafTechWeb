import fs from "node:fs";
export default Object.fromEntries(
  ["home", "article", "FAQ", "404"].map((name) => [
    name,
    fs.readFileSync(new URL("./" + name + ".html", import.meta.url), "utf8"),
  ]),
);
