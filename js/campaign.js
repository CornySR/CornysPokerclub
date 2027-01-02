'use strict';
/* Einzelspielerkampagne „Die Clubkarte“. Eigenes Story-Konto, getrennt vom freien Spiel. */

const CAMPAIGN_KEY = 'cornysPokerclub.campaign.v1';
const CAMPAIGN_HISTORY_KEY = 'cornysPokerclub.campaign.history.v1';
const CAMPAIGN_HISTORY_MAX = 20;
const CAMPAIGN_START = 10000;
const EMPTY_CAMPAIGN_STATS = { hands: 0, won: 0, cashNet: 0, sngNet: 0 };

const CAMPAIGN_CAST = {
  mara:    { name: 'Mara Quell',   seed: 61001, style: 'solide' },
  tilda:   { name: 'Tilda Kruse',  seed: 61002, style: 'fels' },
  raimund: { name: 'Raimund Pell', seed: 61003, style: 'wild' },
  nika:    { name: 'Nika Holm',    seed: 61004, style: 'hai' },
  severin: { name: 'Severin Acht', seed: 61005, style: 'fuchs' },
  martha:  { name: 'Martha Lenz',  seed: 61006, style: 'solide' },
  lenz:    { name: 'Lenz Ward',    seed: 61007, style: 'hai' }
};

const CAMPAIGN_INVITE = {
  id: 'kampagne-einladung',
  name: 'Einladungsrunde',
  seats: 6,
  buyIn: 4000,
  startStack: 1500,
  handsPerLevel: 6,
  payouts: [1],
  theme: 'violett',
  tag: 'Ein Sit & Go um die Clubkarte'
};

const CAMPAIGN_STATIONS = [
  {
    id: 'bucht', n: 1, title: 'An der Bucht', room: 'Anfängerbucht', theme: 'gruen',
    kind: 'cash', tableId: 'anfaenger', cast: ['tilda'],
    goal: 'Beende eine Sitzung und nimm mindestens 80 Chips mehr mit, als du hingesetzt hast.',
    learn: 'Wenige Hände spielen, früh passen, den Tisch mit Gewinn verlassen.',
    open: 'Tilda Kruse sitzt in der Anfängerbucht. Sie spielt selten. Wer zu oft mitgeht, lässt die Chips bei ihr.',
    done: 'Die Bucht hat dich gesehen. Als Nächstes wartet die Hafenkneipe, und Raimund Pell erhöht dort gern.',
    miss: 'Noch nicht. Steh erst auf, wenn du mindestens 80 Chips mehr mitnimmst, als du hingesetzt hast.'
  },
  {
    id: 'kneipe', n: 2, title: 'In der Hafenkneipe', room: 'Hafenkneipe', theme: 'petrol',
    kind: 'cash', tableId: 'kneipe', cast: ['raimund'],
    goal: 'Beende eine Sitzung mit mindestens 300 Chips Gewinn.',
    learn: 'Gegen viele Erhöhungen nicht jeden Einsatz mitgehen.',
    open: 'Raimund Pell macht in der Hafenkneipe Druck. Du musst nicht jede seiner Erhöhungen bezahlen.',
    done: 'Die Kneipe ist geschafft. Am Deich wartet Nika Holm, und dort sitzt nur ihr beide.',
    miss: 'Noch nicht. Die Sitzung braucht mindestens 300 Chips Gewinn.'
  },
  {
    id: 'deich', n: 3, title: 'Am Deich', room: 'Heads-up-Turnier', theme: 'rot',
    kind: 'sng', tournamentId: 'sng-duell', cast: ['nika'],
    goal: 'Gewinne das Heads-up-Turnier gegen Nika Holm.',
    learn: 'Heads-up, steigende Blinds, kein Nachkaufen.',
    open: 'Nika Holm spielt tight und mit Druck. Im Heads-up gibt es kein Nachkaufen.',
    done: 'Der Deich ist deiner. Auf der Rheinterrasse zählt im Feierabend-Turnier Platz 1 oder 2.',
    miss: 'Noch nicht. Am Deich zählt nur der Turniersieg.'
  },
  {
    id: 'terrasse', n: 4, title: 'Auf der Terrasse', room: 'Feierabend-Turnier', theme: 'blau',
    kind: 'sng', tournamentId: 'sng-feierabend', cast: ['severin'],
    goal: 'Erreiche im Feierabend-Turnier Platz 1 oder 2.',
    learn: 'Im Turnier bis zu den bezahlten Plätzen spielen.',
    open: 'Severin Acht blufft gern spät. Im Feierabend-Turnier reichen die ersten beiden Plätze.',
    done: 'Die Terrasse ist geschafft. Beim Goldenen Hirsch brauchst du 20.000 Chips auf dem Story-Konto und eine Sitzung mit Gewinn.',
    miss: 'Noch nicht. Für diese Station brauchst du Platz 1 oder 2.'
  },
  {
    id: 'hirsch', n: 5, title: 'Beim Goldenen Hirsch', room: 'Zum Goldenen Hirsch', theme: 'bordeaux',
    kind: 'cash', tableId: 'hirsch', cast: ['martha'],
    goal: 'Bring das Story-Konto auf mindestens 20.000 Chips und verlasse eine Sitzung am Hirsch mit Gewinn.',
    learn: 'Nur so viel mitnehmen, dass ein verlorener Stack das Konto nicht leert.',
    open: 'Martha Lenz spielt ausgewogen. Die Einladungsrunde öffnet sich erst bei 20.000 Chips auf dem Story-Konto, und die Sitzung muss im Plus enden.',
    done: '20.000 Chips und eine gewonnene Sitzung. Lenz Ward wartet in der Einladungsrunde.',
    miss: 'Noch nicht. Es braucht 20.000 Chips auf dem Story-Konto und eine Sitzung am Hirsch, die mehr zurückbringt, als du hineingesteckt hast.'
  },
  {
    id: 'einladung', n: 6, title: 'Die Einladungsrunde', room: 'Kristallsaal', theme: 'violett',
    kind: 'sng', tournamentId: 'kampagne-einladung', cast: ['lenz', 'raimund', 'nika', 'severin', 'martha'],
    goal: 'Gewinne die Einladungsrunde. Lenz Ward sitzt mit am Tisch.',
    learn: 'Das Gelernte an einem Tisch zusammenhalten.',
    open: 'Lenz Ward hält die Clubkarte. Sechs Spieler, steigende Blinds, kein Nachkaufen. Nur der Sieg zählt. Tilda Kruse sitzt nicht mit am Tisch, sie bleibt in der Anfängerbucht. Neben Lenz sitzen Raimund Pell, Nika Holm, Severin Acht und Martha Lenz.',
    done: 'Die Karte trägt jetzt deinen Namen. Der Club bleibt offen, und die Kampagne lässt sich neu beginnen.',
    miss: 'Noch nicht. Die Clubkarte gibt es nur für den Sieg in der Einladungsrunde.'
  }
];

