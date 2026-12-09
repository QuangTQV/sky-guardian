// Gộp các mảnh của một mô hình thành vài khối, mỗi vật liệu một khối, để mỗi máy bay chỉ tốn vài lần vẽ.
// Đồng thời gán toạ độ hoạ tiết chiếu theo hộp (mỗi 6 m một ô) để sơn và rãnh tấm phủ đều mọi mặt.

import * as THREE from '../../vendor/three/three.module.js';

const TILE = 6;

function boxUV(pos, nor) {
  const uv = new Float32Array((pos.length / 3) * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.length / 9; i++) {
    a.fromArray(pos, i * 9);
    b.fromArray(pos, i * 9 + 3);
    c.fromArray(pos, i * 9 + 6);
    n.subVectors(c, b).cross(a.clone().sub(b));
    if (n.lengthSq() < 1e-12) n.fromArray(nor, i * 9);
    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const x = pos[i * 9 + k * 3];
      const y = pos[i * 9 + k * 3 + 1];
      const z = pos[i * 9 + k * 3 + 2];
      let u;
      let v;
      if (ax >= ay && ax >= az) { u = z; v = y; }
      else if (ay >= az) { u = x; v = z; }
      else { u = x; v = y; }
      uv[(i * 3 + k) * 2] = u / TILE;
      uv[(i * 3 + k) * 2 + 1] = v / TILE;
    }
  }
  return uv;
}

/** Trả về Group mới chứa các khối đã gộp; mesh có userData.keep (cánh quạt...) giữ nguyên để còn chuyển động. */
export function mergeModel(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const buckets = new Map();
  const keep = [];
  const m = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.keep) {
      keep.push(o);
      return;
    }
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    m.multiplyMatrices(inv, o.matrixWorld);
    g.applyMatrix4(m);
    if (!buckets.has(o.material)) buckets.set(o.material, []);
    buckets.get(o.material).push(g);
  });
  const out = new THREE.Group();
  for (const [material, list] of buckets) {
    const total = list.reduce((s, g) => s + g.attributes.position.count, 0);
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    let off = 0;
    for (const g of list) {
      pos.set(g.attributes.position.array, off * 3);
      nor.set(g.attributes.normal.array, off * 3);
      off += g.attributes.position.count;
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(boxUV(pos, nor), 2));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = !material.transparent && !material.isMeshBasicMaterial;
    mesh.receiveShadow = mesh.castShadow;
    out.add(mesh);
  }
  for (const o of keep) {
    m.multiplyMatrices(inv, o.matrixWorld);
    m.decompose(o.position, o.quaternion, o.scale);
    out.add(o);
  }
  out.userData = { ...root.userData };
  return out;
}
