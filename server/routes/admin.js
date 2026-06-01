const { send, readBody, safeUser, publicArticle, articlePayload, makeId, hashPassword, now, parseMultipart } = require("../utils");
const { readDb, writeDb } = require("../db");
const { requireUser } = require("../auth");
const { defaultSettings, UPLOAD_DIR, ALLOWED_UPLOAD_TYPES, DB_PATH, BACKUP_PATH } = require("../config");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// 确保上传目录存在
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

async function handleAdminRoutes(req, res, pathname) {
  // GET /api/admin/dashboard — 后台总览
  if (req.method === "GET" && pathname === "/api/admin/dashboard") {
    const user = requireUser(req, res, ["admin", "editor"]);
    if (!user) return true;
    const db = readDb();
    send(res, 200, {
      user,
      settings: db.settings,
      articles: db.articles.map((article) => publicArticle(article, db)),
      users: user.role === "admin" ? db.users.map(safeUser) : [],
      applications: db.applications || [],
      works: (db.works || []).map((work) => publicArticle(work, db)),
    });
    return true;
  }

  // POST /api/admin/articles — 新建文章
  if (pathname === "/api/admin/articles" && req.method === "POST") {
    const user = requireUser(req, res, ["admin", "editor"]);
    if (!user) return true;
    const payload = await readBody(req);
    const db = readDb();
    const article = articlePayload(payload, null, user);
    if (db.articles.some((item) => item.slug === article.slug)) {
      article.slug = `${article.slug}-${Date.now()}`;
    }
    db.articles.unshift(article);
    writeDb(db);
    send(res, 201, { article: publicArticle(article, db) });
    return true;
  }

  // PUT /api/admin/articles/:id — 编辑文章
  const articleMatch = pathname.match(/^\/api\/admin\/articles\/([^/]+)$/);
  if (articleMatch && req.method === "PUT") {
    const user = requireUser(req, res, ["admin", "editor"]);
    if (!user) return true;
    const id = decodeURIComponent(articleMatch[1]);
    const payload = await readBody(req);
    const db = readDb();
    const index = db.articles.findIndex((item) => item.id === id);
    if (index === -1) return send(res, 404, { error: "文章不存在" });
    const article = articlePayload(payload, db.articles[index], user);
    if (
      db.articles.some(
        (item) => item.id !== id && item.slug === article.slug
      )
    ) {
      return send(res, 409, { error: "文章链接别名已经被使用" });
    }
    db.articles[index] = article;
    writeDb(db);
    send(res, 200, { article: publicArticle(article, db) });
    return true;
  }

  // DELETE /api/admin/articles/:id — 删除文章
  if (articleMatch && req.method === "DELETE") {
    const user = requireUser(req, res, ["admin"]);
    if (!user) return true;
    const id = decodeURIComponent(articleMatch[1]);
    const db = readDb();
    db.articles = db.articles.filter((item) => item.id !== id);
    writeDb(db);
    send(res, 200, { ok: true });
    return true;
  }

  // PUT /api/admin/settings — 修改站点设置
  if (pathname === "/api/admin/settings" && req.method === "PUT") {
    const user = requireUser(req, res, ["admin"]);
    if (!user) return true;
    const payload = await readBody(req);
    const db = readDb();
    db.settings = {
      ...db.settings,
      siteName: String(payload.siteName || db.settings.siteName).trim(),
      slogan: String(payload.slogan || db.settings.slogan).trim(),
      joinText: String(payload.joinText || db.settings.joinText).trim(),
      qqGroup: String(payload.qqGroup || db.settings.qqGroup).trim(),
      heroNotice: String(
        payload.heroNotice || db.settings.heroNotice
      ).trim(),
      locationText: String(
        payload.locationText ||
          db.settings.locationText ||
          defaultSettings().locationText
      ).trim(),
    };
    writeDb(db);
    send(res, 200, { settings: db.settings });
    return true;
  }

  // POST /api/admin/users — 新建用户
  if (pathname === "/api/admin/users" && req.method === "POST") {
    const user = requireUser(req, res, ["admin"]);
    if (!user) return true;
    const payload = await readBody(req);
    const username = String(payload.username || "").trim();
    const password = String(payload.password || "");
    if (!username || password.length < 6)
      return send(res, 400, {
        error: "用户名不能为空，密码至少 6 位",
      });
    const db = readDb();
    if (db.users.some((item) => item.username === username))
      return send(res, 409, { error: "用户名已经存在" });
    const newUser = {
      id: makeId("user"),
      username,
      displayName: String(payload.displayName || username).trim(),
      department: String(payload.department || "文案组").trim(),
      role: payload.role === "admin" ? "admin" : "editor",
      passwordHash: hashPassword(password),
      active: payload.active !== false,
      createdAt: now(),
    };
    db.users.push(newUser);
    writeDb(db);
    send(res, 201, { user: safeUser(newUser) });
    return true;
  }

  // PUT /api/admin/users/:id — 编辑用户
  const userMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (userMatch && req.method === "PUT") {
    const user = requireUser(req, res, ["admin"]);
    if (!user) return true;
    const id = decodeURIComponent(userMatch[1]);
    const payload = await readBody(req);
    const db = readDb();
    const target = db.users.find((item) => item.id === id);
    if (!target) return send(res, 404, { error: "用户不存在" });
    target.displayName = String(
      payload.displayName || target.displayName
    ).trim();
    target.department = String(
      payload.department || target.department || "文案组"
    ).trim();
    target.role = payload.role === "admin" ? "admin" : "editor";
    target.active = payload.active !== false;
    if (payload.password)
      target.passwordHash = hashPassword(
        String(payload.password)
      );
    writeDb(db);
    send(res, 200, { user: safeUser(target) });
    return true;
  }

  // POST /api/admin/upload — 上传文件（图片/视频）
  if (pathname === "/api/admin/upload" && req.method === "POST") {
    const user = requireUser(req, res, ["admin", "editor"]);
    if (!user) return true;

    try {
      const { files } = await parseMultipart(req);
      const fileKey = Object.keys(files)[0];
      if (!fileKey) return send(res, 400, { error: "未找到上传文件" });

      const file = files[fileKey];
      if (!ALLOWED_UPLOAD_TYPES[file.ext]) {
        return send(res, 400, { error: `不支持的文件类型: ${file.ext}` });
      }

      // 生成唯一文件名
      const safeName = `${Date.now()}_${crypto.randomBytes(6).toString("hex")}${file.ext}`;
      const filePath = path.join(UPLOAD_DIR, safeName);
      fs.writeFileSync(filePath, file.data);

      send(res, 200, { url: `/uploads/${safeName}` });
    } catch (error) {
      send(res, 400, { error: error.message || "上传失败" });
    }
    return true;
  }

  // GET /api/admin/export — 导出数据库文件
  if (pathname === "/api/admin/export" && req.method === "GET") {
    const user = requireUser(req, res, ["admin"]);
    if (!user) return true;
    try {
      const data = fs.readFileSync(DB_PATH, "utf-8");
      const filename = `leaftech-backup-${new Date().toISOString().slice(0, 10)}.json`;
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      });
      res.end(data);
    } catch (error) {
      send(res, 500, { error: "导出失败" });
    }
    return true;
  }

  // POST /api/admin/import — 导入数据库文件（覆盖当前数据）
  if (pathname === "/api/admin/import" && req.method === "POST") {
    const user = requireUser(req, res, ["admin"]);
    if (!user) return true;
    try {
      const { files } = await parseMultipart(req);
      const fileKey = Object.keys(files)[0];
      if (!fileKey) return send(res, 400, { error: "未找到上传文件" });

      const file = files[fileKey];
      const jsonStr = file.data.toString("utf-8");
      let imported;
      try {
        imported = JSON.parse(jsonStr);
      } catch (_) {
        return send(res, 400, { error: "文件不是有效的 JSON 格式" });
      }

      // 基本校验
      if (!imported.settings || !Array.isArray(imported.users) || !Array.isArray(imported.articles)) {
        return send(res, 400, { error: "数据格式不正确，缺少 settings、users 或 articles" });
      }

      // 备份当前数据
      if (fs.existsSync(DB_PATH)) {
        fs.copyFileSync(DB_PATH, BACKUP_PATH);
      }

      // 确保 applications 和 works 字段存在
      if (!Array.isArray(imported.applications)) imported.applications = [];
      if (!Array.isArray(imported.works)) imported.works = [];

      writeDb(imported);
      send(res, 200, { ok: true, message: "数据已导入，旧数据已备份到 db.backup.json" });
    } catch (error) {
      send(res, 400, { error: error.message || "导入失败" });
    }
    return true;
  }

  // GET /api/admin/db-info — 数据库统计信息
  if (pathname === "/api/admin/db-info" && req.method === "GET") {
    const user = requireUser(req, res, ["admin", "editor"]);
    if (!user) return true;
    try {
      const db = readDb();
      const dbStat = fs.statSync(DB_PATH);
      let uploadCount = 0;
      let uploadSize = 0;
      if (fs.existsSync(UPLOAD_DIR)) {
        const files = fs.readdirSync(UPLOAD_DIR);
        uploadCount = files.length;
        for (const f of files) {
          const s = fs.statSync(path.join(UPLOAD_DIR, f));
          uploadSize += s.size;
        }
      }
      let backupExists = fs.existsSync(BACKUP_PATH);
      send(res, 200, {
        dbSize: dbStat.size,
        articleCount: db.articles.length,
        publishedCount: db.articles.filter(a => a.status === "published").length,
        draftCount: db.articles.filter(a => a.status !== "published").length,
        userCount: db.users.length,
        applicationCount: (db.applications || []).length,
        pendingApplications: (db.applications || []).filter(a => a.status === "pending").length,
        workCount: (db.works || []).length,
        uploadCount,
        uploadSize,
        backupExists,
        lastModified: dbStat.mtime,
      });
    } catch (error) {
      send(res, 500, { error: "获取统计信息失败" });
    }
    return true;
  }

  // GET /api/admin/upload-list — 获取上传文件列表
  if (pathname === "/api/admin/upload-list" && req.method === "GET") {
    const user = requireUser(req, res, ["admin", "editor"]);
    if (!user) return true;
    try {
      const files = fs.existsSync(UPLOAD_DIR) ? fs.readdirSync(UPLOAD_DIR) : [];
      send(res, 200, { files });
    } catch (error) {
      send(res, 500, { error: "获取文件列表失败" });
    }
    return true;
  }

  // ==================== 作品 CRUD ====================

  // POST /api/admin/works — 新建作品
  if (pathname === "/api/admin/works" && req.method === "POST") {
    const user = requireUser(req, res, ["admin", "editor"]);
    if (!user) return true;
    const payload = await readBody(req);
    const db = readDb();
    const title = String(payload.title || "").trim();
    if (!title) return send(res, 400, { error: "作品标题不能为空" });
    const work = {
      id: makeId("work"),
      title,
      description: String(payload.description || "").trim(),
      cover: String(payload.cover || "").trim(),
      department: String(payload.department || "编程部").trim(),
      link: String(payload.link || "").trim(),
      status: payload.status === "published" ? "published" : "draft",
      authorId: user.id,
      createdAt: now(),
      updatedAt: now(),
    };
    if (!db.works) db.works = [];
    db.works.unshift(work);
    writeDb(db);
    send(res, 201, { work });
    return true;
  }

  // PUT /api/admin/works/:id — 编辑作品
  const workMatch = pathname.match(/^\/api\/admin\/works\/([^/]+)$/);
  if (workMatch && req.method === "PUT") {
    const user = requireUser(req, res, ["admin", "editor"]);
    if (!user) return true;
    const id = decodeURIComponent(workMatch[1]);
    const payload = await readBody(req);
    const db = readDb();
    if (!db.works) db.works = [];
    const index = db.works.findIndex(w => w.id === id);
    if (index === -1) return send(res, 404, { error: "作品不存在" });
    const work = db.works[index];
    work.title = String(payload.title || work.title).trim();
    work.description = String(payload.description !== undefined ? payload.description : work.description).trim();
    work.cover = String(payload.cover !== undefined ? payload.cover : work.cover).trim();
    work.department = String(payload.department || work.department).trim();
    work.link = String(payload.link !== undefined ? payload.link : work.link).trim();
    work.status = payload.status === "published" ? "published" : (payload.status === "draft" ? "draft" : work.status);
    work.updatedAt = now();
    db.works[index] = work;
    writeDb(db);
    send(res, 200, { work });
    return true;
  }

  // DELETE /api/admin/works/:id — 删除作品
  if (workMatch && req.method === "DELETE") {
    const user = requireUser(req, res, ["admin"]);
    if (!user) return true;
    const id = decodeURIComponent(workMatch[1]);
    const db = readDb();
    if (!db.works) db.works = [];
    db.works = db.works.filter(w => w.id !== id);
    writeDb(db);
    send(res, 200, { ok: true });
    return true;
  }

  // ==================== 报名管理 ====================

  // GET /api/admin/applications — 获取所有报名
  if (pathname === "/api/admin/applications" && req.method === "GET") {
    const user = requireUser(req, res, ["admin", "editor"]);
    if (!user) return true;
    const db = readDb();
    send(res, 200, { applications: db.applications || [] });
    return true;
  }

  // PUT /api/admin/applications/:id — 更新报名状态
  const appMatch = pathname.match(/^\/api\/admin\/applications\/([^/]+)$/);
  if (appMatch && req.method === "PUT") {
    const user = requireUser(req, res, ["admin"]);
    if (!user) return true;
    const id = decodeURIComponent(appMatch[1]);
    const payload = await readBody(req);
    const db = readDb();
    if (!db.applications) db.applications = [];
    const app = db.applications.find(a => a.id === id);
    if (!app) return send(res, 404, { error: "报名记录不存在" });
    if (payload.status && ["pending", "approved", "rejected"].includes(payload.status)) {
      app.status = payload.status;
    }
    if (payload.note !== undefined) {
      app.note = String(payload.note).trim();
    }
    app.updatedAt = now();
    writeDb(db);
    send(res, 200, { application: app });
    return true;
  }

  return false; // 未匹配
}

module.exports = { handleAdminRoutes };
