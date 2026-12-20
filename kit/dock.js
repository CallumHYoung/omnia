// The Omnia dock: a small travel and chat button for any web page.
//
// One line adds a page to the network:
//   <script type="module" src="https://callumhyoung.github.io/omnia/kit/dock.js"></script>
//
// Or mount it yourself, if you already called join():
//   import { mountDock } from '.../kit/dock.js';
//   mountDock(omnia, { corner: 'bottom-right' });

import { join, COLORS } from './omnia.js';

const CSS = `
:host { all: initial; position: fixed; z-index: 2147483000; font: 500 14px/1.4 system-ui, sans-serif; color: #f4f1ea; }
:host([data-corner^="bottom"]) { bottom: max(12px, env(safe-area-inset-bottom)); }
:host([data-corner^="top"]) { top: max(12px, env(safe-area-inset-top)); }
:host([data-corner$="left"]) { left: 12px; }
:host([data-corner$="right"]) { right: 12px; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
button, input { font: inherit; color: inherit; }
button { cursor: pointer; border: 0; background: none; padding: 0; }
:focus-visible { outline: 2px solid #ffc83d; outline-offset: 2px; }
.bar { display: flex; width: max-content; background: #16202b; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 10px #0005; }
.bar button { padding: 10px 14px; min-height: 40px; display: flex; gap: 8px; align-items: center; font-weight: 600; white-space: nowrap; }
.bar button + button { border-left: 1px solid #ffffff22; }
.bar button:hover { background: #22303f; }
.bar button[aria-expanded=true] { background: #ffc83d; color: #16202b; }
.bar button:focus-visible { outline-offset: -3px; }
.count { font-variant-numeric: tabular-nums; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #e4572e; }
.unread .dot { background: #ffc83d; }
.panel { position: absolute; width: min(320px, calc(100vw - 24px)); max-height: min(440px, calc(100vh - 90px)); display: flex; flex-direction: column;
  background: #16202b; border-radius: 8px; box-shadow: 0 6px 24px #0006; overflow: hidden; }
:host([data-corner^="bottom"]) .panel { bottom: 50px; }
:host([data-corner^="top"]) .panel { top: 50px; }
:host([data-corner$="left"]) .panel { left: 0; }
:host([data-corner$="right"]) .panel { right: 0; }
.scroll { overflow-y: auto; overscroll-behavior: contain; }
.world { display: grid; grid-template-columns: 6px 1fr auto; gap: 12px; align-items: center; width: 100%; text-align: left; padding: 10px 14px 10px 0; min-height: 54px; }
.world + .world { border-top: 1px solid #ffffff14; }
.world:hover, .world:focus-visible { background: #22303f; }
.world:focus-visible { outline-offset: -3px; }
.stripe { align-self: stretch; margin: -10px 0; }
.title { font-weight: 650; overflow-wrap: anywhere; }
.by, .note { color: #a9b5c0; font-size: 13px; }
.note { padding: 12px 14px; margin: 0; }
.inside { font-size: 13px; font-variant-numeric: tabular-nums; color: #ffc83d; white-space: nowrap; }
.log { flex: 1; min-height: 120px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; }
.log p { margin: 0; overflow-wrap: anywhere; }
.log b { font-weight: 650; }
.log .sys { color: #a9b5c0; font-size: 13px; }
form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid #ffffff22; }
input[type=text] { flex: 1; min-width: 0; background: #0e161e; border: 1px solid #ffffff33; border-radius: 6px; padding: 8px 10px; font-size: 16px; }
input::placeholder { color: #93a1ad; }
.go { background: #ffc83d; color: #16202b; font-weight: 650; border-radius: 6px; padding: 8px 12px; }
.you { border-top: 1px solid #ffffff22; }
.swatches { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 10px 12px; }
.swatches button { width: 28px; height: 28px; border-radius: 50%; border: 2px solid #16202b; }
.swatches button[aria-pressed=true] { box-shadow: 0 0 0 2px #ffc83d; }
`;

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

