/**
 * Falling Leaves Effect — 落叶动画
 * 仅在主页和文章详情页启用
 * 叶子置于内容底层，通过半透明内容层可见
 */
(function () {
  "use strict";

  const LEAF_COUNT = 25; // 同屏叶子数量
  const COLORS = [
    "rgba(121,185,95,0.6)",    // 叶绿
    "rgba(59,127,55,0.5)",     // 深绿
    "rgba(169,217,148,0.55)",  // 浅绿
    "rgba(203,234,186,0.45)",  // 嫩绿
    "rgba(40,95,43,0.4)",      // 墨绿
    "rgba(100,180,80,0.5)",    // 翠绿
    "rgba(80,160,60,0.45)",    // 草绿
  ];

  const container = document.createElement("div");
  container.className = "leaves-container";
  container.setAttribute("aria-hidden", "true");

  function randomBetween(min, max) {
    return Math.random() * (max - min) + min;
  }

  function createLeafSVG(color) {
    // 一片自然的叶子形状
    return `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
      <path d="M16 2 C8 6, 2 14, 4 22 C6 28, 12 30, 16 30 C20 30, 26 28, 28 22 C30 14, 24 6, 16 2Z"
            fill="${color}" />
      <path d="M16 6 L16 26" stroke="rgba(255,255,255,0.25)" stroke-width="0.8" fill="none" />
      <path d="M16 12 L10 16" stroke="rgba(255,255,255,0.18)" stroke-width="0.5" fill="none" />
      <path d="M16 16 L22 19" stroke="rgba(255,255,255,0.18)" stroke-width="0.5" fill="none" />
    </svg>`;
  }

  function spawnLeaf() {
    const leaf = document.createElement("div");
    const size = randomBetween(0.6, 1.2);
    const sizeClass = size < 0.8 ? "sm" : size < 1.0 ? "md" : "lg";
    leaf.className = `leaf leaf--${sizeClass}`;

    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    leaf.innerHTML = createLeafSVG(color);

    // 水平起始位置
    leaf.style.left = `${randomBetween(5, 92)}vw`;

    // 动画时长：越大的叶子越慢
    const fallDuration = randomBetween(14, 22) / size;
    leaf.style.animationDuration = `${fallDuration}s`;

    // 随机延迟，避免同时出现
    leaf.style.animationDelay = `${randomBetween(0, 16)}s`;

    // 水平漂移量
    const drift = randomBetween(-120, 120);
    leaf.style.setProperty("--leaf-drift", `${drift}px`);

    // 透明度
    leaf.style.setProperty("--leaf-opacity", randomBetween(0.3, 0.55).toFixed(2));

    // 旋转速度
    const spinDuration = randomBetween(8, 16) / size;
    leaf.querySelector("svg").style.animationDuration = `${spinDuration}s`;

    container.appendChild(leaf);
  }

  // 初始化
  for (let i = 0; i < LEAF_COUNT; i++) {
    spawnLeaf();
  }

  document.body.appendChild(container);
})();
