/* liquid-glass.js — rim lens (refraksi + dispersi), adaptasi ke background, dan setting tint.
 *
 * Pemakaian:
 *   LiquidGlass.init({ source: document.querySelector('#bg-img') });   // <img> atau <canvas>
 *   LiquidGlass.init();                                                // tanpa source: ink dari tema + tint dense
 *   LiquidGlass.setTint(1, 1);                                         // (light, dark), 0–1.5
 *   LiquidGlass.refresh();                                             // panggil jika background berubah
 *
 * source: elemen <img> / <canvas> yang dipakai sebagai background fixed full-viewport (cover).
 * Jika cross-origin (canvas tainted) atau video, otomatis fallback ke tema + tint dense.
 */
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const root = document.documentElement;
  const lensOK = !!(window.CSS && CSS.supports('backdrop-filter', 'url(#a)')) && /(?:Chrome|Chromium|Edg)\//.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);
  const maps = {};
  let uid = 0, opts = {}, surfaces = [], sampler = null, sctx = null;
  const tint = { light: 1, dark: 1 };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  const isDark = () => root.dataset.theme === 'dark';

  /* ---------- 1. Rim lens ---------- */
  // Displacement map: R = geser horizontal, G = vertikal, 128 = nol. Hanya rim yang membengkok.
  function makeMap(w, h, r, rim) {
    const key = [w, h, r, rim].join();
    if (maps[key]) return maps[key];
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), im = x.createImageData(w, h), D = im.data;
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const dx = px + .5 - w / 2, dy = py + .5 - h / 2;
      const qx = Math.abs(dx) - (w / 2 - r), qy = Math.abs(dy) - (h / 2 - r);
      let d, nx = 0, ny = 0;
      if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); d = r - l; nx = qx / l; ny = qy / l; }   // sudut membulat
      else { d = r - Math.max(qx, qy); if (qx > qy) nx = 1; else ny = 1; }                          // sisi lurus
      let R = 128, G = 128;
      if (d < rim) {
        const m = Math.pow(1 - Math.max(d, 0) / rim, 2.6) * 127;   // 1.1*rim*(1-d/rim)^2.6, dinormalisasi
        R = 128 - nx * Math.sign(dx) * m;                          // lihat ke arah dalam
        G = 128 - ny * Math.sign(dy) * m;
      }
      const i = (py * w + px) * 4; D[i] = R; D[i + 1] = G; D[i + 2] = 128; D[i + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return (maps[key] = c.toDataURL());
  }

  async function lens(el) {
    if (!lensOK) return;
    const b = el.getBoundingClientRect(), w = Math.round(b.width), h = Math.round(b.height);
    if (Math.min(w, h) < 32 || el.hasAttribute('data-nolens')) return;   // terlalu kecil
    const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, Math.min(w, h) / 2);
    const rim = Math.max(4, Math.min(44, Math.min(w, h) / 3.5)), S = 2 * 1.8 * rim; //S untuk parameter refraksi dan pembagi untuk lebar area refraksi di tepi kaca
    const url = makeMap(w, h, r, rim), img = new Image(); img.src = url;
    try { await img.decode(); } catch (e) { return; }                    // tunggu decode dulu
    if (!el._svg) {
      const id = 'lg' + (uid++), svg = el._svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('width', 0); svg.setAttribute('height', 0);
      svg.style.cssText = 'position:absolute;pointer-events:none';
      // dispersi: merah +15%, biru -15%, tiap pass dikunci ke channel-nya lalu digabung dengan screen
      const ch = [['1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0', 1.15], ['0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0', 1], ['0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0', .85]];
      svg.innerHTML = `<filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" color-interpolation-filters="sRGB"><feImage result="m" x="0" y="0"/>` +
        ch.map((c, i) => `<feDisplacementMap in="SourceGraphic" in2="m" xChannelSelector="R" yChannelSelector="G" result="d${i}"/><feColorMatrix in="d${i}" type="matrix" values="${c[0]}" result="c${i}"/>`).join('') +
        `<feBlend in="c0" in2="c1" mode="screen" result="rg"/><feBlend in="rg" in2="c2" mode="screen"/></filter>`;
      document.body.appendChild(svg); el._id = id; el._ch = ch;
    }
    const f = el._svg.firstChild; f.setAttribute('width', w); f.setAttribute('height', h);
    const fi = f.querySelector('feImage'); fi.setAttribute('href', url); fi.setAttribute('width', w); fi.setAttribute('height', h);
    f.querySelectorAll('feDisplacementMap').forEach((m, i) => m.setAttribute('scale', (S * el._ch[i][1]).toFixed(1)));
    el.style.setProperty('--lens', `url(#${el._id})`);
  }

  /* ---------- 2. Adaptasi ke background ---------- */
  function drawSource() {
    const s = opts.source; if (!s) return false;
    const W = innerWidth, H = innerHeight;
    if (!sampler) { sampler = document.createElement('canvas'); sctx = sampler.getContext('2d', { willReadFrequently: true }); }
    sampler.width = W; sampler.height = H;
    const sw = s.naturalWidth || s.width, sh = s.naturalHeight || s.height; if (!sw) return false;
    const k = Math.max(W / sw, H / sh);                                   // cover
    sctx.drawImage(s, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k);
    try { sctx.getImageData(0, 0, 1, 1); return true; } catch (e) { return false; }   // tainted -> false
  }
  const lum = (r, g, b) => (.299 * r + .587 * g + .114 * b) / 255;
  function stats(el) {
    const r = el.getBoundingClientRect(), pts = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) {            // grid 5 x 3
      const x = Math.min(sampler.width - 1, Math.max(0, r.left + (i + .5) / 5 * r.width));
      const y = Math.min(sampler.height - 1, Math.max(0, r.top + (j + .5) / 3 * r.height));
      const d = sctx.getImageData(x | 0, y | 0, 1, 1).data;
      pts.push({ l: lum(d[0], d[1], d[2]), ch: (Math.max(d[0], d[1], d[2]) - Math.min(d[0], d[1], d[2])) / 255 });
    }
    pts.sort((a, b) => a.l - b.l);
    const m = pts.slice(2, 13);                                           // buang 2 tergelap + 2 tercerah
    return { l: m.reduce((s, p) => s + p.l, 0) / m.length, ch: m.reduce((s, p) => s + p.ch, 0) / m.length, tex: pts[14].l - pts[0].l };
  }
  function adapt() {
    const dark = isDark(), ok = drawSource(), rows = {};
    surfaces.forEach(el => { const k = el.dataset.row || el; (rows[k] = rows[k] || []).push(el); });   // satu row = satu keputusan
    for (const k in rows) {
      const g = rows[k].map(el => ({ el, s: ok ? stats(el) : null }));
      const was = g[0].el.dataset.ink || store.get('lg-ink-' + k) || 'dark';
      const L = ok ? g.reduce((a, o) => a + o.s.l, 0) / g.length : .5;
      const lightInk = dark || (ok ? (was === 'light' ? L < .55 : L < .45) : false);   // hysteresis ±0.05
      g.forEach(({ el, s }) => {
        el.dataset.ink = lightInk ? 'light' : 'dark';
        if (!s) { el.style.setProperty('--density', 1); el.style.setProperty('--sat', 1); return; }  // fallback: tint dense
        const close = lightInk ? s.l : 1 - s.l;
        const d = Math.min(1, Math.max(0, .55 * close + .7 * s.tex + .3 * s.ch));
        el.style.setProperty('--density', d.toFixed(3));
        el.style.setProperty('--sat', Math.max(.45, 1 - .75 * s.ch).toFixed(3));
      });
      store.set('lg-ink-' + k, lightInk ? 'light' : 'dark');
    }
  }

  /* ---------- 3. Setting tint ---------- */
  function applyTint() { root.style.setProperty('--tintk', tint[isDark() ? 'dark' : 'light']); }
  function setTint(light, dark) {
    if (light != null) tint.light = light; if (dark != null) tint.dark = dark;
    store.set('lg-tint', JSON.stringify(tint)); applyTint();
  }

  /* ---------- init ---------- */
  function refresh() { adapt(); applyTint(); }
  function init(o = {}) {
    opts = o;
    try { Object.assign(tint, JSON.parse(store.get('lg-tint') || '{}')); } catch (e) {}
    surfaces = [...document.querySelectorAll(o.selector || '.glass')];
    const ro = new ResizeObserver(es => es.forEach(e => lens(e.target)));
    surfaces.forEach(el => ro.observe(el));
    new MutationObserver(refresh).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(refresh, 120); });
    if (o.source && o.source.tagName === 'IMG' && !o.source.complete) o.source.addEventListener('load', refresh);
    refresh();
  }
  window.LiquidGlass = { init, refresh, setTint };
})();
