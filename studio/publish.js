// Build one commit on top of the exact version that was previewed. A concurrent
// push makes the ref update fail instead of overwriting somebody else's work.
export async function commitContent(
  { base, changes, images, repo, token },
  request = fetch,
) {
  const api = async (path, method = "GET", body) => {
    const res = await request(
      "https://api.github.com/repos/" + repo + "/git/" + path,
      {
        method,
        headers: {
          "User-Agent": "LeafTech-Studio",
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
  const tree = [];
  const entry = (key, fields) =>
    tree.push({
      path: "content/" + key,
      type: "blob",
      mode: "100644",
      ...fields,
    });
  for (const [key, content] of Object.entries(changes)) {
    if (
      !/^(?:(?:site|home|departments)\.yaml|posts\/[a-z0-9一-龥_-]{1,96}\.md|works\/[a-z0-9一-龥_-]{1,96}\.yaml)$/.test(
        key,
      )
    )
      throw Error("内容路径无效");
    if (content === null && key.includes("/")) entry(key, { sha: null });
    else if (typeof content === "string") entry(key, { content });
    else throw Error("变更格式错误");
  }
  for (const [key, sha] of Object.entries(images)) {
    if (!/^media\/[a-f0-9]{32}\.webp$/.test(key) || !/^[a-f0-9]{40}$/.test(sha))
      throw Error("图片引用无效");
    entry(key, { sha });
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
