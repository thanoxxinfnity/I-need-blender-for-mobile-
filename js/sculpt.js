// A basic push/pull sculpt brush: displaces every vertex within
// `brushSize` of the touch point along its own normal, with a smooth
// falloff toward the brush edge. This is a real, direct mesh edit (not a
// shader trick) — the geometry's actual vertex data changes and survives
// export. It's deliberately not Blender's full sculpt toolset (no multi-
// resolution, no brush types beyond push/pull, no dynamic topology).
//
// Restricted to plain (non-skinned) meshes: raycasting against a
// SkinnedMesh in three.js hits the unposed bind-pose geometry, not the
// visually deformed mesh, so touch coordinates would land in the wrong
// place on anything bound to the skeleton.

(function (global) {
  const v = new THREE.Vector3();
  const nrm = new THREE.Vector3();

  function applySculpt(mesh, worldPoint, brushSizeWorld, strength, pull) {
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const normal = geo.attributes.normal;
    if (!pos || !normal) return;

    const localPoint = mesh.worldToLocal(worldPoint.clone());
    const avgScale = (Math.abs(mesh.scale.x) + Math.abs(mesh.scale.y) + Math.abs(mesh.scale.z)) / 3 || 1;
    const brushSize = brushSizeWorld / avgScale;
    const dir = pull ? 1 : -1; // pull = outward along normal, push = inward

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const d = v.distanceTo(localPoint);
      if (d > brushSize) continue;
      const falloff = 1 - d / brushSize;
      nrm.fromBufferAttribute(normal, i);
      v.addScaledVector(nrm, dir * strength * falloff * falloff);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }

  global.applySculpt = applySculpt;
})(window);
