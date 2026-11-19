/* Webcut — opérations de montage */
(function () {
  'use strict';
  const NC = window.NC;
  const O = (NC.ops = {});
  const EPS = () => 0.5 / NC.fps();

  /* ---------- Aides images clés ---------- */
  function forEachParam(c, fn) {
    const groups = [c.motion, c.opacity, c.audio].filter(Boolean);
    for (const g of groups) for (const k in g) if (g[k] && typeof g[k] === 'object' && 'value' in g[k]) fn(g[k]);
    for (const fx of c.effects) for (const k in fx.params) { const p = fx.params[k]; if (p && typeof p === 'object' && 'value' in p) fn(p); }
  }
  O.shiftKeys = function (c, dt) {
    if (!dt) return;
    forEachParam(c, (p) => { if (p.keys) p.keys.forEach((k) => (k.t += dt)); });
  };
  O.scaleKeys = function (c, f) {
    forEachParam(c, (p) => { if (p.keys) p.keys.forEach((k) => (k.t *= f)); });
  };

  /* ---------- Bornes ---------- */
  O.maxExtendStart = function (c) {
    const md = NC.mediaDuration(NC.media(c.mediaId));
    if (c.gen || !isFinite(md) || c.freeze != null) return Infinity;
    return (c.reverse ? md - c.out : c.in) / (c.speed || 1);
  };
  O.maxExtendEnd = function (c) {
    const md = NC.mediaDuration(NC.media(c.mediaId));
    if (c.gen || !isFinite(md) || c.freeze != null) return Infinity;
    return (c.reverse ? c.in : md - c.out) / (c.speed || 1);
  };
  O.setStart = function (c, ns) {
    const d = ns - c.start;
    const s = c.speed || 1;
    if (c.reverse) c.out -= d * s; else c.in += d * s;
    c.start = ns;
    O.shiftKeys(c, -d);
  };
  O.setEnd = function (c, ne) {
    const d = ne - NC.clipEnd(c);
    const s = c.speed || 1;
    if (c.reverse) c.in -= d * s; else c.out += d * s;
  };

  /* ---------- Découpe ---------- */
  O.split = function (c, t, newLinkId) {
    if (t <= c.start + EPS() || t >= NC.clipEnd(c) - EPS()) return null;
    const r = NC.deepClone(c);
    r.id = NC.uid('clip');
    if (newLinkId !== undefined) r.linkId = newLinkId;
    O.setEnd(c, t);
    O.setStart(r, t);
    NC.project.seq.clips.push(r);
    for (const tr of NC.project.seq.transitions) if (tr.clipA === c.id) tr.clipA = r.id;
    return r;
  };
  // découpe un clip et ses clips liés (garde les liens entre parties droites)
  O.splitGroup = function (c, t, includeLinked) {
    const group = includeLinked ? [c, ...NC.linked(c)] : [c];
    const nl = c.linkId && includeLinked ? NC.uid('lk') : null;
    const res = [];
    for (const g of group) {
      const r = O.split(g, t, includeLinked ? nl : (g.linkId ? null : null));
      if (r) res.push(r);
    }
    if (res.length === 1 && includeLinked) res[0].linkId = null;
    return res;
  };

  /* ---------- Écrasement d'une plage ---------- */
  O.clearRange = function (trackId, a, b, exclude) {
    const seq = NC.project.seq;
    const eps = EPS();
    for (const c of [...seq.clips]) {
      if (c.trackId !== trackId || (exclude && exclude.has(c.id))) continue;
      const s = c.start, e = NC.clipEnd(c);
      if (e <= a + eps || s >= b - eps) continue;
      if (s >= a - eps && e <= b + eps) {
        seq.clips.splice(seq.clips.indexOf(c), 1);
        NC.ui.selection.delete(c.id);
      } else if (s < a && e > b) {
        const r = O.split(c, b);
        r.linkId = null;
        O.setEnd(c, a);
      } else if (s < a) O.setEnd(c, a);
      else O.setStart(c, b);
    }
  };

  /* ---------- Insertion d'espace ---------- */
  O.syncTracks = (extra) => NC.allTracks().filter((t) => !t.locked && (t.sync || (extra && extra.includes(t.id))));
  O.insertSpace = function (t, dur, trackIds) {
    const seq = NC.project.seq;
    const ids = new Set(trackIds || O.syncTracks().map((x) => x.id));
    for (const c of [...seq.clips]) {
      if (!ids.has(c.trackId)) continue;
      if (c.start < t - EPS() && NC.clipEnd(c) > t + EPS()) O.split(c, t);
    }
    for (const c of seq.clips) if (ids.has(c.trackId) && c.start >= t - EPS()) c.start += dur;
    for (const mk of seq.markers) if (mk.time >= t) mk.time += dur;
  };
  O.removeSpace = function (a, b, trackIds) {
    const seq = NC.project.seq;
    const ids = new Set(trackIds || O.syncTracks().map((x) => x.id));
    for (const id of ids) O.clearRange(id, a, b);
    for (const c of seq.clips) if (ids.has(c.trackId) && c.start >= b - EPS()) c.start -= b - a;
    seq.markers = seq.markers.filter((m) => m.time < a || m.time >= b);
    for (const mk of seq.markers) if (mk.time >= b) mk.time -= b - a;
  };

  /* ---------- Placement de médias ---------- */
  O.ensureTrack = function (kind, index) {
    const arr = NC.project.seq.tracks[kind];
    while (arr.length <= index) arr.push(NC.defaultTrack(kind, arr.length));
    return arr[index];
  };
  O.placeMedia = function (m, o) {
    const seq = NC.project.seq;
    const S = NC.project.settings;
    const md = NC.mediaDuration(m);
    const inP = o.in != null ? o.in : 0;
    let outP = o.out != null ? o.out : isFinite(md) ? md : (o.stillDur || 5);
    if (outP <= inP) outP = inP + NC.frame();
    const dur = outP - inP;
    const start = NC.snapToFrame(Math.max(0, o.start || 0));
    const wantV = o.video !== false && (m.type === 'video' || m.type === 'image' || m.type === 'color' || m.type === 'adjust' || m.type === 'bars');
    const wantA = o.audio !== false && ((m.type === 'video' && m.hasAudio) || m.type === 'audio');
    let vTrack = wantV ? (o.vTrack ? NC.track(o.vTrack) : seq.tracks.video[0]) : null;
    let aTrack = wantA ? (o.aTrack ? NC.track(o.aTrack) : null) : null;
    if (wantA && !aTrack) {
      const vi = vTrack ? NC.trackIndex(vTrack.id) : 0;
      aTrack = O.ensureTrack('audio', Math.max(0, vi));
    }
    if (vTrack && vTrack.locked) { NC.toast('Piste ' + vTrack.name + ' verrouillée'); return []; }
    if (aTrack && aTrack.locked) { NC.toast('Piste ' + aTrack.name + ' verrouillée'); return []; }
    if (o.mode === 'insert') {
      const extra = [vTrack, aTrack].filter(Boolean).map((t) => t.id);
      O.insertSpace(start, dur, O.syncTracks(extra).map((t) => t.id));
    }
    const created = [];
    const linkId = wantV && wantA ? NC.uid('lk') : null;
    if (wantV) {
      O.clearRange(vTrack.id, start, start + dur);
      const c = NC.makeClip({ type: 'video', mediaId: m.id, trackId: vTrack.id, start, in: inP, out: outP, name: m.name, linkId });
      seq.clips.push(c);
      created.push(c);
    }
    if (wantA) {
      O.clearRange(aTrack.id, start, start + dur);
      const c = NC.makeClip({ type: 'audio', mediaId: m.id, trackId: aTrack.id, start, in: inP, out: outP, name: m.name, linkId });
      seq.clips.push(c);
      created.push(c);
    }
    return created;
  };
  O.addTitle = function (t, trackId, text) {
    const seq = NC.project.seq;
    let track = trackId ? NC.track(trackId) : null;
    if (!track) {
      // première piste vidéo libre au-dessus du contenu
      track = seq.tracks.video.find((tr) => !tr.locked && !seq.clips.some((c) => c.trackId === tr.id && c.start < t + 5 && NC.clipEnd(c) > t));
      if (!track) track = O.ensureTrack('video', seq.tracks.video.length);
    }
    const start = NC.snapToFrame(t);
    O.clearRange(track.id, start, start + 5);
    const c = NC.makeClip({ type: 'video', gen: 'title', trackId: track.id, start, in: 0, out: 5, name: 'Titre', text: text ? { text } : null });
    seq.clips.push(c);
    return c;
  };

  /* ---------- Suppression ---------- */
  O.deleteClips = function (ids, ripple) {
    const seq = NC.project.seq;
    const clips = ids.map(NC.clip).filter(Boolean).filter((c) => !NC.track(c.trackId).locked);
    if (!clips.length) return;
    const ranges = clips.map((c) => [c.start, NC.clipEnd(c), c.trackId]);
    seq.clips = seq.clips.filter((c) => !clips.includes(c));
    clips.forEach((c) => NC.ui.selection.delete(c.id));
    if (!ripple) return;
    // fusionne les plages et ferme les trous de droite à gauche
    const spans = ranges.map((r) => [r[0], r[1]]).sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const s of spans) {
      const l = merged[merged.length - 1];
      if (l && s[0] <= l[1] + EPS()) l[1] = Math.max(l[1], s[1]);
      else merged.push(s.slice());
    }
    const delTracks = new Set(ranges.map((r) => r[2]));
    for (let i = merged.length - 1; i >= 0; i--) {
      const [a, b] = merged[i];
      const sync = O.syncTracks().map((t) => t.id);
      const blocked = seq.clips.some((c) => sync.includes(c.trackId) && c.start < b - EPS() && NC.clipEnd(c) > a + EPS());
      const tracks = blocked ? [...delTracks] : [...new Set([...sync, ...delTracks])];
      // ne déplace que si l'espace est libre sur chaque piste concernée
      let gap = b - a;
      for (const tid of tracks) {
        const prev = seq.clips.filter((c) => c.trackId === tid && NC.clipEnd(c) <= a + EPS());
        const lastEnd = prev.reduce((m, c) => Math.max(m, NC.clipEnd(c)), 0);
        const hasAfter = seq.clips.some((c) => c.trackId === tid && c.start >= b - EPS());
        if (hasAfter) gap = Math.min(gap, b - lastEnd);
      }
      for (const c of seq.clips) if (tracks.includes(c.trackId) && c.start >= b - EPS()) c.start -= gap;
    }
  };
  O.rippleDeleteGap = function (g) {
    const seq = NC.project.seq;
    const dur = g.b - g.a;
    const sync = O.syncTracks().map((t) => t.id);
    const tracks = sync.filter((tid) => !seq.clips.some((c) => c.trackId === tid && c.start < g.b - EPS() && NC.clipEnd(c) > g.a + EPS()));
    if (!tracks.includes(g.trackId)) tracks.push(g.trackId);
    for (const c of seq.clips) if (tracks.includes(c.trackId) && c.start >= g.b - EPS()) c.start -= dur;
  };

  /* ---------- Entrée / sortie séquence ---------- */
  O.targetedTracks = function () {
    const ts = NC.allTracks().filter((t) => t.targeted && !t.locked);
    return ts.length ? ts : NC.allTracks().filter((t) => !t.locked);
  };
  O.lift = function () {
    const s = NC.project.seq;
    if (s.inPoint == null || s.outPoint == null) return NC.toast('Définissez des points d’entrée et de sortie (I / O)');
    NC.edit('Élever', () => O.targetedTracks().forEach((t) => O.clearRange(t.id, s.inPoint, s.outPoint)));
  };
  O.extract = function () {
    const s = NC.project.seq;
    if (s.inPoint == null || s.outPoint == null) return NC.toast('Définissez des points d’entrée et de sortie (I / O)');
    NC.edit('Extraire', () => {
      O.removeSpace(s.inPoint, s.outPoint, O.syncTracks(O.targetedTracks().map((t) => t.id)).map((t) => t.id));
      NC.ui.playhead = s.inPoint;
      s.outPoint = null;
      s.inPoint = null;
    });
  };

  /* ---------- Ajout de montage (Ctrl+K) ---------- */
  O.addEdit = function (allTracks) {
    const t = NC.snapToFrame(NC.ui.playhead);
    const sel = NC.selectedClips();
    let clips;
    if (!allTracks && sel.length) clips = sel;
    else {
      const ids = new Set((allTracks ? NC.allTracks().filter((x) => !x.locked) : O.targetedTracks()).map((x) => x.id));
      clips = NC.project.seq.clips.filter((c) => ids.has(c.trackId));
    }
    clips = clips.filter((c) => c.start < t - EPS() && NC.clipEnd(c) > t + EPS());
    if (!clips.length) return NC.toast('Aucun clip sous la tête de lecture');
    NC.edit('Ajouter un montage', () => {
      const groups = new Map();
      for (const c of clips) {
        const k = c.linkId || c.id;
        if (!groups.has(k)) groups.set(k, NC.uid('lk'));
      }
      for (const c of clips) {
        const r = O.split(c, t);
        if (r && c.linkId) r.linkId = groups.get(c.linkId);
      }
    });
  };

  O.razorAt = function (clip, t, allTracks, ignoreLink) {
    t = NC.snapToFrame(t);
    NC.edit('Outil Cutter', () => {
      let targets;
      if (allTracks) targets = NC.project.seq.clips.filter((c) => !NC.track(c.trackId).locked && c.start < t && NC.clipEnd(c) > t);
      else targets = ignoreLink || !NC.ui.linkedSelection ? [clip] : [clip, ...NC.linked(clip)];
      const groups = new Map();
      for (const c of targets) {
        const r = O.split(c, t);
        if (!r) continue;
        if (c.linkId) {
          if (!groups.has(c.linkId)) groups.set(c.linkId, NC.uid('lk'));
          r.linkId = targets.length > 1 || allTracks ? groups.get(c.linkId) : null;
        }
      }
    });
  };

  /* ---------- Raccourcissement ondulé Q / W ---------- */
  O.rippleTrimToPlayhead = function (which) {
    const t = NC.snapToFrame(NC.ui.playhead);
    const tracks = O.targetedTracks().map((x) => x.id);
    const seq = NC.project.seq;
    const under = seq.clips.filter((c) => tracks.includes(c.trackId) && c.start < t - EPS() && NC.clipEnd(c) > t + EPS());
    if (!under.length) return NC.toast('Aucun clip sous la tête de lecture');
    NC.edit(which === 'prev' ? 'Raccourcir le montage précédent' : 'Raccourcir le montage suivant', () => {
      if (which === 'prev') {
        const d = t - Math.min(...under.map((c) => c.start));
        const a = t - d;
        for (const c of under) O.setStart(c, t);
        const sync = O.syncTracks(tracks).map((x) => x.id);
        for (const c of seq.clips) if (sync.includes(c.trackId) && c.start >= t - EPS()) c.start -= d;
        for (const c of under) c.start = Math.max(a, c.start);
        NC.ui.playhead = a;
      } else {
        const e = Math.max(...under.map((c) => NC.clipEnd(c)));
        const d = e - t;
        for (const c of under) O.setEnd(c, t);
        const sync = O.syncTracks(tracks).map((x) => x.id);
        for (const c of seq.clips) if (sync.includes(c.trackId) && !under.includes(c) && c.start >= e - EPS()) c.start -= d;
      }
    });
  };

  /* ---------- Points de montage ---------- */
  O.editPoints = function (tracksOnly) {
    const ids = new Set((tracksOnly ? O.targetedTracks() : NC.allTracks()).map((t) => t.id));
    const pts = new Set([0]);
    for (const c of NC.project.seq.clips) {
      if (!ids.has(c.trackId)) continue;
      pts.add(NC.snapToFrame(c.start));
      pts.add(NC.snapToFrame(NC.clipEnd(c)));
    }
    return [...pts].sort((a, b) => a - b);
  };
  O.gotoEdit = function (dir) {
    const pts = O.editPoints(true);
    const t = NC.ui.playhead;
    const e = EPS();
    const p = dir > 0 ? pts.find((x) => x > t + e) : [...pts].reverse().find((x) => x < t - e);
    if (p != null) NC.engine.seek(p);
  };

  /* ---------- Liens ---------- */
  O.toggleLink = function () {
    const sel = NC.selectedClips();
    if (!sel.length) return;
    const allLinked = sel.length > 1 && sel.every((c) => c.linkId && c.linkId === sel[0].linkId);
    const anyLinked = sel.some((c) => c.linkId);
    NC.edit(anyLinked && (sel.length === 1 || allLinked || sel.every((c) => c.linkId)) ? 'Dissocier' : 'Lier', () => {
      if (anyLinked && sel.every((c) => c.linkId)) {
        for (const c of sel) c.linkId = null;
        NC.toast('Clips dissociés');
      } else {
        const id = NC.uid('lk');
        for (const c of sel) c.linkId = id;
        NC.toast('Clips liés');
      }
    });
  };
  O.toggleEnable = function () {
    const sel = NC.selectedClips();
    if (!sel.length) return;
    const v = !sel[0].enabled;
    NC.edit(v ? 'Activer' : 'Désactiver', () => sel.forEach((c) => (c.enabled = v)));
  };

  /* ---------- Presse-papiers ---------- */
  O.copy = function (cut) {
    const sel = NC.selectedClips();
    if (!sel.length) return;
    const t0 = Math.min(...sel.map((c) => c.start));
    NC.ui.clipboard = { t0, clips: NC.deepClone(sel), span: Math.max(...sel.map(NC.clipEnd)) - t0 };
    if (cut) NC.edit('Couper', () => O.deleteClips(sel.map((c) => c.id), false));
    else NC.toast(sel.length + ' clip(s) copié(s)');
  };
  O.paste = function (insert) {
    const cb = NC.ui.clipboard;
    if (!cb) return;
    const t = NC.snapToFrame(NC.ui.playhead);
    NC.edit(insert ? 'Coller en insertion' : 'Coller', () => {
      if (insert) O.insertSpace(t, cb.span);
      const linkMap = {};
      NC.ui.selection.clear();
      for (const src of cb.clips) {
        const c = NC.deepClone(src);
        c.id = NC.uid('clip');
        if (c.linkId) c.linkId = linkMap[c.linkId] = linkMap[c.linkId] || NC.uid('lk');
        c.start = t + (src.start - cb.t0);
        if (!NC.track(c.trackId)) c.trackId = NC.project.seq.tracks[c.type][0].id;
        O.clearRange(c.trackId, c.start, NC.clipEnd(c));
        NC.project.seq.clips.push(c);
        NC.ui.selection.add(c.id);
      }
      NC.ui.playhead = t + cb.span;
    });
  };
  O.pasteAttributes = function () {
    const cb = NC.ui.clipboard;
    const sel = NC.selectedClips();
    if (!cb || !sel.length) return NC.toast('Copiez un clip puis sélectionnez les clips cibles');
    const srcV = cb.clips.find((c) => c.type === 'video'), srcA = cb.clips.find((c) => c.type === 'audio');
    NC.edit('Coller les attributs', () => {
      for (const c of sel) {
        const s = c.type === 'video' ? srcV : srcA;
        if (!s) continue;
        if (c.type === 'video') { c.motion = NC.deepClone(s.motion); c.opacity = NC.deepClone(s.opacity); }
        else c.audio = NC.deepClone(s.audio);
        c.effects = c.effects.concat(NC.deepClone(s.effects).map((f) => Object.assign(f, { id: NC.uid('fx') })));
      }
    });
  };
  O.selectAll = function () {
    NC.project.seq.clips.forEach((c) => NC.ui.selection.add(c.id));
    NC.emit('selection');
  };
  O.deselect = function () {
    NC.ui.selection.clear();
    NC.ui.selTransition = null;
    NC.ui.selGap = null;
    NC.emit('selection');
  };

  /* ---------- Décalage ---------- */
  O.nudge = function (frames) {
    const sel = NC.selectedClips().filter((c) => !NC.track(c.trackId).locked);
    if (!sel.length) return;
    const d = frames / NC.fps();
    NC.edit('Décaler', () => {
      const ids = new Set(sel.map((c) => c.id));
      for (const c of sel) c.start = Math.max(0, c.start + d);
      for (const c of sel) O.clearRange(c.trackId, c.start, NC.clipEnd(c), ids);
    });
  };
  O.nudgeTrack = function (dir) {
    const sel = NC.selectedClips().filter((c) => !NC.track(c.trackId).locked);
    if (!sel.length) return;
    NC.edit('Changer de piste', () => {
      const ids = new Set(sel.map((c) => c.id));
      for (const c of sel) {
        const t = NC.track(c.trackId);
        const arr = NC.project.seq.tracks[t.kind];
        const i = arr.indexOf(t) + (t.kind === 'video' ? dir : -dir);
        if (i >= 0 && i < arr.length && !arr[i].locked) c.trackId = arr[i].id;
      }
      for (const c of sel) O.clearRange(c.trackId, c.start, NC.clipEnd(c), ids);
    });
  };

  /* ---------- Vitesse / durée ---------- */
  O.setSpeed = function (clips, speed, reverse, ripple, pitch) {
    NC.edit('Vitesse/Durée', () => {
      const seq = NC.project.seq;
      const all = new Set();
      clips.forEach((c) => { all.add(c); if (NC.ui.linkedSelection) NC.linked(c).forEach((l) => all.add(l)); });
      for (const c of all) {
        const oldEnd = NC.clipEnd(c);
        const f = (c.speed || 1) / speed;
        c.speed = speed;
        c.reverse = !!reverse;
        if (pitch != null) c.preservePitch = pitch;
        O.scaleKeys(c, f);
        const newEnd = NC.clipEnd(c);
        const d = newEnd - oldEnd;
        if (ripple) {
          for (const o of seq.clips) if (o.trackId === c.trackId && o !== c && !all.has(o) && o.start >= oldEnd - EPS()) o.start += d;
        } else if (d > 0) {
          const next = seq.clips.filter((o) => o.trackId === c.trackId && o !== c && o.start >= oldEnd - EPS()).sort((a, b) => a.start - b.start)[0];
          if (next && newEnd > next.start) O.setEnd(c, next.start);
        }
      }
    });
  };
  O.setDuration = function (c, dur, ripple) {
    const srcDur = c.out - c.in;
    O.setSpeed([c], srcDur / Math.max(NC.frame(), dur), c.reverse, ripple);
  };

  /* ---------- Image fixe ---------- */
  O.frameHold = function (c, segment) {
    const t = NC.snapToFrame(NC.ui.playhead);
    if (c.type !== 'video' || c.gen) return NC.toast('Sélectionnez un clip vidéo sous la tête de lecture');
    if (t < c.start || t >= NC.clipEnd(c)) return NC.toast('Placez la tête de lecture sur le clip');
    NC.edit(segment ? 'Insérer un segment d’image fixe' : 'Ajouter une image fixe', () => {
      const st = NC.engine.srcTime(c, t);
      if (segment) {
        const dur = 2;
        O.insertSpace(t, dur);
        const h = NC.deepClone(c);
        h.id = NC.uid('clip');
        h.linkId = null;
        h.start = t;
        h.in = 0; h.out = dur; h.speed = 1; h.reverse = false;
        h.freeze = st;
        NC.project.seq.clips.push(h);
      } else {
        const r = O.split(c, t) || c;
        r.freeze = st;
        r.linkId = null;
      }
    });
  };

  /* ---------- Transitions ---------- */
  O.applyTransition = function (type, clip, edge, duration) {
    const seq = NC.project.seq;
    const def = NC.TRANSITIONS[type];
    if (clip.type === 'audio' && def.media !== 'audio') type = NC.defaultAudioTransition;
    if (clip.type === 'video' && def.media !== 'video') type = NC.defaultVideoTransition;
    duration = duration || NC.defaultTransitionDur;
    const eps = 1.5 / NC.fps();
    let A = null, B = null;
    if (edge === 'end') {
      A = clip;
      B = seq.clips.find((o) => o.trackId === clip.trackId && o !== clip && Math.abs(o.start - NC.clipEnd(clip)) < eps) || null;
    } else {
      B = clip;
      A = seq.clips.find((o) => o.trackId === clip.trackId && o !== clip && Math.abs(NC.clipEnd(o) - clip.start) < eps) || null;
    }
    seq.transitions = seq.transitions.filter((tr) => !((A && tr.clipA === A.id && (tr.clipB === (B && B.id) || !tr.clipB || !B)) || (B && tr.clipB === B.id && (!A || !tr.clipA || tr.clipA === A.id))));
    const maxD = Math.min(A ? NC.clipDur(A) : Infinity, B ? NC.clipDur(B) : Infinity) * (A && B ? 1 : 1);
    const tr = { id: NC.uid('tr'), type, trackId: clip.trackId, clipA: A ? A.id : null, clipB: B ? B.id : null, duration: Math.min(duration, maxD), align: 'center' };
    seq.transitions.push(tr);
    return tr;
  };
  O.applyDefaultTransitions = function (kinds) {
    const sel = NC.selectedClips().filter((c) => kinds.includes(c.type));
    const seq = NC.project.seq;
    let n = 0;
    NC.edit('Appliquer la transition par défaut', () => {
      if (sel.length) {
        for (const c of sel) {
          const type = c.type === 'video' ? NC.defaultVideoTransition : NC.defaultAudioTransition;
          const hasStart = seq.transitions.some((tr) => tr.clipB === c.id);
          if (!hasStart) { O.applyTransition(type, c, 'start'); n++; }
          const hasEnd = seq.transitions.some((tr) => tr.clipA === c.id);
          if (!hasEnd) { O.applyTransition(type, c, 'end'); n++; }
        }
      } else {
        const t = NC.ui.playhead;
        for (const tk of O.targetedTracks()) {
          if (!kinds.includes(tk.kind)) continue;
          const clips = NC.clipsOn(tk.id);
          let best = null, bd = Infinity;
          for (const c of clips) {
            for (const [edge, et] of [['start', c.start], ['end', NC.clipEnd(c)]]) {
              const d = Math.abs(et - t);
              if (d < bd) { bd = d; best = [c, edge]; }
            }
          }
          if (best && bd < 3) {
            O.applyTransition(tk.kind === 'video' ? NC.defaultVideoTransition : NC.defaultAudioTransition, best[0], best[1]);
            n++;
          }
        }
      }
    });
    NC.toast(n ? n + ' transition(s) appliquée(s)' : 'Aucun point de montage trouvé');
  };

  /* ---------- Effets ---------- */
  O.addEffect = function (clips, type) {
    const def = NC.EFFECTS[type];
    const targets = clips.filter((c) => (def.media === 'video' ? c.type === 'video' : c.type === 'audio'));
    if (!targets.length) return NC.toast('Effet ' + (def.media === 'video' ? 'vidéo' : 'audio') + ' : sélectionnez un clip ' + (def.media === 'video' ? 'vidéo' : 'audio'));
    NC.edit('Appliquer ' + def.name, () => targets.forEach((c) => c.effects.push(NC.makeEffect(type))));
    NC.toast(def.name + ' appliqué à ' + targets.length + ' clip(s)');
  };

  /* ---------- Pistes ---------- */
  O.addTrack = function (kind, count) {
    NC.edit('Ajouter des pistes', () => {
      const arr = NC.project.seq.tracks[kind];
      for (let i = 0; i < (count || 1); i++) arr.push(NC.defaultTrack(kind, arr.length));
    });
  };
  O.deleteTrack = function (id) {
    const t = NC.track(id);
    const arr = NC.project.seq.tracks[t.kind];
    if (arr.length <= 1) return NC.toast('Une séquence doit garder au moins une piste ' + (t.kind === 'video' ? 'vidéo' : 'audio'));
    const go = () => NC.edit('Supprimer la piste ' + t.name, () => {
      NC.project.seq.clips = NC.project.seq.clips.filter((c) => c.trackId !== id);
      arr.splice(arr.indexOf(t), 1);
      arr.forEach((x, i) => { if (/^[VA]\d+$/.test(x.name)) x.name = (t.kind === 'video' ? 'V' : 'A') + (i + 1); });
    });
    if (NC.project.seq.clips.some((c) => c.trackId === id)) NC.confirm('Supprimer la piste', 'La piste ' + t.name + ' contient des clips. Les supprimer ?', go);
    else go();
  };

  /* ---------- Marqueurs ---------- */
  O.addMarker = function (t, name) {
    t = NC.snapToFrame(t != null ? t : NC.ui.playhead);
    const seq = NC.project.seq;
    if (seq.markers.some((m) => Math.abs(m.time - t) < EPS())) return NC.toast('Un marqueur existe déjà ici');
    NC.edit('Ajouter un marqueur', () => seq.markers.push({ id: NC.uid('mk'), time: t, name: name || '', color: '#2d8ceb', comment: '', duration: 0 }));
  };
  O.gotoMarker = function (dir) {
    const ms = NC.project.seq.markers.map((m) => m.time).sort((a, b) => a - b);
    const t = NC.ui.playhead, e = EPS();
    const p = dir > 0 ? ms.find((x) => x > t + e) : [...ms].reverse().find((x) => x < t - e);
    if (p != null) NC.engine.seek(p); else NC.toast('Aucun autre marqueur');
  };

  /* ---------- Marquer le clip (X) ---------- */
  O.markClip = function () {
    const t = NC.ui.playhead;
    const tracks = O.targetedTracks().map((x) => x.id);
    const sel = NC.selectedClips();
    const c = sel[0] || NC.project.seq.clips.find((c) => tracks.includes(c.trackId) && c.start <= t && NC.clipEnd(c) > t);
    if (!c) return NC.toast('Aucun clip à marquer');
    NC.edit('Marquer le clip', () => { NC.project.seq.inPoint = c.start; NC.project.seq.outPoint = NC.clipEnd(c); });
  };

  /* ---------- Aimantation ---------- */
  O.snapTargets = function (exclude) {
    const pts = [NC.ui.playhead, 0];
    const s = NC.project.seq;
    for (const c of s.clips) {
      if (exclude && exclude.has(c.id)) continue;
      pts.push(c.start, NC.clipEnd(c));
    }
    for (const m of s.markers) pts.push(m.time);
    if (s.inPoint != null) pts.push(s.inPoint);
    if (s.outPoint != null) pts.push(s.outPoint);
    return pts;
  };
  O.snap = function (t, targets, px) {
    if (!NC.ui.snapping) return { t, snapped: null };
    const th = (px || 8) / NC.ui.pps;
    let best = null, bd = th;
    for (const p of targets) {
      const d = Math.abs(p - t);
      if (d < bd) { bd = d; best = p; }
    }
    return best != null ? { t: best, snapped: best } : { t, snapped: null };
  };

  /* ---------- Détection de montage de scène : coupe aux changements de plan ---------- */
  NC.detectScenes = async function (clip) {
    const m = NC.media(clip.mediaId);
    if (!m || m.type !== 'video' || !m.url) return NC.toast('Média vidéo indisponible');
    const bar = NC.h('div', { class: 'progress-bar' }, NC.h('div', { class: 'progress-fill' }));
    const info = NC.h('p', { class: 'muted' }, 'Analyse des images…');
    let cancel = false;
    const dlg = NC.modal({ title: 'Détection de montage de scène', sticky: true, body: NC.h('div', { class: 'form' }, bar, info), buttons: [{ label: 'Annuler', action: () => { cancel = true; } }] });
    const v = document.createElement('video');
    v.muted = true; v.preload = 'auto'; v.src = m.url;
    await new Promise((res) => { v.onloadeddata = res; v.onerror = res; setTimeout(res, 8000); });
    const cv = document.createElement('canvas'); cv.width = 48; cv.height = 27;
    const x = cv.getContext('2d', { willReadFrequently: true });
    const seek = (t) => new Promise((res) => { const done = () => { v.removeEventListener('seeked', done); res(); }; v.addEventListener('seeked', done); v.currentTime = t; setTimeout(done, 1500); });
    const a = clip.in, b = clip.out;
    const step = Math.max(1 / (m.fps || 25) * 2, (b - a) / 1200);
    let prev = null, last = a;
    const cuts = [], diffs = [];
    for (let t = a; t < b && !cancel; t += step) {
      await seek(t);
      x.drawImage(v, 0, 0, 48, 27);
      const d = x.getImageData(0, 0, 48, 27).data;
      const hist = new Float32Array(24);
      for (let i = 0; i < d.length; i += 4) { hist[d[i] >> 5]++; hist[8 + (d[i + 1] >> 5)]++; hist[16 + (d[i + 2] >> 5)]++; }
      const n = d.length / 4;
      if (prev) {
        let diff = 0;
        for (let k = 0; k < 24; k++) diff += Math.abs(hist[k] - prev[k]) / n;
        diff /= 3;
        diffs.push(diff);
        const recent = diffs.slice(-12, -1);
        const avg = recent.length ? recent.reduce((p, q) => p + q, 0) / recent.length : 0;
        if (diff > 0.45 && diff > avg * 3 && t - last > 0.6) { cuts.push(t); last = t; }
      }
      prev = hist;
      bar.firstChild.style.width = (((t - a) / (b - a)) * 100).toFixed(1) + '%';
      info.textContent = 'Analyse : ' + NC.tc(t - a) + ' / ' + NC.tc(b - a) + ' — ' + cuts.length + ' changement(s) de plan trouvé(s)';
    }
    v.removeAttribute('src'); v.load();
    dlg.close();
    if (cancel) return;
    if (!cuts.length) return NC.toast('Aucun changement de plan détecté');
    NC.edit('Détection de montage de scène', () => {
      let target = clip;
      for (const sc of cuts) {
        const tt = NC.snapToFrame(target.start + (sc - target.in) / (target.speed || 1));
        const parts = O.splitGroup(target, tt, NC.ui.linkedSelection);
        const nv = parts.find((p) => p.type === 'video');
        if (nv) target = nv;
      }
    });
    NC.toast(cuts.length + ' coupe(s) ajoutée(s) aux changements de plan');
  };
})();
