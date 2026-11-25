/* Webcut — panneau Texte : Transcription / Sous-titres / Graphiques, piste de sous-titres */
(function () {
  'use strict';
  const NC = window.NC;
  const h = NC.h, I = NC.I;

  const seq = () => NC.project.seq;
  const caps = () => (seq().captions = seq().captions || []);
  const style = () => (seq().captionStyle = Object.assign({ size: 54, color: '#ffffff', bg: true, bgColor: '#000000', bgOpacity: 70, pos: 88, font: 'Inter, Segoe UI, Arial, sans-serif', visible: true }, seq().captionStyle || {}));

  /* --- rendu dans le programme --- */
  NC.activeCaption = (t) => caps().find((c) => t >= c.start && t < c.end);
  NC.drawCaptions = function (ctx, t, r) {
    const st = style();
    if (!st.visible || !seq().captions || !seq().captions.length) return;
    const c = NC.activeCaption(t);
    if (!c || !c.text.trim()) return;
    const S = NC.project.settings;
    ctx.save();
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.font = '600 ' + st.size + 'px ' + st.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = c.text.split('\n');
    const lh = st.size * 1.25;
    const y0 = (S.height * st.pos) / 100 - ((lines.length - 1) * lh) / 2;
    lines.forEach((l, i) => {
      const y = y0 + i * lh;
      const w = ctx.measureText(l).width;
      if (st.bg) {
        ctx.globalAlpha = st.bgOpacity / 100;
        ctx.fillStyle = st.bgColor;
        ctx.fillRect(S.width / 2 - w / 2 - st.size * 0.35, y - lh / 2, w + st.size * 0.7, lh);
        ctx.globalAlpha = 1;
      } else { ctx.shadowColor = 'rgba(0,0,0,.85)'; ctx.shadowBlur = st.size * 0.2; }
      ctx.fillStyle = st.color;
      ctx.fillText(l, S.width / 2, y);
    });
    ctx.restore();
  };

  /* --- SRT / VTT --- */
  function parseTime(s) {
    const m = s.trim().replace(',', '.').match(/(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)/);
    if (!m) return null;
    return (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3];
  }
  function parseSubs(text) {
    const out = [];
    const blocks = text.replace(/\r/g, '').split(/\n\s*\n/);
    for (const b of blocks) {
      const lines = b.split('\n').filter((l) => l.trim() !== '');
      const ti = lines.findIndex((l) => l.includes('-->'));
      if (ti < 0) continue;
      const [a, z] = lines[ti].split('-->');
      const start = parseTime(a), end = parseTime(z.split(' ').filter(Boolean)[0] || z);
      if (start == null || end == null) continue;
      out.push({ id: NC.uid('cap'), start, end, text: lines.slice(ti + 1).join('\n').replace(/<[^>]+>/g, '') });
    }
    return out;
  }
  function fmtSrt(t) {
    const ms = Math.round(t * 1000), hh = Math.floor(ms / 3600000), mm = Math.floor(ms / 60000) % 60, ss = Math.floor(ms / 1000) % 60, x = ms % 1000;
    const p = (n, k) => String(n).padStart(k || 2, '0');
    return p(hh) + ':' + p(mm) + ':' + p(ss) + ',' + p(x, 3);
  }
  NC.importSubtitles = function () {
    NC.pickFiles('.srt,.vtt,.txt', false, async (files) => {
      const f = files[0];
      if (!f) return;
      const list = parseSubs(await f.text());
      if (!list.length) return NC.alert('Importer des sous-titres', 'Aucun sous-titre lisible dans ce fichier (formats acceptés : SRT et WebVTT).');
      NC.edit('Importer des sous-titres', () => { seq().captions = caps().concat(list).sort((a, b) => a.start - b.start); });
      NC.toast(list.length + ' sous-titre(s) importé(s)');
      NC.showPanel('textPanel');
    });
  };
  NC.exportSubtitles = function () {
    if (!caps().length) return NC.toast('Aucun sous-titre à exporter');
    const srt = caps().map((c, i) => (i + 1) + '\n' + fmtSrt(c.start) + ' --> ' + fmtSrt(c.end) + '\n' + c.text + '\n').join('\n');
    // l'hébergement claude.ai n'accepte pas l'extension .srt : on enregistre en .txt (contenu SRT)
    const hosted = !!(window.claude && window.claude.use);
    NC.downloadBlob(new Blob([srt], { type: 'text/plain' }), NC.safeName(NC.project.settings.name) + (hosted ? '.srt.txt' : '.srt'));
  };
  NC.addCaption = function (t, text) {
    t = NC.snapToFrame(t != null ? t : NC.ui.playhead);
    const next = caps().filter((c) => c.start > t).sort((a, b) => a.start - b.start)[0];
    const end = Math.min(t + 3, next ? next.start : Infinity);
    if (end - t < NC.frame() * 2 || NC.activeCaption(t)) return NC.toast('Un sous-titre occupe déjà cette position');
    let c;
    NC.edit('Ajouter un sous-titre', () => { c = { id: NC.uid('cap'), start: t, end, text: text || 'Nouveau sous-titre' }; caps().push(c); caps().sort((a, b) => a.start - b.start); });
    selCap = c.id;
    NC.showPanel('textPanel');
    return c;
  };

  /* --- panneau --- */
  const p = NC.registerPanel('textPanel', 'Texte');
  const body = h('div', { class: 'tx-body' });
  p.el.appendChild(body);
  let tab = 'captions', q = '', selCap = null, typing = false;

  function render() {
    if (typing) return;
    body.innerHTML = '';
    body.appendChild(h('div', { class: 'es-tabs tx-tabs' }, ...[['transcript', 'Transcription'], ['captions', 'Sous-titres'], ['graphics', 'Graphiques']].map(([k, l]) => h('button', { class: 'es-tab' + (tab === k ? ' on' : ''), onclick: () => { tab = k; render(); } }, l))));
    if (tab === 'transcript') {
      body.appendChild(h('div', { class: 'tx-empty' },
        h('b', null, 'Transcription non disponible'),
        h('p', { class: 'muted' }, 'La transcription automatique de la parole demande un service de reconnaissance vocale en ligne, que Webcut n’utilise pas : vos médias restent sur votre ordinateur.'),
        h('p', { class: 'muted' }, 'Importez une transcription au format SRT ou WebVTT, ou saisissez les sous-titres à la main.'),
        h('button', { class: 'pill', onclick: NC.importSubtitles }, h('span', { html: I.export, class: 'pill-ic' }), 'Importer des sous-titres du fichier')));
      return;
    }
    if (tab === 'graphics') {
      const titles = seq().clips.filter((c) => c.gen === 'title').sort((a, b) => a.start - b.start);
      if (!titles.length) {
        body.appendChild(h('div', { class: 'tx-empty' }, h('b', null, 'Aucun graphique'), h('p', { class: 'muted' }, 'Les calques de texte de la séquence apparaîtront ici.'), h('button', { class: 'pill primary', onclick: () => NC.newTitleAtPlayhead() }, 'Nouveau calque de texte')));
        return;
      }
      for (const c of titles) {
        const row = h('div', { class: 'tx-item' + (NC.ui.selection.has(c.id) ? ' on' : '') }, h('div', { class: 'tx-tc' }, NC.tc(c.start) + '  →  ' + NC.tc(NC.clipEnd(c))), h('div', { class: 'tx-text' }, c.text.text));
        row.onclick = () => { NC.ui.selection.clear(); NC.ui.selection.add(c.id); NC.engine.seek(c.start); NC.emit('selection'); };
        row.ondblclick = () => NC.showPanel('essential');
        body.appendChild(row);
      }
      return;
    }
    // sous-titres
    const list = caps();
    const st = style();
    const more = h('button', { class: 'tbtn', title: 'Options', onclick: (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      NC.contextMenu(r.left - 180, r.bottom, [
        { label: 'Importer des sous-titres du fichier…', action: NC.importSubtitles },
        { label: 'Exporter au format SRT', disabled: !list.length, action: NC.exportSubtitles },
        '-',
        { label: 'Afficher les sous-titres dans le programme', checked: st.visible, action: () => NC.edit('Afficher les sous-titres', () => (st.visible = !st.visible)) },
        { label: 'Style des sous-titres…', action: styleDialog },
        '-',
        { label: 'Supprimer tous les sous-titres', disabled: !list.length, action: () => NC.confirm('Supprimer les sous-titres', 'Supprimer les ' + list.length + ' sous-titres ?', () => NC.edit('Supprimer les sous-titres', () => (seq().captions = []))) },
      ]);
    } }, '•••');
    const search = h('input', { class: 'inp search', placeholder: 'Rechercher', value: q });
    search.addEventListener('input', () => { q = search.value.toLowerCase(); renderList(); });
    search.addEventListener('keydown', (e) => e.stopPropagation());
    body.appendChild(h('div', { class: 'tx-toolbar' }, h('span', { class: 'pj-search' }, h('i', { html: I.search }), search), h('button', { class: 'tbtn', html: I.plus, title: 'Ajouter un sous-titre à la tête de lecture', onclick: () => NC.addCaption() }), h('span', { class: 'spacer' }), more));
    const listEl = h('div', { class: 'tx-list' });
    body.appendChild(listEl);
    function renderList() {
      listEl.innerHTML = '';
      if (!list.length) {
        listEl.appendChild(h('div', { class: 'tx-empty' }, h('p', null, 'Aucun contenu de sous-titre trouvé'),
          h('button', { class: 'pill', onclick: () => NC.addCaption(NC.ui.playhead, 'Nouveau sous-titre') }, 'Créer une piste de sous-titres'),
          h('button', { class: 'pill', onclick: NC.importSubtitles }, 'Importer des sous-titres du fichier')));
        return;
      }
      for (const c of list) {
        if (q && !c.text.toLowerCase().includes(q)) continue;
        const ta = h('textarea', { class: 'tx-edit', rows: Math.max(1, c.text.split('\n').length) }, c.text);
        ta.addEventListener('focus', () => { selCap = c.id; NC.engine.seek(c.start); });
        ta.addEventListener('input', () => { typing = true; c.text = ta.value; NC.engine.requestRender(); });
        ta.addEventListener('change', () => { typing = false; NC.commit('Modifier le sous-titre'); });
        ta.addEventListener('blur', () => { typing = false; });
        ta.addEventListener('keydown', (e) => e.stopPropagation());
        const del = h('button', { class: 'icon-btn', html: I.trash, title: 'Supprimer', onclick: () => NC.edit('Supprimer le sous-titre', () => (seq().captions = caps().filter((x) => x !== c))) });
        const row = h('div', { class: 'tx-item' + (selCap === c.id || NC.activeCaption(NC.ui.playhead) === c ? ' on' : '') },
          h('div', { class: 'tx-tc' }, h('span', { onclick: () => NC.engine.seek(c.start) }, NC.tc(c.start)), ' → ', h('span', { onclick: () => NC.engine.seek(c.end) }, NC.tc(c.end)), h('span', { class: 'spacer' }), del), ta);
        listEl.appendChild(row);
      }
    }
    renderList();
  }
  function styleDialog() {
    const st = style();
    const size = h('input', { class: 'inp num', type: 'number', value: st.size, min: 12, max: 200 });
    const col = h('input', { type: 'color', class: 'color-inp', value: st.color });
    const bg = h('input', { type: 'checkbox', checked: st.bg });
    const bgc = h('input', { type: 'color', class: 'color-inp', value: st.bgColor });
    const pos = h('input', { type: 'range', min: 10, max: 95, value: st.pos });
    NC.modal({ title: 'Style des sous-titres', body: h('div', { class: 'form' },
      h('div', { class: 'field' }, h('span', null, 'Taille'), size), h('div', { class: 'field' }, h('span', null, 'Couleur du texte'), col),
      h('label', { class: 'chk' }, bg, h('span', null, 'Arrière-plan'), bgc), h('div', { class: 'field' }, h('span', null, 'Position verticale'), pos)),
    buttons: [{ label: 'Annuler' }, { label: 'OK', primary: true, action: () => NC.edit('Style des sous-titres', () => Object.assign(st, { size: +size.value || 54, color: col.value, bg: bg.checked, bgColor: bgc.value, pos: +pos.value })) }] });
  }
  NC.on('change', render);
  NC.on('selection', () => tab === 'graphics' && render());
  NC.on('time', () => { if (tab !== 'captions' || typing || NC.engine.playing) return; const a = NC.activeCaption(NC.ui.playhead); NC.$$('.tx-item', body).forEach((el, i) => el.classList.toggle('on', caps()[i] === a)); });
  p.onShow = render;
  render();
})();
