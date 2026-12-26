import { EditorView, basicSetup } from "codemirror";
import { markdown } from "@codemirror/lang-markdown";

const $ = (s) => document.querySelector(s);
const frame = $("iframe"),
  panel = $("#panel"),
  form = $("#form"),
  dialog = $("dialog");
const labels = {
  home: "官网首页",
  posts: "文章管理",
  works: "作品管理",
  media: "媒体资源",
};
const fieldNames = {
  title: "标题",
  slug: "短网址",
  date: "日期",
  author: "署名",
  excerpt: "摘要",
  description: "作品简介",
  link: "作品链接",
  tags: "标签，用逗号分隔",
};
function node(parent, tag, text = "", cls = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  parent.append(el);
  return el;
}
function button(parent, text, fn, cls) {
  const el = node(parent, "button", text, cls);
  el.onclick = fn;
  return el;
}
const status = (text) => ($("#status").textContent = text);
function error(e) {
  $("#alert").textContent = e.message + " ×";
  $("#alert").hidden = false;
}
$("#alert").onclick = () => ($("#alert").hidden = true);
window.onunhandledrejection = (e) => error(e.reason);
async function api(endpoint, data) {
  const upload = data instanceof Blob;
  const res = await fetch(
    "/studio/" + endpoint,
    data
      ? {
          method: "POST",
          headers: {
            "X-Leaf-Studio": "1",
            "Content-Type": upload ? "image/webp" : "application/json",
          },
          body: upload ? data : JSON.stringify(data),
        }
      : {},
  );
  if (res.status === 403) throw Error("请重新通过访问验证");
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "请求失败");
  return result;
}
let state,
  data,
  id,
  map,
  tab = "home",
  selected = 0,
  editor,
  choose,
  preview = false,
  revision = 0,
  saved = 0,
  drawId = 0;
let queue = Promise.resolve(),
  timer,
  drawTimer,
  history = [],
  lastEdit = "";
