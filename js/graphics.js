'use strict';
/* Alle Grafiken werden hier als SVG erzeugt – keine externen Bilder. */

const Gfx = (() => {
  const SUIT_IDS = ['suit-s', 'suit-h', 'suit-d', 'suit-c'];
  const CLASSIC = ['#15171c', '#c8102e', '#c8102e', '#15171c'];
  const FOUR = ['#15171c', '#d0202e', '#1d5fd0', '#1b8a3c'];

  function suitColor(s, fourColor) { return (fourColor ? FOUR : CLASSIC)[s]; }

  function cardFace(c, fourColor) {
    const r = Cards.rankOf(c), s = Cards.suitOf(c);
    const col = suitColor(s, fourColor);
    const rc = Cards.RANK_CHARS[r];
    const isFace = r >= 11 && r <= 13;
    const fs = rc.length > 1 ? 40 : 46;
    let center;
    if (isFace) {
      center = `
        <rect x="44" y="58" width="48" height="72" rx="6" fill="${col}" opacity="0.08"/>
        <rect x="44" y="58" width="48" height="72" rx="6" fill="none" stroke="${col}" stroke-width="2" opacity="0.55"/>
        ${faceEmblem(r, col)}
        <use href="#${SUIT_IDS[s]}" x="56" y="104" width="24" height="24" fill="${col}"/>`;
    } else {
      center = `<use href="#${SUIT_IDS[s]}" x="42" y="62" width="54" height="66" fill="${col}"/>`;
    }
    return `<svg viewBox="0 0 100 140" class="card-svg" aria-label="${Cards.label(c)}">
      <rect x="1" y="1" width="98" height="138" rx="9" fill="url(#cardFaceGrad)" stroke="#b9b2a4" stroke-width="1.5"/>
      <text x="8" y="44" font-size="${fs}" font-weight="800" fill="${col}" font-family="'Trebuchet MS','DejaVu Sans',Arial,sans-serif" letter-spacing="-3">${rc}</text>
      <use href="#${SUIT_IDS[s]}" x="9" y="52" width="24" height="26" fill="${col}"/>
      ${center}
    </svg>`;
  }

  function faceEmblem(r, col) {
    if (r === 13) { // König: Krone
      return `<path d="M52 92 L52 72 L60 82 L68 66 L76 82 L84 72 L84 92 Z" fill="${col}"/>
              <rect x="52" y="94" width="32" height="5" rx="2" fill="${col}"/>`;
    }
    if (r === 12) { // Dame: Diadem mit Perle
      return `<path d="M50 94 Q68 70 86 94 Q68 84 50 94 Z" fill="${col}"/>
              <circle cx="68" cy="72" r="5" fill="${col}"/>
              <circle cx="56" cy="84" r="2.6" fill="${col}"/><circle cx="80" cy="84" r="2.6" fill="${col}"/>`;
    }
    // Bube: Hut mit Feder
    return `<path d="M50 96 Q68 86 86 96 L80 88 Q68 70 56 88 Z" fill="${col}"/>
            <path d="M74 80 Q88 62 82 58 Q78 70 70 80 Z" fill="${col}" opacity="0.75"/>`;
  }

  function cardBack() {
    return `<svg viewBox="0 0 100 140" class="card-svg">
      <rect x="1" y="1" width="98" height="138" rx="9" fill="#7a1022" stroke="#f2e3c4" stroke-width="2"/>
      <rect x="7" y="7" width="86" height="126" rx="6" fill="url(#backPattern)" stroke="#e8c877" stroke-width="1.5"/>
      <circle cx="50" cy="70" r="19" fill="#5a0a18" stroke="#e8c877" stroke-width="2"/>
      <use href="#suit-s" x="38" y="56" width="24" height="26" fill="#e8c877"/>
    </svg>`;
  }

  function cardEl(c, faceUp, fourColor, extraClass) {
    const cls = 'card' + (faceUp ? ' face' : ' back') + (extraClass ? ' ' + extraClass : '');
    return `<div class="${cls}" data-card="${faceUp ? c : ''}">${faceUp ? cardFace(c, fourColor) : cardBack()}</div>`;
  }

  /* ---------- Chips ---------- */
  const DENOMS = [
    [100000, '#1a1a1a', '#f0c14b'], [25000, '#e06c1b', '#fff'], [5000, '#7a3fb5', '#fff'], [1000, '#e2b420', '#5a3b00'],
    [500, '#6b2fa3', '#f6e7ff'], [100, '#1d1d22', '#f2f2f2'], [25, '#1f8a46', '#fff'], [5, '#c62a2a', '#fff'], [1, '#e9e6dc', '#3a62b5']
  ];

  function chipSVG(color, stripe) {
    return `<svg viewBox="0 0 40 40" class="chip-svg">
      <circle cx="20" cy="20" r="19" fill="${color}" stroke="rgba(0,0,0,.45)" stroke-width="1"/>
      <circle cx="20" cy="20" r="16" fill="none" stroke="${stripe}" stroke-width="5" stroke-dasharray="6.3 6.3"/>
      <circle cx="20" cy="20" r="11" fill="${color}" stroke="${stripe}" stroke-width="1.2" opacity=".95"/>
      <circle cx="20" cy="20" r="7" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="1"/>
    </svg>`;
  }

  function chipStack(amount, max) {
    const chips = [];
    let rest = Math.round(amount);
    for (const [v, col, stripe] of DENOMS) {
      while (rest >= v && chips.length < (max || 7)) { chips.push([col, stripe]); rest -= v; }
    }
    if (!chips.length) chips.push(DENOMS[DENOMS.length - 1].slice(1));
    return `<div class="chipstack">${chips.map((c, i) => `<div class="chip" style="--i:${i}">${chipSVG(c[0], c[1])}</div>`).join('')}</div>`;
  }

  /* ---------- Avatare ---------- */
  function mulberry(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

  function avatar(seed, opts) {
    opts = opts || {};
    const rng = mulberry(seed);
    const bg = pick(rng, ['#2d6a8f', '#8f3b2d', '#3d7a4a', '#6b4a8f', '#8f7a2d', '#2d8f86', '#8f2d5c', '#4a5a6b']);
    const skin = pick(rng, ['#f5d0b0', '#e8b48e', '#c98e66', '#a66c45', '#7b4a2c', '#f0c8a0']);
    const hairCol = pick(rng, ['#2b1b12', '#5a3a1e', '#a0662b', '#d9b35b', '#1a1a1a', '#8a8a8a', '#b8412a', '#e6e0d0']);
    const shirt = pick(rng, ['#203040', '#5b1e2a', '#1e4b33', '#3b2f5c', '#614a1e', '#1b4f6b', '#333']);
    const hairStyle = Math.floor(rng() * 6);
    const glasses = rng() < 0.3;
    const shades = opts.style === 'hai' || (rng() < 0.08);
    const beard = rng() < 0.25;
    const mustache = !beard && rng() < 0.2;
    const hat = opts.style === 'wild' ? 'cap' : (rng() < 0.12 ? 'fedora' : null);
    const smile = rng();

    let hair = '';
    switch (hairStyle) {
      case 0: hair = `<path d="M28 44 Q30 18 50 18 Q70 18 72 44 Q66 30 50 30 Q34 30 28 44 Z" fill="${hairCol}"/>`; break;
      case 1: hair = `<path d="M26 52 Q22 16 50 16 Q78 16 74 52 L70 40 Q60 28 44 30 Q32 32 30 42 Z" fill="${hairCol}"/>`; break;
      case 2: hair = `<path d="M24 70 Q18 16 50 15 Q82 16 76 70 Q74 44 70 36 Q50 26 30 36 Q26 44 24 70 Z" fill="${hairCol}"/>`; break;
      case 3: hair = `<path d="M30 36 Q50 22 70 36 Q64 26 50 25 Q36 26 30 36 Z" fill="${hairCol}"/>`; break;
      case 4: hair = `<circle cx="50" cy="20" r="9" fill="${hairCol}"/><path d="M28 46 Q28 22 50 22 Q72 22 72 46 Q64 32 50 32 Q36 32 28 46 Z" fill="${hairCol}"/>`; break;
      default: hair = `<path d="M27 46 L31 26 L38 32 L44 22 L50 30 L56 21 L62 31 L69 25 L73 46 Q62 33 50 33 Q38 33 27 46 Z" fill="${hairCol}"/>`;
    }
    let hatSvg = '';
    if (hat === 'cap') hatSvg = `<path d="M27 38 Q28 16 50 16 Q72 16 73 38 Z" fill="#c0392b"/><path d="M50 36 L86 38 Q80 44 50 40 Z" fill="#962d22"/>`;
    if (hat === 'fedora') hatSvg = `<ellipse cx="50" cy="32" rx="32" ry="6" fill="#2a2a2a"/><path d="M33 32 Q34 12 50 12 Q66 12 67 32 Z" fill="#2f2f2f"/><rect x="33" y="26" width="34" height="4" fill="#8a1c1c"/>`;

    const eyes = shades
      ? `<rect x="34" y="44" width="13" height="8" rx="3" fill="#111"/><rect x="53" y="44" width="13" height="8" rx="3" fill="#111"/><path d="M47 47 L53 47" stroke="#111" stroke-width="2"/>`
      : `<circle cx="41" cy="48" r="3" fill="#1d1d1d"/><circle cx="59" cy="48" r="3" fill="#1d1d1d"/><circle cx="42" cy="47" r="1" fill="#fff"/><circle cx="60" cy="47" r="1" fill="#fff"/>
         ${glasses ? `<circle cx="41" cy="48" r="7" fill="none" stroke="#222" stroke-width="2"/><circle cx="59" cy="48" r="7" fill="none" stroke="#222" stroke-width="2"/><path d="M48 48 L52 48" stroke="#222" stroke-width="2"/>` : ''}`;
    const mouth = smile > 0.6
      ? `<path d="M42 62 Q50 70 58 62" stroke="#5a2a1a" stroke-width="2.5" fill="none" stroke-linecap="round"/>`
      : smile > 0.25 ? `<path d="M43 64 Q50 67 57 64" stroke="#5a2a1a" stroke-width="2.5" fill="none" stroke-linecap="round"/>`
      : `<path d="M44 65 L56 65" stroke="#5a2a1a" stroke-width="2.5" stroke-linecap="round"/>`;
    const facial = beard ? `<path d="M32 56 Q34 80 50 80 Q66 80 68 56 Q64 70 50 71 Q36 70 32 56 Z" fill="${hairCol}"/>`
      : mustache ? `<path d="M40 60 Q50 55 60 60 Q50 59 40 60 Z" fill="${hairCol}" stroke="${hairCol}" stroke-width="2"/>` : '';

    const human = opts.human
      ? (() => {
          const capCol = pick(rng, ['#f0b429', '#e07a3d', '#d9c27a', '#c45c4a', '#7eb0d6']);
          return `<path d="M26 40 Q28 15 50 15 Q72 15 74 40 Z" fill="${capCol}"/><path d="M50 37 L84 40 Q76 46 50 41 Z" fill="#c98a0b"/><text x="50" y="33" font-size="12" font-weight="900" text-anchor="middle" fill="#3a2600" font-family="Arial,sans-serif">C</text>`;
        })()
      : '';

    return `<svg viewBox="0 0 100 100" class="avatar-svg">
      <rect width="100" height="100" fill="${opts.human ? '#c2410c' : bg}"/>
      <circle cx="50" cy="50" r="48" fill="rgba(255,255,255,.07)"/>
      <path d="M14 100 Q16 76 50 76 Q84 76 86 100 Z" fill="${opts.human ? '#1f3b57' : shirt}"/>
      <rect x="44" y="64" width="12" height="14" fill="${skin}"/>
      <ellipse cx="50" cy="49" rx="21" ry="24" fill="${skin}"/>
      <ellipse cx="29" cy="51" rx="3.5" ry="5" fill="${skin}"/><ellipse cx="71" cy="51" rx="3.5" ry="5" fill="${skin}"/>
      ${opts.human ? '' : hair}
      ${facial}${eyes}${mouth}
      ${opts.human ? human : hatSvg}
    </svg>`;
  }

  /* ---------- Logo ---------- */
  function logo(size) {
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" class="logo-svg">
      <defs><linearGradient id="lg-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe39a"/><stop offset="1" stop-color="#c8901d"/></linearGradient></defs>
      <circle cx="32" cy="32" r="30" fill="#0f3b2a" stroke="url(#lg-gold)" stroke-width="3"/>
      <circle cx="32" cy="32" r="24" fill="none" stroke="#e8c877" stroke-width="1" stroke-dasharray="3 3"/>
      <use href="#suit-s" x="17" y="16" width="30" height="32" fill="url(#lg-gold)"/>
      <text x="32" y="40" text-anchor="middle" font-size="13" font-weight="900" fill="#0f3b2a" font-family="Georgia,serif">C</text>
      <path d="M22 12 L26 6 L32 10 L38 6 L42 12 Z" fill="url(#lg-gold)"/>
    </svg>`;
  }

  /* Mini-Tischvorschau für die Lobby */
  function miniTable(seats, occupied, theme) {
    const felt = THEMES[theme] ? THEMES[theme].felt : '#1f7a4a';
    let dots = '';
    for (let i = 0; i < seats; i++) {
      const a = (90 + i * 360 / seats) * Math.PI / 180;
      const x = 60 + 50 * Math.cos(a), y = 34 + 28 * Math.sin(a);
      dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.5" fill="${i < occupied ? '#f0c14b' : 'rgba(255,255,255,.18)'}" stroke="rgba(0,0,0,.4)"/>`;
    }
    return `<svg viewBox="0 0 120 68" class="mini-table">
      <rect x="14" y="10" width="92" height="48" rx="24" fill="#4a2c17"/>
      <rect x="19" y="15" width="82" height="38" rx="19" fill="${felt}"/>
      ${dots}
    </svg>`;
  }

  const THEMES = {
    gruen:    { felt: '#1f7a4a', feltDark: '#0d3f25', accent: '#f0c14b' },
    petrol:   { felt: '#14707a', feltDark: '#073a40', accent: '#ffd27a' },
    rot:      { felt: '#8e2430', feltDark: '#4a0d15', accent: '#ffd27a' },
    blau:     { felt: '#1f4f8f', feltDark: '#0b2549', accent: '#9fd3ff' },
    bordeaux: { felt: '#5e1f3b', feltDark: '#2c0a1b', accent: '#f0c14b' },
    violett:  { felt: '#4b2a86', feltDark: '#1f0f42', accent: '#e8d7ff' }
  };

  /* Illustration für die Lobby */
  function heroArt() {
    const aS = 12 * 4 + 0, kH = 11 * 4 + 1;
    return `<svg viewBox="0 0 420 220" class="hero-svg">
      <defs>
        <radialGradient id="spot" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="rgba(255,226,150,.35)"/><stop offset="1" stop-color="rgba(255,226,150,0)"/></radialGradient>
      </defs>
      <ellipse cx="210" cy="120" rx="200" ry="95" fill="url(#spot)"/>
      <g transform="translate(150 40) rotate(-12 50 70)"><g transform="scale(0.95)">${stripSvg(cardFace(aS, false))}</g></g>
      <g transform="translate(205 34) rotate(10 50 70)"><g transform="scale(0.95)">${stripSvg(cardFace(kH, false))}</g></g>
      ${stackSvg(80, 170, '#c62a2a', '#fff', 7)}
      ${stackSvg(112, 176, '#1d1d22', '#f2f2f2', 5)}
      ${stackSvg(322, 172, '#1f8a46', '#fff', 8)}
      ${stackSvg(352, 178, '#e2b420', '#5a3b00', 4)}
    </svg>`;
  }
  function stripSvg(s) { return s.replace(/<svg[^>]*>/, '<g>').replace('</svg>', '</g>'); }
  function stackSvg(x, y, col, stripe, n) {
    let out = '';
    for (let i = 0; i < n; i++) {
      const yy = y - i * 6;
      out += `<ellipse cx="${x}" cy="${yy + 3}" rx="18" ry="7" fill="rgba(0,0,0,.35)"/>
        <ellipse cx="${x}" cy="${yy}" rx="18" ry="7" fill="${col}" stroke="rgba(0,0,0,.4)"/>
        <ellipse cx="${x}" cy="${yy}" rx="14" ry="5" fill="none" stroke="${stripe}" stroke-width="2.5" stroke-dasharray="4 4"/>`;
    }
    return out;
  }

  /* Stationszeichen und Einladungskarte der Kampagne, im selben SVG-Stil */
  function stationMark(theme) {
    const th = THEMES[theme] || THEMES.gruen;
    return `<svg viewBox="0 0 120 68" class="mini-table station-mark">
      <rect x="8" y="8" width="104" height="52" rx="10" fill="#2a1c10" stroke="#e8c877" stroke-width="1.5"/>
      <rect x="16" y="16" width="88" height="36" rx="8" fill="${th.felt}"/>
      <circle cx="60" cy="34" r="9" fill="${th.accent}" opacity=".9"/>
      <path d="M60 28 L62.2 32.4 L67 33 L63.4 36.2 L64.4 41 L60 38.4 L55.6 41 L56.6 36.2 L53 33 L57.8 32.4 Z" fill="${th.feltDark}"/>
    </svg>`;
  }

  function inviteCard() {
    return `<svg viewBox="0 0 220 140" class="invite-card" aria-hidden="true">
      <rect x="6" y="8" width="208" height="124" rx="10" fill="#f4ead2" stroke="#c8901d" stroke-width="3"/>
      <rect x="16" y="18" width="188" height="104" rx="6" fill="none" stroke="#8a6a28" stroke-width="1" stroke-dasharray="4 3"/>
      <text x="110" y="48" text-anchor="middle" font-family="Georgia,serif" font-size="16" fill="#5a3b00">Clubkarte</text>
      <text x="110" y="74" text-anchor="middle" font-family="Georgia,serif" font-size="13" fill="#3a2a12">Cornys Pokerclub</text>
      <path d="M70 92 H150" stroke="#c8901d" stroke-width="1.5"/>
      <text x="110" y="112" text-anchor="middle" font-family="Georgia,serif" font-size="11" fill="#6a5428">nur für diese Saison</text>
    </svg>`;
  }

  return { cardEl, cardFace, cardBack, chipStack, chipSVG, avatar, logo, miniTable, heroArt, stationMark, inviteCard, THEMES, suitColor };
})();
