const $ = (sel) => document.querySelector(sel);
let allImages = [];
let selectedIds = new Set();

// ---- Toast 提示 ----
function toast(msg, isError = false) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.toggle("error", isError);
  el.classList.remove("hidden");
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.add("hidden"), 2500);
}

// ---- 格式化大小 ----
function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

// ---- API 请求 ----
async function api(path, options = {}) {
  const key = localStorage.getItem("imgbed_key") || "";
  const headers = options.headers || {};
  if (key) headers["Authorization"] = `Bearer ${key}`;
  const resp = await fetch(path, { ...options, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (resp.status === 401) {
      const k = prompt("请输入 API Key（留空则无需认证）：");
      if (k !== null) {
        localStorage.setItem("imgbed_key", k);
        return api(path, options);
      }
    }
    throw new Error(data.error || "请求失败");
  }
  return data;
}

// ---- 加载图片列表 ----
async function loadImages() {
  try {
    const data = await api("/api/images");
    allImages = data.images || [];
    $("#imageCount").textContent = `${allImages.length} 张图片`;
    $("#totalSize").textContent = formatSize(data.totalSize || 0);
    renderGallery();
  } catch (error) {
    toast(error.message, true);
  }
}

// ---- 渲染画廊 ----
function renderGallery(filter = "") {
  const grid = $("#gallery");
  let images = allImages;
  if (filter) {
    const q = filter.toLowerCase();
    images = images.filter((img) => img.name.toLowerCase().includes(q));
  }

  if (images.length === 0) {
    grid.innerHTML = '<p class="gallery-empty">暂无图片，上传一张试试吧</p>';
    return;
  }

  const baseUrl = location.origin;
  grid.innerHTML = images
    .map(
      (img) => `
      <div class="gallery-item ${selectedIds.has(img.id) ? "selected" : ""}" data-id="${img.id}">
        <input type="checkbox" class="gallery-checkbox" ${selectedIds.has(img.id) ? "checked" : ""}>
        <img src="${img.url}" alt="${escapeHtml(img.name)}" loading="lazy" title="点击复制 Markdown">
        <div class="gallery-item-info">
          <span class="gallery-item-name" title="${escapeHtml(img.name)}">${escapeHtml(img.name)}</span>
          <span class="gallery-item-size">${formatSize(img.size)}</span>
        </div>
        <div class="gallery-item-actions">
          <button class="btn btn-outline btn-sm copy-md" data-url="${baseUrl}${img.url}" data-name="${escapeHtml(img.name)}">📋 Markdown</button>
          <button class="btn btn-outline btn-sm copy-url" data-url="${baseUrl}${img.url}">🔗 链接</button>
          <button class="btn btn-danger btn-sm delete-btn" data-id="${img.id}">🗑️</button>
        </div>
      </div>`
    )
    .join("");

  // 事件绑定
  grid.querySelectorAll(".gallery-checkbox").forEach((cb) => {
    cb.addEventListener("change", (e) => {
      const id = cb.closest(".gallery-item").dataset.id;
      if (cb.checked) selectedIds.add(id);
      else selectedIds.delete(id);
      cb.closest(".gallery-item").classList.toggle("selected", cb.checked);
      updateBatchBtn();
    });
  });

  grid.querySelectorAll("img").forEach((img) => {
    img.addEventListener("click", () => {
      const item = img.closest(".gallery-item");
      const btn = item.querySelector(".copy-md");
      const md = `![${btn.dataset.name}](${btn.dataset.url})`;
      copyText(md, "已复制 Markdown");
    });
  });

  grid.querySelectorAll(".copy-md").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const md = `![${btn.dataset.name}](${btn.dataset.url})`;
      copyText(md, "已复制 Markdown");
    });
  });

  grid.querySelectorAll(".copy-url").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      copyText(btn.dataset.url, "已复制链接");
    });
  });

  grid.querySelectorAll(".delete-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!confirm("确定删除这张图片？")) return;
      try {
        await api(`/api/images/${btn.dataset.id}`, { method: "DELETE" });
        toast("已删除");
        loadImages();
      } catch (error) {
        toast(error.message, true);
      }
    });
  });
}

function escapeHtml(s) {
  return String(s || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

async function copyText(text, msg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch {
    // fallback
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    toast(msg);
  }
}

function updateBatchBtn() {
  const btn = $("#batchDeleteBtn");
  btn.classList.toggle("hidden", selectedIds.size === 0);
  btn.textContent = `删除选中 (${selectedIds.size})`;
}

// ---- 上传 ----
async function uploadFiles(files) {
  const progress = $("#uploadProgress");
  const fill = $("#progressFill");
  const text = $("#progressText");
  progress.classList.remove("hidden");

  let done = 0;
  for (const file of files) {
    text.textContent = `正在上传 ${file.name} (${done + 1}/${files.length})...`;
    try {
      await uploadOne(file, (pct) => {
        const total = ((done + pct / 100) / files.length) * 100;
        fill.style.width = total + "%";
      });
      done++;
    } catch (error) {
      toast(`${file.name}: ${error.message}`, true);
      done++;
    }
  }

  fill.style.width = "100%";
  text.textContent = `上传完成，共 ${done} 个文件`;
  setTimeout(() => progress.classList.add("hidden"), 2000);
  loadImages();
}

function uploadOne(file, onProgress) {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", file);
    const xhr = new XMLHttpRequest();
    const key = localStorage.getItem("imgbed_key") || "";
    xhr.open("POST", "/api/upload");
    if (key) xhr.setRequestHeader("Authorization", `Bearer ${key}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new Error(data.error || "上传失败"));
      } catch {
        reject(new Error("上传失败"));
      }
    };
    xhr.onerror = () => reject(new Error("网络错误"));
    xhr.send(formData);
  });
}

// ---- 事件绑定 ----
const uploadZone = $("#uploadZone");
const fileInput = $("#fileInput");

uploadZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadZone.classList.add("drag-over");
});
uploadZone.addEventListener("dragleave", () => uploadZone.classList.remove("drag-over"));
uploadZone.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadZone.classList.remove("drag-over");
  const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
  if (files.length) uploadFiles(files);
});
uploadZone.addEventListener("click", (e) => {
  if (e.target.tagName !== "LABEL") fileInput.click();
});
fileInput.addEventListener("change", () => {
  if (fileInput.files.length) uploadFiles(Array.from(fileInput.files));
  fileInput.value = "";
});

// 粘贴上传
document.addEventListener("paste", (e) => {
  const files = Array.from(e.clipboardData?.items || [])
    .filter((i) => i.type.startsWith("image/"))
    .map((i) => i.getAsFile())
    .filter(Boolean);
  if (files.length) uploadFiles(files);
});

// 全选
$("#selectAllBtn").addEventListener("click", () => {
  if (selectedIds.size === allImages.length) {
    selectedIds.clear();
  } else {
    allImages.forEach((img) => selectedIds.add(img.id));
  }
  renderGallery($("#searchInput").value);
  updateBatchBtn();
});

// 批量删除
$("#batchDeleteBtn").addEventListener("click", async () => {
  if (!confirm(`确定删除选中的 ${selectedIds.size} 张图片？`)) return;
  try {
    await api("/api/batch-delete", {
      method: "POST",
      body: JSON.stringify({ ids: Array.from(selectedIds) }),
    });
    selectedIds.clear();
    toast("批量删除完成");
    loadImages();
  } catch (error) {
    toast(error.message, true);
  }
});

// 搜索
$("#searchInput").addEventListener("input", (e) => {
  renderGallery(e.target.value);
});

// 启动
loadImages();
