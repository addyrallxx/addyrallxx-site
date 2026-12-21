// Draw call reduction for the room. The GLBs arrive as over a thousand small meshes; everything that never moves is
// merged per material and per clickable object at load time, with no change to geometry, textures or shading.
// Called once by room-engine.ts while the opening loader covers the page.
import * as THREE from "three";

const SIZES = { position: 3, normal: 3, tangent: 4, uv: 2, uv1: 2, color: 4 } as const;
type Name = keyof typeof SIZES;

/** Merge meshes that share a material into world space, or into the space given by into. Quantized attributes become floats. */
function merge(meshes: THREE.Mesh[], into?: THREE.Matrix4): THREE.BufferGeometry {
  const mat = meshes[0].material as THREE.MeshStandardMaterial;
  const names = (Object.keys(SIZES) as Name[]).filter(n => n === "position" || (n === "color" || n === "tangent" ? meshes.every(m => m.geometry.hasAttribute(n)) && (n !== "color" || mat.vertexColors) : meshes.some(m => m.geometry.hasAttribute(n))));
  const verts = meshes.reduce((s, m) => s + m.geometry.attributes.position.count, 0);
  const tris = meshes.reduce((s, m) => s + (m.geometry.index?.count ?? m.geometry.attributes.position.count), 0);
  const out = Object.fromEntries(names.map(n => [n, new Float32Array(verts * SIZES[n])])) as Record<Name, Float32Array>;
  const index = verts > 65535 ? new Uint32Array(tris) : new Uint16Array(tris);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3(), mw = new THREE.Matrix4();
  let base = 0, at = 0;
  for (const mesh of meshes) {
    const { geometry: geo } = mesh, count = geo.attributes.position.count;
    mw.copy(mesh.matrixWorld);
    if (into) mw.premultiply(into);
    nm.getNormalMatrix(mw);
    for (const n of names) {
      const a = geo.getAttribute(n), size = SIZES[n], arr = out[n];
      if (!a) continue;
      for (let i = 0; i < count; i++) {
        const o = (base + i) * size;
        if (n === "position" || n === "normal" || n === "tangent") {
          v.set(a.getX(i), a.getY(i), a.getZ(i));
          if (n === "position") v.applyMatrix4(mw); else if (n === "normal") v.applyMatrix3(nm).normalize(); else v.transformDirection(mw);
          arr[o] = v.x; arr[o + 1] = v.y; arr[o + 2] = v.z;
          if (n === "tangent") arr[o + 3] = a.getW(i);
        } else {
          arr[o] = a.getX(i); arr[o + 1] = a.getY(i);
          if (size === 4) { arr[o + 2] = a.getZ(i); arr[o + 3] = a.itemSize > 3 ? a.getW(i) : 1; }
        }
      }
    }
    // Mirrored parts flip their winding so front faces stay front faces.
    const flip = mw.determinant() < 0, idx = geo.index, total = idx?.count ?? count;
    for (let i = 0; i < total; i += 3) {
      const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
      index[at++] = base + a; index[at++] = base + (flip ? c : b); index[at++] = base + (flip ? b : c);
    }
    base += count;
  }
  const g = new THREE.BufferGeometry();
  names.forEach(n => g.setAttribute(n, new THREE.BufferAttribute(out[n], SIZES[n])));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

/** Batch every static mesh under scene. moving() marks subtrees that animate; hsOf() keeps clickable objects apart. */
export async function batchStatic(scene: THREE.Scene, moving: (n: THREE.Object3D) => boolean, hsOf: (n: THREE.Object3D) => string | null, pause: () => Promise<void>) {
  scene.updateMatrixWorld(true);
  const groups = new Map<string, THREE.Mesh[]>();
  const roots: THREE.Object3D[] = [];
  const walk = (n: THREE.Object3D, top = false) => {
    if (!n.visible) return;
    if (!top && moving(n)) { roots.push(n); return; }
    const m = n as THREE.Mesh;
    if (m.isMesh && !Array.isArray(m.material) && m.geometry?.attributes.position && !m.geometry.morphAttributes.position && !m.material.transparent && m.renderOrder === 0) {
      const key = m.material.uuid + "|" + (hsOf(m) ?? "") + "|" + m.material.side;
      groups.set(key, [...(groups.get(key) ?? []), m]);
    }
    n.children.forEach(c => walk(c));
  };
  walk(scene, true);
  const before = [...groups.values()].reduce((s, g) => s + g.length, 0), outer = groups.size;
  const used = new Set<THREE.BufferGeometry>();
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    const mesh = new THREE.Mesh(merge(meshes), meshes[0].material);
    mesh.name = "batch_" + (meshes[0].material as THREE.Material).name;
    const hs = hsOf(meshes[0]);
    if (hs) mesh.userData.hs = hs;
    mesh.matrixAutoUpdate = false;
    // Children (empties, moving parts) stay where they are: only the drawable is taken out of the original node.
    meshes.forEach(m => { used.add(m.geometry); m.geometry = EMPTY; m.layers.disableAll(); });
    scene.add(mesh);
    await pause();
  }
  // Moving parts (fan rotors) are merged too, in their own space, so each still turns as one piece.
  let inner = 0;
  for (const root of roots) {
    if (!/fan/.test(root.name)) continue;
    groups.clear(); walk(root, true);
    const inverse = root.matrixWorld.clone().invert();
    for (const meshes of groups.values()) {
      inner++;
      if (meshes.length < 2) continue;
      const mesh = new THREE.Mesh(merge(meshes, inverse), meshes[0].material);
      mesh.name = "batch_rotor"; root.add(mesh);
      const hs = hsOf(meshes[0]); if (hs) mesh.userData.hs = hs;
      meshes.forEach(m => { used.add(m.geometry); m.geometry = EMPTY; m.layers.disableAll(); });
    }
    await pause();
  }
  scene.traverse(n => { const m = n as THREE.Mesh; if (m.isMesh && m.geometry !== EMPTY) used.delete(m.geometry); });
  used.forEach(g => g.dispose());
  return { before, after: outer + inner };
}
const EMPTY = new THREE.BufferGeometry();
EMPTY.setAttribute("position", new THREE.BufferAttribute(new Float32Array(0), 3));
