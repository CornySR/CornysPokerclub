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

  function opponentRange(p, street) {
    let r;
    if (p.preflopRole === 'raise') r = 0.72;
    else if (p.preflopRole === 'call') r = 0.48;
    else r = 0.15;
    if (street !== 'preflop' && p.aggressiveThisStreet) r += 0.1;
    if (p.style === 'wild') r -= 0.2;
    else if (p.style === 'station') r -= 0.1;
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
      const callThr = openThr + 0.1 * raises + stackShare * 0.25 - (potOdds < 0.25 ? 0.06 : 0);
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
    const ranges = opponents.map(p => opponentRange(p, table.street));
    const iters = nOpp >= 5 ? 160 : nOpp >= 3 ? 220 : 320;
    let eq = Cards.equity(me.hole, table.board, ranges, iters);
    eq = Math.max(0, Math.min(1, eq + noise(0.03)));
    me.lastEquity = eq;

    const committed = me.totalBet / Math.max(1, me.totalBet + me.stack);
    const isRiver = table.street === 'river';

    if (toCall === 0) {
      const valueThr = 0.6 - st.aggr * 0.12 + (nOpp - 1) * 0.04;
      if (eq > valueThr) {
        // Gelegentlich mit Monsterhand slowplayen
        if (eq > 0.88 && !isRiver && rand() < 0.25 * (1 - st.aggr)) return { type: 'check' };
        // Passive Typen setzen auch gute Hände nicht immer
        if (eq < 0.8 && rand() > 0.45 + st.aggr * 0.55) return { type: 'check' };
        const frac = eq > 0.8 ? 0.6 + rand() * 0.4 : 0.45 + rand() * 0.3;
        return raise(potTotal * frac);
      }
      const bluffChance = st.bluff * (nOpp === 1 ? 1.6 : 0.5) * (pos > 0.6 ? 1.4 : 0.8) * (isRiver ? 1.1 : 1);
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
    if (!isRiver && nOpp === 1 && eq > 0.3 && rand() < st.bluff * 0.5) {
      return raise(table.currentBet + Math.max(legal.minRaise, potTotal * 0.7));
    }
    // Kleine Einsätze gegen einen Gegner gelegentlich zahlen ("Hero Call")
    if (potOdds < 0.2 && eq > potOdds * 0.8 && rand() < 0.3) return passive();
    return { type: 'fold' };
  }

  return { STYLES, STYLE_KEYS, decide };
})();
