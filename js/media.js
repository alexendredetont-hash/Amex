/* Webcut — import des médias, vignettes, formes d'onde, stockage IndexedDB, sauvegarde auto */
(function () {
  'use strict';
  const NC = window.NC;

  /* ---------- IndexedDB ---------- */
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open('kinora', 2);
      r.onupgradeneeded = () => {
        const d = r.result;
        for (const s of ['files', 'meta', 'projects']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s);
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function idb(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const tx = d.transaction(store, mode);
      const st = tx.objectStore(store);
      const req = fn(st);
      tx.oncomplete = () => res(req && req.result);
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error);
    });
  }
  NC.idbPut = (store, key, val) => idb(store, 'readwrite', (s) => s.put(val, key)).catch((e) => console.warn('IDB', e));
  NC.idbGet = (store, key) => idb(store, 'readonly', (s) => s.get(key)).catch(() => null);
  NC.idbDel = (store, key) => idb(store, 'readwrite', (s) => s.delete(key)).catch(() => null);
  NC.idbClear = (store) => idb(store, 'readwrite', (s) => s.clear()).catch(() => null);

  /* ---------- Détection du type ---------- */
  function kindOf(file) {
    const t = file.type || '';
    if (t.startsWith('video/')) return 'video';
    if (t.startsWith('audio/')) return 'audio';
    if (t.startsWith('image/')) return 'image';
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (['mp4', 'webm', 'mov', 'mkv', 'm4v', 'ogv', 'avi'].includes(ext)) return 'video';
    if (['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'weba'].includes(ext)) return 'audio';
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif'].includes(ext)) return 'image';
    return null;
  }

  /* ---------- Sondes ---------- */
  function probeVideo(url) {
    return new Promise((res, rej) => {
      const v = document.createElement('video');
      v.preload = 'auto';
      v.muted = true;
      v.playsInline = true;
      v.src = url;
      const to = setTimeout(() => rej(new Error('Délai dépassé')), 20000);
      v.onloadedmetadata = () => {
        let dur = v.duration;
        const finish = () => {
          const target = Math.min(1, (v.duration || 1) * 0.1);
          v.onseeked = async () => {
            v.onseeked = null;
            clearTimeout(to);
            const thumb = makeThumb(v, v.videoWidth, v.videoHeight);
            const fps = await estimateFps(v);
            res({ duration: v.duration, width: v.videoWidth, height: v.videoHeight, thumb, hasVideo: v.videoWidth > 0, fps });
            v.removeAttribute('src');
            v.load();
          };
          v.currentTime = target;
        };
        if (!isFinite(dur)) {
          // certains WebM n'ont pas de durée : forcer le calcul
          v.currentTime = 1e9;
          v.ontimeupdate = () => {
            v.ontimeupdate = null;
            finish();
          };
        } else finish();
      };
      v.onerror = () => {
        clearTimeout(to);
        rej(new Error('Format vidéo non pris en charge par ce navigateur'));
      };
    });
  }
  // mesure la cadence réelle en lisant quelques images (requestVideoFrameCallback)
  function estimateFps(v) {
    return new Promise((res) => {
      if (!('requestVideoFrameCallback' in v)) return res(null);
      const times = [];
      let done = false;
      const fin = () => {
        if (done) return;
        done = true;
        try { v.pause(); } catch (e) {}
        const d = [];
        for (let i = 1; i < times.length; i++) { const x = times[i] - times[i - 1]; if (x > 0.001) d.push(x); }
        if (d.length < 3) return res(null);
        d.sort((a, b) => a - b);
        const f = 1 / d[0 | (d.length / 3)];
        const std = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60, 100, 120];
        const best = std.reduce((a, b) => (Math.abs(b - f) < Math.abs(a - f) ? b : a));
        res(Math.abs(best - f) < 1.2 ? best : Math.round(f * 100) / 100);
      };
      const cb = (now, meta) => { times.push(meta.mediaTime); if (times.length >= 14) fin(); else v.requestVideoFrameCallback(cb); };
      v.requestVideoFrameCallback(cb);
      const p = v.play();
      if (p && p.catch) p.catch(fin);
      setTimeout(fin, 1600);
    });
  }
  function probeAudio(url) {
    return new Promise((res, rej) => {
      const a = new Audio();
      a.preload = 'metadata';
      a.src = url;
      a.onloadedmetadata = () => res({ duration: a.duration });
      a.onerror = () => rej(new Error('Format audio non pris en charge'));
    });
  }
  function probeImage(url) {
    return new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res({ width: i.naturalWidth || 1920, height: i.naturalHeight || 1080, thumb: makeThumb(i, i.naturalWidth || 1920, i.naturalHeight || 1080), img: i });
      i.onerror = () => rej(new Error('Image illisible'));
      i.src = url;
    });
  }
  function makeThumb(src, w, h) {
    const c = document.createElement('canvas');
    const H = 108, W = Math.max(1, Math.round((w / (h || 1)) * H)) || 192;
    c.width = Math.min(W, 240);
    c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, c.width, c.height);
    try { x.drawImage(src, 0, 0, c.width, c.height); } catch (e) {}
    return c.toDataURL('image/jpeg', 0.75);
  }
  NC.makeThumb = makeThumb;

  let decodeCtx = null;
  async function computePeaks(blob) {
    if (blob.size > 600 * 1024 * 1024) return { peaks: null, hasAudio: true };
    try {
      decodeCtx = decodeCtx || new OfflineAudioContext(1, 1, 44100);
      const buf = await blob.arrayBuffer();
      const ab = await decodeCtx.decodeAudioData(buf);
      const perSec = 100;
      const n = Math.max(1, Math.ceil(ab.duration * perSec));
      const peaks = new Float32Array(n);
      const chs = [];
      for (let c = 0; c < ab.numberOfChannels; c++) chs.push(ab.getChannelData(c));
      const step = ab.sampleRate / perSec;
      for (let i = 0; i < n; i++) {
        let mx = 0;
        const a = Math.floor(i * step), b = Math.min(ab.length, Math.floor((i + 1) * step));
        for (let c = 0; c < chs.length; c++) {
          const d = chs[c];
          for (let j = a; j < b; j += 2) {
            const v = d[j] < 0 ? -d[j] : d[j];
            if (v > mx) mx = v;
          }
        }
        peaks[i] = mx;
      }
      return { peaks, hasAudio: true, channels: ab.numberOfChannels };
    } catch (e) {
      return { peaks: null, hasAudio: false };
    }
  }

  /* ---------- Import ---------- */
  NC.importFiles = async function (files, opts) {
    files = Array.from(files || []);
    const added = [];
    for (const file of files) {
      if (/\.(webcut|webcraft|kinora)(\.json)?$/i.test(file.name) || file.type === 'application/json') {
        await NC.openProjectFile(file);
        continue;
      }
      const kind = kindOf(file);
      if (!kind) {
        NC.toast('Fichier ignoré (type inconnu) : ' + file.name, 3000);
        continue;
      }
      NC.setStatus('Import de « ' + file.name + ' »…');
      try {
        const m = await NC.registerMediaBlob(file, { id: NC.uid('m'), name: file.name, type: kind, size: file.size, mime: file.type });
        NC.project.media.push(m);
        added.push(m);
        NC.idbPut('files', m.id, file);
      } catch (e) {
        console.error(e);
        NC.alert('Impossible d’importer « ' + file.name + ' »', e.message || String(e));
      }
    }
    NC.setStatus('');
    if (added.length) {
      NC.commit('Importer ' + (added.length > 1 ? added.length + ' médias' : '« ' + added[0].name + ' »'));
      NC.toast(added.length + ' média(s) importé(s)');
      if (!(opts && opts.silent)) NC.emit('mediaAdded', added);
    }
    return added;
  };

  NC.registerMediaBlob = async function (blob, m) {
    const url = URL.createObjectURL(blob);
    m.url = url;
    m.offline = false;
    const cached = await NC.idbGet('meta', m.id);
    if (m.type === 'video') {
      const info = await probeVideo(url);
      Object.assign(m, { duration: info.duration, width: info.width, height: info.height });
      if (info.fps) m.fps = info.fps;
      m.thumb = info.thumb;
      if (!info.hasVideo) m.type = 'audio';
    } else if (m.type === 'audio') {
      const info = await probeAudio(url);
      m.duration = info.duration;
    } else if (m.type === 'image') {
      const info = await probeImage(url);
      Object.assign(m, { width: info.width, height: info.height, duration: Infinity });
      m.thumb = info.thumb;
    }
    if (m.type === 'video' || m.type === 'audio') {
      if (cached && cached.peaks !== undefined) {
        m.peaks = cached.peaks;
        m.hasAudio = cached.hasAudio;
      } else {
        const pk = await computePeaks(blob);
        m.peaks = pk.peaks;
        m.hasAudio = pk.hasAudio || m.type === 'audio';
        NC.idbPut('meta', m.id, { peaks: pk.peaks, hasAudio: m.hasAudio });
      }
    }
    return m;
  };

  NC.relinkMedia = function (m) {
    NC.pickFiles(m.type === 'image' ? 'image/*' : m.type + '/*', false, async (files) => {
      const f = files[0];
      if (!f) return;
      try {
        await NC.registerMediaBlob(f, m);
        NC.idbPut('files', m.id, f);
        NC.engine && NC.engine.releaseMedia(m.id);
        NC.emit('change');
        NC.toast('Média relié : ' + f.name);
        NC.emit('dirty');
      } catch (e) {
        NC.alert('Échec de la reliaison', e.message);
      }
    });
  };

  NC.pickFiles = function (accept, multiple, cb) {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = accept || '';
    i.multiple = !!multiple;
    i.onchange = () => cb(Array.from(i.files));
    i.click();
  };

  /* ---------- Éléments générés ---------- */
  NC.newColorMatte = function (color) {
    const m = { id: NC.uid('m'), name: 'Cache couleur', type: 'color', color: color || '#1f6feb', duration: Infinity };
    m.thumb = solidThumb(m.color);
    NC.project.media.push(m);
    NC.commit('Nouveau cache couleur');
    return m;
  };
  NC.newAdjustmentLayer = function () {
    const m = { id: NC.uid('m'), name: 'Calque d’effets', type: 'adjust', duration: Infinity };
    m.thumb = adjustThumb();
    NC.project.media.push(m);
    NC.commit('Nouveau calque d’effets');
    return m;
  };
  NC.newBars = function () {
    const m = { id: NC.uid('m'), name: 'Mire de couleurs', type: 'bars', duration: Infinity };
    const c = document.createElement('canvas');
    c.width = 192; c.height = 108;
    NC.drawBars(c.getContext('2d'), 192, 108);
    m.thumb = c.toDataURL();
    NC.project.media.push(m);
    NC.commit('Nouvelle mire');
    return m;
  };
  NC.drawBars = function (x, w, h) {
    const cols = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
    const bw = w / 7;
    cols.forEach((c, i) => { x.fillStyle = c; x.fillRect(i * bw, 0, bw + 1, h * 0.7); });
    const c2 = ['#0000c0', '#131313', '#c000c0', '#131313', '#00c0c0', '#131313', '#c0c0c0'];
    c2.forEach((c, i) => { x.fillStyle = c; x.fillRect(i * bw, h * 0.7, bw + 1, h * 0.08); });
    const g = x.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#000'); g.addColorStop(1, '#fff');
    x.fillStyle = g; x.fillRect(0, h * 0.78, w, h * 0.22);
  };
  function solidThumb(color) {
    const c = document.createElement('canvas');
    c.width = 192; c.height = 108;
    const x = c.getContext('2d');
    x.fillStyle = color; x.fillRect(0, 0, 192, 108);
    return c.toDataURL();
  }
  NC.solidThumb = solidThumb;
  function adjustThumb() {
    const c = document.createElement('canvas');
    c.width = 192; c.height = 108;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 192, 108);
    g.addColorStop(0, '#3a2f6b'); g.addColorStop(1, '#1d6d74');
    x.fillStyle = g; x.fillRect(0, 0, 192, 108);
    x.fillStyle = 'rgba(255,255,255,.85)';
    x.font = 'bold 34px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('fx', 96, 54);
    return c.toDataURL();
  }

  /* ---------- Sauvegarde / chargement du projet ---------- */
  function projectJSON() {
    return JSON.stringify({
      app: 'webcut', version: 1, savedAt: new Date().toISOString(),
      name: NC.project.name, settings: NC.project.settings,
      media: NC.project.media.map(NC.serializeMedia), seq: NC.project.seq,
    });
  }
  let saveTimer = null;
  NC.on('dirty', () => {
    clearTimeout(saveTimer);
    NC.setSaved && NC.setSaved(false);
    saveTimer = setTimeout(NC.autosave, 1200);
  });
  NC.autosave = async function () {
    try {
      await NC.idbPut('projects', 'autosave', projectJSON());
      NC.setSaved && NC.setSaved(true);
    } catch (e) { console.warn(e); }
  };
  NC.hasAutosave = async () => !!(await NC.idbGet('projects', 'autosave'));

  async function loadProjectData(data, fromAutosave) {
    NC.engine && NC.engine.pause();
    NC.engine && NC.engine.releaseAll();
    const p = NC.newProject(data.name);
    p.settings = Object.assign(p.settings, data.settings || {});
    p.seq = data.seq || p.seq;
    p.media = data.media || [];
    NC.project = p;
    NC.ui.selection.clear();
    NC.ui.playhead = 0;
    for (const m of p.media) {
      if (m.duration === null) m.duration = Infinity; // JSON perd Infinity
      if (m.type === 'color') { m.thumb = solidThumb(m.color); m.duration = Infinity; continue; }
      if (m.type === 'adjust') { m.thumb = adjustThumb(); m.duration = Infinity; continue; }
      if (m.type === 'bars') {
        const c = document.createElement('canvas'); c.width = 192; c.height = 108;
        NC.drawBars(c.getContext('2d'), 192, 108); m.thumb = c.toDataURL(); m.duration = Infinity; continue;
      }
      if (m.type === 'image') m.duration = Infinity;
      const blob = await NC.idbGet('files', m.id);
      if (blob) {
        try { await NC.registerMediaBlob(blob, m); } catch (e) { m.offline = true; }
      } else m.offline = true;
    }
    NC.resetHistory(fromAutosave ? 'Restauration' : 'Ouvrir le projet');
    NC.emit('settings');
    NC.emit('projectLoaded');
    NC.emit('change');
    const off = p.media.filter((m) => m.offline);
    if (off.length) NC.toast(off.length + ' média(s) hors ligne — clic droit > Relier le média', 4000);
  }
  NC.restoreAutosave = async function () {
    const s = await NC.idbGet('projects', 'autosave');
    if (!s) return false;
    await loadProjectData(JSON.parse(s), true);
    return true;
  };
  NC.newProjectReset = async function () {
    NC.engine && NC.engine.pause();
    NC.engine && NC.engine.releaseAll();
    await NC.idbClear('files');
    await NC.idbClear('meta');
    NC.project = NC.newProject();
    NC.ui.selection.clear();
    NC.ui.playhead = 0;
    NC.resetHistory('Nouveau projet');
    NC.emit('settings');
    NC.emit('projectLoaded');
    NC.emit('change');
    NC.autosave();
  };
  NC.downloadProject = function () {
    const blob = new Blob([projectJSON()], { type: 'application/json' });
    NC.downloadBlob(blob, NC.safeName(NC.project.name || 'projet') + '.webcut.json');
    NC.toast('Projet enregistré (les médias restent à relier sur un autre appareil)');
  };
  NC.openProjectFile = async function (file) {
    try {
      const data = JSON.parse(await file.text());
      if (!['webcut', 'webcraft', 'kinora'].includes(data.app)) throw new Error('Ce fichier n’est pas un projet Webcut.');
      await loadProjectData(data, false);
      NC.toast('Projet ouvert : ' + data.name);
    } catch (e) {
      NC.alert('Ouverture impossible', e.message);
    }
  };
  // Hébergé sur claude.ai, les téléchargements passent par la capacité « downloads » ;
  // ailleurs (fichier local, serveur web), par un lien classique.
  let dlCap = null;
  try { if (window.claude && typeof window.claude.use === 'function') dlCap = window.claude.use('downloads').catch(() => null); } catch (e) { dlCap = null; }
  NC.downloadBlob = async function (blob, name) {
    const cap = dlCap ? await dlCap : null;
    if (cap) {
      try { await cap.save({ filename: name, data: blob }); NC.toast('Fichier enregistré : ' + name); }
      catch (e) {
        if (e && e.code === 'declined') NC.toast('Téléchargement annulé');
        else if (e && e.code === 'rate_limited') NC.toast('Une demande de téléchargement est déjà ouverte');
        else NC.alert('Téléchargement impossible', (e && e.message) || 'Ce navigateur a refusé le téléchargement.');
      }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  };

  NC.removeMedia = function (ids) {
    const used = NC.project.seq.clips.filter((c) => ids.includes(c.mediaId));
    const go = () => {
      NC.project.seq.clips = NC.project.seq.clips.filter((c) => !ids.includes(c.mediaId));
      NC.project.media = NC.project.media.filter((m) => !ids.includes(m.id));
      ids.forEach((id) => { NC.idbDel('files', id); NC.idbDel('meta', id); NC.engine && NC.engine.releaseMedia(id); });
      NC.commit('Effacer ' + ids.length + ' élément(s)');
    };
    if (used.length) NC.confirm('Supprimer les médias', used.length + ' clip(s) de la séquence utilisent ces médias et seront supprimés. Continuer ?', go);
    else go();
  };
})();
