import { serialize } from "../src/content.js";

// Build one commit on top of the exact version that was previewed. A concurrent
// push makes the ref update fail instead of overwriting somebody else's work.
export async function commitContent(
  { base, old, data, uploads, repo, token },
  request = fetch,
) {
  const api = async (path, method = "GET", body) => {
    const res = await request(
      "https://api.github.com/repos/" + repo + "/git/" + path,
      {
        method,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          Accept: "application/vnd.github+json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!res.ok)
      throw Error(
        "GitHub " + res.status + "，请检查写权限或分支是否已更新。草稿已保留。",
      );
    return res.json();
  };
  const head = await api("ref/heads/main");
  if (head.object.sha !== base)
    throw Error("main 已更新，请等部署完成再刷新。草稿已保留。");
  const parent = await api("commits/" + base);
  const prev = serialize(old),
    next = serialize(data);
  const tree = [];
  const entry = (key, fields) =>
    tree.push({
      path: "content/" + key,
      type: "blob",
      mode: "100644",
      ...fields,
    });
  for (const [key, content] of Object.entries(next))
    if (prev[key] !== content) entry(key, { content });
  for (const key of Object.keys(prev))
    if (!(key in next)) entry(key, { sha: null });
  for (const [key, bytes] of Object.entries(uploads)) {
    const blob = await api("blobs", "POST", {
      encoding: "base64",
      content: bytes.toString("base64"),
    });
    entry(key, { sha: blob.sha });
  }
  if (!tree.length) return base;
  const result = await api("trees", "POST", {
    base_tree: parent.tree.sha,
    tree,
  });
  const commit = await api("commits", "POST", {
    message: "更新官网内容 · LeafTech Studio",
    tree: result.sha,
    parents: [base],
  });
  await api("refs/heads/main", "PATCH", { sha: commit.sha, force: false });
  return commit.sha;
}
