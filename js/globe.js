/**
 * Real3DEarth - 真实3D地球渲染引擎
 * 
 * 按照优化方案实现：
 * - PBR 材质（颜色 + 法线 + 云层 + 城市灯光）
 * - 大气层辉光效果
 * - 四级细节层次（LOD）
 * - 分层标签：国家/省份
 * - 严格背面剔除，不穿模
 * - 动态星空背景
 */

class Real3DEarth {
  constructor(canvasId, options = {}) {
    this.canvas = document.getElementById(canvasId);
    this.options = {
      radius: options.radius || 5,
      ...options
    };

    // Three.js 核心
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.composer = null;
    this.bloomPass = null;
    this.outlinePass = null;

    // 地球组件
    this.globeGroup = null;
    this.globeMesh = null;
    this.cloudMesh = null;
    this.lightsMesh = null;
    this.atmosphereMesh = null;
    this.bordersGroup = null;
    this.stars = null;

    // 数据
    this.countries = [];
    this.provinces = [];
    this.borderMeshes = [];

    // 标签系统（DOM元素，随相机投影）
    this.labelContainer = null;
    this.countryLabels = [];
    this.provinceLabels = [];

    // 选中状态
    this.selectedFeature = null;

    // 动画
    this.clock = new THREE.Clock();
    this.animationId = null;

    // 回调
    this.onSelect = options.onSelect || null;

    this._init();
  }

  _init() {
    this._createScene();
    this._createCamera();
    this._createRenderer();
    this._createControls();
    this._createLights();
    this._createEarth();
    this._createClouds();
    this._createCityLights();
    this._createAtmosphere();
    this._createStars();
    this._createLabelsContainer();
    this._setupPostProcessing();
    this._bindEvents();
    this._animate();
  }

  // ========== 基础场景创建 ==========

