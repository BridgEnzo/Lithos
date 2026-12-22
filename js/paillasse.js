/* SPDX-License-Identifier: AGPL-3.0-only — © 2026 BridgEnzo */
/*
 * Paillasse : l'échantillon 3D et les gestes du géologue.
 *   const p = Paillasse.mount(element, roche, { onTest(nomDuTest) {} });
 *   p.load(autreRoche); p.destroy();
 * Les réactions viennent des champs hcl, durete, magn et densite de la fiche.
 */
(function () {
  'use strict';
  const S = window.Specimen;
  const ic = (d) => `<svg class="ico" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONS = {
    tourner: ic('<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20.5 3v4.5H16"/>'),
    scier: ic('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="1.6"/><path d="M12 4.5 13.6 2M19.5 12l2.5 1.6M12 19.5 10.4 22M4.5 12 2 10.4M17.3 6.7l2.9-.6M17.3 17.3l.6 2.9M6.7 17.3l-2.9.6M6.7 6.7l-.6-2.9"/>'),
    mouiller: ic('<path d="M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.500 10 12 3 12 3z"/><path d="M9 15a3 3 0 0 0 3 3"/>'),
    loupe: ic('<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5.500 5.500"/>'),
    acide: ic('<path d="M9.500 3h5M10.500 3v6L5 18.500A1.700 1.700 0 0 0 6.500 21h11a1.700 1.700 0 0 0 1.500-2.500L13.500 9V3"/><path d="M8 15h8"/>'),
    ongle: ic('<path d="M7 21v-9a5 5 0 0 1 10 0v9"/><path d="M9.500 14v-2a2.500 2.500 0 0 1 5 0v2z"/>'),
    couteau: ic('<path d="M3 21 14.500 9.500M12 7l5-5c3 3 3.500 7 1 10l-1.500 1.500z"/>'),
    aimant: ic('<path d="M5 4v8a7 7 0 0 0 14 0V4h-4.500v8a2.500 2.500 0 0 1-5 0V4z"/><path d="M5 8h4.500M14.500 8H19"/>'),
    peser: ic('<path d="M12 4v16M7 20h10M4 7h16M4 7l-2.500 6h5zM20 7l-2.500 6h5z"/>')
  };
  const TOOLS = [['tourner', 'Tourner'], ['scier', 'Scier'], ['loupe', 'Loupe'], ['mouiller', 'Mouiller'], ['acide', 'Acide'], ['ongle', 'Ongle'], ['couteau', 'Couteau'], ['aimant', 'Aimant'], ['peser', 'Peser']];
  const nb = (x) => String(Math.round(x * 100) / 100).replace('.', ',');
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const LIRE = {
    acide: (r) => ({ forte: 'Effervescence vive : la roche contient de la calcite.', faible: 'Effervescence faible, parfois seulement sur la poudre.', nulle: 'Aucune réaction à l’acide dilué.' }[r.hcl]),
    ongle: (r) => (r.durete[1] <= 2.5 ? 'L’ongle la raye : dureté inférieure à 2,5.' : r.durete[0] < 2.5 ? 'L’ongle la marque par endroits : dureté proche de 2,5.' : 'L’ongle glisse : dureté supérieure à 2,5.'),
    couteau: (r) => (r.durete[1] <= 5.2 ? 'L’acier la raye : dureté inférieure à 5,5.' : r.durete[0] < 5.2 ? 'L’acier la raye par endroits : dureté variable selon les minéraux.' : 'L’acier ne la raye pas : il laisse seulement une trace grise de métal.'),
    aimant: (r) => ['L’aimant ne réagit pas.', 'L’aimant est parfois un peu attiré : elle peut contenir des minéraux magnétiques.', 'L’aimant colle : elle est riche en minéraux magnétiques.'][r.magn],
    peser: (r) => {
      const [a, b] = r.densite, kg = a === b ? nb(a) : nb(a) + ' à ' + nb(b);
      return `Un cube de 10 cm pèse ${kg} kg. ` + (b < 1 ? 'Elle flotte sur l’eau.' : a >= 2.9 ? 'Nettement plus lourde qu’un granite.' : b <= 2.3 ? 'Plus légère qu’un granite.' : 'Un granite pèse environ 2,65 kg.');
    }
  };

  function mount(el, rock, opt) {
    opt = opt || {};
    el.innerHTML = `
      <div class="pail-vue" tabindex="0" role="application" aria-label="Échantillon en 3D. Flèches du clavier pour tourner.">
        <img class="pail-poster" alt="" draggable="false"><canvas class="pail-gl"></canvas><canvas class="pail-2d"></canvas><div class="pail-lens" hidden></div>
      </div>
      <p class="pail-dit" aria-live="polite"></p>
      <label class="pail-scie" hidden><span>Profondeur de coupe</span><input type="range" min="0" max="100" value="0" aria-label="Profondeur de coupe"></label>
      <div class="pail-outils" role="toolbar" aria-label="Outils">${TOOLS.map(([k, t]) => `<button type="button" data-t="${k}" aria-pressed="${k === 'tourner'}">${ICONS[k]}<span>${t}</span></button>`).join('')}</div>`;
    const q = (s) => el.querySelector(s);
    const vue = q('.pail-vue'), poster = q('.pail-poster'), glc = q('.pail-gl'), fx = q('.pail-2d'), dit = q('.pail-dit'), scie = q('.pail-scie'), range = scie.querySelector('input'), lensEl = q('.pail-lens');
    const c2 = fx.getContext('2d');
    let spec = null;
    try { spec = S && S.create(glc); } catch (e) { spec = null; }
    let r = rock, tool = 'tourner', rot = null, cut = 0, wet = 0, wetTo = 0, lens = null, dead = false, raf = 0, quality = 0.6, fast = false, vx = 0, vy = 0, intro = 0, stillT = 0;
    let bubbles = [], marks = [], magnet = null, fxRaf = 0;

    function size(scale) {
      const w = vue.clientWidth, h = vue.clientHeight; if (!w || !h) return;
      const d = Math.min(window.devicePixelRatio || 1, 2) * scale, cap = Math.min(1, Math.sqrt(1100000 / (w * h * d * d)));
      const W = Math.max(2, Math.round(w * d * cap)), H = Math.max(2, Math.round(h * d * cap));
      if (glc.width !== W || glc.height !== H) { glc.width = W; glc.height = H; }
    }
    function paint(moving) {
      if (!spec || dead) return;
      size(moving ? quality : 1);
      const mn = Math.min(vue.clientWidth, vue.clientHeight);
      const L = lens ? [(lens[0] * 2 - vue.clientWidth) / mn, -(lens[1] * 2 - vue.clientHeight) / mn, 0.42, 5] : null;
      const t0 = performance.now();
      spec.draw({ rot, cut, wet, lens: L });
      if (moving) { // la lecture force le GPU à finir : on adapte la finesse à l'appareil
        spec.hit(1, 1); const ms = performance.now() - t0;
        if (ms > 26) quality = Math.max(0.22, quality * 0.85); else if (ms < 11) quality = Math.min(1, quality * 1.06);
      }
      if (!fast) { fast = true; poster.style.visibility = 'hidden'; }
    }
    function frame() {
      raf = 0; if (dead) return;
      let go = false;
      if (intro > 0) { const k = 1 - intro, e = 1 - Math.pow(1 - k, 3); rot = S.mul(spec.pose, S.ry((1 - e) * -1.1)); intro = Math.max(0, intro - 1 / 55); go = true; if (!intro) rot = spec.pose.slice(); }
      if (Math.abs(vx) + Math.abs(vy) > 0.0015 && !drag) { rot = S.mul(S.mul(S.rx(vy), S.ry(vx)), rot); vx *= 0.93; vy *= 0.93; go = true; }
      if (Math.abs(wetTo - wet) > 0.01) { wet += (wetTo - wet) * 0.12; go = true; } else wet = wetTo;
      paint(true);
      if (go) ask(); else { clearTimeout(stillT); stillT = setTimeout(() => paint(false), 90); }
    }
    function ask() { if (!raf && !dead && spec) raf = requestAnimationFrame(frame); }

    /* ---- Effets dessinés par-dessus (bulles, rayures, aimant) ---- */
    function fxSize() { const d = Math.min(window.devicePixelRatio || 1, 2), w = vue.clientWidth, h = vue.clientHeight; if (fx.width !== Math.round(w * d)) { fx.width = Math.round(w * d); fx.height = Math.round(h * d); } c2.setTransform(d, 0, 0, d, 0, 0); return [w, h]; }
    function fxFrame() {
      fxRaf = 0; if (dead) return; const [w, h] = fxSize(); c2.clearRect(0, 0, w, h); let go = false; const now = performance.now();
      marks.forEach((m) => { c2.lineCap = 'round'; c2.lineJoin = 'round'; c2.beginPath(); m.pts.forEach((p, i) => (i ? c2.lineTo(p[0], p[1]) : c2.moveTo(p[0], p[1]))); 
        if (m.kind === 'raye') { c2.strokeStyle = 'rgba(20,18,16,.45)'; c2.lineWidth = m.w + 1.5; c2.stroke(); c2.strokeStyle = 'rgba(255,253,248,.92)'; c2.lineWidth = m.w; c2.stroke(); }
        else if (m.kind === 'metal') { c2.strokeStyle = 'rgba(150,156,164,.6)'; c2.lineWidth = 1.6; c2.stroke(); } });
      bubbles = bubbles.filter((b) => now < b.t0 + b.life);
      bubbles.forEach((b) => { go = true; const k = (now - b.t0) / b.life; if (k < 0) return; const R = b.r * Math.min(1, k * 4), y = b.y + b.dy * k, x = b.x + Math.sin(k * 9 + b.p) * 1.5;
        c2.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 1; c2.beginPath(); c2.arc(x, y, R, 0, 7); c2.fillStyle = b.wet ? 'rgba(190,215,225,.35)' : 'rgba(255,255,255,.6)'; c2.fill(); c2.lineWidth = 0.8; c2.strokeStyle = 'rgba(40,60,66,.45)'; c2.stroke();
        c2.beginPath(); c2.arc(x - R * 0.3, y - R * 0.35, R * 0.22, 0, 7); c2.fillStyle = '#fff'; c2.fill(); c2.globalAlpha = 1; });
      if (magnet) { const k = Math.min(1, (now - magnet.t0) / 900); if (k < 1) go = true;
        const e = r.magn === 2 ? Math.pow(k, 4) : r.magn === 1 ? 0.45 * k * k : 0, x = w / 2 + (magnet.x - w / 2) * e, y0 = h * 0.17, y = Math.max(24, y0 + (magnet.y - 22 - y0) * e);
        c2.strokeStyle = 'rgba(20,24,25,.6)'; c2.lineWidth = 1.2; c2.beginPath(); c2.moveTo(w / 2, 0); c2.lineTo(x, y - 20); c2.stroke();
        c2.save(); c2.translate(x, y); c2.lineWidth = 11; c2.lineCap = 'butt'; c2.strokeStyle = '#c8202c'; c2.beginPath(); c2.arc(0, -4, 14, Math.PI, 0); c2.stroke(); c2.beginPath(); c2.moveTo(-14, -4.5); c2.lineTo(-14, 10); c2.moveTo(14, -4.5); c2.lineTo(14, 10); c2.stroke(); c2.strokeStyle = '#eceff0'; c2.beginPath(); c2.moveTo(-14, 10); c2.lineTo(-14, 19); c2.moveTo(14, 10); c2.lineTo(14, 19); c2.stroke(); c2.restore(); }
      if (go) fxAsk();
    }
    function fxAsk() { if (!fxRaf && !dead) fxRaf = requestAnimationFrame(fxFrame); }
    function wipe() { if (marks.length || bubbles.length || magnet) { marks = []; bubbles = []; magnet = null; fxAsk(); } }

    function onRock(x, y) { return spec ? spec.hit(x, y) : Math.hypot((x - vue.clientWidth / 2) / vue.clientWidth, (y - vue.clientHeight / 2) / vue.clientHeight) < 0.3; }
    function drop(x, y) {
      const now = performance.now(), quiet = calm(), n = r.hcl === 'forte' ? 95 : r.hcl === 'faible' ? 16 : 0;
      bubbles.push({ x, y, r: 9, dy: r.hcl === 'nulle' ? 14 : 3, t0: now, life: 1800, p: 0, wet: 1 });
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, d = Math.sqrt(Math.random()) * (r.hcl === 'forte' ? 30 : 13); bubbles.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.7, r: 1.4 + Math.random() * (r.hcl === 'forte' ? 5 : 2), dy: quiet ? 0 : -6 - Math.random() * 22, t0: now + 120 + Math.random() * (r.hcl === 'forte' ? 2300 : 1300), life: 500 + Math.random() * 800, p: a }); }
      say('acide'); fxAsk();
    }
    function say(k) { dit.textContent = LIRE[k](r); if (opt.onTest) opt.onTest(k); }

    const HELP = { tourner: 'Faites glisser pour tourner la roche.', scier: 'Avancez la scie pour ouvrir la roche.', loupe: 'Déplacez la loupe sur la roche.', acide: 'Touchez la roche pour y poser une goutte d’acide.', ongle: 'Frottez la roche avec l’ongle.', couteau: 'Frottez la roche avec la lame.' };
    function setTool(k) {
      if (k === 'mouiller') { wetTo = wetTo ? 0 : 1; q('[data-t="mouiller"]').setAttribute('aria-pressed', !!wetTo); dit.textContent = wetTo ? 'Mouillée, la roche montre mieux ses couleurs et ses grains.' : HELP[tool] || ''; if (opt.onTest && wetTo) opt.onTest(k); ask(); return; }
      tool = k; wipe();
      el.querySelectorAll('[data-t]').forEach((b) => { if (b.dataset.t !== 'mouiller') b.setAttribute('aria-pressed', b.dataset.t === k); });
      vue.dataset.tool = k; scie.hidden = k !== 'scier'; dit.textContent = HELP[k] || '';
      if (k === 'scier' && !cut) { rot = spec ? spec.pose.slice() : rot; sawTo(0.62); if (opt.onTest) opt.onTest(k); }
      lens = k === 'loupe' ? [vue.clientWidth * 0.5, vue.clientHeight * 0.5] : null; if (k === 'loupe' && opt.onTest) opt.onTest(k); placeLens();
      if (k === 'aimant') { magnet = { t0: performance.now(), x: vue.clientWidth / 2, y: topOfRock() }; say(k); fxAsk(); }
      if (k === 'peser') say(k);
      ask();
    }
    function topOfRock() { const x = vue.clientWidth / 2; for (let y = 4; y < vue.clientHeight; y += 6) if (onRock(x, y)) return y; return vue.clientHeight * 0.3; }
    function sawTo(v) { const a = cut, t0 = performance.now(); const step = () => { if (dead || tool !== 'scier') return; const k = calm() ? 1 : Math.min(1, (performance.now() - t0) / 900); cut = a + (v - a) * (1 - Math.pow(1 - k, 3)); range.value = cut * 100; ask(); if (k < 1) requestAnimationFrame(step); }; step(); }
    function placeLens() { lensEl.hidden = !lens; if (!lens) return; const d = Math.min(vue.clientWidth, vue.clientHeight) * 0.42; lensEl.style.cssText = `width:${d}px;height:${d}px;left:${lens[0] - d / 2}px;top:${lens[1] - d / 2}px`; }
    range.addEventListener('input', () => { cut = range.value / 100; wipe(); ask(); });
    q('.pail-outils').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) setTool(b.dataset.t); });

    /* ---- Gestes ---- */
    let drag = null;
    const at = (e) => { const b = vue.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    vue.addEventListener('pointerdown', (e) => {
      if (e.button) return; const [x, y] = at(e); drag = { x, y, id: e.pointerId, mark: null }; vx = vy = 0; if (intro && rot) intro = 0;
      if (tool === 'acide') { if (onRock(x, y)) drop(x, y); else dit.textContent = 'Visez la roche.'; drag = null; return; }
      try { vue.setPointerCapture(e.pointerId); } catch (err) { /* sans effet */ }
      if (tool === 'loupe') { lens = [x, y - 10]; placeLens(); ask(); }
      if (tool === 'ongle' || tool === 'couteau') { const T = tool === 'ongle' ? 2.5 : 5.2, full = r.durete[1] <= T, part = r.durete[0] < T; drag.mark = { pts: [], w: tool === 'ongle' ? 3.2 : 2, kind: full || part ? 'raye' : tool === 'couteau' ? 'metal' : 'rien', part: !full && part }; marks.push(drag.mark); }
    });
    vue.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return; const [x, y] = at(e), dx = x - drag.x, dy = y - drag.y; drag.x = x; drag.y = y;
      if (tool === 'loupe') { lens = [x, y - 10]; placeLens(); ask(); return; }
      if (drag.mark) { if (onRock(x, y)) { const m = drag.mark; m.len = (m.len || 0) + Math.hypot(dx, dy);
          if (m.part && Math.floor(m.len / 16) % 2) { if (m.pts.length) { drag.mark = { pts: [], w: m.w, kind: m.kind, part: true, len: m.len }; marks.push(drag.mark); } } else m.pts.push([x + (Math.random() - 0.5), y + (Math.random() - 0.5)]);
          if (!drag.said && m.len > 24) { drag.said = 1; say(tool); } fxAsk(); } return; }
      if (!spec) return; wipe(); vx = dx * 0.0085; vy = dy * 0.0085; rot = S.mul(S.mul(S.rx(vy), S.ry(vx)), rot); ask();
    });
    const end = (e) => { if (drag && drag.id === e.pointerId) { drag = null; if (calm()) vx = vy = 0; ask(); } };
    vue.addEventListener('pointerup', end); vue.addEventListener('pointercancel', end);
    vue.addEventListener('keydown', (e) => {
      const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (k && spec) { e.preventDefault(); if (lens) { lens = [lens[0] + k[0] * 14, lens[1] + k[1] * 14]; placeLens(); } else { wipe(); rot = S.mul(S.mul(S.rx(k[1] * 0.12), S.ry(k[0] * 0.12)), rot); } ask(); }
      if ((e.key === 'Enter' || e.key === ' ') && ['acide', 'ongle', 'couteau'].includes(tool)) { e.preventDefault(); if (tool === 'acide') drop(vue.clientWidth / 2, vue.clientHeight / 2); else say(tool); }
    });
    const ro = new ResizeObserver(() => { if (rot) ask(); placeLens(); }); ro.observe(vue);
    glc.addEventListener('webglcontextlost', (e) => { e.preventDefault(); poster.style.visibility = ''; });

    function load(rk) {
      r = rk; wipe(); cut = 0; range.value = 0; wet = wetTo = 0; fast = false; vx = vy = 0; el.querySelector('[data-t="mouiller"]').setAttribute('aria-pressed', 'false');
      poster.src = `rendus/${r.id}.webp`; poster.style.visibility = '';
      if (!spec) { el.classList.add('sans-3d'); rot = [1, 0, 0, 0, 1, 0, 0, 0, 1]; setTool('peser'); dit.textContent = ''; return; }
      // laisse la page s'afficher avant de compiler la matière
      setTimeout(() => { if (dead || r !== rk) return; try { spec.load(r); } catch (e) { console.error(e); spec = null; load(rk); return; } rot = spec.pose.slice(); intro = calm() ? 0 : 1; glc.style.visibility = 'visible'; setTool('tourner'); }, 40);
    }
    load(rock);
    return { load, destroy() { dead = true; ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(fxRaf); clearTimeout(stillT); if (spec) spec.destroy(); } };
  }

  window.Paillasse = { mount, ICONS, ic };
})();
