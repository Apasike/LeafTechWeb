const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.IMGBED_PORT || process.env.PORT || 3001);
const DATA_DIR = path.resolve(process.env.IMGBED_DATA_DIR || path.join(ROOT, "data"));
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const DB_PATH = path.join(DATA_DIR, "db.json");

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
  ".svg": "image/svg+xml",
};

const ALLOWED_TYPES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

const MAX_UPLOAD_SIZE = 10 * 1024 * 1024; // 10MB

// 访问密钥（可通过环境变量设置，为空则不验证）
const API_KEY = process.env.IMGBED_API_KEY || "";

module.exports = {
  ROOT,
  PORT,
  DATA_DIR,
  UPLOAD_DIR,
  DB_PATH,
  mimeTypes,
  ALLOWED_TYPES,
  MAX_UPLOAD_SIZE,
  API_KEY,
};