const Campaign = {
  data: null,
  view: false,
  sitting: null,
  history: [],

  blank() {
    return {
      started: false,
      bankroll: CAMPAIGN_START,
      station: 1,
      done: [],
      seen: {},
      card: false,
      freeClaims: 0,
      atTable: 0,
      inTournament: null,
      stats: Object.assign({}, EMPTY_CAMPAIGN_STATS)
    };
  },

  load() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || 'null'); } catch (e) { raw = null; }
    const d = this.blank();
    if (raw && typeof raw === 'object') {
      d.started = !!raw.started;
      d.bankroll = typeof raw.bankroll === 'number' ? raw.bankroll : CAMPAIGN_START;
      d.station = Math.min(6, Math.max(1, raw.station | 0 || 1));
      d.done = Array.isArray(raw.done) ? raw.done.filter(id => CAMPAIGN_STATIONS.some(s => s.id === id)) : [];
      d.seen = raw.seen && typeof raw.seen === 'object' ? raw.seen : {};
      d.card = !!raw.card;
      d.freeClaims = raw.freeClaims | 0;
      d.stats = Object.assign({}, EMPTY_CAMPAIGN_STATS);
      if (raw.stats && typeof raw.stats === 'object') {
        d.stats.hands = Math.max(0, raw.stats.hands | 0);
        d.stats.won = Math.max(0, raw.stats.won | 0);
        d.stats.cashNet = typeof raw.stats.cashNet === 'number' ? raw.stats.cashNet : 0;
        d.stats.sngNet = typeof raw.stats.sngNet === 'number' ? raw.stats.sngNet : 0;
      }
      if (raw.atTable > 0) {
        d.bankroll += raw.atTable;
        this.returnedChips = raw.atTable;
        const sitting = raw.sitting;
        if (sitting && sitting.id && typeof sitting.invested === 'number') {
          this.returnedSitting = { id: sitting.id, invested: sitting.invested, back: raw.atTable };
        }
      }
      if (raw.inTournament) this.abandoned = raw.inTournament;
    }
    this.data = d;
    this.loadHistory();
    this.settleReturnedSitting();
    this.save();
  },

  loadHistory() {
    let raw = [];
    try { raw = JSON.parse(localStorage.getItem(CAMPAIGN_HISTORY_KEY) || '[]'); } catch (e) { raw = []; }
    this.history = Array.isArray(raw) ? raw.slice(0, CAMPAIGN_HISTORY_MAX) : [];
  },

  saveHistory() {
    try { localStorage.setItem(CAMPAIGN_HISTORY_KEY, JSON.stringify(this.history)); } catch (e) { /* Speichern nicht möglich */ }
  },

  recordHand(entry) {
    this.history.unshift(entry);
    if (this.history.length > CAMPAIGN_HISTORY_MAX) this.history.length = CAMPAIGN_HISTORY_MAX;
    this.saveHistory();
  },

  noteHand(entry) {
    const s = this.data.stats || (this.data.stats = Object.assign({}, EMPTY_CAMPAIGN_STATS));
    s.hands++;
    if (entry.won) s.won++;
    if (entry.mode === 'sng') s.sngNet += entry.net;
    else s.cashNet += entry.net;
    this.recordHand(entry);
  },

  /* Nach dem Neuladen zählt eine Cash-Sitzung wie Aufstehen: Chips sind zurück, das Ziel wird geprüft. */
  settleReturnedSitting() {
    const sitting = this.returnedSitting;
    this.returnedSitting = null;
    if (!sitting || !this.data) return;
    const st = this.station(sitting.id);
    if (!st || st.kind !== 'cash' || this.isDone(st.id)) return;
    const net = sitting.back - sitting.invested;
    if (this.cashGoalMet(st, net, this.data.bankroll)) {
      this.complete(st);
      this.settledTalk = st.done;
    } else {
      this.settledTalk = st.miss + ' Diese Sitzung: ' + (net > 0 ? '+' : net < 0 ? '−' : '±') + Math.abs(Math.round(net)).toLocaleString('de-DE') + ' Chips.';
    }
  },

  save() {
    if (!this.data) return;
    const t = App.table;
    const me = t && t.human();
    const cash = t && t.cfg.campaign && !t.cfg.tournament;
    const payload = {
      started: this.data.started,
      bankroll: this.data.bankroll,
      station: this.data.station,
      done: this.data.done,
      seen: this.data.seen,
      card: this.data.card,
      freeClaims: this.data.freeClaims,
      stats: this.data.stats || Object.assign({}, EMPTY_CAMPAIGN_STATS),
      atTable: cash && me ? me.stack + (t.pendingTopUp || 0) : 0,
      inTournament: t && t.cfg.campaign && t.cfg.tournament && me && !me.out ? t.cfg.name : null,
      sitting: cash && this.sitting ? { id: this.sitting.id, invested: this.sitting.invested } : null
    };
    try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(payload)); } catch (e) { /* Speichern nicht möglich */ }
  },

  reset() {
    this.data = this.blank();
    this.sitting = null;
    this.view = false;
    this.history = [];
    this.saveHistory();
    this.save();
  },

  station(id) { return CAMPAIGN_STATIONS.find(s => s.id === id); },
  current() { return CAMPAIGN_STATIONS[this.data.station - 1]; },
  isDone(id) { return this.data.done.includes(id); },
  isOpen(st) { return this.isDone(st.id) || st.n === this.data.station; },

  castOf(st) {
    return st.cast.map(key => CAMPAIGN_CAST[key]);
  },

  entryCost(st) {
    if (st.kind === 'cash') return TABLES.find(t => t.id === st.tableId).min;
    if (st.tournamentId === 'kampagne-einladung') return CAMPAIGN_INVITE.buyIn;
    return TOURNAMENTS.find(t => t.id === st.tournamentId).buyIn;
  },

  openCosts() {
    return CAMPAIGN_STATIONS.filter(st => this.isOpen(st)).map(st => this.entryCost(st));
  },

  canClaimFree() {
    const costs = this.openCosts();
    return this.data.bankroll < FREE_CHIPS_TO && costs.some(c => this.data.bankroll < c);
  },

  claimFree() {
    if (!this.canClaimFree()) return 0;
    const add = FREE_CHIPS_TO - this.data.bankroll;
    this.data.bankroll += add;
    this.data.freeClaims++;
    this.save();
    return add;
  },

  markSeen(key) {
    this.data.seen[key] = true;
    this.save();
  },

  complete(st) {
    if (!this.isDone(st.id)) this.data.done.push(st.id);
    if (st.n === this.data.station && this.data.station < 6) this.data.station = st.n + 1;
    if (st.id === 'einladung') {
      this.data.card = true;
      this.data.station = 6;
    }
    this.save();
  },

  cashGoalMet(st, sessionNet, bankrollAfter) {
    if (st.id === 'bucht') return sessionNet >= 80;
    if (st.id === 'kneipe') return sessionNet >= 300;
    if (st.id === 'hirsch') return sessionNet > 0 && bankrollAfter >= 20000;
    return false;
  },

  sngGoalMet(st, place) {
    if (st.id === 'deich' || st.id === 'einladung') return place === 1;
    if (st.id === 'terrasse') return place === 1 || place === 2;
    return false;
  }
};
