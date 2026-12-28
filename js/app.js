'use strict';
/* Lobby, Kontostand, Dialoge und Speicherung (localStorage). */

const STORE_KEY = 'cornysPokerclub.v1';
const HISTORY_KEY = 'cornysPokerclub.history.v1';
const SESSION_KEY = 'cornysPokerclub.session.v1';
const HISTORY_MAX = 60;
const START_BANKROLL = 10000;
/* Gratis-Chips füllen das Konto auf diesen Betrag auf – aber nur, wenn das Konto unter diesem Betrag liegt
   und nicht mehr für das Mindest-Buy-in des Tisches bzw. Turniers reicht, an dem man spielen will. */
const FREE_CHIPS_TO = 5000;
const EMPTY_STATS = { hands: 0, won: 0, biggestPot: 0, bestHand: 0, cashNet: 0, sngPlayed: 0, sngWins: 0, sngCashes: 0, sngNet: 0, freeClaims: 0 };
const SPEEDS = { gemuetlich: 1.6, normal: 1, schnell: 0.6, turbo: 0.3 };

const App = {
  name: 'Corny',
  bankroll: START_BANKROLL,
  avatarSeed: 4242,
  stats: Object.assign({}, EMPTY_STATS),
  settings: { speed: 'normal', sound: true, volume: 80, remind: true, fourColor: false, showStrength: true, showStyles: true },
  session: { cash: 0, sng: 0, hands: 0, won: 0 },
  history: [],
  table: null,
  filter: 'alle',
  occupancy: {},

  init() {
    this.load();
    Sound.setEnabled(this.settings.sound);
    Sound.setVolume(this.settings.volume / 100);
    $('btn-stats').addEventListener('click', () => this.showStats());
    $('brand-logo').innerHTML = Gfx.logo(34);
    $('bankroll-chip').innerHTML = Gfx.chipSVG('#e2b420', '#5a3b00');
    $('hero-art').innerHTML = Gfx.heroArt();
    $('brand-link').addEventListener('click', e => { e.preventDefault(); if (this.table) this.confirmLeave(); });
    $('btn-settings').addEventListener('click', () => this.showSettings());
    $('btn-help').addEventListener('click', () => this.showHelp());
    $('btn-quick').addEventListener('click', () => this.quickStart());
    $('btn-free').addEventListener('click', () => this.freeChips());
    $('btn-leave').addEventListener('click', () => this.confirmLeave());
    $('btn-topup').addEventListener('click', () => this.showTopUp());
    $('filters').addEventListener('click', e => {
      const b = e.target.closest('.filter');
      if (!b) return;
      this.filter = b.dataset.f;
      document.querySelectorAll('.filter').forEach(x => x.classList.toggle('active', x === b));
      this.renderLobby();
    });
    $('modal-back').addEventListener('mousedown', e => { if (e.target.id === 'modal-back' && this.modalDismissable) this.closeModal(); });
    window.addEventListener('beforeunload', () => { this.abandonHand(); this.save(); });
    TableUI.init();
    this.shuffleOccupancy();
    setInterval(() => { if (!this.table) { this.shuffleOccupancy(); this.renderLobby(); } }, 9000);
    this.renderLobby();
    if (this.returnedChips) {
      this.toast(fmt(this.returnedChips) + ' Chips vom letzten Tisch wurden deinem Konto gutgeschrieben.');
      this.returnedChips = 0;
    } else if (this.abandonedSng) {
      this.toast('Dein Sit & Go „' + this.abandonedSng + '“ wurde beim Verlassen der Seite abgebrochen und zählt als aufgegeben.');
      this.abandonedSng = null;
    }
  },

  /* ---------- Speicherung ---------- */
  load() {
    try {
      const d = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (d) {
        this.name = d.name || this.name;
        this.bankroll = typeof d.bankroll === 'number' ? d.bankroll : this.bankroll;
        this.avatarSeed = d.avatarSeed || this.avatarSeed;
        Object.assign(this.stats, d.stats || {});
        Object.assign(this.settings, d.settings || {});
        if (d.atTable > 0) {
          this.bankroll += d.atTable;
          this.returnedChips = d.atTable;
        }
        if (d.inTournament) this.abandonedSng = d.inTournament;
      }
    } catch (e) { /* defekter Spielstand wird ignoriert */ }
    try { this.history = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch (e) { this.history = []; }
    if (!Array.isArray(this.history)) this.history = [];
    try { Object.assign(this.session, JSON.parse(sessionStorage.getItem(SESSION_KEY) || '{}')); } catch (e) { /* keine Sitzungsdaten */ }
    this.save();
  },

  save() {
    const t = this.table;
    const h = t && t.human();
    const cash = t && !t.cfg.tournament;
    const data = {
      name: this.name, bankroll: this.bankroll, avatarSeed: this.avatarSeed, stats: this.stats, settings: this.settings,
      atTable: cash && h ? h.stack + (t.pendingTopUp || 0) : 0,
      inTournament: t && t.cfg.tournament && h && !h.out ? t.cfg.name : null
    };
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) { /* Speichern nicht möglich */ }
    this.saveSession();
  },

  saveSession() {
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(this.session)); } catch (e) { /* Sitzung nicht speicherbar */ }
  },

  saveHistory() {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(this.history)); } catch (e) { /* Speichern nicht möglich */ }
  },

  /* Wer eine laufende Cash-Hand verlässt (Tisch verlassen, Seite schließen), verliert seine Einsätze dieser Hand. */
  abandonHand() {
    const t = this.table;
    const me = t && t.human();
    if (!t || t.cfg.tournament || !me || !t.handRunning || !me.inHand || me.abandonCounted) return;
    const net = me.stack - me.handStart;
    me.abandonCounted = true;
    if (net !== 0) { this.session.cash += net; this.stat('cashNet', net); }
  },

  speedFactor() { return SPEEDS[this.settings.speed] || 1; },

  stat(key, delta) { this.stats[key] = (this.stats[key] || 0) + delta; },

  updateBankroll() {
    $('bankroll').textContent = fmt(this.bankroll);
  },

  /* ---------- Lobby ---------- */
  shuffleOccupancy() {
    for (const cfg of TABLES) {
      const n = cfg.seats === 2 ? 1 : Math.max(2, cfg.seats - 1 - Math.floor(Math.random() * 3));
      this.occupancy[cfg.id] = { players: n, avgPot: Math.round(cfg.bb * (7 + Math.random() * 18)) };
    }
  },

  renderLobby() {
    $('hero-name').textContent = this.name;
    this.updateBankroll();
    const s = this.stats;
    const net = this.session.cash + this.session.sng;
    $('stats').innerHTML = [
      ['Gespielte Hände', fmt(s.hands)],
      ['Gewonnene Hände', fmt(s.won)],
      ['Größter Pot', fmt(s.biggestPot)],
      ['Beste Hand', s.bestHand ? Cards.describe(s.bestHand) : '–'],
      ['Diese Sitzung', `<span class="${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}">${signed(net)}</span>`]
    ].map(([k, v]) => `<div class="stat"><small>${k}</small><b>${v}</b></div>`).join('') +
      '<button class="btn btn-ghost btn-small stats-more" id="btn-stats-more">Statistik &amp; Handverlauf</button>';
    $('btn-stats-more').addEventListener('click', () => this.showStats());
    const freeOk = this.lobbyFreeEligible();
    $('btn-free').hidden = !freeOk;
    $('btn-free').textContent = 'Gratis-Chips holen (+' + fmt(FREE_CHIPS_TO - this.bankroll) + ')';

    const rows = TABLES.filter(t => this.filter === 'alle' || t.level === this.filter).map(cfg => {
      const occ = this.occupancy[cfg.id];
      const affordable = this.bankroll >= cfg.min;
      const free = !affordable && this.canClaimFree(cfg.min) && cfg.min <= FREE_CHIPS_TO;
      const levelName = { niedrig: 'Niedrig', mittel: 'Mittel', hoch: 'Hoch' }[cfg.level];
      return `<div class="tl-row" role="row">
        <span>${Gfx.miniTable(cfg.seats, occ.players, cfg.theme)}</span>
        <span class="tl-name"><b>${cfg.name}<span class="tl-level lv-${cfg.level}">${levelName}</span></b><small>${cfg.tag}</small></span>
        <span>NL Hold'em</span>
        <span class="num">${fmt(cfg.sb)}/${fmt(cfg.bb)}</span>
        <span class="num">${fmt(cfg.min)} – ${fmt(cfg.max)}</span>
        <span class="num">${occ.players}/${cfg.seats}</span>
        <span class="num">${fmt(occ.avgPot)}</span>
        <span class="join">${free
          ? `<button class="btn btn-small btn-ghost" data-free="${cfg.id}">Gratis-Chips</button><span class="locked-hint">Konto unter ${fmt(cfg.min)}</span>`
          : `<button class="btn btn-small ${affordable ? 'btn-gold' : 'btn-ghost'}" data-join="${cfg.id}" ${affordable ? '' : 'disabled'}>Platz nehmen</button>
          ${affordable ? '' : `<span class="locked-hint">ab ${fmt(cfg.min)} Chips</span>`}`}</span>
      </div>`;
    }).join('');
    $('table-rows').innerHTML = rows;
    document.querySelectorAll('[data-join]').forEach(b => b.addEventListener('click', () => this.showBuyIn(TABLES.find(t => t.id === b.dataset.join))));
    document.querySelectorAll('[data-free]').forEach(b => b.addEventListener('click', () => {
      const cfg = TABLES.find(t => t.id === b.dataset.free);
      if (this.claimFree()) this.showBuyIn(cfg);
    }));
    this.renderSng();
  },

  renderSng() {
    $('sng-rows').innerHTML = TOURNAMENTS.map(cfg => {
      const affordable = this.bankroll >= cfg.buyIn;
      const prizes = sngPrizes(cfg);
      const [sb, bb] = sngBlinds(0);
      return `<div class="tl-row" role="row">
        <span>${Gfx.miniTable(cfg.seats, cfg.seats, cfg.theme)}</span>
        <span class="tl-name"><b>${cfg.name}<span class="tl-level lv-sng">Sit &amp; Go</span></b><small>${cfg.tag}</small></span>
        <span>${fmt(cfg.startStack)} Startchips</span>
        <span class="num">${sb}/${bb} <small class="muted">↑ alle ${cfg.handsPerLevel} Hände</small></span>
        <span class="num">${fmt(cfg.buyIn)}</span>
        <span class="num">${cfg.seats}</span>
        <span class="num">${prizes.map(fmt).join(' / ')}</span>
        <span class="join"><button class="btn btn-small ${affordable ? 'btn-gold' : 'btn-ghost'}" data-sng="${cfg.id}">Anmelden · ${fmt(cfg.buyIn)}</button></span>
      </div>`;
    }).join('');
    document.querySelectorAll('[data-sng]').forEach(b => b.addEventListener('click', () => this.showSngJoin(TOURNAMENTS.find(t => t.id === b.dataset.sng))));
  },

  quickStart() {
    if (!TABLES.some(t => this.bankroll >= t.min)) this.claimFree();
    const ok = TABLES.filter(t => this.bankroll >= t.min * 2.5);
    const cfg = ok.length ? ok[ok.length - 1] : TABLES.find(t => this.bankroll >= t.min);
    if (!cfg) return;
    const buy = Math.min(cfg.max, Math.max(cfg.min, Math.round(cfg.bb * 100)), this.bankroll);
    this.joinTable(cfg, buy);
  },

  /* ---------- Gratis-Chips ---------- */
  canClaimFree(minNeeded) { return this.bankroll < minNeeded && this.bankroll < FREE_CHIPS_TO; },

  lobbyFreeEligible() {
    return TABLES.map(t => t.min).concat(TOURNAMENTS.map(t => t.buyIn)).some(m => m <= FREE_CHIPS_TO && this.canClaimFree(m));
  },

  claimFree() {
    const add = FREE_CHIPS_TO - this.bankroll;
    if (add <= 0) return 0;
    this.bankroll += add;
    this.stat('freeClaims', 1);
    this.save();
    if (!this.table) this.renderLobby(); else this.updateBankroll();
    this.toast(fmt(add) + ' Gratis-Chips: Dein Konto steht wieder bei ' + fmt(FREE_CHIPS_TO) + '. Viel Glück!');
    return add;
  },

  freeChips() {
    if (!this.lobbyFreeEligible()) { this.toast('Gratis-Chips gibt es erst, wenn dein Konto nicht mehr für einen Tisch oder ein Turnier bis ' + fmt(FREE_CHIPS_TO) + ' Chips Buy-in reicht.'); return; }
    this.claimFree();
  },

  refundTopUp(amount) {
    this.bankroll += amount;
    this.save();
    this.updateBankroll();
  },

  /* ---------- Tisch betreten und verlassen ---------- */
  showBuyIn(cfg) {
    const max = Math.min(cfg.max, this.bankroll);
    if (max < cfg.min) { this.toast('Dafür reichen deine Chips nicht.'); return; }
    const def = Math.min(max, Math.max(cfg.min, cfg.bb * 100));
    this.openModal(`
      <h2>${cfg.name}</h2>
      <p>No-Limit Hold'em · Blinds ${fmt(cfg.sb)}/${fmt(cfg.bb)} · ${cfg.seats === 2 ? 'Heads-up' : cfg.seats + ' Plätze'}<br>Wie viele Chips möchtest du mitnehmen?</p>
      <div class="big-amount" id="buy-amt">${fmt(def)}</div>
      <input type="range" id="buy-range" min="${cfg.min}" max="${max}" step="${cfg.sb}" value="${def}">
      <div class="range-labels"><span>${fmt(cfg.min)}</span><span>Konto: ${fmt(this.bankroll)}</span><span>${fmt(max)}</span></div>
      <div class="row"><button class="btn btn-ghost" data-close>Abbrechen</button><button class="btn btn-gold" id="buy-ok">Hinsetzen</button></div>`, true);
    const r = $('buy-range');
    r.addEventListener('input', () => { $('buy-amt').textContent = fmt(+r.value); });
    $('buy-ok').addEventListener('click', () => { this.closeModal(); this.joinTable(cfg, +r.value); });
  },

  joinTable(cfg, buyIn) {
    buyIn = Math.min(buyIn, this.bankroll);
    this.bankroll -= buyIn;
    const t = new PokerTable(cfg, TableUI, this);
    this.enterTable(t);
    t.sitHuman(this.name, buyIn, this.avatarSeed);
    TableUI.render(t);
    this.save();
    t.run();
  },

  /* ---------- Sit & Go ---------- */
  showSngJoin(cfg) {
    const prizes = sngPrizes(cfg);
    const [sb, bb] = sngBlinds(0);
    const places = prizes.map((p, i) => `${i + 1}. Platz: <b>${fmt(p)}</b>`).join(' · ');
    const affordable = this.bankroll >= cfg.buyIn;
    const free = !affordable && this.canClaimFree(cfg.buyIn);
    this.openModal(`<h2>${cfg.name}</h2>
      <p>Sit &amp; Go mit ${cfg.seats} Spielern – du und ${cfg.seats - 1} Gegner. Jeder startet mit <b>${fmt(cfg.startStack)} Turnierchips</b>.
      Die Blinds beginnen bei ${sb}/${bb} und steigen alle ${cfg.handsPerLevel} Hände. Nachkaufen gibt es nicht: Wer keine Chips mehr hat, scheidet aus, bis nur noch einer übrig ist.</p>
      <p>Buy-in: <b>${fmt(cfg.buyIn)}</b> Chips von deinem Konto · Preise: ${places}</p>
      <p class="small-note">Aussetzen im Turnier: Deine Blinds laufen weiter und deine Hände werden automatisch gepasst. Wer das Turnier verlässt, scheidet aus.</p>
      ${affordable ? '' : `<p class="warn">Dein Konto (${fmt(this.bankroll)}) reicht nicht für das Buy-in.${free ? ' Du kannst dir Gratis-Chips holen.' : ''}</p>`}
      <div class="row"><button class="btn btn-ghost" data-close>Abbrechen</button>
        ${free ? '<button class="btn btn-ghost" id="sng-free">Gratis-Chips holen</button>' : ''}
        <button class="btn btn-gold" id="sng-ok" ${affordable ? '' : 'disabled'}>Anmelden (${fmt(cfg.buyIn)})</button></div>`, true);
    if (free) $('sng-free').addEventListener('click', () => { this.claimFree(); this.showSngJoin(cfg); });
    $('sng-ok').addEventListener('click', () => { this.closeModal(); this.joinTournament(cfg); });
  },

  joinTournament(cfg) {
    if (this.bankroll < cfg.buyIn) return;
    this.bankroll -= cfg.buyIn;
    this.stat('sngPlayed', 1);
    this.stat('sngNet', -cfg.buyIn);
    this.session.sng -= cfg.buyIn;
    const t = new TournamentTable(cfg, TableUI, this);
    this.enterTable(t);
    t.sitHuman(this.name, cfg.startStack, this.avatarSeed);
    t.log('Sit & Go gestartet: ' + cfg.seats + ' Spieler, je ' + fmt(cfg.startStack) + ' Chips. Preise: ' + t.prizes.map(fmt).join(' / ') + '.', 'sys');
    TableUI.render(t);
    this.save();
    t.run();
  },

  enterTable(t) {
    this.table = t;
    $('lobby').hidden = true;
    $('table-view').hidden = false;
    TableUI.attach(t);
  },

  showTournamentEnd(t, cb) {
    const me = t.human();
    const place = t.humanPlace;
    const prize = t.prizeFor(place);
    if (!t.prizePaid) {
      t.prizePaid = true;
      if (prize > 0) {
        this.bankroll += prize;
        this.stat('sngNet', prize);
        this.session.sng += prize;
        this.stat('sngCashes', 1);
      }
      if (place === 1) this.stat('sngWins', 1);
      this.save();
      this.updateBankroll();
    }
    const profit = prize - t.cfg.buyIn;
    const standings = t.places.slice().sort((a, b) => a.place - b.place)
      .map(p => `<li class="${p.isHuman ? 'me' : ''}"><span>${p.place}. ${escapeHtml(p.name)}</span><span>${p.prize ? fmt(p.prize) : '–'}</span></li>`).join('');
    const winner = t.places.find(p => p.place === 1);
    let title, text;
    if (place === 1) {
      title = 'Turniersieg!';
      text = `Du hast das ${t.cfg.name} gewonnen und bekommst <b>${fmt(prize)} Chips</b> (Bilanz ${signed(profit)}).`;
    } else if (!t.finished) {
      title = 'Ausgeschieden – Platz ' + place + ' von ' + t.cfg.seats;
      text = prize ? `Du bist im Geld und bekommst <b>${fmt(prize)} Chips</b> (Bilanz ${signed(profit)}).` : `Leider kein Preisgeld (Bilanz ${signed(profit)}).`;
      text += ' Du kannst zuschauen, wer das Turnier gewinnt.';
    } else {
      title = 'Turnier beendet';
      text = `${winner ? escapeHtml(winner.name) + ' gewinnt das Turnier.' : ''} Dein Platz: <b>${place}</b> (Bilanz ${signed(profit)}).`;
    }
    const again = this.bankroll >= t.cfg.buyIn;
    this.openModal(`<h2>${title}</h2><p>${text}</p>
      ${standings ? `<ol class="standings">${standings}</ol>` : ''}
      <div class="row">
        ${!t.finished ? '<button class="btn btn-ghost" id="te-watch">Zuschauen bis zum Sieger</button>' : ''}
        ${t.finished && again ? '<button class="btn btn-ghost" id="te-again">Nochmal spielen</button>' : ''}
        <button class="btn btn-gold" id="te-leave">Zur Lobby</button></div>`, false);
    if (!t.finished) $('te-watch').addEventListener('click', () => { this.closeModal(); cb('watch'); });
    if (t.finished && again) $('te-again').addEventListener('click', () => { this.closeModal(); cb('leave'); this.leaveTable(true); this.joinTournament(t.cfg); });
    $('te-leave').addEventListener('click', () => { this.closeModal(); cb('leave'); this.leaveTable(); });
    if (me && me.sittingOut) me.sittingOut = false;
  },

  confirmLeave() {
    const t = this.table;
    if (!t) return;
    const me = t.human();
    if (t.cfg.tournament && me && !me.out && !t.finished) {
      this.openModal(`<h2>Turnier aufgeben?</h2><p>Wenn du jetzt gehst, scheidest du aus. Dein Buy-in von ${fmt(t.cfg.buyIn)} Chips ist verloren, Turnierchips werden nicht ausgezahlt.</p>
        <div class="row"><button class="btn btn-ghost" data-close>Weiterspielen</button><button class="btn btn-danger" id="leave-ok">Aufgeben &amp; gehen</button></div>`, true);
      $('leave-ok').addEventListener('click', () => { this.closeModal(); this.leaveTable(); });
      return;
    }
    if (!t.cfg.tournament && me && t.handRunning && me.inHand && !me.folded) {
      this.openModal(`<h2>Tisch verlassen?</h2><p>Du bist noch in einer laufenden Hand. Wenn du jetzt gehst, wird deine Hand gepasst und deine Einsätze dieser Hand bleiben im Pot.</p>
        <div class="row"><button class="btn btn-ghost" data-close>Weiterspielen</button><button class="btn btn-danger" id="leave-ok">Hand passen &amp; gehen</button></div>`, true);
      $('leave-ok').addEventListener('click', () => { this.closeModal(); this.leaveTable(); });
    } else this.leaveTable();
  },

  leaveTable(quiet) {
    const t = this.table;
    if (!t) return;
    const me = t.human();
    this.abandonHand();
    const back = t.cfg.tournament ? 0 : (me ? me.stack : 0) + (t.pendingTopUp || 0);
    t.destroy();
    this.table = null;
    TableUI.table = null;
    TableUI.showControls(false);
    this.bankroll += back;
    this.save();
    this.closeModal();
    $('table-view').hidden = true;
    $('lobby').hidden = false;
    this.shuffleOccupancy();
    this.renderLobby();
    if (quiet) return;
    if (t.cfg.tournament) this.toast(me && me.out ? 'Zurück in der Lobby.' : 'Du hast das Turnier aufgegeben.');
    else this.toast('Du stehst vom Tisch auf und nimmst ' + fmt(back) + ' Chips mit.');
  },

  showTopUp() {
    const t = this.table;
    const me = t && t.human();
    if (!me) return;
    const room = t.cfg.max - me.stack - t.pendingTopUp;
    const max = Math.min(room, this.bankroll);
    if (max < t.sb) {
      this.toast(room < t.sb ? 'Du hast bereits das maximale Buy-in am Tisch.' : 'Auf deinem Konto sind keine Chips mehr.');
      return;
    }
    const def = max;
    this.openModal(`<h2>Aufstocken</h2><p>Am Tisch: ${fmt(me.stack)}${t.pendingTopUp ? ' (+' + fmt(t.pendingTopUp) + ' vorgemerkt)' : ''} · Maximum: ${fmt(t.cfg.max)}<br>Die Chips werden sofort von deinem Konto abgebucht und kommen vor der nächsten Hand auf deinen Stapel – höchstens bis zum Tisch-Maximum, der Rest geht zurück aufs Konto.</p>
      <div class="big-amount" id="top-amt">${fmt(def)}</div>
      <input type="range" id="top-range" min="${Math.min(t.sb, max)}" max="${max}" step="${t.sb}" value="${def}">
      <div class="range-labels"><span>${fmt(t.sb)}</span><span>Konto: ${fmt(this.bankroll)}</span><span>${fmt(max)}</span></div>
      <div class="row"><button class="btn btn-ghost" data-close>Abbrechen</button><button class="btn btn-gold" id="top-ok">Aufstocken</button></div>`, true);
    const r = $('top-range');
    r.addEventListener('input', () => { $('top-amt').textContent = fmt(+r.value); });
    $('top-ok').addEventListener('click', () => {
      const amt = Math.min(+r.value, this.bankroll);
      this.bankroll -= amt;
      t.pendingTopUp += amt;
      this.closeModal();
      this.save();
      this.updateBankroll();
      this.toast(fmt(amt) + ' Chips kommen vor der nächsten Hand dazu.');
    });
  },

  showRebuy(t, cb) {
    const cfg = t.cfg;
    const max = Math.min(cfg.max - t.human().stack - t.pendingTopUp, this.bankroll);
    if (max < cfg.min) {
      const free = this.canClaimFree(cfg.min);
      const enough = FREE_CHIPS_TO >= cfg.min;
      let note;
      if (free && enough) note = `Hol dir Gratis-Chips: Dein Konto wird auf ${fmt(FREE_CHIPS_TO)} aufgefüllt (+${fmt(FREE_CHIPS_TO - this.bankroll)}), danach kannst du hier nachkaufen.`;
      else if (free) note = `Gratis-Chips füllen dein Konto auf ${fmt(FREE_CHIPS_TO)} auf (+${fmt(FREE_CHIPS_TO - this.bankroll)}). Für diesen Tisch (ab ${fmt(cfg.min)}) reicht das nicht, aber an kleineren Tischen kannst du weiterspielen.`;
      else note = `Gratis-Chips gibt es nur, solange dein Konto unter ${fmt(FREE_CHIPS_TO)} liegt. An kleineren Tischen kannst du weiterspielen.`;
      this.openModal(`<h2>Pleite!</h2><p>Deine Chips am Tisch sind weg und dein Konto (${fmt(this.bankroll)}) reicht nicht für ein neues Buy-in an diesem Tisch (ab ${fmt(cfg.min)}).</p>
        <p>${note}</p>
        <div class="row"><button class="btn ${free ? 'btn-ghost' : 'btn-gold'}" id="rb-leave">Zur Lobby</button>
        ${free ? `<button class="btn btn-gold" id="rb-free">${enough ? 'Gratis-Chips holen' : 'Gratis-Chips holen &amp; zur Lobby'}</button>` : ''}</div>`, false);
      $('rb-leave').addEventListener('click', () => { this.closeModal(); cb('leave'); this.leaveTable(); });
      if (free) $('rb-free').addEventListener('click', () => {
        this.claimFree();
        if (enough) this.showRebuy(t, cb);
        else { this.closeModal(); cb('leave'); this.leaveTable(true); }
      });
      return;
    }
    const def = Math.min(max, Math.max(cfg.min, cfg.bb * 100));
    this.openModal(`<h2>Das war's – vorerst!</h2><p>Deine Chips an diesem Tisch sind aufgebraucht. Möchtest du nachkaufen?</p>
      <div class="big-amount" id="rb-amt">${fmt(def)}</div>
      <input type="range" id="rb-range" min="${cfg.min}" max="${max}" step="${cfg.sb}" value="${def}">
      <div class="range-labels"><span>${fmt(cfg.min)}</span><span>Konto: ${fmt(this.bankroll)}</span><span>${fmt(max)}</span></div>
      <div class="row"><button class="btn btn-ghost" id="rb-leave">Zur Lobby</button><button class="btn btn-gold" id="rb-ok">Nachkaufen</button></div>`, false);
    const r = $('rb-range');
    r.addEventListener('input', () => { $('rb-amt').textContent = fmt(+r.value); });
    $('rb-leave').addEventListener('click', () => { this.closeModal(); cb('leave'); this.leaveTable(); });
    $('rb-ok').addEventListener('click', () => {
      const amt = Math.min(+r.value, this.bankroll);
      this.bankroll -= amt;
      t.human().stack += amt;
      t.log(this.name + ' kauft ' + fmt(amt) + ' Chips nach.', 'sys');
      this.closeModal();
      this.save();
      TableUI.render(t);
      cb('rebuy');
    });
  },

  onHandFinished(t, winners, total) {
    const me = t.human();
    if (!me || !me.inHand || !me.hole.length) return;
    const cash = !t.cfg.tournament;
    const net = me.stack - me.handStart;
    if (winners.includes(me)) {
      this.stat('won', 1);
      this.session.won++;
      if (cash && me.winAmount > this.stats.biggestPot) this.stats.biggestPot = me.winAmount;
    }
    if (me.score && t.street === 'showdown' && !me.folded && me.score > (this.stats.bestHand || 0)) this.stats.bestHand = me.score;
    if (cash) { this.session.cash += net; this.stat('cashNet', net); }
    this.history.unshift({
      ts: Date.now(), table: t.cfg.name, mode: cash ? 'cash' : 'sng', no: t.handNo,
      blinds: fmt(t.sb) + '/' + fmt(t.bb), hole: me.hole.slice(), board: t.board.slice(), net,
      won: winners.includes(me), folded: me.folded,
      hand: !me.folded && t.street === 'showdown' ? me.handName : '',
      lines: t.handLog.slice(0, 80)
    });
    if (this.history.length > HISTORY_MAX) this.history.length = HISTORY_MAX;
    this.saveHistory();
    this.save();
  },

  /* ---------- Statistik und Handverlauf ---------- */
  showStats() {
    const s = this.stats, se = this.session;
    const pct = (a, b) => b ? Math.round(a / b * 100) + ' %' : '–';
    const cls = n => n > 0 ? 'pos' : n < 0 ? 'neg' : '';
    const row = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    const read = AI.playerRead();
    const four = this.settings.fourColor;
    const mini = cards => '<span class="mini-cards">' + cards.map(c => Gfx.cardEl(c, true, four)).join('') + '</span>';
    const when = ts => {
      const d = new Date(ts);
      const today = new Date().toDateString() === d.toDateString();
      return (today ? 'Heute' : d.toLocaleDateString('de-DE')) + ' ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    };
    const hist = this.history.map((h, i) => `<details class="hist">
      <summary><span class="h-meta">${when(h.ts)} · ${escapeHtml(h.table)}${h.mode === 'sng' ? ' (Turnier)' : ''}</span>
        ${mini(h.hole)}${h.board.length ? mini(h.board) : '<span class="h-none">kein Flop</span>'}
        <span class="h-res ${cls(h.net)}">${signed(h.net)}</span></summary>
      <div class="h-detail"><p>${h.hand ? escapeHtml(h.hand) : h.folded ? 'Gepasst' : 'Ohne Showdown'} · Blinds ${h.blinds}${h.mode === 'sng' ? ' · Turnierchips' : ''}</p>
        <div class="log">${h.lines.map(([m, c]) => `<div class="${c}">${escapeHtml(m)}</div>`).join('')}</div></div>
    </details>`).join('');
    this.openModal(`<h2>Statistik &amp; Handverlauf</h2>
      <h3>Diese Sitzung</h3>
      <div class="kv-grid">
        ${row('Hände', fmt(se.hands))}${row('Gewonnen', fmt(se.won))}
        ${row('Cash-Bilanz', `<span class="${cls(se.cash)}">${signed(se.cash)}</span>`)}
        ${row('Sit &amp; Go-Bilanz', `<span class="${cls(se.sng)}">${signed(se.sng)}</span>`)}
        ${row('Gesamt', `<span class="${cls(se.cash + se.sng)}">${signed(se.cash + se.sng)}</span>`)}
      </div>
      <p class="small-note">Die Sitzung beginnt, wenn du das Spiel in diesem Tab öffnest, und übersteht Neuladen.</p>
      <h3>Insgesamt</h3>
      <div class="kv-grid">
        ${row('Gespielte Hände', fmt(s.hands))}${row('Gewonnene Hände', fmt(s.won) + ' (' + pct(s.won, s.hands) + ')')}
        ${row('Größter Pot', fmt(s.biggestPot))}${row('Beste Hand', s.bestHand ? Cards.describe(s.bestHand) : '–')}
        ${row('Cash-Bilanz', `<span class="${cls(s.cashNet)}">${signed(s.cashNet)}</span>`)}
        ${row('Sit &amp; Go gespielt', fmt(s.sngPlayed))}
        ${row('Turniersiege', fmt(s.sngWins))}${row('Im Geld', fmt(s.sngCashes))}
        ${row('Sit &amp; Go-Bilanz', `<span class="${cls(s.sngNet)}">${signed(s.sngNet)}</span>`)}
        ${row('Gratis-Chips geholt', fmt(s.freeClaims) + '×')}
      </div>
      <h3>So sehen dich die Bots</h3>
      <p class="small-note">${read.label}${read.n ? ` · ${fmt(read.n)} Hände beobachtet: ${pct(read.loose, 1)} freiwillig mitgespielt, ${pct(read.raiseRate, 1)} vor dem Flop erhöht${read.facing ? `; auf Einsätze nach dem Flop ${pct(read.foldRate, 1)} gepasst, ${pct(read.callRate, 1)} mitgegangen` : ''}` : ''}. Die Bots merken sich nur, was am Tisch zu sehen ist – nie deine verdeckten Karten – und vergessen es beim Neuladen.</p>
      <h3>Letzte Hände <small>(${this.history.length} von max. ${HISTORY_MAX} gespeichert)</small></h3>
      <div class="hist-list">${hist || '<p class="small-note">Noch keine Hände gespielt.</p>'}</div>
      <div class="row"><button class="btn btn-gold" data-close>Schließen</button></div>`, true);
  },

  /* ---------- Einstellungen und Hilfe ---------- */
  showSettings() {
    const s = this.settings;
    this.openModal(`<h2>Einstellungen</h2>
      <label class="field">Dein Name <input type="text" id="set-name" maxlength="16" value="${escapeHtml(this.name)}"></label>
      <label class="field">Spieltempo
        <select id="set-speed">
          <option value="gemuetlich">Gemütlich</option><option value="normal">Normal</option><option value="schnell">Schnell</option><option value="turbo">Turbo</option>
        </select></label>
      <label class="field">Soundeffekte <input type="checkbox" id="set-sound" ${s.sound ? 'checked' : ''}></label>
      <label class="field">Lautstärke <span class="vol"><input type="range" id="set-volume" min="0" max="100" step="5" value="${s.volume}"><output id="set-volume-out">${s.volume} %</output></span></label>
      <label class="field">Erinnerungston, wenn du am Zug bist <input type="checkbox" id="set-remind" ${s.remind ? 'checked' : ''}></label>
      <label class="field">Vierfarbiges Kartendeck <input type="checkbox" id="set-four" ${s.fourColor ? 'checked' : ''}></label>
      <label class="field">Handstärke anzeigen <input type="checkbox" id="set-strength" ${s.showStrength ? 'checked' : ''}></label>
      <label class="field">Spielertyp der Gegner anzeigen <input type="checkbox" id="set-styles" ${s.showStyles ? 'checked' : ''}></label>
      <div class="row" style="justify-content:space-between">
        <button class="btn btn-ghost btn-small" id="set-reset">Spielstand zurücksetzen</button>
        <button class="btn btn-gold" id="set-ok">Fertig</button>
      </div>`, true);
    $('set-speed').value = s.speed;
    $('set-volume').addEventListener('input', e => { $('set-volume-out').textContent = e.target.value + ' %'; Sound.setVolume(+e.target.value / 100); });
    $('set-volume').addEventListener('change', () => { Sound.setEnabled(true); Sound.play('chips'); Sound.setEnabled($('set-sound').checked); });
    $('set-ok').addEventListener('click', () => {
      const nm = $('set-name').value.trim();
      if (nm) {
        this.name = nm;
        const me = this.table && this.table.human();
        if (me) me.name = nm;
      }
      s.speed = $('set-speed').value;
      s.sound = $('set-sound').checked;
      s.volume = +$('set-volume').value;
      s.remind = $('set-remind').checked;
      s.fourColor = $('set-four').checked;
      s.showStrength = $('set-strength').checked;
      s.showStyles = $('set-styles').checked;
      Sound.setEnabled(s.sound);
      Sound.setVolume(s.volume / 100);
      this.save();
      this.closeModal();
      if (this.table) TableUI.render(this.table); else this.renderLobby();
    });
    $('set-reset').addEventListener('click', () => {
      if (this.table) { this.toast('Bitte zuerst den Tisch verlassen.'); return; }
      Sound.setVolume(s.volume / 100);
      this.confirmReset();
    });
  },

  confirmReset() {
    this.openModal(`<h2>Spielstand zurücksetzen?</h2>
      <p>Dein Konto (${fmt(this.bankroll)} Chips) wird auf ${fmt(START_BANKROLL)} gesetzt – auch wenn es gerade höher ist.
      Statistik, Sitzungsbilanz und gespeicherter Handverlauf werden gelöscht. Name und Einstellungen bleiben.</p>
      <p class="warn">Das lässt sich nicht rückgängig machen.</p>
      <div class="row"><button class="btn btn-ghost" data-close>Abbrechen</button><button class="btn btn-danger" id="reset-ok">Ja, zurücksetzen</button></div>`, true);
    $('reset-ok').addEventListener('click', () => {
      this.bankroll = START_BANKROLL;
      this.stats = Object.assign({}, EMPTY_STATS);
      this.session = { cash: 0, sng: 0, hands: 0, won: 0 };
      this.history = [];
      AI.resetModel();
      this.saveHistory();
      this.save();
      this.closeModal();
      this.renderLobby();
      this.toast('Spielstand zurückgesetzt: ' + fmt(START_BANKROLL) + ' Chips.');
    });
  },

  showHelp() {
    const ex = (codes) => '<span class="mini-cards">' + codes.map(c => Gfx.cardEl(c, true, this.settings.fourColor)).join('') + '</span>';
    const C = (r, s) => (r - 2) * 4 + s;
    const list = [
      ['Royal Flush', [C(14, 0), C(13, 0), C(12, 0), C(11, 0), C(10, 0)]],
      ['Straight Flush', [C(9, 1), C(8, 1), C(7, 1), C(6, 1), C(5, 1)]],
      ['Vierling', [C(12, 0), C(12, 1), C(12, 2), C(12, 3), C(4, 0)]],
      ['Full House', [C(13, 0), C(13, 1), C(13, 3), C(7, 2), C(7, 0)]],
      ['Flush', [C(14, 2), C(11, 2), C(8, 2), C(6, 2), C(3, 2)]],
      ['Straße', [C(10, 0), C(9, 2), C(8, 1), C(7, 3), C(6, 0)]],
      ['Drilling', [C(8, 0), C(8, 2), C(8, 3), C(13, 1), C(3, 0)]],
      ['Zwei Paare', [C(11, 0), C(11, 1), C(4, 2), C(4, 3), C(14, 0)]],
      ['Ein Paar', [C(10, 1), C(10, 3), C(14, 2), C(7, 0), C(3, 1)]],
      ['Höchste Karte', [C(14, 3), C(12, 1), C(9, 0), C(6, 2), C(2, 1)]]
    ];
    this.openModal(`<h2>So geht Texas Hold'em</h2>
      <p>Jeder bekommt zwei verdeckte Karten. In der Mitte kommen nacheinander drei (Flop), eine (Turn) und eine weitere Karte (River) offen dazu. Nach jedem Schritt wird gesetzt. Die beste Fünf-Karten-Hand aus deinen zwei und den fünf Gemeinschaftskarten gewinnt – oder du gewinnst, wenn alle anderen passen.</p>
      <p><b>Tasten:</b> F = Passen · C = Checken/Mitgehen · R = Setzen/Erhöhen · ↑/↓ = Einsatz ändern</p>
      <h3>Chips, Pause und Turniere</h3>
      <p><b>Gratis-Chips:</b> Reicht dein Konto nicht mehr für das Mindest-Buy-in des Tisches oder Turniers, das du spielen willst, und liegt es unter ${fmt(FREE_CHIPS_TO)}, füllen Gratis-Chips es auf ${fmt(FREE_CHIPS_TO)} auf – in der Lobby oder direkt im Pleite-Dialog am Tisch.</p>
      <p><b>Aussetzen:</b> Am Cash-Tisch bekommst du keine Karten und zahlst keine Blinds, dein Platz bleibt frei. Im Sit &amp; Go laufen deine Blinds weiter und deine Hände werden automatisch gepasst. <b>Pause</b> hält den ganzen Tisch an.</p>
      <p><b>Sit &amp; Go:</b> Feste Spielerzahl, Turnierchips statt Konto-Chips, steigende Blinds, kein Nachkaufen. Die besten Plätze teilen sich die Buy-ins.</p>
      <h3>Handrangfolge (von stark nach schwach)</h3>
      <ul class="ranking">${list.map(([n, c]) => `<li><span>${n}</span>${ex(c)}</li>`).join('')}</ul>
      <div class="row"><button class="btn btn-gold" data-close>Alles klar</button></div>`, true);
  },

  /* ---------- Dialog-Helfer ---------- */
  openModal(html, dismissable) {
    $('modal').innerHTML = html;
    $('modal-back').hidden = false;
    this.modalDismissable = dismissable;
    $('modal').querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => this.closeModal()));
  },

  closeModal() {
    $('modal-back').hidden = true;
    $('modal').innerHTML = '';
  },

  toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
