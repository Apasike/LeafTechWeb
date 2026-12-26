import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
const cwd = fs.mkdtempSync(path.resolve(".build/test-"));
for (const file of [
  "src",
  "scripts",
  "studio",
  "content",
  "dist",
  ".build/assets.json",
  ".build/studio.js",
  "package.json",
])
  fs.cpSync(file, path.join(cwd, file), { recursive: true });
const port = 31427;
const url = "http://127.0.0.1:" + port;
const child = spawn(process.execPath, ["studio/server.js"], {
  cwd,
  env: { ...process.env, PORT: String(port), NODE_ENV: "development" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await new Promise((resolve, reject) => {
    child.stdout.once("data", resolve);
    child.once("exit", () => reject(Error("启动失败")));
  });
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({
    viewport: { width: 1400, height: 900 },
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  page.on("dialog", (d) => d.accept());
  await page.goto(url + "/studio/");
  const frame = page.frameLocator("iframe");
  await frame.locator("#siteSlogan").click();
  await page.locator("aside textarea").fill("临时测试标语");
  await page.locator("#status").getByText("草稿已保存").waitFor();
  assert.ok(!(await (await fetch(url)).text()).includes("临时测试标语"));
  await page.reload();
  await frame.getByText("临时测试标语").waitFor();
  await page.locator("#preview").click();
  await page.locator("body.preview").waitFor();
  await page.locator("#preview").click();
  await frame.locator(".hero-character").click();
  await page.getByText("从媒体库选择").click();
  await page.locator("#upload").setInputFiles("src/assets/img/blackLogo.png");
  await frame.locator('.hero-character[src*="/studio/media/"]').waitFor();
  await page.locator("[data-tab=posts]").click();
  await page.getByText("＋ 新建文章").click();
  await page.locator(".cm-content").fill("## 文章测试");
  await frame.locator("h2").getByText("文章测试").waitFor();
  await page.locator("[data-tab=works]").click();
  await page.getByText("＋ 新建作品").click();
  await frame.locator(".work-card").waitFor();
  await page.locator("#publish").click();
  await page.waitForFunction(
    () => document.querySelector("#status")?.textContent === "已同步",
    null,
    { timeout: 15000 },
  );
  await page.goto(url);
  await page.getByText("临时测试标语").waitFor();
  assert.equal(await page.locator(".work-card").count(), 1);
  await page
    .getByText("画师部", { exact: true })
    .first()
    .evaluate(() => document.querySelector('[data-dept="画师部"]').click());
  assert.equal(await page.locator(".work-card:visible").count(), 0);
  await page.locator(".article-card").first().click();
  await page.getByText("文章测试").waitFor();
  await page.goto(url + "/articles?slug=welcome-to-leaftech");
  await page.waitForURL("**/articles/welcome-to-leaftech/");
  assert.deepEqual(errors, []);
  console.log("Studio + public browser flow OK");
} finally {
  await browser?.close();
  child.kill();
  fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 3 });
}
