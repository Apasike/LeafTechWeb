const state = {
  user: null,
  settings: {},
  articles: [],
  users: [],
  works: [],
  applications: [],
  selectedArticleId: null,
  selectedUserId: null,
  selectedWorkId: null,
  selectedAppId: null,
  appFilter: "all",
  easyMDE: null,
};

const $ = (selector) => document.querySelector(selector);

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function setMessage(selector, message, isError = false) {
  const node = $(selector);
  if (!node) return;
  node.textContent = message || "";
  node.style.color = isError ? "#b94b4b" : "#3b7f37";
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "请求失败");
  return data;
}

async function uploadFile(file, onProgress) {
  // 超过 2MB 自动压缩
  if (file.size > 2 * 1024 * 1024 && file.type.startsWith("image/") && file.type !== "image/gif") {
    try {
      const compressed = await compressImage(file);
      if (compressed.size < file.size) {
        const sizeBefore = formatSize(file.size);
        const sizeAfter = formatSize(compressed.size);
        console.log(`图片已压缩: ${sizeBefore} → ${sizeAfter}`);
        file = compressed;
      }
    } catch {
      // 压缩失败则上传原图
    }
  }

  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/upload");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) resolve(data.url);
        else reject(new Error(data.error || "上传失败"));
      } catch {
        reject(new Error("上传失败"));
      }
    };
    xhr.onerror = () => reject(new Error("网络错误"));
    xhr.send(formData);
  });
}

/** 客户端压缩图片：超过 1920px 宽度时等比缩放，JPEG 质量 0.8 */
function compressImage(file, maxWidth = 1920, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let w = img.width;
      let h = img.height;
      if (w <= maxWidth) {
        // 不需要缩放，直接转 blob
        canvasToBlob(file, img, w, h, quality, resolve, reject);
        return;
      }
      h = Math.round(h * (maxWidth / w));
      w = maxWidth;
      canvasToBlob(file, img, w, h, quality, resolve, reject);
    };
    img.onerror = () => reject(new Error("图片加载失败"));
    img.src = URL.createObjectURL(file);
  });
}

function canvasToBlob(originalFile, img, w, h, quality, resolve, reject) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);
  canvas.toBlob(
    (blob) => {
      if (!blob) return reject(new Error("压缩失败"));
      const ext = originalFile.name.split(".").pop().toLowerCase();
      const mime = ext === "png" ? "image/png" : "image/jpeg";
      resolve(new File([blob], originalFile.name, { type: mime }));
    },
    originalFile.type === "image/png" ? "image/png" : "image/jpeg",
    quality
  );
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

/** 上传图片并在 EasyMDE 光标位置插入 Markdown */
async function uploadAndInsertImage(file) {
  if (!state.easyMDE) return;
  const cm = state.easyMDE.codemirror;
  const pos = cm.getCursor();
  const placeholder = `![上传中...]()`;
  cm.replaceRange(placeholder, pos);

  try {
    const url = await uploadFile(file, (pct) => {
      setMessage("#articleMessage", `正在上传图片... ${pct}%`);
    });
    // 替换占位符为实际图片
    const content = cm.getValue();
    cm.setValue(content.replace(placeholder, `![${file.name}](${url})`));
    setMessage("#articleMessage", "图片已上传并插入。");
  } catch (error) {
    // 上传失败则移除占位符
    const content = cm.getValue();
    cm.setValue(content.replace(placeholder, ""));
    setMessage("#articleMessage", error.message, true);
  }
}

/** 为 EasyMDE 编辑器绑定拖拽和粘贴上传 */
function setupEditorDragPaste() {
  if (!state.easyMDE) return;
  const wrapper = state.easyMDE.codemirror.getWrapperElement();

  // 拖拽上传
  wrapper.addEventListener("dragover", (e) => {
    e.preventDefault();
    e.stopPropagation();
    wrapper.classList.add("editor-drag-over");
  });
  wrapper.addEventListener("dragleave", (e) => {
    e.preventDefault();
    wrapper.classList.remove("editor-drag-over");
  });
  wrapper.addEventListener("drop", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    wrapper.classList.remove("editor-drag-over");
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
    for (const file of files) {
      await uploadAndInsertImage(file);
    }
  });

  // 粘贴上传
  wrapper.addEventListener("paste", async (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageItems = items.filter((item) => item.type.startsWith("image/"));
    if (imageItems.length === 0) return;
    e.preventDefault();
    for (const item of imageItems) {
      const file = item.getAsFile();
      if (file) await uploadAndInsertImage(file);
    }
  });
}

