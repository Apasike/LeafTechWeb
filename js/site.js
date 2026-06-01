const fallbackArticles = [];

function formatDate(value) {
  if (!value) return "未发布";
  return new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit" }).format(new Date(value));
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// 配置 marked.js（Markdown 渲染）
function configureMarked() {
  if (typeof marked === "undefined") return;
  marked.setOptions({
    breaks: true,
    gfm: true,
    highlight: function (code, lang) {
      if (typeof hljs !== "undefined" && lang && hljs.getLanguage(lang)) {
        try {
          return hljs.highlight(code, { language: lang }).value;
        } catch (_) {}
      }
      if (typeof hljs !== "undefined") {
        try {
          return hljs.highlightAuto(code).value;
        } catch (_) {}
      }
      return code;
    },
  });
}

// 将 Markdown 内容渲染为安全的 HTML
function renderMarkdown(content) {
  if (!content) return "";
  if (typeof marked !== "undefined" && typeof DOMPurify !== "undefined") {
    configureMarked();
    const rawHtml = marked.parse(content);
    return DOMPurify.sanitize(rawHtml, {
      ADD_TAGS: ["iframe"],
      ADD_ATTR: ["allowfullscreen", "frameborder", "scrolling", "allow", "src"],
    });
  }
  // fallback：纯文本渲染（无 marked.js 时）
  return escapeHtml(content)
    .split(/\n{2,}/)
    .map((part) => `<p>${part.replaceAll("\n", "<br>")}</p>`)
    .join("");
}

function renderArticles(articles) {
  const grid = document.querySelector("#articleGrid");
  if (!grid) return;
  const data = articles.length ? articles : fallbackArticles;
  if (!data.length) {
    grid.innerHTML = '<p class="empty-state">暂时还没有发布文章。</p>';
    return;
  }
  grid.innerHTML = data
    .slice(0, 6)
    .map((article) => {
      const tags = (article.tags || []).map((tag) => `<span>${escapeHtml(tag)}</span>`).join("");
      return `
        <a class="article-card" href="/articles?slug=${encodeURIComponent(article.slug)}">
          <img src="${escapeHtml(article.cover || "img/headerBack.jpg")}" alt="">
          <div>
            <span class="article-meta">${formatDate(article.publishedAt || article.updatedAt)} · ${escapeHtml(article.authorName || "叶子科技")}</span>
            <h3>${escapeHtml(article.title)}</h3>
            <p>${escapeHtml(article.excerpt || "点击阅读完整内容。")}</p>
            <div class="tag-list">${tags}</div>
          </div>
        </a>
      `;
    })
    .join("");

  if (typeof initScrollReveal === "function") {
    initScrollReveal();
  }
}

// 作品展示
let allWorks = [];

function renderWorks(works, filter) {
  const grid = document.querySelector("#worksGrid");
  if (!grid) return;
  const filtered = filter && filter !== "all"
    ? works.filter(w => w.department === filter)
    : works;
  if (!filtered.length) {
    grid.innerHTML = '<p class="empty-state">这个分类下暂时没有作品。</p>';
    return;
  }
  grid.innerHTML = filtered.map((work) => {
    const linkStart = work.link ? `<a class="work-card" href="${escapeHtml(work.link)}" target="_blank" rel="noopener">` : `<div class="work-card">`;
    const linkEnd = work.link ? `</a>` : `</div>`;
    return `
      ${linkStart}
        <img src="${escapeHtml(work.cover || "img/headerBack.jpg")}" alt="${escapeHtml(work.title)}">
        <div>
          <span class="work-dept">${escapeHtml(work.department || "社团")}</span>
          <h3>${escapeHtml(work.title)}</h3>
          <p>${escapeHtml(work.description || "")}</p>
        </div>
      ${linkEnd}
    `;
  }).join("");

  if (typeof initScrollReveal === "function") {
    initScrollReveal();
  }
}

function applySettings(settings = {}) {
  const fields = {
    siteName: settings.siteName,
    siteSlogan: settings.slogan,
    heroNotice: settings.heroNotice,
    joinText: settings.joinText,
    locationText: settings.locationText,
    qqGroup: settings.qqGroup,
  };
  Object.entries(fields).forEach(([id, value]) => {
    const node = document.querySelector(`#${id}`);
    if (node && value) node.textContent = value;
  });
  if (settings.siteName) document.title = settings.siteName;
}

async function loadHome() {
  try {
    const response = await fetch("/api/public/site");
    const data = await response.json();
    applySettings(data.settings);
    renderArticles(data.articles || []);
    // 作品
    allWorks = data.works || [];
    renderWorks(allWorks, "all");
  } catch (error) {
    renderArticles([]);
  }
}

// 作品筛选
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".works-filter");
  if (!btn) return;
  document.querySelectorAll(".works-filter").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  renderWorks(allWorks, btn.dataset.dept);
});

