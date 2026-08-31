import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

export function exportGlb(object: THREE.Object3D, filename: string) {
  const exporter = new GLTFExporter();
  exporter.parse(
    object,
    (result) => {
      const blob = new Blob([result as ArrayBuffer], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename.endsWith('.glb') ? filename : `${filename}.glb`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },
    (err) => {
      console.error('GLB export failed', err);
      alert('Export failed: ' + (err instanceof Error ? err.message : String(err)));
    },
    { binary: true, includeCustomExtensions: true },
  );
}
