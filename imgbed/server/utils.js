const crypto = require("crypto");
const { ALLOWED_TYPES, MAX_UPLOAD_SIZE, API_KEY } = require("./config");

function send(res, status, data, headers = {}) {
  const body = typeof data === "string" ? data : JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type":
      typeof data === "string"
        ? "text/plain; charset=utf-8"
        : "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(body);
}

function checkAuth(req, res) {
  if (!API_KEY) return true; // 未设置密钥则跳过验证
  const token =
    (req.headers.authorization || "").replace(/^Bearer\s+/i, "") ||
    new URL(req.url, `http://${req.headers.host}`).searchParams.get("key");
  if (token === API_KEY) return true;
  send(res, 401, { error: "未授权，请提供正确的 API Key" });
  return false;
}

function makeId() {
  return crypto.randomBytes(8).toString("hex");
}

function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers["content-type"] || "";
    const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^\s;]+))/);
    if (!boundaryMatch) return reject(new Error("无效的 multipart 请求"));
    const boundary = boundaryMatch[1] || boundaryMatch[2];

    const chunks = [];
    let totalSize = 0;

    req.on("data", (chunk) => {
      totalSize += chunk.length;
      if (totalSize > MAX_UPLOAD_SIZE + 64 * 1024) {
        reject(new Error("文件过大"));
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

        const parts = [];
        let start = bufferIndexOf(buffer, boundaryBuf, 0);
        while (start !== -1) {
          const nextStart = bufferIndexOf(buffer, boundaryBuf, start + boundaryBuf.length);
          if (nextStart !== -1) {
            parts.push(buffer.slice(start + boundaryBuf.length, nextStart - 2));
          }
          start = nextStart;
        }

        for (const part of parts) {
          const headerEnd = bufferIndexOf(part, Buffer.from("\r\n\r\n"), 0);
          if (headerEnd === -1) continue;
          const headerStr = part.slice(0, headerEnd).toString("utf-8");
          const body = part.slice(headerEnd + 4);

          const nameMatch = headerStr.match(/name="([^"]+)"/);
          if (!nameMatch) continue;
          const fieldName = nameMatch[1];

          const filenameMatch = headerStr.match(/filename="([^"]+)"/);
          if (filenameMatch) {
            const filename = filenameMatch[1];
            const ext = require("path").extname(filename).toLowerCase();
            const mime = ALLOWED_TYPES[ext];
            if (mime && body.length <= MAX_UPLOAD_SIZE) {
              result.files[fieldName] = { filename, ext, mime, data: body };
            }
          } else {
            result.fields[fieldName] = body.toString("utf-8").trim();
          }
        }
        resolve(result);
      } catch {
        reject(new Error("解析 multipart 数据失败"));
      }
    });
    req.on("error", reject);
  });
}

function bufferIndexOf(buf, search, offset) {
  for (let i = offset; i <= buf.length - search.length; i++) {
    let found = true;
    for (let j = 0; j < search.length; j++) {
      if (buf[i + j] !== search[j]) { found = false; break; }
    }
    if (found) return i;
  }
  return -1;
}

module.exports = { send, checkAuth, makeId, parseMultipart };
