/* ==========================================================================
   SysAdmin Portfolio — ASIX
   main.js — shared by index.html and every page in /web

   Modules (each one checks that its elements exist before running):
     1. initBinaryStream   → infinite 0/1 stream in the left sidebar canvas
     2. initSaturnOrbit    → 3D orbit of the tech badges around Saturn
     3. initContactForm    → real-time validation + simulated submission
     4. initUIEnhancements → mobile menu, header state, card spotlight,
                             image placeholders and scroll reveal

   No libraries, no frameworks: modern vanilla JavaScript only.
   ========================================================================== */

'use strict';

// Flag that JS is available (CSS uses html.js for progressive enhancement)
document.documentElement.classList.add('js');

/* --------------------------------------------------------------------------
   Shared helpers
   -------------------------------------------------------------------------- */
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const prefersReducedMotion = () => reducedMotionQuery.matches;

/** Random float in [min, max) */
const rand = (min, max) => Math.random() * (max - min) + min;

/** Frame-rate independent smoothing factor for exponential easing */
const smoothing = (rate, dt) => 1 - Math.exp(-rate * dt);

/** Runs a module and logs (instead of throwing) if it fails, so one broken
    feature never takes the rest of the page down. */
function safeInit(name, fn) {
  try {
    fn();
  } catch (error) {
    console.warn(`[portfolio] ${name} could not be initialised:`, error);
  }
}

/* ==========================================================================
   1. BINARY STREAM — <canvas id="binary-canvas">
   ========================================================================== */
