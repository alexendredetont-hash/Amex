/* Webcut — panneau Montage (timeline) : pistes, clips, outils, interactions */
(function () {
  'use strict';
  const NC = window.NC;
  const h = NC.h, I = NC.I;
  const HEADER_W = 196;

  const TOOLS = [
    { id: 'select', icon: I.select, label: 'Outil Sélection', key: 'v' },
    { id: 'trackFwd', icon: I.trackFwd, label: 'Sélection de piste en aval', key: 'a' },
    { id: 'ripple', icon: I.ripple, label: 'Modification par propagation', key: 'b' },
    { id: 'rolling', icon: I.rolling, label: 'Modification compensée', key: 'n' },
    { id: 'rate', icon: I.rate, label: 'Rapport de vitesse', key: 'r' },
    { id: 'razor', icon: I.razor, label: 'Cutter', key: 'c' },
    { id: 'slip', icon: I.slip, label: 'Déplacer le contenu', key: 'y' },
    { id: 'slide', icon: I.slide, label: 'Faire glisser', key: 'u' },
    { id: 'pen', icon: I.pen, label: 'Plume (images clés)', key: 'p' },
    { id: 'hand', icon: I.hand, label: 'Main', key: 'h' },
    { id: 'zoom', icon: I.zoom, label: 'Zoom', key: 'z' },
    { id: 'type', icon: I.type, label: 'Texte', key: 't' },
  ];
  NC.TOOLS = TOOLS;

  const tp = NC.registerPanel('timeline', 'Montage', { key: 'Maj+3' });
  tp.el.classList.add('timeline-panel');

  /* ---------- Structure ---------- */
  const toolsEl = h('div', { class: 'tools-strip' });
  for (const t of TOOLS) {
    toolsEl.appendChild(h('button', { class: 'tool', dataset: { tool: t.id }, html: t.icon, title: t.label + ' (' + t.key.toUpperCase() + ')', onclick: () => NC.setTool(t.id) }));
  }
  const tcEl = h('div', { class: 'tl-tc', title: 'Position de la tête de lecture' }, '00:00:00:00');
  const snapBtn = h('button', { class: 'tbtn on', html: I.magnet, title: 'Magnétisme (S)', onclick: () => NC.toggleSnap() });
  const linkBtn = h('button', { class: 'tbtn on', html: I.link, title: 'Sélection liée', onclick: () => { NC.ui.linkedSelection = !NC.ui.linkedSelection; linkBtn.classList.toggle('on', NC.ui.linkedSelection); } });
  const markBtn = h('button', { class: 'tbtn', html: I.marker, title: 'Ajouter un marqueur (M)', onclick: () => NC.ops.addMarker() });
  const kfBtn = h('button', { class: 'tbtn on', html: I.keyframe, title: 'Afficher les images clés (opacité / volume) sur les clips', onclick: () => { NC.ui.showKeyframes = !NC.ui.showKeyframes; kfBtn.classList.toggle('on', NC.ui.showKeyframes); render(); } });
  const setBtn = h('button', { class: 'tbtn', html: I.wrench, title: 'Paramètres d’affichage de la séquence', onclick: (e) => settingsMenu(e) });
  const nestBtn = h('button', { class: 'tbtn', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 6h16M4 12h16M4 18h16M12 3v18"/></svg>', title: 'Ajouter un montage à toutes les pistes (Ctrl+Maj+K)', onclick: () => NC.ops.addEdit(true) });
  const ccBtn = h('button', { class: 'tbtn', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M10 10.5a2 2 0 100 3M16 10.5a2 2 0 100 3"/></svg>', title: 'Nouveau sous-titre (titre en bas de l’image)', onclick: () => NC.newTitleAtPlayhead('Texte du sous-titre', (c) => { Object.assign(c.text, { size: 48, weight: 600, bg: true, bgColor: '#000000', bgOpacity: 55, shadow: false }); c.motion.posY.value = NC.project.settings.height * 0.88; }) });
  const seqName = h('span', { class: 'tl-seqname' }, '');
  const emptyMsg = h('div', { class: 'tl-empty' }, 'Déposer le média ici pour créer une séquence');

  const scroll = h('div', { class: 'tl-scroll' });
  const content = h('div', { class: 'tl-content' });
  const rulerRow = h('div', { class: 'tl-ruler-row' });
  const corner = h('div', { class: 'tl-corner' }, tcEl, h('div', { class: 'tl-corner-tools' }, nestBtn, snapBtn, linkBtn, markBtn, setBtn, ccBtn, kfBtn));
  const rulerWrap = h('div', { class: 'tl-ruler-wrap' });
  const ruler = h('canvas', { class: 'tl-ruler' });
  rulerWrap.appendChild(ruler);
  rulerRow.append(corner, rulerWrap);
  const tracksEl = h('div', { class: 'tl-tracks' });
  const playheadEl = h('div', { class: 'tl-playhead' });
  const snapLine = h('div', { class: 'tl-snapline' });
  const marquee = h('div', { class: 'tl-marquee' });
  const inoutEl = h('div', { class: 'tl-inout' });
  content.append(rulerRow, tracksEl, inoutEl, playheadEl, snapLine, marquee);
  scroll.appendChild(content);
  scroll.appendChild(emptyMsg);

  // barre de défilement / zoom à poignées rondes
  const zoomBar = h('div', { class: 'tl-zoombar' });
  const zTrack = h('div', { class: 'zb-track' });
  const zThumb = h('div', { class: 'zb-thumb', title: 'Glisser pour faire défiler • poignées : zoom • double-clic : ajuster' }, h('span', { class: 'zb-h l' }), h('span', { class: 'zb-h r' }));
  zTrack.appendChild(zThumb);
  zoomBar.append(h('div', { class: 'zb-pad' }), zTrack);
  const zoomRange = { value: 0 };

  const meters = h('div', { class: 'meters' });
  const meterCanvas = h('canvas', { class: 'meter-canvas' });
  meters.appendChild(meterCanvas);

  const main = h('div', { class: 'tl-main' }, scroll, zoomBar);
  tp.el.append(toolsEl, main, meters);

  /* ---------- Échelle ---------- */
  const t2x = (t) => t * NC.ui.pps;
  const x2t = (x) => x / NC.ui.pps;
  const MIN_PPS = 0.5, MAX_PPS = 1200;
  function ppsToRange(p) { return Math.round((Math.log(p / MIN_PPS) / Math.log(MAX_PPS / MIN_PPS)) * 1000); }
  function rangeToPps(v) { return MIN_PPS * Math.pow(MAX_PPS / MIN_PPS, v / 1000); }
  NC.setZoom = function (pps, anchorT) {
    pps = NC.clamp(pps, MIN_PPS, MAX_PPS);
    const vw = scroll.clientWidth - HEADER_W;
    if (anchorT == null) anchorT = NC.ui.playhead;
    const anchorX = t2x(anchorT) - scroll.scrollLeft;
    NC.ui.pps = pps;
    zoomRange.value = ppsToRange(pps);
    render();
    scroll.scrollLeft = Math.max(0, t2x(anchorT) - (anchorX >= 0 && anchorX <= vw ? anchorX : vw / 2));
    drawRuler();
  };
  NC.zoomFit = function () {
    const d = Math.max(NC.seqDuration(), 5);
    const vw = Math.max(100, scroll.clientWidth - HEADER_W - 30);
    NC.setZoom(vw / d, 0);
    scroll.scrollLeft = 0;
  };
  function updZoomBar() {
    const tw = zTrack.clientWidth;
    const cw = Math.max(1, content.scrollWidth - HEADER_W), vw = Math.max(1, scroll.clientWidth - HEADER_W);
    const w = Math.max(30, Math.min(tw, (vw / cw) * tw));
    const l = (scroll.scrollLeft / Math.max(1, cw - vw)) * (tw - w) || 0;
    zThumb.style.width = w + 'px';
    zThumb.style.left = NC.clamp(l, 0, tw - w) + 'px';
  }
  NC.on('layout', updZoomBar);
  scroll.addEventListener('scroll', updZoomBar);
  zThumb.addEventListener('dblclick', () => NC.zoomFit());
  zThumb.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    zThumb.setPointerCapture(e.pointerId);
    const handle = e.target.classList.contains('zb-h') ? (e.target.classList.contains('l') ? 'l' : 'r') : null;
    const x0 = e.clientX, sl0 = scroll.scrollLeft, pps0 = NC.ui.pps;
    const tw = zTrack.clientWidth, w0 = zThumb.offsetWidth, vw = scroll.clientWidth - HEADER_W;
    const cw0 = content.scrollWidth - HEADER_W;
    const tStart = x2t(sl0), tEnd = x2t(sl0 + vw);
    const mv = (ev) => {
      const dx = ev.clientX - x0;
      if (!handle) { scroll.scrollLeft = sl0 + (dx / Math.max(1, tw - w0)) * (cw0 - vw); return; }
      const nw = Math.max(20, w0 + (handle === 'r' ? dx : -dx));
      const span = (tEnd - tStart) * (nw / w0);
      NC.ui.pps = NC.clamp(vw / Math.max(0.05, span), MIN_PPS, MAX_PPS);
      render();
      scroll.scrollLeft = t2x(handle === 'r' ? tStart : Math.max(0, tEnd - vw / NC.ui.pps));
      drawRuler();
      updZoomBar();
    };
    const up = () => { zThumb.removeEventListener('pointermove', mv); zThumb.removeEventListener('pointerup', up); void pps0; };
    zThumb.addEventListener('pointermove', mv);
    zThumb.addEventListener('pointerup', up);
  });

  NC.setTool = function (id) {
    NC.ui.tool = id;
    NC.$$('.tool', toolsEl).forEach((b) => b.classList.toggle('active', b.dataset.tool === id));
    tracksEl.dataset.tool = id;
    const t = TOOLS.find((x) => x.id === id);
    const st = document.getElementById('status-tool');
    if (st) st.textContent = t ? t.label : '';
    NC.drawProgramOverlay && NC.drawProgramOverlay();
  };
  NC.toggleSnap = function () {
    NC.ui.snapping = !NC.ui.snapping;
    snapBtn.classList.toggle('on', NC.ui.snapping);
    NC.toast('Magnétisme ' + (NC.ui.snapping ? 'activé' : 'désactivé'));
  };

  /* ---------- Rendu des pistes ---------- */
  function laneWidth() {
    return Math.max(t2x(NC.seqDuration() + 60), scroll.clientWidth - HEADER_W + 200);
  }
  function orderedTracks() {
    const s = NC.project.seq;
    return [...s.tracks.video.slice().reverse(), ...s.tracks.audio];
  }
  function headerFor(track) {
    const isV = track.kind === 'video';
    const hd = h('div', { class: 'tl-header ' + track.kind });
    const idx = NC.project.seq.tracks[track.kind].indexOf(track);
    const label = (isV ? 'V' : 'A') + (idx + 1);
    const patched = (isV ? NC.ui.srcPatchV : NC.ui.srcPatchA) === track.id;
    const patch = h('button', {
      class: 'patch' + (patched ? ' on' : ''),
      title: 'Ciblage de la source : les montages Insérer / Écraser arrivent sur cette piste',
      onclick: () => { if (isV) NC.ui.srcPatchV = track.id; else NC.ui.srcPatchA = track.id; render(); },
    }, patched ? label : '');
    const tog = (cls, on, icon, title, fn) => h('button', { class: 'thb ' + cls + (on ? ' on' : ''), html: icon, title, onclick: fn });
    const lock = tog('lock', track.locked, track.locked ? I.lock : I.unlock, 'Verrouiller la piste', () => NC.edit('Verrouillage de piste', () => (track.locked = !track.locked)));
    const name = h('button', { class: 'tname' + (track.targeted ? ' on' : ''), title: 'Ciblage de la piste (Ctrl+K, flèches haut/bas, Q/W…) — double-clic pour renommer', onclick: () => { track.targeted = !track.targeted; render(); } }, /^[VA]\d+$/.test(track.name) ? label : track.name);
    name.addEventListener('dblclick', () => NC.prompt('Renommer la piste', 'Nom', track.name, (v) => v && NC.edit('Renommer la piste', () => (track.name = v))));
    const btns = h('div', { class: 'th-btns' });
    btns.appendChild(tog('sync', track.sync, '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="6" width="14" height="12" rx="1"/><path d="M17 10l4-2v8l-4-2M7 10h6M7 14h4"/></svg>', 'Verrouillage de la synchronisation (suit les insertions et propagations)', () => NC.edit('Verrouillage de synchro', () => (track.sync = !track.sync))));
    if (isV) {
      btns.appendChild(tog('eye', !track.hidden, track.hidden ? I.eyeOff : I.eye, 'Activer/désactiver la sortie de la piste', () => NC.edit('Sortie de piste', () => (track.hidden = !track.hidden))));
    } else {
      btns.appendChild(h('button', { class: 'thb txt mute' + (track.muted ? ' on' : ''), title: 'Couper le son de la piste', onclick: () => NC.edit('Muet', () => (track.muted = !track.muted)) }, 'M'));
      btns.appendChild(h('button', { class: 'thb txt solo' + (track.solo ? ' on' : ''), title: 'Solo', onclick: () => NC.edit('Solo', () => (track.solo = !track.solo)) }, 'S'));
    }
    hd.append(patch, lock, name, btns);
    if (!isV && track.height >= 60 && !/^[VA]\d+$/.test(track.name) === false) hd.appendChild(h('span', { class: 'th-sub' }, 'Audio ' + (idx + 1)));
    const rz = h('div', { class: 'th-resize', title: 'Glisser pour redimensionner la piste' });
    rz.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      rz.setPointerCapture(e.pointerId);
      const y0 = e.clientY, h0 = track.height;
      const mv = (ev) => { track.height = NC.clamp(h0 + (ev.clientY - y0) * (isV ? -1 : 1), 28, 220); render(); };
      const up = () => { rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); };
      rz.addEventListener('pointermove', mv);
      rz.addEventListener('pointerup', up);
    });
    hd.appendChild(rz);
    hd.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      NC.contextMenu(e.clientX, e.clientY, [
        { label: 'Renommer…', action: () => NC.prompt('Renommer la piste', 'Nom', track.name, (v) => v && NC.edit('Renommer la piste', () => (track.name = v))) },
        { label: 'Ajouter une piste vidéo', action: () => NC.ops.addTrack('video') },
        { label: 'Ajouter une piste audio', action: () => NC.ops.addTrack('audio') },
        '-',
        { label: 'Supprimer cette piste', action: () => NC.ops.deleteTrack(track.id) },
        '-',
        { label: 'Hauteur : compacte', action: () => { track.height = 32; render(); } },
        { label: 'Hauteur : normale', action: () => { track.height = isV ? 54 : 48; render(); } },
        { label: 'Hauteur : grande', action: () => { track.height = 110; render(); } },
      ]);
    });
    return hd;
  }

  function clipEl(c) {
    const m = NC.media(c.mediaId);
    const track = NC.track(c.trackId);
    const w = Math.max(2, t2x(NC.clipDur(c)));
    const sel = NC.ui.selection.has(c.id);
    const kind = c.gen === 'title' ? 'title' : m ? m.type : 'video';
    const fromVideo = m && m.type === 'video';
    const el = h('div', {
      class: 'clip ' + c.type + ' k-' + kind + (fromVideo ? ' from-video' : '') + (sel ? ' selected' : '') + (c.enabled ? '' : ' disabled') + (m && m.offline ? ' offline' : '') + (track.locked ? ' locked' : ''),
      dataset: { id: c.id },
      style: { left: t2x(c.start) + 'px', width: w + 'px' },
    });
    if (c.label && NC.LABEL_COLORS[c.label]) el.style.setProperty('--clip', NC.LABEL_COLORS[c.label]);
    if (c.type === 'video' && m && m.thumb && track.height > 34 && kind !== 'adjust') {
      el.appendChild(h('div', { class: 'clip-thumbs', style: { backgroundImage: 'url(' + m.thumb + ')' } }));
    }
    if (c.type === 'audio' && m && m.peaks && track.height > 26) el.appendChild(waveCanvas(c, m, w, track.height));
    const badges = [];
    if (c.speed !== 1 || c.reverse) badges.push(h('span', { class: 'badge' }, (c.reverse ? '◀ ' : '') + Math.round(c.speed * 100) + '%'));
    if (c.freeze != null) badges.push(h('span', { class: 'badge' }, 'fixe'));
    const suffix = c.linkId && fromVideo ? (c.type === 'video' ? ' [V]' : ' [A]') : '';
    const nm = c.gen === 'title' ? (c.text.text.split('\n')[0] || 'Titre') : c.name + suffix;
    const fx = h('span', { class: 'clip-fx' + (c.effects.length ? ' on' : ''), title: c.effects.length ? c.effects.map((f) => NC.EFFECTS[f.type].name).join(', ') : 'Aucun effet' }, 'fx');
    const tagIc = c.type === 'audio' && c.audio.tag && NC.AUDIO_TAGS ? NC.AUDIO_TAGS[c.audio.tag] : null;
    const wave = tagIc ? h('span', { class: 'clip-wave-ic tag', title: tagIc.label, html: tagIc.icon }) : c.type === 'audio' ? h('span', { class: 'clip-wave-ic', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4"/></svg>' }) : null;
    el.appendChild(h('div', { class: 'clip-label' }, h('span', { class: 'clip-name' }, nm), ...badges, h('span', { class: 'spacer' }), wave, fx));
    if (NC.ui.showKeyframes && track.height >= 34) el.appendChild(rubberBand(c, w, track.height));
    return el;
  }

  function waveCanvas(c, m, w, th) {
    const cw = Math.min(Math.ceil(w), 6000);
    const ch = Math.max(10, th - 16);
    const cv = h('canvas', { class: 'clip-wave', width: cw, height: ch });
    const x = cv.getContext('2d');
    const peaks = m.peaks, perSec = 100;
    const dur = NC.clipDur(c);
    const vol = NC.dbToGain(NC.val(c.audio.volume, 0));
    x.fillStyle = m.type === 'video' ? '#5fb6f2' : '#93cf62';
    for (let i = 0; i < cw; i++) {
      const t0 = (i / cw) * dur, t1 = ((i + 1) / cw) * dur;
      let s0 = c.reverse ? c.out - t1 * c.speed : c.in + t0 * c.speed;
      let s1 = c.reverse ? c.out - t0 * c.speed : c.in + t1 * c.speed;
      const a = Math.floor(s0 * perSec), b = Math.max(a + 1, Math.ceil(s1 * perSec));
      let mx = 0;
      for (let j = a; j < b && j < peaks.length; j++) if (peaks[j] > mx) mx = peaks[j];
      const hh = Math.min(1, mx * vol) * ch * 0.5;
      x.fillRect(i, ch / 2 - hh, 1, Math.max(1, hh * 2));
    }
    return cv;
  }

  // ligne d'images clés (opacité vidéo / volume audio)
  function bandParam(c) { return c.type === 'video' ? c.opacity.opacity : c.audio.volume; }
  function bandY(c, v, H) {
    if (c.type === 'video') return (1 - v / 100) * (H - 6) + 3;
    const g = NC.clamp((v + 60) / 66, 0, 1); // -60..+6 dB
    return (1 - g) * (H - 6) + 3;
  }
  function bandV(c, y, H) {
    const g = 1 - (y - 3) / (H - 6);
    if (c.type === 'video') return NC.clamp(Math.round(g * 100), 0, 100);
    return NC.clamp(Math.round((g * 66 - 60) * 10) / 10, -60, 6);
  }
  function rubberBand(c, w, H) {
    const p = bandParam(c);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'band');
    svg.setAttribute('width', w);
    svg.setAttribute('height', H - 2);
    const pts = [];
    if (NC.isAnimated(p)) {
      pts.push([0, bandY(c, NC.val(p, 0), H)]);
      for (const k of p.keys) pts.push([t2x(k.t), bandY(c, k.v, H)]);
      pts.push([w, bandY(c, NC.val(p, NC.clipDur(c)), H)]);
    } else pts.push([0, bandY(c, p.value, H)], [w, bandY(c, p.value, H)]);
    const pl = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    pl.setAttribute('points', pts.map((q) => q.join(',')).join(' '));
    pl.setAttribute('class', 'band-line');
    svg.appendChild(pl);
    if (NC.isAnimated(p)) {
      p.keys.forEach((k, i) => {
        const d = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        d.setAttribute('x', t2x(k.t) - 4); d.setAttribute('y', bandY(c, k.v, H) - 4);
        d.setAttribute('width', 8); d.setAttribute('height', 8);
        d.setAttribute('transform', 'rotate(45 ' + t2x(k.t) + ' ' + bandY(c, k.v, H) + ')');
        d.setAttribute('class', 'band-kf');
        d.dataset.ki = i;
        svg.appendChild(d);
      });
    }
    return svg;
  }

  function transitionEl(tr) {
    const [a, b] = NC.engine.transRange(tr);
    const def = NC.TRANSITIONS[tr.type] || { name: tr.type };
    const el = h('div', {
      class: 'transition' + (NC.ui.selTransition === tr.id ? ' selected' : '') + (tr.clipA && tr.clipB ? '' : ' single'),
      dataset: { tr: tr.id },
      title: def.name + ' — ' + tr.duration.toFixed(2) + ' s (double-clic : durée)',
      style: { left: t2x(a) + 'px', width: Math.max(6, t2x(b - a)) + 'px' },
    }, h('span', null, def.name));
    return el;
  }

  function render() {
    const lw = laneWidth();
    content.style.width = HEADER_W + lw + 'px';
    tracksEl.innerHTML = '';
    const s = NC.project.seq;
    if (!NC.ui.srcPatchV || !NC.track(NC.ui.srcPatchV)) NC.ui.srcPatchV = s.tracks.video[0].id;
    if (!NC.ui.srcPatchA || !NC.track(NC.ui.srcPatchA)) NC.ui.srcPatchA = s.tracks.audio[0].id;
    const tracks = orderedTracks();
    let lastKind = null;
    const capList = s.captions || [];
    if (capList.length) {
      const st = s.captionStyle || {};
      const row = h('div', { class: 'tl-row cap-row', style: { height: '30px' } });
      const hd = h('div', { class: 'tl-header cap' }, h('span', { class: 'cap-name' }, 'Sous-titres'), h('span', { class: 'spacer' }),
        h('button', { class: 'thb eye' + (st.visible === false ? '' : ' on'), html: st.visible === false ? I.eyeOff : I.eye, title: 'Afficher les sous-titres', onclick: () => NC.edit('Afficher les sous-titres', () => { s.captionStyle = Object.assign({}, s.captionStyle, { visible: st.visible === false }); }) }));
      const lane = h('div', { class: 'tl-lane cap-lane', style: { width: lw + 'px' } });
      for (const c of capList) lane.appendChild(h('div', { class: 'cap-block', dataset: { cap: c.id }, title: c.text, style: { left: t2x(c.start) + 'px', width: Math.max(4, t2x(c.end - c.start)) + 'px' } }, c.text.split('\n')[0]));
      row.append(hd, lane);
      tracksEl.appendChild(row);
    }
    for (const track of tracks) {
      if (lastKind === 'video' && track.kind === 'audio') tracksEl.appendChild(h('div', { class: 'tl-divider' }, h('div', { class: 'tl-divider-h' })));
      lastKind = track.kind;
      const row = h('div', { class: 'tl-row ' + track.kind + (track.locked ? ' locked' : ''), dataset: { track: track.id }, style: { height: track.height + 'px' } });
      const lane = h('div', { class: 'tl-lane', dataset: { track: track.id }, style: { width: lw + 'px' } });
      for (const c of s.clips) if (c.trackId === track.id) lane.appendChild(clipEl(c));
      for (const tr of s.transitions) if (tr.trackId === track.id) lane.appendChild(transitionEl(tr));
      if (NC.ui.selGap && NC.ui.selGap.trackId === track.id) {
        const g = NC.ui.selGap;
        lane.appendChild(h('div', { class: 'gap-sel', style: { left: t2x(g.a) + 'px', width: t2x(g.b - g.a) + 'px' } }));
      }
      row.append(headerFor(track), lane);
      tracksEl.appendChild(row);
    }
    const addRow = h('div', { class: 'tl-row add-row' },
      h('div', { class: 'tl-header add' },
        h('button', { class: 'tbtn small', onclick: () => NC.ops.addTrack('video'), title: 'Ajouter une piste vidéo' }, '+ Vidéo'),
        h('button', { class: 'tbtn small', onclick: () => NC.ops.addTrack('audio'), title: 'Ajouter une piste audio' }, '+ Audio')),
      h('div', { class: 'tl-lane empty', style: { width: lw + 'px' } }));
    tracksEl.appendChild(addRow);
    NC.setPanelTitle('timeline', NC.project.settings.name);
    seqName.textContent = '';
    emptyMsg.style.display = s.clips.length ? 'none' : '';
    requestAnimationFrame(updZoomBar);
    updateInOut();
    updatePlayhead();
    drawRuler();
  }
  NC.renderTimeline = render;

  function updateInOut() {
    const s = NC.project.seq;
    if (s.inPoint == null && s.outPoint == null) { inoutEl.style.display = 'none'; return; }
    const a = s.inPoint || 0, b = s.outPoint != null ? s.outPoint : NC.seqDuration();
    inoutEl.style.display = '';
    inoutEl.style.left = HEADER_W + t2x(a) + 'px';
    inoutEl.style.width = Math.max(1, t2x(b - a)) + 'px';
  }
  function updatePlayhead() {
    playheadEl.style.left = HEADER_W + t2x(NC.ui.playhead) + 'px';
    tcEl.textContent = NC.tc(NC.ui.playhead);
  }
  function followPlayhead() {
    if (document.body.classList.contains('dragging-clip')) return;
    const x = t2x(NC.ui.playhead);
    const vw = scroll.clientWidth - HEADER_W;
    if (x > scroll.scrollLeft + vw - 20) scroll.scrollLeft = NC.engine.playing ? x - 40 : x - vw / 2;
    else if (x < scroll.scrollLeft) scroll.scrollLeft = Math.max(0, NC.engine.playing ? x - 40 : x - vw / 2);
  }

  /* ---------- Règle ---------- */
  function drawRuler() {
    const dpr = devicePixelRatio || 1;
    const vw = Math.max(10, scroll.clientWidth - HEADER_W);
    const H = 56;
    if (ruler.width !== Math.round(vw * dpr) || ruler.height !== H * dpr) {
      ruler.width = Math.round(vw * dpr); ruler.height = H * dpr;
      ruler.style.width = vw + 'px'; ruler.style.height = H + 'px';
    }
    const x = ruler.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.fillStyle = '#1d1d1d';
    x.fillRect(0, 0, vw, H);
    const sl = scroll.scrollLeft;
    const pps = NC.ui.pps, fps = NC.fps();
    const steps = [1 / fps, 2 / fps, 5 / fps, 10 / fps, 0.5, 1, 2, 4, 8, 16, 30, 60, 120, 300, 600, 1800, 3600];
    let major = steps.find((st) => st * pps >= 105) || 3600;
    const minorDiv = major <= (1 / fps) * 10 ? Math.max(1, Math.round(major * fps)) : 8;
    const minor = major / minorDiv;
    const t0 = Math.floor(x2t(sl) / minor) * minor;
    const t1 = x2t(sl + vw);
    x.strokeStyle = '#6a6a6a';
    x.fillStyle = '#b8b8b8';
    x.font = '11px "Segoe UI", system-ui, sans-serif';
    x.beginPath();
    for (let t = t0, i = 0; t <= t1 && i < 5000; t += minor, i++) {
      const px = Math.round(t2x(t) - sl) + 0.5;
      const isMajor = Math.abs(t / major - Math.round(t / major)) < 1e-6;
      x.moveTo(px, H - 5);
      x.lineTo(px, isMajor ? H - 17 : H - 10);
      if (isMajor) x.fillText(NC.tc(t), px - 2, H - 24);
    }
    x.stroke();
    const s = NC.project.seq;
    // bande jaune : zone contenant des clips
    const dEnd = NC.seqDuration();
    if (dEnd > 0) { x.fillStyle = '#e8e23a'; x.fillRect(-sl, H - 4, t2x(dEnd), 3); }
    // entrée / sortie
    if (s.inPoint != null || s.outPoint != null) {
      const a = t2x(s.inPoint || 0) - sl, b = t2x(s.outPoint != null ? s.outPoint : dEnd) - sl;
      x.fillStyle = 'rgba(255,255,255,.16)';
      x.fillRect(a, H - 17, b - a, 13);
      x.fillStyle = '#d0d0d0';
      if (s.inPoint != null) x.fillRect(a, H - 17, 2, 13);
      if (s.outPoint != null) x.fillRect(b - 2, H - 17, 2, 13);
    }
    // tête de lecture
    const phx = t2x(NC.ui.playhead) - sl;
    if (phx > -8 && phx < vw + 8) {
      x.fillStyle = '#2d8ceb';
      x.beginPath();
      x.moveTo(phx - 6, H - 18); x.lineTo(phx + 6, H - 18); x.lineTo(phx + 6, H - 9); x.lineTo(phx, H - 4); x.lineTo(phx - 6, H - 9);
      x.closePath(); x.fill();
      x.fillRect(phx - 0.75, H - 4, 1.5, 4);
    }
    // marqueurs
    for (const mk of s.markers) {
      const px = t2x(mk.time) - sl;
      if (px < -10 || px > vw + 10) continue;
      x.fillStyle = mk.color || '#2d8ceb';
      x.beginPath();
      x.moveTo(px - 5, 4); x.lineTo(px + 5, 4); x.lineTo(px + 5, 11); x.lineTo(px, 16); x.lineTo(px - 5, 11);
      x.closePath(); x.fill();
      if (mk.name && pps * 2 > 30) { x.fillStyle = '#e6e6e6'; x.fillText(mk.name, px + 8, 13); }
    }
  }
  NC.drawRuler = drawRuler;
  scroll.addEventListener('scroll', drawRuler);

  rulerWrap.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    rulerWrap.setPointerCapture(e.pointerId);
    NC.engine.pause();
    const go = (ev) => {
      const r = rulerWrap.getBoundingClientRect();
      let t = Math.max(0, x2t(ev.clientX - r.left + scroll.scrollLeft));
      if (ev.shiftKey || NC.ui.snapping) {
        const sn = NC.ops.snap(t, NC.ops.snapTargets().filter((p) => p !== NC.ui.playhead));
        t = sn.t;
      }
      NC.engine.seek(NC.snapToFrame(t));
    };
    go(e);
    const up = () => { rulerWrap.removeEventListener('pointermove', go); rulerWrap.removeEventListener('pointerup', up); };
    rulerWrap.addEventListener('pointermove', go);
    rulerWrap.addEventListener('pointerup', up);
  });
  rulerWrap.addEventListener('dblclick', (e) => {
    const r = rulerWrap.getBoundingClientRect();
    const t = x2t(e.clientX - r.left + scroll.scrollLeft);
    const mk = NC.project.seq.markers.find((m) => Math.abs(t2x(m.time) - t2x(t)) < 7);
    if (mk) NC.editMarker(mk);
  });
  rulerWrap.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const r = rulerWrap.getBoundingClientRect();
    const t = x2t(e.clientX - r.left + scroll.scrollLeft);
    const mk = NC.project.seq.markers.find((m) => Math.abs(t2x(m.time) - t2x(t)) < 7);
    NC.contextMenu(e.clientX, e.clientY, [
      { label: 'Ajouter un marqueur ici', action: () => NC.ops.addMarker(t) },
      mk && { label: 'Modifier le marqueur…', action: () => NC.editMarker(mk) },
      mk && { label: 'Supprimer le marqueur', action: () => NC.edit('Supprimer le marqueur', () => (NC.project.seq.markers = NC.project.seq.markers.filter((x) => x !== mk))) },
      '-',
      { label: 'Effacer tous les marqueurs', action: () => NC.edit('Effacer les marqueurs', () => (NC.project.seq.markers = [])) },
      { label: 'Effacer entrée et sortie', key: 'ctrl+shift+x', action: () => NC.edit('Effacer entrée/sortie', () => { NC.project.seq.inPoint = NC.project.seq.outPoint = null; }) },
    ]);
  });

  NC.editMarker = function (mk) {
    const name = h('input', { class: 'inp wide', value: mk.name || '' });
    const com = h('textarea', { class: 'inp wide', rows: 3 }, mk.comment || '');
    const tc = h('input', { class: 'inp', value: NC.tc(mk.time) });
    let color = mk.color || '#2d8ceb';
    const colors = h('div', { class: 'swatches' }, ...Object.values(NC.LABEL_COLORS).map((c) => {
      const s = h('button', { class: 'swatch' + (c === color ? ' on' : ''), style: { background: c } });
      s.onclick = () => { color = c; NC.$$('.swatch', colors).forEach((x) => x.classList.remove('on')); s.classList.add('on'); };
      return s;
    }));
    NC.modal({
      title: 'Marqueur',
      body: h('div', { class: 'form' }, h('label', { class: 'field' }, h('span', null, 'Nom'), name), h('label', { class: 'field' }, h('span', null, 'Position'), tc), h('label', { class: 'field' }, h('span', null, 'Commentaire'), com), h('div', { class: 'field' }, h('span', null, 'Couleur'), colors)),
      buttons: [
        { label: 'Supprimer', danger: true, action: () => NC.edit('Supprimer le marqueur', () => (NC.project.seq.markers = NC.project.seq.markers.filter((x) => x !== mk))) },
        { label: 'Annuler' },
        { label: 'OK', primary: true, action: () => NC.edit('Modifier le marqueur', () => { mk.name = name.value; mk.comment = com.value; mk.color = color; const t = NC.parseTC(tc.value); if (t != null) mk.time = t; }) },
      ],
    });
  };

  /* ---------- Coordonnées ---------- */
  function laneTimeAt(ev) {
    const r = tracksEl.getBoundingClientRect();
    return Math.max(0, x2t(ev.clientX - r.left - HEADER_W));
  }
  function trackAtY(clientY) {
    const rows = NC.$$('.tl-row[data-track]', tracksEl);
    for (const row of rows) {
      const r = row.getBoundingClientRect();
      if (clientY >= r.top && clientY < r.bottom) return NC.track(row.dataset.track);
    }
    return null;
  }
  function nearestTrackOfKind(clientY, kind) {
    const rows = NC.$$('.tl-row.' + kind + '[data-track]', tracksEl);
    let best = null, bd = Infinity;
    for (const row of rows) {
      const r = row.getBoundingClientRect();
      const d = clientY < r.top ? r.top - clientY : clientY > r.bottom ? clientY - r.bottom : 0;
      if (d < bd) { bd = d; best = NC.track(row.dataset.track); }
    }
    return best;
  }

  /* ---------- Sélection ---------- */
  function selectClip(c, add, ignoreLink) {
    const group = NC.ui.linkedSelection && !ignoreLink ? [c, ...NC.linked(c)] : [c];
    if (add) {
      const on = NC.ui.selection.has(c.id);
      group.forEach((g) => (on ? NC.ui.selection.delete(g.id) : NC.ui.selection.add(g.id)));
    } else if (!NC.ui.selection.has(c.id)) {
      NC.ui.selection.clear();
      group.forEach((g) => NC.ui.selection.add(g.id));
    }
    NC.ui.selTransition = null;
    NC.ui.selGap = null;
    NC.emit('selection');
  }

  /* ---------- Interactions souris ---------- */
  const EDGE = 7;
  function hitEdge(clipDom, ev) {
    const r = clipDom.getBoundingClientRect();
    const e = Math.min(EDGE, r.width / 3);
    if (ev.clientX - r.left < e) return 'start';
    if (r.right - ev.clientX < e) return 'end';
    return null;
  }

  tracksEl.addEventListener('pointermove', (ev) => {
    if (ev.buttons) return;
    const cd = ev.target.closest('.clip');
    let cur = '';
    const tool = NC.ui.tool;
    if (cd) {
      const edge = hitEdge(cd, ev);
      if (tool === 'select' && edge) cur = edge === 'start' ? 'trim-in' : 'trim-out';
      else if (tool === 'ripple' && edge) cur = edge === 'start' ? 'ripple-in' : 'ripple-out';
      else if (tool === 'rolling' && edge) cur = 'rolling';
      else if (tool === 'rate' && edge) cur = 'rate';
    }
    tracksEl.dataset.cursor = cur;
    if (tool === 'razor') showRazorLine(ev);
  });
  tracksEl.addEventListener('pointerleave', () => { snapLine.style.display = 'none'; });
  function showRazorLine(ev) {
    const cd = ev.target.closest('.clip');
    if (!cd) { snapLine.style.display = 'none'; return; }
    let t = laneTimeAt(ev);
    const sn = NC.ops.snap(t, NC.ops.snapTargets());
    t = sn.t;
    snapLine.style.display = 'block';
    snapLine.classList.toggle('razor', true);
    snapLine.style.left = HEADER_W + t2x(t) + 'px';
  }

  tracksEl.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    if (ev.target.closest('.tl-header')) return;
    const tool = NC.ui.tool;
    const trDom = ev.target.closest('.transition');
    const cd = ev.target.closest('.clip');
    const lane = ev.target.closest('.tl-lane');
    if (tool === 'hand') return startHand(ev);
    if (tool === 'zoom') { const t = laneTimeAt(ev); NC.setZoom(NC.ui.pps * (ev.altKey ? 0.5 : 2), t); return; }
    if (trDom && tool === 'select') {
      NC.ui.selTransition = trDom.dataset.tr;
      NC.ui.selection.clear();
      NC.ui.selGap = null;
      NC.emit('selection');
      render();
      return startTransitionDrag(ev, trDom);
    }
    if (!cd) {
      if (!lane || lane.classList.contains('empty')) return;
      if (tool === 'trackFwd') return trackSelect(ev, lane);
      // clic dans le vide : sélection d'un espace vide ou rectangle de sélection
      const t = laneTimeAt(ev);
      const trackId = lane.dataset.track;
      if (!ev.shiftKey) NC.ui.selection.clear();
      NC.ui.selTransition = null;
      const clips = NC.clipsOn(trackId);
      const prev = clips.filter((c) => NC.clipEnd(c) <= t).pop();
      const next = clips.find((c) => c.start > t);
      NC.ui.selGap = next ? { trackId, a: prev ? NC.clipEnd(prev) : 0, b: next.start } : null;
      NC.emit('selection');
      render();
      return startMarquee(ev);
    }
    const c = NC.clip(cd.dataset.id);
    if (!c) return;
    const track = NC.track(c.trackId);
    if (tool === 'pen' && ev.target.closest('.band')) return penDown(ev, c, cd);
    if (ev.target.classList.contains('band-kf') && tool === 'select') return penDown(ev, c, cd);
    if (tool === 'razor') {
      if (track.locked) return;
      let t = laneTimeAt(ev);
      t = NC.ops.snap(t, NC.ops.snapTargets()).t;
      NC.ops.razorAt(c, t, ev.shiftKey, ev.altKey);
      return;
    }
    if (tool === 'trackFwd') return trackSelect(ev, lane);
    const edge = hitEdge(cd, ev);
    if (!NC.ui.selection.has(c.id) || ev.shiftKey) selectClip(c, ev.shiftKey, ev.altKey);
    else if (ev.altKey) { NC.ui.selection.clear(); NC.ui.selection.add(c.id); NC.emit('selection'); }
    if (ev.shiftKey) { render(); return; }
    if (track.locked) { render(); return; }
    if (tool === 'select' && edge) return startTrim(ev, c, edge, 'trim');
    if (tool === 'ripple' && edge) return startTrim(ev, c, edge, 'ripple');
    if (tool === 'rolling' && edge) return startRolling(ev, c, edge);
    if (tool === 'rate' && edge) return startTrim(ev, c, edge, 'rate');
    if (tool === 'slip') return startSlip(ev, c);
    if (tool === 'slide') return startSlide(ev, c);
    if (tool === 'select' || tool === 'ripple' || tool === 'rolling' || tool === 'rate' || tool === 'pen') return startMove(ev, c);
  });

  tracksEl.addEventListener('pointerdown', (ev) => {
    const b = ev.target.closest('.cap-block');
    if (!b || ev.button !== 0) return;
    ev.stopPropagation();
    const c = (NC.project.seq.captions || []).find((x) => x.id === b.dataset.cap);
    if (!c) return;
    const r = b.getBoundingClientRect();
    const mode = ev.clientX - r.left < 6 ? 'in' : r.right - ev.clientX < 6 ? 'out' : 'move';
    const t0 = laneTimeAt(ev), s0 = c.start, e0 = c.end;
    let moved = false;
    tracksEl.setPointerCapture(ev.pointerId);
    const mv = (e) => {
      const d = NC.snapToFrame(laneTimeAt(e) - t0);
      if (!moved && Math.abs(t2x(d)) < 3) return;
      moved = true;
      if (mode === 'move') { c.start = Math.max(0, s0 + d); c.end = c.start + (e0 - s0); }
      else if (mode === 'in') c.start = NC.clamp(s0 + d, 0, e0 - NC.frame());
      else c.end = Math.max(s0 + NC.frame(), e0 + d);
      b.style.left = t2x(c.start) + 'px';
      b.style.width = Math.max(4, t2x(c.end - c.start)) + 'px';
      NC.engine.requestRender();
    };
    const up = () => {
      tracksEl.removeEventListener('pointermove', mv);
      tracksEl.removeEventListener('pointerup', up);
      if (moved) { NC.project.seq.captions.sort((x, y) => x.start - y.start); NC.commit('Modifier le sous-titre'); }
      else { NC.engine.seek(c.start); NC.showPanel('textPanel'); }
    };
    tracksEl.addEventListener('pointermove', mv);
    tracksEl.addEventListener('pointerup', up);
  }, true);
  tracksEl.addEventListener('dblclick', (ev) => {
    const trDom = ev.target.closest('.transition');
    if (trDom) {
      const tr = NC.project.seq.transitions.find((x) => x.id === trDom.dataset.tr);
      if (tr) NC.transitionDialog(tr);
      return;
    }
    const cd = ev.target.closest('.clip');
    if (!cd) return;
    const c = NC.clip(cd.dataset.id);
    if (!c) return;
    if (c.gen === 'title') { NC.showPanel('essential'); return; }
    if (c.mediaId) NC.source.load(c.mediaId, c.in);
  });

  function startHand(ev) {
    const x0 = ev.clientX, y0 = ev.clientY, sl = scroll.scrollLeft, st = scroll.scrollTop;
    tracksEl.setPointerCapture(ev.pointerId);
    const mv = (e) => { scroll.scrollLeft = sl - (e.clientX - x0); scroll.scrollTop = st - (e.clientY - y0); };
    const up = () => { tracksEl.removeEventListener('pointermove', mv); tracksEl.removeEventListener('pointerup', up); };
    tracksEl.addEventListener('pointermove', mv);
    tracksEl.addEventListener('pointerup', up);
  }

  function trackSelect(ev, lane) {
    const t = laneTimeAt(ev);
    const tid = lane && lane.dataset.track;
    NC.ui.selection.clear();
    for (const c of NC.project.seq.clips) {
      if (NC.clipEnd(c) > t && (!ev.shiftKey || c.trackId === tid)) NC.ui.selection.add(c.id);
    }
    NC.emit('selection');
    render();
    // puis déplacement de la sélection
    const first = NC.selectedClips().sort((a, b) => a.start - b.start)[0];
    if (first) startMove(ev, first, true);
  }

  function startMarquee(ev) {
    const r0 = content.getBoundingClientRect();
    const x0 = ev.clientX - r0.left, y0 = ev.clientY - r0.top;
    let active = false;
    tracksEl.setPointerCapture(ev.pointerId);
    const base = new Set(NC.ui.selection);
    const mv = (e) => {
      const r = content.getBoundingClientRect();
      const x1 = e.clientX - r.left, y1 = e.clientY - r.top;
      if (!active && Math.hypot(x1 - x0, y1 - y0) < 4) return;
      active = true;
      Object.assign(marquee.style, { display: 'block', left: Math.min(x0, x1) + 'px', top: Math.min(y0, y1) + 'px', width: Math.abs(x1 - x0) + 'px', height: Math.abs(y1 - y0) + 'px' });
      const mr = marquee.getBoundingClientRect();
      NC.ui.selection = new Set(base);
      NC.$$('.clip', tracksEl).forEach((cd) => {
        const cr = cd.getBoundingClientRect();
        const hit = cr.right > mr.left && cr.left < mr.right && cr.bottom > mr.top && cr.top < mr.bottom;
        cd.classList.toggle('selected', hit || base.has(cd.dataset.id));
        if (hit) NC.ui.selection.add(cd.dataset.id);
      });
    };
    const up = () => {
      tracksEl.removeEventListener('pointermove', mv);
      tracksEl.removeEventListener('pointerup', up);
      marquee.style.display = 'none';
      if (active) { NC.ui.selGap = null; NC.emit('selection'); render(); }
      else if (!NC.ui.selGap) {
        // simple clic : déplace la tête de lecture
        NC.engine.pause();
        NC.engine.seek(NC.snapToFrame(laneTimeAt(ev)));
      }
    };
    tracksEl.addEventListener('pointermove', mv);
    tracksEl.addEventListener('pointerup', up);
  }

  function showSnap(t) {
    if (t == null) { snapLine.style.display = 'none'; return; }
    snapLine.classList.remove('razor');
    snapLine.style.display = 'block';
    snapLine.style.left = HEADER_W + t2x(t) + 'px';
  }

  /* --- Déplacement --- */
  function startMove(ev, c, forceNoTrackChange) {
    const sel = NC.selectedClips().filter((x) => !NC.track(x.trackId).locked);
    if (!sel.length) return;
    const ids = new Set(sel.map((x) => x.id));
    const t0 = laneTimeAt(ev);
    const orig = sel.map((x) => ({ c: x, start: x.start, trackId: x.trackId }));
    const targets = NC.ops.snapTargets(ids);
    const minStart = Math.min(...sel.map((x) => x.start));
    const refTrack = NC.track(c.trackId);
    let moved = false, dt = 0, dTrack = 0, dup = false;
    tracksEl.setPointerCapture(ev.pointerId);
    const doms = NC.$$('.clip', tracksEl).filter((d) => ids.has(d.dataset.id));
    const mv = (e) => {
      const t = laneTimeAt(e);
      if (!moved && Math.abs(t2x(t - t0)) < 4 && Math.abs(e.clientY - ev.clientY) < 6) return;
      moved = true;
      document.body.classList.add('dragging-clip');
      dt = t - t0;
      // aimantation sur les bords de la sélection
      let best = null;
      for (const o of orig) {
        for (const edge of [o.start + dt, o.start + dt + NC.clipDur(o.c)]) {
          const sn = NC.ops.snap(edge, targets);
          if (sn.snapped != null && (best == null || Math.abs(sn.t - edge) < Math.abs(best.d))) best = { d: sn.t - edge, at: sn.t };
        }
      }
      if (best) dt += best.d;
      showSnap(best ? best.at : null);
      if (minStart + dt < 0) dt = -minStart;
      dt = NC.snapToFrame(dt);
      // changement de piste
      if (!forceNoTrackChange) {
        const tt = nearestTrackOfKind(e.clientY, refTrack.kind);
        if (tt) {
          const arr = NC.project.seq.tracks[refTrack.kind];
          dTrack = arr.indexOf(tt) - arr.indexOf(refTrack);
        }
      }
      dup = e.altKey;
      for (const d of doms) {
        const o = orig.find((x) => x.c.id === d.dataset.id);
        d.style.left = t2x(o.start + dt) + 'px';
        d.classList.add('moving');
        d.classList.toggle('dup', dup);
        const kind = NC.track(o.trackId).kind;
        const arr = NC.project.seq.tracks[kind];
        const delta = kind === refTrack.kind ? dTrack : -dTrack; // l'audio lié suit en miroir
        const ni = NC.clamp(arr.findIndex((x) => x.id === o.trackId) + delta, 0, arr.length - 1);
        const row = tracksEl.querySelector('.tl-row[data-track="' + arr[ni].id + '"]');
        const origRow = tracksEl.querySelector('.tl-row[data-track="' + o.trackId + '"]');
        if (row && origRow) d.style.transform = 'translateY(' + (row.getBoundingClientRect().top - origRow.getBoundingClientRect().top) + 'px)';
      }
      tcEl.textContent = (dt >= 0 ? '+' : '-') + NC.tc(Math.abs(dt));
    };
    const up = (e) => {
      tracksEl.removeEventListener('pointermove', mv);
      tracksEl.removeEventListener('pointerup', up);
      document.body.classList.remove('dragging-clip');
      showSnap(null);
      if (!moved) {
        if (!ev.shiftKey && !ev.altKey) {
          // clic simple : sélectionne uniquement ce groupe
          NC.ui.selection.clear();
          [c, ...(NC.ui.linkedSelection ? NC.linked(c) : [])].forEach((x) => NC.ui.selection.add(x.id));
          NC.emit('selection');
        }
        render();
        return;
      }
      const insert = e.ctrlKey || e.metaKey;
      NC.edit(dup ? 'Dupliquer' : insert ? 'Déplacer (insertion)' : 'Déplacer', () => {
        const seq = NC.project.seq;
        let moving = sel;
        if (dup) {
          const lm = {};
          moving = sel.map((x) => {
            const d = NC.deepClone(x);
            d.id = NC.uid('clip');
            if (d.linkId) d.linkId = lm[d.linkId] = lm[d.linkId] || NC.uid('lk');
            seq.clips.push(d);
            return d;
          });
          NC.ui.selection.clear();
          moving.forEach((x) => NC.ui.selection.add(x.id));
        }
        const mids = new Set(moving.map((x) => x.id));
        moving.forEach((x, i) => {
          const o = orig[i];
          x.start = Math.max(0, o.start + dt);
          const kind = NC.track(o.trackId).kind;
          const arr = seq.tracks[kind];
          const delta = kind === refTrack.kind ? dTrack : -dTrack;
          const ni = NC.clamp(arr.findIndex((t) => t.id === o.trackId) + delta, 0, arr.length - 1);
          if (!arr[ni].locked) x.trackId = arr[ni].id;
        });
        if (insert) {
          const at = Math.min(...moving.map((x) => x.start));
          const span = Math.max(...moving.map(NC.clipEnd)) - at;
          // retire les clips déplacés, insère l'espace, puis replace
          const tracks = [...new Set(moving.map((x) => x.trackId))];
          for (const x of seq.clips) {
            if (mids.has(x.id) || !tracks.includes(x.trackId)) continue;
            if (x.start < at && NC.clipEnd(x) > at) { const r = NC.ops.split(x, at); if (r) r.linkId = null; }
          }
          for (const x of seq.clips) if (!mids.has(x.id) && tracks.includes(x.trackId) && x.start >= at - 1e-6) x.start += span;
        } else {
          for (const x of moving) NC.ops.clearRange(x.trackId, x.start, NC.clipEnd(x), mids);
        }
      });
    };
    tracksEl.addEventListener('pointermove', mv);
    tracksEl.addEventListener('pointerup', up);
  }

  /* --- Rognage (sélection, propagation, vitesse) --- */
  function startTrim(ev, c, edge, mode) {
    const group = NC.ui.linkedSelection && !ev.altKey ? [c, ...NC.linked(c)] : [c];
    const snap0 = group.map((g) => NC.deepClone(g));
    const seq = NC.project.seq;
    const editT = edge === 'start' ? c.start : NC.clipEnd(c);
    const after = mode === 'ripple' ? seq.clips.filter((x) => !group.includes(x) && x.start >= editT - 1e-6 && !NC.track(x.trackId).locked && NC.track(x.trackId).sync) : [];
    const afterStart = after.map((x) => x.start);
    const targets = NC.ops.snapTargets(new Set(group.map((g) => g.id)));
    const t0 = laneTimeAt(ev);
    // bornes
    let minD = -Infinity, maxD = Infinity;
    for (const g of group) {
      const dur = NC.clipDur(g);
      if (edge === 'start') {
        if (mode !== 'rate') minD = Math.max(minD, -NC.ops.maxExtendStart(g));
        maxD = Math.min(maxD, dur - NC.frame());
        if (mode === 'trim') {
          const prev = seq.clips.filter((x) => x.trackId === g.trackId && x !== g && !group.includes(x) && NC.clipEnd(x) <= g.start + 1e-6).sort((a, b) => NC.clipEnd(b) - NC.clipEnd(a))[0];
          minD = Math.max(minD, (prev ? NC.clipEnd(prev) : 0) - g.start);
        }
        if (mode === 'ripple') minD = Math.max(minD, -g.start);
      } else {
        if (mode !== 'rate') maxD = Math.min(maxD, NC.ops.maxExtendEnd(g));
        minD = Math.max(minD, -(dur - NC.frame()));
        if (mode !== 'ripple') {
          const next = seq.clips.filter((x) => x.trackId === g.trackId && x !== g && !group.includes(x) && x.start >= NC.clipEnd(g) - 1e-6).sort((a, b) => a.start - b.start)[0];
          if (next) maxD = Math.min(maxD, next.start - NC.clipEnd(g));
        }
      }
    }
    if (mode === 'ripple' && edge === 'start') {
      // propagation par l'entrée : les clips suivants reculent
    }
    let moved = false;
    tracksEl.setPointerCapture(ev.pointerId);
    document.body.classList.add('dragging-clip');
    const mv = (e) => {
      moved = true;
      let d = laneTimeAt(e) - t0;
      const sn = NC.ops.snap(editT + d, targets);
      if (sn.snapped != null) d = sn.t - editT;
      showSnap(sn.snapped);
      d = NC.snapToFrame(NC.clamp(d, minD, maxD));
      group.forEach((g, i) => {
        const o = snap0[i];
        Object.assign(g, NC.deepClone(o));
        if (mode === 'rate') {
          const dur0 = NC.clipDur(o);
          const nd = Math.max(NC.frame(), dur0 + (edge === 'start' ? -d : d));
          g.speed = (o.out - o.in) / nd;
          if (edge === 'start') g.start = o.start + (dur0 - nd);
          NC.ops.scaleKeys(g, dur0 / nd);
        } else if (edge === 'start') {
          NC.ops.setStart(g, o.start + d);
          if (mode === 'ripple') g.start = o.start;
        } else NC.ops.setEnd(g, NC.clipEnd(o) + d);
      });
      if (mode === 'ripple') {
        const shift = edge === 'start' ? -d : d;
        after.forEach((x, i) => (x.start = afterStart[i] + shift));
      }
      tcEl.textContent = (d >= 0 ? '+' : '-') + NC.tc(Math.abs(d));
      render();
      NC.engine.seek(edge === 'start' ? (mode === 'ripple' ? c.start : c.start) : NC.clipEnd(c) - NC.frame());
    };
    const up = () => {
      tracksEl.removeEventListener('pointermove', mv);
      tracksEl.removeEventListener('pointerup', up);
      document.body.classList.remove('dragging-clip');
      showSnap(null);
      if (moved) NC.commit({ trim: 'Rogner', ripple: 'Modification par propagation', rate: 'Rapport de vitesse' }[mode]);
      else render();
    };
    tracksEl.addEventListener('pointermove', mv);
    tracksEl.addEventListener('pointerup', up);
  }

  /* --- Modification compensée --- */
  function startRolling(ev, c, edge) {
    const seq = NC.project.seq;
    const eps = 1.5 / NC.fps();
    let A, B;
    if (edge === 'end') { A = c; B = seq.clips.find((x) => x.trackId === c.trackId && x !== c && Math.abs(x.start - NC.clipEnd(c)) < eps); }
    else { B = c; A = seq.clips.find((x) => x.trackId === c.trackId && x !== c && Math.abs(NC.clipEnd(x) - c.start) < eps); }
    const pairs = [[A, B]];
    if (NC.ui.linkedSelection && !ev.altKey) {
      // applique aussi aux clips liés
      const la = A ? NC.linked(A) : [], lb = B ? NC.linked(B) : [];
      for (const x of la) {
        const y = lb.find((k) => k.trackId === x.trackId) || null;
        pairs.push([x, y]);
      }
      for (const y of lb) if (!pairs.some((p) => p[1] === y)) pairs.push([null, y]);
    }
    const snaps = pairs.map(([a, b]) => [a && NC.deepClone(a), b && NC.deepClone(b)]);
    const cut = A ? NC.clipEnd(A) : B.start;
    let minD = -Infinity, maxD = Infinity;
    for (const [a, b] of pairs) {
      if (a) { maxD = Math.min(maxD, NC.ops.maxExtendEnd(a)); minD = Math.max(minD, -(NC.clipDur(a) - NC.frame())); }
      if (b) { minD = Math.max(minD, -NC.ops.maxExtendStart(b)); maxD = Math.min(maxD, NC.clipDur(b) - NC.frame()); }
    }
    const t0 = laneTimeAt(ev);
    const targets = NC.ops.snapTargets(new Set(pairs.flat().filter(Boolean).map((x) => x.id)));
    let moved = false;
    tracksEl.setPointerCapture(ev.pointerId);
    const mv = (e) => {
      moved = true;
      let d = laneTimeAt(e) - t0;
      const sn = NC.ops.snap(cut + d, targets);
      if (sn.snapped != null) d = sn.t - cut;
      showSnap(sn.snapped);
      d = NC.snapToFrame(NC.clamp(d, minD, maxD));
      pairs.forEach(([a, b], i) => {
        if (a) { Object.assign(a, NC.deepClone(snaps[i][0])); NC.ops.setEnd(a, NC.clipEnd(a) + d); }
        if (b) { Object.assign(b, NC.deepClone(snaps[i][1])); NC.ops.setStart(b, b.start + d); }
      });
      render();
      NC.engine.seek(cut + d);
    };
    const up = () => {
      tracksEl.removeEventListener('pointermove', mv);
      tracksEl.removeEventListener('pointerup', up);
      showSnap(null);
      if (moved) NC.commit('Modification compensée');
    };
    tracksEl.addEventListener('pointermove', mv);
    tracksEl.addEventListener('pointerup', up);
  }

  /* --- Déplacer le contenu (slip) --- */
  function startSlip(ev, c) {
    const group = NC.ui.linkedSelection && !ev.altKey ? [c, ...NC.linked(c)] : [c];
    const snaps = group.map((g) => ({ in: g.in, out: g.out }));
    let minD = -Infinity, maxD = Infinity;
    for (const g of group) {
      const md = NC.mediaDuration(NC.media(g.mediaId));
      if (!isFinite(md) || g.gen) continue;
      minD = Math.max(minD, -g.in);
      maxD = Math.min(maxD, md - g.out);
    }
    const x0 = ev.clientX;
    let moved = false;
    tracksEl.setPointerCapture(ev.pointerId);
    const mv = (e) => {
      moved = true;
      let d = NC.clamp(-x2t(e.clientX - x0) * (c.speed || 1), minD, maxD);
      d = NC.snapToFrame(d);
      group.forEach((g, i) => { g.in = snaps[i].in + d; g.out = snaps[i].out + d; });
      tcEl.textContent = 'Entrée ' + NC.tc(c.in);
      render();
      NC.engine.requestRender();
    };
    const up = () => {
      tracksEl.removeEventListener('pointermove', mv);
      tracksEl.removeEventListener('pointerup', up);
      if (moved) NC.commit('Déplacer le contenu');
    };
    tracksEl.addEventListener('pointermove', mv);
    tracksEl.addEventListener('pointerup', up);
  }

  /* --- Faire glisser (slide) --- */
  function startSlide(ev, c) {
    const seq = NC.project.seq;
    const eps = 1.5 / NC.fps();
    const prev = seq.clips.find((x) => x.trackId === c.trackId && x !== c && Math.abs(NC.clipEnd(x) - c.start) < eps);
    const next = seq.clips.find((x) => x.trackId === c.trackId && x !== c && Math.abs(x.start - NC.clipEnd(c)) < eps);
    const s0 = { c: NC.deepClone(c), p: prev && NC.deepClone(prev), n: next && NC.deepClone(next) };
    let minD = -c.start, maxD = Infinity;
    if (prev) { minD = Math.max(minD, -(NC.clipDur(prev) - NC.frame())); }
    if (next) { maxD = Math.min(maxD, NC.clipDur(next) - NC.frame()); }
    if (prev) maxD = Math.min(maxD, NC.ops.maxExtendEnd(prev));
    if (next) minD = Math.max(minD, -NC.ops.maxExtendStart(next));
    const t0 = laneTimeAt(ev);
    let moved = false;
    tracksEl.setPointerCapture(ev.pointerId);
    const mv = (e) => {
      moved = true;
      const d = NC.snapToFrame(NC.clamp(laneTimeAt(e) - t0, minD, maxD));
      Object.assign(c, NC.deepClone(s0.c));
      c.start = s0.c.start + d;
      if (prev) { Object.assign(prev, NC.deepClone(s0.p)); NC.ops.setEnd(prev, NC.clipEnd(s0.p) + d); }
      if (next) { Object.assign(next, NC.deepClone(s0.n)); NC.ops.setStart(next, s0.n.start + d); }
      render();
    };
    const up = () => {
      tracksEl.removeEventListener('pointermove', mv);
      tracksEl.removeEventListener('pointerup', up);
      if (moved) NC.commit('Faire glisser');
    };
    tracksEl.addEventListener('pointermove', mv);
    tracksEl.addEventListener('pointerup', up);
  }

  /* --- Plume : images clés sur la ligne d'opacité / volume --- */
  function penDown(ev, c, cd) {
    ev.preventDefault();
    const p = bandParam(c);
    const H = NC.track(c.trackId).height;
    const r = cd.getBoundingClientRect();
    const kfDom = ev.target.closest('.band-kf');
    let ki = kfDom ? +kfDom.dataset.ki : -1;
    const lt = NC.clamp(x2t(ev.clientX - r.left), 0, NC.clipDur(c));
    if (ki < 0) {
      if (NC.isAnimated(p) || ev.ctrlKey || NC.ui.tool === 'pen') {
        if (!NC.isAnimated(p)) p.keys = [];
        const v = NC.val(p.keys.length ? p : { value: p.value, keys: null }, lt);
        if (NC.ui.tool === 'pen' && !NC.isAnimated(p) && !ev.ctrlKey && false) {} // eslint
        p.keys.push({ t: NC.snapToFrame(lt), v: v != null ? v : p.value, ease: 'linear' });
        p.keys.sort((a, b) => a.t - b.t);
        ki = p.keys.findIndex((k) => Math.abs(k.t - NC.snapToFrame(lt)) < 1e-6);
      }
    }
    const y0 = ev.clientY, v0 = ki >= 0 ? p.keys[ki].v : p.value;
    tracksEl.setPointerCapture(ev.pointerId);
    let moved = false;
    const mv = (e) => {
      moved = true;
      const y = bandY(c, v0, H) + (e.clientY - y0);
      const v = bandV(c, y, H);
      if (ki >= 0) {
        const k = p.keys[ki];
        k.v = v;
        if (!e.shiftKey) {
          const nt = NC.snapToFrame(NC.clamp(x2t(e.clientX - r.left), 0, NC.clipDur(c)));
          const prevK = p.keys[ki - 1], nextK = p.keys[ki + 1];
          k.t = NC.clamp(nt, prevK ? prevK.t + NC.frame() : 0, nextK ? nextK.t - NC.frame() : NC.clipDur(c));
        }
      } else p.value = v;
      render();
      NC.engine.requestRender();
      NC.emit('paramLive');
    };
    const up = () => {
      tracksEl.removeEventListener('pointermove', mv);
      tracksEl.removeEventListener('pointerup', up);
      NC.commit(c.type === 'video' ? 'Image clé d’opacité' : 'Image clé de volume');
    };
    tracksEl.addEventListener('pointermove', mv);
    tracksEl.addEventListener('pointerup', up);
    void moved;
  }

  /* --- Transitions : glisser pour changer la durée / alignement --- */
  function startTransitionDrag(ev, dom) {
    const tr = NC.project.seq.transitions.find((x) => x.id === dom.dataset.tr);
    if (!tr) return;
    const r = dom.getBoundingClientRect();
    const edge = ev.clientX - r.left < 6 ? 'start' : r.right - ev.clientX < 6 ? 'end' : null;
    if (!edge) return;
    const d0 = tr.duration, x0 = ev.clientX;
    tracksEl.setPointerCapture(ev.pointerId);
    const mv = (e) => {
      const dx = x2t(e.clientX - x0) * (edge === 'end' ? 1 : -1) * (tr.clipA && tr.clipB && tr.align === 'center' ? 2 : 1);
      tr.duration = NC.snapToFrame(Math.max(NC.frame() * 2, d0 + dx));
      render();
      NC.engine.requestRender();
    };
    const up = () => {
      tracksEl.removeEventListener('pointermove', mv);
      tracksEl.removeEventListener('pointerup', up);
      NC.commit('Durée de transition');
    };
    tracksEl.addEventListener('pointermove', mv);
    tracksEl.addEventListener('pointerup', up);
  }

  NC.transitionDialog = function (tr) {
    const dur = h('input', { class: 'inp', value: NC.tc(tr.duration) });
    const al = NC.select({ center: 'Au centre de la coupe', start: 'Début à la coupe', end: 'Fin à la coupe' }, tr.align || 'center', () => {});
    const type = NC.select(Object.fromEntries(Object.entries(NC.TRANSITIONS).filter(([, d]) => d.media === (NC.TRANSITIONS[tr.type].media)).map(([k, d]) => [k, d.name])), tr.type, () => {});
    NC.modal({
      title: 'Transition',
      body: h('div', { class: 'form' }, h('label', { class: 'field' }, h('span', null, 'Type'), type), h('label', { class: 'field' }, h('span', null, 'Durée'), dur), tr.clipA && tr.clipB ? h('label', { class: 'field' }, h('span', null, 'Alignement'), al) : null),
      buttons: [
        { label: 'Supprimer', danger: true, action: () => NC.edit('Supprimer la transition', () => (NC.project.seq.transitions = NC.project.seq.transitions.filter((x) => x !== tr))) },
        { label: 'Annuler' },
        { label: 'OK', primary: true, action: () => NC.edit('Modifier la transition', () => { const d = NC.parseTC(dur.value); if (d) tr.duration = Math.max(NC.frame(), d); tr.align = al.value; tr.type = type.value; }) },
      ],
    });
  };

  /* ---------- Menu contextuel des clips ---------- */
  tracksEl.addEventListener('contextmenu', (ev) => {
    const trDom = ev.target.closest('.transition');
    if (trDom) {
      ev.preventDefault();
      const tr = NC.project.seq.transitions.find((x) => x.id === trDom.dataset.tr);
      NC.contextMenu(ev.clientX, ev.clientY, [
        { label: 'Définir la durée…', action: () => NC.transitionDialog(tr) },
        { label: 'Supprimer la transition', action: () => NC.edit('Supprimer la transition', () => (NC.project.seq.transitions = NC.project.seq.transitions.filter((x) => x !== tr))) },
      ]);
      return;
    }
    const cd = ev.target.closest('.clip');
    if (!cd) {
      const lane = ev.target.closest('.tl-lane');
      if (lane && NC.ui.selGap) {
        ev.preventDefault();
        NC.contextMenu(ev.clientX, ev.clientY, [{ label: 'Supprimer en propageant (combler le vide)', action: () => { const g = NC.ui.selGap; NC.ui.selGap = null; NC.edit('Supprimer le vide', () => NC.ops.rippleDeleteGap(g)); } }]);
      }
      return;
    }
    ev.preventDefault();
    const c = NC.clip(cd.dataset.id);
    if (!NC.ui.selection.has(c.id)) selectClip(c, false);
    render();
    const sel = NC.selectedClips();
    NC.contextMenu(ev.clientX, ev.clientY, [
      { label: 'Couper', key: 'ctrl+x', action: () => NC.ops.copy(true) },
      { label: 'Copier', key: 'ctrl+c', action: () => NC.ops.copy() },
      { label: 'Coller les attributs', key: 'ctrl+alt+v', action: () => NC.ops.pasteAttributes() },
      '-',
      { label: 'Effacer', key: 'delete', action: () => NC.edit('Effacer', () => NC.ops.deleteClips(sel.map((x) => x.id), false)) },
      { label: 'Supprimer en propageant', key: 'shift+delete', action: () => NC.edit('Suppression ondulée', () => NC.ops.deleteClips(sel.map((x) => x.id), true)) },
      '-',
      { label: 'Activer', checked: c.enabled, key: 'shift+e', action: () => NC.ops.toggleEnable() },
      { label: c.linkId ? 'Dissocier' : 'Lier', key: 'ctrl+l', action: () => NC.ops.toggleLink() },
      '-',
      { label: 'Vitesse/Durée…', key: 'ctrl+r', action: () => NC.speedDialog() },
      c.type === 'video' && !c.gen ? { label: 'Ajouter une image fixe', action: () => NC.ops.frameHold(c, false) } : null,
      c.type === 'video' && !c.gen ? { label: 'Insérer un segment d’image fixe', action: () => NC.ops.frameHold(c, true) } : null,
      c.type === 'audio' ? { label: 'Gain audio…', key: 'g', action: () => NC.gainDialog() } : null,
      c.type === 'video' ? { label: 'Taille de l’image', sub: [
        { label: 'Ajuster à l’image', checked: c.fit !== false, action: () => NC.edit('Ajuster à l’image', () => sel.forEach((x) => x.type === 'video' && (x.fit = true))) },
        { label: 'Taille d’origine', checked: c.fit === false, action: () => NC.edit('Taille d’origine', () => sel.forEach((x) => x.type === 'video' && (x.fit = false))) },
        { label: 'Remplir l’image (rogner)', action: () => NC.fillFrame(sel) },
      ] } : null,
      { label: 'Libellé', sub: Object.entries(NC.LABEL_COLORS).map(([k, col]) => ({ label: '● ' + k[0].toUpperCase() + k.slice(1), checked: c.label === k, action: () => NC.edit('Libellé', () => sel.forEach((x) => (x.label = k))) })).concat([{ label: 'Par défaut', action: () => NC.edit('Libellé', () => sel.forEach((x) => (x.label = null))) }]) },
      '-',
      { label: 'Appliquer la transition par défaut', key: 'ctrl+d', action: () => NC.ops.applyDefaultTransitions([c.type]) },
      { label: 'Renommer…', action: () => NC.prompt('Renommer le clip', 'Nom', c.name, (v) => v && NC.edit('Renommer', () => (c.name = v))) },
      c.mediaId ? { label: 'Afficher dans le projet', action: () => NC.revealMedia(c.mediaId) } : null,
      c.mediaId ? { label: 'Faire correspondre l’image', key: 'f', action: () => NC.matchFrame() } : null,
      c.type === 'video' && NC.media(c.mediaId) && NC.media(c.mediaId).type === 'video' ? { label: 'Détection de montage de scène…', action: () => NC.detectScenes(c) } : null,
      c.type === 'video' && !c.gen ? { label: 'Recadrage automatique (remplir le cadre)', action: () => NC.fillFrame(sel) } : null,
    ]);
  });

  NC.fillFrame = function (clips) {
    const S = NC.project.settings;
    NC.edit('Remplir l’image', () => {
      for (const c of clips) {
        if (c.type !== 'video') continue;
        const m = NC.media(c.mediaId);
        if (!m || !m.width) continue;
        c.fit = true;
        const fit = Math.min(S.width / m.width, S.height / m.height);
        const fill = Math.max(S.width / m.width, S.height / m.height);
        c.motion.scale.value = Math.round((fill / fit) * 1000) / 10;
        c.motion.scale.keys = null;
      }
    });
  };
  NC.matchFrame = function () {
    const t = NC.ui.playhead;
    const tracks = NC.ops.targetedTracks().map((x) => x.id);
    const sel = NC.selectedClips();
    const vids = NC.project.seq.tracks.video.slice().reverse();
    let c = sel.find((x) => x.start <= t && NC.clipEnd(x) > t);
    if (!c) for (const tk of vids) { c = NC.project.seq.clips.find((x) => x.trackId === tk.id && tracks.includes(tk.id) && x.start <= t && NC.clipEnd(x) > t && x.mediaId); if (c) break; }
    if (!c) c = NC.project.seq.clips.find((x) => x.mediaId && x.start <= t && NC.clipEnd(x) > t);
    if (!c || !c.mediaId) return NC.toast('Aucun clip sous la tête de lecture');
    NC.source.load(c.mediaId, NC.engine.srcTime(c, t));
  };

  /* ---------- Glisser-déposer (Projet, Effets, fichiers) ---------- */
  let dropGhost = null;
  function clearGhost() { if (dropGhost) { dropGhost.remove(); dropGhost = null; } showSnap(null); NC.$$('.clip.drop-target').forEach((d) => d.classList.remove('drop-target')); }
  scroll.addEventListener('dragover', (e) => {
    const types = Array.from(e.dataTransfer.types);
    if (!types.some((t) => t.startsWith('text/kinora') || t === 'Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const isMedia = types.includes('text/kinora-media') || types.includes('Files');
    NC.$$('.clip.drop-target').forEach((d) => d.classList.remove('drop-target'));
    if (isMedia) {
      const track = trackAtY(e.clientY);
      let t = laneTimeAt(e);
      const sn = NC.ops.snap(t, NC.ops.snapTargets());
      t = sn.t;
      showSnap(sn.snapped);
      if (!dropGhost) { dropGhost = h('div', { class: 'drop-ghost' }); }
      const lane = track && tracksEl.querySelector('.tl-lane[data-track="' + track.id + '"]');
      if (lane) {
        lane.appendChild(dropGhost);
        dropGhost.style.left = t2x(t) + 'px';
        dropGhost.style.width = '80px';
        dropGhost.textContent = e.ctrlKey ? 'Insérer' : 'Écraser';
      }
    } else {
      const cd = e.target.closest && e.target.closest('.clip');
      if (cd) cd.classList.add('drop-target');
    }
  });
  scroll.addEventListener('dragleave', (e) => { if (!scroll.contains(e.relatedTarget)) clearGhost(); });
  scroll.addEventListener('drop', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    clearGhost();
    const dt = e.dataTransfer;
    let t = laneTimeAt(e);
    t = NC.ops.snap(t, NC.ops.snapTargets()).t;
    const track = trackAtY(e.clientY);
    const insert = e.ctrlKey || e.metaKey;
    if (dt.files && dt.files.length && !dt.getData('text/kinora-media')) {
      const added = await NC.importFiles(dt.files, { silent: true });
      if (added.length) dropMedia(added.map((m) => ({ id: m.id })), t, track, insert);
      return;
    }
    const md = dt.getData('text/kinora-media');
    if (md) {
      const data = JSON.parse(md);
      dropMedia(Array.isArray(data) ? data : [data], t, track, insert);
      return;
    }
    const fx = dt.getData('text/kinora-effect');
    const tx = dt.getData('text/kinora-transition');
    const cd = e.target.closest && e.target.closest('.clip');
    if (fx && cd) {
      const c = NC.clip(cd.dataset.id);
      const targets = NC.ui.selection.has(c.id) ? NC.selectedClips() : [c];
      NC.ops.addEffect(targets, fx);
      return;
    }
    if (tx && cd) {
      const c = NC.clip(cd.dataset.id);
      const r = cd.getBoundingClientRect();
      const edge = e.clientX - r.left < r.width / 2 ? 'start' : 'end';
      NC.edit('Appliquer ' + NC.TRANSITIONS[tx].name, () => NC.ops.applyTransition(tx, c, edge));
      NC.toast(NC.TRANSITIONS[tx].name + ' appliqué(e)');
    }
  });
  function dropMedia(list, t, track, insert) {
    const seq = NC.project.seq;
    NC.maybeMatchSequence(list.map((d) => NC.media(d.id)).filter(Boolean), () => {
      NC.edit(insert ? 'Insérer' : 'Écraser', () => {
        let at = NC.snapToFrame(t);
        NC.ui.selection.clear();
        for (const d of list) {
          const m = NC.media(d.id);
          if (!m) continue;
          let vTrack = null, aTrack = null;
          if (track && track.kind === 'video') { vTrack = track.id; aTrack = NC.ops.ensureTrack('audio', NC.trackIndex(track.id)).id; }
          else if (track && track.kind === 'audio') { aTrack = track.id; vTrack = NC.ops.ensureTrack('video', NC.trackIndex(track.id)).id; }
          if (m.type === 'audio' && track && track.kind === 'video') aTrack = NC.ops.ensureTrack('audio', NC.trackIndex(track.id)).id;
          const created = NC.ops.placeMedia(m, { start: at, in: d.in, out: d.out, vTrack: vTrack || seq.tracks.video[0].id, aTrack, mode: insert ? 'insert' : 'overwrite', video: d.only !== 'audio', audio: d.only !== 'video' });
          created.forEach((c) => NC.ui.selection.add(c.id));
          if (created[0]) at = NC.clipEnd(created[0]);
        }
      });
      NC.emit('selection');
      NC.engine.requestRender();
    });
  }
  NC.dropMediaAt = dropMedia;

  /* ---------- Molette ---------- */
  scroll.addEventListener('wheel', (e) => {
    if (e.altKey || e.ctrlKey) {
      e.preventDefault();
      const r = tracksEl.getBoundingClientRect();
      const t = x2t(e.clientX - r.left - HEADER_W);
      NC.setZoom(NC.ui.pps * (e.deltaY < 0 ? 1.25 : 0.8), t);
    } else if (e.shiftKey) {
      e.preventDefault();
      scroll.scrollLeft += e.deltaY;
    }
  }, { passive: false });

  /* ---------- Paramètres d'affichage ---------- */
  function settingsMenu(e) {
    const r = e.currentTarget.getBoundingClientRect();
    NC.contextMenu(r.left, r.bottom, [
      { label: 'Afficher les images clés sur les clips', checked: NC.ui.showKeyframes, action: () => kfBtn.click() },
      { label: 'Magnétisme', checked: NC.ui.snapping, key: 's', action: () => NC.toggleSnap() },
      { label: 'Sélection liée', checked: NC.ui.linkedSelection, action: () => linkBtn.click() },
      '-',
      { label: 'Minimiser toutes les pistes', action: () => { NC.allTracks().forEach((t) => (t.height = 32)); render(); } },
      { label: 'Agrandir toutes les pistes', action: () => { NC.allTracks().forEach((t) => (t.height = 90)); render(); } },
      '-',
      { label: 'Paramètres de séquence…', action: () => NC.sequenceSettings() },
    ]);
  }

  /* ---------- VU-mètres ---------- */
  const peakHold = [-96, -96], peakT = [0, 0];
  function drawMeters() {
    if (!meterCanvas.isConnected) return;
    const dpr = devicePixelRatio || 1;
    const r = meters.getBoundingClientRect();
    if (r.height < 10) return;
    const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (meterCanvas.width !== W || meterCanvas.height !== H) { meterCanvas.width = W; meterCanvas.height = H; meterCanvas.style.width = r.width + 'px'; meterCanvas.style.height = r.height + 'px'; }
    const x = meterCanvas.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = r.width, hh = r.height;
    x.fillStyle = '#15171a';
    x.fillRect(0, 0, w, hh);
    const lv = NC.engine.levels();
    const top = 8, bot = hh - 18;
    const yOf = (db) => top + (1 - NC.clamp((db + 54) / 54, 0, 1)) * (bot - top);
    x.font = '9px ui-monospace, monospace';
    x.fillStyle = '#6b737d';
    x.textAlign = 'right';
    for (const db of [0, -6, -12, -18, -24, -30, -36, -42, -48, -54]) x.fillText(String(db), w - 2, yOf(db) + 3);
    const bw = Math.max(5, (w - 24) / 2 - 2);
    const now = performance.now();
    for (let i = 0; i < 2; i++) {
      const bx = 3 + i * (bw + 3);
      x.fillStyle = '#0d0e10';
      x.fillRect(bx, top, bw, bot - top);
      const y = yOf(lv[i]);
      const g = x.createLinearGradient(0, bot, 0, top);
      g.addColorStop(0, '#2bb673'); g.addColorStop(0.7, '#2bb673'); g.addColorStop(0.85, '#e0c23a'); g.addColorStop(1, '#e0473a');
      x.fillStyle = g;
      x.fillRect(bx, y, bw, bot - y);
      if (lv[i] > peakHold[i] || now - peakT[i] > 1500) { peakHold[i] = lv[i]; peakT[i] = now; }
      x.fillStyle = peakHold[i] > -0.5 ? '#ff5050' : '#e6e9ee';
      x.fillRect(bx, yOf(peakHold[i]) - 1, bw, 2);
    }
    x.textAlign = 'center';
    x.fillStyle = '#9aa3ad';
    x.fillText('G', 3 + bw / 2, hh - 5);
    x.fillText('D', 6 + bw * 1.5, hh - 5);
  }
  NC.on('tick', drawMeters);

  /* ---------- Abonnements ---------- */
  NC.on('change', render);
  NC.on('selection', () => render());
  NC.on('settings', render);
  NC.on('layout', () => { drawRuler(); });
  NC.on('time', () => { updatePlayhead(); followPlayhead(); drawRuler(); });
  NC.on('projectLoaded', () => setTimeout(NC.zoomFit, 50));
  setTimeout(() => NC.setTool('select'), 0);
})();
