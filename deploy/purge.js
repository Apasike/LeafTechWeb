import fs from "node:fs";
const { CF_TOKEN, CF_ZONE, SITE_ORIGIN } = process.env;
const urls = JSON.parse(fs.readFileSync("purge.json", "utf8")).map(
  (p) => new URL(p, SITE_ORIGIN).href,
);
while (urls.length) {
  const res = await fetch(
    "https://api.cloudflare.com/client/v4/zones/" + CF_ZONE + "/purge_cache",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + CF_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ files: urls.splice(0, 30) }),
    },
  );
  if (!res.ok || !(await res.json()).success)
    throw Error("Cache purge failed: " + res.status);
}
