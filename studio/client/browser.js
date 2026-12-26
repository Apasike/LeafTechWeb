import { render } from "../../src/render.js";
import { serialize } from "../../src/format.js";

let db, base, map;
async function request(path, payload) {
  const res = await fetch(
    "/studio/" + path,
    payload
      ? {
          method: "POST",
          headers: {
            "X-Leaf-Studio": "1",
            "Content-Type":
              payload instanceof Blob ? "image/webp" : "application/json",
          },
          body: payload instanceof Blob ? payload : JSON.stringify(payload),
        }
      : { cache: "no-store" },
  );
  if (res.status === 403 || res.redirected)
    throw Error("请刷新并重新通过访问验证");
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("服务暂不可用，草稿仍在此浏览器中");
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "请求失败");
  return result;
}

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("leaftech-studio", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("drafts");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
// Check the draft version and write in the same transaction so a second tab cannot overwrite it.
function transact(callback) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("drafts", "readwrite");
    const store = tx.objectStore("drafts");
    const req = store.get("draft");
    let value;
    req.onsuccess = () => {
      try {
        value = callback(store, req.result);
      } catch (e) {
        reject(e);
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(value);
    tx.onabort = () => reject(tx.error || Error("草稿保存失败"));
  });
}
const assertCurrent = (draft, id) => {
  if ((draft?.id || base.id) !== id)
    throw Error("其他窗口已更新，请导出草稿后刷新");
};
async function images() {
  const req = db.transaction("drafts").objectStore("drafts").getAll();
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result.filter((x) => x.blob));
    req.onerror = () => reject(req.error);
  });
}
async function publish({ data, id }) {
  await transact((_, d) => assertCurrent(d, id));
  render(data, map, true);
  const text = JSON.stringify(data);
  const files = (await images()).filter(
    ({ name }) => !base.map[name] && text.includes(name),
  );
  if (files.reduce((sum, f) => sum + f.blob.size, 0) > 16 * 1024 * 1024)
    throw Error("请分批发布图片，每次不超过 16 MiB");
  const refs = {};
  for (const { name, blob } of files) {
    if (base.production) {
      const encoded = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result.split(",")[1]);
        r.onerror = () => reject(r.error);
        r.readAsDataURL(blob);
      });
      refs[name] = (
        await request("upload", { encoding: "base64", content: encoded })
      ).sha;
    } else await request("upload", blob);
  }
  const before = serialize(base.data),
    next = serialize(data),
    changes = {};
  for (const [key, v] of Object.entries(next))
    if (before[key] !== v) changes[key] = v;
  for (const key of Object.keys(before))
    if (!(key in next)) changes[key] = null;
  const result = await request(
    "publish",
    base.production
      ? { base: base.id, changes, images: refs }
      : { id: base.id, data, names: files.map((f) => f.name) },
  );
  await transact((store, d) => {
    if ((d?.id || base.id) === id) {
      store.delete("draft");
      for (const { name } of files) store.delete(name);
    }
  });
  return result;
}
export async function api(endpoint, input) {
  switch (endpoint) {
    case "state": {
      base = await request("state");
      db = await openDB();
      const d = await transact((_, d) => d);
      map = { ...base.map };
      for (const { name, blob } of await images())
        map[name] ??= URL.createObjectURL(blob);
      return {
        ...base,
        map,
        data: structuredClone(d?.data || base.data),
        id: d?.id || base.id,
        conflict: !!d && d.base !== base.id,
        saved: !!d,
      };
    }
    case "save": {
      const data = structuredClone(input.data);
      return transact((store, d) => {
        assertCurrent(d, input.id);
        if (d && d.base !== base.id)
          throw Error("草稿基于旧版本，请先导出核对");
        const id = crypto.randomUUID();
        store.put({ id, data, base: base.id }, "draft");
        return { id };
      });
    }
    case "discard":
      return transact((store, d) => {
        assertCurrent(d, input.id);
        store.delete("draft");
      });
    case "upload": {
      if (input.size > 4 * 1024 * 1024)
        throw Error("压缩后的图片不得超过 4 MiB");
      const hash = await crypto.subtle.digest(
        "SHA-256",
        await input.arrayBuffer(),
      );
      const name =
        "media/" +
        Array.from(new Uint8Array(hash).slice(0, 16), (x) =>
          x.toString(16).padStart(2, "0"),
        ).join("") +
        ".webp";
      if (!map[name])
        await transact((store) => {
          store.put({ name, blob: input }, name);
        });
      return { name, url: map[name] || URL.createObjectURL(input) };
    }
    case "preview":
      return { html: render(input.data, map, true)[input.page] };
    case "publish":
      return publish(input);
    default:
      throw Error("未知操作");
  }
}
