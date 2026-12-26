import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import worker from "../studio/worker.js";
import { commitContent } from "../studio/publish.js";

test("Studio protects API, HTML and bundled assets even without dashboard secrets", async () => {
  for (const path of [
    "/",
    "/studio/",
    "/studio/app.js",
    "/studio/state",
    "/studio/publish",
  ]) {
    const response = await worker.fetch(
      new Request("https://demo.example" + path),
      {},
    );
    assert.equal(response.status, 403);
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
});
test("static assets and application code are deployed independently", () => {
  const publicConfig = JSON.parse(fs.readFileSync("wrangler.jsonc", "utf8"));
  const editor = JSON.parse(fs.readFileSync("wrangler.studio.jsonc", "utf8"));
  assert.equal(publicConfig.assets.directory, "./dist");
  assert.equal(publicConfig.main, undefined);
  assert.equal(editor.assets.run_worker_first, true);
  assert.notEqual(editor.name, publicConfig.name);
  assert.ok(fs.existsSync(editor.assets.directory + "/studio/app.js"));
  assert.ok(!fs.existsSync("dist/studio"));
  assert.match(fs.readFileSync("dist/_headers", "utf8"), /immutable/);
});
test("publishing never writes outside content, even with a malformed change", async () => {
  let calls = 0;
  const fake = async (url, options) => {
    calls++;
    assert.equal(options.method, "GET");
    return Response.json({ object: { sha: "current" }, tree: { sha: "tree" } });
  };
  await assert.rejects(
    commitContent(
      { base: "current", changes: { "../index.js": "oops" }, images: {} },
      fake,
    ),
    /路径/,
  );
  assert.equal(calls, 2);
});
