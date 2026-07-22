// ---------------------------------------------------------------------------
// MRBD Gaze Menu — prototype
//
// A grid of buttons lives in fixed "world" angular space (azimuth/elevation).
// Every frame, each button is projected onto the screen relative to the
// current head orientation, so turning your head pans the menu under a
// reticle that never moves. Whatever button lands under the reticle is
// "focused"; pressing select (Enter, i.e. a Neural Band/captouch tap)
// activates it.
// ---------------------------------------------------------------------------

const CENTER = 300;      // canvas is 600x600
const FOCAL = 500;       // controls how much head turn = how much screen pan
const SELECT_RADIUS = 13; // degrees — how close to center counts as "focused"
const CULL_ANGLE = 85;    // degrees — beyond this, don't bother rendering

const worldEl = document.getElementById('world');
const bgFieldEl = document.getElementById('bg-field');
const statusEl = document.getElementById('status');
const ringEl = document.getElementById('reticle-ring');
const startOverlay = document.getElementById('start-overlay');
const btnStart = document.getElementById('btn-start');
const btnRecenter = document.getElementById('btn-recenter');

// ---------------------------------------------------------------------------
// Menu contents — 12 buttons on a 4-column x 3-row spherical grid.
// azimuth: negative = left of forward, positive = right.
// elevation: positive = up, negative = down.
// ---------------------------------------------------------------------------

const COLS = [-45, -15, 15, 45];
const ROWS = [22, 0, -22];

const LABELS = [
  ['📷', 'Camera'], ['💬', 'Messages'], ['🎵', 'Music'],    ['🗺️', 'Maps'],
  ['☀️', 'Weather'], ['⏱️', 'Timer'],    ['📝', 'Notes'],    ['⚙️', 'Settings'],
  ['📞', 'Call'],    ['🖼️', 'Photos'],   ['📅', 'Calendar'], ['🔍', 'Search'],
];

const buttons = [];
let i = 0;
for (const el of ROWS) {
  for (const az of COLS) {
    const [icon, label] = LABELS[i++];
    buttons.push({ az, el, icon, label, node: null });
  }
}

function buildButtons() {
  for (const b of buttons) {
    const node = document.createElement('div');
    node.className = 'menu-btn';
    node.innerHTML = `<div class="icon">${b.icon}</div><div>${b.label}</div>`;
    worldEl.appendChild(node);
    b.node = node;
  }
}

// ---------------------------------------------------------------------------
// Decorative background field — same projection, more/sparser points, so
// the whole scene visibly pans as you turn your head (not just the menu).
// ---------------------------------------------------------------------------

const bgDots = [];
function buildBackground() {
  for (let n = 0; n < 70; n++) {
    const az = (Math.random() * 220) - 110;
    const el = (Math.random() * 140) - 70;
    const dot = document.createElement('div');
    dot.className = 'bg-dot';
    bgFieldEl.appendChild(dot);
    bgDots.push({ az, el, node: dot });
  }
}

// ---------------------------------------------------------------------------
// Orientation state
// ---------------------------------------------------------------------------

let rawAlpha = 0;
let rawBeta = 0;
let yawOffset = null;   // null until calibrated
let pitchOffset = 0;

// Arrow-key nudge, so this is fully testable on a desktop browser with no
// phone/IMU at all. On real glasses the IMU dominates; keys still work as
// a manual override if you want it.
let manualYaw = 0;
let manualPitch = 0;
const KEY_STEP = 6; // degrees per key press

function handleOrientation(e) {
  if (e.alpha === null) return;
  rawAlpha = e.alpha;
  rawBeta = e.beta || 0;
}

function startIMU() {
  window.addEventListener('deviceorientation', handleOrientation);
}

function requestSensorPermission(onDone) {
  if (
    typeof DeviceOrientationEvent !== 'undefined' &&
    typeof DeviceOrientationEvent.requestPermission === 'function'
  ) {
    DeviceOrientationEvent.requestPermission()
      .then((state) => {
        if (state === 'granted') startIMU();
        onDone();
      })
      .catch(onDone);
  } else {
    startIMU(); // glasses runtime + most Android browsers grant automatically
    onDone();
  }
}

function calibrate() {
  yawOffset = rawAlpha;
  pitchOffset = rawBeta;
  manualYaw = 0;
  manualPitch = 0;
}

