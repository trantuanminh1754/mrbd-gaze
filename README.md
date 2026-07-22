# MRBD Gaze Menu — Prototype

A 12-button grid (4 columns × 3 rows) arranged in fixed "world" space around
the wearer. A cursor dot sits permanently at the center of the screen; you
turn your head to pan the menu under it, and whatever button lands under the
dot gets highlighted. Pressing select (Enter — a Neural Band/captouch tap on
the glasses) activates it.

## How it works

- `index.html` — page shell, fixed 600×600 viewport, calibration overlay.
- `style.css` — additive-safe dark theme, cyan focus glow, green "selected" flash.
- `app.js` — projects each button's fixed azimuth/elevation onto the screen
  relative to current head yaw/pitch (`DeviceOrientationEvent`), every frame.
  Whatever button is within ~13° of dead-center is "focused"; Enter selects it.

The menu layout is just data — edit the `COLS`/`ROWS`/`LABELS` arrays in
`app.js` to change the grid size (9–15 buttons all work fine; more columns
means more head-turn per button, more rows means more head-tilt) or swap in
real actions inside `selectFocused()`.

## Testing without a phone

Arrow keys simulate head movement (←/→ = yaw, ↑/↓ = pitch), so you can fully
test the aiming and selection logic on a laptop before ever touching a
sensor. Enter selects. This is separate from the IMU path — on the glasses,
head movement takes over automatically once you calibrate.

## Run it

```
npx serve .
```

Open on desktop to test with arrow keys, or on your phone (same Wi-Fi,
`http://<your-ip>:3000`) to test with real head/phone movement. Press
**Start** first — that's the user gesture that triggers the motion-permission
prompt and sets your current heading as "forward."

## Notes on the interaction model

- **Calibration matters more than raw compass heading.** The app zeroes yaw
  and pitch to whatever direction you're facing when you press Start, rather
  than assuming a fixed sensor origin — glasses and phones report orientation
  differently, so this is the more portable approach.
- **The reticle never moves.** Only the world does. That's the whole trick —
  it keeps selection dead simple (nearest button to center wins) and matches
  how gaze-based selection works in most AR/VR interfaces.
- **12 buttons ship by default**, split 3 rows × 4 columns, spaced 30°
  horizontally and 22° vertically — close enough together that a full sweep
  doesn't require extreme head turns, far enough apart that adjacent buttons
  don't both fall inside the ~13° selection radius at once.