// 招新报名表单
const applyForm = document.querySelector("#applyForm");
if (applyForm) {
  applyForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const msgEl = document.querySelector("#applyMessage");
    try {
      const payload = {
        name: form.elements.name.value.trim(),
        className: form.elements.className.value.trim(),
        contact: form.elements.contact.value.trim(),
        department: form.elements.department.value,
        intro: form.elements.intro.value.trim(),
      };
      const response = await fetch("/api/public/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (msgEl) {
        msgEl.textContent = "🎉 报名已提交！请等待审核，我们会通过你留的联系方式联系你。";
        msgEl.style.color = "#3b7f37";
      }
      form.reset();
    } catch (error) {
      if (msgEl) {
        msgEl.textContent = error.message || "提交失败，请稍后重试。";
        msgEl.style.color = "#b94b4b";
      }
    }
  });
}

async function loadArticle() {
  const detail = document.querySelector("#articleDetail");
  if (!detail) return;
  const slug = new URLSearchParams(location.search).get("slug");
  if (!slug) {
    detail.innerHTML = '<div class="article-body"><h1>没有找到文章</h1><p>请从首页动态列表进入。</p></div>';
    return;
  }
  try {
    const response = await fetch(`/api/public/articles/${encodeURIComponent(slug)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    const article = data.article;
    document.title = `${article.title} - 叶子科技`;
    const content = renderMarkdown(article.content);
    detail.innerHTML = `
      <img src="${escapeHtml(article.cover || "img/headerBack.jpg")}" alt="">
      <div class="article-body">
        <span class="article-meta">${formatDate(article.publishedAt || article.updatedAt)} · ${escapeHtml(article.authorName || "叶子科技")}</span>
        <h1>${escapeHtml(article.title)}</h1>
        <div class="tag-list">${(article.tags || []).map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</div>
        ${content}
      </div>
    `;
  } catch (error) {
    detail.innerHTML = `<div class="article-body"><h1>文章暂不可见</h1><p>${escapeHtml(error.message || "请稍后再试。")}</p></div>`;
  }
}

loadHome();
loadArticle();

/* ============================
   Scroll Reveal Animations
   ============================ */
function initScrollReveal() {
  const revealElements = document.querySelectorAll(".scroll-reveal:not(.revealed), .scroll-reveal-stagger:not(.revealed)");

  if (!revealElements.length) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("revealed");
          observer.unobserve(entry.target);
        }
      });
    },
    {
      threshold: 0.12,
      rootMargin: "0px 0px -60px 0px",
    }
  );

  revealElements.forEach((el) => observer.observe(el));
}

// Initialize scroll reveal after DOM is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initScrollReveal);
} else {
  initScrollReveal();
}

/* ============================
   Back to Top Button
   ============================ */
function initBackToTop() {
  const backToTopBtn = document.querySelector("#backToTop");
  if (!backToTopBtn) return;

  // Show/hide button based on scroll position
  function toggleBackToTop() {
    if (window.scrollY > 300) {
      backToTopBtn.classList.add("visible");
    } else {
      backToTopBtn.classList.remove("visible");
    }
  }

  // Smooth scroll to top
  backToTopBtn.addEventListener("click", () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  });

  // Listen for scroll events
  window.addEventListener("scroll", toggleBackToTop, { passive: true });

  // Initial check
  toggleBackToTop();
}

// Initialize back to top after DOM is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initBackToTop);
} else {
  initBackToTop();
}