function remember(key) {
  if (lastEdit === key && key) return;
  history.push({ data: structuredClone(data), tab, selected });
  if (history.length > 20) history.shift();
  lastEdit = key;
  $("#undo").disabled = false;
}
function changed(redraw = true) {
  revision++;
  status("待保存");
  clearTimeout(timer);
  timer = setTimeout(() => flush().catch(error), 650);
  if (redraw) {
    clearTimeout(drawTimer);
    drawTimer = setTimeout(draw, 300);
  }
}
function flush() {
  clearTimeout(timer);
  queue = queue
    .catch(() => {})
    .then(async () => {
      if (saved === revision) return;
      const version = revision;
      const res = await api("save", { id, data });
      id = res.id;
      saved = version;
      if (saved === revision) status("草稿已保存");
    });
  return queue;
}
window.addEventListener("beforeunload", (e) => {
  if (saved !== revision) {
    e.preventDefault();
    e.returnValue = true;
  }
});
function field(
  container,
  title,
  initial,
  update,
  multi = false,
  type = "text",
) {
  const wrapper = node(container, "label", title);
  const input = node(wrapper, multi ? "textarea" : "input");
  if (!multi) input.type = type;
  input.value = initial || "";
  input.oninput = () => {
    remember(input);
    update(input.value);
  };
  input.onblur = () => (lastEdit = "");
  return input;
}
function inline(el) {
  const [group, key] = (el.dataset.edit || el.dataset.image).split(".");
  const obj = data[group];
  panel.replaceChildren();
  node(panel, "h2", el.dataset.image ? "替换图片" : "修改文案");
  node(panel, "p", group + "." + key);
  if (el.dataset.image) {
    node(panel, "img").src = el.src;
    button(
      panel,
      "从媒体库选择",
      () =>
        picker((name) => {
          remember();
          obj[key] = name;
          changed();
          homePanel();
        }),
      "primary",
    );
  } else {
    const input = field(
      panel,
      "显示文字",
      obj[key],
      (v) => {
        obj[key] = v;
        for (const item of frame.contentDocument.querySelectorAll(
          "[data-edit]",
        ))
          if (item.dataset.edit === el.dataset.edit) item.textContent = v;
        changed(false);
      },
      true,
    );
    if (el.dataset.link) {
      const [, linkKey] = el.dataset.link.split(".");
      field(panel, "跳转链接", obj[linkKey], (v) => {
        obj[linkKey] = v;
        changed(false);
      });
    }
    input.focus();
  }
  button(panel, "完成", () => {
    homePanel();
    draw();
  });
}
function homePanel() {
  panel.replaceChildren();
  node(panel, "h2", "首页编辑");
  node(
    panel,
    "p",
    "点击右侧文字或图片即可修改。两个首屏按钮还可以更换跳转链接。",
  );
  node(
    panel,
    "p",
    "文章和作品会自动排版。所有修改先存入私有草稿，确认预览后再发布。",
  );
  node(
    panel,
    "small",
    state.production
      ? "发布会提交至 GitHub main 分支"
      : "本地模式 · 只更新本机文件",
  );
}
function bindFrame() {
  const doc = frame.contentDocument;
  if (!doc?.body) return;
  doc.addEventListener("click", (e) => {
    e.preventDefault();
    if (!preview && tab === "home") {
      const el = e.target.closest("[data-edit],[data-image]");
      if (el) return inline(el);
    }
    const href = e.target.closest("a")?.getAttribute("href");
    if (href?.startsWith("#"))
      doc.getElementById(href.slice(1))?.scrollIntoView();
    if (href?.startsWith("/articles/")) {
      const i = data.posts.findIndex(
        (p) => p.slug === decodeURIComponent(href.split("/")[2]),
      );
      if (i >= 0) {
        selected = i;
        tab = "posts";
        refresh();
      }
    } else if (href?.startsWith("/#") || href === "/") {
      tab = "home";
      refresh();
    }
  });
  if (!preview && tab === "home")
    node(
      doc.head,
      "style",
      "[data-edit]:hover,[data-image]:hover{cursor:pointer;outline:2px dashed #228357;outline-offset:3px;background:#b2f2bc42}",
    );
}
async function draw(reset = false) {
  const n = ++drawId;
  if (tab === "media") return;
  const post = tab === "posts" && data.posts[selected];
  const page = post ? "articles/" + post.slug + "/index.html" : "index.html";
  try {
    const { html } = await api("preview", { page, data });
    if (n !== drawId) return;
    const y = reset ? 0 : frame.contentWindow?.scrollY || 0;
    frame.onload = () => {
      bindFrame();
      if (tab === "works" && data.works[selected]) {
        const titles = [
          ...frame.contentDocument.querySelectorAll(".work-card h3"),
        ];
        const target = titles.find(
          (t) => t.textContent === data.works[selected].title,
        );
        target?.scrollIntoView({ block: "center" });
      } else frame.contentWindow.scrollTo(0, y);
    };
    frame.srcdoc = html;
    $("#alert").hidden = true;
  } catch (e) {
    if (n === drawId) error(e);
  }
}
function collection() {
  const posts = tab === "posts";
  const list = data[tab],
    item = list[selected];
  node(panel, "h2", labels[tab]);
  button(
    panel,
    posts ? "＋ 新建文章" : "＋ 新建作品",
    () => {
      remember();
      const common = {
        title: posts ? "新文章" : "新作品",
        slug: (posts ? "post-" : "work-") + Date.now(),
        date: new Date().toISOString().slice(0, 10),
        cover: "",
      };
      list.unshift(
        posts
          ? {
              ...common,
              author: data.site.name,
              tags: [],
              excerpt: "",
              body: "",
            }
          : { ...common, department: "code", description: "", link: "" },
      );
      selected = 0;
      changed(false);
      refresh();
    },
    "primary",
  );
  list.forEach((p, i) =>
    button(
      panel,
      p.title,
      () => {
        selected = i;
        refresh();
      },
      selected === i ? "active" : "",
    ),
  );
  if (!item) {
    node(panel, "p", "暂无内容，点击上方按钮新建。");
    form.hidden = true;
    return;
  }
  form.hidden = false;
  for (const k of posts
    ? ["title", "slug", "date", "author", "excerpt", "tags"]
    : ["title", "slug", "date", "description", "link"]) {
    field(
      form,
      fieldNames[k],
      k === "tags" ? item.tags.join(", ") : item[k],
      (v) => {
        item[k] =
          k === "tags"
            ? v
                .split(/[,，]/)
                .map((t) => t.trim())
                .filter(Boolean)
            : v;
        if (k === "title")
          panel.querySelectorAll("button")[selected + 1].textContent = v;
        changed();
      },
      ["excerpt", "description"].includes(k),
      k === "date" ? "date" : "text",
    );
  }
  if (!posts) {
    const select = node(node(form, "label", "所属部门"), "select");
    for (const k of ["code", "art", "video"])
      node(select, "option", data.departments[k + "Name"]).value = k;
    select.value = item.department;
    select.onchange = () => {
      remember();
      item.department = select.value;
      changed();
    };
  }
  button(form, item.cover ? "更换封面" : "选择封面", () =>
    picker((name) => {
      remember();
      item.cover = name;
      changed();
      refresh();
    }),
  );
  if (item.cover)
    button(form, "重置封面", () => {
      remember();
      item.cover = "";
      changed();
      refresh();
    });
  if (posts) {
    button(form, "插入图片", () =>
      picker((name) => {
        editor.dispatch(
          editor.state.replaceSelection("![图片描述](" + name + ")"),
        );
        editor.focus();
      }),
    );
    node(form, "h3", "正文 · Markdown");
    editor = new EditorView({
      doc: item.body,
      parent: form,
      extensions: [
        basicSetup,
        markdown(),
        EditorView.lineWrapping,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            remember(editor);
            item.body = update.state.doc.toString();
            changed();
          }
        }),
      ],
    });
  }
  button(
    panel,
    posts ? "删除文章" : "删除作品",
    () => {
      if (
        !confirm("从草稿中移除「" + item.title + "」？发布后才会在官网生效。")
      )
        return;
      remember();
      list.splice(selected, 1);
      selected = 0;
      changed(false);
      refresh();
    },
    "danger",
  );
}
function picker(fn) {
  choose = fn;
  gallery($("#chooser"));
  dialog.showModal();
}
function gallery(container) {
  container.replaceChildren();
  button(container, "上传图片", () => $("#upload").click(), "primary");
  node(
    container,
    "p",
    "支持 JPG、PNG 和 WebP。只有被内容引用的新增图片会随发布进入仓库。",
  );
  const grid = node(container, "div", "", "grid");
  for (const [name, url] of Object.entries(map).reverse()) {
    if (!/^(media|img)\//.test(name) || name.endsWith(".ico")) continue;
    const tile = button(grid, "", async () => {
      if (dialog.open) {
        dialog.close();
        choose(name);
      } else {
        await navigator.clipboard.writeText("![图片描述](" + name + ")");
        status("图片语法已复制");
      }
    });
    node(tile, "img").src = url;
    tile.append(name.split("/").pop());
  }
}
$("#close").onclick = () => dialog.close();
$("#upload").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) throw Error("原图不能超过 20 MiB");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((ok) => canvas.toBlob(ok, "image/webp", 0.88));
  if (blob?.type !== "image/webp") throw Error("浏览器不支持 WebP 编码");
  const { name, url } = await api("upload", blob);
  map[name] = url;
  if (dialog.open) {
    dialog.close();
    choose(name);
  } else gallery($("#library"));
};
function refresh() {
  clearTimeout(drawTimer);
  lastEdit = "";
  editor?.destroy();
  editor = null;
  panel.replaceChildren();
  form.replaceChildren();
  form.hidden = true;
  $("#undo").disabled = !history.length;
  $("#mode").textContent = labels[tab];
  $("#tip").textContent = preview
    ? "静态预览"
    : tab === "home"
      ? "点击文字或图片进行编辑"
      : "";
  $("#preview").textContent = preview ? "返回编辑" : "预览";
  $("#preview").hidden = $("#mobile").hidden = tab === "media";
  document.body.classList.toggle("preview", preview);
  for (const btn of document.querySelectorAll("[data-tab]"))
    btn.classList.toggle("active", btn.dataset.tab === tab);
  $("#canvas").hidden = tab === "media";
  $("#library").hidden = tab !== "media";
  if (tab === "home") homePanel();
  else if (tab === "media") {
    node(panel, "h2", "媒体资源");
    node(panel, "p", "点击图片复制 Markdown 引用。");
    gallery($("#library"));
  } else collection();
  draw(true);
}
async function init() {
  state = await api("state");
  ({ data, id, map } = state);
  $("#publish").textContent = state.production ? "发布" : "本地发布";
  status(state.saved ? "已恢复草稿" : "已同步");
  refresh();
  if (state.conflict) {
    error(Error("草稿基于旧版本，请先导出草稿，放弃更改后再核对。"));
    $("#publish").disabled = true;
  }
  for (const btn of document.querySelectorAll("[data-tab]"))
    btn.onclick = () => {
      tab = btn.dataset.tab;
      selected = 0;
      preview = false;
      refresh();
    };
  $("#undo").onclick = () => {
    if (!history.length) return;
    ({ data, tab, selected } = history.pop());
    changed(false);
    refresh();
  };
  $("#mobile").onclick = (e) => {
    e.target.textContent = frame.classList.toggle("narrow")
      ? "桌面宽度"
      : "手机宽度";
  };
  $("#preview").onclick = () => {
    preview = !preview;
    refresh();
  };
  $("#export").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    a.download = "leaftech-draft.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  $("#discard").onclick = async () => {
    if (!confirm("放弃所有未发布修改，恢复到已发布版本？")) return;
    clearTimeout(timer);
    await queue.catch(() => {});
    await api("discard", { id });
    saved = revision;
    location.reload();
  };
  $("#publish").onclick = async () => {
    if (
      !confirm(
        state.production
          ? "将整份草稿提交到公开的 main 分支并触发部署？"
          : "更新本机 content 和 dist？不会推送到 GitHub。",
      )
    )
      return;
    document.body.inert = true;
    try {
      await flush();
      status("正在发布…");
      const result = await api("publish", { id, data });
      if (!state.production || !result.changed) return location.reload();
      status("提交 " + result.commit.slice(0, 7) + " 成功，部署完成后请刷新");
      document.querySelector("main").inert = true;
      for (const btn of document.querySelectorAll("header button"))
        btn.disabled = true;
    } catch (e) {
      status("发布未完成");
      error(e);
    } finally {
      document.body.inert = false;
    }
  };
}
init();