function initBinaryStream() {
  const canvas = document.getElementById('binary-canvas');
  if (!canvas || !canvas.getContext) return;

  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  const sidebar = canvas.closest('.binary-sidebar') || canvas.parentElement;

  const BG = '#05070e';
  const FADE_PER_FRAME = 0.02;  // trail fade at 60fps (scaled by real dt)
  const DROPS_PER_COLUMN = 3;   // independent falling heads per column
  const BOOST_HOLD_MS = 650;    // how long the boost lasts after the last trigger

  let width = 0;
  let height = 0;
  let fontSize = 14;
  let columns = [];
  let lastTime = performance.now();
  let boost = 1;
  let boostTarget = 1;
  let lastBoostAt = 0;

  const randomBit = () => (Math.random() < 0.5 ? '0' : '1');

  function createColumn(x, startAbove = true) {
    return {
      x,
      y: startAbove ? rand(-height, 0) : rand(0, height),
      speed: rand(45, 120), // px per second
      row: -1,
      char: randomBit(),
      cyan: Math.random() < 0.18, // a few columns get a cyan tint
    };
  }

  /** Sizes the canvas for the current CSS size and devicePixelRatio (HiDPI) */
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = sidebar.clientWidth;
    height = sidebar.clientHeight;
    if (!width || !height) return;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    // Resizing resets the context state, so configure it again
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    fontSize = width < 40 ? 11 : 14;
    const colWidth = fontSize * 1.1;
    const count = Math.max(1, Math.floor(width / colWidth));
    const offset = (width - count * colWidth) / 2 + colWidth / 2;

    columns = [];
    for (let i = 0; i < count; i += 1) {
      for (let d = 0; d < DROPS_PER_COLUMN; d += 1) {
        columns.push(createColumn(offset + i * colWidth, d > 0));
      }
    }

    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);
    ctx.font = `500 ${fontSize}px "JetBrains Mono", "Fira Code", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
  }

  /** Temporarily speeds up / brightens the stream */
  function triggerBoost(amount) {
    boostTarget = Math.max(boostTarget, amount);
    lastBoostAt = performance.now();
  }

  function drawChar(col, row, color, glow = 0) {
    const y = row * fontSize;
    ctx.fillStyle = BG;
    ctx.fillRect(col.x - fontSize * 0.55, y, fontSize * 1.1, fontSize);
    ctx.shadowBlur = glow;
    ctx.shadowColor = glow ? (col.cyan ? '#38bdf8' : '#22c55e') : 'transparent';
    ctx.fillStyle = color;
    ctx.fillText(col.char, col.x, y);
    ctx.shadowBlur = 0;
  }

  function frame(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    // Boost eases back to the base rhythm once triggers stop
    if (now - lastBoostAt > BOOST_HOLD_MS) boostTarget = 1;
    boost += (boostTarget - boost) * smoothing(boostTarget > boost ? 8 : 2.5, dt);

    const motion = prefersReducedMotion() ? 0.3 : 1;
    const energy = Math.min((boost - 1) / 1.6, 1); // 0 → idle, 1 → full boost

    // Translucent wash = fading trails (time-based so it is fps independent)
    const fade = 1 - Math.pow(1 - FADE_PER_FRAME, dt * 60);
    ctx.fillStyle = `rgba(5, 7, 14, ${fade.toFixed(4)})`;
    ctx.fillRect(0, 0, width, height);

    const trailAlpha = (0.55 + energy * 0.35).toFixed(2);
    const glow = 4 + energy * 10;

    for (const col of columns) {
      col.y += col.speed * boost * motion * dt;
      const row = Math.floor(col.y / fontSize);

      if (row !== col.row) {
        // Previous head becomes a regular (dimmer) trail character
        if (col.row >= 0) {
          drawChar(col, col.row, col.cyan ? `rgba(56, 189, 248, ${trailAlpha})` : `rgba(34, 197, 94, ${trailAlpha})`);
        }
        col.row = row;
        col.char = randomBit();
      }

      // Bright head, redrawn every frame so it never fades
      if (row >= 0) {
        drawChar(col, row, col.cyan ? '#e0f2fe' : '#dcfce7', glow);
      }

      // Recycle the column once it leaves the canvas
      if (col.y > height + rand(0, height * 0.6)) {
        Object.assign(col, createColumn(col.x), { y: rand(-height * 0.5, -fontSize) });
      }
    }

    requestAnimationFrame(frame);
  }

  resize();

  // Keep it crisp on resize, zoom and layout changes (sidebar width changes per breakpoint)
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => resize()).observe(sidebar);
  } else {
    window.addEventListener('resize', resize);
  }

  // Re-apply the font once web fonts are ready
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      ctx.font = `500 ${fontSize}px "JetBrains Mono", "Fira Code", monospace`;
    });
  }

  // Dynamic detail: pointer near the sidebar or scrolling → accelerate + glow
  window.addEventListener(
    'pointermove',
    (event) => {
      if (event.clientX < width + 140) triggerBoost(2.6);
    },
    { passive: true }
  );
  window.addEventListener('scroll', () => triggerBoost(2.2), { passive: true });

  // Restart timing cleanly after the tab was hidden
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) lastTime = performance.now();
  });

  requestAnimationFrame(frame);
}

/* ==========================================================================
   2. SATURN ORBIT — .saturn-stage / .saturn-ring / .tech-badge / #tech-info
   ========================================================================== */
function initSaturnOrbit() {
  const stage = document.querySelector('.saturn-stage');
  const ring = stage && stage.querySelector('.saturn-ring');
  if (!ring) return;

  // Badges are collected dynamically: adding a new <li> in the HTML is enough
  const items = Array.from(ring.querySelectorAll('.tech-badge')).map((badge) => ({
    badge,
    li: badge.closest('li') || badge,
  }));
  if (!items.length) return;

  const info = document.getElementById('tech-info');
  const defaultInfo = info ? info.textContent.trim() : '';

  const BASE_SPEED = 0.3; // radians per second
  const TWO_PI = Math.PI * 2;

  let angle = -Math.PI / 2;
  let speed = prefersReducedMotion() ? 0 : BASE_SPEED;
  let hovered = null; // item under the pointer / keyboard focus
  let active = null;  // item pinned with a click / tap
  let shown = undefined;
  let rx = 0;
  let ry = 0;
  let cosT = 1;
  let sinT = 0;
  let running = false;
  let inView = true;
  let lastTime = performance.now();

  /** Reads ring size and tilt from CSS so the layout stays CSS-driven */
  function measure() {
    rx = ring.clientWidth / 2;
    ry = ring.clientHeight / 2;
    const rawTilt = getComputedStyle(stage).getPropertyValue('--ring-tilt').trim();
    const tilt = ((parseFloat(rawTilt) || 0) * Math.PI) / 180;
    cosT = Math.cos(tilt);
    sinT = Math.sin(tilt);
  }

  /** Places every badge on the tilted ellipse for the current angle */
  function render() {
    const count = items.length;
    items.forEach((item, index) => {
      const theta = angle + (index / count) * TWO_PI;
      const ex = Math.cos(theta) * rx;
      const ey = Math.sin(theta) * ry;

      // Rotate the ellipse point by the ring tilt
      const x = ex * cosT - ey * sinT;
      const y = ex * sinT + ey * cosT;

      // depth: -1 = far side (behind the planet), +1 = near side (in front)
      const depth = Math.sin(theta);
      const t = (depth + 1) / 2;
      const scale = 0.7 + t * 0.32;
      const isFocused = item === hovered || item === active;
      const opacity = isFocused ? 1 : 0.38 + t * 0.62;
      const zIndex = depth >= 0 ? 20 + Math.round(depth * 10) : 1 + Math.round(t * 6);

      const { style } = item.li;
      style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`;
      style.opacity = opacity.toFixed(3);
      style.zIndex = String(zIndex);
    });
  }

  /** Updates the #tech-info console (all generated text in English) */
  function showInfo(item) {
    if (!info || shown === item) return;
    shown = item;

    if (!item) {
      info.classList.remove('has-tech');
      info.textContent = defaultInfo;
      return;
    }

    const { badge } = item;
    const name = document.createElement('span');
    name.className = 'tech-info-name';
    name.textContent = badge.dataset.tech || badge.textContent.trim();

    const desc = document.createElement('span');
    desc.className = 'tech-info-desc';
    desc.textContent = badge.dataset.desc || 'No description available for this technology yet.';

    info.replaceChildren(name, desc);
    info.classList.add('has-tech');
  }

  function setActive(item) {
    if (active) {
      active.badge.classList.remove('is-active');
      active.badge.setAttribute('aria-pressed', 'false');
    }
    active = item;
    if (active) {
      active.badge.classList.add('is-active');
      active.badge.setAttribute('aria-pressed', 'true');
    }
    showInfo(hovered || active);
    if (prefersReducedMotion()) render();
  }

  function tick(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    // Smoothly brake to a stop while a badge is hovered/selected, then resume
    const target = hovered || active || prefersReducedMotion() ? 0 : BASE_SPEED;
    speed += (target - speed) * smoothing(hovered || active ? 6 : 1.8, dt);
    angle = (angle + speed * dt) % TWO_PI;

    render();

    if (inView && !document.hidden) {
      requestAnimationFrame(tick);
    } else {
      running = false;
    }
  }

  function start() {
    if (running || prefersReducedMotion()) return;
    running = true;
    lastTime = performance.now();
    requestAnimationFrame(tick);
  }

  // ----- Interaction -----
  items.forEach((item) => {
    const { badge } = item;
    badge.setAttribute('aria-pressed', 'false');

    // Mouse / pen hover (touch is handled by click to avoid "sticky" hovers)
    badge.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      hovered = item;
      showInfo(item);
    });
    badge.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'touch' || hovered !== item) return;
      hovered = null;
      showInfo(active);
    });

    // Keyboard focus behaves like hover
    badge.addEventListener('focus', () => {
      if (!badge.matches(':focus-visible')) return;
      hovered = item;
      showInfo(item);
    });
    badge.addEventListener('blur', () => {
      if (hovered !== item) return;
      hovered = null;
      showInfo(active);
    });

    // Click / tap pins the technology; clicking it again resumes the orbit
    badge.addEventListener('click', () => {
      setActive(active === item ? null : item);
    });
  });

  // Clicking anywhere else releases the pinned technology
  document.addEventListener('click', (event) => {
    if (active && !event.target.closest('.tech-badge')) setActive(null);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && active) setActive(null);
  });

  // ----- Lifecycle: only animate while the stage is on screen -----
  measure();
  render();

  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      measure();
      render();
    }).observe(ring);
  } else {
    window.addEventListener('resize', () => {
      measure();
      render();
    });
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      inView = entries[0].isIntersecting;
      if (inView) start();
    }).observe(stage);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) start();
  });

  reducedMotionQuery.addEventListener?.('change', () => {
    if (prefersReducedMotion()) {
      speed = 0;
      render();
    } else {
      start();
    }
  });

  start();
}

