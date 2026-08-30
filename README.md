# Mobile Rig

A touch-friendly, single-page 3D character rigging tool that runs in any
mobile browser — no app install, no build step. Not a Blender port; it's a
focused rigging tool covering the parts of Blender's workflow that matter
most on a phone: a full humanoid skeleton (spine, arms, legs, and real
per-finger bones) with visible Blender-style bone gizmos, clothing and hair
as separate layers bound to the same rig, model import, a keyframe
animation timeline, and `.glb` export straight into Blender.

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
bend smoothly instead of splitting apart. Toggle **Bones** at the top to see
the skeleton itself as amber diamond bone gizmos (Blender's x-ray bone
style) drawn through the skin, plus a joint dot at every bone you can tap.

## Using it

- **Orbit / zoom**: drag to orbit, pinch (or scroll) to zoom.
- **Bones tab**: tap a bone name to select it (or tap a joint dot / bone
  diamond directly on the model).
- **Rotate tab**: X/Y/Z sliders pose the selected bone in real time.
- **Presets tab**: whole-pose and per-hand shortcuts (T-pose, wave, fist,
  open hand, point). "Mirror L → R" copies the left side's pose to the
  right.
- **Layers tab**:
  - *Clothing*: add a Shirt, Pants, Shoes, or Hat with one tap. Each is its
    own mesh bound to the same skeleton as the body, so it bends with the
    pose — not a static overlay.
  - *Hair*: pick a style (short/long/ponytail), tune length, strand density
    and color, and it's parented to the head bone.
  - *Import*: bring in your own model — `.glb`, `.gltf`, `.obj`, or `.stl`
    — and attach it rigidly to any bone (a hat, a weapon in a hand, a bag
    on the back, glasses on the head, etc.). This attaches the model as a
    unit to that bone; it does not auto-weight an arbitrary mesh's own
    vertices onto this skeleton, since an imported model has no bone data
    of its own to map — that's a much larger feature (real auto-rigging)
    and isn't attempted here.
  - Every item — body, clothing, hair, imports — is a *layer*: toggle
    visibility, recolor (where it makes sense), or remove it independently.
- **Animate tab**: scrub the timeline, pose the character, tap **+
  Keyframe Here** to record that pose at that time, and repeat at another
  time. **Play** slerps between keyframes for a smooth loopable animation.
  Tap a keyframe chip to jump back to it for editing, or delete it.
- **File tab**: save/load the current pose (stored in the browser), or
  export everything — body, clothing, hair, imports, and any keyframed
  animation — as one `.glb` for use in Blender or any other 3D tool.

## Project layout

- `index.html` — page shell and touch UI
- `css/style.css` — mobile layout/styling
- `js/rig-data.js` — the skeleton definition (bone positions, hierarchy, pose presets)
- `js/rig-build.js` — builds the `THREE.Skeleton` + skinned body mesh from that data
- `js/clothing.js` — clothing pieces (shirt/pants/shoes/hat) bound to the same skeleton
- `js/hair.js` — parametric hair strand generator, parented to the head bone
- `js/bones-viz.js` — the Blender-style bone gizmo overlay
- `js/animation.js` — whole-pose keyframes + slerp playback + `AnimationClip` export
- `js/importer.js` — loads `.glb`/`.gltf`/`.obj`/`.stl` files for bone attachment
- `js/app.js` — scene setup, touch controls, layers registry, UI wiring, export
- `js/vendor/` — vendored Three.js build + addons (no CDN dependency)

## Honest limits (not real Blender features, on purpose)

- Hair and clothing are geometric, not simulated — no cloth or hair physics.
- Imported models attach rigidly to one bone; they aren't auto-skinned
  across multiple bones the way the built-in body/clothing are.
- No mesh-editing (sculpt, extrude, subdivide) — this is a rigging and
  posing tool, not a modeler.

## Possible next steps

- Edit mode to reshape the rest-pose skeleton (move joints, resize limbs) to fit a custom body
- Inverse kinematics (drag a hand/foot and let the arm/leg follow)
- Auto-weight an imported mesh onto this skeleton by nearest-bone distance
- Per-bone (rather than whole-pose) keyframe tracks, and easing curves
