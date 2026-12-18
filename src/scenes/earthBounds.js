import * as THREE from 'three';

// 加载时将地表三角面按空间分组。每个盒子覆盖整块三角面，不会漏掉横跨分区的边缘。
// 几何体和真正的遮罩无须切分。所有分组共用原来的一次绘制。
export function createMaskBounds(meshes) {
  const boxes = [];
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone();
  const grid = 16;
  for (const { source } of meshes) {
    const { index, attributes: { position } } = source.geometry;
    const bounds = new THREE.Box3().setFromBufferAttribute(position);
    const scale = bounds.getSize(new THREE.Vector3());
    const cell = new THREE.Vector3();
    const bins = new Map();
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      a.fromBufferAttribute(position, index ? index.getX(i) : i);
      b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1);
      c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2);
      cell.copy(a).add(b).add(c).multiplyScalar(1 / 3).sub(bounds.min).divide(scale).multiplyScalar(grid);
      const key = (cell.x | 0) + grid * ((cell.y | 0) + grid * (cell.z | 0));
      let box = bins.get(key);
      if (!box) bins.set(key, box = new THREE.Box3());
      box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    }
    for (const box of bins.values()) {
      box.applyMatrix4(source.matrixWorld);
      const center = box.getCenter(a), extent = box.getSize(b).multiplyScalar(0.5);
      boxes.push(center.x, center.y, center.z, extent.x, extent.y, extent.z);
    }
  }

  const view = new THREE.Matrix4();
  const data = new Float64Array(boxes);
  return camera => {
    // 仅求屏幕 Y 的保守上界。裁剪空间 W 是相机前方的深度。
    const m = view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    let top = -1;
    for (let i = 0; i < data.length; i += 6) {
      const x = data[i], y = data[i + 1], z = data[i + 2];
      const u = data[i + 3], v = data[i + 4], w = data[i + 5];
      const depth = x * m[3] + y * m[7] + z * m[11] + m[15];
      const dz = u * Math.abs(m[3]) + v * Math.abs(m[7]) + w * Math.abs(m[11]);
      if (depth + dz < camera.near - 0.001) continue;
      const highest = x * m[1] + y * m[5] + z * m[9] + m[13]
        + u * Math.abs(m[1]) + v * Math.abs(m[5]) + w * Math.abs(m[9]) + 0.001;
      const far = depth + dz + 0.001;
      const near = Math.max(camera.near - 0.001, depth - dz - 0.001);
      top = Math.max(top, highest / (highest >= 0 ? near : far));
      if (top >= 1) return 1;
    }
    return (top + 1) * 0.5;
  };
}
// Only affects the atmosphere mask.
	  		       