function showDashboard(show) {
  $("#loginView").classList.toggle("hidden", show);
  $("#dashboardView").classList.toggle("hidden", !show);
}

function roleName(role) {
  return role === "admin" ? "管理员" : "编辑";
}

const ALL_TABS = ["overview", "articles", "images", "works", "applications", "settings", "data", "users"];

function switchTab(tab) {
  document.querySelectorAll(".admin-tabs button").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === tab);
  });
  ALL_TABS.forEach((name) => {
    const panel = $(`#${name}Panel`);
    if (panel) panel.classList.toggle("hidden", name !== tab);
  });
  if (tab === "articles" && state.easyMDE) {
    setTimeout(() => state.easyMDE.codemirror.refresh(), 100);
  }
  if (tab === "images") loadGallery();
  if (tab === "data") loadDbInfo();
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function refreshOverview() {
  $("#articleCount").textContent = state.articles.length;
  $("#publishedCount").textContent = state.articles.filter(a => a.status === "published").length;
  $("#draftCount").textContent = state.articles.filter(a => a.status !== "published").length;
  const workCountEl = $("#workCount");
  if (workCountEl) workCountEl.textContent = state.works.length;
  const appCountEl = $("#applicationCount");
  if (appCountEl) appCountEl.textContent = state.applications.length;
  const pendingEl = $("#pendingAppCount");
  if (pendingEl) pendingEl.textContent = state.applications.filter(a => a.status === "pending").length;
}

// ==================== 文章管理 ====================

function renderArticleList() {
  const list = $("#articleList");
  if (!state.articles.length) {
    list.innerHTML = '<p class="form-message">还没有文章，先新建一篇。</p>';
    return;
  }
  list.innerHTML = state.articles
    .map((article) => `
      <button class="list-item ${article.id === state.selectedArticleId ? "active" : ""}" data-article-id="${article.id}">
        <strong>${escapeHtml(article.title)}</strong>
        <p>${article.status === "published" ? "已发布" : "草稿"} · ${escapeHtml(article.slug)}</p>
      </button>
    `)
    .join("");
  list.querySelectorAll("[data-article-id]").forEach((button) => {
    button.addEventListener("click", () => selectArticle(button.dataset.articleId));
  });
}

function fillArticleForm(article = {}) {
  const form = $("#articleForm");
  form.elements.id.value = article.id || "";
  form.elements.title.value = article.title || "";
  form.elements.slug.value = article.slug || "";
  form.elements.excerpt.value = article.excerpt || "";
  form.elements.cover.value = article.cover || "img/headerBack.jpg";
  form.elements.tags.value = (article.tags || []).join(", ");
  if (state.easyMDE) state.easyMDE.value(article.content || "");
  form.elements.status.value = article.status || "draft";
  $("#deleteArticleButton").disabled = !article.id || state.user.role !== "admin";
}

function selectArticle(id) {
  state.selectedArticleId = id;
  fillArticleForm(state.articles.find(a => a.id === id));
  renderArticleList();
}

function newArticle() {
  state.selectedArticleId = null;
  fillArticleForm();
  renderArticleList();
  setMessage("#articleMessage", "");
}

// ==================== 作品管理 ====================

function renderWorkList() {
  const list = $("#workList");
  if (!list) return;
  if (!state.works.length) {
    list.innerHTML = '<p class="form-message">还没有作品，先新建一个。</p>';
    return;
  }
  list.innerHTML = state.works
    .map((work) => `
      <button class="list-item ${work.id === state.selectedWorkId ? "active" : ""}" data-work-id="${work.id}">
        <strong>${escapeHtml(work.title)}</strong>
        <p>${work.status === "published" ? "已发布" : "草稿"} · ${escapeHtml(work.department || "未分类")}</p>
      </button>
    `)
    .join("");
  list.querySelectorAll("[data-work-id]").forEach((button) => {
    button.addEventListener("click", () => selectWork(button.dataset.workId));
  });
}

