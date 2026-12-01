// Keyboard + mouse input, mapped to the plain input object state.step
// reads. WASD/arrows move, Shift runs, E gathers, Space attacks, Q opens
// the crafting panel, 1–4 eat/use, F drinks at the pond, C toggles the
// craft panel, Esc closes panels. Clicking a recipe button crafts it.
export function createInput() {
  return {
    up: false, down: false, left: false, right: false,
    run: false, gather: false, attack: false, drink: false,
    eat: null, craft: null, toggleCraft: false, closePanels: false,
    mouseX: 0, mouseY: 0, clicked: false,
  };
}

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'run', ShiftRight: 'run',
  KeyE: 'gather',
};

export function attachInput(input, canvas, hooks) {
  const down = (e) => {
    if (e.code === 'Space') { input.attack = true; e.preventDefault(); return; }
    if (e.code === 'KeyF') { input.drink = true; return; }
    if (e.code === 'KeyQ' || e.code === 'KeyC') { input.toggleCraft = true; return; }
    if (e.code === 'Escape') { input.closePanels = true; return; }
    if (e.code === 'Digit1') { input.eat = 'berry'; return; }
    if (e.code === 'Digit2') { input.eat = 'mushroom'; return; }
    if (e.code === 'Digit3') { input.eat = 'cooked'; return; }
    if (e.code === 'Digit4') { input.eat = 'meat'; return; }
    const field = KEYMAP[e.code];
    if (field) { input[field] = true; e.preventDefault(); }
  };
  const up = (e) => {
    const field = KEYMAP[e.code];
    if (field) input[field] = false;
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
    input.clicked = true;
    if (hooks && hooks.onClick) hooks.onClick(input.mouseX, input.mouseY);
  });
  window.addEventListener('blur', () => {
    for (const k of ['up', 'down', 'left', 'right', 'run', 'gather']) input[k] = false;
  });
}

// One-shot flags (attack, drink, eat, craft, toggles) are consumed after
// each step so a single press does one thing.
export function consumeOneShots(input) {
  input.attack = false;
  input.drink = false;
  input.eat = null;
  input.craft = null;
  input.toggleCraft = false;
  input.closePanels = false;
  input.clicked = false;
}
