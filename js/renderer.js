(function () {
  window.TF = window.TF || {};

  function createRenderer(canvas) {
    const THREE = window.THREE;
    if (!THREE) {
      throw new Error("Three.js failed to load. Check js/lib/three.min.js.");
    }

    const hudCanvas = document.getElementById("hudCanvas");
    const hctx = hudCanvas ? hudCanvas.getContext("2d") : null;

    // --- WebGL Renderer ---
    const webgl = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance"
    });
    webgl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    webgl.outputEncoding = THREE.sRGBEncoding;
    webgl.shadowMap.enabled = false;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x010204);
    scene.fog = new THREE.FogExp2(0x010204, 0.00145);

    const camera = new THREE.PerspectiveCamera(72, 16 / 9, 1.5, 2400);
    scene.add(camera);

    // Very dark night-heist lighting (streets stay dark unless near a light source)
    const hemiLight = new THREE.HemisphereLight(0x22324d, 0x06080e, 0.075);
    scene.add(hemiLight);

    const moonLight = new THREE.DirectionalLight(0x6b88b8, 0.075);
    moonLight.position.set(600, 1200, -450);
    scene.add(moonLight);

    const rimLight = new THREE.DirectionalLight(0x1e293b, 0.03);
    rimLight.position.set(-700, 500, 600);
    scene.add(rimLight);

    // --- Night Skybox (gradient dome, starfield, moon + halo, drifting clouds) ---
    const skyGroup = new THREE.Group();
    scene.add(skyGroup);

    // 1. Sky gradient dome
    const skyGradCanvas = document.createElement("canvas");
    skyGradCanvas.width = 64;
    skyGradCanvas.height = 256;
    const sgCtx = skyGradCanvas.getContext("2d");
    const sg = sgCtx.createLinearGradient(0, 0, 0, 256);
    sg.addColorStop(0.0, "#000102");
    sg.addColorStop(0.28, "#010206");
    sg.addColorStop(0.46, "#02050b");
    sg.addColorStop(0.54, "#03060d");
    sg.addColorStop(0.62, "#010204");
    sg.addColorStop(1.0, "#000102");
    sgCtx.fillStyle = sg;
    sgCtx.fillRect(0, 0, 64, 256);
    const skyGradTex = new THREE.CanvasTexture(skyGradCanvas);
    skyGradTex.encoding = THREE.sRGBEncoding;
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(1800, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyGradTex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    skyDome.renderOrder = -12;
    skyGroup.add(skyDome);

    // 2. Starfield across upper hemisphere
    const starCount = 460;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    let starSeed = 13379;
    const sRand = () => {
      starSeed = (starSeed * 1664525 + 1013904223) >>> 0;
      return starSeed / 4294967296;
    };
    const starTints = [
      [0.95, 0.97, 1.0],
      [0.78, 0.88, 1.0],
      [1.0, 0.94, 0.82]
    ];
    for (let i = 0; i < starCount; i++) {
      const theta = sRand() * Math.PI * 2;
      const phi = Math.acos(0.08 + sRand() * 0.92); // upper hemisphere above horizon
      const r = 1720;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
      const tint = starTints[i % starTints.length];
      const bright = 0.45 + sRand() * 0.55;
      starCol[i * 3] = tint[0] * bright;
      starCol[i * 3 + 1] = tint[1] * bright;
      starCol[i * 3 + 2] = tint[2] * bright;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute("color", new THREE.BufferAttribute(starCol, 3));
    const starMat = new THREE.PointsMaterial({
      size: 7.5,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.48,
      fog: false,
      depthWrite: false
    });
    const stars = new THREE.Points(starGeo, starMat);
    stars.renderOrder = -11;
    skyGroup.add(stars);

    // 3. Moon disc with craters + atmospheric halo
    const moonCanvas = document.createElement("canvas");
    moonCanvas.width = 256;
    moonCanvas.height = 256;
    const mCtx = moonCanvas.getContext("2d");
    const halo = mCtx.createRadialGradient(128, 128, 34, 128, 128, 126);
    halo.addColorStop(0.0, "rgba(210, 226, 255, 0.42)");
    halo.addColorStop(0.35, "rgba(130, 165, 220, 0.13)");
    halo.addColorStop(1.0, "rgba(80, 115, 180, 0.0)");
    mCtx.fillStyle = halo;
    mCtx.fillRect(0, 0, 256, 256);
    // Moon disc
    mCtx.fillStyle = "#e6eefc";
    mCtx.beginPath();
    mCtx.arc(128, 128, 42, 0, Math.PI * 2);
    mCtx.fill();
    // Subtle craters
    mCtx.fillStyle = "rgba(148, 163, 184, 0.28)";
    [[116, 118, 10], [142, 134, 8], [122, 146, 6], [136, 112, 5], [108, 135, 5]].forEach(([cx, cy, cr]) => {
      mCtx.beginPath();
      mCtx.arc(cx, cy, cr, 0, Math.PI * 2);
      mCtx.fill();
    });
    const moonTex = new THREE.CanvasTexture(moonCanvas);
    moonTex.encoding = THREE.sRGBEncoding;
    const moonMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 360),
      new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, opacity: 0.52, fog: false, depthWrite: false })
    );
    const moonDir = new THREE.Vector3(520, 720, -760).normalize().multiplyScalar(1620);
    moonMesh.position.copy(moonDir);
    moonMesh.lookAt(0, 0, 0);
    moonMesh.renderOrder = -10;
    skyGroup.add(moonMesh);

    // 4. Drifting night clouds
    const cloudCanvas = document.createElement("canvas");
    cloudCanvas.width = 256;
    cloudCanvas.height = 128;
    const cCtx = cloudCanvas.getContext("2d");
    [[72, 74, 48], [128, 56, 56], [182, 74, 46], [102, 82, 42], [156, 80, 44]].forEach(([px, py, pr]) => {
      const cg = cCtx.createRadialGradient(px, py, 4, px, py, pr);
      cg.addColorStop(0.0, "rgba(72, 92, 126, 0.48)");
      cg.addColorStop(0.6, "rgba(30, 42, 66, 0.22)");
      cg.addColorStop(1.0, "rgba(18, 28, 46, 0.0)");
      cCtx.fillStyle = cg;
      cCtx.beginPath();
      cCtx.arc(px, py, pr, 0, Math.PI * 2);
      cCtx.fill();
    });
    const cloudTex = new THREE.CanvasTexture(cloudCanvas);
    cloudTex.encoding = THREE.sRGBEncoding;
    const cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.10,
      fog: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const cloudPlaneGeo = new THREE.PlaneGeometry(520, 220);
    const skyClouds = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + sRand() * 0.3;
      const dist = 1080 + sRand() * 400;
      const h = 260 + sRand() * 420;
      const cm = new THREE.Mesh(cloudPlaneGeo, cloudMat);
      cm.position.set(Math.cos(ang) * dist, h, Math.sin(ang) * dist);
      cm.lookAt(0, h * 0.3, 0);
      const sc = 0.75 + sRand() * 0.85;
      cm.scale.set(sc, sc * 0.75, 1);
      cm.renderOrder = -9;
      skyClouds.add(cm);
    }
    skyGroup.add(skyClouds);

    // Fixed pool of dynamic point lights (kept visible=true; controlled purely by intensity to avoid shader churn)
    const DYNAMIC_LIGHT_COUNT = 8;
    const dynamicLights = [];
    for (let i = 0; i < DYNAMIC_LIGHT_COUNT; i++) {
      const pl = new THREE.PointLight(0xffffff, 0, 320, 1.45);
      pl.visible = true;
      pl.userData.key = null;
      pl.userData.targetIntensity = 0;
      scene.add(pl);
      dynamicLights.push(pl);
    }

    // Pooled static FX materials (prevents unbounded sharedMats growth on tracers/noise rings)
    const tracerRedMat = new THREE.MeshBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0.85, depthWrite: false });
    const tracerGoldMat = new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.85, depthWrite: false });
    const noiseRingMats = [];
    for (let i = 0; i < 8; i++) {
      noiseRingMats.push(
        new THREE.MeshBasicMaterial({
          color: 0xf8fafc,
          transparent: true,
          opacity: ((i + 1) / 8) * 0.4,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
    }

    // Scene groups
    const worldGroup = new THREE.Group();
    const entityGroup = new THREE.Group();
    const fxGroup = new THREE.Group();
    scene.add(worldGroup);
    scene.add(entityGroup);
    scene.add(fxGroup);

    // --- FPS camera state ---
    let camPitch = 0;
    let pointerLocked = false;
    let eyeHeightCurrent = 46;
    let fpsBobPhase = 0;
    let fpsBobAmp = 0;
    let fpsBobSpeed = 9.5;
    let currentWidth = 1280;
    let currentHeight = 720;
    let viewmodelRecoil = 0;
    let lastMuzzleCount = 0;
    let lastGunCooldown = 0;
    let titleOrbitTime = 0;

    // Reusable math helpers
    const tmpVec = new THREE.Vector3();
    const tmpTarget = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const centerNDC = new THREE.Vector2(0, 0);

    // --- Cached procedural textures ---
    const textureCache = new Map();
    const sharedMats = new Map();

    function makeCanvasTex(key, size, drawFn, repeatX = 1, repeatY = 1) {
      if (textureCache.has(key)) return textureCache.get(key);
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const ctx = c.getContext("2d");
      drawFn(ctx, size);
      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      textureCache.set(key, tex);
      return tex;
    }

    function getTiledMaterial(key, baseColor, patternFn, tileWorldSize, w, h, extra = {}) {
      const tex = makeCanvasTex(`tex_${key}`, 128, (ctx, s) => {
        ctx.fillStyle = baseColor;
        ctx.fillRect(0, 0, s, s);
        if (patternFn) patternFn(ctx, s);
      });
      const cloned = tex.clone();
      cloned.needsUpdate = true;
      cloned.wrapS = THREE.RepeatWrapping;
      cloned.wrapT = THREE.RepeatWrapping;
      cloned.repeat.set(Math.max(1, w / tileWorldSize), Math.max(1, h / tileWorldSize));
      return new THREE.MeshLambertMaterial({
        map: cloned,
        emissive: extra.emissive != null ? extra.emissive : 0x000000,
        emissiveIntensity: extra.emissiveIntensity != null ? extra.emissiveIntensity : 0,
        transparent: Boolean(extra.transparent),
        opacity: extra.opacity != null ? extra.opacity : 1,
        depthWrite: extra.depthWrite != null ? extra.depthWrite : true,
        side: extra.side != null ? extra.side : THREE.FrontSide
      });
    }

    function getSimpleMat(key, color, opts = {}) {
      const fullKey = `${key}_${color}_${opts.emissive || ""}_${opts.emissiveIntensity || ""}_${opts.opacity || ""}_${opts.side || 0}`;
      if (sharedMats.has(fullKey)) return sharedMats.get(fullKey);
      const mat = new THREE.MeshLambertMaterial({
        color,
        emissive: opts.emissive != null ? opts.emissive : 0x000000,
        emissiveIntensity: opts.emissiveIntensity != null ? opts.emissiveIntensity : 0,
        transparent: Boolean(opts.transparent),
        opacity: opts.opacity != null ? opts.opacity : 1,
        depthWrite: opts.depthWrite != null ? opts.depthWrite : true,
        side: opts.side != null ? opts.side : THREE.FrontSide
      });
      sharedMats.set(fullKey, mat);
      return mat;
    }

    function getBasicMat(key, color, opts = {}) {
      const fullKey = `b_${key}_${color}_${opts.opacity || 1}_${opts.side || 0}`;
      if (sharedMats.has(fullKey)) return sharedMats.get(fullKey);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: Boolean(opts.transparent),
        opacity: opts.opacity != null ? opts.opacity : 1,
        depthWrite: opts.depthWrite != null ? opts.depthWrite : true,
        side: opts.side != null ? opts.side : THREE.FrontSide
      });
      sharedMats.set(fullKey, mat);
      return mat;
    }

    // Signboard texture cache (matches 3D sign aspect ratio and auto-fits label text)
    function makeSignTexture(text, accentColor, bgColor, aspect = 4) {
      const ch = 128;
      const cw = Math.max(256, Math.round(ch * aspect));
      const c = document.createElement("canvas");
      c.width = cw;
      c.height = ch;
      const ctx = c.getContext("2d");
      ctx.fillStyle = bgColor || "#0f172a";
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = accentColor || "#f5b942";
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, cw - 12, ch - 12);
      const label = String(text || "").toUpperCase();
      let fontSize = 62;
      ctx.font = `900 ${fontSize}px Segoe UI, sans-serif`;
      while (ctx.measureText(label).width > cw - 48 && fontSize > 22) {
        fontSize -= 2;
        ctx.font = `900 ${fontSize}px Segoe UI, sans-serif`;
      }
      ctx.fillStyle = accentColor || "#f8fafc";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, cw / 2, ch / 2 + 2);
      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      return tex;
    }

    // Reusable unit geometries
    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const unitCylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
    const unitPlaneGeo = new THREE.PlaneGeometry(1, 1);
    const unitRingGeo = new THREE.RingGeometry(0.92, 1.0, 24);
    const lowPolySphereGeo = new THREE.IcosahedronGeometry(1, 1);
    const lowPolyConeGeo = new THREE.ConeGeometry(1, 1, 7);

    // Cached soft radial glow texture for static street/lamp ground pools
    function makeRadialGlowTex() {
      const key = "radial_glow_soft";
      if (textureCache.has(key)) return textureCache.get(key);
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
      g.addColorStop(0, "rgba(255, 255, 255, 1.0)");
      g.addColorStop(0.28, "rgba(255, 232, 178, 0.58)");
      g.addColorStop(0.62, "rgba(255, 198, 110, 0.16)");
      g.addColorStop(1, "rgba(255, 180, 80, 0.0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      textureCache.set(key, tex);
      return tex;
    }
    const radialGlowTex = makeRadialGlowTex();
    const streetGlowPoolMat = new THREE.MeshBasicMaterial({
      map: radialGlowTex,
      color: 0xffc970,
      transparent: true,
      opacity: 0.055,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const lampGlowPoolMat = new THREE.MeshBasicMaterial({
      map: radialGlowTex,
      color: 0xffd280,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    // Pedestrian signal face textures (cached)
    function makeSignalTexture(mode) {
      const key = `sig_tex_${mode}`;
      if (textureCache.has(key)) return textureCache.get(key);
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#090d14";
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, 120, 120);

      if (mode === "walk") {
        // Ice-white glowing WALK icon + label
        ctx.fillStyle = "#f0f9ff";
        ctx.beginPath();
        ctx.arc(64, 30, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#f0f9ff";
        ctx.lineWidth = 10;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(64, 44);
        ctx.lineTo(62, 68);
        ctx.moveTo(63, 49);
        ctx.lineTo(44, 62);
        ctx.moveTo(63, 49);
        ctx.lineTo(82, 58);
        ctx.moveTo(62, 68);
        ctx.lineTo(46, 89);
        ctx.moveTo(62, 68);
        ctx.lineTo(79, 89);
        ctx.stroke();
        ctx.font = "900 22px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("WALK", 64, 115);
      } else {
        // WAIT hand (bright orange-red or dimmed for flash-off)
        const col = mode === "wait" ? "#f97316" : "#431407";
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(45, 50, 38, 36, 8);
        ctx.fill();
        // Fingers
        [47, 56, 65, 74].forEach((fx, idx) => {
          const fh = idx === 0 || idx === 3 ? 24 : 30;
          ctx.beginPath();
          ctx.roundRect(fx, 50 - fh + 4, 7, fh, 3.5);
          ctx.fill();
        });
        // Thumb
        ctx.beginPath();
        ctx.roundRect(35, 62, 12, 16, 4);
        ctx.fill();
        ctx.font = "900 22px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("WAIT", 64, 115);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      textureCache.set(key, tex);
      return tex;
    }

    const sigTexWalk = makeSignalTexture("walk");
    const sigTexWait = makeSignalTexture("wait");
    const sigTexWaitDim = makeSignalTexture("wait_dim");

    // Track disposable objects created per blueprint rebuild
    let cachedBlueprint = null;
    let blueprintDisposables = [];
    let windowPanes = []; // { wall, mesh }
    let animatedLights = []; // { x, y, z, color, intensity, distance, kind, phase }
    let vanBeacons = []; // { mesh, phase }
    let signalHeads = []; // { pr, mat }
    let flickeringStreetlights = []; // { bulbMat, glowMat, baseGlowOpacity, lightEntry, baseIntensity, seed }
    let minimapCache = { bp: null, canvas: null, scale: 1 };

    function trackDisposable(obj) {
      blueprintDisposables.push(obj);
      return obj;
    }

    function clearGroup(group) {
      while (group.children.length > 0) {
        group.remove(group.children[0]);
      }
    }

    // Static InstancedMesh batcher (dramatically lowers draw calls in City & Debug City)
    const batchGeos = {
      box: unitBoxGeo,
      plane: unitPlaneGeo,
      cyl: unitCylGeo,
      sphere: lowPolySphereGeo,
      cone: lowPolyConeGeo
    };
    const staticBatches = new Map();
    const batchPos = new THREE.Vector3();
    const batchQuat = new THREE.Quaternion();
    const batchScale = new THREE.Vector3();
    const batchEuler = new THREE.Euler();

    function queueStaticInstance(geoKey, mat, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0, renderOrder = 0) {
      const key = `${geoKey}_${mat.uuid}_${renderOrder}`;
      let b = staticBatches.get(key);
      if (!b) {
        b = { geo: batchGeos[geoKey], mat, renderOrder, matrices: [] };
        staticBatches.set(key, b);
      }
      const m = new THREE.Matrix4();
      batchPos.set(px, py, pz);
      batchEuler.set(rx, ry, rz);
      batchQuat.setFromEuler(batchEuler);
      batchScale.set(sx, sy, sz);
      m.compose(batchPos, batchQuat, batchScale);
      b.matrices.push(m);
    }

    function flushStaticBatches() {
      for (const b of staticBatches.values()) {
        const count = b.matrices.length;
        if (!count) continue;
        const im = new THREE.InstancedMesh(b.geo, b.mat, count);
        for (let i = 0; i < count; i++) {
          im.setMatrixAt(i, b.matrices[i]);
        }
        im.instanceMatrix.needsUpdate = true;
        im.frustumCulled = false;
        if (b.renderOrder) im.renderOrder = b.renderOrder;
        worldGroup.add(im);
        trackDisposable(im);
      }
      staticBatches.clear();
    }

    function clearBlueprintScene() {
      staticBatches.clear();
      clearGroup(worldGroup);
      for (const d of blueprintDisposables) {
        if (d && typeof d.dispose === "function") d.dispose();
      }
      blueprintDisposables = [];
      windowPanes = [];
      animatedLights = [];
      vanBeacons = [];
      signalHeads = [];
      flickeringStreetlights = [];
      minimapCache = { bp: null, canvas: null, scale: 1 };
    }

    function addBox(parent, x, y0, z, w, h, d, mat) {
      if (w <= 0 || h <= 0 || d <= 0) return null;
      if (parent === worldGroup) {
        queueStaticInstance("box", mat, x + w / 2, y0 + h / 2, z + d / 2, w, h, d);
        return null;
      }
      const m = new THREE.Mesh(unitBoxGeo, mat);
      m.position.set(x + w / 2, y0 + h / 2, z + d / 2);
      m.scale.set(w, h, d);
      parent.add(m);
      return m;
    }

    function addFlatRect(parent, x, z, w, d, yElev, mat) {
      if (w <= 0 || d <= 0) return null;
      if (parent === worldGroup) {
        queueStaticInstance("plane", mat, x + w / 2, yElev, z + d / 2, w, d, 1, -Math.PI / 2, 0, 0);
        return null;
      }
      const m = new THREE.Mesh(unitPlaneGeo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x + w / 2, yElev, z + d / 2);
      m.scale.set(w, d, 1);
      parent.add(m);
      return m;
    }

    // --- Theme palettes ---
    const FLOOR_STYLES = {
      store: { base: "#333944", line: "#454e5d", tile: 48, accent: "#475569" },
      plaza: { base: "#333d4c", line: "#475569", tile: 52, accent: "#38bdf8" },
      tech: { base: "#25374a", line: "#334d68", tile: 48, accent: "#38bdf8" },
      jewelry: { base: "#3b2f47", line: "#523f63", tile: 52, accent: "#e879f9" },
      pawn: { base: "#383229", line: "#4c4336", tile: 48, accent: "#eab308" },
      bank: { base: "#343944", line: "#4d5566", tile: 56, accent: "#f5b942" },
      rv: { base: "#4f3e30", line: "#3d2f23", tile: 36, accent: "#c084fc" },
      luxury_rv: { base: "#2a303d", line: "#3f4759", tile: 40, accent: "#f5b942" },
      tent: { base: "#3d4635", line: "#31382b", tile: 34, accent: "#849b76" },
      shed: { base: "#4b3828", line: "#3a2b1e", tile: 34, accent: "#9a6f47" },
      metal_shed: { base: "#334155", line: "#475569", tile: 40, accent: "#38bdf8" }
    };

    const BUILDING_WALL_COLORS = {
      bank: { ext: 0x3b4252, int: 0x4b5563, accent: "#f5b942", signBg: "#1e293b" },
      jewelry: { ext: 0x3e2d4d, int: 0x523b63, accent: "#f472b6", signBg: "#2e1a36" },
      electronics: { ext: 0x26384c, int: 0x314a64, accent: "#38bdf8", signBg: "#0f172a" },
      pawn_shop: { ext: 0x47382b, int: 0x594534, accent: "#eab308", signBg: "#271f17" },
      corner_store: { ext: 0x364152, int: 0x465266, accent: "#4ade80", signBg: "#182230" },
      atm_plaza: { ext: 0x324054, int: 0x41526b, accent: "#38bdf8", signBg: "#132030" },
      fence_alley: { ext: 0x373c46, int: 0x404652, accent: "#34d399", signBg: "#0f1f1a" },
      extract_lot: { ext: 0x373c46, int: 0x404652, accent: "#f5b942", signBg: "#261f10" }
    };

    const DESK_STYLES = {
      bank: { top: 0x5b5563, trim: 0xf5b942, body: 0x2c2834 },
      jewelry: { top: 0x4c2c42, trim: 0xf472b6, body: 0x2d1827 },
      pawn: { top: 0x4a3728, trim: 0xeab308, body: 0x2c2017 },
      tech: { top: 0x1e293b, trim: 0x38bdf8, body: 0x0f172a },
      register: { top: 0x5c4033, trim: 0xa1887f, body: 0x3e2723 },
      reception: { top: 0x3b475a, trim: 0x94a3b8, body: 0x1e293b }
    };

    function getLotWallHeight(lot) {
      if (!lot) return 92;
      if (lot.type === "hideout_tent") return 58;
      if (lot.type === "hideout_rv") return lot.variant === "luxury_rv" ? 84 : 74;
      if (lot.type === "hideout_shed") return 84;
      if (lot.type === "bank" || (lot.spanW || 1) > 1 || (lot.spanH || 1) > 1) return 112;
      return 92;
    }

    function getLotAccent(lot) {
      const info = lot && BUILDING_WALL_COLORS[lot.type];
      return info ? info : { ext: 0x384152, int: 0x475569, accent: "#f5b942", signBg: "#111827" };
    }

    function findLotAt(lots, x, y, lotId) {
      if (lotId) {
        for (let i = 0; i < lots.length; i++) {
          if (lots[i].id === lotId) return lots[i];
        }
      }
      for (let i = 0; i < lots.length; i++) {
        const l = lots[i];
        const b1 = l.buildingRect;
        if (b1 && x >= b1.x - 4 && x <= b1.x + b1.w + 4 && y >= b1.y - 4 && y <= b1.y + b1.h + 4) {
          return l;
        }
        const b2 = l.extraRect;
        if (b2 && x >= b2.x - 4 && x <= b2.x + b2.w + 4 && y >= b2.y - 4 && y <= b2.y + b2.h + 4) {
          return l;
        }
      }
      for (let i = 0; i < lots.length; i++) {
        const r = lots[i].rect;
        if (r && x >= r.x - 4 && x <= r.x + r.w + 4 && y >= r.y - 4 && y <= r.y + r.h + 4) {
          return lots[i];
        }
      }
      return null;
    }

    // --- 3D Static World Builder ---
    function buildWorldScene(bp) {
      clearBlueprintScene();
      cachedBlueprint = bp;

      const worldW = bp.world.width;
      const worldH = bp.world.height;
      const lotsById = new Map();
      for (const l of bp.lots || []) lotsById.set(l.id, l);

      // Background base slab
      const baseColor = bp.isHideout ? 0x09110c : 0x06080d;
      const baseMat = getSimpleMat("worldBase", baseColor);
      addFlatRect(worldGroup, -400, -400, worldW + 800, worldH + 800, -0.4, baseMat);

      // Exterior & interior zones (layer stack: base -0.4 < perimeter_sidewalk 0.0 < road 0.08 < dashes 0.13 < crosswalks 0.14 < sidewalk 0.22)
      const roadZone = (bp.zones || []).find((z) => z.kind === "road");
      const roadRepeatW = roadZone ? roadZone.w : 1024;
      const roadRepeatH = roadZone ? roadZone.h : 1024;
      const asphaltTexMat = trackDisposable(
        getTiledMaterial("asphalt", "#0a0c11", (ctx, s) => {
          let rs = 91827;
          const ar = () => {
            rs = (rs * 1664525 + 1013904223) >>> 0;
            return rs / 4294967296;
          };
          ctx.fillStyle = "rgba(255,255,255,0.025)";
          for (let i = 0; i < 360; i++) {
            ctx.fillRect(ar() * s, ar() * s, 2, 2);
          }
          ctx.fillStyle = "rgba(0,0,0,0.32)";
          for (let i = 0; i < 240; i++) {
            ctx.fillRect(ar() * s, ar() * s, 2.5, 2);
          }
        }, 128, roadRepeatW, roadRepeatH)
      );
      const sidewalkMat = getSimpleMat("sidewalk", 0x1b1f27);
      const perimWalkMat = getSimpleMat("perimWalk", 0x161920);
      const parkMat = getSimpleMat("park", 0x203a26, { roughness: 0.96 });
      const alleyMat = getSimpleMat("alley", 0x252b36, { roughness: 0.94 });
      const walkwayMat = getSimpleMat("walkway", 0x374151, { roughness: 0.9 });
      const waterMat = getSimpleMat("water", 0x1e4e79, { roughness: 0.22, metalness: 0.35, transparent: true, opacity: 0.88 });
      const bridgeMat = getSimpleMat("bridge", 0x6b4f35, { roughness: 0.9 });
      const gravelMat = getSimpleMat("gravel", 0x3d434d, { roughness: 0.96 });
      const luxuryPadMat = getSimpleMat("luxPad", 0x2d333f, { roughness: 0.72, metalness: 0.18 });

      for (const z of bp.zones || []) {
        if (z.kind === "road") {
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.08, asphaltTexMat);
        } else if (z.kind === "sidewalk") {
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.22, sidewalkMat);
        } else if (z.kind === "perimeter_sidewalk") {
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.0, perimWalkMat);
        } else if (z.kind === "park") {
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.25, parkMat);
        } else if (z.kind === "alley") {
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.20, alleyMat);
        } else if (z.kind === "walkway") {
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.22, walkwayMat);
        } else if (z.kind === "pond" || z.kind === "water") {
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.32, waterMat);
        } else if (z.kind === "wood_bridge") {
          addBox(worldGroup, z.x, 0.2, z.y, z.w, 1.4, z.h, bridgeMat);
        } else if (z.kind === "hideout_outer") {
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, -0.2, getSimpleMat("hOuter", 0x162419, { roughness: 0.98 }));
        } else if (z.kind === "hideout_ground") {
          const gLvl = bp.grassLevel || 0;
          const col = gLvl >= 2 ? 0x2a5c32 : gLvl === 1 ? 0x254d2b : 0x1f3e24;
          const m = trackDisposable(
            getTiledMaterial(`grass_${gLvl}`, `#${col.toString(16)}`, (ctx, s) => {
              if (gLvl >= 2) {
                ctx.fillStyle = "rgba(255,255,255,0.045)";
                ctx.fillRect(0, 0, s / 2, s);
              } else if (gLvl === 0) {
                ctx.fillStyle = "rgba(92,70,48,0.28)";
                ctx.beginPath();
                ctx.arc(32, 42, 18, 0, Math.PI * 2);
                ctx.fill();
                ctx.beginPath();
                ctx.arc(96, 90, 14, 0, Math.PI * 2);
                ctx.fill();
              }
            }, 96, z.w, z.h)
          );
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.05, m);
        } else if (z.kind === "hideout_path" || z.kind === "dirt_path") {
          const style = z.style || bp.pathStyle || "dirt";
          const col = style === "stone" ? 0x7c848f : style === "paved" ? 0x303744 : 0x62503d;
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.16, getSimpleMat(`hpath_${style}`, col, { roughness: 0.92 }));
        } else if (z.kind === "gravel_pad") {
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.15, gravelMat);
        } else if (z.kind === "luxury_pad") {
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.18, luxuryPadMat);
        } else if (z.kind === "extract") {
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.3, getSimpleMat("extractPad", 0x3b2f12, { roughness: 0.8 }));
          const rim = getBasicMat("extractRim", 0xf5b942, { transparent: true, opacity: 0.8 });
          addFlatRect(worldGroup, z.x, z.y, z.w, 4, 0.45, rim);
          addFlatRect(worldGroup, z.x, z.y + z.h - 4, z.w, 4, 0.45, rim);
          addFlatRect(worldGroup, z.x, z.y, 4, z.h, 0.45, rim);
          addFlatRect(worldGroup, z.x + z.w - 4, z.y, 4, z.h, 0.45, rim);
          animatedLights.push({
            x: z.x + z.w / 2,
            y: 36,
            z: z.y + z.h / 2,
            color: 0xf5b942,
            intensity: 1.0,
            distance: 240,
            kind: "zone"
          });
        } else if (z.kind === "fence") {
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.3, getSimpleMat("fencePad", 0x103326, { roughness: 0.82 }));
          const rim = getBasicMat("fenceRim", 0x34d399, { transparent: true, opacity: 0.85 });
          addFlatRect(worldGroup, z.x, z.y, z.w, 4, 0.45, rim);
          addFlatRect(worldGroup, z.x, z.y + z.h - 4, z.w, 4, 0.45, rim);
          addFlatRect(worldGroup, z.x, z.y, 4, z.h, 0.45, rim);
          addFlatRect(worldGroup, z.x + z.w - 4, z.y, 4, z.h, 0.45, rim);
          animatedLights.push({
            x: z.x + z.w / 2,
            y: 34,
            z: z.y + z.h / 2,
            color: 0x34d399,
            intensity: 1.0,
            distance: 220,
            kind: "zone"
          });
        } else if (z.kind === "leave_to_rob") {
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.28, getSimpleMat("leavePad", 0x3d2e10, { roughness: 0.8 }));
          const rim = getBasicMat("leaveRim", 0xf5b942, { transparent: true, opacity: 0.9 });
          addFlatRect(worldGroup, z.x, z.y, z.w, 4, 0.42, rim);
          addFlatRect(worldGroup, z.x, z.y + z.h - 4, z.w, 4, 0.42, rim);
          addFlatRect(worldGroup, z.x, z.y, 4, z.h, 0.42, rim);
          addFlatRect(worldGroup, z.x + z.w - 4, z.y, 4, z.h, 0.42, rim);
          // Overhead "EXIT TO HEIST" sign gate
          const poleMat = getSimpleMat("gatePole", 0x334155, { metalness: 0.5, roughness: 0.45 });
          addBox(worldGroup, z.x + 2, 0, z.y + 4, 6, 86, 6, poleMat);
          addBox(worldGroup, z.x + z.w - 8, 0, z.y + 4, 6, 86, 6, poleMat);
          const signTex = trackDisposable(makeSignTexture("EXIT TO HEIST", "#f5b942", "#1c1917"));
          const signMat = trackDisposable(new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide }));
          const signMesh = new THREE.Mesh(unitPlaneGeo, signMat);
          signMesh.position.set(z.x + z.w / 2, 74, z.y + 7);
          signMesh.scale.set(Math.max(88, z.w - 14), 22, 1);
          worldGroup.add(signMesh);
        } else if (z.kind === "floor") {
          const theme = FLOOR_STYLES[z.theme] || FLOOR_STYLES.store;
          const m = trackDisposable(
            getTiledMaterial(`floor_${z.theme}`, theme.base, (ctx, s) => {
              ctx.strokeStyle = theme.line;
              ctx.lineWidth = 3;
              ctx.strokeRect(1.5, 1.5, s - 3, s - 3);
              if (z.theme === "rv" || z.theme === "shed") {
                ctx.beginPath();
                ctx.moveTo(0, s / 2);
                ctx.lineTo(s, s / 2);
                ctx.stroke();
              }
            }, theme.tile, z.w, z.h, { roughness: z.theme === "bank" || z.theme === "jewelry" ? 0.5 : 0.78 })
          );
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.35, m);
        } else if (z.kind === "extra_room") {
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.38, getSimpleMat("extraFloor", 0x2b323f, { roughness: 0.8 }));
        } else if (z.kind === "vault") {
          const vm = trackDisposable(
            getTiledMaterial("vaultFloor", "#272e3a", (ctx, s) => {
              ctx.strokeStyle = "#525e70";
              ctx.lineWidth = 4;
              ctx.strokeRect(2, 2, s - 4, s - 4);
              ctx.fillStyle = "rgba(245,185,66,0.12)";
              ctx.fillRect(10, 10, s - 20, s - 20);
            }, 48, z.w, z.h, { roughness: 0.45, metalness: 0.4 })
          );
          addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.4, vm);
        }
      }

      // Road lane dashes & intersection crosswalks (matching original HEAD geometry)
      const dashMat = getBasicMat("laneDash", 0xf5b942, { transparent: true, opacity: 0.65 });
      const cwMat = getBasicMat("crosswalkStripe", 0xdbe3ee, { transparent: true, opacity: 0.62 });
      const nodes = bp.patrolNodes || [];
      const edges = bp.patrolEdges || [];
      if (nodes.length && edges.length) {
        const rw = bp.world.roadWidth || 144;
        const cwLen = bp.world.crosswalkWidth || 68;
        const cwSetback = 6;
        const hasH = new Array(nodes.length).fill(false);
        const hasV = new Array(nodes.length).fill(false);
        for (const [a, b] of edges) {
          const na = nodes[a];
          const nb = nodes[b];
          if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
          if (Math.abs(nb.x - na.x) > Math.abs(nb.y - na.y)) {
            hasH[a] = true;
            hasH[b] = true;
          } else {
            hasV[a] = true;
            hasV[b] = true;
          }
        }
        const isIntersection = nodes.map((_, i) => hasH[i] && hasV[i]);
        const trimDist = rw / 2 + cwSetback + cwLen + 10;
        const cwCenter = rw / 2 + cwSetback + cwLen / 2;
        const curbMargin = 10;
        const stripeThick = 7;
        const usableSpan = Math.max(24, rw - curbMargin * 2);
        const stripeCount = Math.max(5, Math.round(usableSpan / 14) | 1);
        const step = stripeCount > 1 ? (usableSpan - stripeThick) / (stripeCount - 1) : 0;
        const startOff = -usableSpan / 2 + stripeThick / 2;

        for (const [a, b] of edges) {
          const na = nodes[a];
          const nb = nodes[b];
          if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
          const dx = nb.x - na.x;
          const dy = nb.y - na.y;
          const len = Math.hypot(dx, dy);
          if (len < 1) continue;
          const ux = dx / len;
          const uy = dy / len;

          // Trimmed dashed yellow center lines
          const trimA = isIntersection[a] ? trimDist : 0;
          const trimB = isIntersection[b] ? trimDist : 0;
          if (len > trimA + trimB + 4) {
            const segLen = len - trimA - trimB;
            for (let s = 0; s < segLen; s += 34) {
              const dl = Math.min(16, segLen - s);
              if (dl < 2) continue;
              const x0 = na.x + ux * (trimA + s);
              const y0 = na.y + uy * (trimA + s);
              if (Math.abs(ux) > Math.abs(uy)) {
                addFlatRect(worldGroup, ux > 0 ? x0 : x0 - dl, y0 - 1.5, dl, 3, 0.13, dashMat);
              } else {
                addFlatRect(worldGroup, x0 - 1.5, uy > 0 ? y0 : y0 - dl, 3, dl, 0.13, dashMat);
              }
            }
          }

          // White zebra crosswalk stripes
          if (len >= cwCenter * 2 + cwLen) {
            if (Math.abs(dx) > Math.abs(dy)) {
              const dir = dx > 0 ? 1 : -1;
              if (isIntersection[a]) {
                const cx = na.x + dir * cwCenter;
                for (let i = 0; i < stripeCount; i++) {
                  const off = startOff + i * step;
                  addFlatRect(worldGroup, cx - cwLen / 2, na.y + off - stripeThick / 2, cwLen, stripeThick, 0.14, cwMat);
                }
              }
              if (isIntersection[b]) {
                const cx = nb.x - dir * cwCenter;
                for (let i = 0; i < stripeCount; i++) {
                  const off = startOff + i * step;
                  addFlatRect(worldGroup, cx - cwLen / 2, nb.y + off - stripeThick / 2, cwLen, stripeThick, 0.14, cwMat);
                }
              }
            } else {
              const dir = dy > 0 ? 1 : -1;
              if (isIntersection[a]) {
                const cy = na.y + dir * cwCenter;
                for (let i = 0; i < stripeCount; i++) {
                  const off = startOff + i * step;
                  addFlatRect(worldGroup, na.x + off - stripeThick / 2, cy - cwLen / 2, stripeThick, cwLen, 0.14, cwMat);
                }
              }
              if (isIntersection[b]) {
                const cy = nb.y - dir * cwCenter;
                for (let i = 0; i < stripeCount; i++) {
                  const off = startOff + i * step;
                  addFlatRect(worldGroup, nb.x + off - stripeThick / 2, cy - cwLen / 2, stripeThick, cwLen, 0.14, cwMat);
                }
              }
            }
          }
        }
      }

      // Building roofs, ceiling lights & storefront signs
      const roofMat = getSimpleMat("roof", 0x1a202c, { roughness: 0.92, metalness: 0.1 });
      const ceilingMat = getSimpleMat("ceiling", 0x262f3e, { roughness: 0.9 });
      const trimMat = getSimpleMat("roofTrim", 0x334155, { roughness: 0.6, metalness: 0.25 });
      const lightStripMat = getBasicMat("ceilLight", 0xfff3d6);

      function isDoorLocked(d) {
        for (let i = 0; i < (bp.lockedDoors || []).length; i++) {
          const ld = bp.lockedDoors[i];
          if (Math.hypot(ld.x + ld.w / 2 - d.x, ld.y + ld.h / 2 - d.y) < 28) return true;
        }
        return false;
      }

      for (const lot of bp.lots || []) {
        if (!lot.isIndoor) continue;
        const buildingRects = [];
        if (lot.buildingRect) buildingRects.push(lot.buildingRect);
        if (lot.extraRect) buildingRects.push(lot.extraRect);
        if (!buildingRects.length) continue;
        const wallH = getLotWallHeight(lot);
        const palette = getLotAccent(lot);

        for (const br of buildingRects) {
          // Roof slab / ceiling
          if (lot.type === "hideout_tent") {
            const tentRoofMat = getSimpleMat("tentRoof", 0x6b7f5d, { roughness: 0.95, side: THREE.DoubleSide });
            const ridge = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4), tentRoofMat);
            ridge.position.set(br.x + br.w / 2, wallH + 18, br.y + br.h / 2);
            ridge.rotation.y = Math.PI / 4;
            ridge.scale.set(br.w * 0.75, 36, br.h * 0.75);
            worldGroup.add(ridge);
          } else {
            addBox(worldGroup, br.x - 2, wallH, br.y - 2, br.w + 4, 8, br.h + 4, roofMat);
            queueStaticInstance("plane", ceilingMat, br.x + br.w / 2, wallH - 0.15, br.y + br.h / 2, br.w - 4, br.h - 4, 1, Math.PI / 2, 0, 0);
            // Interior ceiling fluorescent strips + warm room point light source
            const cols = br.w > 400 ? 2 : 1;
            const rows = br.h > 400 ? 2 : 1;
            const roomTint =
              lot.type === "electronics" || lot.type === "atm_plaza"
                ? 0xbfe7ff
                : lot.type === "jewelry"
                ? 0xf7d6f0
                : lot.type === "pawn_shop"
                ? 0xffdfa8
                : 0xfff0d1;
            for (let r = 0; r < rows; r++) {
              for (let c = 0; c < cols; c++) {
                const lx = br.x + (br.w / (cols + 1)) * (c + 1);
                const lz = br.y + (br.h / (rows + 1)) * (r + 1);
                addBox(worldGroup, lx - 28, wallH - 2, lz - 4, 56, 2, 8, lightStripMat);
                animatedLights.push({
                  key: `rm_${lx}_${lz}`,
                  x: lx,
                  y: wallH - 12,
                  z: lz,
                  color: roomTint,
                  intensity: 1.65,
                  distance: 340,
                  kind: "room"
                });
              }
            }
            // Accent parapet strip around roof edge
            const accentRoofMat = getSimpleMat(`accent_${lot.type}`, new THREE.Color(palette.accent).getHex(), {
              roughness: 0.5,
              metalness: 0.25,
              emissive: new THREE.Color(palette.accent).getHex(),
              emissiveIntensity: 0.2
            });
            addBox(worldGroup, br.x - 3, wallH - 1, br.y - 3, br.w + 6, 3.5, 4, accentRoofMat);
            addBox(worldGroup, br.x - 3, wallH - 1, br.y + br.h - 1, br.w + 6, 3.5, 4, accentRoofMat);
            addBox(worldGroup, br.x - 3, wallH - 1, br.y - 3, 4, 3.5, br.h + 6, accentRoofMat);
            addBox(worldGroup, br.x + br.w - 1, wallH - 1, br.y - 3, 4, 3.5, br.h + 6, accentRoofMat);
            // Roof AC box for silhouette interest
            if (lot.type !== "hideout_rv" && lot.type !== "hideout_shed") {
              addBox(worldGroup, br.x + 28, wallH + 8, br.y + 28, 42, 16, 32, trimMat);
            }
          }
        }

        const br = lot.buildingRect || buildingRects[0];
        const doorH = lot.type === "hideout_tent" ? 48 : 72;
        const topBound = wallH - 1;
        const availH = topBound - doorH;

        // Storefront signs centered between top of doorframe and roof parapet, on unlocked entrances only
        if (lot.label && lot.doors && lot.doors.length && lot.type !== "hideout_tent" && availH >= 12) {
          const signH = Math.min(24, availH - 4);
          const sy = (doorH + topBound) / 2;
          const unlockedDoors = lot.doors.filter((d) => !isDoorLocked(d));

          for (const r of buildingRects) {
            const wingDoors = unlockedDoors.filter((d) =>
              (d.side === "N" && Math.abs(d.y - r.y) < 1 && d.x >= r.x - 1 && d.x <= r.x + r.w + 1) ||
              (d.side === "S" && Math.abs(d.y - (r.y + r.h)) < 1 && d.x >= r.x - 1 && d.x <= r.x + r.w + 1) ||
              (d.side === "W" && Math.abs(d.x - r.x) < 1 && d.y >= r.y - 1 && d.y <= r.y + r.h + 1) ||
              (d.side === "E" && Math.abs(d.x - (r.x + r.w)) < 1 && d.y >= r.y - 1 && d.y <= r.y + r.h + 1)
            );
            if (!wingDoors.length) continue;
            const doubleDoors = wingDoors.filter((d) => d.variant === "double");
            const signDoors = doubleDoors.length ? doubleDoors : [wingDoors[0]];

            for (const d of signDoors) {
              const faceSpan = d.side === "N" || d.side === "S" ? r.w : r.h;
              const signW = Math.min(faceSpan - 16, Math.max(signH * 5.2, 92), 132);
              const tex = trackDisposable(makeSignTexture(lot.label, palette.accent, palette.signBg, signW / signH));
              const smat = trackDisposable(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
              const sign = new THREE.Mesh(unitPlaneGeo, smat);
              const halfW = signW / 2 + 4;
              if (d.side === "N") {
                const cx = Math.max(r.x + halfW, Math.min(r.x + r.w - halfW, d.x));
                sign.position.set(cx, sy, d.y - 1.5);
                sign.rotation.y = Math.PI;
              } else if (d.side === "S") {
                const cx = Math.max(r.x + halfW, Math.min(r.x + r.w - halfW, d.x));
                sign.position.set(cx, sy, d.y + 1.5);
              } else if (d.side === "W") {
                const cz = Math.max(r.y + halfW, Math.min(r.y + r.h - halfW, d.y));
                sign.position.set(d.x - 1.5, sy, cz);
                sign.rotation.y = -Math.PI / 2;
              } else {
                const cz = Math.max(r.y + halfW, Math.min(r.y + r.h - halfW, d.y));
                sign.position.set(d.x + 1.5, sy, cz);
                sign.rotation.y = Math.PI / 2;
              }
              sign.scale.set(signW, signH, 1);
              worldGroup.add(sign);
            }
          }
        }

        // Doorway lintel headers so doorways feel like real openings (y = 72..wallH)
        if (wallH > doorH && lot.doors) {
          const wt = bp.world.wallThickness || 16;
          const headerMat = getSimpleMat(`lintel_${lot.type}`, palette.ext, { roughness: 0.85 });
          for (const d of lot.doors) {
            const dw = d.w || 38;
            if (d.side === "N") {
              addBox(worldGroup, d.x - dw / 2, doorH, d.y, dw, wallH - doorH, wt, headerMat);
            } else if (d.side === "S") {
              addBox(worldGroup, d.x - dw / 2, doorH, d.y - wt, dw, wallH - doorH, wt, headerMat);
            } else if (d.side === "W") {
              addBox(worldGroup, d.x, doorH, d.y - dw / 2, wt, wallH - doorH, dw, headerMat);
            } else if (d.side === "E") {
              addBox(worldGroup, d.x - wt, doorH, d.y - dw / 2, wt, wallH - doorH, dw, headerMat);
            }
          }
        }
      }

      // Lintel headers over INTERIOR locked doors only (exterior locked doors already get a lintel from lot.doors)
      for (const ld of bp.lockedDoors || []) {
        if (ld.isExterior) continue;
        const lot = lotsById.get(ld.lotId);
        const wallH = getLotWallHeight(lot);
        if (wallH > 72) {
          const palette = getLotAccent(lot);
          addBox(worldGroup, ld.x, 72, ld.y, ld.w, wallH - 72, ld.h, getSimpleMat(`lintel_${ld.lotId || "d"}`, palette.int));
        }
      }

      // --- Walls (structural, windows, counters, pillars, fences, vehicles) ---
      const glassMat = getSimpleMat("windowGlass", 0x93c5fd, {
        roughness: 0.1,
        metalness: 0.3,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const frameMat = getSimpleMat("winFrame", 0x1e293b, { roughness: 0.5, metalness: 0.5 });
      const perimMat = getSimpleMat("perimeter", 0x2a3140, { roughness: 0.9 });
      const counterMat = getSimpleMat("counter", 0x5c4738, { roughness: 0.78 });
      const pillarMat = getSimpleMat("pillar", 0x64748b, { roughness: 0.7, metalness: 0.15 });
      const hedgeMat = getSimpleMat("hedge", 0x24522a, { roughness: 0.95 });
      const fenceMat = getSimpleMat("yardFence", 0x6b5239, { roughness: 0.9 });
      const rvWallMat = getSimpleMat("rvWall", 0xcbd5e1, { roughness: 0.48, metalness: 0.22 });
      const rvLuxWallMat = getSimpleMat("rvLuxWall", 0x1f2937, { roughness: 0.35, metalness: 0.55 });
      const tentWallMat = getSimpleMat("tentWall", 0x7a9069, { roughness: 0.95 });
      const shedWallMat = getSimpleMat("shedWall", 0x8b623f, { roughness: 0.92 });
      const shedMetalMat = getSimpleMat("shedMetal", 0x64748b, { roughness: 0.42, metalness: 0.65 });

      const carColors = [0x991b1b, 0x1d4ed8, 0x334155, 0x475569, 0x0f766e, 0x92400e];
      const carGlassMat = getSimpleMat("carGlass", 0x1e293b, { roughness: 0.15, metalness: 0.6 });
      const tireMat = getSimpleMat("tire", 0x0f172a, { roughness: 0.9 });

      // Collect rects of props that already render a 3D counter/furniture mesh so coplanar counter walls don't Z-fight
      const propCoverKinds = new Set([
        "desk", "rv_computer", "rv_luxury_computer", "tent_laptop",
        "rv_kitchen", "rv_luxury_kitchen", "rv_bunk", "rv_luxury_bed",
        "rv_safe", "rv_luxury_safe", "rv_closet", "rv_cab", "rv_luxury_cab", "rv_luxury_lounge"
      ]);
      const coveredRects = [];
      const treeProps = [];
      const pillarCoverProps = [];
      for (const pr of bp.props || []) {
        if (propCoverKinds.has(pr.kind) && pr.w && pr.h) {
          coveredRects.push(pr);
        } else if (pr.kind === "tree") {
          treeProps.push(pr);
        } else if (pr.kind === "fountain" || pr.kind === "statue" || pr.kind === "bollard") {
          pillarCoverProps.push(pr);
        }
      }
      function isCoveredByProp(w) {
        const cx = w.x + w.w / 2;
        const cy = w.y + w.h / 2;
        for (let j = 0; j < coveredRects.length; j++) {
          const r = coveredRects[j];
          if (cx >= r.x - 1 && cx <= r.x + r.w + 1 && cy >= r.y - 1 && cy <= r.y + r.h + 1) {
            return true;
          }
        }
        return false;
      }
      function isCoveredByPointProps(w, list) {
        for (let j = 0; j < list.length; j++) {
          const pr = list[j];
          if (pr.x >= w.x - 4 && pr.x <= w.x + w.w + 4 && pr.y >= w.y - 4 && pr.y <= w.y + w.h + 4) {
            return true;
          }
        }
        return false;
      }

      for (let i = 0; i < (bp.walls || []).length; i++) {
        const w = bp.walls[i];
        if (w.kind === "water") continue;

        if (w.kind === "window") {
          const lot = findLotAt(bp.lots || [], w.x + w.w / 2, w.y + w.h / 2, w.lotId);
          const wallH = getLotWallHeight(lot);
          const wallColor = getLotAccent(lot).ext;
          const sillMat = getSimpleMat(`wSill_${lot ? lot.type : "gen"}`, wallColor, { roughness: 0.85 });

          // Low sill (0..8), continuous baseboard trim (0..5), and top lintel header (72..wallH)
          addBox(worldGroup, w.x, 0, w.y, w.w, 8, w.h, sillMat);
          addBox(worldGroup, w.x - 0.3, 0, w.y - 0.3, w.w + 0.6, 5, w.h + 0.6, frameMat);
          if (wallH > 72) {
            addBox(worldGroup, w.x, 72, w.y, w.w, wallH - 72, w.h, sillMat);
          }

          // Slim frames at window ends + mullion bars
          const horiz = w.w >= w.h;
          if (horiz) {
            addBox(worldGroup, w.x, 8, w.y, 4, 64, w.h, frameMat);
            addBox(worldGroup, w.x + w.w - 4, 8, w.y, 4, 64, w.h, frameMat);
            addBox(worldGroup, w.x, 8, w.y, w.w, 3, w.h, frameMat);
            addBox(worldGroup, w.x, 69, w.y, w.w, 3, w.h, frameMat);
          } else {
            addBox(worldGroup, w.x, 8, w.y, w.w, 64, 4, frameMat);
            addBox(worldGroup, w.x, 8, w.y + w.h - 4, w.w, 64, 4, frameMat);
            addBox(worldGroup, w.x, 8, w.y, w.w, 3, w.h, frameMat);
            addBox(worldGroup, w.x, 69, w.y, w.w, 3, w.h, frameMat);
          }

          // See-through transparent glass pane (hidden immediately when w.broken === true)
          const pane = new THREE.Mesh(unitBoxGeo, glassMat);
          if (horiz) {
            pane.position.set(w.x + w.w / 2, 40, w.y + w.h / 2);
            pane.scale.set(Math.max(1, w.w - 4), 60, 2.5);
          } else {
            pane.position.set(w.x + w.w / 2, 40, w.y + w.h / 2);
            pane.scale.set(2.5, 60, Math.max(1, w.h - 4));
          }
          pane.renderOrder = 2;
          pane.visible = !w.broken;
          worldGroup.add(pane);
          windowPanes.push({ wall: w, mesh: pane });
        } else if (w.kind === "building") {
          const lot = findLotAt(bp.lots || [], w.x + w.w / 2, w.y + w.h / 2, w.lotId);
          const wallH = getLotWallHeight(lot);
          const palette = getLotAccent(lot);
          const bMat = getSimpleMat(`bwall_${lot ? lot.type : "gen"}`, palette.ext, { roughness: 0.85 });
          addBox(worldGroup, w.x, 0, w.y, w.w, wallH, w.h, bMat);
          // Subtle baseboard trim for interior readability
          addBox(worldGroup, w.x - 0.3, 0, w.y - 0.3, w.w + 0.6, 5, w.h + 0.6, frameMat);
        } else if (w.kind === "counter") {
          if (isCoveredByProp(w)) continue;
          addBox(worldGroup, w.x, 0, w.y, w.w, 26, w.h, counterMat);
        } else if (w.kind === "pillar") {
          if (isCoveredByPointProps(w, pillarCoverProps)) continue;
          const lot = findLotAt(bp.lots || [], w.x + w.w / 2, w.y + w.h / 2, w.lotId);
          const h = lot && lot.isIndoor ? getLotWallHeight(lot) : 28;
          addBox(worldGroup, w.x, 0, w.y, w.w, h, w.h, pillarMat);
        } else if (w.kind === "hedge") {
          if (isCoveredByPointProps(w, treeProps)) continue;
          addBox(worldGroup, w.x, 0, w.y, w.w, 46, w.h, hedgeMat);
        } else if (w.kind === "yard_fence") {
          addBox(worldGroup, w.x, 0, w.y, w.w, 38, w.h, fenceMat);
        } else if (w.kind === "perimeter") {
          addBox(worldGroup, w.x, 0, w.y, w.w, 110, w.h, perimMat);
        } else if (w.kind === "rv_wall") {
          addBox(worldGroup, w.x, 0, w.y, w.w, 74, w.h, rvWallMat);
        } else if (w.kind === "rv_luxury_wall") {
          addBox(worldGroup, w.x, 0, w.y, w.w, 84, w.h, rvLuxWallMat);
        } else if (w.kind === "tent_wall") {
          addBox(worldGroup, w.x, 0, w.y, w.w, 58, w.h, tentWallMat);
        } else if (w.kind === "shed_wall") {
          addBox(worldGroup, w.x, 0, w.y, w.w, 84, w.h, shedWallMat);
        } else if (w.kind === "shed_metal_wall") {
          addBox(worldGroup, w.x, 0, w.y, w.w, 84, w.h, shedMetalMat);
        } else if (w.kind === "vehicle") {
          // Rendered solely by pr.kind === "van" so there is no overlapping z-fighting mesh
          continue;
        }
      }

      // --- Props ---
      buildStaticProps(bp);
      flushStaticBatches();
    }

    function buildStaticProps(bp) {
      const trunkMat = getSimpleMat("trunk", 0x5c4033, { roughness: 0.95 });
      const leafMat = getSimpleMat("leaf", 0x2d6a36, { roughness: 0.92 });
      const autumnLeafMat = getSimpleMat("autumnLeaf", 0xb45309, { roughness: 0.92 });
      const willowLeafMat = getSimpleMat("willowLeaf", 0x3f7a4d, { roughness: 0.92 });
      const woodMat = getSimpleMat("wood", 0x7c5838, { roughness: 0.85 });
      const metalMat = getSimpleMat("metal", 0x475569, { roughness: 0.45, metalness: 0.55 });
      const stoneMat = getSimpleMat("stone", 0x94a3b8, { roughness: 0.85 });
      const warmGlowMat = getBasicMat("warmBulb", 0xffe4a8);
      const cyanGlowMat = getBasicMat("cyanScreen", 0x38bdf8);
      const goldMat = getSimpleMat("goldAccent", 0xf5b942, { roughness: 0.35, metalness: 0.65 });
      const whiteMat = getSimpleMat("whiteProp", 0xe2e8f0, { roughness: 0.65 });
      const purpleMat = getSimpleMat("purpleProp", 0x7e22ce, { roughness: 0.72 });

      for (const pr of bp.props || []) {
        if (pr.kind === "desk") {
          const ds = DESK_STYLES[pr.style] || DESK_STYLES.register;
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, 25, pr.h, getSimpleMat(`dBody_${pr.style}`, ds.body));
          addBox(worldGroup, pr.x - 1, 25, pr.y - 1, pr.w + 2, 3.5, pr.h + 2, getSimpleMat(`dTop_${pr.style}`, ds.top));
          // Proud trim strip offset 0.5u outside body so it never Z-fights
          addBox(worldGroup, pr.x - 0.5, 21.5, pr.y - 0.5, pr.w + 1, 2.2, pr.h + 1, getSimpleMat(`dTrim_${pr.style}`, ds.trim));
          if (pr.hasRegister) {
            const dcx = pr.x + pr.w / 2;
            const dcy = pr.y + pr.h / 2;
            const hasLootHere = (bp.lootSockets || []).some((s) => Math.hypot(s.x - dcx, s.y - dcy) < 24);
            if (!hasLootHere) {
              addBox(worldGroup, dcx - 7, 28.6, dcy - 6, 14, 9, 12, getSimpleMat("regBox", 0x1e293b));
            }
          }
        } else if (pr.kind === "tree") {
          const r = pr.r || 24;
          queueStaticInstance("cyl", trunkMat, pr.x, 26, pr.y, r * 0.22, 52, r * 0.22);
          const lMat = pr.style === "autumn" ? autumnLeafMat : pr.style === "willow" ? willowLeafMat : leafMat;
          queueStaticInstance("sphere", lMat, pr.x, 62 + r * 0.45, pr.y, r * 1.1, r * 0.9, r * 1.1);
        } else if (pr.kind === "bench") {
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, 13, pr.h, woodMat);
          addBox(worldGroup, pr.x, 13, pr.y, pr.w, 10, 3, woodMat);
        } else if (pr.kind === "flowerbed") {
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, 6, pr.h, getSimpleMat("soil", 0x4b382a));
          const flCol = pr.palette === "royal" ? 0xa855f7 : 0xf472b6;
          addBox(worldGroup, pr.x + 3, 6, pr.y + 3, pr.w - 6, 6, pr.h - 6, getSimpleMat(`fl_${flCol}`, flCol));
        } else if (pr.kind === "statue") {
          const r = pr.r || 16;
          addBox(worldGroup, pr.x - r, 0, pr.y - r, r * 2, 18, r * 2, stoneMat);
          queueStaticInstance("cone", stoneMat, pr.x, 42, pr.y, r * 0.55, 48, r * 0.55);
        } else if (pr.kind === "fountain") {
          const r = pr.r || 24;
          queueStaticInstance("cyl", stoneMat, pr.x, 7, pr.y, r, 14, r);
          queueStaticInstance("cyl", getSimpleMat("fPool", 0x38bdf8), pr.x, 13.5, pr.y, r * 0.82, 2, r * 0.82);
          queueStaticInstance("cyl", stoneMat, pr.x, 26, pr.y, r * 0.2, 26, r * 0.2);
        } else if (pr.kind === "bollard") {
          const br = pr.r || 6;
          queueStaticInstance("cyl", getSimpleMat("bollard", 0x64748b), pr.x, 14, pr.y, br, 28, br);
          queueStaticInstance("cyl", goldMat, pr.x, 27, pr.y, br * 0.9, 3, br * 0.9);
        } else if (pr.kind === "streetlight") {
          queueStaticInstance("cyl", metalMat, pr.x, 58, pr.y, 3.2, 116, 3.2);
          const lx = pr.lampX != null ? pr.lampX : pr.x;
          const lz = pr.lampY != null ? pr.lampY : pr.y;
          const armDx = lx - pr.x;
          const armDz = lz - pr.y;
          const armLen = Math.max(4, Math.hypot(armDx, armDz));
          queueStaticInstance("box", metalMat, (pr.x + lx) / 2, 114, (pr.y + lz) / 2, armLen, 3.5, 3.5, 0, -Math.atan2(armDz, armDx), 0);
          const lightState = pr.lightState || "normal";
          if (lightState === "broken") {
            queueStaticInstance("box", getSimpleMat("deadBulb", 0x1e2530), lx, 111, lz, 9, 4, 9);
          } else if (lightState === "damaged") {
            const bulbMat = trackDisposable(new THREE.MeshBasicMaterial({ color: 0x9c8658 }));
            const bulbMesh = new THREE.Mesh(unitBoxGeo, bulbMat);
            bulbMesh.position.set(lx, 111, lz);
            bulbMesh.scale.set(9, 4, 9);
            worldGroup.add(bulbMesh);

            const baseGlowOpacity = 0.0275;
            const glowMat = trackDisposable(new THREE.MeshBasicMaterial({
              map: radialGlowTex,
              color: 0xffc970,
              transparent: true,
              opacity: baseGlowOpacity,
              blending: THREE.AdditiveBlending,
              depthWrite: false
            }));
            const glowMesh = new THREE.Mesh(unitPlaneGeo, glowMat);
            glowMesh.position.set(lx, 0.28, lz);
            glowMesh.rotation.x = -Math.PI / 2;
            glowMesh.scale.set(250, 250, 1);
            glowMesh.renderOrder = 1;
            worldGroup.add(glowMesh);

            const baseIntensity = 0.27;
            const lightEntry = { key: `st_${lx}_${lz}`, x: lx, y: 102, z: lz, color: 0xffc970, intensity: baseIntensity, distance: 320, kind: "street", flicker: true };
            animatedLights.push(lightEntry);
            flickeringStreetlights.push({ bulbMat, glowMat, baseGlowOpacity, lightEntry, baseIntensity, seed: pr.flickerSeed || 0 });
          } else {
            queueStaticInstance("box", getBasicMat("streetBulb", 0xcfb67e), lx, 111, lz, 9, 4, 9);
            // Persistent static ground light pool so distant streetlights never pop off
            queueStaticInstance("plane", streetGlowPoolMat, lx, 0.28, lz, 250, 250, 1, -Math.PI / 2, 0, 0, 1);
            animatedLights.push({ key: `st_${lx}_${lz}`, x: lx, y: 102, z: lz, color: 0xffc970, intensity: 0.54, distance: 320, kind: "street" });
          }

          if (pr.signalAngle != null) {
            const sigGroup = new THREE.Group();
            sigGroup.position.set(pr.x, 66, pr.y);
            sigGroup.rotation.y = -pr.signalAngle;
            const box = new THREE.Mesh(unitBoxGeo, getSimpleMat("sigHousing", 0x0f172a));
            box.position.set(5, 0, 0);
            box.scale.set(7, 15, 13);
            sigGroup.add(box);
            const lensMat = trackDisposable(new THREE.MeshBasicMaterial({ map: sigTexWait }));
            const lens = new THREE.Mesh(unitPlaneGeo, lensMat);
            lens.position.set(8.65, 0, 0);
            lens.rotation.y = Math.PI / 2;
            lens.scale.set(11.5, 12.5, 1);
            sigGroup.add(lens);
            worldGroup.add(sigGroup);
            signalHeads.push({ pr, mat: lensMat });
          }
        } else if (pr.kind === "crosswalk_pole") {
          queueStaticInstance("cyl", metalMat, pr.x, 40, pr.y, 2.5, 80, 2.5);
          if (pr.signalAngle != null) {
            const sigGroup = new THREE.Group();
            sigGroup.position.set(pr.x, 66, pr.y);
            sigGroup.rotation.y = -pr.signalAngle;
            const box = new THREE.Mesh(unitBoxGeo, getSimpleMat("sigHousing", 0x0f172a));
            box.position.set(4, 0, 0);
            box.scale.set(7, 15, 13);
            sigGroup.add(box);
            const lensMat = trackDisposable(new THREE.MeshBasicMaterial({ map: sigTexWait }));
            const lens = new THREE.Mesh(unitPlaneGeo, lensMat);
            lens.position.set(7.65, 0, 0);
            lens.rotation.y = Math.PI / 2;
            lens.scale.set(11.5, 12.5, 1);
            sigGroup.add(lens);
            worldGroup.add(sigGroup);
            signalHeads.push({ pr, mat: lensMat });
          } else {
            addBox(worldGroup, pr.x - 4, 62, pr.y - 4, 8, 16, 8, getSimpleMat("sigBox", 0x1e293b));
          }
        } else if (pr.kind === "park_lamp" || pr.kind === "gate_lamp" || pr.kind === "path_lamp") {
          const h = pr.kind === "park_lamp" ? 72 : pr.kind === "gate_lamp" ? 56 : 36;
          queueStaticInstance("cyl", metalMat, pr.x, h / 2, pr.y, 2.5, h, 2.5);
          queueStaticInstance("sphere", warmGlowMat, pr.x, h + 3, pr.y, 4.5, 4.5, 4.5);
          const poolR = pr.kind === "park_lamp" ? 180 : pr.kind === "gate_lamp" ? 150 : 130;
          queueStaticInstance("plane", lampGlowPoolMat, pr.x, 0.29, pr.y, poolR, poolR, 1, -Math.PI / 2, 0, 0, 1);
          animatedLights.push({ key: `lp_${pr.x}_${pr.y}`, x: pr.x, y: h, z: pr.y, color: 0xffc970, intensity: 1.75, distance: 260, kind: "lamp" });
        } else if (pr.kind === "rv_porch_light" || pr.kind === "tent_lantern") {
          const by = pr.kind === "rv_porch_light" ? 64 : 26;
          queueStaticInstance("sphere", warmGlowMat, pr.x, by, pr.y, 3.5, 3.5, 3.5);
          animatedLights.push({ key: `pr_${pr.x}_${pr.y}`, x: pr.x, y: by - 2, z: pr.y, color: 0xffe4a8, intensity: 1.6, distance: 210, kind: "porch" });
        } else if (pr.kind === "van") {
          // Dark charcoal getaway van matching original top-down design (no clipping box wall)
          const cx = pr.x + pr.w / 2;
          const cz = pr.y + pr.h / 2;
          const bodyMat = getSimpleMat("vanBody", 0x1f2937, { roughness: 0.55, metalness: 0.28 });
          const trimMat = getSimpleMat("vanTrim", 0x475569, { roughness: 0.42, metalness: 0.45 });
          const hoodMat = getSimpleMat("vanHood", 0x273244, { roughness: 0.5, metalness: 0.3 });
          const glassMatV = getSimpleMat("vanGlass", 0x0f172a, { roughness: 0.12, metalness: 0.72, emissive: 0x38bdf8, emissiveIntensity: 0.1 });
          const rubberMat = getSimpleMat("vanWheel", 0x0b0f17, { roughness: 0.92 });
          const hubMat = getSimpleMat("vanHub", 0x64748b, { roughness: 0.35, metalness: 0.7 });
          const tailMat = getBasicMat("vanTail", 0xef4444);

          // Main cargo body (rear 82 units)
          const cargoLen = pr.w - 30;
          addBox(worldGroup, pr.x, 8, pr.y, cargoLen, 42, pr.h, bodyMat);
          // Front cab lower body & hood (front 30 units, +X)
          addBox(worldGroup, pr.x + cargoLen, 8, pr.y + 1, 18, 38, pr.h - 2, hoodMat);
          addBox(worldGroup, pr.x + cargoLen + 16, 8, pr.y + 2, 14, 21, pr.h - 4, hoodMat);
          // Subtle steel bumper & belt trim
          addBox(worldGroup, pr.x - 2, 8, pr.y + 1, pr.w + 4, 4, pr.h - 2, trimMat);
          // Roof edge trim rail
          addBox(worldGroup, pr.x + 1, 49, pr.y + 1, cargoLen - 2, 2.2, pr.h - 2, trimMat);
          // Front windshield
          addBox(worldGroup, pr.x + cargoLen + 12, 28, pr.y + 5, 11, 15, pr.h - 10, glassMatV);
          // Side cab windows
          addBox(worldGroup, pr.x + cargoLen - 2, 29, pr.y + 0.2, 16, 12, 1.5, glassMatV);
          addBox(worldGroup, pr.x + cargoLen - 2, 29, pr.y + pr.h - 1.7, 16, 12, 1.5, glassMatV);
          // Side mirrors
          addBox(worldGroup, pr.x + cargoLen + 10, 29, pr.y - 4.5, 4, 6, 4, trimMat);
          addBox(worldGroup, pr.x + cargoLen + 10, 29, pr.y + pr.h + 0.5, 4, 6, 4, trimMat);
          // Rear double-door vertical seam + handles
          addBox(worldGroup, pr.x - 0.6, 13, cz - 0.6, 1.2, 32, 1.2, rubberMat);
          addBox(worldGroup, pr.x - 0.8, 25, cz - 5, 1.2, 4, 1.6, trimMat);
          addBox(worldGroup, pr.x - 0.8, 25, cz + 3.4, 1.2, 4, 1.6, trimMat);

          // Four cylindrical tucked rubber tires with steel hubcaps
          const wheelOffsets = [
            [pr.x + 24, pr.y + 2.5],
            [pr.x + pr.w - 28, pr.y + 2.5],
            [pr.x + 24, pr.y + pr.h - 2.5],
            [pr.x + pr.w - 28, pr.y + pr.h - 2.5]
          ];
          for (const [wx, wz] of wheelOffsets) {
            queueStaticInstance("cyl", rubberMat, wx, 8.2, wz, 8.2, 6, 8.2, Math.PI / 2, 0, 0);
            queueStaticInstance("cyl", hubMat, wx, 8.2, wz + (wz < cz ? -2.9 : 2.9), 4.1, 1.2, 4.1, Math.PI / 2, 0, 0);
          }

          // Low-profile amber roof strobe lightbar
          addBox(worldGroup, pr.x + cargoLen - 16, 50.5, cz - 11, 8, 2.5, 22, trimMat);
          const beacon = new THREE.Mesh(unitBoxGeo, getBasicMat("vanBeacon", 0xf5b942));
          beacon.position.set(pr.x + cargoLen - 12, 54.2, cz);
          beacon.scale.set(5.5, 3, 18);
          worldGroup.add(beacon);
          vanBeacons.push({ mesh: beacon, phase: 0 });

          // Headlights (+X) & Taillights (-X)
          addBox(worldGroup, pr.x + pr.w, 17, pr.y + 6, 1.5, 5, 8, warmGlowMat);
          addBox(worldGroup, pr.x + pr.w, 17, pr.y + pr.h - 14, 1.5, 5, 8, warmGlowMat);
          addBox(worldGroup, pr.x - 1.5, 17, pr.y + 5, 1.5, 9, 5, tailMat);
          addBox(worldGroup, pr.x - 1.5, 17, pr.y + pr.h - 10, 1.5, 9, 5, tailMat);
        } else if (pr.kind === "rv_computer" || pr.kind === "rv_luxury_computer" || pr.kind === "tent_laptop") {
          const isLux = pr.kind === "rv_luxury_computer";
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, 26, pr.h, isLux ? getSimpleMat("luxDesk", 0x1e293b) : woodMat);
          addBox(worldGroup, pr.x + pr.w / 2 - 4, 26, pr.y + 8, 6, 18, Math.max(18, pr.h - 16), cyanGlowMat);
          animatedLights.push({
            x: pr.x + pr.w / 2,
            y: 36,
            z: pr.y + pr.h / 2,
            color: 0x38bdf8,
            intensity: 0.9,
            distance: 140,
            kind: "screen"
          });
        } else if (pr.kind === "rv_safe" || pr.kind === "rv_luxury_safe") {
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, 34, pr.h, getSimpleMat("safeBody", 0x334155, { roughness: 0.4, metalness: 0.7 }));
          addBox(worldGroup, pr.x + 2, 2, pr.y - 1, pr.w - 4, 30, 2, pr.kind === "rv_luxury_safe" ? goldMat : metalMat);
        } else if (pr.kind === "rv_closet") {
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, 56, pr.h, purpleMat);
          addBox(worldGroup, pr.x + pr.w / 2 - 1, 2, pr.y - 0.5, 2, 52, pr.h + 1, goldMat);
        } else if (pr.kind === "rv_bunk" || pr.kind === "rv_luxury_bed" || pr.kind === "tent_sleeping_bag") {
          const h = pr.kind === "tent_sleeping_bag" ? 6 : 18;
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, h, pr.h, getSimpleMat("bedBase", 0x475569));
          addBox(worldGroup, pr.x + 2, h, pr.y + 2, pr.w - 4, 4, pr.h - 4, getSimpleMat("bedSheet", pr.kind === "rv_luxury_bed" ? 0xf5b942 : 0x60a5fa));
        } else if (pr.kind === "rv_kitchen" || pr.kind === "rv_luxury_kitchen") {
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, 28, pr.h, whiteMat);
          addBox(worldGroup, pr.x + 4, 28, pr.y + 4, pr.w - 8, 2, pr.h - 8, metalMat);
        } else if (pr.kind === "rv_cab" || pr.kind === "rv_luxury_cab") {
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, 30, pr.h, getSimpleMat("cabDash", 0x1e293b));
        } else if (pr.kind === "rv_luxury_lounge" || pr.kind === "shed_couch") {
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, 16, pr.h, getSimpleMat("couch", 0x6d28d9, { roughness: 0.9 }));
          addBox(worldGroup, pr.x, 16, pr.y + pr.h - 7, pr.w, 18, 7, getSimpleMat("couchBack", 0x5b21b6, { roughness: 0.9 }));
        }
      }
    }

    // --- Low-Poly Human Figure Factory ---
    function createLowPolyHuman(palette, role) {
      const root = new THREE.Group();
      const bodyPivot = new THREE.Group();
      root.add(bodyPivot);

      const skinMat = getSimpleMat("skin", 0xe8be9e, { roughness: 0.78 });
      const headMat = getSimpleMat(`head_${palette.head}`, palette.head, { roughness: 0.75 });
      const shirtMat = getSimpleMat(`body_${palette.body}`, palette.body, { roughness: 0.78 });
      const pantsMat = getSimpleMat(`pants_${palette.pants || 0x1e293b}`, palette.pants || 0x1e293b, { roughness: 0.85 });
      const shoeMat = getSimpleMat(`shoe_${palette.shoes}`, palette.shoes, { roughness: 0.85 });
      const gunMat = getSimpleMat("pistol", 0x111827, { roughness: 0.4, metalness: 0.65 });

      // Legs
      const legL = new THREE.Group();
      legL.position.set(0, 22, -4.2);
      const legLMesh = new THREE.Mesh(unitBoxGeo, pantsMat);
      legLMesh.position.set(0, -10, 0);
      legLMesh.scale.set(5.8, 20, 5.5);
      legL.add(legLMesh);
      const shoeL = new THREE.Mesh(unitBoxGeo, shoeMat);
      shoeL.position.set(1.5, -20.5, 0);
      shoeL.scale.set(8.5, 4, 5.8);
      legL.add(shoeL);
      bodyPivot.add(legL);

      const legR = new THREE.Group();
      legR.position.set(0, 22, 4.2);
      const legRMesh = new THREE.Mesh(unitBoxGeo, pantsMat);
      legRMesh.position.set(0, -10, 0);
      legRMesh.scale.set(5.8, 20, 5.5);
      legR.add(legRMesh);
      const shoeR = new THREE.Mesh(unitBoxGeo, shoeMat);
      shoeR.position.set(1.5, -20.5, 0);
      shoeR.scale.set(8.5, 4, 5.8);
      legR.add(shoeR);
      bodyPivot.add(legR);

      // Torso (faces +X locally)
      const torso = new THREE.Mesh(unitBoxGeo, shirtMat);
      torso.position.set(0, 32, 0);
      torso.scale.set(9.5, 20, 15.5);
      bodyPivot.add(torso);

      // Head
      const head = new THREE.Mesh(unitBoxGeo, role === "player" || role === "cop" ? headMat : skinMat);
      head.position.set(0.5, 48.5, 0);
      head.scale.set(10.5, 11, 10.5);
      bodyPivot.add(head);

      // Eyes / face direction cue on +X
      const eyeMat = getBasicMat("eye", role === "cop" ? 0x0f172a : 0x111827);
      const eyeL = new THREE.Mesh(unitBoxGeo, eyeMat);
      eyeL.position.set(5.9, 49, -2.5);
      eyeL.scale.set(0.8, 1.8, 1.8);
      bodyPivot.add(eyeL);
      const eyeR = new THREE.Mesh(unitBoxGeo, eyeMat);
      eyeR.position.set(5.9, 49, 2.5);
      eyeR.scale.set(0.8, 1.8, 1.8);
      bodyPivot.add(eyeR);

      // Arms
      const armL = new THREE.Group();
      armL.position.set(0, 40, -10);
      const armLMesh = new THREE.Mesh(unitBoxGeo, shirtMat);
      armLMesh.position.set(0, -8, 0);
      armLMesh.scale.set(4.8, 16, 4.8);
      armL.add(armLMesh);
      bodyPivot.add(armL);

      const armR = new THREE.Group();
      armR.position.set(0, 40, 10);
      const armRMesh = new THREE.Mesh(unitBoxGeo, shirtMat);
      armRMesh.position.set(0, -8, 0);
      armRMesh.scale.set(4.8, 16, 4.8);
      armR.add(armRMesh);
      bodyPivot.add(armR);

      let gunMesh = null;
      let phoneMesh = null;
      let sirenL = null;
      let sirenR = null;

      if (role === "cop") {
        // Police cap + visor + badge + pistol + shoulder sirens
        const cap = new THREE.Mesh(unitBoxGeo, getSimpleMat("copCap", 0x0f172a));
        cap.position.set(0.5, 55, 0);
        cap.scale.set(11.5, 3.5, 11.5);
        bodyPivot.add(cap);
        const visor = new THREE.Mesh(unitBoxGeo, getSimpleMat("copVisor", 0x020617));
        visor.position.set(6.5, 53.5, 0);
        visor.scale.set(4.5, 1.5, 10.5);
        bodyPivot.add(visor);
        const badge = new THREE.Mesh(unitBoxGeo, getSimpleMat("copBadge", 0xfacc15, { metalness: 0.7, roughness: 0.25 }));
        badge.position.set(5.1, 35, 3.5);
        badge.scale.set(0.9, 3.2, 2.5);
        bodyPivot.add(badge);

        gunMesh = new THREE.Mesh(unitBoxGeo, gunMat);
        gunMesh.position.set(3.5, -14, 0);
        gunMesh.scale.set(9, 3.2, 2.2);
        gunMesh.visible = false;
        armR.add(gunMesh);

        sirenL = new THREE.Mesh(lowPolySphereGeo, getBasicMat("sirenR", 0xef4444));
        sirenL.position.set(0, 44, -8.5);
        sirenL.scale.set(2.5, 2.5, 2.5);
        sirenL.visible = false;
        bodyPivot.add(sirenL);

        sirenR = new THREE.Mesh(lowPolySphereGeo, getBasicMat("sirenB", 0x3b82f6));
        sirenR.position.set(0, 44, 8.5);
        sirenR.scale.set(2.5, 2.5, 2.5);
        sirenR.visible = false;
        bodyPivot.add(sirenR);
      } else if (role === "civ") {
        // Hair cap
        const hair = new THREE.Mesh(unitBoxGeo, headMat);
        hair.position.set(0.1, 54.4, 0);
        hair.scale.set(11, 3, 11);
        bodyPivot.add(hair);

        phoneMesh = new THREE.Mesh(unitBoxGeo, getBasicMat("civPhone", 0x38bdf8));
        phoneMesh.position.set(2.5, -14, 0);
        phoneMesh.scale.set(2, 4.5, 3.2);
        phoneMesh.visible = false;
        armR.add(phoneMesh);
      } else if (role === "player") {
        const bag = new THREE.Mesh(unitBoxGeo, getSimpleMat(`bag_${palette.backpack}`, palette.backpack || 0x44403c));
        bag.position.set(-7.5, 33, 0);
        bag.scale.set(6, 15, 11);
        bodyPivot.add(bag);
      }

      return { root, bodyPivot, legL, legR, armL, armR, gunMesh, phoneMesh, sirenL, sirenR };
    }

    function animateHuman(fig, entity, role, time) {
      fig.root.position.set(entity.x, 0, entity.y);
      fig.root.rotation.y = -entity.angle;

      const isDown = Boolean(entity.dead) || (entity.knockoutTimer && entity.knockoutTimer > 0);
      if (isDown) {
        fig.bodyPivot.rotation.set(0, 0, Math.PI / 2);
        fig.bodyPivot.position.set(0, 6.5, 0);
        fig.legL.rotation.z = 0;
        fig.legR.rotation.z = 0;
        fig.armL.rotation.z = 0;
        fig.armR.rotation.z = 0;
        if (fig.gunMesh) fig.gunMesh.visible = false;
        if (fig.phoneMesh) fig.phoneMesh.visible = false;
        if (fig.sirenL) fig.sirenL.visible = false;
        if (fig.sirenR) fig.sirenR.visible = false;
        return;
      }

      fig.bodyPivot.rotation.set(0, 0, 0);
      fig.bodyPivot.position.set(0, 0, 0);

      const swing = Math.sin(entity.walkPhase || 0) * (entity.strideAmp || 0) * 0.55;
      fig.legL.rotation.z = swing;
      fig.legR.rotation.z = -swing;

      if (role === "cop") {
        const aiming = Boolean(entity.aiming);
        fig.armR.rotation.z = aiming ? Math.PI / 2 : -swing * 0.7;
        fig.armL.rotation.z = aiming ? Math.PI / 2.2 : swing * 0.7;
        if (fig.gunMesh) fig.gunMesh.visible = aiming;
        const chase = entity.state === "chase";
        if (fig.sirenL && fig.sirenR) {
          if (chase) {
            const redOn = Math.sin(entity.sirenPhase || time * 8) > 0;
            fig.sirenL.visible = redOn;
            fig.sirenR.visible = !redOn;
          } else {
            fig.sirenL.visible = false;
            fig.sirenR.visible = false;
          }
        }
      } else if (role === "civ") {
        if (entity.calling) {
          fig.armR.rotation.z = Math.PI * 0.65;
          fig.armL.rotation.z = 0.25;
          if (fig.phoneMesh) fig.phoneMesh.visible = true;
        } else if (entity.scaredTimer > 0) {
          fig.armL.rotation.z = Math.PI * 0.85;
          fig.armR.rotation.z = Math.PI * 0.85;
          if (fig.phoneMesh) fig.phoneMesh.visible = false;
        } else {
          fig.armL.rotation.z = swing * 0.4;
          fig.armR.rotation.z = -swing * 0.4;
          if (fig.phoneMesh) fig.phoneMesh.visible = false;
        }
      }
    }

    // --- First-person arm & pistol viewmodel attached to camera ---
    const viewmodel = new THREE.Group();
    const vmSleeveMat = new THREE.MeshStandardMaterial({ color: 0xf5b942, roughness: 0.75 });
    const vmHandMat = new THREE.MeshStandardMaterial({ color: 0xe8be9e, roughness: 0.75 });
    const vmGunMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.7 });
    const vmSlideMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.3, metalness: 0.8 });

    const vmArm = new THREE.Mesh(unitBoxGeo, vmSleeveMat);
    vmArm.position.set(1.2, -1.8, 3.8);
    vmArm.scale.set(2.8, 2.8, 8.5);
    viewmodel.add(vmArm);

    const vmHand = new THREE.Mesh(unitBoxGeo, vmHandMat);
    vmHand.position.set(0.5, -1.3, -1.0);
    vmHand.scale.set(2.4, 2.6, 2.6);
    viewmodel.add(vmHand);

    const vmGrip = new THREE.Mesh(unitBoxGeo, vmGunMat);
    vmGrip.position.set(0.5, -1.2, -1.2);
    vmGrip.scale.set(1.3, 3.6, 1.8);
    vmGrip.rotation.x = 0.2;
    viewmodel.add(vmGrip);

    const vmSlide = new THREE.Mesh(unitBoxGeo, vmSlideMat);
    vmSlide.position.set(0.5, 0.7, -3.5);
    vmSlide.scale.set(1.5, 1.6, 6.2);
    viewmodel.add(vmSlide);

    const vmMuzzleFlash = new THREE.Mesh(
      lowPolySphereGeo,
      new THREE.MeshBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.92 })
    );
    vmMuzzleFlash.position.set(0.5, 0.9, -7.2);
    vmMuzzleFlash.scale.set(2.2, 2.2, 2.8);
    vmMuzzleFlash.visible = false;
    viewmodel.add(vmMuzzleFlash);

    viewmodel.position.set(7.5, -6.2, -11.5);
    camera.add(viewmodel);

    // --- Dynamic entity registries ---
    const copMeshes = new Map();
    const civMeshes = new Map();
    const lootMeshes = new Map();
    const camMeshes = new Map();
    const doorMeshes = new Map();
    const panelMeshes = new Map();
    const hideoutItemMeshes = new Map();
    const coneMeshes = new Map();
    let playerThirdPerson = null;
    let placementGhost = null;

    function clearDynamicRegistries() {
      clearGroup(entityGroup);
      copMeshes.clear();
      civMeshes.clear();
      lootMeshes.clear();
      camMeshes.clear();
      doorMeshes.clear();
      panelMeshes.clear();
      hideoutItemMeshes.clear();
      for (const entry of coneMeshes.values()) {
        if (entry.geo) entry.geo.dispose();
      }
      coneMeshes.clear();
      playerThirdPerson = null;
      placementGhost = null;
    }

    let lastStateRef = null;
    let coneUpdateCursor = 0;
    let coneFrameQueue = [];

    function syncVisionCone(key, originX, originY, angle, halfAngle, range, colorHex, opacity, bp, state, doRaycast) {
      const { castVisionRay } = window.TF.geom;
      const steps = 14;
      let entry = coneMeshes.get(key);
      if (entry && !doRaycast) {
        entry.mat.color.setHex(colorHex);
        entry.mat.opacity = opacity;
        entry.mesh.visible = true;
        return;
      }
      const verts = entry ? entry.geo.attributes.position.array : new Float32Array((steps + 2) * 3);
      verts[0] = originX;
      verts[1] = 1.6;
      verts[2] = originY;
      for (let i = 0; i <= steps; i++) {
        const a = angle - halfAngle + (halfAngle * 2 * i) / steps;
        const d = castVisionRay(originX, originY, a, range, bp.walls, state.smokeClouds, state.lockedDoors);
        const idx = (i + 1) * 3;
        verts[idx] = originX + Math.cos(a) * d;
        verts[idx + 1] = 1.6;
        verts[idx + 2] = originY + Math.sin(a) * d;
      }
      if (!entry) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
        const indices = [];
        for (let i = 1; i <= steps; i++) {
          indices.push(0, i + 1, i);
        }
        geo.setIndex(indices);
        const mat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity,
          depthWrite: false,
          side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = 1;
        entityGroup.add(mesh);
        entry = { mesh, geo, mat };
        coneMeshes.set(key, entry);
      } else {
        entry.geo.attributes.position.needsUpdate = true;
        entry.mat.color.setHex(colorHex);
        entry.mat.opacity = opacity;
        entry.mesh.visible = true;
      }
    }

    function buildLootMesh(item) {
      const def = item.def || {};
      const color = new THREE.Color(def.color || "#f5b942").getHex();
      const group = new THREE.Group();
      const baseY = item.onDesk ? 28.65 : 0;
      const mat = getSimpleMat(`loot_${def.id || "x"}`, color, {
        emissive: color,
        emissiveIntensity: 0.28
      });

      if (def.id === "atm_cash") {
        addBox(group, -12, 0, -10, 24, 52, 20, getSimpleMat("atmBody", 0x1e293b, { metalness: 0.5, roughness: 0.4 }));
        addBox(group, -8, 30, 10, 16, 12, 2, getBasicMat("atmScr", 0x22c55e));
      } else if (def.id === "register_cash") {
        addBox(group, -9, baseY, -7, 18, 12, 14, getSimpleMat("regLoot", 0x334155, { metalness: 0.4 }));
        addBox(group, -6, baseY + 12, -4, 12, 3, 8, mat);
      } else if (def.category === "bullion") {
        addBox(group, -9, baseY, -6, 18, 7, 12, mat);
        addBox(group, -6, baseY + 7, -4, 12, 6, 8, mat);
      } else if (def.category === "jewelry") {
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(7, 0), mat);
        gem.position.set(0, baseY + 11, 0);
        group.add(gem);
      } else if (def.category === "electronics") {
        addBox(group, -9, baseY, -7, 18, 10, 14, mat);
      } else {
        addBox(group, -8, baseY, -6, 16, 10, 12, mat);
      }

      // Subtle glowing halo ring on floor/desk for readability
      const ring = new THREE.Mesh(
        unitRingGeo,
        getBasicMat(`lring_${color}`, color, { transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, baseY + 0.35, 0);
      ring.scale.set(13, 13, 1);
      group.add(ring);

      group.position.set(item.x, 0, item.y);
      if (item.facing != null) group.rotation.y = -item.facing + Math.PI / 2;
      return { group, ring };
    }

    function buildHideoutItemMesh(it) {
      const g = new THREE.Group();
      if (it.id === "campfire") {
        const stoneMat = getSimpleMat("cfStone", 0x64748b, { roughness: 0.9 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const s = new THREE.Mesh(lowPolySphereGeo, stoneMat);
          s.position.set(Math.cos(a) * 14, 4, Math.sin(a) * 14);
          s.scale.set(5, 4, 5);
          g.add(s);
        }
        const flame = new THREE.Mesh(lowPolyConeGeo, getBasicMat("cfFlame", 0xf97316));
        flame.position.set(0, 14, 0);
        flame.scale.set(8, 22, 8);
        g.add(flame);
        g.userData.flame = flame;
      } else if (it.id === "shooting_target") {
        const post = new THREE.Mesh(unitCylGeo, getSimpleMat("tPost", 0x475569));
        post.position.set(0, 22, 0);
        post.scale.set(2.5, 44, 2.5);
        g.add(post);
        const plate = new THREE.Mesh(unitCylGeo, getSimpleMat("tPlate", 0xef4444, { roughness: 0.4 }));
        plate.rotation.x = Math.PI / 2;
        plate.position.set(0, 42, 0);
        plate.scale.set(14, 2.5, 14);
        g.add(plate);
        const bull = new THREE.Mesh(unitCylGeo, getBasicMat("tBull", 0xffffff));
        bull.rotation.x = Math.PI / 2;
        bull.position.set(0, 42, 1.5);
        bull.scale.set(7, 1, 7);
        g.add(bull);
        g.userData.plate = plate;
      } else if (it.id === "lawn_chair") {
        addBox(g, -9, 0, -9, 18, 12, 18, getSimpleMat("chairSeat", 0x38bdf8));
        addBox(g, -9, 12, -9, 18, 16, 4, getSimpleMat("chairBack", 0xe2e8f0));
      } else if (it.id === "lawn_flamingo") {
        const pink = getSimpleMat("flamingo", 0xec4899, { roughness: 0.4 });
        const leg = new THREE.Mesh(unitCylGeo, getSimpleMat("flLeg", 0x334155));
        leg.position.set(0, 10, 0);
        leg.scale.set(1, 20, 1);
        g.add(leg);
        const body = new THREE.Mesh(lowPolySphereGeo, pink);
        body.position.set(0, 22, 0);
        body.scale.set(7, 5, 9);
        g.add(body);
        const neck = new THREE.Mesh(unitCylGeo, pink);
        neck.position.set(0, 30, 5);
        neck.scale.set(1.8, 12, 1.8);
        g.add(neck);
      }
      return g;
    }

    function syncDynamicEntities(state, isTitleBackdrop, dt) {
      const bp = state.blueprint;
      const p = state.players[0];

      if (lastStateRef !== state) {
        clearDynamicRegistries();
        lastStateRef = state;
      }

      // Sync breakable window glass panes
      for (let i = 0; i < windowPanes.length; i++) {
        const wp = windowPanes[i];
        wp.mesh.visible = !wp.wall.broken;
      }

      // Van roof beacons
      for (const vb of vanBeacons) {
        vb.mesh.visible = Math.sin(state.time * 4.5 + vb.phase) > -0.2;
      }

      // Pedestrian WALK / WAIT signal heads
      const sigTime = state.time || 0;
      for (const sh of signalHeads) {
        const pr = sh.pr;
        const cycle = pr.signalCycle || 20;
        const half = cycle / 2;
        const phase = pr.signalPhase || 0;
        const localT = (sigTime + phase + (pr.signalAxis === "v" ? half : 0)) % cycle;
        const isWalk = localT < half - 2.2;
        const isFlash = !isWalk && localT < half;
        const flashOn = isFlash && Math.floor(sigTime * 4) % 2 === 0;
        const targetTex = isWalk ? sigTexWalk : isFlash ? (flashOn ? sigTexWait : sigTexWaitDim) : sigTexWait;
        if (sh.mat.map !== targetTex) {
          sh.mat.map = targetTex;
          sh.mat.needsUpdate = true;
        }
      }

      // Occasional flicker on damaged streetlights
      for (let i = 0; i < flickeringStreetlights.length; i++) {
        const fs = flickeringStreetlights[i];
        const t = sigTime + fs.seed;
        const inBurst = Math.sin(t * 0.73) > 0.62 || Math.sin(t * 1.17 + 2.1) > 0.78;
        let f;
        if (!inBurst) {
          f = 0.94 + 0.06 * Math.sin(t * 6.0);
        } else {
          const p1 = Math.sin(t * 37.0) * Math.sin(t * 61.0 + 1.3);
          f = p1 > 0.12 ? 0.06 : p1 < -0.25 ? 0.35 : 0.78;
        }
        fs.lightEntry.intensity = fs.baseIntensity * f;
        fs.glowMat.opacity = fs.baseGlowOpacity * f;
        fs.bulbMat.color.setRGB(0.10 + 0.54 * f, 0.10 + 0.44 * f, 0.12 + 0.25 * f);
      }

      // Collect visible vision cones and round-robin raycast at most 3 per frame for flat CPU time
      for (const entry of coneMeshes.values()) {
        entry.mesh.visible = false;
      }
      coneFrameQueue.length = 0;

      // Cops
      const liveCopIds = new Set();
      const rangeMult = state.heatLevel >= 3 ? 1.12 : 1;
      for (const cop of state.cops || []) {
        liveCopIds.add(cop.id);
        let fig = copMeshes.get(cop.id);
        if (!fig) {
          fig = createLowPolyHuman(
            { head: 0x0f172a, body: 0x1d4ed8, pants: 0x0f172a, shoes: 0x020617 },
            "cop"
          );
          entityGroup.add(fig.root);
          copMeshes.set(cop.id, fig);
        }
        animateHuman(fig, cop, "cop", state.time);
        if (!cop.dead) {
          const distToCam = Math.hypot(cop.x - camera.position.x, cop.y - camera.position.z);
          if (distToCam < 750) {
            const col = cop.state === "chase" ? 0xef4444 : cop.state === "investigate" ? 0xf59e0b : 0x3b82f6;
            coneFrameQueue.push([`cop_${cop.id}`, cop.x, cop.y, cop.angle, cop.viewHalfAngle || 0.56, (cop.viewRange || 230) * rangeMult, col, cop.state === "chase" ? 0.22 : 0.14]);
          }
        }
      }
      for (const [id, fig] of copMeshes) {
        if (!liveCopIds.has(id)) {
          entityGroup.remove(fig.root);
          copMeshes.delete(id);
        }
      }

      // Civilians
      const civPalettes = [
        { head: 0x3f2e21, body: 0x0ea5e9, pants: 0x334155, shoes: 0x1e293b },
        { head: 0x1e293b, body: 0x10b981, pants: 0x1f2937, shoes: 0x111827 },
        { head: 0x78350f, body: 0xf97316, pants: 0x374151, shoes: 0x0f172a },
        { head: 0x52525b, body: 0xa855f7, pants: 0x1e293b, shoes: 0x0f172a }
      ];
      for (let i = 0; i < (state.civilians || []).length; i++) {
        const civ = state.civilians[i];
        let fig = civMeshes.get(civ.id);
        if (!fig) {
          const isGuard = civ.role === "guard" || civ.role === "clerk";
          const pal = isGuard
            ? { head: 0x1e293b, body: 0x64748b, pants: 0x1e293b, shoes: 0x0f172a }
            : civPalettes[i % civPalettes.length];
          fig = createLowPolyHuman(pal, "civ");
          entityGroup.add(fig.root);
          civMeshes.set(civ.id, fig);
        }
        animateHuman(fig, civ, "civ", state.time);
      }

      // Loot
      for (const item of state.loot || []) {
        let entry = lootMeshes.get(item.id);
        if (!entry) {
          entry = buildLootMesh(item);
          entityGroup.add(entry.group);
          lootMeshes.set(item.id, entry);
        }
        entry.group.visible = !item.taken;
        if (!item.taken) {
          const pulse = 0.85 + Math.sin(state.time * 3.5 + item.x * 0.03) * 0.15;
          entry.ring.scale.set(pulse, pulse, 1);
        }
      }

      // Security cameras
      for (const cam of state.cameras || []) {
        let entry = camMeshes.get(cam.id);
        if (!entry) {
          const camLot = findLotAt(bp.lots || [], cam.x, cam.y, cam.lotId);
          const ceilY = camLot && camLot.isIndoor ? getLotWallHeight(camLot) - 0.15 : 76;
          const pivot = new THREE.Group();
          pivot.position.set(cam.x, ceilY, cam.y);
          const mountMat = getSimpleMat("camMount", 0x334155);
          const basePlate = new THREE.Mesh(unitBoxGeo, mountMat);
          basePlate.position.set(0, -1, 0);
          basePlate.scale.set(10, 2, 10);
          pivot.add(basePlate);

          const head = new THREE.Group();
          let led;
          if (cam.style === "dome") {
            const dome = new THREE.Mesh(lowPolySphereGeo, getSimpleMat("camDome", 0x0f172a, { roughness: 0.25, metalness: 0.5 }));
            dome.position.set(0, -2.5, 0);
            dome.scale.set(6.5, 4.5, 6.5);
            pivot.add(dome);
            head.position.set(0, -4.5, 0);
            led = new THREE.Mesh(lowPolySphereGeo, getBasicMat("camLed", 0xef4444));
            led.position.set(5.5, -1, 0);
            led.scale.set(1.8, 1.8, 1.8);
            head.add(led);
          } else {
            const stem = new THREE.Mesh(unitBoxGeo, mountMat);
            stem.position.set(0, -4.5, 0);
            stem.scale.set(2.8, 6, 2.8);
            pivot.add(stem);
            head.position.set(0, -8, 0);
            const body = new THREE.Mesh(unitBoxGeo, getSimpleMat("camBody", 0xe2e8f0, { roughness: 0.4 }));
            body.position.set(4.5, 0, 0);
            body.scale.set(12, 5.5, 5.5);
            head.add(body);
            led = new THREE.Mesh(lowPolySphereGeo, getBasicMat("camLed", 0xef4444));
            led.position.set(10.8, 0, 0);
            led.scale.set(1.8, 1.8, 1.8);
            head.add(led);
          }
          pivot.add(head);
          entityGroup.add(pivot);
          entry = { pivot, head, led };
          camMeshes.set(cam.id, entry);
        }
        entry.head.rotation.y = -cam.angle;
        entry.head.rotation.z = cam.disabled ? -0.65 : -0.22;
        entry.led.visible = !cam.disabled && (cam.alertTimer > 0 || Math.sin(state.time * 5 + cam.phase) > 0);
        if (!cam.disabled) {
          const distToCam = Math.hypot(cam.x - camera.position.x, cam.y - camera.position.z);
          if (distToCam < 750) {
            const col = cam.alertTimer > 0 ? 0xef4444 : 0xf59e0b;
            coneFrameQueue.push([`cam_${cam.id}`, cam.x, cam.y, cam.angle, cam.halfAngle || 0.34, cam.range || 200, col, cam.alertTimer > 0 ? 0.24 : 0.14]);
          }
        }
      }

      // Flush queued vision cones: always raycast brand-new cones, plus round-robin 3 existing cones/frame
      if (coneFrameQueue.length) {
        const qLen = coneFrameQueue.length;
        const start = coneUpdateCursor % qLen;
        let raycastBudget = 3;
        for (let i = 0; i < qLen; i++) {
          const idx = (start + i) % qLen;
          const q = coneFrameQueue[idx];
          const isNew = !coneMeshes.has(q[0]);
          const doRay = isNew || (i < 3 && raycastBudget > 0);
          if (doRay && !isNew) raycastBudget--;
          syncVisionCone(q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], bp, state, doRay);
        }
        coneUpdateCursor = (start + Math.min(3, qLen)) % qLen;
      }

      // Locked doors — dark steel security doors with orange stripe & recessed frame (zero Z-fighting)
      for (const d of state.lockedDoors || []) {
        let entry = doorMeshes.get(d.id);
        if (!entry) {
          const g = new THREE.Group();
          const isVault = d.variant === "vault" || d.label === "VAULT";
          const horiz = d.w >= d.h;
          const cx = d.x + d.w / 2;
          const cz = d.y + d.h / 2;
          const frameMatD = getSimpleMat("secDoorFrame", 0x111827);
          const leafMat = getSimpleMat(isVault ? "vaultDoorLeaf" : "secDoorLeaf", isVault ? 0x3b4758 : 0x273242);
          const panelMat = getSimpleMat("secDoorPanel", 0x1e2633);
          const stripeMat = getBasicMat(isVault ? "vaultStripe" : "secDoorStripe", isVault ? 0xf5b942 : 0xf97316);
          const hwMat = getSimpleMat("secDoorHw", 0x94a3b8);

          const thick = horiz ? d.h : d.w;
          const span = horiz ? d.w : d.h;
          const leafThick = Math.max(4, thick - 4);
          const jambThick = Math.min(3.5, span * 0.12);

          if (horiz) {
            // Left, right jambs + top frame bar
            addBox(g, d.x, 0, d.y, jambThick, 72, d.h, frameMatD);
            addBox(g, d.x + d.w - jambThick, 0, d.y, jambThick, 72, d.h, frameMatD);
            addBox(g, d.x, 69, d.y, d.w, 3, d.h, frameMatD);
            // Recessed steel door leaf
            const leafZ = cz - leafThick / 2;
            const leafW = Math.max(4, d.w - jambThick * 2);
            addBox(g, d.x + jambThick, 0, leafZ, leafW, 69, leafThick, leafMat);
            // Recessed upper/lower trim panels (slightly proud by 0.5)
            addBox(g, d.x + jambThick + 3, 44, leafZ - 0.5, Math.max(2, leafW - 6), 19, leafThick + 1, panelMat);
            addBox(g, d.x + jambThick + 3, 8, leafZ - 0.5, Math.max(2, leafW - 6), 21, leafThick + 1, panelMat);
            // Bold security-orange horizontal stripe across middle
            addBox(g, d.x + jambThick + 0.5, 33, leafZ - 0.7, Math.max(2, leafW - 1), 8, leafThick + 1.4, stripeMat);
            // Steel handle / push bar + keypad
            const barX = d.x + d.w - jambThick - Math.min(12, leafW * 0.3);
            addBox(g, barX, 27, leafZ - 1.5, 4, 3, leafThick + 3, hwMat);
            addBox(g, barX - 1, 42, leafZ - 1.1, 4.5, 7, leafThick + 2.2, getSimpleMat("keypad", 0x0f172a));
            addBox(g, barX, 46, leafZ - 1.3, 2.5, 2, leafThick + 2.6, getBasicMat("kpLed", 0xf5b942));
          } else {
            // North, south jambs + top frame bar
            addBox(g, d.x, 0, d.y, d.w, 72, jambThick, frameMatD);
            addBox(g, d.x, 0, d.y + d.h - jambThick, d.w, 72, jambThick, frameMatD);
            addBox(g, d.x, 69, d.y, d.w, 3, d.h, frameMatD);
            // Recessed steel door leaf
            const leafX = cx - leafThick / 2;
            const leafD = Math.max(4, d.h - jambThick * 2);
            addBox(g, leafX, 0, d.y + jambThick, leafThick, 69, leafD, leafMat);
            // Upper/lower trim panels
            addBox(g, leafX - 0.5, 44, d.y + jambThick + 3, leafThick + 1, 19, Math.max(2, leafD - 6), panelMat);
            addBox(g, leafX - 0.5, 8, d.y + jambThick + 3, leafThick + 1, 21, Math.max(2, leafD - 6), panelMat);
            // Bold security-orange horizontal stripe across middle
            addBox(g, leafX - 0.7, 33, d.y + jambThick + 0.5, leafThick + 1.4, 8, Math.max(2, leafD - 1), stripeMat);
            // Steel handle / push bar + keypad
            const barZ = d.y + d.h - jambThick - Math.min(12, leafD * 0.3);
            addBox(g, leafX - 1.5, 27, barZ, leafThick + 3, 3, 4, hwMat);
            addBox(g, leafX - 1.1, 42, barZ - 1, leafThick + 2.2, 7, 4.5, getSimpleMat("keypad", 0x0f172a));
            addBox(g, leafX - 1.3, 46, barZ, leafThick + 2.6, 2, 2.5, getBasicMat("kpLed", 0xf5b942));
          }

          let led = null;
          if (d.isExterior) {
            led = new THREE.Mesh(lowPolySphereGeo, getBasicMat("alarmLed", 0xef4444));
            led.position.set(cx, 58, cz);
            led.scale.set(Math.min(3.5, thick * 0.35), 3.5, Math.min(3.5, thick * 0.35));
            if (horiz) led.scale.z = thick * 0.62;
            else led.scale.x = thick * 0.62;
            g.add(led);
          }
          entityGroup.add(g);
          entry = { g, led };
          doorMeshes.set(d.id, entry);
        }
        entry.g.visible = Boolean(d.locked);
        if (entry.led && d.locked) {
          const disabled = window.TF.sim.isBuildingSecurityDisabled(state, d.lotId, d.x + d.w / 2, d.y + d.h / 2);
          entry.led.visible = !disabled && Math.sin(state.time * 7) > -0.1;
        }
      }

      // Security panels
      for (const sp of state.securityPanels || []) {
        let entry = panelMeshes.get(sp.id);
        if (!entry) {
          const g = new THREE.Group();
          const sz = sp.size || 14;
          addBox(g, sp.x - sz / 2, 30, sp.y - sz / 2, sz, 22, sz, getSimpleMat("spBox", 0x334155, { metalness: 0.5 }));
          const led = new THREE.Mesh(unitBoxGeo, getBasicMat(`spLed_${sp.id}`, 0xf97316));
          led.position.set(sp.x, 42, sp.y);
          led.scale.set(sz + 1.5, 8, sz + 1.5);
          g.add(led);
          entityGroup.add(g);
          entry = { g, led };
          panelMeshes.set(sp.id, entry);
        }
        entry.led.material.color.setHex(sp.disabled ? 0x64748b : 0xf97316);
      }

      // Hideout placed items
      if (bp.isHideout) {
        const liveUids = new Set();
        for (const it of state.hideoutItems || []) {
          if (!it.placed) continue;
          liveUids.add(it.uid);
          let g = hideoutItemMeshes.get(it.uid);
          if (!g) {
            g = buildHideoutItemMesh(it);
            entityGroup.add(g);
            hideoutItemMeshes.set(it.uid, g);
          }
          g.position.set(it.x, 0, it.y);
          if (g.userData.flame) {
            const flick = 0.85 + Math.sin(state.time * 12 + it.x) * 0.2;
            g.userData.flame.scale.set(8 * flick, 22 * flick, 8 * flick);
          }
          if (g.userData.plate) {
            g.rotation.z = it.wobble > 0 ? Math.sin(state.time * 36) * it.wobble * 0.2 : 0;
          }
        }
        for (const [uid, g] of hideoutItemMeshes) {
          if (!liveUids.has(uid)) {
            entityGroup.remove(g);
            hideoutItemMeshes.delete(uid);
          }
        }
      }

      // Placement ghost in hideout
      if (bp.isHideout && state.placement) {
        const pl = state.placement;
        const sz = pl.kind === "shed" ? (window.TF.config.HIDEOUT_SHED_DEF.size || 200) : ((window.TF.config.HIDEOUT_ITEMS[pl.itemId] && window.TF.config.HIDEOUT_ITEMS[pl.itemId].radius * 2) || 32);
        const h = pl.kind === "shed" ? 84 : 30;
        if (!placementGhost) {
          placementGhost = new THREE.Mesh(
            unitBoxGeo,
            new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.35, depthWrite: false })
          );
          entityGroup.add(placementGhost);
        }
        placementGhost.visible = true;
        placementGhost.position.set(pl.x, h / 2, pl.y);
        placementGhost.scale.set(sz, h, sz);
        placementGhost.material.color.setHex(pl.valid ? 0x34d399 : 0xef4444);
      } else if (placementGhost) {
        placementGhost.visible = false;
      }

      // Third-person player body only visible on title backdrop (never blocks FPS camera)
      if (isTitleBackdrop) {
        if (!playerThirdPerson) {
          playerThirdPerson = createLowPolyHuman(p.appearance || window.TF.config.PLAYER_APPEARANCE_DEFAULTS, "player");
          entityGroup.add(playerThirdPerson.root);
        }
        playerThirdPerson.root.visible = true;
        animateHuman(playerThirdPerson, p, "player", state.time);
      } else if (playerThirdPerson) {
        playerThirdPerson.root.visible = false;
      }

      // --- FX Group (smoke clouds, tracers, noise rings, glass shards) ---
      clearGroup(fxGroup);

      // Smoke clouds
      if (state.smokeClouds && state.smokeClouds.length) {
        const smokeMat = getSimpleMat("smokePuff", 0xcbd5e1, {
          roughness: 1,
          transparent: true,
          opacity: 0.72,
          depthWrite: false
        });
        for (const s of state.smokeClouds) {
          const ratio = Math.min(1, s.life / Math.max(0.01, s.maxLife || 1));
          const r = s.r * (0.75 + (1 - ratio) * 0.25);
          const puff = new THREE.Mesh(lowPolySphereGeo, smokeMat);
          puff.position.set(s.x, 30, s.y);
          puff.scale.set(r, 42, r);
          fxGroup.add(puff);
        }
      }

      // Update FPS viewmodel BEFORE tracers so muzzle world position matches the gun barrel
      if (!isTitleBackdrop) {
        viewmodel.visible = true;
        if (p.appearance && p.appearance.body) {
          vmSleeveMat.color.set(p.appearance.body);
        }
        if (p.gunCooldown > lastGunCooldown + 0.05) {
          viewmodelRecoil = 1.0;
        }
        lastGunCooldown = p.gunCooldown;
        viewmodelRecoil = Math.max(0, viewmodelRecoil - (dt || 0.016) * 7.5);

        const targetX = p.aiming ? 2.6 : 7.4;
        const targetY = p.aiming ? -4.3 : -12.5;
        const targetZ = p.aiming ? -9.5 : -11.5;
        const bobX = Math.cos(fpsBobPhase * 0.5) * fpsBobAmp * 0.35;
        const bobY = Math.sin(fpsBobPhase) * fpsBobAmp * 0.32;
        viewmodel.position.x += (targetX + bobX - viewmodel.position.x) * 0.22;
        viewmodel.position.y += (targetY - bobY + viewmodelRecoil * 0.9 - viewmodel.position.y) * 0.22;
        viewmodel.position.z += (targetZ + viewmodelRecoil * 1.8 - viewmodel.position.z) * 0.25;
        viewmodel.rotation.x = viewmodelRecoil * 0.24 - (p.aiming ? 0 : 0.35);
        vmMuzzleFlash.visible = p.aiming && viewmodelRecoil > 0.65;
        camera.updateMatrixWorld(true);
      } else {
        viewmodel.visible = false;
      }

      // Bullet tracers
      if (state.tracers && state.tracers.length) {
        for (const tr of state.tracers) {
          const red = tr.hitKind === "civ" || tr.hitKind === "cop" || tr.hitKind === "player" || tr.hitKind === "cop_shot";
          const beam = new THREE.Mesh(unitBoxGeo, red ? tracerRedMat : tracerGoldMat);
          if (tr.fromPlayer && !isTitleBackdrop) {
            if (!tr._muzzle3d) {
              vmMuzzleFlash.getWorldPosition(tmpVec);
              tr._muzzle3d = { x: tmpVec.x, y: tmpVec.y, z: tmpVec.z };
              const horizDist = Math.hypot(tr.x2 - camera.position.x, tr.y2 - camera.position.z);
              const endY = Math.max(2, Math.min(110, camera.position.y + Math.tan(camPitch) * horizDist));
              tr._end3d = { x: tr.x2, y: endY, z: tr.y2 };
            }
            tmpVec.set(tr._muzzle3d.x, tr._muzzle3d.y, tr._muzzle3d.z);
            tmpTarget.set(tr._end3d.x, tr._end3d.y, tr._end3d.z);
            const len3d = Math.max(1, tmpVec.distanceTo(tmpTarget));
            beam.position.copy(tmpVec).add(tmpTarget).multiplyScalar(0.5);
            beam.lookAt(tmpTarget);
            beam.scale.set(0.65, 0.65, len3d);
          } else {
            const dx = tr.x2 - tr.x1;
            const dz = tr.y2 - tr.y1;
            const len = Math.max(1, Math.hypot(dx, dz));
            beam.position.set((tr.x1 + tr.x2) / 2, 39, (tr.y1 + tr.y2) / 2);
            beam.scale.set(len, 1.4, 1.4);
            beam.rotation.y = -Math.atan2(dz, dx);
          }
          fxGroup.add(beam);
        }
      }

      // Expanding noise rings on ground (reuses shared unitRingGeo & pooled opacity-stepped materials)
      if (state.noiseRings && state.noiseRings.length) {
        for (const nr of state.noiseRings) {
          const progress = 1 - Math.max(0, nr.life / Math.max(0.01, nr.maxLife));
          const r = Math.max(4, nr.r * progress);
          const matIdx = Math.max(0, Math.min(7, Math.floor((1 - progress) * 7.99)));
          const ring = new THREE.Mesh(unitRingGeo, noiseRingMats[matIdx]);
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(nr.x, 1.2, nr.y);
          ring.scale.set(r, r, 1);
          fxGroup.add(ring);
        }
      }

      // Floor glass shards
      if (state.glassShards && state.glassShards.length) {
        const shardMat = getBasicMat("shard", 0xbae6fd, { transparent: true, opacity: 0.72, side: THREE.DoubleSide });
        for (let i = 0; i < Math.min(state.glassShards.length, 160); i++) {
          const sh = state.glassShards[i];
          const sm = new THREE.Mesh(unitBoxGeo, shardMat);
          sm.position.set(sh.x, 0.8, sh.y);
          sm.rotation.y = sh.rot || 0;
          sm.scale.set(4.5, 0.5, 3.0);
          fxGroup.add(sm);
        }
      }

      // Dynamic point light assignment (with smooth distance falloff & intensity lerping)
      updateDynamicLights(state, p, isTitleBackdrop, dt);
    }

    function updateDynamicLights(state, p, isTitleBackdrop, dt) {
      const candidates = [];
      const lerpAlpha = Math.min(1, (dt || 0.016) * 8);

      // Active muzzle flashes / tracers
      for (let i = 0; i < (state.tracers || []).length; i++) {
        const tr = state.tracers[i];
        candidates.push({
          key: `tr_${i}`,
          x: tr.x1,
          y: 40,
          z: tr.y1,
          color: 0xffe49e,
          intensity: 1.8,
          distance: 220,
          prio: 950
        });
      }

      // Chasing cop sirens
      for (const cop of state.cops || []) {
        if (cop.dead || cop.state !== "chase") continue;
        const d = Math.hypot(cop.x - camera.position.x, cop.y - camera.position.z);
        const fade = Math.max(0, Math.min(1, 1 - (d - 220) / 360));
        if (fade <= 0.01) continue;
        candidates.push({
          key: `cop_${cop.id}`,
          x: cop.x,
          y: 48,
          z: cop.y,
          color: Math.sin(cop.sirenPhase || 0) > 0 ? 0xef4444 : 0x3b82f6,
          intensity: 1.35 * fade,
          distance: 240,
          prio: 700 - d * 0.3
        });
      }

      // Hideout campfires
      if (state.blueprint.isHideout) {
        for (const it of state.hideoutItems || []) {
          if (!it.placed || it.id !== "campfire") continue;
          const d = Math.hypot(it.x - camera.position.x, it.y - camera.position.z);
          const fade = Math.max(0, Math.min(1, 1 - (d - 180) / 340));
          if (fade <= 0.01) continue;
          candidates.push({
            key: `cf_${it.uid}`,
            x: it.x,
            y: 24,
            z: it.y,
            color: 0xf97316,
            intensity: 1.6 * fade,
            distance: 280,
            prio: 680 - d * 0.25
          });
        }
      }

      // Nearest static lights with smooth distance falloff (reaches 0 before leaving pool)
      for (let i = 0; i < animatedLights.length; i++) {
        const al = animatedLights[i];
        const d = Math.hypot(al.x - camera.position.x, al.z - camera.position.z);
        if (d > 560) continue;
        const fade = Math.max(0, Math.min(1, 1 - (d - 180) / 380));
        if (fade <= 0.02) continue;
        candidates.push({
          key: al.key || `al_${i}`,
          x: al.x,
          y: al.y,
          z: al.z,
          color: al.color,
          intensity: al.intensity * fade,
          distance: al.distance,
          flicker: !!al.flicker,
          prio: 400 - d * 0.5
        });
      }

      candidates.sort((a, b) => b.prio - a.prio);
      const chosen = candidates.slice(0, DYNAMIC_LIGHT_COUNT);
      const chosenByKey = new Map();
      for (const c of chosen) chosenByKey.set(c.key, c);

      // First keep lights already bound to a chosen key so they stay smoothly assigned
      const usedLights = new Set();
      const assignedKeys = new Set();
      for (let i = 0; i < DYNAMIC_LIGHT_COUNT; i++) {
        const pl = dynamicLights[i];
        if (pl.userData.key && chosenByKey.has(pl.userData.key)) {
          const c = chosenByKey.get(pl.userData.key);
          pl.position.set(c.x, c.y, c.z);
          pl.color.setHex(c.color);
          pl.distance = c.distance;
          const alpha = c.flicker ? Math.min(1, (dt || 0.016) * 28) : lerpAlpha;
          pl.intensity += (c.intensity - pl.intensity) * alpha;
          usedLights.add(i);
          assignedKeys.add(c.key);
        }
      }

      // Fade out unused lights and reuse slots that are dark
      const freeSlots = [];
      for (let i = 0; i < DYNAMIC_LIGHT_COUNT; i++) {
        if (usedLights.has(i)) continue;
        const pl = dynamicLights[i];
        pl.intensity += (0 - pl.intensity) * Math.min(1, lerpAlpha * 1.4);
        if (pl.intensity < 0.03) {
          pl.intensity = 0;
          pl.userData.key = null;
          freeSlots.push(i);
        }
      }

      // Bind newly-entered lights into free slots (fade up from 0)
      let fIdx = 0;
      for (const c of chosen) {
        if (assignedKeys.has(c.key)) continue;
        if (fIdx >= freeSlots.length) break;
        const pl = dynamicLights[freeSlots[fIdx++]];
        pl.userData.key = c.key;
        pl.position.set(c.x, c.y, c.z);
        pl.color.setHex(c.color);
        pl.distance = c.distance;
        pl.intensity = c.intensity * lerpAlpha;
      }
    }

    // --- 2D HUD Overlay (#hudCanvas) ---
    function projectToScreen(wx, wy, wz, w, h) {
      tmpVec.set(wx, wy, wz);
      tmpVec.project(camera);
      if (tmpVec.z > 1) return null; // behind camera
      return {
        x: (tmpVec.x * 0.5 + 0.5) * w,
        y: (-tmpVec.y * 0.5 + 0.5) * h,
        z: tmpVec.z
      };
    }

    function drawHudOverlay(state, w, h, isTitleBackdrop) {
      if (!hctx) return;
      hctx.clearRect(0, 0, w, h);
      if (isTitleBackdrop) return;

      const bp = state.blueprint;
      const p = state.players[0];

      // Subtle vignette
      const vig = hctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(5,8,14,0.34)");
      hctx.fillStyle = vig;
      hctx.fillRect(0, 0, w, h);

      // Red damage flash vignette
      if (p.hitFlashTimer > 0) {
        const hitAlpha = Math.min(1, p.hitFlashTimer / 0.24) * 0.42;
        const hitVig = hctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.7);
        hitVig.addColorStop(0, "rgba(239, 68, 68, 0)");
        hitVig.addColorStop(1, `rgba(239, 68, 68, ${hitAlpha.toFixed(3)})`);
        hctx.fillStyle = hitVig;
        hctx.fillRect(0, 0, w, h);
      }

      // Crosshair
      const cx = w / 2;
      const cy = h / 2;
      const spread = p.aiming ? 5 : 10;
      const arm = p.aiming ? 7 : 8;
      hctx.save();
      hctx.strokeStyle = p.aiming ? "rgba(245, 185, 66, 0.95)" : "rgba(248, 250, 252, 0.85)";
      hctx.lineWidth = 2;
      hctx.beginPath();
      hctx.moveTo(cx - spread - arm, cy);
      hctx.lineTo(cx - spread, cy);
      hctx.moveTo(cx + spread, cy);
      hctx.lineTo(cx + spread + arm, cy);
      hctx.moveTo(cx, cy - spread - arm);
      hctx.lineTo(cx, cy - spread);
      hctx.moveTo(cx, cy + spread);
      hctx.lineTo(cx, cy + spread + arm);
      hctx.stroke();
      hctx.fillStyle = p.aiming ? "#f5b942" : "#ffffff";
      hctx.beginPath();
      hctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
      hctx.fill();
      hctx.restore();

      // Pointer-lock hint when unlocked
      if (!pointerLocked) {
        hctx.save();
        const text = "Click canvas to lock mouse & look around  (Esc to unlock)";
        hctx.font = "700 13px Segoe UI, sans-serif";
        const tw = hctx.measureText(text).width + 28;
        const bx = cx - tw / 2;
        const by = cy + 34;
        hctx.fillStyle = "rgba(11, 15, 23, 0.82)";
        hctx.strokeStyle = "rgba(245, 185, 66, 0.6)";
        hctx.lineWidth = 1.5;
        hctx.beginPath();
        hctx.roundRect(bx, by, tw, 30, 8);
        hctx.fill();
        hctx.stroke();
        hctx.fillStyle = "#f8fafc";
        hctx.textAlign = "center";
        hctx.textBaseline = "middle";
        hctx.fillText(text, cx, by + 15.5);
        hctx.restore();
      }

      // Active action progress ring
      if (p.activeAction && p.activeAction.progress > 0) {
        const prog = Math.max(0, Math.min(1, p.activeAction.progress));
        hctx.save();
        hctx.strokeStyle = "rgba(15, 23, 42, 0.7)";
        hctx.lineWidth = 6;
        hctx.beginPath();
        hctx.arc(cx, cy, 26, 0, Math.PI * 2);
        hctx.stroke();
        hctx.strokeStyle = "#f5b942";
        hctx.lineWidth = 4;
        hctx.beginPath();
        hctx.arc(cx, cy, 26, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
        hctx.stroke();
        if (p.activeAction.label) {
          hctx.fillStyle = "#fef3c7";
          hctx.font = "800 11px Segoe UI, sans-serif";
          hctx.textAlign = "center";
          hctx.fillText(p.activeAction.label, cx, cy + 44);
        }
        hctx.restore();
      }

      // 3D-projected floating popups
      hctx.save();
      hctx.font = "800 13px Segoe UI, sans-serif";
      hctx.textAlign = "center";
      for (const pop of state.popups || []) {
        const lifeFrac = Math.max(0, pop.life / Math.max(0.01, pop.maxLife));
        const sp = projectToScreen(pop.x, 60 + (1 - lifeFrac) * 28, pop.y, w, h);
        if (!sp || sp.x < -80 || sp.x > w + 80 || sp.y < -40 || sp.y > h + 40) continue;
        hctx.globalAlpha = Math.min(1, lifeFrac * 1.4);
        hctx.fillStyle = "rgba(0,0,0,0.65)";
        hctx.fillText(pop.text, sp.x + 1, sp.y + 1);
        hctx.fillStyle = pop.color || "#ffffff";
        hctx.fillText(pop.text, sp.x, sp.y);
      }
      hctx.restore();

      // 3D-projected cop suspicion & civilian calling badges
      for (const cop of state.cops || []) {
        if (cop.dead || cop.suspicion <= 0.05) continue;
        const sp = projectToScreen(cop.x, 64, cop.y, w, h);
        if (!sp || sp.x < 0 || sp.x > w || sp.y < 0 || sp.y > h) continue;
        hctx.save();
        hctx.fillStyle = cop.state === "chase" ? "#ef4444" : "#f59e0b";
        hctx.font = "900 16px Segoe UI, sans-serif";
        hctx.textAlign = "center";
        hctx.fillText(cop.state === "chase" ? "!" : "?", sp.x, sp.y);
        hctx.restore();
      }
      for (const civ of state.civilians || []) {
        if (civ.dead || (!civ.calling && civ.knockoutTimer <= 0)) continue;
        const sp = projectToScreen(civ.x, 64, civ.y, w, h);
        if (!sp || sp.x < 0 || sp.x > w || sp.y < 0 || sp.y > h) continue;
        hctx.save();
        hctx.font = "800 12px Segoe UI, sans-serif";
        hctx.textAlign = "center";
        if (civ.calling) {
          hctx.fillStyle = "#ef4444";
          hctx.fillText("CALLING 911!", sp.x, sp.y);
        } else if (civ.knockoutTimer > 0) {
          hctx.fillStyle = "#cbd5e1";
          hctx.fillText(`KO ${Math.ceil(civ.knockoutTimer)}s`, sp.x, sp.y);
        }
        hctx.restore();
      }

      // Objective waypoints (projected or clamped to screen edge)
      if (!(bp && bp.isDebug)) {
        drawWaypoints(state, w, h);
        drawMinimap(state, w);
      }
    }

    function drawWaypoints(state, vw, vh) {
      const p = state.players[0];
      const bp = state.blueprint;
      const totals = window.TF.sim.calcBagTotals(p, bp);
      const targets = [];

      if (bp.isHideout) {
        if (bp.leaveZone) {
          targets.push({ x: bp.leaveZone.x + bp.leaveZone.w / 2, y: bp.leaveZone.y + bp.leaveZone.h / 2, label: "ROB", color: "#f5b942" });
        }
        if (bp.computerPoint) {
          targets.push({ x: bp.computerPoint.x, y: bp.computerPoint.y, label: bp.shelterType === "luxury_rv" ? "COACH" : bp.shelterType === "tent" ? "TENT" : "RV", color: "#38bdf8" });
        }
      } else {
        if (bp.fenceZone && totals.hotCount > 0) {
          targets.push({ x: bp.fenceZone.x + bp.fenceZone.w / 2, y: bp.fenceZone.y + bp.fenceZone.h / 2, label: "FENCE", color: "#34d399" });
        }
        if (bp.extractZone) {
          targets.push({ x: bp.extractZone.x + bp.extractZone.w / 2, y: bp.extractZone.y + bp.extractZone.h / 2, label: "VAN", color: "#f5b942" });
        }
      }

      for (const t of targets) {
        const d = Math.hypot(t.x - p.x, t.y - p.y);
        if (d < 90) continue;
        const dx = t.x - p.x;
        const dz = t.y - p.y;
        let relAng = Math.atan2(dz, dx) - p.angle;
        while (relAng > Math.PI) relAng -= Math.PI * 2;
        while (relAng < -Math.PI) relAng += Math.PI * 2;

        const sp = projectToScreen(t.x, 56, t.y, vw, vh);
        let ix, iy;
        if (sp && sp.x > 40 && sp.x < vw - 40 && sp.y > 40 && sp.y < vh - 40) {
          ix = sp.x;
          iy = sp.y;
        } else {
          const pad = 42;
          ix = Math.max(pad, Math.min(vw - pad, vw / 2 + Math.sin(relAng) * (vw * 0.42)));
          iy = Math.max(pad, Math.min(vh - pad, vh / 2 - Math.cos(relAng) * (vh * 0.34)));
        }

        hctx.save();
        hctx.translate(ix, iy);
        hctx.fillStyle = "rgba(11, 15, 23, 0.85)";
        hctx.strokeStyle = t.color;
        hctx.lineWidth = 2;
        hctx.beginPath();
        hctx.arc(0, 0, 18, 0, Math.PI * 2);
        hctx.fill();
        hctx.stroke();
        hctx.fillStyle = t.color;
        hctx.font = "800 8px Segoe UI, sans-serif";
        hctx.textAlign = "center";
        hctx.textBaseline = "middle";
        hctx.fillText(t.label, 0, -3);
        hctx.fillStyle = "#cbd5e1";
        hctx.font = "700 7px Segoe UI, sans-serif";
        hctx.fillText(`${Math.round(d / 10)}m`, 0, 7);
        hctx.restore();
      }
    }

    function buildMinimapStaticCanvas(bp, size) {
      const isDebug = Boolean(bp.isDebug);
      const scale = isDebug
        ? size / bp.world.width
        : size / Math.max(bp.world.width, bp.world.height);
      const canvasW = size;
      const canvasH = Math.max(size, Math.ceil(bp.world.height * scale));
      const mc = document.createElement("canvas");
      mc.width = canvasW;
      mc.height = canvasH;
      const mctx = mc.getContext("2d");

      mctx.fillStyle = bp.isHideout ? "#141d17" : "#0b0f17";
      mctx.fillRect(0, 0, canvasW, canvasH);

      if (bp.isHideout) {
        if (bp.yardRect) {
          const gLvl = bp.grassLevel || 0;
          mctx.fillStyle = gLvl >= 2 ? "#27542f" : gLvl === 1 ? "#234729" : "#1f3a24";
          mctx.fillRect(bp.yardRect.x * scale, bp.yardRect.y * scale, bp.yardRect.w * scale, bp.yardRect.h * scale);
          mctx.strokeStyle = "#64748b";
          mctx.lineWidth = 1.5;
          mctx.strokeRect(bp.yardRect.x * scale, bp.yardRect.y * scale, bp.yardRect.w * scale, bp.yardRect.h * scale);
        }
        for (const z of bp.zones || []) {
          if (z.kind === "hideout_path" || z.kind === "dirt_path") {
            const pStyle = z.style || bp.pathStyle || "dirt";
            mctx.fillStyle = pStyle === "stone" ? "#8b939c" : pStyle === "paved" ? "#374151" : "#5c4e3d";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          }
        }
        for (const l of bp.lots || []) {
          if ((l.type === "hideout_rv" || l.type === "hideout_tent" || l.type === "hideout_shed") && l.buildingRect) {
            mctx.fillStyle =
              l.type === "hideout_tent"
                ? "#849b76"
                : l.type === "hideout_shed"
                ? l.variant === "metal_shed"
                  ? "#94a3b8"
                  : "#9a6f47"
                : l.variant === "luxury_rv"
                ? "#334155"
                : "#cbd5e1";
            mctx.fillRect(l.buildingRect.x * scale, l.buildingRect.y * scale, l.buildingRect.w * scale, l.buildingRect.h * scale);
            if (l.variant === "luxury_rv") {
              mctx.strokeStyle = "#f5b942";
              mctx.lineWidth = 1.2;
              mctx.strokeRect(l.buildingRect.x * scale, l.buildingRect.y * scale, l.buildingRect.w * scale, l.buildingRect.h * scale);
            } else if (l.variant === "metal_shed") {
              mctx.strokeStyle = "#38bdf8";
              mctx.lineWidth = 1.2;
              mctx.strokeRect(l.buildingRect.x * scale, l.buildingRect.y * scale, l.buildingRect.w * scale, l.buildingRect.h * scale);
            }
          }
        }
        // Interior walls/counters inside RV/shed
        for (const w of bp.walls || []) {
          if (w.kind === "counter") {
            mctx.fillStyle = "rgba(139,111,71,0.75)";
            mctx.fillRect(w.x * scale, w.y * scale, Math.max(1, w.w * scale), Math.max(1, w.h * scale));
          }
        }
      } else {
        // Roads & sidewalks
        for (const z of bp.zones || []) {
          if (z.kind === "road") {
            mctx.fillStyle = "#141820";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "sidewalk" || z.kind === "perimeter_sidewalk") {
            mctx.fillStyle = "#2b303a";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "alley" || z.kind === "walkway") {
            mctx.fillStyle = "#232833";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "park") {
            mctx.fillStyle = "#1f4733";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "pond" || z.kind === "water") {
            mctx.fillStyle = "#1e4e79";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          }
        }

        // Lots
        for (const l of bp.lots || []) {
          let color = "#273041";
          if (l.type === "park") color = "#1f4733";
          else if (l.type === "bank") color = "#544323";
          else if (l.type === "pawn_shop") color = "#4f3a24";
          else if (l.type === "fence_alley") color = "#144234";
          else if (l.type === "extract_lot") color = "#3b3520";
          if (l.rect) {
            mctx.fillStyle = color;
            mctx.fillRect(l.rect.x * scale, l.rect.y * scale, l.rect.w * scale, l.rect.h * scale);
          }
          if (l.walkwayRect) {
            mctx.fillStyle = "#475569";
            mctx.fillRect(l.walkwayRect.x * scale, l.walkwayRect.y * scale, Math.max(2, l.walkwayRect.w * scale), Math.max(2, l.walkwayRect.h * scale));
          }
        }

        // Interior floors, extra rooms & vaults
        for (const z of bp.zones || []) {
          if (z.kind === "floor") {
            mctx.fillStyle = z.theme === "bank" ? "#3b3629" : z.theme === "jewelry" ? "#3d2c48" : z.theme === "tech" ? "#213347" : z.theme === "pawn" ? "#383024" : "#2f3746";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "extra_room") {
            mctx.fillStyle = "#262d38";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "vault") {
            mctx.fillStyle = "#423a22";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          }
        }

        // Walls, windows, counters, pillars, hedges, fences
        for (const w of bp.walls || []) {
          if (w.kind === "water" || w.kind === "vehicle") continue;
          let col = "#64748b";
          if (w.kind === "window") col = "#38bdf8";
          else if (w.kind === "counter") col = "#8b6f47";
          else if (w.kind === "pillar") col = "#94a3b8";
          else if (w.kind === "hedge") col = "#1f5130";
          else if (w.kind === "yard_fence") col = "#6b5239";
          else if (w.kind === "perimeter") col = "#475569";
          mctx.fillStyle = col;
          mctx.fillRect(w.x * scale, w.y * scale, Math.max(1, w.w * scale), Math.max(1, w.h * scale));
        }

        // Subtle road center dashes on minimap
        mctx.strokeStyle = "rgba(245, 185, 66, 0.35)";
        mctx.lineWidth = 0.75;
        mctx.setLineDash([2.5, 2.5]);
        const nodes = bp.patrolNodes || [];
        for (const [a, b] of bp.patrolEdges || []) {
          const na = nodes[a];
          const nb = nodes[b];
          if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
          mctx.beginPath();
          mctx.moveTo(na.x * scale, na.y * scale);
          mctx.lineTo(nb.x * scale, nb.y * scale);
          mctx.stroke();
        }
        mctx.setLineDash([]);
      }

      return { bp, canvas: mc, scale };
    }

    function isPointHiddenOnMinimap(state, x, y) {
      const bp = state.blueprint;
      if (bp && (bp.isDebug || bp.isHideout)) return false;
      const rooms = bp.rooms || [];
      for (let i = 0; i < rooms.length; i++) {
        const r = rooms[i];
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
          return !state.revealedRooms || !state.revealedRooms.has(r.id);
        }
      }
      return false;
    }

    function drawMinimap(state, vw) {
      const bp = state.blueprint;
      const p = state.players[0];
      const size = 160;
      const x0 = vw - size - 16;
      const y0 = 14;
      const isDebug = Boolean(bp.isDebug);

      if (minimapCache.bp !== bp || !minimapCache.canvas) {
        minimapCache = buildMinimapStaticCanvas(bp, size);
      }
      const scale = minimapCache.scale;
      const viewWorldH = size / scale;
      const scrollY = isDebug
        ? Math.max(0, Math.min(bp.world.height - viewWorldH, p.y - viewWorldH / 2))
        : 0;

      hctx.save();
      hctx.translate(x0, y0);
      hctx.fillStyle = "rgba(10, 14, 22, 0.9)";
      hctx.beginPath();
      hctx.roundRect(0, 0, size, size, 10);
      hctx.fill();
      hctx.strokeStyle = isDebug ? "rgba(56, 189, 248, 0.45)" : "rgba(148, 163, 184, 0.34)";
      hctx.lineWidth = 1.5;
      hctx.stroke();

      hctx.beginPath();
      hctx.roundRect(2, 2, size - 4, size - 4, 8);
      hctx.clip();

      hctx.save();
      if (scrollY > 0) hctx.translate(0, -scrollY * scale);

      // Static cached roads, sidewalks, lots, interiors, walls
      hctx.drawImage(minimapCache.canvas, 0, 0);

      if (bp.isHideout) {
        if (bp.computerPoint) {
          hctx.fillStyle = "#38bdf8";
          hctx.beginPath();
          hctx.arc(bp.computerPoint.x * scale, bp.computerPoint.y * scale, 3, 0, Math.PI * 2);
          hctx.fill();
        }
        if (bp.safePoint) {
          hctx.fillStyle = "#f5b942";
          hctx.beginPath();
          hctx.arc(bp.safePoint.x * scale, bp.safePoint.y * scale, 2.8, 0, Math.PI * 2);
          hctx.fill();
        }
        if (bp.closetPoint) {
          hctx.fillStyle = "#c084fc";
          hctx.beginPath();
          hctx.arc(bp.closetPoint.x * scale, bp.closetPoint.y * scale, 2.6, 0, Math.PI * 2);
          hctx.fill();
        }
        if (bp.leaveZone) {
          hctx.fillStyle = "#f5b942";
          hctx.fillRect(bp.leaveZone.x * scale, bp.leaveZone.y * scale, Math.max(5, bp.leaveZone.w * scale), Math.max(5, bp.leaveZone.h * scale));
        }
        for (const it of state.hideoutItems || []) {
          if (!it.placed) continue;
          hctx.fillStyle =
            it.id === "campfire" ? "#fb923c" : it.id === "shooting_target" ? "#ef4444" : it.id === "lawn_chair" ? "#38bdf8" : it.id === "lawn_flamingo" ? "#f472b6" : "#cbd5e1";
          hctx.beginPath();
          hctx.arc(it.x * scale, it.y * scale, 2.8, 0, Math.PI * 2);
          hctx.fill();
        }
      } else {
        if (bp.fenceZone) {
          hctx.fillStyle = "#34d399";
          hctx.fillRect(bp.fenceZone.x * scale, bp.fenceZone.y * scale, Math.max(5, bp.fenceZone.w * scale), Math.max(5, bp.fenceZone.h * scale));
        }
        if (bp.extractZone) {
          hctx.fillStyle = "#f5b942";
          hctx.fillRect(bp.extractZone.x * scale, bp.extractZone.y * scale, Math.max(5, bp.extractZone.w * scale), Math.max(5, bp.extractZone.h * scale));
        }

        for (const it of state.loot || []) {
          if (it.taken) continue;
          if (isPointHiddenOnMinimap(state, it.x, it.y)) continue;
          hctx.fillStyle = it.def.color;
          hctx.fillRect(it.x * scale - 1.5, it.y * scale - 1.5, 3, 3);
        }

        for (const civ of state.civilians || []) {
          if (civ.dead) continue;
          if (isPointHiddenOnMinimap(state, civ.x, civ.y)) continue;
          hctx.fillStyle = civ.knockoutTimer > 0 ? "#38bdf8" : civ.scaredTimer > 0 ? "#fde68a" : civ.calling ? "#f87171" : "#cbd5e1";
          hctx.fillRect(civ.x * scale - 1.5, civ.y * scale - 1.5, 3, 3);
        }

        for (const d of state.lockedDoors || []) {
          hctx.fillStyle = d.locked ? "#f59e0b" : "#34d399";
          hctx.fillRect(d.x * scale - 1, d.y * scale - 1, Math.max(3.5, d.w * scale), Math.max(2, d.h * scale));
        }

        for (const cop of state.cops || []) {
          if (cop.dead) continue;
          hctx.fillStyle = cop.state === "chase" ? "#ef4444" : "#60a5fa";
          hctx.beginPath();
          hctx.arc(cop.x * scale, cop.y * scale, cop.state === "chase" ? 3.2 : 2.5, 0, Math.PI * 2);
          hctx.fill();
        }
      }

      // Player facing FOV wedge + dot
      const px = p.x * scale;
      const py = p.y * scale;
      hctx.fillStyle = "rgba(245, 185, 66, 0.3)";
      hctx.beginPath();
      hctx.moveTo(px, py);
      hctx.arc(px, py, 20, p.angle - 0.55, p.angle + 0.55);
      hctx.closePath();
      hctx.fill();

      hctx.fillStyle = "#ffffff";
      hctx.beginPath();
      hctx.arc(px, py, 3.4, 0, Math.PI * 2);
      hctx.fill();

      hctx.restore();

      if (isDebug && bp.world.height > viewWorldH) {
        const trackH = size - 8;
        const thumbH = Math.max(12, (viewWorldH / bp.world.height) * trackH);
        const maxScroll = Math.max(1, bp.world.height - viewWorldH);
        const thumbY = 4 + (scrollY / maxScroll) * (trackH - thumbH);
        hctx.fillStyle = "rgba(56, 189, 248, 0.72)";
        hctx.fillRect(size - 5, thumbY, 2.5, thumbH);
      }

      hctx.restore();
    }

    // --- Sizing ---
    function resize() {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      if (w !== currentWidth || h !== currentHeight) {
        currentWidth = w;
        currentHeight = h;
        webgl.setSize(w, h, false);
        camera.aspect = Math.max(0.1, w / Math.max(1, h));
        camera.updateProjectionMatrix();
      }
      if (hudCanvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const tw = Math.floor(w * dpr);
        const th = Math.floor(h * dpr);
        if (hudCanvas.width !== tw || hudCanvas.height !== th) {
          hudCanvas.width = tw;
          hudCanvas.height = th;
        }
        if (hctx) hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return { w, h };
    }

    // --- Main render ---
    let prevRenderTime = performance.now();

    function render(state, isTitleBackdrop) {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - prevRenderTime) / 1000));
      prevRenderTime = now;

      const { w, h } = resize();
      const bp = state.blueprint;
      const p = state.players[0];

      if (bp !== cachedBlueprint) {
        buildWorldScene(bp);
      }

      if (isTitleBackdrop) {
        titleOrbitTime += dt;
        const cx = bp.world.width / 2;
        const cz = bp.world.height / 2;
        const rad = Math.min(bp.world.width, bp.world.height) * 0.42;
        const ang = titleOrbitTime * 0.14;
        camera.position.set(cx + Math.cos(ang) * rad, 360, cz + Math.sin(ang) * rad);
        camera.lookAt(cx, 20, cz);
      } else {
        const targetEye = p.sneaking ? 28 : 46;
        eyeHeightCurrent += (targetEye - eyeHeightCurrent) * Math.min(1, dt * 10);

        // Smooth low-frequency FPS walking/running head-bob + subtle side sway
        const isMoving = (p.strideAmp || 0) > 0.08;
        const targetBobSpeed = p.sneaking ? 7.2 : p.sprinting ? 13.2 : 9.8;
        const targetBobAmp = !isMoving ? 0 : p.sneaking ? 0.32 : p.sprinting ? 1.05 : 0.72;
        fpsBobSpeed += (targetBobSpeed - fpsBobSpeed) * Math.min(1, dt * 8);
        fpsBobAmp += (targetBobAmp - fpsBobAmp) * Math.min(1, dt * 8);
        if (fpsBobAmp > 0.01) {
          fpsBobPhase += dt * fpsBobSpeed;
        }
        const bobY = Math.sin(fpsBobPhase) * fpsBobAmp;
        const bobSide = Math.cos(fpsBobPhase * 0.5) * fpsBobAmp * 0.35;
        const rightX = -Math.sin(p.angle);
        const rightZ = Math.cos(p.angle);
        camera.position.set(p.x + rightX * bobSide, eyeHeightCurrent + bobY, p.y + rightZ * bobSide);

        const cosP = Math.cos(camPitch);
        const sinP = Math.sin(camPitch);
        const dirX = Math.cos(p.angle) * cosP;
        const dirY = sinP;
        const dirZ = Math.sin(p.angle) * cosP;
        tmpTarget.set(camera.position.x + dirX * 100, camera.position.y + dirY * 100, camera.position.z + dirZ * 100);
        camera.lookAt(tmpTarget);

        // Subtle ADS FOV zoom
        const targetFov = p.aiming ? 58 : 72;
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov += (targetFov - camera.fov) * 0.22;
          camera.updateProjectionMatrix();
        }
      }

      // Keep skybox centered on camera & gently drift clouds
      skyGroup.position.copy(camera.position);
      skyClouds.rotation.y += dt * 0.004;

      syncDynamicEntities(state, isTitleBackdrop, dt);
      webgl.render(scene, camera);
      drawHudOverlay(state, w, h, isTitleBackdrop);
    }

    function resetCamera() {
      eyeHeightCurrent = 46;
      fpsBobPhase = 0;
      fpsBobAmp = 0;
      fpsBobSpeed = 9.5;
      camPitch = 0;
      viewmodelRecoil = 0;
      lastStateRef = null;
    }

    function screenToWorld() {
      raycaster.setFromCamera(centerNDC, camera);
      const hit = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(groundPlane, hit)) {
        return { x: hit.x, y: hit.z };
      }
      return { x: camera.position.x, y: camera.position.z };
    }

    function setCameraPitch(pitch) {
      camPitch = pitch;
    }

    function setPointerLocked(locked) {
      pointerLocked = Boolean(locked);
    }

    return { render, resetCamera, screenToWorld, setCameraPitch, setPointerLocked };
  }

  window.TF.createRenderer = createRenderer;
})();