/* ==========================================================================
   3. CONTACT FORM — #contact-form
   ========================================================================== */
function initContactForm() {
  const form = document.getElementById('contact-form');
  if (!form) return;

  const fields = Array.from(form.querySelectorAll('input, textarea'));
  const submitButton = form.querySelector('.btn-submit');
  const status = document.getElementById('form-status');
  const MESSAGE_MAX = 1000;

  // Field-specific error messages (English only)
  const MESSAGES = {
    name: {
      valueMissing: 'Please enter your full name.',
      tooShort: 'Your name must be at least 2 characters long.',
      patternMismatch: 'Use 2–50 letters only. Spaces, apostrophes and hyphens are allowed.',
    },
    email: {
      valueMissing: 'Please enter your email address.',
      typeMismatch: 'Please enter a valid email address, e.g. name@domain.com.',
      patternMismatch: 'Please enter a valid email address, e.g. name@domain.com.',
      doubleDot: 'The email address cannot contain consecutive dots.',
    },
    subject: {
      valueMissing: 'Please add a subject for your message.',
      tooShort: 'The subject must be at least 3 characters long.',
      patternMismatch: 'The subject must be between 3 and 80 characters long.',
    },
    message: {
      valueMissing: 'Please write a message.',
      tooShort: (length, min) => `Your message is too short: ${length}/${min} characters minimum.`,
      tooLong: `Your message is too long (maximum ${MESSAGE_MAX} characters).`,
    },
  };

  const FALLBACK = 'Please check this field.';

  const getMessage = (field, key, ...args) => {
    const entry = (MESSAGES[field.name] || {})[key];
    if (typeof entry === 'function') return entry(...args);
    return entry || field.title || FALLBACK;
  };

  /** Compiles the HTML pattern attribute once per field (with a safe fallback) */
  const patternCache = new Map();
  function patternFor(field) {
    if (!field.pattern) return null;
    if (!patternCache.has(field)) {
      let regex = null;
      try {
        regex = new RegExp(`^(?:${field.pattern})$`, 'u');
      } catch {
        regex = null; // the browser's own patternMismatch still applies
      }
      patternCache.set(field, regex);
    }
    return patternCache.get(field);
  }

  /** Returns an error message for the field, or '' when it is valid.
      Combines HTML5 constraint validation with extra JS checks. */
  function getError(field) {
    const value = field.value.trim();
    const { validity } = field;

    if (field.required && !value) return getMessage(field, 'valueMissing');

    const min = field.minLength > 0 ? field.minLength : 0;
    if (min && value.length < min) return getMessage(field, 'tooShort', value.length, min);

    if (validity.typeMismatch) return getMessage(field, 'typeMismatch');

    const regex = patternFor(field);
    if (validity.patternMismatch || (regex && !regex.test(value))) {
      return getMessage(field, 'patternMismatch');
    }

    if (field.type === 'email' && value.includes('..')) return getMessage(field, 'doubleDot');

    if (field.name === 'message' && value.length > MESSAGE_MAX) return getMessage(field, 'tooLong');

    if (!validity.valid) return field.validationMessage || FALLBACK;

    return '';
  }

  function errorElementFor(field) {
    const id = field.getAttribute('aria-describedby');
    return (id && document.getElementById(id)) || field.closest('.form-group')?.querySelector('.error-message');
  }

  /** Applies .is-valid / .is-invalid and writes the error message */
  function setState(field, error, showError = true) {
    const errorEl = errorElementFor(field);

    if (!error) {
      field.classList.remove('is-invalid');
      field.classList.add('is-valid');
      field.setAttribute('aria-invalid', 'false');
      if (errorEl) errorEl.textContent = '';
      return true;
    }

    field.classList.remove('is-valid');
    if (showError) {
      field.classList.add('is-invalid');
      field.setAttribute('aria-invalid', 'true');
      if (errorEl) errorEl.textContent = error;
    }
    return false;
  }

  function validateField(field, showError = true) {
    return setState(field, getError(field), showError);
  }

  function clearState(field) {
    field.classList.remove('is-valid', 'is-invalid');
    field.removeAttribute('aria-invalid');
    delete field.dataset.dirty;
    const errorEl = errorElementFor(field);
    if (errorEl) errorEl.textContent = '';
  }

  function setStatus(message, type) {
    if (!status) return;
    status.classList.remove('is-success', 'is-error');
    status.textContent = message;
    if (type) status.classList.add(`is-${type}`);
  }

  // ----- Real-time validation -----
  fields.forEach((field) => {
    field.addEventListener('input', () => {
      field.dataset.dirty = 'true';
      // Errors appear live once the field has been left once (or is already invalid);
      // before that we only give positive feedback so typing is not interrupted.
      const showError = field.dataset.touched === 'true' || field.classList.contains('is-invalid');
      validateField(field, showError);
      if (status && status.classList.contains('is-error')) setStatus('', null);
    });

    field.addEventListener('blur', () => {
      if (field.dataset.dirty !== 'true') return; // tabbing through empty fields is not an error yet
      field.dataset.touched = 'true';
      validateField(field, true);
    });
  });

  // ----- Submission -----
  const originalLabel = submitButton ? submitButton.textContent : '';

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    const invalid = fields.filter((field) => {
      field.dataset.touched = 'true';
      return !validateField(field, true);
    });

    if (invalid.length) {
      const summary =
        invalid.length === 1
          ? '1 field needs your attention. Please review it before sending.'
          : `${invalid.length} fields need your attention. Please review them before sending.`;
      setStatus(summary, 'error');
      invalid[0].focus();
      return;
    }

    // Simulated sending state
    const firstName = (form.elements.name?.value.trim().split(/\s+/)[0]) || 'there';
    form.setAttribute('aria-busy', 'true');
    setStatus('', null);
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.classList.add('is-loading');
      submitButton.textContent = 'Sending…';
    }

    window.setTimeout(() => {
      form.reset();
      fields.forEach(clearState);
      form.removeAttribute('aria-busy');
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.classList.remove('is-loading');
        submitButton.textContent = originalLabel;
      }
      setStatus(
        `Thanks, ${firstName}! Your message has been sent successfully. I will get back to you within 48 hours.`,
        'success'
      );
    }, 1400);
  });
}