function fillWorkForm(work = {}) {
  const form = $("#workForm");
  form.elements.id.value = work.id || "";
  form.elements.title.value = work.title || "";
  form.elements.description.value = work.description || "";
  form.elements.cover.value = work.cover || "";
  form.elements.department.value = work.department || "编程部";
  form.elements.link.value = work.link || "";
  form.elements.status.value = work.status || "draft";
  const deleteBtn = $("#deleteWorkButton");
  if (deleteBtn) deleteBtn.disabled = !work.id || state.user.role !== "admin";
}

function selectWork(id) {
  state.selectedWorkId = id;
  fillWorkForm(state.works.find(w => w.id === id));
  renderWorkList();
}

function newWork() {
  state.selectedWorkId = null;
  fillWorkForm();
  renderWorkList();
  setMessage("#workMessage", "");
}

// ==================== 报名管理 ====================

function renderApplications() {
  const list = $("#applicationList");
  if (!list) return;

  const filtered = state.appFilter === "all"
    ? state.applications
    : state.applications.filter(a => a.status === state.appFilter);

  // 更新统计
  const totalBadge = $("#appTotalBadge");
  const pendingBadge = $("#appPendingBadge");
  if (totalBadge) totalBadge.textContent = state.applications.length + " 条";
  if (pendingBadge) pendingBadge.textContent = state.applications.filter(a => a.status === "pending").length + " 待处理";

  if (!filtered.length) {
    list.innerHTML = '<p class="form-message">暂无报名记录。</p>';
    return;
  }

  list.innerHTML = filtered.map((app) => {
    const statusLabel = { pending: "待处理", approved: "已通过", rejected: "已拒绝" }[app.status] || app.status;
    return `
      <div class="app-card ${app.status}" data-app-id="${app.id}">
        <div class="app-card-header">
          <strong>${escapeHtml(app.name)}</strong>
          <span class="status-tag ${app.status}">${statusLabel}</span>
        </div>
        <p>${escapeHtml(app.className)} · ${escapeHtml(app.department || "未选择")} · ${escapeHtml(app.createdAt ? new Date(app.createdAt).toLocaleDateString("zh-CN") : "")}</p>
      </div>
    `;
  }).join("");

  list.querySelectorAll("[data-app-id]").forEach((card) => {
    card.addEventListener("click", () => showApplicationDetail(card.dataset.appId));
  });
}

