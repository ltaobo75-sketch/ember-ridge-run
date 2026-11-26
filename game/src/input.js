// Keyboard and mouse input. One clear job: turn keys and the pointer into a
// stick position the flight model can read, plus the one-shot actions.

export function createInput(canvas) {
  const keys = new Set();
  const stick = { pitch: 0, roll: 0, throttle: 0 };
  let mouse = { x: 0, y: 0, active: false };
  const pressed = new Set();

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    pressed.add(event.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse = {
      x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
      y: ((event.clientY - rect.top) / rect.height) * 2 - 1,
      active: true,
    };
  });
  canvas.addEventListener('pointerleave', () => {
    mouse.active = false;
  });

  function down(...codes) {
    return codes.some((c) => keys.has(c));
  }

  return {
    /** Read the stick this frame: keyboard wins, mouse steers when it moves. */
    readStick() {
      let pitch = 0;
      let roll = 0;
      if (down('ArrowUp', 'KeyW')) pitch += 1;
      if (down('ArrowDown', 'KeyS')) pitch -= 1;
      if (down('ArrowLeft', 'KeyA')) roll -= 1;
      if (down('ArrowRight', 'KeyD')) roll += 1;
      if (pitch === 0 && roll === 0 && mouse.active) {
        // Mouse as a stick: up is up, lean into the turn.
        pitch = -mouse.y * 0.9;
        roll = mouse.x * 1.1;
      }
      let throttle = 0;
      if (down('ShiftLeft', 'ShiftRight', 'Equal')) throttle += 1;
      if (down('ControlLeft', 'ControlRight', 'Minus')) throttle -= 1;
      stick.pitch = pitch;
      stick.roll = roll;
      stick.throttle = throttle;
      return stick;
    },
    /** True once for a key pressed since the last call. */
    wasPressed(...codes) {
      for (const c of codes) {
        if (pressed.has(c)) {
          pressed.delete(c);
          return true;
        }
      }
      return false;
    },
    /** Clear one-shot presses (call once a frame after handling). */
    endFrame() {
      pressed.clear();
    },
  };
}
