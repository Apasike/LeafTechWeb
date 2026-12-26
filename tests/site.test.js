import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readContent, serialize, writeFiles } from "../src/content.js";
import { render } from "../src/render.js";
import { commitContent } from "../studio/publish.js";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { parse } from "yaml";

const map = JSON.parse(fs.readFileSync(".build/assets.json"));
test("public build contains no private files and resolves every local asset", () => {
  const names = fs
    .readdirSync("dist", { recursive: true })
    .map((name) => name.replaceAll("\\", "/"));
  for (const name of names) {
    assert.doesNotMatch(name, /studio|\.json|\.md|\.yaml|admin|server/i);
    if (!/\.(css|html)$/.test(name)) continue;
    const html = fs.readFileSync("dist/" + name, "utf8");
    assert.doesNotMatch(
      html,
      /\/api\/public|applyForm|data-edit=|cdn\.jsdelivr\.net/,
    );
    for (const match of html.matchAll(/\/assets\/[0-9a-f]{24}\.[\w]+/g))
      assert.ok(names.includes(match[0].slice(1)), match[0]);
  }
  assert.ok(
    parse(fs.readFileSync(".github/workflows/deploy.yml", "utf8")).jobs.build,
  );
});
test("round-trip Markdown, YAML, tags, new work and HTML escaping", () => {
  const data = readContent();
  data.home.notice = "<script>alert(123)</script>";
  data.works.push({
    slug: "test",
    title: "<img>",
    description: "测试",
    department: "code",
    link: "https://example.org",
  });
  data.posts.push({
    slug: "中文",
    title: "新文章",
    body: "## 你好\n\n<script>bad()</script>",
    tags: ["a", "b"],
  });
  const dir = fs.mkdtempSync(".build/content-");
  try {
    writeFiles(dir, serialize(data));
    assert.deepEqual(serialize(readContent(dir)), serialize(data));
    const pages = render(data, map);
    assert.match(pages["index.html"], /&lt;img&gt;/);
    assert.match(pages["articles/中文/index.html"], /<h2>你好<\/h2>/);
    assert.doesNotMatch(pages["articles/中文/index.html"], /<script>bad/);
    data.home.primaryUrl = "javascript:alert(1)";
    assert.throws(() => render(data, map));
    data.posts.at(-1).slug = "../x";
    assert.throws(() => serialize(data));
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});
test("publication rejects stale branches and uses a single non-forced commit", async () => {
  const data = readContent();
  data.home.slogan = "new";
  const args = {
    changes: { "home.yaml": serialize(data)["home.yaml"] },
    repo: "test/site",
    base: "original",
    images: {},
  };
  await assert.rejects(
    commitContent(args, async () =>
      Response.json({ object: { sha: "newer" } }),
    ),
    /main/,
  );
  const calls = [];
  await commitContent(args, async (url, options) => {
    calls.push([url, JSON.parse(options.body || "null")]);
    return Response.json({
      object: { sha: "original" },
      tree: { sha: "tree" },
      sha: "next",
    });
  });
  assert.equal(calls.length, 5);
  assert.deepEqual(
    calls[2][1].tree.map((x) => x.path),
    ["content/home.yaml"],
  );
  assert.equal(calls.at(-1)[1].force, false);
});
test("local server refuses production mode", async () => {
  const child = spawn(process.execPath, ["studio/server.js"], {
    env: { ...process.env, NODE_ENV: "production", CF_AUD: "" },
    stdio: "ignore",
  });
  const [code] = await once(child, "exit");
  assert.notEqual(code, 0);
});
test("local studio restricts files, origin and stale publication", async () => {
  const port = "31429",
    origin = "http://127.0.0.1:" + port;
  const child = spawn(process.execPath, ["studio/server.js"], {
    env: { ...process.env, PORT: port, NODE_ENV: "development" },
  });
  try {
    await once(child.stdout, "data");
    for (const p of [
      "/content/home.yaml",
      "/.build/assets.json",
      "/.studio/draft.json",
      "/server/db.js",
      "/.env",
      "/studio/server.js",
    ]) {
      assert.equal((await fetch(origin + p)).status, 404);
    }
    const state = await fetch(origin + "/studio/state");
    assert.match(state.headers.get("cache-control"), /no-store/);
    const { data } = await state.json();
    const save = (host) =>
      fetch(origin + "/studio/publish", {
        method: "POST",
        headers: { origin: host, "X-Leaf-Studio": "1" },
        body: JSON.stringify({ data, id: "old" }),
      });
    assert.equal((await save("https://example.org")).status, 403);
    assert.equal((await save(origin)).status, 409);
  } finally {
    child.kill();
  }
});
