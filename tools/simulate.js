'use strict';
/* Entwickler-Test: simuliert viele Hände ohne Browser und prüft, dass keine Chips verloren gehen.
   Aufruf: node tools/simulate.js [Hände] */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = { console, Math, Set, Map, Promise, setTimeout, clearTimeout };
vm.createContext(ctx);
for (const f of ['cards.js', 'ai.js', 'game.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx, { filename: f });
}
vm.runInContext('this.Cards = Cards; this.AI = AI; this.PokerTable = PokerTable; this.TABLES = TABLES; this.Abort = Abort;', ctx);
const { Cards, PokerTable, TABLES } = ctx;

// Handbewertung stichprobenartig prüfen
const C = (r, s) => (r - 2) * 4 + s;
const checks = [
  [[C(14, 0), C(13, 0), C(12, 0), C(11, 0), C(10, 0), C(2, 1), C(3, 2)], 'Royal Flush'],
  [[C(5, 0), C(4, 1), C(3, 2), C(2, 3), C(14, 0), C(9, 1), C(9, 2)], 'Straße bis Fünf'],
  [[C(9, 0), C(9, 1), C(9, 2), C(4, 3), C(4, 0), C(4, 1), C(2, 2)], 'Full House, Neunen über Vieren'],
  [[C(13, 1), C(13, 2), C(7, 1), C(7, 2), C(3, 3), C(3, 1), C(14, 0)], 'Zwei Paare, Könige und Siebenen'],
  [[C(2, 1), C(5, 1), C(9, 1), C(11, 1), C(13, 1), C(13, 2), C(13, 3)], 'Flush, König hoch']
];
for (const [cards, want] of checks) {
  const got = Cards.describe(Cards.evaluate(cards));
  if (got !== want) { console.error('Bewertung falsch:', got, '≠', want); process.exit(1); }
}
console.log('Handbewertung OK');

const eqAA = Cards.equity([C(14, 0), C(14, 1)], [], [0], 3000);
console.log('Equity AA vs. zufällig:', eqAA.toFixed(3), '(erwartet ~0.85)');

// Nebenpot: A (all-in 100) hat die beste Hand, B und C spielen 300
{
  const t = new PokerTable(TABLES[1], null, { speedFactor: () => 0 });
  t.seats.fill(null);
  const mk = (name, totalBet) => ({ name, totalBet, inHand: true, folded: false });
  const a = mk('A', 100), b = mk('B', 300), c = mk('C', 300), d = Object.assign(mk('D', 50), { folded: true });
  t.seats[0] = a; t.seats[1] = b; t.seats[2] = c; t.seats[3] = d;
  const pots = t.computePots();
  const desc = pots.map(p => p.amount + ':' + p.eligible.map(x => x.name).join('')).join(' ');
  if (desc !== '350:ABC 400:BC') { console.error('Nebenpot falsch:', desc); process.exit(1); }
  console.log('Nebenpot-Berechnung OK (' + desc + ')');
}

const HANDS = +process.argv[2] || 3000;
const stats = { fold: 0, check: 0, call: 0, raise: 0 };
let handsDone = 0, showdowns = 0, sidePotShowdowns = 0, errors = 0;

function makeUI(table) {
  return {
    render() {}, log() {}, sound() {}, newHand() {}, fatal(e) { console.error(e); errors++; },
    animateCollect() { return Promise.resolve(); },
    handFinished(t) { if (t.street === 'showdown') showdowns++; },
    askHuman(t, p, legal, cb) {
      const r = Math.random();
      let a;
      if (r < 0.25) a = { type: legal.canCheck ? 'check' : 'fold' };
      else if (r < 0.75 || !legal.canRaise) a = { type: legal.canCheck ? 'check' : 'call' };
      else a = { type: 'raise', amount: legal.minTo + Math.random() * (legal.maxTo - legal.minTo) };
      cb(a);
    },
    askRebuy(t, cb) { t.human().stack += t.cfg.max; cb('rebuy'); }
  };
}

async function runTable(cfg, hands) {
  const settings = { speedFactor: () => 0 };
  const t = new PokerTable(cfg, null, settings);
  t.ui = makeUI(t);
  t.wait = async () => { if (t.destroyed) throw new ctx.Abort(); };
  t.sitHuman('Corny', cfg.max, 1);
  const origPots = t.computePots.bind(t);
  t.computePots = () => { const p = origPots(); if (t.street === 'showdown' && p.length > 1) sidePotShowdowns++; return p; };
  const origApply = t.apply.bind(t);
  t.apply = (p, a, legal) => { stats[a.type] = (stats[a.type] || 0) + 1; return origApply(p, a, legal); };
  for (let h = 0; h < hands; h++) {
    const before = t.players().reduce((s, p) => s + p.stack, 0);
    await t.playHand();
    const after = t.players().reduce((s, p) => s + p.stack, 0);
    if (before !== after) { console.error('Chipfehler an', cfg.name, 'Hand', t.handNo, before, after); errors++; break; }
    if (t.players().some(p => p.stack < 0 || !Number.isInteger(p.stack))) { console.error('Ungültiger Stack', t.players().map(p => p.stack)); errors++; break; }
    handsDone++;
    await t.betweenHands();
  }
}

(async () => {
  const per = Math.ceil(HANDS / TABLES.length);
  for (const cfg of TABLES) await runTable(cfg, per);
  console.log("Hände:", handsDone, "Showdowns:", showdowns, "davon mit Nebenpots:", sidePotShowdowns, "Fehler:", errors);
  console.log('Aktionen:', JSON.stringify(stats));
  process.exit(errors ? 1 : 0);
})();
