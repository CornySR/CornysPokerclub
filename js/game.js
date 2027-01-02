'use strict';
/* Spiellogik eines No-Limit-Texas-Hold'em-Tisches. */

const TABLES = [
  { id: 'anfaenger', name: 'Anfängerbucht',      sb: 1,   bb: 2,    min: 40,    max: 200,    seats: 6, level: 'niedrig', theme: 'gruen',   tag: 'Ideal zum Reinkommen' },
  { id: 'kneipe',    name: 'Hafenkneipe',        sb: 5,   bb: 10,   min: 200,   max: 1000,   seats: 6, level: 'niedrig', theme: 'petrol',  tag: 'Gemütliche Runde' },
  { id: 'duell',     name: 'Duell am Deich',     sb: 10,  bb: 20,   min: 400,   max: 2000,   seats: 2, level: 'mittel',  theme: 'rot',     tag: 'Heads-up: du gegen einen' },
  { id: 'rhein',     name: 'Rheinterrasse',      sb: 25,  bb: 50,   min: 1000,  max: 5000,   seats: 9, level: 'mittel',  theme: 'blau',    tag: 'Voller Tisch, 9 Plätze' },
  { id: 'hirsch',    name: 'Zum Goldenen Hirsch', sb: 100, bb: 200,  min: 4000,  max: 20000,  seats: 6, level: 'hoch',    theme: 'bordeaux', tag: 'Für Fortgeschrittene' },
  { id: 'kristall',  name: 'Kristallsaal',       sb: 500, bb: 1000, min: 20000, max: 100000, seats: 6, level: 'hoch',    theme: 'violett', tag: 'High Roller' }
];

/* Sit & Go: feste Teilnehmerzahl, Turnierchips statt Konto-Chips, Blinds steigen alle paar Hände. */
const SNG_BLINDS = [[10, 20], [15, 30], [25, 50], [40, 80], [60, 120], [100, 200], [150, 300], [200, 400], [300, 600], [500, 1000], [800, 1600], [1200, 2400]];
const TOURNAMENTS = [
  { id: 'sng-duell',      name: 'Heads-up-Turnier',    seats: 2, buyIn: 500,  startStack: 1500, handsPerLevel: 8, payouts: [1],             theme: 'rot',    tag: 'Du gegen einen – der Sieger nimmt alles' },
  { id: 'sng-feierabend', name: 'Feierabend-Turnier',  seats: 6, buyIn: 1000, startStack: 1500, handsPerLevel: 6, payouts: [0.65, 0.35],    theme: 'petrol', tag: '6 Spieler, Platz 1 und 2 gewinnen' },
  { id: 'sng-rhein',      name: 'Großes Rheinturnier', seats: 9, buyIn: 2500, startStack: 2000, handsPerLevel: 7, payouts: [0.5, 0.3, 0.2], theme: 'blau',   tag: '9 Spieler, Platz 1 bis 3 gewinnen' }
];

function sngBlinds(level) {
  if (level < SNG_BLINDS.length) return SNG_BLINDS[level];
  const [sb, bb] = SNG_BLINDS[SNG_BLINDS.length - 1];
  const f = Math.pow(2, level - SNG_BLINDS.length + 1);
  return [sb * f, bb * f];
}

function sngPrizes(cfg) {
  const pool = cfg.buyIn * cfg.seats;
  const prizes = cfg.payouts.map(f => Math.floor(pool * f));
  prizes[0] += pool - prizes.reduce((s, x) => s + x, 0);
  return prizes;
}

const BOT_NAMES = ['Klaus', 'Uschi', 'Hans-Peter', 'Gisela', 'Jürgen', 'Helga', 'Dieter', 'Sabine', 'Wolfgang', 'Ingrid',
  'Bernd', 'Petra', 'Fritz', 'Moni', 'Rüdiger', 'Heike', 'Lars', 'Anke', 'Kalle', 'Svenja', 'Detlef', 'Biggi',
  'Horst', 'Elke', 'Torsten', 'Karin', 'Olli', 'Jutta', 'Günther', 'Mareike', 'Sven', 'Frieda', 'Ole', 'Hannelore'];

/* Stammgäste der freien Tische. Dieselben Namen, Gesichter und Typen wie in der Kampagne.
   Die übrigen Plätze bleiben Zufallsgäste. Die Kampagne setzt ihre Gegner weiter über campaignCast. */
