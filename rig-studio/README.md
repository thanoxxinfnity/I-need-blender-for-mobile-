# Rig Studio 🦴

A mobile-friendly, Blender-style 3D rigging tool. Load a `.glb`/`.gltf` model,
fit a humanoid skeleton (spine, head, arms, **full 5-finger hands**, legs and
toes) to it by dragging joints, auto-bind skin weights, pose-test the
deformation, then export the rigged model back out as `.glb`.

Runs entirely in the browser (Three.js + React Three Fiber), works great on
phones (installable as a PWA — "Add to Home Screen"), and also ships as a
native Android app via Capacitor.

## Workflow

1. **Load Model** — pick your `.glb`/`.gltf` (a sample VTuber model is preloaded).
2. **Edit Joints** — a 55-bone humanoid template auto-fits to the model's
   bounding box. Drag any joint (sphere) to line it up with the mesh — works
   with mouse or touch. Use **Auto-Fit** to reset to the bounding-box guess.
3. **Skin & Pose** — binds the mesh to the skeleton (automatic distance-based
   skin weights, like Blender's "Automatic Weights"), then lets you select
   any bone and rotate it with sliders to test the deformation.
4. **Export GLB** — downloads the rigged, skinned model.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build -> dist/
```

## Rebuilding the Android app

The `android/` folder is a Capacitor-generated native project. To produce a
fresh debug APK after changing the web app:

```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```

Requires the Android SDK (cmdline-tools, platform-tools, `platforms;android-34`,
`build-tools;34.0.0`) and a JDK 17+; set `sdk.dir` in `android/local.properties`.

This is a **debug** build (unsigned) meant for sideloading — enable "Install
unknown apps" for your file manager/browser on Android, then open the APK.
For a Play Store release you'd generate a signing key and run
`./gradlew bundleRelease`.
