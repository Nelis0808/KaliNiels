// Volgorde van de kleuren veranderen zoals het beginscherm van een iPhone:
// kort klikken opent de instellingen, 1 seconde vasthouden tilt de habit op (10 % groter) en laat
// alles wiebelen; daarna slepen. Wiebelstand stopt met een klik ernaast of Escape.
const ITEM = '.hb-legend.big > .item';
const HOLD = 1000;
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const COPY = ['display', 'flex-direction', 'align-items', 'justify-content', 'row-gap', 'box-sizing', 'width', 'height',
  'min-width', 'min-height', 'padding', 'margin', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing',
  'text-align', 'color', 'background-color', 'background-image', 'border', 'border-radius', 'box-shadow', 'overflow',
  'overflow-wrap', '-webkit-line-clamp', '-webkit-box-orient'];

export function createJiggle(root, { onReorder, onIdle }) {
  let editing = false, press = null, drag = null, eatClick = false, eatTimer = 0;
  const items = () => [...root.querySelectorAll(ITEM)];
  const idle = () => { if (!press && !drag) onIdle(); };

  // positie in de lay-out, dus zonder de schuif-animatie die er misschien nog op zit
  const layoutRect = (n) => {
    const r = n.getBoundingClientRect(), [x = 0, y = 0] = getComputedStyle(n).translate.split(' ').map((v) => parseFloat(v) || 0);
    return { left: r.left - x, top: r.top - y, width: r.width, height: r.height, bottom: r.bottom - y };
  };

  // wiebelstand op het scherm zetten (ook na een herteken van de pagina)
  function decorate() {
    const list = items();
    if (!editing || !list.length) return;
    list[0].parentElement.classList.add('is-jiggling');
    list[0].closest('.hb-legsticky')?.classList.add('is-jiggling');
    list.forEach((el, i) => {
      const wig = el.querySelector('.wig'), text = el.querySelector('.nm .t');
      wig.style.animation = 'none';
      // draaipunt: midden bovenaan de tekst, ongeacht 1, 2 of 3 regels
      wig.style.transformOrigin = `50% ${text.getBoundingClientRect().top - wig.getBoundingClientRect().top}px`;
      wig.style.animation = '';
      // vaste fase op de klok, zodat een herteken het wiebelen niet laat verspringen
      wig.style.animationDelay = `-${(performance.now() + i * 137) % 360}ms`;
    });
  }

  function stop() {
    endPress();
    if (drag) finish(false, true);
    if (!editing) return;
    editing = false;
    root.querySelectorAll('.is-jiggling').forEach((n) => n.classList.remove('is-jiggling'));
    items().forEach((el) => { const s = el.querySelector('.wig').style; s.animationDelay = s.transformOrigin = ''; });
  }

  // de klik die na vasthouden/slepen volgt mag niets openen
  const swallowNextClick = () => { eatClick = true; clearTimeout(eatTimer); eatTimer = setTimeout(() => { eatClick = false; }, 400); };

  function makeGhost(el, rect) {
    const ghost = el.cloneNode(true);
    const from = [el, ...el.querySelectorAll('*')], to = [ghost, ...ghost.querySelectorAll('*')];
    from.forEach((node, i) => { const cs = getComputedStyle(node); COPY.forEach((p) => to[i].style.setProperty(p, cs.getPropertyValue(p))); });
    ghost.removeAttribute('data-a'); ghost.setAttribute('aria-hidden', 'true'); ghost.tabIndex = -1;
    Object.assign(ghost.style, { position: 'fixed', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, margin: '0' });
    ghost.classList.add('hb-ghost');
    ghost.querySelector('.wig').style.transformOrigin = el.querySelector('.wig').style.transformOrigin;
    document.body.append(ghost);
    return ghost;
  }

  function lift(p) {
    const { el } = p, rect = layoutRect(el);
    drag = { el, id: p.pointerId, ghost: makeGhost(el, rect), home: rect, offX: p.x - rect.left, offY: p.y - rect.top,
      x: p.x, y: p.y, moved: { x: p.x, y: p.y }, before: items().map((n) => n.dataset.id), raf: 0, done: false };
    el.classList.add('is-lifted');
    document.body.classList.add('hb-grabbing');
    drag.ghost.getBoundingClientRect(); // beginstand vastleggen, dan groeit hij vloeiend
    drag.ghost.style.scale = '1.1';
    follow();
    drag.raf = requestAnimationFrame(autoScroll);
    swallowNextClick();
  }

  const follow = () => { drag.ghost.style.translate = `${drag.x - drag.offX - drag.home.left}px ${drag.y - drag.offY - drag.home.top}px`; };

  // ruil van plek zodra het gesleepte kleurvak dichter bij een andere plek is (werkt ook over regels heen)
  function reorder() {
    const list = items(), at = list.indexOf(drag.el);
    const swatch = drag.el.querySelector('.sw').offsetHeight;
    const cx = drag.x - drag.offX + drag.home.width / 2, cy = drag.y - drag.offY + drag.home.height - swatch / 2;
    const dist = list.map((n) => { const r = layoutRect(n); return Math.hypot(r.left + r.width / 2 - cx, r.bottom - swatch / 2 - cy); });
    const best = dist.indexOf(Math.min(...dist));
    if (best === at || dist[best] + 6 > dist[at] || Math.hypot(drag.x - drag.moved.x, drag.y - drag.moved.y) < 4) return;
    drag.moved = { x: drag.x, y: drag.y };
    const first = new Map(list.map((n) => [n, n.getBoundingClientRect()]));
    // de anderen verhuizen; het vastgehouden element blijft in de DOM staan (anders raakt touch hem kwijt)
    if (best > at) list.slice(at + 1, best + 1).forEach((n) => drag.el.before(n));
    else list.slice(best, at).reverse().forEach((n) => drag.el.after(n));
    items().forEach((n) => {
      n.getAnimations().forEach((a) => a.cancel());
      if (n === drag.el) return;
      const a = first.get(n), b = n.getBoundingClientRect();
      if (a.left !== b.left || a.top !== b.top) n.animate([{ translate: `${a.left - b.left}px ${a.top - b.top}px` }, { translate: '0px 0px' }], { duration: 240, easing: EASE });
    });
  }

  function autoScroll() {
    if (!drag || drag.done) return;
    const box = drag.el.closest('.hb-legsticky'), edge = 48;
    const speed = (top, bottom) => (drag.y < top + edge ? -6 : drag.y > bottom - edge ? 6 : 0);
    if (box.scrollHeight > box.clientHeight + 1 && getComputedStyle(box).overflowY === 'auto') {
      const r = box.getBoundingClientRect(), s = speed(r.top, r.bottom);
      if (s) { box.scrollTop += s; reorder(); }
    } else {
      const r = drag.el.parentElement.getBoundingClientRect(), s = speed(0, innerHeight);
      if ((s < 0 && r.top < 0) || (s > 0 && r.bottom > innerHeight)) { scrollBy({ top: s, behavior: 'instant' }); reorder(); }
    }
    drag.raf = requestAnimationFrame(autoScroll);
  }

  // loslaten: de kopie glijdt naar zijn nieuwe plek, daarna wordt de volgorde opgeslagen
  function finish(commit, now = false) {
    const d = drag;
    if (!d) return;
    cancelAnimationFrame(d.raf);
    if (!commit && d.el.isConnected) d.before.forEach((id) => d.el.parentElement.append(items().find((n) => n.dataset.id === id)));
    const done = () => {
      if (drag !== d) return;
      clearTimeout(d.timer);
      d.ghost.remove(); d.el.classList.remove('is-lifted'); document.body.classList.remove('hb-grabbing');
      const order = items().map((n) => n.dataset.id);
      drag = null;
      if (commit && order.join() !== d.before.join()) onReorder(order);
      idle();
    };
    if (d.done || now) return done();
    d.done = true;
    const r = layoutRect(d.el);
    d.ghost.classList.add('is-settling');
    d.ghost.style.translate = `${r.left + r.width / 2 - d.home.left - d.home.width / 2}px ${r.bottom - d.home.bottom}px`;
    d.ghost.style.scale = '1';
    d.timer = setTimeout(done, 230);
  }

  function endPress() {
    if (!press) return;
    clearTimeout(press.timer);
    press = null;
  }

  function onDown(e) {
    eatClick = false;
    const el = e.target.closest?.(ITEM);
    if (!el || !root.contains(el) || e.button > 0 || !e.isPrimary) return;
    if (drag) { if (!drag.done) return; finish(true, true); return; }
    const p = { el, pointerId: e.pointerId, x: e.clientX, y: e.clientY, slack: e.pointerType === 'mouse' ? 6 : 10 };
    press = p;
    if (editing) { e.preventDefault(); lift(p); press = null; return; } // al aan het wiebelen: direct oppakken
    p.timer = setTimeout(() => {
      press = null;
      if (!el.isConnected) return idle();
      editing = true;
      decorate();
      navigator.vibrate?.(12);
      lift(p);
    }, HOLD);
  }

  function onMove(e) {
    if (press && e.pointerId === press.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > press.slack) { endPress(); idle(); }
    if (!drag || drag.done || e.pointerId !== drag.id) return;
    e.preventDefault();
    drag.x = e.clientX; drag.y = e.clientY;
    follow(); reorder();
  }

  function onUp(e) {
    if (press && e.pointerId === press.pointerId) {
      endPress();
      setTimeout(idle, 0); // eerst de gewone klik (instellingen) laten gebeuren
    }
    if (drag && !drag.done && e.pointerId === drag.id) { swallowNextClick(); finish(e.type === 'pointerup'); }
  }

  addEventListener('pointerdown', onDown);
  addEventListener('pointermove', onMove, { passive: false });
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onUp);
  addEventListener('touchmove', (e) => { if (drag && e.cancelable) e.preventDefault(); }, { passive: false });
  addEventListener('contextmenu', (e) => { if (e.target.closest?.(ITEM) && root.contains(e.target)) e.preventDefault(); });
  addEventListener('dragstart', (e) => { if (e.target.closest?.(ITEM)) e.preventDefault(); });
  addEventListener('blur', () => { endPress(); if (drag) finish(false, true); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && editing) { if (drag) finish(false, true); else stop(); } });
  addEventListener('click', (e) => {
    const onItem = e.target.closest?.(ITEM);
    if (eatClick || (editing && onItem)) { eatClick = false; e.preventDefault(); e.stopPropagation(); return; }
    if (editing) stop();
  }, true);

  return { decorate, stop, busy: () => Boolean(press || drag) };
}
