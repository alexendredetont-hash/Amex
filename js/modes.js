/* Webcraft — modes plein écran Importer et Exporter (comme l'en-tête des logiciels de montage pro) */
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
    social: { label: 'Réseaux sociaux – débit moyen', scale: 'h1080', vbr: 8 },
    low: { label: 'Débit faible (aperçu rapide)', scale: 0.5, vbr: 3 },
  };
  function buildExport(pg) {
    pg.className = 'mode-page export-page';
    const S = NC.project.settings, s = NC.project.seq;
    const mp4 = !!NC.engine.pickMime('mp4');
    const st = { name: NC.safeName(NC.project.name !== 'Sans titre' ? NC.project.name : S.name), preset: 'match', format: mp4 ? 'mp4' : 'webm', audio: true, range: s.inPoint != null || s.outPoint != null ? 'io' : 'all', kind: 'media' };
    const scaleOf = () => { const p = PRESETS[st.preset]; if (typeof p.scale === 'number') return p.scale; const tgt = p.scale === 'h1080' ? 1080 : 2160; return Math.min(1, tgt / Math.min(S.width, S.height)); };
    const rng = () => (st.range === 'io' ? [s.inPoint || 0, s.outPoint != null ? s.outPoint : NC.seqDuration()] : [0, NC.seqDuration()]);
    const info = h('div', { class: 'ex-sum' });
    const upd = () => {
      const [a, b] = rng(), sc = scaleOf();
      const w = Math.round(S.width * sc) & ~1, hh = Math.round(S.height * sc) & ~1;
      const mb = ((PRESETS[st.preset].vbr + (st.audio ? 0.19 : 0)) * (b - a)) / 8;
      info.innerHTML = '';
      info.append(
        h('div', null, h('span', { class: 'muted' }, 'Source'), h('span', null, S.name + ', ' + S.width + '×' + S.height + ', ' + S.fps + ' i/s')),
        h('div', null, h('span', { class: 'muted' }, 'Sortie'), h('span', null, st.format.toUpperCase() + ', ' + w + '×' + hh + ', ' + PRESETS[st.preset].vbr + ' Mbit/s' + (st.audio ? ', audio' : ''))),
        h('div', null, h('span', { class: 'muted' }, 'Durée'), h('span', { class: 'tc' }, NC.tc(b - a))),
        h('div', null, h('span', { class: 'muted' }, 'Taille estimée du fichier'), h('span', null, mb < 1 ? '< 1 Mo' : Math.round(mb) + ' Mo')));
    };
    const field = (label, ctrl) => h('label', { class: 'ex-field' }, h('span', null, label), ctrl);
    const nameInp = h('input', { class: 'inp wide', value: st.name, oninput: () => (st.name = nameInp.value) });
    nameInp.addEventListener('keydown', (e) => e.stopPropagation());
    const sec = (title, ...rows) => {
      const body = h('div', { class: 'ex-sec-body' }, ...rows);
      const head = h('div', { class: 'ex-sec open' }, h('i', { html: I.chevron }), title);
      head.onclick = () => { head.classList.toggle('open'); body.classList.toggle('hidden'); };
      return h('div', null, head, body);
    };
    const left = h('aside', { class: 'ex-left' },
      h('div', { class: 'ex-left-title' }, 'PARAMÈTRES'),
      h('div', { class: 'ex-dest on' }, h('i', { html: I.film }), h('span', null, 'Média'), h('span', { class: 'ex-on' }, '●')),
      h('div', { class: 'ex-dest', onclick: () => NC.exportFrame() }, h('i', { html: I.camera }), h('span', null, 'Image fixe (PNG)')),
      h('div', { class: 'ex-dest', onclick: () => NC.downloadProject() }, h('i', { html: I.save }), h('span', null, 'Fichier de projet')));
    const center = h('section', { class: 'ex-center' },
      h('h2', null, 'Média'),
      field('Nom du fichier', nameInp),
      field('Emplacement', h('span', { class: 'ex-static' }, 'Téléchargements du navigateur')),
      field('Préconfiguration', NC.select(Object.fromEntries(Object.entries(PRESETS).map(([k, p]) => [k, p.label])), st.preset, (v) => { st.preset = v; upd(); })),
      field('Format', NC.select(Object.assign(mp4 ? { mp4: 'H.264 (MP4)' } : {}, { webm: 'WebM (VP9)' }), st.format, (v) => { st.format = v; upd(); })),
      sec('Vidéo',
        field('Taille de l’image', h('span', { class: 'ex-static' }, 'Selon la préconfiguration')),
        field('Fréquence d’images', h('span', { class: 'ex-static' }, S.fps + ' i/s (séquence)'))),
      sec('Audio',
        field('Exporter l’audio', NC.checkbox('', st.audio, (v) => { st.audio = v; upd(); })),
        field('Débit', h('span', { class: 'ex-static' }, '192 kbit/s'))),
      h('p', { class: 'muted small' }, 'Le rendu se fait en temps réel dans votre navigateur. Gardez l’onglet visible pendant l’exportation.'));
    const prev = h('canvas', { class: 'ex-prev' });
    const scrub = h('input', { type: 'range', min: 0, max: 1000, value: 0, class: 'zoom-range wide' });
    const prevTc = h('span', { class: 'tc tc-main' }, NC.tc(0));
    const drawPrev = () => {
      const c = NC.engine.canvas;
      prev.width = c.width; prev.height = c.height;
      prev.getContext('2d').drawImage(c, 0, 0);
    };
    scrub.oninput = () => { const [a, b] = rng(); const t = a + ((b - a) * scrub.value) / 1000; prevTc.textContent = NC.tc(t); NC.engine.seek(t); };
    curPrev = drawPrev;
    const right = h('aside', { class: 'ex-right' },
      h('div', { class: 'ex-left-title' }, 'APERÇU'),
      h('div', { class: 'ex-prev-wrap' }, prev),
      h('div', { class: 'mon-row' }, prevTc, h('span', { class: 'spacer' })),
      scrub,
      field('Plage', NC.select(Object.assign({ all: 'Séquence entière' }, s.inPoint != null || s.outPoint != null ? { io: 'Entrée/Sortie de la séquence' } : {}), st.range, (v) => { st.range = v; upd(); })),
      info);
    const foot = h('footer', { class: 'mp-foot' }, h('span', { class: 'muted' }, 'Webcraft • rendu local, rien n’est envoyé sur Internet'), h('span', { class: 'spacer' }),
      h('button', { class: 'pill', onclick: () => NC.setMode('edit') }, 'Annuler'),
      h('button', { class: 'pill primary', onclick: () => {
        const [a, b] = rng();
        NC.setMode('edit');
        NC.runExport({ name: st.name || 'export', format: st.format, scale: scaleOf(), vbr: PRESETS[st.preset].vbr, start: a, end: b, audio: st.audio, fps: S.fps });
      } }, 'Exporter'));
    pg.append(h('div', { class: 'ex-body' }, left, center, right), foot);
    upd();
    NC.engine.seek(rng()[0]);
    setTimeout(drawPrev, 200);
  }

  // Ctrl+M et Fichier > Exporter ouvrent la page Exporter ; l'icône d'en-tête garde l'exportation rapide
  NC.quickExport = NC.exportDialog;
  NC.exportDialog = () => NC.setMode('export');
})();
