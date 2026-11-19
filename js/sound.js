/* Webcut — panneau « Amélioration essentielle de l'audio » (balises Dialogue / Musique / Effets sonores / Ambiance) */
(function () {
  'use strict';
  const NC = window.NC;
  const h = NC.h, I = NC.I;

  const TAGS = {
    dialogue: { label: 'Dialogue', icon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 4a5 5 0 015 5v2a5 5 0 01-3 4.6V19H6v-3.4A5 5 0 014 11V9a5 5 0 015-5z"/><path d="M17 8a5 5 0 010 8M19.5 6a8 8 0 010 12" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>' },
    music: { label: 'Musique', icon: I.music },
    sfx: { label: 'Effets sonores', icon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 6.2L20 6l-4.2 5 4.2 5-6.2-2.2L12 22l-1.8-8.2L4 16l4.2-5L4 6l6.2 2.2z"/></svg>' },
    ambiance: { label: 'Ambiance', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 19c8 0 14-6 14-14-8 0-14 6-14 14z"/><path d="M5 19l8-8"/></svg>' },
  };
  NC.AUDIO_TAGS = TAGS;

  const defaults = () => ({
    loud: { on: true, gain: 0, lufs: null },
    repair: { on: false, noise: 0, rumble: 0, hum: 0, deess: 0 },
    enhance: { on: false, amount: 5 },
    duck: { on: false, amount: -15, fade: 0.8, sens: 5 },
    clipVol: { on: false, db: 0 },
  });
  const PRESETS = {
    dialogue: {
      '(Par défaut)': {},
      'Voix claire': { repair: { on: true, noise: 30, rumble: 40, hum: 0, deess: 20 }, enhance: { on: true, amount: 6 } },
      'Podcast': { repair: { on: true, noise: 20, rumble: 50, hum: 0, deess: 30 }, enhance: { on: true, amount: 8 } },
      'Voix lointaine (rapprocher)': { enhance: { on: true, amount: 10 }, repair: { on: true, noise: 10, rumble: 60, hum: 0, deess: 0 } },
      'Entretien en extérieur': { repair: { on: true, noise: 50, rumble: 80, hum: 0, deess: 20 }, enhance: { on: true, amount: 5 } },
    },
    music: { '(Par défaut)': {}, 'Musique de fond (atténuée)': { duck: { on: true, amount: -18, fade: 1, sens: 5 }, clipVol: { on: true, db: -6 } }, 'Musique en avant': { clipVol: { on: true, db: 2 } } },
    sfx: { '(Par défaut)': {}, 'Effet discret': { clipVol: { on: true, db: -8 } }, 'Effet percutant': { clipVol: { on: true, db: 3 } } },
    ambiance: { '(Par défaut)': {}, 'Ambiance douce': { clipVol: { on: true, db: -12 } } },
  };

  /* --- effets audio générés pour le moteur --- */
  NC.esEffects = function (c) {
    const a = c.audio;
    if (!a || !a.tag || !a.es) return [];
    const es = a.es, out = [];
    const fx = (id, type, params) => out.push({ id: 'es_' + id, type, enabled: true, params });
    if (a.tag === 'dialogue' && es.repair && es.repair.on) {
      if (es.repair.rumble > 0) fx('rumble', 'highpass', { freq: 40 + es.repair.rumble * 1.4 });
      if (es.repair.hum > 0) fx('hum', 'biquad', { kind: 'notch', freq: 50, q: 2 + es.repair.hum / 8, db: 0 });
      if (es.repair.noise > 0) fx('noise', 'biquad', { kind: 'lowpass', freq: 16000 - es.repair.noise * 95, q: 0.7, db: 0 });
      if (es.repair.deess > 0) fx('deess', 'biquad', { kind: 'highshelf', freq: 6500, q: 0.7, db: -es.repair.deess * 0.12 });
    }
    if (a.tag === 'dialogue' && es.enhance && es.enhance.on) {
      const m = es.enhance.amount;
      fx('presence', 'biquad', { kind: 'peaking', freq: 3000, q: 0.9, db: m * 0.6 });
      fx('body', 'biquad', { kind: 'lowshelf', freq: 160, q: 0.7, db: -m * 0.3 });
      fx('comp', 'compressor', { threshold: -16 - m, ratio: 2 + m * 0.3, makeup: m * 0.35 });
    }
    if (es.loud && es.loud.on && es.loud.gain) fx('loud', 'gain', { db: es.loud.gain });
    if (es.clipVol && es.clipVol.on && es.clipVol.db) fx('vol', 'gain', { db: es.clipVol.db });
    return out;
  };

  /* --- mesures --- */
  function measure(c) {
    const m = NC.media(c.mediaId);
    if (!m || !m.peaks) return null;
    const a = Math.floor(c.in * 100), b = Math.min(m.peaks.length, Math.ceil(c.out * 100));
    let sum = 0, n = 0;
    for (let i = a; i < b; i++) { sum += m.peaks[i] * m.peaks[i]; n++; }
    if (!n) return null;
    return NC.gainToDb(Math.sqrt(sum / n)) - 6; // estimation de l'intensité (≈ LUFS)
  }
  const TARGET = { dialogue: -23, music: -25, sfx: -24, ambiance: -30 };
  function autoMatch(clips) {
    NC.edit('Correspondance automatique de l’intensité', () => {
      for (const c of clips) {
        const l = measure(c);
        if (l == null) continue;
        const es = ensure(c);
        es.loud.on = true;
        es.loud.gain = Math.round(NC.clamp(TARGET[c.audio.tag] - l, -24, 24) * 10) / 10;
        es.loud.lufs = TARGET[c.audio.tag];
      }
    });
    NC.toast('Intensité sonore ajustée');
  }
  function generateDucking(clips) {
    const seq = NC.project.seq;
    const dialog = seq.clips.filter((c) => c.type === 'audio' && c.audio.tag === 'dialogue' && c.enabled);
    if (!dialog.length) return NC.toast('Aucun clip balisé « Dialogue » dans la séquence');
    let ivs = dialog.map((c) => [c.start, NC.clipEnd(c)]).sort((x, y) => x[0] - y[0]);
    const merged = [];
    for (const iv of ivs) { const l = merged[merged.length - 1]; if (l && iv[0] <= l[1] + 0.5) l[1] = Math.max(l[1], iv[1]); else merged.push(iv.slice()); }
    NC.edit('Générer des images clés d’atténuation', () => {
      for (const c of clips) {
        const d = ensure(c).duck, base = c.audio.volume.keys ? c.audio.volume.keys[0].v : c.audio.volume.value;
        const dur = NC.clipDur(c), fade = Math.max(0.05, d.fade);
        const ivs2 = merged.map(([a0, b0]) => [a0 - c.start, b0 - c.start]).filter(([a, b]) => b > -fade && a < dur + fade);
        // niveau à l'instant t : atténué dans les zones de dialogue, rampes de fondu autour
        const level = (t) => {
          let k = 0;
          for (const [a, b] of ivs2) {
            if (t >= a && t <= b) k = 1;
            else if (t < a && t > a - fade) k = Math.max(k, 1 - (a - t) / fade);
            else if (t > b && t < b + fade) k = Math.max(k, 1 - (t - b) / fade);
          }
          return Math.round((base + d.amount * k) * 10) / 10;
        };
        const ts = new Set([0, dur]);
        for (const [a, b] of ivs2) [a - fade, a, b, b + fade].forEach((t) => t > 0 && t < dur && ts.add(t));
        const uniq = [...ts].sort((x, y) => x - y).map((t) => ({ t: NC.snapToFrame(t), v: level(t), ease: 'ease' })).filter((k, i, arr) => !i || k.t > arr[i - 1].t + 1e-6);
        c.audio.volume.keys = uniq.length > 1 ? uniq : null;
      }
    });
    NC.toast('Images clés d’atténuation générées');
  }
  function ensure(c) {
    if (!c.audio.es) c.audio.es = defaults();
    const d = defaults();
    for (const k in d) if (!c.audio.es[k]) c.audio.es[k] = d[k];
    return c.audio.es;
  }
  function targets() {
    const out = new Set();
    for (const c of NC.selectedClips()) {
      if (c.type === 'audio') out.add(c);
      else NC.linked(c).forEach((l) => l.type === 'audio' && out.add(l));
    }
    return [...out];
  }

  /* --- panneau --- */
  const p = NC.registerPanel('essentialSound', 'Amélioration essentielle de l’audio');
  const body = h('div', { class: 'es-body' });
  p.el.appendChild(body);
  let tab = 'edit';
  const open = new Set(['loud', 'repair', 'enhance', 'duck', 'clipVol']);
  let live = false;

  function slider(label, val, min, max, step, fmt, onInput, onCommit, ends) {
    const v = h('span', { class: 'es-val' }, fmt(val));
    const r = h('input', { type: 'range', min, max, step, value: val, class: 'es-range' });
    r.addEventListener('input', () => { live = true; v.textContent = fmt(+r.value); onInput(+r.value); NC.engine.requestRender(); });
    r.addEventListener('change', () => { live = false; onCommit(+r.value); });
    return h('div', { class: 'es-slider' }, h('div', { class: 'es-sl-top' }, h('span', null, label), v), r, ends ? h('div', { class: 'es-ends' }, h('span', null, ends[0]), h('span', null, ends[1])) : null);
  }
  function toggle(on, fn) {
    const t = h('button', { class: 'toggle' + (on ? ' on' : ''), role: 'switch', 'aria-checked': on ? 'true' : 'false' }, h('span'));
    t.onclick = (e) => { e.stopPropagation(); fn(!on); };
    return t;
  }
  function section(key, title, on, setOn, ...kids) {
    const isOpen = open.has(key);
    const head = h('div', { class: 'es-sec-head' + (isOpen ? ' open' : '') }, h('i', { html: I.chevron }), h('span', null, title), h('span', { class: 'spacer' }), setOn ? toggle(on, setOn) : null);
    head.onclick = () => { isOpen ? open.delete(key) : open.add(key); render(); };
    return h('div', { class: 'es-sec' + (setOn && !on ? ' off' : '') }, head, isOpen ? h('div', { class: 'es-sec-body' }, ...kids) : null);
  }

  function render() {
    if (live) return;
    body.innerHTML = '';
    body.appendChild(h('div', { class: 'es-tabs' }, ...[['browse', 'Parcourir'], ['edit', 'Modifier']].map(([k, l]) => h('button', { class: 'es-tab' + (tab === k ? ' on' : ''), onclick: () => { tab = k; render(); } }, l))));
    const clips = targets();
    if (tab === 'browse') {
      body.appendChild(h('div', { class: 'es-title' }, 'Paramètres prédéfinis'));
      for (const tg in PRESETS) {
        body.appendChild(h('div', { class: 'es-browse-cat' }, h('i', { html: TAGS[tg].icon }), TAGS[tg].label));
        for (const name in PRESETS[tg]) {
          if (name === '(Par défaut)') continue;
          body.appendChild(h('button', { class: 'es-browse-item', disabled: !clips.length, title: clips.length ? 'Appliquer aux clips sélectionnés' : 'Sélectionnez des clips audio', onclick: () => applyPreset(clips, tg, name) }, name));
        }
      }
      return;
    }
    if (!clips.length) {
      body.append(h('div', { class: 'es-title' }, 'Aucune sélection'),
        h('div', { class: 'es-field dim' }, h('span', null, 'Paramètre prédéfini :'), h('select', { class: 'inp', disabled: true })),
        h('div', { class: 'es-empty' }, h('div', { class: 'es-wave', html: '<svg viewBox="0 0 48 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 12v8M10 6v20M16 10v12M22 2v28M28 8v16M34 4v24M40 11v10M45 14v4"/></svg>' }),
          h('b', null, 'Sélectionner des clips avec la balise :'),
          h('div', { class: 'es-tagbtns' }, ...Object.entries(TAGS).map(([k, t]) => {
            const has = NC.project.seq.clips.some((c) => c.type === 'audio' && c.audio.tag === k);
            return h('button', { class: 'es-tagbtn', disabled: !has, title: has ? 'Sélectionner tous les clips « ' + t.label + ' »' : 'Aucun clip avec cette balise', onclick: () => {
              NC.ui.selection.clear();
              NC.project.seq.clips.forEach((c) => c.type === 'audio' && c.audio.tag === k && NC.ui.selection.add(c.id));
              NC.emit('selection');
            } }, h('i', { html: t.icon }), t.label);
          }))));
      return;
    }
    const tagsUsed = new Set(clips.map((c) => c.audio.tag || null));
    const title = clips.length > 1 ? 'Plusieurs clips sélectionnés' : clips[0].name;
    body.appendChild(h('div', { class: 'es-title' }, title));
    if (tagsUsed.size !== 1 || tagsUsed.has(null)) {
      body.appendChild(h('div', { class: 'es-assign' }, h('p', { class: 'muted' }, 'Indiquez le type d’audio pour afficher les outils adaptés :'),
        h('div', { class: 'es-tagbtns big' }, ...Object.entries(TAGS).map(([k, t]) => h('button', { class: 'es-tagbtn', onclick: () => NC.edit('Type d’audio : ' + t.label, () => clips.forEach((c) => { c.audio.tag = k; ensure(c); })) }, h('i', { html: t.icon }), t.label)))));
      return;
    }
    const tag = [...tagsUsed][0];
    const c0 = clips[0], es0 = ensure(c0);
    const set = (path, v) => clips.forEach((c) => { const es = ensure(c); const [a, b] = path.split('.'); es[a][b] = v; });
    const setC = (label, path) => (v) => NC.edit(label, () => set(path, v));
    const presetSel = NC.select(Object.fromEntries(Object.keys(PRESETS[tag]).map((k) => [k, k])), '(Par défaut)', (v) => applyPreset(clips, tag, v));
    body.append(
      h('div', { class: 'es-typerow' }, h('i', { html: TAGS[tag].icon }), h('span', null, TAGS[tag].label), h('span', { class: 'spacer' }), h('button', { class: 'es-btn', onclick: () => NC.edit('Effacer le type d’audio', () => clips.forEach((c) => { delete c.audio.tag; delete c.audio.es; })) }, 'Effacer le type d’audio')),
      h('div', { class: 'es-field' }, h('span', null, 'Paramètre prédéfini :'), h('div', { class: 'es-presetrow' }, presetSel)));
    const lufsTxt = es0.loud.lufs != null ? 'Ajustement à ' + es0.loud.lufs + ' LUFS (' + (es0.loud.gain > 0 ? '+' : '') + String(es0.loud.gain).replace('.', ',') + ' dB)' : 'Pas encore mesurée';
    body.appendChild(section('loud', 'Intensité sonore', es0.loud.on, setC('Intensité sonore', 'loud.on'),
      h('button', { class: 'es-btn', onclick: () => autoMatch(clips) }, 'Correspondance automatique'),
      h('div', { class: 'muted small' }, lufsTxt)));
    if (tag === 'dialogue') {
      const r = es0.repair;
      const rs = (label, key) => slider(label, r[key], 0, 100, 1, (v) => String(v), (v) => set('repair.' + key, v), (v) => { set('repair.' + key, v); NC.commit('Réparer : ' + label); });
      body.appendChild(section('repair', 'Réparer', r.on, setC('Réparer', 'repair.on'),
        rs('Réduire le bruit', 'noise'), rs('Réduire le grondement', 'rumble'), rs('Supprimer le bourdonnement (50 Hz)', 'hum'), rs('Atténuer les sifflantes', 'deess')));
      body.appendChild(section('enhance', 'Optimiser la parole', es0.enhance.on, setC('Optimiser la parole', 'enhance.on'),
        h('button', { class: 'es-btn', onclick: () => NC.edit('Accentuer', () => { set('enhance.on', true); set('enhance.amount', 8); }) }, 'Accentuer'),
        slider('Quantité de mixage :', es0.enhance.amount, 0, 10, 0.1, (v) => v.toFixed(1).replace('.', ','), (v) => set('enhance.amount', v), (v) => { set('enhance.amount', v); NC.commit('Quantité de mixage'); }, ['Moins', 'Plus'])));
    }
    if (tag === 'music') {
      const d = es0.duck;
      body.appendChild(section('duck', 'Atténuation (ducking)', d.on, setC('Atténuation', 'duck.on'),
        h('div', { class: 'es-field' }, h('span', null, 'Atténuer face à :'), h('div', { class: 'es-tagbtns' }, h('span', { class: 'es-tagbtn on' }, h('i', { html: TAGS.dialogue.icon }), 'Dialogue'))),
        slider('Sensibilité', d.sens, 0, 10, 0.1, (v) => v.toFixed(1).replace('.', ','), (v) => set('duck.sens', v), (v) => { set('duck.sens', v); NC.commit('Sensibilité'); }),
        slider('Réduire de', d.amount, -40, 0, 0.5, (v) => v.toFixed(1).replace('.', ',') + ' dB', (v) => set('duck.amount', v), (v) => { set('duck.amount', v); NC.commit('Atténuation'); }),
        slider('Fondus', d.fade, 0.05, 3, 0.05, (v) => v.toFixed(2).replace('.', ',') + ' s', (v) => set('duck.fade', v), (v) => { set('duck.fade', v); NC.commit('Fondus'); }),
        h('button', { class: 'es-btn', disabled: !d.on, onclick: () => generateDucking(clips) }, 'Générer des images clés')));
    }
    const cv = es0.clipVol;
    body.appendChild(h('div', { class: 'es-clipvol' + (cv.on ? '' : ' off') },
      h('div', { class: 'es-cv-top' }, toggle(cv.on, setC('Volume de l’élément', 'clipVol.on')), h('span', null, 'Volume de l’élément'), h('span', { class: 'spacer' }), h('span', { class: 'es-val blue' }, cv.db.toFixed(1).replace('.', ',') + ' dB')),
      (() => { const r = h('input', { type: 'range', min: -30, max: 15, step: 0.1, value: cv.db, class: 'es-range', disabled: !cv.on }); r.addEventListener('input', () => { live = true; set('clipVol.db', +r.value); r.parentElement.querySelector('.es-val').textContent = (+r.value).toFixed(1).replace('.', ',') + ' dB'; }); r.addEventListener('change', () => { live = false; NC.commit('Volume de l’élément'); }); r.addEventListener('dblclick', () => NC.edit('Volume de l’élément', () => set('clipVol.db', 0))); return r; })()));
  }
  function applyPreset(clips, tag, name) {
    const pr = PRESETS[tag][name];
    if (!pr) return;
    NC.edit('Paramètre prédéfini : ' + name, () => clips.forEach((c) => {
      c.audio.tag = tag;
      const es = defaults();
      for (const k in pr) Object.assign(es[k], pr[k]);
      es.loud = (c.audio.es && c.audio.es.loud) || es.loud;
      c.audio.es = es;
    }));
    NC.toast(name + ' appliqué à ' + clips.length + ' clip(s)');
  }
  NC.on('change', render);
  NC.on('selection', render);
  p.onShow = render;
  render();
})();
