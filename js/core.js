/* Webcraft — noyau : utilitaires, modèle de projet, historique, bus d'événements */
(function () {
  'use strict';
  const NC = (window.NC = window.NC || {});

  /* ---------- Utilitaires ---------- */
  let _uidCounter = 0;
  NC.uid = (p = 'id') => p + '_' + Date.now().toString(36) + '_' + (++_uidCounter).toString(36) + Math.random().toString(36).slice(2, 6);
  NC.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  NC.lerp = (a, b, t) => a + (b - a) * t;
  NC.dbToGain = (db) => (db <= -96 ? 0 : Math.pow(10, db / 20));
  NC.gainToDb = (g) => (g <= 0.0000159 ? -96 : 20 * Math.log10(g));
  NC.deepClone = (o) => JSON.parse(JSON.stringify(o));
  NC.safeName = (s) => String(s || 'export').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim() || 'export';
  NC.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  NC.fps = () => NC.project.settings.fps;
  NC.frame = () => 1 / NC.project.settings.fps;
  NC.snapToFrame = (t) => {
    const f = NC.project.settings.fps;
    return Math.round(t * f) / f;
  };

  NC.tc = function (sec, fps) {
    fps = fps || NC.project.settings.fps;
    const neg = sec < 0;
    sec = Math.abs(sec);
    const nf = Math.round(fps);
    let total = Math.round(sec * fps);
    const ff = total % nf;
    total = Math.floor(total / nf);
    const s = total % 60;
    total = Math.floor(total / 60);
    const m = total % 60;
    const h = Math.floor(total / 60);
    const p = (n) => String(n).padStart(2, '0');
    return (neg ? '-' : '') + p(h) + ':' + p(m) + ':' + p(s) + ':' + p(ff);
  };
  NC.parseTC = function (str, fps) {
    fps = fps || NC.project.settings.fps;
    str = String(str).trim();
    if (!str) return null;
    if (/^[+-]?\d+$/.test(str) && str.replace(/^[+-]/, '').length <= 2) return parseInt(str, 10) / fps; // images
    if (/^[+-]?\d+$/.test(str)) {
      // saisie compacte type 00010512 -> 00:01:05:12
      const s = str.replace(/^[+-]/, '').padStart(8, '0');
      const h = +s.slice(-8, -6), m = +s.slice(-6, -4), se = +s.slice(-4, -2), f = +s.slice(-2);
      return h * 3600 + m * 60 + se + f / fps;
    }
    const parts = str.split(/[:;.]/).map((x) => parseInt(x, 10) || 0);
    while (parts.length < 4) parts.unshift(0);
    const [h, m, s, f] = parts.slice(-4);
    return h * 3600 + m * 60 + s + f / fps;
  };
  NC.fmtDur = (sec) => {
    if (!isFinite(sec)) return '∞';
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ':' + String(s).padStart(2, '0');
  };

  NC.h = function (tag, attrs, ...children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k === 'html') el.innerHTML = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    }
    return el;
  };
  NC.$ = (s, r = document) => r.querySelector(s);
  NC.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  /* ---------- Bus d'événements ---------- */
  const listeners = {};
  NC.on = (evt, fn) => (listeners[evt] = listeners[evt] || []).push(fn);
  NC.emit = (evt, data) => (listeners[evt] || []).forEach((fn) => {
    try { fn(data); } catch (e) { console.error('[' + evt + ']', e); }
  });

  /* ---------- Paramètres animables ---------- */
  // Un paramètre = { value, keys: null | [{t, v, ease}] }  (t relatif au début du clip, en secondes timeline)
  NC.P = (v) => ({ value: v, keys: null });
  NC.isAnimated = (p) => !!(p && p.keys && p.keys.length);
  const easeFn = {
    linear: (x) => x,
    ease: (x) => x * x * (3 - 2 * x),
    easeIn: (x) => x * x,
    easeOut: (x) => 1 - (1 - x) * (1 - x),
  };
  NC.EASES = { linear: 'Linéaire', ease: 'Lissage (Bézier auto)', easeIn: 'Accélération', easeOut: 'Décélération', hold: 'Maintien' };
  NC.val = function (p, t) {
    if (p == null) return undefined;
    if (typeof p !== 'object') return p;
    if (!p.keys || !p.keys.length) return p.value;
    const k = p.keys;
    if (t <= k[0].t) return k[0].v;
    if (t >= k[k.length - 1].t) return k[k.length - 1].v;
    for (let i = 0; i < k.length - 1; i++) {
      const a = k[i], b = k[i + 1];
      if (t >= a.t && t <= b.t) {
        if (a.ease === 'hold') return a.v;
        if (typeof a.v !== 'number') return a.v;
        const x = (t - a.t) / (b.t - a.t || 1);
        return NC.lerp(a.v, b.v, (easeFn[a.ease] || easeFn.linear)(x));
      }
    }
    return p.value;
  };
  NC.setParam = function (p, v, t) {
    // si animé : crée/met à jour une image clé au temps t, sinon modifie la valeur
    if (NC.isAnimated(p)) {
      const eps = NC.frame() / 2;
      let k = p.keys.find((k) => Math.abs(k.t - t) < eps);
      if (k) k.v = v;
      else {
        p.keys.push({ t, v, ease: 'linear' });
        p.keys.sort((a, b) => a.t - b.t);
      }
    }
    p.value = v;
  };
  NC.toggleAnim = function (p, t) {
    if (NC.isAnimated(p)) {
      p.value = NC.val(p, t);
      p.keys = null;
    } else {
      p.keys = [{ t, v: p.value, ease: 'linear' }];
    }
  };

  /* ---------- Modèle ---------- */
  NC.defaultTrack = (kind, idx) => ({
    id: NC.uid(kind === 'video' ? 'tv' : 'ta'),
    kind,
    name: (kind === 'video' ? 'V' : 'A') + (idx + 1),
    hidden: false,
    muted: false,
    solo: false,
    locked: false,
    height: kind === 'video' ? 54 : 48,
    volume: 0, // dB
    pan: 0,
    sync: true,
    targeted: kind === 'audio' || idx === 0,
  });

  NC.newProject = function (name) {
    const p = {
      version: 1,
      name: name || 'Sans titre',
      settings: { width: 1920, height: 1080, fps: 30, bg: '#000000', name: 'Séquence 01' },
      media: [],
      seq: {
        tracks: {
          video: [0, 1, 2].map((i) => NC.defaultTrack('video', i)),
          audio: [0, 1, 2].map((i) => NC.defaultTrack('audio', i)),
        },
        clips: [],
        transitions: [],
        markers: [],
        inPoint: null,
        outPoint: null,
        master: { volume: 0 },
      },
    };
    return p;
  };

  NC.project = NC.newProject();
  NC.ui = {
    playhead: 0,
    selection: new Set(),
    selTransition: null,
    tool: 'select',
    pps: 60, // pixels par seconde
    snapping: true,
    linkedSelection: true,
    showKeyframes: true,
    activePanel: 'timeline',
    targetV: null,
    targetA: null,
    srcPatchV: null,
    srcPatchA: null,
    clipboard: null,
    resolution: 0.5,
    workspace: 'montage',
  };

  /* ---------- Accès rapides ---------- */
  NC.seq = () => NC.project.seq;
  NC.allTracks = () => [...NC.project.seq.tracks.video, ...NC.project.seq.tracks.audio];
  NC.track = (id) => NC.allTracks().find((t) => t.id === id);
  NC.clip = (id) => NC.project.seq.clips.find((c) => c.id === id);
  NC.media = (id) => NC.project.media.find((m) => m.id === id);
  NC.clipDur = (c) => (c.out - c.in) / (c.speed || 1);
  NC.clipEnd = (c) => c.start + NC.clipDur(c);
  NC.clipsOn = (trackId) => NC.project.seq.clips.filter((c) => c.trackId === trackId).sort((a, b) => a.start - b.start);
  NC.seqDuration = () => {
    let d = 0;
    for (const c of NC.project.seq.clips) d = Math.max(d, NC.clipEnd(c));
    return d;
  };
  NC.linked = (c) => (c.linkId ? NC.project.seq.clips.filter((o) => o.linkId === c.linkId && o.id !== c.id) : []);
  NC.trackIndex = (trackId) => {
    const t = NC.track(trackId);
    if (!t) return -1;
    return NC.project.seq.tracks[t.kind].findIndex((x) => x.id === trackId);
  };
  NC.selectedClips = () => [...NC.ui.selection].map(NC.clip).filter(Boolean);
  NC.mediaDuration = (m) => (m && (m.type === 'video' || m.type === 'audio') ? m.duration : Infinity);

  /* ---------- Historique (annuler / rétablir) ---------- */
  const H = (NC.history = { stack: [], index: -1, max: 120 });
  const snapshot = () => JSON.stringify({ media: NC.project.media.map(NC.serializeMedia), seq: NC.project.seq, settings: NC.project.settings, name: NC.project.name });
  NC.serializeMedia = (m) => {
    const o = Object.assign({}, m);
    delete o.url;
    delete o.thumb;
    delete o.peaks;
    delete o.el;
    return o;
  };
  NC.resetHistory = function (label) {
    H.stack = [{ label: label || 'Ouvrir', data: snapshot() }];
    H.index = 0;
    NC.emit('history');
  };
  const rtCache = {};
  const cacheRuntime = () => {
    for (const m of NC.project.media) if (m.url || m.thumb) rtCache[m.id] = { url: m.url, thumb: m.thumb, peaks: m.peaks, offline: m.offline };
  };
  NC.commit = function (label) {
    NC.cleanupTransitions();
    cacheRuntime();
    H.stack.length = H.index + 1;
    H.stack.push({ label, data: snapshot() });
    if (H.stack.length > H.max) H.stack.shift();
    H.index = H.stack.length - 1;
    NC.emit('history');
    NC.emit('change');
    NC.emit('dirty');
  };
  NC.edit = function (label, fn) {
    const r = fn();
    NC.commit(label);
    return r;
  };
  function restore(i) {
    const d = JSON.parse(H.stack[i].data);
    // conserve les données d'exécution (url, vignettes) des médias
    cacheRuntime();
    NC.project.media = d.media.map((m) => {
      if (m.duration === null) m.duration = Infinity;
      return Object.assign(m, rtCache[m.id] || {});
    });
    NC.project.seq = d.seq;
    NC.project.settings = d.settings;
    NC.project.name = d.name;
    for (const id of [...NC.ui.selection]) if (!NC.clip(id)) NC.ui.selection.delete(id);
    H.index = i;
    NC.emit('history');
    NC.emit('settings');
    NC.emit('change');
    NC.emit('dirty');
  }
  NC.undo = () => {
    if (H.index > 0) {
      const l = H.stack[H.index].label;
      restore(H.index - 1);
      NC.toast('Annuler : ' + l);
    }
  };
  NC.redo = () => {
    if (H.index < H.stack.length - 1) {
      restore(H.index + 1);
      NC.toast('Rétablir : ' + H.stack[H.index].label);
    }
  };
  NC.historyGoto = (i) => i >= 0 && i < H.stack.length && restore(i);

  /* ---------- Nettoyage des transitions orphelines ---------- */
  NC.cleanupTransitions = function () {
    const s = NC.project.seq;
    const eps = 1.5 / NC.project.settings.fps;
    s.transitions = s.transitions.filter((tr) => {
      const a = tr.clipA ? NC.clip(tr.clipA) : null;
      const b = tr.clipB ? NC.clip(tr.clipB) : null;
      if (tr.clipA && !a) tr.clipA = null;
      if (tr.clipB && !b) tr.clipB = null;
      const A = tr.clipA ? a : null, B = tr.clipB ? b : null;
      if (!A && !B) return false;
      if (A && B) {
        if (A.trackId !== B.trackId || Math.abs(NC.clipEnd(A) - B.start) > eps) {
          // les clips ne sont plus adjacents : la transition devient unilatérale sur B
          tr.clipA = null;
        }
      }
      const owner = tr.clipA ? NC.clip(tr.clipA) : NC.clip(tr.clipB);
      tr.trackId = owner.trackId;
      tr.duration = Math.max(NC.frame(), Math.min(tr.duration, NC.clipDur(owner) * (tr.clipA && tr.clipB ? 2 : 1)));
      return true;
    });
  };

  /* ---------- Toast ---------- */
  let toastTimer;
  NC.toast = function (msg, ms) {
    let t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms || 1800);
  };
})();
