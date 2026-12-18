import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SavePass } from 'three/addons/postprocessing/SavePass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ACT03_CONFIG as settings, arrivalFrames as frames, UI } from '../camera/cameraConfig.js';
import { frameSampler } from '../camera/timeline.js';
import { setupPreview } from '../camera/preview.js';
import { createPanels } from './workPanel.js';
import { workItems } from '../works.js';

export function createNeptune(renderer, seek, sky) {
  const look = {
    // 已经验证成功的海王星材质
    ior: 4.333,
    roughness: 0.7,
    roughnessInfluence: 0.1,
    specularColor: '#decdff',
    // 基础照明
    lightIntensity: 3.0,
    exposure: 0.9,
    // 柔和泛光
    bloomStrength: 0.09,
    bloomRadius: 0.8722,
    bloomThreshold: 0.0,
    // 独立控制球内与球外泛光
    surfaceFog: 0.35,
    outsideFog: 1.35
  };
  const scene = new THREE.Scene();
  // 不设置不透明背景。
  // 利用原始 Alpha 区分实体表面与宇宙背景。
  const camera = new THREE.PerspectiveCamera(
    45,
    innerWidth / innerHeight,
    0.1,
    1000
  );
  const { clamp, smoothstep, degToRad, radToDeg } = THREE.MathUtils;
  // 配置用角度，运行副本用弧度。投影偏移量、实时灯位均不写回配置。
  const ACT03_CONFIG = { ...settings };
  for (const key of ['cameraAngle','cameraRoll','focusAngleOffset','activeRange','fadeRange','orbitRotationRange','sectionCameraArc','sectionRollLift']) {
    ACT03_CONFIG[key] = degToRad(settings[key]);
  }
  // 保存原始 Works 镜头；任何转场都不改变作品激活使用的基准角度。
  const worksCamera = {
    angle: ACT03_CONFIG.cameraAngle,
    radius: ACT03_CONFIG.cameraOrbitRadius,
    height: ACT03_CONFIG.cameraHeight,
    roll: ACT03_CONFIG.cameraRoll,
    cameraOffsetX: ACT03_CONFIG.cameraOffsetX,
    cameraOffsetY: ACT03_CONFIG.cameraOffsetY,
    cameraFov: ACT03_CONFIG.cameraFov
  };
  const arrivalFrames = frames.map(frame => ({ ...frame }));
  Object.assign(arrivalFrames.at(-1), {
      arc: 0, pitch: radToDeg(Math.atan2(worksCamera.height, worksCamera.radius)),
      roll: radToDeg(worksCamera.roll), size: 1,
      x: worksCamera.cameraOffsetX, y: worksCamera.cameraOffsetY, fov: worksCamera.cameraFov,
      yaw: 0, elevation: 0
   });
  const worksDistance = Math.hypot(worksCamera.radius, worksCamera.height);
  const worksHalfHeight = worksDistance * Math.tan(degToRad(worksCamera.cameraFov / 2));
  const flight = { position: -1 };
  const act03State = { cameraAngle: worksCamera.angle, activeIndex: -1, orbitRotation: 0 };
  const panels = createPanels();
  let satelliteVisibility = 0;
  let closePreview = () => {};
  const workSatelliteRoot = new THREE.Group();
  scene.add(workSatelliteRoot);
  // 海王星整体旋转中心
  const neptuneOrbitPivot = new THREE.Group();
  scene.add(neptuneOrbitPivot);
  // 海王星本体独立旋转中心
  const neptuneBodyPivot = new THREE.Group();
  scene.add(neptuneBodyPivot);
  // 自然自转累计角度
  let planetIdleAngle = 0;
  // 初始化海王星旋转中心

  function buildNeptuneOrbitPivot(model) {
    // 将旋转中心设置为真实星环中心
    neptuneOrbitPivot.position.copy(ringCenter);
    // 将海王星加入旋转中心
    neptuneOrbitPivot.attach(model);
    // 将全部作品卫星加入旋转中心
    neptuneOrbitPivot.attach(workSatelliteRoot);
  }
  // 初始化海王星本体的独立旋转中心

  function buildNeptuneBodyPivot(model) {
    // 获取海王星本体节点
    const planet = model.getObjectByName('neptune1_A');
    // 更新世界变换矩阵
    model.updateWorldMatrix(true, true);
    // 获取海王星本体的世界坐标
    planet.getWorldPosition(neptuneBodyPivot.position);
    // 保持原来的世界位置，将本体移入新的旋转组
    neptuneBodyPivot.attach(planet);
  }
  const workSatellites = [];
    // 星环父节点
  let act03Ring = null;
  // 星环中心
  const ringCenter = new THREE.Vector3();
  // 星环平面的法线方向
  const ringNormal = new THREE.Vector3();
  // 相机位置计算临时变量
  const cameraOrbitPoint = new THREE.Vector3();
  // 保存星环未旋转时的世界坐标系，供电影镜头使用。
  const cameraOrbitFrame = new THREE.Matrix4();

  function getRingOrbitPosition(
    angle,
    radius,
    height,
    target = new THREE.Vector3()
  ) {
    // 星环自身坐标系中的轨道位置
    target.set(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      height
    );
    // 转换成场景世界坐标
    return act03Ring.localToWorld(target);
  }

  function normalizeAngle(angle) {
    return Math.atan2(Math.sin(angle), Math.cos(angle));
  }

  function shortestAngleDelta(a, b) {
    return normalizeAngle(a - b);
  }
  //创建单个作品卫星

  function createWorkSatellite(item, index) {
    const group = new THREE.Group();
    // 卫星核心
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshPhysicalMaterial({
        color: item.color,
        emissive: item.color,
        emissiveIntensity: 0.8,
        roughness: 0.3,
        metalness: 0.35,
        clearcoat: 1.0,
        clearcoatRoughness: 0.25,
        transparent: true,
        opacity: 0.96
      })
    );
    // 外圈轨道环
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.03, 12, 48),
      new THREE.MeshBasicMaterial({
        color: 0xa7ccff,
        transparent: true,
        opacity: 0.35
      })
    );
    ring.rotation.x = Math.PI / 2;
    // 小小的发光外框
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 24, 24),
      new THREE.MeshBasicMaterial({
        color: item.color,
        transparent: true,
        opacity: 0.08,
        side: THREE.BackSide,
        depthWrite: false
      })
    );
    halo.scale.setScalar(1.35);
    group.add(halo, ring, core);
    // 放到轨道上
    // 第一颗卫星的初始展示角度
    const startAngle =
      ACT03_CONFIG.cameraAngle +
      ACT03_CONFIG.focusAngleOffset;
    // 自动计算卫星之间的间隔
    const angleStep =
      ACT03_CONFIG.orbitRotationRange /
      Math.max(workItems.length - 1, 1);
    // 根据滚动方向排列卫星
    const angle =
      startAngle -
      index * angleStep *
      ACT03_CONFIG.orbitRotationDirection;
    getRingOrbitPosition(
      angle,
      ACT03_CONFIG.satelliteOrbitRadius,
      ACT03_CONFIG.satelliteHeight,
      group.position
    );
    group.scale.setScalar(
      ACT03_CONFIG.satelliteBaseScale
    );
    group.userData = {
      index,
      id: item.id,
      title: item.title,
      orbitAngle: angle,
      core,
      ring,
      halo,
    };
    return group;
  }
  // 初始化整个卫星系统

  function buildWorkSatellites(model) {
    // 获取模型内部的星环节点
    act03Ring = model.getObjectByName('neptune2_A');
    // 更新模型世界变换矩阵
    model.updateWorldMatrix(true, true);
    // 获取星环中心
    act03Ring.getWorldPosition(ringCenter);
    // 只取一次中心。星空不挂在自转轴或卫星轨道上。
    sky.neptune.position.copy(ringCenter);
    scene.add(sky.neptune);
    cameraOrbitFrame.copy(act03Ring.matrixWorld);
    // 获取星环法线
    ringNormal
      .set(0, 0, 1)
      .transformDirection(act03Ring.matrixWorld);
    // 让相机的上方与星环平面保持一致
    camera.up.copy(ringNormal);
    // 创建作品卫星
    workItems.forEach((item, index) => {
      const satellite = createWorkSatellite(
        item,
        index
      );
      workSatelliteRoot.add(satellite);
      workSatellites.push(satellite);
    });
    placeCamera(worksCamera.angle, worksCamera.radius, worksCamera.height, worksCamera.roll,
      worksCamera.cameraOffsetX, worksCamera.cameraOffsetY, worksCamera.cameraFov);
    calibrateSectionLight();
  }
  // 卫星自动进入“hover状态”
  // 卫星自动激活系统

  function updateSatelliteStates(deltaTime) {
    // 1. 固定展示位置的角度
    const focusAngle = normalizeAngle(
      act03State.cameraAngle +
      ACT03_CONFIG.focusAngleOffset
    );
    // 2. 寻找最接近展示位置的卫星
    let bestIndex = -1;
    let bestDistance = Infinity;
    workSatellites.forEach((satellite, index) => {
      const data = satellite.userData;
      // 卫星旋转后的实际角度
      const currentAngle =
        data.orbitAngle +
        act03State.orbitRotation;
      // 与展示位置之间的角度差
      const distance = Math.abs(
        shortestAngleDelta(currentAngle, focusAngle)
      );
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });
    // 3. 判断是否进入正式激活范围
    const nextActiveIndex =
      bestDistance < ACT03_CONFIG.activeRange
        ? bestIndex
        : -1;
    // 4. 只有激活对象发生变化时才执行
    if (act03State.activeIndex !== nextActiveIndex) {
      act03State.activeIndex = nextActiveIndex;
      if (nextActiveIndex >= 0) {
        panels.changeWork(nextActiveIndex);
      }
    }
    // 5. 更新所有卫星的视觉状态
    workSatellites.forEach((satellite, index) => {
      const data = satellite.userData;
      const currentAngle =
        data.orbitAngle +
        act03State.orbitRotation;
      const distance = Math.abs(
        shortestAngleDelta(currentAngle, focusAngle)
      );
      // 接近展示位置的程度：0 ~ 1
      const focusT = 1 - THREE.MathUtils.smoothstep(
        distance,
        ACT03_CONFIG.activeRange,
        ACT03_CONFIG.fadeRange
      );
      // 卫星大小
      const targetScale = THREE.MathUtils.lerp(
        ACT03_CONFIG.satelliteBaseScale,
        ACT03_CONFIG.satelliteActiveScale,
        focusT
      );
      const currentScale = THREE.MathUtils.damp(
        data.focusScale ?? ACT03_CONFIG.satelliteBaseScale,
        targetScale,
        ACT03_CONFIG.satelliteDamping,
        deltaTime
      );
      data.focusScale = currentScale;
      satellite.scale.setScalar(currentScale * satelliteVisibility);
      // 卫星发光强度
      data.core.material.emissiveIntensity =
        0.8 + focusT * 1.8;
      // 暂时保留现有卫星外观
      data.ring.material.opacity =
        0.25 + focusT * 0.2;
      data.halo.material.opacity =
        0.06 + focusT * 0.04;
    });
  }
  const sectionSunDirection = new THREE.Vector3();
  // 保留已调好的镜头节奏。相机沿星环运动，灯光落点在相机坐标系下单独指定。
  let sectionPhaseBias = 0;
  let worksLightYaw = 0;
  let worksLightElevation = 0;

  function calibrateSectionLight() {
    const local = worksSunOffset.clone().applyQuaternion(camera.quaternion.clone().invert());
    worksLightYaw = Math.atan2(local.x, local.z);
    worksLightElevation = Math.atan2(local.y, Math.hypot(local.x, local.z));
    const endFrame = arrivalFrames[arrivalFrames.length - 1];
    endFrame.yaw = radToDeg(worksLightYaw);
    endFrame.elevation = radToDeg(worksLightElevation);
    const cameraRadial = new THREE.Vector3(
      Math.cos(worksCamera.angle), Math.sin(worksCamera.angle), 0
    ).transformDirection(cameraOrbitFrame);
    const cameraTangent = new THREE.Vector3().crossVectors(ringNormal, cameraRadial).normalize();
    const startAzimuth = Math.atan2(
      worksSunOffset.dot(cameraTangent),
      worksSunOffset.dot(cameraRadial)
    );
    sectionPhaseBias = THREE.MathUtils.clamp(startAzimuth / (2 * Math.PI), -0.24, 0.24);
  }

  function sectionOrbitProgress(t) {
    return t - 4 * sectionPhaseBias * t * (1 - t);
  }
  // 从 Works 右侧经背光转到 About 左侧。给定同一个 t，正放和倒放得到同一光位。

  function updateSectionLight(t, middle) {
    if (t === 0) {
      sun.position.copy(sun.target.position).add(worksSunOffset);
      return;
    }
    const { lerp, degToRad, clamp } = THREE.MathUtils;
    const tilt = degToRad(clamp(ACT03_CONFIG.aboutLightTilt, -35, 35));
    const phase = degToRad(clamp(ACT03_CONFIG.aboutLightPhase, 35, 130));
    // 相机局部坐标：左为 -X，上为 +Y，朝观察者为 +Z。
    const x = -Math.sin(phase) * Math.cos(tilt);
    const y =  Math.sin(phase) * Math.sin(tilt);
    const z =  Math.cos(phase);
    // 将左侧负角展开到 180° ~ 360°，确保经过暗面，抵达左侧后停下。
    const endYaw = Math.atan2(x, z) + 2 * Math.PI;
    const endElevation = Math.asin(y);
    // 在转场中点留下上方细光弧。middle 在两端为 0，不会改动起止光位。
    const yaw = lerp(worksLightYaw, endYaw, t)
      + (Math.PI - (worksLightYaw + endYaw) / 2) * middle;
    const elevation = lerp(worksLightElevation, endElevation, t)
      + (degToRad(ACT03_CONFIG.sectionLightElevation) - (worksLightElevation + endElevation) / 2) * middle;
    placeLight(yaw, elevation);
  }

  function applySectionShot(t) {
    const { lerp } = THREE.MathUtils;
    const middle = Math.sin(Math.PI * t) ** 2;
    placeCamera(
      worksCamera.angle + ACT03_CONFIG.sectionCameraArc * sectionOrbitProgress(t),
      worksCamera.radius * (1 - ACT03_CONFIG.sectionDolly * middle),
      worksCamera.height * (1 - ACT03_CONFIG.sectionLowering * middle),
      worksCamera.roll + ACT03_CONFIG.sectionRollLift * middle,
      lerp(worksCamera.cameraOffsetX, ACT03_CONFIG.aboutCameraOffsetX, t),
      lerp(worksCamera.cameraOffsetY, ACT03_CONFIG.aboutCameraOffsetY, t),
      lerp(worksCamera.cameraFov, ACT03_CONFIG.aboutCameraFov, t) + ACT03_CONFIG.sectionFovLift * middle
    );
    updateSectionLight(t, middle);
  }

  function applyArrivalShot(progress) {
    const value = frameSampler(arrivalFrames, progress);
    const angle = worksCamera.angle + degToRad(value('arc'));
    const pitch = degToRad(value('pitch'));
    const fov = value('fov');
    // 由目标构图反算距离，避免视角和推轨分别插值导致星球忽大忽小。
    const distance = worksHalfHeight / (value('size') * Math.tan(degToRad(fov / 2)));
    placeCamera(angle, distance * Math.cos(pitch), distance * Math.sin(pitch),
      degToRad(value('roll')), value('x'), value('y'), fov);
    placeLight(degToRad(value('yaw')), degToRad(value('elevation')));
  }

  function placeCamera(angle, radius, height, roll, offsetX, offsetY, fov) {
    cameraOrbitPoint.set(
      Math.cos(angle) * radius, Math.sin(angle) * radius, height
    ).applyMatrix4(cameraOrbitFrame);
    camera.position.copy(cameraOrbitPoint);
    camera.up.copy(ringNormal);
    camera.lookAt(ringCenter);
    camera.rotateZ(roll);
    camera.fov = fov;
    sky.fitNeptuneSky(camera); // 以下 setViewOffset 会同步更新投影矩阵。
    camera.setViewOffset(innerWidth, innerHeight, innerWidth * offsetX, innerHeight * offsetY, innerWidth, innerHeight);
  }

  function placeLight(yaw, elevation) {
    const horizontal = Math.cos(elevation);
    sectionSunDirection.set(
      horizontal * Math.sin(yaw), Math.sin(elevation), horizontal * Math.cos(yaw)
    ).applyQuaternion(camera.quaternion).multiplyScalar(worksSunOffset.length());
    sun.position.copy(sun.target.position).add(sectionSunDirection);
  }

  // 05. 光源
  // 保留成功版本的平行光。
  // 不添加临时 HDR 或额外环境照明。
  const sun = new THREE.DirectionalLight(
    0xe0eaff,
    look.lightIntensity
  );
  sun.position.fromArray(ACT03_CONFIG.worksSun);
  scene.add(sun, sun.target);
  // 原始灯光方向与距离，返回 Works 时精确恢复。
  const worksSunOffset = sun.position.clone().sub(sun.target.position);

  // 06. 海王星本体材质

  function setupNeptune(material) {
    // 基础反射
    material.ior = look.ior;
    material.roughness = look.roughness;
    material.metalness = 1.0;
    // 额外反射层
    material.clearcoat = 1.0;
    material.clearcoatRoughness = 1.0;
    material.specularColor.set(
      look.specularColor
    );
    // 保留 GLB 原有的贴图
    // material.map
    // material.metalnessMap
    // material.roughnessMap
    //
    // 全部保留，不重新生成纹理。
    material.transparent = false;
    material.opacity = 1;
    material.depthWrite = true;
    // 粗糙度贴图插值
    material.onBeforeCompile = (shader) => {
      shader.uniforms.roughnessInfluence = {
        value: look.roughnessInfluence
      };
      shader.fragmentShader =
        'uniform float roughnessInfluence;\n' +
        shader.fragmentShader;
      shader.fragmentShader =
        shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          THREE.ShaderChunk.roughnessmap_fragment.replace(
            'roughnessFactor *= texelRoughness.g;',
            `
            roughnessFactor = mix(
              roughnessFactor,
              roughnessFactor * texelRoughness.g,
              roughnessInfluence
            );
            `
          )
        );
    };
    material.needsUpdate = true;
  }
  const ready = new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'neptune.glb').then(gltf => {
    const model = gltf.scene;
    model.scale.multiplyScalar(0.1);
    model.traverse((child) => {
      if (!child.isMesh) return;
      if (child.material.name !== 'neptune1_A') {
        return;
      }
      // 仅修改海王星本体。
      // 星环保留 GLB 原始材质。
      setupNeptune(child.material);
    });
    scene.add(model);
    // 初始化卫星与固定相机
    buildWorkSatellites(model);
    // 🟢 初始化海王星旋转系统
    buildNeptuneOrbitPivot(model);
    buildNeptuneBodyPivot(model);
    if (import.meta.env.DEV || ['localhost', '127.0.0.1'].includes(location.hostname)) {
      closePreview = setupPreview({ arrivalFrames, ACT03_CONFIG, flight, seek,
        isAbout: () => flight.position === 1, refreshLight: () => updateSectionLight(1, 0) });
    }
  });

  function updateNeptuneOrbit(orbit, deltaTime) {
    act03State.orbitRotation = orbit * ACT03_CONFIG.orbitRotationRange * ACT03_CONFIG.orbitRotationDirection;
    // 3. 围绕真实星环法线旋转
    neptuneOrbitPivot.quaternion.setFromAxisAngle(
      ringNormal,
      act03State.orbitRotation
    );
    // 海王星本体独立旋转
    // 自然自转
    planetIdleAngle +=
      ACT03_CONFIG.planetIdleSpeed * deltaTime;
    // 根据星环的实际角度计算行星旋转角度
    const planetAngle =
      act03State.orbitRotation *
      ACT03_CONFIG.planetRotationRatio
      + planetIdleAngle;
    // 围绕星环法线旋转
    neptuneBodyPivot.quaternion.setFromAxisAngle(
      ringNormal,
      planetAngle
    );
  }

  // 08. 后期处理基础
  const composer = new EffectComposer(renderer);
  // 渲染原始场景
  const renderPass = new RenderPass(
    scene,
    camera
  );
  composer.addPass(renderPass);

  // 09. 保存原始清晰画面
  // 使用 HDR RenderTarget 保存原始材质和 Alpha。
  // 后续的 Bloom 不会修改这份原始数据。
  const originalTarget =
    new THREE.WebGLRenderTarget(
      1,
      1,
      {
        type: THREE.HalfFloatType,
        depthBuffer: false
      }
    );
  const savePass = new SavePass(
    originalTarget
  );
  savePass.material.blending =
    THREE.NoBlending;
  savePass.material.depthTest = false;
  savePass.material.depthWrite = false;
  composer.addPass(savePass);

  // 10. 柔和大范围 Bloom
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(
      innerWidth,
      innerHeight
    ),
    look.bloomStrength,
    look.bloomRadius,
    look.bloomThreshold
  );
  composer.addPass(bloomPass);

  // 11. 独立光学泛光合成 Shader
  const fogPass = new ShaderPass({
    uniforms: {
      // 已经过 Bloom 的画面
      tDiffuse: {
        value: null
      },
      // 未经过 Bloom 的原始画面
      tOriginal: {
        value: null
      },
      // 实体表面允许的泛光
      surfaceFog: {
        value: look.surfaceFog
      },
      // 实体外部允许的泛光
      outsideFog: {
        value: look.outsideFog
      }
    },
    // Vertex Shader
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position =
          projectionMatrix *
          modelViewMatrix *
          vec4(position, 1.0);
      }
    `,
    // Fragment Shader
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform sampler2D tOriginal;
      uniform float surfaceFog;
      uniform float outsideFog;
      varying vec2 vUv;
      void main() {
        // 1. 原始画面
        vec4 base = texture2D(tOriginal, vUv);
        // 2. Bloom 处理后的画面
        vec3 bloomed = texture2D(tDiffuse, vUv).rgb;
        // 3. 独立提取泛光
        vec3 glow = max(
          bloomed - base.rgb,
          vec3(0.0)
        );
        // 4. 计算原始画面与泛光的亮度
        vec3 luminance = vec3(
          0.2126,
          0.7152,
          0.0722
        );
        float baseLight = dot(base.rgb, luminance);
        float glowLight = dot(glow, luminance);
        // 5. 根据亮度比例自动分配泛光
        float backgroundWeight = glowLight /
          max(baseLight + glowLight, 0.00001);
        float weight = mix(
          surfaceFog,
          outsideFog,
          backgroundWeight
        );
        // 6. 最终合成
        vec3 color = base.rgb + glow * weight;
        gl_FragColor = vec4(color, 1.0);
      }
    `
  });
  // 使用 SavePass 保存的真实原始画面
  fogPass.uniforms.tOriginal.value =
    originalTarget.texture;
  fogPass.material.blending =
    THREE.NoBlending;
  fogPass.material.depthTest = false;
  fogPass.material.depthWrite = false;
  composer.addPass(fogPass);

  // 12. 抗锯齿与最终色彩输出
  const smaaPass = new SMAAPass();
  composer.addPass(smaaPass);
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  function resize(width, height, pixelRatio) {
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);
  }

  function render({ flight: position, orbit }, dt) {
    flight.position = position;
    if (position < 0) applyArrivalShot(position + 1);
    else applySectionShot(position);
    panels.update(position);
    satelliteVisibility = 1 - smoothstep(Math.abs(position), 0, UI.satelliteFade);
    workSatelliteRoot.visible = satelliteVisibility > 0;
    updateNeptuneOrbit(orbit, dt);
    // 作品展示时相机固定。星空绕星环法线转动，退回入场时回到 0。
    sky.turnNeptune(ringNormal, orbit, ACT03_CONFIG.orbitRotationRange * ACT03_CONFIG.orbitRotationDirection);
    if (workSatelliteRoot.visible) updateSatelliteStates(dt);
    closePreview(false);
    renderer.toneMappingExposure = look.exposure;
    composer.render(dt);
  }

  function hide() {
    flight.position = -1;
    panels.update(-1);
    closePreview(true);
  }

  function state() {
    return { position: camera.position.clone(), lookAt: ringCenter.clone(), fov: camera.fov,
      stars: sky.neptune.visible, skyScale: sky.neptune.scale.x, far: camera.far,
      rotation: act03State.orbitRotation, light: sun.position.clone(), activeIndex: act03State.activeIndex };
  }
  return { ready, resize, render, hide, state, maxDpr: 1.5 };
}
// ------------------------------------- The original camera path and white transition are unchanged.---- 