function showApplicationDetail(id) {
  const app = state.applications.find(a => a.id === id);
  if (!app) return;
  state.selectedAppId = id;

  $("#applicationList").classList.add("hidden");
  const detail = $("#applicationDetail");
  detail.classList.remove("hidden");

  const statusLabel = { pending: "待处理", approved: "已通过", rejected: "已拒绝" }[app.status] || app.status;
  const content = $("#applicationDetailContent");
  content.innerHTML = `
    <div class="app-detail-card">
      <div class="app-detail-header">
        <h3>${escapeHtml(app.name)}</h3>
        <span class="status-tag ${app.status}">${statusLabel}</span>
      </div>
      <div class="app-detail-fields">
        <div class="app-field"><label>班级</label><span>${escapeHtml(app.className)}</span></div>
        <div class="app-field"><label>联系方式</label><span>${escapeHtml(app.contact)}</span></div>
        <div class="app-field"><label>意向部门</label><span>${escapeHtml(app.department || "未选择")}</span></div>
        <div class="app-field"><label>提交时间</label><span>${app.createdAt ? new Date(app.createdAt).toLocaleString("zh-CN") : "-"}</span></div>
      </div>
      ${app.intro ? `<div class="app-field-intro"><label>自我介绍</label><p>${escapeHtml(app.intro)}</p></div>` : ""}
      <div class="app-actions">
        <label>
          <span>修改状态</span>
          <select id="appStatusSelect">
            <option value="pending" ${app.status === "pending" ? "selected" : ""}>待处理</option>
            <option value="approved" ${app.status === "approved" ? "selected" : ""}>已通过</option>
            <option value="rejected" ${app.status === "rejected" ? "selected" : ""}>已拒绝</option>
          </select>
        </label>
        <label>
          <span>备注</span>
          <textarea id="appNoteInput" rows="3" placeholder="添加备注...">${escapeHtml(app.note || "")}</textarea>
        </label>
        <button id="saveAppButton">保存</button>
      </div>
    </div>
  `;

  $("#saveAppButton").addEventListener("click", async () => {
    try {
      const status = $("#appStatusSelect").value;
      const note = $("#appNoteInput").value;
      await api(`/api/admin/applications/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify({ status, note }),
      });
      const idx = state.applications.findIndex(a => a.id === id);
      if (idx >= 0) {
        state.applications[idx].status = status;
        state.applications[idx].note = note;
      }
      renderApplications();
      showApplicationDetail(id);
      refreshOverview();
    } catch (error) {
      alert(error.message);
    }
  });
}

function backToAppList() {
  state.selectedAppId = null;
  $("#applicationList").classList.remove("hidden");
  $("#applicationDetail").classList.add("hidden");
  renderApplications();
}

// ==================== 数据管理 ====================

async function loadDbInfo() {
  try {
    const info = await api("/api/admin/db-info");
    const el = (id) => document.getElementById(id);
    if (el("dataArticleCount")) el("dataArticleCount").textContent = info.articleCount;
    if (el("dataUserCount")) el("dataUserCount").textContent = info.userCount;
    if (el("dataUploadCount")) el("dataUploadCount").textContent = info.uploadCount;
    if (el("dataDbSize")) el("dataDbSize").textContent = formatBytes(info.dbSize);
  } catch (_) {}
}

async function exportDatabase() {
  try {
    const response = await fetch("/api/admin/export");
    if (!response.ok) throw new Error("导出失败");
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leaftech-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    alert(error.message);
  }
}

async function importDatabase(file) {
  if (!file) return;
  if (!confirm("⚠️ 导入将覆盖当前所有数据！旧数据会自动备份为 db.backup.json。\n\n确定要继续吗？")) return;
  try {
    setMessage("#importMessage", "正在导入...");
    const formData = new FormData();
    formData.append("file", file);
    const response = await fetch("/api/admin/import", {
      method: "POST",
      body: formData,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    setMessage("#importMessage", "导入成功！正在刷新...");
    // 重新加载数据
    await loadDashboard();
    setMessage("#importMessage", "数据已导入并刷新。");
  } catch (error) {
    setMessage("#importMessage", error.message, true);
  }
}

async function exportUploads() {
  try {
    const msgEl = $("#exportUploadsMessage");
    if (msgEl) msgEl.textContent = "正在打包文件...";

    // 获取上传文件列表
    const info = await api("/api/admin/db-info");
    if (info.uploadCount === 0) {
      if (msgEl) msgEl.textContent = "没有上传文件。";
      return;
    }

    // 使用 JSZip 打包
    if (typeof JSZip === "undefined") {
      if (msgEl) msgEl.textContent = "JSZip 未加载，请刷新页面重试。";
      return;
    }

    const zip = new JSZip();
    // 从服务器逐个获取文件名需要知道文件列表
    // 简化方案：让服务器返回文件列表
    const listResponse = await fetch("/api/admin/upload-list");
    if (!listResponse.ok) throw new Error("获取文件列表失败");
    const listData = await listResponse.json();

    let loaded = 0;
    for (const filename of listData.files) {
      try {
        const resp = await fetch(`/uploads/${filename}`);
        if (resp.ok) {
          const blob = await resp.blob();
          zip.file(filename, blob);
        }
      } catch (_) {}
      loaded++;
      if (msgEl) msgEl.textContent = `正在打包 ${loaded}/${listData.files.length}...`;
    }

    const content = await zip.generateAsync({ type: "blob" });
    if (typeof saveAs !== "undefined") {
      saveAs(content, `leaftech-uploads-${new Date().toISOString().slice(0, 10)}.zip`);
    } else {
      const url = URL.createObjectURL(content);
      const a = document.createElement("a");
      a.href = url;
      a.download = `leaftech-uploads-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    }
    if (msgEl) msgEl.textContent = "打包下载完成！";
  } catch (error) {
    const msgEl = $("#exportUploadsMessage");
    if (msgEl) msgEl.textContent = error.message;
  }
}

// ==================== 用户管理 ====================

function renderUsers() {
  const tab = $("#usersTab");
  tab.classList.toggle("hidden", state.user.role !== "admin");
  if (state.user.role !== "admin") return;
  const list = $("#userList");
  list.innerHTML = state.users
    .map((user) => `
      <button class="list-item ${user.id === state.selectedUserId ? "active" : ""}" data-user-id="${user.id}">
        <strong>${escapeHtml(user.displayName)}</strong>
        <p>${escapeHtml(user.username)} · ${escapeHtml(user.department || "未分组")} · ${roleName(user.role)} · ${user.active ? "启用" : "停用"}</p>
      </button>
    `)
    .join("");
  list.querySelectorAll("[data-user-id]").forEach((button) => {
    button.addEventListener("click", () => selectUser(button.dataset.userId));
  });
}

function fillUserForm(user = {}) {
  const form = $("#userForm");
  form.elements.id.value = user.id || "";
  form.elements.username.value = user.username || "";
  form.elements.username.disabled = Boolean(user.id);
  form.elements.displayName.value = user.displayName || "";
  form.elements.department.value = user.department || "文案组";
  form.elements.role.value = user.role || "editor";
  form.elements.password.value = "";
  form.elements.active.checked = user.active !== false;
}

function selectUser(id) {
  state.selectedUserId = id;
  fillUserForm(state.users.find(u => u.id === id));
  renderUsers();
}

function newUser() {
  state.selectedUserId = null;
  fillUserForm();
  renderUsers();
  setMessage("#userMessage", "");
}

function fillSettings() {
  const form = $("#settingsForm");
  form.elements.siteName.value = state.settings.siteName || "";
  form.elements.slogan.value = state.settings.slogan || "";
  form.elements.heroNotice.value = state.settings.heroNotice || "";
  form.elements.locationText.value = state.settings.locationText || "";
  form.elements.joinText.value = state.settings.joinText || "";
  form.elements.qqGroup.value = state.settings.qqGroup || "";
}

// ==================== EasyMDE 编辑器 ====================

function initEasyMDE() {
  const textarea = $("#mdEditorArea");
  if (!textarea) return;

  state.easyMDE = new EasyMDE({
    element: textarea,
    spellChecker: false,
    autosave: { enabled: false },
    placeholder: "在此输入 Markdown 正文...",
    minHeight: "300px",
    toolbar: [
      "bold", "italic", "strikethrough", "heading", "|",
      "quote", "unordered-list", "ordered-list", "|",
      "link", "image", "table", "code", "horizontal-rule", "|",
      "preview", "side-by-side", "fullscreen", "|",
      {
        name: "upload-image",
        action: () => {
          const input = document.createElement("input");
          input.type = "file";
          input.accept = "image/*";
          input.onchange = async () => {
            const file = input.files[0];
            if (!file) return;
            await uploadAndInsertImage(file);
          };
          input.click();
        },
        className: "fa fa-upload",
        title: "上传并插入图片（也支持拖拽和粘贴）",
      },
      {
        name: "insert-video",
        action: () => {
          const url = prompt("请输入视频链接（支持 Bilibili / YouTube）：\n\n例如：\nhttps://www.bilibili.com/video/BV1xx411c7mD\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ");
          if (!url) return;
          let iframeHtml = "";
          const biliMatch = url.match(/bilibili\.com\/video\/(BV[\w]+)/);
          if (biliMatch) {
            iframeHtml = `<div class="video-wrapper"><iframe src="//player.bilibili.com/player.html?bvid=${biliMatch[1]}&page=1" scrolling="no" border="0" frameborder="no" framespacing="0" allowfullscreen="true"></iframe></div>`;
          }
          const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]+)/);
          if (ytMatch) {
            iframeHtml = `<div class="video-wrapper"><iframe src="https://www.youtube.com/embed/${ytMatch[1]}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`;
          }
          if (!iframeHtml) iframeHtml = `[▶ 视频链接](${url})`;
          const cm = state.easyMDE.codemirror;
          const pos = cm.getCursor();
          cm.replaceRange(`\n${iframeHtml}\n`, pos);
        },
        className: "fa fa-video-camera",
        title: "插入视频（Bilibili / YouTube）",
      },
      "|", "guide",
    ],
    renderingConfig: {
      codeSyntaxHighlighting: true,
      hljs: window.hljs,
    },
  });
}

