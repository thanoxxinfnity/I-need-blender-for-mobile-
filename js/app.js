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
  controls.minDistance = 0.6;
  controls.maxDistance = 8;
  controls.update();

  // ---------- Character ----------
  const character = buildCharacter();
  scene.add(character.mesh);

  const restRotations = {}; // name -> {x,y,z} radians, bind pose (all zero here)
  character.bones.forEach((b) => { restRotations[b.name] = { x: 0, y: 0, z: 0 }; });

  // joint markers for tap-to-select
  const markerGeo = new THREE.SphereGeometry(1, 8, 6);
  const markerMat = new THREE.MeshBasicMaterial({ color: 0x4fd1ff, depthTest: false, transparent: true, opacity: 0.85 });
  const markers = {};
  const markerGroup = new THREE.Group();
  scene.add(markerGroup);
  character.bones.forEach((b) => {
    const m = new THREE.Mesh(markerGeo, markerMat.clone());
    const scale = b.name === 'hips' ? 0.02 : 0.012;
    m.scale.setScalar(scale);
    m.userData.boneName = b.name;
    m.renderOrder = 999;
    markers[b.name] = m;
    markerGroup.add(m);
  });
  function updateMarkers() {
    character.bones.forEach((b) => {
      const p = new THREE.Vector3();
      b.getWorldPosition(p);
      markers[b.name].position.copy(p);
    });
  }

  let jointsVisible = true;
  function setJointsVisible(v) {
    jointsVisible = v;
    markerGroup.visible = v;
  }

  // ---------- Bone tree UI ----------
  const boneTreeEl = document.getElementById('boneTree');
  const defs = RIG_BONE_DEFS;
  const childrenOf = {};
  defs.forEach((d) => {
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
    raycaster.params.Mesh = { threshold: 0.02 };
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
    // Copy every .L bone's rotation to its .R counterpart, mirrored.
    character.bones.forEach((b) => {
      if (b.name.includes('.L')) {
        const rName = b.name.replace('.L', '.R');
        const rBone = character.boneByName[rName];
        if (rBone) {
          rBone.rotation.set(b.rotation.x, -b.rotation.y, -b.rotation.z);
        }
      }
    });
    refreshSliders();
  });

  // ---------- Save / Load / Export ----------
  function serializePose() {
    const out = {};
    character.bones.forEach((b) => {
      out[b.name] = [b.rotation.x, b.rotation.y, b.rotation.z];
    });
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

  document.getElementById('exportGlb').addEventListener('click', () => {
    try {
      const exporter = new THREE.GLTFExporter();
      exporter.parse(
        character.mesh,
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
          flash('Exported rigged-character.glb');
        },
        { binary: true }
      );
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

  // ---------- Loop ----------
  resize();
  function animate() {
    requestAnimationFrame(animate);
    controls.update();
    updateMarkers();
    renderer.render(scene, camera);
  }
  animate();
})();
