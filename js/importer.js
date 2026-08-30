// Loads a user-supplied model file (.glb/.gltf/.obj/.stl) into a THREE
// object so it can be attached to a bone as a rigid prop/accessory layer.
// This is a rigid attachment (like a hat or a sword), not an auto-rig of
// the imported mesh onto our skeleton — arbitrary meshes have no bone data
// of their own to map, so exact per-vertex re-skinning isn't attempted.

(function (global) {
  function normalizeImportScale(object3d, targetSize) {
    const box = new THREE.Box3().setFromObject(object3d);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = targetSize / maxDim;
    object3d.scale.setScalar(scale);
    return scale;
  }

  const MAP_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'bumpMap', 'alphaMap'];

  // Downscales any texture over maxSize px. A single unoptimized 4K PBR
  // texture can re-encode to 10+ MB when exported to glTF (which writes
  // images as lossless PNG) — this is the single biggest lever against
  // bloated exports from imported models, so it runs on every import.
  function downscaleTexture(texture, maxSize) {
    const img = texture.image;
    if (!img || !img.width || Math.max(img.width, img.height) <= maxSize) return texture;
    const scale = maxSize / Math.max(img.width, img.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const resized = texture.clone();
    resized.image = canvas;
    resized.needsUpdate = true;
    return resized;
  }

  function optimizeImportedTextures(object3d, maxSize) {
    const seen = new Map(); // original texture -> downscaled texture (dedupe shared textures)
    object3d.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach((mat) => {
        MAP_SLOTS.forEach((slot) => {
          const tex = mat[slot];
          if (!tex || !tex.isTexture) return;
          if (!seen.has(tex)) seen.set(tex, downscaleTexture(tex, maxSize));
          const resized = seen.get(tex);
          if (resized !== tex) {
            mat[slot] = resized;
            mat.needsUpdate = true;
          }
        });
      });
    });
    seen.forEach((resized, original) => { if (resized !== original) original.dispose(); });
  }

  function loadModelFile(file) {
    return new Promise((resolve, reject) => {
      const ext = file.name.split('.').pop().toLowerCase();
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error || new Error('File read failed'));

      if (ext === 'glb' || ext === 'gltf') {
        reader.onload = () => {
          const loader = new THREE.GLTFLoader();
          loader.parse(
            reader.result, '',
            (gltf) => resolve(gltf.scene),
            (err) => reject(err)
          );
        };
        reader.readAsArrayBuffer(file);
      } else if (ext === 'obj') {
        reader.onload = () => {
          try {
            resolve(new THREE.OBJLoader().parse(reader.result));
          } catch (e) { reject(e); }
        };
        reader.readAsText(file);
      } else if (ext === 'stl') {
        reader.onload = () => {
          try {
            const geo = new THREE.STLLoader().parse(reader.result);
            geo.computeVertexNormals();
            const mat = new THREE.MeshStandardMaterial({ color: 0x9aa2b1, roughness: 0.7 });
            resolve(new THREE.Mesh(geo, mat));
          } catch (e) { reject(e); }
        };
        reader.readAsArrayBuffer(file);
      } else {
        reject(new Error('Unsupported format .' + ext + ' — use .glb, .gltf, .obj or .stl'));
      }
    });
  }

  global.loadModelFile = loadModelFile;
  global.normalizeImportScale = normalizeImportScale;
  global.optimizeImportedTextures = optimizeImportedTextures;
})(window);