// ==================== 图片库 ====================

async function loadGallery() {
  try {
    const data = await api("/api/admin/uploads");
    renderGallery(data.files || []);
    const totalEl = $("#imagesTotalSize");
    if (totalEl) totalEl.textContent = formatSize(data.totalSize || 0);
  } catch (error) {
    setMessage("#galleryMessage", error.message, true);
  }
}

function renderGallery(files) {
  const grid = $("#imageGalleryGrid");
  if (!grid) return;
  if (files.length === 0) {
    grid.innerHTML = '<p class="gallery-empty">暂无上传图片，点击上方按钮上传或在编辑器中拖拽/粘贴图片。</p>';
    return;
  }
  grid.innerHTML = files
    .map(
      (f) => `
      <div class="gallery-item" data-name="${escapeHtml(f.name)}" data-url="${escapeHtml(f.url)}">
        <img src="${escapeHtml(f.url)}" alt="${escapeHtml(f.name)}" loading="lazy">
        <div class="gallery-item-info">
          <span class="gallery-item-size">${formatSize(f.size)}</span>
        </div>
        <div class="gallery-item-actions">
          <button class="gallery-btn copy-btn" title="复制 Markdown">📋</button>
          <button class="gallery-btn delete-btn" title="删除">🗑️</button>
        </div>
      </div>`
    )
    .join("");

  // 复制 Markdown 链接
  grid.querySelectorAll(".copy-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const item = btn.closest(".gallery-item");
      const name = item.dataset.name;
      const url = item.dataset.url;
      const md = `![${name}](${url})`;
      navigator.clipboard.writeText(md).then(() => {
        setMessage("#galleryMessage", "已复制 Markdown 到剪贴板。");
      });
    });
  });

  // 删除图片
  grid.querySelectorAll(".delete-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const item = btn.closest(".gallery-item");
      const name = item.dataset.name;
      if (!confirm(`确定删除 ${name}？`)) return;
      try {
        await api(`/api/admin/uploads/${encodeURIComponent(name)}`, { method: "DELETE" });
        item.remove();
        setMessage("#galleryMessage", "图片已删除。");
        loadGallery(); // 刷新统计
      } catch (error) {
        setMessage("#galleryMessage", error.message, true);
      }
    });
  });
}

