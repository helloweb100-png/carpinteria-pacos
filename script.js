/* =========================================================
   Carpintería Pacos — «La veta que se abre»
   Un solo listener scroll/resize → rAF → update() de cada módulo.
   Cada módulo va en try/catch: si uno falla, nada queda vacío.
   ========================================================= */

/* ÚNICO lugar donde vive el número de WhatsApp (formato 52 + 10 dígitos).
   Si queda vacío, el botón flotante, los CTA y el envío se ocultan. */
const WHATSAPP = "525518131221";

(function () {
  'use strict';

  const doc = document.documentElement;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeInOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const safe = (name, fn) => { try { return fn(); } catch (e) { console.warn('[pacos] módulo', name, e); } };

  let vw = innerWidth, vh = innerHeight;
  const updaters = [];   // se ejecutan en scroll/resize (1 rAF compartido)
  const resizers = [];   // se ejecutan solo en resize
  const ticks = [];      // bucle continuo (efectos con el tiempo)
  const readyCbs = [];   // al terminar el cargador
  let lenis = null;
  let rafPending = false;

  function runUpdate() {
    rafPending = false;
    vw = innerWidth; vh = innerHeight;
    for (const fn of updaters) safe('update', fn);
  }
  function schedule() { if (!rafPending) { rafPending = true; requestAnimationFrame(runUpdate); } }
  addEventListener('scroll', schedule, { passive: true });
  let rzT;
  addEventListener('resize', () => {
    vw = innerWidth; vh = innerHeight;
    clearTimeout(rzT);
    rzT = setTimeout(() => { resizers.forEach(fn => safe('resize', fn)); schedule(); }, 120);
    schedule();
  });
  (function loop(now) {
    for (const fn of ticks) safe('tick', () => fn(now));
    requestAnimationFrame(loop);
  })(performance.now());

  /* ---------- WhatsApp ---------- */
  const waUrl = m => 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(m);
  function bindWA(el) {
    const m = el.getAttribute('data-wa');
    if (m == null || !WHATSAPP) return;
    el.href = waUrl(m); el.target = '_blank'; el.rel = 'noopener';
  }
  safe('wa', () => {
    if (!WHATSAPP) doc.classList.add('no-wa');
    else $$('[data-wa]').forEach(bindWA);
  });

  /* ---------- Utilidad: ejecutar una vez al entrar a la ventana (por geometría) ---------- */
  function onceVisible(el, fn) {
    if (!el) return;
    let done = false;
    updaters.push(() => {
      if (done) return;
      const r = el.getBoundingClientRect();
      if (r.top < vh * .9 && r.bottom > 0) { done = true; fn(); }
    });
  }

  /* =========================================================
     CARGADOR
     ========================================================= */
  let finished = false;
  function finishLoader() {
    if (finished) return; finished = true;
    const el = $('#loader'); if (el) el.remove();
    doc.classList.remove('is-loading');
    doc.classList.add('is-ready');
    if (lenis) lenis.start();
    readyCbs.forEach(fn => safe('ready', fn));
    schedule();
  }
  safe('loader', () => {
    const el = $('#loader'), cnt = $('#loaderCount');
    if (!el) { finishLoader(); return; }
    const D = reduce ? 400 : 1600, t0 = performance.now();
    (function step(t) {
      if (finished) return;
      const p = clamp((t - t0) / D, 0, 1);
      if (cnt) cnt.textContent = String(Math.round(easeOut(p) * 100)).padStart(3, '0');
      if (p < 1) requestAnimationFrame(step);
      else { el.classList.add('is-open'); setTimeout(finishLoader, reduce ? 50 : 700); }
    })(t0);
  });
  setTimeout(finishLoader, 2400); // respaldo por tiempo

  /* =========================================================
     SMOOTH SCROLL (Lenis) — solo puntero fino y sin reduced-motion
     ========================================================= */
  safe('lenis', () => {
    if (reduce || !fine || !window.Lenis) return;
    lenis = new window.Lenis({ lerp: .085, smoothWheel: true });
    lenis.on('scroll', schedule);
    if (!finished) lenis.stop();
    (function raf(t) { lenis.raf(t); requestAnimationFrame(raf); })(performance.now());
  });

  /* ---------- Anclas ---------- */
  safe('anchors', () => {
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href');
      if (id.length < 2) return;
      const target = $(id);
      if (!target) return;
      e.preventDefault();
      closeMenu();
      if (lenis) lenis.scrollTo(target, { offset: -56, duration: 1.7 });
      else target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
  });

  /* =========================================================
     REVELADO + RESPALDO POR GEOMETRÍA
     ========================================================= */
  const revealEls = $$('[data-reveal]');
  safe('reveal', () => {
    const show = el => el.classList.add('is-in');
    let io = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(entries => {
        entries.forEach(en => { if (en.isIntersecting) { show(en.target); io.unobserve(en.target); } });
      }, { threshold: .12, rootMargin: '0px 0px -8% 0px' });
    }
    revealEls.forEach(el => (io ? io.observe(el) : show(el)));
    const geo = () => revealEls.forEach(el => {
      if (el.classList.contains('is-in')) return;
      const r = el.getBoundingClientRect();
      if (r.top < vh * .96 && r.bottom > 0) show(el);
    });
    updaters.push(geo);
    setTimeout(geo, 2000); setTimeout(geo, 4000);
    addEventListener('load', geo);
  });

  /* =========================================================
     HEADER · TEMA · NAV ACTIVA · PROGRESO · MENÚ
     ========================================================= */
  const header = $('#header');
  function closeMenu() {
    if (!doc.classList.contains('menu-open')) return;
    doc.classList.remove('menu-open');
    const b = $('#burger'), m = $('#menu');
    if (b) { b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'Abrir menú'); }
    if (m) m.setAttribute('aria-hidden', 'true');
    if (lenis && finished) lenis.start();
  }
  safe('menu', () => {
    const b = $('#burger'), m = $('#menu');
    if (!b || !m) return;
    b.addEventListener('click', () => {
      const open = !doc.classList.contains('menu-open');
      doc.classList.toggle('menu-open', open);
      b.setAttribute('aria-expanded', String(open));
      b.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
      m.setAttribute('aria-hidden', String(!open));
      if (lenis) open ? lenis.stop() : lenis.start();
    });
    addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  });

  safe('header', () => {
    const themed = $$('[data-theme]').filter(el => el !== header);
    const secs = $$('main section[id]');
    const links = $$('.nav a');
    const bar = $('.nav__bar');
    const prog = $('#progress'), ring = $('#totopRing');
    let activeLink = null;
    const moveBar = l => {
      if (!bar) return;
      if (!l) { bar.style.width = '0px'; return; }
      bar.style.width = l.offsetWidth + 'px';
      bar.style.transform = 'translateX(' + l.offsetLeft + 'px)';
    };
    links.forEach(l => {
      l.addEventListener('pointerenter', () => moveBar(l));
      l.addEventListener('pointerleave', () => moveBar(activeLink));
    });
    updaters.push(() => {
      const y = scrollY;
      header.classList.toggle('is-scrolled', y > 80);
      let th = 'dark';
      for (const s of themed) {
        const r = s.getBoundingClientRect();
        if (r.top <= 40 && r.bottom > 40) { th = s.dataset.theme; break; }
      }
      if (header.dataset.theme !== th) header.dataset.theme = th;
      let cur = null;
      for (const s of secs) {
        const r = s.getBoundingClientRect();
        if (r.top <= vh * .4 && r.bottom > vh * .4) { cur = s.id; break; }
      }
      const map = { servicios: 'servicios', puerta: 'puerta', trabajos: 'trabajos', madera: 'madera', proceso: 'proceso', contacto: 'contacto' };
      const nl = cur && map[cur] ? links.find(l => l.getAttribute('href') === '#' + map[cur]) : null;
      if (nl !== activeLink) {
        links.forEach(l => l.classList.toggle('is-active', l === nl));
        activeLink = nl; moveBar(nl);
      }
      const max = Math.max(1, doc.scrollHeight - vh);
      const p = clamp(y / max, 0, 1);
      if (prog) prog.style.transform = 'scaleX(' + p + ')';
      if (ring) ring.parentNode.style.setProperty('--tp', p.toFixed(4));
    });
    const tt = $('#totop');
    if (tt) tt.addEventListener('click', () => {
      if (lenis) lenis.scrollTo(0, { duration: 1.8 });
      else scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
  });

  /* =========================================================
     VETA VIVA (canvas) + ASERRÍN LED
     ========================================================= */
  function makeVeta(canvas, opt) {
    const ctx = canvas && canvas.getContext && canvas.getContext('2d');
    if (!ctx) return null;
    const small = innerWidth < 768;
    const nLines = small ? Math.round(opt.lines * .6) : opt.lines;
    const nParts = small ? Math.round(opt.parts * .5) : opt.parts;
    const mul = opt.alpha || 1;
    let W = 0, H = 0, grad = null, running = false, last = 0, t = 0, visible = true;
    const L = Array.from({ length: nLines }, (_, i) => ({
      a: rand(6, 22), f1: rand(.004, .009), s1: rand(.15, .4), ph: i * .55,
      b: rand(3, 10), f2: rand(.012, .02), s2: rand(.1, .3), al: rand(.05, .2), w: rand(.6, 1.4)
    }));
    const mkP = init => ({
      x: rand(0, 1), y: init ? rand(0, 1) : 1.05, r: rand(.6, 2.2), a: rand(.15, .7),
      v: rand(.012, .04), sw: rand(.3, .9), amp: rand(.01, .04), ph: rand(0, 6.28), tw: rand(.8, 2.4)
    });
    const P = Array.from({ length: nParts }, () => mkP(true));
    function size() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, 'rgba(200,149,92,0)');
      grad.addColorStop(.25, 'rgba(200,149,92,1)');
      grad.addColorStop(.75, 'rgba(232,146,58,1)');
      grad.addColorStop(1, 'rgba(200,149,92,0)');
    }
    function draw(dt) {
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = grad;
      for (let i = 0; i < L.length; i++) {
        const l = L[i], base = (i + .5) / L.length * W;
        ctx.globalAlpha = l.al * mul; ctx.lineWidth = l.w; ctx.beginPath();
        for (let y = -14; y <= H + 14; y += 14) {
          const x = base + l.a * Math.sin(y * l.f1 + t * l.s1 + l.ph) + l.b * Math.sin(y * l.f2 - t * l.s2);
          y === -14 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.fillStyle = '#FFC470';
      for (const p of P) {
        p.y -= p.v * dt;
        if (p.y < -.05) Object.assign(p, mkP(false));
        const px = (p.x + Math.sin(t * p.sw + p.ph) * p.amp) * W, py = p.y * H;
        ctx.globalAlpha = clamp(p.a * (.6 + .4 * Math.sin(t * p.tw + p.ph)), 0, 1) * mul;
        ctx.beginPath(); ctx.arc(px, py, p.r, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    function loop(ts) {
      if (!running) return;
      requestAnimationFrame(loop);
      if (ts - last < 33) return;
      const dt = Math.min(.06, (ts - last) / 1000 || .033); last = ts; t += dt; draw(dt);
    }
    function sync() {
      const want = visible && !document.hidden && !reduce;
      if (want && !running) { running = true; last = performance.now(); requestAnimationFrame(loop); }
      else if (!want) running = false;
    }
    size(); t = 6; draw(0);
    resizers.push(() => { size(); if (!running) draw(0); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(en => { visible = en[0].isIntersecting; sync(); }).observe(canvas);
    }
    document.addEventListener('visibilitychange', sync);
    sync();
    return { draw };
  }
  safe('canvas-hero', () => makeVeta($('#vetaCanvas'), { lines: 46, parts: 70 }));
  safe('canvas-contacto', () => makeVeta($('#vetaCanvas2'), { lines: 30, parts: 40, alpha: .8 }));

  /* =========================================================
     HERO: spot, portal, h1
     ========================================================= */
  safe('hero', () => {
    const hero = $('#inicio'), spot = $('#heroSpot'), leaf = $('#portalLeaf'), shade = $('#portalShade'), portal = $('#portal'), h1 = $('#heroT');
    if (!hero) return;
    let mx = 70, my = 40, tx = 70, ty = 40, px = 0, py = 0, tpx = 0, tpy = 0, hp = 0, readyAt = null, inView = true;
    readyCbs.push(() => { readyAt = performance.now(); if (h1) h1.classList.add('is-in'); });
    if (finished && !readyAt) { readyAt = performance.now(); if (h1) h1.classList.add('is-in'); }
    hero.addEventListener('pointermove', e => {
      const r = hero.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width * 100; ty = (e.clientY - r.top) / r.height * 100;
      tpx = (e.clientX / vw - .5) * 2; tpy = (e.clientY / vh - .5) * 2; touchMode = false;
    });
    let touchMode = !fine;
    updaters.push(() => {
      const r = hero.getBoundingClientRect();
      hp = clamp(-r.top / (r.height * .8), 0, 1);
      inView = r.bottom > -50 && r.top < vh;
    });
    ticks.push(now => {
      if (!inView || reduce) return;
      if (touchMode) { tx = 50 + 28 * Math.cos(now * .0003); ty = 42 + 22 * Math.sin(now * .0004); }
      mx = lerp(mx, tx, .06); my = lerp(my, ty, .06);
      spot.style.setProperty('--mx', mx.toFixed(1) + '%'); spot.style.setProperty('--my', my.toFixed(1) + '%');
      px = lerp(px, tpx, .06); py = lerp(py, tpy, .06);
      const t = readyAt ? now - readyAt : 0;
      const open = readyAt ? easeOut(clamp(t / 1800, 0, 1)) : 0;
      const breathe = open >= 1 ? Math.sin((t - 1800) / 7000 * Math.PI * 2) * 4 : 0;
      const ang = -62 * open + breathe - hp * 30;
      leaf.style.transform = 'rotateX(' + (-py * 4).toFixed(2) + 'deg) rotateY(' + (ang + px * 4).toFixed(2) + 'deg)';
      shade.style.opacity = (.25 + .6 * clamp(Math.abs(ang) / 92, 0, 1)).toFixed(2);
      portal.style.transform = 'translate3d(0,' + (-hp * 90).toFixed(1) + 'px,0)';
    });
  });

  /* =========================================================
     MANIFIESTO: scrub por palabra
     ========================================================= */
  safe('manifiesto', () => {
    const mt = $('#mText'); if (!mt) return;
    const words = mt.textContent.trim().split(/\s+/);
    mt.innerHTML = words.map(w => '<span class="w">' + w + '</span>').join(' ');
    const ws = $$('.w', mt);
    const paint = n => ws.forEach((w, i) => w.classList.toggle('on', i < n));
    if (reduce) { paint(ws.length); return; }
    let last = -1;
    updaters.push(() => {
      const r = mt.getBoundingClientRect();
      const p = clamp((vh * .85 - r.top) / (r.height + vh * .35), 0, 1);
      const n = Math.round(p * ws.length * 1.08);
      if (n !== last) { last = n; paint(n); }
    });
  });

  /* =========================================================
     SERVICIOS: vista previa flotante + clic en fila
     ========================================================= */
  safe('servicios', () => {
    const list = $('#svcs'), prev = $('#svcPrev');
    if (!list) return;
    const rows = $$('.svc', list);
    rows.forEach(r => r.addEventListener('click', e => {
      if (e.target.closest('a')) return;
      if (matchMedia('(min-width:1024px)').matches) { const a = $('.svc__cta', r); if (a) a.click(); }
    }));
    if (!prev || !fine) return;
    const imgs = $$('img', prev);
    let x = -999, y = -999, tx = 0, ty = 0, on = false;
    rows.forEach(r => {
      r.addEventListener('pointerenter', () => {
        if (!matchMedia('(min-width:1024px)').matches) return;
        imgs.forEach((im, i) => im.classList.toggle('on', i === +r.dataset.img));
        if (!on) { x = tx; y = ty; }
        on = true; prev.classList.add('is-on');
      });
    });
    list.addEventListener('pointerleave', () => { on = false; prev.classList.remove('is-on'); });
    list.addEventListener('pointermove', e => { tx = e.clientX + 36; ty = e.clientY - 170; });
    ticks.push(() => {
      if (!on && !prev.classList.contains('is-on')) return;
      const nx = lerp(x, tx, .14), ny = lerp(y, ty, .14);
      const rot = clamp((tx - nx) * .06, -8, 8);
      x = nx; y = ny;
      prev.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + rot.toFixed(2) + 'deg)';
    });
  });

  /* =========================================================
     PUERTA OCULTA (pin + clip-path en el hijo)
     ========================================================= */
  safe('puerta', () => {
    const pin = $('#pin'), stage = $('#pinStage');
    if (!pin || !stage) return;
    const t1 = $$('.pt--1', stage), t2 = $$('.pt--2', stage), t3 = $$('.pt--3', stage);
    const setStep = s => {
      t1.forEach(e => e.classList.toggle('is-on', s === 0));
      t2.forEach(e => e.classList.toggle('is-on', s === 1));
      t3.forEach(e => e.classList.toggle('is-on', s === 2));
    };
    if (reduce) { setStep(2); return; }
    let q = 0, vis = true, lastStep = -1;
    updaters.push(() => {
      const r = pin.getBoundingClientRect();
      vis = r.bottom > 0 && r.top < vh;
      const p = clamp(-r.top / Math.max(1, r.height - vh), 0, 1);
      q = easeInOut(clamp(p / .7, 0, 1));
      const ix0 = vw < 768 ? 14 : 36, s = stage.style;
      s.setProperty('--ix', (ix0 * (1 - q)).toFixed(2) + '%');
      s.setProperty('--iy', (12 * (1 - q)).toFixed(2) + '%');
      s.setProperty('--r', (32 * (1 - q)).toFixed(1) + 'px');
      s.setProperty('--sc', (1.3 - .3 * q).toFixed(3));
      s.setProperty('--ty', ((1 - q) * 5 - p * 2).toFixed(2) + '%');
      s.setProperty('--co', (1 - clamp(q * 3, 0, 1)).toFixed(2));
      s.setProperty('--led-o', (1 - clamp((q - .6) * 2.5, 0, 1)).toFixed(2));
      s.setProperty('--scrim', (.3 + .7 * q).toFixed(2));
      const step = p < .34 ? 0 : p < .68 ? 1 : 2;
      if (step !== lastStep) { lastStep = step; setStep(step); }
    });
    ticks.push(now => { if (vis && q < 1) stage.style.setProperty('--ang', ((now / 18) % 360).toFixed(1) + 'deg'); });
  });

  /* =========================================================
     TRABAJOS: galería horizontal con pin + lightbox
     ========================================================= */
  safe('galeria', () => {
    const hs = $('#hs'), track = $('#hsTrack'); if (!hs || !track) return;
    const cards = $$('.gcard', track), photos = cards.filter(c => c.dataset.i !== undefined);
    const count = $('#hsCount');
    let on = false, trackW = 0, lastIdx = 0;
    function layout() {
      const want = vw >= 768 && !reduce;
      if (want !== on) {
        on = want; doc.classList.toggle('hs-on', on);
        if (!on) { track.style.transform = ''; $$('.gcard__btn img', track).forEach(i => (i.style.transform = '')); hs.style.removeProperty('--hs-h'); }
      }
      if (on) { trackW = track.scrollWidth; hs.style.setProperty('--hs-h', Math.round(trackW - vw + vh) + 'px'); }
    }
    layout();
    resizers.push(layout);
    addEventListener('load', () => { layout(); schedule(); });
    updaters.push(() => {
      if (!on) return;
      const r = hs.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      const p = clamp(-r.top / Math.max(1, r.height - vh), 0, 1);
      track.style.transform = 'translate3d(' + (-p * (trackW - vw)).toFixed(1) + 'px,0,0)';
      hs.style.setProperty('--hp', p.toFixed(4));
      cards.forEach(c => {
        const img = $('.gcard__btn img', c); if (!img) return;
        const cr = c.getBoundingClientRect();
        const n = clamp(((cr.left + cr.width / 2) - vw / 2) / vw, -1, 1);
        img.style.transform = 'translate3d(' + (n * 8).toFixed(2) + '%,0,0)';
      });
      const idx = clamp(Math.floor(p * 6.999) + 1, 1, 7);
      if (idx !== lastIdx && count) { lastIdx = idx; count.textContent = '0' + idx + ' / 07'; }
    });

    /* Lightbox con FLIP */
    const lb = $('#lb'); if (!lb || typeof lb.showModal !== 'function') return;
    const lbImg = $('#lbImg'), lbCap = $('#lbCap');
    const items = photos.map(c => { const im = $('img', c); return { src: im.getAttribute('src'), alt: im.alt, cap: $('figcaption', c).textContent, el: im }; });
    let cur = 0;
    const show = i => { cur = (i + items.length) % items.length; const it = items[cur]; lbImg.src = it.src; lbImg.alt = it.alt; lbCap.textContent = it.cap; };
    function flip(fromEl) {
      if (reduce || !fromEl || !lbImg.animate) return;
      const go = () => {
        const a = fromEl.getBoundingClientRect(), b = lbImg.getBoundingClientRect();
        if (!b.width || !b.height) return;
        const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
        lbImg.animate([
          { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + a.width / b.width + ',' + a.height / b.height + ')', opacity: .6 },
          { transform: 'none', opacity: 1 }
        ], { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' });
      };
      (lbImg.decode ? lbImg.decode().catch(() => { }) : Promise.resolve()).then(go);
    }
    photos.forEach((c, i) => {
      const btn = $('.gcard__btn', c);
      btn.addEventListener('click', () => {
        show(i); lb.showModal(); doc.classList.add('lb-open'); if (lenis) lenis.stop();
        flip($('img', c));
      });
    });
    lb.addEventListener('close', () => { doc.classList.remove('lb-open'); if (lenis && finished) lenis.start(); });
    $('#lbX').addEventListener('click', () => lb.close());
    $('#lbP').addEventListener('click', () => { show(cur - 1); });
    $('#lbN').addEventListener('click', () => { show(cur + 1); });
    lb.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') show(cur - 1); if (e.key === 'ArrowRight') show(cur + 1); });
    lb.addEventListener('click', e => { if (e.target === lb || e.target.classList.contains('lb__fig')) lb.close(); });
    let sx = null;
    lb.addEventListener('pointerdown', e => { sx = e.clientX; });
    lb.addEventListener('pointerup', e => {
      if (sx == null) return; const dx = e.clientX - sx; sx = null;
      if (Math.abs(dx) > 60) show(cur + (dx < 0 ? 1 : -1));
    });
  });

  /* =========================================================
     MADERA: selector con revelado circular
     ========================================================= */
  safe('madera', () => {
    const sec = $('#madera'), wrap = $('#swImgs'); if (!sec || !wrap) return;
    const layers = $$('.sw__layer', wrap), opts = $$('.wood-opt', sec), lbl = $('#swLbl'), cta = $('#swCta');
    let z = 1, cur = 0, interacted = false;
    layers.forEach((l, i) => (l.style.zIndex = i === 0 ? 1 : 0));
    function select(i, user) {
      if (user) interacted = true;
      if (i === cur) return;
      cur = i;
      const o = opts[i];
      opts.forEach((b, k) => { b.classList.toggle('is-on', k === i); b.setAttribute('aria-checked', String(k === i)); });
      sec.style.setProperty('--tone', o.dataset.tone);
      if (lbl) lbl.textContent = 'Acabado · ' + o.dataset.name;
      if (cta) { cta.setAttribute('data-wa', 'Hola, me interesa un mueble en ' + o.dataset.name.toLowerCase() + '.'); bindWA(cta); }
      const L = layers[i]; L.style.zIndex = ++z;
      if (!reduce && L.animate) L.animate(
        [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(150% at 50% 50%)' }],
        { duration: 1000, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    opts.forEach((b, i) => {
      b.addEventListener('click', () => select(i, true));
      b.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); const n = (cur + 1) % opts.length; select(n, true); opts[n].focus(); }
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); const n = (cur - 1 + opts.length) % opts.length; select(n, true); opts[n].focus(); }
      });
    });
    if (!reduce) setInterval(() => {
      if (interacted) return;
      const r = sec.getBoundingClientRect();
      if (r.top < vh * .7 && r.bottom > vh * .3) select((cur + 1) % opts.length, false);
    }, 5000);
  });

  /* =========================================================
     RESTAURACIÓN: tarjetas apiladas
     ========================================================= */
  safe('restauracion', () => {
    const cards = $$('#stack .stk'); if (cards.length < 2) return;
    updaters.push(() => {
      cards.forEach((c, i) => {
        const inner = c.firstElementChild;
        if (i === cards.length - 1) return;
        const next = cards[i + 1].getBoundingClientRect();
        const top = 104 + i * 74, h = c.offsetHeight || 1;
        const q = clamp(1 - (next.top - top) / h, 0, 1);
        inner.style.transform = 'scale(' + (1 - .04 * q).toFixed(4) + ')';
        inner.style.opacity = (1 - .4 * q).toFixed(3);
      });
    });
  });

  /* =========================================================
     PROCESO: tubo LED
     ========================================================= */
  safe('proceso', () => {
    const steps = $('#steps'); if (!steps) return;
    const items = $$('.step', steps), photo = $('#stepsPhoto');
    updaters.push(() => {
      const r = steps.getBoundingClientRect();
      steps.style.setProperty('--tp', clamp((vh * .6 - r.top) / r.height, 0, 1).toFixed(4));
      items.forEach(s => s.classList.toggle('lit', s.getBoundingClientRect().top + 30 < vh * .6));
      if (photo && !reduce) {
        const pr = photo.getBoundingClientRect();
        const c = clamp((pr.top + pr.height / 2 - vh / 2) / vh, -1, 1);
        photo.style.setProperty('--py', (-(c + 1) / 2 * 12).toFixed(2) + '%');
      }
    });
  });

  /* =========================================================
     BENTO: tilt 3D + foco + máquina de escribir
     ========================================================= */
  safe('bento', () => {
    if (fine && !reduce) {
      $$('.bx__in').forEach(c => {
        c.addEventListener('pointermove', e => {
          if (vw < 1024) return;
          const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
          c.style.setProperty('--ry', ((x - .5) * 12).toFixed(2) + 'deg');
          c.style.setProperty('--rx', (-(y - .5) * 12).toFixed(2) + 'deg');
          c.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); c.style.setProperty('--my', (y * 100).toFixed(1) + '%');
        });
        c.addEventListener('pointerleave', () => { c.style.setProperty('--ry', '0deg'); c.style.setProperty('--rx', '0deg'); });
      });
    }
    const tp = $('#typed'); if (!tp || reduce) return;
    const phrase = tp.textContent; let vis = false;
    const box = $('.bx--d');
    updaters.push(() => { const r = box.getBoundingClientRect(); vis = r.top < vh && r.bottom > 0; });
    let i = 0, dir = 1, wait = 0;
    (function type() {
      if (!vis) { setTimeout(type, 400); return; }
      if (wait > 0) { wait--; setTimeout(type, 100); return; }
      i += dir; tp.textContent = phrase.slice(0, i);
      if (i >= phrase.length) { dir = -1; wait = 18; }
      else if (i <= 0) { dir = 1; wait = 6; }
      setTimeout(type, dir === 1 ? 65 : 28);
    })();
    tp.textContent = '';
  });

  /* =========================================================
     HORARIO EN VIVO
     ========================================================= */
  safe('horario', () => {
    const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    function mx() {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', weekday: 'short', hour: 'numeric', hour12: false }).formatToParts(new Date());
      const wd = parts.find(p => p.type === 'weekday').value;
      let h = parseInt(parts.find(p => p.type === 'hour').value, 10); if (h === 24) h = 0;
      return { day: map[wd], h };
    }
    function paint() {
      const { day, h } = mx();
      const open = day !== 0 && h >= 8 && h < 18;
      $$('[data-status-wrap]').forEach(w => w.classList.toggle('is-closed', !open));
      $$('[data-status]').forEach(s => (s.textContent = open ? 'Abierto ahora' : 'Cerrado ahora'));
      $$('.days li').forEach(li => li.classList.toggle('today', +li.dataset.day === day));
    }
    paint(); setInterval(paint, 60000);

    const clock = $('#clock'), a = $('#clkA'), b = $('#clkB');
    if (!clock || reduce) return;
    const fmt = n => String(Math.round(n)).padStart(2, '0') + ':00';
    onceVisible(clock, () => {
      const o = { a: 0, b: 0 };
      const render = () => { a.textContent = fmt(o.a); b.textContent = fmt(o.b); };
      render();
      if (window.anime) {
        window.anime({ targets: o, a: 8, b: 18, duration: 1200, easing: 'easeOutExpo', update: render, complete: () => { o.a = 8; o.b = 18; render(); } });
      } else {
        const t0 = performance.now();
        (function s(t) { const p = clamp((t - t0) / 1200, 0, 1), e = easeOut(p); o.a = 8 * e; o.b = 18 * e; render(); if (p < 1) requestAnimationFrame(s); })(t0);
      }
    });
  });

  /* =========================================================
     FORMULARIO → WHATSAPP
     ========================================================= */
  safe('formulario', () => {
    const f = $('#form'); if (!f) return;
    const nombre = $('#fNombre'), serv = $('#fServ'), eN = $('#eNombre'), eS = $('#eServ'), ok = $('#formOk'), fb = $('#formFallback');
    const mark = (inp, err, msg) => { inp.setAttribute('aria-invalid', msg ? 'true' : 'false'); err.textContent = msg || ''; };
    nombre.addEventListener('input', () => nombre.value.trim() && mark(nombre, eN, ''));
    serv.addEventListener('change', () => serv.value && mark(serv, eS, ''));
    f.addEventListener('submit', e => {
      e.preventDefault();
      const n = nombre.value.trim(), s = serv.value;
      mark(nombre, eN, n ? '' : 'Escribe tu nombre para saber cómo llamarte.');
      mark(serv, eS, s ? '' : 'Elige qué necesitas.');
      if (!n) { nombre.focus(); return; }
      if (!s) { serv.focus(); return; }
      if (!WHATSAPP) { ok.hidden = false; ok.textContent = 'El envío por WhatsApp no está disponible por ahora.'; return; }
      const mad = (f.elements.madera && f.elements.madera.value) || 'No sé';
      const msg = f.elements.mensaje.value.trim();
      const text = 'Hola, soy ' + n + '. Me interesa: ' + s + '. Madera: ' + mad + '.' + (msg ? ' ' + msg : '');
      const url = waUrl(text);
      ok.hidden = false; fb.href = url;
      const w = window.open(url, '_blank', 'noopener');
      if (!w) ok.querySelector('a').focus();
    });
  });

  /* =========================================================
     CURSOR PERSONALIZADO
     ========================================================= */
  safe('cursor', () => {
    if (!fine || reduce) return;
    const c = $('#cursor'), lab = $('#cursorLabel'); if (!c) return;
    doc.classList.add('has-cursor');
    let x = -100, y = -100, tx = -100, ty = -100;
    addEventListener('pointermove', e => { tx = e.clientX; ty = e.clientY; }, { passive: true });
    document.addEventListener('pointerover', e => {
      const el = e.target.closest && e.target.closest('[data-cursor]');
      const txt = el ? el.getAttribute('data-cursor') : '';
      lab.textContent = txt; c.classList.toggle('has-label', !!txt);
    });
    document.addEventListener('pointerleave', () => { c.style.opacity = '0'; });
    document.addEventListener('pointerenter', () => { c.style.opacity = '1'; });
    ticks.push(() => {
      x = lerp(x, tx, .2); y = lerp(y, ty, .2);
      c.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
    });
  });

  /* =========================================================
     WHATSAPP FLOTANTE: etiqueta «¿Hablamos?» una vez por sesión
     ========================================================= */
  safe('wafloat', () => {
    const w = $('#waFloat'); if (!w || !WHATSAPP) return;
    let seen = false;
    try { seen = sessionStorage.getItem('pacosTip') === '1'; } catch (e) { }
    if (seen) return;
    setTimeout(() => {
      w.classList.add('show-tip');
      try { sessionStorage.setItem('pacosTip', '1'); } catch (e) { }
      setTimeout(() => w.classList.remove('show-tip'), 5000);
    }, 6000);
  });

  /* ---------- Arranque ---------- */
  runUpdate();
  addEventListener('load', () => { runUpdate(); setTimeout(schedule, 300); });
})();
