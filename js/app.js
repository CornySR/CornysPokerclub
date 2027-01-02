'use strict';
/* Lobby, Kontostand, Dialoge und Speicherung (localStorage). */

const STORE_KEY = 'cornysPokerclub.v1';
const HISTORY_KEY = 'cornysPokerclub.history.v1';
const SESSION_KEY = 'cornysPokerclub.session.v1';
const SESSION_GOAL_KEY = 'cornysPokerclub.sessionGoal.v1';
const SAVE_FILE_APP = 'cornys-pokerclub';
const FACE_SEEDS = [4242, 1180, 2468, 3579, 4812, 5601, 6724, 7835, 8946, 9057];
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
  sessionGoal: { plus: 0, minus: 0, saidPlus: false, saidMinus: false },
  facePick: 4242,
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
    $('btn-campaign').addEventListener('click', () => this.openCampaign());
    $('btn-campaign-back').addEventListener('click', () => this.closeCampaign());
    $('btn-campaign-free').addEventListener('click', () => this.campaignFreeChips());
    $('btn-campaign-reset').addEventListener('click', () => this.confirmCampaignReset());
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
    window.addEventListener('beforeunload', () => {
      if (this.importing) return;
      this.abandonHand();
      this.save();
      Campaign.save();
    });
    TableUI.init();
    $('btn-goal').addEventListener('click', () => this.showSessionGoal());
    $('save-file').addEventListener('change', e => { this.importSaveFile(e.target.files && e.target.files[0]); });
    this.shuffleOccupancy();
    setInterval(() => { if (!this.table) { this.shuffleOccupancy(); this.renderLobby(); } }, 9000);
    Campaign.load();
    this.renderLobby();
    if (Campaign.returnedChips || Campaign.abandoned || Campaign.settledTalk) this.openCampaign();
    if (Campaign.returnedChips) {
      this.toast(fmt(Campaign.returnedChips) + ' Chips vom letzten Kampagnentisch wurden dem Story-Konto gutgeschrieben.');
      Campaign.returnedChips = 0;
    } else if (Campaign.abandoned) {
      this.toast('Dein Kampagnen-Turnier „' + Campaign.abandoned + '“ wurde beim Verlassen der Seite abgebrochen und zählt als aufgegeben.');
      Campaign.abandoned = null;
    }
    if (Campaign.settledTalk) {
      const talk = Campaign.settledTalk;
      Campaign.settledTalk = null;
      this.showCampaignTalk('Mara Quell', talk);
    }
    if (this.returnedChips) {
      this.toast(fmt(this.returnedChips) + ' Chips vom letzten Tisch wurden deinem Konto gutgeschrieben.');
      this.returnedChips = 0;
    } else if (this.abandonedSng) {
      this.toast('Dein Sit & Go „' + this.abandonedSng + '“ wurde beim Verlassen der Seite abgebrochen und zählt als aufgegeben.');
      this.abandonedSng = null;
    }
  },

  /* ---------- Speicherung ---------- */
  usingStory() {
    return !!(Campaign.view || (this.table && this.table.cfg.campaign));
  },

  purse() { return this.usingStory() ? Campaign.data.bankroll : this.bankroll; },

  setPurse(n) {
    if (this.usingStory()) Campaign.data.bankroll = n;
    else this.bankroll = n;
  },

  addPurse(n) { this.setPurse(this.purse() + n); },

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
    try {
      const g = JSON.parse(sessionStorage.getItem(SESSION_GOAL_KEY) || 'null');
      if (g && typeof g === 'object') {
        this.sessionGoal.plus = Math.max(0, g.plus | 0);
        this.sessionGoal.minus = Math.max(0, g.minus | 0);
        this.sessionGoal.saidPlus = !!g.saidPlus;
        this.sessionGoal.saidMinus = !!g.saidMinus;
      }
    } catch (e) { /* kein Sitzungsziel */ }
    this.facePick = this.avatarSeed;
    this.save();
  },

  save() {
    const t = this.table;
    const h = t && t.human();
    const cash = t && !t.cfg.tournament && !t.cfg.campaign;
    const data = {
      name: this.name, bankroll: this.bankroll, avatarSeed: this.avatarSeed, stats: this.stats, settings: this.settings,
      atTable: cash && h ? h.stack + (t.pendingTopUp || 0) : 0,
      inTournament: t && t.cfg.tournament && !t.cfg.campaign && h && !h.out ? t.cfg.name : null
    };
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) { /* Speichern nicht möglich */ }
    this.saveSession();
    Campaign.save();
  },

  saveSession() {
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(this.session)); } catch (e) { /* Sitzung nicht speicherbar */ }
    try { sessionStorage.setItem(SESSION_GOAL_KEY, JSON.stringify(this.sessionGoal)); } catch (e) { /* Ziel nicht speicherbar */ }
  },

  saveHistory() {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(this.history)); } catch (e) { /* Speichern nicht möglich */ }
  },

  /* Wer eine laufende Cash-Hand verlässt (Tisch verlassen, Seite schließen), verliert seine Einsätze dieser Hand. */
  abandonHand() {
    const t = this.table;
    const me = t && t.human();
    if (!t || t.cfg.tournament || t.cfg.campaign || !me || !t.handRunning || !me.inHand || me.abandonCounted) return;
    const net = me.stack - me.handStart;
    me.abandonCounted = true;
    if (net !== 0) { this.session.cash += net; this.stat('cashNet', net); }
  },

  speedFactor() { return SPEEDS[this.settings.speed] || 1; },

  stat(key, delta) { this.stats[key] = (this.stats[key] || 0) + delta; },

  updateBankroll() {
    const story = this.usingStory();
    $('bankroll').textContent = fmt(this.purse());
    const box = document.querySelector('.bankroll');
    box.classList.toggle('story', story);
    box.title = story ? 'Story-Konto der Kampagne (Spielgeld)' : 'Deine Chips auf dem Konto (Spielgeld)';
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
    if (Campaign.view) this.renderCampaign();
  },

  openCampaign() {
    if (this.table) return;
    Campaign.view = true;
    if (!Campaign.data.started) {
      Campaign.data.started = true;
      Campaign.save();
    }
    $('lobby').hidden = true;
    $('campaign').hidden = false;
    this.renderCampaign();
    this.updateBankroll();
    if (!Campaign.data.seen.intro) {
      Campaign.markSeen('intro');
      this.showCampaignTalk(
        'Mara Quell',
        'Die Clubkarte liegt hinter der Theke. Lenz Ward hält sie. Ich gebe sie dir nicht. Geh durch die Räume, einen nach dem anderen, und schaff den Auftrag. Dein Story-Konto startet mit ' + fmt(CAMPAIGN_START) + ' Chips und bleibt vom freien Spiel getrennt.'
      );
    }
  },

  closeCampaign() {
    Campaign.view = false;
    $('campaign').hidden = true;
    $('lobby').hidden = false;
    this.renderLobby();
    this.updateBankroll();
  },

  renderCampaign() {
    const lead = Campaign.data.card
      ? 'Dein Name steht auf der Clubkarte. Die Stationen bleiben offen, und das freie Spiel läuft daneben weiter.'
      : 'Mara Quell schickt dich Station für Station durch den Club. Ziel ist die Clubkarte, nicht das freie Konto.';
    $('campaign-lead').textContent = lead;
    $('campaign-invite').innerHTML = Gfx.inviteCard();
    $('campaign-host').innerHTML = Gfx.avatar(CAMPAIGN_CAST.mara.seed, { style: CAMPAIGN_CAST.mara.style }) + '<small>Mara Quell</small>';
    const open = Campaign.current();
    $('campaign-stats').innerHTML = [
      ['Story-Konto', fmt(Campaign.data.bankroll)],
      ['Offene Station', Campaign.data.card ? 'Clubkarte' : open.n + ' · ' + open.title],
      ['Geschafft', fmt(Campaign.data.done.length) + ' / 6']
    ].map(([k, v]) => `<div class="stat"><small>${k}</small><b>${v}</b></div>`).join('');
    const freeOk = Campaign.canClaimFree();
    $('btn-campaign-free').hidden = !freeOk;
    $('btn-campaign-free').textContent = 'Gratis-Chips holen (+' + fmt(FREE_CHIPS_TO - Campaign.data.bankroll) + ')';

    $('campaign-rows').innerHTML = CAMPAIGN_STATIONS.map(st => {
      const done = Campaign.isDone(st.id);
      const openSt = Campaign.isOpen(st);
      const locked = !openSt;
      const cost = Campaign.entryCost(st);
      const affordable = Campaign.data.bankroll >= cost;
      const state = done ? 'Geschafft' : openSt ? 'Offen' : 'Gesperrt';
      let lockText = locked ? 'Zuerst Station ' + (st.n - 1) + ' schaffen: ' + CAMPAIGN_STATIONS[st.n - 2].title + '.' : st.goal;
      if (!locked && st.id === 'hirsch' && Campaign.data.bankroll < 20000) {
        lockText += ' Noch ' + fmt(20000 - Campaign.data.bankroll) + ' Chips bis 20.000 auf dem Story-Konto.';
      }
      if (!locked && st.id === 'einladung') {
        lockText += ' Tilda Kruse sitzt nicht mit, sie bleibt in der Anfängerbucht.';
      }
      let action = '';
      if (!locked) {
        const label = st.kind === 'cash' ? 'Platz nehmen' : 'Anmelden · ' + fmt(cost);
        action = `<button class="btn btn-small ${affordable ? 'btn-gold' : 'btn-ghost'}" data-campaign="${st.id}" ${affordable ? '' : 'disabled'}>${label}</button>` +
          (affordable ? '' : `<span class="locked-hint">Story-Konto ab ${fmt(cost)} Chips</span>`);
      }
      return `<article class="campaign-row ${done ? 'done' : openSt ? 'open' : 'locked'}">
        <span>${Gfx.stationMark(st.theme)}</span>
        <div>
          <div class="campaign-state">${state}</div>
          <h3>${st.n}. ${st.title}</h3>
          <p>${st.room} · ${lockText}</p>
          <p>${st.learn}</p>
        </div>
        <div class="join">${action}</div>
      </article>`;
    }).join('');
    document.querySelectorAll('[data-campaign]').forEach(b => b.addEventListener('click', () => this.startCampaignStation(b.dataset.campaign)));
    this.updateBankroll();
  },

  showCampaignTalk(who, text, then) {
    this.openModal(`<h2>${escapeHtml(who)}</h2><p>${text}</p>
      <div class="row"><button class="btn btn-gold" data-close>Weiter</button></div>`, true);
    if (then) $('modal').querySelector('[data-close]').addEventListener('click', then);
  },

  campaignFreeChips() {
    const add = Campaign.claimFree();
    if (!add) { this.toast('Gratis-Chips gibt es erst, wenn das Story-Konto nicht mehr für eine offene Station reicht und unter ' + fmt(FREE_CHIPS_TO) + ' liegt.'); return; }
    this.renderCampaign();
    this.toast(fmt(add) + ' Gratis-Chips: Das Story-Konto steht wieder bei ' + fmt(FREE_CHIPS_TO) + '.');
  },

  confirmCampaignReset() {
    if (this.table) { this.toast('Bitte zuerst den Tisch verlassen.'); return; }
    this.openModal(`<h2>Kampagne neu beginnen?</h2>
      <p>Story-Konto, Stationen und Kampagnendialoge werden zurückgesetzt. Das Story-Konto startet wieder mit ${fmt(CAMPAIGN_START)} Chips.</p>
      <p>Dein freies Konto, deine freie Statistik und der freie Handverlauf bleiben.</p>
      <p class="warn">Das lässt sich nicht rückgängig machen.</p>
      <div class="row"><button class="btn btn-ghost" data-close>Abbrechen</button><button class="btn btn-danger" id="campaign-reset-ok">Ja, neu beginnen</button></div>`, true);
    $('campaign-reset-ok').addEventListener('click', () => {
      Campaign.reset();
      this.closeModal();
      this.openCampaign();
      this.toast('Kampagne neu begonnen: ' + fmt(CAMPAIGN_START) + ' Chips auf dem Story-Konto.');
    });
  },

  startCampaignStation(id) {
    const st = Campaign.station(id);
    if (!st || !Campaign.isOpen(st)) return;
    if (!Campaign.data.seen['open-' + st.id]) {
      Campaign.markSeen('open-' + st.id);
      this.showCampaignTalk('Mara Quell', st.open, () => this.enterCampaignStation(st));
      return;
    }
    this.enterCampaignStation(st);
  },

  enterCampaignStation(st) {
    if (st.kind === 'cash') {
      const base = TABLES.find(t => t.id === st.tableId);
      const cfg = Object.assign({}, base, { campaign: true, campaignStation: st.id, campaignCast: Campaign.castOf(st) });
      this.showBuyIn(cfg);
    } else {
      const base = st.tournamentId === 'kampagne-einladung' ? CAMPAIGN_INVITE : TOURNAMENTS.find(t => t.id === st.tournamentId);
      const cfg = Object.assign({}, base, { campaign: true, campaignStation: st.id, campaignCast: Campaign.castOf(st) });
      this.showSngJoin(cfg);
    }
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
    this.addPurse(amount);
    if (this.table && this.table.cfg.campaign && Campaign.sitting) Campaign.sitting.invested -= amount;
    this.save();
    this.updateBankroll();
  },

  /* ---------- Tisch betreten und verlassen ---------- */
  showBuyIn(cfg) {
    const purse = this.purse();
    const max = Math.min(cfg.max, purse);
    if (max < cfg.min) { this.toast('Dafür reichen deine Chips nicht.'); return; }
    const def = Math.min(max, Math.max(cfg.min, cfg.bb * 100));
    this.openModal(`
      <h2>${cfg.name}</h2>
      <p>No-Limit Hold'em · Blinds ${fmt(cfg.sb)}/${fmt(cfg.bb)} · ${cfg.seats === 2 ? 'Heads-up' : cfg.seats + ' Plätze'}<br>Wie viele Chips möchtest du mitnehmen?</p>
      <div class="big-amount" id="buy-amt">${fmt(def)}</div>
      <input type="range" id="buy-range" min="${cfg.min}" max="${max}" step="${cfg.sb}" value="${def}">
      <div class="range-labels"><span>${fmt(cfg.min)}</span><span>${cfg.campaign ? 'Story-Konto' : 'Konto'}: ${fmt(purse)}</span><span>${fmt(max)}</span></div>
      <div class="row"><button class="btn btn-ghost" data-close>Abbrechen</button><button class="btn btn-gold" id="buy-ok">Hinsetzen</button></div>`, true);
    const r = $('buy-range');
    r.addEventListener('input', () => { $('buy-amt').textContent = fmt(+r.value); });
    $('buy-ok').addEventListener('click', () => { this.closeModal(); this.joinTable(cfg, +r.value); });
  },

  joinTable(cfg, buyIn) {
    buyIn = Math.min(buyIn, this.purse());
    this.addPurse(-buyIn);
    if (cfg.campaign) Campaign.sitting = { id: cfg.campaignStation, invested: buyIn };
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
    const purse = this.purse();
    const affordable = purse >= cfg.buyIn;
    const free = !affordable && (cfg.campaign ? Campaign.canClaimFree() && Campaign.data.bankroll < cfg.buyIn : this.canClaimFree(cfg.buyIn));
    this.openModal(`<h2>${cfg.name}</h2>
      <p>Sit &amp; Go mit ${cfg.seats} Spielern – du und ${cfg.seats - 1} Gegner. Jeder startet mit <b>${fmt(cfg.startStack)} Turnierchips</b>.
      Die Blinds beginnen bei ${sb}/${bb} und steigen alle ${cfg.handsPerLevel} Hände. Nachkaufen gibt es nicht: Wer keine Chips mehr hat, scheidet aus, bis nur noch einer übrig ist.</p>
      <p>Buy-in: <b>${fmt(cfg.buyIn)}</b> Chips vom ${cfg.campaign ? 'Story-Konto' : 'Konto'} · Preise: ${places}</p>
      <p class="small-note">Aussetzen im Turnier: Deine Blinds laufen weiter und deine Hände werden automatisch gepasst. Wer das Turnier verlässt, scheidet aus.</p>
      ${affordable ? '' : `<p class="warn">${cfg.campaign ? 'Dein Story-Konto' : 'Dein Konto'} (${fmt(purse)}) reicht nicht für das Buy-in.${free ? ' Du kannst dir Gratis-Chips holen.' : ''}</p>`}
      <div class="row"><button class="btn btn-ghost" data-close>Abbrechen</button>
        ${free ? '<button class="btn btn-ghost" id="sng-free">Gratis-Chips holen</button>' : ''}
        <button class="btn btn-gold" id="sng-ok" ${affordable ? '' : 'disabled'}>Anmelden (${fmt(cfg.buyIn)})</button></div>`, true);
    if (free) $('sng-free').addEventListener('click', () => {
      if (cfg.campaign) Campaign.claimFree(); else this.claimFree();
      this.showSngJoin(cfg);
    });
    $('sng-ok').addEventListener('click', () => { this.closeModal(); this.joinTournament(cfg); });
  },

  joinTournament(cfg) {
    if (this.purse() < cfg.buyIn) return;
    this.addPurse(-cfg.buyIn);
    if (!cfg.campaign) {
      this.stat('sngPlayed', 1);
      this.stat('sngNet', -cfg.buyIn);
      this.session.sng -= cfg.buyIn;
    }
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
    $('campaign').hidden = true;
    $('table-view').hidden = false;
    TableUI.attach(t);
    const leave = $('btn-leave');
    leave.title = t.cfg.campaign ? 'Zurück zur Kampagne' : 'Zurück zur Lobby';
    leave.innerHTML = '←<span class="lbl-long"> ' + (t.cfg.campaign ? 'Kampagne' : 'Lobby') + '</span>';
  },

  showTournamentEnd(t, cb) {
    const me = t.human();
    const place = t.humanPlace;
    const prize = t.prizeFor(place);
    if (!t.prizePaid) {
      t.prizePaid = true;
      if (prize > 0) {
        this.addPurse(prize);
        if (!t.cfg.campaign) {
          this.stat('sngNet', prize);
          this.session.sng += prize;
          this.stat('sngCashes', 1);
        }
      }
      if (place === 1 && !t.cfg.campaign) this.stat('sngWins', 1);
      this.save();
      this.updateBankroll();
      if (!t.cfg.campaign) this.checkSessionGoal();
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
    const again = this.purse() >= t.cfg.buyIn;
    this.openModal(`<h2>${title}</h2><p>${text}</p>
      ${standings ? `<ol class="standings">${standings}</ol>` : ''}
      <div class="row">
        ${!t.finished ? '<button class="btn btn-ghost" id="te-watch">Zuschauen bis zum Sieger</button>' : ''}
        ${t.finished && again ? '<button class="btn btn-ghost" id="te-again">Nochmal spielen</button>' : ''}
        <button class="btn btn-gold" id="te-leave">${t.cfg.campaign ? 'Zur Kampagne' : 'Zur Lobby'}</button></div>`, false);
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
    const campaign = !!t.cfg.campaign;
    const stationId = t.cfg.campaignStation;
    const place = t.humanPlace || 0;
    const sitting = Campaign.sitting;
    t.destroy();
    this.table = null;
    TableUI.table = null;
    TableUI.showControls(false);
    if (campaign) Campaign.data.bankroll += back;
    else this.bankroll += back;
    let talk = null;
    if (campaign) {
      const st = Campaign.station(stationId);
      if (st && !t.cfg.tournament && sitting) {
        const net = back - sitting.invested;
        if (!Campaign.isDone(st.id) && Campaign.cashGoalMet(st, net, Campaign.data.bankroll)) {
          Campaign.complete(st);
          talk = st.done;
        } else if (!Campaign.isDone(st.id) && !quiet) {
          talk = st.miss + ' Diese Sitzung: ' + signed(net) + ' Chips.';
        }
      }
      if (st && t.cfg.tournament && place) {
        if (!Campaign.isDone(st.id) && Campaign.sngGoalMet(st, place)) {
          Campaign.complete(st);
          talk = st.done;
        } else if (!Campaign.isDone(st.id) && !quiet) {
          talk = st.miss;
        }
      }
      Campaign.sitting = null;
    }
    this.save();
    this.closeModal();
    $('table-view').hidden = true;
    if (campaign) {
      Campaign.view = true;
      $('lobby').hidden = true;
      $('campaign').hidden = false;
      this.renderCampaign();
    } else {
      $('lobby').hidden = false;
      this.shuffleOccupancy();
      this.renderLobby();
    }
    if (quiet) return;
    if (talk) this.showCampaignTalk('Mara Quell', talk);
    else if (t.cfg.tournament) this.toast(me && me.out ? 'Zurück in der Lobby.' : 'Du hast das Turnier aufgegeben.');
    else this.toast('Du stehst vom Tisch auf und nimmst ' + fmt(back) + ' Chips mit.');
  },

  showTopUp() {
    const t = this.table;
    const me = t && t.human();
    if (!me) return;
    const room = t.cfg.max - me.stack - t.pendingTopUp;
    const max = Math.min(room, this.purse());
    if (max < t.sb) {
      this.toast(room < t.sb ? 'Du hast bereits das maximale Buy-in am Tisch.' : 'Auf deinem Konto sind keine Chips mehr.');
      return;
    }
    const def = max;
    this.openModal(`<h2>Aufstocken</h2><p>Am Tisch: ${fmt(me.stack)}${t.pendingTopUp ? ' (+' + fmt(t.pendingTopUp) + ' vorgemerkt)' : ''} · Maximum: ${fmt(t.cfg.max)}<br>Die Chips werden sofort von deinem Konto abgebucht und kommen vor der nächsten Hand auf deinen Stapel – höchstens bis zum Tisch-Maximum, der Rest geht zurück aufs Konto.</p>
      <div class="big-amount" id="top-amt">${fmt(def)}</div>
      <input type="range" id="top-range" min="${Math.min(t.sb, max)}" max="${max}" step="${t.sb}" value="${def}">
      <div class="range-labels"><span>${fmt(t.sb)}</span><span>${t.cfg.campaign ? 'Story-Konto' : 'Konto'}: ${fmt(this.purse())}</span><span>${fmt(max)}</span></div>
      <div class="row"><button class="btn btn-ghost" data-close>Abbrechen</button><button class="btn btn-gold" id="top-ok">Aufstocken</button></div>`, true);
    const r = $('top-range');
    r.addEventListener('input', () => { $('top-amt').textContent = fmt(+r.value); });
    $('top-ok').addEventListener('click', () => {
      const amt = Math.min(+r.value, this.purse());
      this.addPurse(-amt);
      if (t.cfg.campaign && Campaign.sitting) Campaign.sitting.invested += amt;
      t.pendingTopUp += amt;
      this.closeModal();
      this.save();
      this.updateBankroll();
      this.toast(fmt(amt) + ' Chips kommen vor der nächsten Hand dazu.');
    });
  },

  showRebuy(t, cb) {
    const cfg = t.cfg;
    const purse = this.purse();
    const max = Math.min(cfg.max - t.human().stack - t.pendingTopUp, purse);
    if (max < cfg.min) {
      const free = cfg.campaign ? (Campaign.data.bankroll < cfg.min && Campaign.data.bankroll < FREE_CHIPS_TO) : this.canClaimFree(cfg.min);
      const enough = FREE_CHIPS_TO >= cfg.min;
      const konto = cfg.campaign ? 'Story-Konto' : 'Konto';
      let note;
      if (free && enough) note = `Hol dir Gratis-Chips: Dein ${konto} wird auf ${fmt(FREE_CHIPS_TO)} aufgefüllt (+${fmt(FREE_CHIPS_TO - purse)}), danach kannst du hier nachkaufen.`;
      else if (free) note = `Gratis-Chips füllen dein ${konto} auf ${fmt(FREE_CHIPS_TO)} auf (+${fmt(FREE_CHIPS_TO - purse)}). Für diesen Tisch (ab ${fmt(cfg.min)}) reicht das nicht, aber an kleineren Tischen kannst du weiterspielen.`;
      else note = `Gratis-Chips gibt es nur, solange dein ${konto} unter ${fmt(FREE_CHIPS_TO)} liegt. An kleineren Tischen kannst du weiterspielen.`;
      this.openModal(`<h2>Pleite!</h2><p>Deine Chips am Tisch sind weg und dein ${konto} (${fmt(purse)}) reicht nicht für ein neues Buy-in an diesem Tisch (ab ${fmt(cfg.min)}).</p>
        <p>${note}</p>
        <div class="row"><button class="btn ${free ? 'btn-ghost' : 'btn-gold'}" id="rb-leave">Zur Lobby</button>
        ${free ? `<button class="btn btn-gold" id="rb-free">${enough ? 'Gratis-Chips holen' : 'Gratis-Chips holen &amp; zur Lobby'}</button>` : ''}</div>`, false);
      $('rb-leave').addEventListener('click', () => { this.closeModal(); cb('leave'); this.leaveTable(); });
      if (free) $('rb-free').addEventListener('click', () => {
        if (cfg.campaign) Campaign.claimFree(); else this.claimFree();
        if (enough) this.showRebuy(t, cb);
        else { this.closeModal(); cb('leave'); this.leaveTable(true); }
      });
      return;
    }
    const def = Math.min(max, Math.max(cfg.min, cfg.bb * 100));
    this.openModal(`<h2>Das war's – vorerst!</h2><p>Deine Chips an diesem Tisch sind aufgebraucht. Möchtest du nachkaufen?</p>
      <div class="big-amount" id="rb-amt">${fmt(def)}</div>
      <input type="range" id="rb-range" min="${cfg.min}" max="${max}" step="${cfg.sb}" value="${def}">
      <div class="range-labels"><span>${fmt(cfg.min)}</span><span>${cfg.campaign ? 'Story-Konto' : 'Konto'}: ${fmt(purse)}</span><span>${fmt(max)}</span></div>
      <div class="row"><button class="btn btn-ghost" id="rb-leave">Zur Lobby</button><button class="btn btn-gold" id="rb-ok">Nachkaufen</button></div>`, false);
    const r = $('rb-range');
    r.addEventListener('input', () => { $('rb-amt').textContent = fmt(+r.value); });
    $('rb-leave').addEventListener('click', () => { this.closeModal(); cb('leave'); this.leaveTable(); });
    $('rb-ok').addEventListener('click', () => {
      const amt = Math.min(+r.value, this.purse());
      this.addPurse(-amt);
      if (cfg.campaign && Campaign.sitting) Campaign.sitting.invested += amt;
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
    if (t.cfg.campaign) {
      const cash = !t.cfg.tournament;
      const net = me.stack - me.handStart;
      Campaign.noteHand({
        ts: Date.now(), table: t.cfg.name, mode: cash ? 'cash' : 'sng', no: t.handNo,
        blinds: fmt(t.sb) + '/' + fmt(t.bb), hole: me.hole.slice(), board: t.board.slice(), net,
        won: winners.includes(me), folded: me.folded,
        hand: !me.folded && t.street === 'showdown' ? me.handName : '',
        lines: t.handLog.slice(0, 80)
      });
      Campaign.save();
      return;
    }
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
    this.checkSessionGoal();
  },

  sessionNet() { return this.session.cash + this.session.sng; },

  sessionGoalText() {
    const g = this.sessionGoal;
    const net = this.sessionNet();
    if (!g.plus && !g.minus) return '';
    const bits = [];
    if (g.plus) bits.push(net >= g.plus ? 'Plusziel erreicht' : 'noch ' + fmt(g.plus - net) + ' bis +' + fmt(g.plus));
    if (g.minus) bits.push(net <= -g.minus ? 'Verlustgrenze erreicht' : 'noch ' + fmt(net + g.minus) + ' bis −' + fmt(g.minus));
    return bits.join(' · ');
  },

  sessionGoalShort() {
    const g = this.sessionGoal;
    if (!g.plus && !g.minus) return '';
    const bits = [];
    if (g.plus) bits.push('+' + fmt(g.plus));
    if (g.minus) bits.push('−' + fmt(g.minus));
    return 'Ziel ' + bits.join(' / ');
  },

  checkSessionGoal() {
    if (this.table && this.table.cfg.campaign) return;
    const net = this.sessionNet();
    const g = this.sessionGoal;
    if (g.plus > 0 && net >= g.plus && !g.saidPlus) {
      g.saidPlus = true;
      this.toast('Sitzungsziel erreicht: ' + signed(net) + ' Chips. Du kannst aufstehen.');
    }
    if (g.minus > 0 && net <= -g.minus && !g.saidMinus) {
      g.saidMinus = true;
      this.toast('Verlustgrenze erreicht: ' + signed(net) + ' Chips. Du kannst aufstehen.');
    }
    this.saveSession();
  },

  showSessionGoal() {
    const t = this.table;
    if (!t || t.cfg.campaign) return;
    const g = this.sessionGoal;
    this.openModal(`<h2>Sitzungsziel</h2>
      <p>Freiwillig, nur für das freie Spiel. Die Sitzung zählt Cash und Sit &amp; Go seit dem Öffnen dieses Tabs. Bei Erreichen gibt es einen Hinweis, aufstehen musst du selbst.</p>
      <p>Aktuelle Sitzung: <b class="${this.sessionNet() > 0 ? 'pos' : this.sessionNet() < 0 ? 'neg' : ''}">${signed(this.sessionNet())}</b></p>
      <label class="field">Aufstehen bei plus <input type="number" id="goal-plus" min="0" step="1" value="${g.plus || ''}" placeholder="kein Ziel"></label>
      <label class="field">Aufstehen bei minus <input type="number" id="goal-minus" min="0" step="1" value="${g.minus || ''}" placeholder="keine Grenze"></label>
      <div class="row"><button class="btn btn-ghost" id="goal-clear">Ziel löschen</button><button class="btn btn-ghost" data-close>Abbrechen</button><button class="btn btn-gold" id="goal-ok">Merken</button></div>`, true);
    $('goal-clear').addEventListener('click', () => {
      this.sessionGoal = { plus: 0, minus: 0, saidPlus: false, saidMinus: false };
      this.saveSession();
      this.closeModal();
      if (this.table) TableUI.render(this.table);
      this.toast('Sitzungsziel gelöscht.');
    });
    $('goal-ok').addEventListener('click', () => {
      const plus = Math.max(0, Math.round(+$('goal-plus').value || 0));
      const minus = Math.max(0, Math.round(+$('goal-minus').value || 0));
      this.sessionGoal = { plus, minus, saidPlus: false, saidMinus: false };
      this.saveSession();
      this.closeModal();
      if (this.table) TableUI.render(this.table);
      this.checkSessionGoal();
      this.toast(plus || minus ? 'Sitzungsziel gemerkt.' : 'Kein Sitzungsziel gesetzt.');
    });
  },

  exportSave() {
    if (this.table) { this.toast('Bitte zuerst den Tisch verlassen.'); return; }
    this.save();
    Campaign.save();
    let store = null, campaign = null;
    try { store = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { store = null; }
    try { campaign = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || 'null'); } catch (e) { campaign = null; }
    const payload = {
      app: SAVE_FILE_APP,
      version: 1,
      savedAt: new Date().toISOString(),
      store,
      history: this.history,
      campaign,
      campaignHistory: Campaign.history,
      read: AI.exportModel(),
      session: this.session,
      sessionGoal: this.sessionGoal
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cornys-pokerclub-spielstand.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    this.toast('Spielstand als Datei gesichert.');
  },

  importSaveFile(file) {
    if (this.table) { this.toast('Bitte zuerst den Tisch verlassen.'); return; }
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      let data = null;
      try { data = JSON.parse(String(reader.result || '')); } catch (e) { data = null; }
      if (!data || data.app !== SAVE_FILE_APP || data.version !== 1 || !data.store || typeof data.store !== 'object') {
        this.toast('Diese Datei ist kein Spielstand von Cornys Pokerclub.');
        return;
      }
      this.openModal(`<h2>Spielstand einlesen?</h2>
        <p>Freies Konto, Statistik, Handverlauf und Kampagne in diesem Browser werden durch die Datei ersetzt.</p>
        <p class="warn">Das lässt sich nicht rückgängig machen.</p>
        <div class="row"><button class="btn btn-ghost" data-close>Abbrechen</button><button class="btn btn-danger" id="import-ok">Ja, einlesen</button></div>`, true);
      $('import-ok').addEventListener('click', () => {
        try {
          localStorage.setItem(STORE_KEY, JSON.stringify(data.store));
          localStorage.setItem(HISTORY_KEY, JSON.stringify(Array.isArray(data.history) ? data.history : []));
          if (data.campaign && typeof data.campaign === 'object') localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(data.campaign));
          else localStorage.removeItem(CAMPAIGN_KEY);
          localStorage.setItem(CAMPAIGN_HISTORY_KEY, JSON.stringify(Array.isArray(data.campaignHistory) ? data.campaignHistory : []));
          AI.importModel(data.read || {});
          if (data.session && typeof data.session === 'object') sessionStorage.setItem(SESSION_KEY, JSON.stringify(data.session));
          if (data.sessionGoal && typeof data.sessionGoal === 'object') sessionStorage.setItem(SESSION_GOAL_KEY, JSON.stringify(data.sessionGoal));
        } catch (e) {
          this.toast('Der Spielstand konnte nicht eingelesen werden.');
          return;
        }
        this.importing = true;
        location.reload();
      });
    };
    reader.onerror = () => this.toast('Die Datei konnte nicht gelesen werden.');
    reader.readAsText(file);
  },

  /* ---------- Statistik und Handverlauf ---------- */
  showStats() {
    if (this.usingStory()) { this.showCampaignStats(); return; }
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
      <p class="small-note">${read.label}${read.n ? ` · ${fmt(read.n)} Hände beobachtet: ${pct(read.loose, 1)} freiwillig mitgespielt, ${pct(read.raiseRate, 1)} vor dem Flop erhöht${read.facing ? `; auf Einsätze nach dem Flop ${pct(read.foldRate, 1)} gepasst, ${pct(read.callRate, 1)} mitgegangen` : ''}` : ''}. Die Bots merken sich nur, was am Tisch zu sehen ist – nie deine verdeckten Karten. Das kurze Bild bleibt auch nach dem Neuladen erhalten.</p>
      <h3>Letzte Hände <small>(${this.history.length} von max. ${HISTORY_MAX} gespeichert)</small></h3>
      <div class="hist-list">${hist || '<p class="small-note">Noch keine Hände gespielt.</p>'}</div>
      <div class="row"><button class="btn btn-gold" data-close>Schließen</button></div>`, true);
  },

  showCampaignStats() {
    const four = this.settings.fourColor;
    const cls = n => n > 0 ? 'pos' : n < 0 ? 'neg' : '';
    const mini = cards => '<span class="mini-cards">' + cards.map(c => Gfx.cardEl(c, true, four)).join('') + '</span>';
    const when = ts => {
      const d = new Date(ts);
      const today = new Date().toDateString() === d.toDateString();
      return (today ? 'Heute' : d.toLocaleDateString('de-DE')) + ' ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    };
    const hist = Campaign.history.map(h => `<details class="hist">
      <summary><span class="h-meta">${when(h.ts)} · ${escapeHtml(h.table)}${h.mode === 'sng' ? ' (Turnier)' : ''}</span>
        ${mini(h.hole)}${h.board.length ? mini(h.board) : '<span class="h-none">kein Flop</span>'}
        <span class="h-res ${cls(h.net)}">${signed(h.net)}</span></summary>
      <div class="h-detail"><p>${h.hand ? escapeHtml(h.hand) : h.folded ? 'Gepasst' : 'Ohne Showdown'} · Blinds ${h.blinds}${h.mode === 'sng' ? ' · Turnierchips' : ''}</p>
        <div class="log">${h.lines.map(([m, c]) => `<div class="${c}">${escapeHtml(m)}</div>`).join('')}</div></div>
    </details>`).join('');
    const open = Campaign.current();
    const cs = Campaign.data.stats || EMPTY_CAMPAIGN_STATS;
    const row = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    let konto = Campaign.data.bankroll;
    const t = this.table;
    const me = t && t.cfg.campaign && !t.cfg.tournament ? t.human() : null;
    if (me) konto += me.stack + (me.bet || 0) + (t.pendingTopUp || 0);
    this.openModal(`<h2>Kampagne · Hände</h2>
      <p class="small-note">${Campaign.data.card ? 'Clubkarte' : 'Station ' + open.n + ' · ' + open.title}. Die freie Statistik und der freie Handverlauf bleiben unverändert.</p>
      <h3>Kampagnenbilanz</h3>
      <div class="kv-grid">
        ${row('Gespielte Hände', fmt(cs.hands))}${row('Gewonnene Hände', fmt(cs.won))}
        ${row('Story-Konto', fmt(konto))}
        ${row('Cash-Bilanz', `<span class="${cls(cs.cashNet)}">${signed(cs.cashNet)}</span>`)}
      </div>
      <p class="small-note">Die Cash-Bilanz zählt die Kampagnenhände am Cash-Tisch. Turnierchips stehen nicht auf dem Story-Konto; dort zählen Buy-in und Preis.</p>
      <h3>Letzte Kampagnenhände <small>(${Campaign.history.length} von max. ${CAMPAIGN_HISTORY_MAX} gespeichert)</small></h3>
      <div class="hist-list">${hist || '<p class="small-note">Noch keine Kampagnenhände gespielt.</p>'}</div>
      <div class="row"><button class="btn btn-gold" data-close>Schließen</button></div>`, true);
  },

  /* ---------- Einstellungen und Hilfe ---------- */
  showSettings() {
    const s = this.settings;
    this.facePick = this.avatarSeed;
    const seeds = FACE_SEEDS.includes(this.avatarSeed) ? FACE_SEEDS : [this.avatarSeed].concat(FACE_SEEDS);
    const faces = seeds.map(seed => `<button type="button" class="face-btn${seed === this.avatarSeed ? ' active' : ''}" data-face="${seed}" title="Gesicht wählen">${Gfx.avatar(seed, { human: true })}</button>`).join('');
    this.openModal(`<h2>Einstellungen</h2>
      <label class="field">Dein Name <input type="text" id="set-name" maxlength="16" value="${escapeHtml(this.name)}"></label>
      <div class="face-pick"><span>Dein Gesicht</span><div class="face-grid" id="face-grid">${faces}</div></div>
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
      <div class="save-actions">
        <button class="btn btn-ghost btn-small" id="set-export">Spielstand sichern</button>
        <button class="btn btn-ghost btn-small" id="set-import">Spielstand einlesen</button>
      </div>
      <p class="small-note">Die Datei enthält freies Konto, Statistik, Handverlauf und Kampagne. Sie bleibt auf deinem Gerät, ohne Server.</p>
      <div class="row" style="justify-content:space-between">
        <button class="btn btn-ghost btn-small" id="set-reset">Spielstand zurücksetzen</button>
        <button class="btn btn-gold" id="set-ok">Fertig</button>
      </div>`, true);
    $('set-speed').value = s.speed;
    $('face-grid').addEventListener('click', e => {
      const b = e.target.closest('[data-face]');
      if (!b) return;
      this.facePick = +b.dataset.face;
      $('face-grid').querySelectorAll('.face-btn').forEach(x => x.classList.toggle('active', x === b));
    });
    $('set-export').addEventListener('click', () => this.exportSave());
    $('set-import').addEventListener('click', () => {
      if (this.table) { this.toast('Bitte zuerst den Tisch verlassen.'); return; }
      $('save-file').value = '';
      $('save-file').click();
    });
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
      this.avatarSeed = this.facePick || this.avatarSeed;
      const seated = this.table && this.table.human();
      if (seated) seated.avatarSeed = this.avatarSeed;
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
      <p><b>Kampagne:</b> Die Clubkarte hat ein eigenes Story-Konto. Stationen öffnen sich der Reihe nach. Freies Konto und freie Statistik bleiben getrennt. Die Kampagnenbilanz und die letzten Kampagnenhände stehen in der Statistik, solange die Kampagne offen ist.</p>
      <p><b>Club und Spielstand:</b> An einigen freien Tischen sitzt ein Stammgast, die übrigen Plätze bleiben Zufallsgäste. In den Einstellungen wählst du dein Gesicht und sicherst den Spielstand als Datei. Am freien Tisch kannst du ein freiwilliges Sitzungsziel setzen.</p>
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