// ==================== 加载和初始化 ====================

async function loadDashboard() {
  const data = await api("/api/admin/dashboard");
  state.user = data.user;
  state.settings = data.settings || {};
  state.articles = data.articles || [];
  state.users = data.users || [];
  state.works = data.works || [];
  state.applications = data.applications || [];
  $("#welcomeTitle").textContent = `${state.user.displayName}，欢迎回来`;
  $("#rolePill").textContent = `${roleName(state.user.role)} · ${state.user.department || "未分组"}`;
  showDashboard(true);
  refreshOverview();
  renderArticleList();
  if (!state.easyMDE) initEasyMDE();
  setupEditorDragPaste();
  fillArticleForm(state.articles[0] || {});
  state.selectedArticleId = state.articles[0]?.id || null;
  renderArticleList();
  renderWorkList();
  fillWorkForm(state.works[0] || {});
  state.selectedWorkId = state.works[0]?.id || null;
  renderWorkList();
  renderApplications();
  fillSettings();
  renderUsers();
  loadGallery();
  if (state.user.role === "admin") {
    fillUserForm(state.users[0] || {});
    state.selectedUserId = state.users[0]?.id || null;
    renderUsers();
  }
}

// ==================== 事件绑定 ====================

// 导入 .md 文件
$("#importMdFile").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    if (state.easyMDE) state.easyMDE.value(e.target.result);
    const titleInput = $("#articleForm").elements.title;
    if (!titleInput.value) titleInput.value = file.name.replace(/\.(md|markdown|txt)$/i, "");
    setMessage("#articleMessage", `已导入 ${file.name}。`);
  };
  reader.readAsText(file);
  event.target.value = "";
});

