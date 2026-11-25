/* Webcut — interface : panneaux, espaces de travail, menus, boîtes de dialogue, contrôles */
(function () {
  'use strict';
  const NC = window.NC;
  const h = NC.h;

  /* ---------- Statut ---------- */
  NC.setStatus = (txt) => { const s = document.getElementById('status-text'); if (s) s.textContent = txt || 'Prêt'; };
  NC.setSaved = (ok) => { const s = document.getElementById('save-state'); if (s) { s.className = ok ? 'saved' : 'dirty'; s.title = ok ? 'Projet enregistré automatiquement dans ce navigateur' : 'Modifications non enregistrées…'; } };

  /* ---------- Boîtes de dialogue ---------- */
  NC.modal = function (o) {
    const root = document.getElementById('modal-root');
    const back = h('div', { class: 'modal-back' });
    const box = h('div', { class: 'modal' + (o.wide ? ' wide' : '') + (o.cls ? ' ' + o.cls : '') });
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey, true); o.onClose && o.onClose(); };
    const head = h('div', { class: 'modal-head' }, h('span', null, o.title || ''), h('button', { class: 'icon-btn', html: NC.I.close, onclick: close, title: 'Fermer' }));
    const body = h('div', { class: 'modal-body' });
    if (typeof o.body === 'string') body.innerHTML = o.body; else if (o.body) body.appendChild(o.body);
    const foot = h('div', { class: 'modal-foot' });
    (o.buttons || [{ label: 'OK', primary: true }]).forEach((b) => {
      foot.appendChild(h('button', {
        class: 'btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : ''),
        onclick: () => { if (b.action && b.action(body) === false) return; close(); },
      }, b.label));
    });
    box.append(head, body, foot);
    back.appendChild(box);
    back.addEventListener('mousedown', (e) => { if (e.target === back && !o.sticky) close(); });
    root.appendChild(back);
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); }
      else if (e.key === 'Enter' && !(e.target && e.target.tagName === 'TEXTAREA')) {
        const p = (o.buttons || [{ primary: true }]).find((b) => b.primary);
        if (p) { e.preventDefault(); e.stopPropagation(); if (!p.action || p.action(body) !== false) close(); }
      }
    }
    document.addEventListener('keydown', onKey, true);
    setTimeout(() => { const i = box.querySelector('input,select,textarea'); if (i) { i.focus(); i.select && i.select(); } }, 30);
    return { close, body, box };
  };
  NC.alert = (title, msg) => NC.modal({ title, body: h('p', null, msg) });
  NC.confirm = (title, msg, ok) => NC.modal({ title, body: h('p', null, msg), buttons: [{ label: 'Annuler' }, { label: 'Continuer', primary: true, action: () => { ok(); } }] });
  NC.prompt = (title, label, value, ok) => {
    const inp = h('input', { type: 'text', value: value || '', class: 'inp wide' });
    NC.modal({ title, body: h('label', { class: 'field' }, h('span', null, label), inp), buttons: [{ label: 'Annuler' }, { label: 'OK', primary: true, action: () => ok(inp.value) }] });
  };

  /* ---------- Menu contextuel ---------- */
  NC.contextMenu = function (x, y, items) {
    const root = document.getElementById('ctx-root');
    root.innerHTML = '';
    const menu = buildMenu(items, () => (root.innerHTML = ''));
    menu.classList.add('ctx');
    root.appendChild(menu);
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.min(x, innerWidth - r.width - 4) + 'px';
    menu.style.top = Math.min(y, innerHeight - r.height - 4) + 'px';
    setTimeout(() => {
      const off = (e) => {
        if (!menu.contains(e.target)) { root.innerHTML = ''; document.removeEventListener('mousedown', off, true); }
      };
      document.addEventListener('mousedown', off, true);
    });
  };
  function buildMenu(items, done) {
    const m = h('div', { class: 'menu-list' });
    for (const it of items) {
      if (!it) continue;
      if (it === '-') { m.appendChild(h('div', { class: 'menu-sep' })); continue; }
      const row = h('div', { class: 'menu-item' + (it.disabled ? ' disabled' : '') + (it.sub ? ' has-sub' : '') },
        h('span', { class: 'mi-check' }, it.checked ? '✓' : ''),
        h('span', { class: 'mi-label' }, it.label),
        h('span', { class: 'mi-key' }, it.key ? NC.prettyKey(it.key) : it.sub ? '▸' : ''));
      if (it.sub) {
        const sub = buildMenu(typeof it.sub === 'function' ? it.sub() : it.sub, done);
        sub.classList.add('submenu');
        row.appendChild(sub);
        const place = () => {
          [...m.querySelectorAll(':scope > .menu-item.sub-open')].forEach((o) => o !== row && o.classList.remove('sub-open'));
          row.classList.add('sub-open');
          const rr = row.getBoundingClientRect(), r = sub.getBoundingClientRect();
          sub.style.left = (rr.right + r.width > innerWidth - 4 ? Math.max(4, rr.left - r.width) : rr.right) + 'px';
          sub.style.top = Math.max(4, Math.min(rr.top - 6, innerHeight - r.height - 4)) + 'px';
        };
        row.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') place(); });
        row.addEventListener('pointerdown', (e) => { if (e.target.closest('.submenu') !== sub) { e.preventDefault(); row.classList.contains('sub-open') && e.pointerType !== 'mouse' ? row.classList.remove('sub-open') : place(); } });
      } else if (!it.disabled) {
        row.addEventListener('mousedown', (e) => e.preventDefault());
        row.addEventListener('click', (e) => { e.stopPropagation(); done(); it.action && it.action(); });
        row.addEventListener('pointerenter', () => [...m.querySelectorAll(':scope > .menu-item.sub-open')].forEach((o) => o.classList.remove('sub-open')));
      }
      m.appendChild(row);
    }
    return m;
  }
  NC.prettyKey = (k) => {
    if (!k) return '';
    if (NC.shortcuts && NC.shortcuts.keyOf && NC.shortcuts.keyOf(k)) k = NC.shortcuts.keyOf(k);
    return k.split('+').map((p) => ({ ctrl: 'Ctrl', shift: 'Maj', alt: 'Alt', arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓', delete: 'Suppr', backspace: '⌫', space: 'Espace', home: 'Début', end: 'Fin', escape: 'Échap', enter: 'Entrée', pageup: 'PgPréc', pagedown: 'PgSuiv' }[p] || (p.length === 1 ? p.toUpperCase() : p))).join('+');
  };

  /* ---------- Barre de menus : un seul menu ouvert à la fois ---------- */
  NC.menubar = function (defs) {
    const nav = document.getElementById('menus');
    nav.innerHTML = '';
    let openTop = null, drop = null, hoverOpened = null;
    const tops = [];
    const closeAll = () => {
      if (drop) { drop.remove(); drop = null; }
      if (openTop) { openTop.classList.remove('open'); openTop = null; }
    };
    NC.closeMenus = closeAll;
    const openMenu = (top, d) => {
      closeAll();
      drop = buildMenu(typeof d.items === 'function' ? d.items() : d.items, closeAll);
      drop.classList.add('menu-drop');
      document.body.appendChild(drop);
      const r = top.getBoundingClientRect();
      drop.style.maxHeight = Math.max(160, innerHeight - r.bottom - 10) + 'px';
      const w = drop.getBoundingClientRect().width;
      drop.style.left = Math.max(4, Math.min(r.left, innerWidth - w - 4)) + 'px';
      drop.style.top = r.bottom + 2 + 'px';
      top.classList.add('open');
      openTop = top;
    };
    defs.forEach((d, i) => {
      const top = h('div', { class: 'menu-top' }, h('span', null, d.label));
      top.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (openTop === top && hoverOpened !== top) closeAll(); else if (openTop !== top) openMenu(top, d);
        hoverOpened = null;
      });
      top.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse' && openTop && openTop !== top) { openMenu(top, d); hoverOpened = top; }
      });
      tops.push([top, d]);
      nav.appendChild(top);
    });
    document.addEventListener('pointerdown', (e) => {
      if (drop && !drop.contains(e.target) && !nav.contains(e.target)) closeAll();
    }, true);
    window.addEventListener('resize', closeAll);
    window.addEventListener('blur', closeAll);
    document.addEventListener('keydown', (e) => {
      if (!drop) return;
      const items = [...drop.querySelectorAll(':scope > .menu-item:not(.disabled)')];
      let k = items.findIndex((x) => x.classList.contains('kb'));
      const mark = (n) => { items.forEach((x) => x.classList.remove('kb')); if (items[n]) items[n].classList.add('kb'); };
      const idx = tops.findIndex(([t]) => t === openTop);
      if (e.key === 'Escape') closeAll();
      else if (e.key === 'ArrowDown') mark((k + 1) % items.length);
      else if (e.key === 'ArrowUp') mark((k - 1 + items.length) % items.length);
      else if (e.key === 'ArrowRight') openMenu(...tops[(idx + 1) % tops.length]);
      else if (e.key === 'ArrowLeft') openMenu(...tops[(idx - 1 + tops.length) % tops.length]);
      else if (e.key === 'Enter' && items[k]) items[k].click();
      else return;
      e.preventDefault();
      e.stopPropagation();
    }, true);
  };

  /* ---------- Valeur glissable (« hot text ») ---------- */
  NC.scrub = function (o) {
    const step = o.step || 1;
    const dec = o.decimals != null ? o.decimals : step < 1 ? (String(step).split('.')[1] || '').length : 0;
    const fmt = o.format || ((v) => (+v).toFixed(dec).replace('.', ',') + (o.unit ? ' ' + o.unit : ''));
    const el = h('span', { class: 'scrub', title: 'Glisser pour modifier • clic pour saisir • Maj : ×10 • Ctrl : fin' });
    let value = o.value;
    const set = (v, commit) => {
      if (o.min != null) v = Math.max(o.min, v);
      if (o.max != null && !o.noMax) v = Math.min(o.max, v);
      v = Math.round(v / step) * step;
      v = +v.toFixed(Math.max(dec, 4));
      value = v;
      el.textContent = fmt(v);
      if (commit) o.onCommit && o.onCommit(v); else o.onInput && o.onInput(v);
    };
    el.textContent = fmt(value);
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const x0 = e.clientX, v0 = value;
      let moved = false;
      el.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        const dx = ev.clientX - x0;
        if (Math.abs(dx) > 2) moved = true;
        if (!moved) return;
        const mul = ev.shiftKey ? 10 : ev.ctrlKey || ev.metaKey ? 0.1 : 1;
        const range = o.max != null && o.min != null ? o.max - o.min : 100;
        const per = o.sensitivity || Math.max(step, range / 400);
        set(v0 + dx * per * mul, false);
        document.body.classList.add('scrubbing');
      };
      const up = () => {
        el.removeEventListener('pointermove', mv);
        el.removeEventListener('pointerup', up);
        document.body.classList.remove('scrubbing');
        if (moved) set(value, true);
        else edit();
      };
      el.addEventListener('pointermove', mv);
      el.addEventListener('pointerup', up);
    });
    function edit() {
      const inp = h('input', { class: 'scrub-inp', value: (+value).toFixed(dec).replace('.', ',') });
      el.replaceWith(inp);
      inp.focus();
      inp.select();
      const done = (ok) => {
        if (!inp.isConnected) return;
        inp.replaceWith(el);
        if (ok) {
          let v = parseFloat(String(inp.value).replace(',', '.'));
          if (!isNaN(v)) set(v, true);
        }
      };
      inp.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') done(true);
        if (e.key === 'Escape') done(false);
      });
      inp.addEventListener('blur', () => done(true));
    }
    el.setValue = (v) => { value = v; el.textContent = fmt(v); };
    return el;
  };

  NC.colorInput = function (value, onChange, onCommit) {
    const i = h('input', { type: 'color', class: 'color-inp', value });
    i.addEventListener('input', () => onChange && onChange(i.value));
    i.addEventListener('change', () => onCommit && onCommit(i.value));
    return i;
  };
  NC.select = function (options, value, onChange) {
    const s = h('select', { class: 'inp' });
    for (const k in options) s.appendChild(h('option', { value: k, selected: k === value }, options[k]));
    s.addEventListener('change', () => onChange(s.value));
    return s;
  };
  NC.checkbox = function (label, value, onChange) {
    const i = h('input', { type: 'checkbox', checked: !!value });
    i.addEventListener('change', () => onChange(i.checked));
    return h('label', { class: 'chk' }, i, h('span', null, label));
  };

  /* ---------- Panneaux et cadres ---------- */
  NC.panels = {};
  NC.registerPanel = function (id, title, opts) {
    const el = h('div', { class: 'panel', dataset: { panel: id } });
    const p = Object.assign({ id, title, el }, opts || {});
    NC.panels[id] = p;
    el.addEventListener('mousedown', () => NC.focusPanel(id), true);
    return p;
  };
  NC.focusPanel = function (id) {
    if (NC.ui.activePanel === id) return;
    NC.ui.activePanel = id;
    NC.$$('.frame').forEach((f) => f.classList.remove('focused'));
    const p = NC.panels[id];
    if (p && p.el.parentElement) p.el.closest('.frame').classList.add('focused');
    NC.emit('panelFocus', id);
  };

  NC.WORKSPACES = {
    debase: { label: 'De base', frames: { A: ['source', 'effectControls', 'mixer'], B: ['program'], C: ['project', 'effects', 'history'], D: ['timeline'], E: ['essential', 'essentialSound', 'textPanel', 'lumetri'] }, layout: { colE: 22 } },
    vertical: { label: 'Vertical', frames: { A: ['source', 'effectControls'], B: ['program'], C: ['project', 'effects', 'history'], D: ['timeline'], E: ['essential', 'textPanel'] }, layout: { colL: 38, colE: 26, rowT: 60 } },
    assemblage: { label: 'Assemblage', frames: { A: ['project', 'source'], B: ['program'], C: ['effects', 'history', 'markers'], D: ['timeline'], E: [] }, layout: { colL: 46, rowT: 58 } },
    montage: { label: 'Montage', frames: { A: ['source', 'effectControls', 'mixer', 'markers'], B: ['program'], C: ['project', 'effects', 'history', 'info'], D: ['timeline'], E: [] } },
    couleur: { label: 'Couleur', frames: { A: ['scopes', 'source', 'effectControls'], B: ['program'], C: ['project', 'effects', 'history'], D: ['timeline'], E: ['lumetri'] } },
    effets: { label: 'Effets', frames: { A: ['effectControls', 'source', 'markers'], B: ['program'], C: ['project', 'history', 'info'], D: ['timeline'], E: ['effects'] } },
    audio: { label: 'Audio', frames: { A: ['mixer', 'effectControls', 'source'], B: ['program'], C: ['project', 'effects', 'history'], D: ['timeline'], E: ['essentialSound'] } },
    titres: { label: 'Légendes et graphiques', frames: { A: ['effectControls', 'source'], B: ['program'], C: ['project', 'effects', 'history'], D: ['timeline'], E: ['textPanel', 'essential'] } },
    tous: { label: 'Tous les panneaux', frames: { A: ['source', 'effectControls', 'mixer', 'markers', 'scopes'], B: ['program'], C: ['project', 'effects', 'history', 'info'], D: ['timeline'], E: ['essential', 'essentialSound', 'textPanel', 'lumetri'] } },
  };
  const frameActive = {};
  NC.applyWorkspace = function (name) {
    const ws = NC.WORKSPACES[name];
    if (!ws) return;
    NC.ui.workspace = name;
    const W = document.getElementById('workspace');
    W.classList.remove('maxed');
    NC.$$('.frame').forEach((f) => f.classList.remove('max'));
    const lay = Object.assign({ colL: 34, rowT: 54, colE: 22 }, ws.layout || {});
    W.style.setProperty('--colL', lay.colL + '%');
    W.style.setProperty('--rowT', lay.rowT + '%');
    W.style.setProperty('--colE', ws.frames.E.length ? lay.colE + '%' : '0px');
    W.classList.toggle('no-e', !ws.frames.E.length);
    for (const f in ws.frames) {
      const frame = document.getElementById('frame' + f);
      const body = frame.querySelector('.frame-body');
      for (const id of ws.frames[f]) if (NC.panels[id]) body.appendChild(NC.panels[id].el);
      frame.dataset.panels = ws.frames[f].join(',');
      frameActive[f] = ws.frames[f][0];
    }
    // panneaux non utilisés : les détacher
    const used = new Set(Object.values(ws.frames).flat());
    for (const id in NC.panels) if (!used.has(id) && NC.panels[id].el.parentElement) NC.panels[id].el.remove();
    for (const f in ws.frames) renderTabs(f);
    NC.$$('#workspaces .ws').forEach((b) => b.classList.toggle('active', b.dataset.ws === name));
    try { localStorage.setItem('kinora.ws', name); } catch (e) {}
    NC.emit('layout');
  };
  function renderTabs(f) {
    const frame = document.getElementById('frame' + f);
    const tabs = frame.querySelector('.tabs');
    tabs.innerHTML = '';
    const ids = (frame.dataset.panels || '').split(',').filter(Boolean);
    for (const id of ids) {
      const p = NC.panels[id];
      if (!p) continue;
      const t = h('div', { class: 'tab' + (frameActive[f] === id ? ' active' : ''), title: p.title + (p.key ? ' (' + p.key + ')' : '') }, p.title);
      t.addEventListener('mousedown', () => NC.showPanel(id));
      t.addEventListener('dblclick', () => NC.toggleMaximize(frame));
      tabs.appendChild(t);
    }
    const more = h('button', { class: 'tab-more', title: 'Autres panneaux' }, '»');
    tabs.appendChild(more);
    tabs.appendChild(h('div', { class: 'tab-spacer' }));
    tabs.appendChild(h('button', { class: 'icon-btn tab-max', html: NC.I.maximize, title: 'Agrandir le cadre (`)', onclick: () => NC.toggleMaximize(frame) }));
    for (const id of ids) NC.panels[id].el.classList.toggle('hidden', frameActive[f] !== id);
    requestAnimationFrame(() => fitTabs(tabs, more, f));
  }
  function fitTabs(tabs, more, f) {
    const els = [...tabs.querySelectorAll('.tab')];
    els.forEach((e) => (e.style.display = ''));
    more.style.display = 'none';
    const hidden = [];
    let guard = 0;
    while (tabs.scrollWidth > tabs.clientWidth + 1 && guard++ < 30) {
      const cand = els.filter((e) => e.style.display !== 'none' && !e.classList.contains('active')).pop();
      if (!cand) break;
      cand.style.display = 'none';
      hidden.unshift(cand);
      more.style.display = '';
    }
    more.onclick = (ev) => {
      const r = ev.currentTarget.getBoundingClientRect();
      NC.contextMenu(r.left, r.bottom, hidden.map((e) => ({ label: e.textContent, action: () => e.dispatchEvent(new MouseEvent('mousedown')) })));
    };
  }
  NC.on('layout', () => { for (const f of ['A', 'B', 'C', 'D', 'E']) { const fr = document.getElementById('frame' + f); const t = fr && fr.querySelector('.tabs'); const m = t && t.querySelector('.tab-more'); if (m) fitTabs(t, m, f); } });
  NC.setPanelTitle = function (id, title) {
    const p = NC.panels[id];
    if (!p || p.title === title) return;
    p.title = title;
    const fr = p.el.closest && p.el.closest('.frame');
    if (fr) renderTabs(fr.id.replace('frame', ''));
  };
  NC.showPanel = function (id) {
    const p = NC.panels[id];
    if (!p) return;
    if (!p.el.parentElement) {
      // panneau absent de l'espace : l'ajouter au cadre A
      const frame = document.getElementById('frameA');
      frame.querySelector('.frame-body').appendChild(p.el);
      frame.dataset.panels = (frame.dataset.panels ? frame.dataset.panels + ',' : '') + id;
    }
    const frame = p.el.closest('.frame');
    const f = frame.id.replace('frame', '');
    frameActive[f] = id;
    renderTabs(f);
    NC.focusPanel(id);
    p.onShow && p.onShow();
    NC.emit('layout');
  };
  NC.isPanelVisible = (id) => {
    const p = NC.panels[id];
    return p && p.el.isConnected && !p.el.classList.contains('hidden');
  };
  NC.toggleMaximize = function (frame) {
    const W = document.getElementById('workspace');
    if (!frame) {
      const p = NC.panels[NC.ui.activePanel];
      frame = p && p.el.closest('.frame');
      if (!frame) return;
    }
    const on = !frame.classList.contains('max');
    NC.$$('.frame').forEach((f) => f.classList.remove('max'));
    frame.classList.toggle('max', on);
    W.classList.toggle('maxed', on);
    NC.emit('layout');
  };

  /* ---------- Séparateurs redimensionnables ---------- */
  NC.initSplitters = function () {
    const W = document.getElementById('workspace');
    NC.$$('.splitter').forEach((sp) => {
      sp.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        sp.setPointerCapture(e.pointerId);
        const key = sp.dataset.split;
        const r = W.getBoundingClientRect();
        document.body.classList.add(key === 'rowT' ? 'resizing-h' : 'resizing-v');
        const mv = (ev) => {
          let v;
          if (key === 'colL') v = ((ev.clientX - r.left) / r.width) * 100;
          else if (key === 'colE') v = ((r.right - ev.clientX) / r.width) * 100;
          else v = ((ev.clientY - r.top) / r.height) * 100;
          v = NC.clamp(v, 12, 80);
          W.style.setProperty('--' + key, v + '%');
          NC.emit('layout');
        };
        const up = () => {
          sp.removeEventListener('pointermove', mv);
          sp.removeEventListener('pointerup', up);
          document.body.classList.remove('resizing-h', 'resizing-v');
        };
        sp.addEventListener('pointermove', mv);
        sp.addEventListener('pointerup', up);
      });
    });
    window.addEventListener('resize', () => NC.emit('layout'));
  };
})();
