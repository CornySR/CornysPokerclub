'use strict';
/* Darstellung des Tisches und Bedienung durch den menschlichen Spieler. */

const STAGE_W = 1100, STAGE_H = 660;
const CX = 550, CY = 320;
const POT_POS = { x: 550, y: 238 };

const $ = id => document.getElementById(id);

const TableUI = {
  table: null,
  pending: null,
  raiseTo: 0,
  seen: new Set(),
  logCount: 0,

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
    $('btn-log-toggle').addEventListener('click', () => $('log-panel').classList.toggle('open'));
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
    $('table-title').innerHTML = table.cfg.name + '<small>No-Limit Hold\'em · Blinds ' + fmt(table.sb) + '/' + fmt(table.bb) +
      ' · Buy-in ' + fmt(table.cfg.min) + '–' + fmt(table.cfg.max) + '</small>';
    this.showControls(false);
    this.fit();
    this.render(table);
  },

  fit() {
    const wrap = $('stage-wrap');
    if (!wrap || !wrap.clientWidth) return;
    const s = Math.min(wrap.clientWidth / STAGE_W, wrap.clientHeight / STAGE_H);
    $('stage').style.transform = `translate(-50%, -50%) scale(${Math.max(0.3, s)})`;
  },

  seatGeom(table, i) {
    const n = table.seats.length;
    const hs = table.humanSeat >= 0 ? table.humanSeat : 0;
    const d = (i - hs + n) % n;
    const a = (90 + d * 360 / n) * Math.PI / 180;
    const cos = Math.cos(a), sin = Math.sin(a);
    const ry = sin > 0 ? 240 : 245;
    return {
      lower: sin > 0.05,
      side: cos > 0.5 ? 'side-r' : cos < -0.5 ? 'side-l' : '',
      x: CX + 470 * cos, y: CY + ry * sin,
      bx: CX + 470 * 0.6 * cos, by: CY + 10 + ry * (sin > 0 ? 0.45 : 0.55) * sin,
      dx: CX + 470 * 0.72 * Math.cos(a + 0.26), dy: CY + 10 + ry * 0.66 * Math.sin(a + 0.26)
    };
  },

  render(t) {
    if (t !== this.table) return;
    const four = App.settings.fourColor;
    let seatsHtml = '', betsHtml = '';
    const acting = this.pending ? t.humanSeat : -1;
    const showdown = t.street === 'showdown';
    const mainWinner = showdown ? t.players().find(p => p.winner && p.bestCards) : null;
    const winSet = mainWinner ? new Set(mainWinner.bestCards) : null;

    t.seats.forEach((p, i) => {
      const g = this.seatGeom(t, i);
      if (!p) {
        seatsHtml += `<div class="seat empty" style="left:${g.x}px;top:${g.y}px"><div class="avatar"></div><div class="plate"><div class="nm">Freier Platz</div></div></div>`;
        return;
      }
      const cls = ['seat'];
      if (p.isHuman) cls.push('me');
      if (p.inHand && p.folded) cls.push('folded');
      if (p.thinking || i === acting) cls.push('acting');
      if (p.winner) cls.push('winner');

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
          const style = fresh ? ` style="--fx:${CX - g.x}px;--fy:${CY - g.y}px"` : '';
          return Gfx.cardEl(c, faceUp, four, extra).replace('<div class', `<div${style} class`);
        }).join('');
      }
      if (g.lower) cls.push('lower');
      if (g.side) cls.push(g.side);
      const badge = showdown && p.inHand && !p.folded && p.handName ? `<div class="badge handname">${p.handName}</div>` : '';
      const styleInfo = p.isHuman || !App.settings.showStyles ? '' : (AI.STYLES[p.style] ? AI.STYLES[p.style].label : '');
      let third = '';
      const hideAct = (showdown || !t.handRunning) && p.lastAction && p.lastAction.cls !== 'fold';
      if (p.lastAction && !hideAct) third = `<div class="act-tag ${p.lastAction.cls}">${p.lastAction.text}</div>`;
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
    const me = t.human();
    const showPre = me && me.inHand && !me.folded && !me.allIn && t.handRunning && !this.pending;
    $('pre-actions').hidden = !showPre;
    App.updateBankroll();
  },

  renderHandInfo(t) {
    const me = t.human();
    const el = $('hand-info');
    if (!me) { el.innerHTML = ''; return; }
    let html = '';
    if (this.pending) html += '<span class="turn">Du bist dran!</span> ';
    if (!t.handRunning || !me.inHand || !me.hole.length) {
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
    if (this.pending && this.pending.legal.toCall > 0) html += '<div>Zum Mitgehen: ' + fmt(this.pending.legal.toCall) + '</div>';
    el.innerHTML = html;
  },

  log(msg, cls) {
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
    if (me && me.inHand) App.stat('hands', 1);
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
    this.render(t);
  },

  showControls(on) {
    $('live-actions').hidden = !on;
    if (!on) this.pending = null;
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
        this.flyChips({ x: g.bx, y: g.by }, POT_POS, Math.min(4, 1 + Math.floor(Math.log10(p.bet + 1))), '#c62a2a');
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
      this.flyChips(POT_POS, { x: g.x, y: g.y }, 5, '#1f8a46');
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

  fatal(e) { App.toast('Fehler: ' + e.message); }
};

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
