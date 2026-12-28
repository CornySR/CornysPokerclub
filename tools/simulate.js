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
vm.runInContext('this.Cards = Cards; this.AI = AI; this.PokerTable = PokerTable; this.TABLES = TABLES; this.Abort = Abort;' +
  'this.TournamentTable = TournamentTable; this.TOURNAMENTS = TOURNAMENTS; this.sngPrizes = sngPrizes;', ctx);
const { Cards, PokerTable, TABLES, TournamentTable, TOURNAMENTS, sngPrizes } = ctx;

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
let handsDone = 0, showdowns = 0, sidePotShowdowns = 0, errors = 0, topUps = 0, cappedTopUps = 0, sitOutHands = 0;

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
    askRebuy(t, cb) { t.human().stack += t.cfg.max; cb('rebuy'); },
    refund(t, amount) { t.refunded = (t.refunded || 0) + amount; cappedTopUps++; },
    tournamentOver(t, cb) { cb('watch'); }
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
  const origTopUp = t.applyTopUp.bind(t);
  t.applyTopUp = me => {
    const was = me.stack;
    origTopUp(me);
    topUps++;
    if (me.stack > was && me.stack > cfg.max) { console.error('Aufstocken über Tisch-Maximum', cfg.name, was, me.stack); errors++; }
  };
  const me = t.human();
  for (let h = 0; h < hands; h++) {
    if (Math.random() < 0.04) me.sittingOut = !me.sittingOut;
    if (Math.random() < 0.08) t.pendingTopUp += Math.round(Math.random() * cfg.max / cfg.sb) * cfg.sb;
    t.refunded = 0;
    const before = t.players().reduce((s, p) => s + p.stack, 0) + t.pendingTopUp;
    await t.playHand();
    if (me.sittingOut && !me.inHand) sitOutHands++;
    const after = t.players().reduce((s, p) => s + p.stack, 0) + t.pendingTopUp + t.refunded;
    if (before !== after) { console.error('Chipfehler an', cfg.name, 'Hand', t.handNo, before, after); errors++; break; }
    if (t.players().some(p => p.stack < 0 || !Number.isInteger(p.stack))) { console.error('Ungültiger Stack', t.players().map(p => p.stack)); errors++; break; }
    handsDone++;
    await t.betweenHands();
  }
}

/* Sit & Go bis zum Sieger: Chipsumme bleibt konstant, Plätze 1..n vollständig, Preise = alle Buy-ins */
const sng = { played: 0, hands: 0, humanWins: 0, maxHands: 0 };
async function runTournament(cfg) {
  const t = new TournamentTable(cfg, null, { speedFactor: () => 0 });
  t.ui = makeUI(t);
  t.wait = async () => { if (t.destroyed) throw new ctx.Abort(); };
  t.sitHuman('Corny', cfg.startStack, 1);
  const total = cfg.seats * cfg.startStack;
  let n = 0;
  while (!t.finished && n < 3000) {
    const me = t.human();
    if (!me.out && Math.random() < 0.05) me.sittingOut = !me.sittingOut;
    await t.playHand();
    n++;
    const sum = t.players().reduce((s, p) => s + p.stack, 0);
    if (sum !== total) { console.error('Turnier-Chipfehler', cfg.name, 'Hand', t.handNo, sum, '≠', total); errors++; return; }
    if (t.players().some(p => p.stack < 0 || !Number.isInteger(p.stack))) { console.error('Ungültiger Turnier-Stack'); errors++; return; }
    await t.betweenHands();
  }
  const places = t.places.map(p => p.place).sort((a, b) => a - b).join(',');
  const want = Array.from({ length: cfg.seats }, (_, i) => i + 1).join(',');
  const paid = t.places.reduce((s, p) => s + p.prize, 0);
  const winner = t.places.find(p => p.place === 1);
  const winnerSeat = t.players().find(p => p.name === winner.name);
  if (!t.finished || places !== want) { console.error('Turnier unvollständig', cfg.name, places); errors++; return; }
  if (paid !== cfg.buyIn * cfg.seats || sngPrizes(cfg).reduce((s, x) => s + x, 0) !== paid) { console.error('Preisgeld falsch', cfg.name, paid); errors++; return; }
  if (!winnerSeat || winnerSeat.stack !== total) { console.error('Sieger hat nicht alle Chips', cfg.name); errors++; return; }
  sng.played++;
  sng.hands += n;
  sng.maxHands = Math.max(sng.maxHands, n);
  if (winner.isHuman) sng.humanWins++;
}

(async () => {
  const per = Math.ceil(HANDS / TABLES.length);
  for (const cfg of TABLES) await runTable(cfg, per);
  console.log("Hände:", handsDone, "Showdowns:", showdowns, "davon mit Nebenpots:", sidePotShowdowns, "Fehler:", errors);
  console.log('Aufstocken angewendet:', topUps, 'davon gekappt:', cappedTopUps, '· Hände ausgesetzt:', sitOutHands);
  const SNGS = Math.max(3, Math.round(HANDS / 200));
  for (let k = 0; k < SNGS; k++) for (const cfg of TOURNAMENTS) await runTournament(cfg);
  console.log('Sit & Go bis zum Sieger:', sng.played, 'Turniere, Ø', sng.played ? Math.round(sng.hands / sng.played) : 0, 'Hände (max.', sng.maxHands + '),',
    'Zufalls-Corny gewinnt', sng.humanWins, '· Fehler:', errors);
  console.log('Aktionen:', JSON.stringify(stats));
  process.exit(errors ? 1 : 0);
})();
