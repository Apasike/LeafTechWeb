const http = require("http");
const { PORT } = require("./config");
const { ensureDb } = require("./db");
const { send } = require("./utils");
const { handlePublicRoutes, handleAuthRoutes } = require("./routes/public");
const { handleAdminRoutes } = require("./routes/admin");
const { handleUploadsRoutes } = require("./routes/uploads");
const { serveStatic } = require("./routes/static");

// 确保数据库文件存在
ensureDb();

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const pathname = url.pathname;

    // API 路由分发
    if (pathname.startsWith("/api/")) {
      // 公开接口（站点信息、文章详情）
      if (await handlePublicRoutes(req, res, pathname)) return;
      // 认证接口（登录、登出、当前用户）
      if (await handleAuthRoutes(req, res, pathname)) return;
      // 管理接口（文章CRUD、站点设置、用户管理）
      if (await handleAdminRoutes(req, res, pathname)) return;
      // 上传文件管理接口（图片库列表、删除）
      if (await handleUploadsRoutes(req, res, pathname)) return;
      // 未匹配的 API 路由
      send(res, 404, { error: "接口不存在" });
      return;
    }

    // 静态文件服务
    serveStatic(req, res, pathname);
  } catch (error) {
    send(res, 500, { error: error.message || "服务器内部错误" });
  }
});

server.listen(PORT, () => {
  console.log(`LeafTech server running at http://localhost:${PORT}`);
});