const FREE_REGULARS = {
  anfaenger: { name: 'Tilda Kruse', seed: 61002, style: 'fels' },
  kneipe:    { name: 'Raimund Pell', seed: 61003, style: 'wild' },
  duell:     { name: 'Nika Holm', seed: 61004, style: 'hai' },
  hirsch:    { name: 'Martha Lenz', seed: 61006, style: 'solide' },
  kristall:  { name: 'Lenz Ward', seed: 61007, style: 'hai' },
  'sng-duell': { name: 'Nika Holm', seed: 61004, style: 'hai' }
};
const REGULAR_NAMES = [...new Set(Object.values(FREE_REGULARS).map(r => r.name))];

function freeRegular(cfg) {
  if (!cfg || cfg.campaign) return null;
  return FREE_REGULARS[cfg.id] || null;
}

class Abort extends Error {}

let playerIdCounter = 1;

function makeBot(table, usedNames) {
  const free = BOT_NAMES.filter(n => !usedNames.includes(n) && !REGULAR_NAMES.includes(n));
  const name = free[Math.floor(Math.random() * free.length)] || ('Gast ' + playerIdCounter);
  const style = AI.STYLE_KEYS[Math.floor(Math.random() * AI.STYLE_KEYS.length)];
  const share = 0.45 + Math.random() * 0.55;
  const stack = Math.round((table.cfg.min + (table.cfg.max - table.cfg.min) * share) / table.sb) * table.sb;
  return newPlayer({ name, stack, isHuman: false, style, avatarSeed: Math.floor(Math.random() * 1e9) });
}

function makeCastBot(table, member) {
  const stack = table.cfg.tournament
    ? table.cfg.startStack
    : Math.round((table.cfg.min + (table.cfg.max - table.cfg.min) * 0.7) / table.sb) * table.sb;
  return newPlayer({ name: member.name, stack, isHuman: false, style: member.style, avatarSeed: member.seed, campaignCast: true });
}

function makeRegularBot(table, member) {
  const stack = table.cfg.tournament
    ? table.cfg.startStack
    : Math.round((table.cfg.min + (table.cfg.max - table.cfg.min) * 0.7) / table.sb) * table.sb;
  return newPlayer({ name: member.name, stack, isHuman: false, style: member.style, avatarSeed: member.seed, clubRegular: true });
}

function newPlayer(o) {
  return Object.assign({
    id: playerIdCounter++, name: 'Spieler', stack: 0, isHuman: false, style: 'solide', avatarSeed: 1,
    hole: [], bet: 0, totalBet: 0, folded: false, allIn: false, inHand: false, hasActed: false,
    lastActedLevel: -1, preflopRole: 'none', aggressiveThisStreet: false, lastAction: null,
    showCards: false, thinking: false, winner: false, winAmount: 0, handName: '', bestCards: null,
    sittingOut: false, handStart: 0
  }, o);
}

class PokerTable {
  constructor(cfg, ui, settings) {
    this.cfg = cfg;
    this.ui = ui;
    this.settings = settings;
    this.sb = cfg.sb;
    this.bb = cfg.bb;
    this.seats = new Array(cfg.seats).fill(null);
    this.board = [];
    this.pot = 0;
    this.currentBet = 0;
    this.minRaise = cfg.bb;
    this.street = 'idle';
    this.button = -1;
    this.handNo = 0;
    this.fullRaiseCount = 0;
    this.raisesThisStreet = 0;
    this.pots = [];
    this.destroyed = false;
    this.handRunning = false;
    this.humanSeat = -1;
    this.pendingTopUp = 0;
    this.message = '';
    this.paused = false;
    this.handLog = [];
    if (!cfg.tournament) this.seatStartingBots();
  }

  /* Startbesetzung: ein Platz bleibt für Corny frei, der Rest teilweise belegt */
  seatStartingBots() {
    const cfg = this.cfg;
    const cast = cfg.campaignCast || [];
    const regular = freeRegular(cfg);
    const botCount = cfg.campaign
      ? Math.min(cfg.seats - 1, Math.max(cast.length, cfg.seats === 2 ? 1 : cfg.seats - 1))
      : (cfg.seats === 2 ? 1 : Math.max(2, cfg.seats - 1 - Math.floor(Math.random() * 2)));
    const free = [];
    for (let i = 0; i < cfg.seats; i++) free.push(i);
    Cards.shuffle(free);
    let seated = 0;
    if (regular && botCount > 0) {
      this.seats[free[0]] = makeRegularBot(this, regular);
      seated = 1;
    }
    for (let k = seated; k < botCount; k++) {
      this.seats[free[k]] = cast[k] ? makeCastBot(this, cast[k]) : makeBot(this, this.usedNames());
    }
  }