function currentYawPitch() {
  const yaw = (yawOffset === null ? 0 : normalizeAngle(rawAlpha - yawOffset)) + manualYaw;
  const pitch = (yawOffset === null ? 0 : (rawBeta - pitchOffset)) + manualPitch;
  return { yaw, pitch: clamp(pitch, -85, 85) };
}

function normalizeAngle(deg) {
  let a = deg % 360;
  if (a > 180) a -= 360;
  if (a < -180) a += 360;
  return a;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// ---------------------------------------------------------------------------
// Projection: world angle -> screen pixel, relative to current head pose
// ---------------------------------------------------------------------------

function project(az, el, yaw, pitch) {
  const relYaw = normalizeAngle(az - yaw);
  const relPitch = el - pitch;
  if (Math.abs(relYaw) > CULL_ANGLE || Math.abs(relPitch) > CULL_ANGLE) return null;

  const x = CENTER + Math.tan(relYaw * Math.PI / 180) * FOCAL;
  const y = CENTER - Math.tan(relPitch * Math.PI / 180) * FOCAL;
  const dist = Math.hypot(relYaw, relPitch);
  return { x, y, dist };
}

// ---------------------------------------------------------------------------
// Render loop
// ---------------------------------------------------------------------------

let focused = null;

function render() {
  requestAnimationFrame(render);
  if (yawOffset === null) return; // not calibrated yet

  const { yaw, pitch } = currentYawPitch();

  // Background parallax (slightly slower motion = depth cue)
  for (const d of bgDots) {
    const p = project(d.az, d.el, yaw * 0.9, pitch * 0.9);
    if (!p || p.x < -20 || p.x > 620 || p.y < -20 || p.y > 620) {
      d.node.style.opacity = '0';
    } else {
      d.node.style.opacity = String(0.5 - Math.min(p.dist / 140, 0.4));
      d.node.style.transform = `translate(${p.x}px, ${p.y}px)`;
    }
  }

  // Buttons
  let best = null;
  for (const b of buttons) {
    const p = project(b.az, b.el, yaw, pitch);
    if (!p) {
      b.node.style.display = 'none';
      continue;
    }
    b.node.style.display = 'flex';
    const scale = clamp(1.15 - p.dist / 160, 0.55, 1.15);
    const opacity = clamp(1.2 - p.dist / 130, 0.25, 1);
    b.node.style.transform = `translate(${p.x}px, ${p.y}px) scale(${scale})`;
    b.node.style.opacity = String(opacity);

    if (p.dist < SELECT_RADIUS && (!best || p.dist < best.dist)) {
      best = { b, dist: p.dist };
    }
  }

  if (best?.b !== focused) {
    focused?.node.classList.remove('focused');
    focused = best ? best.b : null;
    focused?.node.classList.add('focused');
    ringEl.classList.toggle('armed', !!focused);
    statusEl.textContent = focused ? focused.label : 'Turn your head to aim';
  }
}

// ---------------------------------------------------------------------------
// Selection
// ---------------------------------------------------------------------------

function selectFocused() {
  if (!focused) return;
  focused.node.classList.add('selected');
  statusEl.textContent = `Opened: ${focused.label}`;
  setTimeout(() => focused?.node.classList.remove('selected'), 220);

  // Wire real actions here. This is a UI prototype, so selection just
  // confirms the target — hook navigation/app-launch logic in per button.
  console.log('Selected:', focused.label);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

btnStart.addEventListener('click', () => {
  requestSensorPermission(() => {
    calibrate();
    startOverlay.classList.add('hidden');
  });
});

btnRecenter.addEventListener('click', calibrate);

document.addEventListener('keydown', (e) => {
  if (!startOverlay.classList.contains('hidden')) return; // still calibrating

  switch (e.key) {
    case 'ArrowLeft':  manualYaw -= KEY_STEP; break;
    case 'ArrowRight': manualYaw += KEY_STEP; break;
    case 'ArrowUp':    manualPitch += KEY_STEP; break;
    case 'ArrowDown':  manualPitch -= KEY_STEP; break;
    case 'Enter':
      // If focus is on a real DOM control (Start/Recenter), let it click
      // normally; otherwise Enter is the gaze-select action.
      if (document.activeElement?.classList?.contains('focusable')) {
        document.activeElement.click();
      } else {
        selectFocused();
      }
      e.preventDefault();
      return;
    default:
      return;
  }
  e.preventDefault();
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

buildButtons();
buildBackground();
render();
btnStart.focus();
