const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.env.LEAFTECH_DATA_DIR || path.join(ROOT, "data"));
const DB_PATH = path.join(DATA_DIR, "db.json");
const BACKUP_PATH = path.join(DATA_DIR, "db.backup.json");
const SESSION_TTL = 1000 * 60 * 60 * 8; // 8 hours

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml; charset=utf-8",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".md": "text/markdown; charset=utf-8",
};

const UPLOAD_DIR = path.join(ROOT, "uploads");

const ALLOWED_UPLOAD_TYPES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

const MAX_UPLOAD_SIZE = 5 * 1024 * 1024; // 5MB

function defaultSettings() {
  return {
    siteName: "叶子科技",
    slogan: "让热爱发芽，让技术长成一片森林",
    joinText: "欢迎喜欢编程、绘画、视频、硬件与创作的同学加入我们。",
    qqGroup: "87293883",
    heroNotice: "每一片叶子都有自己的纹理，每一个想法都值得被看见。",
    locationText:
      '城市、校园和群山在同一个视野里，和“叶子科技”的绿色气质天然贴合。这里是我们学习、创作、发芽的地方，也是一张属于社团的地理名片。',
  };
}

module.exports = {
  ROOT,
  PORT,
  DATA_DIR,
  DB_PATH,
  BACKUP_PATH,
  SESSION_TTL,
  mimeTypes,
  UPLOAD_DIR,
  ALLOWED_UPLOAD_TYPES,
  MAX_UPLOAD_SIZE,
  defaultSettings,
};