  /* ---------- Hilfsfunktionen ---------- */
  usedNames() { return this.seats.filter(Boolean).map(p => p.name); }
  players() { return this.seats.filter(Boolean); }
  inHandPlayers() { return this.seats.filter(p => p && p.inHand); }
  notFolded() { return this.inHandPlayers().filter(p => !p.folded); }
  canAct() { return this.notFolded().filter(p => !p.allIn); }
  potTotal() { return this.pot + this.inHandPlayers().reduce((s, p) => s + p.bet, 0); }
  human() { return this.humanSeat >= 0 ? this.seats[this.humanSeat] : null; }

  nextSeat(i, pred) {
    const n = this.seats.length;
    for (let k = 1; k <= n; k++) {
      const j = (i + k + n) % n;
      if (this.seats[j] && pred(this.seats[j])) return j;
    }
    return -1;
  }

  /* Spieler der laufenden Hand ab links vom Button, Button zuletzt */
  handOrder() {
    const out = [];
    const n = this.seats.length;
    for (let k = 1; k <= n; k++) {
      const p = this.seats[(this.button + k) % n];
      if (p && p.inHand) out.push(p);
    }
    return out;
  }

  firstFreeSeat() { return this.seats.findIndex(s => s === null); }

  async wait(ms) {
    if (this.destroyed) throw new Abort();
    const factor = this.settings.speedFactor();
    await new Promise(res => { this._timer = setTimeout(res, ms * factor); });
    while (this.paused && !this.destroyed) await new Promise(res => { this._resume = res; });
    if (this.destroyed) throw new Abort();
  }

  setPaused(on) {
    this.paused = on;
    if (!on && this._resume) { const r = this._resume; this._resume = null; r(); }
    this.emit();
  }

  /* Am Cash-Tisch bekommt ein aussetzender Spieler keine Karten und zahlt keine Blinds.
     Im Turnier laufen seine Blinds weiter und seine Hände werden automatisch gepasst. */
  skipsHand(p) { return p.sittingOut && !this.cfg.tournament; }

  emit() { if (!this.destroyed) this.ui.render(this); }
  log(msg, cls) {
    if (this.destroyed) return;
    this.handLog.push([msg, cls || '']);
    this.ui.log(msg, cls);
  }

  /* ---------- Sitzplatz ---------- */
  sitHuman(name, stack, avatarSeed) {
    let seat = this.firstFreeSeat();
    if (seat < 0) {
      seat = this.seats.findIndex(p => p && !p.isHuman);
      this.seats[seat] = null;
    }
    const p = newPlayer({ name, stack, isHuman: true, avatarSeed, style: 'mensch' });
    this.seats[seat] = p;
    this.humanSeat = seat;
    this.log(name + ' setzt sich mit ' + fmt(stack) + ' Chips an den Tisch.', 'sys');
    return p;
  }

  destroy() {
    this.destroyed = true;
    clearTimeout(this._timer);
    if (this._resume) this._resume();
    if (this._humanReject) this._humanReject(new Abort());
  }

  async run() {
    try {
      await this.wait(500);
      while (!this.destroyed && !this.finished) {
        await this.playHand();
        await this.betweenHands();
      }
    } catch (e) {
      if (!(e instanceof Abort)) {
        console.error(e);
        this.ui.fatal(e);
      }
    }
  }

