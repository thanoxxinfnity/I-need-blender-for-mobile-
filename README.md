# RigForge

A touch-friendly 3D character rigging tool for mobile — as a website, and
as an installable Android app (package `com.rigforge.app`). Not a Blender
port; it's a focused rigging tool covering the parts of Blender's workflow
that matter most for building a game character on a phone: a full humanoid
skeleton (spine, arms, legs, real per-finger bones) with visible
Blender-style bone gizmos, clothing and hair bound to the same rig with
actual spring physics (garments sway and settle, hair swings with the
head), blinking eyes, importing and auto-rigging your own character mesh,
basic mesh creation and sculpting, a keyframe animation timeline, and
export to the formats real engines and tools actually read.

## Run it as a website

Any static file server works, e.g.:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` (or your machine's LAN IP) on your phone.
Everything (Three.js included) is vendored under `js/vendor/`, so it also
works fully offline once loaded.

## Build it as an Android app

The `android/` folder is a [Capacitor](https://capacitorjs.com) project
that wraps the same web app in a native WebView shell. To build the APK
yourself:

```bash
npm install                 # installs @capacitor/* (already in package.json)
npm run android:build       # copies the web app into www/, syncs, builds
```

Requirements: Node.js, a JDK (17+), and the Android SDK (`ANDROID_HOME` set,
with `platform-tools`, `platforms;android-36`, and `build-tools;35.0.0`
installed via `sdkmanager`). The resulting debug APK lands at
`android/app/build/outputs/apk/debug/app-debug.apk` — sideload it on any
Android 7.0+ (API 24+) device with "install unknown apps" allowed for
whatever app you copy it over with.

This is a **debug-signed** APK, fine for installing on your own device or
sharing with testers. Publishing to the Play Store would additionally need
a release keystore and signing config (`android/app/build.gradle`), and a
custom app icon/splash screen — Capacitor's defaults are used as-is here.

## What's rigged

51 posable bones: hips → spine → chest → neck → head, shoulders → upper
arm → forearm → hand, and a full set of finger bones per hand — thumb (3),
index (3), middle (3), ring (3), pinky (3) — plus hips → upper leg → lower
leg → foot → toe on each side. The mesh is bound to the skeleton with
distance-blended skin weights at each joint, so elbows, knees, and knuckles
bend smoothly instead of splitting apart. Toggle **Bones** at the top to see
the skeleton itself as amber diamond bone gizmos (Blender's x-ray bone
style) drawn through the skin, plus a joint dot at every bone you can tap.

A few extra bones (shirt hems, pants cuffs, a head-anchored hair point)
exist purely to drive physics — see below — and are hidden from the
posable bone list since they aren't meant to be hand-animated.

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
    pose. Shirt hems and pants cuffs are further attached to dedicated
    physics bones — a damped pendulum spring that reacts to body motion and
    settles back, so the loose parts of a garment actually swing instead of
    rigidly tracking the skeleton.
  - *Hair*: pick a style (short/long/ponytail), tune length, strand density
    and color. Every strand is its own small pendulum-spring anchored to
    the scalp, so hair swings when the head moves and settles afterward —
    not a static, rigidly-attached mesh.
  - *Import*: bring in your own model — `.glb`, `.gltf`, `.obj`, or `.stl`
    (e.g. a character body you generated elsewhere). The file picker is
    deliberately unrestricted (no file-type filter) because Android's
    picker often hides these formats under "Recent" when a filter is set,
    since it doesn't recognize their MIME type — browse to wherever the
    file actually is (Downloads, etc.) and pick it directly. It's
    automatically centered and grounded on import (some tools export a
    model whose own geometry isn't centered on its origin, which otherwise
    makes it appear off to the side once it's in the scene) — if it still
    looks wrong, or is lying on its side (some export sideways/upside-down
    by default), the Scale/Position/Tilt sliders re-center and re-ground
    it after every change, so getting it standing where the skeleton
    stands is mostly just nudging Tilt until it's upright. **Re-Center &
    Ground** snaps the manual X/Y/Z nudges back to zero. Then either:
    - **Auto-Rig to Skeleton**: binds the *entire* imported mesh onto this
      skeleton by nearest-bone-segment weighting, so your own character
      becomes fully posable from the Bones tab, just like the built-in
      body — and automatically hides the built-in Body so the two don't
      render on top of each other (toggle it back on from the Layers list
      if you did want both). Line the model up with the rig first (do
      this while the rig is in T-pose, matching how the skeleton's rest
      pose is defined) since the current transform becomes the bind pose.
    - **Attach as Clothing**: binds the mesh to the skeleton like Auto-Rig,
      *and* blends extra weight from its lowest vertices onto the nearest
      hem/cuff dangler bone — so a shirt or pants mesh you modeled
      elsewhere gets the same real hem sway as the built-in clothing, not
      just rigid nearest-bone deformation.
    - **Attach as Hair**: binds the whole mesh to a dedicated head-anchored
      physics bone, so a hairpiece you modeled elsewhere swings when the
      head moves, the same way the built-in hair does.
    - **Attach as Rigid Prop**: parents the model to one bone as a single
      rigid unit, no physics — for a hat, a weapon, glasses, a bag,
      anything that shouldn't deform or sway on its own.
    - Building a character out of several separate pieces (e.g. a head,
      torso, and limbs exported one at a time from another tool)? Import
      each one, position it with the Create tab's sliders until they line
      up, check the 🔗 box on each in the Layers list, and hit **Combine
      Checked into One** — it fuses them into a single mesh (each piece
      keeps its own material) that you can then Auto-Rig or export as one
      object, instead of several loosely-aligned layers.
  - *Eyes*: sclera + iris + pupil, plus an eyelid that actually closes over
    the eyeball — a real geometric blink (not a texture swap), triggered
    automatically on a randomized 2-6s timer, or on demand with **Blink
    Now**. Iris color is adjustable and parented rigidly to the head bone.
  - *Mouth*: upper/lower lip + a dark cavity behind them. Four expressions
    (Neutral/Smile/Frown/Open) pose the jaw and lip width; **Talk** drives
    the jaw with a continuous procedural open/close motion instead of a
    fixed shape, for a placeholder talking animation. Lip color adjustable.
  - Every item — **including the built-in Body itself** — is a *layer*:
    toggle visibility, recolor (where it makes sense), or remove it
    independently. Remove Body if you want to work with only your own
    imported/auto-rigged character; the skeleton (and anything bound to
    it) keeps working exactly the same without it.
- **Create tab** — basic modeling, not a Blender-equivalent mesh editor:
  - *Add primitive*: Box, Sphere, Cylinder, Cone, Torus, or Plane — a new
    object dropped in front of the character, ready to shape and texture.
  - Tap **✏️ Edit** on any layer (a primitive, an import, or the body/
    clothing/hair itself) to select it here. Position/rotation/scale
    sliders move the whole object and work on anything. **Texture**
    uploads an image file and applies it as the object's map (color
    picker still works alongside it); **Sculpt** lets you drag directly on
    the object to push or pull its surface with a falloff brush — a real
    vertex edit that survives export, not a shader effect.
  - Sculpt only works on non-rigged objects (primitives and plain
    imports): raycasting against a skinned mesh in three.js hits its
    unposed bind pose, not what's on screen, so touch coordinates would
    land in the wrong place on the body/clothing/an auto-rigged import.
    Texture, color, and transform still work on those — sculpting just
    isn't offered for them (the button explains why if you try).
- **Animate tab**: scrub the timeline, pose the character, tap **+
  Keyframe Here** to record that pose at that time, and repeat at another
  time. **Play** slerps between keyframes for a smooth loopable animation.
  Tap a keyframe chip to jump back to it for editing, or delete it.
- **File tab**: save/load the current pose (stored in the browser), and
  export:
  - **.glb** — everything (body, clothing, hair, eyes, imports, and any
    keyframed animation) in one file, full rig and skin weights intact.
    This is what Unity (via glTFast or UnityGLTF), Unreal (native glTF
    import), Blender, and most modern game/3D tools read directly.
  - **.obj** — a static snapshot of the current pose's mesh only. No bones,
    no skinning, no animation (the OBJ format has no concept of either) —
    useful only where a tool insists on OBJ.
  - **FBX** is deliberately *not* a button here. There's no dependable
    pure-JS way to write a skinned FBX — getting the deformer/cluster/pose
    structure wrong produces a file that silently fails or corrupts in
    Unity/Maya, which is worse than not offering it. The path that actually
    works: export `.glb` above, open it in free Blender, then
    *File → Export → FBX* — one click, and it fully preserves bones, skin
    weights, and animation.

  (The export captures the current pose/physics state as a snapshot — the
  hem/hair/blink physics is a viewer-time effect of this app, not something
  baked into the file.)

  Both export buttons show the resulting file size in the toast, and both
  only include *visible* layers — hide or remove anything you don't want
  in the file (the default Body included) before exporting. Three things
  keep exports from ballooning in size: hidden/removed layers are actually
  excluded (an earlier bug in the vendored OBJ exporter ignored visibility
  entirely and wrote every vertex coordinate at full float64 precision —
  both are now patched), and any texture on an imported model is capped at
  1024px on its longest side, since a single unoptimized 4K PBR texture
  can re-encode to 10+ MB in a glTF (which stores images as lossless PNG).

## Project layout

- `index.html` — page shell and touch UI
- `css/style.css` — mobile layout/styling
- `js/rig-data.js` — the skeleton definition (bone positions, hierarchy, pose presets, dynamic/physics bones)
- `js/rig-build.js` — builds the `THREE.Skeleton` + skinned body mesh from that data
- `js/clothing.js` — clothing pieces (shirt/pants/shoes/hat) bound to the same skeleton
- `js/cloth-physics.js` — the hem/cuff dangler-bone spring simulation
- `js/hair.js` — per-strand hair generator + pendulum-spring physics
- `js/eyes.js` — sclera/iris/pupil + eyelid blink simulation
- `js/mouth.js` — lips + cavity, expression presets, and a procedural talk animation
- `js/auto-rig.js` — binds an arbitrary imported mesh onto the skeleton by nearest-bone weighting, with clothing (hem-sway) and hair (head-sway) variants that hook into the same physics as the built-in versions
- `js/importer.js` — loads `.glb`/`.gltf`/`.obj`/`.stl` files, downscales oversized textures
- `js/combine.js` — fuses several mesh layers into one object (multi-material groups preserved)
- `js/primitives.js` — box/sphere/cylinder/cone/torus/plane mesh generators
- `js/sculpt.js` — the push/pull vertex-displacement brush
- `js/bones-viz.js` — the Blender-style bone gizmo overlay
- `js/animation.js` — whole-pose keyframes + slerp playback + `AnimationClip` export
- `js/app.js` — scene setup, touch controls, layers registry, UI wiring, export
- `js/vendor/` — vendored Three.js build + addons (no CDN dependency)
- `android/` — the Capacitor Android project (native APK wrapper)
- `www/` — generated mirror of the web app used by the Android build (not committed; regenerated by `npm run sync-www`)

## Tested with real assets

Beyond the built-in test suite, the import/auto-rig path has been verified
against real, professionally-authored glTF models from Khronos's official
sample-asset repository (not just placeholder test geometry): **CesiumMan**
(a rigged, skinned, animated humanoid) auto-rigged cleanly onto the
skeleton, and **Fox** attached as a rigid prop — both rendered correctly
with zero console errors, alongside the full clothing/hair/eyes/mouth
layer stack and a keyframed animation, in one combined `.glb`/`.obj`
export.

## Honest limits (not real Blender features, on purpose)

- Cloth and hair physics are lightweight spring/pendulum approximations
  (the same trick real-time games use for jiggle/dynamic bones) — not a
  full constraint-based cloth solver with self-collision, and not a hair
  system with per-strand collision against the body.
- Auto-rig weights an imported mesh by distance to the nearest 1-2 bones;
  it doesn't hand-paint weights or account for mesh topology, so unusual
  proportions may need manual touch-up in Blender after export.
- Modeling is intentionally basic: primitives + a single push/pull sculpt
  brush. No extrude, loop cuts, boolean ops, retopology, multi-resolution
  sculpting, or UV editing — this is a rigging tool with just enough
  modeling to make and shape simple props, not a modeler.
- The Android build is debug-signed and uses Capacitor's default icon —
  fine for sideloading, not yet Play-Store-ready.

## Possible next steps

- Edit mode to reshape the rest-pose skeleton (move joints, resize limbs) to fit a custom body
- Inverse kinematics (drag a hand/foot and let the arm/leg follow)
- A proper cloth solver (constraint-based, with self/body collision)
- Per-bone (rather than whole-pose) keyframe tracks, and easing curves
- Custom app icon/splash + release signing for Play Store distribution
