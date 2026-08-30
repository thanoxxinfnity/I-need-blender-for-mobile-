# Mobile Rig

A touch-friendly, single-page 3D character rigging tool that runs in any
mobile browser — no app install, no build step. Not a Blender port; it's a
focused rigging tool: a full humanoid skeleton (spine, arms, legs, and real
per-finger bones) bound to a mesh, posable with touch, and exportable as a
`.glb` you can drop straight into Blender.

## Run it

Any static file server works, e.g.:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` (or your machine's LAN IP) on your phone.
Everything (Three.js included) is vendored under `js/vendor/`, so it also
works fully offline once loaded.

## What's rigged

51 bones: hips → spine → chest → neck → head, shoulders → upper arm →
forearm → hand, and a full set of finger bones per hand — thumb (3), index
(3), middle (3), ring (3), pinky (3) — plus hips → upper leg → lower leg →
foot → toe on each side. The mesh is bound to the skeleton with
distance-blended skin weights at each joint, so elbows, knees, and knuckles
bend smoothly instead of splitting apart.

## Using it

- **Orbit / zoom**: drag to orbit, pinch (or scroll) to zoom — standard
  touch camera controls.
- **Bones tab**: tap a bone name to select it (or tap a blue joint dot
  directly on the model).
- **Rotate tab**: X/Y/Z sliders pose the selected bone in real time.
- **Presets tab**: whole-pose and per-hand shortcuts (T-pose, wave, fist,
  open hand, point). "Mirror L → R" copies the left side's pose to the
  right.
- **File tab**: save/load the current pose (stored in the browser), or
  export the rigged, posed mesh as a `.glb` for use in Blender or any
  other 3D tool.

## Project layout

- `index.html` — page shell and touch UI
- `css/style.css` — mobile layout/styling
- `js/rig-data.js` — the skeleton definition (bone positions, hierarchy, pose presets)
- `js/rig-build.js` — builds the `THREE.Skeleton` + skinned mesh from that data
- `js/app.js` — scene setup, touch controls, UI wiring, export
- `js/vendor/` — vendored Three.js build + addons (no CDN dependency)

## Possible next steps

- Edit mode to reshape the rest-pose skeleton (move joints, resize limbs) to fit a custom body
- Inverse kinematics (drag a hand/foot and let the arm/leg follow)
- Import your own mesh and auto-weight it to this skeleton
- Keyframe timeline for simple animations
