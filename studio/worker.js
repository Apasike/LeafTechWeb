import { createRemoteJWKSet, jwtVerify } from "jose";
import { commitContent } from "./publish.js";
import snapshot from "../.build/snapshot.json" with { type: "json" };

let jwks, issuer;
const repo = "Apasike/LeafTechWeb";
async function authorized(request, env) {
  if (
    !env.CF_AUD ||
    !/^https:\/\/[\w-]+\.cloudflareaccess\.com$/.test(env.CF_ISSUER)
  )
    return false;
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return false;
  if (issuer !== env.CF_ISSUER) {
    issuer = env.CF_ISSUER;
    jwks = createRemoteJWKSet(new URL(issuer + "/cdn-cgi/access/certs"));
  }
  try {
    await jwtVerify(token, jwks, {
      issuer,
      audience: env.CF_AUD,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "sub"],
    });
    return true;
  } catch {
    return false;
  }
}
const fail = (error, status = 400) => Response.json({ error }, { status });
async function route(request, env) {
  if (!(await authorized(request, env)))
    return fail("请先配置并通过 Cloudflare Access 验证", 403);
  const url = new URL(request.url);
  const path = url.pathname;
  const canPublish = Boolean(
    env.GH_TOKEN && snapshot.id && snapshot.branch === "main",
  );
  if (request.method === "GET") {
    if (path === "/" || path === "/studio")
      return new Response(null, {
        status: 302,
        headers: { Location: "/studio/" },
      });
    if (path === "/studio/state")
      return Response.json({ ...snapshot, production: true, canPublish });
    if (path === "/studio/") url.pathname = "/studio/index.html";
    return env.ASSETS.fetch(new Request(url, request));
  }
  if (
    !canPublish ||
    request.method !== "POST" ||
    request.headers.get("Origin") !== url.origin ||
    request.headers.get("X-Leaf-Studio") !== "1" ||
    request.headers.get("content-type") !== "application/json"
  )
    return fail("没有发布权限", 403);
  const size = Number(request.headers.get("content-length"));
  if (!(
    size > 0 && size <= (path === "/studio/upload" ? 5800000 : 3 * 1024 * 1024)
  ))
    return fail("请求过大或缺少长度", 413);
  if (path === "/studio/upload") {
    // The browser prepares a WebP Git blob. Stream it to the fixed GitHub repository.
    const response = await fetch(
      "https://api.github.com/repos/" + repo + "/git/blobs",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.GH_TOKEN,
          "User-Agent": "LeafTech-Studio",
          "Content-Type": "application/json",
        },
        body: request.body,
      },
    );
    if (!response.ok)
      return fail("GitHub 图片上传失败 " + response.status, 502);
    return Response.json({ sha: (await response.json()).sha });
  }
  if (path !== "/studio/publish") return fail("未知操作", 404);
  const { base, changes, images } = await request.json();
  if (base !== snapshot.id)
    return fail("站点版本已改变，请先导出草稿核对", 409);
  const commit = await commitContent({
    base,
    changes,
    images,
    repo,
    token: env.GH_TOKEN,
  });
  return Response.json({ commit, changed: commit !== base });
}
export default {
  async fetch(request, env) {
    let response;
    try {
      response = await route(request, env);
    } catch (e) {
      response = fail(
        e.message.startsWith("GitHub") || e.message.startsWith("main ")
          ? e.message
          : "发布失败，请检查变更和 GitHub 权限。",
      );
    }
    const result = new Response(response.body, response);
    result.headers.set("Cache-Control", "private, no-store");
    result.headers.set("X-Content-Type-Options", "nosniff");
    result.headers.set("Referrer-Policy", "no-referrer");
    result.headers.set(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'none'",
    );
    return result;
  },
};
