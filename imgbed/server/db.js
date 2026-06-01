const fs = require("fs");
const { DB_PATH, DATA_DIR } = require("./config");

let db = null;

function readDb() {
  if (db) return db;
  try {
    db = JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
  } catch {
    db = { images: [], totalSize: 0 };
    writeDb(db);
  }
  return db;
}

function writeDb(data) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), "utf-8");
  db = data;
}

function resetCache() {
  db = null;
}

module.exports = { readDb, writeDb, resetCache };
