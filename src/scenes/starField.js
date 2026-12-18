import * as THREE from 'three';
import { STARS } from '../visualConfig.js';

function createGeometry(layer, palette) {
  const positions = new Float32Array(layer.count * 3);
  const colors = new Float32Array(layer.count * 3);
  const direction = new THREE.Vector3();
  const color = new THREE.Color();
  for (let i = 0; i < layer.count; i++) {
    direction.randomDirection().multiplyScalar(layer.radius).toArray(positions, i * 3);
    const tint = palette[Math.floor(Math.random() * palette.length)];
    const brightness = THREE.MathUtils.randFloat(layer.minBrightness, layer.maxBrightness);
    color.copy(tint).multiplyScalar(brightness).toArray(colors, i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), layer.radius);
  return geometry;
}

// 只改星点的顶点投影。背景使用独立广角，星球、星环和作品卫星沿用原相机。
// modelViewMatrix 的左上 3×3 保留相机绕行、滚转及星空自转，第四列只保留少量位移视差。
// 使用同一个深度缓冲和同一次渲染，海王星实体会自然挡住它背后的星点。
function skyProjection(config) {
  const fov = THREE.MathUtils.clamp(config.neptuneFov ?? 43, 1, 150);
  const focal = 1 / Math.tan(THREE.MathUtils.degToRad(fov) / 2);
  const parallax = THREE.MathUtils.clamp(config.parallax ?? 0.02, 0, 1);
  return shader => {
    shader.uniforms.skyFocal = { value: focal };
    shader.uniforms.skyParallax = { value: parallax };
    shader.vertexShader = 'uniform float skyFocal;\nuniform float skyParallax;\n' +
      shader.vertexShader.replace('#include <project_vertex>', `
        vec4 mvPosition = vec4(mat3(modelViewMatrix) * transformed
                             + skyParallax * modelViewMatrix[3].xyz, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float invAspect = projectionMatrix[0][0] / projectionMatrix[1][1];
        gl_Position.xy = mvPosition.xy * vec2(invAspect, 1.0) * skyFocal;
      `);
  };
}

export function createStarFields(config = STARS) {
  const solar = new THREE.Group();
  const neptune = new THREE.Group();
  neptune.renderOrder = -1;
  neptune.visible = config.neptuneBrightness > 0;
  const palette = config.palette.map(hex => new THREE.Color(hex));
  const radii = [];
  const project = skyProjection(config);

  for (const name of ['far', 'middle', 'near']) {
    const layer = config[name];
    radii.push(layer.radius);
    const geometry = createGeometry(layer, palette);
    const material = new THREE.PointsMaterial({
      size: layer.size, sizeAttenuation: false, vertexColors: true,
      transparent: true, opacity: layer.opacity, depthTest: true, depthWrite: false,
      fog: false, toneMapped: false, blending: THREE.AdditiveBlending
    });
    const stars = new THREE.Points(geometry, material);
    stars.name = name;
    solar.add(stars);

    const other = new THREE.Points(geometry, material.clone());
    other.name = name;
    other.material.size = layer.neptuneSize;
    other.material.opacity = layer.neptuneOpacity;
    other.material.color.setScalar(config.neptuneBrightness);
    other.material.onBeforeCompile = project;
    neptune.add(other);
  }

  const inner = Math.min(...radii);
  const outer = Math.max(...radii);
  function fitNeptuneSky(camera) {
    const distance = camera.position.distanceTo(neptune.position);
    const scale = Math.max(1, distance * 1.2 / inner);
    neptune.scale.setScalar(scale);
    camera.far = Math.max(1000, distance + outer * scale + 10);
  }

  // 直接从绝对进度求角度，正滚、倒滚和快捷键跳镜都能回到相同位置。
  // 星环与星空共享同一条角度曲线，保留交接区很小的预转和收尾。
  function turnNeptune(axis, orbit, sweep) {
    const angle = orbit * sweep * (config.workRotation ?? 1);
    neptune.quaternion.setFromAxisAngle(axis, angle);
  }
  return { solar, neptune, fitNeptuneSky, turnNeptune };
}			
