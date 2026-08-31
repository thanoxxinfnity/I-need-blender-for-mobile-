(function () {
  const canvasWrap = document.getElementById('viewport');

  // ---------- Scene ----------
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b1e24);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 100);
  camera.position.set(1.6, 1.5, 2.4);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  canvasWrap.appendChild(renderer.domElement);

  function resize() {
    const w = canvasWrap.clientWidth;
    const h = canvasWrap.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', resize);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x30302a, 0.9);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xffffff, 1.4);
  dir.position.set(2, 4, 3);
  dir.castShadow = true;
  dir.shadow.mapSize.set(1024, 1024);
  scene.add(dir);

  const grid = new THREE.GridHelper(4, 16, 0x555a66, 0x33363f);
  scene.add(grid);
  const groundGeo = new THREE.PlaneGeometry(4, 4);
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x22252c, roughness: 1 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.0, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.1;
  controls.minDistance = 0.3;
  controls.maxDistance = 8;
  controls.update();

  // ---------- Character + layers ----------
  const character = buildCharacter();
  const characterGroup = new THREE.Group();
  // The skeleton (rootBone) is added independently of the body mesh, so
  // clothing/hair/eyes/mouth/imports keep working even if Body is removed.
  characterGroup.add(character.rootBone);
  characterGroup.add(character.mesh);
  scene.add(characterGroup);

  let layerSeq = 0;
  const nextId = () => 'layer' + (layerSeq++);
  const layers = [{
    id: nextId(), name: 'Body', kind: 'body', object3D: character.mesh,
    removable: true, colorable: true, material: character.mesh.material,
  }];
  let hairLayer = null;

  // ---------- Bone visualization (Blender-style diamonds + joint dots) ----------
  const boneViz = buildBoneViz(character);
  scene.add(boneViz.group);

  const markerGeo = new THREE.SphereGeometry(1, 8, 6);
  const markerMat = new THREE.MeshBasicMaterial({ color: 0x4fd1ff, depthTest: false, transparent: true, opacity: 0.85 });
  const markers = {};
  const markerGroup = new THREE.Group();
  scene.add(markerGroup);
  character.bones.forEach((b) => {
    if (character.defByName[b.name].dynamic) return;
    const m = new THREE.Mesh(markerGeo, markerMat.clone());
    m.scale.setScalar(b.name === 'hips' ? 0.02 : 0.012);
    m.userData.boneName = b.name;
    m.renderOrder = 999;
    markers[b.name] = m;
    markerGroup.add(m);
  });
  const markerTmpV = new THREE.Vector3();
  function updateMarkers() {
    character.bones.forEach((b) => {
      if (!markers[b.name]) return;
      b.getWorldPosition(markerTmpV);
      markers[b.name].position.copy(markerTmpV);
    });
  }

  let jointsVisible = true;
  function setJointsVisible(v) {
    jointsVisible = v;
    markerGroup.visible = v;
    boneViz.group.visible = v;
  }

  // ---------- Bone tree UI ----------
  const boneTreeEl = document.getElementById('boneTree');
  const defs = RIG_BONE_DEFS;
  const childrenOf = {};
  defs.forEach((d) => {
    if (d.dynamic) return; // physics-driven, not hand-posable
    const key = d.parent || '__root__';
    (childrenOf[key] = childrenOf[key] || []).push(d.name);
  });

  function labelFor(name) {
    return name.replace(/\.(L|R)\.(\d)$/, ' $1 #$2').replace(/\.(L|R)$/, ' ($1)').replace(/\./g, ' ');
  }

  function renderTree(name, depth, container) {
    const row = document.createElement('div');
    row.className = 'bone-row';
    row.style.paddingLeft = (depth * 14) + 'px';
    row.textContent = labelFor(name);
    row.dataset.bone = name;
    row.addEventListener('click', () => selectBone(name));
    container.appendChild(row);
    (childrenOf[name] || []).forEach((c) => renderTree(c, depth + 1, container));
  }
  (childrenOf['__root__'] || []).forEach((n) => renderTree(n, 0, boneTreeEl));

  // ---------- Selection + pose controls ----------
  let selected = null;
  const nameEl = document.getElementById('selectedName');
  const sliderX = document.getElementById('rotX');
  const sliderY = document.getElementById('rotY');
  const sliderZ = document.getElementById('rotZ');
  const valX = document.getElementById('valX');
  const valY = document.getElementById('valY');
  const valZ = document.getElementById('valZ');

  function selectBone(name) {
    selected = character.boneByName[name];
    nameEl.textContent = labelFor(name);
    document.querySelectorAll('.bone-row').forEach((r) => r.classList.toggle('active', r.dataset.bone === name));
    Object.values(markers).forEach((m) => m.material.color.setHex(0x4fd1ff));
    if (markers[name]) markers[name].material.color.setHex(0xff5c5c);
    boneViz.setSelected(name);
    refreshSliders();
    setTab('pose');
  }

  function refreshSliders() {
    if (!selected) return;
    const deg = (r) => Math.round(THREE.MathUtils.radToDeg(r));
    sliderX.value = deg(selected.rotation.x);
    sliderY.value = deg(selected.rotation.y);
    sliderZ.value = deg(selected.rotation.z);
    valX.textContent = sliderX.value + '°';
    valY.textContent = sliderY.value + '°';
    valZ.textContent = sliderZ.value + '°';
  }

  function wireSlider(slider, valSpan, axis) {
    slider.addEventListener('input', () => {
      if (!selected) return;
      selected.rotation[axis] = THREE.MathUtils.degToRad(parseFloat(slider.value));
      valSpan.textContent = slider.value + '°';
    });
  }
  wireSlider(sliderX, valX, 'x');
  wireSlider(sliderY, valY, 'y');
  wireSlider(sliderZ, valZ, 'z');

  document.getElementById('resetBone').addEventListener('click', () => {
    if (!selected) return;
    selected.rotation.set(0, 0, 0);
    refreshSliders();
  });

  document.getElementById('resetAll').addEventListener('click', () => {
    character.bones.forEach((b) => b.rotation.set(0, 0, 0));
    refreshSliders();
  });

  // ---------- Tap-to-select in 3D ----------
  const raycaster = new THREE.Raycaster();
  const dom = renderer.domElement;
  let downX = 0, downY = 0, downT = 0;
  dom.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; downT = Date.now(); });
  dom.addEventListener('pointerup', (e) => {
    const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (dist > 8 || Date.now() - downT > 450 || !jointsVisible) return;
    const rect = dom.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(markerGroup.children, false);
    if (hits.length) selectBone(hits[0].object.userData.boneName);
  });

  // ---------- Tabs ----------
  function setTab(tab) {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tab));
  }
  document.querySelectorAll('.tab-btn').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));

  document.getElementById('togglePanel').addEventListener('click', () => {
    document.getElementById('panel').classList.toggle('collapsed');
    // the panel's height animates (CSS transition), so the viewport only
    // reaches its final size after it finishes — resize once it does.
    setTimeout(resize, 220);
  });

  document.getElementById('toggleJoints').addEventListener('click', (e) => {
    setJointsVisible(!jointsVisible);
    e.target.classList.toggle('active', jointsVisible);
  });

  // ---------- Presets ----------
  function applyPreset(map) {
    Object.entries(map).forEach(([name, rot]) => {
      const b = character.boneByName[name];
      if (!b) return;
      b.rotation.set(
        THREE.MathUtils.degToRad(rot.x || 0),
        THREE.MathUtils.degToRad(rot.y || 0),
        THREE.MathUtils.degToRad(rot.z || 0)
      );
    });
    refreshSliders();
  }

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.preset;
      const side = btn.dataset.side || 'L';
      if (key === 'tpose') { character.bones.forEach((b) => b.rotation.set(0, 0, 0)); refreshSliders(); return; }
      if (key === 'wave') { applyPreset(RIG_PRESETS.wave(side)); return; }
      applyPreset(RIG_PRESETS[key](side));
    });
  });

  document.getElementById('mirrorPose').addEventListener('click', () => {
    character.bones.forEach((b) => {
      if (b.name.includes('.L')) {
        const rBone = character.boneByName[b.name.replace('.L', '.R')];
        if (rBone) rBone.rotation.set(b.rotation.x, -b.rotation.y, -b.rotation.z);
      }
    });
    refreshSliders();
  });

  // ---------- Layers ----------
  function renderLayers() {
    const el = document.getElementById('layersList');
    el.innerHTML = '';
    layers.forEach((layer) => {
      const row = document.createElement('div');
      row.className = 'layer-row';

      const label = document.createElement('div');
      label.className = 'layer-name';
      label.textContent = layer.name;
      row.appendChild(label);

      const vis = document.createElement('input');
      vis.type = 'checkbox';
      vis.checked = layer.object3D.visible;
      vis.title = 'Visible';
      vis.addEventListener('change', () => { layer.object3D.visible = vis.checked; });
      row.appendChild(vis);

      if (layer.colorable && layer.material) {
        const color = document.createElement('input');
        color.type = 'color';
        color.value = '#' + layer.material.color.getHexString();
        color.addEventListener('input', () => layer.material.color.set(color.value));
        row.appendChild(color);
      }

      if (layer.kind === 'primitive' || layer.kind === 'import') {
        const combine = document.createElement('input');
        combine.type = 'checkbox';
        combine.title = 'Select for Combine';
        combine.checked = !!layer.combineSelected;
        combine.addEventListener('change', () => { layer.combineSelected = combine.checked; });
        row.appendChild(document.createTextNode('🔗'));
        row.appendChild(combine);
      }

      const edit = document.createElement('button');
      edit.textContent = '✏️ Edit';
      edit.addEventListener('click', () => selectActiveLayer(layer));
      row.appendChild(edit);

      if (layer.removable) {
        const rm = document.createElement('button');
        rm.textContent = 'Remove';
        rm.addEventListener('click', () => removeLayer(layer.id));
        row.appendChild(rm);
      }
      el.appendChild(row);
    });
  }

  function disposeObject3D(root) {
    root.traverse((node) => {
      if (node.geometry) node.geometry.dispose();
      if (node.material) {
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        mats.forEach((mat) => {
          ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'bumpMap', 'alphaMap']
            .forEach((slot) => { if (mat[slot]) mat[slot].dispose(); });
          mat.dispose();
        });
      }
    });
  }

  function removeLayer(id) {
    const idx = layers.findIndex((l) => l.id === id);
    if (idx < 0) return;
    const layer = layers[idx];
    if (layer.object3D.parent) layer.object3D.parent.remove(layer.object3D);
    disposeObject3D(layer.object3D);
    if (layer === hairLayer) hairLayer = null;
    if (layer === eyesLayer) eyesLayer = null;
    if (layer === mouthLayer) mouthLayer = null;
    layers.splice(idx, 1);
    renderLayers();
  }

  document.querySelectorAll('[data-clothing]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.clothing;
      const item = buildClothingItem(kind, character.skeleton);
      characterGroup.add(item.mesh);
      layers.push({
        id: nextId(), name: item.label, kind: 'clothing', object3D: item.mesh,
        removable: true, colorable: true, material: item.mesh.material,
      });
      renderLayers();
      flash(item.label + ' added');
    });
  });

  // ---------- Hair ----------
  let hairStyle = 'short';
  document.querySelectorAll('[data-hairstyle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      hairStyle = btn.dataset.hairstyle;
      document.querySelectorAll('[data-hairstyle]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });
  const hairLength = document.getElementById('hairLength');
  const hairDensity = document.getElementById('hairDensity');
  const hairColor = document.getElementById('hairColor');
  hairLength.addEventListener('input', () => { document.getElementById('hairLengthVal').textContent = hairLength.value; });
  hairDensity.addEventListener('input', () => { document.getElementById('hairDensityVal').textContent = hairDensity.value; });

  let currentHairState = null; // physics state, advanced each frame in animate()

  function rebuildHair() {
    const hairState = buildHair({
      length: parseFloat(hairLength.value) / 100,
      density: parseInt(hairDensity.value, 10),
      color: hairColor.value,
      style: hairStyle,
    });
    if (hairLayer) {
      characterGroup.remove(hairLayer.object3D);
      disposeObject3D(hairLayer.object3D);
      layers.splice(layers.indexOf(hairLayer), 1);
    }
    characterGroup.add(hairState.group);
    currentHairState = hairState;
    hairLayer = {
      id: nextId(), name: 'Hair', kind: 'hair', object3D: hairState.group,
      removable: true, colorable: true, material: hairState.material,
    };
    layers.push(hairLayer);
    renderLayers();
  }
  document.getElementById('addHair').addEventListener('click', () => { rebuildHair(); flash('Hair updated — it will sway as the head moves'); });
  document.getElementById('removeHair').addEventListener('click', () => {
    if (!hairLayer) { flash('No hair yet'); return; }
    currentHairState = null;
    removeLayer(hairLayer.id);
  });

  // ---------- Eyes ----------
  let eyesLayer = null;
  let currentEyeState = null; // blink timer state, advanced each frame in animate()
  const eyeColorInput = document.getElementById('eyeColor');

  function rebuildEyes() {
    const eyeState = buildEyes({ irisColor: eyeColorInput.value });
    const head = character.boneByName.head;
    if (eyesLayer) {
      head.remove(eyesLayer.object3D);
      disposeObject3D(eyesLayer.object3D);
      layers.splice(layers.indexOf(eyesLayer), 1);
    }
    head.add(eyeState.group);
    currentEyeState = eyeState;
    eyesLayer = {
      id: nextId(), name: 'Eyes', kind: 'eyes', object3D: eyeState.group,
      removable: true, colorable: true, material: eyeState.material,
    };
    layers.push(eyesLayer);
    renderLayers();
  }
  document.getElementById('addEyes').addEventListener('click', () => { rebuildEyes(); flash('Eyes added — they blink on their own'); });
  document.getElementById('blinkNow').addEventListener('click', () => {
    if (!currentEyeState) { flash('Add eyes first'); return; }
    triggerBlink(currentEyeState);
  });
  document.getElementById('removeEyes').addEventListener('click', () => {
    if (!eyesLayer) { flash('No eyes yet'); return; }
    currentEyeState = null;
    removeLayer(eyesLayer.id);
  });

  // ---------- Mouth ----------
  let mouthLayer = null;
  let currentMouthState = null;
  const mouthColorInput = document.getElementById('mouthColor');

  function rebuildMouth() {
    const mouthState = buildMouth({ lipColor: mouthColorInput.value });
    const head = character.boneByName.head;
    if (mouthLayer) {
      head.remove(mouthLayer.object3D);
      disposeObject3D(mouthLayer.object3D);
      layers.splice(layers.indexOf(mouthLayer), 1);
    }
    head.add(mouthState.group);
    currentMouthState = mouthState;
    mouthLayer = {
      id: nextId(), name: 'Mouth', kind: 'mouth', object3D: mouthState.group,
      removable: true, colorable: true, material: mouthState.material,
    };
    layers.push(mouthLayer);
    renderLayers();
  }
  document.getElementById('addMouth').addEventListener('click', () => { rebuildMouth(); flash('Mouth added'); });
  document.getElementById('removeMouth').addEventListener('click', () => {
    if (!mouthLayer) { flash('No mouth yet'); return; }
    currentMouthState = null;
    removeLayer(mouthLayer.id);
  });

  document.querySelectorAll('[data-expression]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!currentMouthState) { flash('Add a mouth first'); return; }
      setExpression(currentMouthState, btn.dataset.expression);
      document.querySelectorAll('[data-expression]').forEach((b) => b.classList.toggle('active', b === btn));
      talkBtn.textContent = '🗣 Talk: Off';
    });
  });

  const talkBtn = document.getElementById('toggleTalk');
  talkBtn.addEventListener('click', () => {
    if (!currentMouthState) { flash('Add a mouth first'); return; }
    const on = !currentMouthState.talking;
    setTalking(currentMouthState, on);
    talkBtn.textContent = on ? '🗣 Talk: On' : '🗣 Talk: Off';
  });

  // ---------- Import + auto-rig ----------
  const attachBoneSelect = document.getElementById('attachBone');
  RIG_BONE_DEFS.filter((d) => !d.dynamic).forEach((d) => {
    const opt = document.createElement('option');
    opt.value = d.name;
    opt.textContent = labelFor(d.name);
    attachBoneSelect.appendChild(opt);
  });
  attachBoneSelect.value = 'hips';

  const importControls = document.getElementById('importControls');
  const importScale = document.getElementById('importScale');
  const importPosX = document.getElementById('importPosX');
  const importOffsetY = document.getElementById('importOffsetY');
  const importPosZ = document.getElementById('importPosZ');
  const importRotX = document.getElementById('importRotX');
  const importRotY = document.getElementById('importRotY');
  const importRotZ = document.getElementById('importRotZ');
  const importSliders = {
    importScale: document.getElementById('importScaleVal'),
    importPosX: document.getElementById('importPosXVal'),
    importOffsetY: document.getElementById('importOffsetYVal'),
    importPosZ: document.getElementById('importPosZVal'),
    importRotX: document.getElementById('importRotXVal'),
    importRotY: document.getElementById('importRotYVal'),
    importRotZ: document.getElementById('importRotZVal'),
  };
  let pendingImport = null; // { object3D, layer, baseScale }

  // Re-centers/grounds the object at its CURRENT scale+rotation (both change
  // its bounding box), then adds whatever manual X/Y/Z nudge is dialed in.
  // Recomputing this on every slider change — not just once at import — is
  // what keeps an off-center source model's own geometry pivot from making
  // it appear to drift sideways whenever scale or rotation is adjusted.
  function applyPendingImportTransform() {
    if (!pendingImport) return;
    const obj = pendingImport.object3D;
    const scale = pendingImport.baseScale * (parseFloat(importScale.value) / 100);
    obj.scale.setScalar(scale);
    obj.rotation.set(
      THREE.MathUtils.degToRad(parseFloat(importRotX.value)),
      THREE.MathUtils.degToRad(parseFloat(importRotY.value)),
      THREE.MathUtils.degToRad(parseFloat(importRotZ.value))
    );
    obj.position.set(0, 0, 0);
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const center = box.getCenter(new THREE.Vector3());
    obj.position.set(
      -center.x + parseFloat(importPosX.value) / 100,
      -box.min.y + parseFloat(importOffsetY.value) / 100,
      -center.z + parseFloat(importPosZ.value) / 100
    );
  }
  [importScale, importPosX, importOffsetY, importPosZ, importRotX, importRotY, importRotZ].forEach((slider) => {
    slider.addEventListener('input', () => {
      const suffix = slider === importScale ? '%' : (slider === importRotX || slider === importRotY || slider === importRotZ ? '°' : '');
      importSliders[slider.id].textContent = slider.value + suffix;
      applyPendingImportTransform();
    });
  });

  document.getElementById('reCenterImportBtn').addEventListener('click', () => {
    if (!pendingImport) return;
    importPosX.value = 0; importSliders.importPosX.textContent = '0';
    importOffsetY.value = 0; importSliders.importOffsetY.textContent = '0';
    importPosZ.value = 0; importSliders.importPosZ.textContent = '0';
    applyPendingImportTransform();
    flash('Re-centered and grounded');
  });

  document.getElementById('importFile').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    flash('Loading ' + file.name + '…');
    loadModelFile(file).then((obj) => {
      optimizeImportedTextures(obj, 1024); // caps runaway export size from large source textures
      const baseScale = normalizeImportScale(obj, 1.7);
      obj.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
      characterGroup.add(obj);
      const layer = {
        id: nextId(), name: file.name.replace(/\.[^.]+$/, ''), kind: 'import', object3D: obj,
        removable: true, colorable: false, material: null,
      };
      layers.push(layer);
      pendingImport = { object3D: obj, layer, baseScale };
      importScale.value = 100;
      [importPosX, importOffsetY, importPosZ, importRotX, importRotY, importRotZ].forEach((s) => { s.value = 0; });
      Object.entries(importSliders).forEach(([id, el]) => {
        const slider = document.getElementById(id);
        el.textContent = slider.value + (id === 'importScale' ? '%' : (id.startsWith('importRot') ? '°' : ''));
      });
      applyPendingImportTransform(); // auto-center + ground immediately
      importControls.style.display = '';
      renderLayers();
      flash('Imported and centered — adjust if needed, then Auto-Rig or Attach');
    }).catch((err) => {
      console.error(err);
      flash('Import failed: ' + err.message);
    });
    e.target.value = '';
  });

  function finishPendingImportAsSkinned(skinFn, nameSuffix, successMsg, hideBody) {
    if (!pendingImport) { flash('Import a model first'); return; }
    try {
      const skinned = skinFn(pendingImport.object3D, character);
      characterGroup.remove(pendingImport.object3D);
      characterGroup.add(skinned);
      pendingImport.layer.object3D = skinned;
      pendingImport.layer.name += nameSuffix;
      let msg = successMsg;
      if (hideBody) {
        const bodyLayer = layers.find((l) => l.kind === 'body');
        if (bodyLayer && bodyLayer.object3D.visible) {
          bodyLayer.object3D.visible = false;
          msg += ' — hid the default Body so they don\'t overlap (toggle it back on in Layers if you want it)';
        }
      }
      renderLayers();
      importControls.style.display = 'none';
      pendingImport = null;
      flash(msg);
    } catch (err) {
      console.error(err);
      flash('Failed: ' + err.message);
    }
  }

  document.getElementById('autoRigBtn').addEventListener('click', () => {
    finishPendingImportAsSkinned(
      (obj, char) => autoRigObject(obj, char),
      ' (rigged)',
      'Auto-rigged to the skeleton — pose it from the Bones tab',
      true
    );
  });

  document.getElementById('autoRigClothBtn').addEventListener('click', () => {
    finishPendingImportAsSkinned(
      (obj, char) => autoRigObject(obj, char, { clothSway: true }),
      ' (clothing)',
      'Attached as clothing — the hem will sway with body motion'
    );
  });

  document.getElementById('autoRigHairBtn').addEventListener('click', () => {
    finishPendingImportAsSkinned(
      autoRigAsHair,
      ' (hair)',
      'Attached as hair — it will sway when the head moves'
    );
  });

  document.getElementById('attachBoneBtn').addEventListener('click', () => {
    if (!pendingImport) { flash('Import a model first'); return; }
    const boneName = attachBoneSelect.value;
    const bone = character.boneByName[boneName];
    const obj = pendingImport.object3D;
    characterGroup.remove(obj);
    bone.add(obj);
    obj.position.set(0, 0, 0);
    importControls.style.display = 'none';
    pendingImport = null;
    renderLayers();
    flash('Attached to ' + labelFor(boneName) + ' as a rigid prop');
  });

  // ---------- Create: primitives, transform, texture, sculpt ----------
  let activeLayer = null;

  document.querySelectorAll('[data-primitive]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.primitive;
      const { mesh, label } = buildPrimitive(kind);
      mesh.position.set(0, 1.0, 0.55); // in front of the character, easy to find
      characterGroup.add(mesh);
      const layer = {
        id: nextId(), name: label, kind: 'primitive', object3D: mesh,
        removable: true, colorable: true, material: mesh.material,
      };
      layers.push(layer);
      renderLayers();
      selectActiveLayer(layer);
      flash(label + ' added — edit it below');
    });
  });

  const editingNameEl = document.getElementById('editingName');
  const editControls = document.getElementById('editControls');
  const objPosX = document.getElementById('objPosX');
  const objPosY = document.getElementById('objPosY');
  const objPosZ = document.getElementById('objPosZ');
  const objRotY = document.getElementById('objRotY');
  const objScale = document.getElementById('objScale');
  const objColor = document.getElementById('objColor');

  function isSculptable(layer) {
    let ok = true;
    layer.object3D.traverse((n) => { if (n.isSkinnedMesh) ok = false; });
    return ok;
  }

  function selectActiveLayer(layer) {
    activeLayer = layer;
    editingNameEl.textContent = '— ' + layer.name;
    editControls.style.display = '';
    objPosX.value = layer.object3D.position.x * 100;
    objPosY.value = layer.object3D.position.y * 100;
    objPosZ.value = layer.object3D.position.z * 100;
    objRotY.value = THREE.MathUtils.radToDeg(layer.object3D.rotation.y);
    objScale.value = layer.object3D.scale.x * 100;
    objPosXVal.textContent = objPosX.value;
    objPosYVal.textContent = objPosY.value;
    objPosZVal.textContent = objPosZ.value;
    objRotYVal.textContent = Math.round(objRotY.value) + '°';
    objScaleVal.textContent = Math.round(objScale.value) + '%';
    if (layer.material && layer.material.color) objColor.value = '#' + layer.material.color.getHexString();
    stopSculpt();
    setTab('create');
  }

  const objPosXVal = document.getElementById('objPosXVal');
  const objPosYVal = document.getElementById('objPosYVal');
  const objPosZVal = document.getElementById('objPosZVal');
  const objRotYVal = document.getElementById('objRotYVal');
  const objScaleVal = document.getElementById('objScaleVal');

  objPosX.addEventListener('input', () => { if (!activeLayer) return; activeLayer.object3D.position.x = objPosX.value / 100; objPosXVal.textContent = objPosX.value; });
  objPosY.addEventListener('input', () => { if (!activeLayer) return; activeLayer.object3D.position.y = objPosY.value / 100; objPosYVal.textContent = objPosY.value; });
  objPosZ.addEventListener('input', () => { if (!activeLayer) return; activeLayer.object3D.position.z = objPosZ.value / 100; objPosZVal.textContent = objPosZ.value; });
  objRotY.addEventListener('input', () => {
    if (!activeLayer) return;
    activeLayer.object3D.rotation.y = THREE.MathUtils.degToRad(parseFloat(objRotY.value));
    objRotYVal.textContent = objRotY.value + '°';
  });
  objScale.addEventListener('input', () => {
    if (!activeLayer) return;
    activeLayer.object3D.scale.setScalar(objScale.value / 100);
    objScaleVal.textContent = objScale.value + '%';
  });

  document.getElementById('autoRigSelected').addEventListener('click', () => {
    if (!activeLayer) { flash('Select an object first'); return; }
    if (!isSculptable(activeLayer)) { flash('Already rigged'); return; }
    try {
      const skinned = autoRigObject(activeLayer.object3D, character);
      characterGroup.remove(activeLayer.object3D);
      disposeObject3D(activeLayer.object3D);
      characterGroup.add(skinned);
      activeLayer.object3D = skinned;
      activeLayer.name = activeLayer.name.replace(/ \(rigged\)$/, '') + ' (rigged)';
      renderLayers();
      selectActiveLayer(activeLayer);
      flash('Auto-rigged to the skeleton — pose it from the Bones tab');
    } catch (err) {
      console.error(err);
      flash('Auto-rig failed: ' + err.message);
    }
  });

  function forEachMaterial(layer, fn) {
    layer.object3D.traverse((n) => {
      if (!n.isMesh || !n.material) return;
      (Array.isArray(n.material) ? n.material : [n.material]).forEach(fn);
    });
  }

  objColor.addEventListener('input', () => {
    if (!activeLayer) return;
    forEachMaterial(activeLayer, (mat) => { if (mat.color) mat.color.set(objColor.value); });
  });

  document.getElementById('objTexture').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file || !activeLayer) return;
    const url = URL.createObjectURL(file);
    new THREE.TextureLoader().load(url, (texture) => {
      texture.encoding = THREE.sRGBEncoding;
      forEachMaterial(activeLayer, (mat) => { mat.map = texture; mat.needsUpdate = true; });
      URL.revokeObjectURL(url);
      flash('Texture applied');
    });
    e.target.value = '';
  });

  document.getElementById('clearTexture').addEventListener('click', () => {
    if (!activeLayer) return;
    forEachMaterial(activeLayer, (mat) => { mat.map = null; mat.needsUpdate = true; });
  });

  // ---- Sculpt ----
  let sculptMode = false;
  let sculptPull = true;
  const brushSize = document.getElementById('brushSize');
  const brushStrength = document.getElementById('brushStrength');
  const brushSizeVal = document.getElementById('brushSizeVal');
  const brushStrengthVal = document.getElementById('brushStrengthVal');
  const sculptBtn = document.getElementById('toggleSculpt');

  brushSize.addEventListener('input', () => { brushSizeVal.textContent = (brushSize.value / 100).toFixed(2); });
  brushStrength.addEventListener('input', () => { brushStrengthVal.textContent = (brushStrength.value / 1000).toFixed(3); });

  document.querySelectorAll('[data-sculptdir]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sculptPull = btn.dataset.sculptdir === 'pull';
      document.querySelectorAll('[data-sculptdir]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  function stopSculpt() {
    sculptMode = false;
    controls.enabled = true;
    sculptBtn.textContent = '🖌 Sculpt: Off';
  }

  sculptBtn.addEventListener('click', () => {
    if (!activeLayer) { flash('Select an object first'); return; }
    if (!sculptMode && !isSculptable(activeLayer)) {
      flash('Can\'t sculpt a rigged mesh — try a primitive or plain import');
      return;
    }
    sculptMode = !sculptMode;
    controls.enabled = !sculptMode;
    sculptBtn.textContent = sculptMode ? '🖌 Sculpt: ON (drag the object)' : '🖌 Sculpt: Off';
  });

  document.getElementById('deselectObj').addEventListener('click', () => {
    activeLayer = null;
    stopSculpt();
    editingNameEl.textContent = '(nothing selected — tap Edit on a layer)';
    editControls.style.display = 'none';
  });

  let sculptDragging = false;
  const sculptRaycaster = new THREE.Raycaster();
  function sculptAt(clientX, clientY) {
    if (!sculptMode || !activeLayer) return;
    const rect = dom.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    sculptRaycaster.setFromCamera(ndc, camera);
    const hits = sculptRaycaster.intersectObject(activeLayer.object3D, true);
    if (!hits.length || !hits[0].object.isMesh) return;
    applySculpt(hits[0].object, hits[0].point, brushSize.value / 100, brushStrength.value / 1000, sculptPull);
  }
  dom.addEventListener('pointerdown', (e) => { if (sculptMode) { sculptDragging = true; sculptAt(e.clientX, e.clientY); } });
  dom.addEventListener('pointermove', (e) => { if (sculptMode && sculptDragging) sculptAt(e.clientX, e.clientY); });
  window.addEventListener('pointerup', () => { sculptDragging = false; });

  // ---- Combine multiple pieces into one object ----
  document.getElementById('combineBtn').addEventListener('click', () => {
    const picked = layers.filter((l) => l.combineSelected);
    if (picked.length < 2) { flash('Check 🔗 on at least 2 layers first'); return; }
    try {
      const mesh = combineLayers(picked.map((l) => l.object3D));
      picked.forEach((l) => removeLayer(l.id));
      characterGroup.add(mesh);
      const layer = {
        id: nextId(), name: 'Combined (' + picked.length + ' pieces)', kind: 'primitive', object3D: mesh,
        removable: true, colorable: false, material: null,
      };
      layers.push(layer);
      renderLayers();
      selectActiveLayer(layer);
      flash('Combined into one object — Auto-Rig or export it from here');
    } catch (err) {
      console.error(err);
      flash('Combine failed: ' + err.message);
    }
  });

  renderLayers();

  // ---------- Animation ----------
  const animator = createAnimator(character);
  const animScrubber = document.getElementById('animScrubber');
  const animTimeLabel = document.getElementById('animTimeLabel');
  const keyframeListEl = document.getElementById('keyframeList');
  const playBtn = document.getElementById('playAnim');

  function renderKeyframes() {
    keyframeListEl.innerHTML = '';
    animator.state.keyframes.forEach((k) => {
      const chip = document.createElement('div');
      chip.className = 'chip' + (Math.abs(k.t - animator.state.time) < 0.001 ? ' active' : '');
      const span = document.createElement('span');
      span.textContent = k.t.toFixed(2) + 's';
      span.addEventListener('click', () => {
        animator.state.time = k.t;
        animator.applyPose(k.pose);
        animScrubber.value = k.t;
        animTimeLabel.textContent = k.t.toFixed(1) + 's';
        refreshSliders();
        renderKeyframes();
      });
      chip.appendChild(span);
      const del = document.createElement('button');
      del.textContent = '×';
      del.addEventListener('click', () => { animator.removeKeyframe(k.t); renderKeyframes(); });
      chip.appendChild(del);
      keyframeListEl.appendChild(chip);
    });
  }

  document.getElementById('addKeyframe').addEventListener('click', () => {
    animator.addKeyframe(animator.state.time);
    animScrubber.max = animator.state.duration;
    renderKeyframes();
    flash('Keyframe added at ' + animator.state.time.toFixed(1) + 's');
  });

  animScrubber.addEventListener('input', () => {
    animator.state.playing = false;
    playBtn.textContent = '▶ Play';
    animator.state.time = parseFloat(animScrubber.value);
    animTimeLabel.textContent = animator.state.time.toFixed(1) + 's';
    animator.applyTime(animator.state.time);
    refreshSliders();
    renderKeyframes();
  });

  playBtn.addEventListener('click', () => {
    if (animator.state.keyframes.length < 2) { flash('Add at least 2 keyframes first'); return; }
    animator.state.playing = !animator.state.playing;
    playBtn.textContent = animator.state.playing ? '⏸ Pause' : '▶ Play';
  });

  // ---------- Save / Load / Export ----------
  function serializePose() {
    const out = {};
    character.bones.forEach((b) => { out[b.name] = [b.rotation.x, b.rotation.y, b.rotation.z]; });
    return out;
  }

  document.getElementById('savePose').addEventListener('click', () => {
    localStorage.setItem('mobileRig.pose', JSON.stringify(serializePose()));
    flash('Pose saved');
  });

  document.getElementById('loadPose').addEventListener('click', () => {
    const raw = localStorage.getItem('mobileRig.pose');
    if (!raw) { flash('No saved pose'); return; }
    const data = JSON.parse(raw);
    Object.entries(data).forEach(([name, rot]) => {
      const b = character.boneByName[name];
      if (b) b.rotation.set(rot[0], rot[1], rot[2]);
    });
    refreshSliders();
    flash('Pose loaded');
  });

  function formatBytes(bytes) {
    if (bytes > 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / 1024).toFixed(0) + ' KB';
  }

  document.getElementById('exportGlb').addEventListener('click', () => {
    try {
      const exporter = new THREE.GLTFExporter();
      const clip = animator.buildClip();
      exporter.parse(
        characterGroup,
        (result) => {
          const blob = new Blob([result], { type: 'application/octet-stream' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'rigged-character.glb';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          flash('Exported ' + formatBytes(blob.size) + (clip ? ' with animation' : ''));
        },
        { binary: true, animations: clip ? [clip] : [], onlyVisible: true }
      );
    } catch (err) {
      console.error(err);
      flash('Export failed');
    }
  });

  document.getElementById('exportObj').addEventListener('click', () => {
    try {
      const exporter = new THREE.OBJExporter();
      const text = exporter.parse(characterGroup);
      const blob = new Blob([text], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'rigged-character.obj';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      flash('Exported ' + formatBytes(blob.size) + ' .obj (static mesh, current pose only)');
    } catch (err) {
      console.error(err);
      flash('Export failed');
    }
  });

  let flashTimer = null;
  function flash(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => el.classList.remove('show'), 1600);
  }

  // ---------- Physics: cloth danglers + hair ----------
  const clothPhysics = createClothPhysics(character);

  // ---------- Loop ----------
  resize();
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    if (animator.state.playing) {
      animator.state.time += delta;
      if (animator.state.time > animator.state.duration) animator.state.time -= animator.state.duration;
      animator.applyTime(animator.state.time);
      animScrubber.value = animator.state.time;
      animTimeLabel.textContent = animator.state.time.toFixed(1) + 's';
      refreshSliders();
    }
    clothPhysics.update(delta);
    updateHairPhysics(currentHairState, character.boneByName.head, delta);
    updateEyes(currentEyeState, delta);
    updateMouth(currentMouthState, delta);
    controls.update();
    updateMarkers();
    boneViz.update();
    renderer.render(scene, camera);
  }
  animate();

  window.__rig = {
    character, clothPhysics, camera, controls, layers,
    getHairState: () => currentHairState,
    getEyeState: () => currentEyeState,
    getMouthState: () => currentMouthState,
  };
})();
