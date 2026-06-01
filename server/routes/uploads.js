const fs = require("fs");
const path = require("path");
const { UPLOAD_DIR } = require("../config");
const { send } = require("../utils");
const { requireUser } = require("../auth");

/**
 * GET  /api/admin/uploads — 列出所有上传文件
 * DELETE /api/admin/uploads/:filename — 删除指定文件
 */
async function handleUploadsRoutes(req, res, pathname) {
  // GET /api/admin/uploads
  if (pathname === "/api/admin/uploads" && req.method === "GET") {
    const user = requireUser(req, res, ["admin", "editor"]);
    if (!user) return true;
    try {
      if (!fs.existsSync(UPLOAD_DIR)) {
        return send(res, 200, { files: [], totalSize: 0 });
      }

      const entries = fs.readdirSync(UPLOAD_DIR, { withFileTypes: true });
      const files = [];

      for (const entry of entries) {
        if (!entry.isFile()) continue;
        const filePath = path.join(UPLOAD_DIR, entry.name);
        try {
          const stat = fs.statSync(filePath);
          files.push({
            name: entry.name,
            url: `/uploads/${entry.name}`,
            size: stat.size,
            createdAt: stat.birthtime.toISOString(),
          });
        } catch {
          // 跳过无法读取的文件
        }
      }

      // 按上传时间倒序
      files.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      const totalSize = files.reduce((sum, f) => sum + f.size, 0);
      send(res, 200, { files, totalSize });
    } catch (error) {
      send(res, 500, { error: "读取上传目录失败" });
    }
    return true;
  }

  // DELETE /api/admin/uploads/:filename
  if (pathname.startsWith("/api/admin/uploads/") && req.method === "DELETE") {
    const user = requireUser(req, res, ["admin", "editor"]);
    if (!user) return true;
    const filename = decodeURIComponent(pathname.slice("/api/admin/uploads/".length));
    // 安全检查：防止路径遍历
    if (!filename || filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
      return send(res, 400, { error: "文件名不合法" });
    }

    const filePath = path.join(UPLOAD_DIR, filename);
    if (!fs.existsSync(filePath)) {
      return send(res, 404, { error: "文件不存在" });
    }

    try {
      fs.unlinkSync(filePath);
      send(res, 200, { message: "文件已删除" });
    } catch (error) {
      send(res, 500, { error: "删除文件失败" });
    }
    return true;
  }

  return false;
}

module.exports = { handleUploadsRoutes };
