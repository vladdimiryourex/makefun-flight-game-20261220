// input.js — keyboard and mouse controls for flight, menus, pause and restart.

export function createInput(canvas, hooks) {
  const keys = new Set();
  const state = {
    bank: 0,
    pitch: 0,
    throttleDelta: 0,
    mouseSteer: false,
    mouseX: 0,
    mouseY: 0,
  };

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(code);
    hooks.onKey(code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    state.mouseX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    state.mouseY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    state.mouseSteer = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    const y = ((event.clientY - rect.top) / rect.height) * 720;
    hooks.onPointer(x, y);
  });

  function poll() {
    let bank = 0;
    let pitch = 0;
    let throttleDelta = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) bank -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) bank += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) pitch += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) pitch -= 1;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyR')) throttleDelta += 1;
    if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyF')) throttleDelta -= 1;
    if (state.mouseSteer && bank === 0 && pitch === 0 && hooks.mouseFlightActive()) {
      bank = Math.max(-1, Math.min(1, state.mouseX * 1.4));
      pitch = Math.max(-1, Math.min(1, state.mouseY * 1.2));
    }
    state.bank = bank;
    state.pitch = pitch;
    state.throttleDelta = throttleDelta;
    return state;
  }

  function injectForTest(bank, pitch, throttleDelta) {
    state.bank = bank;
    state.pitch = pitch;
    state.throttleDelta = throttleDelta;
    state.mouseSteer = false;
    return state;
  }

  return { poll, injectForTest, state };
}
