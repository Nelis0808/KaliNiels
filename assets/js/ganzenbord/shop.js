// GANZENBORD — DE WINKEL (volledig scherm)
import { gooseSvg, INK } from './art.js';
import { stock, owner, useItem } from './items.js';
import { sfx } from './sound.js';

export function openShop({ root, mode, state, p, score, save }) {
  const box = document.createElement('div');
  box.className = 'gb-shop';
  const goods = stock(mode, p);
  const keeper = { feather: '#d9d4cc', beak: '#ff9f1c', hat: 'straw', glasses: 'glasses', neck: 'bowtie' };
  const k = owner(p);
  const render = () => {
    const lamp = '<svg class="gb-lamp" viewBox="0 0 60 80" width="70"><path d="M30 0v16M12 30l18-14 18 14zM16 30h28l-5 34H21zM18 64h24v10H18z" fill="#ffb627" stroke="#2b2140" stroke-width="4" stroke-linejoin="round"/></svg>';
    box.innerHTML = `<aside class="gb-score">${score()}</aside><div class="gb-shop-room">
      <div class="gb-wallet">🪙 × ${state.money[k] || 0}</div>${lamp}${lamp}
      <div class="gb-keeper">${gooseSvg(keeper, '#2fa84f', 300)}</div>
      <div class="gb-counter">${goods.map((i, n) => (i
        ? `<button type="button" data-buy="${n}" data-tip="${i.uitleg}" ${(state.money[k] || 0) < i.prijs ? 'aria-disabled="true"' : ''}>${i.art}<b>${i.naam}</b><span>🪙 × ${i.prijs}</span></button>`
        : '<button type="button" disabled><svg viewBox="0 0 40 40" width="40" height="40" fill="none" stroke="#e0433a" stroke-width="5"><circle cx="20" cy="20" r="15"/><path d="M10 10l20 20"/></svg><b>Uitverkocht</b><span>⛔</span></button>')).join('')}</div>
      <div class="gb-buyer">${gooseSvg(p.look, p.color, 130)}</div>
      <button type="button" class="btn btn-primary" data-leave>Terug naar het bord</button></div>`;
  };
  render();
  root.append(box);
  return new Promise((done) => {
    box.onclick = (e) => {
      const b = e.target.closest('[data-buy]');
      if (b && goods[b.dataset.buy] && state.money[k] >= goods[b.dataset.buy].prijs) {
        const item = goods[b.dataset.buy];
        state.money[k] -= item.prijs;
        (state.bag[k] ||= []).push(item.id);
        // altijd-aan spullen werken meteen; pest- en gooi-items zet je zelf in
        if (['vos', 'een'].includes(item.soort) || item.id === 'veer') useItem(mode, state, p, item);
        goods[b.dataset.buy] = null;
        sfx.cheer(); save(); render();
      } else if (e.target.closest('[data-leave]')) {
        box.classList.add('is-leaving');
        setTimeout(() => { box.remove(); done(); }, 450);
      }
    };
  });
}
