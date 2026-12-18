import * as THREE from 'three';
import { createMaskBounds } from './earthBounds.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { firstViewConfig, solarLayout, cameraPoints } from '../camera/cameraConfig.js';
import { createCameraController } from '../camera/cameraController.js';
import { earthPath, approachProgress } from '../camera/earthPath.js';

export function createEarthSolar(renderer, starField) {
  // 创建场景
  const scene = new THREE.Scene();
  // First View 背景独立调色
  const backgroundGrade = {
	// 基础调色
	brightness: 1.0,
	contrast: 0.96,
	saturation: 1.00,
	hue: 0,
	// 暗部氛围
	shadowColor: '#212234',
	shadowLift: 2.65,
	// 柔化（像素）
	blur: 0.0
  };
  const black = new THREE.Color(0x000000);
  scene.background = black;
  // 创建用于背景调色的二维画布
  const backgroundCanvas = document.createElement('canvas');
  const backgroundContext = backgroundCanvas.getContext('2d');
  // 将画布转换为 Three.js 纹理
  const firstViewTexture = new THREE.CanvasTexture(
	backgroundCanvas
  );
  firstViewTexture.colorSpace = THREE.SRGBColorSpace;
  // 加载图片
  const skyReady = new THREE.ImageLoader().loadAsync(import.meta.env.BASE_URL + 'universe.jpg').then(image => {
	  updateBackgroundGrade(image);
	  scene.background = firstViewTexture;
	  scene.backgroundIntensity =
		firstViewConfig.backgroundIntensity;
	  resizeFirstViewBackground();
  });
  //创建背景调色函数

  function updateBackgroundGrade(backgroundImage) {
	const canvas = backgroundCanvas;
	const ctx = backgroundContext;
	const config = backgroundGrade;
	// 保持原始图片分辨率
	canvas.width = backgroundImage.width;
	canvas.height = backgroundImage.height;
	// 01. 基础图像调色
	ctx.filter = `
	  brightness(${config.brightness})
	  contrast(${config.contrast})
	  saturate(${config.saturation})
	  hue-rotate(${config.hue}deg)
	  blur(${config.blur}px)
	`;
	ctx.drawImage(backgroundImage, 0, 0);
	ctx.filter = 'none';
	// 02. 暗部色彩抬升
	ctx.globalCompositeOperation = 'screen';
	ctx.globalAlpha = config.shadowLift;
	ctx.fillStyle = config.shadowColor;
	ctx.fillRect(
	  0, 0,
	  canvas.width,
	  canvas.height
	);
	// 恢复默认绘制状态
	ctx.globalAlpha = 1.0;
	ctx.globalCompositeOperation = 'source-over';
	// 03. 通知 Three.js 更新纹理
	firstViewTexture.needsUpdate = true;
  }
  // 保持背景图片的原始宽高比

  function resizeFirstViewBackground() {
	const image = firstViewTexture.image;
	if (!image) return;
	const screenAspect =
	  window.innerWidth / window.innerHeight;
	const imageAspect =
	  image.width / image.height;
	firstViewTexture.repeat.set(
	  Math.min(1, screenAspect / imageAspect),
	  Math.min(1, imageAspect / screenAspect)
	);
	firstViewTexture.offset.set(
	  (1 - firstViewTexture.repeat.x) / 2,
	  (1 - firstViewTexture.repeat.y) / 2
	);
  }

  // ACT02 · 太阳系空间管理
  // 外层 Group：以白色地球为原点
  // 负责整个太阳系的位置、旋转和缩放
  const solarSystemRoot = new THREE.Group();
  scene.add(solarSystemRoot);
  // 内层 Group：保留以太阳为中心的轨道系统
  const solarSystemGroup = new THREE.Group();
  solarSystemRoot.add(solarSystemGroup);
  // 设置太阳系新原点的世界坐标
  solarSystemRoot.position.copy(solarLayout.anchor);
  // 太阳系整体缩放（暂时保持原尺寸）
  solarSystemRoot.scale.setScalar(solarLayout.scale);
  const solarMaterials = [];

  let lastSolar = -1;
  function setSolarOpacity(opacity) {
	if (opacity === lastSolar) return;
	lastSolar = opacity;
	solarSystemGroup.visible = opacity > 0;
	solarMaterials.forEach((material) => { material.opacity = opacity; });
  }
  // 创建相机
  const camera = new THREE.PerspectiveCamera(
	firstViewConfig.fov,
	window.innerWidth / window.innerHeight,
	0.1,
	3000
  );
  // HDR 只服务于 ACT 01 的地球。
  let earthEnvironment = null;
  const hdrLoader = new HDRLoader();
  const hdrReady = hdrLoader.loadAsync(import.meta.env.BASE_URL + 'kloppenheim_02_puresky_2k.hdr').then(texture => {
	texture.mapping = THREE.EquirectangularReflectionMapping;
	earthEnvironment = texture;
	scene.environment = texture;
	scene.environmentIntensity = 0.2;
  });

  // ACT01 · Earth Atmosphere V3
  const earthFogConfig = {
	// 外部柔和蓝紫色光雾
	outsideColor: '#5c76cd',
	outsideFog: 0.55,
	// 内部大气散射
	insideColor: '#4e77e0',
	insideFog: 0.75,
	// 最亮的冰蓝色边缘
	rimColor: '#6ba9f5',
	rimStrength: 0.45,
	rimPower: 1.5,
	// 大气对地表的遮蔽
	surfaceFade: 0.48,
	// 模糊重建范围
	nearSpread: 2.0,
	wideSpread: 1.6,
	// 抗锯齿
	samples: 2,
	// 性能控制
	maskScale: 1.0,
	skipFirstBlur: false
  };

  // 01. 地球遮罩场景
  const earthMaskScene = new THREE.Scene();
  earthMaskScene.background =
	new THREE.Color(0x000000);
  const earthMaskMeshes = [];
  const earthMaskTarget = new THREE.WebGLRenderTarget(
	1, 1,
	{
	  type: THREE.UnsignedByteType,
	  samples: earthFogConfig.samples, resolveDepthBuffer: false
	}
  );

  // 02. 地球遮罩材质
  const earthMaskMaterial = new THREE.ShaderMaterial({
	uniforms: {
	  sunView: {
		value: new THREE.Vector3()
	  }
	},
	vertexShader: `
	  varying vec3 vNormal;
	  void main() {
		vNormal = normalize(
		  normalMatrix * normal
		);
		gl_Position =
		  projectionMatrix *
		  modelViewMatrix *
		  vec4(position, 1.0);
	  }
	`,
	fragmentShader: `
	  uniform vec3 sunView;
	  varying vec3 vNormal;
	  void main() {
		vec3 N = normalize(vNormal);
		vec3 L = normalize(sunView);
		float day = smoothstep(
		  -0.4,
		  0.8,
		  dot(N, L)
		);
		// 暗面依然保留一定的大气散射
		float lightMask = mix(
		  0.65,
		  1.0,
		  day
		);
		// R：地球覆盖范围
		// G：太阳照射权重
		gl_FragColor = vec4(
		  1.0,
		  lightMask,
		  0.0,
		  1.0
		);
	  }
	`,
	side: THREE.FrontSide,
	toneMapped: false
  });

  // 03. 创建多级模糊缓冲区
  const earthBlurTargets = [];
  for (let i = 0; i < 7; i++) {
	const target = new THREE.WebGLRenderTarget(
	  1, 1,
	  {
		// 后级滤镜和合成只读 R（覆盖）和 G（受光），保留每个通道的 8 位精度。
		format: THREE.RGFormat, type: THREE.UnsignedByteType,
		minFilter: THREE.LinearFilter,
		magFilter: THREE.LinearFilter,
		depthBuffer: false
	  }
	);
	earthBlurTargets.push(target);
  }

  // 04. 全屏顶点 Shader
  const fullscreenVertex = `
	varying vec2 vUv;
	void main() {
	  vUv = uv;
	  gl_Position = vec4(
		position.xy,
		0.0,
		1.0
	  );
	}
  `;

  // 05. 13 点降采样滤波
  const earthBlurMaterial = new THREE.ShaderMaterial({
	uniforms: {
	  maxY: { value: 1 },
	  source: {
		value: null
	  },
	  texelSize: {
		value: new THREE.Vector2()
	  }
	},
	vertexShader: fullscreenVertex,
	fragmentShader: `
	  uniform float maxY;
	  uniform sampler2D source;
	  uniform vec2 texelSize;
	  varying vec2 vUv;
	  void main() {
		// 这部分遮罩必定是黑色，跳过 13 次纹理采样，但照常覆盖上一帧。
		if (vUv.y > maxY) {
		  gl_FragColor = vec4(0.0);
		  return;
		}
		vec2 t = texelSize;
		// 中心采样
		vec4 result =
		  texture2D(source, vUv) * 0.125;
		// 外围四角
		result += 0.03125 * (
		  texture2D(source, vUv + t * vec2(-2.0, -2.0)) +
		  texture2D(source, vUv + t * vec2( 2.0, -2.0)) +
		  texture2D(source, vUv + t * vec2(-2.0,  2.0)) +
		  texture2D(source, vUv + t * vec2( 2.0,  2.0))
		);
		// 外围十字方向
		result += 0.0625 * (
		  texture2D(source, vUv + t * vec2(-2.0,  0.0)) +
		  texture2D(source, vUv + t * vec2( 2.0,  0.0)) +
		  texture2D(source, vUv + t * vec2( 0.0, -2.0)) +
		  texture2D(source, vUv + t * vec2( 0.0,  2.0))
		);
		// 内部四角
		result += 0.125 * (
		  texture2D(source, vUv + t * vec2(-1.0, -1.0)) +
		  texture2D(source, vUv + t * vec2( 1.0, -1.0)) +
		  texture2D(source, vUv + t * vec2(-1.0,  1.0)) +
		  texture2D(source, vUv + t * vec2( 1.0,  1.0))
		);
		gl_FragColor = result;
	  }
	`,
	depthTest: false,
	depthWrite: false,
	toneMapped: false
  });
  const earthBlurQuad =
	new FullScreenQuad(earthBlurMaterial);
  // 地球大气低分辨率预滤波
  const earthNearFiltered = new THREE.WebGLRenderTarget(
	1, 1,
	{
	  type: THREE.HalfFloatType,
	  minFilter: THREE.LinearFilter,
	  magFilter: THREE.LinearFilter,
	  depthBuffer: false
	}
  );
  const earthWideFiltered = earthNearFiltered.clone();
  const earthTentMaterial = new THREE.ShaderMaterial({
	uniforms: {
	  source: {
		value: null
	  },
	  texelSize: {
		value: new THREE.Vector2()
	  }
	},
	vertexShader: fullscreenVertex,
	fragmentShader: `
	  uniform sampler2D source;
	  uniform vec2 texelSize;
	  varying vec2 vUv;
	  void main() {
		vec4 result = vec4(0.0);
		// 3 × 3 Tent Filter
		for (int y = -1; y <= 1; y++) {
		  for (int x = -1; x <= 1; x++) {
			float weight =
			  (2.0 - abs(float(x))) *
			  (2.0 - abs(float(y)));
			vec2 offset =
			  vec2(float(x), float(y)) * texelSize;
			result += texture2D(
			  source,
			  vUv + offset
			) * weight;
		  }
		}
		gl_FragColor = result / 16.0;
	  }
	`,
	depthTest: false,
	depthWrite: false,
	toneMapped: false
  });

  function filterEarthFog(source, target, spread) {
	earthTentMaterial.uniforms.source.value =
	  source.texture;
	earthTentMaterial.uniforms.texelSize.value.set(
	  spread / source.width,
	  spread / source.height
	);
	// 复用已有的全屏 Quad
	earthBlurQuad.material = earthTentMaterial;
	renderer.setRenderTarget(target);
	earthBlurQuad.render(renderer);
	// 恢复原来的降采样材质
	earthBlurQuad.material = earthBlurMaterial;
  }

  // 06. 地球大气最终合成
  const earthFogPass = new ShaderPass({
	uniforms: {
	  tDiffuse: { value: null },
	  tMask: { value: null },
	  tNear: { value: null },
	  tWide: { value: null },
	  outsideColor: {
		value: new THREE.Color(
		  earthFogConfig.outsideColor
		)
	  },
	  insideColor: {
		value: new THREE.Color(
		  earthFogConfig.insideColor
		)
	  },
	  rimColor: {
		value: new THREE.Color(
		  earthFogConfig.rimColor
		)
	  },
	  outsideFog: {
		value: earthFogConfig.outsideFog
	  },
	  insideFog: {
		value: earthFogConfig.insideFog
	  },
	  rimStrength: {
		value: earthFogConfig.rimStrength
	  },
	  rimPower: {
		value: earthFogConfig.rimPower
	  },
	  surfaceFade: {
		value: earthFogConfig.surfaceFade
	  }
	},
	vertexShader: fullscreenVertex,
	fragmentShader: `
	  uniform sampler2D tDiffuse;
	  uniform sampler2D tMask;
	  uniform sampler2D tNear;
	  uniform sampler2D tWide;
	  uniform vec3 outsideColor;
	  uniform vec3 insideColor;
	  uniform vec3 rimColor;
	  uniform float outsideFog;
	  uniform float insideFog;
	  uniform float rimStrength;
	  uniform float rimPower;
	  uniform float surfaceFade;
	  varying vec2 vUv;
	  void main() {
		vec4 original =
		  texture2D(tDiffuse, vUv);
		vec2 mask =
		  texture2D(tMask, vUv).rg;
		// 两种不同尺度的光雾
		vec2 nearBlur = texture2D(
		  tNear,
		  vUv
		).rg;
		vec2 wideBlur = texture2D(
		  tWide,
		  vUv
		).rg;
		if (mask.r == 0.0 && nearBlur.r == 0.0 && wideBlur.r == 0.0) {
		  gl_FragColor = original;
		  return;
		}
		// 原始地球覆盖范围
		float coverage = mask.r;
		// 1. 太阳照射权重
		float lightMask = clamp(
		  wideBlur.g /
		  max(wideBlur.r, 0.0001),
		  0.65,
		  1.0
		);
		// 2. 外部大气光雾
		float outerNear = clamp(
		  nearBlur.r * 2.0,
		  0.0,
		  1.0
		);
		float outerWide = clamp(
		  wideBlur.r * 2.0,
		  0.0,
		  1.0
		);
		float outerProfile =
		  outerNear * 0.78 +
		  outerWide * 0.22;
		vec3 outerLight =
		  outsideColor *
		  outerProfile *
		  outsideFog *
		  lightMask;
		// 3. 内部大气散射
		float innerWide = clamp(
		  (1.0 - wideBlur.r) * 2.0,
		  0.0,
		  1.0
		);
		float innerNear = clamp(
		  (1.0 - nearBlur.r) * 2.0,
		  0.0,
		  1.0
		);
		// 越靠近地球边缘，冰蓝色越明显
		float rim = pow(
		  innerNear,
		  rimPower
		);
		// 蓝色到冰蓝色的渐变
		vec3 atmosphereColor = mix(
		  insideColor,
		  rimColor,
		  rim
		);
		vec3 innerLight =
		  atmosphereColor *
		  innerWide *
		  insideFog *
		  lightMask;
		// 4. 最明亮的冰蓝色区域
		vec3 rimLight =
		  rimColor *
		  rim *
		  rimStrength *
		  lightMask;
		// 5. 地球表面的空气透视
		// 模拟大气对地表原始颜色的遮蔽
		float extinction =
		  innerWide *
		  surfaceFade *
		  coverage *
		  lightMask;
		vec3 surface =
		  original.rgb *
		  (1.0 - extinction);
		// 6. 内外大气合成
		vec3 atmosphere = mix(
		  outerLight,
		  innerLight + rimLight,
		  coverage
		);
		gl_FragColor = vec4(
		  surface + atmosphere,
		  original.a
		);
	  }
	`
  });
  // 手动绑定实际渲染纹理
  earthFogPass.uniforms.tMask.value =
	earthMaskTarget.texture;
  earthFogPass.uniforms.tNear.value =
	earthNearFiltered.texture;
  earthFogPass.uniforms.tWide.value =
	earthWideFiltered.texture;
  earthFogPass.material.depthTest = false;
  earthFogPass.material.depthWrite = false;
  earthFogPass.material.toneMapped = false;

  // 地表、光源与遮罩不自转，只有 pSphere4 云层逐帧变化。
  // 重新进入 AB、移动镜头或调整画布时才生成遮罩。
  const sunDirection = new THREE.Vector3();

  let maskTop;
  let hasFog = false;
  let fogAB = -1;
  function renderEarthFog() {
	camera.updateMatrixWorld();
	let top = maskTop(camera);
	if (top === 0) return false;
	earthMaskMaterial.uniforms.sunView.value
	  .copy(sunDirection).transformDirection(camera.matrixWorldInverse);
	const previousTarget = renderer.getRenderTarget();
	renderer.setRenderTarget(earthMaskTarget);
	renderer.render(earthMaskScene, camera);

	let source = earthMaskTarget;
	const blur = earthBlurMaterial.uniforms;
	for (let i = earthFogConfig.skipFirstBlur ? 1 : 0; i < earthBlurTargets.length; i++) {
	  const target = earthBlurTargets[i];
	  // 上一层偏移最多 2 个纹素，加双线性采样和取整余量。逐层扩大范围。
	  top += 3 / source.height + 1 / target.height;
	  blur.maxY.value = top;
	  blur.source.value = source.texture;
	  blur.texelSize.value.set(1 / source.width, 1 / source.height);
	  renderer.setRenderTarget(target);
	  earthBlurQuad.render(renderer);
	  source = target;
	}
	filterEarthFog(earthBlurTargets[4], earthNearFiltered, earthFogConfig.nearSpread);
	filterEarthFog(earthBlurTargets[6], earthWideFiltered, earthFogConfig.wideSpread);
	renderer.setRenderTarget(previousTarget);
	return true;
  }

  // 场景保留原先的 HDR 精度和 MSAA。大气合成只写全屏颜色，不需要第二组多采样颜色和深度。
  const sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
	type: THREE.HalfFloatType, samples: earthFogConfig.samples, resolveDepthBuffer: false
  });
  const fogTarget = new THREE.WebGLRenderTarget(1, 1, {
	type: THREE.HalfFloatType, depthBuffer: false
  });
  const scenePass = new RenderPass(scene, camera);
  const outputPass = new OutputPass();
  outputPass.renderToScreen = true;

  function drawScene(withFog) {
	const previous = renderer.getRenderTarget();
	scenePass.render(renderer, null, sceneTarget);
	if (withFog) earthFogPass.render(renderer, fogTarget, sceneTarget);
	outputPass.render(renderer, null, withFog ? fogTarget : sceneTarget);
	renderer.setRenderTarget(previous);
  }
  /* 1. 环境光：保证阴影面不会完全死黑 */
  const ambientLight = new THREE.AmbientLight(
	0xffffff,
	1
  );
  scene.add(ambientLight);
  /* 2. 主光：模拟太阳照射地球 */
  const sunLight = new THREE.DirectionalLight(
	0xffffff,
	3
  );
  sunLight.position.set(110, 80, 150);
  scene.add(sunLight);
  sunDirection.subVectors(sunLight.position, sunLight.target.position).normalize();
  // ACT01、ACT02 使用同一组固定在世界原点的星空。
  scene.add(starField);
  // 保存云层模型，供后面的动画循环使用
  const earthCloudMeshes = [];
  let earthModel;
  const modelReady = new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'earth2.glb').then(gltf => {
	gltf.scene.traverse((child) => {
	  if (!child.isMesh) return;
	  // 地球本体
	  if (child.name.startsWith('pSphere1')) {
		const material = child.material;
		// 地表基础色调
		material.color.set('#a3abb8');
		// 删除城市自发光
		material.emissiveMap = null;
		material.emissive.set(0x000000);
		material.emissiveIntensity = 0;
		// 地表反射属性
		material.roughness = 0.92;
		material.metalness = 0.05;
		// 地球本体调色
		material.onBeforeCompile = (shader) => {
		  shader.fragmentShader =
			shader.fragmentShader.replace(
			  '#include <color_fragment>',
			  `
			  #include <color_fragment>
			  // 计算原始颜色的亮度
			  float luminance = dot(
				diffuseColor.rgb,
				vec3(0.2126, 0.7152, 0.0722)
			  );
			  // 饱和度
			  float saturation = 0.65;
			  diffuseColor.rgb = mix(
				vec3(luminance),
				diffuseColor.rgb,
				saturation
			  );
			  `
			);
		};
		material.needsUpdate = true;
		// 创建地球遮罩模型
		// 直接复用原模型的几何体
		const proxy = new THREE.Mesh(
		  child.geometry,
		  earthMaskMaterial
		);
		proxy.matrixAutoUpdate = false;
		earthMaskScene.add(proxy);
		earthMaskMeshes.push({
		  source: child,
		  proxy: proxy
		});
	  }
	  // 原有云层
	  if (child.name.startsWith('pSphere4')) {
		child.scale.setScalar(0.993);
		earthCloudMeshes.push(child);
		child.material.transparent = true;
		child.material.opacity = 0.7;
		child.rotation.y =
		  THREE.MathUtils.degToRad(0);
	  }
	  // 关闭原来的大气层
	  if (child.name.startsWith('pSphere5')) {
		child.visible = false;
	  }
	});
	// 保持原来的模型尺寸及镜头关系
	gltf.scene.scale.setScalar(1);
	earthModel = gltf.scene;
	scene.add(earthModel);
	earthModel.updateWorldMatrix(true, true);
	maskTop = createMaskBounds(earthMaskMeshes);
	for (const {source, proxy} of earthMaskMeshes) {
	  proxy.matrix.copy(source.matrixWorld);
	  proxy.matrixWorldNeedsUpdate = true;
	}
  });

  function createOrbit(a, e) {
	  const b = a * Math.sqrt(1 - e * e);
	  const curve = new THREE.EllipseCurve(
	  0, 0,       // 椭圆中心
	  a,          // X 方向半径
	  b,          // Z 方向半径
	  0,          // 起始角度
	  Math.PI * 2,// 结束角度
	  false,      // 是否顺时针
	  0           // 旋转角度
	);
	const points = curve.getPoints(200);//知道公式之后把data传入curve.getPoints()方法中，返回一个包含所有点的数组
	const geometry = new THREE.BufferGeometry().setFromPoints(
	  points.map(point =>
		new THREE.Vector3(
		  point.x - a * e,
		  0,
		  point.y
		)
	  )
	);
	const material = new THREE.LineBasicMaterial({
	  color: 0xaaaaaa,
	  transparent: true,
	  opacity: 0,
	  depthWrite: false
	});
	solarMaterials.push(material);
	const orbit = new THREE.LineLoop(geometry, material);
	solarSystemGroup.add(orbit);
	return orbit;
  }
  const planets = [];

  function createPlanet(a, e, period, startAngle, radius) {
	// 自动创建这颗行星的轨道
	createOrbit(a, e);
	// 白色海王星会占满近景。提高轮廓精度并在透明轨道、星点之后绘制。
	const closeUp = planets.length === 7;
	const geometry = closeUp
	  ? new THREE.SphereGeometry(radius, 128, 80)
	  : new THREE.SphereGeometry(radius, 16, 16);
	const material = new THREE.MeshBasicMaterial({
	  color: 0xffffff,
	  transparent: true,
	  opacity: 0,
	  depthWrite: false
	});
	solarMaterials.push(material);
	const mesh = new THREE.Mesh(geometry, material);
	if (closeUp) mesh.renderOrder = 1;
	solarSystemGroup.add(mesh);
	// 保存这颗行星的运动参数
	const b = a * Math.sqrt(1 - e * e);
	const planet = {
	  mesh: mesh,
	  a: a,
	  b: b,
	  e: e,
	  period: period,
	  meanAnomaly: startAngle
	};
	planets.push(planet);
	return planet;
  }
  const sunGeometry = new THREE.SphereGeometry(
	solarLayout.sunRadius,
	32,
	32
  );
  const sunMaterial = new THREE.MeshBasicMaterial({
	color: 0xffffff,
	transparent: true,
	opacity: 0,
	depthWrite: false
  });
  solarMaterials.push(sunMaterial);
  const sun = new THREE.Mesh(sunGeometry, sunMaterial);
  solarSystemGroup.add(sun);
  solarSystemGroup.visible = false;
  //初始化行星
  createPlanet(
	0.3871 * solarLayout.innerOrbitScale,
	0.2056,
	87.969,
	Math.PI * 0.65,
	solarLayout.planetRadii.mercury
  );
  createPlanet(
	0.7233 * solarLayout.innerOrbitScale,
	0.0068,
	224.701,
	Math.PI / 4,
	solarLayout.planetRadii.venus
  );
  createPlanet(
	1 * solarLayout.innerOrbitScale,
	0.0167,
	365.256,
	0,
	solarLayout.planetRadii.earth
  );
  createPlanet(
	1.5237 * solarLayout.innerOrbitScale,
	0.0934,
	686.980,
	Math.PI,
	solarLayout.planetRadii.mars
  );
  createPlanet(
	5.2028,
	0.0489,
	4332.59,
	Math.PI * 1.5,
	solarLayout.planetRadii.jupiter
  );
  createPlanet(
	9.5388,
	0.0565,
	10759.2,
	Math.PI / 3,
	solarLayout.planetRadii.saturn
  );
  createPlanet(
	19.1914,
	0.0463,
	30688.5,
	Math.PI * 1.2,
	solarLayout.planetRadii.uranus
  );
  createPlanet(
	30.0611,
	0.0095,
	60182,
	Math.PI,
	solarLayout.planetRadii.neptune
  );

  function solveKepler(M, e) {
	let E = M;
	for (let i = 0; i < 5; i++) {
	  const f = E - e * Math.sin(E) - M;
	  const fPrime = 1 - e * Math.cos(E);
	  E = E - f / fPrime;
	}
	return E;
  }

  // ACT02 · 固定行星初始位置

  function initializePlanetPositions() {
	planets.forEach((planet) => {
	  // 根据创建行星时保存的初始 meanAnomaly
	  // 只计算一次偏近点角
	  const E = solveKepler(
		planet.meanAnomaly,
		planet.e
	  );
	  // 写入太阳系 Group 内的局部坐标
	  planet.mesh.position.x =
		planet.a * (Math.cos(E) - planet.e);
	  planet.mesh.position.y = 0;
	  planet.mesh.position.z =
		planet.b * Math.sin(E);
	});
  }
  initializePlanetPositions();

  // ACT02 · 将白色地球设为太阳系新原点
  // 获取白色地球在原太阳系中的局部坐标
  const solarEarthLocal = planets[2].mesh.position.clone();
  // 将整个内层太阳系反向移动
  // 使白色地球与外层 Group 的原点重合
  solarSystemGroup.position
	.copy(solarEarthLocal)
	.negate();

  // ACT02 · 太阳系方向自动对齐

  // 01. 计算太阳系中地球指向海王星的方向
  const solarForward = new THREE.Vector3()
	.subVectors(
	  planets[7].mesh.position,
	  planets[2].mesh.position
	)
	.normalize();

  // 02. 计算 B 点相机的观察方向
  const cameraForward = new THREE.Vector3()
	.subVectors(
	  cameraPoints.B.lookAt,
	  cameraPoints.B.position
	)
	.normalize();

  // 03. 旋转整个太阳系，使两个方向重合
  solarSystemRoot.quaternion.setFromUnitVectors(
	solarForward,
	cameraForward
  );

  // ACT02 · 太阳系平面水平校正
  // 获取旋转后太阳系平面的法线
  const solarNormal = new THREE.Vector3(0, 1, 0)
	.applyQuaternion(solarSystemRoot.quaternion);
  // 计算 B 点画面中的垂直方向
  const screenUp = new THREE.Vector3(0, 1, 0)
	.projectOnPlane(cameraForward)
	.normalize();
  // 计算需要修正的旋转角度
  const rollAngle = Math.atan2(
	cameraForward.dot(
	  new THREE.Vector3().crossVectors(
		solarNormal,
		screenUp
	  )
	),
	solarNormal.dot(screenUp)
  );
  // 沿观察方向旋转太阳系平面
  const rollQuaternion = new THREE.Quaternion()
	.setFromAxisAngle(
	  cameraForward,
	  rollAngle +
	  THREE.MathUtils.degToRad(solarLayout.orbitRoll)
	);
  solarSystemRoot.quaternion.premultiply(
	rollQuaternion
  );
  solarSystemRoot.updateWorldMatrix(true, true);
  const solarNeptuneWorld = planets[7].mesh.getWorldPosition(new THREE.Vector3());
  const {points, routes} = earthPath(solarNeptuneWorld, cameraForward, solarSystemRoot.quaternion);
  const cameraController = createCameraController(camera, points, routes);
  const logo = document.getElementById('first-view-art');
  const { smoothstep, clamp } = THREE.MathUtils;
  const cfg = firstViewConfig;

  let lastAB = -1, lastBC = -1;
  let coveredTail = 0;
  const drawingSize = new THREE.Vector2();

  function solarProgress(bc) {
	const p = clamp((bc - cfg.revealHold) / (1 - cfg.revealHold), 0, 1);
	return approachProgress(p, cfg.approachEase);
  }

  // 只在初始化和视口变化时测量。独立测试相机沿真实 BC 曲线检查四角射线，
  // 留 1% 边缘余量，避免越过能看见轮廓的帧。正向运镜不使用这项补偿。
  function measureWhiteTail() {
	const probe = camera.clone();
	const controller = createCameraController(probe, points, routes);
	const offset = new THREE.Vector3();
	const ray = new THREE.Vector3();
	const radius = solarLayout.planetRadii.neptune * solarLayout.scale;
	const inset = radius * 0.99;
	const coversScreen = bc => {
	  controller.updateRoute('BC', solarProgress(bc));
	  probe.updateMatrixWorld();
	  offset.subVectors(solarNeptuneWorld, probe.position);
	  const distanceSq = offset.lengthSq();
	  if (distanceSq <= (radius + probe.near - 1e-7) ** 2) return false;
	  for (const x of [-1, 1]) for (const y of [-1, 1]) {
		ray.set(x, y, 0).unproject(probe).sub(probe.position).normalize();
		const along = ray.dot(offset);
		if (along <= 0 || distanceSq - along * along > inset * inset) return false;
	  }
	  return true;
	};
	if (!coversScreen(1) || cfg.solarFadeEnd >= 1) return 0;
	let lo = Math.max(cfg.solarFadeEnd, 0.85), hi = 1;
	for (let i = 0; i < 16; i++) {
	  const mid = (lo + hi) / 2;
	  if (coversScreen(mid)) hi = mid;
	  else lo = mid;
	}
	return 1 - hi;
  }

  function resize(width, height) {
	camera.aspect = width / height;
	camera.updateProjectionMatrix();
	renderer.getDrawingBufferSize(drawingSize);
	const { x, y } = drawingSize;
	sceneTarget.setSize(x, y);
	fogTarget.setSize(x, y);
	const scale = earthFogConfig.maskScale;
	earthMaskTarget.setSize(Math.max(1, Math.floor(x * scale)), Math.max(1, Math.floor(y * scale)));
	earthBlurTargets.forEach((target, i) => {
	  if (!i && earthFogConfig.skipFirstBlur) return target.setSize(1, 1);
	  target.setSize(Math.max(1, Math.floor(width / 2 ** i)), Math.max(1, Math.floor(height / 2 ** i)));
	});
	earthNearFiltered.setSize(earthBlurTargets[4].width, earthBlurTargets[4].height);
	earthWideFiltered.setSize(earthBlurTargets[6].width, earthBlurTargets[6].height);
	resizeFirstViewBackground();
	coveredTail = measureWhiteTail();
	lastAB = lastBC = fogAB = -1;
  }

  function render({ ab, bc }, dt) {
	const earth = bc === 0;
	const withFog = earth && earthMaskMeshes.length > 0;
	const moved = lastAB !== ab || lastBC !== bc;
	// AB 每帧照常画云。BC 停止时也累计原有云层相位，保证回滚连续。
	for (const cloud of earthCloudMeshes) cloud.rotation.y -= dt * 0.005;
	if (!moved && !earth) return;
	if (moved) {
	  if (earth) cameraController.updateRoute('AB', ab);
	  else cameraController.updateRoute('BC', solarProgress(bc));
	  earthModel.visible = earth;
	  scene.environment = earth ? earthEnvironment : null;
	  setSolarOpacity(smoothstep(bc, cfg.solarFadeStart, cfg.solarFadeEnd));
	  const brightness = earth ? cfg.backgroundIntensity * (1 - smoothstep(ab, 0, cfg.backgroundFadeEnd)) : 0;
	  scene.backgroundIntensity = brightness;
	  scene.background = earth && brightness === 0 ? black : firstViewTexture;
	  const opacity = earth ? cfg.logoOpacity * (1 - smoothstep(ab, 0, cfg.logoFadeEnd)) : 0;
	  if (opacity !== lastLogo) logo.style.opacity = String(lastLogo = opacity);
	  if (withFog && fogAB !== ab) {
		hasFog = renderEarthFog();
		fogAB = ab;
	  }
	  lastAB = ab;
	  lastBC = bc;
	}
	renderer.toneMappingExposure = 0.7;
	drawScene(withFog && hasFog);
  }
  let lastLogo = -1;
  return {
	ready: Promise.all([skyReady, hdrReady, modelReady]), resize, render, maxDpr: 2,
	get coveredTail() { return coveredTail; },
	hide() {
	  lastAB = lastBC = lastLogo = -1;
	  logo.style.opacity = '0';
	},
	state: cameraController.getState
  };
}
// The cloud layer stays animated at rest.
	 	 	        
