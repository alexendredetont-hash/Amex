/* Webcut — démarrage : menus, espaces de travail, accueil, démo */
(function () {
  'use strict';
  const NC = window.NC;
  const h = NC.h, I = NC.I;
  const K = (id) => id; // les menus affichent le raccourci courant de l'action

  function menus() {
    const run = (id) => () => NC.shortcuts.run(id);
    const sel = () => NC.selectedClips();
    NC.menubar([
      { label: 'Fichier', items: () => [
        { label: 'Nouveau projet', action: () => NC.confirm('Nouveau projet', 'Le projet actuel et ses médias stockés dans ce navigateur seront effacés. Enregistrez une copie d’abord si besoin.', () => NC.newProjectReset()) },
        { label: 'Ouvrir un projet (.webcut.json)…', action: () => NC.pickFiles('.json,.webcut,.webcraft,.kinora', false, (f) => f[0] && NC.openProjectFile(f[0])) },
        '-',
        { label: 'Enregistrer', key: K('save'), action: run('save') },
        { label: 'Enregistrer une copie…', key: K('saveAs'), action: run('saveAs') },
        { label: 'Renommer le projet…', action: renameProject },
        '-',
        { label: 'Importer…', key: K('import'), action: run('import') },
        { label: 'Nouveau', sub: [
          { label: 'Séquence…', action: () => NC.sequenceSettings(true) },
          { label: 'Titre', key: K('newTitle'), action: () => NC.newTitleAtPlayhead() },
          { label: 'Cache couleur…', action: () => NC.colorMatteDialog() },
          { label: 'Calque d’effets', action: () => NC.newAdjustmentLayer() },
          { label: 'Mire de couleurs', action: () => NC.newBars() },
        ] },
        '-',
        { label: 'Exporter', sub: [
          { label: 'Média…', key: K('export'), action: run('export') },
          { label: 'Image (PNG)', key: K('exportFrame'), action: run('exportFrame') },
        ] },
        '-',
        { label: 'Charger le projet de démonstration', action: () => NC.loadDemo() },
      ] },
      { label: 'Édition', items: () => [
        { label: 'Annuler' + (NC.history.index > 0 ? ' : ' + NC.history.stack[NC.history.index].label : ''), key: K('undo'), disabled: NC.history.index <= 0, action: run('undo') },
        { label: 'Rétablir', key: K('redo'), disabled: NC.history.index >= NC.history.stack.length - 1, action: run('redo') },
        '-',
        { label: 'Couper', key: K('cut'), disabled: !sel().length, action: run('cut') },
        { label: 'Copier', key: K('copy'), disabled: !sel().length, action: run('copy') },
        { label: 'Coller', key: K('paste'), disabled: !NC.ui.clipboard, action: run('paste') },
        { label: 'Coller en insertion', key: K('pasteInsert'), disabled: !NC.ui.clipboard, action: run('pasteInsert') },
        { label: 'Coller les attributs', key: K('pasteAttr'), disabled: !NC.ui.clipboard, action: run('pasteAttr') },
        { label: 'Dupliquer', key: K('duplicate'), disabled: !sel().length, action: run('duplicate') },
        '-',
        { label: 'Effacer', key: K('clear'), action: run('clear') },
        { label: 'Supprimer en propageant', key: K('rippleDelete'), action: run('rippleDelete') },
        '-',
        { label: 'Tout sélectionner', key: K('selectAll'), action: run('selectAll') },
        { label: 'Tout désélectionner', key: K('deselect'), action: run('deselect') },
        '-',
        { label: 'Raccourcis clavier…', key: K('shortcuts'), action: run('shortcuts') },
      ] },
      { label: 'Élément', items: () => [
        { label: 'Activer', checked: sel()[0] && sel()[0].enabled, key: K('enable'), disabled: !sel().length, action: run('enable') },
        { label: 'Lier / Dissocier', key: K('link'), disabled: !sel().length, action: run('link') },
        '-',
        { label: 'Vitesse/Durée…', key: K('speed'), disabled: !sel().length, action: run('speed') },
        { label: 'Gain audio…', key: K('gain'), action: run('gain') },
        { label: 'Ajouter une image fixe', key: K('frameHold'), action: run('frameHold') },
        { label: 'Insérer un segment d’image fixe', action: () => { const c = sel().find((x) => x.type === 'video'); c ? NC.ops.frameHold(c, true) : NC.toast('Sélectionnez un clip vidéo'); } },
        { label: 'Remplir l’image', disabled: !sel().length, action: () => NC.fillFrame(sel()) },
        '-',
        { label: 'Ajouter un effet', sub: () => {
          const cats = {};
          Object.entries(NC.EFFECTS).forEach(([k, d]) => (cats[(d.media === 'video' ? 'Vidéo › ' : 'Audio › ') + d.cat] = cats[(d.media === 'video' ? 'Vidéo › ' : 'Audio › ') + d.cat] || []).push({ label: d.name, action: () => NC.ops.addEffect(sel(), k) }));
          return Object.entries(cats).map(([k, items]) => ({ label: k, sub: items }));
        } },
        { label: 'Supprimer les effets', disabled: !sel().length, action: () => NC.edit('Supprimer les effets', () => sel().forEach((c) => (c.effects = []))) },
        '-',
        { label: 'Faire correspondre l’image', key: K('matchFrame'), action: run('matchFrame') },
        { label: 'Afficher dans le projet', disabled: !(sel()[0] && sel()[0].mediaId), action: () => NC.revealMedia(sel()[0].mediaId) },
      ] },
      { label: 'Séquence', items: () => [
        { label: 'Paramètres de séquence…', action: () => NC.sequenceSettings() },
        '-',
        { label: 'Ajouter un montage', key: K('addEdit'), action: run('addEdit') },
        { label: 'Ajouter un montage à toutes les pistes', key: K('addEditAll'), action: run('addEditAll') },
        { label: 'Raccourcir le montage précédent', key: K('rippleTrimPrev'), action: run('rippleTrimPrev') },
        { label: 'Raccourcir le montage suivant', key: K('rippleTrimNext'), action: run('rippleTrimNext') },
        '-',
        { label: 'Appliquer la transition vidéo', key: K('transV'), action: run('transV') },
        { label: 'Appliquer la transition audio', key: K('transA'), action: run('transA') },
        { label: 'Appliquer les transitions par défaut', key: K('transAV'), action: run('transAV') },
        '-',
        { label: 'Élever', key: K('lift'), action: run('lift') },
        { label: 'Extraire', key: K('extract'), action: run('extract') },
        '-',
        { label: 'Magnétisme', checked: NC.ui.snapping, key: K('snap'), action: run('snap') },
        { label: 'Zoom avant', key: K('zoomIn'), action: run('zoomIn') },
        { label: 'Zoom arrière', key: K('zoomOut'), action: run('zoomOut') },
        { label: 'Ajuster à la fenêtre', key: K('zoomFit'), action: run('zoomFit') },
        '-',
        { label: 'Ajouter des pistes…', action: addTracksDialog },
        { label: 'Recadrage automatique de la séquence', action: () => NC.fillFrame(NC.project.seq.clips.filter((c) => c.type === 'video' && !c.gen && NC.media(c.mediaId) && NC.media(c.mediaId).width)) },
        { label: 'Détection de montage de scène (clip sélectionné)…', action: () => { const c = NC.selectedClips().find((x) => x.type === 'video' && NC.media(x.mediaId) && NC.media(x.mediaId).type === 'video'); c ? NC.detectScenes(c) : NC.toast('Sélectionnez un clip vidéo'); } },
        { label: 'Lecture en boucle', checked: NC.engine.loopPlayback, key: K('loop'), action: run('loop') },
      ] },
      { label: 'Marques', items: () => [
        { label: 'Marquer l’entrée', key: K('markIn'), action: run('markIn') },
        { label: 'Marquer la sortie', key: K('markOut'), action: run('markOut') },
        { label: 'Marquer le clip', key: K('markClip'), action: run('markClip') },
        '-',
        { label: 'Aller à l’entrée', key: K('gotoIn'), action: run('gotoIn') },
        { label: 'Aller à la sortie', key: K('gotoOut'), action: run('gotoOut') },
        '-',
        { label: 'Effacer l’entrée', key: K('clearIn'), action: run('clearIn') },
        { label: 'Effacer la sortie', key: K('clearOut'), action: run('clearOut') },
        { label: 'Effacer entrée et sortie', key: K('clearIO'), action: run('clearIO') },
        '-',
        { label: 'Ajouter un marqueur', key: K('marker'), action: run('marker') },
        { label: 'Marqueur suivant', key: K('nextMarker'), action: run('nextMarker') },
        { label: 'Marqueur précédent', key: K('prevMarker'), action: run('prevMarker') },
        { label: 'Effacer tous les marqueurs', action: () => NC.edit('Effacer les marqueurs', () => (NC.project.seq.markers = [])) },
      ] },
      { label: 'Graphiques et titres', items: () => [
        { label: 'Nouveau calque', sub: [
          { label: 'Texte', key: K('newTitle'), action: () => NC.newTitleAtPlayhead() },
          { label: 'Tiers inférieur', action: () => NC.newTitleAtPlayhead('Prénom Nom\nFonction', (c) => { const S = NC.project.settings; Object.assign(c.text, { size: 54, weight: 700, align: 'left', bg: true, bgColor: '#101418', bgOpacity: 75, shadow: false }); c.motion.posX.value = S.width * 0.3; c.motion.posY.value = S.height * 0.82; }) },
          { label: 'Sous-titre', action: () => NC.newTitleAtPlayhead('Texte du sous-titre', (c) => { Object.assign(c.text, { size: 48, weight: 600, bg: true, bgColor: '#000000', bgOpacity: 55, shadow: false }); c.motion.posY.value = NC.project.settings.height * 0.88; }) },
        ] },
        { label: 'Calque d’effets', action: () => NC.newAdjustmentLayer() },
        { label: 'Cache couleur…', action: () => NC.colorMatteDialog() },
        '-',
        { label: 'Graphiques essentiels', action: () => NC.showPanel('essential') },
        { label: 'Outil Texte', key: 't', action: () => NC.setTool('type') },
      ] },
      { label: 'Affichage', items: () => [
        { label: 'Résolution de lecture', sub: [[1, 'Intégrale'], [0.5, '1/2'], [0.25, '1/4'], [0.125, '1/8']].map(([v, l]) => ({ label: l, checked: NC.ui.resolution === v, action: () => { NC.ui.resolution = v; NC.engine.resize(); } })) },
        { label: 'Marges de sécurité', checked: NC.program.safe, action: () => { NC.program.safe = !NC.program.safe; NC.drawProgramOverlay(); } },
        { label: 'Afficher les images clés sur les clips', checked: NC.ui.showKeyframes, action: () => { NC.ui.showKeyframes = !NC.ui.showKeyframes; NC.renderTimeline(); } },
        '-',
        { label: 'Zoom avant', key: K('zoomIn'), action: run('zoomIn') },
        { label: 'Zoom arrière', key: K('zoomOut'), action: run('zoomOut') },
        { label: 'Ajuster la séquence', key: K('zoomFit'), action: run('zoomFit') },
        '-',
        { label: 'Agrandir le cadre actif', key: K('maximize'), action: run('maximize') },
      ] },
      { label: 'Fenêtre', items: () => [
        { label: 'Espaces de travail', sub: [
          ...Object.entries(NC.WORKSPACES).map(([k, w]) => ({ label: w.label, checked: NC.ui.workspace === k, action: () => { NC.setMode('edit'); NC.applyWorkspace(k); } })),
          '-',
          { label: 'Rétablir la disposition enregistrée', action: () => NC.applyWorkspace(NC.ui.workspace) },
        ] },
        '-',
        { label: 'Agrandir le groupe', key: K('maximize'), action: run('maximize') },
        '-',
        ...[['lumetri', 'Couleur Lumetri', 'p_lumetri'], ['effects', 'Effets', 'p_effects'], ['history', 'Historique'], ['info', 'Infos'], ['markers', 'Marques'],
          ['mixer', 'Mixage des pistes audio', 'p_mixer'], ['scopes', 'Moniteur Lumetri'], ['program', 'Moniteur du programme', 'p_program'], ['source', 'Moniteur source', 'p_source'],
          ['timeline', 'Montage', 'p_timeline'], ['effectControls', 'Options d’effet', 'p_ecp'], ['project', 'Projet', 'p_project'], ['essential', 'Propriétés', 'p_essential']]
          .map(([id, label, key]) => ({ label, checked: NC.isPanelVisible(id), key: key ? K(key) : null, action: () => { NC.setMode('edit'); NC.showPanel(id); } })),
      ] },
      { label: 'Aide', items: () => [
        { label: 'Guide de démarrage', action: () => welcome(true) },
        { label: 'Raccourcis clavier…', key: K('shortcuts'), action: run('shortcuts') },
        { label: 'À propos de Webcut', action: about },
      ] },
    ]);
  }

  function renameProject() {
    NC.prompt('Renommer le projet', 'Nom du projet', NC.project.name, (v) => { if (v) NC.edit('Renommer le projet', () => (NC.project.name = v)); });
  }
  function addTracksDialog() {
    const v = h('input', { class: 'inp num', type: 'number', value: 1, min: 0, max: 20 });
    const a = h('input', { class: 'inp num', type: 'number', value: 0, min: 0, max: 20 });
    NC.modal({ title: 'Ajouter des pistes', body: h('div', { class: 'form' }, h('div', { class: 'field' }, h('span', null, 'Pistes vidéo'), v), h('div', { class: 'field' }, h('span', null, 'Pistes audio'), a)),
      buttons: [{ label: 'Annuler' }, { label: 'OK', primary: true, action: () => NC.edit('Ajouter des pistes', () => {
        for (let i = 0; i < (+v.value || 0); i++) NC.project.seq.tracks.video.push(NC.defaultTrack('video', NC.project.seq.tracks.video.length));
        for (let i = 0; i < (+a.value || 0); i++) NC.project.seq.tracks.audio.push(NC.defaultTrack('audio', NC.project.seq.tracks.audio.length));
      }) }] });
  }
  function about() {
    NC.modal({ title: 'À propos de Webcut', body: h('div', { class: 'about' },
      h('div', { class: 'about-logo' }, h('span', { class: 'logo big' }, 'Wc'), h('div', null, h('h2', null, 'Webcut'), h('p', { class: 'muted' }, 'Studio de montage vidéo dans le navigateur'))),
      h('p', null, 'Webcut fonctionne entièrement dans votre navigateur : vos médias ne quittent jamais votre ordinateur. Le projet est enregistré automatiquement dans le stockage local du navigateur.'),
      h('p', { class: 'muted' }, 'Interface inspirée des conventions des logiciels de montage non linéaire professionnels (panneaux Source/Programme, outils, J/K/L, montage à 3 points), avec son propre design.')) });
  }

  /* ---------- Accueil ---------- */
  async function welcome(force) {
    const has = await NC.hasAutosave();
    const tips = [
      ['Importer', 'Glissez vos vidéos, sons et images dans la fenêtre, ou Ctrl+I.'],
      ['Monter', 'Double-cliquez un média pour l’ouvrir dans la Source, marquez I / O, puis , (insérer) ou . (écraser). Ou glissez-le dans la séquence.'],
      ['Couper', 'C pour le cutter, Ctrl+K pour couper à la tête de lecture, Q / W pour raccourcir en propageant.'],
      ['Lire', 'Espace pour lire, J / K / L pour la navette, ← → image par image, ↑ ↓ de coupe en coupe.'],
      ['Embellir', 'Effets et transitions dans le panneau Effets, étalonnage dans l’espace Couleur, titres avec l’outil T.'],
      ['Exporter', 'Ctrl+M pour exporter en MP4 ou WebM, directement depuis le navigateur.'],
    ];
    let chosen = false;
    const pick = (fn) => () => { chosen = true; fn(); };
    const box = NC.modal({
      title: 'Bienvenue dans Webcut',
      onClose: () => { if (!chosen && has && !force) { chosen = true; NC.restoreAutosave(); } },
      wide: true,
      cls: 'welcome',
      body: h('div', { class: 'welcome-body' },
        h('div', { class: 'wl-hero' }, h('span', { class: 'logo big' }, 'Wc'), h('div', null, h('h2', null, 'Studio de montage vidéo, sans installation'), h('p', { class: 'muted' }, 'Multipiste, images clés, effets, étalonnage, titres, transitions, mixage audio et export — directement dans votre navigateur.'))),
        h('div', { class: 'wl-actions' },
          has && !force ? h('button', { class: 'wl-card primary', onclick: pick(async () => { box.close(); NC.setStatus('Restauration du projet…'); await NC.restoreAutosave(); NC.setStatus(''); }) }, h('b', null, 'Reprendre le dernier projet'), h('span', null, 'Restauré depuis ce navigateur')) : null,
          h('button', { class: 'wl-card', onclick: pick(() => { box.close(); if (has && !force) NC.newProjectReset(); NC.importDialog(); }) }, h('b', null, 'Nouveau projet'), h('span', null, 'Importer des médias')),
          h('button', { class: 'wl-card', onclick: pick(() => { box.close(); NC.loadDemo(); }) }, h('b', null, 'Projet de démonstration'), h('span', null, 'Titres, caches, transitions, animations')),
          h('button', { class: 'wl-card', onclick: pick(() => { box.close(); NC.pickFiles('.json,.webcut,.webcraft,.kinora', false, (f) => f[0] && NC.openProjectFile(f[0])); }) }, h('b', null, 'Ouvrir un projet'), h('span', null, 'Fichier .webcut.json'))),
        h('div', { class: 'wl-tips' }, ...tips.map(([a, b]) => h('div', { class: 'wl-tip' }, h('b', null, a), h('span', null, b))))),
      buttons: [{ label: 'Fermer', primary: true }],
    });
  }

  /* ---------- Démo ---------- */
  NC.loadDemo = async function () {
    const go = async () => {
      if (NC.project.media.length || NC.project.seq.clips.length) await NC.newProjectReset();
      const P = NC.project;
      P.name = 'Démo Webcut';
      const S = P.settings;
      const mk = (name, color) => { const m = { id: NC.uid('m'), name, type: 'color', color, duration: Infinity }; m.thumb = NC.solidThumb(color); P.media.push(m); return m; };
      const c1 = mk('Fond nuit', '#1b1f4b'), c2 = mk('Fond corail', '#d9534f'), c3 = mk('Fond sarcelle', '#13807a');
      const adj = { id: NC.uid('m'), name: 'Calque d’effets', type: 'adjust', duration: Infinity };
      P.media.push(adj);
      const bars = { id: NC.uid('m'), name: 'Mire de couleurs', type: 'bars', duration: Infinity };
      P.media.push(bars);
      const seq = P.seq;
      const V = seq.tracks.video;
      const place = (m, start, dur, tr) => { const c = NC.makeClip({ type: 'video', mediaId: m.id, trackId: tr.id, start, in: 0, out: dur, name: m.name }); seq.clips.push(c); return c; };
      const a = place(c1, 0, 5, V[0]);
      const b = place(c2, 5, 5, V[0]);
      const c = place(c3, 10, 5, V[0]);
      place(bars, 15, 3, V[0]);
      NC.ops.applyTransition('dissolve', a, 'end', 1);
      NC.ops.applyTransition('pushL', b, 'end', 0.8);
      NC.ops.applyTransition('iris', c, 'end', 1);
      NC.ops.applyTransition('dipBlack', a, 'start', 1);
      const t1 = NC.ops.addTitle(0.5, V[1].id, 'Bienvenue dans Webcut');
      t1.out = 4;
      t1.motion.scale.keys = [{ t: 0, v: 80, ease: 'easeOut' }, { t: 1.2, v: 100, ease: 'linear' }];
      t1.opacity.opacity.keys = [{ t: 0, v: 0, ease: 'linear' }, { t: 0.8, v: 100, ease: 'linear' }, { t: 3.2, v: 100, ease: 'linear' }, { t: 3.5, v: 0, ease: 'linear' }];
      const t2 = NC.ops.addTitle(5.5, V[1].id, 'Montage multipiste\nimages clés • effets • titres');
      t2.out = 4; t2.text.size = 84; t2.text.bg = true; t2.text.bgColor = '#000000'; t2.text.bgOpacity = 45; t2.text.shadow = false;
      t2.motion.posX.keys = [{ t: 0, v: -S.width / 2, ease: 'easeOut' }, { t: 0.9, v: S.width / 2, ease: 'linear' }];
      const t3 = NC.ops.addTitle(10.5, V[1].id, 'Étalonnage Lumetri');
      t3.out = 4; t3.text.font = 'Georgia, serif'; t3.text.italic = true; t3.text.weight = 400;
      t3.motion.rotation.keys = [{ t: 0, v: -8, ease: 'ease' }, { t: 4, v: 8, ease: 'ease' }];
      const ad = place(adj, 10, 5, V[2]);
      const lf = NC.makeEffect('lumetri'); lf.params.look = 'teal'; lf.params.vignette.value = -1.2; ad.effects.push(lf);
      const lower = NC.ops.addTitle(15, V[1].id, 'Prénom Nom\nMonteur·se');
      lower.out = 3; Object.assign(lower.text, { size: 54, align: 'left', bg: true, bgColor: '#101418', bgOpacity: 80, shadow: false });
      lower.motion.posX.value = S.width * 0.28; lower.motion.posY.value = S.height * 0.82;
      seq.markers.push({ id: NC.uid('mk'), time: 5, name: 'Partie 2', color: '#e0a43a', comment: '' }, { id: NC.uid('mk'), time: 10, name: 'Couleur', color: '#3d8fd6', comment: '' });
      NC.resetHistory('Projet de démonstration');
      NC.emit('settings');
      NC.emit('projectLoaded');
      NC.emit('change');
      NC.autosave();
      NC.engine.seek(1);
      NC.toast('Démo chargée — appuyez sur Espace pour lire, importez vos propres médias pour aller plus loin', 4500);
    };
    if (NC.project.media.length || NC.project.seq.clips.length) NC.confirm('Projet de démonstration', 'Le projet actuel sera remplacé par la démo.', go);
    else go();
  };

  /* ---------- Glisser-déposer global ---------- */
  function initDrop() {
    const ov = document.getElementById('drop-overlay');
    let depth = 0;
    window.addEventListener('dragenter', (e) => { if (Array.from(e.dataTransfer.types).includes('Files')) { depth++; ov.classList.add('show'); } });
    window.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) ov.classList.remove('show'); });
    window.addEventListener('dragover', (e) => { if (Array.from(e.dataTransfer.types).includes('Files')) e.preventDefault(); });
    window.addEventListener('drop', (e) => {
      depth = 0;
      ov.classList.remove('show');
      if (e.defaultPrevented) return;
      if (e.dataTransfer.files && e.dataTransfer.files.length) { e.preventDefault(); NC.importFiles(e.dataTransfer.files); }
    });
    // le calque d'affichage ne doit pas bloquer le dépôt sur la timeline
    ov.addEventListener('dragover', (e) => e.preventDefault());
  }

  /* ---------- En-tête ---------- */
  function header() {
    const $ = (id) => document.getElementById(id);
    $('btn-home').innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l9 8h-3v9h-5v-6h-2v6H6v-9H3z"/></svg>';
    $('btn-undo').innerHTML = I.undo;
    $('btn-redo').innerHTML = I.redo;
    $('btn-export').innerHTML = I.export;
    $('btn-home').onclick = () => welcome(true);
    $('btn-undo').onclick = () => NC.undo();
    $('btn-redo').onclick = () => NC.redo();
    $('btn-export').onclick = () => NC.quickExport();
    $('btn-full').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>';
    $('btn-full').onclick = () => { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => NC.toast('Plein écran indisponible ici')); } catch (e) { NC.toast('Plein écran indisponible ici'); } };
    const pn = $('proj-name');
    pn.onclick = renameProject;
    // modes Importer / Modifier / Exporter
    const modes = $('modes');
    const mk = (id, label) => modes.appendChild(h('button', { class: 'mode', dataset: { mode: id }, onclick: () => NC.setMode(id) }, label));
    mk('import', 'Importer');
    mk('edit', 'Modifier');
    mk('export', 'Exporter');
    const wsBtn = $('btn-ws');
    wsBtn.onclick = () => {
      const r = wsBtn.getBoundingClientRect();
      NC.contextMenu(r.left - 140, r.bottom + 4, [
        ...Object.entries(NC.WORKSPACES).map(([k, w]) => ({ label: w.label, checked: NC.ui.workspace === k, action: () => { NC.setMode('edit'); NC.applyWorkspace(k); } })),
        '-',
        { label: 'Rétablir la disposition enregistrée', action: () => NC.applyWorkspace(NC.ui.workspace) },
      ]);
    };
    const updModes = () => {
      NC.$$('.mode', modes).forEach((b) => b.classList.toggle('active', b.dataset.mode === NC.mode));
      wsBtn.innerHTML = '<span>' + NC.WORKSPACES[NC.ui.workspace].label.toUpperCase() + '</span>' + I.grid;
    };
    NC.on('layout', updModes);
    NC.on('modeChange', updModes);
    let dirty = false;
    const upd = () => {
      pn.textContent = NC.project.name;
      $('proj-mod').textContent = dirty ? ' - Modifié' : '';
      document.title = NC.project.name + ' — Webcut';
      $('status-seq').textContent = NC.project.settings.width + '×' + NC.project.settings.height + ' • ' + NC.project.settings.fps + ' i/s • ' + NC.tc(NC.seqDuration());
      $('btn-undo').disabled = NC.history.index <= 0;
      $('btn-redo').disabled = NC.history.index >= NC.history.stack.length - 1;
    };
    NC.on('dirty', () => { dirty = true; upd(); });
    NC.on('projectLoaded', () => { dirty = false; upd(); });
    NC.on('change', upd);
    NC.on('history', upd);
    NC.on('settings', upd);
  }

  /* ---------- Démarrage ---------- */
  function boot() {
    header();
    NC.engine.init(NC.programCanvas);
    NC.initSplitters();
    menus();
    let ws = 'montage';
    try { ws = localStorage.getItem('kinora.ws') || 'montage'; } catch (e) {}
    NC.applyWorkspace(NC.WORKSPACES[ws] ? ws : 'montage');
    NC.focusPanel('timeline');
    initDrop();
    NC.resetHistory('Nouveau projet');
    NC.emit('settings');
    NC.emit('change');
    NC.setSaved(true);
    setTimeout(() => NC.zoomFit(), 60);
    window.addEventListener('beforeunload', () => { NC.autosave(); });
    if (!/[?&]nowelcome/.test(location.search)) welcome(false);
    // reprise du contexte audio au premier geste
    const resume = () => { NC.engine.ensureAudio(); window.removeEventListener('pointerdown', resume); window.removeEventListener('keydown', resume); };
    window.addEventListener('pointerdown', resume);
    window.addEventListener('keydown', resume);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