  /* ---------- Zwischen den Händen ---------- */
  async betweenHands() {
    for (let i = 0; i < this.seats.length; i++) {
      const p = this.seats[i];
      if (!p || p.isHuman) continue;
      if ((p.campaignCast && this.cfg.campaign) || p.clubRegular) {
        if (p.stack <= 0) {
          p.stack = this.cfg.min;
          this.log(p.name + ' bleibt am Tisch und setzt sich mit ' + fmt(p.stack) + ' Chips neu.', 'sys');
        }
        continue;
      }
      if (p.stack <= 0) {
        this.log(p.name + ' ist pleite und verlässt den Tisch.', 'sys');
        this.seats[i] = null;
      } else if (Math.random() < 0.025 && this.players().length > 3) {
        this.log(p.name + ' verabschiedet sich: „Feierabend für heute!“', 'sys');
        this.seats[i] = null;
      } else if (p.stack < this.cfg.min * 0.6 && Math.random() < 0.4) {
        const add = Math.round(this.cfg.max * 0.6 / this.sb) * this.sb - p.stack;
        if (add > 0) {
          p.stack += add;
          this.log(p.name + ' kauft ' + fmt(add) + ' Chips nach.', 'sys');
        }
      }
    }
    const regular = freeRegular(this.cfg);
    if (regular && !this.players().some(p => p.clubRegular)) {
      const idx = this.firstFreeSeat();
      if (idx >= 0) {
        const b = makeRegularBot(this, regular);
        this.seats[idx] = b;
        this.log(b.name + ' nimmt wieder Platz (' + fmt(b.stack) + ' Chips).', 'sys');
      }
    }
    // Freie Plätze wieder auffüllen (einer bleibt gelegentlich leer)
    const bots = this.players().filter(p => !p.isHuman).length;
    const wantBots = this.cfg.seats === 2 ? 1 : this.cfg.seats - 1;
    if (bots < wantBots) {
      const needNow = bots < 1 || (this.cfg.seats > 2 && bots < 2);
      if (needNow || Math.random() < 0.45) {
        const idx = this.firstFreeSeat();
        if (idx >= 0) {
          const b = makeBot(this, this.usedNames());
          this.seats[idx] = b;
          this.log(b.name + ' nimmt Platz (' + fmt(b.stack) + ' Chips).', 'sys');
        }
      }
    }
    this.emit();

    const h = this.human();
    if (h && h.stack <= 0 && this.pendingTopUp > 0) this.applyTopUp(h);
    if (h && h.stack <= 0) {
      const choice = await this.askRebuy();
      if (choice === 'leave') return;
    }
  }

  /* Vorgemerktes Aufstocken nie über das Tisch-Maximum; der Rest geht aufs Konto zurück. */
  applyTopUp(me) {
    const add = Math.min(this.pendingTopUp, Math.max(0, this.cfg.max - me.stack));
    const back = this.pendingTopUp - add;
    this.pendingTopUp = 0;
    if (add > 0) {
      me.stack += add;
      this.log(me.name + ' stockt um ' + fmt(add) + ' Chips auf.', 'sys');
    }
    if (back > 0) {
      if (this.ui.refund) this.ui.refund(this, back);
      this.log(fmt(back) + ' vorgemerkte Chips gehen zurück aufs Konto (Tisch-Maximum erreicht).', 'sys');
    }
  }

  askRebuy() {
    return new Promise((resolve, reject) => {
      this._humanReject = reject;
      this.ui.askRebuy(this, choice => { this._humanReject = null; resolve(choice); });
    });
  }

