/**
 * 科技感视觉效果模块
 * - 粒子网络背景 (Particle Network)
 * - 打字机效果 (Typing Effect)
 * - 代码雨装饰 (Code Rain)
 * - 光标光晕跟踪 (Cursor Glow)
 */
(function () {
  "use strict";

  /* ============================
     粒子网络背景
     ============================ */
  function initParticleNetwork() {
    const canvas = document.createElement("canvas");
    canvas.id = "particleCanvas";
    canvas.style.cssText =
      "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;";
    document.body.prepend(canvas);

    const ctx = canvas.getContext("2d");
    let width, height, particles, animId;
    const PARTICLE_COUNT = 80;
    const CONNECT_DIST = 150;
    const MOUSE_RADIUS = 200;
    let mouse = { x: -9999, y: -9999 };

    function resize() {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    }

    function createParticles() {
      particles = [];
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.6,
          vy: (Math.random() - 0.5) * 0.6,
          r: Math.random() * 2 + 1,
          opacity: Math.random() * 0.5 + 0.2,
        });
      }
    }

    function draw() {
      ctx.clearRect(0, 0, width, height);

      // 更新并绘制粒子
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;

        // 边界反弹
        if (p.x < 0 || p.x > width) p.vx *= -1;
        if (p.y < 0 || p.y > height) p.vy *= -1;

        // 鼠标排斥力
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < MOUSE_RADIUS && dist > 0) {
          const force = (MOUSE_RADIUS - dist) / MOUSE_RADIUS * 0.02;
          p.vx += (dx / dist) * force;
          p.vy += (dy / dist) * force;
        }

        // 绘制粒子
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(59, 127, 55, ${p.opacity})`;
        ctx.fill();
      }

      // 绘制连线
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < CONNECT_DIST) {
            const alpha = (1 - dist / CONNECT_DIST) * 0.15;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(59, 127, 55, ${alpha})`;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }
      }

      // 鼠标附近的高亮连线
      for (const p of particles) {
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < MOUSE_RADIUS) {
          const alpha = (1 - dist / MOUSE_RADIUS) * 0.3;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.strokeStyle = `rgba(121, 185, 95, ${alpha})`;
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
      }

      animId = requestAnimationFrame(draw);
    }

    document.addEventListener("mousemove", (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    });

    document.addEventListener("mouseleave", () => {
      mouse.x = -9999;
      mouse.y = -9999;
    });

    window.addEventListener("resize", () => {
      resize();
      // 重新分布粒子
      for (const p of particles) {
        if (p.x > width) p.x = width - 10;
        if (p.y > height) p.y = height - 10;
      }
    });

    resize();
    createParticles();
    draw();
  }

  /* ============================
     打字机效果
     ============================ */
  function initTypingEffect() {
    const el = document.querySelector("#siteSlogan");
    if (!el) return;

    const text = el.textContent;
    el.textContent = "";
    el.classList.add("typing-cursor");

    let i = 0;
    function type() {
      if (i < text.length) {
        el.textContent += text[i];
        i++;
        setTimeout(type, 80 + Math.random() * 60);
      } else {
        // 打完后移除光标
        setTimeout(() => el.classList.remove("typing-cursor"), 2000);
      }
    }

    // 延迟开始，等页面加载动画完成
    setTimeout(type, 1200);
  }

  /* ============================
     代码雨装饰
     ============================ */
  function initCodeRain() {
    const canvas = document.createElement("canvas");
    canvas.id = "codeRainCanvas";
    canvas.style.cssText =
      "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;opacity:0.06;";
    document.body.prepend(canvas);

    const ctx = canvas.getContext("2d");
    const CHARS =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789<>{}[]()=+-*/&|!?:;.,@#$%^~`_leaf_tech_叶子科技";
    const FONT_SIZE = 14;
    let columns, drops;

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      columns = Math.floor(canvas.width / FONT_SIZE);
      drops = Array(columns).fill(1);
    }

    function draw() {
      ctx.fillStyle = "rgba(244, 251, 241, 0.12)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "rgba(59, 127, 55, 0.8)";
      ctx.font = `${FONT_SIZE}px Consolas, Monaco, monospace`;

      for (let i = 0; i < columns; i++) {
        const char = CHARS[Math.floor(Math.random() * CHARS.length)];
        const x = i * FONT_SIZE;
        const y = drops[i] * FONT_SIZE;

        ctx.fillText(char, x, y);

        // 随机重置
        if (y > canvas.height && Math.random() > 0.975) {
          drops[i] = 0;
        }
        drops[i]++;
      }

      requestAnimationFrame(draw);
    }

    window.addEventListener("resize", resize);
    resize();
    draw();
  }

  /* ============================
     光标光晕跟踪
     ============================ */
  function initCursorGlow() {
    const glow = document.createElement("div");
    glow.className = "cursor-glow";
    document.body.appendChild(glow);

    let targetX = -100, targetY = -100;
    let currentX = -100, currentY = -100;

    document.addEventListener("mousemove", (e) => {
      targetX = e.clientX;
      targetY = e.clientY;
    });

    function animate() {
      // 平滑跟随
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;

      glow.style.transform = `translate(${currentX - 150}px, ${currentY - 150}px)`;
      requestAnimationFrame(animate);
    }

    animate();
  }

  /* ============================
     初始化
     ============================ */
  function init() {
    // 检测是否在首页（只在首页启用全效果）
    const isHome = !!document.querySelector(".site-hero");

    initParticleNetwork();
    initCursorGlow();

    if (isHome) {
      initTypingEffect();
      initCodeRain();
    }
  }

  // 等待 DOM 就绪
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
