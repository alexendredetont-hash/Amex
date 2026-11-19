/* Webcut — export, paramètres de séquence, boîtes de dialogue de montage */
(function () {
  'use strict';
  const NC = window.NC;
  const h = NC.h;

  NC.importDialog = () => NC.pickFiles('video/*,audio/*,image/*,.webcut,.webcraft,.kinora,.json', true, (files) => NC.importFiles(files));

  /* ---------- Image fixe du programme ---------- */
  NC.exportFrame = function () {
    const c = NC.engine.snapshot();
    c.toBlob((b) => NC.downloadBlob(b, NC.safeName(NC.project.settings.name) + '_' + NC.tc(NC.ui.playhead).replace(/:/g, '-') + '.png'));
    NC.toast('Image exportée (PNG)');
  };

  /* ---------- Paramètres de séquence ---------- */
  const PRESETS = {
    '1920x1080': 'HD 1080p (1920×1080)', '3840x2160': 'UHD 4K (3840×2160)', '2560x1440': 'QHD 1440p (2560×1440)', '1280x720': 'HD 720p (1280×720)',
    '1080x1920': 'Vertical 9:16 — Reels / TikTok / Shorts (1080×1920)', '1080x1080': 'Carré 1:1 (1080×1080)', '1080x1350': 'Portrait 4:5 (1080×1350)', '2048x858': 'Cinéma 2.39:1 (2048×858)', 'custom': 'Personnalisé',
  };
  const FPS = { 23.976: '23,976 i/s', 24: '24 i/s', 25: '25 i/s (PAL)', 29.97: '29,97 i/s', 30: '30 i/s', 50: '50 i/s', 59.94: '59,94 i/s', 60: '60 i/s' };
  const PRESET_TREE = [
    ['HD 1080p', [[1920, 1080, 23.976], [1920, 1080, 25], [1920, 1080, 29.97], [1920, 1080, 30], [1920, 1080, 50], [1920, 1080, 59.94], [1920, 1080, 60]]],
    ['UHD (4K)', [[3840, 2160, 23.976], [3840, 2160, 25], [3840, 2160, 29.97], [3840, 2160, 50], [3840, 2160, 59.94]]],
    ['HD 720p', [[1280, 720, 25], [1280, 720, 29.97], [1280, 720, 50], [1280, 720, 59.94]]],
    ['QHD 1440p', [[2560, 1440, 25], [2560, 1440, 29.97], [2560, 1440, 60]]],
    ['Médias sociaux', [[1080, 1920, 30, 'Vertical 9:16 (Reels, TikTok, Shorts)'], [1080, 1080, 30, 'Carré 1:1'], [1080, 1350, 30, 'Portrait 4:5'], [1920, 1080, 30, 'Paysage 16:9']]],
    ['Cinéma', [[2048, 858, 24, 'Scope 2.39:1 (2K)'], [1998, 1080, 24, 'Flat 1.85:1 (2K)']]],
  ];
  const fpsLabel = (f) => String(f).replace('.', ',');
  const presetName = (p) => p[3] || (p[1] >= 2160 ? 'UHD (4K) 2160p ' : p[1] === 1440 ? 'QHD 1440p ' : p[1] === 720 ? 'HD 720p ' : 'HD 1080p ') + fpsLabel(p[2]) + ' i/s';
  NC.sequenceSettings = function (isNew) {
    const S = NC.project.settings;
    const st = { width: S.width, height: S.height, fps: S.fps, bg: S.bg || '#000000', name: S.name, vTracks: NC.project.seq.tracks.video.length, aTracks: NC.project.seq.tracks.audio.length };
    const open = new Set(['HD 1080p']);
    let tab = 'presets';
    const body = h('div', { class: 'seqdlg' });
    const nameInp = h('input', { class: 'inp wide', value: st.name });
    nameInp.addEventListener('input', () => (st.name = nameInp.value));
    const desc = () => h('div', { class: 'seq-desc' },
      h('div', { class: 'seq-desc-top' }, 'Séquence ' + st.width + '×' + st.height + ' à ' + fpsLabel(st.fps) + ' images par seconde.'),
      h('div', { class: 'seq-desc-body' },
        h('b', null, 'Général'), h('div', null, 'Mode de montage : Personnalisé'), h('div', null, 'Base de temps : ' + fpsLabel(st.fps) + ' i/s'), h('br'),
        h('b', null, 'Réglages vidéo'), h('div', null, 'Taille d’image : ' + st.width + 'h ' + st.height + 'v (1,0000)'), h('div', null, 'Fréquence d’images : ' + fpsLabel(st.fps) + ' images/seconde'), h('div', null, 'Rapport L/H en pixels : Pixels carrés (1,0)'), h('div', null, 'Trames : Aucune trame (Balayage progressif)'), h('br'),
        h('b', null, 'Réglages audio'), h('div', null, 'Échantillonnage : 48000 échantillons/seconde'), h('br'),
        h('b', null, 'Séquence par défaut'), h('div', null, 'Total des pistes vidéo : ' + st.vTracks), h('div', null, 'Pistes audio : ' + st.aTracks + ' (stéréo)')));
    function render() {
      body.innerHTML = '';
      const tabs = h('div', { class: 'seq-tabs' }, ...[['presets', 'Préconfigurations de la séquence'], ['settings', 'Réglages'], ['tracks', 'Pistes']].map(([k, l]) => h('button', { class: 'seq-tab' + (tab === k ? ' on' : ''), onclick: () => { tab = k; render(); } }, l)));
      body.appendChild(tabs);
      if (tab === 'presets') {
        const tree = h('div', { class: 'seq-tree' });
        for (const [grp, list] of PRESET_TREE) {
          const isOpen = open.has(grp);
          const g = h('div', { class: 'seq-grp' + (isOpen ? ' open' : '') }, h('i', { html: NC.I.chevron }), h('span', { class: 'seq-folder', html: NC.I.folder }), grp);
          g.onclick = () => { isOpen ? open.delete(grp) : open.add(grp); render(); };
          tree.appendChild(g);
          if (isOpen) for (const p of list) {
            const on = p[0] === st.width && p[1] === st.height && p[2] === st.fps;
            const it = h('div', { class: 'seq-item' + (on ? ' on' : '') }, h('span', { class: 'seq-file', html: NC.I.film }), presetName(p));
            it.onclick = () => { st.width = p[0]; st.height = p[1]; st.fps = p[2]; render(); };
            tree.appendChild(it);
          }
        }
        body.appendChild(h('div', { class: 'seq-cols' }, h('div', { class: 'seq-col' }, h('div', { class: 'seq-coltitle' }, 'Préconfigurations disponibles'), tree), h('div', { class: 'seq-col wide' }, h('div', { class: 'seq-coltitle' }, 'Description de la préconfiguration'), desc())));
      } else if (tab === 'settings') {
        const num = (k) => { const i = h('input', { class: 'inp num', type: 'number', value: st[k], min: 16, max: 7680 }); i.addEventListener('input', () => (st[k] = parseInt(i.value, 10) || st[k])); return i; };
        const row = (label, ...c) => h('div', { class: 'seq-row' }, h('span', { class: 'seq-lab' }, label), h('span', { class: 'seq-ctl' }, ...c));
        const ratio = () => { const g = (a, b) => (b ? g(b, a % b) : a); const d = g(st.width, st.height) || 1; return st.width / d + ':' + st.height / d; };
        body.append(
          row('Mode de montage :', h('span', { class: 'ex-static' }, 'Personnalisé')),
          row('Base de temps :', NC.select(FPS, String(st.fps), (v) => { st.fps = +v; })),
          h('div', { class: 'seq-box' }, h('div', { class: 'seq-boxtitle' }, 'Vidéo'),
            row('Taille de l’image :', num('width'), h('span', { class: 'muted' }, 'Horizontalement'), num('height'), h('span', { class: 'muted' }, 'Verticalement'), h('span', { class: 'muted' }, ratio())),
            row('Rapport L/H en pixels :', h('span', { class: 'ex-static' }, 'Pixels carrés (1,0)')),
            row('Trames :', h('span', { class: 'ex-static' }, 'Aucune trame (Balayage progressif)')),
            row('Couleur de fond :', (() => { const c = h('input', { type: 'color', class: 'color-inp', value: st.bg }); c.oninput = () => (st.bg = c.value); return c; })())),
          h('div', { class: 'seq-box' }, h('div', { class: 'seq-boxtitle' }, 'Audio'),
            row('Taux d’échantillonnage :', h('span', { class: 'ex-static' }, '48000 Hz')),
            row('Format d’affichage :', h('span', { class: 'ex-static' }, 'Échantillons audio'))));
      } else {
        const cnt = (k, max) => { const i = h('input', { class: 'inp num', type: 'number', value: st[k], min: 1, max }); i.addEventListener('input', () => (st[k] = NC.clamp(parseInt(i.value, 10) || 1, 1, max))); return i; };
        body.append(
          h('div', { class: 'seq-box' }, h('div', { class: 'seq-boxtitle' }, 'Vidéo'), h('div', { class: 'seq-row' }, h('span', { class: 'seq-lab' }, 'Pistes vidéo :'), cnt('vTracks', 20))),
          h('div', { class: 'seq-box' }, h('div', { class: 'seq-boxtitle' }, 'Audio'), h('div', { class: 'seq-row' }, h('span', { class: 'seq-lab' }, 'Pistes audio (stéréo) :'), cnt('aTracks', 20))),
          h('p', { class: 'muted small' }, 'Les pistes en trop ne sont supprimées que si elles sont vides.'));
      }
      body.appendChild(h('div', { class: 'seq-name' }, h('span', null, 'Nom de la séquence :'), nameInp));
    }
    render();
    NC.modal({
      title: isNew ? 'Nouvelle séquence' : 'Paramètres de séquence',
      wide: true,
      cls: 'seq-modal',
      body,
      buttons: [{ label: 'Annuler' }, { label: 'OK', primary: true, action: () => {
        const nw = NC.clamp(st.width | 0, 16, 7680) & ~1, nh = NC.clamp(st.height | 0, 16, 4320) & ~1;
        NC.edit('Paramètres de séquence', () => {
          applySettings({ name: st.name || 'Séquence 01', width: nw, height: nh, fps: st.fps, bg: st.bg });
          const T = NC.project.seq.tracks;
          while (T.video.length < st.vTracks) T.video.push(NC.defaultTrack('video', T.video.length));
          while (T.audio.length < st.aTracks) T.audio.push(NC.defaultTrack('audio', T.audio.length));
          for (const k of ['video', 'audio']) {
            const want = k === 'video' ? st.vTracks : st.aTracks;
            while (T[k].length > want && !NC.project.seq.clips.some((c) => c.trackId === T[k][T[k].length - 1].id)) T[k].pop();
          }
        });
        NC.emit('settings');
      } }],
    });
  };
  function applySettings(o) {
    const S = NC.project.settings;
    const sx = o.width / S.width, sy = o.height / S.height;
    if (sx !== 1 || sy !== 1) {
      for (const c of NC.project.seq.clips) {
        if (c.type !== 'video') continue;
        const scaleP = (p, f) => { p.value *= f; if (p.keys) p.keys.forEach((k) => (k.v *= f)); };
        scaleP(c.motion.posX, sx);
        scaleP(c.motion.posY, sy);
      }
    }
    Object.assign(S, o);
  }
  NC.matchSequenceTo = function (m) {
    if (!m.width) return;
    NC.edit('Séquence d’après le clip', () => applySettings({ width: m.width & ~1, height: m.height & ~1 }));
    NC.emit('settings');
    NC.toast('Séquence : ' + m.width + '×' + m.height);
  };
  // premier clip déposé : proposer d'adapter la séquence (comme dans les logiciels pros)
  NC.maybeMatchSequence = function (medias, cont) {
    const S = NC.project.settings;
    const m = medias.find((x) => x.type === 'video' && x.width);
    if (m && !NC.project.seq.clips.length && (m.width !== S.width || m.height !== S.height)) {
      // séquence vide : elle prend automatiquement le format du premier clip déposé
      applySettings({ width: m.width & ~1, height: m.height & ~1 });
      NC.emit('settings');
      NC.toast('Séquence adaptée au clip : ' + m.width + '×' + m.height);
      return cont();
    }
    if (!m || NC.project.seq.clips.length || (m.width === S.width && m.height === S.height) || NC._askedMatch) return cont();
    NC._askedMatch = true;
    NC.modal({
      title: 'Avertissement de non-concordance des paramètres',
      body: h('div', null, h('p', null, 'Ce clip (' + m.width + '×' + m.height + ') ne correspond pas aux paramètres de la séquence (' + S.width + '×' + S.height + ').'), h('p', { class: 'muted' }, 'Voulez-vous adapter la séquence au clip ?')),
      buttons: [
        { label: 'Conserver les paramètres', action: () => setTimeout(cont) },
        { label: 'Modifier les paramètres de séquence', primary: true, action: () => { applySettings({ width: m.width & ~1, height: m.height & ~1 }); NC.emit('settings'); setTimeout(cont); } },
      ],
    });
  };

  /* ---------- Vitesse / Durée ---------- */
  NC.speedDialog = function () {
    const sel = NC.selectedClips();
    if (!sel.length) return NC.toast('Sélectionnez un clip');
    const c = sel[0];
    const speed = h('input', { class: 'inp num', type: 'number', value: Math.round(c.speed * 10000) / 100, min: 1, max: 10000, step: 1 });
    const dur = h('input', { class: 'inp', value: NC.tc(NC.clipDur(c)) });
    const rev = h('input', { type: 'checkbox', checked: !!c.reverse });
    const pitch = h('input', { type: 'checkbox', checked: c.preservePitch !== false });
    const ripple = h('input', { type: 'checkbox' });
    speed.addEventListener('input', () => { const s = (+speed.value || 100) / 100; dur.value = NC.tc((c.out - c.in) / s); });
    dur.addEventListener('change', () => { const d = NC.parseTC(dur.value); if (d > 0) speed.value = Math.round(((c.out - c.in) / d) * 10000) / 100; });
    NC.modal({
      title: 'Vitesse/Durée du clip',
      body: h('div', { class: 'form' },
        h('div', { class: 'field' }, h('span', null, 'Vitesse'), h('span', { class: 'row' }, speed, ' %')),
        h('label', { class: 'field' }, h('span', null, 'Durée'), dur),
        h('label', { class: 'chk' }, rev, h('span', null, 'Lecture inversée (aperçu image par image)')),
        h('label', { class: 'chk' }, pitch, h('span', null, 'Conserver la hauteur audio')),
        h('label', { class: 'chk' }, ripple, h('span', null, 'Montage par propagation, décalage des clips suivants'))),
      buttons: [{ label: 'Annuler' }, { label: 'OK', primary: true, action: () => {
        const s = NC.clamp((+speed.value || 100) / 100, 0.01, 100);
        NC.ops.setSpeed(sel, s, rev.checked, ripple.checked, pitch.checked);
      } }],
    });
  };

  /* ---------- Gain audio ---------- */
  NC.gainDialog = function () {
    const sel = NC.selectedClips().filter((c) => c.type === 'audio');
    if (!sel.length) return NC.toast('Sélectionnez un clip audio');
    const g = h('input', { class: 'inp num', type: 'number', value: sel[0].audio.gain || 0, step: 0.5, min: -96, max: 96 });
    const mode = NC.select({ set: 'Définir le gain sur', add: 'Ajuster le gain de', norm: 'Normaliser la crête maximale sur' }, 'set', (v) => { if (v === 'norm') g.value = -1; });
    NC.modal({
      title: 'Gain audio',
      body: h('div', { class: 'form' }, h('label', { class: 'field' }, h('span', null, 'Mode'), mode), h('div', { class: 'field' }, h('span', null, 'Valeur'), h('span', { class: 'row' }, g, ' dB'))),
      buttons: [{ label: 'Annuler' }, { label: 'OK', primary: true, action: () => NC.edit('Gain audio', () => {
        for (const c of sel) {
          const v = +g.value || 0;
          if (mode.value === 'set') c.audio.gain = v;
          else if (mode.value === 'add') c.audio.gain = (c.audio.gain || 0) + v;
          else {
            const m = NC.media(c.mediaId);
            let pk = 0;
            if (m && m.peaks) { const a = Math.floor(c.in * 100), b = Math.ceil(c.out * 100); for (let i = a; i < b && i < m.peaks.length; i++) pk = Math.max(pk, m.peaks[i]); }
            c.audio.gain = pk > 0 ? Math.round((v - NC.gainToDb(pk)) * 10) / 10 : 0;
          }
        }
      }) }],
    });
  };

  /* ---------- Export du média ---------- */
  NC.exportDialog = function () {
    if (!NC.project.seq.clips.length) return NC.alert('Exporter', 'La séquence est vide : ajoutez des clips avant d’exporter.');
    if (!window.MediaRecorder) return NC.alert('Exporter', 'Votre navigateur ne prend pas en charge l’enregistrement vidéo (MediaRecorder). Utilisez Chrome, Edge ou Firefox récents.');
    const S = NC.project.settings;
    const s = NC.project.seq;
    const mp4 = !!NC.engine.pickMime('mp4');
    const name = h('input', { class: 'inp wide', value: NC.safeName(NC.project.name !== 'Sans titre' ? NC.project.name : S.name) });
    const fmt = NC.select(Object.assign({ webm: 'WebM (VP9 + Opus)' }, mp4 ? { mp4: 'MP4 (H.264 + AAC)' } : {}), mp4 ? 'mp4' : 'webm', () => {});
    const res = NC.select({ 1: 'Identique à la séquence (' + S.width + '×' + S.height + ')', 0.75: '75 % (' + Math.round(S.width * 0.75) + '×' + Math.round(S.height * 0.75) + ')', 0.5: '50 % (' + Math.round(S.width / 2) + '×' + Math.round(S.height / 2) + ')', 0.3333: '33 % (' + Math.round(S.width / 3) + '×' + Math.round(S.height / 3) + ')' }, S.width > 1920 ? '0.5' : '1', () => {});
    const qual = NC.select({ 4: 'Faible (4 Mb/s)', 8: 'Moyenne (8 Mb/s)', 16: 'Haute (16 Mb/s)', 30: 'Très haute (30 Mb/s)', 50: 'Maximale (50 Mb/s)' }, '16', () => {});
    const hasIO = s.inPoint != null || s.outPoint != null;
    const range = NC.select(Object.assign({ all: 'Séquence entière' }, hasIO ? { io: 'Entrée/Sortie (' + NC.tc((s.outPoint != null ? s.outPoint : NC.seqDuration()) - (s.inPoint || 0)) + ')' } : {}), hasIO ? 'io' : 'all', () => {});
    const audio = h('input', { type: 'checkbox', checked: true });
    NC.modal({
      title: 'Paramètres d’exportation',
      wide: true,
      body: h('div', { class: 'form export-form' },
        h('label', { class: 'field' }, h('span', null, 'Nom du fichier'), name),
        h('label', { class: 'field' }, h('span', null, 'Format'), fmt),
        h('label', { class: 'field' }, h('span', null, 'Résolution'), res),
        h('label', { class: 'field' }, h('span', null, 'Débit vidéo'), qual),
        h('label', { class: 'field' }, h('span', null, 'Plage'), range),
        h('label', { class: 'chk' }, audio, h('span', null, 'Exporter l’audio')),
        h('div', { class: 'note' }, 'Le rendu s’effectue en temps réel dans votre navigateur (aucun envoi sur un serveur). Gardez cet onglet visible pendant l’exportation. Durée : ' + NC.tc(NC.seqDuration()) + ' à ' + S.fps + ' i/s.')),
      buttons: [{ label: 'Annuler' }, { label: 'Exporter', primary: true, action: () => {
        const start = range.value === 'io' ? s.inPoint || 0 : 0;
        const end = range.value === 'io' && s.outPoint != null ? s.outPoint : NC.seqDuration();
        runExport({ name: name.value || 'export', format: fmt.value, scale: +res.value, vbr: +qual.value, start, end, audio: audio.checked, fps: S.fps });
      } }],
    });
  };

  NC.runExport = runExport;
  function runExport(o) {
    const bar = h('div', { class: 'progress-bar' }, h('div', { class: 'progress-fill' }));
    const info = h('p', { class: 'muted' }, 'Préparation…');
    const t0 = performance.now();
    const dlg = NC.modal({
      title: 'Exportation de « ' + o.name + ' »',
      sticky: true,
      body: h('div', { class: 'form' }, bar, info),
      buttons: [{ label: 'Annuler', action: () => { NC.engine.cancelExport(); } }],
    });
    NC.engine.startExport(Object.assign({}, o, {
      onProgress: (p) => {
        bar.firstChild.style.width = (p * 100).toFixed(1) + '%';
        const el = (performance.now() - t0) / 1000;
        info.textContent = Math.round(p * 100) + ' % — ' + NC.tc(NC.ui.playhead) + (p > 0.02 ? ' — temps restant ≈ ' + Math.max(0, Math.round(el / p - el)) + ' s' : '') + (NC.engine.exporting && NC.engine.exporting.waiting ? ' (chargement des médias…)' : '');
      },
      onDone: (blob, mime) => {
        dlg.close();
        if (o.openAfter === false) { const e2 = mime.startsWith('video/mp4') ? 'mp4' : 'webm'; NC.downloadBlob(blob, NC.safeName(o.name) + '.' + e2); return; }
        const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
        NC.downloadBlob(blob, NC.safeName(o.name) + '.' + ext);
        const url = URL.createObjectURL(blob);
        NC.modal({
          title: 'Exportation terminée',
          body: h('div', { class: 'form' }, h('video', { src: url, controls: true, class: 'export-preview' }), h('p', null, o.name + '.' + ext + ' — ' + (blob.size / 1048576).toFixed(1) + ' Mo')),
          buttons: [{ label: 'Télécharger à nouveau', action: () => { NC.downloadBlob(blob, NC.safeName(o.name) + '.' + ext); return false; } }, { label: 'Fermer', primary: true }],
        });
      },
      onCancel: () => { dlg.close(); NC.toast('Exportation annulée'); },
    })).catch((e) => { dlg.close(); NC.engine.exporting = null; NC.engine.resize(); NC.alert('Échec de l’exportation', e.message); });
  }
})();