  /* ---------- Eine Hand ---------- */
  async playHand() {
    const me = this.human();
    if (me && this.pendingTopUp > 0) this.applyTopUp(me);
    const ready = this.players().filter(p => p.stack > 0 && !this.skipsHand(p));
    if (ready.length < 2) {
      for (const p of this.players()) Object.assign(p, { inHand: false, hole: [], lastAction: null, winner: false });
      this.message = me && me.sittingOut && me.stack > 0 ? 'Du setzt aus.' : 'Warte auf Mitspieler …';
      this.emit();
      await this.wait(1200);
      return;
    }
    this.message = '';
    this.handNo++;
    this.handRunning = true;
    this.handLog = [];
    this.board = [];
    this.pot = 0;
    this.pots = [];
    this.street = 'preflop';
    for (const p of this.players()) {
      Object.assign(p, {
        hole: [], bet: 0, totalBet: 0, folded: false, allIn: false, inHand: p.stack > 0 && !this.skipsHand(p),
        hasActed: false, lastActedLevel: -1, preflopRole: 'none', aggressiveThisStreet: false, handStart: p.stack,
        lastAction: null, showCards: false, thinking: false, winner: false, winAmount: 0, handName: '', bestCards: null
      });
    }
    this.ui.newHand(this);

    this.button = this.nextSeat(this.button < 0 ? Math.floor(Math.random() * this.seats.length) : this.button, p => p.inHand);
    const headsUp = this.inHandPlayers().length === 2;
    const sbSeat = headsUp ? this.button : this.nextSeat(this.button, p => p.inHand);
    const bbSeat = this.nextSeat(sbSeat, p => p.inHand);
    this.sbSeat = sbSeat;
    this.bbSeat = bbSeat;

    this.log('— Hand #' + this.handNo + ' — Dealer: ' + this.seats[this.button].name, 'head');
    this.post(this.seats[sbSeat], this.sb, 'Small Blind');
    this.post(this.seats[bbSeat], this.bb, 'Big Blind');
    this.currentBet = Math.max(this.seats[sbSeat].bet, this.seats[bbSeat].bet, this.bb);
    this.minRaise = this.bb;
    this.emit();
    await this.wait(400);

    // Austeilen
    this.deck = Cards.shuffle(Cards.newDeck());
    const order = this.handOrder();
    for (let r = 0; r < 2; r++) {
      for (const p of order) {
        p.hole.push(this.deck.pop());
        this.ui.sound('card');
        this.emit();
        await this.wait(110);
      }
    }
    const h = this.human();
    if (h && h.inHand) this.log('Deine Karten: ' + h.hole.map(Cards.label).join(' '), 'me');
    await this.wait(250);

    await this.bettingRound(this.nextSeat(bbSeat, p => p.inHand));

    const streets = [['flop', 3, 'Flop'], ['turn', 1, 'Turn'], ['river', 1, 'River']];
    for (const [name, count, label] of streets) {
      if (this.notFolded().length < 2) break;
      await this.endStreet();
      this.street = name;
      this.deck.pop(); // Brennkarte
      for (let k = 0; k < count; k++) this.board.push(this.deck.pop());
      this.ui.sound('card');
      this.log(label + ': ' + this.board.map(Cards.label).join(' '), 'street');
      this.emit();
      await this.wait(count === 3 ? 900 : 700);
      if (this.canAct().length >= 2) {
        await this.bettingRound(this.nextSeat(this.button, p => p.inHand));
      } else {
        await this.wait(600);
      }
    }
    await this.endStreet();
    await this.showdown();
    this.handRunning = false;
    this.street = 'idle';
  }

  post(p, amount, label) {
    const a = Math.min(amount, p.stack);
    p.stack -= a;
    p.bet += a;
    p.totalBet += a;
    if (p.stack === 0) p.allIn = true;
    p.lastAction = { text: label === 'Small Blind' ? 'SB' : 'BB', cls: 'blind' };
    this.log(p.name + ' setzt ' + label + ' ' + fmt(a) + (p.allIn ? ' (all-in)' : ''));
  }

  legalFor(p) {
    const toCall = Math.min(this.currentBet - p.bet, p.stack);
    const maxTo = p.bet + p.stack;
    const othersCanAct = this.notFolded().some(o => o !== p && !o.allIn);
    const reopened = !p.hasActed || p.lastActedLevel !== this.fullRaiseCount;
    const canRaise = p.stack > toCall && othersCanAct && reopened;
    const minTo = Math.min(this.currentBet === 0 ? this.bb : this.currentBet + this.minRaise, maxTo);
    return { toCall, canCheck: toCall === 0, canRaise, minTo, maxTo, minRaise: this.minRaise, currentBet: this.currentBet, isBet: this.currentBet === 0 };
  }

  async bettingRound(startSeat) {
    this.fullRaiseCount = 0;
    this.raisesThisStreet = 0;
    for (const p of this.inHandPlayers()) {
      p.hasActed = false;
      p.lastActedLevel = -1;
      p.aggressiveThisStreet = false;
    }
    if (this.street !== 'preflop') {
      this.currentBet = 0;
      this.minRaise = this.bb;
    }
    let idx = startSeat;
    let guard = 0;
    while (guard++ < 500) {
      if (this.notFolded().length <= 1) return;
      const actors = this.canAct();
      if (actors.length === 0) return;
      if (actors.length === 1 && actors[0].bet >= this.currentBet) return;
      if (actors.every(p => p.hasActed && p.bet === this.currentBet)) return;

      const p = this.seats[idx];
      if (p && p.inHand && !p.folded && !p.allIn && (!p.hasActed || p.bet < this.currentBet)) {
        const legal = this.legalFor(p);
        let action;
        if (p.isHuman && p.sittingOut) {
          await this.wait(350);
          action = { type: legal.canCheck ? 'check' : 'fold', auto: true };
        } else if (p.isHuman) {
          action = await this.askHuman(p, legal);
        } else {
          p.thinking = true;
          this.emit();
          await this.wait(550 + Math.random() * 900);
          action = AI.decide(this, p, legal);
          p.thinking = false;
        }
        this.apply(p, action, legal);
        this.emit();
        await this.wait(250);
      }
      idx = (idx + 1) % this.seats.length;
    }
  }