/* ==========================================================================
   4. UI ENHANCEMENTS
   ========================================================================== */
function initUIEnhancements() {
  initMobileMenu();
  initHeaderState();
  initCardSpotlight();
  initImagePlaceholders();
  initScrollReveal();
}

/** Accessible mobile menu: aria-expanded, Escape, link click, outside click */
function initMobileMenu() {
  const toggle = document.querySelector('.nav-toggle');
  const menu = document.getElementById(toggle?.getAttribute('aria-controls') || 'nav-menu');
  if (!toggle || !menu) return;

  const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';

  function setOpen(open, { returnFocus = false } = {}) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    menu.classList.toggle('is-open', open);
    if (!open && returnFocus) toggle.focus();
  }

  setOpen(false);
  // Enable transitions only after the initial (closed) state is painted
  requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add('is-ready')));

  toggle.addEventListener('click', () => setOpen(!isOpen()));

  menu.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) setOpen(false, { returnFocus: true });
  });

  document.addEventListener('click', (event) => {
    if (isOpen() && !event.target.closest('.site-header')) setOpen(false);
  });

  // Close when switching to the desktop layout
  window.matchMedia('(min-width: 768px)').addEventListener?.('change', (event) => {
    if (event.matches) setOpen(false);
  });
}

/** Stronger header background once the page is scrolled */
function initHeaderState() {
  const header = document.querySelector('.site-header');
  if (!header) return;
  const update = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
  update();
  window.addEventListener('scroll', update, { passive: true });
}

