import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { readContent } from "../src/content.js";
test("migration excludes users, submissions, drafts and unreferenced uploads", () => {
  const dir = fs.mkdtempSync(".build/migration-");
  try {
    const db = {
      users: [{ name: "Private" }],
      applications: [{ name: "Private" }],
      articles: [
        {
          status: "published",
          title: "公开文章",
          slug: "public",
          content: "![封面](/uploads/photo.jpg)",
          cover: "/uploads/photo.jpg",
          authorId: "Private",
        },
        { status: "draft", title: "Private" },
      ],
    };
    fs.writeFileSync(dir + "/db.json", JSON.stringify(db));
    fs.copyFileSync("src/assets/img/headerBack.jpg", dir + "/photo.jpg");
    fs.writeFileSync(dir + "/unrelated.jpg", "Private");
    const log = execFileSync(
      process.execPath,
      ["scripts/migrate.js", dir + "/db.json", dir],
      { encoding: "utf8" },
    );
    const folder = log.match(/\.studio\/import-\d+/)[0];
    const content = readContent(folder);
    assert.equal(content.posts.length, 1);
    assert.doesNotMatch(JSON.stringify(content), /Private/);
    assert.ok(fs.existsSync(path.join(folder, content.posts[0].cover)));
    assert.equal(fs.readdirSync(folder + "/media").length, 1);
    fs.rmSync(folder, { recursive: true });
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});
