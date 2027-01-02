'use strict';
/* Computergegner: Entscheidungen auf Basis von Starthand-Perzentil, Position,
   Pot-Odds, simulierter Gewinnwahrscheinlichkeit und einer Spielerpersönlichkeit. */

const AI = (() => {
  const STYLES = {
    fels:    { label: 'Fels',        desc: 'spielt sehr wenige Hände',        tight: 0.85, aggr: 0.30, bluff: 0.03 },
    hai:     { label: 'Hai',         desc: 'tight und aggressiv',             tight: 0.68, aggr: 0.78, bluff: 0.12 },
    wild:    { label: 'Draufgänger', desc: 'locker und sehr aggressiv',       tight: 0.30, aggr: 0.88, bluff: 0.24 },
    station: { label: 'Mitgeher',    desc: 'geht gern mit, erhöht selten',    tight: 0.35, aggr: 0.18, bluff: 0.04 },
    solide:  { label: 'Solide',      desc: 'ausgewogen',                      tight: 0.58, aggr: 0.52, bluff: 0.08 },
    fuchs:   { label: 'Fuchs',       desc: 'trickreich, blufft gern spät',    tight: 0.55, aggr: 0.62, bluff: 0.18 }
  };
  const STYLE_KEYS = Object.keys(STYLES);

  /* Gedächtnis über Cornys Spielweise: nur sichtbare Aktionen (Passen, Mitgehen, Erhöhen),
     niemals seine verdeckten Karten. Bleibt lokal erhalten, auch nach dem Neuladen. */
  /* Vor dem Flop zählt nur die Handauswahl (sonst wirkt jeder, der schwache Karten wegwirft,
     "ängstlich"); wie jemand auf Einsätze reagiert, wird erst nach dem Flop gemessen. */
  const model = { hands: 0, vpip: 0, pfr: 0, open: 0, bets: 0, facing: 0, folds: 0, calls: 0, raises: 0 };
  const MODEL_KEYS = ['hands', 'vpip', 'pfr', 'open', 'bets', 'facing', 'folds', 'calls', 'raises'];
  const READ_KEY = 'cornysPokerclub.read.v1';
  let lastTable = null, seenHand = null, playedHand = null, raisedHand = null;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

  function canStore() { return typeof localStorage !== 'undefined'; }

  function loadModel() {
    if (!canStore()) return;
    try {
      const raw = JSON.parse(localStorage.getItem(READ_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return;
      for (const k of MODEL_KEYS) model[k] = Math.max(0, raw[k] | 0);
    } catch (e) { /* kein gespeichertes Bild */ }
  }

  function saveModel() {
    if (!canStore()) return;
    try { localStorage.setItem(READ_KEY, JSON.stringify(exportModel())); } catch (e) { /* Speichern nicht möglich */ }
  }

  /* Das Bild bleibt kurz: nach vielen Händen werden die Zähler halbiert, die Ausschläge bleiben klein. */
  function trimModel() {
    if (model.hands <= 160) return;
    for (const k of MODEL_KEYS) model[k] = Math.round(model[k] / 2);
  }

  function exportModel() {
    const out = {};
    for (const k of MODEL_KEYS) out[k] = model[k] | 0;
    return out;
  }

  function importModel(raw) {
    for (const k of MODEL_KEYS) model[k] = raw && typeof raw === 'object' ? Math.max(0, raw[k] | 0) : 0;
    trimModel();
    saveModel();
  }

  loadModel();

  function observe(table, p, type, legal) {
    if (table !== lastTable) { lastTable = table; seenHand = playedHand = raisedHand = null; }
    if (table.street === 'preflop') {
      const id = table.handNo;
      if (seenHand !== id) { seenHand = id; model.hands++; }
      if ((type === 'call' || type === 'raise') && playedHand !== id) { playedHand = id; model.vpip++; }
      if (type === 'raise' && raisedHand !== id) { raisedHand = id; model.pfr++; }
      trimModel();
      saveModel();
      return;
    }
    if (legal.toCall > 0) {
      model.facing++;
      if (type === 'fold') model.folds++;
      else if (type === 'call') model.calls++;
      else if (type === 'raise') model.raises++;
    } else {
      model.open++;
      if (type === 'raise') model.bets++;
    }
    trimModel();
    saveModel();
  }

  function playerRead() {
    const m = model;
    const post = m.open + m.facing;
    const n = m.hands;
    const conf = Math.min(1, (m.hands + post) / 60);
    const loose = m.hands ? m.vpip / m.hands : 0.25;
    const raiseRate = m.hands ? m.pfr / m.hands : 0.12;
    const foldRate = m.facing ? m.folds / m.facing : 0.4;
    const callRate = m.facing ? m.calls / m.facing : 0.4;
    const aggr = post ? (m.bets + m.raises) / post : 0.25;
    // Bewusst kleine Ausschläge, damit die Bots schlagbar bleiben.
    const bluffMult = 1 + clamp((foldRate - 0.4) * 1.2, -0.4, 0.4) * conf;
    const rangeShift = clamp((aggr - 0.25) * 0.4 + (loose - 0.25) * 0.3, -0.06, 0.12) * conf;
    const valueShift = clamp((callRate - 0.4) * 0.2, -0.03, 0.05) * conf;
    let label = 'Noch unbekannt';
    if (conf >= 0.3) {
      if (aggr > 0.4 || raiseRate > 0.3) label = 'Aggressiv – die Bots gehen öfter mit';
      else if (m.facing >= 8 && callRate > 0.55) label = 'Mitgeher – die Bots bluffen seltener und setzen öfter auf gute Hände';
      else if (m.facing >= 8 && foldRate > 0.55) label = 'Vorsichtig – die Bots bluffen öfter';
      else if (loose < 0.18) label = 'Wählerisch – die Bots nehmen deine Einsätze ernst';
      else label = 'Ausgewogen';
    }
    return { n, conf, loose, raiseRate, foldRate, callRate, aggr, facing: m.facing, bluffMult, rangeShift, valueShift, label };
  }

  function resetModel() {
    for (const k in model) model[k] = 0;
    lastTable = seenHand = playedHand = raisedHand = null;
    saveModel();
  }

  const rand = () => Math.random();
  const noise = amp => (rand() - 0.5) * 2 * amp;

  function roundChips(x, unit) {
    return Math.max(unit, Math.round(x / unit) * unit);
  }

  /* Wie weit ist der Spieler vom Button entfernt? 1 = Button (beste Position), 0 = früh. */
  function positionFactor(table, player) {
    const order = table.handOrder(); // Spieler in Aktionsreihenfolge nach dem Flop, Button zuletzt
    const live = order.filter(p => !p.folded);
    const i = live.indexOf(player);
    if (live.length <= 1 || i < 0) return 0.5;
    return i / (live.length - 1);
  }

  function opponentRange(p, street, read) {
    let r;
    if (p.preflopRole === 'raise') r = 0.72;
    else if (p.preflopRole === 'call') r = 0.48;
    else r = 0.15;
    if (street !== 'preflop' && p.aggressiveThisStreet) r += 0.1;
    if (p.style === 'wild') r -= 0.2;
    else if (p.style === 'station') r -= 0.1;
    if (p.isHuman && r > 0.15) r -= read.rangeShift;
    return Math.max(0, Math.min(0.9, r));
  }

  function sizeRaise(table, legal, to) {
    to = roundChips(to, table.sb);
    if (to < legal.minTo) to = legal.minTo;
    if (to >= legal.maxTo * 0.82) to = legal.maxTo;
    return Math.min(to, legal.maxTo);
  }

  function decide(table, me, legal) {
    const st = STYLES[me.style] || STYLES.solide;
    const opponents = table.inHandPlayers().filter(p => p !== me && !p.folded);
    const nOpp = opponents.length;
    const potTotal = table.potTotal();
    const toCall = legal.toCall;
    const potOdds = toCall > 0 ? toCall / (potTotal + toCall) : 0;
    const pos = positionFactor(table, me);
    const bb = table.bb;
    const effStack = me.stack + me.bet;
    const read = playerRead();
    const vsHuman = opponents.some(p => p.isHuman);
    const humanBluffMult = vsHuman ? 1 + (read.bluffMult - 1) / nOpp : 1;

    const raise = to => legal.canRaise ? { type: 'raise', amount: sizeRaise(table, legal, to) } : (toCall > 0 ? { type: 'call' } : { type: 'check' });
    const passive = () => toCall === 0 ? { type: 'check' } : { type: 'call' };
    const giveUp = () => toCall === 0 ? { type: 'check' } : { type: 'fold' };

    if (table.street === 'preflop') {
      const pct = Cards.preflopPercentile(me.hole[0], me.hole[1]);
      const raises = table.raisesThisStreet;
      const crowd = Math.max(0, nOpp - 2) * 0.012;
      const openThr = 0.5 + st.tight * 0.42 - pos * 0.14 + crowd + noise(0.03);
      const limpers = table.inHandPlayers().filter(p => p !== me && p.preflopRole === 'call').length;

      if (raises === 0) {
        if (toCall === 0) {
          // Big Blind ohne Erhöhung
          if (pct > openThr + 0.18 && rand() < 0.3 + st.aggr * 0.6) return raise(bb * (3 + limpers));
          return { type: 'check' };
        }
        if (pct > openThr) {
          if (rand() < 0.3 + st.aggr * 0.65 || pct > 0.9) return raise(bb * (2.5 + rand() + limpers));
          return { type: 'call' };
        }
        const isSB = me.bet > 0 && me.bet < bb;
        if (isSB && pct > openThr - 0.12) return { type: 'call' };
        if (pos > 0.8 && rand() < st.bluff * 1.5) return raise(bb * 2.5);
        return { type: 'fold' };
      }

      // Es wurde bereits erhöht
      const stackShare = toCall / Math.max(1, effStack);
      const humanRaised = vsHuman && opponents.some(p => p.isHuman && p.preflopRole === 'raise');
      const callThr = openThr + 0.1 * raises + stackShare * 0.25 - (potOdds < 0.25 ? 0.06 : 0) - (humanRaised ? read.rangeShift * 0.5 : 0);
      const reraiseThr = Math.max(0.88, callThr + 0.12) - st.aggr * 0.05;
      if (pct > reraiseThr + noise(0.02)) {
        if (raises >= 2 && pct > 0.96) return raise(legal.maxTo);
        return raise(table.currentBet * (2.8 + rand() * 0.6));
      }
      if (pct > callThr) {
        if (stackShare > 0.5 && pct < 0.9) return { type: 'fold' };
        return { type: 'call' };
      }
      if (raises === 1 && pos > 0.7 && rand() < st.bluff * 0.5) return raise(table.currentBet * 3);
      return giveUp();
    }

    // ---------- Nach dem Flop ----------
    const ranges = opponents.map(p => opponentRange(p, table.street, read));
    const iters = nOpp >= 5 ? 160 : nOpp >= 3 ? 220 : 320;
    let eq = Cards.equity(me.hole, table.board, ranges, iters);
    eq = Math.max(0, Math.min(1, eq + noise(0.03)));
    me.lastEquity = eq;

    const committed = me.totalBet / Math.max(1, me.totalBet + me.stack);
    const isRiver = table.street === 'river';

    if (toCall === 0) {
      const valueThr = 0.6 - st.aggr * 0.12 + (nOpp - 1) * 0.04 - (vsHuman ? read.valueShift : 0);
      if (eq > valueThr) {
        // Gelegentlich mit Monsterhand slowplayen
        if (eq > 0.88 && !isRiver && rand() < 0.25 * (1 - st.aggr)) return { type: 'check' };
        // Passive Typen setzen auch gute Hände nicht immer
        if (eq < 0.8 && rand() > 0.45 + st.aggr * 0.55) return { type: 'check' };
        const frac = eq > 0.8 ? 0.6 + rand() * 0.4 : 0.45 + rand() * 0.3;
        return raise(potTotal * frac);
      }
      const bluffChance = st.bluff * (nOpp === 1 ? 1.6 : 0.5) * (pos > 0.6 ? 1.4 : 0.8) * (isRiver ? 1.1 : 1) * humanBluffMult;
      if (rand() < bluffChance) return raise(potTotal * (0.5 + rand() * 0.25));
      return { type: 'check' };
    }

    const margin = 0.02 + st.tight * 0.08 + (toCall > potTotal ? 0.05 : 0);
    const raiseThr = 0.8 - st.aggr * 0.12 + (nOpp - 1) * 0.03;
    if (eq > raiseThr && rand() < 0.45 + st.aggr * 0.5) {
      return raise(table.currentBet + Math.max(legal.minRaise, (potTotal + toCall) * (0.6 + rand() * 0.4)));
    }
    if (eq > potOdds + margin) return { type: 'call' };
    if (committed > 0.45 && eq > potOdds) return { type: 'call' };
    if (!isRiver && nOpp === 1 && eq > 0.3 && rand() < st.bluff * 0.5 * humanBluffMult) {
      return raise(table.currentBet + Math.max(legal.minRaise, potTotal * 0.7));
    }
    // Kleine Einsätze gegen einen Gegner gelegentlich zahlen ("Hero Call")
    if (potOdds < 0.2 && eq > potOdds * 0.8 && rand() < 0.3) return passive();
    return { type: 'fold' };
  }

  return { STYLES, STYLE_KEYS, decide, observe, playerRead, resetModel, exportModel, importModel };
})();
