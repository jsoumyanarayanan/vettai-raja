// Unified input: keyboard + mouse on desktop, virtual joystick + buttons on touch.
export const input = {
  move: { x: 0, y: 0 },     // -1..1, y = forward
  look: 0,                  // camera yaw delta this frame (radians)
  sprint: false,
  pressed: new Set(),       // one-shot actions consumed by game each frame
  held: new Set(),
  isTouch: matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window,
};

const keyMap = {
  KeyE: 'enter', KeyF: 'net', Space: 'fire', KeyQ: 'drone', KeyH: 'horn',
  KeyR: 'reload', KeyB: 'bait', KeyN: 'net', KeyM: 'map', Escape: 'pause', KeyP: 'pause', KeyT: 'torch', KeyV: 'call',
  Digit1: 'tool:camtrap', Digit2: 'tool:cage', Digit3: 'tool:flare', Digit4: 'tool:thermal', Digit5: 'tool:megaphone', Digit6: 'tool:cracker', Digit7: 'tool:parachute', Digit8: 'tool:fpv', Digit9: 'tool:tracker', Digit0: 'tool:smoke', KeyC: 'sneak', KeyX: 'tools', KeyG: 'gate', KeyJ: 'jump',
};
const keys = new Set();

export function consume(action) {
  if (input.pressed.has(action)) { input.pressed.delete(action); return true; }
  return false;
}
function press(a) { input.pressed.add(a); input.held.add(a); }
function release(a) { input.held.delete(a); }

export function initInput(canvas, ui) {
  addEventListener('keydown', e => {
    if (e.repeat || e.target.closest?.('input,textarea,button')) return; // let menus and text fields work
    keys.add(e.code);
    const a = keyMap[e.code];
    if (a) { press(a); if (e.code === 'Space') e.preventDefault(); }
  });
  addEventListener('keyup', e => { keys.delete(e.code); const a = keyMap[e.code]; if (a) release(a); });
  addEventListener('blur', () => keys.clear());

  // Desktop mouse look (pointer lock optional; drag also works).
  let dragging = false, lastX = 0;
  ui.addEventListener('mousedown', e => { // #ui sits above the canvas
    if (input.isTouch || e.target.closest('[data-act]')) return;
    if (e.button === 0 && document.pointerLockElement === canvas) press('fire');
    dragging = true; lastX = e.clientX;
  });
  addEventListener('mouseup', e => { dragging = false; if (e.button === 0) release('fire'); });
  addEventListener('mousemove', e => {
    if (document.pointerLockElement === canvas) input.look -= e.movementX * 0.0025;
    else if (dragging) { input.look -= (e.clientX - lastX) * 0.005; lastX = e.clientX; }
  });
  ui.addEventListener('dblclick', e => { if (!input.isTouch && !e.target.closest('[data-act]')) canvas.requestPointerLock?.(); });

  if (input.isTouch) initTouch(ui);
}

function initTouch(ui) {
  const stick = ui.querySelector('#stick'), knob = ui.querySelector('#knob');
  let stickId = null, cx = 0, cy = 0, lookId = null, lookX = 0;
  const R = 55;
  ui.addEventListener('touchstart', e => {
    for (const t of e.changedTouches) {
      const btn = t.target.closest?.('[data-act]');
      if (btn) { press(btn.dataset.act); btn.classList.add('down'); btn._tid = t.identifier; continue; }
      const mr = document.getElementById('minimap')?.getBoundingClientRect(), mapBottom = mr?.bottom || 0;
      if (mr && t.clientX >= mr.left && t.clientX <= mr.right && t.clientY >= mr.top && t.clientY <= mr.bottom) { press('map'); continue; } // a tap on the map opens the big map, never the joystick
      if (t.clientX < innerWidth * 0.45 && stickId === null && t.clientY > mapBottom) {
        stickId = t.identifier; cx = t.clientX; cy = Math.max(t.clientY, mapBottom + 72); // the stick never draws over the map
        stick.style.left = cx - 70 + 'px'; stick.style.top = cy - 70 + 'px'; stick.classList.add('on');
      } else if (lookId === null) { lookId = t.identifier; lookX = t.clientX; }
    }
    e.preventDefault();
  }, { passive: false });
  ui.addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) {
        let dx = t.clientX - cx, dy = t.clientY - cy;
        const d = Math.hypot(dx, dy);
        if (d > R) { dx *= R / d; dy *= R / d; }
        knob.style.transform = `translate(${dx}px,${dy}px)`;
        input.move.x = dx / R; input.move.y = -dy / R;
        input.sprint = d > R * 0.95;
      } else if (t.identifier === lookId) { input.look -= (t.clientX - lookX) * 0.006; lookX = t.clientX; }
    }
    e.preventDefault();
  }, { passive: false });
  const end = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) {
        stickId = null; input.move.x = input.move.y = 0; input.sprint = false;
        knob.style.transform = ''; stick.classList.remove('on');
      } else if (t.identifier === lookId) lookId = null;
      ui.querySelectorAll('[data-act].down').forEach(b => { if (b._tid === t.identifier) { b.classList.remove('down'); release(b.dataset.act); } });
    }
  };
  ui.addEventListener('touchend', end); ui.addEventListener('touchcancel', end);
}

// Called once per frame before game update.
export function pollKeys() {
  if (input.isTouch) return;
  const f = (keys.has('KeyW') || keys.has('ArrowUp')) - (keys.has('KeyS') || keys.has('ArrowDown'));
  const r = (keys.has('KeyD') || keys.has('ArrowRight')) - (keys.has('KeyA') || keys.has('ArrowLeft'));
  input.move.x = r; input.move.y = f;
  input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
}
export function endFrame() { input.look = 0; input.pressed.clear(); }