/** Add the dock to the page. Returns { openChat(), openTravel(), close(), element }. */
export function mountDock(omnia, { corner = 'bottom-left' } = {}) {
  const host = el('div');
  host.dataset.corner = corner;
  const root = host.attachShadow({ mode: 'open' });
  root.append(el('style', { textContent: CSS }));

  // Keep typing in the dock away from the game's own keyboard controls.
  for (const type of ['keydown', 'keyup', 'keypress']) {
    root.addEventListener(type, e => {
      if (type === 'keydown' && e.key === 'Escape') { close(); e.preventDefault(); }
      e.stopPropagation();
    });
  }
  for (const type of ['pointerdown', 'mousedown', 'touchstart', 'click', 'wheel']) {
    root.addEventListener(type, e => e.stopPropagation(), { passive: true });
  }

  // ---- travel ----
  const list = el('div', { className: 'scroll' });
  const name = el('input', { type: 'text', maxLength: 24, value: omnia.me.name, ariaLabel: 'Your name', autocomplete: 'off' });
  const nameForm = el('form', {}, name, el('button', { className: 'go', textContent: 'Save' }));
  const swatches = el('div', { className: 'swatches' });
  for (const color of COLORS) {
    const b = el('button', { type: 'button', ariaLabel: 'Colour ' + color });
    b.style.background = color;
    b.dataset.color = color;
    b.onclick = () => omnia.setMe({ color });
    swatches.append(b);
  }
  nameForm.onsubmit = e => { e.preventDefault(); omnia.setMe({ name: name.value }); name.blur(); };
  const travelPanel = el('div', { className: 'panel', hidden: true }, list, el('div', { className: 'you' }, nameForm, swatches));

  function drawWorlds() {
    const rows = [];
    const first = [omnia.from, omnia.lobby].filter((w, i, a) => w && w.id !== omnia.world.id && a.findIndex(x => x?.id === w.id) === i);
    const rest = omnia.worlds.filter(w => !first.some(f => f.id === w.id));
    for (const w of [...first, ...rest]) {
      const n = omnia.count(w.id);
      const stripe = el('span', { className: 'stripe' });
      stripe.style.background = w.color || '#a9b5c0';
      const by = w.id === omnia.from?.id ? 'Back the way you came' : w.lobby ? 'The lobby' : w.author ? 'by ' + w.author : '';
      const row = el('button', { className: 'world', type: 'button' }, stripe,
        el('span', {}, el('div', { className: 'title', textContent: w.title }), el('div', { className: 'by', textContent: by })),
        el('span', { className: 'inside', textContent: n ? n + ' inside' : '' }));
      row.dataset.world = w.id;
      row.onclick = () => omnia.travel(w);
      rows.push(row);
    }
    const focused = root.activeElement?.dataset?.world;
    list.replaceChildren(...(rows.length ? rows : [el('p', { className: 'note', textContent: 'No other worlds yet.' })]));
    if (focused) rows.find(r => r.dataset.world === focused)?.focus();
  }
  function drawMe() {
    if (root.activeElement !== name) name.value = omnia.me.name;
    for (const b of swatches.children) b.ariaPressed = String(b.dataset.color === omnia.me.color);
  }

  // ---- chat ----
  const log = el('div', { className: 'log scroll', role: 'log' });
  const say = el('input', { type: 'text', maxLength: 200, placeholder: 'Say something', ariaLabel: 'Chat message', autocomplete: 'off' });
  const sayForm = el('form', {}, say, el('button', { className: 'go', textContent: 'Send' }));
  sayForm.onsubmit = e => {
    e.preventDefault();
    if (say.value.trim()) { omnia.say(say.value); say.value = ''; } else close();
  };
  const chatPanel = el('div', { className: 'panel', hidden: true }, log, sayForm);

  function write(text, who, color) {
    const p = el('p', { className: who ? '' : 'sys' });
    if (who) { const b = el('b', { textContent: who + ' ' }); b.style.color = color; p.append(b); }
    p.append(text);
    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 30;
    log.append(p);
    while (log.children.length > 100) log.firstChild.remove();
    if (atEnd) log.scrollTop = log.scrollHeight;
  }

  // ---- bar ----
  const travelButton = el('button', { type: 'button', textContent: 'Travel', ariaExpanded: 'false' });
  const count = el('span', { className: 'count' });
  const dot = el('span', { className: 'dot' });
  const chatButton = el('button', { type: 'button', ariaExpanded: 'false' }, 'Chat', count, dot);
  const bar = el('div', { className: 'bar' }, travelButton, chatButton);
  const panels = [[travelButton, travelPanel], [chatButton, chatPanel]];

  function open(panel) {
    for (const [b, p] of panels) { p.hidden = p !== panel; b.ariaExpanded = String(p === panel); }
    if (panel === chatPanel) { chatButton.classList.remove('unread'); log.scrollTop = log.scrollHeight; say.focus(); drawCount(); }
    if (panel === travelPanel) { drawWorlds(); drawMe(); }
  }
  function close() { open(null); root.activeElement?.blur(); }
  for (const [b, p] of panels) b.onclick = () => (p.hidden ? open(p) : close());

  function drawCount() {
    const offline = omnia.status === 'offline';
    count.textContent = offline ? 'offline' : omnia.here.size + 1 + ' here';
    dot.hidden = !(offline || chatButton.classList.contains('unread'));
  }

  omnia.on('chat', m => {
    write(m.text, m.name, m.color);
    if (chatPanel.hidden && !m.self) chatButton.classList.add('unread');
    drawCount();
  });
  omnia.on('join', p => write(p.name + ' arrived'));
  omnia.on('leave', p => write(p.name + ' left'));
  omnia.on('people', () => { drawCount(); if (!travelPanel.hidden) drawWorlds(); });
  omnia.on('me', drawMe);
  omnia.on('status', s => {
    if (s === 'offline') write('Multiplayer could not connect. Portals still work.');
    drawCount();
  });

  write(`You are in ${omnia.world.title}.`);
  drawCount();
  root.append(travelPanel, chatPanel, bar);
  document.body.append(host);
  return { openChat: () => open(chatPanel), openTravel: () => open(travelPanel), close, element: host };
}

// Loaded straight from a <script> tag: join and mount without any other code.
const tag = [...document.querySelectorAll('script[type="module"][src]')].find(s => s.src === import.meta.url);
if (tag) join().then(omnia => mountDock(omnia, { corner: tag.dataset.corner || 'bottom-left' }));
