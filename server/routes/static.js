const fs = require("fs");
const path = require("path");
const { ROOT, mimeTypes } = require("../config");
const { send } = require("../utils");

const routeMap = {
  "/": "index.html",
  "/articles": "articles.html",
  "/admin": "admin.html",
};

function serveStatic(req, res, pathname) {
  const relative = routeMap[pathname] || pathname.slice(1);
  const filePath = path.normalize(path.join(ROOT, relative));

  // 路径穿越防护
  if (!filePath.startsWith(ROOT)) {
    send(res, 403, "Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      fs.readFile(
        path.join(ROOT, "404.html"),
        (notFoundError, notFoundContent) => {
          if (notFoundError) return send(res, 404, "Not Found");
          res.writeHead(404, {
            "Content-Type": "text/html; charset=utf-8",
          });
          res.end(notFoundContent);
        }
      );
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream",
    });
    res.end(content);
  });
}

module.exports = { serveStatic };
