const http = require("http");
const { PORT, UPLOAD_DIR, DATA_DIR } = require("./config");
const { readDb } = require("./db");
const { send } = require("./utils");
const { handleApi } = require("./routes/api");
const { serveStatic } = require("./routes/static");
const fs = require("fs");

// 确保目录存在
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// 初始化数据库
readDb();

const server = http.createServer(async (req, res) => {
  try {
    // CORS 预检
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
      });
      return res.end();
    }

    const url = new URL(req.url, `http://${req.headers.host}`);
    const pathname = decodeURIComponent(url.pathname);

    if (pathname.startsWith("/api/")) {
      if (await handleApi(req, res, pathname)) return;
      send(res, 404, { error: "接口不存在" });
      return;
    }

    serveStatic(req, res, pathname);
  } catch (error) {
    send(res, 500, { error: error.message || "服务器内部错误" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`\n  🖼️  ImgBed 图床服务已启动`);
  console.log(`  ➜  本地访问: http://localhost:${PORT}`);
  console.log(`  ➜  上传目录: ${UPLOAD_DIR}`);
  console.log(`  ➜  最大文件: 10MB\n`);
});
