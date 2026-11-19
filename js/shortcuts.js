/* Webcraft — raccourcis clavier (personnalisables) */
(function () {
  'use strict';
  const NC = window.NC;
  const h = NC.h;
  const O = () => NC.ops;
  const srcFocused = () => NC.ui.activePanel === 'source';

  const A = []; // { id, label, cat, def: [keys], fn }
  const add = (id, label, cat, def, fn) => A.push({ id, label, cat, def, fn });

  /* --- Lecture et navigation --- */
  add('play', 'Lecture / Arrêt', 'Lecture', ['space'], () => (srcFocused() ? NC.source.toggle() : NC.engine.toggle()));
  add('shuttleL', 'Lecture avant (L, répéter pour accélérer)', 'Lecture', ['l'], () => (srcFocused() ? NC.source.shuttle(1) : NC.engine.shuttle(1)));
  add('shuttleJ', 'Lecture arrière (J, répéter pour accélérer)', 'Lecture', ['j'], () => (srcFocused() ? NC.source.shuttle(-1) : NC.engine.shuttle(-1)));
  add('stop', 'Arrêt (K)', 'Lecture', ['k'], () => (srcFocused() ? NC.source.pause() : NC.engine.pause()));
  add('stepF', 'Avancer d’une image', 'Lecture', ['arrowright'], () => (srcFocused() ? NC.source.step(1) : NC.stepFrames(1)));
  add('stepB', 'Reculer d’une image', 'Lecture', ['arrowleft'], () => (srcFocused() ? NC.source.step(-1) : NC.stepFrames(-1)));
  add('stepF5', 'Avancer de cinq images', 'Lecture', ['shift+arrowright'], () => (srcFocused() ? NC.source.step(5) : NC.stepFrames(5)));
  add('stepB5', 'Reculer de cinq images', 'Lecture', ['shift+arrowleft'], () => (srcFocused() ? NC.source.step(-5) : NC.stepFrames(-5)));
  add('home', 'Aller au début', 'Lecture', ['home'], () => (srcFocused() ? NC.source.seek(0) : NC.engine.seek(0)));
  add('end', 'Aller à la fin', 'Lecture', ['end'], () => (srcFocused() ? NC.source.seek(NC.source.duration()) : NC.engine.seek(NC.seqDuration())));
  add('prevEdit', 'Point de montage précédent', 'Lecture', ['arrowup'], () => O().gotoEdit(-1));
  add('nextEdit', 'Point de montage suivant', 'Lecture', ['arrowdown'], () => O().gotoEdit(1));
  add('loop', 'Lecture en boucle (entrée/sortie)', 'Lecture', ['ctrl+shift+l'], () => { NC.engine.loopPlayback = !NC.engine.loopPlayback; NC.toast('Boucle ' + (NC.engine.loopPlayback ? 'activée' : 'désactivée')); });

  /* --- Marquage --- */
  add('markIn', 'Marquer l’entrée', 'Marquage', ['i'], () => (srcFocused() ? NC.source.markIn() : NC.markSeqIn()));
  add('markOut', 'Marquer la sortie', 'Marquage', ['o'], () => (srcFocused() ? NC.source.markOut() : NC.markSeqOut()));
  add('gotoIn', 'Aller à l’entrée', 'Marquage', ['shift+i'], () => (srcFocused() ? NC.source.seek(NC.source.getIn()) : NC.project.seq.inPoint != null && NC.engine.seek(NC.project.seq.inPoint)));
  add('gotoOut', 'Aller à la sortie', 'Marquage', ['shift+o'], () => (srcFocused() ? NC.source.seek(NC.source.getOut()) : NC.project.seq.outPoint != null && NC.engine.seek(NC.project.seq.outPoint)));
  add('clearIO', 'Effacer entrée et sortie', 'Marquage', ['ctrl+shift+x'], () => (srcFocused() ? NC.source.clearMarks() : NC.edit('Effacer entrée/sortie', () => { NC.project.seq.inPoint = NC.project.seq.outPoint = null; })));
  add('clearIn', 'Effacer l’entrée', 'Marquage', ['ctrl+shift+i'], () => NC.edit('Effacer l’entrée', () => (NC.project.seq.inPoint = null)));
  add('clearOut', 'Effacer la sortie', 'Marquage', ['ctrl+shift+o'], () => NC.edit('Effacer la sortie', () => (NC.project.seq.outPoint = null)));
  add('markClip', 'Marquer le clip', 'Marquage', ['x'], () => O().markClip());
  add('marker', 'Ajouter un marqueur', 'Marquage', ['m'], () => O().addMarker());
  add('nextMarker', 'Marqueur suivant', 'Marquage', ['shift+m'], () => O().gotoMarker(1));
  add('prevMarker', 'Marqueur précédent', 'Marquage', ['ctrl+shift+m'], () => O().gotoMarker(-1));

  /* --- Montage --- */
  add('insert', 'Insérer (depuis la Source)', 'Montage', [','], () => NC.source.edit('insert'));
  add('overwrite', 'Écraser (depuis la Source)', 'Montage', ['.'], () => NC.source.edit('overwrite'));
  add('lift', 'Élever', 'Montage', [';'], () => O().lift());
  add('extract', 'Extraire', 'Montage', ["'"], () => O().extract());
  add('addEdit', 'Ajouter un montage (couper à la tête de lecture)', 'Montage', ['ctrl+k'], () => O().addEdit(false));
  add('addEditAll', 'Ajouter un montage à toutes les pistes', 'Montage', ['ctrl+shift+k'], () => O().addEdit(true));
  add('rippleTrimPrev', 'Raccourcir le montage précédent jusqu’à la tête de lecture', 'Montage', ['q'], () => O().rippleTrimToPlayhead('prev'));
  add('rippleTrimNext', 'Raccourcir le montage suivant jusqu’à la tête de lecture', 'Montage', ['w'], () => O().rippleTrimToPlayhead('next'));
  add('clear', 'Effacer', 'Montage', ['delete', 'backspace'], () => deleteSel(false));
  add('rippleDelete', 'Supprimer en propageant (suppression ondulée)', 'Montage', ['shift+delete', 'shift+backspace'], () => deleteSel(true));
  add('link', 'Lier / Dissocier', 'Montage', ['ctrl+l'], () => O().toggleLink());
  add('enable', 'Activer / Désactiver le clip', 'Montage', ['shift+e'], () => O().toggleEnable());
  add('speed', 'Vitesse/Durée…', 'Montage', ['ctrl+r'], () => NC.speedDialog());
  add('gain', 'Gain audio…', 'Montage', ['g'], () => NC.gainDialog());
  add('matchFrame', 'Faire correspondre l’image', 'Montage', ['f'], () => NC.matchFrame());
  add('frameHold', 'Ajouter une image fixe', 'Montage', ['shift+h'], () => { const c = NC.selectedClips().find((x) => x.type === 'video'); if (c) O().frameHold(c, false); else NC.toast('Sélectionnez un clip vidéo'); });
  add('nudgeL', 'Décaler la sélection d’une image à gauche', 'Montage', ['alt+arrowleft'], () => O().nudge(-1));
  add('nudgeR', 'Décaler la sélection d’une image à droite', 'Montage', ['alt+arrowright'], () => O().nudge(1));
  add('nudgeL5', 'Décaler de cinq images à gauche', 'Montage', ['alt+shift+arrowleft'], () => O().nudge(-5));
  add('nudgeR5', 'Décaler de cinq images à droite', 'Montage', ['alt+shift+arrowright'], () => O().nudge(5));
  add('nudgeUp', 'Déplacer la sélection vers la piste supérieure', 'Montage', ['alt+arrowup'], () => O().nudgeTrack(1));
  add('nudgeDown', 'Déplacer la sélection vers la piste inférieure', 'Montage', ['alt+arrowdown'], () => O().nudgeTrack(-1));
  add('transV', 'Appliquer la transition vidéo par défaut', 'Montage', ['ctrl+d'], () => O().applyDefaultTransitions(['video']));
  add('transA', 'Appliquer la transition audio par défaut', 'Montage', ['ctrl+shift+d'], () => O().applyDefaultTransitions(['audio']));
  add('transAV', 'Appliquer les transitions audio et vidéo par défaut', 'Montage', ['shift+d'], () => O().applyDefaultTransitions(['video', 'audio']));
  add('newTitle', 'Nouveau titre', 'Montage', ['ctrl+t'], () => NC.newTitleAtPlayhead());

  /* --- Édition --- */
  add('undo', 'Annuler', 'Édition', ['ctrl+z'], () => NC.undo());
  add('redo', 'Rétablir', 'Édition', ['ctrl+shift+z', 'ctrl+y'], () => NC.redo());
  add('cut', 'Couper', 'Édition', ['ctrl+x'], () => O().copy(true));
  add('copy', 'Copier', 'Édition', ['ctrl+c'], () => O().copy(false));
  add('paste', 'Coller', 'Édition', ['ctrl+v'], () => O().paste(false));
  add('pasteInsert', 'Coller en insertion', 'Édition', ['ctrl+shift+v'], () => O().paste(true));
  add('pasteAttr', 'Coller les attributs', 'Édition', ['ctrl+alt+v'], () => O().pasteAttributes());
  add('selectAll', 'Tout sélectionner', 'Édition', ['ctrl+a'], () => O().selectAll());
  add('deselect', 'Tout désélectionner', 'Édition', ['ctrl+shift+a', 'escape'], () => { O().deselect(); NC.renderTimeline(); });
  add('duplicate', 'Dupliquer (copier + coller à la tête de lecture)', 'Édition', ['ctrl+shift+c'], () => { O().copy(false); O().paste(false); });

  /* --- Outils --- */
  for (const t of NC.TOOLS) add('tool_' + t.id, t.label, 'Outils', [t.key], () => NC.setTool(t.id));
  add('snap', 'Magnétisme', 'Outils', ['s'], () => NC.toggleSnap());

  /* --- Affichage --- */
  add('zoomIn', 'Zoom avant (séquence)', 'Affichage', ['=', '+'], () => NC.setZoom(NC.ui.pps * 1.5));
  add('zoomOut', 'Zoom arrière (séquence)', 'Affichage', ['-'], () => NC.setZoom(NC.ui.pps / 1.5));
  add('zoomFit', 'Ajuster la séquence à la fenêtre', 'Affichage', ['\\', '*'], () => NC.zoomFit());
  add('maximize', 'Agrandir / restaurer le cadre actif', 'Affichage', ['`', '²'], () => NC.toggleMaximize());
  add('p_project', 'Panneau Projet', 'Affichage', ['shift+1'], () => NC.showPanel('project'));
  add('p_source', 'Moniteur Source', 'Affichage', ['shift+2'], () => NC.showPanel('source'));
  add('p_timeline', 'Séquence', 'Affichage', ['shift+3'], () => NC.showPanel('timeline'));
  add('p_program', 'Moniteur Programme', 'Affichage', ['shift+4'], () => NC.showPanel('program'));
  add('p_ecp', 'Options d’effet', 'Affichage', ['shift+5'], () => NC.showPanel('effectControls'));
  add('p_mixer', 'Mixeur de pistes audio', 'Affichage', ['shift+6'], () => NC.showPanel('mixer'));
  add('p_effects', 'Effets', 'Affichage', ['shift+7'], () => NC.showPanel('effects'));
  add('p_lumetri', 'Couleur Lumetri', 'Affichage', ['shift+8'], () => NC.showPanel('lumetri'));
  add('p_essential', 'Graphiques essentiels', 'Affichage', ['shift+9'], () => NC.showPanel('essential'));

  /* --- Fichier --- */
  add('import', 'Importer…', 'Fichier', ['ctrl+i'], () => NC.importDialog());
  add('save', 'Enregistrer', 'Fichier', ['ctrl+s'], () => { NC.autosave(); NC.toast('Projet enregistré dans ce navigateur'); });
  add('saveAs', 'Enregistrer une copie (.webcraft.json)', 'Fichier', ['ctrl+shift+s'], () => NC.downloadProject());
  add('export', 'Exporter le média…', 'Fichier', ['ctrl+m'], () => NC.exportDialog());
  add('exportFrame', 'Exporter l’image', 'Fichier', ['ctrl+shift+e'], () => NC.exportFrame());
  add('shortcuts', 'Raccourcis clavier…', 'Fichier', ['ctrl+alt+k'], () => NC.shortcutsDialog());

  function deleteSel(ripple) {
    if (NC.ui.activePanel === 'project') {
      const ids = NC.projectSelection();
      if (ids.length) NC.removeMedia(ids);
      return;
    }
    if (NC.ui.selTransition) {
      NC.edit('Supprimer la transition', () => { NC.project.seq.transitions = NC.project.seq.transitions.filter((t) => t.id !== NC.ui.selTransition); NC.ui.selTransition = null; });
      return;
    }
    if (NC.ui.selGap && !NC.ui.selection.size) {
      const g = NC.ui.selGap;
      NC.ui.selGap = null;
      NC.edit('Supprimer le vide', () => O().rippleDeleteGap(g));
      return;
    }
    const ids = [...NC.ui.selection];
    if (!ids.length) return;
    NC.edit(ripple ? 'Suppression ondulée' : 'Effacer', () => O().deleteClips(ids, ripple));
  }

  /* --- Correspondance des touches --- */
  let custom = {};
  try { custom = JSON.parse(localStorage.getItem('kinora.keys') || '{}'); } catch (e) {}
  const keysOf = (a) => custom[a.id] || a.def;
  let map = new Map();
  function rebuild() {
    map = new Map();
    for (const a of A) for (const k of keysOf(a)) map.set(k, a);
  }
  rebuild();

  function norm(e) {
    let k = e.key;
    if (!k) return '';
    if (e.code && /^Digit\d$/.test(e.code)) k = e.code.slice(5);
    else if (e.code && /^Numpad\d$/.test(e.code)) k = e.code.slice(6);
    k = k === ' ' ? 'space' : k.toLowerCase();
    if (['control', 'shift', 'alt', 'meta', 'altgraph', 'dead'].includes(k)) return '';
    const altGr = e.getModifierState && e.getModifierState('AltGraph');
    let ctrl = (e.ctrlKey || e.metaKey) && !altGr, alt = e.altKey && !altGr, shift = e.shiftKey;
    const printable = k.length === 1 && !/[a-z0-9]/.test(k);
    if (printable) {
      shift = false; // le caractère produit tient déjà compte de Maj
      if (ctrl && alt) { ctrl = false; alt = false; } // AltGr sur Windows
    }
    return (ctrl ? 'ctrl+' : '') + (alt ? 'alt+' : '') + (shift ? 'shift+' : '') + k;
  }

  let recording = null;
  document.addEventListener('keydown', (e) => {
    if (recording) return;
    const t = e.target;
    const typing = t && (t.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'color', 'button'].includes(t.type) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    if (typing) { if (e.key === 'Escape') t.blur(); return; }
    if (document.getElementById('modal-root').children.length) return;
    const k = norm(e);
    if (!k) return;
    const a = map.get(k);
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    document.getElementById('ctx-root').innerHTML = '';
    try { a.fn(); } catch (err) { console.error(err); }
  });
  // touches J/K/L : relâcher K ne fait rien de spécial

  NC.shortcuts = {
    actions: A,
    keyOf: (id) => { const a = A.find((x) => x.id === id); return a ? keysOf(a)[0] : null; },
    run: (id) => { const a = A.find((x) => x.id === id); a && a.fn(); },
    norm,
  };

  /* --- Boîte de dialogue de personnalisation --- */
  NC.shortcutsDialog = function () {
    const q = h('input', { class: 'inp search', placeholder: 'Rechercher une commande ou une touche…' });
    const list = h('div', { class: 'kb-list' });
    function render() {
      list.innerHTML = '';
      const f = q.value.toLowerCase();
      const cats = {};
      for (const a of A) {
        const keys = keysOf(a);
        if (f && !a.label.toLowerCase().includes(f) && !keys.some((k) => NC.prettyKey(k).toLowerCase().includes(f))) continue;
        (cats[a.cat] = cats[a.cat] || []).push(a);
      }
      for (const c in cats) {
        list.appendChild(h('div', { class: 'kb-cat' }, c));
        for (const a of cats[c]) {
          const chips = keysOf(a).map((k) => h('span', { class: 'kchip' + (A.some((o) => o !== a && keysOf(o).includes(k)) ? ' conflict' : '') }, NC.prettyKey(k), h('button', { class: 'kx', title: 'Retirer', onclick: () => { custom[a.id] = keysOf(a).filter((x) => x !== k); save(); } }, '×')));
          const addB = h('button', { class: 'kadd', title: 'Ajouter un raccourci' }, '+');
          addB.onclick = () => {
            addB.textContent = 'Appuyez sur une touche…';
            addB.classList.add('rec');
            recording = (e) => {
              e.preventDefault(); e.stopPropagation();
              const k = norm(e);
              if (!k) return;
              document.removeEventListener('keydown', recording, true);
              recording = null;
              if (k === 'escape') return render();
              for (const o of A) if (o !== a && keysOf(o).includes(k)) custom[o.id] = keysOf(o).filter((x) => x !== k);
              custom[a.id] = [...new Set([...keysOf(a), k])];
              save();
            };
            document.addEventListener('keydown', recording, true);
          };
          list.appendChild(h('div', { class: 'kb-row' }, h('span', { class: 'kb-label' }, a.label), h('span', { class: 'kb-keys' }, ...chips, addB)));
        }
      }
    }
    function save() {
      try { localStorage.setItem('kinora.keys', JSON.stringify(custom)); } catch (e) {}
      rebuild();
      render();
    }
    q.addEventListener('input', render);
    q.addEventListener('keydown', (e) => e.stopPropagation());
    render();
    NC.modal({
      title: 'Raccourcis clavier',
      wide: true,
      cls: 'kb-modal',
      body: h('div', null, h('p', { class: 'muted' }, 'Les raccourcis suivent les conventions des logiciels de montage professionnels (J/K/L, I/O, Ctrl+K, Q/W…). Cliquez sur + pour ajouter une touche, × pour la retirer. Les touches en conflit sont réattribuées.'), q, list),
      buttons: [{ label: 'Rétablir les valeurs par défaut', action: () => { custom = {}; save(); return false; } }, { label: 'Fermer', primary: true }],
      onClose: () => { if (recording) { document.removeEventListener('keydown', recording, true); recording = null; } },
    });
  };
})();
