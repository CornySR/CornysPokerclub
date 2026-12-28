'use strict';
/* Startseite: zeichnet Karten, Chips, Avatare und Tischvorschauen mit denselben
   SVG-Funktionen wie das Spiel (js/cards.js + js/graphics.js). */

(() => {
  const $ = id => document.getElementById(id);
  const card = (rank, suit) => (rank - 2) * 4 + suit; // Farbe: 0 Pik, 1 Herz, 2 Karo, 3 Kreuz
  const H = 1, S = 0, D = 2, C = 3;

  $('brand-logo').innerHTML = Gfx.logo(34);
  $('footer-logo').innerHTML = Gfx.logo(26);
  $('pot-chip').innerHTML = Gfx.chipSVG('#e2b420', '#5a3b00');

  const board = [card(12, H), card(11, H), card(10, H), card(2, C), card(7, D)];
  $('hero-board').innerHTML = board.map((c, i) => Gfx.cardEl(c, true, false, 'deal d' + i)).join('');
  $('hero-hole').innerHTML = [card(14, H), card(13, H)].map((c, i) => Gfx.cardEl(c, true, false, 'deal h' + i)).join('');

  $('fc1').innerHTML = Gfx.chipSVG('#c62a2a', '#fff');
  $('fc2').innerHTML = Gfx.chipSVG('#1d1d22', '#f2f2f2');
  $('fc3').innerHTML = Gfx.chipSVG('#1f8a46', '#fff');

  $('cta-cards').innerHTML = Gfx.cardEl(card(14, S), true) + Gfx.cardEl(0, false) + Gfx.cardEl(card(14, D), true);

  document.querySelectorAll('.tcard').forEach(el => {
    const seats = +el.dataset.seats;
    const occupied = seats === 2 || el.dataset.full ? seats : seats - 1;
    const theme = Gfx.THEMES[el.dataset.theme];
    el.style.setProperty('--felt', theme.felt);
    el.style.setProperty('--felt-dark', theme.feltDark);
    el.style.setProperty('--accent', theme.accent);
    el.querySelector('.tcard-art').innerHTML = Gfx.miniTable(seats, occupied, el.dataset.theme);
  });

  document.querySelectorAll('.bot').forEach(el => {
    el.querySelector('.bot-avatar').innerHTML = Gfx.avatar(+el.dataset.seed, { style: el.dataset.style });
  });
})();
