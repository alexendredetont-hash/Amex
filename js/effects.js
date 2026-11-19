/* Webcraft — définitions des effets, transitions et fabrique de clips */
(function () {
  'use strict';
  const NC = window.NC;

  /* ---------- Effets vidéo ---------- */
  // kind : filter (CSS ctx.filter), pixel (traitement ImageData), draw (au dessin), post (après le calque), composite (au compositing)
  NC.EFFECTS = {
    lumetri: {
      name: 'Lumetri Couleur', cat: 'Correction colorimétrique', kind: 'pixel', media: 'video',
      params: [
        { key: 'look', label: 'Look créatif', type: 'select', def: 'none', options: { none: 'Aucun', teal: 'Cinéma sarcelle & orange', vintage: 'Vintage', bleach: 'Sans blanchiment', cold: 'Froid nordique', warm: 'Soleil couchant', noir: 'Noir dramatique', fade: 'Délavé pastel' }, group: 'Créatif' },
        { key: 'lookAmt', label: 'Intensité du look', min: 0, max: 200, def: 100, unit: '%', group: 'Créatif' },
        { key: 'temperature', label: 'Température', min: -100, max: 100, def: 0, group: 'Balance des blancs' },
        { key: 'tint', label: 'Teinte', min: -100, max: 100, def: 0, group: 'Balance des blancs' },
        { key: 'exposure', label: 'Exposition', min: -4, max: 4, step: 0.05, def: 0, group: 'Ton' },
        { key: 'contrast', label: 'Contraste', min: -100, max: 100, def: 0, group: 'Ton' },
        { key: 'highlights', label: 'Tons clairs', min: -100, max: 100, def: 0, group: 'Ton' },
        { key: 'shadows', label: 'Tons foncés', min: -100, max: 100, def: 0, group: 'Ton' },
        { key: 'whites', label: 'Blancs', min: -100, max: 100, def: 0, group: 'Ton' },
        { key: 'blacks', label: 'Noirs', min: -100, max: 100, def: 0, group: 'Ton' },
        { key: 'saturation', label: 'Saturation', min: 0, max: 200, def: 100, unit: '%', group: 'Couleur' },
        { key: 'vibrance', label: 'Vibrance', min: -100, max: 100, def: 0, group: 'Couleur' },
        { key: 'vignette', label: 'Vignette (intensité)', min: -3, max: 3, step: 0.05, def: 0, group: 'Vignette' },
        { key: 'vigMid', label: 'Vignette (point médian)', min: 0, max: 100, def: 50, group: 'Vignette' },
        { key: 'vigFeather', label: 'Vignette (contour progressif)', min: 0, max: 100, def: 50, group: 'Vignette' },
      ],
    },
    brightness: {
      name: 'Luminosité et contraste', cat: 'Correction colorimétrique', kind: 'filter', media: 'video',
      params: [
        { key: 'brightness', label: 'Luminosité', min: -100, max: 100, def: 0 },
        { key: 'contrast', label: 'Contraste', min: -100, max: 100, def: 0 },
      ],
      css: (p) => `brightness(${Math.max(0, 1 + p.brightness / 100)}) contrast(${Math.max(0, 1 + p.contrast / 100)})`,
    },
    huesat: {
      name: 'Teinte / Saturation', cat: 'Correction colorimétrique', kind: 'filter', media: 'video',
      params: [
        { key: 'hue', label: 'Rotation de teinte', min: -180, max: 180, def: 0, unit: '°' },
        { key: 'saturation', label: 'Saturation', min: 0, max: 300, def: 100, unit: '%' },
        { key: 'lightness', label: 'Luminosité', min: -100, max: 100, def: 0 },
      ],
      css: (p) => `hue-rotate(${p.hue}deg) saturate(${p.saturation / 100}) brightness(${Math.max(0, 1 + p.lightness / 100)})`,
    },
    bw: {
      name: 'Noir et blanc', cat: 'Ajustement de l’image', kind: 'filter', media: 'video',
      params: [{ key: 'amount', label: 'Quantité', min: 0, max: 100, def: 100, unit: '%' }],
      css: (p) => `grayscale(${p.amount / 100})`,
    },
    sepia: {
      name: 'Sépia', cat: 'Ajustement de l’image', kind: 'filter', media: 'video',
      params: [{ key: 'amount', label: 'Quantité', min: 0, max: 100, def: 100, unit: '%' }],
      css: (p) => `sepia(${p.amount / 100})`,
    },
    invert: {
      name: 'Négatif', cat: 'Ajustement de l’image', kind: 'filter', media: 'video',
      params: [{ key: 'amount', label: 'Mélange', min: 0, max: 100, def: 100, unit: '%' }],
      css: (p) => `invert(${p.amount / 100})`,
    },
    blur: {
      name: 'Flou gaussien', cat: 'Flou et netteté', kind: 'filter', media: 'video',
      params: [{ key: 'amount', label: 'Flou', min: 0, max: 200, def: 20, unit: 'px' }],
      css: (p, r) => `blur(${(p.amount * r).toFixed(2)}px)`,
    },
    sharpen: {
      name: 'Netteté', cat: 'Flou et netteté', kind: 'pixel', media: 'video',
      params: [{ key: 'amount', label: 'Intensité', min: 0, max: 300, def: 60 }],
    },
    crop: {
      name: 'Recadrage', cat: 'Transformation', kind: 'draw', media: 'video',
      params: [
        { key: 'left', label: 'Gauche', min: 0, max: 100, def: 0, unit: '%' },
        { key: 'top', label: 'Haut', min: 0, max: 100, def: 0, unit: '%' },
        { key: 'right', label: 'Droite', min: 0, max: 100, def: 0, unit: '%' },
        { key: 'bottom', label: 'Bas', min: 0, max: 100, def: 0, unit: '%' },
      ],
    },
    flip: {
      name: 'Retourner', cat: 'Transformation', kind: 'draw', media: 'video',
      params: [
        { key: 'h', label: 'Horizontalement', type: 'bool', def: true },
        { key: 'v', label: 'Verticalement', type: 'bool', def: false },
      ],
    },
    mosaic: {
      name: 'Mosaïque', cat: 'Stylisation', kind: 'post', media: 'video',
      params: [{ key: 'blocks', label: 'Blocs horizontaux', min: 2, max: 400, def: 40 }],
    },
    glow: {
      name: 'Lueur', cat: 'Stylisation', kind: 'post', media: 'video',
      params: [
        { key: 'radius', label: 'Rayon', min: 0, max: 100, def: 20, unit: 'px' },
        { key: 'intensity', label: 'Intensité', min: 0, max: 100, def: 50, unit: '%' },
      ],
    },
    rgbsplit: {
      name: 'Décalage RVB', cat: 'Stylisation', kind: 'pixel', media: 'video',
      params: [{ key: 'amount', label: 'Décalage', min: 0, max: 60, def: 8, unit: 'px' }],
    },
    posterize: {
      name: 'Postérisation', cat: 'Stylisation', kind: 'pixel', media: 'video',
      params: [{ key: 'levels', label: 'Niveaux', min: 2, max: 32, def: 6 }],
    },
    noise: {
      name: 'Bruit / Grain', cat: 'Bruit et grain', kind: 'pixel', media: 'video',
      params: [{ key: 'amount', label: 'Quantité', min: 0, max: 100, def: 15, unit: '%' }],
    },
    tint: {
      name: 'Teinte bicolore', cat: 'Correction colorimétrique', kind: 'pixel', media: 'video',
      params: [
        { key: 'black', label: 'Noir vers', type: 'color', def: '#1a1440' },
        { key: 'white', label: 'Blanc vers', type: 'color', def: '#ffd27a' },
        { key: 'amount', label: 'Intensité', min: 0, max: 100, def: 100, unit: '%' },
      ],
    },
    ultrakey: {
      name: 'Incrustation chroma', cat: 'Incrustation', kind: 'pixel', media: 'video',
      params: [
        { key: 'color', label: 'Couleur clé', type: 'color', def: '#00ff00' },
        { key: 'tolerance', label: 'Tolérance', min: 0, max: 100, def: 30 },
        { key: 'softness', label: 'Adoucissement', min: 0, max: 100, def: 15 },
        { key: 'spill', label: 'Suppression du débordement', min: 0, max: 100, def: 50 },
      ],
    },
    shadow: {
      name: 'Ombre portée', cat: 'Perspective', kind: 'composite', media: 'video',
      params: [
        { key: 'color', label: 'Couleur', type: 'color', def: '#000000' },
        { key: 'opacity', label: 'Opacité', min: 0, max: 100, def: 60, unit: '%' },
        { key: 'angle', label: 'Direction', min: 0, max: 360, def: 135, unit: '°' },
        { key: 'distance', label: 'Distance', min: 0, max: 200, def: 15, unit: 'px' },
        { key: 'softness', label: 'Adoucissement', min: 0, max: 200, def: 20, unit: 'px' },
      ],
    },
    /* ---------- Effets audio ---------- */
    gain: {
      name: 'Gain', cat: 'Amplitude', kind: 'audio', media: 'audio',
      params: [{ key: 'db', label: 'Gain', min: -40, max: 24, step: 0.1, def: 6, unit: 'dB' }],
    },
    eq3: {
      name: 'Égaliseur 3 bandes', cat: 'Filtres et égaliseurs', kind: 'audio', media: 'audio',
      params: [
        { key: 'low', label: 'Graves (250 Hz)', min: -24, max: 24, step: 0.1, def: 0, unit: 'dB' },
        { key: 'mid', label: 'Médiums (1 kHz)', min: -24, max: 24, step: 0.1, def: 0, unit: 'dB' },
        { key: 'high', label: 'Aigus (4 kHz)', min: -24, max: 24, step: 0.1, def: 0, unit: 'dB' },
      ],
    },
    highpass: {
      name: 'Passe-haut', cat: 'Filtres et égaliseurs', kind: 'audio', media: 'audio',
      params: [{ key: 'freq', label: 'Fréquence', min: 20, max: 4000, def: 120, unit: 'Hz' }],
    },
    lowpass: {
      name: 'Passe-bas', cat: 'Filtres et égaliseurs', kind: 'audio', media: 'audio',
      params: [{ key: 'freq', label: 'Fréquence', min: 200, max: 20000, def: 6000, unit: 'Hz' }],
    },
    compressor: {
      name: 'Compresseur', cat: 'Dynamique', kind: 'audio', media: 'audio',
      params: [
        { key: 'threshold', label: 'Seuil', min: -60, max: 0, def: -24, unit: 'dB' },
        { key: 'ratio', label: 'Rapport', min: 1, max: 20, step: 0.1, def: 4 },
        { key: 'makeup', label: 'Gain de compensation', min: 0, max: 24, step: 0.1, def: 4, unit: 'dB' },
      ],
    },
    echo: {
      name: 'Écho', cat: 'Retard et écho', kind: 'audio', media: 'audio',
      params: [
        { key: 'time', label: 'Retard', min: 10, max: 1500, def: 300, unit: 'ms' },
        { key: 'feedback', label: 'Réinjection', min: 0, max: 90, def: 35, unit: '%' },
        { key: 'mix', label: 'Mélange', min: 0, max: 100, def: 35, unit: '%' },
      ],
    },
  };

  /* ---------- Transitions ---------- */
  NC.TRANSITIONS = {
    dissolve: { name: 'Fondu enchaîné', cat: 'Fondu', media: 'video' },
    dipBlack: { name: 'Fondu au noir', cat: 'Fondu', media: 'video' },
    dipWhite: { name: 'Fondu au blanc', cat: 'Fondu', media: 'video' },
    filmDissolve: { name: 'Fondu pellicule', cat: 'Fondu', media: 'video' },
    wipeL: { name: 'Volet vers la gauche', cat: 'Volet', media: 'video' },
    wipeR: { name: 'Volet vers la droite', cat: 'Volet', media: 'video' },
    wipeU: { name: 'Volet vers le haut', cat: 'Volet', media: 'video' },
    wipeD: { name: 'Volet vers le bas', cat: 'Volet', media: 'video' },
    iris: { name: 'Iris rond', cat: 'Iris', media: 'video' },
    irisBox: { name: 'Iris carré', cat: 'Iris', media: 'video' },
    pushL: { name: 'Poussée vers la gauche', cat: 'Glissement', media: 'video' },
    pushR: { name: 'Poussée vers la droite', cat: 'Glissement', media: 'video' },
    pushU: { name: 'Poussée vers le haut', cat: 'Glissement', media: 'video' },
    slideL: { name: 'Glissement entrant', cat: 'Glissement', media: 'video' },
    zoomIn: { name: 'Zoom croisé', cat: 'Zoom', media: 'video' },
    blurX: { name: 'Flou croisé', cat: 'Fondu', media: 'video' },
    acrossPower: { name: 'Puissance constante', cat: 'Fondu enchaîné audio', media: 'audio' },
    acrossGain: { name: 'Gain constant', cat: 'Fondu enchaîné audio', media: 'audio' },
  };
  NC.defaultVideoTransition = 'dissolve';
  NC.defaultAudioTransition = 'acrossPower';
  NC.defaultTransitionDur = 1; // secondes

  NC.BLEND_MODES = {
    'source-over': 'Normal', multiply: 'Produit', screen: 'Superposition', overlay: 'Incrustation', darken: 'Obscurcir', lighten: 'Éclaircir',
    'color-dodge': 'Densité couleur -', 'color-burn': 'Densité couleur +', 'hard-light': 'Lumière crue', 'soft-light': 'Lumière tamisée',
    difference: 'Différence', exclusion: 'Exclusion', hue: 'Teinte', saturation: 'Saturation', color: 'Couleur', luminosity: 'Luminosité', lighter: 'Ajout linéaire',
  };

  NC.LABEL_COLORS = { lavande: '#8d7fe0', ocean: '#3d8fd6', sarcelle: '#2bb6a6', foret: '#5aa64a', mangue: '#e0a43a', corail: '#e0665a', rose: '#d46ab2', ardoise: '#7b8896' };

  NC.makeEffect = function (type) {
    const def = NC.EFFECTS[type];
    const params = {};
    for (const p of def.params) params[p.key] = p.type === 'select' || p.type === 'color' || p.type === 'bool' ? p.def : NC.P(p.def);
    return { id: NC.uid('fx'), type, enabled: true, params };
  };
  NC.effectValues = function (fx, t) {
    const out = {};
    for (const k in fx.params) out[k] = NC.val(fx.params[k], t);
    return out;
  };

  NC.defaultText = () => ({
    text: 'Votre titre',
    font: 'Inter, Segoe UI, Arial, sans-serif',
    size: 120,
    weight: 700,
    italic: false,
    color: '#ffffff',
    align: 'center',
    stroke: false,
    strokeColor: '#000000',
    strokeWidth: 6,
    shadow: true,
    shadowColor: '#000000',
    shadowBlur: 18,
    bg: false,
    bgColor: '#000000',
    bgOpacity: 60,
    tracking: 0,
    lineHeight: 1.15,
  });

  NC.makeClip = function (o) {
    const S = NC.project.settings;
    const c = {
      id: NC.uid('clip'),
      type: o.type || 'video', // video | audio
      mediaId: o.mediaId || null,
      gen: o.gen || null, // 'title' pour les titres
      trackId: o.trackId,
      start: o.start || 0,
      in: o.in || 0,
      out: o.out != null ? o.out : 5,
      speed: 1,
      reverse: false,
      preservePitch: true,
      enabled: true,
      linkId: o.linkId || null,
      name: o.name || 'Clip',
      label: o.label || null,
      effects: [],
    };
    if (c.type === 'video') {
      c.motion = { posX: NC.P(S.width / 2), posY: NC.P(S.height / 2), scale: NC.P(100), scaleW: NC.P(100), uniform: true, rotation: NC.P(0), anchorX: NC.P(0), anchorY: NC.P(0), cropL: NC.P(0), cropT: NC.P(0), cropR: NC.P(0), cropB: NC.P(0) };
      c.opacity = { opacity: NC.P(100), blend: 'source-over' };
    } else {
      c.audio = { volume: NC.P(0), pan: NC.P(0) };
    }
    if (c.gen === 'title') c.text = Object.assign(NC.defaultText(), o.text || {});
    return c;
  };

  /* ---------- Traitements pixel ---------- */
  const smooth = (a, b, x) => {
    const t = NC.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const LOOKS = {
    // [ombres r,g,b], [hautes lumières r,g,b], saturation, relevé des noirs, contraste
    teal: { sh: [-0.05, 0.03, 0.08], hi: [0.08, 0.02, -0.07], sat: 1.1, lift: 0, con: 0.1 },
    vintage: { sh: [0.06, 0.03, -0.02], hi: [0.05, 0.03, -0.06], sat: 0.75, lift: 0.08, con: -0.05 },
    bleach: { sh: [0, 0, 0], hi: [0, 0, 0], sat: 0.45, lift: 0, con: 0.3 },
    cold: { sh: [-0.04, 0.0, 0.07], hi: [-0.03, 0.01, 0.05], sat: 0.85, lift: 0.02, con: 0.05 },
    warm: { sh: [0.05, 0.01, -0.04], hi: [0.1, 0.04, -0.08], sat: 1.15, lift: 0.01, con: 0.05 },
    noir: { sh: [0, 0, 0], hi: [0, 0, 0], sat: 0, lift: 0, con: 0.35 },
    fade: { sh: [0.03, 0.02, 0.05], hi: [0.02, 0.02, 0.0], sat: 0.7, lift: 0.12, con: -0.15 },
  };

  NC.buildLumetri = function (p) {
    const look = LOOKS[p.look] || null;
    const la = (p.lookAmt == null ? 100 : p.lookAmt) / 100;
    const luts = [new Uint8ClampedArray(256), new Uint8ClampedArray(256), new Uint8ClampedArray(256)];
    const expo = Math.pow(2, p.exposure || 0);
    const con = (p.contrast || 0) / 100 + (look ? look.con * la : 0);
    const T = (p.temperature || 0) / 100, Ti = (p.tint || 0) / 100;
    const chMul = [1 + T * 0.18 + Ti * 0.06, 1 - Ti * 0.14, 1 - T * 0.18 + Ti * 0.06];
    for (let i = 0; i < 256; i++) {
      let x = (i / 255) * expo;
      // tons clairs / foncés
      x += ((p.highlights || 0) / 100) * 0.3 * smooth(0.45, 1, x) * (x < 1 ? 1 : 0.5);
      x += ((p.shadows || 0) / 100) * 0.3 * (1 - smooth(0, 0.55, x));
      // blancs / noirs
      x *= 1 + ((p.whites || 0) / 100) * 0.25 * x;
      x += ((p.blacks || 0) / 100) * 0.12 * (1 - x);
      // contraste en S autour de 0.5
      if (con) {
        const c = 1 + con;
        x = (x - 0.5) * c + 0.5;
      }
      if (look) x = x * (1 - look.lift * la) + look.lift * la;
      for (let ch = 0; ch < 3; ch++) {
        let y = x * chMul[ch];
        if (look) {
          const sw = 1 - smooth(0, 0.6, x), hw = smooth(0.4, 1, x);
          y += (look.sh[ch] * sw + look.hi[ch] * hw) * la;
        }
        luts[ch][i] = NC.clamp(y, 0, 1) * 255;
      }
    }
    let sat = (p.saturation == null ? 100 : p.saturation) / 100;
    if (look) sat *= NC.lerp(1, look.sat, Math.min(la, 1)) * (la > 1 ? NC.lerp(1, look.sat, la - 1) : 1);
    return { luts, sat, vib: (p.vibrance || 0) / 100 };
  };

  NC.applyLumetri = function (data, L) {
    const { luts, sat, vib } = L;
    const R = luts[0], G = luts[1], B = luts[2];
    const doSat = sat !== 1 || vib !== 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      let r = R[data[i]], g = G[data[i + 1]], b = B[data[i + 2]];
      if (doSat) {
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        let f = sat;
        if (vib) {
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          const cs = mx ? (mx - mn) / mx : 0;
          f *= 1 + vib * (1 - cs);
        }
        r = l + (r - l) * f;
        g = l + (g - l) * f;
        b = l + (b - l) * f;
      }
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
  };

  NC.hexToRgb = (hex) => {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };

  NC.applyPixelEffect = function (type, p, img, w, h, r) {
    const d = img.data;
    switch (type) {
      case 'ultrakey': {
        const [kr, kg, kb] = NC.hexToRgb(p.color);
        const kcb = -0.1687 * kr - 0.3313 * kg + 0.5 * kb, kcr = 0.5 * kr - 0.4187 * kg - 0.0813 * kb;
        const tol = (p.tolerance / 100) * 160, soft = Math.max(1, (p.softness / 100) * 120);
        const spill = p.spill / 100;
        const kc = kg >= kr && kg >= kb ? 1 : kb >= kr ? 2 : 0;
        for (let i = 0; i < d.length; i += 4) {
          const R = d[i], G = d[i + 1], B = d[i + 2];
          const cb = -0.1687 * R - 0.3313 * G + 0.5 * B, cr = 0.5 * R - 0.4187 * G - 0.0813 * B;
          const dist = Math.hypot(cb - kcb, cr - kcr);
          const a = NC.clamp((dist - tol) / soft, 0, 1);
          d[i + 3] = d[i + 3] * a;
          if (spill > 0) {
            const o1 = d[i + ((kc + 1) % 3)], o2 = d[i + ((kc + 2) % 3)];
            const lim = (o1 + o2) / 2;
            if (d[i + kc] > lim) d[i + kc] = d[i + kc] - (d[i + kc] - lim) * spill;
          }
        }
        break;
      }
      case 'tint': {
        const b0 = NC.hexToRgb(p.black), w0 = NC.hexToRgb(p.white), a = p.amount / 100;
        for (let i = 0; i < d.length; i += 4) {
          const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
          for (let c = 0; c < 3; c++) d[i + c] = d[i + c] * (1 - a) + (b0[c] + (w0[c] - b0[c]) * l) * a;
        }
        break;
      }
      case 'posterize': {
        const n = Math.max(2, Math.round(p.levels)) - 1;
        for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = Math.round((d[i + c] / 255) * n) / n * 255;
        break;
      }
      case 'noise': {
        const a = (p.amount / 100) * 120;
        for (let i = 0; i < d.length; i += 4) {
          const n = (Math.random() - 0.5) * a;
          d[i] += n; d[i + 1] += n; d[i + 2] += n;
        }
        break;
      }
      case 'rgbsplit': {
        const off = Math.round(p.amount * r);
        if (!off) break;
        const src = new Uint8ClampedArray(d);
        for (let y = 0; y < h; y++) {
          const row = y * w;
          for (let x = 0; x < w; x++) {
            const i = (row + x) * 4;
            const xr = Math.min(w - 1, x + off), xb = Math.max(0, x - off);
            d[i] = src[(row + xr) * 4];
            d[i + 2] = src[(row + xb) * 4 + 2];
          }
        }
        break;
      }
      case 'sharpen': {
        const k = p.amount / 100;
        const src = new Uint8ClampedArray(d);
        const W4 = w * 4;
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const i = (y * w + x) * 4;
            for (let c = 0; c < 3; c++) {
              const v = src[i + c] * (1 + 4 * k) - k * (src[i + c - 4] + src[i + c + 4] + src[i + c - W4] + src[i + c + W4]);
              d[i + c] = v;
            }
          }
        }
        break;
      }
    }
  };

  // complète les clips créés avant l'ajout de ces paramètres
  NC.ensureMotion = function (c) {
    const m = c.motion;
    if (!m) return;
    for (const k of ['scaleW', 'cropL', 'cropT', 'cropR', 'cropB']) if (!m[k]) m[k] = NC.P(k === 'scaleW' ? 100 : 0);
    if (m.uniform === undefined) m.uniform = true;
  };
})();
