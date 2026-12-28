'use strict';
/* Karten, Handbewertung und Gewinnwahrscheinlichkeit.
   Karte = Ganzzahl 0..51, Rang = (c >> 2) + 2 (2..14), Farbe = c & 3 (0 Pik, 1 Herz, 2 Karo, 3 Kreuz). */

const Cards = (() => {
  const RANK_CHARS = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'B', 12: 'D', 13: 'K', 14: 'A' };
  const SUIT_KEYS = ['s', 'h', 'd', 'c'];
  const SUIT_SYMBOLS = ['♠', '♥', '♦', '♣'];
  const RANK_SINGULAR = { 2: 'Zwei', 3: 'Drei', 4: 'Vier', 5: 'Fünf', 6: 'Sechs', 7: 'Sieben', 8: 'Acht', 9: 'Neun', 10: 'Zehn', 11: 'Bube', 12: 'Dame', 13: 'König', 14: 'Ass' };
  const RANK_PLURAL = { 2: 'Zweien', 3: 'Dreien', 4: 'Vieren', 5: 'Fünfen', 6: 'Sechsen', 7: 'Siebenen', 8: 'Achten', 9: 'Neunen', 10: 'Zehnen', 11: 'Buben', 12: 'Damen', 13: 'Könige', 14: 'Asse' };
  const CATEGORY_NAMES = ['Höchste Karte', 'Ein Paar', 'Zwei Paare', 'Drilling', 'Straße', 'Flush', 'Full House', 'Vierling', 'Straight Flush'];

  const rankOf = c => (c >> 2) + 2;
  const suitOf = c => c & 3;
  const label = c => RANK_CHARS[rankOf(c)] + SUIT_SYMBOLS[suitOf(c)];

  function newDeck() {
    const d = [];
    for (let i = 0; i < 52; i++) d.push(i);
    return d;
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function popcount(x) {
    let n = 0;
    while (x) { x &= x - 1; n++; }
    return n;
  }

  function straightHigh(mask) {
    if (mask & (1 << 14)) mask |= 1 << 1;
    for (let h = 14; h >= 5; h--) {
      if (((mask >> (h - 4)) & 0x1f) === 0x1f) return h;
    }
    return 0;
  }

  function topRanks(mask, n, exclude) {
    const out = [];
    for (let r = 14; r >= 2 && out.length < n; r--) {
      if ((mask & (1 << r)) && !(exclude && exclude.includes(r))) out.push(r);
    }
    return out;
  }

  function encode(cat, ranks) {
    let v = cat;
    for (let i = 0; i < 5; i++) v = v * 16 + (ranks[i] || 0);
    return v;
  }

  /* Bewertet 5 bis 7 Karten. Größerer Wert = bessere Hand. */
  function evaluate(cards) {
    const counts = new Array(15).fill(0);
    const suitMasks = [0, 0, 0, 0];
    const suitCounts = [0, 0, 0, 0];
    let all = 0;
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      const r = (c >> 2) + 2, s = c & 3;
      counts[r]++;
      suitMasks[s] |= 1 << r;
      suitCounts[s]++;
      all |= 1 << r;
    }
    let flushMask = 0;
    for (let s = 0; s < 4; s++) if (suitCounts[s] >= 5) flushMask = suitMasks[s];
    if (flushMask) {
      const sf = straightHigh(flushMask);
      if (sf) return encode(8, [sf]);
    }
    let quad = 0;
    const trips = [], pairs = [];
    for (let r = 14; r >= 2; r--) {
      if (counts[r] === 4) quad = r;
      else if (counts[r] === 3) trips.push(r);
      else if (counts[r] === 2) pairs.push(r);
    }
    if (quad) return encode(7, [quad, topRanks(all, 1, [quad])[0]]);
    if (trips.length >= 2) return encode(6, [trips[0], trips[1]]);
    if (trips.length && pairs.length) return encode(6, [trips[0], pairs[0]]);
    if (flushMask) return encode(5, topRanks(flushMask, 5));
    const st = straightHigh(all);
    if (st) return encode(4, [st]);
    if (trips.length) return encode(3, [trips[0]].concat(topRanks(all, 2, [trips[0]])));
    if (pairs.length >= 2) return encode(2, [pairs[0], pairs[1], topRanks(all, 1, [pairs[0], pairs[1]])[0]]);
    if (pairs.length) return encode(1, [pairs[0]].concat(topRanks(all, 3, [pairs[0]])));
    return encode(0, topRanks(all, 5));
  }

  function decode(score) {
    const ranks = [];
    let v = score;
    for (let i = 0; i < 5; i++) { ranks.unshift(v % 16); v = Math.floor(v / 16); }
    return { cat: v, ranks };
  }

  function describe(score) {
    const { cat, ranks } = decode(score);
    const [a, b] = ranks;
    switch (cat) {
      case 0: return 'Höchste Karte ' + RANK_SINGULAR[a];
      case 1: return 'Ein Paar ' + RANK_PLURAL[a];
      case 2: return 'Zwei Paare, ' + RANK_PLURAL[a] + ' und ' + RANK_PLURAL[b];
      case 3: return 'Drilling ' + RANK_PLURAL[a];
      case 4: return 'Straße bis ' + RANK_SINGULAR[a];
      case 5: return 'Flush, ' + RANK_SINGULAR[a] + ' hoch';
      case 6: return 'Full House, ' + RANK_PLURAL[a] + ' über ' + RANK_PLURAL[b];
      case 7: return 'Vierling ' + RANK_PLURAL[a];
      case 8: return a === 14 ? 'Royal Flush' : 'Straight Flush bis ' + RANK_SINGULAR[a];
    }
    return '';
  }

  /* Liefert die fünf Karten, die die beste Hand bilden (für die Hervorhebung). */
  function bestFive(cards) {
    if (cards.length <= 5) return { cards: cards.slice(), score: evaluate(cards) };
    let best = null, bestScore = -1;
    const n = cards.length;
    const consider = five => {
      const s = evaluate(five);
      if (s > bestScore) { bestScore = s; best = five; }
    };
    if (n === 6) {
      for (let a = 0; a < 6; a++) consider(cards.filter((_, i) => i !== a));
    } else {
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) consider(cards.filter((_, i) => i !== a && i !== b));
    }
    return { cards: best, score: bestScore };
  }

  /* ---------- Vorbewertung der Starthände (Chen-Formel → Perzentil) ---------- */
  function chen(c1, c2) {
    let r1 = rankOf(c1), r2 = rankOf(c2);
    if (r2 > r1) { const t = r1; r1 = r2; r2 = t; }
    const base = { 14: 10, 13: 8, 12: 7, 11: 6 };
    let score = base[r1] || r1 / 2;
    if (r1 === r2) {
      score = Math.max(5, score * 2);
      if (r1 === 5) score = 6;
      return score;
    }
    if (suitOf(c1) === suitOf(c2)) score += 2;
    const gap = r1 - r2 - 1;
    if (gap === 1) score -= 1;
    else if (gap === 2) score -= 2;
    else if (gap === 3) score -= 4;
    else if (gap >= 4) score -= 5;
    if (gap <= 1 && r1 < 12) score += 1;
    return score;
  }

  const handKey = (c1, c2) => {
    let r1 = rankOf(c1), r2 = rankOf(c2);
    if (r2 > r1) { const t = r1; r1 = r2; r2 = t; }
    return r1 * 100 + r2 * 2 + (suitOf(c1) === suitOf(c2) && r1 !== r2 ? 1 : 0);
  };

  const percentileTable = (() => {
    const combos = [];
    for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) combos.push([handKey(a, b), chen(a, b)]);
    combos.sort((x, y) => x[1] - y[1]);
    const table = {};
    const n = combos.length;
    // Gleiche Chen-Werte bekommen dasselbe (mittlere) Perzentil
    let i = 0;
    while (i < n) {
      let j = i;
      while (j + 1 < n && combos[j + 1][1] === combos[i][1]) j++;
      const pct = (i + j + 1) / (2 * n);
      for (let k = i; k <= j; k++) table[combos[k][0]] = pct;
      i = j + 1;
    }
    return table;
  })();

  /* 0..1, 1 = beste Starthand (AA) */
  const preflopPercentile = (c1, c2) => percentileTable[handKey(c1, c2)];

  /* ---------- Monte-Carlo-Gewinnwahrscheinlichkeit ----------
     ranges: pro Gegner eine Mindest-Perzentile seiner Starthand (0 = beliebig). */
  function equity(hole, board, ranges, iterations) {
    const known = new Set(hole.concat(board));
    const rest = [];
    for (let i = 0; i < 52; i++) if (!known.has(i)) rest.push(i);
    const need = 5 - board.length;
    let score = 0;
    const iters = iterations || 300;
    for (let it = 0; it < iters; it++) {
      const deck = rest.slice();
      let top = deck.length;
      const draw = () => {
        const j = Math.floor(Math.random() * top);
        top--;
        const c = deck[j]; deck[j] = deck[top]; deck[top] = c;
        return c;
      };
      const opp = [];
      for (let o = 0; o < ranges.length; o++) {
        let h1, h2, tries = 0;
        const minPct = ranges[o];
        for (;;) {
          const saveTop = top;
          h1 = draw(); h2 = draw();
          if (minPct <= 0 || tries >= 12 || preflopPercentile(h1, h2) >= minPct) break;
          // Zurücklegen und neu ziehen
          top = saveTop;
          tries++;
        }
        opp.push(h1, h2);
      }
      const fullBoard = board.slice();
      for (let k = 0; k < need; k++) fullBoard.push(draw());
      const mine = evaluate(hole.concat(fullBoard));
      let best = 0, ties = 0, lost = false;
      for (let o = 0; o < ranges.length; o++) {
        const s = evaluate([opp[2 * o], opp[2 * o + 1]].concat(fullBoard));
        if (s > mine) { lost = true; break; }
        if (s === mine) ties++;
        if (s > best) best = s;
      }
      if (!lost) score += 1 / (ties + 1);
    }
    return score / iters;
  }

  return {
    RANK_CHARS, SUIT_KEYS, SUIT_SYMBOLS, CATEGORY_NAMES,
    rankOf, suitOf, label, newDeck, shuffle, evaluate, decode, describe, bestFive,
    preflopPercentile, equity, chen, popcount
  };
})();