// 上传封面图片
$("#coverUpload").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    setMessage("#articleMessage", "正在上传封面...");
    const url = await uploadFile(file);
    $("#articleForm").elements.cover.value = url;
    setMessage("#articleMessage", "封面已上传。");
  } catch (error) {
    setMessage("#articleMessage", error.message, true);
  }
  event.target.value = "";
});

// 图片库上传
if ($("#galleryUpload")) {
  $("#galleryUpload").addEventListener("change", async (event) => {
    const files = Array.from(event.target.files);
    if (files.length === 0) return;
    for (const file of files) {
      try {
        setMessage("#galleryMessage", `正在上传 ${file.name}...`);
        await uploadFile(file);
      } catch (error) {
        setMessage("#galleryMessage", `${file.name}: ${error.message}`, true);
      }
    }
    setMessage("#galleryMessage", `已上传 ${files.length} 张图片。`);
    loadGallery();
    event.target.value = "";
  });
}

// 登录
$("#loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        username: form.elements.username.value.trim(),
        password: form.elements.password.value,
      }),
    });
    setMessage("#loginMessage", "");
    await loadDashboard();
  } catch (error) {
    setMessage("#loginMessage", error.message, true);
  }
});

// 退出
$("#logoutButton").addEventListener("click", async () => {
  await api("/api/auth/logout", { method: "POST", body: "{}" });
  showDashboard(false);
});

// 标签切换
document.querySelectorAll(".admin-tabs button").forEach((button) => {
  button.addEventListener("click", () => switchTab(button.dataset.tab));
});

// ---- 文章 ----
$("#newArticleButton").addEventListener("click", newArticle);

$("#articleForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = {
    title: form.elements.title.value,
    slug: form.elements.slug.value,
    excerpt: form.elements.excerpt.value,
    cover: form.elements.cover.value,
    tags: form.elements.tags.value,
    content: state.easyMDE ? state.easyMDE.value() : form.elements.content.value,
    status: form.elements.status.value,
  };
  try {
    const id = form.elements.id.value;
    const data = await api(id ? `/api/admin/articles/${encodeURIComponent(id)}` : "/api/admin/articles", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(payload),
    });
    const index = state.articles.findIndex(a => a.id === data.article.id);
    if (index >= 0) state.articles[index] = data.article;
    else state.articles.unshift(data.article);
    state.selectedArticleId = data.article.id;
    fillArticleForm(data.article);
    renderArticleList();
    refreshOverview();
    setMessage("#articleMessage", "文章已保存。");
  } catch (error) {
    setMessage("#articleMessage", error.message, true);
  }
});

$("#deleteArticleButton").addEventListener("click", async () => {
  const id = $("#articleForm").elements.id.value;
  if (!id || !confirm("确认删除这篇文章？")) return;
  try {
    await api(`/api/admin/articles/${encodeURIComponent(id)}`, { method: "DELETE" });
    state.articles = state.articles.filter(a => a.id !== id);
    newArticle();
    refreshOverview();
    setMessage("#articleMessage", "文章已删除。");
  } catch (error) {
    setMessage("#articleMessage", error.message, true);
  }
});

// ---- 作品 ----
if ($("#newWorkButton")) {
  $("#newWorkButton").addEventListener("click", newWork);
}

