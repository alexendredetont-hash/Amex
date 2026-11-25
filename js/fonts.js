/* Webcut — sélecteur de polices (aperçu, favoris, polices Google chargées à la demande) */
(function () {
  'use strict';
  const NC = window.NC;
  const h = NC.h, I = NC.I;

  const SYSTEM = ['Arial', 'Arial Black', 'Helvetica', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Palatino Linotype', 'Courier New', 'Impact', 'Comic Sans MS', 'Brush Script MT', 'Segoe UI'];
  const GOOGLE = ['Inter', 'Montserrat', 'Roboto', 'Poppins', 'Open Sans', 'Lato', 'Oswald', 'Bebas Neue', 'Anton', 'Archivo Black', 'Raleway', 'Rubik', 'Space Grotesk', 'Playfair Display', 'Merriweather', 'Abril Fatface', 'Lobster', 'Pacifico', 'Dancing Script', 'Caveat', 'Satisfy', 'Permanent Marker', 'Bangers', 'Righteous', 'Russo One', 'Black Ops One', 'Teko', 'Barlow Condensed', 'Shadows Into Light', 'Press Start 2P'];
  NC.FONT_FAMILIES = [...GOOGLE.map((n) => ({ name: n, google: true })), ...SYSTEM.map((n) => ({ name: n }))].sort((a, b) => a.name.localeCompare(b.name));
  const loaded = new Set();
  NC.fontStack = (name) => '"' + name + '", ' + (/(Serif|Georgia|Times|Palatino|Merriweather|Playfair|Abril)/i.test(name) ? 'serif' : /(Courier|Press Start)/.test(name) ? 'monospace' : 'sans-serif');
  NC.fontName = (stack) => String(stack || '').split(',')[0].replace(/["']/g, '').trim();
  NC.loadFont = function (name) {
    const f = NC.FONT_FAMILIES.find((x) => x.name === name);
    if (!f || !f.google || loaded.has(name)) return;
    loaded.add(name);
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(name).replace(/%20/g, '+') + ':wght@400;700&display=swap';
    l.onerror = () => { l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(name).replace(/%20/g, '+') + '&display=swap'; };
    document.head.appendChild(l);
    const done = () => { NC.engine.titleCache.clear(); NC.engine.requestRender(); };
    if (document.fonts && document.fonts.load) setTimeout(() => document.fonts.load('40px "' + name + '"').then(done, done), 300);
  };
  function loadAllPreview() {
    const missing = GOOGLE.filter((n) => !loaded.has(n));
    if (!missing.length) return;
    missing.forEach((n) => loaded.add(n));
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?' + missing.map((n) => 'family=' + encodeURIComponent(n).replace(/%20/g, '+')).join('&') + '&display=swap';
    document.head.appendChild(l);
  }
  // charge les polices déjà utilisées par le projet
  NC.on('projectLoaded', () => { for (const c of NC.project.seq.clips) if (c.text) NC.loadFont(NC.fontName(c.text.font)); });

  let favs = [];
  try { favs = JSON.parse(localStorage.getItem('webcut.fontFavs') || '[]'); } catch (e) {}
  const saveFavs = () => { try { localStorage.setItem('webcut.fontFavs', JSON.stringify(favs)); } catch (e) {} };

  NC.fontPicker = function (stack, onPick) {
    const cur = NC.fontName(stack);
    const wrap = h('div', { class: 'fp' });
    const inp = h('input', { class: 'fp-input', value: cur, spellcheck: 'false' });
    const btn = h('button', { class: 'fp-btn', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>' });
    wrap.append(inp, btn);
    let pop = null, onlyFav = false;
    const close = () => { if (pop) { pop.remove(); pop = null; document.removeEventListener('mousedown', outside, true); } };
    const outside = (e) => { if (pop && !pop.contains(e.target) && !wrap.contains(e.target)) { close(); inp.value = cur; } };
    const open = () => {
      if (pop) return;
      loadAllPreview();
      pop = h('div', { class: 'fp-pop' });
      const favBtn = h('button', { class: 'fp-fav' + (onlyFav ? ' on' : ''), html: I.star, title: 'Afficher uniquement les favoris' });
      favBtn.onclick = () => { onlyFav = !onlyFav; favBtn.classList.toggle('on', onlyFav); list(); };
      const listEl = h('div', { class: 'fp-list' });
      pop.append(h('div', { class: 'fp-head' }, h('span', null, 'Filtre :'), favBtn, h('span', { class: 'spacer' }), h('span', { class: 'muted small' }, NC.FONT_FAMILIES.length + ' polices')), listEl);
      const r = wrap.getBoundingClientRect();
      Object.assign(pop.style, { left: Math.min(r.left, innerWidth - 380) + 'px', top: Math.min(r.bottom + 2, innerHeight - 330) + 'px', width: Math.max(r.width, 340) + 'px' });
      document.body.appendChild(pop);
      function list() {
        listEl.innerHTML = '';
        const q = inp.value.toLowerCase() === cur.toLowerCase() ? '' : inp.value.toLowerCase();
        for (const f of NC.FONT_FAMILIES) {
          if (onlyFav && !favs.includes(f.name)) continue;
          if (q && !f.name.toLowerCase().includes(q)) continue;
          const isFav = favs.includes(f.name);
          const star = h('button', { class: 'fp-star' + (isFav ? ' on' : ''), html: I.star, title: isFav ? 'Retirer des favoris' : 'Ajouter aux favoris' });
          star.onclick = (e) => { e.stopPropagation(); favs = isFav ? favs.filter((x) => x !== f.name) : favs.concat(f.name); saveFavs(); list(); };
          const row = h('div', { class: 'fp-row' + (f.name === cur ? ' on' : '') }, star, h('span', { class: 'fp-name' }, f.name), h('span', { class: 'fp-sample', style: { fontFamily: NC.fontStack(f.name) } }, 'Sample'));
          row.onclick = () => { NC.loadFont(f.name); close(); onPick(NC.fontStack(f.name)); };
          listEl.appendChild(row);
        }
        if (!listEl.children.length) listEl.appendChild(h('div', { class: 'muted fp-none' }, onlyFav ? 'Aucune police favorite : cliquez sur les étoiles.' : 'Aucune police trouvée'));
        const on = listEl.querySelector('.fp-row.on');
        on && on.scrollIntoView({ block: 'center' });
      }
      list();
      inp.oninput = list;
      setTimeout(() => document.addEventListener('mousedown', outside, true));
    };
    inp.addEventListener('focus', () => { inp.select(); open(); });
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { close(); inp.value = cur; inp.blur(); }
      if (e.key === 'Enter') { const first = pop && pop.querySelector('.fp-row'); if (first) first.click(); }
    });
    btn.onclick = () => (pop ? close() : inp.focus());
    return wrap;
  };
})();
