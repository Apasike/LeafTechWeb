const crypto = require("crypto");
const { ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_SIZE } = require("./config");

function now() {
  return new Date().toISOString();
}

function makeId(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.pbkdf2Sync(password, salt, 120000, 32, "sha256").toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || "").split(":");
  if (!salt || !hash) return false;
  const test = hashPassword(password, salt).split(":")[1];
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(test));
}

function slugify(input) {
  const text = String(input || "")
    .trim()
    .toLowerCase()
    .replace(/[^\w一-龥]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return text || `article-${Date.now()}`;
}

function send(res, status, data, headers = {}) {
  const body = typeof data === "string" ? data : JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type":
      typeof data === "string"
        ? "text/plain; charset=utf-8"
        : "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(body);
}

function parseCookies(req) {
  return Object.fromEntries(
    String(req.headers.cookie || "")
      .split(";")
      .map((part) => part.trim().split("="))
      .filter((pair) => pair.length === 2)
      .map(([key, value]) => [key, decodeURIComponent(value)])
  );
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        reject(new Error("请求体过大"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(new Error("JSON 格式不正确"));
      }
    });
  });
}

function safeUser(user) {
  const { passwordHash, ...safe } = user;
  return safe;
}

function publicArticle(article, db) {
  const author = db.users.find((user) => user.id === article.authorId);
  return {
    ...article,
    authorName: author ? author.displayName : "叶子科技",
    authorDepartment: author ? author.department : "社团",
  };
}

/**
 * 解析 multipart/form-data 请求体
 * 返回 { fields: {}, files: { fieldName: { filename, ext, data, mime } } }
 */
function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers["content-type"] || "";
    const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^\s;]+))/);
    if (!boundaryMatch) {
      return reject(new Error("无效的 multipart 请求"));
    }
    const boundary = boundaryMatch[1] || boundaryMatch[2];

    const chunks = [];
    let totalSize = 0;

    req.on("data", (chunk) => {
      totalSize += chunk.length;
      if (totalSize > MAX_UPLOAD_SIZE + 1024 * 64) {
        reject(new Error("请求体过大"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      try {
        const buffer = Buffer.concat(chunks);
        const boundaryBuf = Buffer.from(`--${boundary}`);
        const result = { fields: {}, files: {} };

        // 查找所有 boundary 位置
        const parts = [];
        let start = bufferIndexOf(buffer, boundaryBuf, 0);
        if (start === -1) {
          return reject(new Error("未找到 multipart boundary"));
        }

        while (start !== -1) {
          const nextStart = bufferIndexOf(buffer, boundaryBuf, start + boundaryBuf.length);
          if (nextStart !== -1) {
            parts.push(buffer.slice(start + boundaryBuf.length, nextStart - 2)); // -2 for \r\n before boundary
          }
          start = nextStart;
        }

        for (const part of parts) {
          // 分割 header 和 body（用 \r\n\r\n 分隔）
          const headerEnd = bufferIndexOf(part, Buffer.from("\r\n\r\n"), 0);
          if (headerEnd === -1) continue;

          const headerStr = part.slice(0, headerEnd).toString("utf-8");
          const body = part.slice(headerEnd + 4);

          // 解析 Content-Disposition
          const nameMatch = headerStr.match(/name="([^"]+)"/);
          if (!nameMatch) continue;
          const fieldName = nameMatch[1];

          const filenameMatch = headerStr.match(/filename="([^"]+)"/);
          if (filenameMatch) {
            // 这是一个文件字段
            const filename = filenameMatch[1];
            const ext = require("path").extname(filename).toLowerCase();
            const mime = ALLOWED_UPLOAD_TYPES[ext];

            if (mime && body.length <= MAX_UPLOAD_SIZE) {
              result.files[fieldName] = {
                filename,
                ext,
                mime,
                data: body,
              };
            }
          } else {
            // 普通文本字段
            result.fields[fieldName] = body.toString("utf-8").trim();
          }
        }

        resolve(result);
      } catch (error) {
        reject(new Error("解析 multipart 数据失败"));
      }
    });

    req.on("error", reject);
  });
}

// Buffer 中查找子 Buffer 的位置
function bufferIndexOf(buf, search, offset) {
  for (let i = offset; i <= buf.length - search.length; i++) {
    let found = true;
    for (let j = 0; j < search.length; j++) {
      if (buf[i + j] !== search[j]) {
        found = false;
        break;
      }
    }
    if (found) return i;
  }
  return -1;
}

function articlePayload(payload, oldArticle, user) {
  const title = String(payload.title || oldArticle?.title || "").trim();
  if (!title) throw new Error("文章标题不能为空");
  const status = payload.status === "published" ? "published" : "draft";
  const tags = Array.isArray(payload.tags)
    ? payload.tags.map((tag) => String(tag).trim()).filter(Boolean)
    : String(payload.tags || "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean);
  const updatedAt = now();
  return {
    id: oldArticle?.id || makeId("article"),
    title,
    slug: slugify(payload.slug || oldArticle?.slug || title),
    excerpt: String(payload.excerpt || "").trim(),
    content: String(payload.content || "").trim(),
    cover: String(payload.cover || "img/headerBack.jpg").trim(),
    tags,
    status,
    authorId: oldArticle?.authorId || user.id,
    createdAt: oldArticle?.createdAt || updatedAt,
    updatedAt,
    publishedAt:
      status === "published" ? oldArticle?.publishedAt || updatedAt : null,
  };
}

module.exports = {
  now,
  makeId,
  hashPassword,
  verifyPassword,
  slugify,
  send,
  parseCookies,
  readBody,
  parseMultipart,
  safeUser,
  publicArticle,
  articlePayload,
};
