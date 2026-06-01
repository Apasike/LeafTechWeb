const crypto = require("crypto");
const { SESSION_TTL } = require("./config");
const { parseCookies, safeUser, send } = require("./utils");
const { readDb } = require("./db");

// In-memory session store
const sessions = new Map();

function createSession(userId) {
  const token = crypto.randomBytes(24).toString("hex");
  sessions.set(token, { userId, expiresAt: Date.now() + SESSION_TTL });
  return token;
}

function deleteSession(token) {
  if (token) sessions.delete(token);
}

function getSessionUser(req) {
  const token = parseCookies(req).leaf_session;
  const session = token ? sessions.get(token) : null;
  if (!session || session.expiresAt < Date.now()) {
    if (token) sessions.delete(token);
    return null;
  }
  const db = readDb();
  const user = db.users.find((item) => item.id === session.userId && item.active);
  return user ? safeUser(user) : null;
}

function requireUser(req, res, roles = []) {
  const user = getSessionUser(req);
  if (!user) {
    send(res, 401, { error: "请先登录" });
    return null;
  }
  if (roles.length && !roles.includes(user.role)) {
    send(res, 403, { error: "当前账号没有权限执行这个操作" });
    return null;
  }
  return user;
}

module.exports = {
  sessions,
  createSession,
  deleteSession,
  getSessionUser,
  requireUser,
};