  askHuman(p, legal) {
    return new Promise((resolve, reject) => {
      this._humanReject = reject;
      this.ui.askHuman(this, p, legal, action => {
        this._humanReject = null;
        resolve(action);
      });
    });
  }

  apply(p, action, legal) {
    let type = action.type;
    if (type === 'check' && !legal.canCheck) type = 'fold';
    if (type === 'raise' && !legal.canRaise) type = legal.canCheck ? 'check' : 'call';
    if (type === 'call' && legal.toCall === 0) type = 'check';
    if (p.isHuman && !action.auto) AI.observe(this, p, type, legal);

    if (type === 'fold') {
      p.folded = true;
      p.lastAction = { text: 'Passt', cls: 'fold' };
      this.log(p.name + ' passt.');
      this.ui.sound('fold');
    } else if (type === 'check') {
      p.lastAction = { text: 'Check', cls: 'check' };
      if (this.street === 'preflop' && p.preflopRole === 'none') p.preflopRole = 'check';
      this.log(p.name + ' checkt.');
      this.ui.sound('check');
    } else if (type === 'call') {
      const a = Math.min(legal.toCall, p.stack);
      this.putIn(p, a);
      if (this.street === 'preflop' && p.preflopRole !== 'raise') p.preflopRole = 'call';
      p.lastAction = { text: p.allIn ? 'All-in' : 'Mitgehen', cls: p.allIn ? 'allin' : 'call' };
      this.log(p.name + (p.allIn ? ' geht all-in mit ' : ' geht mit ') + fmt(a) + '.');
      this.ui.sound(p.allIn ? 'allin' : 'chips');
    } else {
      let to = Math.round(action.amount);
      to = Math.max(legal.minTo, Math.min(legal.maxTo, to));
      const wasBet = this.currentBet === 0;
      const increment = to - this.currentBet;
      this.putIn(p, to - p.bet);
      if (increment >= this.minRaise) {
        this.minRaise = increment;
        this.fullRaiseCount++;
      }
      if (to > this.currentBet) this.currentBet = to;
      this.raisesThisStreet++;
      p.aggressiveThisStreet = true;
      if (this.street === 'preflop') p.preflopRole = 'raise';
      p.lastAction = { text: p.allIn ? 'All-in' : (wasBet ? 'Setzt' : 'Erhöht'), cls: p.allIn ? 'allin' : 'raise' };
      if (p.allIn) this.log(p.name + ' geht all-in (' + fmt(to) + ')!', 'hot');
      else this.log(p.name + (wasBet ? ' setzt ' : ' erhöht auf ') + fmt(to) + '.', 'hot');
      this.ui.sound(p.allIn ? 'allin' : 'chips');
    }
    p.hasActed = true;
    p.lastActedLevel = this.fullRaiseCount;
  }

  putIn(p, a) {
    a = Math.min(a, p.stack);
    p.stack -= a;
    p.bet += a;
    p.totalBet += a;
    if (p.stack === 0) p.allIn = true;
  }

  returnUncalled() {
    const inHand = this.inHandPlayers();
    if (!inHand.length) return;
    const sorted = inHand.slice().sort((a, b) => b.totalBet - a.totalBet);
    const top = sorted[0];
    if (top.folded) return;
    const second = sorted[1] ? sorted[1].totalBet : 0;
    const refund = top.totalBet - second;
    if (refund > 0) {
      top.totalBet -= refund;
      top.bet -= Math.min(refund, top.bet);
      top.stack += refund;
      if (top.allIn && top.stack > 0) {
        top.allIn = false;
        if (top.lastAction && top.lastAction.cls === 'allin') top.lastAction = { text: 'Erhöht', cls: 'raise' };
      }
      this.log(fmt(refund) + ' gehen an ' + top.name + ' zurück (nicht mitgegangen).');
    }
  }

