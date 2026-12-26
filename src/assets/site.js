/* ============================
   Scroll Reveal Animations
   ============================ */
function initScrollReveal() {
  const revealElements = document.querySelectorAll(
    ".scroll-reveal:not(.revealed), .scroll-reveal-stagger:not(.revealed)",
  );

  if (!revealElements.length || !("IntersectionObserver" in window)) return;
  document.documentElement.classList.add("motion");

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
      threshold: 0,
      rootMargin: "0px 0px -60px 0px",
    },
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
document.querySelectorAll(".works-filter").forEach((button) => {
  button.addEventListener("click", () => {
    const filter = button.dataset.dept;
    document
      .querySelectorAll(".works-filter")
      .forEach((b) => b.classList.toggle("active", b === button));
    const cards = document.querySelectorAll("[data-category]");
    for (const card of cards)
      card.hidden = filter !== "all" && card.dataset.category !== filter;
    if (!cards.length) return;
    const grid = document.querySelector("#worksGrid");
    grid.querySelector(".empty-state")?.remove();
    if ([...cards].every((c) => c.hidden)) {
      const message = document.createElement("p");
      message.className = "empty-state";
      message.textContent = "这个分类下暂时没有作品。";
      grid.append(message);
    }
  });
});
