/* Webcut — moteur de lecture : synchronisation des médias, compositing, transitions, audio */
(function () {
  'use strict';
  const NC = window.NC;

  const E = (NC.engine = {
    playing: false,
    rate: 1,
    t0: 0,
    t0Head: 0,
    needsRender: true,
    loopPlayback: false,
    pool: new Map(), // clipId -> entrée média
    images: new Map(),
    titleCache: new Map(),
    exporting: null,
  });

  const mk = () => document.createElement('canvas');
  const layer = mk(), lctx = layer.getContext('2d', { willReadFrequently: true });
  const mix = mk(), mctx = mix.getContext('2d');
  const tmp = mk(), tctx = tmp.getContext('2d');
  const tmp2 = mk(), t2ctx = tmp2.getContext('2d');

  E.init = function (canvas) {
    E.canvas = canvas;
    E.ctx = canvas.getContext('2d');
    E.resize();
    NC.on('settings', () => { E.resize(); E.titleCache.clear(); });
    NC.on('change', () => { E.gc(); E.needsRender = true; });
    requestAnimationFrame(E.tick);
  };
  E.resize = function () {
    const S = NC.project.settings;
    const r = E.exporting ? E.exporting.scale : NC.ui.resolution;
    E.canvas.width = Math.max(2, Math.round(S.width * r));
    E.canvas.height = Math.max(2, Math.round(S.height * r));
    E.needsRender = true;
    NC.emit('canvasResize');
  };
  E.requestRender = () => (E.needsRender = true);

  /* ---------- Audio ---------- */
  E.ensureAudio = function () {
    if (!E.actx) {
      const A = (E.actx = new (window.AudioContext || window.webkitAudioContext)());
      E.master = A.createGain();
      const sp = A.createChannelSplitter(2);
      E.anL = A.createAnalyser();
      E.anR = A.createAnalyser();
      E.anL.fftSize = E.anR.fftSize = 1024;
      E.master.connect(sp);
      sp.connect(E.anL, 0);
      sp.connect(E.anR, 1);
      E.master.connect(A.destination);
      E.recDest = A.createMediaStreamDestination();
      E.master.connect(E.recDest);
      E.trackNodes = new Map();
      E.buf = new Float32Array(1024);
    }
    if (E.actx.state === 'suspended') E.actx.resume();
    return E.actx;
  };
  function trackNode(track) {
    let n = E.trackNodes.get(track.id);
    if (!n) {
      const A = E.actx;
      n = { gain: A.createGain(), pan: A.createStereoPanner(), an: A.createAnalyser() };
      n.an.fftSize = 512;
      n.gain.connect(n.pan);
      n.pan.connect(n.an);
      n.pan.connect(E.master);
      E.trackNodes.set(track.id, n);
    }
    return n;
  }
  E.levels = function () {
    if (!E.actx || !E.playing) return [-96, -96];
    const out = [];
    for (const an of [E.anL, E.anR]) {
      an.getFloatTimeDomainData(E.buf);
      let m = 0;
      for (let i = 0; i < E.buf.length; i++) { const v = Math.abs(E.buf[i]); if (v > m) m = v; }
      out.push(NC.gainToDb(m));
    }
    return out;
  };
  E.trackLevel = function (trackId) {
    if (!E.actx || !E.playing) return -96;
    const n = E.trackNodes && E.trackNodes.get(trackId);
    if (!n) return -96;
    const b = new Float32Array(512);
    n.an.getFloatTimeDomainData(b);
    let m = 0;
    for (let i = 0; i < b.length; i++) { const v = Math.abs(b[i]); if (v > m) m = v; }
    return NC.gainToDb(m);
  };

  function buildAudioFx(entry, clip) {
    const A = E.actx;
    const list = clip.effects.filter((f) => f.enabled && NC.EFFECTS[f.type] && NC.EFFECTS[f.type].kind === 'audio').concat(NC.esEffects ? NC.esEffects(clip) : []);
    const sig = list.map((f) => f.id).join('|');
    if (entry.fxSig === sig) return;
    entry.fxSig = sig;
    try { entry.src.disconnect(); } catch (e) {}
    (entry.fxNodes || []).forEach((n) => n.all.forEach((x) => { try { x.disconnect(); } catch (e) {} }));
    entry.fxNodes = [];
    let last = entry.src;
    for (const fx of list) {
      let node;
      switch (fx.type) {
        case 'biquad': {
          const f = A.createBiquadFilter();
          node = { input: f, output: f, all: [f], update: (p) => { f.type = p.kind; f.frequency.value = p.freq; f.Q.value = p.q || 0.7; f.gain.value = p.db || 0; } };
          break;
        }
        case 'gain': { const g = A.createGain(); node = { input: g, output: g, all: [g], update: (p) => g.gain.setTargetAtTime(NC.dbToGain(p.db), A.currentTime, 0.02) }; break; }
        case 'eq3': {
          const lo = A.createBiquadFilter(), mi = A.createBiquadFilter(), hi = A.createBiquadFilter();
          lo.type = 'lowshelf'; lo.frequency.value = 250; mi.type = 'peaking'; mi.frequency.value = 1000; mi.Q.value = 0.9; hi.type = 'highshelf'; hi.frequency.value = 4000;
          lo.connect(mi); mi.connect(hi);
          node = { input: lo, output: hi, all: [lo, mi, hi], update: (p) => { lo.gain.value = p.low; mi.gain.value = p.mid; hi.gain.value = p.high; } };
          break;
        }
        case 'highpass': case 'lowpass': {
          const f = A.createBiquadFilter(); f.type = fx.type; f.Q.value = 0.707;
          node = { input: f, output: f, all: [f], update: (p) => f.frequency.setTargetAtTime(p.freq, A.currentTime, 0.02) };
          break;
        }
        case 'compressor': {
          const c = A.createDynamicsCompressor(), g = A.createGain(); c.connect(g);
          node = { input: c, output: g, all: [c, g], update: (p) => { c.threshold.value = p.threshold; c.ratio.value = p.ratio; g.gain.value = NC.dbToGain(p.makeup); } };
          break;
        }
        case 'echo': {
          const inp = A.createGain(), out = A.createGain(), dry = A.createGain(), wet = A.createGain(), dl = A.createDelay(2), fb = A.createGain();
          inp.connect(dry); dry.connect(out); inp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(out);
          node = { input: inp, output: out, all: [inp, out, dry, wet, dl, fb], update: (p) => { dl.delayTime.value = p.time / 1000; fb.gain.value = p.feedback / 100; wet.gain.value = p.mix / 100; dry.gain.value = 1 - (p.mix / 100) * 0.5; } };
          break;
        }
      }
      if (!node) continue;
      node.fx = fx;
      last.connect(node.input);
      last = node.output;
      entry.fxNodes.push(node);
    }
    last.connect(entry.gain);
  }

  /* ---------- Pool d'éléments média ---------- */
  function getEntry(clip, create) {
    let e = E.pool.get(clip.id);
    const m = NC.media(clip.mediaId);
    if (e && (e.mediaId !== clip.mediaId || e.url !== (m && m.url))) { releaseEntry(clip.id); e = null; }
    if (e || !create) return e;
    if (!m || !m.url || m.offline) return null;
    if (clip.type === 'video') {
      if (m.type !== 'video') return null;
      const v = document.createElement('video');
      v.muted = true;
      v.playsInline = true;
      v.preload = 'auto';
      v.src = m.url;
      v.addEventListener('seeked', E.requestRender);
      v.addEventListener('loadeddata', E.requestRender);
      e = { el: v, kind: 'v', mediaId: m.id, url: m.url };
    } else {
      if (!E.actx) return null;
      const a = new Audio();
      a.preload = 'auto';
      a.src = m.url;
      a.preservesPitch = clip.preservePitch !== false;
      const A = E.actx;
      e = { el: a, kind: 'a', mediaId: m.id, url: m.url, src: A.createMediaElementSource(a), gain: A.createGain(), pan: A.createStereoPanner() };
      e.gain.connect(e.pan);
      e.trackId = null;
    }
    E.pool.set(clip.id, e);
    return e;
  }
  function releaseEntry(id) {
    const e = E.pool.get(id);
    if (!e) return;
    try { e.el.pause(); } catch (x) {}
    if (e.kind === 'a') {
      try { e.src.disconnect(); e.gain.disconnect(); e.pan.disconnect(); } catch (x) {}
      (e.fxNodes || []).forEach((n) => n.all.forEach((x) => { try { x.disconnect(); } catch (er) {} }));
    }
    e.el.removeAttribute('src');
    try { e.el.load(); } catch (x) {}
    E.pool.delete(id);
  }
  E.gc = function () {
    for (const id of [...E.pool.keys()]) if (!NC.clip(id)) releaseEntry(id);
  };
  E.releaseMedia = function (mediaId) {
    for (const [id, e] of [...E.pool]) if (e.mediaId === mediaId) releaseEntry(id);
    E.images.delete(mediaId);
  };
  E.releaseAll = function () {
    for (const id of [...E.pool.keys()]) releaseEntry(id);
    E.images.clear();
    E.titleCache.clear();
  };

  /* ---------- Temps ---------- */
  E.srcTime = function (c, t) {
    if (c.freeze != null) return c.freeze;
    const local = (t - c.start) * (c.speed || 1);
    let st = c.reverse ? c.out - local - 1 / NC.fps() : c.in + local;
    const m = NC.media(c.mediaId);
    const md = NC.mediaDuration(m);
    if (isFinite(md)) st = NC.clamp(st, 0, Math.max(0, md - 0.02));
    return Math.max(0, st);
  };

  // fenêtres d'activité (incluant les poignées des transitions)
  function transRange(tr) {
    const A = tr.clipA ? NC.clip(tr.clipA) : null, B = tr.clipB ? NC.clip(tr.clipB) : null;
    const d = tr.duration;
    if (A && B) {
      const cut = NC.clipEnd(A);
      if (tr.align === 'start') return [cut, cut + d, A, B];
      if (tr.align === 'end') return [cut - d, cut, A, B];
      return [cut - d / 2, cut + d / 2, A, B];
    }
    if (A) { const e = NC.clipEnd(A); return [e - d, e, A, null]; }
    return [B.start, B.start + d, null, B];
  }
  E.transRange = transRange;
  function clipWindow(c, trs) {
    let a = c.start, b = NC.clipEnd(c);
    for (const tr of trs) {
      if (!(tr.clipA && tr.clipB)) continue;
      const [ta, tb] = transRange(tr);
      if (tr.clipB === c.id) a = Math.min(a, ta);
      if (tr.clipA === c.id) b = Math.max(b, tb);
    }
    return [a, b];
  }
  E.clipWindow = (c) => clipWindow(c, NC.project.seq.transitions);

  /* ---------- Synchronisation ---------- */
  function trackActive(track, anySolo) {
    if (track.kind === 'audio') return !track.muted && (!anySolo || track.solo);
    return !track.hidden;
  }
  E.sync = function (t) {
    const seq = NC.project.seq;
    const trs = seq.transitions;
    const anySolo = seq.tracks.audio.some((x) => x.solo);
    const playing = E.playing && E.rate > 0;
    const lookahead = 2.5;
    for (const c of seq.clips) {
      const m = NC.media(c.mediaId);
      if (!m || m.type !== 'video' && m.type !== 'audio') continue;
      if (c.type === 'video' && m.type !== 'video') continue;
      const track = NC.track(c.trackId);
      if (!track) continue;
      const [wa, wb] = clipWindow(c, trs);
      const active = t >= wa && t < wb && c.enabled && trackActive(track, anySolo);
      const soon = c.enabled && wa > t && wa - t < lookahead;
      if (c.type === 'audio' && !E.actx) continue;
      let e = getEntry(c, active || soon);
      if (!e) continue;
      const el = e.el;
      if (e.kind === 'a') {
        const tn = trackNode(track);
        if (e.trackId !== track.id) {
          try { e.pan.disconnect(); } catch (x) {}
          e.pan.connect(tn.gain);
          e.trackId = track.id;
        }
        buildAudioFx(e, c);
      }
      if (active) {
        const st = E.srcTime(c, t);
        if (playing && !c.reverse && c.freeze == null) {
          const pr = NC.clamp((c.speed || 1) * E.rate, 0.0625, 16);
          if (Math.abs(el.playbackRate - pr) > 0.001) el.playbackRate = pr;
          if (el.paused) {
            if (Math.abs(el.currentTime - st) > 0.05) el.currentTime = st;
            const p = el.play();
            if (p && p.catch) p.catch(() => {});
          } else if (Math.abs(el.currentTime - st) > 0.18 * pr) {
            el.currentTime = st;
          }
        } else {
          if (!el.paused) el.pause();
          if (e.kind === 'v' && Math.abs(el.currentTime - st) > 0.5 / NC.fps() && !el.seeking) el.currentTime = st;
          else if (e.kind === 'v' && el.seeking) e.pendingSeek = st;
        }
        if (e.kind === 'a') updateAudioClip(e, c, t, track);
      } else {
        if (!el.paused) el.pause();
        if (soon) {
          const st = E.srcTime(c, wa);
          if (Math.abs(el.currentTime - st) > 0.1 && !el.seeking) el.currentTime = st;
        }
      }
      if (e.kind === 'v' && !el.seeking && e.pendingSeek != null) {
        el.currentTime = e.pendingSeek;
        e.pendingSeek = null;
      }
    }
    if (E.actx) {
      for (const track of seq.tracks.audio) {
        const tn = trackNode(track);
        const g = trackActive(track, anySolo) ? NC.dbToGain(track.volume || 0) : 0;
        tn.gain.gain.setTargetAtTime(g, E.actx.currentTime, 0.015);
        tn.pan.pan.setTargetAtTime(NC.clamp((track.pan || 0) / 100, -1, 1), E.actx.currentTime, 0.015);
      }
      E.master.gain.setTargetAtTime(NC.dbToGain(seq.master.volume || 0), E.actx.currentTime, 0.015);
    }
  };

  function audioFade(c, t) {
    let f = 1;
    for (const tr of NC.project.seq.transitions) {
      if (tr.clipA !== c.id && tr.clipB !== c.id) continue;
      const [ta, tb] = transRange(tr);
      if (t < ta || t > tb) continue;
      const p = NC.clamp((t - ta) / (tb - ta || 1), 0, 1);
      const out = tr.clipA === c.id;
      const x = out ? 1 - p : p;
      f *= tr.type === 'acrossGain' ? x : Math.sin((x * Math.PI) / 2);
    }
    return f;
  }
  function updateAudioClip(e, c, t, track) {
    const lt = t - c.start;
    const vol = (c.audio.bypass ? 1 : NC.dbToGain(NC.val(c.audio.volume, lt))) * NC.dbToGain(c.audio.gain || 0) * audioFade(c, t);
    const now = E.actx.currentTime;
    e.gain.gain.setTargetAtTime(vol, now, 0.012);
    e.pan.pan.setTargetAtTime(NC.clamp(NC.val(c.audio.pan, lt) / 100, -1, 1), now, 0.012);
    e.el.preservesPitch = c.preservePitch !== false;
    const esMap = {};
    if (NC.esEffects) for (const f of NC.esEffects(c)) esMap[f.id] = f;
    for (const n of e.fxNodes || []) n.update(NC.effectValues(esMap[n.fx.id] || n.fx, lt));
  }

  /* ---------- Lecture ---------- */
  E.play = function (rate) {
    E.ensureAudio();
    if (rate == null) rate = 1;
    const end = E.playEnd();
    if (rate > 0 && NC.ui.playhead >= end - 1 / NC.fps()) NC.ui.playhead = E.playStart();
    E.rate = rate;
    E.t0 = performance.now();
    E.t0Head = NC.ui.playhead;
    E.playing = true;
    NC.emit('playstate', true);
  };
  E.playStart = () => (E.loopPlayback && NC.project.seq.inPoint != null ? NC.project.seq.inPoint : 0);
  E.playEnd = () => {
    if (E.exporting) return E.exporting.end;
    if (E.loopPlayback && NC.project.seq.outPoint != null) return NC.project.seq.outPoint;
    return Math.max(NC.seqDuration(), 0.001);
  };
  E.pause = function () {
    if (!E.playing) return;
    E.playing = false;
    E.rate = 1;
    for (const e of E.pool.values()) try { e.el.pause(); } catch (x) {}
    NC.ui.playhead = NC.snapToFrame(NC.ui.playhead);
    E.needsRender = true;
    NC.emit('playstate', false);
    NC.emit('time', NC.ui.playhead);
  };
  E.toggle = () => (E.playing ? E.pause() : E.play(1));
  E.seek = function (t) {
    t = Math.max(0, t);
    NC.ui.playhead = t;
    if (E.playing) { E.t0 = performance.now(); E.t0Head = t; }
    E.needsRender = true;
    NC.emit('time', t);
  };
  E.shuttle = function (dir) {
    // J / L : accélère par paliers
    const steps = [1, 2, 4, 8];
    if (!E.playing || Math.sign(E.rate) !== dir) return E.play(dir);
    const i = steps.indexOf(Math.abs(E.rate));
    const nr = steps[Math.min(steps.length - 1, i + 1)] * dir;
    E.play(nr);
    NC.toast('Vitesse ×' + nr);
  };

  E.tick = function (now) {
    if (E.playing) {
      let t = E.t0Head + ((now - E.t0) / 1000) * E.rate;
      const end = E.playEnd();
      if (E.exporting && E.exporting.waiting) {
        t = NC.ui.playhead;
        E.t0 = now; E.t0Head = t;
      }
      if (E.rate > 0 && t >= end) {
        if (E.exporting) { NC.ui.playhead = end; E.finishExport(); }
        else if (E.loopPlayback) { t = E.playStart(); E.t0 = now; E.t0Head = t; NC.ui.playhead = t; }
        else { NC.ui.playhead = end; E.pause(); }
      } else if (t <= 0 && E.rate < 0) {
        NC.ui.playhead = 0; E.pause();
      } else NC.ui.playhead = t;
      if (E.exporting) E.checkExportStall();
    }
    if (E.playing || E.needsRender) {
      E.needsRender = false;
      try {
        E.sync(NC.ui.playhead);
        E.render(NC.ui.playhead, E.canvas);
      } catch (err) { console.error(err); }
      NC.emit('frame', NC.ui.playhead);
      if (E.playing) NC.emit('time', NC.ui.playhead);
    }
    NC.emit('tick');
    requestAnimationFrame(E.tick);
  };

  /* ---------- Rendu ---------- */
  function fitSize(c, w, h) {
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  }
  function getImage(m) {
    let i = E.images.get(m.id);
    if (!i && m.url) {
      i = new Image();
      i.onload = E.requestRender;
      i.src = m.url;
      E.images.set(m.id, i);
    }
    return i && i.complete && i.naturalWidth ? i : null;
  }

  NC.drawTitle = function (x, T, W, H) {
    const lines = String(T.caps ? String(T.text || '').toUpperCase() : T.text || '').split('\n');
    const size = T.size * (T.script ? 0.62 : 1);
    x.font = (T.italic ? 'italic ' : '') + (T.weight || 400) + ' ' + size + 'px ' + T.font;
    if ('fontVariantCaps' in x) x.fontVariantCaps = T.smallCaps ? 'small-caps' : 'normal';
    x.textBaseline = 'middle';
    x.textAlign = T.align;
    if ('letterSpacing' in x) x.letterSpacing = (T.tracking || 0) + 'px';
    const lh = size * (T.lineHeight || 1.15);
    const totalH = lh * lines.length;
    const widths = lines.map((l) => x.measureText(l).width);
    const maxW = Math.max(1, ...widths);
    const ax = T.align === 'left' ? W / 2 - maxW / 2 : T.align === 'right' ? W / 2 + maxW / 2 : W / 2;
    const y0 = H / 2 - totalH / 2 + lh / 2 - (T.baseline || 0) + (T.script === 'sup' ? -T.size * 0.35 : T.script === 'sub' ? T.size * 0.2 : 0);
    if (T.bg) {
      const pad = size * 0.35;
      x.save();
      x.globalAlpha = (T.bgOpacity == null ? 60 : T.bgOpacity) / 100;
      x.fillStyle = T.bgColor;
      const rx = W / 2 - maxW / 2 - pad, ry = H / 2 - totalH / 2 - pad * 0.6;
      if (x.roundRect) { x.beginPath(); x.roundRect(rx, ry, maxW + pad * 2, totalH + pad * 1.2, size * 0.12); x.fill(); }
      else x.fillRect(rx, ry, maxW + pad * 2, totalH + pad * 1.2);
      x.restore();
    }
    lines.forEach((l, i) => {
      const y = y0 + i * lh;
      x.save();
      if (T.shadow) { x.shadowColor = T.shadowColor; x.shadowBlur = T.shadowBlur; x.shadowOffsetY = T.shadowBlur * 0.25; }
      if (T.stroke && T.strokeWidth > 0) {
        x.lineJoin = 'round';
        x.lineWidth = T.strokeWidth * 2;
        x.strokeStyle = T.strokeColor;
        x.strokeText(l, ax, y);
        x.shadowColor = 'transparent';
      }
      x.fillStyle = T.color;
      if (T.fill !== false) x.fillText(l, ax, y);
      if (T.underline) {
        const lw = x.measureText(l).width, lx = T.align === 'left' ? ax : T.align === 'right' ? ax - lw : ax - lw / 2;
        x.shadowColor = 'transparent';
        x.fillRect(lx, y + size * 0.42, lw, Math.max(2, size * 0.06));
      }
      x.restore();
    });
  };
  function titleCanvas(c, r) {
    const S = NC.project.settings;
    const key = c.id + '|' + r + '|' + JSON.stringify(c.text);
    let tc = E.titleCache.get(c.id);
    if (tc && tc.key === key) return tc.canvas;
    const cv = tc ? tc.canvas : mk();
    fitSize(cv, Math.round(S.width * r), Math.round(S.height * r));
    const x = cv.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, cv.width, cv.height);
    x.setTransform(r, 0, 0, r, 0, 0);
    NC.drawTitle(x, c.text, S.width, S.height);
    E.titleCache.set(c.id, { key, canvas: cv });
    return cv;
  }

  // rend un clip dans le canvas « layer » ; renvoie les paramètres de compositing
  function renderLayer(c, t, out, r) {
    const S = NC.project.settings;
    const W = out.width, H = out.height;
    fitSize(layer, W, H);
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalAlpha = 1;
    lctx.globalCompositeOperation = 'source-over';
    lctx.filter = 'none';
    lctx.clearRect(0, 0, W, H);
    const m = c.gen === 'title' ? null : NC.media(c.mediaId);
    const lt = t - c.start;
    let src = null, sw = S.width, sh = S.height, kind = c.gen === 'title' ? 'title' : m && m.type;
    if (!kind) return null;
    if (m && m.offline) kind = 'offline';
    if (kind === 'video') {
      const e = getEntry(c, true);
      if (!e || e.el.readyState < 2 || !e.el.videoWidth) return null;
      src = e.el; sw = e.el.videoWidth; sh = e.el.videoHeight;
    } else if (kind === 'image') {
      src = getImage(m);
      if (!src) return null;
      sw = src.naturalWidth; sh = src.naturalHeight;
    } else if (kind === 'adjust') {
      src = out; sw = S.width; sh = S.height;
    } else if (kind === 'title') {
      src = titleCanvas(c, r); sw = S.width; sh = S.height;
    }
    const mo = c.motion;
    const posX = NC.val(mo.posX, lt), posY = NC.val(mo.posY, lt);
    NC.ensureMotion(c);
    const sc = NC.val(mo.scale, lt) / 100, rot = NC.val(mo.rotation, lt);
    const scX = mo.uniform === false ? NC.val(mo.scaleW, lt) / 100 : sc;
    const ax = NC.val(mo.anchorX, lt), ay = NC.val(mo.anchorY, lt);
    const fit = c.fit === false || kind === 'adjust' || kind === 'title' ? 1 : Math.min(S.width / sw, S.height / sh);
    // effets
    let css = '', crop = null, flipH = 1, flipV = 1;
    const pixelFx = [], postFx = [];
    let shadow = null;
    const noFx = (E.exporting && E.exporting.o.fx === false) || E.bypassFx;
    for (const fx of c.effects) {
      if (!fx.enabled || noFx) continue;
      const def = NC.EFFECTS[fx.type];
      if (!def || def.media !== 'video') continue;
      const p = NC.effectValues(fx, lt);
      if (def.kind === 'filter') css += def.css(p, r) + ' ';
      else if (fx.type === 'crop') crop = p;
      else if (fx.type === 'flip') { if (p.h) flipH = -1; if (p.v) flipV = -1; }
      else if (def.kind === 'pixel') pixelFx.push([fx.type, p]);
      else if (def.kind === 'post') postFx.push([fx.type, p]);
      else if (fx.type === 'shadow') shadow = p;
    }
    const mc = [NC.val(mo.cropL, lt), NC.val(mo.cropT, lt), NC.val(mo.cropR, lt), NC.val(mo.cropB, lt)];
    if (mc.some((v) => v > 0)) {
      const b = crop || { left: 0, top: 0, right: 0, bottom: 0 };
      crop = { left: b.left + mc[0], top: b.top + mc[1], right: b.right + mc[2], bottom: b.bottom + mc[3] };
    }
    lctx.setTransform(r, 0, 0, r, 0, 0);
    lctx.translate(posX, posY);
    if (rot) lctx.rotate((rot * Math.PI) / 180);
    lctx.scale(scX * fit * flipH, sc * fit * flipV);
    lctx.translate(-sw / 2 - ax, -sh / 2 - ay);
    if (crop) {
      lctx.beginPath();
      const x0 = (sw * crop.left) / 100, y0 = (sh * crop.top) / 100;
      lctx.rect(x0, y0, Math.max(0, sw - x0 - (sw * crop.right) / 100), Math.max(0, sh - y0 - (sh * crop.bottom) / 100));
      lctx.clip();
    }
    if (css) lctx.filter = css.trim();
    if (kind === 'color') { lctx.fillStyle = m.color; lctx.fillRect(0, 0, sw, sh); }
    else if (kind === 'bars') NC.drawBars(lctx, sw, sh);
    else if (kind === 'offline') {
      lctx.fillStyle = '#5a1620'; lctx.fillRect(0, 0, sw, sh);
      lctx.fillStyle = '#fff'; lctx.font = 'bold 64px sans-serif'; lctx.textAlign = 'center'; lctx.textBaseline = 'middle';
      lctx.fillText('Média hors ligne', sw / 2, sh / 2);
    } else if (kind === 'adjust') {
      // le calque d'effets traite le compositing situé dessous
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.drawImage(src, 0, 0);
    } else lctx.drawImage(src, 0, 0, sw, sh);
    lctx.filter = 'none';
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    if (pixelFx.length) {
      let img;
      try { img = lctx.getImageData(0, 0, W, H); } catch (e) { img = null; }
      if (img) {
        let vign = null;
        for (const [type, p] of pixelFx) {
          if (type === 'lumetri') {
            const neutral = p.look === 'none' && !p.temperature && !p.tint && !p.exposure && !p.contrast && !p.highlights && !p.shadows && !p.whites && !p.blacks && p.saturation === 100 && !p.vibrance;
            if (!neutral) NC.applyLumetri(img.data, NC.buildLumetri(p));
            if (p.vignette) vign = p;
          } else NC.applyPixelEffect(type, p, img, W, H, r);
        }
        lctx.putImageData(img, 0, 0);
        if (vign) {
          const rad = Math.hypot(W, H) / 2;
          const mid = NC.clamp(vign.vigMid / 100, 0.01, 1), fe = NC.clamp(vign.vigFeather / 100, 0.01, 1);
          const g = lctx.createRadialGradient(W / 2, H / 2, rad * mid * (1 - fe * 0.9), W / 2, H / 2, rad * Math.min(1.2, mid + fe * 0.6));
          const col = vign.vignette < 0 ? '0,0,0' : '255,255,255';
          g.addColorStop(0, 'rgba(' + col + ',0)');
          g.addColorStop(1, 'rgba(' + col + ',' + NC.clamp(Math.abs(vign.vignette) / 3, 0, 1) + ')');
          lctx.globalCompositeOperation = 'source-atop';
          lctx.fillStyle = g;
          lctx.fillRect(0, 0, W, H);
          lctx.globalCompositeOperation = 'source-over';
        }
      }
    }
    for (const [type, p] of postFx) {
      if (type === 'mosaic') {
        const bw = Math.max(2, Math.round(p.blocks)), bh = Math.max(2, Math.round((bw * H) / W));
        fitSize(tmp, bw, bh);
        tctx.imageSmoothingEnabled = true;
        tctx.clearRect(0, 0, bw, bh);
        tctx.drawImage(layer, 0, 0, bw, bh);
        lctx.clearRect(0, 0, W, H);
        lctx.imageSmoothingEnabled = false;
        lctx.drawImage(tmp, 0, 0, W, H);
        lctx.imageSmoothingEnabled = true;
      } else if (type === 'glow') {
        fitSize(tmp, W, H);
        tctx.clearRect(0, 0, W, H);
        tctx.filter = 'blur(' + (p.radius * r).toFixed(1) + 'px) brightness(1.3)';
        tctx.drawImage(layer, 0, 0);
        tctx.filter = 'none';
        lctx.globalCompositeOperation = 'screen';
        lctx.globalAlpha = p.intensity / 100;
        lctx.drawImage(tmp, 0, 0);
        lctx.globalAlpha = 1;
        lctx.globalCompositeOperation = 'source-over';
      }
    }
    const mk = c.opacity.mask;
    if (mk && mk.type && mk.type !== 'none') {
      fitSize(tmp2, W, H);
      t2ctx.setTransform(1, 0, 0, 1, 0, 0);
      t2ctx.clearRect(0, 0, W, H);
      const fe = NC.val(mk.feather, lt) * r;
      t2ctx.filter = fe > 0.5 ? 'blur(' + fe.toFixed(1) + 'px)' : 'none';
      t2ctx.fillStyle = '#fff';
      const cx = (NC.val(mk.cx, lt) / 100) * W, cy = (NC.val(mk.cy, lt) / 100) * H, mw = (NC.val(mk.w, lt) / 100) * W, mh = (NC.val(mk.h, lt) / 100) * H;
      t2ctx.beginPath();
      if (mk.type === 'ellipse') t2ctx.ellipse(cx, cy, Math.max(1, mw / 2), Math.max(1, mh / 2), 0, 0, Math.PI * 2);
      else t2ctx.rect(cx - mw / 2, cy - mh / 2, mw, mh);
      t2ctx.fill();
      t2ctx.filter = 'none';
      lctx.globalCompositeOperation = mk.invert ? 'destination-out' : 'destination-in';
      lctx.drawImage(tmp2, 0, 0);
      lctx.globalCompositeOperation = 'source-over';
    }
    return {
      opacity: NC.clamp(NC.val(c.opacity.opacity, lt) / 100, 0, 1),
      blend: c.opacity.blend || 'source-over',
      shadow,
    };
  }

  function composite(ctx, info, mod, r) {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    ctx.save();
    ctx.globalAlpha = info.opacity * (mod && mod.alpha != null ? mod.alpha : 1);
    ctx.globalCompositeOperation = info.blend;
    if (mod && mod.clip) mod.clip(ctx, W, H);
    if (mod && (mod.dx || mod.dy || mod.scale)) {
      ctx.translate(W / 2 + (mod.dx || 0) * W, H / 2 + (mod.dy || 0) * H);
      const s = mod.scale || 1;
      ctx.scale(s, s);
      ctx.translate(-W / 2, -H / 2);
    }
    if (mod && mod.blur) ctx.filter = 'blur(' + (mod.blur * r).toFixed(1) + 'px)';
    if (info.shadow) {
      const s = info.shadow;
      const [cr, cg, cb] = NC.hexToRgb(s.color);
      ctx.shadowColor = 'rgba(' + cr + ',' + cg + ',' + cb + ',' + s.opacity / 100 + ')';
      ctx.shadowBlur = s.softness * r;
      const a = (s.angle * Math.PI) / 180;
      ctx.shadowOffsetX = Math.cos(a - Math.PI / 2) * s.distance * r;
      ctx.shadowOffsetY = Math.sin(a - Math.PI / 2) * s.distance * r;
    }
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  }

  function drawClip(ctx, c, t, mod, r) {
    const info = renderLayer(c, t, ctx.canvas === mix ? E._curOut : ctx.canvas, r);
    if (!info) return;
    composite(ctx, info, mod, r);
  }

  function drawTransition(ctx, tr, A, B, p, t, r) {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    fitSize(mix, W, H);
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.globalAlpha = 1;
    mctx.globalCompositeOperation = 'source-over';
    mctx.clearRect(0, 0, W, H);
    E._curOut = ctx.canvas;
    const dA = (mod) => A && drawClip(mctx, A, t, mod, r);
    const dB = (mod) => B && drawClip(mctx, B, t, mod, r);
    const fill = (col, a) => { mctx.save(); mctx.globalAlpha = a; mctx.fillStyle = col; mctx.fillRect(0, 0, W, H); mctx.restore(); };
    const e = p * p * (3 - 2 * p);
    switch (tr.type) {
      case 'dipBlack': case 'dipWhite': {
        const col = tr.type === 'dipBlack' ? '#000' : '#fff';
        if (A && B) { if (p < 0.5) { dA(); fill(col, p * 2); } else { dB(); fill(col, (1 - p) * 2); } }
        else if (B) { dB(); fill(col, 1 - p); }
        else { dA(); fill(col, p); }
        break;
      }
      case 'wipeL': case 'wipeR': case 'wipeU': case 'wipeD': {
        dA();
        const rect = { wipeL: [W * (1 - p), 0, W * p, H], wipeR: [0, 0, W * p, H], wipeU: [0, H * (1 - p), W, H * p], wipeD: [0, 0, W, H * p] }[tr.type];
        if (B) { mctx.clearRect(...rect); dB({ clip: (x) => { x.beginPath(); x.rect(...rect); x.clip(); } }); }
        else {
          // sortie : on efface la zone révélée
          mctx.clearRect(...rect);
        }
        break;
      }
      case 'iris': case 'irisBox': {
        dA();
        const R = (Math.hypot(W, H) / 2) * e;
        const clipF = (x) => {
          x.beginPath();
          if (tr.type === 'iris') x.arc(W / 2, H / 2, R, 0, Math.PI * 2);
          else x.rect(W / 2 - (W / 2) * e, H / 2 - (H / 2) * e, W * e, H * e);
          x.clip();
        };
        if (B) {
          mctx.save(); clipF(mctx); mctx.clearRect(0, 0, W, H); mctx.restore();
          dB({ clip: clipF });
        } else { mctx.save(); clipF(mctx); mctx.clearRect(0, 0, W, H); mctx.restore(); }
        break;
      }
      case 'pushL': dA({ dx: -e }); dB({ dx: 1 - e }); break;
      case 'pushR': dA({ dx: e }); dB({ dx: -(1 - e) }); break;
      case 'pushU': dA({ dy: -e }); dB({ dy: 1 - e }); break;
      case 'slideL': dA(); dB({ dx: 1 - e }); break;
      case 'zoomIn':
        if (p < 0.5) { dA({ scale: 1 + p * 4, alpha: B ? 1 : 1 - p * 2, blur: p * 30 }); if (!A) dB({ alpha: p * 2 }); }
        else { dB({ scale: 1 + (1 - p) * 4, alpha: A ? 1 : (p - 0.5) * 2 + 0.0001, blur: (1 - p) * 30 }); if (!B) dA({ alpha: (1 - p) * 2 }); }
        break;
      case 'blurX':
        if (A && B) { dA({ blur: e * 40 }); dB({ alpha: e, blur: (1 - e) * 40 }); }
        else if (B) dB({ alpha: e, blur: (1 - e) * 40 });
        else dA({ alpha: 1 - e, blur: e * 40 });
        break;
      case 'filmDissolve': {
        const g = Math.pow(p, 1.6);
        if (A && B) { dA({ alpha: 1 - Math.pow(p, 3) }); dB({ alpha: g }); }
        else if (B) dB({ alpha: g });
        else dA({ alpha: 1 - g });
        break;
      }
      default: // fondu enchaîné
        if (A && B) { dA(); dB({ alpha: p }); }
        else if (B) dB({ alpha: p });
        else dA({ alpha: 1 - p });
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(mix, 0, 0);
    ctx.restore();
  }

  E.render = function (t, out) {
    const S = NC.project.settings;
    const ctx = out.getContext('2d');
    const r = out.width / S.width;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = S.bg || '#000';
    ctx.fillRect(0, 0, out.width, out.height);
    const seq = NC.project.seq;
    const trs = seq.transitions;
    for (const track of seq.tracks.video) {
      if (track.hidden) continue;
      let done = false;
      for (const tr of trs) {
        if (tr.trackId !== track.id) continue;
        const def = NC.TRANSITIONS[tr.type];
        if (!def || def.media !== 'video') continue;
        const [ta, tb, A, B] = transRange(tr);
        if (t >= ta && t < tb) {
          const p = NC.clamp((t - ta) / (tb - ta || 1), 0, 1);
          drawTransition(ctx, tr, A && A.enabled ? A : null, B && B.enabled ? B : null, p, t, r);
          done = true;
          break;
        }
      }
      if (done) continue;
      for (const c of seq.clips) {
        if (c.trackId !== track.id || !c.enabled || c.type !== 'video') continue;
        if (t >= c.start && t < NC.clipEnd(c)) { E._curOut = out; drawClip(ctx, c, t, null, r); }
      }
    }
    if (NC.drawCaptions && !(E.exporting && E.exporting.o.captions === false)) NC.drawCaptions(ctx, t, r);
  };

  /* ---------- Image fixe (PNG) ---------- */
  E.snapshot = function () {
    const S = NC.project.settings;
    const c = mk();
    c.width = S.width; c.height = S.height;
    E.render(NC.ui.playhead, c);
    return c;
  };

  /* ---------- Export (enregistrement temps réel) ---------- */
  E.pickMime = function (pref) {
    const list = pref === 'mp4'
      ? ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4']
      : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    return list.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || null;
  };
  E.startExport = async function (o) {
    E.pause();
    E.ensureAudio();
    const mime = o.video === false ? ['audio/webm;codecs=opus', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported(m)) : E.pickMime(o.format);
    if (!mime) throw new Error('Ce format n’est pas pris en charge par votre navigateur.');
    if (o.video === false && !o.audio) throw new Error('Rien à exporter : la vidéo et l’audio sont désactivés.');
    const S = NC.project.settings;
    E.exporting = { scale: o.scale, start: o.start, end: o.end, o, waiting: false };
    E.resize();
    NC.ui.playhead = o.start;
    E.sync(o.start);
    // attendre que les vidéos soient prêtes au point de départ
    await waitReady(o.start, 6000);
    E.render(o.start, E.canvas);
    const vs = E.canvas.captureStream(o.fps || S.fps);
    const tracks = o.video === false ? [] : [...vs.getVideoTracks()];
    if (o.audio) tracks.push(...E.recDest.stream.getAudioTracks());
    const stream = new MediaStream(tracks);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: o.vbr * 1e6, audioBitsPerSecond: (o.abr || 192) * 1000 });
    const chunks = [];
    rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: mime.split(';')[0] });
      const cancelled = E.exporting && E.exporting.cancelled;
      E.exporting = null;
      E.resize();
      if (!cancelled) o.onDone && o.onDone(blob, mime);
      else o.onCancel && o.onCancel();
    };
    E.exporting.rec = rec;
    rec.start(250);
    E.play(1);
    E.exporting.timer = setInterval(() => {
      const ex = E.exporting;
      if (!ex) return;
      o.onProgress && o.onProgress(NC.clamp((NC.ui.playhead - o.start) / (o.end - o.start), 0, 1));
    }, 200);
  };
  function waitReady(t, timeout) {
    return new Promise((res) => {
      const t0 = performance.now();
      const check = () => {
        let ok = true;
        for (const c of NC.project.seq.clips) {
          if (c.type !== 'video' || !c.enabled) continue;
          const [a, b] = E.clipWindow(c);
          if (t < a || t >= b) continue;
          const e = E.pool.get(c.id);
          if (e && (e.el.readyState < 3 || e.el.seeking)) ok = false;
        }
        if (ok || performance.now() - t0 > timeout) res();
        else setTimeout(check, 50);
      };
      check();
    });
  }
  E.checkExportStall = function () {
    const ex = E.exporting;
    if (!ex || !ex.rec) return;
    let stalled = false;
    const t = NC.ui.playhead;
    for (const c of NC.project.seq.clips) {
      if (c.type !== 'video' || !c.enabled) continue;
      const [a, b] = E.clipWindow(c);
      if (t < a || t >= b) continue;
      const e = E.pool.get(c.id);
      if (e && !e.el.paused && e.el.readyState < 3) stalled = true;
    }
    if (stalled && !ex.waiting) {
      ex.waiting = true;
      try { ex.rec.pause(); } catch (x) {}
      for (const e of E.pool.values()) try { e.el.pause(); } catch (x) {}
    } else if (!stalled && ex.waiting) {
      ex.waiting = false;
      try { ex.rec.resume(); } catch (x) {}
    }
  };
  E.finishExport = function () {
    const ex = E.exporting;
    if (!ex) return;
    clearInterval(ex.timer);
    E.playing = false;
    for (const e of E.pool.values()) try { e.el.pause(); } catch (x) {}
    NC.emit('playstate', false);
    setTimeout(() => { try { ex.rec.stop(); } catch (x) {} }, 150);
  };
  E.cancelExport = function () {
    if (!E.exporting) return;
    E.exporting.cancelled = true;
    E.finishExport();
  };
})();
