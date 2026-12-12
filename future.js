/* ==========================================================================
   FUTURE // creative layer
   Runs after script.js. Adds visual effects only; it never replaces the
   behaviour script.js owns (language, games, projects, references).
   ========================================================================== */
(() => {
  "use strict";

  const body = document.body;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const isSmall = window.matchMedia("(max-width: 768px)").matches;

  let fxEnabled = true;
  try {
    fxEnabled = localStorage.getItem("portfolioFx") !== "off";
  } catch (_e) {
    /* storage unavailable: keep effects on */
  }

  /* ---------------------------------------------------------------
     1. Background canvas: starfield + perspective grid + node links
     --------------------------------------------------------------- */
  const canvasFx = (() => {
    const canvas = document.getElementById("fxCanvas");
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    let w = 0;
    let h = 0;
    let running = false;
    let rafId = 0;
    let last = 0;
    let gridOffset = 0;
    let warp = 0; // 0..1, eased toward warpTarget
    let warpTarget = 0;
    const mouse = { x: -9999, y: -9999, px: 0, py: 0 };

    const STAR_COUNT = isSmall ? 70 : 180;
    const NODE_COUNT = isSmall || !finePointer ? 0 : 34;
    const stars = [];
    const nodes = [];

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function newStar(star = {}) {
      star.x = (Math.random() - 0.5) * 2;
      star.y = (Math.random() - 0.5) * 2;
      star.z = Math.random() * 0.9 + 0.1;
      star.hue = Math.random() < 0.18 ? "255, 43, 214" : Math.random() < 0.5 ? "0, 240, 255" : "220, 235, 255";
      return star;
    }

    for (let i = 0; i < STAR_COUNT; i++) stars.push(newStar());
    for (let i = 0; i < NODE_COUNT; i++) {
      nodes.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.25,
      });
    }

    function drawStars(dt) {
      const cx = w / 2 + mouse.px * 30;
      const cy = h / 2 + mouse.py * 30;
      const speed = 0.012 + warp * 0.9;
      for (const s of stars) {
        const prevZ = s.z;
        s.z -= speed * dt;
        if (s.z <= 0.02) {
          newStar(s);
          s.z = 1;
          continue;
        }
        const k = 0.5 / s.z;
        const x = cx + s.x * w * k;
        const y = cy + s.y * h * k;
        if (x < -50 || x > w + 50 || y < -50 || y > h + 50) {
          newStar(s);
          s.z = 1;
          continue;
        }
        const alpha = Math.min(1, (1 - s.z) * 1.3);
        if (warp > 0.05) {
          const pk = 0.5 / Math.min(1, prevZ + speed * dt * 6);
          ctx.strokeStyle = `rgba(${s.hue}, ${alpha})`;
          ctx.lineWidth = Math.max(0.6, (1 - s.z) * 2);
          ctx.beginPath();
          ctx.moveTo(cx + s.x * w * pk, cy + s.y * h * pk);
          ctx.lineTo(x, y);
          ctx.stroke();
        } else {
          const r = Math.max(0.4, (1 - s.z) * 1.7);
          ctx.fillStyle = `rgba(${s.hue}, ${alpha})`;
          ctx.fillRect(x - r / 2, y - r / 2, r, r);
        }
      }
    }

    function drawGrid(dt) {
      // Grid sits in the hero and fades away as the page scrolls.
      const fade = Math.max(0, 1 - window.scrollY / (h * 0.9));
      if (fade <= 0) return;

      const horizon = h * 0.64;
      const vpx = w / 2 + mouse.px * -60;
      const depth = h - horizon;
      gridOffset = (gridOffset + dt * (0.35 + warp * 3)) % 1;

      ctx.save();
      ctx.globalAlpha = fade;

      // horizontal lines (exponential spacing gives depth)
      const rows = 16;
      for (let i = 0; i < rows; i++) {
        const t = (i + gridOffset) / rows;
        const y = horizon + depth * t * t;
        ctx.strokeStyle = `rgba(0, 240, 255, ${t * t * 0.38})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // vertical lines converging on the vanishing point, fading in from the horizon
      const fadeIn = ctx.createLinearGradient(0, horizon, 0, h);
      fadeIn.addColorStop(0, "rgba(139, 92, 255, 0)");
      fadeIn.addColorStop(0.45, "rgba(139, 92, 255, 0.16)");
      fadeIn.addColorStop(1, "rgba(139, 92, 255, 0.32)");
      ctx.strokeStyle = fadeIn;
      const cols = 26;
      ctx.beginPath();
      for (let i = -cols; i <= cols; i++) {
        ctx.moveTo(vpx, horizon);
        ctx.lineTo(vpx + (i / cols) * w * 1.8, h);
      }
      ctx.stroke();

      // soft horizon glow (symmetric, no hard edges)
      const glow = ctx.createLinearGradient(0, horizon - 90, 0, horizon + 90);
      glow.addColorStop(0, "rgba(255, 43, 214, 0)");
      glow.addColorStop(0.5, "rgba(255, 43, 214, 0.14)");
      glow.addColorStop(1, "rgba(255, 43, 214, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, horizon - 90, w, 180);

      ctx.restore();
    }

    function drawNodes(dt) {
      if (!nodes.length) return;
      const linkDist = 120;
      const mouseDist = 180;
      for (const n of nodes) {
        n.x += n.vx * dt * 60;
        n.y += n.vy * dt * 60;
        if (n.x < 0 || n.x > w) n.vx *= -1;
        if (n.y < 0 || n.y > h) n.vy *= -1;
      }
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < linkDist) {
            ctx.strokeStyle = `rgba(0, 240, 255, ${(1 - d / linkDist) * 0.12})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        const md = Math.hypot(a.x - mouse.x, a.y - mouse.y);
        if (md < mouseDist) {
          ctx.strokeStyle = `rgba(255, 43, 214, ${(1 - md / mouseDist) * 0.55})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
          ctx.fillStyle = "rgba(255, 43, 214, 0.9)";
        } else {
          ctx.fillStyle = "rgba(0, 240, 255, 0.5)";
        }
        ctx.fillRect(a.x - 1, a.y - 1, 2, 2);
      }
    }

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      warp += (warpTarget - warp) * 0.06;
      ctx.clearRect(0, 0, w, h);
      drawGrid(dt);
      drawStars(dt);
      drawNodes(dt);
      if (running) rafId = requestAnimationFrame(frame);
    }

    function start() {
      if (running || reduceMotion) return;
      running = true;
      last = performance.now();
      rafId = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(rafId);
    }

    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener(
      "pointermove",
      (e) => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        mouse.px = e.clientX / w - 0.5;
        mouse.py = e.clientY / h - 0.5;
      },
      { passive: true }
    );
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop();
      else if (fxEnabled) start();
    });

    if (reduceMotion) frame(performance.now()); // one still frame

    return {
      start,
      stop,
      hyperdrive() {
        if (reduceMotion || !fxEnabled) return false;
        warpTarget = 1;
        setTimeout(() => (warpTarget = 0), 2200);
        return true;
      },
    };
  })();

  /* ---------------------------------------------------------------
     2. Effects switch (re-uses the nav's former theme button)
     --------------------------------------------------------------- */
  const fxButton = document.getElementById("themeToggle");

  function applyFx(on) {
    fxEnabled = on;
    body.classList.toggle("fx-off", !on);
    if (fxButton) {
      fxButton.setAttribute("aria-pressed", String(on));
      fxButton.setAttribute("aria-label", on ? "Turn visual effects off" : "Turn visual effects on");
      fxButton.title = on ? "Visual effects: on" : "Visual effects: off";
    }
    if (canvasFx) (on ? canvasFx.start : canvasFx.stop)();
    try {
      localStorage.setItem("portfolioFx", on ? "on" : "off");
    } catch (_e) {
      /* ignore */
    }
  }

  if (fxButton) fxButton.addEventListener("click", () => applyFx(!fxEnabled));
  applyFx(fxEnabled);

  /* ---------------------------------------------------------------
     3. HUD clock + scroll progress
     --------------------------------------------------------------- */
  const clockEl = document.getElementById("hudClock");
  if (clockEl) {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kuala_Lumpur",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    const tick = () => (clockEl.textContent = fmt.format(new Date()));
    tick();
    setInterval(tick, 1000);
  }

  const progressEl = document.getElementById("scrollProgress");
  if (progressEl) {
    let queued = false;
    const update = () => {
      queued = false;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progressEl.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
    };
    window.addEventListener(
      "scroll",
      () => {
        if (!queued) {
          queued = true;
          requestAnimationFrame(update);
        }
      },
      { passive: true }
    );
    update();
  }

  /* ---------------------------------------------------------------
     4. Card spotlight, project tilt, magnetic buttons
     --------------------------------------------------------------- */
  if (finePointer) {
    const spotSelector =
      ".timeline-content, .skill-card, .project-card, .reference-card, .contact-form-wrapper, .contact-info-wrapper";

    document.addEventListener(
      "pointermove",
      (e) => {
        const card = e.target.closest && e.target.closest(spotSelector);
        if (!card) return;
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${e.clientX - r.left}px`);
        card.style.setProperty("--my", `${e.clientY - r.top}px`);
      },
      { passive: true }
    );

    const grid = document.getElementById("projectsGrid");
    if (grid && !reduceMotion) {
      grid.addEventListener(
        "pointermove",
        (e) => {
          if (!fxEnabled) return;
          const card = e.target.closest(".project-card");
          if (!card) return;
          const r = card.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width - 0.5;
          const y = (e.clientY - r.top) / r.height - 0.5;
          card.style.transform = `perspective(900px) rotateX(${(-y * 7).toFixed(2)}deg) rotateY(${(x * 9).toFixed(2)}deg) translateY(-4px)`;
        },
        { passive: true }
      );
      grid.addEventListener("pointerout", (e) => {
        const card = e.target.closest(".project-card");
        if (card && !card.contains(e.relatedTarget)) card.style.transform = "";
      });
    }

    if (!reduceMotion) {
      document.querySelectorAll(".magnetic").forEach((el) => {
        el.addEventListener("pointermove", (e) => {
          if (!fxEnabled) return;
          const r = el.getBoundingClientRect();
          const dx = e.clientX - (r.left + r.width / 2);
          const dy = e.clientY - (r.top + r.height / 2);
          el.style.translate = `${dx * 0.22}px ${dy * 0.32}px`;
        });
        el.addEventListener("pointerleave", () => {
          el.style.translate = "";
        });
      });
    }
  }

  /* ---------------------------------------------------------------
     5. Click ripple
     --------------------------------------------------------------- */
  if (!reduceMotion) {
    document.addEventListener("pointerdown", (e) => {
      if (!fxEnabled || e.target.closest("canvas, .tictactoe-board, .damhaji-board")) return;
      const ring = document.createElement("span");
      ring.className = "fx-ring";
      ring.style.left = `${e.clientX}px`;
      ring.style.top = `${e.clientY}px`;
      body.appendChild(ring);
      ring.addEventListener("animationend", () => ring.remove());
    });
  }

  /* ---------------------------------------------------------------
     6. Decoding section headings
     --------------------------------------------------------------- */
  const GLYPHS = "!<>-_\\/[]{}=+*^?#01ABCDEFXYZ";
  const scrambleState = new WeakMap();

  function scramble(el) {
    const finalText = el.textContent;
    const token = (scrambleState.get(el)?.token || 0) + 1;
    scrambleState.set(el, { token, revealed: true });
    if (reduceMotion || !fxEnabled) return;

    const duration = 650 + finalText.length * 18;
    const start = performance.now();
    const step = (now) => {
      if (scrambleState.get(el)?.token !== token) return;
      const p = Math.min(1, (now - start) / duration);
      const settled = Math.floor(p * finalText.length);
      let out = finalText.slice(0, settled);
      for (let i = settled; i < finalText.length; i++) {
        out += finalText[i] === " " ? " " : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
      if (p < 1) requestAnimationFrame(step);
      else el.textContent = finalText;
    };
    requestAnimationFrame(step);
  }

  const headings = document.querySelectorAll(".section-header h2");
  const headingObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          scramble(entry.target);
          headingObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.6 }
  );
  headings.forEach((h) => headingObserver.observe(h));

  // script.js rewrites headings on language change; its click handler runs
  // first, so by the time this one runs the new text is already in place.
  const langBtn = document.getElementById("langToggle");
  if (langBtn) {
    langBtn.addEventListener("click", () => {
      headings.forEach((h) => {
        const state = scrambleState.get(h);
        if (state?.revealed) scramble(h);
      });
    });
  }

  /* ---------------------------------------------------------------
     7. Command console (Ctrl/⌘ + K or "/")
     --------------------------------------------------------------- */
  const palette = document.getElementById("cmdPalette");
  const input = document.getElementById("cmdInput");
  const list = document.getElementById("cmdList");
  const output = document.getElementById("cmdOutput");
  const trigger = document.getElementById("cmdTrigger");

  if (palette && input && list && output) {
    const goTo = (id) => () => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    };
    const clickEl = (selector) => () => document.querySelector(selector)?.click();
    const openHref = (selector) => () => {
      const a = document.querySelector(selector);
      if (a) window.open(a.href, "_blank", "noopener");
    };

    const commands = [
      { name: "home", icon: "fa-house", hint: "go", run: goTo("home") },
      { name: "experience", icon: "fa-briefcase", hint: "go", run: goTo("experience") },
      {
        name: "education",
        icon: "fa-user-graduate",
        hint: "go",
        run: () => {
          document.querySelector('.tab-btn[data-tab="education"]')?.click();
          goTo("experience")();
        },
      },
      { name: "tools", icon: "fa-screwdriver-wrench", hint: "go", run: goTo("tools") },
      { name: "projects", icon: "fa-diagram-project", hint: "go", run: goTo("projects") },
      { name: "references", icon: "fa-address-book", hint: "go", run: goTo("contact") },
      { name: "draw", icon: "fa-signature", hint: "go", run: () => document.getElementById("signaturePad")?.scrollIntoView({ behavior: "smooth", block: "center" }) },
      { name: "fight", icon: "fa-gamepad", hint: "play a game", keep: false, run: clickEl("#openTicTacToe") },
      { name: "email", icon: "fa-envelope", hint: "open", run: openHref(".hero-buttons .btn-primary") },
      { name: "linkedin", icon: "fa-link", hint: "open", run: openHref('.social-btn[aria-label="LinkedIn"]') },
      { name: "github", icon: "fa-code-branch", hint: "open", run: openHref('.social-btn[aria-label="GitHub"]') },
      { name: "youtube", icon: "fa-play", hint: "open", run: openHref('.social-btn[aria-label="YouTube"]') },
      { name: "lang", icon: "fa-language", hint: "EN ⇄ BM", keep: true, run: () => { clickEl("#langToggle")(); print(`language → ${document.documentElement.lang === "ms" ? "Bahasa Melayu" : "English"}`); } },
      { name: "fx", icon: "fa-wand-magic-sparkles", hint: "effects on/off", keep: true, run: () => { applyFx(!fxEnabled); print(`visual effects: ${fxEnabled ? "ON" : "OFF"}`); } },
      { name: "hyperdrive", icon: "fa-rocket", hint: "engage", run: () => canvasFx?.hyperdrive() },
      { name: "whoami", icon: "fa-id-badge", hint: "info", keep: true, run: () => print("Arif Azinuddin — Project Manager cum System Analyst @ Treom.\nBCS (Software Engineering), UTHM · CGPA 3.89 · Vice-Chancellor's Award.") },
      { name: "help", icon: "fa-circle-question", hint: "list", keep: true, run: () => print("commands: " + commands.map((c) => c.name).join(", ") + "\nsecret: sudo hire arif") },
    ];

    let filtered = commands;
    let active = 0;
    let lastFocus = null;

    function print(text) {
      output.textContent = text;
    }

    function render() {
      const q = input.value.trim().toLowerCase();
      filtered = q ? commands.filter((c) => c.name.includes(q) || c.hint.includes(q)) : commands;
      active = Math.min(active, Math.max(0, filtered.length - 1));
      list.innerHTML = filtered
        .map(
          (c, i) =>
            `<li role="option" data-i="${i}" class="${i === active ? "is-active" : ""}" aria-selected="${i === active}">` +
            `<i class="fa-solid ${c.icon}"></i>${c.name}<small>${c.hint}</small></li>`
        )
        .join("");
      list.querySelector(".is-active")?.scrollIntoView({ block: "nearest" });
    }

    function open() {
      lastFocus = document.activeElement;
      palette.hidden = false;
      input.value = "";
      output.textContent = "";
      active = 0;
      render();
      input.focus();
    }

    function close() {
      palette.hidden = true;
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    function execute(cmd) {
      const raw = input.value.trim().toLowerCase();
      if (raw.replace(/\s+/g, " ") === "sudo hire arif") {
        print("[sudo] access granted ✓  opening secure channel…");
        setTimeout(() => {
          openHref(".hero-buttons .btn-primary")();
          close();
        }, 900);
        return;
      }
      if (!cmd) {
        print(`command not found: ${raw || "(empty)"} — type 'help'`);
        return;
      }
      cmd.run();
      if (!cmd.keep) close();
      else {
        input.value = "";
        render();
      }
    }

    input.addEventListener("input", () => {
      active = 0;
      output.textContent = "";
      render();
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        active = (active + 1) % Math.max(1, filtered.length);
        render();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        active = (active - 1 + filtered.length) % Math.max(1, filtered.length);
        render();
      } else if (e.key === "Enter") {
        e.preventDefault();
        const exact = commands.find((c) => c.name === input.value.trim().toLowerCase());
        execute(exact || filtered[active]);
      } else if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    });

    list.addEventListener("click", (e) => {
      const li = e.target.closest("li");
      if (li) execute(filtered[Number(li.dataset.i)]);
    });

    palette.addEventListener("click", (e) => {
      if (e.target === palette) close();
    });

    if (trigger) trigger.addEventListener("click", open);

    document.addEventListener("keydown", (e) => {
      const typing = e.target.closest && e.target.closest("input, textarea, [contenteditable]");
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        palette.hidden ? open() : close();
      } else if (e.key === "/" && !typing && palette.hidden) {
        e.preventDefault();
        open();
      }
    });

    // Show the right modifier key on the nav hint
    const kbd = trigger?.querySelector("kbd");
    if (kbd && !/Mac|iPhone|iPad/.test(navigator.platform)) kbd.textContent = "Ctrl K";
  }

  /* ---------------------------------------------------------------
     8. Console greeting
     --------------------------------------------------------------- */
  console.log(
    "%c> SYSTEM ONLINE%c  press Ctrl/⌘ + K on the page to open the command console.",
    "color:#00f0ff;font-weight:700;font-family:monospace",
    "color:#9aa;font-family:monospace"
  );
})();
