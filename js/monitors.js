/* Webcut — moniteurs Source et Programme */
(function () {
  'use strict';
  const NC = window.NC;
  const h = NC.h, I = NC.I;

  function btn(icon, title, fn, cls) {
    return h('button', { class: 'tbtn' + (cls ? ' ' + cls : ''), html: icon, title, onclick: fn });
  }
  function fitInto(view, w, h2, zoom) {
    const r = view.getBoundingClientRect();
    let cw, ch;
    if (zoom === 'fit' || !zoom) {
      const s = Math.min((r.width - 8) / w, (r.height - 8) / h2);
      cw = w * s; ch = h2 * s;
    } else { cw = (w * zoom) / 100; ch = (h2 * zoom) / 100; }
    return { cw: Math.max(10, cw), ch: Math.max(10, ch) };
  }

  /* ======================= MONITEUR SOURCE ======================= */
  const S = (NC.source = { mediaId: null, marks: {}, playing: false });
  NC.Source = S;
  const sp = NC.registerPanel('source', 'Source', { key: 'Maj+2' });
  sp.el.classList.add('monitor');
  const sView = h('div', { class: 'mon-view' });
  const sVideo = h('video', { class: 'mon-media hidden', playsinline: true, preload: 'auto' });
  const sImg = h('img', { class: 'mon-media hidden' });
  const sWave = h('canvas', { class: 'mon-media hidden mon-wave' });
  const sEmpty = h('div', { class: 'mon-empty' }, h('div', { html: I.film }), h('p', null, 'Double-cliquez sur un média du panneau Projet pour l’ouvrir ici.'), h('p', { class: 'muted' }, 'Définissez l’entrée (I) et la sortie (O), puis insérez (,) ou écrasez (.) dans la séquence.'));
  sView.append(sVideo, sImg, sWave, sEmpty);
  const sScrub = h('div', { class: 'mon-scrub' }, h('div', { class: 'ms-range' }), h('div', { class: 'ms-head' }));
  const sTcL = h('span', { class: 'tc tc-main' }, '00:00:00:00');
  const sTcR = h('span', { class: 'tc tc-dur', title: 'Durée entrée/sortie' }, '00:00:00:00');
  const sName = h('span', { class: 'mon-title' }, '');
  const dragV = h('span', { class: 'drag-chip', draggable: 'true', title: 'Glisser la vidéo seule dans la séquence', html: I.film });
  const dragA = h('span', { class: 'drag-chip', draggable: 'true', title: 'Glisser l’audio seul dans la séquence', html: I.wave });
  const sPlayBtn = btn(I.play, 'Lecture/Arrêt (Espace)', () => S.toggle(), 'play');
  const sBar = h('div', { class: 'mon-bar' },
    h('div', { class: 'mon-row' }, sTcL, sName, h('span', { class: 'spacer' }), dragV, dragA, sTcR),
    h('div', { class: 'mon-row center' },
      btn(I.markIn, 'Marquer l’entrée (I)', () => S.markIn()),
      btn(I.markOut, 'Marquer la sortie (O)', () => S.markOut()),
      btn(I.toIn, 'Aller à l’entrée (Maj+I)', () => S.seek(S.getIn())),
      btn(I.stepB, 'Reculer d’une image (←)', () => S.step(-1)),
      sPlayBtn,
      btn(I.stepF, 'Avancer d’une image (→)', () => S.step(1)),
      btn(I.toOut, 'Aller à la sortie (Maj+O)', () => S.seek(S.getOut())),
      h('span', { class: 'sep' }),
      btn(I.insert, 'Insérer (,)', () => S.edit('insert')),
      btn(I.overwrite, 'Écraser (.)', () => S.edit('overwrite')),
      btn(I.camera, 'Exporter l’image', () => S.exportFrame())));
  sp.el.append(sView, sScrub, sBar);

  S.media = () => NC.media(S.mediaId);
  S.duration = () => {
    const m = S.media();
    if (!m) return 0;
    return isFinite(m.duration) ? m.duration : 10;
  };
  S.time = () => {
    const m = S.media();
    if (!m) return 0;
    if (m.type === 'video' || m.type === 'audio') return sVideo.currentTime || 0;
    return S.stillT || 0;
  };
  S.getIn = () => (S.marks[S.mediaId] && S.marks[S.mediaId].in) || 0;
  S.getOut = () => { const mk = S.marks[S.mediaId]; return mk && mk.out != null ? mk.out : S.duration(); };
  S.load = function (mediaId, t) {
    const m = NC.media(mediaId);
    if (!m) return;
    S.pause();
    S.mediaId = mediaId;
    sEmpty.classList.add('hidden');
    [sVideo, sImg, sWave].forEach((e) => e.classList.add('hidden'));
    sName.textContent = m.name;
    NC.setPanelTitle('source', 'Source : ' + m.name);
    S.stillT = 0;
    if (m.type === 'video' || m.type === 'audio') {
      if (m.offline) { sEmpty.classList.remove('hidden'); sEmpty.querySelector('p').textContent = 'Média hors ligne'; return; }
      if (sVideo.src !== m.url) sVideo.src = m.url;
      sVideo.currentTime = t || S.getIn();
      if (m.type === 'video') sVideo.classList.remove('hidden');
      else { sWave.classList.remove('hidden'); drawWave(m); }
    } else if (m.type === 'image') { sImg.src = m.url; sImg.classList.remove('hidden'); }
    else { sImg.src = m.thumb; sImg.classList.remove('hidden'); }
    NC.showPanel('source');
    S.update();
    layout();
  };
  function drawWave(m) {
    const r = sView.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    sWave.width = Math.max(10, r.width * dpr); sWave.height = Math.max(10, r.height * dpr);
    sWave.style.width = r.width + 'px'; sWave.style.height = r.height + 'px';
    const x = sWave.getContext('2d');
    x.fillStyle = '#101215'; x.fillRect(0, 0, sWave.width, sWave.height);
    if (!m.peaks) return;
    x.fillStyle = '#2d8ceb';
    const W = sWave.width, H = sWave.height, n = m.peaks.length;
    for (let i = 0; i < W; i++) {
      const a = Math.floor((i / W) * n), b = Math.max(a + 1, Math.floor(((i + 1) / W) * n));
      let mx = 0; for (let j = a; j < b; j++) mx = Math.max(mx, m.peaks[j] || 0);
      const hh = mx * H * 0.45;
      x.fillRect(i, H / 2 - hh, 1, hh * 2 || 1);
    }
  }
  S.seek = function (t) {
    const m = S.media();
    if (!m) return;
    t = NC.clamp(t, 0, S.duration());
    if (m.type === 'video' || m.type === 'audio') sVideo.currentTime = t; else S.stillT = t;
    S.update();
  };
  S.step = (n) => { S.pause(); S.seek(S.time() + n / NC.fps()); };
  S.play = function (rate) {
    const m = S.media();
    if (!m || !(m.type === 'video' || m.type === 'audio')) return;
    if (rate < 0) { S.revRate = rate; S.playing = true; S.revT0 = performance.now(); S.revStart = S.time(); sPlayBtn.innerHTML = I.pause; return; }
    S.revRate = 0;
    sVideo.playbackRate = rate || 1;
    if (sVideo.currentTime >= S.getOut() - 0.05) sVideo.currentTime = S.getIn();
    sVideo.play().catch(() => {});
    S.playing = true;
    sPlayBtn.innerHTML = I.pause;
  };
  S.pause = function () { sVideo.pause(); S.playing = false; S.revRate = 0; sPlayBtn.innerHTML = I.play; };
  S.toggle = () => (S.playing ? S.pause() : S.play(1));
  S.shuttle = function (dir) {
    const steps = [1, 2, 4, 8];
    const cur = S.playing ? (S.revRate || sVideo.playbackRate) : 0;
    if (!S.playing || Math.sign(cur) !== dir) return S.play(dir);
    const i = steps.indexOf(Math.abs(cur));
    S.play(steps[Math.min(3, i + 1)] * dir);
  };
  S.markIn = function () { if (!S.mediaId) return; S.marks[S.mediaId] = Object.assign(S.marks[S.mediaId] || {}, { in: S.time() }); if (S.getOut() <= S.getIn()) S.marks[S.mediaId].out = null; S.update(); };
  S.markOut = function () { if (!S.mediaId) return; S.marks[S.mediaId] = Object.assign(S.marks[S.mediaId] || {}, { out: S.time() + NC.frame() }); if (S.getOut() <= S.getIn()) S.marks[S.mediaId].in = 0; S.update(); };
  S.clearMarks = () => { delete S.marks[S.mediaId]; S.update(); };
  S.edit = function (mode, opts) {
    const m = S.media();
    if (!m) return NC.toast('Aucun média dans le moniteur Source');
    const seq = NC.project.seq;
    const vT = NC.track(NC.ui.srcPatchV) || seq.tracks.video[0];
    const aT = NC.track(NC.ui.srcPatchA) || seq.tracks.audio[0];
    let start = NC.ui.playhead;
    let inP = S.getIn(), outP = S.getOut();
    if (!isFinite(NC.mediaDuration(m)) && !(S.marks[m.id] && S.marks[m.id].out != null)) outP = inP + 5;
    // montage à 3 points avec entrée/sortie de séquence
    if (seq.inPoint != null) start = seq.inPoint;
    if (seq.inPoint != null && seq.outPoint != null && !(S.marks[m.id] && S.marks[m.id].out != null)) outP = inP + (seq.outPoint - seq.inPoint);
    NC.edit(mode === 'insert' ? 'Insérer' : 'Écraser', () => {
      const created = NC.ops.placeMedia(m, { start, in: inP, out: outP, vTrack: vT.id, aTrack: aT.id, mode, video: !opts || opts.video !== false, audio: !opts || opts.audio !== false });
      if (created.length) {
        NC.ui.playhead = start + NC.clipDur(created[0]);
        NC.ui.selection.clear();
        seq.inPoint = seq.outPoint = null;
      }
    });
    NC.engine.seek(NC.ui.playhead);
  };
  S.exportFrame = function () {
    const m = S.media();
    if (!m || m.type !== 'video') return;
    const c = document.createElement('canvas');
    c.width = sVideo.videoWidth; c.height = sVideo.videoHeight;
    c.getContext('2d').drawImage(sVideo, 0, 0);
    c.toBlob((b) => NC.downloadBlob(b, m.name.replace(/\.\w+$/, '') + '_' + NC.tc(S.time()).replace(/:/g, '-') + '.png'));
  };
  S.update = function () {
    const d = S.duration() || 1;
    const t = S.time();
    sTcL.textContent = NC.tc(t);
    sTcR.textContent = NC.tc(S.getOut() - S.getIn());
    const rng = sScrub.querySelector('.ms-range');
    rng.style.left = (S.getIn() / d) * 100 + '%';
    rng.style.width = ((S.getOut() - S.getIn()) / d) * 100 + '%';
    sScrub.querySelector('.ms-head').style.left = (t / d) * 100 + '%';
  };
  sVideo.addEventListener('timeupdate', S.update);
  sVideo.addEventListener('seeked', S.update);
  sVideo.addEventListener('ended', S.pause);
  NC.on('tick', () => {
    if (!S.playing) return;
    if (S.revRate) {
      const t = S.revStart + ((performance.now() - S.revT0) / 1000) * S.revRate;
      if (t <= 0) { S.seek(0); S.pause(); } else if (!sVideo.seeking) sVideo.currentTime = t;
    }
    S.update();
  });
  scrubBar(sScrub, () => S.duration(), (t) => { S.pause(); S.seek(t); });
  sView.addEventListener('dblclick', () => S.toggle());
  for (const [chip, kind] of [[dragV, 'video'], [dragA, 'audio']]) {
    chip.addEventListener('dragstart', (e) => {
      if (!S.mediaId) return e.preventDefault();
      e.dataTransfer.setData('text/kinora-media', JSON.stringify({ id: S.mediaId, in: S.getIn(), out: S.getOut(), only: kind }));
      e.dataTransfer.effectAllowed = 'copy';
    });
  }
  sView.setAttribute('draggable', 'true');
  sView.addEventListener('dragstart', (e) => {
    if (!S.mediaId) return e.preventDefault();
    e.dataTransfer.setData('text/kinora-media', JSON.stringify({ id: S.mediaId, in: S.getIn(), out: S.getOut() }));
  });

  function scrubBar(el, getDur, onSeek) {
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      const go = (ev) => {
        const r = el.getBoundingClientRect();
        onSeek(NC.clamp((ev.clientX - r.left) / r.width, 0, 1) * getDur());
      };
      go(e);
      const up = () => { el.removeEventListener('pointermove', go); el.removeEventListener('pointerup', up); };
      el.addEventListener('pointermove', go);
      el.addEventListener('pointerup', up);
    });
  }

  /* ======================= MONITEUR PROGRAMME ======================= */
  const P = (NC.program = { zoom: 'fit', safe: false });
  const pp = NC.registerPanel('program', 'Programme', { key: 'Maj+4' });
  pp.el.classList.add('monitor');
  const pView = h('div', { class: 'mon-view program' });
  const canvas = h('canvas', { class: 'prog-canvas' });
  const overlay = h('canvas', { class: 'prog-overlay' });
  const pStage = h('div', { class: 'prog-stage' }, canvas, overlay);
  pView.appendChild(pStage);
  const pScrub = h('div', { class: 'mon-scrub' }, h('div', { class: 'ms-range' }), h('div', { class: 'ms-head' }));
  const pTc = h('span', { class: 'tc tc-main editable', title: 'Cliquer pour saisir un timecode' }, '00:00:00:00');
  const pDur = h('span', { class: 'tc tc-dur', title: 'Durée de la séquence (ou entrée/sortie)' }, '00:00:00:00');
  const pSeqName = h('span', { class: 'mon-title' }, '');
  const zoomSel = NC.select({ fit: 'Adapter', 25: '25 %', 50: '50 %', 75: '75 %', 100: '100 %', 150: '150 %', 200: '200 %' }, 'fit', (v) => { P.zoom = v === 'fit' ? 'fit' : +v; layout(); });
  const resSel = NC.select({ 1: 'Intégrale', 0.5: '1/2', 0.25: '1/4', 0.125: '1/8' }, String(NC.ui.resolution), (v) => { NC.ui.resolution = +v; NC.engine.resize(); layout(); });
  zoomSel.title = 'Niveau de zoom';
  resSel.title = 'Résolution de lecture';
  const pPlayBtn = btn(I.play, 'Lecture/Arrêt (Espace)', () => NC.engine.toggle(), 'play');
  const loopBtn = btn(I.loop, 'Lecture en boucle entre entrée et sortie', () => { NC.engine.loopPlayback = !NC.engine.loopPlayback; loopBtn.classList.toggle('on', NC.engine.loopPlayback); });
  const safeBtn = btn(I.safe, 'Marges de sécurité', () => { P.safe = !P.safe; safeBtn.classList.toggle('on', P.safe); drawOverlay(); });
  const rulerBtn = btn('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 3h18v5H8v13H3z"/><path d="M6 3v2M9 3v3M12 3v2M15 3v3M18 3v2M3 11h2M3 14h3M3 17h2"/></svg>', 'Afficher les règles', () => { P.rulers = !P.rulers; rulerBtn.classList.toggle('on', P.rulers); drawOverlay(); });
  const gridBtn = btn('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 3v18M16 3v18M3 8h18M3 16h18"/></svg>', 'Afficher la grille (règle des tiers)', () => { P.grid = !P.grid; gridBtn.classList.toggle('on', P.grid); drawOverlay(); });
  const fxBtn = h('button', { class: 'tbtn fxb on', title: 'Activer/désactiver tous les effets dans l’aperçu' }, 'fx');
  fxBtn.onclick = () => { NC.engine.bypassFx = !NC.engine.bypassFx; fxBtn.classList.toggle('on', !NC.engine.bypassFx); NC.engine.requestRender(); NC.toast(NC.engine.bypassFx ? 'Effets désactivés dans l’aperçu' : 'Effets activés'); };
  const pBar = h('div', { class: 'mon-row-wrap' },
    h('div', { class: 'mon-row' }, pTc, pSeqName, h('span', { class: 'spacer' }), zoomSel, resSel, pDur),
    h('div', { class: 'mon-row center' },
      btn(I.marker, 'Ajouter un marqueur (M)', () => NC.ops.addMarker()),
      btn(I.markIn, 'Marquer l’entrée (I)', () => NC.markSeqIn()),
      btn(I.markOut, 'Marquer la sortie (O)', () => NC.markSeqOut()),
      btn(I.toIn, 'Aller à l’entrée (Maj+I)', () => NC.project.seq.inPoint != null && NC.engine.seek(NC.project.seq.inPoint)),
      btn(I.stepB, 'Reculer d’une image (←)', () => NC.stepFrames(-1)),
      pPlayBtn,
      btn(I.stepF, 'Avancer d’une image (→)', () => NC.stepFrames(1)),
      btn(I.toOut, 'Aller à la sortie (Maj+O)', () => NC.project.seq.outPoint != null && NC.engine.seek(NC.project.seq.outPoint)),
      h('span', { class: 'sep' }),
      btn(I.lift, 'Élever (;)', () => NC.ops.lift()),
      btn(I.extract, 'Extraire (\')', () => NC.ops.extract()),
      btn(I.camera, 'Exporter l’image (Ctrl+Maj+E)', () => NC.exportFrame()),
      h('span', { class: 'sep' }), loopBtn, safeBtn, rulerBtn, gridBtn, fxBtn));
  pp.el.append(pView, pScrub, h('div', { class: 'mon-bar' }, pBar));

  NC.markSeqIn = () => NC.edit('Marquer l’entrée', () => {
    const s = NC.project.seq; s.inPoint = NC.snapToFrame(NC.ui.playhead);
    if (s.outPoint != null && s.outPoint <= s.inPoint) s.outPoint = null;
  });
  NC.markSeqOut = () => NC.edit('Marquer la sortie', () => {
    const s = NC.project.seq; s.outPoint = NC.snapToFrame(NC.ui.playhead + NC.frame());
    if (s.inPoint != null && s.inPoint >= s.outPoint) s.inPoint = null;
  });
  NC.stepFrames = (n) => { NC.engine.pause(); NC.engine.seek(NC.snapToFrame(NC.ui.playhead) + n / NC.fps()); };

  pTc.addEventListener('click', () => {
    const inp = h('input', { class: 'tc-inp', value: NC.tc(NC.ui.playhead) });
    pTc.replaceWith(inp);
    inp.focus(); inp.select();
    const done = (ok) => {
      if (!inp.isConnected) return;
      inp.replaceWith(pTc);
      if (ok) {
        const v = inp.value.trim();
        let t;
        if (/^[+-]/.test(v)) t = NC.ui.playhead + (v[0] === '-' ? -1 : 1) * NC.parseTC(v.slice(1));
        else t = NC.parseTC(v);
        if (t != null && !isNaN(t)) NC.engine.seek(NC.snapToFrame(t));
      }
    };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
    inp.addEventListener('blur', () => done(true));
  });

  function seqLen() { return Math.max(NC.seqDuration(), 1); }
  scrubBar(pScrub, seqLen, (t) => { NC.engine.pause(); NC.engine.seek(NC.snapToFrame(t)); });

  NC.on('playstate', (p) => { pPlayBtn.innerHTML = p ? I.pause : I.play; });
  NC.on('time', () => updateProgram());
  NC.on('change', () => { updateProgram(); drawOverlay(); });
  NC.on('selection', drawOverlay);
  NC.on('frame', () => { if (!NC.engine.playing) drawOverlay(); });
  NC.on('canvasResize', () => layout());
  NC.on('layout', () => layout());
  NC.on('settings', () => layout());
  function updateProgram() {
    const s = NC.project.seq;
    pTc.textContent = NC.tc(NC.ui.playhead);
    pSeqName.textContent = NC.project.settings.name;
    NC.setPanelTitle('program', 'Programme : ' + NC.project.settings.name);
    const d = seqLen();
    const inOut = s.inPoint != null && s.outPoint != null;
    pDur.textContent = NC.tc(inOut ? s.outPoint - s.inPoint : NC.seqDuration());
    const rng = pScrub.querySelector('.ms-range');
    if (s.inPoint != null || s.outPoint != null) {
      const a = s.inPoint || 0, b = s.outPoint != null ? s.outPoint : d;
      rng.style.display = '';
      rng.style.left = (a / d) * 100 + '%';
      rng.style.width = ((b - a) / d) * 100 + '%';
    } else rng.style.display = 'none';
    pScrub.querySelector('.ms-head').style.left = NC.clamp(NC.ui.playhead / d, 0, 1) * 100 + '%';
  }

  function layout() {
    const Sx = NC.project.settings;
    if (pView.isConnected) {
      const { cw, ch } = fitInto(pView, Sx.width, Sx.height, P.zoom);
      canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
      pStage.style.width = cw + 'px'; pStage.style.height = ch + 'px';
      const dpr = devicePixelRatio || 1;
      overlay.width = Math.round(cw * dpr); overlay.height = Math.round(ch * dpr);
      overlay.style.width = cw + 'px'; overlay.style.height = ch + 'px';
      P.dispScale = cw / Sx.width;
      drawOverlay();
    }
    if (sView.isConnected && S.mediaId) {
      const m = S.media();
      if (m && m.type === 'video' && sVideo.videoWidth) {
        const { cw, ch } = fitInto(sView, sVideo.videoWidth, sVideo.videoHeight, 'fit');
        sVideo.style.width = cw + 'px'; sVideo.style.height = ch + 'px';
      } else if (m && m.type === 'audio') drawWave(m);
    }
  }
  sVideo.addEventListener('loadedmetadata', layout);
  NC.layoutMonitors = layout;

  /* ---------- Manipulation directe dans le Programme ---------- */
  function sourceSize(c) {
    const Sx = NC.project.settings;
    if (c.gen === 'title') return [Sx.width, Sx.height, 1];
    const m = NC.media(c.mediaId);
    if (!m || m.type === 'color' || m.type === 'adjust' || m.type === 'bars') return [Sx.width, Sx.height, 1];
    const e = NC.engine.pool.get(c.id);
    let w = m.width || Sx.width, hh = m.height || Sx.height;
    if (e && e.el.videoWidth) { w = e.el.videoWidth; hh = e.el.videoHeight; }
    const fit = c.fit === false ? 1 : Math.min(Sx.width / w, Sx.height / hh);
    return [w, hh, fit];
  }
  function clipCorners(c, t) {
    const lt = t - c.start;
    const mo = c.motion;
    const [sw, sh, fit] = sourceSize(c);
    NC.ensureMotion(c);
    const px = NC.val(mo.posX, lt), py = NC.val(mo.posY, lt), s = (NC.val(mo.scale, lt) / 100) * fit;
    const sX = mo.uniform === false ? (NC.val(mo.scaleW, lt) / 100) * fit : s;
    const rot = (NC.val(mo.rotation, lt) * Math.PI) / 180, ax = NC.val(mo.anchorX, lt), ay = NC.val(mo.anchorY, lt);
    const cos = Math.cos(rot), sin = Math.sin(rot);
    let bx0 = 0, by0 = 0, bx1 = sw, by1 = sh;
    if (c.gen === 'title') {
      // boîte englobante approximative du texte
      const T = c.text, lines = String(T.text).split('\n');
      const cx = NC.engine._measure || (NC.engine._measure = document.createElement('canvas').getContext('2d'));
      cx.font = (T.italic ? 'italic ' : '') + T.weight + ' ' + T.size + 'px ' + T.font;
      const w = Math.max(...lines.map((l) => cx.measureText(l).width)) + T.size * 0.3;
      const hh = T.size * T.lineHeight * lines.length + T.size * 0.2;
      bx0 = sw / 2 - w / 2; bx1 = sw / 2 + w / 2; by0 = sh / 2 - hh / 2; by1 = sh / 2 + hh / 2;
    }
    const map = (x, y) => {
      const lx = (x - sw / 2 - ax) * sX, ly = (y - sh / 2 - ay) * s;
      return [px + lx * cos - ly * sin, py + lx * sin + ly * cos];
    };
    return { pts: [map(bx0, by0), map(bx1, by0), map(bx1, by1), map(bx0, by1)], center: [px, py], rot };
  }
  function activeSelected() {
    const t = NC.ui.playhead;
    const sel = NC.selectedClips().filter((c) => c.type === 'video' && t >= c.start && t < NC.clipEnd(c));
    return sel.length === 1 ? sel[0] : null;
  }
  function drawOverlay() {
    const x = overlay.getContext('2d');
    const dpr = devicePixelRatio || 1;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, overlay.width, overlay.height);
    const k = (P.dispScale || 1) * dpr;
    const Sx = NC.project.settings;
    if (P.grid) {
      x.strokeStyle = 'rgba(255,255,255,.35)';
      x.lineWidth = 1;
      x.beginPath();
      for (const f of [1 / 3, 2 / 3]) { x.moveTo(overlay.width * f, 0); x.lineTo(overlay.width * f, overlay.height); x.moveTo(0, overlay.height * f); x.lineTo(overlay.width, overlay.height * f); }
      x.stroke();
    }
    if (P.rulers) {
      const R = 16 * dpr;
      x.fillStyle = 'rgba(20,20,20,.85)';
      x.fillRect(0, 0, overlay.width, R); x.fillRect(0, 0, R, overlay.height);
      x.strokeStyle = '#9a9a9a'; x.fillStyle = '#cfcfcf'; x.font = (9 * dpr) + 'px sans-serif';
      x.beginPath();
      for (let i = 0; i <= 100; i += 2) {
        const px = (overlay.width * i) / 100, py = (overlay.height * i) / 100, L = i % 10 === 0 ? R : R * 0.4;
        x.moveTo(px, R); x.lineTo(px, R - L); x.moveTo(R, py); x.lineTo(R - L, py);
        if (i % 10 === 0 && i) { x.fillText(String(i), px + 2, R * 0.55); x.save(); x.translate(R * 0.6, py + 2); x.rotate(Math.PI / 2); x.fillText(String(i), 0, 0); x.restore(); }
      }
      x.stroke();
    }
    if (P.safe) {
      x.strokeStyle = 'rgba(255,255,255,.45)';
      x.lineWidth = 1;
      x.setLineDash([4, 4]);
      for (const f of [0.9, 0.8]) {
        const w = Sx.width * f * k, hh = Sx.height * f * k;
        x.strokeRect((overlay.width - w) / 2, (overlay.height - hh) / 2, w, hh);
      }
      x.setLineDash([]);
      const cx = overlay.width / 2, cy = overlay.height / 2;
      x.beginPath(); x.moveTo(cx - 10, cy); x.lineTo(cx + 10, cy); x.moveTo(cx, cy - 10); x.lineTo(cx, cy + 10); x.stroke();
    }
    const c = activeSelected();
    if (!c || NC.ui.tool === 'type' || NC.engine.playing) return;
    const { pts, center } = clipCorners(c, NC.ui.playhead);
    x.strokeStyle = '#2d8ceb';
    x.lineWidth = 1.5;
    x.beginPath();
    pts.forEach((p, i) => (i ? x.lineTo(p[0] * k, p[1] * k) : x.moveTo(p[0] * k, p[1] * k)));
    x.closePath();
    x.stroke();
    x.fillStyle = '#fff';
    for (const p of pts) { x.fillRect(p[0] * k - 4, p[1] * k - 4, 8, 8); x.strokeRect(p[0] * k - 4, p[1] * k - 4, 8, 8); }
    const rh = rotHandle(pts);
    x.beginPath(); x.moveTo(((pts[0][0] + pts[1][0]) / 2) * k, ((pts[0][1] + pts[1][1]) / 2) * k); x.lineTo(rh[0] * k, rh[1] * k); x.stroke();
    x.beginPath(); x.arc(rh[0] * k, rh[1] * k, 5, 0, Math.PI * 2); x.fill(); x.stroke();
    x.beginPath(); x.arc(center[0] * k, center[1] * k, 5, 0, Math.PI * 2); x.moveTo(center[0] * k - 8, center[1] * k); x.lineTo(center[0] * k + 8, center[1] * k); x.moveTo(center[0] * k, center[1] * k - 8); x.lineTo(center[0] * k, center[1] * k + 8); x.stroke();
  }
  function rotHandle(pts) {
    const mx = (pts[0][0] + pts[1][0]) / 2, my = (pts[0][1] + pts[1][1]) / 2;
    const cx = (pts[0][0] + pts[2][0]) / 2, cy = (pts[0][1] + pts[2][1]) / 2;
    const dx = mx - cx, dy = my - cy, l = Math.hypot(dx, dy) || 1;
    const off = 30 / (P.dispScale || 1);
    return [mx + (dx / l) * off, my + (dy / l) * off];
  }
  function inPoly(p, pts) {
    let ins = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) ins = !ins;
    }
    return ins;
  }
  function toSeq(e) {
    const r = overlay.getBoundingClientRect();
    return [(e.clientX - r.left) / (P.dispScale || 1), (e.clientY - r.top) / (P.dispScale || 1)];
  }
  overlay.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const t = NC.ui.playhead;
    const p = toSeq(e);
    if (NC.ui.tool === 'type') {
      const Sx = NC.project.settings;
      let created;
      NC.edit('Nouveau titre', () => {
        created = NC.ops.addTitle(t);
        created.motion.posX.value = p[0] - 0;
        created.motion.posY.value = p[1];
        NC.ui.selection.clear();
        NC.ui.selection.add(created.id);
      });
      NC.emit('selection');
      NC.setTool('select');
      NC.showPanel('essential');
      setTimeout(() => { const ta = document.querySelector('.eg-text'); if (ta) { ta.focus(); ta.select(); } }, 50);
      void Sx;
      return;
    }
    let c = activeSelected();
    let mode = null;
    const tol = 8 / (P.dispScale || 1);
    if (c) {
      const { pts } = clipCorners(c, t);
      const rh = rotHandle(pts);
      if (Math.hypot(p[0] - rh[0], p[1] - rh[1]) < tol * 1.2) mode = 'rotate';
      else if (pts.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < tol)) mode = 'scale';
      else if (inPoly(p, pts)) mode = 'move';
    }
    if (!mode) {
      // sélection du clip visible le plus haut sous le curseur
      const tracks = NC.project.seq.tracks.video;
      c = null;
      for (let i = tracks.length - 1; i >= 0 && !c; i--) {
        if (tracks[i].hidden) continue;
        const cand = NC.project.seq.clips.find((k) => k.trackId === tracks[i].id && k.type === 'video' && k.enabled && t >= k.start && t < NC.clipEnd(k));
        if (cand && inPoly(p, clipCorners(cand, t).pts)) c = cand;
      }
      NC.ui.selection.clear();
      if (c) { NC.ui.selection.add(c.id); mode = 'move'; }
      NC.emit('selection');
      NC.emit('change');
      if (!c) return;
    }
    if (NC.track(c.trackId).locked) return;
    e.preventDefault();
    overlay.setPointerCapture(e.pointerId);
    const lt = t - c.start;
    const mo = c.motion;
    const x0 = NC.val(mo.posX, lt), y0 = NC.val(mo.posY, lt), s0 = NC.val(mo.scale, lt), r0 = NC.val(mo.rotation, lt);
    const d0 = Math.hypot(p[0] - x0, p[1] - y0) || 1;
    const a0 = Math.atan2(p[1] - y0, p[0] - x0);
    let changed = false;
    const mv = (ev) => {
      const q = toSeq(ev);
      changed = true;
      if (mode === 'move') {
        let dx = q[0] - p[0], dy = q[1] - p[1];
        if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
        NC.setParam(mo.posX, Math.round((x0 + dx) * 10) / 10, lt);
        NC.setParam(mo.posY, Math.round((y0 + dy) * 10) / 10, lt);
      } else if (mode === 'scale') {
        const d = Math.hypot(q[0] - x0, q[1] - y0);
        NC.setParam(mo.scale, Math.max(1, Math.round(s0 * (d / d0) * 10) / 10), lt);
      } else if (mode === 'rotate') {
        let a = r0 + ((Math.atan2(q[1] - y0, q[0] - x0) - a0) * 180) / Math.PI;
        if (ev.shiftKey) a = Math.round(a / 15) * 15;
        NC.setParam(mo.rotation, Math.round(a * 10) / 10, lt);
      }
      NC.engine.requestRender();
      NC.emit('paramLive');
    };
    const up = () => {
      overlay.removeEventListener('pointermove', mv);
      overlay.removeEventListener('pointerup', up);
      if (changed) NC.commit({ move: 'Position', scale: 'Échelle', rotate: 'Rotation' }[mode]);
    };
    overlay.addEventListener('pointermove', mv);
    overlay.addEventListener('pointerup', up);
  });
  overlay.addEventListener('pointermove', (e) => {
    if (e.buttons) return;
    if (NC.ui.tool === 'type') { overlay.style.cursor = 'text'; return; }
    const c = activeSelected();
    let cur = 'default';
    if (c) {
      const p = toSeq(e), tol = 8 / (P.dispScale || 1);
      const { pts } = clipCorners(c, NC.ui.playhead);
      const rh = rotHandle(pts);
      if (Math.hypot(p[0] - rh[0], p[1] - rh[1]) < tol * 1.2) cur = 'grab';
      else if (pts.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < tol)) cur = 'nwse-resize';
      else if (inPoly(p, pts)) cur = 'move';
    }
    overlay.style.cursor = cur;
  });
  pView.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.altKey) { e.preventDefault(); NC.stepFrames(e.deltaY > 0 ? 1 : -1); }
  }, { passive: false });

  NC.programCanvas = canvas;
  NC.drawProgramOverlay = drawOverlay;
})();
