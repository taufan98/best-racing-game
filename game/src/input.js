// Keyboard and mouse input, kept apart from the rules: the world only ever
// sees a plain { up, down, left, right, drift } control object.
export function createInput() {
  const keys = new Set();
  const state = { up: false, down: false, left: false, right: false, drift: false };

  function refresh() {
    state.up = keys.has('ArrowUp') || keys.has('KeyW');
    state.down = keys.has('ArrowDown') || keys.has('KeyS');
    state.left = keys.has('ArrowLeft') || keys.has('KeyA');
    state.right = keys.has('ArrowRight') || keys.has('KeyD');
    state.drift = keys.has('Space');
  }

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    keys.add(event.code);
    refresh();
  }

  function onKeyUp(event) {
    keys.delete(event.code);
    refresh();
  }

  function attach() {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
  }

  function detach() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
  }

  /** True while `code` is held; used for one-shot keys (Enter, R, P, M). */
  function held(code) {
    return keys.has(code);
  }

  return { state, attach, detach, held };
}

/** Smallest signed angle from `from` to `to`, in (-PI, PI]. */
export function angleDifference(from, to) {
  let diff = to - from;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff <= -Math.PI) diff += 2 * Math.PI;
  return diff;
}
