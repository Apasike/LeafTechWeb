const fs = require("fs");
const { DATA_DIR, DB_PATH, defaultSettings } = require("./config");
const { now, hashPassword, makeId } = require("./utils");

function defaultUsers() {
  return [
    {
      id: "user_admin",
      username: "admin",
      displayName: "社团管理员",
      department: "管理组",
      role: "admin",
      passwordHash: hashPassword("leaftech2026"),
      active: true,
      createdAt: now(),
    },
    {
      id: "user_editor",
      username: "editor",
      displayName: "文案组账号",
      department: "文案组",
      role: "editor",
      passwordHash: hashPassword("leafwriter"),
      active: true,
      createdAt: now(),
    },
    {
      id: "user_code",
      username: "code",
      displayName: "编程部编辑",
      department: "编程部",
      role: "editor",
      passwordHash: hashPassword("leafcode2026"),
      active: true,
      createdAt: now(),
    },
    {
      id: "user_painter",
      username: "painter",
      displayName: "画师部编辑",
      department: "画师部",
      role: "editor",
      passwordHash: hashPassword("leafpaint2026"),
      active: true,
      createdAt: now(),
    },
    {
      id: "user_video",
      username: "video",
      displayName: "视频部编辑",
      department: "视频部",
      role: "editor",
      passwordHash: hashPassword("leafvideo2026"),
      active: true,
      createdAt: now(),
    },
  ];
}

function createSeedData() {
  const adminId = "user_admin";
  const editorId = "user_editor";
  return {
    settings: defaultSettings(),
    users: defaultUsers(),
    articles: [
      {
        id: makeId("article"),
        title: "欢迎来到叶子科技",
        slug: "welcome-to-leaftech",
        excerpt: "这里是社团公告、活动复盘、作品展示和招新文章的发布地。",
        content:
          "叶子科技是一个由兴趣驱动的学生科技社团。我们希望这里既能认真学习，也能放心表达。\n\n后台已经为管理人员、文案组和各部门编辑准备好文章发布功能。登录后可以新建草稿、发布公告，也可以维护用户权限。",
        cover: "img/headerBack.jpg",
        tags: ["社团", "公告"],
        status: "published",
        authorId: adminId,
        createdAt: now(),
        updatedAt: now(),
        publishedAt: now(),
      },
      {
        id: makeId("article"),
        title: "社团文化：一起把想法做出来",
        slug: "club-culture",
        excerpt: "自由、好玩、创新和兴趣，是叶子科技一直想保留下来的气质。",
        content:
          "我们喜欢可以动手验证的想法：一个网页、一张海报、一段剪辑、一份自动化脚本，或者一个还没完全成型的小工具。\n\n社团的氛围不是要求每个人一开始就很强，而是让愿意学习的人找到伙伴，让会一点的人愿意带新人，让作品慢慢长出来。",
        cover: "img/mainBack.jpg",
        tags: ["文化", "氛围"],
        status: "published",
        authorId: editorId,
        createdAt: now(),
        updatedAt: now(),
        publishedAt: now(),
      },
    ],
    applications: [],
    works: [],
  };
}

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    writeDb(createSeedData());
    return;
  }
  try {
    const db = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
    let changed = false;
    if (!db.settings || typeof db.settings !== "object") {
      db.settings = defaultSettings();
      changed = true;
    } else {
      const defaults = defaultSettings();
      for (const [key, value] of Object.entries(defaults)) {
        if (!db.settings[key]) {
          db.settings[key] = value;
          changed = true;
        }
      }
    }
    if (!Array.isArray(db.users) || db.users.length === 0) {
      db.users = defaultUsers();
      changed = true;
    } else {
      for (const user of db.users) {
        if (!user.department) {
          user.department = user.role === "admin" ? "管理组" : "文案组";
          changed = true;
        }
      }
      for (const user of defaultUsers()) {
        if (!db.users.some((item) => item.username === user.username)) {
          db.users.push(user);
          changed = true;
        }
      }
    }
    if (!Array.isArray(db.articles)) {
      db.articles = [];
      changed = true;
    }
    if (!Array.isArray(db.applications)) {
      db.applications = [];
      changed = true;
    }
    if (!Array.isArray(db.works)) {
      db.works = [];
      changed = true;
    }
    if (changed) writeDb(db);
  } catch (error) {
    writeDb(createSeedData());
  }
}

function readDb() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
}

function writeDb(db) {
  fs.writeFileSync(DB_PATH, `${JSON.stringify(db, null, 2)}\n`, "utf8");
}

module.exports = {
  readDb,
  writeDb,
  ensureDb,
};