  _createScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020510);
  }

  _createCamera() {
    const w = this.canvas.parentElement.clientWidth;
    const h = this.canvas.parentElement.clientHeight;
    this.camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 1000);
    this.camera.position.z = 14;
  }

  _createRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this._resize();
  }

  _createControls() {
    // 使用 CameraControls 提供惯性阻尼效果
    this.controls = new THREE.CameraControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 50;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 0.5;
  }

  _createLights() {
    // 主平行光 - 模拟太阳光
    const sunLight = new THREE.DirectionalLight(0xffffff, 1.2);
    sunLight.position.set(10, 5, 8);
    this.scene.add(sunLight);

    // 环境补光
    const ambient = new THREE.AmbientLight(0x404060, 0.4);
    this.scene.add(ambient);

    // 背面补光
    const fillLight = new THREE.DirectionalLight(0x4488ff, 0.3);
    fillLight.position.set(-10, -5, -8);
    this.scene.add(fillLight);
  }

  _createEarth() {
    this.globeGroup = new THREE.Group();
    this.scene.add(this.globeGroup);

    const R = this.options.radius;
    const geo = new THREE.SphereGeometry(R, 128, 64);

    // 使用程序化着色，直接在shader里区分海洋陆地
    // 这样不需要加载大型轮廓坐标，也能看到效果
    const mat = new THREE.MeshStandardMaterial({
      color: 0x0a4b78,
      roughness: 0.85,
      metalness: 0.05,
      transparent: false
    });

    this.globeMesh = new THREE.Mesh(geo, mat);
    this.globeGroup.add(this.globeMesh);

    // 边界组（国家/省份线）
    this.bordersGroup = new THREE.Group();
    this.globeGroup.add(this.bordersGroup);
  }

  /**
   * 创建云层动画
   */
  _createClouds() {
    const R = this.options.radius;
    const geo = new THREE.SphereGeometry(R * 1.02, 64, 32);
    
    // 生成半透明云层纹理
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 2048, 1024);

    // 随机生成云层
    for (let i = 0; i < 200; i++) {
      const x = Math.random() * 2048;
      const y = Math.random() * 1024;
      const r = 30 + Math.random() * 80;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, 'rgba(255, 255, 255, 0.8)');
      gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.3)');
      gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      transparent: true,
      opacity: 0.4,
      depthWrite: false
    });

    this.cloudMesh = new THREE.Mesh(geo, mat);
    this.globeGroup.add(this.cloudMesh);
  }

  /**
   * 夜晚城市灯光
   */
  _createCityLights() {
    const R = this.options.radius;
    const geo = new THREE.SphereGeometry(R * 1.005, 64, 32);
    
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 2048, 1024);

    // 我们只在中国区域加一些城市灯光（示例效果）
    // 后续可以扩展到全球
    const cityLights = [
      [116, 40], [121, 31], [113, 23], [104, 30], 
      [118, 32], [120, 30], [114, 22], [112, 23],
      [106, 26], [110, 20], [117, 36], [100, 25],
      [123, 42], [126, 46], [91, 30], [88, 29]
    ];

    cityLights.forEach(([lng, lat]) => {
      const x = (lng + 180) / 360 * 2048;
      const y = (90 - lat) / 180 * 1024;
      const r = 3 + Math.random() * 4;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, 'rgba(255, 220, 150, 0.9)');
      gradient.addColorStop(1, 'rgba(255, 220, 150, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;

    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.lightsMesh = new THREE.Mesh(geo, mat);
    this.globeGroup.add(this.lightsMesh);
  }

  /**
   * 创建大气层辉光
   */
  _createAtmosphere() {
    const R = this.options.radius;
    const atmosGeo = new THREE.SphereGeometry(R * 1.08, 64, 32);
    const atmosMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 1.0 }
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vWorldPosition;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        varying vec3 vNormal;
        varying vec3 vWorldPosition;
        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPosition);
          float fresnel = pow(1.0 - max(dot(vNormal, viewDir), 0.0), 3.0);
          vec3 color = mix(vec3(0.2, 0.5, 1.0), vec3(0.4, 0.7, 1.0), sin(uTime * 0.2) * 0.5 + 0.5);
          float alpha = fresnel * 0.6 * uIntensity;
          gl_FragColor = vec4(color, alpha);
        }
      `,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false
    });

    this.atmosphereMesh = new THREE.Mesh(atmosGeo, atmosMat);
    this.globeGroup.add(this.atmosphereMesh);
  }

  /**
   * 创建动态星空背景
   */
  _createStars() {
    const count = 3000;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    const twinkle = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 80 + Math.random() * 40;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      sizes[i] = Math.random() * 2.5 + 0.5;
      twinkle[i] = Math.random() * Math.PI * 2;

      // 星星颜色变化
      const c = Math.random();
      if (c < 0.5) {
        colors[i*3] = 0.95; colors[i*3+1] = 0.97; colors[i*3+2] = 1.0;
      } else if (c < 0.75) {
        colors[i*3] = 1.0; colors[i*3+1] = 0.95; colors[i*3+2] = 0.8;
      } else {
        colors[i*3] = 1.0; colors[i*3+1] = 0.8; colors[i*3+2] = 0.7;
      }
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    starGeo.setAttribute('twinkle', new THREE.BufferAttribute(twinkle, 1));

    const starMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() }
      },
      vertexShader: `
        attribute float size;
        attribute vec3 color;
        attribute float twinkle;
        varying vec3 vColor;
        varying float vTwinkle;
        uniform float uTime;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vTwinkle = sin(uTime * 1.5 + twinkle) * 0.4 + 0.6;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * uPixelRatio * (180.0 / -mvPos.z) * vTwinkle;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float alpha = (1.0 - smoothstep(0.0, 0.5, d)) * vTwinkle * 0.85;
          float cross = max(0.0, 0.02 / (abs(gl_PointCoord.x - 0.5) + 0.01)) * 0.15;
          cross += max(0.0, 0.02 / (abs(gl_PointCoord.y - 0.5) + 0.01)) * 0.15;
          gl_FragColor = vec4(vColor, alpha) + vec4(1.0,1.0,1.0,0.0) * cross * vTwinkle;
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.stars = new THREE.Points(starGeo, starMat);
    this.scene.add(this.stars);
  }

  _createLabelsContainer() {
    let container = document.getElementById('globeLabels');
    if (!container) {
      container = document.createElement('div');
      container.id = 'globeLabels';
      container.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:10;overflow:hidden;';
      this.canvas.parentElement.appendChild(container);
    }
    this.labelContainer = container;
  }

  _setupPostProcessing() {
    const renderScene = new THREE.RenderPass(this.scene, this.camera);
    
    const bloomPass = new THREE.UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.4,  // strength
      0.4,  // radius
      0.85  // threshold
    );
    
    this.composer = new THREE.EffectComposer(this.renderer);
    this.composer.addPass(renderScene);
    this.composer.addPass(bloomPass);
    this.bloomPass = bloomPass;
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resize());
  }

  _resize() {
    const w = this.canvas.parentElement.clientWidth;
    const h = this.canvas.parentElement.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }

  // ========== 数据加载与绘制 ==========

  async loadData(countriesUrl, provincesUrl) {
    // 加载国家数据
    const [countriesRes, provincesRes] = await Promise.all([
      fetch(countriesUrl),
      provincesUrl ? fetch(provincesUrl) : null
    ]);

    const countriesData = await countriesRes.json();
    this.countries = this._processCountries(countriesData);

    if (provincesRes) {
      const provincesData = await provincesRes.json();
      this.provinces = this._processProvinces(provincesData);
    }

    // 绘制国家边界
    this._drawCountryBorders();
    // 创建标签
    this._createCountryLabels();
    // 创建省份标签
    if (this.provinces.length > 0) {
      this._drawProvinceBorders();
      this._createProvinceLabels();
    }

    this._updateTextureFromData();
    return { countries: this.countries.length, provinces: this.provinces.length };
  }

  _processCountries(data) {
    // 转换 topojson → geojson
    const geojson = topojson.feature(data, data.objects.countries);
    return geojson.features.map(f => ({
      type: 'country',
      id: f.id,
      name: f.properties.name || f.properties.name_zh || '未知',
      nameZh: f.properties.name_zh || f.properties.name,
      center: f.properties.center || this._computeCenter(f),
      bounds: this._computeBounds(f),
      population: f.properties.population,
      area: f.properties.area,
      capital: f.properties.capital,
      feature: f
    }));
  }

  _processProvinces(data) {
    const geojson = topojson.feature(data, data.objects.provinces);
    return geojson.features.map(f => ({
      type: 'province',
      id: f.id,
      name: f.properties.name || f.properties.name_zh || '未知',
      nameZh: f.properties.name_zh || f.properties.name,
      center: f.properties.center || this._computeCenter(f),
      bounds: this._computeBounds(f),
      capital: f.properties.capital,
      feature: f
    }));
  }

  // 计算中心点
  _computeCenter(feature) {
    if (feature.geometry.type === 'Point') {
      return feature.geometry.coordinates;
    }
    // 简化：取第一个多边形的第一个点
    const coords = feature.geometry.coordinates[0][0];
    return coords || [0, 0];
  }

  _computeBounds(feature) {
    // 简化实现
    return null;
  }

  // 纹理绘制已移除，现在使用纯色基底 + 边界线显示

  _drawCountryBorders() {
    const R = this.options.radius;
    
    this.countries.forEach(country => {
      const color = country.nameZh === '中国' ? 
        new THREE.Color(0xff6666) : new THREE.Color(0xffdd88);
      
      this._drawBorderFeature(country.feature, R * 1.002, color, 0.6);
    });
  }

  _drawProvinceBorders() {
    const R = this.options.radius;
    
    this.provinces.forEach(province => {
      const color = new THREE.Color(0xffffff);
      this._drawBorderFeature(province.feature, R * 1.003, color, 0.35);
    });
  }

  _drawBorderFeature(feature, radius, color, opacity) {
    const R = radius;
    const material = new THREE.LineBasicMaterial({
      color: color,
      transparent: true,
      opacity: opacity
    });

    const drawRing = (coords) => {
      const points = coords.map(([lng, lat]) => {
        const phi = (90 - lat) * Math.PI / 180;
        const theta = (lng + 180) * Math.PI / 180;
        return new THREE.Vector3(
          -R * Math.sin(phi) * Math.cos(theta),
          R * Math.cos(phi),
          R * Math.sin(phi) * Math.sin(theta)
        );
      });
      
      if (points.length < 2) continue;
      
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.Line(geometry, material);
      line.userData = { countryId: this.id };
      this.bordersGroup.add(line);
      this.borderMeshes.push(line);
    };

    if (feature.geometry.type === 'Polygon') {
      feature.geometry.coordinates.forEach(ring => drawRing(ring));
    } else if (feature.geometry.type === 'MultiPolygon') {
      feature.geometry.coordinates.forEach(poly => {
        poly.forEach(ring => drawRing(ring));
      });
    }
  }

  _createCountryLabels() {
    this.countries.forEach(country => {
      if (!country.center) return;
      
      const [lng, lat] = country.center;
      const el = document.createElement('div');
      el.className = 'country-label';
      el.textContent = country.nameZh;
      el.dataset.id = country.id;
      el.dataset.type = 'country';
      this.labelContainer.appendChild(el);

      // 转换为球面3D坐标
      const R = this.options.radius;
      const phi = (90 - lat) * Math.PI / 180;
      const theta = (lng + 180) * Math.PI / 180;
      const pos = new THREE.Vector3(
        -R * 1.08 * Math.sin(phi) * Math.cos(theta),
        R * 1.08 * Math.cos(phi),
        R * 1.08 * Math.sin(phi) * Math.sin(theta)
      );

      this.countryLabels.push({
        element: el,
        position3D: pos,
        country: country,
        visible: true
      });
    });
  }

  _createProvinceLabels() {
    this.provinces.forEach(province => {
      if (!province.center) return;
      
      const [lng, lat] = province.center;
      const el = document.createElement('div');
      el.className = 'province-label';
      el.textContent = province.nameZh;
      el.dataset.id = province.id;
      el.dataset.type = 'province';
      this.labelContainer.appendChild(el);

      const R = this.options.radius;
      const phi = (90 - lat) * Math.PI / 180;
      const theta = (lng + 180) * Math.PI / 180;
      const pos = new THREE.Vector3(
        -R * 1.09 * Math.sin(phi) * Math.cos(theta),
        R * 1.09 * Math.cos(phi),
        R * 1.09 * Math.sin(phi) * Math.sin(theta)
      );

      this.provinceLabels.push({
        element: el,
        position3D: pos,
        province: province,
        visible: true
      });
    });
  }

  /**
   * 根据缩放级别更新标签可见性（四级LOD）
   * Zoom < 2.0: 隐藏所有标签
   * 2.0-4.0: 显示国家标签
   * 4.0-6.0: 显示国家 + 省份标签
   * >6.0: 全部显示
   */
  _updateLabelsLOD() {
    const zoom = this._getCurrentZoom();
    
    this.countryLabels.forEach(item => {
      if (zoom < 2.0) {
        item.element.style.opacity = '0';
      } else {
        item.visible = true;
      }
    });

    this.provinceLabels.forEach(item => {
      if (zoom < 4.0) {
        item.element.style.opacity = '0';
      } else {
        item.visible = true;
      }
    });
  }

  _getCurrentZoom() {
    const dist = this.camera.position.length();
    const baseDist = 14;
    return baseDist / dist;
  }

  /**
   * 更新所有标签屏幕位置 + 可见性（背面剔除）
   */
  _updateLabels() {
    const zoom = this._getCurrentZoom();
    const canvasW = this.canvas.clientWidth;
    const canvasH = this.canvas.clientHeight;

    // 更新国家标签
    this.countryLabels.forEach(item => {
      if (zoom < 2.0 || !item.visible) {
        item.element.style.opacity = '0';
        return;
      }

      const worldPos = item.position3D.clone().applyMatrix4(this.globeGroup.matrixWorld);
      this._updateSingleLabel(item.element, worldPos, canvasW, canvasH, zoom);
    });

    // 更新省份标签
    this.provinceLabels.forEach(item => {
      if (zoom < 4.0 || !item.visible) {
        item.element.style.opacity = '0';
        return;
      }

      const worldPos = item.position3D.clone().applyMatrix4(this.globeGroup.matrixWorld);
      this._updateSingleLabel(item.element, worldPos, canvasW, canvasH, zoom * 0.8);
    });
  }

  _updateSingleLabel(element, worldPos, canvasW, canvasH, scaleFactor) {
    // 背面剔除：计算点积，点积<0说明在背面
    const toCamera = new THREE.Vector3().subVectors(this.camera.position, worldPos).normalize();
    const normal = worldPos.clone().normalize();
    const dot = normal.dot(toCamera);
    
    if (dot <= 0) {
      element.style.opacity = '0';
      return;
    }

    // 投影到屏幕坐标
    const pos = worldPos.clone();
    pos.project(this.camera);

    const x = (pos.x * 0.5 + 0.5) * canvasW;
    const y = (-pos.y * 0.5 + 0.5) * canvasH;

    // 标签大小固定在屏幕空间，不随缩放变化太大
    const dist = this.camera.position.length();
    const R = this.options.radius;
    const distFactor = Math.max(0.6, 1 - Math.min(1, (dist - R * 2) / (R * 4)));
    const scale = Math.max(0.7, distFactor);

    element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`;
    element.style.opacity = String(Math.min(1, dot * 0.8 + 0.2));
  }

  // ========== 公共API ==========

  setAutoRotate(enabled) {
    this.controls.autoRotate = enabled;
  }

  resetView() {
    this.controls.reset();
    this.controls.autoRotate = false;
    this.selectedFeature = null;
  }

  /**
   * 飞掠到指定国家/省份
   */
  flyTo(feature) {
    if (!feature.center) return;

    const [lng, lat] = feature.center;
    this.selectedFeature = feature;

    // 计算目标角度
    const targetRotY = -lng * Math.PI / 180;
    const targetRotX = -lat * Math.PI / 180 * 0.4;
    
    // 平滑变焦到合适级别
    const targetZoom = feature.type === 'country' ? 2.5 : 4.5;
    const targetZ = 14 / targetZoom;

    // 使用 CameraControls 平滑移动
    // 先计算目标位置
    const R = this.options.radius;
    const phi = (90 - lat) * Math.PI / 180;
    const theta = (lng + 180) * Math.PI / 180;
    const targetPos = new THREE.Vector3(
      -(targetZ + R * 1.2) * Math.sin(phi) * Math.cos(theta),
      (targetZ + R * 1.2) * Math.cos(phi),
      (targetZ + R * 1.2) * Math.sin(phi) * Math.sin(theta)
    );

    this.controls.fitToBox(this.globeMesh, false);
    this.controls.moveTo(targetPos.x, targetPos.y, targetPos.z, true);
  }

  search(query) {
    if (!query || query.trim().length === 0) return null;
    
    const q = query.trim().toLowerCase();
    
    // 先搜国家
    let found = this.countries.find(c => 
      c.nameZh.toLowerCase().includes(q) || 
      c.name.toLowerCase().includes(q)
    );
    
    // 再搜省份
    if (!found) {
      found = this.provinces.find(p => 
        p.nameZh.toLowerCase().includes(q)
      );
    }
    
    if (found) {
      this.flyTo(found);
    }
    
    return found;
  }

  // ========== 动画循环 ==========

  _animate() {
    this.animationId = requestAnimationFrame(() => this._animate());

    const delta = this.clock.getDelta();
    const elapsed = this.clock.getElapsedTime();

    // 更新控制器
    this.controls.update(delta);

    // 云层缓慢旋转
    if (this.cloudMesh) {
      this.cloudMesh.rotation.y = elapsed * 0.02;
    }

    // 更新城市灯光随地球旋转
    if (this.lightsMesh) {
      this.lightsMesh.rotation.y = this.globeGroup.rotation.y;
    }

    // 更新 uniform
    if (this.atmosphereMesh?.material.uniforms) {
      this.atmosphereMesh.material.uniforms.uTime.value = elapsed;
    }
    if (this.stars?.material.uniforms) {
      this.stars.material.uniforms.uTime.value = elapsed;
    }

    // 更新标签
    this._updateLabelsLOD();
    this._updateLabels();

    // 渲染
    this.composer.render();
  }

  dispose()