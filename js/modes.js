/* Webcut — modes plein écran Importer et Exporter (comme l'en-tête des logiciels de montage pro) */
(function () {
  'use strict';
  const NC = window.NC;
  const h = NC.h, I = NC.I;
  const page = () => document.getElementById('mode-page');

  NC.mode = 'edit';
  NC.setMode = function (m) {
    if (m === 'export' && !NC.project.seq.clips.length) return NC.alert('Exporter', 'La séquence est vide : ajoutez des clips avant d’exporter.');
    NC.mode = m;
    const pg = page(), ws = document.getElementById('workspace');
    if (m === 'edit') {
      pg.classList.add('hidden');
      pg.innerHTML = '';
      ws.classList.remove('hidden');
      NC.engine.resize();
      NC.emit('layout');
    } else {
      NC.engine.pause();
      ws.classList.add('hidden');
      pg.classList.remove('hidden');
      pg.innerHTML = '';
      if (m === 'import') buildImport(pg); else buildExport(pg);
    }
    NC.emit('modeChange', m);
  };

  /* ============================ IMPORTER ============================ */
  const staged = []; // { file, thumb, dur, kind, sel }
  const settings = { createSeq: true, seqName: '' };
  function kindOf(f) {
    const t = f.type || '', e = (f.name.split('.').pop() || '').toLowerCase();
    if (t.startsWith('video/') || ['mp4', 'webm', 'mov', 'mkv', 'm4v'].includes(e)) return 'video';
    if (t.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus'].includes(e)) return 'audio';
    if (t.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(e)) return 'image';
    return null;
  }
  function quickThumb(item) {
    const url = URL.createObjectURL(item.file);
    return new Promise((res) => {
      if (item.kind === 'image') {
        const i = new Image();
        i.onload = () => { item.thumb = NC.makeThumb(i, i.naturalWidth, i.naturalHeight); URL.revokeObjectURL(url); res(); };
        i.onerror = () => res();
        i.src = url;
      } else if (item.kind === 'video') {
        const v = document.createElement('video');
        v.muted = true; v.preload = 'auto'; v.src = url;
        const done = () => { URL.revokeObjectURL(url); res(); };
        const to = setTimeout(done, 8000);
        v.onloadedmetadata = () => { item.dur = v.duration; v.currentTime = Math.min(1, (v.duration || 1) * 0.1); };
        v.onseeked = () => { clearTimeout(to); item.thumb = NC.makeThumb(v, v.videoWidth, v.videoHeight); done(); };
        v.onerror = () => { clearTimeout(to); done(); };
      } else {
        const a = new Audio();
        a.src = url;
        a.onloadedmetadata = () => { item.dur = a.duration; URL.revokeObjectURL(url); res(); };
        a.onerror = () => res();
      }
    });
  }
  NC.stageFiles = async function (files) {
    for (const f of files) {
      const kind = kindOf(f);
      if (!kind) continue;
      if (staged.some((s) => s.file.name === f.name && s.file.size === f.size)) continue;
      const it = { file: f, kind, sel: true, thumb: null, dur: null };
      staged.push(it);
      quickThumb(it).then(() => NC.mode === 'import' && renderGrid());
    }
    if (NC.mode === 'import') renderGrid();
  };
  let gridEl, footCount, importBtn, sizeVal = 190;
  function buildImport(pg) {
    pg.className = 'mode-page import-page';
    settings.seqName = NC.project.settings.name;
    const browse = () => NC.pickFiles('video/*,audio/*,image/*', true, (f) => NC.stageFiles(f));
    const side = h('aside', { class: 'ip-side' },
      h('div', { class: 'ip-sec' }, '▾ FAVORIS'),
      h('div', { class: 'ip-item' }, h('i', { html: I.star }), 'Fichiers sélectionnés'),
      h('div', { class: 'ip-sec' }, '▾ LOCAL'),
      h('div', { class: 'ip-item link', onclick: browse }, h('i', { html: I.folder }), 'Parcourir l’ordinateur…'),
      h('div', { class: 'ip-item link', onclick: () => NC.pickFiles('video/*', true, (f) => NC.stageFiles(f)) }, h('i', { html: I.film }), 'Vidéos'),
      h('div', { class: 'ip-item link', onclick: () => NC.pickFiles('audio/*', true, (f) => NC.stageFiles(f)) }, h('i', { html: I.music }), 'Musique'),
      h('div', { class: 'ip-item link', onclick: () => NC.pickFiles('image/*', true, (f) => NC.stageFiles(f)) }, h('i', { html: I.image }), 'Photos'),
      h('div', { class: 'ip-sec' }, '▾ PROJET'),
      h('div', { class: 'ip-item link', onclick: () => NC.setMode('edit') }, h('i', { html: I.list }), 'Médias du projet (' + NC.project.media.length + ')'));
    const size = h('input', { type: 'range', min: 120, max: 300, value: sizeVal, class: 'zoom-range', oninput: () => { sizeVal = +size.value; gridEl.style.setProperty('--card', sizeVal + 'px'); } });
    const crumbs = h('div', { class: 'ip-top' },
      h('span', { class: 'ip-crumb', html: I.folder }), h('span', { class: 'muted' }, 'Ordinateur  ›  '), h('b', null, 'Fichiers sélectionnés'), h('i', { class: 'ip-star', html: I.star }),
      h('span', { class: 'spacer' }), size,
      h('button', { class: 'tbtn on', html: I.grid, title: 'Vignettes' }),
      h('button', { class: 'tbtn small', onclick: () => { staged.forEach((s) => (s.sel = true)); renderGrid(); } }, 'Tout sélectionner'),
      h('button', { class: 'btn small', onclick: browse }, 'Parcourir…'));
    gridEl = h('div', { class: 'ip-grid' });
    gridEl.style.setProperty('--card', sizeVal + 'px');
    const main = h('section', { class: 'ip-main' }, crumbs, gridEl);
    main.addEventListener('dragover', (e) => { e.preventDefault(); main.classList.add('drag'); });
    main.addEventListener('dragleave', () => main.classList.remove('drag'));
    main.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); main.classList.remove('drag'); NC.stageFiles(e.dataTransfer.files); });
    const nameInp = h('input', { class: 'inp wide', value: settings.seqName, oninput: () => (settings.seqName = nameInp.value) });
    nameInp.addEventListener('keydown', (e) => e.stopPropagation());
    const right = h('aside', { class: 'ip-right' },
      h('div', { class: 'ip-opt' }, h('span', null, NC.project.seq.clips.length ? 'Ajouter à la fin de la séquence' : 'Créer une séquence'), toggle(settings.createSeq, (v) => { settings.createSeq = v; nameInp.disabled = !v; })),
      h('label', { class: 'field' }, h('span', null, 'Nom'), nameInp),
      h('p', { class: 'muted small' }, 'Les clips sélectionnés sont placés les uns après les autres dans la séquence, dont le format s’adapte au premier clip vidéo.'),
      h('div', { class: 'ip-opt' }, h('span', null, 'Copier les médias'), h('span', { class: 'muted small' }, 'Stockés dans ce navigateur')),
      h('div', { class: 'ip-opt' }, h('span', null, 'Analyse des médias'), h('span', { class: 'muted small' }, 'Formes d’onde et vignettes')));
    footCount = h('span', { class: 'muted' });
    importBtn = h('button', { class: 'pill primary', onclick: doImport }, 'Importer');
    const foot = h('footer', { class: 'mp-foot' }, footCount, h('span', { class: 'spacer' }), h('button', { class: 'pill', onclick: () => NC.setMode('edit') }, 'Ignorer'), importBtn);
    pg.append(h('div', { class: 'ip-body' }, side, main, right), foot);
    renderGrid();
  }
  function toggle(on, fn) {
    const t = h('button', { class: 'toggle' + (on ? ' on' : ''), role: 'switch' }, h('span'));
    t.onclick = () => { t.classList.toggle('on'); fn(t.classList.contains('on')); };
    return t;
  }
  function renderGrid() {
    if (!gridEl) return;
    gridEl.innerHTML = '';
    if (!staged.length) {
      gridEl.appendChild(h('div', { class: 'ip-empty' },
        h('div', { class: 'big-icon', html: I.export }),
        h('b', null, 'Ajoutez vos médias'),
        h('p', { class: 'muted' }, 'Faites glisser des vidéos, sons ou images ici, ou parcourez votre ordinateur.'),
        h('button', { class: 'pill primary', onclick: () => NC.pickFiles('video/*,audio/*,image/*', true, (f) => NC.stageFiles(f)) }, 'Parcourir…')));
    }
    for (const s of staged) {
      const ext = (s.file.name.split('.').pop() || '').toUpperCase();
      const card = h('div', { class: 'ip-card' + (s.sel ? ' sel' : ''), title: s.file.name },
        h('div', { class: 'ip-thumb', style: s.thumb ? { backgroundImage: 'url(' + s.thumb + ')' } : {} }, !s.thumb ? h('i', { html: s.kind === 'audio' ? I.music : s.kind === 'image' ? I.image : I.film }) : null, h('span', { class: 'ip-check' }, s.sel ? '✓' : '')),
        h('div', { class: 'ip-name' }, s.file.name),
        h('div', { class: 'ip-meta' }, ext + (s.dur ? ' • ' + NC.fmtDur(s.dur) : '')));
      card.onclick = () => { s.sel = !s.sel; renderGrid(); };
      gridEl.appendChild(card);
    }
    const n = staged.filter((s) => s.sel).length;
    footCount.textContent = n + ' élément(s) sélectionné(s)';
    importBtn.disabled = !n;
  }
  async function doImport() {
    const files = staged.filter((s) => s.sel).map((s) => s.file);
    if (!files.length) return;
    importBtn.disabled = true;
    importBtn.textContent = 'Importation…';
    const added = await NC.importFiles(files, { silent: true });
    staged.length = 0;
    if (added.length && settings.createSeq) {
      const v = added.find((m) => m.type === 'video' && m.width);
      NC.edit('Créer une séquence', () => {
        if (v && !NC.project.seq.clips.length) { NC.project.settings.width = v.width & ~1; NC.project.settings.height = v.height & ~1; }
        if (settings.seqName) NC.project.settings.name = settings.seqName;
        let t = NC.seqDuration();
        for (const m of added) {
          const c = NC.ops.placeMedia(m, { start: t, vTrack: NC.project.seq.tracks.video[0].id });
          if (c[0]) t = NC.clipEnd(c[0]);
        }
      });
      NC.emit('settings');
    }
    NC.setMode('edit');
    setTimeout(() => NC.zoomFit(), 50);
  }

  /* ============================ EXPORTER ============================ */
  let curPrev = null;
  NC.on('frame', () => NC.mode === 'export' && curPrev && curPrev());
  const PRESETS = {
    match: { label: 'Correspondance avec la source – débit élevé', scale: 1, vbr: 20 },
    yt1080: { label: 'YouTube 1080p Full HD', scale: 'h1080', vbr: 12 },
    yt4k: { label: 'YouTube 2160p 4K Ultra HD', scale: 'h2160', vbr: 40 },
    social: { label: 'Réseaux sociaux – 1080p débit moyen', scale: 'h1080', vbr: 8 },
    hd720: { label: 'HD 720p – débit moyen', scale: 'h720', vbr: 5 },
    low: { label: 'Débit faible (aperçu rapide)', scale: 0.5, vbr: 2.5 },
  };
  const exState = { dest: { media: true, png: false, srt: false, project: false }, open: { video: false, audio: false, fx: false, cap: false, gen: false } };
  function buildExport(pg) {
    pg.className = 'mode-page export-page';
    const S = NC.project.settings, s = NC.project.seq;
    const mp4 = !!NC.engine.pickMime('mp4');
    const hasIO = s.inPoint != null || s.outPoint != null;
    const st = Object.assign({ name: NC.safeName(NC.project.name !== 'Sans titre' ? NC.project.name : S.name), preset: 'match', format: mp4 ? 'mp4' : 'webm', video: true, audio: true, fx: true, captions: true, abr: 192, vbr: null, range: hasIO ? 'io' : 'all', openAfter: true }, exState.last || {});
    if (st.range === 'io' && !hasIO) st.range = 'all';
    const scaleOf = () => { const p = PRESETS[st.preset]; if (typeof p.scale === 'number') return p.scale; const tgt = { h1080: 1080, h2160: 2160, h720: 720 }[p.scale]; return Math.min(1, tgt / Math.min(S.width, S.height)); };
    const vbr = () => st.vbr || PRESETS[st.preset].vbr;
    const rng = () => (st.range === 'io' ? [s.inPoint || 0, s.outPoint != null ? s.outPoint : NC.seqDuration()] : [0, NC.seqDuration()]);
    const ext = () => (!st.video ? 'webm' : st.format === 'mp4' ? 'mp4' : 'webm');
    const save = () => { exState.last = Object.assign({}, st); };
    const toggle = (on, fn) => { const t = h('button', { class: 'toggle' + (on ? ' on' : ''), role: 'switch' }, h('span')); t.onclick = (e) => { e.stopPropagation(); t.classList.toggle('on'); fn(t.classList.contains('on')); upd(); }; return t; };

    /* --- colonne gauche : destinations --- */
    const seqIc = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 6h10M4 12h16M4 18h12M17 4v4M9 10v4M13 16v4"/></svg>';
    const dest = (key, icon, label, note) => h('div', { class: 'ex-dest' + (exState.dest[key] ? ' on' : '') }, h('i', { html: icon }), h('span', null, label, note ? h('small', { class: 'muted' }, ' ' + note) : null), h('span', { class: 'spacer' }), toggle(exState.dest[key], (v) => { exState.dest[key] = v; }));
    const left = h('aside', { class: 'ex-left' },
      h('div', { class: 'ex-src' }, h('b', null, 'Source :'), h('i', { html: seqIc }), S.name),
      h('div', { class: 'ex-left-head' }, h('b', null, 'Destinations'), h('span', { class: 'muted' }, '•••')),
      dest('media', I.export, 'Fichier média'),
      h('div', { class: 'ex-group' }, '⌄  AUTRES FICHIERS'),
      dest('png', I.camera, 'Image fixe (PNG)', 'à la tête de lecture'),
      s.captions && s.captions.length ? dest('srt', I.type, 'Sous-titres (SRT)') : null,
      dest('project', I.save, 'Fichier de projet'),
      h('div', { class: 'ex-group' }, '⌄  PUBLIER'),
      h('p', { class: 'muted small ex-note' }, 'La publication directe (YouTube, TikTok, Vimeo…) nécessite une connexion à vos comptes : exportez le fichier, puis mettez-le en ligne depuis ces sites.'));

    /* --- colonne centrale : réglages --- */
    const nameInp = h('input', { class: 'inp ex-name', value: st.name + '.' + ext() });
    nameInp.addEventListener('keydown', (e) => e.stopPropagation());
    nameInp.addEventListener('input', () => { st.name = nameInp.value.replace(/\.(mp4|webm)$/i, ''); save(); });
    nameInp.addEventListener('focus', () => nameInp.setSelectionRange(0, st.name.length));
    const row = (label, ctrl, extra) => h('div', { class: 'ex-field' }, h('span', null, label), ctrl, extra || null);
    const sec = (key, title, on, setOn, ...kids) => {
      const isOpen = exState.open[key];
      const head = h('div', { class: 'ex-sec' + (isOpen ? ' open' : '') }, h('i', { html: I.chevron }), h('span', null, title), h('span', { class: 'spacer' }), setOn ? toggle(on, setOn) : null);
      const body = h('div', { class: 'ex-sec-body' + (isOpen ? '' : ' hidden') }, ...kids);
      head.onclick = () => { exState.open[key] = !exState.open[key]; head.classList.toggle('open'); body.classList.toggle('hidden'); };
      return h('div', { class: 'ex-secwrap' }, head, body);
    };
    const vbrOut = h('span', { class: 'ex-blue' });
    const vbrIn = h('input', { type: 'range', min: 1, max: 60, step: 0.5, value: vbr(), class: 'zoom-range' });
    vbrIn.oninput = () => { st.vbr = +vbrIn.value; upd(); };
    const sizeTxt = h('span', { class: 'ex-static' });
    const center = h('section', { class: 'ex-center' },
      h('div', { class: 'ex-center-head' }, h('b', null, 'Réglages :'), h('i', { html: I.export }), 'Fichier média'),
      row('Nom de fichier', nameInp),
      row('Emplacement', h('span', { class: 'ex-blue' }, 'Téléchargements du navigateur')),
      row('Préconfiguration', NC.select(Object.fromEntries(Object.entries(PRESETS).map(([k, p]) => [k, p.label])), st.preset, (v) => { st.preset = v; st.vbr = null; vbrIn.value = vbr(); upd(); }), h('span', { class: 'muted' }, '•••')),
      row('Format', NC.select(Object.assign(mp4 ? { mp4: 'H.264' } : {}, { webm: 'VP9 (WebM)' }), st.format, (v) => { st.format = v; upd(); })),
      sec('video', 'VIDÉO', st.video, (v) => (st.video = v),
        row('Taille de l’image', sizeTxt),
        row('Fréquence d’images', h('span', { class: 'ex-static' }, String(S.fps).replace('.', ',') + ' i/s')),
        row('Ordre des trames', h('span', { class: 'ex-static' }, 'Progressif')),
        row('Débit cible', h('span', { class: 'ex-inline' }, vbrIn, vbrOut))),
      sec('audio', 'AUDIO', st.audio, (v) => (st.audio = v),
        row('Taux d’échantillonnage', h('span', { class: 'ex-static' }, '48000 Hz')),
        row('Canaux', h('span', { class: 'ex-static' }, 'Stéréo')),
        row('Débit audio', NC.select({ 128: '128 kbit/s', 192: '192 kbit/s', 320: '320 kbit/s' }, String(st.abr), (v) => { st.abr = +v; upd(); }))),
      sec('fx', 'EFFETS', st.fx, (v) => (st.fx = v), h('p', { class: 'muted small' }, 'Désactivé, la vidéo est exportée sans les effets appliqués aux clips (Lumetri, flous, incrustation…).')),
      sec('cap', 'LÉGENDES', st.captions, (v) => (st.captions = v), h('p', { class: 'muted small' }, s.captions && s.captions.length ? 'Les sous-titres sont incrustés dans l’image.' : 'Aucun sous-titre dans la séquence.')),
      sec('gen', 'GÉNÉRALITÉS', null, null, row('Ouvrir à la fin', NC.checkbox('Afficher la vidéo exportée', st.openAfter, (v) => { st.openAfter = v; save(); }))));

    /* --- colonne droite : prévisualisation --- */
    const prev = h('canvas', { class: 'ex-prev' });
    const drawPrev = () => { const c = NC.engine.canvas; prev.width = c.width; prev.height = c.height; prev.getContext('2d').drawImage(c, 0, 0); updHead(); };
    curPrev = drawPrev;
    const tcL = h('span', { class: 'tc tc-main' }), tcR = h('span', { class: 'tc tc-dur' });
    const ruler = h('div', { class: 'ex-ruler' }, h('div', { class: 'ex-rhead' }));
    const updHead = () => { const [a, b] = rng(); const t = NC.ui.playhead; tcL.textContent = NC.tc(t); tcR.textContent = NC.tc(b - a); ruler.firstChild.style.left = NC.clamp((t - a) / (b - a || 1), 0, 1) * 100 + '%'; };
    ruler.addEventListener('pointerdown', (e) => {
      ruler.setPointerCapture(e.pointerId);
      const go = (ev) => { const r = ruler.getBoundingClientRect(); const [a, b] = rng(); NC.engine.pause(); NC.engine.seek(NC.snapToFrame(a + NC.clamp((ev.clientX - r.left) / r.width, 0, 1) * (b - a))); };
      go(e);
      const up = () => { ruler.removeEventListener('pointermove', go); ruler.removeEventListener('pointerup', up); };
      ruler.addEventListener('pointermove', go); ruler.addEventListener('pointerup', up);
    });
    const tb = (icon, title, fn) => h('button', { class: 'tbtn', html: icon, title, onclick: fn });
    const playB = tb(I.play, 'Lecture', () => { const [a, b] = rng(); if (NC.engine.playing) NC.engine.pause(); else { if (NC.ui.playhead < a || NC.ui.playhead >= b - 0.05) NC.engine.seek(a); NC.engine.play(1); } });
    NC.on('playstate', (p) => { if (playB.isConnected) playB.innerHTML = p ? I.pause : I.play; });
    const srcSum = h('div', { class: 'ex-sumcol' }), outSum = h('div', { class: 'ex-sumcol' });
    const right = h('aside', { class: 'ex-right' },
      h('b', { class: 'ex-prevtitle' }, 'Prévisualisation'),
      h('div', { class: 'ex-prev-wrap' }, prev),
      h('div', { class: 'mon-row' }, tcL, h('span', { class: 'spacer' }), tcR),
      ruler,
      h('div', { class: 'ex-transport' },
        h('span', { class: 'muted' }, 'Étendue'),
        NC.select(Object.assign({ all: 'Source entière' }, hasIO ? { io: 'Entrée/Sortie de la séquence' } : {}), st.range, (v) => { st.range = v; NC.engine.seek(rng()[0]); upd(); }),
        h('span', { class: 'spacer' }),
        tb(I.markIn, 'Définir l’entrée ici', () => { NC.markSeqIn(); st.range = 'io'; NC.setMode('export'); }),
        tb(I.stepB, 'Image précédente', () => NC.stepFrames(-1)), playB, tb(I.stepF, 'Image suivante', () => NC.stepFrames(1)),
        tb(I.markOut, 'Définir la sortie ici', () => { NC.markSeqOut(); st.range = 'io'; NC.setMode('export'); })),
      h('div', { class: 'ex-sum' }, srcSum, outSum));
    function upd() {
      save();
      const [a, b] = rng(), sc = scaleOf();
      const w = Math.round(S.width * sc) & ~1, hh = Math.round(S.height * sc) & ~1;
      vbrOut.textContent = String(vbr()).replace('.', ',') + ' Mbit/s';
      sizeTxt.textContent = w + ' x ' + hh + ' (1,0)';
      nameInp.value = st.name + '.' + ext();
      const dur = NC.tc(b - a);
      srcSum.innerHTML = ''; outSum.innerHTML = '';
      srcSum.append(h('div', { class: 'ex-sumhead' }, h('b', null, 'Source :'), ' ', S.name),
        h('div', null, h('span', { class: 'muted' }, 'Vidéo : '), S.width + 'x' + S.height + ' (1,0) | ' + String(S.fps).replace('.', ',') + ' i/s | Progressif | ' + dur),
        h('div', null, h('span', { class: 'muted' }, 'Audio : '), '48000 Hz | Stéréo'));
      const mb = (((st.video ? vbr() : 0) + (st.audio ? st.abr / 1000 : 0)) * (b - a)) / 8;
      outSum.append(h('div', { class: 'ex-sumhead' }, h('b', null, 'Sortie')),
        h('div', null, h('span', { class: 'muted' }, 'Vidéo : '), st.video ? (st.format === 'mp4' ? 'H.264' : 'VP9') + ' | ' + w + 'x' + hh + ' (1,0) | ' + String(S.fps).replace('.', ',') + ' i/s | Progressif | ' + dur + ' | VBR, cible ' + String(vbr()).replace('.', ',') + ' Mbit/s' : 'Désactivée'),
        h('div', null, h('span', { class: 'muted' }, 'Audio : '), st.audio ? (st.format === 'mp4' && st.video ? 'AAC' : 'Opus') + ' | ' + st.abr + ' kbit/s | 48 kHz | Stéréo' : 'Désactivé'),
        h('div', null, h('span', { class: 'muted' }, 'Taille estimée du fichier : '), mb < 1 ? '< 1 Mo' : Math.round(mb) + ' Mo'));
    }
    const go = () => {
      const [a, b] = rng();
      const d = exState.dest;
      if (!d.media && !d.png && !d.srt && !d.project) return NC.toast('Activez au moins une destination');
      if (d.media && !st.video && !st.audio) return NC.toast('Activez la vidéo ou l’audio');
      if (d.png) NC.exportFrame();
      if (d.srt && NC.exportSubtitles) NC.exportSubtitles();
      if (d.project) NC.downloadProject();
      NC.setMode('edit');
      if (d.media) NC.runExport({ name: st.name || 'export', format: st.format, scale: scaleOf(), vbr: vbr(), abr: st.abr, start: a, end: b, audio: st.audio, video: st.video, fx: st.fx, captions: st.captions, openAfter: st.openAfter, fps: S.fps });
    };
    const foot = h('footer', { class: 'mp-foot' }, h('span', { class: 'muted' }, 'Webcut • le rendu se fait sur votre ordinateur, rien n’est envoyé sur Internet'), h('span', { class: 'spacer' }),
      h('button', { class: 'pill', onclick: () => NC.setMode('edit') }, 'Annuler'),
      h('button', { class: 'pill primary', onclick: go }, 'Exporter'));
    pg.append(h('div', { class: 'ex-body' }, left, center, right), foot);
    upd();
    NC.engine.seek(rng()[0]);
    setTimeout(drawPrev, 200);
  }

  // Ctrl+M et Fichier > Exporter ouvrent la page Exporter ; l'icône d'en-tête garde l'exportation rapide
  NC.quickExport = NC.exportDialog;
  NC.exportDialog = () => NC.setMode('export');
})();