if ($("#workForm")) {
  // 作品封面上传
  document.querySelectorAll(".work-cover-upload").forEach((input) => {
    input.addEventListener("change", async (event) => {
      const file = event.target.files[0];
      if (!file) return;
      try {
        setMessage("#workMessage", "正在上传封面...");
        const url = await uploadFile(file);
        $("#workForm").elements.cover.value = url;
        setMessage("#workMessage", "封面已上传。");
      } catch (error) {
        setMessage("#workMessage", error.message, true);
      }
      event.target.value = "";
    });
  });

  $("#workForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = {
      title: form.elements.title.value,
      description: form.elements.description.value,
      cover: form.elements.cover.value,
      department: form.elements.department.value,
      link: form.elements.link.value,
      status: form.elements.status.value,
    };
    try {
      const id = form.elements.id.value;
      const data = await api(id ? `/api/admin/works/${encodeURIComponent(id)}` : "/api/admin/works", {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      const index = state.works.findIndex(w => w.id === data.work.id);
      if (index >= 0) state.works[index] = data.work;
      else state.works.unshift(data.work);
      state.selectedWorkId = data.work.id;
      fillWorkForm(data.work);
      renderWorkList();
      refreshOverview();
      setMessage("#workMessage", "作品已保存。");
    } catch (error) {
      setMessage("#workMessage", error.message, true);
    }
  });
}

if ($("#deleteWorkButton")) {
  $("#deleteWorkButton").addEventListener("click", async () => {
    const id = $("#workForm").elements.id.value;
    if (!id || !confirm("确认删除这个作品？")) return;
    try {
      await api(`/api/admin/works/${encodeURIComponent(id)}`, { method: "DELETE" });
      state.works = state.works.filter(w => w.id !== id);
      newWork();
      refreshOverview();
      setMessage("#workMessage", "作品已删除。");
    } catch (error) {
      setMessage("#workMessage", error.message, true);
    }
  });
}

// ---- 报名 ----
document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    state.appFilter = btn.dataset.filter;
    renderApplications();
  });
});

if ($("#backToList")) {
  $("#backToList").addEventListener("click", backToAppList);
}

// ---- 数据 ----
if ($("#exportDbButton")) {
  $("#exportDbButton").addEventListener("click", exportDatabase);
}

if ($("#importDbFile")) {
  $("#importDbFile").addEventListener("change", (event) => {
    const file = event.target.files[0];
    if (file) importDatabase(file);
    event.target.value = "";
  });
}

if ($("#exportUploadsButton")) {
  $("#exportUploadsButton").addEventListener("click", exportUploads);
}

// ---- 设置 ----
$("#settingsForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    const data = await api("/api/admin/settings", {
      method: "PUT",
      body: JSON.stringify({
        siteName: form.elements.siteName.value,
        slogan: form.elements.slogan.value,
        heroNotice: form.elements.heroNotice.value,
        locationText: form.elements.locationText.value,
        joinText: form.elements.joinText.value,
        qqGroup: form.elements.qqGroup.value,
      }),
    });
    state.settings = data.settings;
    setMessage("#settingsMessage", "站点文案已保存。");
  } catch (error) {
    setMessage("#settingsMessage", error.message, true);
  }
});

// ---- 用户 ----
$("#newUserButton").addEventListener("click", newUser);

$("#userForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const id = form.elements.id.value;
  const payload = {
    username: form.elements.username.value.trim(),
    displayName: form.elements.displayName.value.trim(),
    department: form.elements.department.value,
    role: form.elements.role.value,
    password: form.elements.password.value,
    active: form.elements.active.checked,
  };
  try {
    const data = await api(id ? `/api/admin/users/${encodeURIComponent(id)}` : "/api/admin/users", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(payload),
    });
    const index = state.users.findIndex(u => u.id === data.user.id);
    if (index >= 0) state.users[index] = data.user;
    else state.users.push(data.user);
    state.selectedUserId = data.user.id;
    fillUserForm(data.user);
    renderUsers();
    setMessage("#userMessage", "用户已保存。");
  } catch (error) {
    setMessage("#userMessage", error.message, true);
  }
});

// 启动
api("/api/auth/me")
  .then((data) => {
    if (data.user) loadDashboard();
  })
  .catch(() => showDashboard(false));