  async endStreet() {
    this.returnUncalled();
    const total = this.inHandPlayers().reduce((s, p) => s + p.bet, 0);
    if (total > 0) {
      this.ui.sound('chips');
      await this.ui.animateCollect(this);
      for (const p of this.inHandPlayers()) {
        p.bet = 0;
      }
      this.pot += total;
    }
    for (const p of this.inHandPlayers()) {
      if (!p.folded && p.lastAction && p.lastAction.cls !== 'allin') p.lastAction = null;
    }
    this.pots = this.computePots();
    this.emit();
    // Alle (bis auf einen) all-in: Karten aufdecken
    if (this.notFolded().length >= 2 && this.canAct().length <= 1 && this.street !== 'river') {
      if (!this.notFolded().every(p => p.showCards)) {
        for (const p of this.notFolded()) p.showCards = true;
        this.log('All-in! Die Karten werden aufgedeckt.', 'hot');
        this.emit();
        await this.wait(900);
      }
    }
  }

  computePots() {
    const players = this.inHandPlayers();
    const live = players.filter(p => !p.folded);
    const levels = [...new Set(live.map(p => p.totalBet))].filter(v => v > 0).sort((a, b) => a - b);
    const pots = [];
    let prev = 0;
    for (const L of levels) {
      let amount = 0;
      for (const p of players) amount += Math.max(0, Math.min(p.totalBet, L) - Math.min(p.totalBet, prev));
      const eligible = live.filter(p => p.totalBet >= L);
      if (amount > 0) {
        const last = pots[pots.length - 1];
        if (last && last.eligible.length === eligible.length) last.amount += amount;
        else pots.push({ amount, eligible });
      }
      prev = L;
    }
    // Reste von Spielern, die mehr eingezahlt und dann gepasst haben
    let leftover = 0;
    for (const p of players) leftover += Math.max(0, p.totalBet - prev);
    if (leftover > 0) {
      if (pots.length) pots[pots.length - 1].amount += leftover;
      else pots.push({ amount: leftover, eligible: live });
    }
    return pots;
  }

  async showdown() {
    const live = this.notFolded();
    const total = this.pot;
    if (live.length === 1) {
      const w = live[0];
      w.stack += total;
      w.winner = true;
      w.winAmount = total;
      this.pot = 0;
      this.pots = [];
      this.log(w.name + ' gewinnt ' + fmt(total) + ' Chips.', 'win');
      this.ui.sound(w.isHuman ? 'win' : this.humanLost() ? 'lose' : 'chips');
      this.ui.handFinished(this, [w], total);
      this.emit();
      await this.wait(1800);
      return;
    }

    this.street = 'showdown';
    for (const p of live) {
      p.showCards = true;
      const ev = Cards.bestFive(p.hole.concat(this.board));
      p.score = ev.score;
      p.handName = Cards.describe(ev.score);
      p.bestCards = ev.cards;
    }
    this.emit();
    // Aufdecken in Reihenfolge
    for (const p of this.handOrder().filter(x => !x.folded)) {
      this.log(p.name + ' zeigt ' + p.hole.map(Cards.label).join(' ') + ' – ' + p.handName, 'show');
    }
    await this.wait(1100);

    const pots = this.computePots();
    const order = this.handOrder();
    const winnersAll = new Set();
    pots.forEach((pot, i) => {
      const best = Math.max(...pot.eligible.map(p => p.score));
      const winners = order.filter(p => pot.eligible.includes(p) && p.score === best);
      const share = Math.floor(pot.amount / winners.length);
      let odd = pot.amount - share * winners.length;
      for (const w of winners) {
        const amt = share + (odd > 0 ? 1 : 0);
        if (odd > 0) odd--;
        w.stack += amt;
        w.winAmount += amt;
        w.winner = true;
        winnersAll.add(w);
      }
      const potName = pots.length > 1 ? (i === 0 ? 'den Hauptpot' : 'Nebenpot ' + i) : 'den Pot';
      if (winners.length > 1) {
        this.log(winners.map(w => w.name).join(' und ') + ' teilen sich ' + potName + ' (' + fmt(pot.amount) + ') mit ' + winners[0].handName + '.', 'win');
      } else {
        this.log(winners[0].name + ' gewinnt ' + potName + ' (' + fmt(pot.amount) + ') mit ' + winners[0].handName + '.', 'win');
      }
    });
    this.pot = 0;
    this.pots = [];
    const ws = [...winnersAll];
    this.ui.sound(ws.some(w => w.isHuman) ? 'win' : this.humanLost() ? 'lose' : 'chips');
    this.ui.handFinished(this, ws, total);
    this.emit();
    await this.wait(3200);
  }
}

