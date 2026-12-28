'use strict';
/* Lobby, Kontostand, Dialoge und Speicherung (localStorage). */

const STORE_KEY = 'cornysPokerclub.v1';
const START_BANKROLL = 10000;
const SPEEDS = { gemuetlich: 1.6, normal: 1, schnell: 0.6, turbo: 0.3 };

const App = {
  name: 'Corny',
  bankroll: START_BANKROLL,
  avatarSeed: 4242,
  stats: { hands: 0, won: 0, biggestPot: 0, bestHand: 0 },
  settings: { speed: 'normal', sound: true, fourColor: false, showStrength: true, showStyles: true },
  table: null,
  filter: 'alle',
  occupancy: {},

  init() {
    this.load();
    Sound.setEnabled(this.settings.sound);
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
    window.addEventListener('beforeunload', () => this.save());
    TableUI.init();
    this.shuffleOccupancy();
    setInterval(() => { if (!this.table) { this.shuffleOccupancy(); this.renderLobby(); } }, 9000);
    this.renderLobby();
    if (this.returnedChips) {
      this.toast(fmt(this.returnedChips) + ' Chips vom letzten Tisch wurden deinem Konto gutgeschrieben.');
      this.returnedChips = 0;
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
      }
    } catch (e) { /* defekter Spielstand wird ignoriert */ }
    this.save();
  },

  save() {
    const h = this.table && this.table.human();
    const data = {
      name: this.name, bankroll: this.bankroll, avatarSeed: this.avatarSeed, stats: this.stats, settings: this.settings,
      atTable: h ? h.stack + (this.table.pendingTopUp || 0) : 0
    };
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) { /* Speichern nicht möglich */ }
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
    $('stats').innerHTML = [
      ['Gespielte Hände', fmt(s.hands)],
      ['Gewonnene Hände', fmt(s.won)],
      ['Größter Pot', fmt(s.biggestPot)],
      ['Beste Hand', s.bestHand ? Cards.describe(s.bestHand) : '–']
    ].map(([k, v]) => `<div class="stat"><small>${k}</small><b>${v}</b></div>`).join('');
    $('btn-free').hidden = this.bankroll >= TABLES[0].min;

    const rows = TABLES.filter(t => this.filter === 'alle' || t.level === this.filter).map(cfg => {
      const occ = this.occupancy[cfg.id];
      const affordable = this.bankroll >= cfg.min;
      const levelName = { niedrig: 'Niedrig', mittel: 'Mittel', hoch: 'Hoch' }[cfg.level];
      return `<div class="tl-row" role="row">
        <span>${Gfx.miniTable(cfg.seats, occ.players, cfg.theme)}</span>
        <span class="tl-name"><b>${cfg.name}<span class="tl-level lv-${cfg.level}">${levelName}</span></b><small>${cfg.tag}</small></span>
        <span>NL Hold'em</span>
        <span class="num">${fmt(cfg.sb)}/${fmt(cfg.bb)}</span>
        <span class="num">${fmt(cfg.min)} – ${fmt(cfg.max)}</span>
        <span class="num">${occ.players}/${cfg.seats}</span>
        <span class="num">${fmt(occ.avgPot)}</span>
        <span class="join"><button class="btn btn-small ${affordable ? 'btn-gold' : 'btn-ghost'}" data-join="${cfg.id}" ${affordable ? '' : 'disabled'}>Platz nehmen</button>
          ${affordable ? '' : `<span class="locked-hint">ab ${fmt(cfg.min)} Chips</span>`}</span>
      </div>`;
    }).join('');
    $('table-rows').innerHTML = rows;
    document.querySelectorAll('[data-join]').forEach(b => b.addEventListener('click', () => this.showBuyIn(TABLES.find(t => t.id === b.dataset.join))));
  },

  quickStart() {
    const ok = TABLES.filter(t => this.bankroll >= t.min * 2.5);
    const cfg = ok.length ? ok[ok.length - 1] : TABLES.find(t => this.bankroll >= t.min);
    if (!cfg) { this.freeChips(); return; }
    const buy = Math.min(cfg.max, Math.max(cfg.min, Math.round(cfg.bb * 100)), this.bankroll);
    this.joinTable(cfg, buy);
  },

  freeChips() {
    if (this.bankroll >= TABLES[0].min) { this.toast('Du hast noch genug Chips.'); return; }
    this.bankroll += 5000;
    this.save();
    this.renderLobby();
    this.toast('5.000 Gratis-Chips gutgeschrieben. Viel Glück!');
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
    this.table = t;
    $('lobby').hidden = true;
    $('table-view').hidden = false;
    TableUI.attach(t);
    t.sitHuman(this.name, buyIn, this.avatarSeed);
    TableUI.render(t);
    this.save();
    t.run();
  },

  confirmLeave() {
    const t = this.table;
    if (!t) return;
    const me = t.human();
    if (me && t.handRunning && me.inHand && !me.folded) {
      this.openModal(`<h2>Tisch verlassen?</h2><p>Du bist noch in einer laufenden Hand. Wenn du jetzt gehst, wird deine Hand gepasst und deine Einsätze dieser Hand bleiben im Pot.</p>
        <div class="row"><button class="btn btn-ghost" data-close>Weiterspielen</button><button class="btn btn-danger" id="leave-ok">Hand passen &amp; gehen</button></div>`, true);
      $('leave-ok').addEventListener('click', () => { this.closeModal(); this.leaveTable(); });
    } else this.leaveTable();
  },

  leaveTable() {
    const t = this.table;
    if (!t) return;
    const me = t.human();
    const back = (me ? me.stack : 0) + (t.pendingTopUp || 0);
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
    this.toast('Du stehst vom Tisch auf und nimmst ' + fmt(back) + ' Chips mit.');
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
    this.openModal(`<h2>Aufstocken</h2><p>Am Tisch: ${fmt(me.stack)} · Maximum: ${fmt(t.cfg.max)}<br>Die Chips kommen ${t.handRunning ? 'vor der nächsten Hand' : 'sofort'} dazu.</p>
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
    const max = Math.min(cfg.max, this.bankroll);
    if (max < cfg.min) {
      this.openModal(`<h2>Pleite!</h2><p>Deine Chips am Tisch sind weg und dein Konto (${fmt(this.bankroll)}) reicht nicht für ein neues Buy-in an diesem Tisch.</p>
        <div class="row"><button class="btn btn-gold" id="rb-leave">Zur Lobby</button></div>`, false);
      $('rb-leave').addEventListener('click', () => { this.closeModal(); cb('leave'); this.leaveTable(); });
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
    if (me && winners.includes(me)) {
      this.stat('won', 1);
      if (me.winAmount > this.stats.biggestPot) this.stats.biggestPot = me.winAmount;
    }
    if (me && me.score && t.street === 'showdown' && !me.folded && me.score > (this.stats.bestHand || 0)) this.stats.bestHand = me.score;
    this.save();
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
      <label class="field">Vierfarbiges Kartendeck <input type="checkbox" id="set-four" ${s.fourColor ? 'checked' : ''}></label>
      <label class="field">Handstärke anzeigen <input type="checkbox" id="set-strength" ${s.showStrength ? 'checked' : ''}></label>
      <label class="field">Spielertyp der Gegner anzeigen <input type="checkbox" id="set-styles" ${s.showStyles ? 'checked' : ''}></label>
      <div class="row" style="justify-content:space-between">
        <button class="btn btn-ghost btn-small" id="set-reset">Spielstand zurücksetzen</button>
        <button class="btn btn-gold" id="set-ok">Fertig</button>
      </div>`, true);
    $('set-speed').value = s.speed;
    $('set-ok').addEventListener('click', () => {
      const nm = $('set-name').value.trim();
      if (nm) {
        this.name = nm;
        const me = this.table && this.table.human();
        if (me) me.name = nm;
      }
      s.speed = $('set-speed').value;
      s.sound = $('set-sound').checked;
      s.fourColor = $('set-four').checked;
      s.showStrength = $('set-strength').checked;
      s.showStyles = $('set-styles').checked;
      Sound.setEnabled(s.sound);
      this.save();
      this.closeModal();
      if (this.table) TableUI.render(this.table); else this.renderLobby();
    });
    $('set-reset').addEventListener('click', () => {
      if (this.table) { this.toast('Bitte zuerst den Tisch verlassen.'); return; }
      this.bankroll = START_BANKROLL;
      this.stats = { hands: 0, won: 0, biggestPot: 0, bestHand: 0 };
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
