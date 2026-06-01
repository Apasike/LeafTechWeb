const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { UPLOAD_DIR, ALLOWED_TYPES } = require("../config");
const { readDb, writeDb, resetCache } = require("../db");
const { send, checkAuth, parseMultipart } = require("../utils");

async function handleApi(req, res, pathname) {
  // POST /api/upload — 上传图片
  if (pathname === "/api/upload" && req.method === "POST") {
    if (!checkAuth(req, res)) return true;
    try {
      const { files } = await parseMultipart(req);
      const fileKey = Object.keys(files)[0];
      if (!fileKey) return send(res, 400, { error: "未找到上传文件" });

      const file = files[fileKey];
      if (!ALLOWED_TYPES[file.ext]) {
        return send(res, 400, { error: `不支持的文件类型: ${file.ext}` });
      }

      if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

      const safeName = `${Date.now()}_${crypto.randomBytes(6).toString("hex")}${file.ext}`;
      const filePath = path.join(UPLOAD_DIR, safeName);
      fs.writeFileSync(filePath, file.data);

      const db = readDb();
      const image = {
        id: `img_${crypto.randomBytes(8).toString("hex")}`,
        name: file.filename,
        file: safeName,
        url: `/uploads/${safeName}`,
        size: file.data.length,
        type: file.ext,
        createdAt: new Date().toISOString(),
      };
      db.images.push(image);
      db.totalSize = (db.totalSize || 0) + file.data.length;
      writeDb(db);

      send(res, 200, { url: image.url, name: file.filename, size: image.size });
    } catch (error) {
      send(res, 400, { error: error.message || "上传失败" });
    }
    return true;
  }

  // GET /api/images — 图片列表
  if (pathname === "/api/images" && req.method === "GET") {
    if (!checkAuth(req, res)) return true;
    const db = readDb();
    const images = [...db.images].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );
    send(res, 200, { images, totalSize: db.totalSize || 0 });
    return true;
  }

  // DELETE /api/images/:id — 删除图片
  if (pathname.startsWith("/api/images/") && req.method === "DELETE") {
    if (!checkAuth(req, res)) return true;
    const id = pathname.slice("/api/images/".length);
    const db = readDb();
    const index = db.images.findIndex((img) => img.id === id);
    if (index === -1) return send(res, 404, { error: "图片不存在" });

    const image = db.images[index];
    const filePath = path.join(UPLOAD_DIR, image.file);
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
      // 文件删除失败不影响数据库清理
    }

    db.totalSize = Math.max(0, (db.totalSize || 0) - image.size);
    db.images.splice(index, 1);
    writeDb(db);
    resetCache();

    send(res, 200, { message: "已删除" });
    return true;
  }

  // POST /api/batch-delete — 批量删除
  if (pathname === "/api/batch-delete" && req.method === "POST") {
    if (!checkAuth(req, res)) return true;
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      try {
        const { ids } = JSON.parse(body);
        if (!Array.isArray(ids)) return send(res, 400, { error: "参数错误" });

        const db = readDb();
        let deleted = 0;
        for (const id of ids) {
          const idx = db.images.findIndex((img) => img.id === id);
          if (idx === -1) continue;
          const image = db.images[idx];
          const filePath = path.join(UPLOAD_DIR, image.file);
          try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {}
          db.totalSize = Math.max(0, (db.totalSize || 0) - image.size);
          db.images.splice(idx, 1);
          deleted++;
        }
        writeDb(db);
        resetCache();
        send(res, 200, { message: `已删除 ${deleted} 张图片` });
      } catch {
        send(res, 400, { error: "请求格式错误" });
      }
    });
    return true;
  }

  return false;
}

module.exports = { handleApi };
