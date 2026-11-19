/* Webcraft — panneau Couleur Lumetri et Scopes */
(function () {
  'use strict';
  const NC = window.NC;
  const h = NC.h;

  /* ============================ LUMETRI ============================ */
  const lp = NC.registerPanel('lumetri', 'Couleur Lumetri');
  const body = h('div', { class: 'lumetri' });
  lp.el.appendChild(body);
  const closed = new Set(['Vignette']);
  let dragging = false;

  function target() {
    const c = NC.selectedClips().find((x) => x.type === 'video');
    return c || null;
  }
  function lumFx(c, create) {
    let fx = c.effects.find((f) => f.type === 'lumetri');
    if (!fx && create) { fx = NC.makeEffect('lumetri'); c.effects.push(fx); }
    return fx;
  }
  function render() {
    if (dragging) return;
    body.innerHTML = '';
    const c = target();
    if (!c) {
      body.appendChild(h('div', { class: 'empty-msg' }, h('p', null, 'Sélectionnez un clip vidéo'), h('p', { class: 'muted' }, 'Les réglages Lumetri (balance des blancs, ton, saturation, looks créatifs, vignette) s’appliquent au clip sélectionné. Astuce : appliquez-les à un calque d’effets pour étalonner plusieurs plans.')));
      return;
    }
    const fx = lumFx(c, false);
    const def = NC.EFFECTS.lumetri;
    const lt = () => NC.clamp(NC.ui.playhead - c.start, 0, NC.clipDur(c));
    body.appendChild(h('div', { class: 'lum-head' }, h('span', null, c.name), h('span', { class: 'spacer' }),
      h('button', { class: 'btn small', title: 'Réglage automatique du ton d’après l’image affichée', onclick: () => autoTone(c) }, 'Auto'),
      fx ? h('button', { class: 'btn small', onclick: () => NC.edit('Réinitialiser Lumetri', () => { const n = NC.makeEffect('lumetri'); fx.params = n.params; }) }, 'Réinitialiser') : null,
      fx ? h('button', { class: 'fx-toggle' + (fx.enabled ? ' on' : ''), html: NC.I.fx, title: 'Activer/désactiver Lumetri', onclick: () => NC.edit('Lumetri', () => (fx.enabled = !fx.enabled)) }) : null));
    const groups = {};
    def.params.forEach((p) => (groups[p.group] = groups[p.group] || []).push(p));
    const order = ['Balance des blancs', 'Ton', 'Couleur', 'Créatif', 'Vignette'];
    for (const g of order) {
      const open = !closed.has(g);
      const head = h('div', { class: 'lum-sec' + (open ? ' open' : '') }, h('i', { html: NC.I.chevron }), g);
      head.onclick = () => { open ? closed.add(g) : closed.delete(g); render(); };
      body.appendChild(head);
      if (!open) continue;
      for (const pd of groups[g]) {
        const cur = fx ? NC.val(fx.params[pd.key], lt()) : pd.def;
        if (pd.type === 'select') {
          const sel = NC.select(pd.options, cur, (v) => NC.edit('Lumetri : ' + pd.label, () => { lumFx(c, true).params[pd.key] = v; }));
          body.appendChild(h('div', { class: 'lum-row' }, h('span', { class: 'lum-label' }, pd.label), sel));
          continue;
        }
        const step = pd.step || 1;
        const out = h('span', { class: 'lum-val' }, (+cur).toFixed(step < 1 ? 2 : 0));
        const rng = h('input', { type: 'range', min: pd.min, max: pd.max, step, value: cur, class: 'lum-range' + (pd.key === 'temperature' ? ' temp' : pd.key === 'tint' ? ' tint' : '') });
        rng.addEventListener('input', () => {
          dragging = true;
          const f = lumFx(c, true);
          NC.setParam(f.params[pd.key], +rng.value, lt());
          out.textContent = (+rng.value).toFixed(step < 1 ? 2 : 0);
          NC.engine.requestRender();
        });
        rng.addEventListener('change', () => { dragging = false; NC.commit('Lumetri : ' + pd.label); });
        rng.addEventListener('dblclick', () => { NC.edit('Lumetri : ' + pd.label, () => NC.setParam(lumFx(c, true).params[pd.key], pd.def, lt())); });
        body.appendChild(h('div', { class: 'lum-row' }, h('span', { class: 'lum-label' }, pd.label), rng, out));
      }
    }
  }
  function autoTone(c) {
    const cv = NC.engine.canvas;
    const w = 160, hh = Math.round((160 * cv.height) / cv.width);
    const t = document.createElement('canvas'); t.width = w; t.height = hh;
    const x = t.getContext('2d'); x.drawImage(cv, 0, 0, w, hh);
    const d = x.getImageData(0, 0, w, hh).data;
    const hist = new Array(256).fill(0);
    let n = 0;
    for (let i = 0; i < d.length; i += 4) { hist[Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2])]++; n++; }
    const pct = (p) => { let s = 0; for (let i = 0; i < 256; i++) { s += hist[i]; if (s >= n * p) return i / 255; } return 1; };
    const lo = pct(0.01), mid = pct(0.5), hi = pct(0.99);
    NC.edit('Lumetri : Auto', () => {
      const f = lumFx(c, true);
      f.params.exposure.value = +NC.clamp(Math.log2(0.45 / Math.max(0.02, mid)) * 0.6, -2, 2).toFixed(2);
      f.params.whites.value = Math.round(NC.clamp((0.97 - hi) * 200, -60, 60));
      f.params.blacks.value = Math.round(NC.clamp((0.03 - lo) * -300, -60, 60));
      f.params.contrast.value = Math.round(NC.clamp((0.75 - (hi - lo)) * 60, -30, 40));
    });
    NC.toast('Ton automatique appliqué');
  }
  NC.on('change', render);
  NC.on('selection', render);

  /* ============================ SCOPES ============================ */
  const sp = NC.registerPanel('scopes', 'Moniteur Lumetri');
  const mode = { v: 'waveform' };
  const sel = NC.select({ waveform: 'Forme d’onde (luminance)', parade: 'Parade RVB', vector: 'Vectorscope', histogram: 'Histogramme' }, mode.v, (v) => { mode.v = v; draw(); });
  const cv = h('canvas', { class: 'scope-canvas' });
  sp.el.append(h('div', { class: 'panel-toolbar' }, sel), h('div', { class: 'scope-wrap' }, cv));
  const src = document.createElement('canvas');
  let last = 0;
  function draw() {
    if (!NC.isPanelVisible('scopes')) return;
    const wrap = cv.parentElement.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    const W = Math.max(50, Math.round(wrap.width * dpr)), H = Math.max(50, Math.round(wrap.height * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cv.style.width = wrap.width + 'px'; cv.style.height = wrap.height + 'px'; }
    const x = cv.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#0b0c0e'; x.fillRect(0, 0, W, H);
    const pc = NC.engine.canvas;
    const sw = 240, sh = Math.max(1, Math.round((240 * pc.height) / pc.width));
    src.width = sw; src.height = sh;
    const sx = src.getContext('2d', { willReadFrequently: true });
    sx.drawImage(pc, 0, 0, sw, sh);
    const d = sx.getImageData(0, 0, sw, sh).data;
    const pad = 24 * dpr;
    x.font = 10 * dpr + 'px ui-monospace, monospace';
    if (mode.v === 'waveform' || mode.v === 'parade') {
      const gw = W - pad - 6, gh = H - 12 * dpr;
      x.strokeStyle = '#262a30'; x.fillStyle = '#5c646e';
      for (let v = 0; v <= 100; v += 20) { const y = 6 * dpr + gh * (1 - v / 100); x.beginPath(); x.moveTo(pad, y); x.lineTo(W - 6, y); x.stroke(); x.fillText(String(v), 2, y + 3 * dpr); }
      const img = x.getImageData(0, 0, W, H);
      const o = img.data;
      const plot = (px, val, r, g, b) => {
        const X = Math.round(pad + px), Y = Math.round(6 * dpr + gh * (1 - val / 255));
        const i = (Y * W + X) * 4;
        if (i < 0 || i >= o.length) return;
        o[i] = Math.min(255, o[i] + r); o[i + 1] = Math.min(255, o[i + 1] + g); o[i + 2] = Math.min(255, o[i + 2] + b);
      };
      for (let yy = 0; yy < sh; yy++) for (let xx = 0; xx < sw; xx++) {
        const i = (yy * sw + xx) * 4;
        if (mode.v === 'waveform') {
          const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
          plot((xx / sw) * gw, l, 30, 60, 45);
        } else {
          const third = gw / 3;
          plot((xx / sw) * third * 0.96, d[i], 70, 18, 18);
          plot(third + (xx / sw) * third * 0.96, d[i + 1], 18, 70, 18);
          plot(third * 2 + (xx / sw) * third * 0.96, d[i + 2], 25, 25, 80);
        }
      }
      x.putImageData(img, 0, 0);
    } else if (mode.v === 'vector') {
      const R = Math.min(W, H) / 2 - 10 * dpr, cx = W / 2, cy = H / 2;
      x.strokeStyle = '#2a2f36';
      x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.arc(cx, cy, R * 0.75, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.moveTo(cx - R, cy); x.lineTo(cx + R, cy); x.moveTo(cx, cy - R); x.lineTo(cx, cy + R); x.stroke();
      // repères des couleurs primaires
      const targets = [['R', 255, 0, 0], ['Ma', 255, 0, 255], ['B', 0, 0, 255], ['Cy', 0, 255, 255], ['V', 0, 255, 0], ['J', 255, 255, 0]];
      const uv = (r, g, b) => [(-0.1687 * r - 0.3313 * g + 0.5 * b) / 128, (0.5 * r - 0.4187 * g - 0.0813 * b) / 128];
      x.fillStyle = '#7a828c';
      for (const [n, r, g, b] of targets) { const [u, v] = uv(r, g, b); x.strokeRect(cx + u * R * 0.75 - 4, cy - v * R * 0.75 - 4, 8, 8); x.fillText(n, cx + u * R * 0.85, cy - v * R * 0.85); }
      // ligne des tons chair
      x.strokeStyle = '#5a4a3a'; x.beginPath(); x.moveTo(cx, cy); const a = (123 * Math.PI) / 180; x.lineTo(cx + Math.cos(a) * R, cy - Math.sin(a) * R); x.stroke();
      const img = x.getImageData(0, 0, W, H); const o = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const [u, v] = uv(d[i], d[i + 1], d[i + 2]);
        const X = Math.round(cx + u * R * 0.75), Y = Math.round(cy - v * R * 0.75);
        const j = (Y * W + X) * 4;
        if (j < 0 || j >= o.length) continue;
        o[j] = Math.min(255, o[j] + d[i] * 0.3 + 15); o[j + 1] = Math.min(255, o[j + 1] + d[i + 1] * 0.3 + 15); o[j + 2] = Math.min(255, o[j + 2] + d[i + 2] * 0.3 + 15);
      }
      x.putImageData(img, 0, 0);
    } else {
      const hs = [new Array(256).fill(0), new Array(256).fill(0), new Array(256).fill(0)];
      for (let i = 0; i < d.length; i += 4) { hs[0][d[i]]++; hs[1][d[i + 1]]++; hs[2][d[i + 2]]++; }
      const mx = Math.max(1, ...hs.flat().slice(1, 255));
      x.globalCompositeOperation = 'lighter';
      const cols = ['rgba(230,70,70,.7)', 'rgba(70,200,90,.7)', 'rgba(80,120,240,.7)'];
      hs.forEach((hst, ci) => {
        x.fillStyle = cols[ci];
        x.beginPath(); x.moveTo(pad, H - 6);
        for (let i = 0; i < 256; i++) x.lineTo(pad + (i / 255) * (W - pad - 6), H - 6 - Math.min(1, hst[i] / mx) * (H - 16 * dpr));
        x.lineTo(W - 6, H - 6); x.closePath(); x.fill();
      });
      x.globalCompositeOperation = 'source-over';
    }
  }
  NC.on('frame', () => { const n = performance.now(); if (n - last > 80) { last = n; draw(); } });
  NC.on('layout', () => setTimeout(draw, 20));
  lp.onShow = render;
  sp.onShow = () => setTimeout(draw, 20);
})();