/** jhey.dev style spotlight: --mouse-x / --mouse-y follow the pointer */
function initCardSpotlight() {
  const cards = document.querySelectorAll('.project-card');
  cards.forEach((card) => {
    card.addEventListener('pointermove', (event) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mouse-x', `${(event.clientX - rect.left).toFixed(1)}px`);
      card.style.setProperty('--mouse-y', `${(event.clientY - rect.top).toFixed(1)}px`);
    });
  });
}

/** Shows a styled placeholder when a project image is missing or fails */
function initImagePlaceholders() {
  const images = document.querySelectorAll('.project-card figure img, .project-hero-media img');

  images.forEach((img) => {
    const figure = img.closest('figure');
    if (!figure) return;

    const markMissing = () => {
      const file = (img.getAttribute('src') || '').split('/').pop() || 'image';
      figure.dataset.placeholder = file;
      figure.classList.add('is-placeholder');
    };

    if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) {
      markMissing(); // already failed before this script ran
    } else {
      img.addEventListener('error', markMissing, { once: true });
      img.addEventListener('load', () => figure.classList.remove('is-placeholder'), { once: true });
    }
  });
}

/** Smooth reveal on scroll with IntersectionObserver */
function initScrollReveal() {
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) return;

  const groups = [
    { selector: '.hero-content > *', stagger: 0.08 },
    { selector: '.saturn-stage', stagger: 0, delay: 0.2 },
    { selector: 'main > section > h1, main > section > h2, .catalog-intro, .contact-section > p', stagger: 0 },
    { selector: '.project-card', stagger: 0.08, perRow: 3 },
    { selector: '#contact-form', stagger: 0 },
    { selector: '.project-detail > :not(.btn-back), .project-specs', stagger: 0.05, max: 4 },
  ];

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
  );

  const seen = new Set();
  groups.forEach(({ selector, stagger, delay = 0, perRow, max }) => {
    document.querySelectorAll(selector).forEach((el, index) => {
      if (seen.has(el)) return;
      seen.add(el);
      let step = perRow ? index % perRow : index;
      if (max) step = Math.min(step, max);
      el.style.setProperty('--reveal-delay', `${(delay + step * stagger).toFixed(2)}s`);
      el.classList.add('reveal');
      observer.observe(el);
    });
  });
}

/* ==========================================================================
   BOOT
   ========================================================================== */
function boot() {
  safeInit('UI enhancements', initUIEnhancements);
  safeInit('Binary stream', initBinaryStream);
  safeInit('Saturn orbit', initSaturnOrbit);
  safeInit('Contact form', initContactForm);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
