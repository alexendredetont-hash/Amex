/* Webcut — panneaux : Projet, Effets, Options d'effet, Graphiques essentiels, Mixeur, Historique, Infos, Marqueurs */
(function () {
  'use strict';
  const NC = window.NC;
  const h = NC.h, I = NC.I;

  /* ============================ PROJET ============================ */
  const pj = NC.registerPanel('project', 'Projet', { key: 'Maj+1' });
  pj.el.classList.add('project-panel');
  const pjState = { view: 'list', filter: '', sel: new Set(), sort: 'name' };
  try { pjState.view = localStorage.getItem('kinora.pjview') || 'list'; } catch (e) {}
  const search = h('input', { class: 'inp search', placeholder: '', oninput: () => { pjState.filter = search.value.toLowerCase(); renderProject(); } });
  const viewBtn = h('button', { class: 'tbtn', title: 'Affichage liste / icônes', onclick: () => { pjState.view = pjState.view === 'icon' ? 'list' : 'icon'; try { localStorage.setItem('kinora.pjview', pjState.view); } catch (e) {} renderProject(); } });
  const pjCount = h('span', { class: 'pj-count' });
  const pjHead = h('div', { class: 'pj-headwrap' },
    h('div', { class: 'pj-title' }, ''),
    h('div', { class: 'panel-toolbar' }, h('span', { class: 'pj-search' }, h('i', { html: I.search }), search), h('button', { class: 'tbtn', html: I.folder, title: 'Importer (Ctrl+I)', onclick: () => NC.importDialog() }), h('span', { class: 'spacer' }), pjCount));
  const pjBody = h('div', { class: 'pj-body' });
  const zoomThumb = h('input', { type: 'range', min: 70, max: 220, value: 120, class: 'zoom-range small', title: 'Taille des vignettes', oninput: () => pjBody.style.setProperty('--thumb', zoomThumb.value + 'px') });
  const pjFoot = h('div', { class: 'panel-footbar' },
    viewBtn, zoomThumb,
    h('span', { class: 'spacer' }),
    h('button', { class: 'tbtn', html: I.folder, title: 'Importer (Ctrl+I)', onclick: () => NC.importDialog() }),
    h('button', { class: 'tbtn', html: I.plus, title: 'Nouvel élément', onclick: (e) => newItemMenu(e) }),
    h('button', { class: 'tbtn', html: I.trash, title: 'Effacer les éléments sélectionnés', onclick: () => pjState.sel.size && NC.removeMedia([...pjState.sel]) }));
  pj.el.append(pjHead, pjBody, pjFoot);

  function newItemMenu(e) {
    const r = e.currentTarget.getBoundingClientRect();
    NC.contextMenu(r.left, r.top - 150, [
      { label: 'Séquence (paramètres)…', action: () => NC.sequenceSettings() },
      { label: 'Titre (à la tête de lecture)', action: () => NC.newTitleAtPlayhead() },
      { label: 'Cache couleur…', action: () => NC.colorMatteDialog() },
      { label: 'Calque d’effets', action: () => NC.newAdjustmentLayer() },
      { label: 'Mire de couleurs', action: () => NC.newBars() },
    ]);
  }
  NC.newTitleAtPlayhead = function (text, style) {
    let c;
    NC.edit('Nouveau titre', () => {
      c = NC.ops.addTitle(NC.ui.playhead, null, text);
      if (style) style(c);
      NC.ui.selection.clear();
      NC.ui.selection.add(c.id);
    });
    NC.emit('selection');
    NC.showPanel('essential');
    return c;
  };
  NC.colorMatteDialog = function (m) {
    const ci = h('input', { type: 'color', value: m ? m.color : '#1f6feb', class: 'color-inp big' });
    NC.modal({
      title: m ? 'Couleur du cache' : 'Nouveau cache couleur',
      body: h('label', { class: 'field' }, h('span', null, 'Couleur'), ci),
      buttons: [{ label: 'Annuler' }, { label: 'OK', primary: true, action: () => {
        if (m) NC.edit('Couleur du cache', () => { m.color = ci.value; m.thumb = NC.solidThumb(ci.value); });
        else NC.newColorMatte(ci.value);
      } }],
    });
  };
  NC.revealMedia = function (id) {
    NC.showPanel('project');
    pjState.sel = new Set([id]);
    renderProject();
    const el = pjBody.querySelector('[data-id="' + id + '"]');
    el && el.scrollIntoView({ block: 'nearest' });
  };

  const typeLabel = { video: 'Vidéo', audio: 'Audio', image: 'Image', color: 'Cache couleur', adjust: 'Calque d’effets', bars: 'Mire' };
  const typeIcon = { video: I.film, audio: I.music, image: I.image, color: I.color, adjust: I.fx, bars: I.grid };
  function usage(m) { return NC.project.seq.clips.filter((c) => c.mediaId === m.id).length; }

  function renderProject() {
    viewBtn.innerHTML = pjState.view === 'icon' ? I.list : I.grid;
    const items = NC.project.media.filter((m) => !pjState.filter || m.name.toLowerCase().includes(pjState.filter));
    NC.setPanelTitle('project', 'Projet : ' + (NC.project.name || 'Sans titre'));
    const nSel = pjState.sel.size, nTot = NC.project.media.length + 1;
    pjHead.querySelector('.pj-title').innerHTML = '';
    pjHead.querySelector('.pj-title').append(h('i', { class: 'pj-proj-ic', html: I.folder }), (NC.project.name || 'Sans titre') + '.webcut');
    pjCount.textContent = nSel ? nSel + ' sur ' + nTot + ' éléments sélectionnés' : nTot + ' élément(s)';
    pjBody.innerHTML = '';
    pjBody.className = 'pj-body ' + pjState.view;
    if (!NC.project.media.length) {
      pjBody.appendChild(h('div', { class: 'pj-empty' },
        h('div', { class: 'big-icon', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M8 3h8l4 4v11H8z"/><path d="M4 7v14h11"/><circle cx="13" cy="12" r="3"/><path d="M13 10.5v3M11.5 12h3"/></svg>' }),
        h('b', null, 'Ajouter vos médias'),
        h('p', { class: 'muted' }, 'Faire glisser les médias ici ou les importer pour commencer'),
        h('button', { class: 'pill primary small-pill', onclick: () => NC.importDialog() }, 'Importer'),
        h('a', { class: 'pj-link', onclick: () => NC.loadDemo() }, 'Charger le projet de démonstration')));
      return;
    }
    const S = NC.project.settings;
    const fpsTxt = (f) => (f ? String(f).replace('.', ',') + (String(f).includes('.') ? '' : ',00') + ' i/s' : '');
    const labelColor = { video: '#2f7fb5', audio: '#3f8a2a', image: '#7b5ec9', color: '#b9862e', adjust: '#8a8a8a', bars: '#b9862e' };
    if (pjState.view === 'list') {
      const tbl = h('div', { class: 'pj-list' });
      tbl.appendChild(h('div', { class: 'pj-row head' }, h('span'), h('span', null, 'Nom ↑'), h('span', null, 'Fréquence d’image'), h('span', null, 'Début du média'), h('span', null, 'Fin du média'), h('span', null, 'Infos vidéo')));
      const seqRow = h('div', { class: 'pj-row item seq', title: 'Séquence — double-clic pour l’ouvrir dans le Montage' },
        h('span', { class: 'pj-lab', style: { background: '#5b7f1f' } }),
        h('span', { class: 'nm' }, h('i', { html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 6h10M4 12h16M4 18h12M17 4v4M9 10v4M13 16v4"/></svg>' }), S.name),
        h('span', null, fpsTxt(S.fps)),
        h('span', null, NC.tc(0)),
        h('span', null, NC.tc(NC.seqDuration())),
        h('span', null, S.width + ' x ' + S.height + ' (1,0)'));
      seqRow.addEventListener('dblclick', () => NC.showPanel('timeline'));
      tbl.appendChild(seqRow);
      for (const m of items) {
        const row = h('div', { class: 'pj-row item' + (pjState.sel.has(m.id) ? ' sel' : '') + (m.offline ? ' offline' : ''), dataset: { id: m.id }, draggable: 'true', title: m.name + (usage(m) ? ' — utilisé ' + usage(m) + ' fois' : '') },
          h('span', { class: 'pj-lab', style: { background: labelColor[m.type] || '#777' } }),
          h('span', { class: 'nm' }, h('i', { html: typeIcon[m.type] || I.film }), m.name),
          h('span', null, m.type === 'video' ? fpsTxt(m.fps) : m.type === 'audio' ? 'Audio' : ''),
          h('span', null, isFinite(m.duration) ? NC.tc(0) : ''),
          h('span', null, isFinite(m.duration) ? NC.tc(m.duration) : ''),
          h('span', null, m.width ? m.width + ' x ' + m.height + ' (1,0)' : m.type === 'audio' ? '48000 Hz – Stéréo' : ''));
        bindItem(row, m);
        tbl.appendChild(row);
      }
      pjBody.appendChild(tbl);
    } else {
      for (const m of items) {
        const thumb = h('div', { class: 'pj-thumb', style: m.thumb ? { backgroundImage: 'url(' + m.thumb + ')' } : {} });
        if (m.type === 'audio') thumb.appendChild(audioThumb(m));
        thumb.appendChild(h('span', { class: 'pj-dur' }, isFinite(m.duration) ? NC.fmtDur(m.duration) : ''));
        thumb.appendChild(h('span', { class: 'pj-type', html: typeIcon[m.type] || I.film }));
        if (usage(m)) thumb.appendChild(h('span', { class: 'pj-used', title: 'Utilisé ' + usage(m) + ' fois dans la séquence' }, String(usage(m))));
        const card = h('div', { class: 'pj-card' + (pjState.sel.has(m.id) ? ' sel' : '') + (m.offline ? ' offline' : ''), dataset: { id: m.id }, draggable: 'true', title: m.name + (m.offline ? ' (hors ligne)' : '') }, thumb, h('div', { class: 'pj-name' }, m.name));
        bindItem(card, m);
        if (m.type === 'video' && !m.offline) hoverScrub(thumb, m);
        pjBody.appendChild(card);
      }
    }
  }
  function audioThumb(m) {
    const c = h('canvas', { width: 192, height: 108, class: 'pj-wave' });
    const x = c.getContext('2d');
    x.fillStyle = '#1d2b3a'; x.fillRect(0, 0, 192, 108);
    if (m.peaks) {
      x.fillStyle = '#2d8ceb';
      const n = m.peaks.length;
      for (let i = 0; i < 192; i++) {
        let mx = 0;
        for (let j = Math.floor((i / 192) * n); j < Math.floor(((i + 1) / 192) * n); j++) mx = Math.max(mx, m.peaks[j]);
        x.fillRect(i, 54 - mx * 48, 1, mx * 96 || 1);
      }
    }
    return c;
  }
  const hoverVid = h('video', { class: 'hover-vid', muted: true, playsinline: true, preload: 'auto' });
  hoverVid.muted = true;
  function hoverScrub(thumb, m) {
    thumb.addEventListener('mousemove', (e) => {
      if (!m.url) return;
      if (hoverVid.parentElement !== thumb) { hoverVid.src = m.url; thumb.appendChild(hoverVid); }
      const r = thumb.getBoundingClientRect();
      const t = NC.clamp((e.clientX - r.left) / r.width, 0, 1) * m.duration;
      if (!hoverVid.seeking) hoverVid.currentTime = t;
    });
    thumb.addEventListener('mouseleave', () => { if (hoverVid.parentElement === thumb) hoverVid.remove(); });
  }
  function bindItem(el, m) {
    el.addEventListener('mousedown', (e) => {
      if (e.button === 2 && pjState.sel.has(m.id)) return;
      if (e.ctrlKey || e.metaKey) { pjState.sel.has(m.id) ? pjState.sel.delete(m.id) : pjState.sel.add(m.id); }
      else if (e.shiftKey && pjState.sel.size) {
        const ids = NC.project.media.map((x) => x.id);
        const last = [...pjState.sel].pop();
        const a = ids.indexOf(last), b = ids.indexOf(m.id);
        ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((id) => pjState.sel.add(id));
      } else if (!pjState.sel.has(m.id)) pjState.sel = new Set([m.id]);
      NC.$$('[data-id]', pjBody).forEach((x) => x.classList.toggle('sel', pjState.sel.has(x.dataset.id)));
      NC.emit('projectSelection');
    });
    el.addEventListener('dblclick', () => {
      if (m.offline) return NC.relinkMedia(m);
      if (m.type === 'color') return NC.colorMatteDialog(m);
      NC.source.load(m.id);
    });
    el.addEventListener('dragstart', (e) => {
      const ids = pjState.sel.has(m.id) ? [...pjState.sel] : [m.id];
      e.dataTransfer.setData('text/kinora-media', JSON.stringify(ids.map((id) => ({ id }))));
      e.dataTransfer.effectAllowed = 'copy';
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (!pjState.sel.has(m.id)) { pjState.sel = new Set([m.id]); renderProject(); }
      NC.contextMenu(e.clientX, e.clientY, [
        { label: 'Ouvrir dans le moniteur Source', action: () => NC.source.load(m.id) },
        { label: 'Insérer à la tête de lecture', key: ',', action: () => { NC.source.load(m.id); NC.source.edit('insert'); } },
        { label: 'Écraser à la tête de lecture', key: '.', action: () => { NC.source.load(m.id); NC.source.edit('overwrite'); } },
        { label: 'Nouvelle séquence d’après ce clip', disabled: !m.width, action: () => NC.matchSequenceTo(m) },
        '-',
        { label: 'Renommer…', action: () => NC.prompt('Renommer', 'Nom', m.name, (v) => v && NC.edit('Renommer le média', () => { m.name = v; NC.project.seq.clips.forEach((c) => c.mediaId === m.id && (c.name = v)); })) },
        m.type === 'color' ? { label: 'Modifier la couleur…', action: () => NC.colorMatteDialog(m) } : null,
        m.offline || m.type === 'video' || m.type === 'audio' || m.type === 'image' ? { label: 'Relier le média…', action: () => NC.relinkMedia(m) } : null,
        { label: 'Propriétés…', action: () => mediaProps(m) },
        '-',
        { label: 'Effacer', key: 'delete', action: () => NC.removeMedia([...pjState.sel]) },
      ]);
    });
  }
  function mediaProps(m) {
    const rows = [['Nom', m.name], ['Type', typeLabel[m.type]], ['Durée', isFinite(m.duration) ? NC.tc(m.duration) + ' (' + m.duration.toFixed(2) + ' s)' : 'Illimitée'], ['Dimensions', m.width ? m.width + ' × ' + m.height : '—'], ['Audio', m.type === 'video' || m.type === 'audio' ? (m.hasAudio ? 'Oui' : 'Non') : '—'], ['Taille', m.size ? (m.size / 1048576).toFixed(1) + ' Mo' : '—'], ['Format', m.mime || '—'], ['Utilisations', String(usage(m))], ['État', m.offline ? 'Hors ligne' : 'En ligne']];
    NC.modal({ title: 'Propriétés', body: h('table', { class: 'props' }, ...rows.map(([a, b]) => h('tr', null, h('th', null, a), h('td', null, b)))) });
  }
  pj.el.addEventListener('keydown', () => {});
  NC.projectSelection = () => [...pjState.sel];
  pjBody.addEventListener('mousedown', (e) => { if (e.target === pjBody) { pjState.sel.clear(); renderProject(); } });
  NC.on('change', renderProject);
  NC.on('projectLoaded', () => { pjState.sel.clear(); renderProject(); });
  NC.on('mediaAdded', (added) => { pjState.sel = new Set(added.map((m) => m.id)); renderProject(); if (added[0] && !NC.source.mediaId) NC.source.load(added[0].id); });

  /* ============================ EFFETS ============================ */
  const ef = NC.registerPanel('effects', 'Effets', { key: 'Maj+7' });
  const efSearch = h('input', { class: 'inp search', placeholder: 'Rechercher un effet…', oninput: () => renderEffects() });
  const efBody = h('div', { class: 'ef-body' });
  ef.el.append(h('div', { class: 'panel-toolbar' }, efSearch), efBody);
  const openCats = new Set(['Effets vidéo', 'Transitions vidéo']);
  const PRESETS = [
    { name: 'Fondu d’ouverture (opacité)', apply: (c) => { if (c.type !== 'video') return false; c.opacity.opacity.keys = [{ t: 0, v: 0, ease: 'linear' }, { t: Math.min(1, NC.clipDur(c)), v: 100, ease: 'linear' }]; } },
    { name: 'Fondu de fermeture (opacité)', apply: (c) => { if (c.type !== 'video') return false; const d = NC.clipDur(c); c.opacity.opacity.keys = [{ t: Math.max(0, d - 1), v: 100, ease: 'linear' }, { t: d, v: 0, ease: 'linear' }]; } },
    { name: 'Zoom lent avant (Ken Burns)', apply: (c) => { if (c.type !== 'video') return false; c.motion.scale.keys = [{ t: 0, v: 100, ease: 'ease' }, { t: NC.clipDur(c), v: 120, ease: 'ease' }]; } },
    { name: 'Zoom lent arrière', apply: (c) => { if (c.type !== 'video') return false; c.motion.scale.keys = [{ t: 0, v: 120, ease: 'ease' }, { t: NC.clipDur(c), v: 100, ease: 'ease' }]; } },
    { name: 'Entrée par la gauche', apply: (c) => { if (c.type !== 'video') return false; const S = NC.project.settings; c.motion.posX.keys = [{ t: 0, v: -S.width / 2, ease: 'easeOut' }, { t: Math.min(0.8, NC.clipDur(c)), v: S.width / 2, ease: 'linear' }]; } },
    { name: 'Look cinéma (Lumetri)', apply: (c) => { if (c.type !== 'video') return false; const fx = NC.makeEffect('lumetri'); fx.params.look = 'teal'; fx.params.contrast.value = 15; fx.params.vignette.value = -0.8; c.effects.push(fx); } },
    { name: 'Image VHS rétro', apply: (c) => { if (c.type !== 'video') return false; const a = NC.makeEffect('rgbsplit'); a.params.amount.value = 5; const b = NC.makeEffect('noise'); b.params.amount.value = 20; const l = NC.makeEffect('lumetri'); l.params.look = 'vintage'; c.effects.push(l, a, b); } },
    { name: 'Fondu audio entrant', apply: (c) => { if (c.type !== 'audio') return false; c.audio.volume.keys = [{ t: 0, v: -60, ease: 'linear' }, { t: Math.min(1, NC.clipDur(c)), v: 0, ease: 'linear' }]; } },
    { name: 'Fondu audio sortant', apply: (c) => { if (c.type !== 'audio') return false; const d = NC.clipDur(c); c.audio.volume.keys = [{ t: Math.max(0, d - 1), v: 0, ease: 'linear' }, { t: d, v: -60, ease: 'linear' }]; } },
    { name: 'Voix radio', apply: (c) => { if (c.type !== 'audio') return false; const a = NC.makeEffect('highpass'); a.params.freq.value = 400; const b = NC.makeEffect('lowpass'); b.params.freq.value = 3200; const k = NC.makeEffect('compressor'); c.effects.push(a, b, k); } },
  ];
  NC.PRESETS = PRESETS;
  NC.applyPreset = function (i) {
    const sel = NC.selectedClips();
    if (!sel.length) return NC.toast('Sélectionnez un ou plusieurs clips');
    let n = 0;
    NC.edit('Paramètre prédéfini : ' + PRESETS[i].name, () => sel.forEach((c) => { if (PRESETS[i].apply(c) !== false) n++; }));
    NC.toast(n ? PRESETS[i].name + ' appliqué à ' + n + ' clip(s)' : 'Aucun clip compatible');
  };
  function renderEffects() {
    const q = efSearch.value.toLowerCase();
    efBody.innerHTML = '';
    const tree = [
      { name: 'Paramètres prédéfinis', items: PRESETS.map((p, i) => ({ kind: 'preset', i, name: p.name })) },
      { name: 'Effets vidéo', groups: groupBy(Object.entries(NC.EFFECTS).filter(([, d]) => d.media === 'video'), 'effect') },
      { name: 'Transitions vidéo', groups: groupBy(Object.entries(NC.TRANSITIONS).filter(([, d]) => d.media === 'video'), 'transition') },
      { name: 'Effets audio', groups: groupBy(Object.entries(NC.EFFECTS).filter(([, d]) => d.media === 'audio'), 'effect') },
      { name: 'Transitions audio', groups: groupBy(Object.entries(NC.TRANSITIONS).filter(([, d]) => d.media === 'audio'), 'transition') },
    ];
    for (const cat of tree) {
      const open = q || openCats.has(cat.name);
      const items = [];
      if (cat.items) items.push(...cat.items.filter((it) => !q || it.name.toLowerCase().includes(q)).map((it) => effectItem(it)));
      if (cat.groups) {
        for (const g in cat.groups) {
          const list = cat.groups[g].filter((it) => !q || it.name.toLowerCase().includes(q));
          if (!list.length) continue;
          const gkey = cat.name + '/' + g;
          const gopen = q || openCats.has(gkey);
          const gh = h('div', { class: 'ef-group' + (gopen ? ' open' : '') }, h('i', { html: I.chevron }), h('span', { html: I.folder }), g);
          gh.onclick = () => { openCats.has(gkey) ? openCats.delete(gkey) : openCats.add(gkey); renderEffects(); };
          items.push(gh);
          if (gopen) items.push(...list.map((it) => effectItem(it, true)));
        }
      }
      if (q && !items.length) continue;
      const ch = h('div', { class: 'ef-cat' + (open ? ' open' : '') }, h('i', { html: I.chevron }), h('span', { html: I.folder }), cat.name);
      ch.onclick = () => { openCats.has(cat.name) ? openCats.delete(cat.name) : openCats.add(cat.name); renderEffects(); };
      efBody.appendChild(ch);
      if (open) items.forEach((x) => efBody.appendChild(x));
    }
  }
  function groupBy(entries, kind) {
    const g = {};
    for (const [k, d] of entries) (g[d.cat] = g[d.cat] || []).push({ kind, key: k, name: d.name });
    return g;
  }
  function effectItem(it, nested) {
    const isDefault = it.kind === 'transition' && (it.key === NC.defaultVideoTransition || it.key === NC.defaultAudioTransition);
    const el = h('div', { class: 'ef-item' + (nested ? ' nested' : ''), draggable: it.kind !== 'preset' ? 'true' : 'false', title: it.kind === 'preset' ? 'Double-cliquez pour appliquer aux clips sélectionnés' : 'Glissez sur un clip ' + (it.kind === 'transition' ? '(bord gauche ou droit)' : '') + ' ou double-cliquez pour appliquer à la sélection' },
      h('span', { class: 'ef-ic', html: it.kind === 'transition' ? I.slide : it.kind === 'preset' ? I.star : I.fx }), it.name, isDefault ? h('span', { class: 'ef-default', title: 'Transition par défaut' }, '★') : null);
    if (it.kind === 'preset') {
      el.draggable = true;
      el.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/kinora-preset', String(it.i)));
    } else {
      el.addEventListener('dragstart', (e) => e.dataTransfer.setData(it.kind === 'transition' ? 'text/kinora-transition' : 'text/kinora-effect', it.key));
    }
    el.addEventListener('dblclick', () => {
      if (it.kind === 'preset') return NC.applyPreset(it.i);
      const sel = NC.selectedClips();
      if (!sel.length) return NC.toast('Sélectionnez d’abord un clip dans la séquence');
      if (it.kind === 'effect') NC.ops.addEffect(sel, it.key);
      else {
        const m = NC.TRANSITIONS[it.key].media;
        const targets = sel.filter((c) => c.type === m);
        if (!targets.length) return NC.toast('Sélectionnez un clip ' + (m === 'video' ? 'vidéo' : 'audio'));
        NC.edit('Appliquer ' + it.name, () => targets.forEach((c) => { NC.ops.applyTransition(it.key, c, 'start'); NC.ops.applyTransition(it.key, c, 'end'); }));
      }
    });
    if (it.kind === 'transition') {
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        NC.contextMenu(e.clientX, e.clientY, [{ label: 'Définir comme transition par défaut', action: () => {
          if (NC.TRANSITIONS[it.key].media === 'video') NC.defaultVideoTransition = it.key; else NC.defaultAudioTransition = it.key;
          try { localStorage.setItem('kinora.defTr', JSON.stringify([NC.defaultVideoTransition, NC.defaultAudioTransition])); } catch (er) {}
          renderEffects();
        } }]);
      });
    }
    return el;
  }
  try { const d = JSON.parse(localStorage.getItem('kinora.defTr')); if (d) { NC.defaultVideoTransition = d[0]; NC.defaultAudioTransition = d[1]; } } catch (e) {}
  renderEffects();
  // dépôt de paramètres prédéfinis sur la timeline
  document.addEventListener('drop', (e) => {
    const p = e.dataTransfer && e.dataTransfer.getData('text/kinora-preset');
    if (!p) return;
    const cd = e.target.closest && e.target.closest('.clip');
    if (!cd) return;
    e.preventDefault();
    const c = NC.clip(cd.dataset.id);
    if (!NC.ui.selection.has(c.id)) { NC.ui.selection.clear(); NC.ui.selection.add(c.id); }
    NC.applyPreset(+p);
  });

  /* ======================= OPTIONS D'EFFET ======================= */
  const ec = NC.registerPanel('effectControls', 'Options d’effet', { key: 'Maj+5' });
  ec.el.classList.add('ecp');
  const ecBody = h('div', { class: 'ecp-body' });
  ec.el.appendChild(ecBody);
  let updaters = [];
  const collapsed = new Set();
  let ecDrag = false;

  function curClip() {
    const sel = NC.selectedClips();
    if (!sel.length) return null;
    return sel.find((c) => c.type === 'video') || sel[0];
  }
  function lt(c) { return NC.clamp(NC.ui.playhead - c.start, 0, NC.clipDur(c)); }

  function paramRow(c, p, def, label, onLabel, p2, def2) {
    // p : paramètre animable { value, keys } ; p2 : second paramètre affiché sur la même ligne (X / Y)
    const row = h('div', { class: 'ec-row' + (def.disabled ? ' dim' : '') });
    const sw = h('button', { class: 'sw' + (NC.isAnimated(p) ? ' on' : ''), html: I.stopwatch, title: 'Activer/désactiver l’animation' });
    sw.onclick = () => {
      if (NC.isAnimated(p)) NC.confirm('Désactiver l’animation', 'Toutes les images clés de ce paramètre seront supprimées.', () => NC.edit('Désactiver l’animation', () => NC.toggleAnim(p, lt(c))));
      else NC.edit('Activer l’animation', () => NC.toggleAnim(p, lt(c)));
    };
    const val = NC.scrub({
      value: NC.val(p, lt(c)), min: def.min, max: def.max, step: def.step || (def.max - def.min > 20 ? 1 : 0.01), unit: def.unit, noMax: def.noMax,
      sensitivity: def.sens,
      onInput: (v) => { ecDrag = true; NC.setParam(p, v, lt(c)); NC.engine.requestRender(); NC.emit('paramLive'); },
      onCommit: (v) => { NC.setParam(p, v, lt(c)); ecDrag = false; NC.commit((onLabel || label)); },
    });
    updaters.push(() => val.setValue(NC.val(p, lt(c))));
    let val2 = null;
    if (p2) {
      val2 = NC.scrub({
        value: NC.val(p2, lt(c)), min: def2.min, max: def2.max, step: def2.step, unit: def2.unit, sensitivity: def2.sens,
        onInput: (v) => { ecDrag = true; NC.setParam(p2, v, lt(c)); NC.engine.requestRender(); NC.emit('paramLive'); },
        onCommit: (v) => { NC.setParam(p2, v, lt(c)); ecDrag = false; NC.commit(onLabel || label); },
      });
      updaters.push(() => val2.setValue(NC.val(p2, lt(c))));
      // le chronomètre agit sur les deux composantes
      sw.onclick = () => NC.edit(NC.isAnimated(p) ? 'Désactiver l’animation' : 'Activer l’animation', () => { NC.toggleAnim(p, lt(c)); NC.toggleAnim(p2, lt(c)); });
    }
    const reset = h('button', { class: 'ec-reset', html: I.reset, title: 'Réinitialiser le paramètre', onclick: () => NC.edit('Réinitialiser ' + label, () => {
      NC.setParam(p, def.def != null ? def.def : p.value, lt(c));
      if (p2) NC.setParam(p2, def2.def != null ? def2.def : p2.value, lt(c));
    }) });
    const nav = h('span', { class: 'kf-nav' },
      h('button', { class: 'kfb', html: I.prevKf, title: 'Image clé précédente', onclick: () => gotoKf(c, p, -1) }),
      h('button', { class: 'kfb add', html: I.keyframe, title: 'Ajouter/supprimer une image clé', onclick: () => toggleKf(c, p) }),
      h('button', { class: 'kfb', html: I.nextKf, title: 'Image clé suivante', onclick: () => gotoKf(c, p, 1) }));
    const lane = kfLane(c, p);
    row.append(h('div', { class: 'ec-left' }, sw, h('span', { class: 'ec-label' }, label), h('span', { class: 'ec-vals' }, val, val2), h('span', { class: 'spacer' }), nav, reset), lane);
    return row;
  }
  function staticRow(label, ctrl) {
    return h('div', { class: 'ec-row' }, h('div', { class: 'ec-left' }, h('span', { class: 'sw-pad' }), h('span', { class: 'ec-label' }, label), h('span', { class: 'ec-vals' }, ctrl), h('span', { class: 'spacer' })), h('div', { class: 'kf-lane empty' }));
  }
  function gotoKf(c, p, dir) {
    if (!NC.isAnimated(p)) return;
    const t = NC.ui.playhead - c.start, e = 0.5 / NC.fps();
    const k = dir > 0 ? p.keys.find((k) => k.t > t + e) : [...p.keys].reverse().find((k) => k.t < t - e);
    if (k) NC.engine.seek(c.start + k.t);
  }
  function toggleKf(c, p) {
    const t = NC.snapToFrame(lt(c));
    NC.edit('Image clé', () => {
      if (!NC.isAnimated(p)) { p.keys = [{ t, v: p.value, ease: 'linear' }]; return; }
      const i = p.keys.findIndex((k) => Math.abs(k.t - t) < 0.5 / NC.fps());
      if (i >= 0) { p.keys.splice(i, 1); if (!p.keys.length) p.keys = null; }
      else { p.keys.push({ t, v: NC.val(p, t), ease: 'linear' }); p.keys.sort((a, b) => a.t - b.t); }
    });
  }
  function kfLane(c, p) {
    const lane = h('div', { class: 'kf-lane' });
    const dur = NC.clipDur(c);
    if (NC.isAnimated(p)) {
      p.keys.forEach((k, i) => {
        const d = h('span', { class: 'kf' + (k.ease === 'hold' ? ' hold' : k.ease && k.ease !== 'linear' ? ' ease' : ''), style: { left: (k.t / dur) * 100 + '%' }, title: NC.tc(k.t) + ' — ' + (typeof k.v === 'number' ? k.v.toFixed(2) : k.v) + ' (' + (NC.EASES[k.ease] || 'Linéaire') + ')' });
        d.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          e.preventDefault(); e.stopPropagation();
          d.setPointerCapture(e.pointerId);
          const r = lane.getBoundingClientRect();
          let moved = false;
          const mv = (ev) => {
            moved = true;
            let t = NC.snapToFrame(NC.clamp(((ev.clientX - r.left) / r.width) * dur, 0, dur));
            const pv = p.keys[i - 1], nx = p.keys[i + 1];
            t = NC.clamp(t, pv ? pv.t + NC.frame() : 0, nx ? nx.t - NC.frame() : dur);
            k.t = t;
            d.style.left = (t / dur) * 100 + '%';
            NC.engine.seek(c.start + t);
          };
          const up = () => { d.removeEventListener('pointermove', mv); d.removeEventListener('pointerup', up); if (moved) NC.commit('Déplacer l’image clé'); else NC.engine.seek(c.start + k.t); };
          d.addEventListener('pointermove', mv);
          d.addEventListener('pointerup', up);
        });
        d.addEventListener('contextmenu', (e) => {
          e.preventDefault(); e.stopPropagation();
          NC.contextMenu(e.clientX, e.clientY, [
            ...Object.entries(NC.EASES).map(([key, label]) => ({ label, checked: (k.ease || 'linear') === key, action: () => NC.edit('Interpolation', () => (k.ease = key)) })),
            '-',
            { label: 'Supprimer l’image clé', action: () => NC.edit('Supprimer l’image clé', () => { p.keys.splice(i, 1); if (!p.keys.length) p.keys = null; }) },
          ]);
        });
        lane.appendChild(d);
      });
    }
    return lane;
  }
  function section(id, title, body, extra) {
    const open = !collapsed.has(id);
    const head = h('div', { class: 'ec-section-head' + (open ? ' open' : '') }, h('i', { html: I.chevron }), ...(extra && extra.pre ? extra.pre : []), h('span', { class: 'ec-sec-title' }, title), h('span', { class: 'spacer' }), ...(extra && extra.post ? extra.post : []));
    head.addEventListener('click', (e) => {
      if (e.target.closest('button,input,select')) return;
      open ? collapsed.add(id) : collapsed.delete(id);
      renderECP();
    });
    const wrap = h('div', { class: 'ec-section' }, head);
    if (open) wrap.appendChild(body);
    return wrap;
  }

  function renderECP() {
    if (ecDrag) return;
    updaters = [];
    ecBody.innerHTML = '';
    const tr = NC.ui.selTransition && NC.project.seq.transitions.find((x) => x.id === NC.ui.selTransition);
    if (tr) return renderTransitionECP(tr);
    const c = curClip();
    if (!c) {
      ecBody.appendChild(h('div', { class: 'ec-none' }, '(aucun élément sélectionné)'));
      return;
    }
    const S = NC.project.settings;
    const srcName = c.gen === 'title' ? 'Graphique' : c.name;
    const head = h('div', { class: 'ec-head' },
      h('span', { class: 'ec-pill' }, h('i', { html: I.film }), 'Source • ' + srcName),
      h('span', { class: 'ec-pill on' }, h('i', { html: I.list }), S.name + ' • ' + srcName),
      h('span', { class: 'spacer' }));
    const ph = h('div', { class: 'ec-playhead' });
    updaters.push(() => { const d = NC.clipDur(c); const x = (NC.ui.playhead - c.start) / d; ph.style.left = NC.clamp(x, 0, 1) * 100 + '%'; ph.style.display = x < 0 || x > 1 ? 'none' : ''; });
    const grid = h('div', { class: 'ec-grid' }, h('div', { class: 'ec-lane-head' }, ph));
    ecBody.append(head, grid);
    const L = (label, key, min, max, step, unit, extra) => Object.assign({ min, max, step, unit, key, label }, extra || {});
    const fxb = () => h('span', { class: 'fx-badge', html: I.fx });
    const rst = (label, fn) => h('button', { class: 'icon-btn', html: I.reset, title: 'Réinitialiser', onclick: () => NC.edit(label, fn) });
    const linkedAudio = c.type === 'video' ? NC.linked(c).find((o) => o.type === 'audio' && NC.ui.selection.has(o.id)) : null;
    const blocks = [c];
    if (linkedAudio) blocks.push(linkedAudio);
    for (const k of blocks) renderClipSections(k, grid, L, fxb, rst, S);
    ecBody.appendChild(h('div', { class: 'ec-foot' }, addFxBtn(c), linkedAudio ? addFxBtn(linkedAudio) : null));
    updaters.forEach((u) => u());
  }
  function addFxBtn(c) {
    return h('button', { class: 'btn small add-fx', onclick: (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      const list = Object.entries(NC.EFFECTS).filter(([, d]) => d.media === c.type);
      const cats = {};
      list.forEach(([k, d]) => (cats[d.cat] = cats[d.cat] || []).push({ label: d.name, action: () => NC.ops.addEffect([c], k) }));
      NC.contextMenu(r.left, r.bottom, Object.entries(cats).map(([k, items]) => ({ label: k, sub: items })));
    } }, c.type === 'video' ? '+ Effet vidéo' : '+ Effet audio');
  }
  function renderClipSections(c, grid, L, fxb, rst, S) {
    if (c.type === 'video') {
      NC.ensureMotion(c);
      grid.appendChild(h('div', { class: 'ec-group' }, 'Vidéo'));
      const mo = c.motion;
      const uni = mo.uniform !== false;
      const mBody = h('div', null,
        paramRow(c, mo.posX, L('Position', 'posX', -S.width * 2, S.width * 3, 0.1, '', { sens: 2, def: S.width / 2 }), 'Position', 'Position', mo.posY, L('', 'posY', -S.height * 2, S.height * 3, 0.1, '', { sens: 2, def: S.height / 2 })),
        paramRow(c, mo.scale, L('Échelle', 'scale', 0, 1000, 0.1, '', { sens: 0.5, def: 100 }), uni ? 'Échelle' : 'Hauteur d’échelle'),
        paramRow(c, mo.scaleW, L('Largeur d’échelle', 'scaleW', 0, 1000, 0.1, '', { sens: 0.5, def: 100, disabled: uni }), 'Largeur d’échelle'),
        staticRow('', NC.checkbox('Échelle uniforme', uni, (v) => NC.edit('Échelle uniforme', () => { mo.uniform = v; if (!v) { mo.scaleW.value = NC.val(mo.scale, lt(c)); mo.scaleW.keys = null; } }))),
        paramRow(c, mo.rotation, L('Rotation', 'rotation', -3600, 3600, 0.1, '', { sens: 0.5, def: 0 }), 'Rotation'),
        paramRow(c, mo.anchorX, L('Point d’ancrage', 'anchorX', -S.width * 2, S.width * 2, 0.1, '', { sens: 2, def: 0 }), 'Point d’ancrage', 'Point d’ancrage', mo.anchorY, L('', 'anchorY', -S.height * 2, S.height * 2, 0.1, '', { sens: 2, def: 0 })),
        paramRow(c, mo.cropL, L('Recadrage Gauche', 'cropL', 0, 100, 0.1, '%', { def: 0 }), 'Recadrage Gauche'),
        paramRow(c, mo.cropT, L('Recadrage Haut', 'cropT', 0, 100, 0.1, '%', { def: 0 }), 'Recadrage Haut'),
        paramRow(c, mo.cropR, L('Recadrage Droite', 'cropR', 0, 100, 0.1, '%', { def: 0 }), 'Recadrage Droite'),
        paramRow(c, mo.cropB, L('Recadrage Bas', 'cropB', 0, 100, 0.1, '%', { def: 0 }), 'Recadrage Bas'),
        staticRow('Taille de l’image', NC.select({ fit: 'Ajuster à l’image', orig: 'Taille d’origine' }, c.fit === false ? 'orig' : 'fit', (v) => NC.edit('Taille de l’image', () => (c.fit = v === 'fit')))));
      grid.appendChild(section('motion' + c.id, 'Trajectoire', mBody, { pre: [fxb()], post: [rst('Réinitialiser la trajectoire', () => { c.motion = NC.makeClip({ type: 'video', trackId: c.trackId }).motion; })] }));
      const oBody = h('div', null,
        paramRow(c, c.opacity.opacity, L('Opacité', 'opacity', 0, 100, 0.1, '%', { def: 100 }), 'Opacité'),
        staticRow('Mode de fusion', NC.select(NC.BLEND_MODES, c.opacity.blend, (v) => NC.edit('Mode de fusion', () => (c.opacity.blend = v)))),
        staticRow('Masque', NC.select({ none: 'Aucun', ellipse: 'Ellipse', rect: 'Rectangle' }, (c.opacity.mask && c.opacity.mask.type) || 'none', (v) => NC.edit('Masque', () => {
          if (v === 'none') delete c.opacity.mask;
          else c.opacity.mask = Object.assign({ cx: NC.P(50), cy: NC.P(50), w: NC.P(50), h: NC.P(60), feather: NC.P(30), invert: false }, c.opacity.mask || {}, { type: v });
        }))),
        ...(c.opacity.mask ? [
          paramRow(c, c.opacity.mask.cx, L('Centre du masque', 'mcx', -50, 150, 0.1, '%', { def: 50 }), 'Centre du masque', 'Masque', c.opacity.mask.cy, L('', 'mcy', -50, 150, 0.1, '%', { def: 50 })),
          paramRow(c, c.opacity.mask.w, L('Largeur du masque', 'mw', 0, 200, 0.1, '%', { def: 50 }), 'Largeur du masque'),
          paramRow(c, c.opacity.mask.h, L('Hauteur du masque', 'mh', 0, 200, 0.1, '%', { def: 60 }), 'Hauteur du masque'),
          paramRow(c, c.opacity.mask.feather, L('Contour progressif', 'mf', 0, 500, 1, '', { def: 30 }), 'Contour progressif du masque'),
          staticRow('', NC.checkbox('Inversé', c.opacity.mask.invert, (v) => NC.edit('Masque inversé', () => (c.opacity.mask.invert = v))))] : []));
      grid.appendChild(section('opacity' + c.id, 'Opacité', oBody, { pre: [fxb()], post: [rst('Réinitialiser l’opacité', () => { c.opacity = { opacity: NC.P(100), blend: 'source-over' }; })] }));
      const spd = h('div', null, staticRow('Vitesse', h('button', { class: 'ec-link', onclick: () => NC.speedDialog() }, (Math.round(c.speed * 10000) / 100).toFixed(2).replace('.', ',') + ' %' + (c.reverse ? ' (inversée)' : ''))));
      grid.appendChild(section('time' + c.id, 'Modification de vitesse', spd, { pre: [fxb()] }));
      if (c.gen === 'title') grid.appendChild(section('text' + c.id, 'Texte', h('div', null, staticRow('Contenu', h('button', { class: 'ec-link', onclick: () => NC.showPanel('essential') }, 'Modifier dans Propriétés')))));
    } else {
      grid.appendChild(h('div', { class: 'ec-group' }, 'Audio'));
      const vBody = h('div', null,
        staticRow('Contourner', NC.checkbox('', c.audio.bypass, (v) => NC.edit('Contourner le volume', () => (c.audio.bypass = v)))),
        paramRow(c, c.audio.volume, L('Niveau', 'volume', -96, 15, 0.1, 'dB', { sens: 0.15, def: 0 }), 'Niveau'));
      grid.appendChild(section('volume' + c.id, 'Volume', vBody, { pre: [fxb()] }));
      grid.appendChild(section('pan' + c.id, 'Panoramique', h('div', null, paramRow(c, c.audio.pan, L('Balance', 'pan', -100, 100, 1, '', { def: 0 }), 'Balance')), { pre: [fxb()] }));
    }
    renderEffectsOf(c, grid);
  }
  function renderEffectsOf(c, grid) {
    // effets appliqués
    c.effects.forEach((fx, idx) => {
      const def = NC.EFFECTS[fx.type];
      if (!def) return;
      const body = h('div');
      let group = null;
      for (const pd of def.params) {
        if (pd.group && pd.group !== group) { group = pd.group; body.appendChild(h('div', { class: 'ec-subhead' }, group)); }
        const pv = fx.params[pd.key];
        if (pd.type === 'select') body.appendChild(staticRow(pd.label, NC.select(pd.options, pv, (v) => NC.edit(def.name, () => (fx.params[pd.key] = v)))));
        else if (pd.type === 'color') body.appendChild(staticRow(pd.label, NC.colorInput(pv, (v) => { fx.params[pd.key] = v; NC.engine.requestRender(); }, (v) => { fx.params[pd.key] = v; NC.commit(def.name); })));
        else if (pd.type === 'bool') body.appendChild(staticRow(pd.label, NC.checkbox('', pv, (v) => NC.edit(def.name, () => (fx.params[pd.key] = v)))));
        else body.appendChild(paramRow(c, pv, pd, pd.label, def.name + ' : ' + pd.label));
      }
      const tog = h('button', { class: 'fx-toggle' + (fx.enabled ? ' on' : ''), html: I.fx, title: 'Activer/désactiver l’effet' });
      tog.onclick = () => NC.edit(fx.enabled ? 'Désactiver l’effet' : 'Activer l’effet', () => (fx.enabled = !fx.enabled));
      const post = [
        h('button', { class: 'icon-btn', title: 'Monter', onclick: () => idx > 0 && NC.edit('Réordonner les effets', () => { c.effects.splice(idx - 1, 0, c.effects.splice(idx, 1)[0]); }) }, '▲'),
        h('button', { class: 'icon-btn', title: 'Descendre', onclick: () => idx < c.effects.length - 1 && NC.edit('Réordonner les effets', () => { c.effects.splice(idx + 1, 0, c.effects.splice(idx, 1)[0]); }) }, '▼'),
        h('button', { class: 'icon-btn', html: I.reset, title: 'Réinitialiser', onclick: () => NC.edit('Réinitialiser ' + def.name, () => { const n = NC.makeEffect(fx.type); fx.params = n.params; }) }),
        h('button', { class: 'icon-btn', html: I.trash, title: 'Supprimer l’effet', onclick: () => NC.edit('Supprimer ' + def.name, () => c.effects.splice(idx, 1)) }),
      ];
      grid.appendChild(section(fx.id, def.name, body, { pre: [tog], post }));
    });
  }
  function renderTransitionECP(tr) {
    const def = NC.TRANSITIONS[tr.type];
    const A = tr.clipA && NC.clip(tr.clipA), B = tr.clipB && NC.clip(tr.clipB);
    const dur = NC.scrub({ value: tr.duration, min: NC.frame() * 2, max: 30, step: NC.frame(), format: (v) => NC.tc(v), sensitivity: NC.frame(), onInput: (v) => { tr.duration = v; NC.engine.requestRender(); NC.renderTimeline(); }, onCommit: (v) => { tr.duration = v; NC.commit('Durée de transition'); } });
    const types = Object.fromEntries(Object.entries(NC.TRANSITIONS).filter(([, d]) => d.media === def.media).map(([k, d]) => [k, d.name]));
    ecBody.append(
      h('div', { class: 'ec-head' }, h('span', { class: 'ec-src' }, 'Transition : ' + def.name)),
      h('div', { class: 'form pad' },
        h('div', { class: 'tr-preview' }, h('div', { class: 'tr-a' }, A ? A.name : '(vide)'), h('div', { class: 'tr-arrow' }, '→'), h('div', { class: 'tr-b' }, B ? B.name : '(vide)')),
        h('label', { class: 'field' }, h('span', null, 'Type'), NC.select(types, tr.type, (v) => NC.edit('Type de transition', () => (tr.type = v)))),
        h('div', { class: 'field' }, h('span', null, 'Durée'), dur),
        A && B ? h('label', { class: 'field' }, h('span', null, 'Alignement'), NC.select({ center: 'Au centre de la coupe', start: 'Début à la coupe', end: 'Fin à la coupe' }, tr.align || 'center', (v) => NC.edit('Alignement de transition', () => (tr.align = v)))) : null,
        h('button', { class: 'btn danger small', onclick: () => NC.edit('Supprimer la transition', () => { NC.project.seq.transitions = NC.project.seq.transitions.filter((x) => x !== tr); NC.ui.selTransition = null; }) }, 'Supprimer la transition')));
  }
  NC.on('change', renderECP);
  NC.on('selection', renderECP);
  NC.on('time', () => updaters.forEach((u) => u()));
  NC.on('paramLive', () => updaters.forEach((u) => u()));

  /* ===================== GRAPHIQUES ESSENTIELS ===================== */
  const eg = NC.registerPanel('essential', 'Propriétés');
  const egBody = h('div', { class: 'eg-body' });
  eg.el.appendChild(egBody);
  const FONTS = { 'Inter, Segoe UI, Arial, sans-serif': 'Sans (Inter / Segoe)', 'Arial, Helvetica, sans-serif': 'Arial', 'Helvetica Neue, Helvetica, Arial, sans-serif': 'Helvetica', 'Georgia, serif': 'Georgia', '"Times New Roman", Times, serif': 'Times', '"Courier New", monospace': 'Courier', 'Impact, Haettenschweiler, sans-serif': 'Impact', '"Trebuchet MS", sans-serif': 'Trebuchet', 'Verdana, sans-serif': 'Verdana', '"Palatino Linotype", Palatino, serif': 'Palatino', '"Brush Script MT", cursive': 'Script', 'system-ui, sans-serif': 'Système' };
  const TEMPLATES = [
    { name: 'Titre principal', fn: (c) => Object.assign(c.text, { size: 140, weight: 800, align: 'center', shadow: true, bg: false, stroke: false }) },
    { name: 'Tiers inférieur', fn: (c) => { const S = NC.project.settings; Object.assign(c.text, { text: 'Prénom Nom\nFonction', size: 54, weight: 700, align: 'left', bg: true, bgColor: '#101418', bgOpacity: 75, shadow: false }); c.motion.posX.value = S.width * 0.3; c.motion.posY.value = S.height * 0.82; } },
    { name: 'Sous-titre', fn: (c) => { const S = NC.project.settings; Object.assign(c.text, { text: 'Texte du sous-titre', size: 48, weight: 600, align: 'center', bg: true, bgColor: '#000000', bgOpacity: 55, shadow: false }); c.motion.posY.value = S.height * 0.88; } },
    { name: 'Contour néon', fn: (c) => Object.assign(c.text, { size: 130, weight: 800, color: '#ffffff', stroke: true, strokeColor: '#e0336b', strokeWidth: 5, shadow: true, shadowColor: '#ff3d7f', shadowBlur: 40 }) },
    { name: 'Générique (serif)', fn: (c) => Object.assign(c.text, { text: 'Réalisé par\nVotre Nom', font: 'Georgia, serif', size: 72, weight: 400, italic: true, lineHeight: 1.4, shadow: false }) },
  ];
  function renderEG() {
    egBody.innerHTML = '';
    const c = NC.selectedClips().find((x) => x.gen === 'title');
    const tpl = h('div', { class: 'eg-templates' }, h('div', { class: 'eg-subhead' }, 'Modèles'), ...TEMPLATES.map((t) => h('button', { class: 'eg-tpl', onclick: () => {
      if (c) NC.edit('Modèle : ' + t.name, () => t.fn(c));
      else NC.newTitleAtPlayhead(null, t.fn);
    } }, t.name)));
    if (!c) {
      egBody.append(h('button', { class: 'pp-create', onclick: () => NC.newTitleAtPlayhead() }, h('i', { html: I.type }), 'Créer un graphique'), h('div', { class: 'empty-msg' }, h('p', { class: 'muted' }, 'Sélectionnez un titre dans la séquence, utilisez l’outil Texte (T) dans le moniteur du programme ou choisissez un modèle.')), tpl);
      return;
    }
    const T = c.text;
    const E = () => { NC.engine.requestRender(); NC.renderTimeline(); };
    const live = (fn) => (v) => { fn(v); E(); };
    const ta = h('textarea', { class: 'inp eg-text', rows: 2 }, T.text);
    ta.addEventListener('input', () => { T.text = ta.value; E(); });
    ta.addEventListener('change', () => NC.commit('Modifier le texte'));
    ta.addEventListener('keydown', (e) => e.stopPropagation());
    const sc = (k, o) => NC.scrub(Object.assign({ value: T[k], onInput: live((v) => (T[k] = v)), onCommit: (v) => { T[k] = v; NC.commit('Texte'); } }, o));
    const col = (k) => NC.colorInput(T[k], live((v) => (T[k] = v)), (v) => { T[k] = v; NC.commit('Couleur'); });
    const sec = (title, ...kids) => h('div', { class: 'pp-sec' }, h('div', { class: 'pp-head' }, h('i', { html: I.chevron }), h('span', null, title), h('span', { class: 'spacer' }), h('span', { class: 'pp-wrench', html: I.wrench })), h('div', { class: 'pp-body' }, ...kids));
    const styles = { regular: 'Regular', italic: 'Italic', semibold: 'Semibold', bold: 'Bold', bolditalic: 'Bold Italic', black: 'Black' };
    const curStyle = T.weight >= 900 ? 'black' : T.weight >= 700 ? (T.italic ? 'bolditalic' : 'bold') : T.weight >= 600 ? 'semibold' : T.italic ? 'italic' : 'regular';
    const setStyle = (v) => NC.edit('Style de police', () => { T.weight = { regular: 400, italic: 400, semibold: 600, bold: 700, bolditalic: 700, black: 900 }[v]; T.italic = v === 'italic' || v === 'bolditalic'; });
    const tb = (label, on, title, fn, cls) => h('button', { class: 'pp-tb' + (on ? ' on' : '') + (cls ? ' ' + cls : ''), title, onclick: fn }, label);
    const size = h('input', { type: 'range', min: 6, max: 400, value: T.size, class: 'pp-slider' });
    const sizeVal = h('span', { class: 'pp-val' }, String(Math.round(T.size)));
    size.addEventListener('input', () => { T.size = +size.value; sizeVal.textContent = size.value; E(); });
    size.addEventListener('change', () => NC.commit('Taille de la police'));
    const alignIc = (a) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="' + { left: 'M4 6h16M4 10h10M4 14h16M4 18h10', center: 'M4 6h16M7 10h10M4 14h16M7 18h10', right: 'M4 6h16M10 10h10M4 14h16M10 18h10' }[a] + '"/></svg>';
    const aligns = h('div', { class: 'pp-aligns' }, ...['left', 'center', 'right'].map((a) => h('button', { class: 'pp-al' + (T.align === a ? ' on' : ''), html: alignIc(a), title: { left: 'Aligner à gauche', center: 'Centrer', right: 'Aligner à droite' }[a], onclick: () => NC.edit('Alignement', () => (T.align = a)) })));
    const metric = (icon, title, el) => h('div', { class: 'pp-metric', title }, h('span', { class: 'pp-mic' }, icon), el);
    const look = (k, label, ...extra) => h('div', { class: 'pp-look' }, NC.checkbox('', T[k] !== false && (k === 'fill' ? true : T[k]), (v) => NC.edit(label, () => (T[k] = v))), h('span', { class: 'pp-sw' }, ...extra.slice(0, 1)), h('span', { class: 'pp-lab' }, label), h('span', { class: 'spacer' }), ...extra.slice(1));
    egBody.append(
      h('div', { class: 'pp-layer-head' }, h('i', { html: I.type }), h('b', null, c.name || 'texte'), h('span', { class: 'spacer' }), h('span', { class: 'muted' }, '•••')),
      h('div', { class: 'pp-layers' }, h('div', { class: 'pp-layer on' }, h('i', { class: 'pp-eye', html: I.eye }), h('span', { class: 'pp-T' }, 'T'), (T.text.split('\n')[0] || 'texte').slice(0, 40))),
      sec('Texte',
        ta,
        NC.fontPicker(T.font, (v) => NC.edit('Police', () => (T.font = v))),
        h('div', { class: 'pp-stylerow' }, NC.select(styles, curStyle, setStyle)),
        h('div', { class: 'pp-stylerow' },
          tb('T', T.weight >= 700, 'Faux gras', () => NC.edit('Faux gras', () => (T.weight = T.weight >= 700 ? 400 : 700)), 'b'),
          tb('T', T.italic, 'Faux italique', () => NC.edit('Faux italique', () => (T.italic = !T.italic)), 'i'),
          tb('TT', T.caps, 'Tout en capitales', () => NC.edit('Capitales', () => { T.caps = !T.caps; if (T.caps) T.smallCaps = false; })),
          tb('Tᴛ', T.smallCaps, 'Petites capitales', () => NC.edit('Petites capitales', () => { T.smallCaps = !T.smallCaps; if (T.smallCaps) T.caps = false; })),
          tb('T¹', T.script === 'sup', 'Exposant', () => NC.edit('Exposant', () => (T.script = T.script === 'sup' ? null : 'sup'))),
          tb('T₁', T.script === 'sub', 'Indice', () => NC.edit('Indice', () => (T.script = T.script === 'sub' ? null : 'sub'))),
          tb('T', T.underline, 'Souligné', () => NC.edit('Souligné', () => (T.underline = !T.underline)), 'u')),
        h('div', { class: 'pp-sizerow' }, h('span', null, 'Taille de la police'), sizeVal),
        size,
        aligns,
        h('div', { class: 'pp-metrics' },
          metric('VA', 'Approche (interlettrage)', sc('tracking', { min: -50, max: 200 })),
          metric('A↕', 'Interligne', sc('lineHeight', { min: 0.6, max: 3, step: 0.01 })),
          metric('Aª', 'Décalage de la ligne de base', sc('baseline', { value: T.baseline || 0, min: -300, max: 300 })))),
      sec('Apparence',
        look('fill', 'Fond', col('color')),
        look('stroke', 'Contour', col('strokeColor'), sc('strokeWidth', { min: 0, max: 60 })),
        look('bg', 'Arrière-plan', col('bgColor'), sc('bgOpacity', { min: 0, max: 100, unit: '%' })),
        look('shadow', 'Ombre portée', col('shadowColor'), sc('shadowBlur', { min: 0, max: 120 }))),
      sec('Aligner et transformer',
        h('div', { class: 'pp-stylerow' },
          h('button', { class: 'btn small', onclick: () => NC.edit('Centrer horizontalement', () => { c.motion.posX.value = NC.project.settings.width / 2; c.motion.posX.keys = null; }) }, 'Centrer H'),
          h('button', { class: 'btn small', onclick: () => NC.edit('Centrer verticalement', () => { c.motion.posY.value = NC.project.settings.height / 2; c.motion.posY.keys = null; }) }, 'Centrer V'),
          h('button', { class: 'btn small', onclick: () => NC.showPanel('effectControls') }, 'Options d’effet'))),
      tpl);
  }
  NC.on('change', () => { if (!document.activeElement || !document.activeElement.classList.contains('eg-text')) renderEG(); });
  NC.on('selection', renderEG);

  /* ============================ MIXEUR ============================ */
  const mx = NC.registerPanel('mixer', 'Mixage des pistes audio');
  const mxBody = h('div', { class: 'mixer' });
  mx.el.appendChild(mxBody);
  let mxMeters = [];
  // échelle non linéaire du curseur (comme les consoles) : dB -> position 0 (haut) .. 1 (bas)
  const FP = [[15, 0], [8, 0.1], [5, 0.16], [0, 0.27], [-1, 0.3], [-4, 0.42], [-7, 0.52], [-10, 0.6], [-13, 0.67], [-16, 0.73], [-22, 0.82], [-31, 0.9], [-60, 1]];
  const db2pos = (db) => { db = NC.clamp(db, -60, 15); for (let i = 0; i < FP.length - 1; i++) { const [a, pa] = FP[i], [b, pb] = FP[i + 1]; if (db <= a && db >= b) return pa + ((a - db) / (a - b)) * (pb - pa); } return 1; };
  const pos2db = (p) => { p = NC.clamp(p, 0, 1); for (let i = 0; i < FP.length - 1; i++) { const [a, pa] = FP[i], [b, pb] = FP[i + 1]; if (p >= pa && p <= pb) return a + ((p - pa) / (pb - pa || 1)) * (b - a); } return -60; };
  const fmtDb = (v) => (v <= -59.9 ? '-∞' : (Math.round(v * 10) / 10).toFixed(1).replace('.', ','));
  function knob(obj, label) {
    const val = h('span', { class: 'mx-kval' }, fmtDb(obj.pan || 0).replace('-∞', '0,0'));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 40 40');
    svg.setAttribute('class', 'mx-knob');
    svg.innerHTML = '<circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" stroke-width="2"/><line x1="20" y1="20" x2="20" y2="6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';
    const line = svg.querySelector('line');
    const draw = () => { line.setAttribute('transform', 'rotate(' + (obj.pan || 0) * 1.35 + ' 20 20)'); val.textContent = String(Math.round(obj.pan || 0)).replace('-0', '0') + ',0'; };
    draw();
    svg.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      svg.setPointerCapture(e.pointerId);
      const y0 = e.clientY, p0 = obj.pan || 0;
      const mv = (ev) => { obj.pan = NC.clamp(Math.round(p0 + (y0 - ev.clientY)), -100, 100); draw(); };
      const up = () => { svg.removeEventListener('pointermove', mv); svg.removeEventListener('pointerup', up); NC.commit('Panoramique ' + label); };
      svg.addEventListener('pointermove', mv);
      svg.addEventListener('pointerup', up);
    });
    svg.addEventListener('dblclick', () => { obj.pan = 0; draw(); NC.commit('Panoramique ' + label); });
    return h('div', { class: 'mx-knobwrap', title: 'Panoramique (glisser verticalement, double-clic : centre)' }, h('div', { class: 'mx-knobrow' }, h('span', { class: 'mx-g' }, 'G'), svg, h('span', { class: 'mx-g' }, 'D')), val);
  }
  function fader(obj, key, label) {
    const value = h('span', { class: 'mx-db' }, fmtDb(obj[key] || 0));
    const track = h('div', { class: 'mx-ftrack' });
    const thumb = h('div', { class: 'mx-fthumb' });
    track.appendChild(thumb);
    const place = () => { thumb.style.top = db2pos(obj[key] || 0) * 100 + '%'; value.textContent = fmtDb(obj[key] || 0); };
    place();
    track.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      track.setPointerCapture(e.pointerId);
      const go = (ev) => { const r = track.getBoundingClientRect(); let v = pos2db((ev.clientY - r.top) / r.height); if (Math.abs(v) < 0.4) v = 0; obj[key] = Math.round(v * 10) / 10; place(); };
      go(e);
      const up = () => { track.removeEventListener('pointermove', go); track.removeEventListener('pointerup', up); NC.commit('Volume ' + label); };
      track.addEventListener('pointermove', go);
      track.addEventListener('pointerup', up);
    });
    track.addEventListener('dblclick', () => { obj[key] = 0; place(); NC.commit('Volume ' + label); });
    const scaleL = h('div', { class: 'mx-scale l' }, h('span', { class: 'mx-dbl' }, 'dB'), ...[15, 8, 5, 0, -1, -4, -7, -10, -13, -16, -22, -31].map((d) => h('span', { style: { top: db2pos(d) * 100 + '%' } }, String(d))), h('span', { style: { top: '100%' } }, '-∞'));
    return { el: h('div', { class: 'mx-fwrap' }, scaleL, track), value };
  }
  function meterEl(trackId) {
    const cv = h('canvas', { class: 'mx-meter', width: 14, height: 200 });
    mxMeters.push([cv, trackId]);
    const scaleR = h('div', { class: 'mx-scale r' }, ...[0, -6, -12, -18, -24, -30, -36, -42, -48, -54].map((d) => h('span', { style: { top: (-d / 54) * 100 + '%' } }, String(d))));
    return h('div', { class: 'mx-mwrap' }, cv, scaleR);
  }
  function strip(track, isMaster) {
    const obj = isMaster ? NC.project.seq.master : track;
    const label = isMaster ? 'Mix' : track.name;
    const f = fader(obj, 'volume', label);
    const idx = isMaster ? '' : 'A' + (NC.project.seq.tracks.audio.indexOf(track) + 1);
    const sel = (opts) => { const s = h('select', { class: 'mx-sel', title: 'Mode d’automatisation : les images clés de volume des clips sont lues' }); opts.forEach((o) => s.appendChild(h('option', null, o))); return s; };
    return h('div', { class: 'mx-strip' + (isMaster ? ' master' : '') },
      sel([isMaster ? 'Sortie stéréo' : 'Mix']),
      isMaster ? h('div', { class: 'mx-knobwrap empty' }) : knob(obj, label),
      sel(['Lecture']),
      isMaster ? h('div', { class: 'mx-ms' }, h('span', { class: 'muted small' }, 'Général')) : h('div', { class: 'mx-ms' },
        h('button', { class: 'mx-msb' + (track.muted ? ' on mute' : ''), title: 'Muet', onclick: () => NC.edit('Muet', () => (track.muted = !track.muted)) }, 'M'),
        h('button', { class: 'mx-msb' + (track.solo ? ' on solo' : ''), title: 'Solo', onclick: () => NC.edit('Solo', () => (track.solo = !track.solo)) }, 'S')),
      h('div', { class: 'mx-faderzone' }, f.el, meterEl(isMaster ? 'master' : track.id)),
      f.value,
      h('div', { class: 'mx-name' }, h('span', { class: 'mx-idx' }, idx), h('span', null, isMaster ? 'Mix' : (/^A\d+$/.test(track.name) ? 'Audio ' + track.name.slice(1) : track.name))));
  }
  function renderMixer() {
    mxBody.innerHTML = '';
    mxMeters = [];
    for (const t of NC.project.seq.tracks.audio) mxBody.appendChild(strip(t, false));
    mxBody.appendChild(strip(null, true));
  }
  NC.on('change', renderMixer);
  NC.on('tick', () => {
    if (!NC.isPanelVisible('mixer')) return;
    const lv = NC.engine.levels();
    for (const [cv, id] of mxMeters) {
      const db = id === 'master' ? Math.max(lv[0], lv[1]) : NC.engine.trackLevel(id);
      const x = cv.getContext('2d');
      const H = cv.height;
      x.fillStyle = '#050505'; x.fillRect(0, 0, 14, H);
      const hh = NC.clamp((db + 54) / 54, 0, 1) * H;
      const g = x.createLinearGradient(0, H, 0, 0);
      g.addColorStop(0, '#1fae4b'); g.addColorStop(0.75, '#1fae4b'); g.addColorStop(0.88, '#d8c427'); g.addColorStop(1, '#e0402e');
      x.fillStyle = g;
      x.fillRect(1, H - hh, 5, hh); x.fillRect(8, H - hh, 5, hh);
      x.fillStyle = '#d8c427'; x.fillRect(1, H - 2, 12, 2);
    }
  });

  /* ============================ HISTORIQUE ============================ */
  const hi = NC.registerPanel('history', 'Historique');
  const hiBody = h('div', { class: 'history' });
  hi.el.appendChild(hiBody);
  NC.on('history', () => {
    hiBody.innerHTML = '';
    NC.history.stack.forEach((s, i) => {
      hiBody.appendChild(h('div', { class: 'hi-item' + (i === NC.history.index ? ' cur' : '') + (i > NC.history.index ? ' future' : ''), onclick: () => NC.historyGoto(i) }, h('span', { class: 'hi-n' }, String(i)), s.label));
    });
    const cur = hiBody.querySelector('.cur');
    cur && cur.scrollIntoView({ block: 'nearest' });
  });

  /* ============================ INFOS ============================ */
  const inf = NC.registerPanel('info', 'Infos');
  const infBody = h('div', { class: 'info' });
  inf.el.appendChild(infBody);
  function renderInfo() {
    if (!NC.isPanelVisible('info')) return;
    const S = NC.project.settings;
    const rows = [];
    const c = NC.selectedClips()[0];
    if (c) {
      const m = NC.media(c.mediaId);
      rows.push(['Clip', c.gen === 'title' ? 'Titre' : c.name], ['Type', c.type === 'video' ? 'Vidéo' : 'Audio'], ['Début', NC.tc(c.start)], ['Fin', NC.tc(NC.clipEnd(c))], ['Durée', NC.tc(NC.clipDur(c))], ['Entrée source', NC.tc(c.in)], ['Sortie source', NC.tc(c.out)], ['Vitesse', Math.round(c.speed * 100) + ' %'], ['Effets', String(c.effects.length)]);
      if (m && m.width) rows.push(['Média', m.width + '×' + m.height]);
      if (NC.ui.selection.size > 1) rows.push(['Sélection', NC.ui.selection.size + ' clips']);
    }
    rows.push(['—', ''], ['Séquence', S.name], ['Format', S.width + '×' + S.height + ' • ' + S.fps + ' i/s'], ['Tête de lecture', NC.tc(NC.ui.playhead)], ['Durée totale', NC.tc(NC.seqDuration())], ['Clips', String(NC.project.seq.clips.length)]);
    infBody.innerHTML = '';
    infBody.appendChild(h('table', { class: 'props' }, ...rows.map(([a, b]) => h('tr', null, h('th', null, a), h('td', null, b)))));
  }
  NC.on('change', renderInfo); NC.on('selection', renderInfo); NC.on('time', () => !NC.engine.playing && renderInfo()); NC.on('layout', renderInfo);

  /* ============================ MARQUEURS ============================ */
  const mk = NC.registerPanel('markers', 'Marques');
  const mkBody = h('div', { class: 'markers-list' });
  mk.el.appendChild(mkBody);
  function renderMarkers() {
    mkBody.innerHTML = '';
    const ms = NC.project.seq.markers.slice().sort((a, b) => a.time - b.time);
    if (!ms.length) { mkBody.appendChild(h('div', { class: 'empty-msg' }, h('p', null, 'Aucun marqueur'), h('p', { class: 'muted' }, 'Appuyez sur M pour ajouter un marqueur à la tête de lecture.'))); return; }
    for (const m of ms) {
      mkBody.appendChild(h('div', { class: 'mk-item', onclick: () => NC.engine.seek(m.time), ondblclick: () => NC.editMarker(m) },
        h('span', { class: 'mk-dot', style: { background: m.color } }), h('span', { class: 'tc' }, NC.tc(m.time)), h('span', { class: 'mk-name' }, m.name || '(sans nom)'), h('span', { class: 'muted mk-com' }, m.comment || '')));
    }
  }
  NC.on('change', renderMarkers);
})();
