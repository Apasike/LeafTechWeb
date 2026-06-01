const { send, publicArticle, readBody, safeUser, verifyPassword, parseCookies, makeId, now } = require("../utils");
const { readDb, writeDb } = require("../db");
const { getSessionUser, createSession, deleteSession } = require("../auth");

async function handlePublicRoutes(req, res, pathname) {
  // GET /api/public/site — 公开站点信息和已发布文章
  if (req.method === "GET" && pathname === "/api/public/site") {
    const db = readDb();
    const articles = db.articles
      .filter((article) => article.status === "published")
      .sort((a, b) =>
        String(b.publishedAt || b.updatedAt).localeCompare(
          String(a.publishedAt || a.updatedAt)
        )
      )
      .map((article) => publicArticle(article, db));
    const works = (db.works || [])
      .filter((work) => work.status === "published")
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    send(res, 200, { settings: db.settings, articles, works });
    return true;
  }

  // GET /api/public/articles/:slug — 按 slug 获取单篇已发布文章
  if (
    req.method === "GET" &&
    pathname.startsWith("/api/public/articles/")
  ) {
    const slug = decodeURIComponent(pathname.split("/").pop());
    const db = readDb();
    const article = db.articles.find(
      (item) => item.slug === slug && item.status === "published"
    );
    if (!article)
      return send(res, 404, { error: "文章不存在或尚未发布" });
    send(res, 200, { article: publicArticle(article, db) });
    return true;
  }

  // GET /api/public/works — 获取已发布作品
  if (req.method === "GET" && pathname === "/api/public/works") {
    const db = readDb();
    const works = (db.works || [])
      .filter((work) => work.status === "published")
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    send(res, 200, { works });
    return true;
  }

  // POST /api/public/apply — 提交招新报名
  if (req.method === "POST" && pathname === "/api/public/apply") {
    const payload = await readBody(req);
    const name = String(payload.name || "").trim();
    const className = String(payload.className || "").trim();
    const contact = String(payload.contact || "").trim();
    if (!name || !className || !contact) {
      return send(res, 400, { error: "姓名、班级和联系方式为必填项" });
    }
    const db = readDb();
    if (!db.applications) db.applications = [];
    const application = {
      id: makeId("app"),
      name,
      className,
      contact,
      department: String(payload.department || "").trim(),
      intro: String(payload.intro || "").trim(),
      status: "pending",
      note: "",
      createdAt: now(),
      updatedAt: now(),
    };
    db.applications.unshift(application);
    writeDb(db);
    send(res, 201, { ok: true, message: "报名已提交，请等待审核。" });
    return true;
  }

  return false; // 未匹配
}

async function handleAuthRoutes(req, res, pathname) {
  // POST /api/auth/login
  if (req.method === "POST" && pathname === "/api/auth/login") {
    const payload = await readBody(req);
    const db = readDb();
    const user = db.users.find(
      (item) => item.username === payload.username && item.active
    );
    if (
      !user ||
      !verifyPassword(String(payload.password || ""), user.passwordHash)
    ) {
      send(res, 401, { error: "账号或密码不正确" });
      return true;
    }
    const token = createSession(user.id);
    send(
      res,
      200,
      { user: safeUser(user) },
      {
        "Set-Cookie": `leaf_session=${encodeURIComponent(
          token
        )}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800`,
      }
    );
    return true;
  }

  // POST /api/auth/logout
  if (req.method === "POST" && pathname === "/api/auth/logout") {
    const token = parseCookies(req).leaf_session;
    deleteSession(token);
    send(
      res,
      200,
      { ok: true },
      {
        "Set-Cookie":
          "leaf_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0",
      }
    );
    return true;
  }

  // GET /api/auth/me
  if (req.method === "GET" && pathname === "/api/auth/me") {
    const user = getSessionUser(req);
    send(res, 200, { user });
    return true;
  }

  return false;
}

module.exports = { handlePublicRoutes, handleAuthRoutes };
