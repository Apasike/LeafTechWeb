const fs = require("fs");
const path = require("path");
const { ROOT, UPLOAD_DIR, mimeTypes } = require("../config");
const { send } = require("../utils");

function serveStatic(req, res, pathname) {
  // 上传文件：/uploads/xxx
  if (pathname.startsWith("/uploads/")) {
    const filename = pathname.slice("/uploads/".length);
    if (filename.includes("..")) return send(res, 403, { error: "禁止访问" });
    return serveFile(path.join(UPLOAD_DIR, filename), res);
  }

  // API Key 认证页通过查询参数认证时的图片直链：/raw/:filename
  if (pathname.startsWith("/raw/")) {
    const filename = pathname.slice("/raw/".length);
    if (filename.includes("..")) return send(res, 403, { error: "禁止访问" });
    return serveFile(path.join(UPLOAD_DIR, filename), res);
  }

  // 静态文件
  let filePath = path.join(ROOT, "public", pathname === "/" ? "index.html" : pathname);
  if (filePath.endsWith("/")) filePath += "index.html";
  if (filePath.includes("..")) return send(res, 403, { error: "禁止访问" });

  serveFile(filePath, res);
}

function serveFile(filePath, res) {
  if (!fs.existsSync(filePath)) {
    send(res, 404, { error: "文件不存在" });
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = mimeTypes[ext] || "application/octet-stream";
  const stat = fs.statSync(filePath);

  res.writeHead(200, {
    "Content-Type": mime,
    "Content-Length": stat.size,
    "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=86400",
  });
  fs.createReadStream(filePath).pipe(res);
}

module.exports = { serveStatic };