PokerTable.prototype.humanLost = function () {
  const h = this.human();
  return !!(h && h.inHand && !h.folded);
};

/* ---------- Sit & Go ---------- */
class TournamentTable extends PokerTable {
  constructor(cfg, ui, settings) {
    const [sb, bb] = sngBlinds(0);
    super(Object.assign({}, cfg, { tournament: true, sb, bb, min: cfg.startStack, max: cfg.startStack }), ui, settings);
    this.level = 0;
    this.prizes = sngPrizes(cfg);
    this.places = [];
    this.finished = false;
    this.humanPlace = 0;
    const humanSpot = Math.floor(Math.random() * cfg.seats);
    const cast = (cfg.campaignCast || []).slice();
    const regular = freeRegular(cfg);
    let regularSeated = false;
    for (let i = 0; i < cfg.seats; i++) {
      if (i === humanSpot) continue;
      let b;
      if (cast.length) b = makeCastBot(this, cast.shift());
      else if (regular && !regularSeated) { b = makeRegularBot(this, regular); regularSeated = true; }
      else b = makeBot(this, this.usedNames());
      b.stack = cfg.startStack;
      this.seats[i] = b;
    }
  }

  prizeFor(place) { return this.prizes[place - 1] || 0; }
  alive() { return this.players().filter(p => p.stack > 0); }
  handsToNextLevel() { return this.cfg.handsPerLevel - (this.handNo % this.cfg.handsPerLevel); }

  async playHand() {
    const level = Math.floor(this.handNo / this.cfg.handsPerLevel);
    if (level > this.level) {
      this.level = level;
      [this.sb, this.bb] = sngBlinds(level);
      this.log('Blinds steigen: Level ' + (level + 1) + ' – ' + fmt(this.sb) + '/' + fmt(this.bb) + '.', 'hot');
      this.ui.sound('level');
    }
    return super.playHand();
  }

  async betweenHands() {
    const busted = this.players().filter(p => p.stack <= 0 && !p.out);
    if (busted.length) {
      const remaining = this.alive().length;
      busted.sort((a, b) => b.handStart - a.handStart);
      busted.forEach((p, k) => {
        const place = remaining + 1 + k;
        const prize = this.prizeFor(place);
        p.out = true;
        this.places.push({ name: p.name, place, prize, isHuman: p.isHuman });
        this.log(p.name + ' scheidet auf Platz ' + place + ' aus' + (prize ? ' und gewinnt ' + fmt(prize) + ' Chips' : '') + '.', 'sys');
        if (p.isHuman) this.humanPlace = place;
        else this.seats[this.seats.indexOf(p)] = null;
      });
    }
    const alive = this.alive();
    if (alive.length === 1) {
      const w = alive[0];
      w.out = true;
      this.places.push({ name: w.name, place: 1, prize: this.prizeFor(1), isHuman: w.isHuman });
      if (w.isHuman) this.humanPlace = 1;
      this.log(w.name + ' gewinnt das Turnier und ' + fmt(this.prizeFor(1)) + ' Chips!', 'win');
      this.ui.sound(w.isHuman ? 'win' : 'chips');
      this.finished = true;
    }
    this.emit();
    const me = this.human();
    if (me && me.out && !this.humanReported) {
      this.humanReported = true;
      const choice = await this.askTournamentEnd();
      if (choice === 'leave') { this.finished = true; return; }
    } else if (this.finished && this.humanReported) {
      await this.askTournamentEnd();
    }
  }

  askTournamentEnd() {
    return new Promise((resolve, reject) => {
      this._humanReject = reject;
      this.ui.tournamentOver(this, choice => { this._humanReject = null; resolve(choice); });
    });
  }
}

function fmt(n) {
  return Math.round(n).toLocaleString('de-DE');
}
