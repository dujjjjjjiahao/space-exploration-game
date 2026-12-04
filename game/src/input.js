// Keyboard and pointer input. Held keys give a thrust vector; one-shot presses (start,
// pause, the action key) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. A mouse click sets a navigation
// target in the playfield: the ship steers itself there, and clicking a planet, a site or the
// station targets that thing.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_USE = 4; // E: scan, harvest or refuel — held, not queued

const THRUST_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
]);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const USE = new Set(['KeyE']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas, toField) {
  const held = new Set();
  let actions = 0;
  let useHeld = false;
  let navTarget = null; // { x, y } in field coordinates, or null
  let mutePressed = false;

  window.addEventListener('keydown', (event) => {
    if (THRUST_KEYS.has(event.code)) {
      held.add(event.code);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (USE.has(event.code)) {
      useHeld = true;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) mutePressed = true;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (THRUST_KEYS.has(event.code)) held.delete(event.code);
    else if (USE.has(event.code)) useHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
    useHeld = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const point = toField(event.clientX, event.clientY);
    if (point === null) return;
    navTarget = point;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** Thrust as { x, y } in -1..1 each way: keys first, the nav target second. */
    thrust() {
      let x = 0;
      let y = 0;
      if (held.has('ArrowLeft') || held.has('KeyA')) x -= 1;
      if (held.has('ArrowRight') || held.has('KeyD')) x += 1;
      if (held.has('ArrowUp') || held.has('KeyW')) y -= 1;
      if (held.has('ArrowDown') || held.has('KeyS')) y += 1;
      return { x, y };
    },
    useHeld() {
      return useHeld;
    },
    /** The navigation target the pointer set, or null. The world clears it on arrival. */
    navTarget() {
      return navTarget;
    },
    clearNav() {
      navTarget = null;
    },
    /** True once when M was pressed since the last call. */
    takeMute() {
      const pressed = mutePressed;
      mutePressed = false;
      return pressed;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
