'use strict';
/* Darstellung des Tisches und Bedienung durch den menschlichen Spieler. */

/* Zwei Tischformen: breit (Querformat, Desktop) und hoch (Handy im Hochformat). */
const LAYOUTS = {
  wide: { W: 1100, H: 660, CX: 550, CY: 320, RX: 470, RYup: 245, RYdown: 240, pot: { x: 550, y: 238 } },
  tall: { W: 400, H: 640, CX: 200, CY: 296, RX: 150, RYup: 250, RYdown: 250, pot: { x: 200, y: 246 } }
};
const PORTRAIT_QUERY = '(orientation: portrait) and (max-width: 820px)';

const $ = id => document.getElementById(id);

const TableUI = {
  table: null,
  pending: null,
  raiseTo: 0,
  seen: new Set(),
  logCount: 0,
  L: LAYOUTS.wide,

  init() {
    $('act-fold').addEventListener('click', () => this.act('fold'));
    $('act-call').addEventListener('click', () => this.act('call'));
    $('act-raise').addEventListener('click', () => this.act('raise'));
    $('raise-slider').addEventListener('input', e => this.setRaise(+e.target.value, true));
    $('raise-input').addEventListener('change', e => this.setRaise(+e.target.value));
    $('raise-input').addEventListener('keydown', e => { if (e.key === 'Enter') { this.setRaise(+e.target.value); this.act('raise'); } });
    $('raise-minus').addEventListener('click', () => this.setRaise(this.raiseTo - this.table.bb));
    $('raise-plus').addEventListener('click', () => this.setRaise(this.raiseTo + this.table.bb));
    document.querySelectorAll('.presets button').forEach(b => b.addEventListener('click', () => this.preset(b.dataset.p)));
    ['pre-checkfold', 'pre-check', 'pre-call'].forEach(id => $(id).addEventListener('change', e => {
      if (e.target.checked) ['pre-checkfold', 'pre-check', 'pre-call'].filter(x => x !== id).forEach(x => { $(x).checked = false; });
    }));
    document.addEventListener('keydown', e => this.onKey(e));
    window.addEventListener('resize', () => this.fit());
    if (window.ResizeObserver) new ResizeObserver(() => this.fit()).observe($('stage-wrap'));
    $('btn-log-toggle').addEventListener('click', () => $('log-panel').classList.toggle('open'));
    $('btn-sitout').addEventListener('click', () => this.toggleSitOut());
    $('btn-pause').addEventListener('click', () => this.togglePause());
    $('pause-resume').addEventListener('click', () => this.togglePause());
    document.addEventListener('visibilitychange', () => this.updateTitleBar());
  },

  toggleSitOut() {
    const t = this.table, me = t && t.human();
    if (!me || me.out) return;
    me.sittingOut = !me.sittingOut;
    if (me.sittingOut) {
      App.toast(t.cfg.tournament
        ? 'Du setzt aus. Im Turnier laufen deine Blinds weiter, deine Hände werden automatisch gepasst.'
        : (t.handRunning && me.inHand && !me.folded ? 'Du spielst diese Hand noch zu Ende und setzt dann aus.' : 'Du setzt aus. Du bekommst keine Karten und zahlst keine Blinds.'));
      if (this.pending && t.cfg.tournament) this.act(this.pending.legal.canCheck ? 'call' : 'fold');
    } else {
      App.toast('Willkommen zurück! Du bist ab der nächsten Hand wieder dabei.');
    }
    this.render(t);
  },

  togglePause() {
    const t = this.table;
    if (!t) return;
    t.setPaused(!t.paused);
  },

  attach(table) {
    this.table = table;
    this.pending = null;
    this.seen.clear();
    $('log').innerHTML = '';
    this.logCount = 0;
    const th = Gfx.THEMES[table.cfg.theme] || Gfx.THEMES.gruen;
    const stage = $('stage');
    stage.style.setProperty('--felt', th.felt);
    stage.style.setProperty('--felt-dark', th.feltDark);
    $('felt-mark').innerHTML = 'Cornys Pokerclub<small>' + table.cfg.name.toUpperCase() + '</small>';
    $('btn-topup').hidden = !!table.cfg.tournament;
    $('btn-goal').hidden = !!table.cfg.campaign;
    $('log-panel').classList.remove('open');
    this.showControls(false);
    this.fit();
    this.render(table);
  },

  fit() {
    const wrap = $('stage-wrap');
    const tall = window.matchMedia(PORTRAIT_QUERY).matches;
    const L = tall ? LAYOUTS.tall : LAYOUTS.wide;
    const changed = L !== this.L;
    this.L = L;
    document.body.classList.toggle('portrait', tall);
    $('stage').classList.toggle('tall', tall);
    if (changed && this.table) this.render(this.table);
    if (!wrap || !wrap.clientWidth) return;
    const s = Math.min(wrap.clientWidth / L.W, wrap.clientHeight / L.H);
    const fitted = Math.max(0.18, s);
    $('stage').style.transform = `translate(-50%, -50%) scale(${fitted})`;
  },

  seatGeom(table, i) {
    const L = this.L;
    const n = table.seats.length;
    const hs = table.humanSeat >= 0 ? table.humanSeat : 0;
    const d = (i - hs + n) % n;
    const a = (90 + d * 360 / n) * Math.PI / 180;
    const cos = Math.cos(a), sin = Math.sin(a);
    const ry = sin > 0 ? L.RYdown : L.RYup;
    const x = L.CX + L.RX * cos, y = L.CY + ry * sin;
    const g = {
      lower: sin > 0.05,
      side: cos > 0.5 ? 'side-r' : cos < -0.5 ? 'side-l' : '',
      x, y,
      bx: L.CX + L.RX * 0.6 * cos, by: L.CY + 10 + ry * (sin > 0 ? 0.45 : 0.55) * sin,
      dx: L.CX + L.RX * 0.72 * Math.cos(a + 0.26), dy: L.CY + 10 + ry * 0.66 * Math.sin(a + 0.26)
    };
    if (L === LAYOUTS.tall) {
      g.bx = x + (L.CX - x) * 0.34;
      g.by = d === 0 ? y - 150 : y + (L.CY - y) * (sin > 0 ? 0.3 : 0.34);
      g.dx = x + (L.CX - x) * 0.3 + (cos >= 0 ? -30 : 30);
      g.dy = y + (L.CY - y) * 0.3 + (sin > 0 ? -18 : 18);
    }
    return g;
  },

  renderTitle(t) {
    let html, info;
    const net = t.cfg.campaign ? 0 : App.session.cash + App.session.sng;
    if (t.cfg.tournament) {
      const left = t.alive().length;
      const next = t.handsToNextLevel();
      html = t.cfg.name + '<small>Sit &amp; Go · Level ' + (t.level + 1) + ' · Blinds ' + fmt(t.sb) + '/' + fmt(t.bb) +
        ' · nächste Stufe in ' + next + (next === 1 ? ' Hand' : ' Händen') + ' · noch ' + left + ' von ' + t.cfg.seats + '</small>';
      info = '<b>' + t.cfg.name + '</b> · Level ' + (t.level + 1) + ' · ' + fmt(t.sb) + '/' + fmt(t.bb) + ' · nächste Stufe in ' + next + ' · ' + left + ' übrig';
    } else {
      html = t.cfg.name + '<small>No-Limit Hold\'em · Blinds ' + fmt(t.sb) + '/' + fmt(t.bb) +
        ' · Buy-in ' + fmt(t.cfg.min) + '–' + fmt(t.cfg.max) + '</small>';
      info = '<b>' + t.cfg.name + '</b> · Blinds ' + fmt(t.sb) + '/' + fmt(t.bb);
    }
    if (t.cfg.campaign) {
      const stand = this.campaignStanding(t);
      info += ' · Story-Konto <b>' + fmt(Campaign.data.bankroll) + '</b>';
      if (stand) info += ' · ' + stand.short + (stand.goal ? ' · ' + stand.goal : '');
      html += '<small class="session-net' + (stand && stand.net > 0 ? ' pos' : stand && stand.net < 0 ? ' neg' : '') + '">Kampagne' + (stand ? ' · ' + stand.short : '') + '</small>';
    } else {
      info += ' · Sitzung <span class="' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '') + '">' + signed(net) + '</span>';
      const goal = App.sessionGoalText();
      if (goal) info += ' · ' + goal;
      const goalShort = App.sessionGoalShort();
      html += '<small class="session-net ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '') + '">Sitzung ' + signed(net) + (goalShort ? ' · ' + goalShort : '') + '</small>';
      $('table-info').classList.toggle('has-goal', !!goal);
    }
    $('table-title').innerHTML = html;
    $('table-info').innerHTML = info;
    if (t.cfg.campaign) $('table-info').classList.remove('has-goal');
    this.fit();
  },

  campaignStanding(t) {
    const st = Campaign.station(t.cfg.campaignStation);
    if (!st) return null;
    if (t.cfg.tournament) {
      const me = t.human();
      const place = t.humanPlace ? 'Platz ' + t.humanPlace : (me && me.out ? 'ausgeschieden' : 'noch im Turnier');
      return { net: 0, short: place, goal: st.goal };
    }
    const me = t.human();
    const sitting = Campaign.sitting;
    if (!me || !sitting) return { net: 0, short: st.goal };
    const held = me.stack + (me.bet || 0) + (t.pendingTopUp || 0);
    const sessionNet = held - sitting.invested;
    const need = st.id === 'bucht' ? 80 : st.id === 'kneipe' ? 300 : 1;
    const left = Math.max(0, need - sessionNet);
    const goalShort = st.id === 'hirsch'
      ? (sessionNet > 0 ? 'Sitzung im Plus' : 'Sitzung noch nicht im Plus') + ' · Story-Konto ' + fmt(Campaign.data.bankroll + held) + '/20.000'
      : (left > 0 ? 'noch ' + fmt(left) : 'Ziel erreicht, aufstehen');
    return { net: sessionNet, short: 'Sitzung ' + signed(sessionNet) + ' · ' + goalShort, goal: st.goal };
  },

  updateTitleBar() {
    const base = 'Cornys Pokerclub – Texas Hold\'em offline';
    document.title = this.pending && document.hidden ? '● Du bist dran! – Cornys Pokerclub' : base;
  },

  render(t) {
    if (t !== this.table) return;
    const four = App.settings.fourColor;
    let seatsHtml = '', betsHtml = '';
    const acting = this.pending ? t.humanSeat : -1;
    const showdown = t.street === 'showdown';
    const mainWinner = showdown ? t.players().find(p => p.winner && p.bestCards) : null;
    const winSet = mainWinner ? new Set(mainWinner.bestCards) : null;

    const L = this.L;
    t.seats.forEach((p, i) => {
      const g = this.seatGeom(t, i);
      if (!p) {
        if (t.cfg.tournament) return;
        seatsHtml += `<div class="seat empty" style="left:${g.x}px;top:${g.y}px"><div class="avatar"></div><div class="plate"><div class="nm">Freier Platz</div></div></div>`;
        return;
      }
      const cls = ['seat'];
      if (p.isHuman) cls.push('me');
      if (p.inHand && p.folded) cls.push('folded');
      if (p.thinking || i === acting) cls.push('acting');
      if (p.winner) cls.push('winner');
      if (p.sittingOut || p.out) cls.push('away');

      let cards = '';
      if (p.inHand && p.hole.length) {
        const faceUp = p.isHuman || p.showCards;
        cards = p.hole.map((c, k) => {
          const key = t.handNo + ':' + p.id + ':' + k;
          const fresh = !this.seen.has(key);
          if (fresh) this.seen.add(key);
          const keyUp = key + ':up';
          const flip = faceUp && !p.isHuman && !this.seen.has(keyUp);
          if (faceUp) this.seen.add(keyUp);
          let extra = fresh ? 'fresh' : (flip ? 'flip' : '');
          if (winSet && p.winner && winSet.has(c)) extra += ' win-card';
          const style = fresh ? ` style="--fx:${L.CX - g.x}px;--fy:${L.CY - g.y}px"` : '';
          return Gfx.cardEl(c, faceUp, four, extra).replace('<div class', `<div${style} class`);
        }).join('');
      }
      if (g.lower) cls.push('lower');
      if (g.side) cls.push(g.side);
      const badge = showdown && p.inHand && !p.folded && p.handName ? `<div class="badge handname">${p.handName}</div>` : '';
      const styleInfo = p.isHuman || !App.settings.showStyles ? '' : (AI.STYLES[p.style] ? AI.STYLES[p.style].label : '');
      let third = '';
      const hideAct = (showdown || !t.handRunning) && p.lastAction && p.lastAction.cls !== 'fold';
      if (p.out && p.stack <= 0) third = '<div class="act-tag away">Ausgeschieden</div>';
      else if (p.sittingOut && !(p.inHand && t.handRunning && !p.folded)) third = '<div class="act-tag away">Setzt aus</div>';
      else if (p.lastAction && !hideAct) third = `<div class="act-tag ${p.lastAction.cls}">${p.lastAction.text}</div>`;
      else if (styleInfo) third = `<div class="style-tag">${styleInfo}</div>`;
      seatsHtml += `<div class="${cls.join(' ')}" style="left:${g.x}px;top:${g.y}px" data-seat="${i}" title="${p.isHuman ? 'Du' : p.name + ' – ' + (AI.STYLES[p.style] ? AI.STYLES[p.style].label + ': ' + AI.STYLES[p.style].desc : '')}">
        <div class="hole">${cards}</div>
        <div class="avatar">${Gfx.avatar(p.avatarSeed, { human: p.isHuman, style: p.style })}</div>
        ${p.thinking ? '<div class="thinking"><i></i><i></i><i></i></div>' : ''}
        <div class="plate"><div class="nm">${escapeHtml(p.name)}</div><div class="st">${p.allIn && p.stack === 0 ? 'All-in' : fmt(p.stack)}</div>${third}</div>
        ${badge}
      </div>`;
      if (p.inHand && p.bet > 0) {
        betsHtml += `<div class="bet" style="left:${g.bx}px;top:${g.by}px">${Gfx.chipStack(p.bet, 6)}<span class="amt">${fmt(p.bet)}</span></div>`;
      }
    });
    $('seats').innerHTML = seatsHtml;
    $('bets').innerHTML = betsHtml;

    // Dealer-Button
    const db = $('dealer-btn');
    if (t.button >= 0 && t.seats[t.button]) {
      const g = this.seatGeom(t, t.button);
      db.style.left = g.dx + 'px';
      db.style.top = g.dy + 'px';
      db.hidden = false;
    } else db.hidden = true;

    // Board
    let boardHtml = '';
    for (let k = 0; k < 5; k++) {
      const c = t.board[k];
      if (c === undefined) { boardHtml += '<div class="slot"></div>'; continue; }
      const key = t.handNo + ':b' + k;
      const fresh = !this.seen.has(key);
      if (fresh) this.seen.add(key);
      let extra = fresh ? 'flip' : '';
      if (winSet) extra += winSet.has(c) ? ' win-card' : ' dim';
      boardHtml += Gfx.cardEl(c, true, four, extra);
    }
    $('board').innerHTML = boardHtml;

    // Pot
    let potHtml = '';
    const chip = Gfx.chipSVG('#1f8a46', '#fff');
    if (t.pots.length > 1) {
      t.pots.forEach((pt, k) => { potHtml += `<div class="pot-chip ${k ? 'side' : ''}">${chip}${k === 0 ? 'Hauptpot' : 'Nebenpot ' + k}: ${fmt(pt.amount)}</div>`; });
    } else if (t.pot > 0) {
      potHtml = `<div class="pot-chip">${chip}Pot: ${fmt(t.pot)}</div>`;
    }
    const total = t.potTotal();
    if (total > t.pot && t.handRunning) potHtml += `<div class="pot-chip side">Gesamt: ${fmt(total)}</div>`;
    $('pot').innerHTML = potHtml;
    $('table-msg').textContent = t.message || '';

    this.renderHandInfo(t);
    this.renderTitle(t);
    const me = t.human();
    const showPre = me && me.inHand && !me.folded && !me.allIn && t.handRunning && !this.pending && !me.sittingOut;
    $('pre-actions').hidden = !showPre;
    const so = $('btn-sitout');
    so.hidden = !me || !!me.out;
    so.textContent = me && me.sittingOut ? '▶ Wieder einsteigen' : 'Aussetzen';
    so.classList.toggle('btn-gold', !!(me && me.sittingOut));
    so.classList.toggle('btn-ghost', !(me && me.sittingOut));
    $('btn-pause').innerHTML = t.paused ? '▶<span class="lbl-long"> Weiter</span>' : '⏸<span class="lbl-long"> Pause</span>';
    $('pause-overlay').hidden = !t.paused;
    App.updateBankroll();
  },

  renderHandInfo(t) {
    const me = t.human();
    const el = $('hand-info');
    if (!me) { el.innerHTML = ''; return; }
    let html = '';
    if (this.pending) html += '<span class="turn">Du bist dran!</span> ';
    if (me.out) {
      html += 'Du bist ausgeschieden.<b>Platz ' + t.humanPlace + '</b>';
    } else if (me.sittingOut && !(t.handRunning && me.inHand && !me.folded && !t.cfg.tournament)) {
      html += 'Du setzt aus.<b>' + (t.cfg.tournament ? 'Blinds laufen weiter, Hände werden gepasst' : 'Keine Karten, keine Blinds') + '</b>';
    } else if (!t.handRunning || !me.inHand || !me.hole.length) {
      html += t.handRunning ? 'Du bist in der nächsten Hand dabei.' : 'Gleich geht\'s weiter …';
    } else if (me.folded) {
      html += 'Du hast gepasst.<b>Warte auf die nächste Hand</b>';
    } else if (!App.settings.showStrength) {
      html += 'Deine Karten:<b>' + me.hole.map(Cards.label).join(' ') + '</b>';
    } else if (t.board.length < 3) {
      const pct = Cards.preflopPercentile(me.hole[0], me.hole[1]);
      const top = Math.max(1, Math.round((1 - pct) * 100) + 1);
      html += 'Starthand ' + me.hole.map(Cards.label).join(' ') + '<b>' + (top <= 50 ? 'Top ' + top + ' % aller Starthände' : 'Eher schwach (untere ' + (101 - top) + ' %)') + '</b>';
    } else {
      const sc = Cards.evaluate(me.hole.concat(t.board));
      html += 'Deine Hand:<b>' + Cards.describe(sc) + '</b>';
    }
    if (this.pending && this.pending.legal.toCall > 0) html += '<div class="to-call">Zum Mitgehen: ' + fmt(this.pending.legal.toCall) + '</div>';
    el.innerHTML = html;
  },

  log(msg, cls) {
    if (msg.startsWith('Blinds steigen')) App.toast(msg);
    const el = $('log');
    const d = document.createElement('div');
    if (cls) d.className = cls;
    d.textContent = msg;
    el.appendChild(d);
    if (++this.logCount > 400) { el.removeChild(el.firstChild); this.logCount--; }
    el.scrollTop = el.scrollHeight;
  },

  sound(name) { Sound.play(name); },

  newHand(t) {
    ['pre-checkfold', 'pre-check', 'pre-call'].forEach(id => { $(id).checked = false; });
    if (this.seen.size > 2000) this.seen.clear();
    const me = t.human();
    if (me && me.inHand && !me.sittingOut && !t.cfg.campaign) { App.stat('hands', 1); App.session.hands++; }
  },

  /* ---------- Menschliche Aktionen ---------- */
  askHuman(t, p, legal, cb) {
    const pre = ['pre-checkfold', 'pre-check', 'pre-call'].find(id => $(id).checked);
    if (pre) {
      $(pre).checked = false;
      if (pre === 'pre-checkfold') return void setTimeout(() => cb({ type: legal.canCheck ? 'check' : 'fold' }), 250);
      if (pre === 'pre-call') return void setTimeout(() => cb({ type: legal.canCheck ? 'check' : 'call' }), 250);
      if (pre === 'pre-check' && legal.canCheck) return void setTimeout(() => cb({ type: 'check' }), 250);
    }
    this.pending = { t, p, legal, cb };
    const callBtn = $('act-call');
    if (legal.canCheck) callBtn.innerHTML = 'Checken <kbd>C</kbd>';
    else if (legal.toCall >= p.stack) callBtn.innerHTML = 'All-in ' + fmt(legal.toCall) + ' <kbd>C</kbd>';
    else callBtn.innerHTML = 'Mitgehen ' + fmt(legal.toCall) + ' <kbd>C</kbd>';
    $('act-fold').hidden = legal.canCheck;
    $('raise-box').hidden = !legal.canRaise || legal.minTo >= legal.maxTo;
    $('act-raise').hidden = !legal.canRaise;
    if (legal.canRaise) {
      const sl = $('raise-slider');
      sl.min = legal.minTo; sl.max = legal.maxTo; sl.step = 1;
      const def = legal.isBet ? Math.round(t.potTotal() * 0.6) : legal.currentBet * 3;
      this.setRaise(Math.max(legal.minTo, def));
    }
    this.showControls(true);
    this.sound('turn');
    this.startReminder();
    this.render(t);
  },

  /* Erinnerung, wenn Corny am Zug ist und nichts passiert */
  startReminder() {
    clearTimeout(this._remind);
    let n = 0;
    const tick = () => {
      if (!this.pending) return;
      if (App.settings.remind) Sound.play('remind');
      $('action-bar').classList.remove('nudge');
      void $('action-bar').offsetWidth;
      $('action-bar').classList.add('nudge');
      if (++n < 3) this._remind = setTimeout(tick, 12000);
    };
    this._remind = setTimeout(tick, 8000);
    this.updateTitleBar();
  },

  showControls(on) {
    $('live-actions').hidden = !on;
    if (!on) {
      this.pending = null;
      clearTimeout(this._remind);
      $('action-bar').classList.remove('nudge');
      this.updateTitleBar();
    }
  },

  setRaise(v, fromSlider) {
    if (!this.pending) return;
    const L = this.pending.legal, t = this.pending.t;
    if (!isFinite(v)) v = L.minTo;
    if (v < L.maxTo) v = Math.round(v / t.sb) * t.sb;
    v = Math.max(L.minTo, Math.min(L.maxTo, v));
    this.raiseTo = v;
    if (!fromSlider) $('raise-slider').value = v;
    $('raise-input').value = v;
    const label = v >= L.maxTo ? 'All-in ' + fmt(v) : (L.isBet ? 'Setzen ' : 'Erhöhen auf ') + fmt(v);
    $('act-raise').innerHTML = label + ' <kbd>R</kbd>';
  },

  preset(p) {
    if (!this.pending) return;
    const L = this.pending.legal, t = this.pending.t;
    if (p === 'min') return this.setRaise(L.minTo);
    if (p === 'max') return this.setRaise(L.maxTo);
    const frac = parseFloat(p);
    this.setRaise(L.currentBet + frac * (t.potTotal() + L.toCall));
  },

  act(type) {
    if (!this.pending) return;
    const { cb, legal } = this.pending;
    let action;
    if (type === 'fold') {
      if (legal.canCheck) return;
      action = { type: 'fold' };
    } else if (type === 'call') action = { type: legal.canCheck ? 'check' : 'call' };
    else {
      if (!legal.canRaise) return;
      action = { type: 'raise', amount: this.raiseTo };
    }
    this.showControls(false);
    cb(action);
  },

  onKey(e) {
    if (!this.pending || $('table-view').hidden || !$('modal-back').hidden) return;
    if (e.target && (e.target.tagName === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox')) return;
    const k = e.key.toLowerCase();
    if (k === 'f') this.act('fold');
    else if (k === 'c') this.act('call');
    else if (k === 'r') this.act('raise');
    else if (e.key === 'ArrowUp') { e.preventDefault(); this.setRaise(this.raiseTo + this.table.bb); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); this.setRaise(this.raiseTo - this.table.bb); }
  },

  /* ---------- Animationen ---------- */
  flyChips(from, to, count, color) {
    const fx = $('fx');
    const els = [];
    for (let k = 0; k < count; k++) {
      const d = document.createElement('div');
      d.className = 'fly-chip';
      d.innerHTML = Gfx.chipSVG(color || '#c62a2a', '#fff');
      d.style.left = (from.x + (k - count / 2) * 4) + 'px';
      d.style.top = (from.y - k * 3) + 'px';
      fx.appendChild(d);
      els.push(d);
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      els.forEach((d, k) => {
        d.style.transitionDelay = (k * 40) + 'ms';
        d.style.left = (to.x + (k - count / 2) * 3) + 'px';
        d.style.top = (to.y - k * 2) + 'px';
      });
    }));
    setTimeout(() => els.forEach(d => d.remove()), 900 + count * 40);
  },

  animateCollect(t) {
    if (t !== this.table) return Promise.resolve();
    t.seats.forEach((p, i) => {
      if (p && p.inHand && p.bet > 0) {
        const g = this.seatGeom(t, i);
        this.flyChips({ x: g.bx, y: g.by }, this.L.pot, Math.min(4, 1 + Math.floor(Math.log10(p.bet + 1))), '#c62a2a');
      }
    });
    $('bets').innerHTML = '';
    return new Promise(res => setTimeout(res, 480 * App.speedFactor()));
  },

  handFinished(t, winners, total) {
    if (t !== this.table) return;
    winners.forEach(w => {
      const i = t.seats.indexOf(w);
      if (i < 0) return;
      const g = this.seatGeom(t, i);
      this.flyChips(this.L.pot, { x: g.x, y: g.y }, 5, '#1f8a46');
      const f = document.createElement('div');
      f.className = 'seat-float';
      f.style.cssText = `position:absolute;left:${g.x}px;top:${g.y - 40}px;width:0`;
      f.innerHTML = `<div class="win-amt" style="position:absolute;left:0;top:0">+${fmt(w.winAmount)}</div>`;
      $('fx').appendChild(f);
      setTimeout(() => f.remove(), 2300);
    });
    App.onHandFinished(t, winners, total);
  },

  askRebuy(t, cb) { App.showRebuy(t, cb); },
  tournamentOver(t, cb) { App.showTournamentEnd(t, cb); },
  refund(t, amount) { App.refundTopUp(amount); },

  fatal(e) { App.toast('Fehler: ' + e.message); }
};

function signed(n) {
  return (n > 0 ? '+' : n < 0 ? '−' : '±') + fmt(Math.abs(n));
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
