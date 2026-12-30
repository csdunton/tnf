(function () {
  window.TF = window.TF || {};

  function createRenderer(canvas) {
    const THREE = window.THREE;
    if (!THREE) {
      throw new Error("Three.js failed to load. Check js/lib/three/three.module.js.");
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
    webgl.outputColorSpace = THREE.SRGBColorSpace;
    webgl.toneMapping = THREE.NeutralToneMapping;
    webgl.toneMappingExposure = 1.04;
    webgl.shadowMap.enabled = false;

    // Configurable night atmosphere constants (tweak these to dial the mood)
    const NIGHT_THEME = {
      fogColor: 0x090f1c,
      fogDensity: 0.00135,
      hemiSkyColor: 0x324a73,
      hemiGroundColor: 0x0c111b,
      hemiIntensity: 0.15,
      moonColor: 0x6b88b8,
      moonIntensity: 0.09,
      rimColor: 0x1e2d4a,
      rimIntensity: 0.045,
      streetLampColor: 0xffca7a,
      streetLampIntensity: 2.35,
      streetLampDamagedIntensity: 1.15,
      streetLampDistance: 270,
      streetLampDecay: 0,
      streetGlowColor: 0xffa842,
      streetGlowOpacity: 0.20,
      streetGlowSize: 210,
      roadRoughness: 0.64,
      roadMetalness: 0.02,
      haloBulbOpacity: 0.52,
      haloSignalOpacity: 0.28,
      haloSignOpacity: 0.22
    };
    window.TF.NIGHT_THEME = NIGHT_THEME;

    // Configurable world polish constants (tweak easily to tune park/fountain/loot/mats)
    const WORLD_POLISH = {
      fountainParticleCount: 16,
      lootSurfaceHeight: 26.0,
      lootSurfaceTopY: 26.15,
      doorMatY: 0.48,
      hedgeTileSize: 36,
      parkGrassTileSize: 72,
      exteriorDecalSlotSpacing: 78,
      perimeterDecalChance: 0.56,
      largeDecalChance: 0.34,
      megaDecalChance: 0.28,
      interiorDecalChance: 0.45,
      interiorDecalEdgeMargin: 12,
      stormGrateInterMult: 0.88,
      ceilingTileSize: 56,
      roofBandEmissiveLowTier: 0.14,
      roofBandEmissiveHighTier: 0.22,
      awningEnabled: true,
      awningDepth: 22,
      windowSillProjection: 2.6
    };
    window.TF.WORLD_POLISH = WORLD_POLISH;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(NIGHT_THEME.fogColor);
    scene.fog = new THREE.FogExp2(NIGHT_THEME.fogColor, NIGHT_THEME.fogDensity);

    const camera = new THREE.PerspectiveCamera(72, 16 / 9, 1.5, 9600);
    scene.add(camera);

    // Ambient bounce + cool desaturated slate/indigo fill carved by warm amber/sodium lamp pools
    const ambientLight = new THREE.AmbientLight(0x2e4470, 0.48);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(NIGHT_THEME.hemiSkyColor, NIGHT_THEME.hemiGroundColor, NIGHT_THEME.hemiIntensity);
    scene.add(hemiLight);

    const moonLight = new THREE.DirectionalLight(NIGHT_THEME.moonColor, NIGHT_THEME.moonIntensity);
    moonLight.position.set(600, 1200, -450);
    scene.add(moonLight);

    const rimLight = new THREE.DirectionalLight(NIGHT_THEME.rimColor, NIGHT_THEME.rimIntensity);
    rimLight.position.set(-700, 500, 600);
    scene.add(rimLight);

    // --- Night Skybox (gradient dome, starfield, moon + halo, drifting clouds) ---
    const skyGroup = new THREE.Group();
    scene.add(skyGroup);

    // 1. Sky gradient dome (blends smoothly into dark slate distance fog at horizon)
    const skyGradCanvas = document.createElement("canvas");
    skyGradCanvas.width = 64;
    skyGradCanvas.height = 256;
    const sgCtx = skyGradCanvas.getContext("2d");
    const sg = sgCtx.createLinearGradient(0, 0, 0, 256);
    sg.addColorStop(0.0, "#02040a");
    sg.addColorStop(0.28, "#040812");
    sg.addColorStop(0.48, "#080e1a");
    sg.addColorStop(0.55, "#090f1c");
    sg.addColorStop(0.64, "#070c17");
    sg.addColorStop(1.0, "#03060c");
    sgCtx.fillStyle = sg;
    sgCtx.fillRect(0, 0, 64, 256);
    const skyGradTex = new THREE.CanvasTexture(skyGradCanvas);
    skyGradTex.colorSpace = THREE.SRGBColorSpace;
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(7600, 24, 16),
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
      const r = 7200;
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
      size: 28,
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
    moonTex.colorSpace = THREE.SRGBColorSpace;
    const moonMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, opacity: 0.52, fog: false, depthWrite: false })
    );
    const moonDir = new THREE.Vector3(520, 720, -760).normalize().multiplyScalar(6800);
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
    cloudTex.colorSpace = THREE.SRGBColorSpace;
    const cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.10,
      fog: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const cloudPlaneGeo = new THREE.PlaneGeometry(1800, 760);
    const skyClouds = new THREE.InstancedMesh(cloudPlaneGeo, cloudMat, 16);
    const _cloudDummy = new THREE.Object3D();
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + sRand() * 0.3;
      const dist = 3600 + sRand() * 1600;
      const h = 900 + sRand() * 1300;
      _cloudDummy.position.set(Math.cos(ang) * dist, h, Math.sin(ang) * dist);
      _cloudDummy.lookAt(0, h * 0.3, 0);
      const sc = 0.75 + sRand() * 0.85;
      _cloudDummy.scale.set(sc, sc * 0.75, 1);
      _cloudDummy.updateMatrix();
      skyClouds.setMatrixAt(i, _cloudDummy.matrix);
    }
    skyClouds.instanceMatrix.needsUpdate = true;
    skyClouds.renderOrder = -9;
    skyClouds.frustumCulled = false;
    skyGroup.add(skyClouds);

    // 5. Sun disc with warm atmospheric glow (for dawn, day, dusk)
    const sunCanvas = document.createElement("canvas");
    sunCanvas.width = 256;
    sunCanvas.height = 256;
    const sunCtx = sunCanvas.getContext("2d");
    const sunGrad = sunCtx.createRadialGradient(128, 128, 14, 128, 128, 126);
    sunGrad.addColorStop(0.0, "rgba(255, 250, 224, 1.0)");
    sunGrad.addColorStop(0.18, "rgba(255, 230, 168, 0.86)");
    sunGrad.addColorStop(0.45, "rgba(255, 198, 118, 0.25)");
    sunGrad.addColorStop(1.0, "rgba(255, 175, 90, 0.0)");
    sunCtx.fillStyle = sunGrad;
    sunCtx.fillRect(0, 0, 256, 256);
    const sunTex = new THREE.CanvasTexture(sunCanvas);
    sunTex.colorSpace = THREE.SRGBColorSpace;
    const sunMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, opacity: 0.0, fog: false, depthWrite: false })
    );
    sunMesh.renderOrder = -10;
    skyGroup.add(sunMesh);

    // Atmosphere runtime caches & pre-allocated scratch colors (zero per-frame allocations)
    const atmoScratch = {
      fog: new THREE.Color(),
      fogTint: new THREE.Color(),
      hemiSky: new THREE.Color(),
      hemiGround: new THREE.Color(),
      dir: new THREE.Color(),
      rim: new THREE.Color(),
      cloud: new THREE.Color(),
      lightning: new THREE.Color(0xdbeafe),
      frost: new THREE.Color(0xdbeafe),
      white: new THREE.Color(0xffffff),
      tmp: new THREE.Color()
    };
    let lastSkyGradKey = "";
    let lastWetness = -1;
    let lastSnowCover = -1;
    let currentNightEmissive = 1.0;
    let currentRainDensity = 0.0;
    let currentSnowDensity = 0.0;
    let currentWindSpeed = 1.0;
    let currentLightningFlash = 0.0;
    let worldAsphaltMat = null;
    let worldRoadSurfaceMaps = null;
    let lastRoadSurfaceState = "";
    let worldGroundSurfaces = []; // { key, mat, maps: { dry, wet, snowy } }
    let worldIndoorRects = []; // { x0, x1, z0, z1 } pre-cached building footprints for O(N) indoor FX culling
    let emissiveSigns = []; // { mode, mat, haloMat, baseHaloOpacity }
    let uplightWashes = []; // { washMat, baseOpacity }

    function isInsideBuildingFootprint(x, z) {
      for (let i = 0; i < worldIndoorRects.length; i++) {
        const r = worldIndoorRects[i];
        if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return true;
      }
      return false;
    }

    const weatherFxStats = {
      activeRain: 0,
      visibleRain: 0,
      indoorCulledRain: 0,
      minVy: 0,
      maxVy: 0,
      slantX: 0,
      slantZ: 0,
      activeSnow: 0,
      visibleSnow: 0,
      indoorCulledSnow: 0,
      playerIndoors: false,
      isHideout: false
    };
    window.TF._weatherFxStats = weatherFxStats;

    function blendHexChannels(weights, keys, presets, prop) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let i = 0; i < keys.length; i++) {
        const w = weights[keys[i]] || 0;
        if (w <= 0) continue;
        const hex = presets[keys[i]][prop];
        if (typeof hex === "string") {
          atmoScratch.tmp.set(hex);
        } else {
          atmoScratch.tmp.setHex(hex);
        }
        r += atmoScratch.tmp.r * w;
        g += atmoScratch.tmp.g * w;
        b += atmoScratch.tmp.b * w;
      }
      return { r, g, b };
    }

    function rgbToHexStr(r, g, b) {
      const linToSrgb = (v) => {
        const c = Math.max(0, Math.min(1, v));
        return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
      };
      const to2 = (v) => Math.max(0, Math.min(255, Math.round(linToSrgb(v) * 255))).toString(16).padStart(2, "0");
      return `#${to2(r)}${to2(g)}${to2(b)}`;
    }

    function redrawSkyGradient(topHex, midHex, horizonHex, bottomHex) {
      const key = `${topHex}|${midHex}|${horizonHex}|${bottomHex}`;
      if (key === lastSkyGradKey) return;
      lastSkyGradKey = key;
      const g = sgCtx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0.0, topHex);
      g.addColorStop(0.28, midHex);
      g.addColorStop(0.50, horizonHex);
      g.addColorStop(0.62, bottomHex);
      g.addColorStop(1.0, bottomHex);
      sgCtx.fillStyle = g;
      sgCtx.fillRect(0, 0, 64, 256);
      skyGradTex.needsUpdate = true;
    }

    // Pre-allocated pooled weather FX inside fxGroup (zero per-frame allocations)
    const RAIN_COUNT = 260;
    const RAIN_VOL_X = 420;
    const RAIN_VOL_Y = 220;
    const RAIN_VOL_Z = 420;
    const rainPositions = new Float32Array(RAIN_COUNT * 2 * 3);
    const rainSeeds = new Float32Array(RAIN_COUNT * 4); // xOff, yOff, zOff, speedMult
    let wSeed = 918273;
    const wRand = () => {
      wSeed = (wSeed * 1664525 + 1013904223) >>> 0;
      return wSeed / 4294967296;
    };
    for (let i = 0; i < RAIN_COUNT; i++) {
      rainSeeds[i * 4 + 0] = (wRand() - 0.5) * RAIN_VOL_X;
      rainSeeds[i * 4 + 1] = wRand() * RAIN_VOL_Y;
      rainSeeds[i * 4 + 2] = (wRand() - 0.5) * RAIN_VOL_Z;
      rainSeeds[i * 4 + 3] = 0.85 + wRand() * 0.45;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xc8dff6,
      transparent: true,
      opacity: 0.24,
      depthWrite: false
    });
    const rainLines = new THREE.LineSegments(rainGeo, rainMat);
    rainLines.frustumCulled = false;
    rainLines.renderOrder = 3;

    const SNOW_COUNT = 280;
    const SNOW_VOL_X = 420;
    const SNOW_VOL_Y = 200;
    const SNOW_VOL_Z = 420;
    const snowPositions = new Float32Array(SNOW_COUNT * 3);
    const snowSeeds = new Float32Array(SNOW_COUNT * 4); // xOff, yOff, zOff, phase/speed
    for (let i = 0; i < SNOW_COUNT; i++) {
      snowSeeds[i * 4 + 0] = (wRand() - 0.5) * SNOW_VOL_X;
      snowSeeds[i * 4 + 1] = wRand() * SNOW_VOL_Y;
      snowSeeds[i * 4 + 2] = (wRand() - 0.5) * SNOW_VOL_Z;
      snowSeeds[i * 4 + 3] = wRand() * Math.PI * 2;
    }
    const snowCanvas = document.createElement("canvas");
    snowCanvas.width = 32;
    snowCanvas.height = 32;
    const snCtx = snowCanvas.getContext("2d");
    const snGrad = snCtx.createRadialGradient(16, 16, 2, 16, 16, 15);
    snGrad.addColorStop(0.0, "rgba(255,255,255,1.0)");
    snGrad.addColorStop(0.55, "rgba(241,245,249,0.75)");
    snGrad.addColorStop(1.0, "rgba(241,245,249,0.0)");
    snCtx.fillStyle = snGrad;
    snCtx.fillRect(0, 0, 32, 32);
    const snowTex = new THREE.CanvasTexture(snowCanvas);
    snowTex.colorSpace = THREE.SRGBColorSpace;
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      map: snowTex,
      color: 0xf1f5f9,
      size: 5.5,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    snowPoints.frustumCulled = false;
    snowPoints.renderOrder = 3;

    // Fixed pool of dynamic point lights (kept visible=true; controlled purely by intensity to avoid shader churn)
    const DYNAMIC_LIGHT_COUNT = 8;
    const dynamicLights = [];
    for (let i = 0; i < DYNAMIC_LIGHT_COUNT; i++) {
      const pl = new THREE.PointLight(0xffffff, 0, NIGHT_THEME.streetLampDistance, NIGHT_THEME.streetLampDecay);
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

    // Keep pooled weather FX permanently attached to fxGroup (toggle .visible)
    rainLines.visible = false;
    snowPoints.visible = false;
    fxGroup.add(rainLines);
    fxGroup.add(snowPoints);

    // Pooled instanced/reusable FX (zero per-frame allocations)
    const _fxDummy = new THREE.Object3D();
    let smokePoolIm = null;
    let smokePoolCap = 32;
    let glassShardIm = null;
    const GLASS_SHARD_POOL_CAP = 64;
    let lastGlassShardKey = "";
    let noiseRingPool = [];

    let tracerRedCap = 32;
    let tracerGoldCap = 32;
    let tracerRedIm = null;
    let tracerGoldIm = null;

    function ensureFxPoolIm(existing, cap, geo, mat, required) {
      if (existing && required <= cap) return { im: existing, cap };
      const newCap = Math.max(cap, required * 2);
      if (existing) {
        fxGroup.remove(existing);
        if (typeof existing.dispose === "function") existing.dispose();
      }
      const im = new THREE.InstancedMesh(geo, mat, newCap);
      im.frustumCulled = false;
      im.visible = false;
      im.count = 0;
      fxGroup.add(im);
      return { im, cap: newCap };
    }

    // --- FPS camera state ---
    let camPitch = 0;
    let pointerLocked = false;
    let eyeHeightCurrent = 46;
    let fpsBobPhase = 0;
    let fpsBobAmp = 0;
    let fpsBobSpeed = 9.5;
    let currentWidth = 0;
    let currentHeight = 0;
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

    function makeCanvasTex(key, size, drawFn, repeatX = 1, repeatY = 1, isData = false) {
      if (textureCache.has(key)) return textureCache.get(key);
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const ctx = c.getContext("2d");
      drawFn(ctx, size);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = isData ? THREE.NoColorSpace : THREE.SRGBColorSpace;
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
      trackDisposable(cloned);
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
      const mapId = opts.map ? opts.map.uuid : "";
      const fullKey = `${key}_${color}_${mapId}_${opts.emissive || ""}_${opts.emissiveIntensity || ""}_${opts.opacity || ""}_${opts.side || 0}`;
      if (sharedMats.has(fullKey)) return sharedMats.get(fullKey);
      const mat = new THREE.MeshLambertMaterial({
        color,
        map: opts.map || null,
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
      const mapId = opts.map ? opts.map.uuid : "";
      const fullKey = `b_${key}_${color}_${mapId}_${opts.opacity != null ? opts.opacity : 1}_${opts.side || 0}`;
      if (sharedMats.has(fullKey)) return sharedMats.get(fullKey);
      const mat = new THREE.MeshBasicMaterial({
        color,
        map: opts.map || null,
        transparent: Boolean(opts.transparent),
        opacity: opts.opacity != null ? opts.opacity : 1,
        depthWrite: opts.depthWrite != null ? opts.depthWrite : true,
        side: opts.side != null ? opts.side : THREE.FrontSide
      });
      sharedMats.set(fullKey, mat);
      return mat;
    }

    // Signboard texture cache (matches 3D sign aspect ratio, font & frame shape variety)
    function strokeRoundedRect(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
      ctx.stroke();
    }

    function makeSignTexture(text, accentColor, bgColor, aspect = 4, style = "neon", fontStyle = "condensed", shapeStyle = "rect", archetype = "fascia") {
      const cacheKey = `sign_${text}_${accentColor}_${bgColor}_${Math.round(aspect * 10)}_${style}_${fontStyle}_${shapeStyle}_${archetype}`;
      if (textureCache.has(cacheKey)) return textureCache.get(cacheKey);

      const isPediment = archetype === "pediment";
      const isBlade = archetype === "blade";
      const isVertical = archetype === "vertical";
      const ch = isVertical ? 384 : isBlade ? 176 : isPediment ? 160 : 128;
      const cw = isVertical ? 128 : isBlade ? 256 : Math.max(256, Math.round((isPediment ? 128 : ch) * aspect));
      const c = document.createElement("canvas");
      c.width = cw;
      c.height = ch;
      const ctx = c.getContext("2d");
      const rawLabel = String(text || "").toUpperCase();
      const fontSpec = (sz) => {
        if (fontStyle === "serif") return `700 ${sz}px Georgia, "Times New Roman", serif`;
        if (fontStyle === "tech") return `800 ${sz}px "Trebuchet MS", "Segoe UI", sans-serif`;
        if (fontStyle === "vintage") return `900 ${sz}px "Courier New", Consolas, monospace`;
        return `900 ${sz}px Impact, "Arial Narrow", "Segoe UI", sans-serif`;
      };

      const isPlain = style === "plain";
      const isUplight = style === "uplight";
      const isLit = style === "neon" || style === "flicker";
      const borderColor = isPlain
        ? "rgba(226, 232, 240, 0.38)"
        : isUplight
        ? "rgba(241, 228, 198, 0.55)"
        : (accentColor || "#f5b942");
      const textColor = isPlain
        ? "#e2e8f0"
        : isUplight
        ? (fontStyle === "serif" ? "#fde68a" : "#f8fafc")
        : (accentColor || "#f8fafc");

      const applyLightingWash = () => {
        ctx.fillStyle = bgColor || (isPlain || isUplight ? "#1a2230" : "#0f172a");
        ctx.fillRect(0, 0, cw, ch);
        if (isPlain) {
          const grad = ctx.createLinearGradient(0, 0, 0, ch);
          grad.addColorStop(0, "rgba(255, 255, 255, 0.08)");
          grad.addColorStop(0.55, "rgba(0, 0, 0, 0.08)");
          grad.addColorStop(1, "rgba(0, 0, 0, 0.34)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, cw, ch);
        } else if (isUplight) {
          const grad = ctx.createLinearGradient(0, ch, 0, 0);
          grad.addColorStop(0.0, "rgba(255, 218, 152, 0.42)");
          grad.addColorStop(0.38, "rgba(255, 210, 140, 0.22)");
          grad.addColorStop(0.75, "rgba(255, 200, 130, 0.06)");
          grad.addColorStop(1.0, "rgba(0, 0, 0, 0.24)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, cw, ch);
          const count = cw >= 380 ? 3 : 2;
          for (let i = 0; i < count; i++) {
            const sx = (cw * (i + 1)) / (count + 1);
            const rGrad = ctx.createRadialGradient(sx, ch, 4, sx, ch, ch * 0.65);
            rGrad.addColorStop(0, "rgba(255, 224, 165, 0.22)");
            rGrad.addColorStop(1, "rgba(255, 224, 165, 0)");
            ctx.fillStyle = rGrad;
            ctx.fillRect(0, 0, cw, ch);
          }
        }
      };

      const drawTextLine = (txt, x, y) => {
        if (isUplight) {
          const prev = ctx.fillStyle;
          ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
          ctx.fillText(txt, x, y - 2);
          ctx.fillStyle = prev;
        }
        ctx.fillText(txt, x, y);
      };

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      if (isPediment) {
        ctx.clearRect(0, 0, cw, ch);
        const stepped = shapeStyle === "plaque" || fontStyle === "serif";
        const buildPedimentPath = (inset = 0) => {
          ctx.beginPath();
          if (stepped) {
            const s1x = cw * 0.18 + inset * 0.5;
            const s2x = cw * 0.30 + inset * 0.5;
            ctx.moveTo(6 + inset, ch - 6 - inset);
            ctx.lineTo(cw - 6 - inset, ch - 6 - inset);
            ctx.lineTo(cw - 6 - inset, 42 + inset);
            ctx.lineTo(cw - s1x, 42 + inset);
            ctx.lineTo(cw - s1x, 24 + inset);
            ctx.lineTo(cw - s2x, 24 + inset);
            ctx.lineTo(cw - s2x, 6 + inset);
            ctx.lineTo(s2x, 6 + inset);
            ctx.lineTo(s2x, 24 + inset);
            ctx.lineTo(s1x, 24 + inset);
            ctx.lineTo(s1x, 42 + inset);
            ctx.lineTo(6 + inset, 42 + inset);
          } else {
            ctx.moveTo(6 + inset, ch - 6 - inset);
            ctx.lineTo(cw - 6 - inset, ch - 6 - inset);
            ctx.lineTo(cw - 6 - inset, 50 + inset);
            ctx.quadraticCurveTo(cw / 2, -16 + inset * 1.4, 6 + inset, 50 + inset);
          }
          ctx.closePath();
        };
        ctx.save();
        buildPedimentPath(0);
        ctx.clip();
        applyLightingWash();
        if (isLit) {
          ctx.shadowColor = accentColor || "#f5b942";
          ctx.shadowBlur = 14;
        }
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 3;
        buildPedimentPath(8);
        ctx.stroke();

        let fontSize = 58;
        ctx.font = fontSpec(fontSize);
        while (ctx.measureText(rawLabel).width > cw - 56 && fontSize > 22) {
          fontSize -= 2;
          ctx.font = fontSpec(fontSize);
        }
        ctx.fillStyle = textColor;
        drawTextLine(rawLabel, cw / 2, ch * 0.58);
        ctx.shadowBlur = 0;
        ctx.restore();

        // Crisp outer silhouette border
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = isLit ? 7 : 5;
        buildPedimentPath(0);
        ctx.stroke();
      } else if (isVertical) {
        applyLightingWash();
        if (isLit) {
          ctx.shadowColor = accentColor || "#f5b942";
          ctx.shadowBlur = 12;
        }
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = isPlain ? 4 : 6;
        strokeRoundedRect(ctx, 8, 8, cw - 16, ch - 16, 20);
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.55;
        strokeRoundedRect(ctx, 16, 16, cw - 32, ch - 32, 14);
        ctx.globalAlpha = 1;

        const parts = rawLabel.split(/\s+/).filter((w) => w.length > 0);
        const primary = (parts.find((w) => w.length >= 3) || parts[0] || "SHOP").slice(0, 8);
        const chars = primary.split("");
        const spanTop = 44;
        const spanBot = ch - 44;
        const stepY = chars.length > 1 ? (spanBot - spanTop) / (chars.length - 1) : 0;
        const fSz = Math.min(46, Math.max(26, Math.floor((spanBot - spanTop) / Math.max(chars.length, 4))));
        ctx.font = fontSpec(fSz);
        ctx.fillStyle = textColor;
        chars.forEach((chStr, idx) => {
          const cy = chars.length > 1 ? spanTop + idx * stepY : ch / 2;
          drawTextLine(chStr, cw / 2, cy);
        });
        ctx.shadowBlur = 0;
      } else if (isBlade) {
        applyLightingWash();
        if (isLit) {
          ctx.shadowColor = accentColor || "#f5b942";
          ctx.shadowBlur = 12;
        }
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = isPlain ? 4 : 6;
        strokeRoundedRect(ctx, 8, 8, cw - 16, ch - 16, 18);

        const words = rawLabel.split(/\s+/).filter(Boolean);
        let lines = [rawLabel];
        if (words.length >= 2) {
          const mid = Math.ceil(words.length / 2);
          lines = [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
        }
        let fontSize = lines.length > 1 ? 52 : 58;
        ctx.font = fontSpec(fontSize);
        const widest = () => Math.max(...lines.map((l) => ctx.measureText(l).width));
        while (widest() > cw - 40 && fontSize > 22) {
          fontSize -= 2;
          ctx.font = fontSpec(fontSize);
        }
        ctx.fillStyle = textColor;
        if (lines.length === 1) {
          drawTextLine(lines[0], cw / 2, ch / 2 + 2);
        } else {
          drawTextLine(lines[0], cw / 2, ch * 0.36);
          drawTextLine(lines[1], cw / 2, ch * 0.66);
        }
        ctx.shadowBlur = 0;
      } else {
        let drawLabel = rawLabel;
        let fontSize = 62;
        if (fontStyle === "tech" && rawLabel.length <= 16) {
          const spaced = rawLabel.split("").join(" ");
          ctx.font = fontSpec(fontSize);
          let spSize = fontSize;
          while (ctx.measureText(spaced).width > cw - 52 && spSize > 26) {
            spSize -= 2;
            ctx.font = fontSpec(spSize);
          }
          if (spSize >= 26) {
            drawLabel = spaced;
            fontSize = spSize;
          }
        }
        ctx.font = fontSpec(fontSize);
        while (ctx.measureText(drawLabel).width > cw - 52 && fontSize > 22) {
          fontSize -= 2;
          ctx.font = fontSpec(fontSize);
        }

        applyLightingWash();
        if (isLit) {
          ctx.shadowColor = accentColor || "#f5b942";
          ctx.shadowBlur = 14;
        }

        ctx.strokeStyle = borderColor;
        if (shapeStyle === "plaque") {
          ctx.lineWidth = isPlain ? 5 : 6;
          ctx.strokeRect(6, 6, cw - 12, ch - 12);
          ctx.lineWidth = 2;
          ctx.strokeRect(14, 14, cw - 28, ch - 28);
          ctx.fillStyle = borderColor;
          [[14, 14], [cw - 14, 14], [14, ch - 14], [cw - 14, ch - 14]].forEach(([qx, qy]) => {
            ctx.fillRect(qx - 4, qy - 4, 8, 8);
          });
        } else if (shapeStyle === "marquee") {
          ctx.lineWidth = isPlain ? 5 : 7;
          strokeRoundedRect(ctx, 8, 8, cw - 16, ch - 16, 28);
          ctx.lineWidth = 2;
          ctx.globalAlpha = 0.55;
          strokeRoundedRect(ctx, 16, 16, cw - 32, ch - 32, 22);
          ctx.globalAlpha = 1;
        } else if (shapeStyle === "bracketed") {
          ctx.lineWidth = 4;
          ctx.strokeRect(10, 10, cw - 20, ch - 20);
          ctx.shadowBlur = 0;
          ctx.fillStyle = isPlain ? "rgba(148, 163, 184, 0.55)" : borderColor;
          [[18, 18], [cw - 18, 18], [18, ch - 18], [cw - 18, ch - 18]].forEach(([rx, ry]) => {
            ctx.beginPath();
            ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
            ctx.fill();
          });
          if (isLit) ctx.shadowBlur = 14;
        } else {
          ctx.lineWidth = isPlain ? 4 : 8;
          ctx.strokeRect(6, 6, cw - 12, ch - 12);
        }

        ctx.fillStyle = textColor;
        drawTextLine(drawLabel, cw / 2, ch / 2 + 2);
        ctx.shadowBlur = 0;
        ctx.shadowColor = "transparent";
      }

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      textureCache.set(cacheKey, tex);
      return tex;
    }

    // Reusable unit geometries
    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const unitCylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
    const unitPlaneGeo = new THREE.PlaneGeometry(1, 1);
    const unitRingGeo = new THREE.RingGeometry(0.92, 1.0, 24);
    const lowPolySphereGeo = new THREE.IcosahedronGeometry(1, 1);
    const lowPolyConeGeo = new THREE.ConeGeometry(1, 1, 7);
    const domeCapGeo = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const unitOctGeo = new THREE.OctahedronGeometry(1, 0);
    // Shared articulated humanoid rig geometries (module-level, never disposed on blueprint clear)
    const humanTorsoGeo = new THREE.CylinderGeometry(0.96, 0.80, 1, 8);
    const humanLimbGeo = new THREE.CylinderGeometry(0.86, 0.78, 1, 8);
    const humanJointGeo = new THREE.IcosahedronGeometry(1, 0);
    const humanNeckGeo = new THREE.CylinderGeometry(0.75, 0.85, 1, 7);
    const humanShoulderSlopeGeo = new THREE.CylinderGeometry(0.42, 0.96, 1, 8);
    const humanShoulderCapGeo = new THREE.SphereGeometry(0.86, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const humanEyeGeo = (() => {
      const g = new THREE.CylinderGeometry(1, 1, 0.22, 8);
      g.rotateZ(Math.PI / 2);
      return g;
    })();
    const humanMaskSlitGeo = (() => {
      const g = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true, -0.72, 1.44);
      g.rotateY(Math.PI / 2);
      return g;
    })();
    function buildFootprintGeo(sideSign) {
      // 2D (x, y) rotates via rotateX(-PI/2) -> 3D (x, y_up, -y)
      // sideSign = -1 (left foot, medial is -y), +1 (right foot, medial is +y)
      const s = new THREE.Shape();
      const sy = (val) => val * sideSign;
      // Start at back of rounded heel
      s.moveTo(-2.45, sy(0));
      // Rounded heel -> outer lateral arch -> rounded forefoot/ball -> toe tip
      s.bezierCurveTo(-2.45, sy(-1.15), -1.75, sy(-1.68), -0.85, sy(-1.68));
      s.bezierCurveTo(0.15, sy(-1.68), 0.75, sy(-1.66), 2.15, sy(-2.08));
      s.bezierCurveTo(3.45, sy(-2.42), 5.25, sy(-1.62), 5.25, sy(0.18));
      // Rounded toe tip -> inner forefoot -> narrower inner midfoot arch -> heel
      s.bezierCurveTo(5.25, sy(1.62), 3.72, sy(2.26), 2.35, sy(2.02));
      s.bezierCurveTo(1.25, sy(1.82), 0.55, sy(1.16), -0.55, sy(1.22));
      s.bezierCurveTo(-1.55, sy(1.28), -2.45, sy(1.02), -2.45, sy(0));
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, {
        depth: 1.95,
        bevelEnabled: true,
        bevelThickness: 0.45,
        bevelSize: 0.24,
        bevelSegments: 1,
        curveSegments: 5
      });
      g.rotateX(-Math.PI / 2);
      g.computeBoundingBox();
      if (g.boundingBox) g.translate(0, -g.boundingBox.min.y, 0);
      return g;
    }
    const humanFootGeoL = buildFootprintGeo(-1);
    const humanFootGeoR = buildFootprintGeo(1);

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
      tex.colorSpace = THREE.SRGBColorSpace;
      textureCache.set(key, tex);
      return tex;
    }
    const radialGlowTex = makeRadialGlowTex();
    const streetGlowPoolMat = new THREE.MeshBasicMaterial({
      map: radialGlowTex,
      color: NIGHT_THEME.streetGlowColor,
      transparent: true,
      opacity: NIGHT_THEME.streetGlowOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const lampGlowPoolMat = new THREE.MeshBasicMaterial({
      map: radialGlowTex,
      color: 0xffb85c,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const bulbHaloMat = new THREE.SpriteMaterial({
      map: radialGlowTex,
      color: 0xffbe64,
      transparent: true,
      opacity: NIGHT_THEME.haloBulbOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    let msUpperLitWinMat = null;
    let skylineRingMats = [];
    let lastSkylineCount = 0;
    let lastSyncedCounts = { cops: 0, cruisers: 0, civs: 0, roamingTotal: 0, roamingVisible: 0, loot: 0 };

    // Cached soft dark ground contact shadow material for trees/props
    function makeContactShadowTex() {
      const key = "contact_shadow_soft";
      if (textureCache.has(key)) return textureCache.get(key);
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
      g.addColorStop(0.0, "rgba(2, 4, 8, 0.52)");
      g.addColorStop(0.55, "rgba(2, 4, 8, 0.24)");
      g.addColorStop(1.0, "rgba(2, 4, 8, 0.0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      textureCache.set(key, tex);
      return tex;
    }
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: makeContactShadowTex(),
      transparent: true,
      opacity: 1,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    // --- Procedural Material Texture Pools (128x128 cached, zero external assets) ---
    function makeLcg(seed) {
      let s = seed >>> 0;
      return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
    }

    // Tier 1 (Low/Dingy) exterior textures
    const wallGrimeTex = makeCanvasTex("ext_t1_dripping", 128, (ctx, s) => {
      const wr = makeLcg(44219);
      ctx.fillStyle = "#d8dde6";
      ctx.fillRect(0, 0, s, s);
      // Subtle horizontal masonry/panel seams
      ctx.fillStyle = "rgba(18, 24, 34, 0.18)";
      for (let y = 0; y < s; y += 32) {
        ctx.fillRect(0, y, s, 1.5);
      }
      // Subtle vertical panel joints
      ctx.fillStyle = "rgba(18, 24, 34, 0.10)";
      for (let x = 0; x < s; x += 32) {
        ctx.fillRect(x, 0, 1, s);
      }
      // Rainwater grime streaks running downward from top of canvas (v=1 -> v=0)
      for (let i = 0; i < 24; i++) {
        const sx = wr() * s;
        const sw = 2 + wr() * 8;
        const sg2 = ctx.createLinearGradient(0, 0, 0, s * (0.4 + wr() * 0.55));
        sg2.addColorStop(0, "rgba(10, 14, 22, 0.28)");
        sg2.addColorStop(1, "rgba(10, 14, 22, 0.0)");
        ctx.fillStyle = sg2;
        ctx.fillRect(sx, 0, sw, s);
      }
      // Lower splashback dampness
      const baseG = ctx.createLinearGradient(0, s * 0.72, 0, s);
      baseG.addColorStop(0, "rgba(8, 12, 18, 0)");
      baseG.addColorStop(1, "rgba(8, 12, 18, 0.24)");
      ctx.fillStyle = baseG;
      ctx.fillRect(0, s * 0.72, s, s * 0.28);
      // Fine surface grain
      ctx.fillStyle = "rgba(0, 0, 0, 0.09)";
      for (let i = 0; i < 380; i++) ctx.fillRect(wr() * s, wr() * s, 2, 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
      for (let i = 0; i < 220; i++) ctx.fillRect(wr() * s, wr() * s, 2, 1.5);
    }, 1, 1);

    const extT1BrickTex = makeCanvasTex("ext_t1_brick", 128, (ctx, s) => {
      const r = makeLcg(11821);
      ctx.fillStyle = "#5c6066"; // dark weathered mortar
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const cols = 4;
      const bh = s / rows;
      const bw = s / cols;
      for (let row = 0; row < rows; row++) {
        const off = (row % 2) * (bw / 2);
        for (let col = -1; col <= cols; col++) {
          const v = 165 + Math.floor((r() - 0.5) * 62);
          ctx.fillStyle = `rgb(${v},${v - 6},${v - 10})`;
          ctx.fillRect(col * bw + off + 1.5, row * bh + 1.5, bw - 3, bh - 3);
          if (r() < 0.32) {
            ctx.fillStyle = "rgba(10, 12, 16, 0.28)";
            ctx.fillRect(col * bw + off + 1.5, row * bh + 1.5, bw - 3, bh * 0.55);
          }
        }
      }
      // Soot streaks & chipped grain
      for (let i = 0; i < 14; i++) {
        const sx = r() * s;
        const sg2 = ctx.createLinearGradient(0, 0, 0, s * (0.35 + r() * 0.55));
        sg2.addColorStop(0, "rgba(8, 10, 14, 0.32)");
        sg2.addColorStop(1, "rgba(8, 10, 14, 0)");
        ctx.fillStyle = sg2;
        ctx.fillRect(sx, 0, 4 + r() * 10, s);
      }
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      for (let i = 0; i < 300; i++) ctx.fillRect(r() * s, r() * s, 2, 2);
    }, 1, 1);

    const extT1CorrugatedTex = makeCanvasTex("ext_t1_corrugated", 128, (ctx, s) => {
      const r = makeLcg(22913);
      ctx.fillStyle = "#b8bec8";
      ctx.fillRect(0, 0, s, s);
      // Vertical corrugated ribs
      for (let x = 0; x < s; x += 8) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
        ctx.fillRect(x, 0, 2.5, s);
        ctx.fillStyle = "rgba(10, 14, 20, 0.28)";
        ctx.fillRect(x + 4, 0, 3, s);
      }
      // Horizontal overlapping panel seam + rivets
      ctx.fillStyle = "rgba(10, 12, 16, 0.42)";
      ctx.fillRect(0, s * 0.5, s, 2.5);
      ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
      ctx.fillRect(0, s * 0.5 + 2.5, s, 1.5);
      ctx.fillStyle = "rgba(20, 24, 30, 0.55)";
      for (let x = 4; x < s; x += 16) {
        ctx.fillRect(x, s * 0.5 - 3, 2, 2);
        ctx.fillRect(x, 4, 2, 2);
      }
      // Grime/rust-dark streaks
      for (let i = 0; i < 16; i++) {
        const sx = r() * s;
        const sg2 = ctx.createLinearGradient(0, s * 0.45 * (i % 2), 0, s);
        sg2.addColorStop(0, "rgba(28, 18, 12, 0.30)");
        sg2.addColorStop(1, "rgba(28, 18, 12, 0.0)");
        ctx.fillStyle = sg2;
        ctx.fillRect(sx, 0, 3 + r() * 8, s);
      }
      ctx.fillStyle = "rgba(0,0,0,0.08)";
      for (let i = 0; i < 240; i++) ctx.fillRect(r() * s, r() * s, 2, 2);
    }, 1, 1);

    // Tier 2 (Mid/Urban) exterior textures
    const extT2StuccoTex = makeCanvasTex("ext_t2_stucco", 128, (ctx, s) => {
      const r = makeLcg(33409);
      ctx.fillStyle = "#d4d8de";
      ctx.fillRect(0, 0, s, s);
      // Mottled trowel blotches
      for (let i = 0; i < 32; i++) {
        const px = r() * s, py = r() * s, pr = 12 + r() * 24;
        const g = ctx.createRadialGradient(px, py, 2, px, py, pr);
        const shade = r() > 0.5 ? "rgba(255,255,255,0.08)" : "rgba(18,22,28,0.12)";
        g.addColorStop(0, shade);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle stucco expansion score line
      ctx.fillStyle = "rgba(16, 20, 26, 0.14)";
      ctx.fillRect(0, s * 0.5, s, 1.5);
      // Light weathering streaks near top
      for (let i = 0; i < 10; i++) {
        const sx = r() * s;
        const sg2 = ctx.createLinearGradient(0, 0, 0, s * 0.45);
        sg2.addColorStop(0, "rgba(16, 20, 28, 0.16)");
        sg2.addColorStop(1, "rgba(16, 20, 28, 0)");
        ctx.fillStyle = sg2;
        ctx.fillRect(sx, 0, 4 + r() * 7, s * 0.45);
      }
      ctx.fillStyle = "rgba(0,0,0,0.065)";
      for (let i = 0; i < 500; i++) ctx.fillRect(r() * s, r() * s, 2, 1.5);
    }, 1, 1);

    const extT2MasonryTex = makeCanvasTex("ext_t2_masonry", 128, (ctx, s) => {
      const r = makeLcg(51787);
      ctx.fillStyle = "#88909c";
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const cols = 4;
      const bh = s / rows;
      const bw = s / cols;
      for (let row = 0; row < rows; row++) {
        const off = (row % 2) * (bw / 2);
        for (let col = -1; col <= cols; col++) {
          const v = 198 + Math.floor((r() - 0.5) * 32);
          ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
          ctx.fillRect(col * bw + off + 1, row * bh + 1, bw - 2, bh - 2);
        }
      }
      for (let i = 0; i < 8; i++) {
        const sx = r() * s;
        const sg2 = ctx.createLinearGradient(0, 0, 0, s * 0.6);
        sg2.addColorStop(0, "rgba(12, 16, 22, 0.14)");
        sg2.addColorStop(1, "rgba(12, 16, 22, 0)");
        ctx.fillStyle = sg2;
        ctx.fillRect(sx, 0, 5 + r() * 9, s * 0.6);
      }
      ctx.fillStyle = "rgba(0,0,0,0.05)";
      for (let i = 0; i < 240; i++) ctx.fillRect(r() * s, r() * s, 2, 2);
    }, 1, 1);

    const extT2PanelsTex = makeCanvasTex("ext_t2_panels", 128, (ctx, s) => {
      const r = makeLcg(60317);
      ctx.fillStyle = "#d6dbe3";
      ctx.fillRect(0, 0, s, s);
      // Slight tonal variation per architectural panel
      const pw = s / 2, ph = s / 2;
      for (let py = 0; py < 2; py++) {
        for (let px = 0; px < 2; px++) {
          const v = 205 + Math.floor((r() - 0.5) * 20);
          ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
          ctx.fillRect(px * pw + 1.5, py * ph + 1.5, pw - 3, ph - 3);
          // Tie-rod dimples
          ctx.fillStyle = "rgba(22, 28, 36, 0.28)";
          ctx.fillRect(px * pw + 8, py * ph + 8, 2.5, 2.5);
          ctx.fillRect(px * pw + pw - 11, py * ph + 8, 2.5, 2.5);
          ctx.fillRect(px * pw + 8, py * ph + ph - 11, 2.5, 2.5);
          ctx.fillRect(px * pw + pw - 11, py * ph + ph - 11, 2.5, 2.5);
        }
      }
      // Crisp panel reveals
      ctx.strokeStyle = "rgba(18, 24, 34, 0.34)";
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, s, s);
      ctx.beginPath();
      ctx.moveTo(pw, 0); ctx.lineTo(pw, s);
      ctx.moveTo(0, ph); ctx.lineTo(s, ph);
      ctx.stroke();
      ctx.fillStyle = "rgba(0,0,0,0.05)";
      for (let i = 0; i < 220; i++) ctx.fillRect(r() * s, r() * s, 2, 2);
    }, 1, 1);

    // Tier 3 (High/Clean) exterior textures
    const extT3StoneTex = makeCanvasTex("ext_t3_stone", 128, (ctx, s) => {
      const r = makeLcg(73019);
      ctx.fillStyle = "#b4bcc9";
      ctx.fillRect(0, 0, s, s);
      // Large ashlar stone slabs with thin crisp joints
      const rows = 4;
      const rh = s / rows;
      for (let row = 0; row < rows; row++) {
        const split = (row % 2 === 0) ? s * 0.55 : s * 0.35;
        const boxes = [[0, split], [split, s - split]];
        for (const [bx, bw] of boxes) {
          const v = 212 + Math.floor((r() - 0.5) * 18);
          ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
          ctx.fillRect(bx + 1, row * rh + 1, bw - 2, rh - 2);
          // Subtle highlight top bevel
          ctx.fillStyle = "rgba(255,255,255,0.09)";
          ctx.fillRect(bx + 1, row * rh + 1, bw - 2, 2);
          // Delicate stone vein
          ctx.strokeStyle = "rgba(30, 38, 52, 0.08)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(bx + 4, row * rh + r() * rh);
          ctx.lineTo(bx + bw - 4, row * rh + r() * rh);
          ctx.stroke();
        }
      }
    }, 1, 1);

    const extT3ModernTex = makeCanvasTex("ext_t3_modern", 128, (ctx, s) => {
      const r = makeLcg(84523);
      ctx.fillStyle = "#dce1ea";
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(0, 0, s, s * 0.48);
      ctx.fillStyle = "rgba(20, 26, 36, 0.22)";
      ctx.fillRect(0, s * 0.5 - 1, s, 2);
      ctx.fillRect(s * 0.5 - 1, 0, 2, s);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(0, s * 0.5 + 1, s, 1);
      ctx.fillRect(s * 0.5 + 1, 0, 1, s);
      ctx.fillStyle = "rgba(0,0,0,0.025)";
      for (let i = 0; i < 160; i++) ctx.fillRect(r() * s, r() * s, 2, 2);
    }, 1, 1);

    const extT3PolishedBrickTex = makeCanvasTex("ext_t3_polished_brick", 128, (ctx, s) => {
      const r = makeLcg(91009);
      ctx.fillStyle = "#8d96a6";
      ctx.fillRect(0, 0, s, s);
      const rows = 10;
      const cols = 4;
      const bh = s / rows;
      const bw = s / cols;
      for (let row = 0; row < rows; row++) {
        const off = (row % 2) * (bw / 2);
        for (let col = -1; col <= cols; col++) {
          const v = 210 + Math.floor((r() - 0.5) * 16);
          ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
          ctx.fillRect(col * bw + off + 0.8, row * bh + 0.8, bw - 1.6, bh - 1.6);
        }
      }
      ctx.fillStyle = "rgba(255,255,255,0.035)";
      ctx.fillRect(0, 0, s, s);
    }, 1, 1);

    const EXT_WALL_POOLS = {
      1: [
        { key: "t1_drip", tex: wallGrimeTex },
        { key: "t1_brick", tex: extT1BrickTex },
        { key: "t1_corr", tex: extT1CorrugatedTex }
      ],
      2: [
        { key: "t2_stucco", tex: extT2StuccoTex },
        { key: "t2_masonry", tex: extT2MasonryTex },
        { key: "t2_panels", tex: extT2PanelsTex }
      ],
      3: [
        { key: "t3_stone", tex: extT3StoneTex },
        { key: "t3_modern", tex: extT3ModernTex },
        { key: "t3_pbrick", tex: extT3PolishedBrickTex }
      ]
    };

    // Decoupled Interior Wall Texture Pool (never reuses dripping exterior concrete)
    const intDrywallTex = makeCanvasTex("int_drywall", 128, (ctx, s) => {
      const r = makeLcg(15511);
      ctx.fillStyle = "#e0e3e8";
      ctx.fillRect(0, 0, s, s);
      // Soft roller stipple
      for (let i = 0; i < 360; i++) {
        ctx.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(18,22,28,0.045)";
        ctx.fillRect(r() * s, r() * s, 3, 3);
      }
      // Faint seam & slight lower scuffing
      ctx.fillStyle = "rgba(0,0,0,0.04)";
      ctx.fillRect(s * 0.5, 0, 1, s);
      const sg2 = ctx.createLinearGradient(0, s * 0.78, 0, s);
      sg2.addColorStop(0, "rgba(12,14,18,0)");
      sg2.addColorStop(1, "rgba(12,14,18,0.12)");
      ctx.fillStyle = sg2;
      ctx.fillRect(0, s * 0.78, s, s * 0.22);
    }, 1, 1);

    const intWainscotTex = makeCanvasTex("int_wainscot", 128, (ctx, s) => {
      const r = makeLcg(25523);
      // With tileV=120: upper drywall (y_px=0..86 -> world y=39..120, no wrap on 92 or 112 tall walls)
      ctx.fillStyle = "#e4e7ec";
      ctx.fillRect(0, 0, s, 88);
      for (let i = 0; i < 200; i++) {
        ctx.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.04)" : "rgba(18,22,28,0.035)";
        ctx.fillRect(r() * s, r() * 86, 3, 3);
      }
      // Chair-rail molding band at waist height (world y ~ 35..39)
      ctx.fillStyle = "#8a919e";
      ctx.fillRect(0, 86, s, 5);
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fillRect(0, 86, s, 1.5);
      ctx.fillStyle = "rgba(0,0,0,0.26)";
      ctx.fillRect(0, 91, s, 2);
      // Lower paneled wainscoting (canvas y=91..128 -> world y=0..35)
      ctx.fillStyle = "#a8b0bc";
      ctx.fillRect(0, 91, s, s - 91);
      for (let x = 0; x < s; x += 16) {
        ctx.fillStyle = "rgba(0,0,0,0.16)";
        ctx.fillRect(x, 91, 1.5, s - 91);
        ctx.fillStyle = "rgba(255,255,255,0.09)";
        ctx.fillRect(x + 2, 91, 1.5, s - 91);
      }
    }, 1, 1);

    const intWoodPanelTex = makeCanvasTex("int_woodpanel", 128, (ctx, s) => {
      const r = makeLcg(35531);
      ctx.fillStyle = "#c8c2ba";
      ctx.fillRect(0, 0, s, s);
      const slats = 8;
      const sw = s / slats;
      for (let i = 0; i < slats; i++) {
        const v = 185 + Math.floor((r() - 0.5) * 32);
        ctx.fillStyle = `rgb(${v},${v - 4},${v - 9})`;
        ctx.fillRect(i * sw + 1, 0, sw - 2, s);
        ctx.fillStyle = "rgba(18,12,8,0.28)";
        ctx.fillRect(i * sw, 0, 1.2, s);
        // Subtle vertical wood grain streaks
        ctx.fillStyle = "rgba(24,18,12,0.08)";
        for (let g = 0; g < 4; g++) {
          ctx.fillRect(i * sw + 2 + r() * (sw - 4), 0, 1, s);
        }
      }
      // Upper trim band
      ctx.fillStyle = "rgba(18,12,8,0.22)";
      ctx.fillRect(0, 0, s, 4);
    }, 1, 1);

    const intCinderblockTex = makeCanvasTex("int_cinderblock", 128, (ctx, s) => {
      const r = makeLcg(45541);
      ctx.fillStyle = "#98a0ac";
      ctx.fillRect(0, 0, s, s);
      const rows = 6;
      const cols = 3;
      const bh = s / rows;
      const bw = s / cols;
      for (let row = 0; row < rows; row++) {
        const off = (row % 2) * (bw / 2);
        for (let col = -1; col <= cols; col++) {
          const v = 204 + Math.floor((r() - 0.5) * 18);
          ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
          ctx.fillRect(col * bw + off + 1.5, row * bh + 1.5, bw - 3, bh - 3);
        }
      }
      ctx.fillStyle = "rgba(0,0,0,0.045)";
      for (let i = 0; i < 200; i++) ctx.fillRect(r() * s, r() * s, 2, 2);
    }, 1, 1);

    const INT_WALL_TEXTURES = {
      drywall: intDrywallTex,
      wainscot: intWainscotTex,
      woodpanel: intWoodPanelTex,
      cinderblock: intCinderblockTex
    };

    // Interior Floor Texture Pool (world-space tiled)
    const floorLinoleumTex = makeCanvasTex("floor_linoleum", 128, (ctx, s) => {
      const r = makeLcg(19001);
      const cell = s / 4;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#454c58" : "#3a404b";
          ctx.fillRect(x * cell, y * cell, cell, cell);
          ctx.strokeStyle = "rgba(12,16,22,0.45)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1);
        }
      }
      // Subtle floor speckle & light scuffing
      for (let i = 0; i < 260; i++) {
        ctx.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.12)";
        ctx.fillRect(r() * s, r() * s, 2, 2);
      }
    }, 1, 1);

    const floorWoodTex = makeCanvasTex("floor_wood", 128, (ctx, s) => {
      const r = makeLcg(29009);
      ctx.fillStyle = "#2b221a";
      ctx.fillRect(0, 0, s, s);
      const rows = 6;
      const rh = s / rows;
      for (let row = 0; row < rows; row++) {
        const off = (row % 3) * 42;
        for (let px = -128; px < s + 64; px += 86) {
          const v = Math.floor((r() - 0.5) * 18);
          ctx.fillStyle = `rgb(${76 + v},${58 + v},${42 + v})`;
          ctx.fillRect(px + off + 1, row * rh + 1, 84, rh - 2);
          ctx.fillStyle = "rgba(20,12,8,0.14)";
          ctx.fillRect(px + off + 1, row * rh + rh * 0.45, 84, 1);
        }
      }
    }, 1, 1);

    const floorTechTex = makeCanvasTex("floor_tech", 128, (ctx, s) => {
      const r = makeLcg(39019);
      ctx.fillStyle = "#273748";
      ctx.fillRect(0, 0, s, s);
      const cell = s / 2;
      for (let y = 0; y < 2; y++) {
        for (let x = 0; x < 2; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#2c3f54" : "#263648";
          ctx.fillRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);
          ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);
        }
      }
      ctx.fillStyle = "rgba(255,255,255,0.035)";
      for (let i = 0; i < 160; i++) ctx.fillRect(r() * s, r() * s, 2, 2);
    }, 1, 1);

    const floorMarbleTex = makeCanvasTex("floor_marble", 128, (ctx, s) => {
      const r = makeLcg(49031);
      const cell = s / 2;
      for (let y = 0; y < 2; y++) {
        for (let x = 0; x < 2; x++) {
          const base = (x + y) % 2 === 0 ? "#424654" : "#373a47";
          ctx.fillStyle = base;
          ctx.fillRect(x * cell, y * cell, cell, cell);
          // Delicate diagonal marble veining
          ctx.strokeStyle = "rgba(226, 232, 240, 0.09)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x * cell + 4, y * cell + r() * cell);
          ctx.bezierCurveTo(x * cell + cell * 0.3, y * cell + r() * cell, x * cell + cell * 0.7, y * cell + r() * cell, x * cell + cell - 4, y * cell + r() * cell);
          ctx.stroke();
          ctx.strokeStyle = "rgba(15, 18, 26, 0.55)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1);
        }
      }
    }, 1, 1);

    const floorDinerTex = makeCanvasTex("floor_diner", 128, (ctx, s) => {
      const r = makeLcg(59051);
      const cell = s / 4;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#8a7f70" : "#382a2a";
          ctx.fillRect(x * cell, y * cell, cell, cell);
          ctx.strokeStyle = "rgba(18, 12, 12, 0.42)";
          ctx.lineWidth = 1.2;
          ctx.strokeRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1);
        }
      }
      for (let i = 0; i < 200; i++) {
        ctx.fillStyle = r() > 0.5 ? "rgba(255,245,230,0.05)" : "rgba(0,0,0,0.10)";
        ctx.fillRect(r() * s, r() * s, 2, 2);
      }
    }, 1, 1);

    const floorGasTex = makeCanvasTex("floor_gas_station", 128, (ctx, s) => {
      const r = makeLcg(69061);
      const cell = s / 4;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#6a727e" : "#5d6572";
          ctx.fillRect(x * cell, y * cell, cell, cell);
          ctx.strokeStyle = "rgba(20, 24, 32, 0.35)";
          ctx.lineWidth = 1.2;
          ctx.strokeRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1);
        }
      }
      for (let i = 0; i < 320; i++) {
        ctx.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.065)" : "rgba(0,0,0,0.10)";
        ctx.fillRect(r() * s, r() * s, 2, 2);
      }
    }, 1, 1);

    const floorLiquorTex = makeCanvasTex("floor_liquor", 128, (ctx, s) => {
      const r = makeLcg(79071);
      ctx.fillStyle = "#261d1c";
      ctx.fillRect(0, 0, s, s);
      const rows = 4;
      const rh = s / rows;
      for (let row = 0; row < rows; row++) {
        const y = row * rh;
        const v = 52 + Math.floor((r() - 0.5) * 18);
        ctx.fillStyle = `rgb(${v + 8},${v},${v - 4})`;
        ctx.fillRect(0, y + 1, s, rh - 2);
        ctx.strokeStyle = "rgba(10, 8, 8, 0.5)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(0, y + 0.5, s, rh - 1);
        const joint = Math.floor(r() * s);
        ctx.fillStyle = "rgba(10, 8, 8, 0.45)";
        ctx.fillRect(joint, y, 1.5, rh);
        for (let g = 0; g < 6; g++) {
          ctx.fillStyle = r() > 0.5 ? "rgba(255,220,180,0.035)" : "rgba(0,0,0,0.11)";
          ctx.fillRect(0, y + 2 + r() * (rh - 4), s, 1);
        }
      }
    }, 1, 1);

    // Residential exterior siding textures (clapboard, cedar shake, painted brick)
    const extResClapboardTex = makeCanvasTex("ext_res_clapboard", 128, (ctx, s) => {
      const r = makeLcg(81101);
      ctx.fillStyle = "#e2e6ec";
      ctx.fillRect(0, 0, s, s);
      const courses = 8;
      const ch = s / courses;
      for (let i = 0; i < courses; i++) {
        const y0 = i * ch;
        const shade = Math.floor((r() - 0.5) * 14);
        const v = 224 + shade;
        ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
        ctx.fillRect(0, y0, s, ch);
        const g = ctx.createLinearGradient(0, y0, 0, y0 + ch);
        g.addColorStop(0, "rgba(255,255,255,0.10)");
        g.addColorStop(0.75, "rgba(0,0,0,0.03)");
        g.addColorStop(1, "rgba(18,22,28,0.28)");
        ctx.fillStyle = g;
        ctx.fillRect(0, y0, s, ch);
      }
    }, 1, 1);

    const extResShingleTex = makeCanvasTex("ext_res_shingle", 128, (ctx, s) => {
      const r = makeLcg(81107);
      ctx.fillStyle = "#d8dcd6";
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const rh = s / rows;
      for (let row = 0; row < rows; row++) {
        const y0 = row * rh;
        const off = (row % 2) * 12;
        for (let x = -16; x < s + 16; x += 16) {
          const v = 210 + Math.floor((r() - 0.5) * 28);
          ctx.fillStyle = `rgb(${v},${v + 2},${v - 2})`;
          ctx.fillRect(x + off, y0, 15, rh - 1);
          ctx.fillStyle = "rgba(16,18,16,0.26)";
          ctx.fillRect(x + off, y0 + rh - 2, 16, 2);
          ctx.fillRect(x + off + 15, y0, 1, rh);
        }
      }
    }, 1, 1);

    const extResPaintedBrickTex = makeCanvasTex("ext_res_painted_brick", 128, (ctx, s) => {
      const r = makeLcg(81119);
      ctx.fillStyle = "#cbd0d6";
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const cols = 4;
      const rh = s / rows;
      const cw = s / cols;
      for (let row = 0; row < rows; row++) {
        const y0 = row * rh;
        const off = (row % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x0 = c * cw + off;
          const v = 214 + Math.floor((r() - 0.5) * 24);
          ctx.fillStyle = `rgb(${v + 4},${v - 2},${v - 4})`;
          ctx.fillRect(x0 + 1.5, y0 + 1.5, cw - 3, rh - 3);
        }
      }
    }, 1, 1);

    const floorResHardwoodTex = makeCanvasTex("floor_res_hardwood", 128, (ctx, s) => {
      const r = makeLcg(82201);
      ctx.fillStyle = "#6e4e34";
      ctx.fillRect(0, 0, s, s);
      const planks = 6;
      const ph = s / planks;
      for (let i = 0; i < planks; i++) {
        const y = i * ph;
        const rv = 132 + Math.floor((r() - 0.5) * 26);
        const gv = 94 + Math.floor((r() - 0.5) * 20);
        const bv = 62 + Math.floor((r() - 0.5) * 14);
        ctx.fillStyle = `rgb(${rv},${gv},${bv})`;
        ctx.fillRect(0, y + 0.8, s, ph - 1.6);
        ctx.fillStyle = "rgba(28,16,8,0.42)";
        ctx.fillRect(0, y, s, 1);
        const jx = Math.floor(r() * s);
        ctx.fillRect(jx, y, 1.2, ph);
        for (let g = 0; g < 4; g++) {
          ctx.fillStyle = r() > 0.5 ? "rgba(255,220,175,0.06)" : "rgba(30,18,8,0.12)";
          ctx.fillRect(0, y + 2 + r() * (ph - 4), s, 1);
        }
      }
    }, 1, 1);

    const floorResTileTex = makeCanvasTex("floor_res_tile", 128, (ctx, s) => {
      const r = makeLcg(82217);
      ctx.fillStyle = "#b7afa0";
      ctx.fillRect(0, 0, s, s);
      const cell = s / 4;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          const sh = Math.floor((r() - 0.5) * 10);
          ctx.fillStyle = (x + y) % 2 === 0 ? `rgb(${212 + sh},${204 + sh},${188 + sh})` : `rgb(${198 + sh},${190 + sh},${176 + sh})`;
          ctx.fillRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);
          ctx.strokeStyle = "rgba(92,84,74,0.38)";
          ctx.lineWidth = 1.2;
          ctx.strokeRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1);
        }
      }
    }, 1, 1);

    const floorResCarpetTex = makeCanvasTex("floor_res_carpet", 128, (ctx, s) => {
      const r = makeLcg(82231);
      ctx.fillStyle = "#8c7a69";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 620; i++) {
        ctx.fillStyle = r() > 0.5 ? "rgba(235,220,202,0.09)" : "rgba(52,42,34,0.12)";
        ctx.fillRect(r() * s, r() * s, 2, 2);
      }
      ctx.strokeStyle = "rgba(255,245,232,0.04)";
      ctx.lineWidth = 1;
      for (let y = 0; y < s; y += 8) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke();
      }
    }, 1, 1);

    const floorConcreteTex = makeCanvasTex("floor_concrete", 128, (ctx, s) => {
      const r = makeLcg(59041);
      ctx.fillStyle = "#353c48";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(10, 14, 20, 0.38)";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, s - 2, s - 2);
      for (let i = 0; i < 8; i++) {
        const px = r() * s, py = r() * s, pr = 12 + r() * 20;
        const g = ctx.createRadialGradient(px, py, 2, px, py, pr);
        g.addColorStop(0, "rgba(10,12,18,0.22)");
        g.addColorStop(1, "rgba(10,12,18,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(255,255,255,0.04)";
      for (let i = 0; i < 240; i++) ctx.fillRect(r() * s, r() * s, 2, 2);
      ctx.fillStyle = "rgba(0,0,0,0.14)";
      for (let i = 0; i < 220; i++) ctx.fillRect(r() * s, r() * s, 2, 2);
    }, 1, 1);

    const floorVaultTex = makeCanvasTex("floor_vault", 128, (ctx, s) => {
      ctx.fillStyle = "#2b323e";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#525e70";
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, s - 4, s - 4);
      ctx.strokeStyle = "rgba(245, 185, 66, 0.24)";
      ctx.lineWidth = 2;
      ctx.strokeRect(12, 12, s - 24, s - 24);
      ctx.fillStyle = "rgba(245, 185, 66, 0.08)";
      ctx.fillRect(14, 14, s - 28, s - 28);
    }, 1, 1);

    // Foliage, Bark, Grass, Wood, Stone, Water & Doorway Mat Textures
    // Fine-grained overlapping angled leaf strokes (replaces circular blotches)
    const foliageTex = makeCanvasTex("foliage_cluster", 128, (ctx, s) => {
      const r = makeLcg(77101);
      ctx.fillStyle = "#5c665f";
      ctx.fillRect(0, 0, s, s);
      const tones = ["#2f3831", "#48544b", "#7a877d", "#a6b3a8"];
      for (let i = 0; i < 1050; i++) {
        const px = r() * s;
        const py = r() * s;
        const ang = r() * Math.PI;
        const lw = 4.5 + r() * 5.0;
        const lh = 1.8 + r() * 2.4;
        ctx.fillStyle = tones[Math.floor(r() * tones.length)];
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.ellipse(0, 0, lw * 0.5, lh * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Subtle dark twig micro-shadows
      ctx.fillStyle = "rgba(12, 16, 12, 0.25)";
      for (let i = 0; i < 240; i++) ctx.fillRect(r() * s, r() * s, 2, 1.5);
    }, 1, 1);

    // Park grass texture (muted dark-green/olive blade noise + patchy soil/moss)
    const parkGrassTex = makeCanvasTex("park_grass", 128, (ctx, s) => {
      const r = makeLcg(66413);
      ctx.fillStyle = "#1c3522";
      ctx.fillRect(0, 0, s, s);
      // Muted olive & damp-soil patches
      for (let i = 0; i < 18; i++) {
        const px = r() * s, py = r() * s, pr = 12 + r() * 22;
        const g = ctx.createRadialGradient(px, py, 2, px, py, pr);
        const pick = r();
        g.addColorStop(0, pick < 0.35 ? "rgba(44, 54, 30, 0.40)" : pick < 0.7 ? "rgba(18, 30, 18, 0.45)" : "rgba(48, 42, 28, 0.30)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      // Fine grass blade strokes
      const blades = ["#162c1b", "#24442a", "#2e5230", "#3a4d2c"];
      for (let i = 0; i < 720; i++) {
        const bx = r() * s;
        const by = r() * s;
        const bh = 3 + r() * 5;
        const lean = (r() - 0.5) * 3;
        ctx.strokeStyle = blades[Math.floor(r() * blades.length)];
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + lean, by - bh);
        ctx.stroke();
      }
    }, 1, 1);

    // Weathered dark timber plank texture (benches, tables, shelves)
    const woodPlankTex = makeCanvasTex("wood_plank", 128, (ctx, s) => {
      const r = makeLcg(55319);
      ctx.fillStyle = "#5c4330";
      ctx.fillRect(0, 0, s, s);
      const planks = 4;
      const ph = s / planks;
      for (let p = 0; p < planks; p++) {
        const v = Math.floor((r() - 0.5) * 18);
        ctx.fillStyle = `rgb(${102 + v},${74 + v},${50 + v})`;
        ctx.fillRect(0, p * ph + 1, s, ph - 2);
        ctx.fillStyle = "rgba(22, 14, 8, 0.42)";
        ctx.fillRect(0, p * ph, s, 1.5);
        for (let g = 0; g < 6; g++) {
          ctx.fillStyle = r() > 0.5 ? "rgba(28,16,8,0.14)" : "rgba(255,230,200,0.06)";
          ctx.fillRect(0, p * ph + 3 + r() * (ph - 6), s, 1.2);
        }
      }
    }, 1, 1);

    // Weathered masonry stone texture (fountain & stone pedestals)
    const stoneTex = makeCanvasTex("weathered_stone", 128, (ctx, s) => {
      const r = makeLcg(44893);
      ctx.fillStyle = "#8a94a2";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 20; i++) {
        const px = r() * s, py = r() * s, pr = 8 + r() * 18;
        const g = ctx.createRadialGradient(px, py, 2, px, py, pr);
        g.addColorStop(0, r() > 0.5 ? "rgba(255,255,255,0.10)" : "rgba(18,24,32,0.18)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(0,0,0,0.11)";
      for (let i = 0; i < 380; i++) ctx.fillRect(r() * s, r() * s, 2, 2);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      for (let i = 0; i < 220; i++) ctx.fillRect(r() * s, r() * s, 2, 1.5);
    }, 1, 1);

    // Translucent concentric fountain water ripple texture
    const fountainWaterTex = makeCanvasTex("fountain_water", 128, (ctx, s) => {
      const cx = s / 2, cy = s / 2;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, s / 2);
      g.addColorStop(0.0, "#67e8f9");
      g.addColorStop(0.35, "#0ea5e9");
      g.addColorStop(0.85, "#0c4a6e");
      g.addColorStop(1.0, "#082f49");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(224, 242, 254, 0.34)";
      ctx.lineWidth = 2;
      [16, 30, 44, 56].forEach((rr) => {
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.stroke();
      });
    }, 1, 1);

    // Woven ribbed exterior doormat texture
    const doorMatTex = makeCanvasTex("door_mat", 128, (ctx, s) => {
      ctx.fillStyle = "#141820";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#3b4252";
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, s - 8, s - 8);
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 10, s - 20, s - 20);
      for (let y = 16; y < s - 16; y += 6) {
        ctx.fillStyle = y % 12 === 0 ? "#242934" : "#1b2029";
        ctx.fillRect(14, y, s - 28, 3.5);
      }
      ctx.fillStyle = "rgba(255,255,255,0.035)";
      for (let x = 16; x < s - 16; x += 8) ctx.fillRect(x, 14, 2, s - 28);
    }, 1, 1);
    doorMatTex.wrapS = THREE.ClampToEdgeWrapping;
    doorMatTex.wrapT = THREE.ClampToEdgeWrapping;

    // Brushed steel/bronze interior doorway threshold strip texture
    const thresholdTex = makeCanvasTex("door_threshold", 128, (ctx, s) => {
      ctx.fillStyle = "#2b323f";
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = "#4b5563";
      ctx.fillRect(0, 6, s, 8);
      ctx.fillRect(0, s - 14, s, 8);
      ctx.fillStyle = "#181d26";
      ctx.fillRect(0, 0, s, 4);
      ctx.fillRect(0, s - 4, s, 4);
      for (let y = 24; y < s - 24; y += 14) {
        ctx.fillStyle = "rgba(255,255,255,0.07)";
        ctx.fillRect(0, y, s, 2);
      }
    }, 1, 1);
    thresholdTex.wrapS = THREE.ClampToEdgeWrapping;
    thresholdTex.wrapT = THREE.ClampToEdgeWrapping;

    // Cash register & ATM detail textures
    const regKeypadTex = makeCanvasTex("reg_keypad", 64, (ctx, s) => {
      ctx.fillStyle = "#1e2532";
      ctx.fillRect(0, 0, s, s);
      // Key grid
      for (let ry = 0; ry < 4; ry++) {
        for (let rx = 0; rx < 4; rx++) {
          let col = "#94a3b8";
          if (rx === 3 && ry === 3) col = "#22c55e";
          else if (rx === 3 && ry === 0) col = "#ef4444";
          else if (rx === 3) col = "#f59e0b";
          ctx.fillStyle = col;
          ctx.fillRect(6 + rx * 13, 14 + ry * 11, 10, 8);
        }
      }
      ctx.fillStyle = "#0b0f17";
      ctx.fillRect(6, 4, 52, 6);
    }, 1, 1);
    regKeypadTex.wrapS = THREE.ClampToEdgeWrapping;
    regKeypadTex.wrapT = THREE.ClampToEdgeWrapping;

    const regScreenTex = makeCanvasTex("reg_screen", 64, (ctx, s) => {
      ctx.fillStyle = "#052e16";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, s - 4, s - 4);
      ctx.fillStyle = "#4ade80";
      ctx.font = "900 22px monospace";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText("$0.00", s - 6, s / 2 + 1);
    }, 1, 1);
    regScreenTex.wrapS = THREE.ClampToEdgeWrapping;
    regScreenTex.wrapT = THREE.ClampToEdgeWrapping;

    const atmHeaderTex = makeCanvasTex("atm_header", 128, (ctx, s) => {
      ctx.fillStyle = "#0b192c";
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = "#10b981";
      ctx.fillRect(0, s - 12, s, 12);
      ctx.fillStyle = "#ecfdf5";
      ctx.font = "900 42px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("ATM · CASH", s / 2, s / 2 - 4);
    }, 1, 1);
    atmHeaderTex.wrapS = THREE.ClampToEdgeWrapping;
    atmHeaderTex.wrapT = THREE.ClampToEdgeWrapping;

    const atmScreenTex = makeCanvasTex("atm_screen", 128, (ctx, s) => {
      ctx.fillStyle = "#042f2e";
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = "#0d9488";
      ctx.fillRect(0, 0, s, 22);
      ctx.fillStyle = "#ccfbf1";
      ctx.font = "900 13px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("EXPRESS CASH", s / 2, 15);
      // On-screen menu bars
      [34, 54, 74, 94].forEach((my, i) => {
        ctx.fillStyle = i === 0 ? "#34d399" : "#14b8a6";
        ctx.fillRect(10, my, 46, 12);
        ctx.fillRect(72, my, 46, 12);
      });
    }, 1, 1);
    atmScreenTex.wrapS = THREE.ClampToEdgeWrapping;
    atmScreenTex.wrapT = THREE.ClampToEdgeWrapping;

    const atmKeypadTex = makeCanvasTex("atm_keypad", 64, (ctx, s) => {
      ctx.fillStyle = "#334155";
      ctx.fillRect(0, 0, s, s);
      for (let ry = 0; ry < 4; ry++) {
        for (let rx = 0; rx < 3; rx++) {
          ctx.fillStyle = "#cbd5e1";
          ctx.fillRect(6 + rx * 12, 8 + ry * 12, 9, 9);
        }
      }
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(46, 8, 12, 10);
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(46, 22, 12, 10);
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(46, 36, 12, 16);
    }, 1, 1);
    atmKeypadTex.wrapS = THREE.ClampToEdgeWrapping;
    atmKeypadTex.wrapT = THREE.ClampToEdgeWrapping;

    // Dark night pond water texture (deep slate-blue/indigo-teal with subtle shimmer ripples)
    const pondWaterTex = makeCanvasTex("pond_water_dark", 128, (ctx, s) => {
      const r = makeLcg(314159);
      ctx.fillStyle = "#0b1e2e";
      ctx.fillRect(0, 0, s, s);
      // Deep current bands
      for (let i = 0; i < 10; i++) {
        const py = r() * s;
        const g = ctx.createLinearGradient(0, py - 10, 0, py + 10);
        g.addColorStop(0, "rgba(14, 48, 72, 0)");
        g.addColorStop(0.5, "rgba(18, 62, 88, 0.38)");
        g.addColorStop(1, "rgba(14, 48, 72, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, py - 10, s, 20);
      }
      // Subtle night shimmer wavelets
      ctx.strokeStyle = "rgba(148, 210, 240, 0.16)";
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 42; i++) {
        const wx = r() * s;
        const wy = r() * s;
        const wl = 6 + r() * 14;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx + wl * 0.5, wy - 2.2, wx + wl, wy);
        ctx.stroke();
      }
    }, 1, 1);

    const barkTex = makeCanvasTex("bark_vert", 128, (ctx, s) => {
      const r = makeLcg(88211);
      ctx.fillStyle = "#b5a69c";
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 4) {
        const w = 1.5 + r() * 3;
        ctx.fillStyle = r() > 0.45 ? "rgba(28, 18, 12, 0.45)" : "rgba(235, 220, 208, 0.16)";
        ctx.fillRect(x, 0, w, s);
      }
      for (let i = 0; i < 28; i++) {
        ctx.fillStyle = "rgba(20, 12, 8, 0.38)";
        ctx.fillRect(r() * s, r() * s, 2, 10 + r() * 24);
      }
    }, 1, 1);

    const perimWallTex = makeCanvasTex("perim_concrete", 128, (ctx, s) => {
      const r = makeLcg(99301);
      ctx.fillStyle = "#c8cfd9";
      ctx.fillRect(0, 0, s, s);
      // Heavy horizontal formwork courses
      ctx.fillStyle = "rgba(12, 16, 22, 0.32)";
      ctx.fillRect(0, 0, s, 2);
      ctx.fillRect(0, s * 0.5, s, 2.5);
      ctx.fillRect(0, s - 2, s, 2);
      // Vertical joint seam & tie-rod dimples
      ctx.fillRect(s * 0.5, 0, 2, s);
      ctx.fillStyle = "rgba(10, 14, 20, 0.42)";
      [20, 44, 84, 108].forEach((tx) => {
        ctx.fillRect(tx, 26, 3, 3);
        ctx.fillRect(tx, 90, 3, 3);
      });
      // Base dampness & vertical grime
      const bg = ctx.createLinearGradient(0, s * 0.65, 0, s);
      bg.addColorStop(0, "rgba(8, 12, 18, 0)");
      bg.addColorStop(1, "rgba(8, 12, 18, 0.34)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, s * 0.65, s, s * 0.35);
      for (let i = 0; i < 14; i++) {
        const sx = r() * s;
        const sg2 = ctx.createLinearGradient(0, 0, 0, s * 0.5);
        sg2.addColorStop(0, "rgba(10, 14, 20, 0.20)");
        sg2.addColorStop(1, "rgba(10, 14, 20, 0)");
        ctx.fillStyle = sg2;
        ctx.fillRect(sx, 0, 3 + r() * 7, s * 0.5);
      }
      ctx.fillStyle = "rgba(0,0,0,0.08)";
      for (let i = 0; i < 320; i++) ctx.fillRect(r() * s, r() * s, 2, 2);
    }, 1, 1);

    // Cached scuffed/weathered paint textures for crosswalks & lane dashes
    const cwScuffTex = makeCanvasTex("cw_scuff", 128, (ctx, s) => {
      const cr = makeLcg(71203);
      ctx.fillStyle = "#bcc6d4";
      ctx.fillRect(0, 0, s, s);
      // Tire-wear dark streaks
      ctx.fillStyle = "rgba(22, 26, 34, 0.26)";
      for (let i = 0; i < 18; i++) {
        ctx.fillRect(0, cr() * s, s, 2 + cr() * 5);
      }
      // Speckled paint erosion
      ctx.fillStyle = "rgba(24, 28, 36, 0.34)";
      for (let i = 0; i < 260; i++) ctx.fillRect(cr() * s, cr() * s, 3 + cr() * 4, 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      for (let i = 0; i < 120; i++) ctx.fillRect(cr() * s, cr() * s, 2, 2);
    }, 1, 1);

    const dashScuffTex = makeCanvasTex("dash_scuff", 64, (ctx, s) => {
      const dr = makeLcg(81203);
      ctx.fillStyle = "#cfa03c";
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = "rgba(20, 22, 28, 0.30)";
      for (let i = 0; i < 90; i++) ctx.fillRect(dr() * s, dr() * s, 2 + dr() * 3, 2);
    }, 1, 1);

    // --- Shared Batched Procedural Decal Atlas (1024x1024) — 2 draw calls total (wall + road) ---
    const DECAL_ATLAS_SIZE = 1024;
    const DECAL_ATLAS_RECTS = {};
    const decalAtlasCanvas = document.createElement("canvas");
    decalAtlasCanvas.width = DECAL_ATLAS_SIZE;
    decalAtlasCanvas.height = DECAL_ATLAS_SIZE;
    const daCtx = decalAtlasCanvas.getContext("2d");
    daCtx.clearRect(0, 0, DECAL_ATLAS_SIZE, DECAL_ATLAS_SIZE);

    function drawAtlasSprite(key, x, y, w, h, drawFn) {
      const pad = 2;
      daCtx.save();
      daCtx.beginPath();
      daCtx.rect(x + pad, y + pad, w - pad * 2, h - pad * 2);
      daCtx.clip();
      daCtx.translate(x, y);
      // Helper draws in normalized coordinates passed as (ctx, w, h)
      drawFn(daCtx, w, h);
      daCtx.restore();
      const ix = x + pad;
      const iy = y + pad;
      const iw = w - pad * 2;
      const ih = h - pad * 2;
      DECAL_ATLAS_RECTS[key] = {
        u0: ix / DECAL_ATLAS_SIZE,
        u1: (ix + iw) / DECAL_ATLAS_SIZE,
        v0: 1 - (iy + ih) / DECAL_ATLAS_SIZE,
        v1: 1 - iy / DECAL_ATLAS_SIZE
      };
    }

    function drawScaled64(ctx, cw, ch, fn) {
      ctx.save();
      ctx.scale(cw / 64, ch / 64);
      fn(ctx, 64);
      ctx.restore();
    }

    // Row 0 & 1 (y=0..256): 4 Large-Scale Exterior Pieces (256x128 each)
    drawAtlasSprite("mural_wildstyle", 0, 0, 256, 128, (ctx, w, h) => {
      // Soft dark spray drop-shadow backing
      const g = ctx.createRadialGradient(w * 0.5, h * 0.52, 16, w * 0.5, h * 0.52, w * 0.48);
      g.addColorStop(0, "rgba(10, 14, 22, 0.55)");
      g.addColorStop(1, "rgba(10, 14, 22, 0.0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Bold jagged wildstyle letters/shards (mostly light-neutral so vertex tinting pops)
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.fillStyle = "rgba(218, 228, 240, 0.88)";
      ctx.strokeStyle = "rgba(15, 20, 30, 0.94)";
      ctx.lineWidth = 6;
      const shards = [
        [[18, 92], [32, 26], [66, 22], [58, 96]],
        [[62, 34], [98, 18], [116, 48], [100, 102], [68, 94]],
        [[108, 96], [124, 20], [164, 28], [156, 70], [180, 94]],
        [[166, 30], [218, 22], [238, 60], [214, 100], [176, 86]]
      ];
      for (const poly of shards) {
        ctx.beginPath();
        ctx.moveTo(poly[0][0], poly[0][1]);
        for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Accent inner slash + arrows + highlights
      ctx.fillStyle = "rgba(148, 163, 184, 0.55)";
      ctx.fillRect(26, 62, 198, 16);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(14, 72); ctx.lineTo(38, 42);
      ctx.moveTo(192, 42); ctx.lineTo(240, 36);
      ctx.moveTo(230, 26); ctx.lineTo(242, 36); ctx.lineTo(228, 46);
      ctx.stroke();
      // Paint drips
      ctx.fillStyle = "rgba(218, 228, 240, 0.72)";
      [42, 86, 134, 186, 212].forEach((dx, i) => ctx.fillRect(dx, 86, 4.5, 16 + (i * 7) % 18));
    });

    drawAtlasSprite("mural_throwup", 256, 0, 256, 128, (ctx, w, h) => {
      ctx.lineJoin = "round";
      ctx.fillStyle = "rgba(210, 218, 228, 0.88)";
      ctx.strokeStyle = "rgba(12, 16, 24, 0.95)";
      ctx.lineWidth = 7;
      const letters = [[42, 64, 30, 42], [96, 60, 32, 46], [154, 65, 32, 42], [208, 60, 30, 44]];
      letters.forEach(([bx, by, rx, ry]) => {
        ctx.beginPath();
        ctx.ellipse(bx, by, rx, ry, -0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      // Chrome lower gradient sheen
      const cg = ctx.createLinearGradient(0, 24, 0, 106);
      cg.addColorStop(0, "rgba(255,255,255,0.42)");
      cg.addColorStop(0.5, "rgba(100,116,139,0.22)");
      cg.addColorStop(1, "rgba(30,41,59,0.55)");
      ctx.fillStyle = cg;
      letters.forEach(([bx, by, rx, ry]) => {
        ctx.beginPath();
        ctx.ellipse(bx, by, rx - 4, ry - 4, -0.06, 0, Math.PI * 2);
        ctx.fill();
      });
      // Gloss arcs & vertical drips
      ctx.fillStyle = "rgba(255,255,255,0.68)";
      letters.forEach(([bx, by]) => ctx.fillRect(bx - 12, by - 26, 16, 7));
      ctx.fillStyle = "rgba(210,218,228,0.65)";
      [34, 88, 164, 218].forEach((dx, i) => ctx.fillRect(dx, 94, 4, 14 + (i * 5) % 14));
    });

    drawAtlasSprite("mural_stencil_art", 512, 0, 256, 128, (ctx, w, h) => {
      // Soft atmospheric overspray backing
      const g = ctx.createRadialGradient(w * 0.5, h * 0.52, 18, w * 0.5, h * 0.52, 118);
      g.addColorStop(0, "rgba(15, 23, 42, 0.58)");
      g.addColorStop(1, "rgba(15, 23, 42, 0.0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // City skyline stencil silhouette + large crown emblem
      ctx.fillStyle = "rgba(226, 232, 240, 0.80)";
      const bars = [[22, 64, 26, 46], [52, 42, 28, 68], [86, 56, 22, 54], [116, 30, 32, 80], [154, 48, 28, 62], [188, 60, 24, 50], [216, 40, 20, 70]];
      bars.forEach(([bx, by, bw, bh]) => ctx.fillRect(bx, by, bw, bh));
      // Stencil crown hovering above skyline
      ctx.fillStyle = "rgba(232, 198, 92, 0.86)";
      ctx.beginPath();
      ctx.moveTo(92, 40); ctx.lineTo(100, 10); ctx.lineTo(118, 28);
      ctx.lineTo(132, 6); ctx.lineTo(146, 28); ctx.lineTo(164, 10);
      ctx.lineTo(172, 40); ctx.closePath(); ctx.fill();
      // Cutout window dots
      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      for (let i = 0; i < bars.length; i++) {
        const [bx, by, bw, bh] = bars[i];
        for (let wy = by + 8; wy < by + bh - 8; wy += 12) {
          ctx.fillRect(bx + 5, wy, 5, 6);
          if (bw > 22) ctx.fillRect(bx + 14, wy, 5, 6);
        }
      }
      // Splatter flecks
      ctx.fillStyle = "rgba(232, 198, 92, 0.5)";
      for (let i = 0; i < 30; i++) ctx.fillRect(16 + ((i * 23) % 224), 12 + ((i * 31) % 100), 3, 3);
    });

    drawAtlasSprite("wheatpaste_wall", 768, 0, 256, 128, (ctx) => {
      const sheets = [
        { x: 10, y: 12, w: 62, h: 92, col: "#c4b69b", hdr: "#7a3b3b", rot: -0.05 },
        { x: 64, y: 18, w: 58, h: 88, col: "#9aa8b8", hdr: "#2a445c", rot: 0.04 },
        { x: 118, y: 8, w: 66, h: 96, col: "#b9865c", hdr: "#232a36", rot: -0.03 },
        { x: 178, y: 16, w: 66, h: 94, col: "#c8c0ae", hdr: "#5a3d6e", rot: 0.05 },
        { x: 46, y: 50, w: 64, h: 66, col: "#a87088", hdr: "#2b1d2e", rot: -0.04 },
        { x: 146, y: 46, w: 68, h: 68, col: "#cfc5b2", hdr: "#8e2d2d", rot: 0.03 }
      ];
      sheets.forEach((sh) => {
        ctx.save();
        ctx.translate(sh.x + sh.w / 2, sh.y + sh.h / 2);
        ctx.rotate(sh.rot);
        ctx.fillStyle = sh.col;
        ctx.fillRect(-sh.w / 2, -sh.h / 2, sh.w, sh.h);
        ctx.fillStyle = sh.hdr;
        ctx.fillRect(-sh.w / 2 + 4, -sh.h / 2 + 5, sh.w - 8, 16);
        ctx.fillStyle = "rgba(30, 41, 59, 0.72)";
        for (let ly = -sh.h / 2 + 28; ly < sh.h / 2 - 12; ly += 10) {
          ctx.fillRect(-sh.w / 2 + 6, ly, sh.w - 14 - ((ly + 100) % 14), 4);
        }
        ctx.restore();
      });
      // Tape strips & weathered rain grime
      ctx.fillStyle = "rgba(232, 228, 208, 0.45)";
      ctx.fillRect(28, 6, 22, 6); ctx.fillRect(140, 4, 24, 6); ctx.fillRect(202, 12, 20, 5);
      ctx.fillStyle = "rgba(10, 12, 16, 0.25)";
      for (let i = 0; i < 60; i++) ctx.fillRect((i * 29) % 250, (i * 19) % 122, 4, 3);
    });

    // Helper for 128x128 grid slots starting at y=128
    const sSlot = (col, row) => [col * 128, 128 + row * 128, 128, 128];

    // Row 1 (y=128..256): 8 existing exterior decals
    drawAtlasSprite("posters", ...sSlot(0, 0), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c, s) => {
      c.fillStyle = "#c8b89a"; c.fillRect(4, 4, 26, 36);
      c.fillStyle = "#7a3b3b"; c.fillRect(6, 7, 22, 8);
      c.fillStyle = "#3a4556"; c.fillRect(6, 18, 18, 3); c.fillRect(6, 24, 20, 2); c.fillRect(6, 29, 14, 2);
      c.fillStyle = "#94a3b8"; c.fillRect(32, 16, 26, 30);
      c.fillStyle = "#2b3f54"; c.fillRect(34, 18, 22, 10);
      c.fillStyle = "rgba(220, 214, 196, 0.72)"; c.fillRect(18, 42, 22, 18);
      c.fillStyle = "rgba(235, 232, 210, 0.45)"; c.fillRect(12, 2, 10, 3); c.fillRect(40, 14, 10, 3);
      c.fillStyle = "rgba(0,0,0,0.22)";
      for (let i = 0; i < 36; i++) c.fillRect((i * 17) % s, (i * 29) % s, 3, 2);
    }));

    drawAtlasSprite("notices", ...sSlot(1, 0), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      c.fillStyle = "#cfc8b8"; c.fillRect(8, 6, 34, 44);
      c.fillStyle = "#9e3636"; c.fillRect(10, 8, 30, 7);
      c.fillStyle = "#334155";
      for (let y = 19; y <= 40; y += 5) c.fillRect(11, y, 22 - (y % 7), 2);
      c.fillStyle = "#b8b0a0"; c.fillRect(36, 28, 20, 26);
      c.fillStyle = "#475569"; c.fillRect(39, 32, 14, 3); c.fillRect(39, 39, 11, 2);
      c.fillStyle = "rgba(18,22,28,0.28)";
      for (let i = 0; i < 24; i++) c.fillRect(8 + ((i * 13) % 46), 6 + ((i * 19) % 46), 3, 2);
    }));

    drawAtlasSprite("graffiti", ...sSlot(2, 0), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      c.strokeStyle = "rgba(220, 232, 244, 0.85)";
      c.lineWidth = 4; c.lineCap = "round";
      c.beginPath(); c.moveTo(6, 40);
      c.bezierCurveTo(18, 12, 26, 48, 42, 18);
      c.bezierCurveTo(48, 8, 52, 42, 58, 26); c.stroke();
      c.strokeStyle = "rgba(180, 195, 215, 0.68)"; c.lineWidth = 2.5;
      c.beginPath(); c.moveTo(10, 44); c.lineTo(54, 38); c.stroke();
      c.fillStyle = "rgba(220, 232, 244, 0.6)";
      [18, 34, 48].forEach((dx, i) => c.fillRect(dx, 30 + (i % 2) * 4, 2, 14 + (i * 5) % 10));
    }));

    drawAtlasSprite("caution", ...sSlot(3, 0), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      c.fillStyle = "#1e293b"; c.fillRect(6, 16, 52, 32);
      c.strokeStyle = "#f5b942"; c.lineWidth = 3; c.strokeRect(8, 18, 48, 28);
      c.fillStyle = "#f5b942"; c.fillRect(10, 20, 44, 9);
      c.fillStyle = "#0f172a"; c.fillRect(14, 23, 36, 3);
      c.fillStyle = "#cbd5e1"; c.fillRect(16, 34, 32, 2.5); c.fillRect(20, 39, 24, 2);
      c.fillStyle = "rgba(0,0,0,0.22)"; c.fillRect(6, 38, 52, 10);
    }));

    drawAtlasSprite("grime", ...sSlot(4, 0), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c, s) => {
      for (let i = 0; i < 6; i++) {
        const sx = 12 + i * 7;
        const g = c.createLinearGradient(0, 0, 0, s);
        g.addColorStop(0.0, "rgba(8, 10, 14, 0.52)");
        g.addColorStop(0.65, "rgba(18, 14, 10, 0.24)");
        g.addColorStop(1.0, "rgba(18, 14, 10, 0.0)");
        c.fillStyle = g;
        c.fillRect(sx, 0, 5 + (i % 3) * 3, s * (0.7 + (i % 2) * 0.28));
      }
    }));

    drawAtlasSprite("posters_torn", ...sSlot(5, 0), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      c.fillStyle = "#b8a88c";
      c.beginPath();
      c.moveTo(6, 5); c.lineTo(44, 7); c.lineTo(46, 36);
      c.lineTo(38, 42); c.lineTo(34, 38); c.lineTo(25, 49);
      c.lineTo(15, 44); c.lineTo(6, 52); c.closePath(); c.fill();
      c.fillStyle = "#6e323c"; c.fillRect(9, 10, 31, 11);
      c.fillStyle = "#2b3648"; c.fillRect(10, 25, 24, 3); c.fillRect(10, 31, 18, 2.5);
      c.fillStyle = "#8a98a8"; c.fillRect(36, 28, 20, 28);
      c.fillStyle = "#3b4252"; c.fillRect(39, 32, 14, 8);
      c.fillStyle = "#d6c8a8"; c.fillRect(40, 44, 12, 2);
      c.fillStyle = "rgba(225, 220, 198, 0.48)"; c.fillRect(16, 2, 12, 4); c.fillRect(41, 25, 10, 3.5);
      c.fillStyle = "rgba(12, 16, 22, 0.26)";
      for (let i = 0; i < 28; i++) c.fillRect((i * 19) % 58, (i * 23) % 58, 3, 2);
    }));

    drawAtlasSprite("posters_gig", ...sSlot(6, 0), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      c.save(); c.translate(18, 30); c.rotate(-0.08);
      c.fillStyle = "#b98658"; c.fillRect(-13, -21, 26, 42);
      c.fillStyle = "#1f2937"; c.fillRect(-10, -16, 20, 12);
      c.fillStyle = "#e2d5bd"; c.fillRect(-9, 1, 18, 3); c.fillRect(-9, 7, 14, 2.5);
      c.restore();
      c.save(); c.translate(42, 34); c.rotate(0.06);
      c.fillStyle = "#a87088"; c.fillRect(-14, -22, 28, 44);
      c.fillStyle = "#2b1d2e"; c.beginPath(); c.arc(0, -6, 8, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#f1e4ec"; c.fillRect(-10, 6, 20, 3); c.fillRect(-10, 12, 15, 2.5);
      c.restore();
      c.strokeStyle = "rgba(25, 20, 16, 0.28)"; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(6, 18); c.lineTo(58, 22); c.moveTo(8, 42); c.lineTo(54, 38); c.stroke();
    }));

    drawAtlasSprite("notices_flyers", ...sSlot(7, 0), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      c.fillStyle = "#c4bfb0"; c.fillRect(10, 6, 36, 40);
      c.fillStyle = "#3f5266"; c.fillRect(13, 9, 30, 8);
      c.fillStyle = "#334155";
      for (let y = 21; y <= 37; y += 5) c.fillRect(13, y, 26 - (y % 6), 2);
      for (let tx = 11; tx <= 41; tx += 6) {
        if (tx === 23) continue;
        c.fillStyle = tx % 12 === 5 ? "#b4ae9e" : "#c8c2b2";
        c.fillRect(tx, 46, 4.5, 11);
        c.fillStyle = "#475569"; c.fillRect(tx + 1.5, 48, 1.5, 7);
      }
      c.fillStyle = "rgba(62, 50, 36, 0.26)";
      c.beginPath(); c.arc(42, 42, 10, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(180, 190, 205, 0.7)";
      c.fillRect(11, 4, 3, 3); c.fillRect(42, 4, 3, 3);
    }));

    // Row 2 (y=256..384): 5 remaining exterior decals + 3 interior decals
    drawAtlasSprite("notices_urban", ...sSlot(0, 1), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      c.fillStyle = "#cbc2b2"; c.fillRect(12, 8, 40, 48);
      c.fillStyle = "#8e2d2d"; c.fillRect(15, 11, 34, 9);
      c.fillStyle = "#e8dfd2"; c.fillRect(19, 14, 26, 3);
      c.strokeStyle = "#475569"; c.lineWidth = 1.5; c.strokeRect(16, 24, 15, 17);
      c.fillStyle = "#64748b";
      c.beginPath(); c.arc(23.5, 30, 3.5, 0, Math.PI * 2); c.fill();
      c.fillRect(19, 34, 9, 6);
      c.fillStyle = "#334155";
      for (let y = 25; y <= 49; y += 5) c.fillRect(y > 41 ? 16 : 34, y, y > 41 ? 30 : 14, 2);
      c.strokeStyle = "rgba(153, 27, 27, 0.55)"; c.lineWidth = 2;
      c.beginPath(); c.moveTo(22, 48); c.lineTo(48, 36); c.stroke();
      c.fillStyle = "#94a3b8"; c.fillRect(15, 6, 4, 2); c.fillRect(45, 6, 4, 2);
    }));

    drawAtlasSprite("graffiti_stencil", ...sSlot(1, 1), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      const g = c.createRadialGradient(32, 32, 6, 32, 32, 30);
      g.addColorStop(0, "rgba(15, 23, 42, 0.45)");
      g.addColorStop(1, "rgba(15, 23, 42, 0.0)");
      c.fillStyle = g; c.fillRect(2, 2, 60, 60);
      c.fillStyle = "rgba(218, 178, 76, 0.86)";
      c.beginPath();
      c.moveTo(16, 26); c.lineTo(19, 10); c.lineTo(27, 20);
      c.lineTo(32, 8); c.lineTo(37, 20); c.lineTo(45, 10);
      c.lineTo(48, 26); c.closePath(); c.fill();
      c.fillStyle = "rgba(226, 232, 240, 0.82)";
      c.fillRect(16, 29, 32, 5);
      c.beginPath(); c.arc(32, 42, 11, Math.PI, 0); c.lineTo(40, 52); c.lineTo(24, 52); c.closePath(); c.fill();
      c.fillStyle = "rgba(15, 23, 42, 0.85)";
      c.beginPath(); c.arc(28, 41, 2.5, 0, Math.PI * 2); c.arc(36, 41, 2.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(218, 178, 76, 0.48)";
      for (let i = 0; i < 18; i++) c.fillRect(10 + ((i * 11) % 44), 12 + ((i * 17) % 42), 2, 2);
    }));

    drawAtlasSprite("graffiti_bubble", ...sSlot(2, 1), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      c.lineJoin = "round"; c.lineCap = "round";
      c.fillStyle = "rgba(218, 226, 234, 0.86)";
      c.strokeStyle = "rgba(17, 24, 39, 0.9)"; c.lineWidth = 3;
      const blobs = [[14, 32, 10, 14], [28, 30, 11, 16], [42, 33, 10, 13], [52, 31, 8, 12]];
      blobs.forEach(([bx, by, rx, ry]) => {
        c.beginPath(); c.ellipse(bx, by, rx, ry, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      });
      c.fillStyle = "rgba(148, 163, 184, 0.48)";
      c.beginPath(); c.ellipse(28, 36, 8, 7, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(255, 255, 255, 0.55)";
      blobs.forEach(([bx, by]) => c.fillRect(bx - 3, by - 8, 4, 3));
      c.fillStyle = "rgba(218, 226, 234, 0.65)";
      [14, 31, 44].forEach((dx, i) => c.fillRect(dx, 42, 2.2, 8 + (i * 4) % 9));
    }));

    drawAtlasSprite("graffiti_tag_red", ...sSlot(3, 1), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      c.strokeStyle = "rgba(226, 232, 240, 0.86)";
      c.lineWidth = 4; c.lineCap = "round"; c.lineJoin = "round";
      c.beginPath();
      c.moveTo(6, 36); c.lineTo(14, 14); c.lineTo(22, 38);
      c.lineTo(31, 12); c.lineTo(36, 34); c.lineTo(48, 16);
      c.lineTo(56, 32); c.stroke();
      c.strokeStyle = "rgba(203, 213, 225, 0.72)"; c.lineWidth = 3;
      c.beginPath(); c.moveTo(5, 44); c.lineTo(58, 39); c.stroke();
      c.fillStyle = "rgba(226, 232, 240, 0.62)";
      [14, 22, 36, 52].forEach((dx, i) => c.fillRect(dx, 34, 2, 10 + (i * 5) % 12));
      for (let i = 0; i < 12; i++) c.fillRect(8 + ((i * 13) % 48), 10 + ((i * 19) % 36), 2, 2);
    }));

    drawAtlasSprite("caution_cctv", ...sSlot(4, 1), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      c.fillStyle = "#17202e"; c.fillRect(8, 10, 48, 44);
      c.strokeStyle = "#cbd5e1"; c.lineWidth = 2.5; c.strokeRect(10, 12, 44, 40);
      c.fillStyle = "#b91c1c"; c.fillRect(12, 14, 40, 10);
      c.fillStyle = "#f1f5f9"; c.fillRect(16, 17.5, 32, 3);
      c.fillStyle = "#cbd5e1"; c.fillRect(20, 30, 18, 9); c.fillRect(38, 32, 6, 5); c.fillRect(22, 39, 3, 7);
      c.fillStyle = "#64748b"; c.fillRect(18, 46, 28, 2.5);
    }));

    // Interior wall decals
    drawAtlasSprite("int_promo_retail", ...sSlot(5, 1), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      c.fillStyle = "#1b2434"; c.fillRect(8, 4, 48, 56);
      c.strokeStyle = "#64748b"; c.lineWidth = 2; c.strokeRect(9, 5, 46, 54);
      c.fillStyle = "#b45309"; c.fillRect(12, 8, 40, 14);
      c.fillStyle = "#fef3c7"; c.fillRect(16, 12, 32, 5);
      // Graphic product block
      c.fillStyle = "#334155"; c.fillRect(14, 26, 36, 20);
      c.fillStyle = "#eab308"; c.beginPath(); c.arc(32, 36, 7, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#cbd5e1"; c.fillRect(16, 50, 32, 3); c.fillRect(20, 55, 24, 2);
    }));

    drawAtlasSprite("int_promo_tech", ...sSlot(6, 1), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      c.fillStyle = "#0f172a"; c.fillRect(8, 4, 48, 56);
      c.strokeStyle = "#38bdf8"; c.lineWidth = 2; c.strokeRect(10, 6, 44, 52);
      c.fillStyle = "#0c4a6e"; c.fillRect(12, 8, 40, 16);
      c.fillStyle = "#7dd3fc"; c.fillRect(16, 13, 32, 5);
      // Circuit / device wireframe motif
      c.strokeStyle = "#38bdf8"; c.lineWidth = 2;
      c.strokeRect(18, 28, 28, 16);
      c.fillStyle = "#38bdf8"; c.fillRect(22, 32, 20, 8);
      c.fillStyle = "#e2e8f0"; c.fillRect(16, 49, 32, 3); c.fillRect(22, 54, 20, 2);
    }));

    drawAtlasSprite("int_employees_only", ...sSlot(7, 1), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      c.fillStyle = "#e2e8f0"; c.fillRect(6, 16, 52, 32);
      c.strokeStyle = "#1e293b"; c.lineWidth = 2.5; c.strokeRect(7, 17, 50, 30);
      c.fillStyle = "#991b1b"; c.fillRect(9, 19, 46, 12);
      c.fillStyle = "#f8fafc"; c.fillRect(14, 23, 36, 4);
      c.fillStyle = "#1e293b"; c.fillRect(14, 35, 36, 3); c.fillRect(18, 40, 28, 2.5);
    }));

    // Row 3 (y=384..512): remaining interior decals + 2 road surface decals
    drawAtlasSprite("int_cctv_notice", ...sSlot(0, 2), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      c.fillStyle = "#f1f5f9"; c.fillRect(10, 10, 44, 44);
      c.strokeStyle = "#0f172a"; c.lineWidth = 2.5; c.strokeRect(11, 11, 42, 42);
      c.fillStyle = "#d97706"; c.fillRect(13, 13, 38, 10);
      c.fillStyle = "#0f172a"; c.fillRect(18, 16, 28, 4);
      // Camera icon
      c.fillStyle = "#1e293b"; c.fillRect(20, 29, 18, 9); c.fillRect(38, 31, 6, 5); c.fillRect(22, 38, 3, 7);
      c.fillStyle = "#475569"; c.fillRect(16, 46, 32, 3);
    }));

    drawAtlasSprite("int_framed_art", ...sSlot(1, 2), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      // Dark gallery frame
      c.fillStyle = "#111827"; c.fillRect(4, 10, 56, 44);
      c.fillStyle = "#cbd5e1"; c.fillRect(8, 14, 48, 36);
      // Minimalist geometric art blocks
      c.fillStyle = "#1e293b"; c.fillRect(12, 18, 20, 28);
      c.fillStyle = "#b45309"; c.beginPath(); c.arc(40, 28, 9, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#475569"; c.fillRect(32, 40, 18, 6);
    }));

    drawAtlasSprite("road_manhole", ...sSlot(2, 2), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      // Cast-iron collar
      c.fillStyle = "#262c36";
      c.beginPath(); c.arc(32, 32, 29, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#3a4250";
      c.beginPath(); c.arc(32, 32, 25, 0, Math.PI * 2); c.fill();
      // Concentric weathered rings
      c.strokeStyle = "#1b2028"; c.lineWidth = 2.5;
      c.beginPath(); c.arc(32, 32, 21, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(32, 32, 13, 0, Math.PI * 2); c.stroke();
      // Crosshatch iron lugs
      c.strokeStyle = "#252b36"; c.lineWidth = 2;
      for (let i = -18; i <= 18; i += 6) {
        c.beginPath(); c.moveTo(32 + i, 14); c.lineTo(32 + i, 50); c.stroke();
        c.beginPath(); c.moveTo(14, 32 + i); c.lineTo(50, 32 + i); c.stroke();
      }
      // Subtle rim highlight & pry notches
      c.strokeStyle = "rgba(180, 195, 215, 0.25)"; c.lineWidth = 1.5;
      c.beginPath(); c.arc(32, 32, 24, -Math.PI * 0.85, -Math.PI * 0.15); c.stroke();
      c.fillStyle = "#0e1218";
      c.fillRect(12, 30.5, 4, 3); c.fillRect(48, 30.5, 4, 3);
    }));

    drawAtlasSprite("road_storm_grate", ...sSlot(3, 2), (ctx, cw, ch) => drawScaled64(ctx, cw, ch, (c) => {
      // Concrete apron border
      c.fillStyle = "#343b48"; c.fillRect(2, 14, 60, 36);
      // Dark pit interior
      c.fillStyle = "#0a0d12"; c.fillRect(6, 18, 52, 28);
      // Cast-iron frame
      c.strokeStyle = "#475060"; c.lineWidth = 3; c.strokeRect(6, 18, 52, 28);
      // Parallel grate bars
      c.fillStyle = "#434c5c";
      for (let bx = 11; bx <= 51; bx += 6) {
        c.fillRect(bx, 18, 3, 28);
      }
      c.fillRect(6, 30.5, 52, 3);
      c.fillStyle = "rgba(255,255,255,0.08)";
      c.fillRect(6, 18, 52, 1.5);
    }));

    // Row 4 & 5 (y=512..1024): 4 Mega-Scale Exterior Pieces (512x256 each — 2x large / ~4x small)
    drawAtlasSprite("mega_wildstyle_mural", 0, 512, 512, 256, (ctx, w, h) => {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.52, 28, w * 0.5, h * 0.52, w * 0.48);
      bg.addColorStop(0, "rgba(10, 14, 22, 0.62)");
      bg.addColorStop(1, "rgba(10, 14, 22, 0.0)");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      // 3D block shadow layer
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      const glyphs = [
        [[28, 198], [52, 46], [116, 38], [102, 206]],
        [[112, 62], [186, 32], [218, 96], [188, 212], [122, 196]],
        [[206, 202], [234, 34], [312, 50], [296, 138], [340, 196]],
        [[314, 54], [412, 34], [456, 118], [410, 210], [336, 178]],
        [[432, 64], [486, 48], [492, 184], [440, 198]]
      ];
      ctx.fillStyle = "rgba(8, 12, 20, 0.9)";
      for (const poly of glyphs) {
        ctx.beginPath(); ctx.moveTo(poly[0][0] + 10, poly[0][1] + 12);
        for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0] + 10, poly[i][1] + 12);
        ctx.closePath(); ctx.fill();
      }
      // Bold foreground burner fill (light neutral for crisp vertex tinting)
      ctx.fillStyle = "rgba(222, 232, 244, 0.92)";
      ctx.strokeStyle = "rgba(10, 14, 22, 0.96)";
      ctx.lineWidth = 10;
      for (const poly of glyphs) {
        ctx.beginPath(); ctx.moveTo(poly[0][0], poly[0][1]);
        for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      // Mid-fade gradient stripe & glossy slash highlights
      ctx.fillStyle = "rgba(148, 163, 184, 0.48)";
      ctx.fillRect(44, 126, 424, 30);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.72)"; ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(22, 148); ctx.lineTo(74, 82);
      ctx.moveTo(396, 78); ctx.lineTo(486, 62);
      ctx.moveTo(466, 44); ctx.lineTo(488, 62); ctx.lineTo(464, 82);
      ctx.stroke();
      ctx.fillStyle = "rgba(222, 232, 244, 0.72)";
      [62, 134, 222, 304, 386, 452].forEach((dx, i) => ctx.fillRect(dx, 186, 7, 26 + (i * 11) % 34));
    });

    drawAtlasSprite("mega_street_mural", 512, 512, 512, 256, (ctx, w, h) => {
      // Dark nocturnal spray-painted mural backdrop
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 32, w * 0.5, h * 0.5, 244);
      bg.addColorStop(0, "rgba(24, 38, 62, 0.88)");
      bg.addColorStop(0.65, "rgba(15, 23, 42, 0.62)");
      bg.addColorStop(1, "rgba(10, 14, 22, 0.0)");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      // Giant rising sun / street-art halo disc
      ctx.fillStyle = "rgba(218, 126, 72, 0.76)";
      ctx.beginPath(); ctx.arc(256, 138, 92, Math.PI, 0); ctx.fill();
      ctx.fillStyle = "rgba(236, 198, 98, 0.56)";
      ctx.beginPath(); ctx.arc(256, 138, 62, Math.PI, 0); ctx.fill();
      // Sweeping dark skyline silhouette across bottom
      ctx.fillStyle = "rgba(18, 24, 36, 0.94)";
      const bldgs = [[32, 144, 48, 86], [84, 108, 42, 122], [130, 126, 56, 104], [190, 74, 52, 156], [246, 52, 58, 178], [308, 96, 48, 134], [360, 120, 46, 110], [410, 92, 54, 138], [468, 148, 26, 82]];
      bldgs.forEach(([bx, by, bw, bh]) => ctx.fillRect(bx, by, bw, bh));
      // Lit stencil windows & bold diagonal paint streaks
      ctx.fillStyle = "rgba(236, 212, 138, 0.75)";
      bldgs.forEach(([bx, by, bw, bh]) => {
        for (let wy = by + 14; wy < by + bh - 18; wy += 20) {
          if ((bx + wy) % 3 !== 0) ctx.fillRect(bx + 10, wy, 9, 11);
          if (bw > 44 && (bx + wy) % 2 === 0) ctx.fillRect(bx + 28, wy, 9, 11);
        }
      });
      // Floating stencil crown above center spire
      ctx.fillStyle = "rgba(236, 202, 92, 0.9)";
      ctx.beginPath();
      ctx.moveTo(234, 48); ctx.lineTo(240, 14); ctx.lineTo(260, 34);
      ctx.lineTo(275, 10); ctx.lineTo(290, 34); ctx.lineTo(310, 14);
      ctx.lineTo(316, 48); ctx.closePath(); ctx.fill();
      // Overspray splatter border
      ctx.fillStyle = "rgba(218, 126, 72, 0.45)";
      for (let i = 0; i < 48; i++) ctx.fillRect(28 + ((i * 37) % 456), 18 + ((i * 29) % 210), 4, 4);
    });

    drawAtlasSprite("mega_throwup_piece", 0, 768, 512, 256, (ctx) => {
      ctx.lineJoin = "round";
      const bubbles = [
        [68, 126, 54, 82], [156, 118, 58, 90], [250, 128, 60, 84],
        [342, 116, 58, 92], [432, 128, 54, 82]
      ];
      // Deep drop shadow
      ctx.fillStyle = "rgba(10, 14, 22, 0.88)";
      bubbles.forEach(([bx, by, rx, ry]) => {
        ctx.beginPath(); ctx.ellipse(bx + 10, by + 12, rx, ry, -0.05, 0, Math.PI * 2); ctx.fill();
      });
      // Main chrome/white fill + bold outline
      ctx.fillStyle = "rgba(216, 224, 236, 0.92)";
      ctx.strokeStyle = "rgba(10, 14, 22, 0.96)";
      ctx.lineWidth = 12;
      bubbles.forEach(([bx, by, rx, ry]) => {
        ctx.beginPath(); ctx.ellipse(bx, by, rx, ry, -0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
      const mg = ctx.createLinearGradient(0, 44, 0, 206);
      mg.addColorStop(0, "rgba(255,255,255,0.42)");
      mg.addColorStop(0.5, "rgba(100,116,139,0.28)");
      mg.addColorStop(1, "rgba(30,41,59,0.58)");
      ctx.fillStyle = mg;
      bubbles.forEach(([bx, by, rx, ry]) => {
        ctx.beginPath(); ctx.ellipse(bx, by, rx - 8, ry - 8, -0.05, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      bubbles.forEach(([bx, by]) => ctx.fillRect(bx - 22, by - 50, 28, 12));
      ctx.fillStyle = "rgba(216, 224, 236, 0.68)";
      [58, 148, 256, 356, 444].forEach((dx, i) => ctx.fillRect(dx, 188, 6.5, 24 + (i * 9) % 28));
    });

    drawAtlasSprite("mega_wheatpaste_wall", 512, 768, 512, 256, (ctx) => {
      const sheets = [
        { x: 14, y: 18, w: 94, h: 144, col: "#c4b69b", hdr: "#7a3b3b", rot: -0.05 },
        { x: 96, y: 24, w: 92, h: 138, col: "#9aa8b8", hdr: "#2a445c", rot: 0.04 },
        { x: 178, y: 12, w: 102, h: 148, col: "#b9865c", hdr: "#232a36", rot: -0.03 },
        { x: 274, y: 22, w: 96, h: 142, col: "#c8c0ae", hdr: "#5a3d6e", rot: 0.05 },
        { x: 364, y: 16, w: 108, h: 146, col: "#a87088", hdr: "#2b1d2e", rot: -0.04 },
        { x: 52, y: 106, w: 98, h: 128, col: "#cfc5b2", hdr: "#8e2d2d", rot: 0.03 },
        { x: 146, y: 98, w: 96, h: 136, col: "#9ab0a2", hdr: "#1f3a32", rot: -0.04 },
        { x: 238, y: 108, w: 104, h: 128, col: "#b98c64", hdr: "#3b2316", rot: 0.04 },
        { x: 332, y: 94, w: 98, h: 140, col: "#b8a8b8", hdr: "#3d2648", rot: -0.03 },
        { x: 408, y: 108, w: 88, h: 126, col: "#c4bfb0", hdr: "#334155", rot: 0.05 }
      ];
      sheets.forEach((sh) => {
        ctx.save();
        ctx.translate(sh.x + sh.w / 2, sh.y + sh.h / 2);
        ctx.rotate(sh.rot);
        ctx.fillStyle = sh.col; ctx.fillRect(-sh.w / 2, -sh.h / 2, sh.w, sh.h);
        ctx.fillStyle = sh.hdr; ctx.fillRect(-sh.w / 2 + 6, -sh.h / 2 + 8, sh.w - 12, 24);
        ctx.fillStyle = "rgba(30, 41, 59, 0.72)";
        for (let ly = -sh.h / 2 + 44; ly < sh.h / 2 - 18; ly += 15) {
          ctx.fillRect(-sh.w / 2 + 10, ly, sh.w - 22 - ((ly + 140) % 24), 6);
        }
        ctx.restore();
      });
      // Tape strips & weathered rain grime
      ctx.fillStyle = "rgba(232, 228, 208, 0.45)";
      [48, 198, 312, 428].forEach((tx, i) => ctx.fillRect(tx, 10 + (i % 2) * 8, 34, 8));
      ctx.fillStyle = "rgba(10, 12, 16, 0.28)";
      for (let i = 0; i < 110; i++) ctx.fillRect((i * 41) % 500, (i * 29) % 246, 5, 4);
    });

    const decalAtlasTex = new THREE.CanvasTexture(decalAtlasCanvas);
    decalAtlasTex.colorSpace = THREE.SRGBColorSpace;
    decalAtlasTex.wrapS = THREE.ClampToEdgeWrapping;
    decalAtlasTex.wrapT = THREE.ClampToEdgeWrapping;
    decalAtlasTex.generateMipmaps = true;
    decalAtlasTex.minFilter = THREE.LinearMipmapLinearFilter;

    // Only 2 shared batched decal materials for the entire map!
    const wallDecalMat = new THREE.MeshLambertMaterial({
      map: decalAtlasTex,
      transparent: true,
      alphaTest: 0.02,
      depthWrite: false,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const roadDecalMat = new THREE.MeshLambertMaterial({
      map: decalAtlasTex,
      transparent: true,
      alphaTest: 0.02,
      depthWrite: false,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    const EXT_DECAL_POOL = [
      { key: "posters", w: 22, h: 22, tier3: false, tintable: false, tilt: true },
      { key: "posters_torn", w: 22, h: 24, tier3: false, tintable: false, tilt: true },
      { key: "posters_gig", w: 20, h: 26, tier3: false, tintable: false, tilt: true },
      { key: "notices", w: 18, h: 24, tier3: false, tintable: false, tilt: true },
      { key: "notices_flyers", w: 20, h: 24, tier3: false, tintable: false, tilt: true },
      { key: "notices_urban", w: 18, h: 22, tier3: false, tintable: false, tilt: true },
      { key: "graffiti", w: 34, h: 20, tier3: false, tintable: true, tilt: false },
      { key: "graffiti_stencil", w: 28, h: 24, tier3: false, tintable: false, tilt: false },
      { key: "graffiti_bubble", w: 36, h: 22, tier3: false, tintable: true, tilt: false },
      { key: "graffiti_tag_red", w: 32, h: 18, tier3: false, tintable: true, tilt: false },
      { key: "caution", w: 16, h: 12, tier3: true, tintable: false, tilt: false },
      { key: "caution_cctv", w: 16, h: 14, tier3: true, tintable: false, tilt: false },
      { key: "grime", w: 24, h: 34, tier3: true, tintable: false, tilt: false }
    ];
    const EXT_DECAL_LARGE_POOL = [
      { key: "mural_wildstyle", w: 86, h: 42, tintable: true, tilt: false },
      { key: "mural_throwup", w: 74, h: 38, tintable: true, tilt: false },
      { key: "mural_stencil_art", w: 68, h: 38, tintable: false, tilt: false },
      { key: "wheatpaste_wall", w: 72, h: 38, tintable: false, tilt: false }
    ];
    const EXT_DECAL_MEGA_POOL = [
      { key: "mega_wildstyle_mural", w: 148, h: 66, tintable: true, tilt: false },
      { key: "mega_street_mural", w: 142, h: 68, tintable: false, tilt: false },
      { key: "mega_throwup_piece", w: 140, h: 62, tintable: true, tilt: false },
      { key: "mega_wheatpaste_wall", w: 144, h: 64, tintable: false, tilt: false }
    ];
    const EXT_DECAL_POOL_T3 = EXT_DECAL_POOL.filter((d) => d.tier3);
    const EXT_DECAL_POOL_STREET = EXT_DECAL_POOL.filter((d) => !d.tier3);
    const GRAFFITI_POSTER_VARIANT_COUNT = EXT_DECAL_POOL_STREET.length + EXT_DECAL_LARGE_POOL.length + EXT_DECAL_MEGA_POOL.length;
    const GRAFFITI_TINTS = [0xffffff, 0x7dd3fc, 0xf472b6, 0xfacc15, 0xa3e635, 0xfb923c, 0xc084fc];

    // High-rise architectural facade + sparse lit office window mask for distant 3-ring metropolis skyline
    const skylineFacadeTex = makeCanvasTex("skyline_facade_128", 128, (ctx, s) => {
      const sr = makeLcg(99431);
      ctx.fillStyle = "#52627a";
      ctx.fillRect(0, 0, s, s);
      // Subtle horizontal spandrel floor bands
      for (let y = 0; y < s; y += 16) {
        ctx.fillStyle = "rgba(18, 26, 40, 0.36)";
        ctx.fillRect(0, y, s, 4);
        ctx.fillStyle = "rgba(155, 178, 206, 0.08)";
        ctx.fillRect(0, y + 4, s, 1.5);
      }
      // Crisp vertical curtain-wall mullions
      for (let x = 0; x < s; x += 16) {
        ctx.fillStyle = "rgba(14, 22, 34, 0.32)";
        ctx.fillRect(x, 0, 2.5, s);
      }
      // Subtle darker glass bays
      for (let y = 4; y < s; y += 16) {
        for (let x = 3; x < s; x += 16) {
          const shade = sr() < 0.35 ? 0.22 : 0.12;
          ctx.fillStyle = `rgba(12, 20, 34, ${shade})`;
          ctx.fillRect(x, y + 1, 11, 10);
        }
      }
    }, 1, 1);
    const skylineLitMaskTex = makeCanvasTex("skyline_lit_mask_128", 128, (ctx, s) => {
      const sr = makeLcg(44179);
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, s, s);
      // Clustered office floor strips + sparse warm/cool lit bays (never chaotic confetti)
      for (let y = 5; y < s - 4; y += 16) {
        const floorActive = sr() < 0.42;
        if (!floorActive) continue;
        const clusterStart = Math.floor(sr() * 6) * 16;
        const clusterLen = 2 + Math.floor(sr() * 4);
        for (let k = 0; k < clusterLen; k++) {
          const x = ((clusterStart + k * 16) % s) + 3;
          if (sr() < 0.25) continue;
          const warm = sr() < 0.72;
          ctx.fillStyle = warm ? "#ffcf7c" : "#8ec5ff";
          ctx.globalAlpha = 0.50 + sr() * 0.45;
          ctx.fillRect(x, y, 10, 9);
        }
      }
      ctx.globalAlpha = 1.0;
    }, 1, 1);

    // Cached procedural ceiling, door & street-clutter textures
    const ceilingTileTex = makeCanvasTex("ceiling_acoustic", 128, (ctx, s) => {
      const cr = makeLcg(44821);
      ctx.fillStyle = "#2b3342";
      ctx.fillRect(0, 0, s, s);
      // 2x2 acoustic drop-ceiling panels with subtle tone variation
      const half = s / 2;
      for (let ry = 0; ry < 2; ry++) {
        for (let cx = 0; cx < 2; cx++) {
          const v = Math.round((cr() - 0.5) * 10);
          ctx.fillStyle = `rgb(${43 + v},${51 + v},${66 + v})`;
          ctx.fillRect(cx * half + 2, ry * half + 2, half - 4, half - 4);
        }
      }
      // Crisp dark T-bar grid seams
      ctx.fillStyle = "#181e28";
      ctx.fillRect(0, 0, s, 3);
      ctx.fillRect(0, half - 1.5, s, 3);
      ctx.fillRect(0, 0, 3, s);
      ctx.fillRect(half - 1.5, 0, 3, s);
      // Subtle acoustic perforation speckles
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      for (let i = 0; i < 190; i++) ctx.fillRect(cr() * s, cr() * s, 1.5, 1.5);
      ctx.fillStyle = "rgba(255,255,255,0.04)";
      for (let i = 0; i < 90; i++) ctx.fillRect(cr() * s, cr() * s, 1.5, 1.5);
    }, 1, 1);

    const brushedMetalDoorTex = makeCanvasTex("brushed_metal_door", 128, (ctx, s) => {
      const mr = makeLcg(77213);
      ctx.fillStyle = "#313c4e";
      ctx.fillRect(0, 0, s, s);
      // Horizontal brushed steel micro-streaks
      for (let y = 0; y < s; y += 2) {
        const a = 0.03 + mr() * 0.05;
        ctx.fillStyle = mr() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a + 0.03})`;
        ctx.fillRect(0, y, s, 1.5);
      }
      // Recessed upper & lower panel frames
      ctx.strokeStyle = "rgba(12, 16, 24, 0.65)";
      ctx.lineWidth = 3;
      ctx.strokeRect(14, 12, s - 28, 42);
      ctx.strokeRect(14, 68, s - 28, 44);
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(16, 14, s - 32, 38);
      ctx.strokeRect(16, 70, s - 32, 40);
      // Corner rivets
      ctx.fillStyle = "rgba(148,163,184,0.45)";
      [[10, 10], [s - 10, 10], [10, s - 10], [s - 10, s - 10], [10, 62], [s - 10, 62]].forEach(([rx, ry]) => {
        ctx.beginPath(); ctx.arc(rx, ry, 2, 0, Math.PI * 2); ctx.fill();
      });
      // Lower kick-plate scuffing
      ctx.fillStyle = "rgba(18, 22, 30, 0.35)";
      ctx.fillRect(0, s - 18, s, 18);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      for (let i = 0; i < 40; i++) ctx.fillRect(mr() * s, s - 16 + mr() * 14, 6 + mr() * 10, 1.5);
    }, 1, 1);

    const woodDoorPanelTex = makeCanvasTex("wood_door_panel", 128, (ctx, s) => {
      const wr = makeLcg(88317);
      ctx.fillStyle = "#3f2e22";
      ctx.fillRect(0, 0, s, s);
      // Subtle vertical wood grain streaks
      for (let x = 0; x < s; x += 2) {
        const a = 0.05 + wr() * 0.08;
        ctx.fillStyle = wr() > 0.45 ? `rgba(18,12,8,${a})` : `rgba(130,96,68,${a * 0.7})`;
        ctx.fillRect(x, 0, 2, s);
      }
      // Architectural rail-and-stile molding bevels
      ctx.strokeStyle = "rgba(15, 10, 6, 0.65)";
      ctx.lineWidth = 3;
      ctx.strokeRect(14, 14, s - 28, 42);
      ctx.strokeRect(14, 70, s - 28, 44);
      ctx.strokeStyle = "rgba(210, 175, 138, 0.14)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(16, 16, s - 32, 38);
      ctx.strokeRect(16, 72, s - 32, 40);
    }, 1, 1);

    const trashCanTex = makeCanvasTex("trash_can_ribbed", 64, (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, "#515b6a");
      grad.addColorStop(0.6, "#3b4452");
      grad.addColorStop(1, "#232934");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      // Ribbed vertical flutes
      for (let x = 0; x < s; x += 6) {
        ctx.fillStyle = "rgba(0,0,0,0.28)";
        ctx.fillRect(x, 6, 2, s - 12);
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        ctx.fillRect(x + 2, 6, 1.5, s - 12);
      }
      ctx.fillStyle = "rgba(15, 20, 28, 0.45)";
      ctx.fillRect(0, 0, s, 6);
      ctx.fillRect(0, s - 6, s, 6);
    }, 1, 1);

    const newsBoxTex = makeCanvasTex("news_box_front", 64, (ctx, s) => {
      ctx.fillStyle = "#d4dce8";
      ctx.fillRect(0, 0, s, s);
      // Top header banner strip
      ctx.fillStyle = "rgba(18, 24, 36, 0.72)";
      ctx.fillRect(4, 4, s - 8, 12);
      ctx.fillStyle = "rgba(241, 245, 249, 0.85)";
      ctx.fillRect(10, 8, s - 20, 4);
      // Display glass window showing folded newspaper inside
      ctx.fillStyle = "#1b2432";
      ctx.fillRect(8, 22, s - 16, 26);
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(12, 26, s - 24, 18);
      ctx.fillStyle = "#334155";
      ctx.fillRect(15, 29, s - 30, 3);
      ctx.fillRect(15, 35, 16, 2);
      ctx.fillRect(15, 39, 22, 2);
      // Coin slot & handle
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(14, 52, 36, 6);
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(22, 53.5, 20, 3);
    }, 1, 1);

    // Cached procedural bollard & security panel faceplate textures
    const bollardTex = makeCanvasTex("bollard_body", 64, (ctx, s) => {
      const br = makeLcg(60417);
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0.0, "#5c687a");
      grad.addColorStop(0.5, "#4c5666");
      grad.addColorStop(1.0, "#313844");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      // Subtle vertical rain/scuff streaks
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = `rgba(14, 18, 26, ${0.12 + br() * 0.16})`;
        ctx.fillRect(br() * s, br() * (s * 0.4), 1 + br() * 2.5, s * (0.4 + br() * 0.6));
      }
      // Worn reflective amber warning band near top
      ctx.fillStyle = "#c99a36";
      ctx.fillRect(0, 9, s, 8);
      ctx.fillStyle = "rgba(18, 22, 30, 0.55)";
      ctx.fillRect(0, 8, s, 1.5);
      ctx.fillRect(0, 17, s, 1.5);
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = "rgba(56, 62, 72, 0.55)";
        ctx.fillRect(br() * s, 9 + br() * 8, 2 + br() * 3, 1.5 + br() * 2);
      }
      // Base grime & aggregate speckle
      const bg = ctx.createLinearGradient(0, s - 16, 0, s);
      bg.addColorStop(0, "rgba(10, 12, 16, 0.0)");
      bg.addColorStop(1, "rgba(10, 12, 16, 0.55)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, s - 16, s, 16);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      for (let i = 0; i < 90; i++) ctx.fillRect(br() * s, br() * s, 1.5, 1.5);
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      for (let i = 0; i < 90; i++) ctx.fillRect(br() * s, br() * s, 1.5, 1.5);
    }, 1, 1);

    const secPanelFaceTex = (() => {
      const key = "sec_panel_face_v2";
      if (textureCache.has(key)) return textureCache.get(key);
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 192;
      const ctx = c.getContext("2d");
      // Dark brushed metal faceplate
      ctx.fillStyle = "#18202c";
      ctx.fillRect(0, 0, 128, 192);
      ctx.fillStyle = "rgba(255,255,255,0.03)";
      for (let y = 0; y < 192; y += 3) ctx.fillRect(0, y, 128, 1);
      // Recessed upper screen bay border
      ctx.fillStyle = "#0b1018";
      ctx.fillRect(14, 16, 100, 48);
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 3;
      ctx.strokeRect(14, 16, 100, 48);
      // Numeric keypad recessed tray
      ctx.fillStyle = "#0f1622";
      ctx.fillRect(20, 78, 88, 76);
      ctx.strokeStyle = "#2b3748";
      ctx.lineWidth = 2;
      ctx.strokeRect(20, 78, 88, 76);
      // 3x4 keypad grid
      for (let r = 0; r < 4; r++) {
        for (let col = 0; col < 3; col++) {
          const kx = 28 + col * 26;
          const ky = 84 + r * 17;
          ctx.fillStyle = r === 3 && col === 0 ? "#472c2a" : (r === 3 && col === 2 ? "#213f36" : "#324156");
          ctx.fillRect(kx, ky, 20, 12);
          ctx.fillStyle = "rgba(255,255,255,0.16)";
          ctx.fillRect(kx, ky, 20, 2);
        }
      }
      // Fine lower vent slits
      ctx.fillStyle = "#090d14";
      for (let vy = 166; vy <= 178; vy += 5) ctx.fillRect(26, vy, 76, 2.5);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      textureCache.set(key, tex);
      return tex;
    })();

    const walkwayPaverTex = makeCanvasTex("walkway_paver", 128, (ctx, s) => {
      const wr = makeLcg(55109);
      ctx.fillStyle = "#363f4e";
      ctx.fillRect(0, 0, s, s);
      // Running-bond paver slab seams
      const rows = 4;
      const cols = 2;
      const rowH = s / rows;
      const colW = s / cols;
      for (let r = 0; r < rows; r++) {
        const y0 = r * rowH;
        const offset = (r % 2) * (colW / 2);
        for (let c = -1; c <= cols; c++) {
          const x0 = c * colW + offset;
          const shade = (wr() - 0.5) * 14;
          const rv = Math.round(54 + shade);
          const gv = Math.round(63 + shade);
          const bv = Math.round(78 + shade);
          ctx.fillStyle = `rgb(${rv},${gv},${bv})`;
          ctx.fillRect(x0 + 1, y0 + 1, colW - 2, rowH - 2);
          // Subtle top/left highlight bevel
          ctx.fillStyle = "rgba(255,255,255,0.045)";
          ctx.fillRect(x0 + 1, y0 + 1, colW - 2, 1.5);
          ctx.fillRect(x0 + 1, y0 + 1, 1.5, rowH - 2);
        }
        // Dark mortar seam
        ctx.fillStyle = "rgba(8, 10, 14, 0.44)";
        ctx.fillRect(0, y0, s, 2);
      }
      // Vertical mortar seams
      ctx.fillStyle = "rgba(8, 10, 14, 0.42)";
      for (let r = 0; r < rows; r++) {
        const y0 = r * rowH;
        const offset = (r % 2) * (colW / 2);
        for (let c = 0; c <= cols; c++) {
          const x0 = (c * colW + offset) % s;
          ctx.fillRect(x0, y0, 2, rowH);
        }
      }
      // Edge grime blotches
      for (let i = 0; i < 6; i++) {
        const px = wr() * s, py = wr() * s, pr = 12 + wr() * 18;
        const gg = ctx.createRadialGradient(px, py, 2, px, py, pr);
        gg.addColorStop(0, "rgba(10, 12, 18, 0.28)");
        gg.addColorStop(1, "rgba(10, 12, 18, 0.0)");
        ctx.fillStyle = gg;
        ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
      }
      // Aggregate grain speckle
      ctx.fillStyle = "rgba(255,255,255,0.045)";
      for (let i = 0; i < 220; i++) ctx.fillRect(wr() * s, wr() * s, 2, 2);
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      for (let i = 0; i < 220; i++) ctx.fillRect(wr() * s, wr() * s, 2, 2);
    }, 1, 1);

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
      tex.colorSpace = THREE.SRGBColorSpace;
      textureCache.set(key, tex);
      return tex;
    }

    const sigTexWalk = makeSignalTexture("walk");
    const sigTexWait = makeSignalTexture("wait");
    const sigTexWaitDim = makeSignalTexture("wait_dim");

    // Track disposable objects created per blueprint rebuild
    let cachedBlueprint = null;
    let blueprintDisposables = [];
    let windowPanes = []; // { wall, instId, px, pz, vis }
    let windowPanesBm = null;
    let upperWindowGlassIm = null;
    let upperWindowGlassEntries = []; // { win, idx, hidden }
    let curbStaticCullList = []; // unbatched static curb meshes culled beyond 2400u
    let animatedLights = []; // { x, y, z, color, intensity, distance, kind, phase }
    let vanBeacons = []; // { mesh, phase }
    let signalHeads = []; // { pr, mat }
    let crosswalkWalkIm = null;
    let crosswalkWaitIm = null;
    let crosswalkDualEntries = []; // { pr, idx, lastWalkLit, lastWaitLit }
    let fountainDropIm = null;
    const _sigWalkLitCol = new THREE.Color(0x67e8f9);
    const _sigWalkDimCol = new THREE.Color(0x162630);
    const _sigWaitLitCol = new THREE.Color(0xfb923c);
    const _sigWaitDimCol = new THREE.Color(0x2b1810);
    let flickeringStreetlights = []; // { bulbMat, glowMat, baseGlowOpacity, lightEntry, baseIntensity, seed }
    let flickeringSigns = []; // { mat, haloMat, baseHaloOpacity, seed }
    let fountainAnims = []; // { x, y, r, waterDisc, ripples, droplets, streams }
    let glassCaseSpecs = []; // { id, x, y, w, h, lotId, isElec }
    const vendingMeshes = new Map();
const elevatorMeshes = new Map();
    const vendingLitMat = new THREE.MeshLambertMaterial({ color: 0x10b981, emissive: 0x34d399, emissiveIntensity: 0.95 });
    const vendingEmptyMat = new THREE.MeshLambertMaterial({ color: 0x1e293b, emissive: 0x000000, emissiveIntensity: 0.0 });
    let minimapCache = { bp: null, canvas: null, scale: 1 };
    let minimapMidCache = { bp: null, canvas: null, ctx: null, lastTime: -999, scrollY: -1, revealedCount: -1, hideoutSig: "", lootSig: "" };
    let trackedLotCache = { bp: null, lotId: null, parts: null, center: null };

    function trackDisposable(obj) {
      blueprintDisposables.push(obj);
      return obj;
    }

    function clearGroup(group) {
      while (group.children.length > 0) {
        group.remove(group.children[0]);
      }
    }

    const taperedTrunkGeo = new THREE.CylinderGeometry(0.76, 1.08, 1, 10);

    // Ensure every geometry in batchGeos is indexed for THREE.BatchedMesh compatibility (r188)
    function ensureIndexedGeo(geo) {
      if (!geo || geo.index) return geo;
      const count = geo.attributes && geo.attributes.position ? geo.attributes.position.count : 0;
      if (count <= 0) return geo;
      const idx = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
      for (let i = 0; i < count; i++) idx[i] = i;
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      return geo;
    }

    // Static BatchedMesh batcher (merges shared unit geometries per material with per-object frustum culling)
    const batchGeos = {
      box: ensureIndexedGeo(unitBoxGeo),
      plane: ensureIndexedGeo(unitPlaneGeo),
      cyl: ensureIndexedGeo(unitCylGeo),
      trunk: ensureIndexedGeo(taperedTrunkGeo),
      sphere: ensureIndexedGeo(lowPolySphereGeo),
      cone: ensureIndexedGeo(lowPolyConeGeo),
      dome: ensureIndexedGeo(domeCapGeo),
      oct: ensureIndexedGeo(unitOctGeo)
    };
    const geoKeyByUuid = new Map();
    for (const [k, g] of Object.entries(batchGeos)) {
      if (g && g.uuid) geoKeyByUuid.set(g.uuid, k);
    }
    const staticBatches = new Map();
    const batchPos = new THREE.Vector3();
    const batchQuat = new THREE.Quaternion();
    const batchScale = new THREE.Vector3();
    const batchEuler = new THREE.Euler();

    // --- Shared Ground Elevation Helper (0 on road plane / Hideout, curbH on raised sidewalks & lots) ---
    const RAISED_ZONE_KINDS = new Set([
      "sidewalk", "perimeter_sidewalk", "walkway", "alley", "parking_pad",
      "service_yard", "park", "pond", "water", "wood_bridge", "dead_grass",
      "blank_concrete", "extract", "fence", "floor", "extra_room", "vault"
    ]);
    function pointInPoly2D(px, py, poly) {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0], yi = poly[i][1];
        const xj = poly[j][0], yj = poly[j][1];
        const intersect = ((yi > py) !== (yj > py)) &&
          (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi);
        if (intersect) inside = !inside;
      }
      return inside;
    }
    function getCurbHeight(bp) {
      if (!bp || bp.isHideout) return 0;
      return (window.TF.config && window.TF.config.TUNING && window.TF.config.TUNING.sidewalkCurbHeight) || 0;
    }
    function getGroundHeightAt(bp, x, y) {
      const curbH = getCurbHeight(bp);
      if (curbH <= 0) return 0;
      let raised = bp._raisedZones;
      if (!raised) {
        raised = [];
        const zones = bp.zones || [];
        for (let i = 0; i < zones.length; i++) {
          const z = zones[i];
          if (z && RAISED_ZONE_KINDS.has(z.kind)) raised.push(z);
        }
        bp._raisedZones = raised;
      }
      for (let i = 0; i < raised.length; i++) {
        const z = raised[i];
        if (Array.isArray(z.polygon) && z.polygon.length >= 3) {
          if (pointInPoly2D(x, y, z.polygon)) return curbH;
        } else if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
          return curbH;
        }
      }
      return 0;
    }
    window.TF.getGroundHeightAt = getGroundHeightAt;

    function getActorElevationY(bp, entity) {
      if (entity && typeof entity.elevation === "number" && Number.isFinite(entity.elevation)) {
        return entity.elevation;
      }
      if (window.TF.sim && window.TF.sim.getEntityFloorElevation) {
        const fe = window.TF.sim.getEntityFloorElevation(bp, entity);
        if (fe != null && Number.isFinite(fe)) return fe;
      }
      return getGroundHeightAt(bp, entity ? entity.x : 0, entity ? entity.y : 0);
    }

    let activeBuildY = 0;
    let curbLevelGroup = worldGroup;
    let curbEntityGroup = null;
    function getCurbEntityGroup(curbH) {
      if (!curbEntityGroup) {
        curbEntityGroup = new THREE.Group();
        entityGroup.add(curbEntityGroup);
      }
      curbEntityGroup.position.y = curbH;
      return curbEntityGroup;
    }

    function queueStaticMatrix(geoKey, mat, matrix, renderOrder = 0) {
      const key = `${mat.uuid}_${renderOrder}`;
      let b = staticBatches.get(key);
      if (!b) {
        b = { mat, renderOrder, entries: [], geoKeys: new Set() };
        staticBatches.set(key, b);
      }
      const mc = matrix.clone();
      if (activeBuildY !== 0) mc.elements[13] += activeBuildY;
      b.entries.push({ geoKey, matrix: mc });
      b.geoKeys.add(geoKey);
    }

    function bakeGroupToStaticBatches(group) {
      group.updateMatrixWorld(true);
      const fallback = [];
      group.traverse((child) => {
        if (!child.isMesh || !child.geometry || !child.material) return;
        const geoKey = geoKeyByUuid.get(child.geometry.uuid);
        if (geoKey) {
          queueStaticMatrix(geoKey, child.material, child.matrixWorld, child.renderOrder || 0);
        } else {
          fallback.push(child);
        }
      });
      for (const child of fallback) {
        const clone = new THREE.Mesh(child.geometry, child.material);
        clone.applyMatrix4(child.matrixWorld);
        if (activeBuildY !== 0) clone.position.y += activeBuildY;
        if (child.renderOrder) clone.renderOrder = child.renderOrder;
        worldGroup.add(clone);
      }
    }

    function queueStaticInstance(geoKey, mat, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0, renderOrder = 0) {
      const key = `${mat.uuid}_${renderOrder}`;
      let b = staticBatches.get(key);
      if (!b) {
        b = { mat, renderOrder, entries: [], geoKeys: new Set() };
        staticBatches.set(key, b);
      }
      const m = new THREE.Matrix4();
      batchPos.set(px, py + activeBuildY, pz);
      batchEuler.set(rx, ry, rz);
      batchQuat.setFromEuler(batchEuler);
      batchScale.set(sx, sy, sz);
      m.compose(batchPos, batchQuat, batchScale);
      b.entries.push({ geoKey, matrix: m });
      b.geoKeys.add(geoKey);
    }

    const _mPos = new THREE.Vector3();
    const _mNorm = new THREE.Vector3();
    const _mNormalMat = new THREE.Matrix3();

    function flushStaticBatches() {
      let mergedCount = 0;
      let imFallbackCount = 0;
      for (const b of staticBatches.values()) {
        const count = b.entries.length;
        if (!count) continue;
        // Keep tiny single-geometry buckets on InstancedMesh
        if (b.geoKeys.size === 1 && count <= 4) {
          const onlyGeoKey = b.geoKeys.values().next().value;
          const im = new THREE.InstancedMesh(batchGeos[onlyGeoKey], b.mat, count);
          for (let i = 0; i < count; i++) {
            im.setMatrixAt(i, b.entries[i].matrix);
          }
          im.instanceMatrix.needsUpdate = true;
          im.computeBoundingBox();
          im.computeBoundingSphere();
          im.frustumCulled = true;
          im.matrixAutoUpdate = false;
          im.updateMatrix();
          if (b.renderOrder) im.renderOrder = b.renderOrder;
          worldGroup.add(im);
          trackDisposable(im);
          imFallbackCount++;
          continue;
        }
        // Bake static instances into a single merged BufferGeometry Mesh (0 BatchedMesh.onBeforeRender overhead)
        let totalVerts = 0;
        let totalIdx = 0;
        for (let i = 0; i < count; i++) {
          const g = batchGeos[b.entries[i].geoKey];
          totalVerts += g.attributes.position.count;
          totalIdx += g.index.count;
        }
        const posArr = new Float32Array(totalVerts * 3);
        const normArr = new Float32Array(totalVerts * 3);
        const uvArr = new Float32Array(totalVerts * 2);
        const idxArr = totalVerts > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx);
        let vOff = 0;
        let iOff = 0;
        for (let i = 0; i < count; i++) {
          const e = b.entries[i];
          const g = batchGeos[e.geoKey];
          const srcPos = g.attributes.position;
          const srcNorm = g.attributes.normal;
          const srcUv = g.attributes.uv;
          const srcIdx = g.index;
          const vc = srcPos.count;
          const ic = srcIdx.count;
          const mat4 = e.matrix;
          _mNormalMat.getNormalMatrix(mat4);
          for (let v = 0; v < vc; v++) {
            _mPos.fromBufferAttribute(srcPos, v).applyMatrix4(mat4);
            const p3 = (vOff + v) * 3;
            posArr[p3] = _mPos.x;
            posArr[p3 + 1] = _mPos.y;
            posArr[p3 + 2] = _mPos.z;
            if (srcNorm) {
              _mNorm.fromBufferAttribute(srcNorm, v).applyMatrix3(_mNormalMat).normalize();
              normArr[p3] = _mNorm.x;
              normArr[p3 + 1] = _mNorm.y;
              normArr[p3 + 2] = _mNorm.z;
            }
            const u2 = (vOff + v) * 2;
            if (srcUv) {
              uvArr[u2] = srcUv.getX(v);
              uvArr[u2 + 1] = srcUv.getY(v);
            }
          }
          const flip = mat4.determinant() < 0;
          if (flip) {
            for (let k = 0; k < ic; k += 3) {
              idxArr[iOff + k] = vOff + srcIdx.getX(k);
              idxArr[iOff + k + 1] = vOff + srcIdx.getX(k + 2);
              idxArr[iOff + k + 2] = vOff + srcIdx.getX(k + 1);
            }
          } else {
            for (let k = 0; k < ic; k++) {
              idxArr[iOff + k] = vOff + srcIdx.getX(k);
            }
          }
          vOff += vc;
          iOff += ic;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
        geo.setAttribute("normal", new THREE.BufferAttribute(normArr, 3));
        geo.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));
        geo.setIndex(new THREE.BufferAttribute(idxArr, 1));
        geo.computeBoundingBox();
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, b.mat);
        mesh.frustumCulled = true;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        if (b.renderOrder) mesh.renderOrder = b.renderOrder;
        worldGroup.add(mesh);
        trackDisposable(geo);
        mergedCount++;
      }
      window.TF._lastStaticBatchSplit = { batchedMesh: 0, instancedSmall: imFallbackCount, mergedStatic: mergedCount };
      staticBatches.clear();
    }

    // World-space UV merged static geometry batcher (walls, headers, pillars, floors, hedges, perimeter)
    const worldBatches = new Map();

    function pushWorldQuad(mat, p0, p1, p2, p3, nx, ny, nz, u0, v0, u1, v1, u2, v2, u3, v3, renderOrder = 0) {
      const key = `${mat.uuid}_${renderOrder}`;
      let b = worldBatches.get(key);
      if (!b) {
        b = { mat, renderOrder, pos: [], norm: [], uv: [], idx: [] };
        worldBatches.set(key, b);
      }
      const base = b.pos.length / 3;
      b.pos.push(
        p0[0], p0[1], p0[2],
        p1[0], p1[1], p1[2],
        p2[0], p2[1], p2[2],
        p3[0], p3[1], p3[2]
      );
      b.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
      b.uv.push(u0, v0, u1, v1, u2, v2, u3, v3);
      b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }

    function pushWorldTri(mat, p0, p1, p2, nx, ny, nz, u0, v0, u1, v1, u2, v2, renderOrder = 0) {
      const key = `${mat.uuid}_${renderOrder}`;
      let b = worldBatches.get(key);
      if (!b) {
        b = { mat, renderOrder, pos: [], norm: [], uv: [], idx: [] };
        worldBatches.set(key, b);
      }
      const base = b.pos.length / 3;
      b.pos.push(
        p0[0], p0[1], p0[2],
        p1[0], p1[1], p1[2],
        p2[0], p2[1], p2[2]
      );
      b.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
      b.uv.push(u0, v0, u1, v1, u2, v2);
      b.idx.push(base, base + 1, base + 2);
    }

    function queueWorldBox(x, y0, z, w, h, d, mats, tileU = 64, tileV = 64, renderOrder = 0) {
      if (w <= 0 || h <= 0 || d <= 0) return;
      const x1 = x + w;
      const y0A = y0 + activeBuildY;
      const y1 = y0A + h;
      const z1 = z + d;
      const isMap = mats && typeof mats === "object" && !mats.isMaterial;
      const mDef = isMap ? mats.default : mats;
      const mPz = isMap ? (mats.pz || mDef) : mDef;
      const mNz = isMap ? (mats.nz || mDef) : mDef;
      const mPx = isMap ? (mats.px || mDef) : mDef;
      const mNx = isMap ? (mats.nx || mDef) : mDef;
      const mPy = isMap ? (mats.py || mDef) : mDef;
      const mNy = isMap ? (mats.ny || mDef) : mDef;
      const tu = tileU || 64;
      const tv = tileV || 64;

      // +Z (South)
      if (mPz) pushWorldQuad(mPz, [x, y0A, z1], [x1, y0A, z1], [x1, y1, z1], [x, y1, z1], 0, 0, 1, x / tu, y0 / tv, x1 / tu, y0 / tv, x1 / tu, y1 / tv, x / tu, y1 / tv, renderOrder);
      // -Z (North)
      if (mNz) pushWorldQuad(mNz, [x1, y0A, z], [x, y0A, z], [x, y1, z], [x1, y1, z], 0, 0, -1, x1 / tu, y0 / tv, x / tu, y0 / tv, x / tu, y1 / tv, x1 / tu, y1 / tv, renderOrder);
      // +X (East)
      if (mPx) pushWorldQuad(mPx, [x1, y0A, z1], [x1, y0A, z], [x1, y1, z], [x1, y1, z1], 1, 0, 0, z1 / tu, y0 / tv, z / tu, y0 / tv, z / tu, y1 / tv, z1 / tu, y1 / tv, renderOrder);
      // -X (West)
      if (mNx) pushWorldQuad(mNx, [x, y0A, z], [x, y0A, z1], [x, y1, z1], [x, y1, z], -1, 0, 0, z / tu, y0 / tv, z1 / tu, y0 / tv, z1 / tu, y1 / tv, z / tu, y1 / tv, renderOrder);
      // +Y (Top)
      if (mPy) pushWorldQuad(mPy, [x, y1, z1], [x1, y1, z1], [x1, y1, z], [x, y1, z], 0, 1, 0, x / tu, z1 / tv, x1 / tu, z1 / tv, x1 / tu, z / tv, x / tu, z / tv, renderOrder);
      // -Y (Bottom — skip when resting on ground to save triangles)
      if (mNy && y0 > 0.1) pushWorldQuad(mNy, [x, y0A, z], [x1, y0A, z], [x1, y0A, z1], [x, y0A, z1], 0, -1, 0, x / tu, z / tv, x1 / tu, z / tv, x1 / tu, z1 / tv, x / tu, z1 / tv, renderOrder);
    }

    function queueWorldFloor(x, z, w, d, yElev, mat, tileSize = 64, renderOrder = 0) {
      if (w <= 0 || d <= 0) return;
      const x1 = x + w;
      const z1 = z + d;
      const ts = tileSize || 64;
      const yA = yElev + activeBuildY;
      pushWorldQuad(
        mat,
        [x, yA, z1], [x1, yA, z1], [x1, yA, z], [x, yA, z],
        0, 1, 0,
        x / ts, z1 / ts, x1 / ts, z1 / ts, x1 / ts, z / ts, x / ts, z / ts,
        renderOrder
      );
    }

    function queueWorldCeiling(x, z, w, d, yElev, mat, tileSize = 56, renderOrder = 0) {
      if (w <= 0 || d <= 0) return;
      const x1 = x + w;
      const z1 = z + d;
      const ts = tileSize || 56;
      const yA = yElev + activeBuildY;
      pushWorldQuad(
        mat,
        [x, yA, z], [x1, yA, z], [x1, yA, z1], [x, yA, z1],
        0, -1, 0,
        x / ts, z / ts, x1 / ts, z / ts, x1 / ts, z1 / ts, x / ts, z1 / ts,
        renderOrder
      );
    }

    function queueWorldPolyFloor(pts, yElev, mat, tileSize = 64, renderOrder = 0) {
      if (!Array.isArray(pts) || pts.length < 3) return;
      const ts = tileSize || 64;
      const yA = yElev + activeBuildY;
      const key = `${mat.uuid}_${renderOrder}`;
      let b = worldBatches.get(key);
      if (!b) {
        b = { mat, renderOrder, pos: [], norm: [], uv: [], idx: [] };
        worldBatches.set(key, b);
      }
      const p0 = pts[0];
      for (let i = 1; i < pts.length - 1; i++) {
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const dx1 = p1[0] - p0[0], dz1 = p1[1] - p0[1];
        const dx2 = p2[0] - p0[0], dz2 = p2[1] - p0[1];
        const ny = dz1 * dx2 - dx1 * dz2;
        const tri = ny >= 0 ? [p0, p1, p2] : [p0, p2, p1];
        const base = b.pos.length / 3;
        for (let k = 0; k < 3; k++) {
          const px = tri[k][0];
          const pz = tri[k][1];
          b.pos.push(px, yA, pz);
          b.norm.push(0, 1, 0);
          b.uv.push(px / ts, pz / ts);
        }
        b.idx.push(base, base + 1, base + 2);
      }
    }

    function queueOrientedBox(x1, z1, x2, z2, y0, h, thick, mat, tileU = 96, tileV = 96, renderOrder = 0) {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 1e-4 || h <= 0 || thick <= 0) return;
      const tx = dx / len;
      const tz = dz / len;
      // (t) x (n) = +Y when n = (tz, -tx)
      const nx = tz;
      const nz = -tx;
      const ht = thick * 0.5;
      const y0A = y0 + activeBuildY;
      const y1 = y0A + h;
      const tu = tileU || 96;
      const tv = tileV || 96;

      const aFx = x1 - nx * ht, aFz = z1 - nz * ht;
      const bFx = x2 - nx * ht, bFz = z2 - nz * ht;
      const aBx = x1 + nx * ht, aBz = z1 + nz * ht;
      const bBx = x2 + nx * ht, bBz = z2 + nz * ht;

      // -n side
      pushWorldQuad(mat, [aFx, y0A, aFz], [bFx, y0A, bFz], [bFx, y1, bFz], [aFx, y1, aFz], -nx, 0, -nz, 0, y0 / tv, len / tu, y0 / tv, len / tu, y1 / tv, 0, y1 / tv, renderOrder);
      // +n side
      pushWorldQuad(mat, [bBx, y0A, bBz], [aBx, y0A, aBz], [aBx, y1, aBz], [bBx, y1, bBz], nx, 0, nz, 0, y0 / tv, len / tu, y0 / tv, len / tu, y1 / tv, 0, y1 / tv, renderOrder);
      // -t cap
      pushWorldQuad(mat, [aBx, y0A, aBz], [aFx, y0A, aFz], [aFx, y1, aFz], [aBx, y1, aBz], -tx, 0, -tz, 0, y0 / tv, thick / tu, y0 / tv, thick / tu, y1 / tv, 0, y1 / tv, renderOrder);
      // +t cap
      pushWorldQuad(mat, [bFx, y0A, bFz], [bBx, y0A, bBz], [bBx, y1, bBz], [bFx, y1, bFz], tx, 0, tz, 0, y0 / tv, thick / tu, y0 / tv, thick / tu, y1 / tv, 0, y1 / tv, renderOrder);
      // +Y top
      pushWorldQuad(mat, [aFx, y1, aFz], [bFx, y1, bFz], [bBx, y1, bBz], [aBx, y1, aBz], 0, 1, 0, 0, 0, len / tu, 0, len / tu, thick / tv, 0, thick / tv, renderOrder);
    }

    // Batched merged decal geometry builder (renders all decals in ~2 draw calls)
    const decalBatches = new Map();
    const _decVec = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const _decNorm = new THREE.Vector3();
    const _decEuler = new THREE.Euler();
    const _decQuat = new THREE.Quaternion();
    const _decColor = new THREE.Color();

    function pushDecalQuad(mat, spriteKey, px, py, pz, w, h, rx = 0, ry = 0, rz = 0, tintHex = 0xffffff, renderOrder = 1) {
      const uv = DECAL_ATLAS_RECTS[spriteKey];
      if (!uv) return;
      const key = `${mat.uuid}_${renderOrder}`;
      let b = decalBatches.get(key);
      if (!b) {
        b = { mat, renderOrder, pos: [], norm: [], uv: [], col: [], idx: [] };
        decalBatches.set(key, b);
      }
      _decEuler.set(rx, ry, rz, "YXZ");
      _decQuat.setFromEuler(_decEuler);
      _decNorm.set(0, 0, 1).applyQuaternion(_decQuat);
      _decColor.setHex(tintHex);
      const hw = w * 0.5;
      const hh = h * 0.5;
      _decVec[0].set(-hw, -hh, 0).applyQuaternion(_decQuat);
      _decVec[1].set(hw, -hh, 0).applyQuaternion(_decQuat);
      _decVec[2].set(hw, hh, 0).applyQuaternion(_decQuat);
      _decVec[3].set(-hw, hh, 0).applyQuaternion(_decQuat);
      const base = b.pos.length / 3;
      const pyA = py + activeBuildY;
      for (let i = 0; i < 4; i++) {
        b.pos.push(px + _decVec[i].x, pyA + _decVec[i].y, pz + _decVec[i].z);
        b.norm.push(_decNorm.x, _decNorm.y, _decNorm.z);
        b.col.push(_decColor.r, _decColor.g, _decColor.b);
      }
      b.uv.push(uv.u0, uv.v0, uv.u1, uv.v0, uv.u1, uv.v1, uv.u0, uv.v1);
      b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }

    function flushWorldBatches() {
      for (const b of worldBatches.values()) {
        if (!b.idx.length) continue;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
        geo.setAttribute("normal", new THREE.Float32BufferAttribute(b.norm, 3));
        geo.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
        geo.setIndex(b.idx);
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, b.mat);
        if (b.mat && b.mat.userData && b.mat.userData.noFrustumCull) {
          mesh.frustumCulled = false;
        }
        if (b.renderOrder) mesh.renderOrder = b.renderOrder;
        worldGroup.add(mesh);
        trackDisposable(geo);
      }
      worldBatches.clear();
    }

    function flushDecalBatches() {
      let drawCalls = 0;
      for (const b of decalBatches.values()) {
        if (!b.idx.length) continue;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
        geo.setAttribute("normal", new THREE.Float32BufferAttribute(b.norm, 3));
        geo.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
        geo.setAttribute("color", new THREE.Float32BufferAttribute(b.col, 3));
        geo.setIndex(b.idx);
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, b.mat);
        mesh.renderOrder = b.renderOrder;
        mesh.frustumCulled = false;
        worldGroup.add(mesh);
        trackDisposable(geo);
        drawCalls++;
      }
      decalBatches.clear();
      return drawCalls;
    }

    // Single-draw-call merged contact shadow batch (trees, benches, display units, filler furniture, street clutter)
    let contactShadowBatch = { pos: [], norm: [], uv: [], idx: [] };
    let _contactShadowCount = 0;

    function pushContactShadow(cx, cz, w, d, yElev = 0.32) {
      if (w <= 0 || d <= 0) return;
      const hw = w * 0.5;
      const hd = d * 0.5;
      const yA = yElev + activeBuildY;
      const b = contactShadowBatch;
      const base = b.pos.length / 3;
      b.pos.push(
        cx - hw, yA, cz + hd,
        cx + hw, yA, cz + hd,
        cx + hw, yA, cz - hd,
        cx - hw, yA, cz - hd
      );
      b.norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      b.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      _contactShadowCount++;
    }

    function flushContactShadows() {
      const b = contactShadowBatch;
      if (!b.idx.length) return 0;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(b.norm, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx);
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, contactShadowMat);
      mesh.renderOrder = 1;
      mesh.frustumCulled = false;
      worldGroup.add(mesh);
      trackDisposable(geo);
      contactShadowBatch = { pos: [], norm: [], uv: [], idx: [] };
      return 1;
    }

    function clearBlueprintScene() {
      staticBatches.clear();
      worldBatches.clear();
      decalBatches.clear();
      contactShadowBatch = { pos: [], norm: [], uv: [], idx: [] };
      _contactShadowCount = 0;
      clearGroup(worldGroup);
      for (const d of blueprintDisposables) {
        if (d && typeof d.dispose === "function") d.dispose();
      }
      blueprintDisposables = [];
      windowPanes = [];
      windowPanesBm = null;
      upperWindowGlassIm = null;
      upperWindowGlassEntries = [];
      curbStaticCullList = [];
      animatedLights = [];
      vanBeacons = [];
      signalHeads = [];
      crosswalkWalkIm = null;
      crosswalkWaitIm = null;
      crosswalkDualEntries = [];
      fountainDropIm = null;
      flickeringStreetlights = [];
      flickeringSigns = [];
      emissiveSigns = [];
      uplightWashes = [];
      skylineRingMats = [];
      lastSkylineCount = 0;
      worldAsphaltMat = null;
      worldRoadSurfaceMaps = null;
      lastRoadSurfaceState = "";
      worldGroundSurfaces = [];
      worldIndoorRects = [];
      lastWetness = -1;
      lastSnowCover = -1;
      fountainAnims = [];
      glassCaseSpecs = [];
      vendingMeshes.clear();
      minimapCache = { bp: null, canvas: null, scale: 1 };
      minimapMidCache = { bp: null, canvas: null, ctx: null, lastTime: -999, scrollY: -1, revealedCount: -1, hideoutSig: "", lootSig: "" };
      trackedLotCache = { bp: null, lotId: null, parts: null, center: null };
      lastGlassShardKey = "";
      if (smokePoolIm) { smokePoolIm.visible = false; smokePoolIm.count = 0; }
      if (tracerRedIm) { tracerRedIm.visible = false; tracerRedIm.count = 0; }
      if (tracerGoldIm) { tracerGoldIm.visible = false; tracerGoldIm.count = 0; }
      if (glassShardIm) { glassShardIm.visible = false; glassShardIm.count = 0; }
      for (let i = 0; i < noiseRingPool.length; i++) noiseRingPool[i].visible = false;
      activeBuildY = 0;
      curbLevelGroup = worldGroup;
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
      bank: { ext: 0x768096, int: 0x8692a8, accent: "#f5b942", signBg: "#1e293b" },
      jewelry: { ext: 0x7a628c, int: 0x8d74a0, accent: "#f472b6", signBg: "#2e1a36" },
      electronics: { ext: 0x5c7592, int: 0x6d88a8, accent: "#38bdf8", signBg: "#0f172a" },
      pawn_shop: { ext: 0x85705c, int: 0x96806b, accent: "#eab308", signBg: "#271f17" },
      corner_store: { ext: 0x6f7d94, int: 0x8090a8, accent: "#4ade80", signBg: "#182230" },
      atm_plaza: { ext: 0x667b96, int: 0x788eab, accent: "#38bdf8", signBg: "#132030" },
      restaurant: { ext: 0x8c645a, int: 0x9c7468, accent: "#fb923c", signBg: "#291512" },
      gas_station: { ext: 0x707e90, int: 0x8291a6, accent: "#ef4444", signBg: "#1a1f2e" },
      liquor_store: { ext: 0x6c587d, int: 0x7e6890, accent: "#f59e0b", signBg: "#1b1126" },
      residential_home: { ext: 0x8ea0b5, int: 0xe8dfd1, accent: "#d97706", signBg: "#332920" },
      fence_alley: { ext: 0x6e7787, int: 0x7c8696, accent: "#34d399", signBg: "#0f1f1a" },
      extract_lot: { ext: 0x6e7787, int: 0x7c8696, accent: "#f5b942", signBg: "#261f10" }
    };

    const DESK_STYLES = {
      bank: { top: 0x5b5563, trim: 0xf5b942, body: 0x2c2834 },
      jewelry: { top: 0x4c2c42, trim: 0xf472b6, body: 0x2d1827 },
      pawn: { top: 0x4a3728, trim: 0xeab308, body: 0x2c2017 },
      tech: { top: 0x1e293b, trim: 0x38bdf8, body: 0x0f172a },
      register: { top: 0x5c4033, trim: 0xa1887f, body: 0x3e2723 },
      reception: { top: 0x3b475a, trim: 0x94a3b8, body: 0x1e293b },
      restaurant: { top: 0x6e4730, trim: 0xfb923c, body: 0x3b2418 },
      gas_station: { top: 0x334155, trim: 0xef4444, body: 0x1e293b },
      liquor: { top: 0x3f2e24, trim: 0xf59e0b, body: 0x1f1612 }
    };

    function getLotWallHeight(lot) {
      if (!lot) return 92;
      if (lot.type === "hideout_tent") return 58;
      if (lot.type === "hideout_rv") return lot.variant === "luxury_rv" ? 84 : 74;
      if (lot.type === "hideout_shed") return 84;
      if (lot.type === "residential_home") return 78;
      if (lot.type === "bank" || (lot.tileCount || 1) >= 2 || (lot.spanW || 1) > 1 || (lot.spanH || 1) > 1) return 112;
      return 92;
    }

    function getInteriorWallHeight(lot, w) {
      const h = getLotWallHeight(lot);
      if (lot && lot.hasUpperFloor && lot.upperFloorRect && w) {
        const ur = lot.upperFloorRect;
        const cx = w.x + (w.w || 0) * 0.5;
        const cy = w.y + (w.h || 0) * 0.5;
        // Interior walls strictly inside upperFloorRect stop 0.6u below the 2F structural slab underside (topY - 4.0)
        const strictlyInside = cx > ur.x + 12 && cx < ur.x + ur.w - 12 && cy > ur.y + 12 && cy < ur.y + ur.h - 12;
        if (strictlyInside) return Math.max(12, (lot.storyHeight || h) - 4.6);
      }
      return h;
    }

    function getLotAccent(lot) {
      const info = lot && BUILDING_WALL_COLORS[lot.type];
      return info ? info : { ext: 0x384152, int: 0x475569, accent: "#f5b942", signBg: "#111827" };
    }

    function hashLotSeed(lot) {
      const s = `${lot ? (lot.id || "") : ""}|${lot ? (lot.label || "") : ""}`;
      let h = 2166136261 >>> 0;
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
      }
      return h;
    }

    function getLotTier(lot) {
      if (lot && (lot.tier === 1 || lot.tier === 2 || lot.tier === 3)) return lot.tier;
      if (!lot) return 1;
      if (lot.type === "bank") return 3;
      if (lot.type === "electronics" || lot.type === "jewelry" || lot.type === "pawn_shop" || lot.type === "liquor_store") return 2;
      return 1;
    }

    function getLotExteriorMat(lot) {
      if (lot && lot.type === "residential_home") {
        const v = lot.variant || "cottage_blue";
        if (v === "craftsman_sage") return getSimpleMat("ext_res_sage", 0x7c947c, { map: extResShingleTex, roughness: 0.9 });
        if (v === "brick_ranch") return getSimpleMat("ext_res_brick", 0xb8765e, { map: extResPaintedBrickTex, roughness: 0.92 });
        return getSimpleMat("ext_res_blue", 0x7c93ab, { map: extResClapboardTex, roughness: 0.88 });
      }
      const palette = getLotAccent(lot);
      const tier = getLotTier(lot);
      const pool = EXT_WALL_POOLS[tier] || EXT_WALL_POOLS[1];
      const pick = pool[hashLotSeed(lot) % pool.length];
      return getSimpleMat(`ext_${lot ? lot.type : "gen"}_${pick.key}`, palette.ext, { map: pick.tex });
    }

    function getLotInteriorMat(lot, isBackroom = false) {
      if (lot && lot.type === "residential_home") {
        return getSimpleMat("int_res_drywall", 0xe8dfd1, { map: INT_WALL_TEXTURES.drywall, roughness: 0.92 });
      }
      const palette = getLotAccent(lot);
      let texKey = "drywall";
      if (isBackroom) {
        texKey = "cinderblock";
      } else if (lot) {
        if (lot.type === "pawn_shop" || lot.type === "restaurant") texKey = "woodpanel";
        else if (lot.type === "liquor_store") texKey = (hashLotSeed(lot) % 2 === 0) ? "woodpanel" : "wainscot";
        else if (lot.type === "gas_station") texKey = "drywall";
        else if (lot.type === "bank" || lot.type === "jewelry" || lot.type === "electronics") texKey = "wainscot";
        else if (lot.type === "atm_plaza") texKey = (hashLotSeed(lot) % 2 === 0) ? "cinderblock" : "wainscot";
        else if (lot.type === "corner_store") texKey = (hashLotSeed(lot) % 3 === 0) ? "cinderblock" : "drywall";
        else texKey = "drywall";
      }
      return getSimpleMat(`int_${lot ? lot.type : "gen"}_${texKey}`, palette.int, { map: INT_WALL_TEXTURES[texKey] });
    }

    function getLotBuildingRects(lot) {
      if (!lot) return [];
      if (Array.isArray(lot.buildingParts) && lot.buildingParts.length) {
        return lot.buildingParts;
      }
      const out = [];
      if (lot.buildingRect) out.push(lot.buildingRect);
      if (lot.extraRect) out.push(lot.extraRect);
      return out;
    }

    function makeWallFaceMats(extMat, intMat, lot, x, y, w, h, forcedExtSide = null) {
      if (!lot || !lot.isIndoor) return extMat;
      const rects = getLotBuildingRects(lot);
      if (!rects.length && !forcedExtSide) return intMat;
      const ptInAny = (px, py) => {
        for (let i = 0; i < rects.length; i++) {
          const o = rects[i];
          if (px > o.x + 0.5 && px < o.x + o.w - 0.5 && py > o.y + 0.5 && py < o.y + o.h - 0.5) return true;
        }
        return false;
      };
      let isN = forcedExtSide === "N";
      let isS = forcedExtSide === "S";
      let isW = forcedExtSide === "W";
      let isE = forcedExtSide === "E";
      const midX = x + w * 0.5;
      const midZ = y + h * 0.5;
      // Footprint-membership outside-air check (handles concave L/T/annex elbows)
      if (!ptInAny(midX, y - 4) && ptInAny(midX, y + h + 4)) isN = true;
      if (!ptInAny(midX, y + h + 4) && ptInAny(midX, y - 4)) isS = true;
      if (!ptInAny(x - 4, midZ) && ptInAny(x + w + 4, midZ)) isW = true;
      if (!ptInAny(x + w + 4, midZ) && ptInAny(x - 4, midZ)) isE = true;
      // Union with rect-edge check so corner end-caps on buildingParts also classify accurately
      for (const rr of rects) {
        const overlapX = x + w > rr.x - 2 && x < rr.x + rr.w + 2;
        const overlapZ = y + h > rr.y - 2 && y < rr.y + rr.h + 2;
        if (overlapX && Math.abs(y - rr.y) < 1.5 && !ptInAny(midX, rr.y - 4)) isN = true;
        if (overlapX && Math.abs(y + h - (rr.y + rr.h)) < 1.5 && !ptInAny(midX, rr.y + rr.h + 4)) isS = true;
        if (overlapZ && Math.abs(x - rr.x) < 1.5 && !ptInAny(rr.x - 4, midZ)) isW = true;
        if (overlapZ && Math.abs(x + w - (rr.x + rr.w)) < 1.5 && !ptInAny(rr.x + rr.w + 4, midZ)) isE = true;
      }
      if (!isN && !isS && !isW && !isE) return intMat;
      return {
        default: intMat,
        nz: isN ? extMat : intMat,
        pz: isS ? extMat : intMat,
        nx: isW ? extMat : intMat,
        px: isE ? extMat : intMat,
        py: extMat,
        ny: intMat
      };
    }

    function getExteriorDecalSide(lot, w) {
      const rects = getLotBuildingRects(lot);
      const ptInOther = (px, py, selfR) => {
        for (let i = 0; i < rects.length; i++) {
          const o = rects[i];
          if (o === selfR) continue;
          if (px > o.x && px < o.x + o.w && py > o.y && py < o.y + o.h) return true;
        }
        return false;
      };
      const midX = w.x + w.w * 0.5;
      const midZ = w.y + w.h * 0.5;
      for (const rr of rects) {
        if (w.w >= w.h) {
          const overlapX = w.x + w.w > rr.x - 1 && w.x < rr.x + rr.w + 1;
          if (overlapX && Math.abs(w.y - rr.y) < 1.5 && !ptInOther(midX, rr.y - 4, rr)) return "N";
          if (overlapX && Math.abs(w.y + w.h - (rr.y + rr.h)) < 1.5 && !ptInOther(midX, rr.y + rr.h + 4, rr)) return "S";
        } else {
          const overlapZ = w.y + w.h > rr.y - 1 && w.y < rr.y + rr.h + 1;
          if (overlapZ && Math.abs(w.x - rr.x) < 1.5 && !ptInOther(rr.x - 4, midZ, rr)) return "W";
          if (overlapZ && Math.abs(w.x + w.w - (rr.x + rr.w)) < 1.5 && !ptInOther(rr.x + rr.w + 4, midZ, rr)) return "E";
        }
      }
      return null;
    }

    function findLotAt(lots, x, y, lotId) {
      if (lotId) {
        for (let i = 0; i < lots.length; i++) {
          if (lots[i].id === lotId) return lots[i];
        }
      }
      for (let i = 0; i < lots.length; i++) {
        const l = lots[i];
        const parts = getLotBuildingRects(l);
        for (let j = 0; j < parts.length; j++) {
          const b = parts[j];
          if (b && x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4) {
            return l;
          }
        }
      }
      for (let i = 0; i < lots.length; i++) {
        const l = lots[i];
        const sRects = Array.isArray(l.sidewalkRects) && l.sidewalkRects.length
          ? l.sidewalkRects
          : (l.rect ? [l.rect] : []);
        for (let j = 0; j < sRects.length; j++) {
          const r = sRects[j];
          if (r && x >= r.x - 4 && x <= r.x + r.w + 4 && y >= r.y - 4 && y <= r.y + r.h + 4) {
            return l;
          }
        }
      }
      return null;
    }

    // --- 3D Static World Builder ---
    function buildWorldScene(bp, opts = {}) {
      clearBlueprintScene();
      cachedBlueprint = bp;
      const curbH = getCurbHeight(bp);
      activeBuildY = 0;
      curbLevelGroup = new THREE.Group();
      curbLevelGroup.position.y = curbH;
      worldGroup.add(curbLevelGroup);
      const curbEdgeMat = getSimpleMat("curbEdge", 0x4b5563, { roughness: 0.92 });
      let _buildingDecalCount = 0;
      let _perimeterDecalCount = 0;
      let _largeDecalCount = 0;
      let _megaDecalCount = 0;
      let _interiorDecalCount = 0;
      let _roadDecalCount = 0;
      let _skylineCount = 0;

      // Precompute doorway centers & building/window walls for interior decal edge-margin clipping checks
      const allDoorCenters = [];
      for (const l of bp.lots || []) {
        if (l.doors) {
          for (const d of l.doors) allDoorCenters.push({ x: d.x, y: d.y });
        }
      }
      for (const ld of bp.lockedDoors || []) allDoorCenters.push({ x: ld.x + ld.w / 2, y: ld.y + ld.h / 2 });
      for (const id of bp.interiorDoors || []) allDoorCenters.push({ x: id.x, y: id.y });
      const solidStructWalls = (bp.walls || []).filter((ww) => ww.kind === "building" || ww.kind === "window");

      const worldW = bp.world.width;
      const worldH = bp.world.height;
      const maxWorldDim = Math.max(worldW, worldH);
      const targetFar = (!bp.isHideout && maxWorldDim > 6088)
        ? Math.max(9600, Math.round(Math.hypot(worldW, worldH) + 3400))
        : 9600;
      if (camera.far !== targetFar) {
        camera.far = targetFar;
        camera.updateProjectionMatrix();
      }
      const lotsById = new Map();
      for (const l of bp.lots || []) {
        lotsById.set(l.id, l);
        const isShelter = l.type === "hideout_rv" || l.type === "hideout_tent" || l.type === "hideout_shed";
        if (l.isIndoor || isShelter) {
          const rects = getLotBuildingRects(l);
          for (let ri = 0; ri < rects.length; ri++) {
            const rr = rects[ri];
            if (!rr) continue;
            worldIndoorRects.push({
              x0: rr.x - 4,
              x1: rr.x + rr.w + 4,
              z0: rr.y - 4,
              z1: rr.y + rr.h + 4
            });
          }
        }
      }
      // Register overhead fuel canopies for rain/snow culling beneath canopy roofs
      for (const c of bp.fuelCanopies || []) {
        worldIndoorRects.push({
          x0: c.x,
          x1: c.x + c.w,
          z0: c.y,
          z1: c.y + c.h
        });
      }

      // Background base slab
      const baseColor = bp.isHideout ? 0x09110c : 0x06080d;
      const baseMat = getSimpleMat("worldBase", baseColor);
      addFlatRect(worldGroup, -400, -400, worldW + 800, worldH + 800, -0.4, baseMat);

      // Exterior & interior zones (layer stack: base -0.4 < perimeter_sidewalk 0.0 < road 0.08 < dashes 0.13 < crosswalks 0.14 < sidewalk 0.22)
      const roadZone = (bp.zones || []).find((z) => z.kind === "road");
      const roadRepeatW = roadZone ? roadZone.w : 1024;
      const roadRepeatH = roadZone ? roadZone.h : 1024;

      const isFreeformCity = Boolean(bp.world && bp.world.cityShape === "freeform");
      function cloneRoadTex(baseTex) {
        const tex = trackDisposable(baseTex.clone());
        tex.colorSpace = baseTex.colorSpace;
        tex.needsUpdate = true;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        if (isFreeformCity) {
          tex.repeat.set(1, 1);
        } else {
          tex.repeat.set(Math.max(1, roadRepeatW / 144), Math.max(1, roadRepeatH / 144));
        }
        return tex;
      }

      // 1. Dry asphalt: clean matte aggregate with subtle longitudinal wear (zero dark puddle spots)
      const dryAlbedoBase = makeCanvasTex("asphalt_dry_albedo_256", 256, (ctx, s) => {
        const ar = makeLcg(91827);
        ctx.fillStyle = "#262b35";
        ctx.fillRect(0, 0, s, s);
        // Faint longitudinal tire-lane wear bands
        ctx.fillStyle = "rgba(15, 18, 24, 0.10)";
        ctx.fillRect(s * 0.16, 0, s * 0.19, s);
        ctx.fillRect(s * 0.65, 0, s * 0.19, s);
        // Subtle centerline/seam tone variation
        ctx.fillStyle = "rgba(48, 54, 66, 0.08)";
        ctx.fillRect(s * 0.46, 0, s * 0.08, s);
        // Fine aggregate grain speckle
        ctx.fillStyle = "rgba(210, 220, 235, 0.045)";
        for (let i = 0; i < 950; i++) ctx.fillRect(ar() * s, ar() * s, 2, 2);
        ctx.fillStyle = "rgba(0, 0, 0, 0.20)";
        for (let i = 0; i < 750; i++) ctx.fillRect(ar() * s, ar() * s, 2, 2);
        // Subtle hairline cracks
        ctx.strokeStyle = "rgba(10, 12, 16, 0.34)";
        ctx.lineWidth = 1.0;
        for (let i = 0; i < 4; i++) {
          let cx = ar() * s;
          let cy = ar() * s;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          for (let k = 0; k < 5; k++) {
            cx += (ar() - 0.5) * 28;
            cy += (ar() - 0.5) * 28;
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }
      });
      const dryRoughBase = makeCanvasTex("asphalt_dry_rough_256", 256, (ctx, s) => {
        const qr = makeLcg(55109);
        ctx.fillStyle = "rgb(236,236,236)";
        ctx.fillRect(0, 0, s, s);
        // Matte uniform micro-grain only (zero dark glossy spots)
        for (let i = 0; i < 850; i++) {
          const v = 226 + Math.floor(qr() * 25);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(qr() * s, qr() * s, 3, 3);
        }
      }, 1, 1, true);

      // 2. Wet asphalt: darkened rain-slicked surface with soft elongated sheen bands (zero circular polka-dots)
      const wetAlbedoBase = makeCanvasTex("asphalt_wet_albedo_256", 256, (ctx, s) => {
        const ar = makeLcg(31415);
        ctx.fillStyle = "#151a24";
        ctx.fillRect(0, 0, s, s);
        // Broad soft longitudinal drainage & tire-lane sheen variation
        for (let i = 0; i < 6; i++) {
          const bx = ar() * s;
          const bw = 34 + ar() * 52;
          const g = ctx.createLinearGradient(bx - bw, 0, bx + bw, 0);
          g.addColorStop(0, "rgba(6, 9, 14, 0.0)");
          g.addColorStop(0.5, i % 2 === 0 ? "rgba(6, 9, 14, 0.16)" : "rgba(38, 52, 74, 0.12)");
          g.addColorStop(1, "rgba(6, 9, 14, 0.0)");
          ctx.fillStyle = g;
          ctx.fillRect(bx - bw, 0, bw * 2, s);
        }
        // Subtle elongated tire lanes
        ctx.fillStyle = "rgba(8, 12, 18, 0.18)";
        ctx.fillRect(s * 0.17, 0, s * 0.17, s);
        ctx.fillRect(s * 0.66, 0, s * 0.17, s);
        // Micro-aggregate speckle
        ctx.fillStyle = "rgba(180, 200, 224, 0.04)";
        for (let i = 0; i < 700; i++) ctx.fillRect(ar() * s, ar() * s, 2, 2);
        ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
        for (let i = 0; i < 600; i++) ctx.fillRect(ar() * s, ar() * s, 2, 2);
        // Hairline cracks
        ctx.strokeStyle = "rgba(4, 6, 10, 0.36)";
        ctx.lineWidth = 1.0;
        for (let i = 0; i < 4; i++) {
          let cx = ar() * s;
          let cy = ar() * s;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          for (let k = 0; k < 5; k++) {
            cx += (ar() - 0.5) * 28;
            cy += (ar() - 0.5) * 28;
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }
      });
      const wetRoughBase = makeCanvasTex("asphalt_wet_rough_256", 256, (ctx, s) => {
        const qr = makeLcg(27182);
        ctx.fillStyle = "rgb(192,192,192)";
        ctx.fillRect(0, 0, s, s);
        // Soft broad elongated sheen bands (rgb 158..218, low alpha — damp without mirror hotspots)
        for (let i = 0; i < 8; i++) {
          const x = qr() * s;
          const bw = 38 + qr() * 64;
          const v = 158 + Math.floor(qr() * 61);
          const a = 0.16 + qr() * 0.10;
          const lg = ctx.createLinearGradient(x - bw, 0, x + bw, 0);
          lg.addColorStop(0, `rgba(${v},${v},${v},0.0)`);
          lg.addColorStop(0.5, `rgba(${v},${v},${v},${a.toFixed(3)})`);
          lg.addColorStop(1, `rgba(${v},${v},${v},0.0)`);
          ctx.fillStyle = lg;
          ctx.fillRect(x - bw, 0, bw * 2, s);
        }
        // Subtle stretched elliptical organic sheen modulation
        ctx.save();
        for (let i = 0; i < 6; i++) {
          const px = qr() * s;
          const py = qr() * s;
          const rx = 28 + qr() * 42;
          const ry = 70 + qr() * 85;
          const v = 164 + Math.floor(qr() * 52);
          ctx.save();
          ctx.translate(px, py);
          ctx.scale(1, ry / rx);
          const rg = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
          rg.addColorStop(0, `rgba(${v},${v},${v},0.22)`);
          rg.addColorStop(1, `rgba(${v},${v},${v},0.0)`);
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(0, 0, rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }, 1, 1, true);

      // 3. Snowy asphalt: dark weathered asphalt with patchy organic snow drifts (~30-45% coverage)
      const snowAlbedoBase = makeCanvasTex("asphalt_snow_albedo_256", 256, (ctx, s) => {
        const sr = makeLcg(44881);
        ctx.fillStyle = "#262c36";
        ctx.fillRect(0, 0, s, s);
        // Subtle travel-lane wear
        ctx.fillStyle = "rgba(18, 22, 28, 0.24)";
        ctx.fillRect(s * 0.18, 0, s * 0.16, s);
        ctx.fillRect(s * 0.66, 0, s * 0.16, s);
        // Subtle centerline seam variation
        ctx.fillStyle = "rgba(48, 54, 66, 0.10)";
        ctx.fillRect(s * 0.46, 0, s * 0.08, s);
        // Fine aggregate grain speckle
        ctx.fillStyle = "rgba(210, 220, 235, 0.05)";
        for (let i = 0; i < 850; i++) ctx.fillRect(sr() * s, sr() * s, 2, 2);
        ctx.fillStyle = "rgba(0, 0, 0, 0.20)";
        for (let i = 0; i < 650; i++) ctx.fillRect(sr() * s, sr() * s, 2, 2);
        // Hairline cracks
        ctx.strokeStyle = "rgba(10, 12, 16, 0.36)";
        ctx.lineWidth = 1.0;
        for (let i = 0; i < 4; i++) {
          let cx = sr() * s;
          let cy = sr() * s;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          for (let k = 0; k < 5; k++) {
            cx += (sr() - 0.5) * 28;
            cy += (sr() - 0.5) * 28;
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }
        // Soft snow drifts along left/right edges
        const drawEdgeDrift = (x0, x1, aPeak) => {
          const g = ctx.createLinearGradient(x0, 0, x1, 0);
          g.addColorStop(0, `rgba(222, 232, 242, ${aPeak.toFixed(2)})`);
          g.addColorStop(0.55, `rgba(218, 228, 240, ${(aPeak * 0.46).toFixed(2)})`);
          g.addColorStop(1, "rgba(218, 228, 240, 0.0)");
          ctx.fillStyle = g;
          ctx.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), s);
        };
        drawEdgeDrift(0, s * 0.21, 0.72);
        drawEdgeDrift(s, s * 0.79, 0.68);
        // Faint centerline snow drift
        const cg = ctx.createLinearGradient(s * 0.41, 0, s * 0.59, 0);
        cg.addColorStop(0, "rgba(222, 232, 242, 0.0)");
        cg.addColorStop(0.5, "rgba(222, 232, 242, 0.58)");
        cg.addColorStop(1, "rgba(222, 232, 242, 0.0)");
        ctx.fillStyle = cg;
        ctx.fillRect(s * 0.41, 0, s * 0.18, s);
        // 12 irregular multi-lobe snow clumps (heavier near edges/center, lighter in tire lanes)
        const drawPatch = (cx, cy, r, a) => {
          const rg = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
          rg.addColorStop(0, `rgba(228, 236, 245, ${a.toFixed(2)})`);
          rg.addColorStop(0.58, `rgba(222, 232, 242, ${(a * 0.62).toFixed(2)})`);
          rg.addColorStop(1, "rgba(222, 232, 242, 0.0)");
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        };
        for (let i = 0; i < 12; i++) {
          let px;
          const bucket = i % 3;
          if (bucket === 0) px = sr() * s * 0.24;
          else if (bucket === 1) px = s * (0.76 + sr() * 0.24);
          else px = s * (0.36 + sr() * 0.28);
          const py = sr() * s;
          const baseR = bucket === 2 ? (18 + sr() * 20) : (22 + sr() * 24);
          const peakA = 0.52 + sr() * 0.24;
          const lobes = 2 + Math.floor(sr() * 2);
          for (let l = 0; l < lobes; l++) {
            const ox = (sr() - 0.5) * baseR * 0.9;
            const oy = (sr() - 0.5) * baseR * 1.1;
            const lr = baseR * (0.55 + sr() * 0.52);
            drawPatch(px + ox, py + oy, lr, peakA * (l === 0 ? 1.0 : 0.78));
          }
        }
        // Fine light snow dusting speckle over exposed asphalt
        ctx.fillStyle = "rgba(235, 242, 250, 0.20)";
        for (let i = 0; i < 420; i++) ctx.fillRect(sr() * s, sr() * s, 2, 2);
      });
      const snowRoughBase = makeCanvasTex("asphalt_snow_rough_256", 256, (ctx, s) => {
        const qr = makeLcg(77319);
        ctx.fillStyle = "rgb(228,228,228)";
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 850; i++) {
          const v = 214 + Math.floor(qr() * 33);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(qr() * s, qr() * s, 3, 3);
        }
      }, 1, 1, true);

      const dryAlbedo = cloneRoadTex(dryAlbedoBase);
      const dryRough = cloneRoadTex(dryRoughBase);
      const wetAlbedo = cloneRoadTex(wetAlbedoBase);
      const wetRough = cloneRoadTex(wetRoughBase);
      const snowAlbedo = cloneRoadTex(snowAlbedoBase);
      const snowRough = cloneRoadTex(snowRoughBase);

      worldRoadSurfaceMaps = {
        dry: { map: dryAlbedo, roughnessMap: dryRough },
        wet: { map: wetAlbedo, roughnessMap: wetRough },
        snowy: { map: snowAlbedo, roughnessMap: snowRough }
      };

      const asphaltTexMat = trackDisposable(
        new THREE.MeshStandardMaterial({
          map: dryAlbedo,
          roughnessMap: dryRough,
          roughness: 0.96,
          metalness: 0.0
        })
      );
      worldAsphaltMat = asphaltTexMat;
      lastRoadSurfaceState = "dry";
      window.TF._roadSurfaceState = "dry";
      window.TF._roadSurfaceProps = { state: "dry", roughness: 0.96, metalness: 0.0 };

      // Procedural concrete slab sidewalks with expansion joints, grain, grime & curb wear
      function drawConcreteSlabs(ctx, s, isPerim) {
        let ss = isPerim ? 30911 : 20477;
        const sr = () => {
          ss = (ss * 1664525 + 1013904223) >>> 0;
          return ss / 4294967296;
        };
        ctx.strokeStyle = "rgba(8, 10, 14, 0.42)";
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, s - 2, s - 2);
        ctx.beginPath();
        ctx.moveTo(s / 2, 0); ctx.lineTo(s / 2, s);
        ctx.moveTo(0, s / 2); ctx.lineTo(s, s / 2);
        ctx.stroke();
        // Curb edge wear strip
        ctx.fillStyle = "rgba(10, 12, 18, 0.24)";
        ctx.fillRect(0, 0, s, 5);
        ctx.fillRect(0, s - 5, s, 5);
        // Subtle grime blotches
        for (let i = 0; i < 6; i++) {
          const px = sr() * s, py = sr() * s, pr = 12 + sr() * 20;
          const gg = ctx.createRadialGradient(px, py, 2, px, py, pr);
          gg.addColorStop(0, "rgba(10, 12, 18, 0.24)");
          gg.addColorStop(1, "rgba(10, 12, 18, 0.0)");
          ctx.fillStyle = gg;
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();
        }
        // Aggregate speckle
        ctx.fillStyle = "rgba(255,255,255,0.045)";
        for (let i = 0; i < 240; i++) ctx.fillRect(sr() * s, sr() * s, 2, 2);
        ctx.fillStyle = "rgba(0,0,0,0.18)";
        for (let i = 0; i < 240; i++) ctx.fillRect(sr() * s, sr() * s, 2, 2);
      }
      function drawWetGroundOverlay(ctx, s, seed) {
        const wr = makeLcg(seed);
        ctx.fillStyle = "rgba(8, 12, 20, 0.28)";
        ctx.fillRect(0, 0, s, s);
        // Soft low-contrast damp drainage streaks (zero circular spots)
        for (let i = 0; i < 5; i++) {
          const x = wr() * s;
          const bw = 18 + wr() * 28;
          const g = ctx.createLinearGradient(x - bw, 0, x + bw, 0);
          g.addColorStop(0, "rgba(16, 24, 38, 0.0)");
          g.addColorStop(0.5, i % 2 === 0 ? "rgba(6, 10, 16, 0.14)" : "rgba(70, 92, 120, 0.09)");
          g.addColorStop(1, "rgba(16, 24, 38, 0.0)");
          ctx.fillStyle = g;
          ctx.fillRect(x - bw, 0, bw * 2, s);
        }
      }
      function drawSnowGroundOverlay(ctx, s, seed, seamType) {
        const sr = makeLcg(seed);
        if (seamType === "slab") {
          ctx.fillStyle = "rgba(224, 234, 244, 0.50)";
          ctx.fillRect(0, 0, s, 4);
          ctx.fillRect(0, s - 4, s, 4);
          ctx.fillRect(0, 0, 4, s);
          ctx.fillRect(s - 4, 0, 4, s);
          ctx.fillRect(s * 0.5 - 2.5, 0, 5, s);
          ctx.fillRect(0, s * 0.5 - 2.5, s, 5);
        } else if (seamType === "paver") {
          const rows = 4;
          const cols = 2;
          const rowH = s / rows;
          const colW = s / cols;
          ctx.fillStyle = "rgba(226, 236, 246, 0.52)";
          for (let r = 0; r < rows; r++) {
            const y0 = r * rowH;
            ctx.fillRect(0, y0 - 1, s, 4);
            const offset = (r % 2) * (colW / 2);
            for (let c = 0; c <= cols; c++) {
              const x0 = (c * colW + offset) % s;
              ctx.fillRect(x0 - 1, y0, 4, rowH);
            }
          }
        }
        // 10 soft irregular multi-lobe snow patches (~35-50% coverage)
        const patchCount = 10;
        for (let i = 0; i < patchCount; i++) {
          const px = sr() * s;
          const py = sr() * s;
          const baseR = 14 + sr() * 18;
          const peakA = 0.56 + sr() * 0.22;
          const lobes = 2 + Math.floor(sr() * 2);
          for (let l = 0; l < lobes; l++) {
            const ox = (sr() - 0.5) * baseR * 0.85;
            const oy = (sr() - 0.5) * baseR * 0.85;
            const lr = baseR * (0.55 + sr() * 0.5);
            const rg = ctx.createRadialGradient(px + ox, py + oy, lr * 0.14, px + ox, py + oy, lr);
            const a = peakA * (l === 0 ? 1.0 : 0.76);
            rg.addColorStop(0, `rgba(224, 234, 244, ${a.toFixed(2)})`);
            rg.addColorStop(0.6, `rgba(220, 230, 242, ${(a * 0.58).toFixed(2)})`);
            rg.addColorStop(1, "rgba(220, 230, 242, 0.0)");
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.arc(px + ox, py + oy, lr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        // Light frost/snow dusting speckle
        ctx.fillStyle = "rgba(236, 243, 250, 0.22)";
        for (let i = 0; i < 240; i++) ctx.fillRect(sr() * s, sr() * s, 2, 2);
      }
      function makeGroundSurface(key, maps) {
        const cfgTuning = (window.TF.config && window.TF.config.TUNING) || {};
        const preset = (cfgTuning.groundSurfacePresets && cfgTuning.groundSurfacePresets[key]) || {};
        const dp = preset.dry || { roughness: 0.94, metalness: 0.0, color: 0xffffff };
        const mat = trackDisposable(
          new THREE.MeshStandardMaterial({
            map: maps.dry,
            roughness: dp.roughness,
            metalness: dp.metalness,
            color: dp.color
          })
        );
        worldGroundSurfaces.push({ key, mat, maps });
        return mat;
      }
      function drawConcreteBase(ctx, s, baseHex, isPerim) {
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, s, s);
        drawConcreteSlabs(ctx, s, isPerim);
      }
      function drawAlleyGrunge(ctx, s) {
        const ar = makeLcg(66713);
        ctx.fillStyle = "#1c212b";
        ctx.fillRect(0, 0, s, s);
        // Oil/damp blotches
        for (let i = 0; i < 8; i++) {
          const px = ar() * s;
          const py = ar() * s;
          const pr = 12 + ar() * 24;
          const g = ctx.createRadialGradient(px, py, 2, px, py, pr);
          g.addColorStop(0, "rgba(6, 9, 14, 0.42)");
          g.addColorStop(1, "rgba(6, 9, 14, 0.0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();
        }
        // Subtle hairline cracks
        ctx.strokeStyle = "rgba(5, 7, 11, 0.55)";
        ctx.lineWidth = 1.2;
        for (let c = 0; c < 4; c++) {
          ctx.beginPath();
          let cx = ar() * s;
          let cy = ar() * s;
          ctx.moveTo(cx, cy);
          for (let k = 0; k < 4; k++) {
            cx += (ar() - 0.5) * 26;
            cy += (ar() - 0.5) * 26;
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }
        // Aggregate grit
        ctx.fillStyle = "rgba(255,255,255,0.035)";
        for (let i = 0; i < 220; i++) ctx.fillRect(ar() * s, ar() * s, 2, 2);
        ctx.fillStyle = "rgba(0,0,0,0.22)";
        for (let i = 0; i < 280; i++) ctx.fillRect(ar() * s, ar() * s, 2, 2);
      }
      function drawParkingPadBase(ctx, s) {
        const pr = makeLcg(49123);
        ctx.fillStyle = "#1f2633";
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = "rgba(0,0,0,0.16)";
        for (let i = 0; i < 320; i++) ctx.fillRect(pr() * s, pr() * s, 2, 2);
        ctx.fillStyle = "rgba(255,255,255,0.03)";
        for (let i = 0; i < 180; i++) ctx.fillRect(pr() * s, pr() * s, 2, 2);
      }
      function drawServiceYardBase(ctx, s) {
        const sr = makeLcg(58391);
        ctx.fillStyle = "#272d38";
        ctx.fillRect(0, 0, s, s);
        drawConcreteSlabs(ctx, s, true);
        ctx.fillStyle = "rgba(10,12,16,0.22)";
        for (let i = 0; i < 5; i++) {
          const px = sr() * s;
          const py = sr() * s;
          const pr = 10 + sr() * 18;
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      function drawWalkwayPavers(ctx, s) {
        const wr = makeLcg(55109);
        ctx.fillStyle = "#363f4e";
        ctx.fillRect(0, 0, s, s);
        const rows = 4;
        const cols = 2;
        const rowH = s / rows;
        const colW = s / cols;
        for (let r = 0; r < rows; r++) {
          const y0 = r * rowH;
          const offset = (r % 2) * (colW / 2);
          for (let c = -1; c <= cols; c++) {
            const x0 = c * colW + offset;
            const shade = (wr() - 0.5) * 14;
            const rv = Math.round(54 + shade);
            const gv = Math.round(63 + shade);
            const bv = Math.round(78 + shade);
            ctx.fillStyle = `rgb(${rv},${gv},${bv})`;
            ctx.fillRect(x0 + 1, y0 + 1, colW - 2, rowH - 2);
            ctx.fillStyle = "rgba(255,255,255,0.045)";
            ctx.fillRect(x0 + 1, y0 + 1, colW - 2, 1.5);
            ctx.fillRect(x0 + 1, y0 + 1, 1.5, rowH - 2);
          }
          ctx.fillStyle = "rgba(8, 10, 14, 0.44)";
          ctx.fillRect(0, y0, s, 2);
        }
        ctx.fillStyle = "rgba(8, 10, 14, 0.42)";
        for (let r = 0; r < rows; r++) {
          const y0 = r * rowH;
          const offset = (r % 2) * (colW / 2);
          for (let c = 0; c <= cols; c++) {
            const x0 = (c * colW + offset) % s;
            ctx.fillRect(x0, y0, 2, rowH);
          }
        }
        for (let i = 0; i < 6; i++) {
          const px = wr() * s, py = wr() * s, pr = 12 + wr() * 18;
          const gg = ctx.createRadialGradient(px, py, 2, px, py, pr);
          gg.addColorStop(0, "rgba(10, 12, 18, 0.28)");
          gg.addColorStop(1, "rgba(10, 12, 18, 0.0)");
          ctx.fillStyle = gg;
          ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = "rgba(255,255,255,0.045)";
        for (let i = 0; i < 220; i++) ctx.fillRect(wr() * s, wr() * s, 2, 2);
        ctx.fillStyle = "rgba(0,0,0,0.2)";
        for (let i = 0; i < 220; i++) ctx.fillRect(wr() * s, wr() * s, 2, 2);
      }

      const sidewalkMaps = {
        dry: makeCanvasTex("ground_sidewalk_dry", 128, (ctx, s) => drawConcreteBase(ctx, s, "#323947", false)),
        wet: makeCanvasTex("ground_sidewalk_wet", 128, (ctx, s) => { drawConcreteBase(ctx, s, "#323947", false); drawWetGroundOverlay(ctx, s, 91011); }),
        snowy: makeCanvasTex("ground_sidewalk_snowy", 128, (ctx, s) => { drawConcreteBase(ctx, s, "#323947", false); drawSnowGroundOverlay(ctx, s, 91012, "slab"); })
      };
      const perimWalkMaps = {
        dry: makeCanvasTex("ground_perimWalk_dry", 128, (ctx, s) => drawConcreteBase(ctx, s, "#282e3a", true)),
        wet: makeCanvasTex("ground_perimWalk_wet", 128, (ctx, s) => { drawConcreteBase(ctx, s, "#282e3a", true); drawWetGroundOverlay(ctx, s, 91021); }),
        snowy: makeCanvasTex("ground_perimWalk_snowy", 128, (ctx, s) => { drawConcreteBase(ctx, s, "#282e3a", true); drawSnowGroundOverlay(ctx, s, 91022, "slab"); })
      };
      const sidewalkMat = makeGroundSurface("sidewalk", sidewalkMaps);
      const perimWalkMat = makeGroundSurface("perimWalk", perimWalkMaps);
      const deadGrassMat = trackDisposable(
        getTiledMaterial("corner_dead_grass", "#3e402b", (ctx, s) => {
          const gr = makeLcg(77213);
          // Dry olive-brown patches & exposed dirt
          for (let i = 0; i < 8; i++) {
            const px = gr() * s;
            const py = gr() * s;
            const pr = 12 + gr() * 22;
            const g = ctx.createRadialGradient(px, py, 2, px, py, pr);
            g.addColorStop(0, "rgba(74, 58, 38, 0.45)");
            g.addColorStop(1, "rgba(74, 58, 38, 0.0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(px, py, pr, 0, Math.PI * 2);
            ctx.fill();
          }
          // Sparse dry grass blades & dust grit
          for (let i = 0; i < 240; i++) {
            ctx.fillStyle = i % 3 === 0 ? "rgba(122, 118, 66, 0.28)" : "rgba(28, 24, 16, 0.22)";
            ctx.fillRect(gr() * s, gr() * s, 2, 3);
          }
        }, 96, 96, 96)
      );
      const blankConcreteMaps = {
        dry: makeCanvasTex("ground_blankConcrete_dry", 128, (ctx, s) => drawConcreteBase(ctx, s, "#2c3340", true)),
        wet: makeCanvasTex("ground_blankConcrete_wet", 128, (ctx, s) => { drawConcreteBase(ctx, s, "#2c3340", true); drawWetGroundOverlay(ctx, s, 91031); }),
        snowy: makeCanvasTex("ground_blankConcrete_snowy", 128, (ctx, s) => { drawConcreteBase(ctx, s, "#2c3340", true); drawSnowGroundOverlay(ctx, s, 91032, "slab"); })
      };
      const blankConcreteMat = makeGroundSurface("blankConcrete", blankConcreteMaps);
      const parkMat = getSimpleMat("park_grass_mat", 0xffffff, { map: parkGrassTex });
      const alleyMaps = {
        dry: makeCanvasTex("ground_alley_dry", 128, (ctx, s) => drawAlleyGrunge(ctx, s)),
        wet: makeCanvasTex("ground_alley_wet", 128, (ctx, s) => { drawAlleyGrunge(ctx, s); drawWetGroundOverlay(ctx, s, 91041); }),
        snowy: makeCanvasTex("ground_alley_snowy", 128, (ctx, s) => { drawAlleyGrunge(ctx, s); drawSnowGroundOverlay(ctx, s, 91042, "none"); })
      };
      const alleyMat = makeGroundSurface("alley", alleyMaps);
      const parkingPadMaps = {
        dry: makeCanvasTex("ground_parkingPad_dry", 128, (ctx, s) => drawParkingPadBase(ctx, s)),
        wet: makeCanvasTex("ground_parkingPad_wet", 128, (ctx, s) => { drawParkingPadBase(ctx, s); drawWetGroundOverlay(ctx, s, 91051); }),
        snowy: makeCanvasTex("ground_parkingPad_snowy", 128, (ctx, s) => { drawParkingPadBase(ctx, s); drawSnowGroundOverlay(ctx, s, 91052, "none"); })
      };
      const parkingPadMat = makeGroundSurface("parkingPad", parkingPadMaps);
      const serviceYardMaps = {
        dry: makeCanvasTex("ground_serviceYard_dry", 128, (ctx, s) => drawServiceYardBase(ctx, s)),
        wet: makeCanvasTex("ground_serviceYard_wet", 128, (ctx, s) => { drawServiceYardBase(ctx, s); drawWetGroundOverlay(ctx, s, 91061); }),
        snowy: makeCanvasTex("ground_serviceYard_snowy", 128, (ctx, s) => { drawServiceYardBase(ctx, s); drawSnowGroundOverlay(ctx, s, 91062, "slab"); })
      };
      const serviceYardMat = makeGroundSurface("serviceYard", serviceYardMaps);
      const stallLineMat = getBasicMat("parkingStallLine", 0xcbd5e1, { transparent: true, opacity: 0.52 });
      const walkwayMaps = {
        dry: walkwayPaverTex,
        wet: makeCanvasTex("ground_walkway_wet", 128, (ctx, s) => { drawWalkwayPavers(ctx, s); drawWetGroundOverlay(ctx, s, 91071); }),
        snowy: makeCanvasTex("ground_walkway_snowy", 128, (ctx, s) => { drawWalkwayPavers(ctx, s); drawSnowGroundOverlay(ctx, s, 91072, "paver"); })
      };
      const walkwayMat = makeGroundSurface("walkway", walkwayMaps);
      function drawLawnBase(ctx, s) {
        const lr = makeLcg(93101);
        ctx.fillStyle = "#3f6a3b";
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = i % 2 === 0 ? "rgba(92,138,76,0.14)" : "rgba(24,48,24,0.10)";
          ctx.fillRect(0, (i * s) / 4, s, s / 4);
        }
        for (let i = 0; i < 460; i++) {
          ctx.fillStyle = i % 3 === 0 ? "rgba(108,158,84,0.28)" : "rgba(28,54,26,0.24)";
          ctx.fillRect(lr() * s, lr() * s, 2, 3);
        }
      }
      function drawDrivewayBase(ctx, s) {
        const dr = makeLcg(93201);
        ctx.fillStyle = "#525a66";
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = "rgba(18,22,28,0.24)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(1, 1, s - 2, s - 2);
        ctx.beginPath(); ctx.moveTo(0, s * 0.5); ctx.lineTo(s, s * 0.5); ctx.stroke();
        for (let i = 0; i < 280; i++) {
          ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.12)";
          ctx.fillRect(dr() * s, dr() * s, 2, 2);
        }
      }
      function drawPorchBase(ctx, s) {
        const pr = makeLcg(93301);
        ctx.fillStyle = "#7c5c40";
        ctx.fillRect(0, 0, s, s);
        const rows = 8;
        const rh = s / rows;
        for (let i = 0; i < rows; i++) {
          const v = Math.floor((pr() - 0.5) * 18);
          ctx.fillStyle = `rgb(${128 + v},${94 + v},${64 + v})`;
          ctx.fillRect(0, i * rh + 0.7, s, rh - 1.4);
          ctx.fillStyle = "rgba(24,14,8,0.38)";
          ctx.fillRect(0, i * rh, s, 1);
        }
      }
      function drawRoofShingleBase(ctx, s) {
        const rr = makeLcg(93401);
        ctx.fillStyle = "#3a404a";
        ctx.fillRect(0, 0, s, s);
        const rows = 8;
        const cols = 4;
        const rh = s / rows;
        const cw = s / cols;
        for (let row = 0; row < rows; row++) {
          const y0 = row * rh;
          const off = (row % 2) * (cw * 0.5);
          for (let c = -1; c <= cols; c++) {
            const x0 = c * cw + off;
            const sh = Math.floor((rr() - 0.5) * 20);
            ctx.fillStyle = `rgb(${62 + sh},${66 + sh},${74 + sh})`;
            ctx.fillRect(x0 + 1, y0 + 1, cw - 2, rh - 2);
            ctx.fillStyle = "rgba(10,12,16,0.42)";
            ctx.fillRect(x0, y0 + rh - 2, cw, 2);
          }
        }
        for (let i = 0; i < 200; i++) {
          ctx.fillStyle = rr() > 0.5 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.16)";
          ctx.fillRect(rr() * s, rr() * s, 2, 2);
        }
      }
      function drawRoofSnowCap(ctx, s) {
        drawRoofShingleBase(ctx, s);
        const sr = makeLcg(93499);
        ctx.fillStyle = "rgba(232,240,248,0.84)";
        ctx.fillRect(0, 0, s, s);
        // Subtle dark shingle eaves peeking through softly
        for (let i = 0; i < 14; i++) {
          const px = sr() * s, py = sr() * s, pr = 8 + sr() * 14;
          const gg = ctx.createRadialGradient(px, py, 1, px, py, pr);
          gg.addColorStop(0, "rgba(70,80,96,0.22)");
          gg.addColorStop(1, "rgba(232,240,248,0.0)");
          ctx.fillStyle = gg;
          ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = "rgba(248,252,255,0.45)";
        for (let i = 0; i < 180; i++) ctx.fillRect(sr() * s, sr() * s, 2, 2);
      }
      function drawLawnSnowOverlay(ctx, s) {
        const sr = makeLcg(93199);
        ctx.fillStyle = "rgba(226,236,246,0.68)";
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 12; i++) {
          const px = sr() * s, py = sr() * s, pr = 10 + sr() * 18;
          const gg = ctx.createRadialGradient(px, py, 2, px, py, pr);
          gg.addColorStop(0, "rgba(62,92,58,0.34)");
          gg.addColorStop(1, "rgba(62,92,58,0.0)");
          ctx.fillStyle = gg;
          ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = "rgba(244,249,255,0.35)";
        for (let i = 0; i < 200; i++) ctx.fillRect(sr() * s, sr() * s, 2, 2);
      }
      const lawnMaps = {
        dry: makeCanvasTex("ground_lawn_dry", 128, (ctx, s) => drawLawnBase(ctx, s)),
        wet: makeCanvasTex("ground_lawn_wet", 128, (ctx, s) => { drawLawnBase(ctx, s); drawWetGroundOverlay(ctx, s, 93111); }),
        snowy: makeCanvasTex("ground_lawn_snowy", 128, (ctx, s) => { drawLawnBase(ctx, s); drawLawnSnowOverlay(ctx, s); })
      };
      const lawnMat = makeGroundSurface("lawn", lawnMaps);
      const drivewayMaps = {
        dry: makeCanvasTex("ground_driveway_dry", 128, (ctx, s) => drawDrivewayBase(ctx, s)),
        wet: makeCanvasTex("ground_driveway_wet", 128, (ctx, s) => { drawDrivewayBase(ctx, s); drawWetGroundOverlay(ctx, s, 93211); }),
        snowy: makeCanvasTex("ground_driveway_snowy", 128, (ctx, s) => { drawDrivewayBase(ctx, s); drawSnowGroundOverlay(ctx, s, 93212, "slab"); })
      };
      const drivewayMat = makeGroundSurface("driveway", drivewayMaps);
      const porchMaps = {
        dry: makeCanvasTex("ground_porch_dry", 128, (ctx, s) => drawPorchBase(ctx, s)),
        wet: makeCanvasTex("ground_porch_wet", 128, (ctx, s) => { drawPorchBase(ctx, s); drawWetGroundOverlay(ctx, s, 93311); }),
        snowy: makeCanvasTex("ground_porch_snowy", 128, (ctx, s) => { drawPorchBase(ctx, s); drawSnowGroundOverlay(ctx, s, 93312, "none"); })
      };
      const porchMat = makeGroundSurface("porch", porchMaps);
      const porchSideMat = getSimpleMat("porchSide", 0x5c4632, { roughness: 0.92 });
      const roofShingleMaps = {
        dry: makeCanvasTex("ground_roofShingle_dry", 128, (ctx, s) => drawRoofShingleBase(ctx, s)),
        wet: makeCanvasTex("ground_roofShingle_wet", 128, (ctx, s) => { drawRoofShingleBase(ctx, s); drawWetGroundOverlay(ctx, s, 93411); }),
        snowy: makeCanvasTex("ground_roofShingle_snowy", 128, (ctx, s) => drawRoofSnowCap(ctx, s))
      };
      const roofShingleMat = makeGroundSurface("roofShingle", roofShingleMaps);
      window.TF._groundSurfaceState = "dry";
      window.TF._groundSurfaceCount = worldGroundSurfaces.length;
      const waterMat = trackDisposable(new THREE.MeshStandardMaterial({
        map: pondWaterTex,
        roughness: 0.20,
        metalness: 0.38,
        transparent: true,
        opacity: 0.92
      }));
      const bridgeMat = getSimpleMat("bridge_plank_mat", 0x7c5a3c, { map: woodPlankTex });
      const bridgeRailMat = getSimpleMat("bridgeRail", 0x262f3d);
      const pondRockMatA = getSimpleMat("pondRockA", 0x4b5563, { map: stoneTex });
      const pondRockMatB = getSimpleMat("pondRockB", 0x374151, { map: stoneTex });
      const bridgeZones = (bp.zones || []).filter((zz) => zz.kind === "wood_bridge");
      const gravelMat = getSimpleMat("gravel", 0x3d434d, { roughness: 0.96 });
      const luxuryPadMat = getSimpleMat("luxPad", 0x2d333f, { roughness: 0.72, metalness: 0.18 });

      // Shared world-space tiled interior floor material pool (1 draw call per floor style)
      const INT_FLOOR_MATS = {
        linoleum: getSimpleMat("ifl_linoleum", 0xffffff, { map: floorLinoleumTex }),
        wood: getSimpleMat("ifl_wood", 0xffffff, { map: floorWoodTex }),
        tech: getSimpleMat("ifl_tech", 0xffffff, { map: floorTechTex }),
        marble: getSimpleMat("ifl_marble", 0xffffff, { map: floorMarbleTex }),
        concrete: getSimpleMat("ifl_concrete", 0xffffff, { map: floorConcreteTex }),
        vault: getSimpleMat("ifl_vault", 0xffffff, { map: floorVaultTex }),
        diner: getSimpleMat("ifl_diner", 0xffffff, { map: floorDinerTex }),
        gas_station: getSimpleMat("ifl_gas", 0xffffff, { map: floorGasTex }),
        liquor: getSimpleMat("ifl_liquor", 0xffffff, { map: floorLiquorTex }),
        res_hardwood: getSimpleMat("ifl_res_hardwood", 0xffffff, { map: floorResHardwoodTex }),
        res_tile: getSimpleMat("ifl_res_tile", 0xffffff, { map: floorResTileTex }),
        res_carpet: getSimpleMat("ifl_res_carpet", 0xffffff, { map: floorResCarpetTex }),
        forecourt: getSimpleMat("fc_concrete", 0xc8ced6, { map: floorConcreteTex, roughness: 0.88 }),
        tent: getSimpleMat("ifl_tent", 0x9aa88c, { map: floorConcreteTex }),
        shed: getSimpleMat("ifl_shed", 0xb89c82, { map: floorWoodTex }),
        metal_shed: getSimpleMat("ifl_mshed", 0x9cb4c9, { map: floorTechTex }),
        luxury_rv: getSimpleMat("ifl_luxrv", 0x9ea5b8, { map: floorMarbleTex })
      };
      const FLOOR_THEME_MAP = {
        store: { key: "linoleum", tile: 64 },
        plaza: { key: "linoleum", tile: 64 },
        tech: { key: "tech", tile: 64 },
        jewelry: { key: "marble", tile: 72 },
        bank: { key: "marble", tile: 72 },
        pawn: { key: "wood", tile: 64 },
        diner: { key: "diner", tile: 64 },
        gas_station: { key: "gas_station", tile: 64 },
        liquor: { key: "liquor", tile: 64 },
        res_hardwood: { key: "res_hardwood", tile: 56 },
        res_tile: { key: "res_tile", tile: 48 },
        res_carpet: { key: "res_carpet", tile: 56 },
        rv: { key: "wood", tile: 48 },
        luxury_rv: { key: "luxury_rv", tile: 56 },
        tent: { key: "tent", tile: 48 },
        shed: { key: "shed", tile: 48 },
        metal_shed: { key: "metal_shed", tile: 52 }
      };

      // Pass A: Road plane & 3D raised curb slabs (activeBuildY = 0)
      activeBuildY = 0;
      for (const z of bp.zones || []) {
        if (z.kind === "road") {
          if (isFreeformCity) {
            queueWorldFloor(z.x, z.y, z.w, z.h, 0.08, asphaltTexMat, 144);
          } else {
            addFlatRect(worldGroup, z.x, z.y, z.w, z.h, 0.08, asphaltTexMat);
          }
        } else if (z.kind === "dead_grass" || z.kind === "blank_concrete") {
          const cornerMat = z.kind === "dead_grass" ? deadGrassMat : blankConcreteMat;
          if (Array.isArray(z.polygon) && z.polygon.length >= 3) {
            queueWorldPolyFloor(z.polygon, curbH + 0.21, cornerMat, 96);
            if (curbH > 0) {
              const polyH = curbH + 0.21;
              for (let pi = 0; pi < z.polygon.length; pi++) {
                const p0 = z.polygon[pi];
                const p1 = z.polygon[(pi + 1) % z.polygon.length];
                const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
                const len = Math.hypot(dx, dz);
                if (len < 0.5) continue;
                const nx = dz / len, nz = -dx / len;
                pushWorldQuad(curbEdgeMat, [p0[0], 0, p0[1]], [p1[0], 0, p1[1]], [p1[0], polyH, p1[1]], [p0[0], polyH, p0[1]], nx, 0, nz, 0, 0, len / 64, 0, len / 64, polyH / 16, 0, polyH / 16, 0);
                pushWorldQuad(curbEdgeMat, [p1[0], 0, p1[1]], [p0[0], 0, p0[1]], [p0[0], polyH, p0[1]], [p1[0], polyH, p1[1]], -nx, 0, -nz, 0, 0, len / 64, 0, len / 64, polyH / 16, 0, polyH / 16, 0);
              }
            }
          } else if (curbH > 0) {
            queueWorldBox(z.x, 0, z.y, z.w, curbH + 0.21, z.h, { default: curbEdgeMat, py: cornerMat, ny: null }, 96, 16);
          } else {
            queueWorldFloor(z.x, z.y, z.w, z.h, 0.21, cornerMat, 96);
          }
        } else if (z.kind === "sidewalk") {
          if (curbH > 0) {
            queueWorldBox(z.x, 0, z.y, z.w, curbH + 0.22, z.h, { default: curbEdgeMat, py: sidewalkMat, ny: null }, 96, 96);
          } else {
            queueWorldFloor(z.x, z.y, z.w, z.h, 0.22, sidewalkMat, 96);
          }
        } else if (z.kind === "perimeter_sidewalk") {
          if (curbH > 0) {
            queueWorldBox(z.x, 0, z.y, z.w, curbH, z.h, { default: curbEdgeMat, py: perimWalkMat, ny: null }, 128, 128);
          } else {
            queueWorldFloor(z.x, z.y, z.w, z.h, 0.0, perimWalkMat, 128);
          }
        } else if (z.kind === "walkway") {
          if (curbH > 0) {
            queueWorldBox(z.x, 0, z.y, z.w, curbH + 0.23, z.h, { default: curbEdgeMat, py: walkwayMat, ny: null }, 64, 64);
          } else {
            queueWorldFloor(z.x, z.y, z.w, z.h, 0.23, walkwayMat, 64);
          }
        }
      }

      // Pass B: Lot-level & building-level zones elevated onto curb plane
      activeBuildY = curbH;
      for (const z of bp.zones || []) {
        if (z.kind === "road" || z.kind === "dead_grass" || z.kind === "blank_concrete" || z.kind === "sidewalk" || z.kind === "perimeter_sidewalk" || z.kind === "walkway") {
          continue;
        } else if (z.kind === "park") {
          queueWorldFloor(z.x, z.y, z.w, z.h, 0.25, parkMat, WORLD_POLISH.parkGrassTileSize);
        } else if (z.kind === "lawn") {
          queueWorldFloor(z.x, z.y, z.w, z.h, 0.24, lawnMat, 96);
        } else if (z.kind === "driveway") {
          queueWorldFloor(z.x, z.y, z.w, z.h, 0.25, drivewayMat, 64);
        } else if (z.kind === "porch") {
          queueWorldBox(z.x, 0, z.y, z.w, 2.4, z.h, { default: porchSideMat, py: porchMat, ny: null }, 48, 16);
          if (!z.isPatio) {
            addBox(worldGroup, z.x + 16, 0, z.y + z.h, z.w - 32, 1.2, 7, porchSideMat);
          }
        } else if (z.kind === "alley") {
          queueWorldFloor(z.x, z.y, z.w, z.h, 0.20, alleyMat, 96);
        } else if (z.kind === "parking_pad") {
          queueWorldFloor(z.x, z.y, z.w, z.h, 0.23, parkingPadMat, 96);
          const sc = z.stallCount || 4;
          const sd = z.stallDepth || 112;
          const lt = 2.6;
          if (z.side === "W" || z.side === "E") {
            const step = z.h / sc;
            const lx0 = z.side === "W" ? z.x + 6 : z.x + z.w - 6 - sd;
            for (let i = 0; i <= sc; i++) {
              const ly0 = z.y + i * step - lt / 2;
              addFlatRect(worldGroup, lx0, Math.max(z.y, ly0), sd, lt, 0.26, stallLineMat);
            }
          } else {
            const step = z.w / sc;
            const ly0 = z.side === "N" ? z.y + 6 : z.y + z.h - 6 - sd;
            for (let i = 0; i <= sc; i++) {
              const lx0 = z.x + i * step - lt / 2;
              addFlatRect(worldGroup, Math.max(z.x, lx0), ly0, lt, sd, 0.26, stallLineMat);
            }
          }
        } else if (z.kind === "service_yard") {
          queueWorldFloor(z.x, z.y, z.w, z.h, 0.23, serviceYardMat, 96);
        } else if (z.kind === "pond" || z.kind === "water") {
          queueWorldFloor(z.x, z.y, z.w, z.h, 0.32, waterMat, 96);
          // Clustered low-poly weathered rock border around non-bridge edges
          const isCoveredByBridge = (rx, rz) => {
            for (const bz of bridgeZones) {
              if (rx >= bz.x - 4 && rx <= bz.x + bz.w + 4 && rz >= bz.y - 4 && rz <= bz.y + bz.h + 4) return true;
            }
            return false;
          };
          let rkSeed = Math.round(z.x * 13 + z.y * 29) >>> 0;
          const rkRand = () => { rkSeed = (rkSeed * 1664525 + 1013904223) >>> 0; return rkSeed / 4294967296; };
          const placeRockCluster = (rx, rz) => {
            if (isCoveredByBridge(rx, rz)) return;
            const rm = rkRand() > 0.45 ? pondRockMatA : pondRockMatB;
            const sc = 5.5 + rkRand() * 4.5;
            queueStaticInstance("sphere", rm, rx + (rkRand() - 0.5) * 3, 2.0 + rkRand() * 1.4, rz + (rkRand() - 0.5) * 3, sc * (0.9 + rkRand() * 0.4), sc * 0.55, sc * (0.9 + rkRand() * 0.35));
            if (rkRand() > 0.35) {
              const s2 = 3.2 + rkRand() * 2.5;
              queueStaticInstance("sphere", rkRand() > 0.5 ? pondRockMatB : pondRockMatA, rx + (rkRand() - 0.5) * 9, 1.3, rz + (rkRand() - 0.5) * 9, s2 * 1.2, s2 * 0.5, s2);
            }
          };
          for (let px = z.x; px <= z.x + z.w; px += 14) {
            placeRockCluster(px, z.y + 1);
            placeRockCluster(px, z.y + z.h - 1);
          }
          for (let pz = z.y + 14; pz < z.y + z.h; pz += 14) {
            placeRockCluster(z.x + 1, pz);
            placeRockCluster(z.x + z.w - 1, pz);
          }
        } else if (z.kind === "wood_bridge") {
          queueWorldBox(z.x, 0.2, z.y, z.w, 1.6, z.h, bridgeMat, 48, 48);
          const isVert = (z.orientation === "v") || z.h >= z.w;
          if (isVert) {
            // Low wood curbs, side posts & railings along the two water-facing edges (W & E)
            addBox(worldGroup, z.x, 1.8, z.y, 2.6, 2.4, z.h, bridgeRailMat);
            addBox(worldGroup, z.x + z.w - 2.6, 1.8, z.y, 2.6, 2.4, z.h, bridgeRailMat);
            addBox(worldGroup, z.x + 0.4, 12.2, z.y, 1.8, 1.8, z.h, bridgeMat);
            addBox(worldGroup, z.x + z.w - 2.2, 12.2, z.y, 1.8, 1.8, z.h, bridgeMat);
            for (let pz = z.y + 4; pz <= z.y + z.h - 4; pz += Math.max(24, (z.h - 8) / 4)) {
              addBox(worldGroup, z.x + 0.2, 1.8, pz - 1.2, 2.2, 11.4, 2.4, bridgeRailMat);
              addBox(worldGroup, z.x + z.w - 2.4, 1.8, pz - 1.2, 2.2, 11.4, 2.4, bridgeRailMat);
            }
          } else {
            addBox(worldGroup, z.x, 1.8, z.y, z.w, 2.4, 2.6, bridgeRailMat);
            addBox(worldGroup, z.x, 1.8, z.y + z.h - 2.6, z.w, 2.4, 2.6, bridgeRailMat);
            addBox(worldGroup, z.x, 12.2, z.y + 0.4, z.w, 1.8, 1.8, bridgeMat);
            addBox(worldGroup, z.x, 12.2, z.y + z.h - 2.2, z.w, 1.8, 1.8, bridgeMat);
            for (let px = z.x + 4; px <= z.x + z.w - 4; px += Math.max(24, (z.w - 8) / 4)) {
              addBox(worldGroup, px - 1.2, 1.8, z.y + 0.2, 2.4, 11.4, 2.2, bridgeRailMat);
              addBox(worldGroup, px - 1.2, 1.8, z.y + z.h - 2.4, 2.4, 11.4, 2.2, bridgeRailMat);
            }
          }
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
          const signTex = makeSignTexture("EXIT TO HEIST", "#f5b942", "#1c1917");
          const signMat = trackDisposable(new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide }));
          const signMesh = new THREE.Mesh(unitPlaneGeo, signMat);
          signMesh.position.set(z.x + z.w / 2, 74, z.y + 7);
          signMesh.scale.set(Math.max(88, z.w - 14), 22, 1);
          worldGroup.add(signMesh);
        } else if (z.kind === "floor") {
          const entry = FLOOR_THEME_MAP[z.theme] || FLOOR_THEME_MAP.store;
          queueWorldFloor(z.x, z.y, z.w, z.h, 0.35, INT_FLOOR_MATS[entry.key], entry.tile);
        } else if (z.kind === "gas_forecourt") {
          queueWorldFloor(z.x, z.y, z.w, z.h, 0.25, INT_FLOOR_MATS.forecourt, 72);
        } else if (z.kind === "extra_room") {
          queueWorldFloor(z.x, z.y, z.w, z.h, 0.38, INT_FLOOR_MATS.concrete, 64);
        } else if (z.kind === "vault") {
          queueWorldFloor(z.x, z.y, z.w, z.h, 0.4, INT_FLOOR_MATS.vault, 56);
        }
      }

      // Road lane dashes & intersection crosswalks (scuffed weathered paint on road plane)
      activeBuildY = 0;
      const dashMat = getBasicMat("laneDash", 0xd8a840, { transparent: true, opacity: 0.70 });
      dashMat.map = dashScuffTex;
      dashMat.needsUpdate = true;
      const cwMat = getBasicMat("crosswalkStripe", 0xd0d8e4, { transparent: true, opacity: 0.72 });
      cwMat.map = cwScuffTex;
      cwMat.needsUpdate = true;
      const nodes = bp.patrolNodes || [];
      const edges = bp.patrolEdges || [];
      const cwPad = (bp.world && bp.world.sidewalkWidth) || 96;
      const alleyDriveExclusions = [];
      for (const z of bp.zones || []) {
        if (z.kind === "alley") {
          alleyDriveExclusions.push({ x: z.x, y: z.y, w: z.w, h: z.h });
        } else if (z.kind === "gas_forecourt") {
          alleyDriveExclusions.push({ x: z.x, y: z.y, w: z.w, h: z.h + cwPad + 24 });
        } else if (z.kind === "parking_pad" || z.kind === "service_yard") {
          if (z.side === "W") alleyDriveExclusions.push({ x: z.x - cwPad, y: z.y, w: z.w + cwPad, h: z.h });
          else if (z.side === "E") alleyDriveExclusions.push({ x: z.x, y: z.y, w: z.w + cwPad, h: z.h });
          else if (z.side === "N") alleyDriveExclusions.push({ x: z.x, y: z.y - cwPad, w: z.w, h: z.h + cwPad });
          else if (z.side === "S") alleyDriveExclusions.push({ x: z.x, y: z.y, w: z.w, h: z.h + cwPad });
          else alleyDriveExclusions.push({ x: z.x, y: z.y, w: z.w, h: z.h });
        }
      }
      const overlapsAlleyOrDriveway = (x, y, w, h) => {
        for (let i = 0; i < alleyDriveExclusions.length; i++) {
          const r = alleyDriveExclusions[i];
          if (x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y) return true;
        }
        return false;
      };
      if (nodes.length && edges.length) {
        const rw = bp.world.roadWidth || 288;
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
        const cwList = Array.isArray(bp.crosswalks) ? bp.crosswalks : null;
        const cwArmSet = new Set();
        if (cwList) {
          for (let i = 0; i < cwList.length; i++) {
            cwArmSet.add(`${cwList[i].nodeId}_${cwList[i].arm}`);
          }
        }
        const trimDistCw = rw / 2 + cwSetback + cwLen + 10;
        const trimDistPlain = rw / 2 + 12;
        const cwCenter = rw / 2 + cwSetback + cwLen / 2;
        const curbMargin = 10;
        const stripeThick = 7;
        const usableSpan = Math.max(24, rw - curbMargin * 2);
        const stripeCount = Math.max(5, Math.round(usableSpan / 14) | 1);
        const step = stripeCount > 1 ? (usableSpan - stripeThick) / (stripeCount - 1) : 0;
        const startOff = -usableSpan / 2 + stripeThick / 2;

        const armNameFromDir = (ux0, uy0) =>
          Math.abs(ux0) > Math.abs(uy0) ? (ux0 > 0 ? "E" : "W") : (uy0 > 0 ? "S" : "N");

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

          // Trimmed dashed yellow center lines (+ subtle white lane dividers on widened roads)
          const hasCwA = cwList ? cwArmSet.has(`${a}_${armNameFromDir(ux, uy)}`) : isIntersection[a];
          const hasCwB = cwList ? cwArmSet.has(`${b}_${armNameFromDir(-ux, -uy)}`) : isIntersection[b];
          const trimA = isIntersection[a] ? (hasCwA ? trimDistCw : trimDistPlain) : 0;
          const trimB = isIntersection[b] ? (hasCwB ? trimDistCw : trimDistPlain) : 0;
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
            const roadLanes = (window.TF.config && window.TF.config.TUNING && window.TF.config.TUNING.roadLanes) || 2;
            if (roadLanes >= 4 && rw >= 220) {
              const laneOff = rw * 0.25;
              for (const side of [-1, 1]) {
                for (let s = 0; s < segLen; s += 40) {
                  const dl = Math.min(14, segLen - s);
                  if (dl < 2) continue;
                  const x0 = na.x + ux * (trimA + s);
                  const y0 = na.y + uy * (trimA + s);
                  if (Math.abs(ux) > Math.abs(uy)) {
                    addFlatRect(worldGroup, ux > 0 ? x0 : x0 - dl, y0 + side * laneOff - 1, dl, 2, 0.13, cwMat);
                  } else {
                    addFlatRect(worldGroup, x0 + side * laneOff - 1, uy > 0 ? y0 : y0 - dl, 2, dl, 0.13, cwMat);
                  }
                }
              }
            }
          }

          // Legacy fallback if blueprint lacks selective crosswalks array
          if (!cwList && len >= cwCenter * 2 + cwLen) {
            if (Math.abs(dx) > Math.abs(dy)) {
              const dir = dx > 0 ? 1 : -1;
              if (isIntersection[a]) {
                const cx = na.x + dir * cwCenter;
                for (let i = 0; i < stripeCount; i++) {
                  const off = startOff + i * step;
                  const sx = cx - cwLen / 2, sy = na.y + off - stripeThick / 2;
                  if (!overlapsAlleyOrDriveway(sx, sy, cwLen, stripeThick)) {
                    addFlatRect(worldGroup, sx, sy, cwLen, stripeThick, 0.14, cwMat);
                  }
                }
              }
              if (isIntersection[b]) {
                const cx = nb.x - dir * cwCenter;
                for (let i = 0; i < stripeCount; i++) {
                  const off = startOff + i * step;
                  const sx = cx - cwLen / 2, sy = nb.y + off - stripeThick / 2;
                  if (!overlapsAlleyOrDriveway(sx, sy, cwLen, stripeThick)) {
                    addFlatRect(worldGroup, sx, sy, cwLen, stripeThick, 0.14, cwMat);
                  }
                }
              }
            } else {
              const dir = dy > 0 ? 1 : -1;
              if (isIntersection[a]) {
                const cy = na.y + dir * cwCenter;
                for (let i = 0; i < stripeCount; i++) {
                  const off = startOff + i * step;
                  const sx = na.x + off - stripeThick / 2, sy = cy - cwLen / 2;
                  if (!overlapsAlleyOrDriveway(sx, sy, stripeThick, cwLen)) {
                    addFlatRect(worldGroup, sx, sy, stripeThick, cwLen, 0.14, cwMat);
                  }
                }
              }
              if (isIntersection[b]) {
                const cy = nb.y - dir * cwCenter;
                for (let i = 0; i < stripeCount; i++) {
                  const off = startOff + i * step;
                  const sx = nb.x + off - stripeThick / 2, sy = cy - cwLen / 2;
                  if (!overlapsAlleyOrDriveway(sx, sy, stripeThick, cwLen)) {
                    addFlatRect(worldGroup, sx, sy, stripeThick, cwLen, 0.14, cwMat);
                  }
                }
              }
            }
          }
        }

        // Selective white zebra crosswalk stripes from bp.crosswalks only
        if (cwList) {
          for (let ci = 0; ci < cwList.length; ci++) {
            const cw = cwList[ci];
            if (cw.axis === "v") {
              for (let i = 0; i < stripeCount; i++) {
                const off = startOff + i * step;
                const sx = cw.cx - cwLen / 2;
                const sy = cw.cy + off - stripeThick / 2;
                addFlatRect(worldGroup, sx, sy, cwLen, stripeThick, 0.14, cwMat);
              }
            } else {
              for (let i = 0; i < stripeCount; i++) {
                const off = startOff + i * step;
                const sx = cw.cx + off - stripeThick / 2;
                const sy = cw.cy - cwLen / 2;
                addFlatRect(worldGroup, sx, sy, stripeThick, cwLen, 0.14, cwMat);
              }
            }
          }
        }
      }

      // Building roofs, ceiling lights & storefront signs (elevated on curb plane)
      activeBuildY = curbH;
      const roofMat = getSimpleMat("roof", 0x1a202c, { roughness: 0.92, metalness: 0.1 });
      const ceilingMat = getSimpleMat("ceiling_acoustic_mat", 0xffffff, { map: ceilingTileTex, roughness: 0.92 });
      const ceiling2fMat = trackDisposable(ceilingMat.clone());
      ceiling2fMat.emissive.setHex(0x5c4d38);
      ceiling2fMat.emissiveIntensity = 0.48;
      const plainCeil2fMat = getSimpleMat("plainCeiling2f", 0xd8dce3, { roughness: 0.95, emissive: 0x5c4d38, emissiveIntensity: 0.45 });
      const lightHousingMat = getSimpleMat("ceilLightHousing", 0x1b2330, { roughness: 0.45, metalness: 0.55 });
      const lightBezelMat = getSimpleMat("ceilLightBezel", 0x0f141e, { roughness: 0.4, metalness: 0.65 });
      const trimMat = getSimpleMat("roofTrim", 0x334155, { roughness: 0.6, metalness: 0.25 });
      const lightStripMat = getBasicMat("ceilLight", 0xfff3d6);

      // Cached procedural textures for Pass 2 awnings & rooftop HVAC units
      const awningStripeTex = makeCanvasTex("awning_stripe_tex", 64, (ctx, s) => {
        for (let x = 0; x < s; x += 8) {
          ctx.fillStyle = (Math.floor(x / 8) % 2 === 0) ? "#e5e7eb" : "#94a3b8";
          ctx.fillRect(x, 0, 8, s);
          ctx.fillStyle = "rgba(15, 23, 42, 0.18)";
          ctx.fillRect(x, 0, 1, s);
        }
        const shade = ctx.createLinearGradient(0, 0, 0, s);
        shade.addColorStop(0, "rgba(0, 0, 0, 0.22)");
        shade.addColorStop(1, "rgba(255, 255, 255, 0.05)");
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, s, s);
      });
      const acLouverTex = makeCanvasTex("ac_louver_tex", 64, (ctx, s) => {
        ctx.fillStyle = "#334155";
        ctx.fillRect(0, 0, s, s);
        for (let y = 8; y < s - 8; y += 6) {
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(6, y, s - 12, 3);
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(6, y + 3, s - 12, 1.5);
          ctx.fillStyle = "#475569";
          ctx.fillRect(6, y + 4.5, s - 12, 1.5);
        }
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, s - 4, s - 4);
      });
      const acFanTopTex = makeCanvasTex("ac_fan_top_tex", 64, (ctx, s) => {
        const cx = s / 2;
        const cy = s / 2;
        ctx.fillStyle = "#334155";
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, s - 4, s - 4);
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.arc(cx, cy, s * 0.40, 0, Math.PI * 2);
        ctx.fill();
        // 4 angled fan blades
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = "#334155";
        for (let b = 0; b < 4; b++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(10, -14, 21, -8);
          ctx.quadraticCurveTo(16, 4, 4, 4);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        // Concentric wire grill rings & hub
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 1.5;
        [0.14, 0.25, 0.36].forEach((rf) => {
          ctx.beginPath();
          ctx.arc(cx, cy, s * rf, 0, Math.PI * 2);
          ctx.stroke();
        });
        ctx.fillStyle = "#475569";
        ctx.beginPath();
        ctx.arc(cx, cy, 4, 0, Math.PI * 2);
        ctx.fill();
      });

      const corniceMat = getSimpleMat("cornice", 0x1e2532, { roughness: 0.85 });
      const copingMat = getSimpleMat("roofCoping", 0x262f3e, { roughness: 0.85, metalness: 0.2 });
      const mutedTrimMat = getSimpleMat("roofTrimMuted", 0x3b4658, { roughness: 0.78, metalness: 0.2 });
      const hvacBodyMat = getSimpleMat("hvacBody", 0x64748b, { map: acLouverTex, roughness: 0.65, metalness: 0.35 });
      const hvacTopMat = getSimpleMat("hvacTop", 0xffffff, { map: acFanTopTex, roughness: 0.6, metalness: 0.3 });
      const ductMat = getSimpleMat("roofDuct", 0x64748b, { roughness: 0.45, metalness: 0.55 });
      const ventDarkMat = getSimpleMat("roofVentDark", 0x1e2532, { roughness: 0.7, metalness: 0.4 });
      const downspoutMat = getSimpleMat("downspout", 0x3b4454);
      const porticoMat = getSimpleMat("bankPortico", 0x3b4352, { roughness: 0.78, metalness: 0.25 });
      const canopyMat = getSimpleMat("techCanopy", 0x263142, { roughness: 0.4, metalness: 0.6 });
      const signBackMat = getSimpleMat("winFrame", 0x1e293b, { roughness: 0.5, metalness: 0.5 });
      const uplightCanMat = getSimpleMat("uplightCan", 0x18202c, { roughness: 0.45, metalness: 0.7 });
      const uplightLensMat = getBasicMat("uplightLens", 0xffd28c);
      const doorJambMetalMat = getSimpleMat("doorJambMetal", 0x3b4658, { map: brushedMetalDoorTex, metalness: 0.45, roughness: 0.5 });
      const doorJambWoodMat = getSimpleMat("doorJambWood", 0x7c634f, { map: woodDoorPanelTex, roughness: 0.78 });
      const doorCasingMetalMat = getSimpleMat("doorCasingMetal", 0x262f3e, { roughness: 0.55, metalness: 0.45 });
      const doorCasingWoodMat = getSimpleMat("doorCasingWood", 0x5c4636, { roughness: 0.82 });
      const awningPalette = {
        corner_store: [0x7f2634, 0x1f523a, 0x784c1e, 0x223a63],
        jewelry: [0x5c2751, 0x223a63, 0x334155],
        pawn_shop: [0x784c1e, 0x7f2634, 0x1f523a, 0x334155],
        restaurant: [0x8c232c, 0x1e5638, 0x7a4218],
        liquor_store: [0x3d1e4d, 0x5c2329, 0x1e293b]
      };
      const awningEligibleTypes = new Set(["corner_store", "jewelry", "pawn_shop", "electronics", "atm_plaza", "bank", "restaurant", "liquor_store"]);

      function isDoorLocked(d) {
        for (let i = 0; i < (bp.lockedDoors || []).length; i++) {
          const ld = bp.lockedDoors[i];
          if (Math.hypot(ld.x + ld.w / 2 - d.x, ld.y + ld.h / 2 - d.y) < 28) return true;
        }
        return false;
      }

      const resolveArch = (window.TF.config && window.TF.config.resolveArchetype) || null;
      for (const lot of bp.lots || []) {
        if (!lot.isIndoor) continue;
        const buildingRects = getLotBuildingRects(lot);
        if (!buildingRects.length) continue;
        const baseWallH = getLotWallHeight(lot);
        const palette = getLotAccent(lot);
        const lotSeed = hashLotSeed(lot);
        const tier = getLotTier(lot);
        const arch = resolveArch ? resolveArch(lot.type, lot.tier) : null;
        const isHideoutBldg = lot.type === "hideout_rv" || lot.type === "hideout_shed" || lot.type === "hideout_tent";
        const unlockedDoors = (lot.doors || []).filter((d) => !isDoorLocked(d));
        const accentHex = new THREE.Color(palette.accent).getHex();
        const bandEmInt = tier <= 2 ? WORLD_POLISH.roofBandEmissiveLowTier : WORLD_POLISH.roofBandEmissiveHighTier;
        const accentRoofMat = getSimpleMat(`accent_${lot.type}_t${tier}`, accentHex, {
          roughness: 0.5,
          metalness: 0.25,
          emissive: accentHex,
          emissiveIntensity: bandEmInt
        });
        let bandVariant = "A";
        if (isHideoutBldg || (arch && arch.category !== "commercial")) bandVariant = "D";
        else if (lot.type === "bank") bandVariant = (lotSeed % 2 === 0) ? "C" : "B";
        else if (lot.type === "electronics" || lot.type === "jewelry") bandVariant = ["A", "B", "C"][lotSeed % 3];
        else if (lot.type === "atm_plaza") bandVariant = ["A", "B", "C", "D"][lotSeed % 4];
        else bandVariant = ["B", "D", "C", "D", "A"][lotSeed % 5];

        for (const br of buildingRects) {
          const ur0 = lot.hasUpperFloor && lot.upperFloorRect;
          const isUpperPart = Boolean(ur0 && Math.abs(br.x - ur0.x) < 1 && Math.abs(br.y - ur0.y) < 1 && Math.abs(br.w - ur0.w) < 1 && Math.abs(br.h - ur0.h) < 1);
          const wallH = lot.isHeroTower
            ? ((lot.storyHeight || 112) * 5)
            : (isUpperPart ? (baseWallH + (lot.storyHeight || baseWallH)) : baseWallH);
          // Roof slab / ceiling
          if (lot.type === "hideout_tent") {
            const tentRoofMat = getSimpleMat("tentRoof", 0x6b7f5d, { roughness: 0.95, side: THREE.DoubleSide });
            const ridge = new THREE.Mesh(trackDisposable(new THREE.ConeGeometry(1, 1, 4)), tentRoofMat);
            ridge.position.set(br.x + br.w / 2, wallH + 18, br.y + br.h / 2);
            ridge.rotation.y = Math.PI / 4;
            ridge.scale.set(br.w * 0.75, 36, br.h * 0.75);
            curbLevelGroup.add(ridge);
          } else if (lot.type === "residential_home") {
            const plainCeilMat = getSimpleMat("resCeiling", 0xf2ece1, { roughness: 0.95 });
            queueWorldCeiling(br.x + 2, br.y + 2, br.w - 4, br.h - 4, wallH - 0.15, plainCeilMat, 64);

            // Warm residential ceiling pendants / flush mounts (no commercial troffers)
            const bronzeMat = getSimpleMat("resBronze", 0x5c4632, { metalness: 0.45, roughness: 0.45 });
            const warmGlobeMat = getBasicMat("resWarmGlobe", 0xffebd0);
            const roomCenters = (bp.rooms || []).filter((rm) => rm.lotId === lot.id);
            const lightSpots = roomCenters.length
              ? roomCenters.map((rm) => ({ x: rm.x + rm.w * 0.5, z: rm.y + rm.h * 0.5 }))
              : [{ x: br.x + br.w * 0.35, z: br.y + br.h * 0.5 }, { x: br.x + br.w * 0.78, z: br.y + br.h * 0.5 }];
            for (const ls of lightSpots) {
              queueStaticInstance("cyl", bronzeMat, ls.x, wallH - 1.2, ls.z, 6.2, 2.0, 6.2);
              queueStaticInstance("dome", warmGlobeMat, ls.x, wallH - 3.6, ls.z, 5.2, 3.2, 5.2);
              animatedLights.push({
                key: `res_rm_${ls.x}_${ls.z}`,
                x: ls.x,
                y: wallH - 10,
                z: ls.z,
                color: 0xffdfb0,
                intensity: 2.9,
                distance: 290,
                kind: "room"
              });
            }
            // Warm exterior front porch sconce light above front door
            const frontDoor = (lot.doors || []).find((d) => d.side === "S");
            if (frontDoor) {
              addBox(worldGroup, frontDoor.x + 24, 52, frontDoor.y, 4.5, 6.5, 4.5, bronzeMat);
              addBox(worldGroup, frontDoor.x + 24.8, 53.2, frontDoor.y + 3.4, 2.9, 4.0, 1.8, warmGlobeMat);
              animatedLights.push({
                key: `res_porch_${frontDoor.x}_${frontDoor.y}`,
                x: frontDoor.x + 26,
                y: 56,
                z: frontDoor.y + 18,
                color: 0xffd28a,
                intensity: 2.4,
                distance: 185,
                kind: "room"
              });
            }

            // Pitched gabled or hipped shingled roof (snow-capped automatically via roofShingleMat in worldGroundSurfaces)
            const ov = 10;
            const rx0 = br.x - ov;
            const rx1 = br.x + br.w + ov;
            const rz0 = br.y - ov;
            const rz1 = br.y + br.h + ov;
            const midZ = (rz0 + rz1) * 0.5;
            const eaveLocal = wallH - 1;
            const eaveY = eaveLocal + activeBuildY;
            const ridgeH = 44;
            const ridgeY = eaveY + ridgeH;
            const roofW = rx1 - rx0;
            const halfD = (rz1 - rz0) * 0.5;
            const slopeLen = Math.hypot(halfD, ridgeH);
            const nySlope = halfD / slopeLen;
            const nzSlope = ridgeH / slopeLen;
            const fasciaMat = getSimpleMat("resFasciaWhite", 0xf1ede6, { roughness: 0.72 });
            const ridgeCapMat = getSimpleMat("resRidgeCap", 0x2b313a, { roughness: 0.85 });
            const brickChimneyMat = getSimpleMat("resChimney", 0x7a4236, { roughness: 0.92 });
            const gableSidingMat = getLotExteriorMat(lot);

            // Eave fascia trim around roof perimeter
            addBox(worldGroup, rx0, eaveLocal - 3.5, rz1 - 2, roofW, 4.5, 2.2, fasciaMat);
            addBox(worldGroup, rx0, eaveLocal - 3.5, rz0, roofW, 4.5, 2.2, fasciaMat);
            addBox(worldGroup, rx0, eaveLocal - 3.5, rz0, 2.2, 4.5, rz1 - rz0, fasciaMat);
            addBox(worldGroup, rx1 - 2.2, eaveLocal - 3.5, rz0, 2.2, 4.5, rz1 - rz0, fasciaMat);

            if (lot.roofStyle === "hipped") {
              const hipInset = Math.min(br.h * 0.45, 92);
              const ridgeX0 = rx0 + hipInset;
              const ridgeX1 = rx1 - hipInset;
              const ridgeSpan = ridgeX1 - ridgeX0;
              // South trapezoid slope (+Y, +Z)
              pushWorldQuad(roofShingleMat,
                [rx0, eaveY, rz1], [rx1, eaveY, rz1], [ridgeX1, ridgeY, midZ], [ridgeX0, ridgeY, midZ],
                0, nySlope, nzSlope,
                0, 0, roofW / 72, 0, (hipInset + ridgeSpan) / 72, slopeLen / 72, hipInset / 72, slopeLen / 72);
              // North trapezoid slope (+Y, -Z)
              pushWorldQuad(roofShingleMat,
                [rx1, eaveY, rz0], [rx0, eaveY, rz0], [ridgeX0, ridgeY, midZ], [ridgeX1, ridgeY, midZ],
                0, nySlope, -nzSlope,
                0, 0, roofW / 72, 0, (hipInset + ridgeSpan) / 72, slopeLen / 72, hipInset / 72, slopeLen / 72);
              const hipLen = Math.hypot(hipInset, ridgeH);
              const nxHip = ridgeH / hipLen;
              const nyHip = hipInset / hipLen;
              // West hip triangle (-X, +Y)
              pushWorldTri(roofShingleMat,
                [rx0, eaveY, rz0], [rx0, eaveY, rz1], [ridgeX0, ridgeY, midZ],
                -nxHip, nyHip, 0,
                0, 0, (rz1 - rz0) / 72, 0, halfD / 72, hipLen / 72);
              // East hip triangle (+X, +Y)
              pushWorldTri(roofShingleMat,
                [rx1, eaveY, rz1], [rx1, eaveY, rz0], [ridgeX1, ridgeY, midZ],
                nxHip, nyHip, 0,
                0, 0, (rz1 - rz0) / 72, 0, halfD / 72, hipLen / 72);
              // Ridge cap bar
              addBox(worldGroup, ridgeX0, eaveLocal + ridgeH - 1.2, midZ - 3, ridgeSpan, 3.2, 6, ridgeCapMat);
            } else {
              // Gabled roof: South & North slope quads + West & East siding gable triangles
              pushWorldQuad(roofShingleMat,
                [rx0, eaveY, rz1], [rx1, eaveY, rz1], [rx1, ridgeY, midZ], [rx0, ridgeY, midZ],
                0, nySlope, nzSlope,
                0, 0, roofW / 72, 0, roofW / 72, slopeLen / 72, 0, slopeLen / 72);
              pushWorldQuad(roofShingleMat,
                [rx1, eaveY, rz0], [rx0, eaveY, rz0], [rx0, ridgeY, midZ], [rx1, ridgeY, midZ],
                0, nySlope, -nzSlope,
                0, 0, roofW / 72, 0, roofW / 72, slopeLen / 72, 0, slopeLen / 72);
              pushWorldTri(gableSidingMat,
                [br.x, eaveY, br.y], [br.x, eaveY, br.y + br.h], [br.x, ridgeY, midZ],
                -1, 0, 0,
                0, 0, br.h / 64, 0, (br.h * 0.5) / 64, ridgeH / 64);
              pushWorldTri(gableSidingMat,
                [br.x + br.w, eaveY, br.y + br.h], [br.x + br.w, eaveY, br.y], [br.x + br.w, ridgeY, midZ],
                1, 0, 0,
                0, 0, br.h / 64, 0, (br.h * 0.5) / 64, ridgeH / 64);
              // Ridge cap bar
              addBox(worldGroup, rx0, eaveLocal + ridgeH - 1.2, midZ - 3, roofW, 3.2, 6, ridgeCapMat);
            }
            // Small residential brick chimney
            const chX = br.x + (lot.driveOnEast ? 62 : br.w - 86);
            const chZ = br.y + 42;
            const resChimneyCapMat = getSimpleMat("resChimneyCap", 0x646e7d, { roughness: 0.85, metalness: 0.08 });
            addBox(worldGroup, chX, eaveLocal + 14, chZ, 22, ridgeH + 4, 22, brickChimneyMat);
            addBox(worldGroup, chX - 2, eaveLocal + ridgeH + 17, chZ - 2, 26, 3.2, 26, resChimneyCapMat);
          } else {
            // Check neighbor roof edges to avoid overlapping roof slabs, cornices & parapets at interior seams
            const ptInOtherRoof = (px, py) => {
              if (buildingRects.length <= 1) return false;
              for (let ri = 0; ri < buildingRects.length; ri++) {
                const o = buildingRects[ri];
                if (o === br) continue;
                if (px > o.x && px < o.x + o.w && py > o.y && py < o.y + o.h) return true;
              }
              return false;
            };
            const subtractSpan = (a0, a1, side) => {
              let segs = [[a0, a1]];
              if (buildingRects.length <= 1) return segs;
              for (let ri = 0; ri < buildingRects.length; ri++) {
                const o = buildingRects[ri];
                if (o === br) continue;
                let touches = false;
                let c0 = 0, c1 = 0;
                if (side === "N" && Math.abs((o.y + o.h) - br.y) < 2) { touches = true; c0 = o.x; c1 = o.x + o.w; }
                else if (side === "S" && Math.abs(o.y - (br.y + br.h)) < 2) { touches = true; c0 = o.x; c1 = o.x + o.w; }
                else if (side === "W" && Math.abs((o.x + o.w) - br.x) < 2) { touches = true; c0 = o.y; c1 = o.y + o.h; }
                else if (side === "E" && Math.abs(o.x - (br.x + br.w)) < 2) { touches = true; c0 = o.y; c1 = o.y + o.h; }
                if (!touches) continue;
                const next = [];
                for (let si = 0; si < segs.length; si++) {
                  const [s0, s1] = segs[si];
                  const ix0 = Math.max(s0, c0);
                  const ix1 = Math.min(s1, c1);
                  if (ix1 <= ix0) { next.push([s0, s1]); continue; }
                  if (ix0 > s0) next.push([s0, ix0]);
                  if (ix1 < s1) next.push([ix1, s1]);
                }
                segs = next;
                if (!segs.length) break;
              }
              return segs;
            };
            const hasNeighborSide = (side) => {
              if (buildingRects.length <= 1) return false;
              for (let ri = 0; ri < buildingRects.length; ri++) {
                const o = buildingRects[ri];
                if (o === br) continue;
                const ox = Math.min(br.x + br.w, o.x + o.w) > Math.max(br.x, o.x) + 1;
                const oy = Math.min(br.y + br.h, o.y + o.h) > Math.max(br.y, o.y) + 1;
                if (side === "N" && ox && Math.abs((o.y + o.h) - br.y) < 2) return true;
                if (side === "S" && ox && Math.abs(o.y - (br.y + br.h)) < 2) return true;
                if (side === "W" && oy && Math.abs((o.x + o.w) - br.x) < 2) return true;
                if (side === "E" && oy && Math.abs(o.x - (br.x + br.w)) < 2) return true;
              }
              return false;
            };
            const ovN = hasNeighborSide("N") ? 0 : 1;
            const ovS = hasNeighborSide("S") ? 0 : 1;
            const ovW = hasNeighborSide("W") ? 0 : 1;
            const ovE = hasNeighborSide("E") ? 0 : 1;
            if (lot.isHeroTower && lot.roofStairCutout) {
              const rc = lot.roofStairCutout;
              const emitRoofCut = (x0, y0, rw, rh, fn) => {
                const lW = rc.x - x0;
                const rX = rc.x + rc.w;
                const rW = (x0 + rw) - rX;
                const tH = rc.y - y0;
                const bY0 = rc.y + rc.h;
                const bH = (y0 + rh) - bY0;
                if (lW > 0.5) fn(x0, y0, lW, rh);
                if (rW > 0.5) fn(rX, y0, rW, rh);
                if (tH > 0.5) fn(rc.x, y0, rc.w, tH);
                if (bH > 0.5) fn(rc.x, bY0, rc.w, bH);
              };
              // 6F walkable roof deck flush at wallH (top = wallH, underside = wallH - 4.0) with real stairwell shaft cutout
              emitRoofCut(br.x - ovW, br.y - ovN, br.w + ovW + ovE, br.h + ovN + ovS, (rx, ry, rw, rh) => {
                addBox(worldGroup, rx, wallH - 4.0, ry, rw, 4.0, rh, roofMat);
              });
              const hasTroffersT = !arch || arch.hasCeilingTroffers;
              const ceilMatT = hasTroffersT ? ceiling2fMat : plainCeil2fMat;
              const ceilTileT = hasTroffersT ? WORLD_POLISH.ceilingTileSize : 64;
              emitRoofCut(br.x + 2, br.y + 2, br.w - 4, br.h - 4, (rx, ry, rw, rh) => {
                queueWorldCeiling(rx, ry, rw, rh, wallH - 4.15, ceilMatT, ceilTileT);
              });
              // Enclosed 6F Rooftop Stairwell Bulkhead roof cap + cornice lip
              if (lot.roofBulkhead) {
                const bhObj = lot.roofBulkhead;
                const bhTop = wallH + (bhObj.height || 96);
                addBox(worldGroup, bhObj.x - 4, bhTop, bhObj.y - 4, bhObj.w + 8, 6, bhObj.h + 8, corniceMat);
                addBox(worldGroup, bhObj.x - 2, bhTop + 6, bhObj.y - 2, bhObj.w + 4, 3, bhObj.h + 4, roofMat);
              }
            } else {
              addBox(worldGroup, br.x - ovW, wallH, br.y - ovN, br.w + ovW + ovE, 8, br.h + ovN + ovS, roofMat);
              const hasTroffers = !arch || arch.hasCeilingTroffers;
              if (hasTroffers) {
                queueWorldCeiling(br.x + 2, br.y + 2, br.w - 4, br.h - 4, wallH - 0.15, isUpperPart ? ceiling2fMat : ceilingMat, WORLD_POLISH.ceilingTileSize);
              } else {
                const plainCeilMat = getSimpleMat("plainCeiling", 0xd8dce3, { roughness: 0.95 });
                queueWorldCeiling(br.x + 2, br.y + 2, br.w - 4, br.h - 4, wallH - 0.15, isUpperPart ? plainCeil2fMat : plainCeilMat, 64);
              }
            }
            const hasTroffers = !arch || arch.hasCeilingTroffers;
            // Interior ceiling fluorescent fixtures wrapped in slim dark metallic housings + warm room light
            const cols = Math.max(1, Math.min(4, Math.round(br.w / 240)));
            const rows = Math.max(1, Math.min(4, Math.round(br.h / 240)));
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
                if (hasTroffers) {
                  // Troffer housing box + raised metallic side bezel rails & end caps
                  addBox(worldGroup, lx - 30, wallH - 2.2, lz - 6, 60, 2.0, 12, lightHousingMat);
                  addBox(worldGroup, lx - 30, wallH - 2.8, lz - 6, 60, 0.8, 1.5, lightBezelMat);
                  addBox(worldGroup, lx - 30, wallH - 2.8, lz + 4.5, 60, 0.8, 1.5, lightBezelMat);
                  addBox(worldGroup, lx - 30, wallH - 2.8, lz - 4.5, 1.8, 0.8, 9, lightBezelMat);
                  addBox(worldGroup, lx + 28.2, wallH - 2.8, lz - 4.5, 1.8, 0.8, 9, lightBezelMat);
                  // Recessed glowing diffuser panel
                  addBox(worldGroup, lx - 27, wallH - 2.6, lz - 3.8, 54, 1.0, 7.6, lightStripMat);
                }
                animatedLights.push({
                  key: `rm_${lx}_${lz}`,
                  x: lx,
                  y: wallH - 12,
                  z: lz,
                  color: roomTint,
                  intensity: 2.8,
                  distance: 370,
                  kind: "room"
                });
              }
            }
            // Roof cornice overhang beneath parapet (split cleanly around interior seam edges on multi-part buildings)
            const cSegsN = subtractSpan(br.x - 4, br.x + br.w + 4, "N");
            for (const [s0, s1] of cSegsN) addBox(worldGroup, s0, wallH - 3.6, br.y - 4, s1 - s0, 2.4, 4.5, corniceMat);
            const cSegsS = subtractSpan(br.x - 4, br.x + br.w + 4, "S");
            for (const [s0, s1] of cSegsS) addBox(worldGroup, s0, wallH - 3.6, br.y + br.h - 0.5, s1 - s0, 2.4, 4.5, corniceMat);
            const cSegsW = subtractSpan(br.y + 0.5, br.y + br.h - 0.5, "W");
            for (const [s0, s1] of cSegsW) addBox(worldGroup, br.x - 4, wallH - 3.6, s0, 4.5, 2.4, Math.max(0, s1 - s0), corniceMat);
            const cSegsE = subtractSpan(br.y + 0.5, br.y + br.h - 0.5, "E");
            for (const [s0, s1] of cSegsE) addBox(worldGroup, br.x + br.w - 0.5, wallH - 3.6, s0, 4.5, 2.4, Math.max(0, s1 - s0), corniceMat);

            // Helper to draw all 4 parapet sides with clean butt joints and zero interior seam overlap
            const addParapetRing = (y0, h, proud, thick, matN, matS, matW, matE, preferWE = false) => {
              const pN = subtractSpan(preferWE ? br.x - proud + thick : br.x - proud, preferWE ? br.x + br.w + proud - thick : br.x + br.w + proud, "N");
              const pS = subtractSpan(preferWE ? br.x - proud + thick : br.x - proud, preferWE ? br.x + br.w + proud - thick : br.x + br.w + proud, "S");
              const pW = subtractSpan(preferWE ? br.y - proud : br.y - proud + thick, preferWE ? br.y + br.h + proud : br.y + br.h + proud - thick, "W");
              const pE = subtractSpan(preferWE ? br.y - proud : br.y - proud + thick, preferWE ? br.y + br.h + proud : br.y + br.h + proud - thick, "E");
              for (const [s0, s1] of pN) if (s1 > s0) addBox(worldGroup, s0, y0, br.y - proud, s1 - s0, h, thick, matN);
              for (const [s0, s1] of pS) if (s1 > s0) addBox(worldGroup, s0, y0, br.y + br.h + proud - thick, s1 - s0, h, thick, matS);
              for (const [s0, s1] of pW) if (s1 > s0) addBox(worldGroup, br.x - proud, y0, s0, thick, h, s1 - s0, matW);
              for (const [s0, s1] of pE) if (s1 > s0) addBox(worldGroup, br.x + br.w + proud - thick, y0, s0, thick, h, s1 - s0, matE);
            };

            if (bandVariant === "A") {
              // Variant A: Full accent band (cleanly proud of br - 1.0 roof slab)
              addParapetRing(wallH - 1.0, 3.6, 3.6, 2.2, accentRoofMat, accentRoofMat, accentRoofMat, accentRoofMat);
            } else if (bandVariant === "B") {
              // Variant B: Segmented / front-only accent band on door-facing facades
              const matchDoorSides = (doorsList) => {
                const sides = { N: false, S: false, W: false, E: false };
                for (const dd of doorsList) {
                  if (dd.side === "N" && Math.abs(dd.y - br.y) < 1.5 && dd.x >= br.x - 1 && dd.x <= br.x + br.w + 1) sides.N = true;
                  if (dd.side === "S" && Math.abs(dd.y - (br.y + br.h)) < 1.5 && dd.x >= br.x - 1 && dd.x <= br.x + br.w + 1) sides.S = true;
                  if (dd.side === "W" && Math.abs(dd.x - br.x) < 1.5 && dd.y >= br.y - 1 && dd.y <= br.y + br.h + 1) sides.W = true;
                  if (dd.side === "E" && Math.abs(dd.x - (br.x + br.w)) < 1.5 && dd.y >= br.y - 1 && dd.y <= br.y + br.h + 1) sides.E = true;
                }
                return sides;
              };
              let frontSides = matchDoorSides(unlockedDoors);
              if (!frontSides.N && !frontSides.S && !frontSides.W && !frontSides.E) {
                frontSides = matchDoorSides(lot.doors || []);
              }
              if (!frontSides.N && !frontSides.S && !frontSides.W && !frontSides.E) {
                frontSides.S = true;
              }
              const preferWE = (frontSides.W || frontSides.E) && !frontSides.N && !frontSides.S;
              addParapetRing(
                wallH - 1.0, 3.6, 3.6, 2.2,
                frontSides.N ? accentRoofMat : copingMat,
                frontSides.S ? accentRoofMat : copingMat,
                frontSides.W ? accentRoofMat : copingMat,
                frontSides.E ? accentRoofMat : copingMat,
                preferWE
              );
            } else if (bandVariant === "C") {
              // Variant C: Double / stepped fascia trim with clean vertical/outward clearance (no coplanar shimmer)
              addParapetRing(wallH - 1.0, 2.0, 3.4, 2.0, accentRoofMat, accentRoofMat, accentRoofMat, accentRoofMat);
              addParapetRing(wallH + 1.15, 4.0, 4.0, 2.4, copingMat, copingMat, copingMat, copingMat);
              if (tier === 3 || (lotSeed & 1) === 1) {
                addParapetRing(wallH + 5.3, 2.0, 3.6, 2.2, accentRoofMat, accentRoofMat, accentRoofMat, accentRoofMat);
              }
            } else {
              // Variant D: Plain / unlit weathered dark coping parapet + upper lip
              addParapetRing(wallH - 1.0, 4.4, 3.8, 2.2, copingMat, copingMat, copingMat, copingMat);
              addParapetRing(wallH + 3.55, 1.8, 4.2, 2.4, mutedTrimMat, mutedTrimMat, mutedTrimMat, mutedTrimMat);
            }

            // Rooftop mechanical cluster: louvered HVAC units with fan grills, ducts, vents, hatch & downspout
            if (!arch || arch.hasRoofHvac) {
              const roofY = wallH + 8;
              const rSeed = (lotSeed ^ Math.imul(Math.round(br.x), 374761393) ^ Math.imul(Math.round(br.y), 668265263)) >>> 0;
              const clampX = (val, w) => Math.max(br.x + 18, Math.min(br.x + br.w - w - 18, val));
              const clampZ = (val, d) => Math.max(br.y + 18, Math.min(br.y + br.h - d - 18, val));

              const placeHvacUnit = (ux, uz, uw, uh, ud) => {
                if (uw <= 16 || ud <= 16) return;
                addBox(worldGroup, ux - 1.5, roofY, uz - 1.5, uw + 3, 2.4, ud + 3, ventDarkMat);
                addBox(worldGroup, ux, roofY + 2.4, uz, uw, uh, ud, hvacBodyMat);
                addBox(worldGroup, ux - 0.6, roofY + 2.4 + uh, uz - 0.6, uw + 1.2, 1.2, ud + 1.2, ventDarkMat);
                const fanSz = Math.min(uw, ud) * 0.74;
                queueStaticInstance("plane", hvacTopMat, ux + uw / 2, roofY + 3.72 + uh, uz + ud / 2, fanSz, fanSz, 1, -Math.PI / 2, 0, 0);
              };

              const pW = Math.min(br.w > 260 ? 54 : 42, Math.max(24, br.w - 40));
              const pH = br.w > 260 ? 20 : 16;
              const pD = Math.min(br.h > 240 ? 38 : 30, Math.max(20, br.h - 40));
              const quad = rSeed % 4;
              const px = clampX((quad === 0 || quad === 2) ? br.x + 26 : br.x + br.w - pW - 26, pW);
              const pz = clampZ((quad === 0 || quad === 1) ? br.y + 26 : br.y + br.h - pD - 26, pD);
              placeHvacUnit(px, pz, pW, pH, pD);

              // Sheet-metal duct run & curb elbow extending inward from primary HVAC
              const ductLen = 24 + (rSeed % 15);
              if (br.w >= 150 && br.h >= 120) {
                if ((rSeed & 2) === 0) {
                  const dirX = (px + pW / 2 < br.x + br.w / 2) ? 1 : -1;
                  const dx0 = dirX > 0 ? px + pW : px - ductLen;
                  const dz0 = pz + pD * 0.5 - 5;
                  if (dx0 >= br.x + 14 && dx0 + ductLen <= br.x + br.w - 14) {
                    addBox(worldGroup, dx0, roofY + 2.5, dz0, ductLen, 9, 10, ductMat);
                    const elbowX = dirX > 0 ? dx0 + ductLen - 2 : dx0 - 10;
                    addBox(worldGroup, elbowX, roofY, dz0 - 1, 12, 12, 12, ventDarkMat);
                  }
                } else {
                  const dirZ = (pz + pD / 2 < br.y + br.h / 2) ? 1 : -1;
                  const dx0 = px + pW * 0.5 - 5;
                  const dz0 = dirZ > 0 ? pz + pD : pz - ductLen;
                  if (dz0 >= br.y + 14 && dz0 + ductLen <= br.y + br.h - 14) {
                    addBox(worldGroup, dx0, roofY + 2.5, dz0, 10, 9, ductLen, ductMat);
                    const elbowZ = dirZ > 0 ? dz0 + ductLen - 2 : dz0 - 10;
                    addBox(worldGroup, dx0 - 1, roofY, elbowZ, 12, 12, 12, ventDarkMat);
                  }
                }
              }

              // Twin HVAC unit on larger roofs
              if (br.w >= 320 || br.h >= 320) {
                const tW = 38, tH = 15, tD = 28;
                const tx = br.w >= 320
                  ? clampX((quad === 0 || quad === 2) ? px + pW + 22 : px - tW - 22, tW)
                  : clampX(px + 4, tW);
                const tz = br.w >= 320
                  ? clampZ(pz + 4, tD)
                  : clampZ((quad === 0 || quad === 1) ? pz + pD + 22 : pz - tD - 22, tD);
                if (Math.hypot(tx - px, tz - pz) > 40) {
                  placeHvacUnit(tx, tz, tW, tH, tD);
                }
              }

              // Cylindrical mushroom exhaust vents (1-2) near opposite corner
              const ventCount = (br.w >= 200 || br.h >= 200) ? 2 : 1;
              const oppX = (quad === 0 || quad === 2) ? br.x + br.w - 38 : br.x + 38;
              const oppZ = (quad === 0 || quad === 1) ? br.y + br.h - 38 : br.y + 38;
              for (let vi = 0; vi < ventCount; vi++) {
                const vx = Math.max(br.x + 22, Math.min(br.x + br.w - 22, oppX + (vi === 0 ? 0 : ((quad === 0 || quad === 2) ? -28 : 28))));
                const vz = Math.max(br.y + 22, Math.min(br.y + br.h - 22, oppZ + (vi === 0 ? 0 : ((quad === 0 || quad === 1) ? -14 : 14))));
                queueStaticInstance("cyl", ductMat, vx, roofY + 5, vz, 3.5, 10, 3.5);
                queueStaticInstance("cyl", ventDarkMat, vx, roofY + 10.5, vz, 6.5, 3, 6.5);
              }

              // Roof access hatch on medium/large roofs in a free quadrant
              if (br.w >= 190 && br.h >= 170) {
                const hx = clampX((quad === 0 || quad === 2) ? br.x + br.w - 58 : br.x + 34, 24);
                const hz = clampZ((quad === 0 || quad === 1) ? br.y + 30 : br.y + br.h - 50, 20);
                if (Math.hypot(hx - px, hz - pz) > 48) {
                  addBox(worldGroup, hx, roofY, hz, 24, 7.5, 20, trimMat);
                  addBox(worldGroup, hx - 1.2, roofY + 7.5, hz - 1.2, 26.4, 2.0, 22.4, ventDarkMat);
                }
              }

              queueStaticInstance("cyl", downspoutMat, br.x - 1.5, wallH / 2, br.y + 6, 1.5, wallH, 1.5);
            }
          }
        }

        const br = lot.buildingRect || buildingRects[0];
        const doorH = lot.type === "hideout_tent" ? 48 : 72;
        const wallH = baseWallH;
        const topBound = wallH - 1;
        const availH = topBound - doorH;

        // Storefront signs (neon-lit vs. plain painted/metal) & awnings/canopies on unlocked entrances
        if ((!arch || arch.hasSign) && lot.label && lot.doors && lot.doors.length && availH >= 12) {
          const signH = Math.min(24, availH - 4);
          let sy = (doorH + topBound) / 2;
          if (availH >= 28) {
            const yShift = (((lotSeed >>> 4) % 3) - 1) * 2.0;
            sy = Math.max(doorH + 2.0 + signH / 2, Math.min(topBound - 1.5 - signH / 2, sy + yShift));
          }
          const signMode =
            lot.type === "bank" ? ((lotSeed % 3 === 0) ? "plain" : "uplight")
            : lot.type === "jewelry" ? ["uplight", "neon", "uplight", "plain"][lotSeed % 4]
            : lot.type === "electronics" ? ["neon", "neon", "flicker", "uplight"][lotSeed % 4]
            : lot.type === "atm_plaza" ? ["neon", "flicker", "uplight", "plain"][lotSeed % 4]
            : lot.type === "pawn_shop" ? ["flicker", "plain", "neon", "flicker"][lotSeed % 4]
            : lot.type === "restaurant" ? ["neon", "uplight", "neon", "plain"][lotSeed % 4]
            : lot.type === "gas_station" ? ["neon", "neon", "uplight"][lotSeed % 3]
            : lot.type === "liquor_store" ? ["neon", "flicker", "neon"][lotSeed % 3]
            : lot.type === "corner_store" ? ["plain", "flicker", "uplight", "neon", "flicker"][lotSeed % 5]
            : ["neon", "plain", "flicker", "uplight"][lotSeed % 4];
          const isNeonOrFlicker = signMode === "neon" || signMode === "flicker";
          const isUplight = signMode === "uplight";
          const signArchetype =
            lot.type === "bank" ? ((lotSeed % 2 === 0) ? "roofline" : "pediment")
            : lot.type === "jewelry" ? ["pediment", "vertical", "fascia", "roofline"][lotSeed % 4]
            : lot.type === "electronics" ? ["roofline", "fascia", "blade", "pediment"][lotSeed % 4]
            : lot.type === "atm_plaza" ? ["blade", "fascia", "roofline", "pediment"][lotSeed % 4]
            : lot.type === "pawn_shop" ? ["vertical", "blade", "fascia", "pediment"][lotSeed % 4]
            : lot.type === "restaurant" ? ["fascia", "pediment", "blade"][lotSeed % 3]
            : lot.type === "gas_station" ? "fascia"
            : lot.type === "liquor_store" ? ["vertical", "blade", "fascia"][lotSeed % 3]
            : lot.type === "corner_store" ? ["fascia", "blade", "vertical", "pediment"][lotSeed % 4]
            : "fascia";
          const signFont =
            lot.type === "electronics" ? "tech"
            : (lot.type === "bank" || lot.type === "jewelry") ? "serif"
            : lot.type === "pawn_shop" ? "vintage"
            : "condensed";
          const signShape =
            lot.type === "bank" ? "plaque"
            : lot.type === "jewelry" ? ((lotSeed % 2 === 0) ? "plaque" : "marquee")
            : lot.type === "electronics" ? ((lotSeed % 2 === 0) ? "marquee" : "rect")
            : lot.type === "atm_plaza" ? ((lotSeed % 3 === 0) ? "marquee" : "rect")
            : lot.type === "pawn_shop" ? (signMode === "plain" ? "bracketed" : ((lotSeed % 2 === 0) ? "marquee" : "rect"))
            : (signMode === "plain" ? "bracketed" : ["rect", "marquee", "bracketed"][lotSeed % 3]);
          const signBottom = sy - signH / 2;
          const awningTopY = Math.min(73.2, signBottom - 0.8);
          const hasAwning =
            WORLD_POLISH.awningEnabled &&
            (!arch || arch.hasAwning) &&
            (lot.type === "bank" || ((lot.type === "corner_store" || lot.type === "pawn_shop") ? (lotSeed % 5) !== 4 : true));

          const addUplightFixtures = (side, centerCoord, wallPlane, w, h, botY, isRoof = false) => {
            const railW = w * 0.86;
            const railY = isRoof ? (botY - 1.4) : Math.max(doorH + 0.3, botY - 1.4);
            const canCount = w >= 100 ? 3 : 2;
            const washMat = trackDisposable(new THREE.MeshBasicMaterial({
              map: radialGlowTex,
              color: 0xffcf87,
              transparent: true,
              opacity: 0.11,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide
            }));
            uplightWashes.push({ washMat, baseOpacity: 0.11 });
            const wash = new THREE.Mesh(unitPlaneGeo, washMat);
            wash.scale.set(w * 0.92, h * 0.62, 1);

            if (side === "N") {
              addBox(worldGroup, centerCoord - railW / 2, railY, wallPlane - 3.8, railW, 1.0, 3.8, signBackMat);
              for (let ci = 0; ci < canCount; ci++) {
                const cx = centerCoord - railW * 0.38 + (canCount > 1 ? (railW * 0.76 * ci) / (canCount - 1) : railW * 0.38);
                addBox(worldGroup, cx - 1.7, railY + 0.5, wallPlane - 6.0, 3.4, 2.4, 2.8, uplightCanMat);
                addBox(worldGroup, cx - 1.1, railY + 2.9, wallPlane - 5.5, 2.2, 0.5, 1.8, uplightLensMat);
              }
              wash.position.set(centerCoord, botY + h * 0.30, wallPlane - 2.28);
              wash.rotation.y = Math.PI;
            } else if (side === "S") {
              addBox(worldGroup, centerCoord - railW / 2, railY, wallPlane, railW, 1.0, 3.8, signBackMat);
              for (let ci = 0; ci < canCount; ci++) {
                const cx = centerCoord - railW * 0.38 + (canCount > 1 ? (railW * 0.76 * ci) / (canCount - 1) : railW * 0.38);
                addBox(worldGroup, cx - 1.7, railY + 0.5, wallPlane + 3.2, 3.4, 2.4, 2.8, uplightCanMat);
                addBox(worldGroup, cx - 1.1, railY + 2.9, wallPlane + 3.7, 2.2, 0.5, 1.8, uplightLensMat);
              }
              wash.position.set(centerCoord, botY + h * 0.30, wallPlane + 2.28);
            } else if (side === "W") {
              addBox(worldGroup, wallPlane - 3.8, railY, centerCoord - railW / 2, 3.8, 1.0, railW, signBackMat);
              for (let ci = 0; ci < canCount; ci++) {
                const cz = centerCoord - railW * 0.38 + (canCount > 1 ? (railW * 0.76 * ci) / (canCount - 1) : railW * 0.38);
                addBox(worldGroup, wallPlane - 6.0, railY + 0.5, cz - 1.7, 2.8, 2.4, 3.4, uplightCanMat);
                addBox(worldGroup, wallPlane - 5.5, railY + 2.9, cz - 1.1, 1.8, 0.5, 2.2, uplightLensMat);
              }
              wash.position.set(wallPlane - 2.28, botY + h * 0.30, centerCoord);
              wash.rotation.y = -Math.PI / 2;
            } else {
              addBox(worldGroup, wallPlane, railY, centerCoord - railW / 2, 3.8, 1.0, railW, signBackMat);
              for (let ci = 0; ci < canCount; ci++) {
                const cz = centerCoord - railW * 0.38 + (canCount > 1 ? (railW * 0.76 * ci) / (canCount - 1) : railW * 0.38);
                addBox(worldGroup, wallPlane + 3.2, railY + 0.5, cz - 1.7, 2.8, 2.4, 3.4, uplightCanMat);
                addBox(worldGroup, wallPlane + 3.7, railY + 2.9, cz - 1.1, 1.8, 0.5, 2.2, uplightLensMat);
              }
              wash.position.set(wallPlane + 2.28, botY + h * 0.30, centerCoord);
              wash.rotation.y = Math.PI / 2;
            }
            curbLevelGroup.add(wash);
          };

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
              const effArch = (signArchetype === "roofline" && faceSpan < 140) ? "pediment" : signArchetype;

              if (effArch === "roofline") {
                const rsW = Math.min(faceSpan - 28, 168);
                const rsH = 24;
                const rsY = wallH + 6.5 + rsH / 2;
                const rHalf = rsW / 2 + 10;
                const rTex = makeSignTexture(lot.label, palette.accent, palette.signBg, rsW / rsH, signMode, signFont, signShape, "roofline");
                const rMat = trackDisposable(
                  isNeonOrFlicker
                    ? new THREE.MeshBasicMaterial({ map: rTex, side: THREE.DoubleSide })
                    : new THREE.MeshLambertMaterial({ map: rTex, side: THREE.DoubleSide })
                );
                const rSign = new THREE.Mesh(unitPlaneGeo, rMat);
                rSign.scale.set(rsW, rsH, 1);
                let rHalo = null;
                let rHaloMat = null;
                if (isNeonOrFlicker) {
                  rHaloMat = trackDisposable(new THREE.MeshBasicMaterial({
                    map: radialGlowTex,
                    color: accentHex,
                    transparent: true,
                    opacity: NIGHT_THEME.haloSignOpacity,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide
                  }));
                  rHalo = new THREE.Mesh(unitPlaneGeo, rHaloMat);
                  rHalo.scale.set(rsW * 1.16, rsH * 1.7, 1);
                  emissiveSigns.push({ mode: signMode, mat: rMat, haloMat: rHaloMat, baseHaloOpacity: NIGHT_THEME.haloSignOpacity });
                }
                if (signMode === "flicker") {
                  flickeringSigns.push({
                    mat: rMat,
                    haloMat: rHaloMat,
                    baseHaloOpacity: NIGHT_THEME.haloSignOpacity,
                    seed: (lotSeed % 997) * 0.13 + (d.x + d.y) * 0.01
                  });
                }
                const strutCount = rsW >= 130 ? 4 : 3;
                if (d.side === "N") {
                  const rcx = Math.max(r.x + rHalf, Math.min(r.x + r.w - rHalf, d.x));
                  addBox(worldGroup, rcx - rsW / 2 - 1.2, rsY - rsH / 2 - 1.0, d.y - 2.0, rsW + 2.4, rsH + 2.0, 2.0, signBackMat);
                  for (let si = 0; si < strutCount; si++) {
                    const sx = rcx - rsW * 0.38 + (rsW * 0.76 * si) / (strutCount - 1);
                    addBox(worldGroup, sx - 0.9, wallH + 4, d.y + 0.5, 1.8, 10, 1.8, signBackMat);
                  }
                  rSign.position.set(rcx, rsY, d.y - 2.22);
                  rSign.rotation.y = Math.PI;
                  if (rHalo) { rHalo.position.set(rcx, rsY, d.y - 2.08); rHalo.rotation.y = Math.PI; }
                  if (isUplight) addUplightFixtures("N", rcx, d.y, rsW, rsH, rsY - rsH / 2, true);
                } else if (d.side === "S") {
                  const rcx = Math.max(r.x + rHalf, Math.min(r.x + r.w - rHalf, d.x));
                  addBox(worldGroup, rcx - rsW / 2 - 1.2, rsY - rsH / 2 - 1.0, d.y, rsW + 2.4, rsH + 2.0, 2.0, signBackMat);
                  for (let si = 0; si < strutCount; si++) {
                    const sx = rcx - rsW * 0.38 + (rsW * 0.76 * si) / (strutCount - 1);
                    addBox(worldGroup, sx - 0.9, wallH + 4, d.y - 2.3, 1.8, 10, 1.8, signBackMat);
                  }
                  rSign.position.set(rcx, rsY, d.y + 2.22);
                  if (rHalo) rHalo.position.set(rcx, rsY, d.y + 2.08);
                  if (isUplight) addUplightFixtures("S", rcx, d.y, rsW, rsH, rsY - rsH / 2, true);
                } else if (d.side === "W") {
                  const rcz = Math.max(r.y + rHalf, Math.min(r.y + r.h - rHalf, d.y));
                  addBox(worldGroup, d.x - 2.0, rsY - rsH / 2 - 1.0, rcz - rsW / 2 - 1.2, 2.0, rsH + 2.0, rsW + 2.4, signBackMat);
                  for (let si = 0; si < strutCount; si++) {
                    const sz = rcz - rsW * 0.38 + (rsW * 0.76 * si) / (strutCount - 1);
                    addBox(worldGroup, d.x + 0.5, wallH + 4, sz - 0.9, 1.8, 10, 1.8, signBackMat);
                  }
                  rSign.position.set(d.x - 2.22, rsY, rcz);
                  rSign.rotation.y = -Math.PI / 2;
                  if (rHalo) { rHalo.position.set(d.x - 2.08, rsY, rcz); rHalo.rotation.y = -Math.PI / 2; }
                  if (isUplight) addUplightFixtures("W", rcz, d.x, rsW, rsH, rsY - rsH / 2, true);
                } else {
                  const rcz = Math.max(r.y + rHalf, Math.min(r.y + r.h - rHalf, d.y));
                  addBox(worldGroup, d.x, rsY - rsH / 2 - 1.0, rcz - rsW / 2 - 1.2, 2.0, rsH + 2.0, rsW + 2.4, signBackMat);
                  for (let si = 0; si < strutCount; si++) {
                    const sz = rcz - rsW * 0.38 + (rsW * 0.76 * si) / (strutCount - 1);
                    addBox(worldGroup, d.x - 2.3, wallH + 4, sz - 0.9, 1.8, 10, 1.8, signBackMat);
                  }
                  rSign.position.set(d.x + 2.22, rsY, rcz);
                  rSign.rotation.y = Math.PI / 2;
                  if (rHalo) { rHalo.position.set(d.x + 2.08, rsY, rcz); rHalo.rotation.y = Math.PI / 2; }
                  if (isUplight) addUplightFixtures("E", rcz, d.x, rsW, rsH, rsY - rsH / 2, true);
                }
                if (rHalo) curbLevelGroup.add(rHalo);
                curbLevelGroup.add(rSign);
              } else {
                const usePediment = effArch === "pediment";
                const dispH = usePediment ? Math.min(26, availH - 2) : signH;
                const tex = makeSignTexture(lot.label, palette.accent, palette.signBg, signW / dispH, signMode, signFont, signShape, usePediment ? "pediment" : "fascia");
                const smat = trackDisposable(
                  isNeonOrFlicker
                    ? new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, alphaTest: usePediment ? 0.45 : 0 })
                    : new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, alphaTest: usePediment ? 0.45 : 0 })
                );
                const sign = new THREE.Mesh(unitPlaneGeo, smat);
                let signHalo = null;
                let haloMat = null;
                if (isNeonOrFlicker) {
                  haloMat = trackDisposable(new THREE.MeshBasicMaterial({
                    map: radialGlowTex,
                    color: accentHex,
                    transparent: true,
                    opacity: NIGHT_THEME.haloSignOpacity,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide
                  }));
                  signHalo = new THREE.Mesh(unitPlaneGeo, haloMat);
                  signHalo.scale.set(signW * 1.18, dispH * 1.7, 1);
                  emissiveSigns.push({ mode: signMode, mat: smat, haloMat, baseHaloOpacity: NIGHT_THEME.haloSignOpacity });
                }
                if (signMode === "flicker") {
                  flickeringSigns.push({
                    mat: smat,
                    haloMat,
                    baseHaloOpacity: NIGHT_THEME.haloSignOpacity,
                    seed: (lotSeed % 997) * 0.13 + (d.x + d.y) * 0.01
                  });
                }
                const halfW = signW / 2 + 4;
                const capTopY = Math.min(topBound - 1.6, sy + dispH / 2 + 0.6);
                const capBotY = Math.max(doorH + 0.6, sy - dispH / 2 - 2.2);
                const hoodY = Math.min(topBound - 1.4, sy + dispH / 2 + 1.1);
                const hoodW = signW * 0.72;
                const backW = usePediment ? signW * 0.84 : (signW + 2.4);
                const backH = usePediment ? dispH * 0.68 : (dispH + 2.0);
                const backY = usePediment ? (sy - dispH * 0.14 - backH / 2) : (sy - dispH / 2 - 1.0);
                const backD = usePediment ? 1.8 : 2.0;

                if (d.side === "N") {
                  const cx = Math.max(r.x + halfW, Math.min(r.x + r.w - halfW, d.x));
                  addBox(worldGroup, cx - backW / 2, backY, d.y - backD, backW, backH, backD, signBackMat);
                  if (!usePediment) {
                    if (signShape === "plaque") {
                      addBox(worldGroup, cx - signW / 2 - 2.2, capTopY, d.y - 2.5, signW + 4.4, 1.6, 2.5, mutedTrimMat);
                      addBox(worldGroup, cx - signW / 2 - 2.2, capBotY, d.y - 2.5, signW + 4.4, 1.6, 2.5, mutedTrimMat);
                    } else if (signShape === "marquee") {
                      addBox(worldGroup, cx - signW / 2 - 2.4, sy - dispH / 2 - 1.3, d.y - 2.5, 2.0, dispH + 2.6, 2.5, mutedTrimMat);
                      addBox(worldGroup, cx + signW / 2 + 0.4, sy - dispH / 2 - 1.3, d.y - 2.5, 2.0, dispH + 2.6, 2.5, mutedTrimMat);
                    } else if (signShape === "bracketed") {
                      addBox(worldGroup, cx - signW / 2 - 2.6, sy - dispH / 2 - 0.8, d.y - 2.4, 1.6, dispH + 1.6, 2.4, mutedTrimMat);
                      addBox(worldGroup, cx + signW / 2 + 1.0, sy - dispH / 2 - 0.8, d.y - 2.4, 1.6, dispH + 1.6, 2.4, mutedTrimMat);
                      addBox(worldGroup, cx - hoodW / 2, hoodY, d.y - 3.2, hoodW, 1.3, 3.2, mutedTrimMat);
                    }
                  }
                  sign.position.set(cx, sy, d.y - 2.22);
                  sign.rotation.y = Math.PI;
                  if (signHalo) { signHalo.position.set(cx, sy, d.y - 2.08); signHalo.rotation.y = Math.PI; }
                  if (isUplight) addUplightFixtures("N", cx, d.y, signW, dispH, sy - dispH / 2, false);
                } else if (d.side === "S") {
                  const cx = Math.max(r.x + halfW, Math.min(r.x + r.w - halfW, d.x));
                  addBox(worldGroup, cx - backW / 2, backY, d.y, backW, backH, backD, signBackMat);
                  if (!usePediment) {
                    if (signShape === "plaque") {
                      addBox(worldGroup, cx - signW / 2 - 2.2, capTopY, d.y, signW + 4.4, 1.6, 2.5, mutedTrimMat);
                      addBox(worldGroup, cx - signW / 2 - 2.2, capBotY, d.y, signW + 4.4, 1.6, 2.5, mutedTrimMat);
                    } else if (signShape === "marquee") {
                      addBox(worldGroup, cx - signW / 2 - 2.4, sy - dispH / 2 - 1.3, d.y, 2.0, dispH + 2.6, 2.5, mutedTrimMat);
                      addBox(worldGroup, cx + signW / 2 + 0.4, sy - dispH / 2 - 1.3, d.y, 2.0, dispH + 2.6, 2.5, mutedTrimMat);
                    } else if (signShape === "bracketed") {
                      addBox(worldGroup, cx - signW / 2 - 2.6, sy - dispH / 2 - 0.8, d.y, 1.6, dispH + 1.6, 2.4, mutedTrimMat);
                      addBox(worldGroup, cx + signW / 2 + 1.0, sy - dispH / 2 - 0.8, d.y, 1.6, dispH + 1.6, 2.4, mutedTrimMat);
                      addBox(worldGroup, cx - hoodW / 2, hoodY, d.y, hoodW, 1.3, 3.2, mutedTrimMat);
                    }
                  }
                  sign.position.set(cx, sy, d.y + 2.22);
                  if (signHalo) signHalo.position.set(cx, sy, d.y + 2.08);
                  if (isUplight) addUplightFixtures("S", cx, d.y, signW, dispH, sy - dispH / 2, false);
                } else if (d.side === "W") {
                  const cz = Math.max(r.y + halfW, Math.min(r.y + r.h - halfW, d.y));
                  addBox(worldGroup, d.x - backD, backY, cz - backW / 2, backD, backH, backW, signBackMat);
                  if (!usePediment) {
                    if (signShape === "plaque") {
                      addBox(worldGroup, d.x - 2.5, capTopY, cz - signW / 2 - 2.2, 2.5, 1.6, signW + 4.4, mutedTrimMat);
                      addBox(worldGroup, d.x - 2.5, capBotY, cz - signW / 2 - 2.2, 2.5, 1.6, signW + 4.4, mutedTrimMat);
                    } else if (signShape === "marquee") {
                      addBox(worldGroup, d.x - 2.5, sy - dispH / 2 - 1.3, cz - signW / 2 - 2.4, 2.5, dispH + 2.6, 2.0, mutedTrimMat);
                      addBox(worldGroup, d.x - 2.5, sy - dispH / 2 - 1.3, cz + signW / 2 + 0.4, 2.5, dispH + 2.6, 2.0, mutedTrimMat);
                    } else if (signShape === "bracketed") {
                      addBox(worldGroup, d.x - 2.4, sy - dispH / 2 - 0.8, cz - signW / 2 - 2.6, 2.4, dispH + 1.6, 1.6, mutedTrimMat);
                      addBox(worldGroup, d.x - 2.4, sy - dispH / 2 - 0.8, cz + signW / 2 + 1.0, 2.4, dispH + 1.6, 1.6, mutedTrimMat);
                      addBox(worldGroup, d.x - 3.2, hoodY, cz - hoodW / 2, 3.2, 1.3, hoodW, mutedTrimMat);
                    }
                  }
                  sign.position.set(d.x - 2.22, sy, cz);
                  sign.rotation.y = -Math.PI / 2;
                  if (signHalo) { signHalo.position.set(d.x - 2.08, sy, cz); signHalo.rotation.y = -Math.PI / 2; }
                  if (isUplight) addUplightFixtures("W", cz, d.x, signW, dispH, sy - dispH / 2, false);
                } else {
                  const cz = Math.max(r.y + halfW, Math.min(r.y + r.h - halfW, d.y));
                  addBox(worldGroup, d.x, backY, cz - backW / 2, backD, backH, backW, signBackMat);
                  if (!usePediment) {
                    if (signShape === "plaque") {
                      addBox(worldGroup, d.x, capTopY, cz - signW / 2 - 2.2, 2.5, 1.6, signW + 4.4, mutedTrimMat);
                      addBox(worldGroup, d.x, capBotY, cz - signW / 2 - 2.2, 2.5, 1.6, signW + 4.4, mutedTrimMat);
                    } else if (signShape === "marquee") {
                      addBox(worldGroup, d.x, sy - dispH / 2 - 1.3, cz - signW / 2 - 2.4, 2.5, dispH + 2.6, 2.0, mutedTrimMat);
                      addBox(worldGroup, d.x, sy - dispH / 2 - 1.3, cz + signW / 2 + 0.4, 2.5, dispH + 2.6, 2.0, mutedTrimMat);
                    } else if (signShape === "bracketed") {
                      addBox(worldGroup, d.x, sy - dispH / 2 - 0.8, cz - signW / 2 - 2.6, 2.4, dispH + 1.6, 1.6, mutedTrimMat);
                      addBox(worldGroup, d.x, sy - dispH / 2 - 0.8, cz + signW / 2 + 1.0, 2.4, dispH + 1.6, 1.6, mutedTrimMat);
                      addBox(worldGroup, d.x, hoodY, cz - hoodW / 2, 3.2, 1.3, hoodW, mutedTrimMat);
                    }
                  }
                  sign.position.set(d.x + 2.22, sy, cz);
                  sign.rotation.y = Math.PI / 2;
                  if (signHalo) { signHalo.position.set(d.x + 2.08, sy, cz); signHalo.rotation.y = Math.PI / 2; }
                  if (isUplight) addUplightFixtures("E", cz, d.x, signW, dispH, sy - dispH / 2, false);
                }
                sign.scale.set(signW, dispH, 1);
                if (signHalo) curbLevelGroup.add(signHalo);
                curbLevelGroup.add(sign);

                // Companion hero silhouette: projecting double-sided blade/flag sign
                if (effArch === "blade") {
                  const bladeW = 26;
                  const bladeH = 18;
                  const bladeY = Math.min(wallH - 11, doorH + 10);
                  const bTex = makeSignTexture(lot.label, palette.accent, palette.signBg, bladeW / bladeH, signMode, signFont, signShape, "blade");
                  const bMat = trackDisposable(
                    isNeonOrFlicker
                      ? new THREE.MeshBasicMaterial({ map: bTex, side: THREE.DoubleSide })
                      : new THREE.MeshLambertMaterial({ map: bTex, side: THREE.DoubleSide })
                  );
                  if (signMode === "flicker") {
                    flickeringSigns.push({
                      mat: bMat,
                      haloMat: null,
                      baseHaloOpacity: 0,
                      seed: (lotSeed % 997) * 0.13 + (d.x + d.y) * 0.01 + 1.7
                    });
                  }
                  const b1 = new THREE.Mesh(unitPlaneGeo, bMat);
                  const b2 = new THREE.Mesh(unitPlaneGeo, bMat);
                  b1.scale.set(bladeW, bladeH, 1);
                  b2.scale.set(bladeW, bladeH, 1);
                  const latOff = (d.w || 38) / 2 + 16;
                  if (d.side === "N" || d.side === "S") {
                    const spaceLeft = d.x - r.x;
                    const spaceRight = r.x + r.w - d.x;
                    const dir = spaceRight >= spaceLeft ? 1 : -1;
                    const bx = Math.max(r.x + 12, Math.min(r.x + r.w - 12, d.x + dir * latOff));
                    const sgn = d.side === "N" ? -1 : 1;
                    const outStart = d.side === "N" ? d.y - 30 : d.y;
                    addBox(worldGroup, bx - 0.7, bladeY + bladeH / 2 - 1.4, outStart, 1.4, 1.4, 28, signBackMat);
                    addBox(worldGroup, bx - 0.7, bladeY - bladeH / 2, outStart, 1.4, 1.4, 28, signBackMat);
                    addBox(worldGroup, bx - 0.9, bladeY - bladeH / 2 - 1.5, d.y + sgn * 3.0 - 0.9, 1.8, bladeH + 3.0, 1.8, mutedTrimMat);
                    addBox(worldGroup, bx - 0.5, bladeY - bladeH / 2, d.y + (sgn < 0 ? -30 : 4), 1.0, bladeH, bladeW, signBackMat);
                    const bMidZ = d.y + sgn * (4 + bladeW / 2);
                    b1.position.set(bx - 0.65, bladeY, bMidZ);
                    b1.rotation.y = -Math.PI / 2;
                    b2.position.set(bx + 0.65, bladeY, bMidZ);
                    b2.rotation.y = Math.PI / 2;
                  } else {
                    const spaceTop = d.y - r.y;
                    const spaceBot = r.y + r.h - d.y;
                    const dir = spaceBot >= spaceTop ? 1 : -1;
                    const bz = Math.max(r.y + 12, Math.min(r.y + r.h - 12, d.y + dir * latOff));
                    const sgn = d.side === "W" ? -1 : 1;
                    const outStart = d.side === "W" ? d.x - 30 : d.x;
                    addBox(worldGroup, outStart, bladeY + bladeH / 2 - 1.4, bz - 0.7, 28, 1.4, 1.4, signBackMat);
                    addBox(worldGroup, outStart, bladeY - bladeH / 2, bz - 0.7, 28, 1.4, 1.4, signBackMat);
                    addBox(worldGroup, d.x + sgn * 3.0 - 0.9, bladeY - bladeH / 2 - 1.5, bz - 0.9, 1.8, bladeH + 3.0, 1.8, mutedTrimMat);
                    addBox(worldGroup, d.x + (sgn < 0 ? -30 : 4), bladeY - bladeH / 2, bz - 0.5, bladeW, bladeH, 1.0, signBackMat);
                    const bMidX = d.x + sgn * (4 + bladeW / 2);
                    b1.position.set(bMidX, bladeY, bz - 0.65);
                    b1.rotation.y = Math.PI;
                    b2.position.set(bMidX, bladeY, bz + 0.65);
                  }
                  curbLevelGroup.add(b1);
                  curbLevelGroup.add(b2);
                }

                // Companion hero silhouette: tall vertical corner marquee
                if (effArch === "vertical") {
                  const vertW = 15;
                  const vertH = 54;
                  const vertY = 56;
                  const vTex = makeSignTexture(lot.label, palette.accent, palette.signBg, vertW / vertH, signMode, signFont, signShape, "vertical");
                  const vMat = trackDisposable(
                    isNeonOrFlicker
                      ? new THREE.MeshBasicMaterial({ map: vTex, side: THREE.DoubleSide })
                      : new THREE.MeshLambertMaterial({ map: vTex, side: THREE.DoubleSide })
                  );
                  const vSign = new THREE.Mesh(unitPlaneGeo, vMat);
                  vSign.scale.set(vertW, vertH, 1);
                  let vHalo = null;
                  let vHaloMat = null;
                  if (isNeonOrFlicker) {
                    vHaloMat = trackDisposable(new THREE.MeshBasicMaterial({
                      map: radialGlowTex,
                      color: accentHex,
                      transparent: true,
                      opacity: NIGHT_THEME.haloSignOpacity * 0.9,
                      blending: THREE.AdditiveBlending,
                      depthWrite: false,
                      side: THREE.DoubleSide
                    }));
                    vHalo = new THREE.Mesh(unitPlaneGeo, vHaloMat);
                    vHalo.scale.set(vertW * 1.9, vertH * 1.18, 1);
                    emissiveSigns.push({ mode: signMode, mat: vMat, haloMat: vHaloMat, baseHaloOpacity: NIGHT_THEME.haloSignOpacity * 0.9 });
                  }
                  if (signMode === "flicker") {
                    flickeringSigns.push({
                      mat: vMat,
                      haloMat: vHaloMat,
                      baseHaloOpacity: NIGHT_THEME.haloSignOpacity * 0.9,
                      seed: (lotSeed % 997) * 0.13 + (d.x + d.y) * 0.01 + 3.1
                    });
                  }
                  if (d.side === "N" || d.side === "S") {
                    const useRight = (d.x - r.x) >= (r.x + r.w - d.x) ? false : true;
                    const vx = useRight ? (r.x + r.w - 10) : (r.x + 10);
                    const vz = d.side === "N" ? d.y - 2.4 : d.y;
                    addBox(worldGroup, vx - vertW / 2 - 1.2, vertY - vertH / 2 - 1.2, vz, vertW + 2.4, vertH + 2.4, 2.4, signBackMat);
                    addBox(worldGroup, vx - vertW / 2 - 1.8, vertY + vertH / 2 + 0.4, vz - (d.side === "N" ? 0.4 : 0), vertW + 3.6, 1.8, 2.8, mutedTrimMat);
                    addBox(worldGroup, vx - vertW / 2 - 1.8, vertY - vertH / 2 - 2.2, vz - (d.side === "N" ? 0.4 : 0), vertW + 3.6, 1.8, 2.8, mutedTrimMat);
                    const sgn = d.side === "N" ? -1 : 1;
                    vSign.position.set(vx, vertY, d.y + sgn * 2.62);
                    if (sgn < 0) vSign.rotation.y = Math.PI;
                    if (vHalo) { vHalo.position.set(vx, vertY, d.y + sgn * 2.45); if (sgn < 0) vHalo.rotation.y = Math.PI; }
                  } else {
                    const useBot = (d.y - r.y) >= (r.y + r.h - d.y) ? false : true;
                    const vz = useBot ? (r.y + r.h - 10) : (r.y + 10);
                    const vx = d.side === "W" ? d.x - 2.4 : d.x;
                    addBox(worldGroup, vx, vertY - vertH / 2 - 1.2, vz - vertW / 2 - 1.2, 2.4, vertH + 2.4, vertW + 2.4, signBackMat);
                    addBox(worldGroup, vx - (d.side === "W" ? 0.4 : 0), vertY + vertH / 2 + 0.4, vz - vertW / 2 - 1.8, 2.8, 1.8, vertW + 3.6, mutedTrimMat);
                    addBox(worldGroup, vx - (d.side === "W" ? 0.4 : 0), vertY - vertH / 2 - 2.2, vz - vertW / 2 - 1.8, 2.8, 1.8, vertW + 3.6, mutedTrimMat);
                    const sgn = d.side === "W" ? -1 : 1;
                    vSign.position.set(d.x + sgn * 2.62, vertY, vz);
                    vSign.rotation.y = sgn < 0 ? -Math.PI / 2 : Math.PI / 2;
                    if (vHalo) { vHalo.position.set(d.x + sgn * 2.45, vertY, vz); vHalo.rotation.y = sgn < 0 ? -Math.PI / 2 : Math.PI / 2; }
                  }
                  if (vHalo) curbLevelGroup.add(vHalo);
                  curbLevelGroup.add(vSign);
                }
              }

              // Storefront awning / canopy strictly below the sign plane
              if (hasAwning && awningTopY > 64) {
                const dw = d.w || 38;
                const awW = Math.min(faceSpan - 12, dw + 26);
                const halfAw = awW / 2 + 6;
                const acx = (d.side === "N" || d.side === "S")
                  ? Math.max(r.x + halfAw, Math.min(r.x + r.w - halfAw, d.x))
                  : d.x;
                const acz = (d.side === "W" || d.side === "E")
                  ? Math.max(r.y + halfAw, Math.min(r.y + r.h - halfAw, d.y))
                  : d.y;

                if (lot.type === "bank") {
                  const depth = 24;
                  const slabH = 3.8;
                  const slabY = awningTopY - slabH;
                  if (d.side === "N") {
                    addBox(worldGroup, acx - awW / 2, slabY, d.y - depth, awW, slabH, depth, porticoMat);
                    addBox(worldGroup, acx - awW / 2 - 0.6, awningTopY - 1.2, d.y - depth - 0.6, awW + 1.2, 1.2, 1.4, accentRoofMat);
                    addBox(worldGroup, acx - awW / 2 + 3, slabY - 2.6, d.y - depth + 2, 1.4, 2.6, depth - 2, signBackMat);
                    addBox(worldGroup, acx + awW / 2 - 4.4, slabY - 2.6, d.y - depth + 2, 1.4, 2.6, depth - 2, signBackMat);
                  } else if (d.side === "S") {
                    addBox(worldGroup, acx - awW / 2, slabY, d.y, awW, slabH, depth, porticoMat);
                    addBox(worldGroup, acx - awW / 2 - 0.6, awningTopY - 1.2, d.y + depth - 0.8, awW + 1.2, 1.2, 1.4, accentRoofMat);
                    addBox(worldGroup, acx - awW / 2 + 3, slabY - 2.6, d.y, 1.4, 2.6, depth - 2, signBackMat);
                    addBox(worldGroup, acx + awW / 2 - 4.4, slabY - 2.6, d.y, 1.4, 2.6, depth - 2, signBackMat);
                  } else if (d.side === "W") {
                    addBox(worldGroup, d.x - depth, slabY, acz - awW / 2, depth, slabH, awW, porticoMat);
                    addBox(worldGroup, d.x - depth - 0.6, awningTopY - 1.2, acz - awW / 2 - 0.6, 1.4, 1.2, awW + 1.2, accentRoofMat);
                    addBox(worldGroup, d.x - depth + 2, slabY - 2.6, acz - awW / 2 + 3, depth - 2, 2.6, 1.4, signBackMat);
                    addBox(worldGroup, d.x - depth + 2, slabY - 2.6, acz + awW / 2 - 4.4, depth - 2, 2.6, 1.4, signBackMat);
                  } else {
                    addBox(worldGroup, d.x, slabY, acz - awW / 2, depth, slabH, awW, porticoMat);
                    addBox(worldGroup, d.x + depth - 0.8, awningTopY - 1.2, acz - awW / 2 - 0.6, 1.4, 1.2, awW + 1.2, accentRoofMat);
                    addBox(worldGroup, d.x, slabY - 2.6, acz - awW / 2 + 3, depth - 2, 2.6, 1.4, signBackMat);
                    addBox(worldGroup, d.x, slabY - 2.6, acz + awW / 2 - 4.4, depth - 2, 2.6, 1.4, signBackMat);
                  }
                } else if (lot.type === "electronics" || lot.type === "atm_plaza") {
                  const depth = 20;
                  const deckH = 2.4;
                  const deckY = awningTopY - deckH;
                  if (d.side === "N") {
                    addBox(worldGroup, acx - awW / 2, deckY, d.y - depth, awW, deckH, depth, canopyMat);
                    addBox(worldGroup, acx - awW / 2, deckY + 0.7, d.y - depth - 0.5, awW, 1.0, 0.9, accentRoofMat);
                    addBox(worldGroup, acx - awW / 2 + 2.5, deckY - 1.6, d.y - depth + 1.5, 1.2, 1.6, depth - 1.5, signBackMat);
                    addBox(worldGroup, acx + awW / 2 - 3.7, deckY - 1.6, d.y - depth + 1.5, 1.2, 1.6, depth - 1.5, signBackMat);
                  } else if (d.side === "S") {
                    addBox(worldGroup, acx - awW / 2, deckY, d.y, awW, deckH, depth, canopyMat);
                    addBox(worldGroup, acx - awW / 2, deckY + 0.7, d.y + depth - 0.4, awW, 1.0, 0.9, accentRoofMat);
                    addBox(worldGroup, acx - awW / 2 + 2.5, deckY - 1.6, d.y, 1.2, 1.6, depth - 1.5, signBackMat);
                    addBox(worldGroup, acx + awW / 2 - 3.7, deckY - 1.6, d.y, 1.2, 1.6, depth - 1.5, signBackMat);
                  } else if (d.side === "W") {
                    addBox(worldGroup, d.x - depth, deckY, acz - awW / 2, depth, deckH, awW, canopyMat);
                    addBox(worldGroup, d.x - depth - 0.5, deckY + 0.7, acz - awW / 2, 0.9, 1.0, awW, accentRoofMat);
                    addBox(worldGroup, d.x - depth + 1.5, deckY - 1.6, acz - awW / 2 + 2.5, depth - 1.5, 1.6, 1.2, signBackMat);
                    addBox(worldGroup, d.x - depth + 1.5, deckY - 1.6, acz + awW / 2 - 3.7, depth - 1.5, 1.6, 1.2, signBackMat);
                  } else {
                    addBox(worldGroup, d.x, deckY, acz - awW / 2, depth, deckH, awW, canopyMat);
                    addBox(worldGroup, d.x + depth - 0.4, deckY + 0.7, acz - awW / 2, 0.9, 1.0, awW, accentRoofMat);
                    addBox(worldGroup, d.x, deckY - 1.6, acz - awW / 2 + 2.5, depth - 1.5, 1.6, 1.2, signBackMat);
                    addBox(worldGroup, d.x, deckY - 1.6, acz + awW / 2 - 3.7, depth - 1.5, 1.6, 1.2, signBackMat);
                  }
                } else {
                  const awList = awningPalette[lot.type] || awningPalette.corner_store;
                  const awHex = awList[(lotSeed >>> 2) % awList.length];
                  const awMat = getSimpleMat(`awning_${awHex}`, awHex, { map: awningStripeTex, roughness: 0.88 });
                  const depth = WORLD_POLISH.awningDepth;
                  const ang = 0.30;
                  const frontOut = depth * Math.cos(ang);
                  const drop = depth * Math.sin(ang);
                  const yFront = awningTopY - drop;
                  const midY = awningTopY - drop / 2;
                  const valH = 3.4;
                  const armLen = Math.max(4, frontOut - 1.5);
                  if (d.side === "N") {
                    queueStaticInstance("box", awMat, acx, midY, d.y - frontOut / 2, awW, 1.4, depth, -ang, 0, 0);
                    addBox(worldGroup, acx - awW / 2, yFront - valH, d.y - frontOut - 0.6, awW, valH, 1.2, awMat);
                    addBox(worldGroup, acx - awW / 2 + 2.0, yFront - 1.4, d.y - armLen, 1.4, 1.4, armLen, signBackMat);
                    addBox(worldGroup, acx + awW / 2 - 3.4, yFront - 1.4, d.y - armLen, 1.4, 1.4, armLen, signBackMat);
                  } else if (d.side === "S") {
                    queueStaticInstance("box", awMat, acx, midY, d.y + frontOut / 2, awW, 1.4, depth, ang, 0, 0);
                    addBox(worldGroup, acx - awW / 2, yFront - valH, d.y + frontOut - 0.6, awW, valH, 1.2, awMat);
                    addBox(worldGroup, acx - awW / 2 + 2.0, yFront - 1.4, d.y, 1.4, 1.4, armLen, signBackMat);
                    addBox(worldGroup, acx + awW / 2 - 3.4, yFront - 1.4, d.y, 1.4, 1.4, armLen, signBackMat);
                  } else if (d.side === "W") {
                    queueStaticInstance("box", awMat, d.x - frontOut / 2, midY, acz, depth, 1.4, awW, 0, 0, ang);
                    addBox(worldGroup, d.x - frontOut - 0.6, yFront - valH, acz - awW / 2, 1.2, valH, awW, awMat);
                    addBox(worldGroup, d.x - armLen, yFront - 1.4, acz - awW / 2 + 2.0, armLen, 1.4, 1.4, signBackMat);
                    addBox(worldGroup, d.x - armLen, yFront - 1.4, acz + awW / 2 - 3.4, armLen, 1.4, 1.4, signBackMat);
                  } else {
                    queueStaticInstance("box", awMat, d.x + frontOut / 2, midY, acz, depth, 1.4, awW, 0, 0, -ang);
                    addBox(worldGroup, d.x + frontOut - 0.6, yFront - valH, acz - awW / 2, 1.2, valH, awW, awMat);
                    addBox(worldGroup, d.x, yFront - 1.4, acz - awW / 2 + 2.0, armLen, 1.4, 1.4, signBackMat);
                    addBox(worldGroup, d.x, yFront - 1.4, acz + awW / 2 - 3.4, armLen, 1.4, 1.4, signBackMat);
                  }
                }
              }
            }
          }
        }

        // Doorway lintel headers, recessed jambs & exterior floor mats (world-space UVs matching parent wall)
        const doorMatMat = getSimpleMat("door_mat_tex", 0xffffff, { map: doorMatTex });
        doorMatMat.polygonOffset = true;
        doorMatMat.polygonOffsetFactor = -2;
        if (lot.doors) {
          const wt = bp.world.wallThickness || 16;
          const lotExtMat = getLotExteriorMat(lot);
          const lotIntMat = getLotInteriorMat(lot, false);
          const isMetalDoor = lot.type === "bank" || lot.type === "electronics" || lot.type === "atm_plaza";
          const jambMat = isMetalDoor ? doorJambMetalMat : doorJambWoodMat;
          const casingMat = isMetalDoor ? doorCasingMetalMat : doorCasingWoodMat;
          for (const d of lot.doors) {
            const dw = d.w || 38;
            const unlocked = !isDoorLocked(d);
            const matDepth = wt + 12;
            const matY = WORLD_POLISH.doorMatY;
            if (d.side === "N") {
              if (wallH > doorH) queueWorldBox(d.x - dw / 2, doorH, d.y, dw, wallH - doorH, wt, makeWallFaceMats(lotExtMat, lotIntMat, lot, d.x - dw / 2, d.y, dw, wt, "N"), 64, 120);
              if (unlocked) {
                addBox(worldGroup, d.x - dw / 2, 0, d.y - 1.2, 4.2, doorH, wt + 2.4, jambMat);
                addBox(worldGroup, d.x + dw / 2 - 4.2, 0, d.y - 1.2, 4.2, doorH, wt + 2.4, jambMat);
                addBox(worldGroup, d.x - dw / 2 - 0.8, doorH - 3.6, d.y - 1.4, dw + 1.6, 3.8, wt + 2.8, jambMat);
                // Stepped interior-face architrave casing
                addBox(worldGroup, d.x - dw / 2 - 2.4, 0, d.y + wt, 3.2, doorH, 1.4, casingMat);
                addBox(worldGroup, d.x + dw / 2 - 0.8, 0, d.y + wt, 3.2, doorH, 1.4, casingMat);
                addBox(worldGroup, d.x - dw / 2 - 2.8, doorH - 1.0, d.y + wt, dw + 5.6, 4.0, 1.6, casingMat);
              }
              if (!arch || arch.hasCommercialDoorMat) queueStaticInstance("plane", doorMatMat, d.x, matY, d.y + wt / 2, dw - 2, matDepth, 1, -Math.PI / 2, 0, 0, 1);
            } else if (d.side === "S") {
              if (wallH > doorH) queueWorldBox(d.x - dw / 2, doorH, d.y - wt, dw, wallH - doorH, wt, makeWallFaceMats(lotExtMat, lotIntMat, lot, d.x - dw / 2, d.y - wt, dw, wt, "S"), 64, 120);
              if (unlocked) {
                addBox(worldGroup, d.x - dw / 2, 0, d.y - wt - 1.2, 4.2, doorH, wt + 2.4, jambMat);
                addBox(worldGroup, d.x + dw / 2 - 4.2, 0, d.y - wt - 1.2, 4.2, doorH, wt + 2.4, jambMat);
                addBox(worldGroup, d.x - dw / 2 - 0.8, doorH - 3.6, d.y - wt - 1.4, dw + 1.6, 3.8, wt + 2.8, jambMat);
                // Stepped interior-face architrave casing
                addBox(worldGroup, d.x - dw / 2 - 2.4, 0, d.y - wt - 1.4, 3.2, doorH, 1.4, casingMat);
                addBox(worldGroup, d.x + dw / 2 - 0.8, 0, d.y - wt - 1.4, 3.2, doorH, 1.4, casingMat);
                addBox(worldGroup, d.x - dw / 2 - 2.8, doorH - 1.0, d.y - wt - 1.6, dw + 5.6, 4.0, 1.6, casingMat);
              }
              if (!arch || arch.hasCommercialDoorMat) queueStaticInstance("plane", doorMatMat, d.x, matY, d.y - wt / 2, dw - 2, matDepth, 1, -Math.PI / 2, 0, 0, 1);
            } else if (d.side === "W") {
              if (wallH > doorH) queueWorldBox(d.x, doorH, d.y - dw / 2, wt, wallH - doorH, dw, makeWallFaceMats(lotExtMat, lotIntMat, lot, d.x, d.y - dw / 2, wt, dw, "W"), 64, 120);
              if (unlocked) {
                addBox(worldGroup, d.x - 1.2, 0, d.y - dw / 2, wt + 2.4, doorH, 4.2, jambMat);
                addBox(worldGroup, d.x - 1.2, 0, d.y + dw / 2 - 4.2, wt + 2.4, doorH, 4.2, jambMat);
                addBox(worldGroup, d.x - 1.4, doorH - 3.6, d.y - dw / 2 - 0.8, wt + 2.8, 3.8, dw + 1.6, jambMat);
                // Stepped interior-face architrave casing
                addBox(worldGroup, d.x + wt, 0, d.y - dw / 2 - 2.4, 1.4, doorH, 3.2, casingMat);
                addBox(worldGroup, d.x + wt, 0, d.y + dw / 2 - 0.8, 1.4, doorH, 3.2, casingMat);
                addBox(worldGroup, d.x + wt, doorH - 1.0, d.y - dw / 2 - 2.8, 1.6, 4.0, dw + 5.6, casingMat);
              }
              if (!arch || arch.hasCommercialDoorMat) queueStaticInstance("plane", doorMatMat, d.x + wt / 2, matY, d.y, dw - 2, matDepth, 1, -Math.PI / 2, 0, Math.PI / 2, 1);
            } else if (d.side === "E") {
              if (wallH > doorH) queueWorldBox(d.x - wt, doorH, d.y - dw / 2, wt, wallH - doorH, dw, makeWallFaceMats(lotExtMat, lotIntMat, lot, d.x - wt, d.y - dw / 2, wt, dw, "E"), 64, 120);
              if (unlocked) {
                addBox(worldGroup, d.x - wt - 1.2, 0, d.y - dw / 2, wt + 2.4, doorH, 4.2, jambMat);
                addBox(worldGroup, d.x - wt - 1.2, 0, d.y + dw / 2 - 4.2, wt + 2.4, doorH, 4.2, jambMat);
                addBox(worldGroup, d.x - wt - 1.4, doorH - 3.6, d.y - dw / 2 - 0.8, wt + 2.8, 3.8, dw + 1.6, jambMat);
                // Stepped interior-face architrave casing
                addBox(worldGroup, d.x - wt - 1.4, 0, d.y - dw / 2 - 2.4, 1.4, doorH, 3.2, casingMat);
                addBox(worldGroup, d.x - wt - 1.4, 0, d.y + dw / 2 - 0.8, 1.4, doorH, 3.2, casingMat);
                addBox(worldGroup, d.x - wt - 1.6, doorH - 1.0, d.y - dw / 2 - 2.8, 1.6, 4.0, dw + 5.6, casingMat);
              }
              if (!arch || arch.hasCommercialDoorMat) queueStaticInstance("plane", doorMatMat, d.x - wt / 2, matY, d.y, dw - 2, matDepth, 1, -Math.PI / 2, 0, Math.PI / 2, 1);
            }
          }
        }
      }

      const thresholdMat = getSimpleMat("door_threshold_tex", 0xffffff, { map: thresholdTex });
      thresholdMat.polygonOffset = true;
      thresholdMat.polygonOffsetFactor = -2;
      const zoneCueMat = getSimpleMat("zone_cue_strip", 0xf59e0b, { roughness: 0.72, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -3 });

      // Lintel headers & threshold strips over locked doors (respects ld.baseY for upper-floor doors!)
      for (const ld of bp.lockedDoors || []) {
        const lot = lotsById.get(ld.lotId) || findLotAt(bp.lots || [], ld.x + ld.w / 2, ld.y + ld.h / 2, ld.lotId);
        const ldBaseY = ld.baseY != null ? (ld.baseY - activeBuildY) : 0;
        const wallH = (lot && lot.isHeroTower)
          ? (lot.storyHeight || 112)
          : getInteriorWallHeight(lot, ld);
        if (ld.isExterior) {
          const coveredByLotDoor = lot && (lot.doors || []).some((d) => Math.hypot(d.x - (ld.x + ld.w / 2), d.y - (ld.y + ld.h / 2)) < 20);
          if (!coveredByLotDoor && wallH > 72) {
            queueWorldBox(ld.x, ldBaseY + 72, ld.y, ld.w, wallH - 72, ld.h, makeWallFaceMats(getLotExteriorMat(lot), getLotInteriorMat(lot, false), lot, ld.x, ld.y, ld.w, ld.h), 64, 120);
          }
          continue;
        }
        if (wallH > 72) {
          queueWorldBox(ld.x, ldBaseY + 72, ld.y, ld.w, wallH - 72, ld.h, getLotInteriorMat(lot, false), 64, 120);
        }
        const horiz = ld.w >= ld.h;
        const thLen = horiz ? ld.w - 2 : ld.h - 2;
        if (thLen > 4) {
          queueStaticInstance("box", zoneCueMat, ld.x + ld.w * 0.5, ldBaseY + 0.35, ld.y + ld.h * 0.5, horiz ? thLen : 3.2, 0.7, horiz ? 3.2 : thLen, 0, 0, 0);
        }
        const thDepth = (horiz ? ld.h : ld.w) + 6;
        queueStaticInstance("plane", thresholdMat, ld.x + ld.w / 2, ldBaseY + WORLD_POLISH.doorMatY, ld.y + ld.h / 2, thLen, thDepth, 1, -Math.PI / 2, 0, horiz ? 0 : Math.PI / 2, 1);
      }

      // Lintel headers, threshold strips & stepped trim casings over INTERIOR open doorways
      const intWallT = bp.world.wallThickness || 16;
      for (const idoor of bp.interiorDoors || []) {
        const lot = findLotAt(bp.lots || [], idoor.x, idoor.y, idoor.lotId);
        const dw = idoor.w || 68;
        const idBox = idoor.orientation === "v"
          ? { x: idoor.x, y: idoor.y - dw / 2, w: intWallT, h: dw }
          : { x: idoor.x - dw / 2, y: idoor.y, w: dw, h: intWallT };
        const wallH = getInteriorWallHeight(lot, idBox);
        const hdrMat = getLotInteriorMat(lot, false);
        const isMetalInt = lot && (lot.type === "bank" || lot.type === "electronics" || lot.type === "atm_plaza");
        const intJambMat = isMetalInt ? doorJambMetalMat : doorJambWoodMat;
        const intCasingMat = isMetalInt ? doorCasingMetalMat : doorCasingWoodMat;
        if (idoor.orientation === "v") {
          if (wallH > 72) queueWorldBox(idoor.x, 72, idoor.y - dw / 2, intWallT, wallH - 72, dw, hdrMat, 64, 120);
          queueStaticInstance("plane", thresholdMat, idoor.x + intWallT / 2, WORLD_POLISH.doorMatY, idoor.y, dw - 2, intWallT + 6, 1, -Math.PI / 2, 0, Math.PI / 2, 1);
          // Inner jamb lining
          addBox(worldGroup, idoor.x - 0.6, 0, idoor.y - dw / 2, intWallT + 1.2, 72, 2.4, intJambMat);
          addBox(worldGroup, idoor.x - 0.6, 0, idoor.y + dw / 2 - 2.4, intWallT + 1.2, 72, 2.4, intJambMat);
          addBox(worldGroup, idoor.x - 0.6, 69.2, idoor.y - dw / 2, intWallT + 1.2, 2.8, dw, intJambMat);
          // Stepped outer architrave casing on both faces
          for (const fx of [idoor.x - 1.5, idoor.x + intWallT]) {
            addBox(worldGroup, fx, 0, idoor.y - dw / 2 - 2.8, 1.5, 72, 3.4, intCasingMat);
            addBox(worldGroup, fx, 0, idoor.y + dw / 2 - 0.6, 1.5, 72, 3.4, intCasingMat);
            addBox(worldGroup, fx, 70.5, idoor.y - dw / 2 - 3.4, 1.5, 4.5, dw + 6.8, intCasingMat);
          }
        } else {
          if (wallH > 72) queueWorldBox(idoor.x - dw / 2, 72, idoor.y, dw, wallH - 72, intWallT, hdrMat, 64, 120);
          queueStaticInstance("plane", thresholdMat, idoor.x, WORLD_POLISH.doorMatY, idoor.y + intWallT / 2, dw - 2, intWallT + 6, 1, -Math.PI / 2, 0, 0, 1);
          // Inner jamb lining
          addBox(worldGroup, idoor.x - dw / 2, 0, idoor.y - 0.6, 2.4, 72, intWallT + 1.2, intJambMat);
          addBox(worldGroup, idoor.x + dw / 2 - 2.4, 0, idoor.y - 0.6, 2.4, 72, intWallT + 1.2, intJambMat);
          addBox(worldGroup, idoor.x - dw / 2, 69.2, idoor.y - 0.6, dw, 2.8, intWallT + 1.2, intJambMat);
          // Stepped outer architrave casing on both faces
          for (const fz of [idoor.y - 1.5, idoor.y + intWallT]) {
            addBox(worldGroup, idoor.x - dw / 2 - 2.8, 0, fz, 3.4, 72, 1.5, intCasingMat);
            addBox(worldGroup, idoor.x + dw / 2 - 0.6, 0, fz, 3.4, 72, 1.5, intCasingMat);
            addBox(worldGroup, idoor.x - dw / 2 - 3.4, 70.5, fz, dw + 6.8, 4.5, 1.5, intCasingMat);
          }
        }
      }

      // --- Walls (structural, windows, counters, pillars, fences, vehicles) ---
      const glassMat = getSimpleMat("windowGlass", 0x93c5fd, {
        roughness: 0.1,
        metalness: 0.3,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const frameMat = getSimpleMat("winFrame", 0x1e293b, { roughness: 0.5, metalness: 0.5 });
      const stoneSillMat = getSimpleMat("winSillStone", 0x646e7d, { roughness: 0.85, metalness: 0.08 });
      const concreteSillMat = getSimpleMat("winSillConcrete", 0x4b5563, { roughness: 0.9 });
      const metalBayMat = getSimpleMat("winTrimMetal", 0x263142, { roughness: 0.42, metalness: 0.55 });
      const ironBarMat = getSimpleMat("winIronBar", 0x181f2a, { roughness: 0.5, metalness: 0.65 });
      const perimMat = getSimpleMat("perimeter_tex", 0x647082, { map: perimWallTex });
      const perimPilasterMat = getSimpleMat("perimeter_pilaster", 0x556070, { map: perimWallTex });
      const perimCopingMat = getSimpleMat("perimeter_coping", 0x3f4959);
      const counterMat = getSimpleMat("counter", 0x5c4738, { roughness: 0.78 });
      const pillarMat = getSimpleMat("pillar", 0x64748b, { roughness: 0.7, metalness: 0.15 });
      const hedgeMat = getSimpleMat("hedge_tex", 0x26542d, { map: foliageTex });
      const fenceMat = getSimpleMat("yardFence", 0x6b5239, { roughness: 0.9 });
      const chainLinkTex = makeCanvasTex("chain_link_tex", 64, (ctx, s) => {
        ctx.clearRect(0, 0, s, s);
        const pitch = 32;
        const drawMeshPass = (strokeStyle, lineWidth) => {
          ctx.strokeStyle = strokeStyle;
          ctx.lineWidth = lineWidth;
          ctx.lineCap = "square";
          for (let k = -2; k <= 4; k++) {
            const x0 = k * pitch;
            ctx.beginPath();
            ctx.moveTo(x0, 0);
            ctx.lineTo(x0 + s, s);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x0, 0);
            ctx.lineTo(x0 - s, s);
            ctx.stroke();
          }
        };
        drawMeshPass("rgba(36, 44, 56, 0.85)", 3.2);
        drawMeshPass("#8b95a5", 1.8);
      });
      const chainLinkMat = trackDisposable(new THREE.MeshLambertMaterial({
        map: chainLinkTex,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        transparent: false
      }));
      const chainLinkSteelMat = getSimpleMat("chainLinkSteel", 0x64748b, { roughness: 0.45, metalness: 0.6 });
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
        "rv_safe", "rv_luxury_safe", "rv_closet", "rv_cab", "rv_luxury_cab", "rv_luxury_lounge",
        "dumpster", "utility_crate"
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

      const windowPaneSpecs = [];
      for (let i = 0; i < (bp.walls || []).length; i++) {
        const w = bp.walls[i];
        if (w.kind === "water") continue;

        if (w.kind === "window") {
          const lot = findLotAt(bp.lots || [], w.x + w.w / 2, w.y + w.h / 2, w.lotId);
          const wArch = lot && resolveArch ? resolveArch(lot.type, lot.tier) : null;
          const isCommercialWin = !wArch || wArch.hasCommercialWindows;
          const wallH = getLotWallHeight(lot);
          const extMat = getLotExteriorMat(lot);
          const intMat = getLotInteriorMat(lot, false);
          const winFaceMats = makeWallFaceMats(extMat, intMat, lot, w.x, w.y, w.w, w.h);
          const horiz = w.w >= w.h;

          if (!isCommercialWin) {
            // Framed residential sash window (y = 24..60, cream trim, sill, 2x2 mullions, decorative shutters, breakable glass)
            const resWinTrimMat = getSimpleMat("resWinTrim", 0xf1ede6, { roughness: 0.72 });
            const shutterCol = (lot && lot.variant === "brick_ranch") ? 0x2a3d33 : (lot && lot.variant === "craftsman_sage") ? 0x4b3b2c : 0x24344c;
            const resShutterMat = getSimpleMat(`resShutter_${lot ? lot.variant : "def"}`, shutterCol, { roughness: 0.78 });
            queueWorldBox(w.x, 0, w.y, w.w, 24, w.h, winFaceMats, 64, 120);
            if (wallH > 60) {
              queueWorldBox(w.x, 60, w.y, w.w, wallH - 60, w.h, winFaceMats, 64, 120);
            }
            const extSideRes = lot ? getExteriorDecalSide(lot, w) : null;
            if (horiz) {
              addBox(worldGroup, w.x, 24, w.y, 3.0, 36, w.h, resWinTrimMat);
              addBox(worldGroup, w.x + w.w - 3.0, 24, w.y, 3.0, 36, w.h, resWinTrimMat);
              addBox(worldGroup, w.x, 24, w.y, w.w, 2.8, w.h, resWinTrimMat);
              addBox(worldGroup, w.x, 57.2, w.y, w.w, 2.8, w.h, resWinTrimMat);
              // 2x2 sash meeting rail & vertical muntin
              addBox(worldGroup, w.x + 2.5, 41.2, w.y + w.h * 0.5 - 1.1, w.w - 5, 1.8, 2.2, resWinTrimMat);
              addBox(worldGroup, w.x + w.w * 0.5 - 0.7, 26, w.y + w.h * 0.5 - 0.9, 1.4, 32, 1.8, resWinTrimMat);
              // Projecting exterior sill & decorative shutters
              if (extSideRes === "S" || extSideRes === "N") {
                const sOff = extSideRes === "S" ? w.y + w.h : w.y - 2.6;
                const shOff = extSideRes === "S" ? w.y + w.h : w.y - 1.6;
                addBox(worldGroup, w.x - 2.4, 22.2, sOff, w.w + 4.8, 2.4, 2.6, resWinTrimMat);
                addBox(worldGroup, w.x - 9.2, 24, shOff, 8.2, 36, 1.6, resShutterMat);
                addBox(worldGroup, w.x + w.w + 1.0, 24, shOff, 8.2, 36, 1.6, resShutterMat);
              }
            } else {
              addBox(worldGroup, w.x, 24, w.y, w.w, 36, 3.0, resWinTrimMat);
              addBox(worldGroup, w.x, 24, w.y + w.h - 3.0, w.w, 36, 3.0, resWinTrimMat);
              addBox(worldGroup, w.x, 24, w.y, w.w, 2.8, w.h, resWinTrimMat);
              addBox(worldGroup, w.x, 57.2, w.y, w.w, 2.8, w.h, resWinTrimMat);
              addBox(worldGroup, w.x + w.w * 0.5 - 1.1, 41.2, w.y + 2.5, 2.2, 1.8, w.h - 5, resWinTrimMat);
              addBox(worldGroup, w.x + w.w * 0.5 - 0.9, 26, w.y + w.h * 0.5 - 0.7, 1.8, 32, 1.4, resWinTrimMat);
              if (extSideRes === "W" || extSideRes === "E") {
                const sOff = extSideRes === "E" ? w.x + w.w : w.x - 2.6;
                const shOff = extSideRes === "E" ? w.x + w.w : w.x - 1.6;
                addBox(worldGroup, sOff, 22.2, w.y - 2.4, 2.6, 2.4, w.h + 4.8, resWinTrimMat);
                addBox(worldGroup, shOff, 24, w.y - 9.2, 1.6, 36, 8.2, resShutterMat);
                addBox(worldGroup, shOff, 24, w.y + w.h + 1.0, 1.6, 36, 8.2, resShutterMat);
              }
            }
            windowPaneSpecs.push({
              wall: w,
              px: w.x + w.w / 2,
              py: 42,
              pz: w.y + w.h / 2,
              sx: horiz ? Math.max(1, w.w - 4) : 2.2,
              sy: 34,
              sz: horiz ? 2.2 : Math.max(1, w.h - 4)
            });
            continue;
          }

          // Low sill (0..8), continuous baseboard trim (0..5), and top lintel header (72..wallH) with world-space UVs
          queueWorldBox(w.x, 0, w.y, w.w, 8, w.h, winFaceMats, 64, 120);
          addBox(worldGroup, w.x - 0.3, 0, w.y - 0.3, w.w + 0.6, 5, w.h + 0.6, frameMat);
          if (wallH > 72) {
            queueWorldBox(w.x, 72, w.y, w.w, wallH - 72, w.h, winFaceMats, 64, 120);
          }

          // Slim frames at window ends + center mullion & low security bar on wide windows
          if (horiz) {
            addBox(worldGroup, w.x, 8, w.y, 4, 64, w.h, frameMat);
            addBox(worldGroup, w.x + w.w - 4, 8, w.y, 4, 64, w.h, frameMat);
            addBox(worldGroup, w.x, 8, w.y, w.w, 3, w.h, frameMat);
            addBox(worldGroup, w.x, 69, w.y, w.w, 3, w.h, frameMat);
            if (w.w > 44) {
              addBox(worldGroup, w.x + w.w / 2 - 1, 8, w.y + w.h / 2 - 2, 2, 61, 4, frameMat);
              addBox(worldGroup, w.x + 4, 24, w.y + w.h / 2 - 1.5, w.w - 8, 1.6, 3, frameMat);
            }
          } else {
            addBox(worldGroup, w.x, 8, w.y, w.w, 64, 4, frameMat);
            addBox(worldGroup, w.x, 8, w.y + w.h - 4, w.w, 64, 4, frameMat);
            addBox(worldGroup, w.x, 8, w.y, w.w, 3, w.h, frameMat);
            addBox(worldGroup, w.x, 69, w.y, w.w, 3, w.h, frameMat);
            if (w.h > 44) {
              addBox(worldGroup, w.x + w.w / 2 - 2, 8, w.y + w.h / 2 - 1, 4, 61, 2, frameMat);
              addBox(worldGroup, w.x + w.w / 2 - 1.5, 24, w.y + 4, 3, 1.6, w.h - 8, frameMat);
            }
          }

          // Projecting exterior sill, lintel overhang, proud bay side casings & security bars
          const extSide = lot ? getExteriorDecalSide(lot, w) : null;
          if (extSide) {
            const wTier = getLotTier(lot);
            const isStone = (lot && lot.type === "bank") || wTier === 3;
            const isMetal = lot && (lot.type === "electronics" || lot.type === "jewelry" || lot.type === "atm_plaza");
            const sillMat = isStone ? stoneSillMat : isMetal ? metalBayMat : concreteSillMat;
            const bayMat = isStone ? stoneSillMat : isMetal ? metalBayMat : frameMat;
            const proj = WORLD_POLISH.windowSillProjection + (isStone ? 0.8 : 0);
            const lintelH = isStone ? 3.8 : 3.0;
            const lintelProj = proj * 0.85;
            const hasBars = lot && (lot.type === "pawn_shop" || lot.type === "liquor_store" || (lot.type === "corner_store" && ((hashLotSeed(lot) + i) % 2 === 0)));

            if (extSide === "N") {
              addBox(worldGroup, w.x - 1.8, 6.2, w.y - proj, w.w + 3.6, 3.2, proj + 0.6, sillMat);
              addBox(worldGroup, w.x - 1.8, 70.8, w.y - lintelProj, w.w + 3.6, lintelH, lintelProj + 0.6, sillMat);
              addBox(worldGroup, w.x - 0.8, 8, w.y - 1.5, 3.0, 64, 1.8, bayMat);
              addBox(worldGroup, w.x + w.w - 2.2, 8, w.y - 1.5, 3.0, 64, 1.8, bayMat);
              if (hasBars) {
                const barCount = w.w > 56 ? 3 : 2;
                for (let bi = 1; bi <= barCount; bi++) {
                  const bx = w.x + (w.w * bi) / (barCount + 1) - 0.55;
                  addBox(worldGroup, bx, 8.5, w.y - 1.75, 1.1, 61, 1.1, ironBarMat);
                }
              }
            } else if (extSide === "S") {
              addBox(worldGroup, w.x - 1.8, 6.2, w.y + w.h - 0.6, w.w + 3.6, 3.2, proj + 0.6, sillMat);
              addBox(worldGroup, w.x - 1.8, 70.8, w.y + w.h - 0.6, w.w + 3.6, lintelH, lintelProj + 0.6, sillMat);
              addBox(worldGroup, w.x - 0.8, 8, w.y + w.h - 0.3, 3.0, 64, 1.8, bayMat);
              addBox(worldGroup, w.x + w.w - 2.2, 8, w.y + w.h - 0.3, 3.0, 64, 1.8, bayMat);
              if (hasBars) {
                const barCount = w.w > 56 ? 3 : 2;
                for (let bi = 1; bi <= barCount; bi++) {
                  const bx = w.x + (w.w * bi) / (barCount + 1) - 0.55;
                  addBox(worldGroup, bx, 8.5, w.y + w.h + 0.65, 1.1, 61, 1.1, ironBarMat);
                }
              }
            } else if (extSide === "W") {
              addBox(worldGroup, w.x - proj, 6.2, w.y - 1.8, proj + 0.6, 3.2, w.h + 3.6, sillMat);
              addBox(worldGroup, w.x - lintelProj, 70.8, w.y - 1.8, lintelProj + 0.6, lintelH, w.h + 3.6, sillMat);
              addBox(worldGroup, w.x - 1.5, 8, w.y - 0.8, 1.8, 64, 3.0, bayMat);
              addBox(worldGroup, w.x - 1.5, 8, w.y + w.h - 2.2, 1.8, 64, 3.0, bayMat);
              if (hasBars) {
                const barCount = w.h > 56 ? 3 : 2;
                for (let bi = 1; bi <= barCount; bi++) {
                  const bz = w.y + (w.h * bi) / (barCount + 1) - 0.55;
                  addBox(worldGroup, w.x - 1.75, 8.5, bz, 1.1, 61, 1.1, ironBarMat);
                }
              }
            } else if (extSide === "E") {
              addBox(worldGroup, w.x + w.w - 0.6, 6.2, w.y - 1.8, proj + 0.6, 3.2, w.h + 3.6, sillMat);
              addBox(worldGroup, w.x + w.w - 0.6, 70.8, w.y - 1.8, lintelProj + 0.6, lintelH, w.h + 3.6, sillMat);
              addBox(worldGroup, w.x + w.w - 0.3, 8, w.y - 0.8, 1.8, 64, 3.0, bayMat);
              addBox(worldGroup, w.x + w.w - 0.3, 8, w.y + w.h - 2.2, 1.8, 64, 3.0, bayMat);
              if (hasBars) {
                const barCount = w.h > 56 ? 3 : 2;
                for (let bi = 1; bi <= barCount; bi++) {
                  const bz = w.y + (w.h * bi) / (barCount + 1) - 0.55;
                  addBox(worldGroup, w.x + w.w + 0.65, 8.5, bz, 1.1, 61, 1.1, ironBarMat);
                }
              }
            }
          }

          // See-through transparent glass pane (hidden immediately when w.broken === true)
          windowPaneSpecs.push({
            wall: w,
            px: w.x + w.w / 2,
            py: 40,
            pz: w.y + w.h / 2,
            sx: horiz ? Math.max(1, w.w - 4) : 2.5,
            sy: 60,
            sz: horiz ? 2.5 : Math.max(1, w.h - 4)
          });
        } else if (w.kind === "building") {
          const lot = findLotAt(bp.lots || [], w.x + w.w / 2, w.y + w.h / 2, w.lotId);
          const wallH = (lot && lot.isHeroTower && w.height != null) ? w.height : getInteriorWallHeight(lot, w);
          const wBaseY = (w.isLintel && w.baseY != null) ? (w.baseY - activeBuildY) : 0;
          const extMat = getLotExteriorMat(lot);
          const intMat = getLotInteriorMat(lot, false);
          const faceMats = w.isShaftWall
            ? getSimpleMat("msShaftWall1f", 0xcbd5e1, { roughness: 0.85, metalness: 0.05 })
            : makeWallFaceMats(extMat, intMat, lot, w.x, w.y, w.w, w.h);
          queueWorldBox(w.x, wBaseY, w.y, w.w, wallH, w.h, faceMats, 64, 120);
          // Subtle baseboard trim for interior readability (skip on elevated lintels)
          if (wBaseY <= 0.5) {
            addBox(worldGroup, w.x - 0.3, 0, w.y - 0.3, w.w + 0.6, 5, w.h + 0.6, frameMat);
          }
          // Batched exterior decals (large murals + small/medium tags with scale/tilt/tint variety) + interior wall decals
          const segLen = Math.max(w.w, w.h);
          if (lot && lot.isIndoor && segLen >= 44) {
            const bArch = resolveArch ? resolveArch(lot.type, lot.tier) : null;
            const extSide = getExteriorDecalSide(lot, w);
            const tier = getLotTier(lot);
            const placeSideDecal = (side, spriteKey, along, dy, dw, dh, rz, tint, isInt) => {
              const off = isInt ? 0.38 : 0.35;
              if (side === "N") {
                pushDecalQuad(wallDecalMat, spriteKey, w.x + along, dy, w.y - off, dw, dh, 0, Math.PI, rz, tint, 1);
              } else if (side === "S") {
                pushDecalQuad(wallDecalMat, spriteKey, w.x + along, dy, w.y + w.h + off, dw, dh, 0, 0, rz, tint, 1);
              } else if (side === "W") {
                pushDecalQuad(wallDecalMat, spriteKey, w.x - off, dy, w.y + along, dw, dh, 0, -Math.PI / 2, rz, tint, 1);
              } else if (side === "E") {
                pushDecalQuad(wallDecalMat, spriteKey, w.x + w.w + off, dy, w.y + along, dw, dh, 0, Math.PI / 2, rz, tint, 1);
              }
            };
            if (extSide && (!bArch || bArch.hasExteriorGraffiti)) {
              const wHash = Math.abs(Math.round(w.x * 11 + w.y * 17 + w.w * 7 + w.h * 13));
              if (tier < 3 && segLen >= 140 && ((wHash % 100) < Math.round(WORLD_POLISH.megaDecalChance * 100))) {
                const mega = EXT_DECAL_MEGA_POOL[(wHash >>> 3) % EXT_DECAL_MEGA_POOL.length];
                const sc = 0.90 + ((wHash % 16) / 100);
                const bw = Math.min(segLen - 14, mega.w * sc);
                const bh = Math.min(wallH - 12, mega.h * sc);
                const along = segLen * 0.5 + (((wHash % 15) - 7) * 0.015 * Math.max(0, segLen - bw - 12));
                const dy = Math.min(wallH - bh * 0.54, 24 + bh * 0.42);
                const tint = mega.tintable ? GRAFFITI_TINTS[(wHash >>> 5) % GRAFFITI_TINTS.length] : 0xffffff;
                placeSideDecal(extSide, mega.key, along, dy, bw, bh, 0, tint, false);
                _buildingDecalCount++;
                _megaDecalCount++;
              } else if (tier < 3 && segLen >= 92 && ((wHash % 100) < Math.round((WORLD_POLISH.megaDecalChance + WORLD_POLISH.largeDecalChance) * 100))) {
                const big = EXT_DECAL_LARGE_POOL[(wHash >>> 3) % EXT_DECAL_LARGE_POOL.length];
                const sc = 0.90 + ((wHash % 17) / 100);
                const bw = Math.min(segLen - 10, big.w * sc);
                const bh = big.h * sc;
                const along = segLen * 0.5 + (((wHash % 19) - 9) * 0.015 * Math.max(0, segLen - bw - 8));
                const dy = 26 + bh * 0.32;
                const tint = big.tintable ? GRAFFITI_TINTS[(wHash >>> 5) % GRAFFITI_TINTS.length] : 0xffffff;
                placeSideDecal(extSide, big.key, along, dy, bw, bh, 0, tint, false);
                _buildingDecalCount++;
                _largeDecalCount++;
              } else {
                const slotSpacing = WORLD_POLISH.exteriorDecalSlotSpacing;
                const slotCount = Math.max(1, Math.floor(segLen / slotSpacing));
                const slotLen = segLen / slotCount;
                const chance = tier === 1 ? 68 : tier === 2 ? 46 : 24;
                const pool = tier === 3 ? EXT_DECAL_POOL_T3 : EXT_DECAL_POOL;
                for (let si = 0; si < slotCount; si++) {
                  const sHash = Math.abs(Math.round(w.x * 7 + w.y * 13 + w.w * 3 + w.h * 5 + si * 97));
                  if ((sHash % 100) >= chance) continue;
                  const dec = pool[(sHash >>> 3) % pool.length];
                  const sc = 0.88 + ((sHash % 27) / 100);
                  const dw = dec.w * sc;
                  const dh = dec.h * sc;
                  const slotCenter = (si + 0.5) * slotLen;
                  const maxJit = Math.max(0, (slotLen - dw - 6) * 0.45);
                  const jitter = ((sHash % 21) - 10) * 0.1 * maxJit;
                  const along = slotCenter + jitter;
                  const dy = dec.key === "grime" ? wallH - dh * 0.52 : 24 + ((sHash >>> 5) % 24);
                  const rz = dec.tilt ? (((sHash % 15) - 7) * 0.01) : 0;
                  const tint = dec.tintable ? GRAFFITI_TINTS[(sHash >>> 7) % GRAFFITI_TINTS.length] : 0xffffff;
                  placeSideDecal(extSide, dec.key, along, dy, dw, dh, rz, tint, false);
                  _buildingDecalCount++;
                }
              }
            }
            // Lightweight batched interior wall decal on inward face with strict corner/junction/doorway margin checks
            if (segLen >= 58 && (!bArch || bArch.hasInteriorPromoDecals)) {
              const iHash = Math.abs(Math.round(w.x * 19 + w.y * 23 + w.w * 5 + w.h * 11));
              if ((iHash % 100) < Math.round(WORLD_POLISH.interiorDecalChance * 100)) {
                const intSide = extSide === "N" ? "S"
                  : extSide === "S" ? "N"
                  : extSide === "W" ? "E"
                  : extSide === "E" ? "W"
                  : (w.w >= w.h ? ((iHash & 1) ? "N" : "S") : ((iHash & 1) ? "W" : "E"));
                const cx = w.x + w.w * 0.5;
                const cy = w.y + w.h * 0.5;
                const rm = (bp.rooms || []).find((r) => cx >= r.x - 24 && cx <= r.x + r.w + 24 && cy >= r.y - 24 && cy <= r.y + r.h + 24);
                const rKind = rm ? rm.kind : "main";
                let spriteKey = "int_promo_retail";
                let iw = 24, ih = 30;
                if (rKind === "vault" || rKind === "extra") {
                  if (iHash % 2 === 0) { spriteKey = "int_employees_only"; iw = 20; ih = 14; }
                  else { spriteKey = "int_cctv_notice"; iw = 18; ih = 16; }
                } else if (tier === 3) {
                  if (iHash % 3 === 0) { spriteKey = "int_cctv_notice"; iw = 18; ih = 16; }
                  else { spriteKey = "int_framed_art"; iw = 28; ih = 22; }
                } else if (lot.type === "electronics") {
                  spriteKey = (iHash % 3 === 0) ? "int_cctv_notice" : "int_promo_tech";
                  if (spriteKey === "int_cctv_notice") { iw = 18; ih = 16; }
                } else if (iHash % 4 === 0) {
                  spriteKey = "int_cctv_notice"; iw = 18; ih = 16;
                }
                const endClear = iw * 0.5 + WORLD_POLISH.interiorDecalEdgeMargin + 10;
                if (segLen >= endClear * 2) {
                  const rawAlong = segLen * 0.5 + (((iHash % 15) - 7) * 0.02 * Math.max(0, segLen - endClear * 2));
                  const along = Math.max(endClear, Math.min(segLen - endClear, rawAlong));
                  const isHoriz = (intSide === "N" || intSide === "S");
                  const dcx = isHoriz ? w.x + along : (intSide === "W" ? w.x - 0.38 : w.x + w.w + 0.38);
                  const dcz = isHoriz ? (intSide === "N" ? w.y - 0.38 : w.y + w.h + 0.38) : w.y + along;
                  const nearDoor = allDoorCenters.some((dc) => Math.hypot(dc.x - dcx, dc.y - dcz) < (iw * 0.5 + 16));
                  const clipsPerp = !nearDoor && solidStructWalls.some((ow) => {
                    if (ow === w) return false;
                    const oHoriz = ow.w >= ow.h;
                    if (oHoriz === isHoriz) return false;
                    const pad = iw * 0.5 + 8;
                    if (isHoriz) {
                      return dcx >= ow.x - pad && dcx <= ow.x + ow.w + pad && dcz >= ow.y - 10 && dcz <= ow.y + ow.h + 10;
                    }
                    return dcz >= ow.y - pad && dcz <= ow.y + ow.h + pad && dcx >= ow.x - 10 && dcx <= ow.x + ow.w + 10;
                  });
                  if (!nearDoor && !clipsPerp) {
                    const dy = 42 + (iHash % 6);
                    placeSideDecal(intSide, spriteKey, along, dy, iw, ih, 0, 0xffffff, true);
                    _interiorDecalCount++;
                  }
                }
              }
            }
          }
        } else if (w.kind === "counter") {
          if (isCoveredByProp(w)) continue;
          addBox(worldGroup, w.x, 0, w.y, w.w, 26, w.h, counterMat);
        } else if (w.kind === "pillar") {
          if (isCoveredByProp(w) || isCoveredByPointProps(w, pillarCoverProps)) continue;
          const pcx = w.x + w.w / 2;
          const pcy = w.y + w.h / 2;
          const lot = findLotAt(bp.lots || [], pcx, pcy, w.lotId);
          const insideBuilding = lot && lot.isIndoor && getLotBuildingRects(lot).some(
            (r) => pcx >= r.x && pcx <= r.x + r.w && pcy >= r.y && pcy <= r.y + r.h
          );
          if (insideBuilding) {
            queueWorldBox(w.x, 0, w.y, w.w, getInteriorWallHeight(lot, w), w.h, getLotInteriorMat(lot, false), 64, 120);
          } else {
            addBox(worldGroup, w.x, 0, w.y, w.w, 28, w.h, pillarMat);
          }
        } else if (w.kind === "hedge") {
          if (isCoveredByPointProps(w, treeProps)) continue;
          const planterMat = getSimpleMat("hedgePlanter", 0x262e3a, { map: stoneTex });
          const ht = WORLD_POLISH.hedgeTileSize;
          // Low stone planter border
          queueWorldBox(w.x - 1, 0, w.y - 1, w.w + 2, 5, w.h + 2, planterMat, 48, 48);
          // Main hedge mass with fine world-space tiled leaf texture
          queueWorldBox(w.x, 5, w.y, w.w, 34, w.h, hedgeMat, ht, ht);
          // Stepped/beveled top crown + organic low-poly bumps to soften sharp box edges
          if (w.w > 8 && w.h > 8) {
            queueWorldBox(w.x + 2, 39, w.y + 2, w.w - 4, 6, w.h - 4, hedgeMat, ht, ht);
          }
          const span = Math.max(w.w, w.h);
          const count = Math.max(1, Math.round(span / 22));
          for (let b = 0; b < count; b++) {
            const frac = (b + 0.5) / count;
            const bx = w.w >= w.h ? w.x + w.w * frac : w.x + w.w * 0.5;
            const bz = w.h > w.w ? w.y + w.h * frac : w.y + w.h * 0.5;
            const br = Math.min(w.w, w.h) * (0.48 + ((b * 7 + Math.round(w.x)) % 3) * 0.06);
            queueStaticInstance("sphere", hedgeMat, bx, 40 + ((b % 2) * 2.5), bz, br, br * 0.65, br);
          }
        } else if (w.kind === "yard_fence") {
          if (w.style === "industrial") {
            const isHoriz = w.w >= w.h;
            const span = isHoriz ? w.w : w.h;
            const fcx = w.x + w.w / 2;
            const fcz = w.y + w.h / 2;
            const panelH = 40;
            const tileSz = 14;
            const pGeo = trackDisposable(new THREE.PlaneGeometry(span, panelH));
            const uv = pGeo.attributes.uv;
            for (let ui = 0; ui < uv.count; ui++) {
              uv.setXY(ui, uv.getX(ui) * (span / tileSz), uv.getY(ui) * (panelH / tileSz));
            }
            uv.needsUpdate = true;
            const pMesh = new THREE.Mesh(pGeo, chainLinkMat);
            pMesh.position.set(fcx, 22, fcz);
            pMesh.rotation.y = isHoriz ? 0 : Math.PI / 2;
            curbLevelGroup.add(pMesh);

            // Slim steel top & bottom rails
            if (isHoriz) {
              queueStaticInstance("box", chainLinkSteelMat, fcx, 42.4, fcz, span, 1.6, 1.6);
              queueStaticInstance("box", chainLinkSteelMat, fcx, 1.6, fcz, span, 1.6, 1.6);
            } else {
              queueStaticInstance("box", chainLinkSteelMat, fcx, 42.4, fcz, 1.6, 1.6, span);
              queueStaticInstance("box", chainLinkSteelMat, fcx, 1.6, fcz, 1.6, 1.6, span);
            }

            // Slim cylindrical end & intermediate line posts
            const segCount = Math.max(1, Math.round(span / 56));
            const postR = 1.4;
            for (let pi = 0; pi <= segCount; pi++) {
              const frac = pi / segCount;
              const px = isHoriz ? w.x + postR + frac * Math.max(0, w.w - postR * 2) : fcx;
              const pz = isHoriz ? fcz : w.y + postR + frac * Math.max(0, w.h - postR * 2);
              queueStaticInstance("cyl", chainLinkSteelMat, px, 22.5, pz, postR, 45, postR);
              queueStaticInstance("dome", chainLinkSteelMat, px, 45, pz, postR * 1.1, postR * 0.8, postR * 1.1);
            }
          } else if (w.style === "wood_privacy") {
            const isHoriz = w.w >= w.h;
            const span = isHoriz ? w.w : w.h;
            const cedarMat = getSimpleMat("woodPrivacyCedar", 0x8b6848, { roughness: 0.9 });
            const postMat = getSimpleMat("woodPrivacyPost", 0x6b4e34, { roughness: 0.92 });
            addBox(worldGroup, w.x, 0, w.y, w.w, 46, w.h, cedarMat);
            if (isHoriz) {
              addBox(worldGroup, w.x, 12, w.y - 0.6, w.w, 3, w.h + 1.2, postMat);
              addBox(worldGroup, w.x, 34, w.y - 0.6, w.w, 3, w.h + 1.2, postMat);
            } else {
              addBox(worldGroup, w.x - 0.6, 12, w.y, w.w + 1.2, 3, w.h, postMat);
              addBox(worldGroup, w.x - 0.6, 34, w.y, w.w + 1.2, 3, w.h, postMat);
            }
            const segCount = Math.max(1, Math.round(span / 48));
            for (let pi = 0; pi <= segCount; pi++) {
              const frac = pi / segCount;
              const px = isHoriz ? w.x + 2 + frac * Math.max(0, w.w - 4) : w.x + w.w * 0.5;
              const pz = isHoriz ? w.y + w.h * 0.5 : w.y + 2 + frac * Math.max(0, w.h - 4);
              queueStaticInstance("box", postMat, px, 24.5, pz, 5.2, 49, 5.2);
              queueStaticInstance("box", postMat, px, 49.8, pz, 6.4, 1.8, 6.4);
            }
          } else {
            addBox(worldGroup, w.x, 0, w.y, w.w, 38, w.h, fenceMat);
          }
        } else if (w.kind === "perimeter") {
          if (w.shape === "diagonal") {
            const thick = w.thickness || 20;
            const segLen = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
            queueOrientedBox(w.x1, w.y1, w.x2, w.y2, 0, 110, thick, perimMat, 96, 96);
            // Mitered coping cap & inward base plinth
            const dx = (w.x2 - w.x1) / (segLen || 1);
            const dz = (w.y2 - w.y1) / (segLen || 1);
            const capExt = thick * 0.18;
            queueOrientedBox(
              w.x1 - dx * capExt,
              w.y1 - dz * capExt,
              w.x2 + dx * capExt,
              w.y2 + dz * capExt,
              110,
              5,
              thick + 4,
              perimCopingMat,
              96,
              96
            );
            const inNx = w.inwardNx || 0;
            const inNz = w.inwardNy || 0;
            queueOrientedBox(
              w.x1 + inNx * (thick * 0.5 + 1),
              w.y1 + inNz * (thick * 0.5 + 1),
              w.x2 + inNx * (thick * 0.5 + 1),
              w.y2 + inNz * (thick * 0.5 + 1),
              0,
              8,
              2,
              perimCopingMat,
              96,
              96
            );
            // Subtle batched graffiti/street decal on the inward diagonal face
            if (segLen >= 108) {
              const pHash = Math.abs(Math.round((w.x1 + w.x2) * 7 + (w.y1 + w.y2) * 11));
              const pool = (pHash % 4 === 0) ? EXT_DECAL_POOL : EXT_DECAL_POOL_STREET;
              const dec = pool[(pHash >>> 3) % pool.length];
              const sc = Math.min(1.0, (segLen - 28) / Math.max(1, dec.w));
              const midX = (w.x1 + w.x2) * 0.5 + inNx * (thick * 0.5 + 0.45);
              const midZ = (w.y1 + w.y2) * 0.5 + inNz * (thick * 0.5 + 0.45);
              const ry = Math.atan2(inNx, inNz);
              const tint = dec.tintable ? GRAFFITI_TINTS[(pHash >>> 5) % GRAFFITI_TINTS.length] : 0xffffff;
              pushDecalQuad(wallDecalMat, dec.key, midX, 42, midZ, dec.w * sc, dec.h * sc, 0, ry, 0, tint, 1);
              _perimeterDecalCount++;
            }
            continue;
          }
          queueWorldBox(w.x, 0, w.y, w.w, 110, w.h, perimMat, 96, 96);
          const perimChance = Math.round(WORLD_POLISH.perimeterDecalChance * 100);
          if (w.w > w.h) {
            const isNorth = w.inwardSide ? w.inwardSide === "S" : (w.y < worldH / 2);
            const inZ = isNorth ? w.y + w.h : w.y - 6;
            const capZ = isNorth ? w.y + w.h : w.y - 8;
            const plinthZ = isNorth ? w.y + w.h : w.y - 2;
            const decalZ = isNorth ? w.y + w.h + 0.4 : w.y - 0.4;
            const decalRy = isNorth ? 0 : Math.PI;
            // Top coping cap & base plinth curb
            addBox(worldGroup, w.x, 110, w.y - 2, w.w, 5, w.h + 4, perimCopingMat);
            addBox(worldGroup, w.x, 0, plinthZ, w.w, 8, 2, perimCopingMat);
            // Repeating structural pilasters every 180 units + batched bay murals/decals
            for (let px = w.x + 120; px < w.x + w.w - 120; px += 180) {
              queueWorldBox(px - 8, 0, inZ, 16, 110, 6, perimPilasterMat, 96, 96);
              addBox(worldGroup, px - 9, 107, capZ, 18, 4, 8, perimCopingMat);
              if (px + 180 < w.x + w.w - 120) {
                const bayHash = Math.abs(Math.round(px * 13 + w.y * 29));
                const bayRoll = bayHash % 100;
                if (bayRoll < Math.round(WORLD_POLISH.megaDecalChance * 100)) {
                  const mega = EXT_DECAL_MEGA_POOL[(bayHash >>> 3) % EXT_DECAL_MEGA_POOL.length];
                  const sc = 0.94 + ((bayHash % 14) / 100);
                  const bw = Math.min(152, mega.w * sc);
                  const bh = mega.h * sc;
                  const dx = px + 90 + ((bayHash % 9) - 4);
                  const dy = 46 + (bayHash % 12);
                  const tint = mega.tintable ? GRAFFITI_TINTS[(bayHash >>> 5) % GRAFFITI_TINTS.length] : 0xffffff;
                  pushDecalQuad(wallDecalMat, mega.key, dx, dy, decalZ, bw, bh, 0, decalRy, 0, tint, 1);
                  _perimeterDecalCount++;
                  _megaDecalCount++;
                } else if (bayRoll < 54) {
                  const big = EXT_DECAL_LARGE_POOL[(bayHash >>> 3) % EXT_DECAL_LARGE_POOL.length];
                  const sc = 0.94 + ((bayHash % 24) / 100);
                  const bw = Math.min(148, big.w * sc);
                  const bh = big.h * sc;
                  const dx = px + 90 + ((bayHash % 15) - 7);
                  const dy = 38 + (bayHash % 16);
                  const tint = big.tintable ? GRAFFITI_TINTS[(bayHash >>> 5) % GRAFFITI_TINTS.length] : 0xffffff;
                  pushDecalQuad(wallDecalMat, big.key, dx, dy, decalZ, bw, bh, 0, decalRy, 0, tint, 1);
                  _perimeterDecalCount++;
                  _largeDecalCount++;
                } else {
                  const subOffsets = [52, 128];
                  for (let si = 0; si < subOffsets.length; si++) {
                    const pHash = Math.abs(Math.round((px + subOffsets[si]) * 11 + w.y * 17 + si * 73));
                    if ((pHash % 100) >= perimChance) continue;
                    const pool = (pHash % 5 === 0) ? EXT_DECAL_POOL : EXT_DECAL_POOL_STREET;
                    const dec = pool[(pHash >>> 3) % pool.length];
                    const sc = 0.90 + ((pHash % 25) / 100);
                    const dx = px + subOffsets[si] + ((pHash % 19) - 9);
                    const dy = dec.key === "grime" ? 110 - (dec.h * sc) * 0.52 : 30 + ((pHash >>> 5) % 28);
                    const rz = dec.tilt ? (((pHash % 15) - 7) * 0.01) : 0;
                    const tint = dec.tintable ? GRAFFITI_TINTS[(pHash >>> 7) % GRAFFITI_TINTS.length] : 0xffffff;
                    pushDecalQuad(wallDecalMat, dec.key, dx, dy, decalZ, dec.w * sc, dec.h * sc, 0, decalRy, rz, tint, 1);
                    _perimeterDecalCount++;
                  }
                }
              }
            }
          } else {
            const isWest = w.inwardSide ? w.inwardSide === "E" : (w.x < worldW / 2);
            const inX = isWest ? w.x + w.w : w.x - 6;
            const capX = isWest ? w.x + w.w : w.x - 8;
            const plinthX = isWest ? w.x + w.w : w.x - 2;
            const decalX = isWest ? w.x + w.w + 0.4 : w.x - 0.4;
            const decalRy = isWest ? Math.PI / 2 : -Math.PI / 2;
            addBox(worldGroup, w.x - 2, 110, w.y, w.w + 4, 5, w.h, perimCopingMat);
            addBox(worldGroup, plinthX, 0, w.y, 2, 8, w.h, perimCopingMat);
            for (let pz = w.y + 120; pz < w.y + w.h - 120; pz += 180) {
              queueWorldBox(inX, 0, pz - 8, 6, 110, 16, perimPilasterMat, 96, 96);
              addBox(worldGroup, capX, 107, pz - 9, 8, 4, 18, perimCopingMat);
              if (pz + 180 < w.y + w.h - 120) {
                const bayHash = Math.abs(Math.round(w.x * 17 + pz * 23));
                const bayRoll = bayHash % 100;
                if (bayRoll < Math.round(WORLD_POLISH.megaDecalChance * 100)) {
                  const mega = EXT_DECAL_MEGA_POOL[(bayHash >>> 3) % EXT_DECAL_MEGA_POOL.length];
                  const sc = 0.94 + ((bayHash % 14) / 100);
                  const bw = Math.min(152, mega.w * sc);
                  const bh = mega.h * sc;
                  const dz = pz + 90 + ((bayHash % 9) - 4);
                  const dy = 46 + (bayHash % 12);
                  const tint = mega.tintable ? GRAFFITI_TINTS[(bayHash >>> 5) % GRAFFITI_TINTS.length] : 0xffffff;
                  pushDecalQuad(wallDecalMat, mega.key, decalX, dy, dz, bw, bh, 0, decalRy, 0, tint, 1);
                  _perimeterDecalCount++;
                  _megaDecalCount++;
                } else if (bayRoll < 54) {
                  const big = EXT_DECAL_LARGE_POOL[(bayHash >>> 3) % EXT_DECAL_LARGE_POOL.length];
                  const sc = 0.94 + ((bayHash % 24) / 100);
                  const bw = Math.min(148, big.w * sc);
                  const bh = big.h * sc;
                  const dz = pz + 90 + ((bayHash % 15) - 7);
                  const dy = 38 + (bayHash % 16);
                  const tint = big.tintable ? GRAFFITI_TINTS[(bayHash >>> 5) % GRAFFITI_TINTS.length] : 0xffffff;
                  pushDecalQuad(wallDecalMat, big.key, decalX, dy, dz, bw, bh, 0, decalRy, 0, tint, 1);
                  _perimeterDecalCount++;
                  _largeDecalCount++;
                } else {
                  const subOffsets = [52, 128];
                  for (let si = 0; si < subOffsets.length; si++) {
                    const pHash = Math.abs(Math.round(w.x * 13 + (pz + subOffsets[si]) * 19 + si * 89));
                    if ((pHash % 100) >= perimChance) continue;
                    const pool = (pHash % 5 === 0) ? EXT_DECAL_POOL : EXT_DECAL_POOL_STREET;
                    const dec = pool[(pHash >>> 3) % pool.length];
                    const sc = 0.90 + ((pHash % 25) / 100);
                    const dz = pz + subOffsets[si] + ((pHash % 19) - 9);
                    const dy = dec.key === "grime" ? 110 - (dec.h * sc) * 0.52 : 30 + ((pHash >>> 5) % 28);
                    const rz = dec.tilt ? (((pHash % 15) - 7) * 0.01) : 0;
                    const tint = dec.tintable ? GRAFFITI_TINTS[(pHash >>> 7) % GRAFFITI_TINTS.length] : 0xffffff;
                    pushDecalQuad(wallDecalMat, dec.key, decalX, dy, dz, dec.w * sc, dec.h * sc, 0, decalRy, rz, tint, 1);
                    _perimeterDecalCount++;
                  }
                }
              }
            }
          }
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

      // --- Road Surface Decals (weathered manhole covers & curb-hugging storm grates, batched) ---
      if (!bp.isHideout && bp.roadCentersX && bp.roadCentersY) {
        const roadW = bp.world.roadWidth || 288;
        const cwLen = bp.world.crosswalkWidth || 68;
        const cwListForClear = Array.isArray(bp.crosswalks) ? bp.crosswalks : null;
        const interClear = cwListForClear
          ? (roadW / 2 + 14)
          : Math.max(roadW * WORLD_POLISH.stormGrateInterMult, roadW / 2 + cwLen + 20);
        const nearInter = (x, y) => {
          for (let iy = 0; iy < bp.roadCentersY.length; iy++) {
            for (let ix = 0; ix < bp.roadCentersX.length; ix++) {
              if (Math.hypot(x - bp.roadCentersX[ix], y - bp.roadCentersY[iy]) < interClear) return true;
            }
          }
          if (cwListForClear) {
            for (let i = 0; i < cwListForClear.length; i++) {
              const r = cwListForClear[i].rect;
              if (r && x >= r.x - 16 && x <= r.x + r.w + 16 && y >= r.y - 16 && y <= r.y + r.h + 16) return true;
            }
          }
          return false;
        };
        const manholeLaneOff = Math.round(roadW * 0.22);
        activeBuildY = 0; // Road decals stay on road plane
        if (isFreeformCity && bp.patrolNodes && bp.patrolEdges) {
          for (const [a, b] of bp.patrolEdges) {
            const na = bp.patrolNodes[a];
            const nb = bp.patrolNodes[b];
            if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
            if (Math.abs(na.y - nb.y) < 1) {
              const xMin = Math.min(na.x, nb.x);
              const xMax = Math.max(na.x, nb.x);
              const ry = na.y;
              for (let x = xMin + 140; x < xMax - 120; x += 260) {
                if (nearInter(x, ry)) continue;
                const h = Math.abs(Math.round(x * 7 + ry * 13));
                const laneOff = (h % 2) ? manholeLaneOff : -manholeLaneOff;
                pushDecalQuad(roadDecalMat, "road_manhole", x, 0.16, ry + laneOff, 26, 26, -Math.PI / 2, 0, (h % 6) * 0.5, 0xffffff, 1);
                _roadDecalCount++;
              }
              for (let x = xMin + 100; x < xMax - 100; x += 230) {
                if (nearInter(x, ry)) continue;
                const h = Math.abs(Math.round(x * 11 + ry * 17));
                if (h % 3 === 0) continue;
                const side = (h % 2) ? 1 : -1;
                pushDecalQuad(roadDecalMat, "road_storm_grate", x, 0.16, ry + side * (roadW / 2 - 10), 24, 14, -Math.PI / 2, 0, 0, 0xffffff, 1);
                _roadDecalCount++;
              }
            } else {
              const yMin = Math.min(na.y, nb.y);
              const yMax = Math.max(na.y, nb.y);
              const rx = na.x;
              for (let y = yMin + 140; y < yMax - 120; y += 260) {
                if (nearInter(rx, y)) continue;
                const h = Math.abs(Math.round(rx * 13 + y * 7));
                const laneOff = (h % 2) ? manholeLaneOff : -manholeLaneOff;
                pushDecalQuad(roadDecalMat, "road_manhole", rx + laneOff, 0.16, y, 26, 26, -Math.PI / 2, 0, (h % 6) * 0.5, 0xffffff, 1);
                _roadDecalCount++;
              }
              for (let y = yMin + 100; y < yMax - 100; y += 230) {
                if (nearInter(rx, y)) continue;
                const h = Math.abs(Math.round(rx * 19 + y * 11));
                if (h % 3 === 0) continue;
                const side = (h % 2) ? 1 : -1;
                pushDecalQuad(roadDecalMat, "road_storm_grate", rx + side * (roadW / 2 - 10), 0.16, y, 24, 14, -Math.PI / 2, 0, Math.PI / 2, 0xffffff, 1);
                _roadDecalCount++;
              }
            }
          }
        } else {
          const minC = (bp.world.borderWall || 20) + (bp.world.sidewalkWidth || 96) + 20;
          const maxWX = worldW - minC;
          const maxWY = worldH - minC;
          for (const ry of bp.roadCentersY) {
            for (let x = minC + 100; x < maxWX; x += 260) {
              if (nearInter(x, ry)) continue;
              const h = Math.abs(Math.round(x * 7 + ry * 13));
              const laneOff = ((h % 2) ? manholeLaneOff : -manholeLaneOff);
              pushDecalQuad(roadDecalMat, "road_manhole", x, 0.16, ry + laneOff, 26, 26, -Math.PI / 2, 0, (h % 6) * 0.5, 0xffffff, 1);
              _roadDecalCount++;
            }
            for (let x = minC + 60; x < maxWX; x += 230) {
              if (nearInter(x, ry)) continue;
              const h = Math.abs(Math.round(x * 11 + ry * 17));
              if (h % 3 === 0) continue;
              const side = (h % 2) ? 1 : -1;
              pushDecalQuad(roadDecalMat, "road_storm_grate", x, 0.16, ry + side * (roadW / 2 - 10), 24, 14, -Math.PI / 2, 0, 0, 0xffffff, 1);
              _roadDecalCount++;
            }
          }
          for (const rx of bp.roadCentersX) {
            for (let y = minC + 120; y < maxWY; y += 260) {
              if (nearInter(rx, y)) continue;
              const h = Math.abs(Math.round(rx * 13 + y * 7));
              const laneOff = ((h % 2) ? manholeLaneOff : -manholeLaneOff);
              pushDecalQuad(roadDecalMat, "road_manhole", rx + laneOff, 0.16, y, 26, 26, -Math.PI / 2, 0, (h % 6) * 0.5, 0xffffff, 1);
              _roadDecalCount++;
            }
            for (let y = minC + 70; y < maxWY; y += 230) {
              if (nearInter(rx, y)) continue;
              const h = Math.abs(Math.round(rx * 19 + y * 11));
              if (h % 3 === 0) continue;
              const side = (h % 2) ? 1 : -1;
              pushDecalQuad(roadDecalMat, "road_storm_grate", rx + side * (roadW / 2 - 10), 0.16, y, 24, 14, -Math.PI / 2, 0, Math.PI / 2, 0xffffff, 1);
              _roadDecalCount++;
            }
          }
        }
      }

      // Consolidated 1F breakable window panes (single BatchedMesh with per-object frustum culling)
      if (windowPaneSpecs.length > 0) {
        const bmPanes = new THREE.BatchedMesh(
          windowPaneSpecs.length,
          unitBoxGeo.attributes.position.count,
          unitBoxGeo.index.count,
          glassMat
        );
        const paneGeoId = bmPanes.addGeometry(unitBoxGeo);
        const _paneMat4 = new THREE.Matrix4();
        const _paneQuat = new THREE.Quaternion();
        for (let pi = 0; pi < windowPaneSpecs.length; pi++) {
          const sp = windowPaneSpecs[pi];
          const instId = bmPanes.addInstance(paneGeoId);
          batchPos.set(sp.px, sp.py, sp.pz);
          batchScale.set(sp.sx, sp.sy, sp.sz);
          _paneMat4.compose(batchPos, _paneQuat, batchScale);
          bmPanes.setMatrixAt(instId, _paneMat4);
          const vis = !sp.wall.broken;
          bmPanes.setVisibleAt(instId, vis);
          windowPanes.push({ wall: sp.wall, instId, px: sp.px, pz: sp.pz, vis });
        }
        bmPanes.perObjectFrustumCulled = true;
        bmPanes.sortObjects = true;
        bmPanes.computeBoundingBox();
        bmPanes.computeBoundingSphere();
        bmPanes.frustumCulled = true;
        bmPanes.renderOrder = 2;
        bmPanes.userData.dynamicVis = true;
        curbLevelGroup.add(bmPanes);
        trackDisposable(bmPanes);
        windowPanesBm = bmPanes;
      }

      // --- Distant 3-Ring Stepped Metropolis Skyline (batched in worldBatches, zero collision, zero pop-in) ---
      activeBuildY = 0;
      skylineRingMats = [];
      if (!bp.isHideout) {
        const ringDefs = [
          {
            color: 0x2c394d, outMin: 520, outMax: 820, wMin: 220, wMax: 420, dMin: 200, dMax: 340, hMin: 460, hMax: 820,
            setbackChance: 0.0, crownChance: 0.45, spireChance: 0.0, gapMin: 36, gapMax: 120, emMult: 1.45
          },
          {
            color: 0x36465e, outMin: 1020, outMax: 1580, wMin: 280, wMax: 520, dMin: 260, dMax: 420, hMin: 780, hMax: 1320,
            setbackChance: 0.65, crownChance: 0.70, spireChance: 0.12, gapMin: 55, gapMax: 180, emMult: 1.65
          },
          {
            color: 0x425470, outMin: 1780, outMax: 2550, wMin: 360, wMax: 640, dMin: 320, dMax: 480, hMin: 1180, hMax: 1850,
            setbackChance: 0.75, crownChance: 0.75, spireChance: 0.35, gapMin: 90, gapMax: 260, emMult: 1.55
          }
        ];
        const skylineCrownMat = trackDisposable(new THREE.MeshLambertMaterial({ color: 0x1e283b, fog: true }));
        skylineCrownMat.userData = { noFrustumCull: true };
        const skyRand = makeLcg(314159);
        const addTower = (ringMat, tx, tz, bxW, bxD, th, rd) => {
          const mats = { default: ringMat, py: skylineCrownMat, ny: null };
          queueWorldBox(tx, 0, tz, bxW, th, bxD, mats, 260, 420);
          _skylineCount++;
          let topY = th;
          let topX = tx, topZ = tz, topW = bxW, topD = bxD;
          if (skyRand() < rd.setbackChance) {
            const sFrac = 0.66 + skyRand() * 0.12;
            const sw = bxW * sFrac, sd = bxD * sFrac;
            const sx = tx + (bxW - sw) * 0.5, sz = tz + (bxD - sd) * 0.5;
            const sh = 220 + skyRand() * (rd.spireChance > 0.2 ? 160 : 120);
            queueWorldBox(sx, topY, sz, sw, sh, sd, mats, 220, 380);
            topY += sh; topX = sx; topZ = sz; topW = sw; topD = sd;
          }
          if (skyRand() < rd.crownChance) {
            const cw = topW * (0.38 + skyRand() * 0.24);
            const cd = topD * (0.38 + skyRand() * 0.24);
            const ch = 45 + skyRand() * 55;
            queueWorldBox(topX + (topW - cw) * 0.5, topY, topZ + (topD - cd) * 0.5, cw, ch, cd, skylineCrownMat, 220, 220);
            topY += ch;
          }
          if (skyRand() < rd.spireChance) {
            const spH = 180 + skyRand() * 120;
            queueWorldBox(topX + topW * 0.5 - 7, topY, topZ + topD * 0.5 - 7, 14, spH, 14, skylineCrownMat, 64, 64);
          }
        };
        for (let ri = 0; ri < ringDefs.length; ri++) {
          const rd = ringDefs[ri];
          const rMat = trackDisposable(new THREE.MeshLambertMaterial({
            color: rd.color,
            map: skylineFacadeTex,
            emissiveMap: skylineLitMaskTex,
            emissive: 0xffd280,
            emissiveIntensity: currentNightEmissive * rd.emMult,
            fog: true
          }));
          rMat.userData = { emMult: rd.emMult, noFrustumCull: true };
          skylineRingMats.push(rMat);
          ["N", "S", "W", "E"].forEach((side) => {
            const isHoriz = side === "N" || side === "S";
            const span = isHoriz ? worldW : worldH;
            for (let along = -1800; along <= span + 1800; ) {
              const tw = rd.wMin + skyRand() * (rd.wMax - rd.wMin);
              const td = rd.dMin + skyRand() * (rd.dMax - rd.dMin);
              const th = rd.hMin + skyRand() * (rd.hMax - rd.hMin);
              const outOff = rd.outMin + skyRand() * (rd.outMax - rd.outMin);
              let tx, tz, bxW, bxD;
              if (side === "N") { tx = along; tz = -outOff - td; bxW = tw; bxD = td; }
              else if (side === "S") { tx = along; tz = worldH + outOff; bxW = tw; bxD = td; }
              else if (side === "W") { tx = -outOff - td; tz = along; bxW = td; bxD = tw; }
              else { tx = worldW + outOff; tz = along; bxW = td; bxD = tw; }
              addTower(rMat, tx, tz, bxW, bxD, th, rd);
              along += tw + rd.gapMin + skyRand() * (rd.gapMax - rd.gapMin);
            }
          });
        }
      }
      lastSkylineCount = _skylineCount;

      // --- Props (elevated onto curb plane) ---
      activeBuildY = curbH;
      buildStaticProps(bp);
      activeBuildY = 0;
      if (curbH > 0) {
        for (let i = 0; i < animatedLights.length; i++) animatedLights[i].y += curbH;
      }

      // --- Pass A: Multi-Story Upper Floors, Open Metal Fire Escapes, Continuous-Rail Stairs & Host-Matched Skyline Fillers ---
      if (!bp.isHideout) {
        const msSlabMat = getSimpleMat("msSlab", 0x334155, { roughness: 0.9, metalness: 0.08 });
        const msStairLowMat = getSimpleMat("msStairLow", 0x7c5c3e, { roughness: 0.78, metalness: 0.1 });
        const msStairHighMat = getSimpleMat("msStairHigh", 0x64748b, { roughness: 0.7, metalness: 0.22 });
        const msStairSkirtMat = getSimpleMat("msStairSkirt", 0x2c3543, { roughness: 0.88, metalness: 0.08 });
        const msRailMat = getSimpleMat("msRail", 0x1e293b, { roughness: 0.45, metalness: 0.75 });
        const msFeIronMat = getSimpleMat("msFeIron", 0x343f4f, { roughness: 0.56, metalness: 0.68 });
        const msFeDeckMat = getSimpleMat("msFeDeck", 0x404c5c, { roughness: 0.68, metalness: 0.58 });
        const msFeBraceMat = getSimpleMat("msFeBrace", 0x2b3544, { roughness: 0.60, metalness: 0.65 });
        const msFeRustIronMat = getSimpleMat("msFeRustIron", 0x582821, { roughness: 0.72, metalness: 0.44 });
        const msFeRustDeckMat = getSimpleMat("msFeRustDeck", 0x44201b, { roughness: 0.78, metalness: 0.38 });
        const msFeRustBraceMat = getSimpleMat("msFeRustBrace", 0x381b16, { roughness: 0.76, metalness: 0.40 });
        const msTrimMat = getSimpleMat("msFillerTrim", 0x475569, { roughness: 0.72, metalness: 0.22 });
        const msHvacMat = getSimpleMat("msHvac", 0x64748b, { roughness: 0.65, metalness: 0.45 });
        const msHvacDarkMat = getSimpleMat("msHvacDark", 0x1f2937, { roughness: 0.78, metalness: 0.35 });
        const msDoorTrimMat = getSimpleMat("msDoorTrimDark", 0x111827, { roughness: 0.48, metalness: 0.65 });
        const msUpperWinFrameMat = getSimpleMat("msUpperWinFrame", 0x1e293b, { roughness: 0.46, metalness: 0.58 });
        const msUpperWinSillMat = getSimpleMat("msUpperWinSill", 0x64748b, { roughness: 0.82, metalness: 0.12 });
        const msUpperWinGlassMat = glassMat;
        const msUpperDarkWinMat = getSimpleMat("msUpperDarkWin", 0x162030, { roughness: 0.22, metalness: 0.35 });
        if (!msUpperLitWinMat) {
          msUpperLitWinMat = new THREE.MeshLambertMaterial({
            color: 0x1c2838,
            emissive: 0xffd278,
            emissiveIntensity: currentNightEmissive * 2.8
          });
        }

        const qBox = (mat, x, y0, z, w, h, d) => {
          if (w <= 0.08 || h <= 0.08 || d <= 0.08) return;
          queueStaticInstance("box", mat, x + w * 0.5, y0 + h * 0.5, z + d * 0.5, w, h, d);
        };

        const addSlopedBeam = (mat, x0, y0, z0, x1, y1, z1, width, height) => {
          const dx = x1 - x0;
          const dy = y1 - y0;
          const dz = z1 - z0;
          const len = Math.hypot(dx, dy, dz);
          if (len <= 0.05 || width <= 0.05 || height <= 0.05) return;
          const dir = new THREE.Vector3(dx / len, dy / len, dz / len);
          const worldUp = new THREE.Vector3(0, 1, 0);
          const right = new THREE.Vector3().crossVectors(worldUp, dir);
          if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
          else right.normalize();
          const up = new THREE.Vector3().crossVectors(dir, right).normalize();
          const basis = new THREE.Matrix4().makeBasis(right, up, dir);
          const q = new THREE.Quaternion().setFromRotationMatrix(basis);
          const pos = new THREE.Vector3((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
          const sc = new THREE.Vector3(width, height, len);
          const m = new THREE.Matrix4().compose(pos, q, sc);
          queueStaticMatrix("box", mat, m);
        };

        const makeUpperFaceMats = (extMat, intMat, ur, x, y, w, h) => {
          if (!ur) return intMat;
          const isN = Math.abs(y - ur.y) < 1.5;
          const isS = Math.abs((y + h) - (ur.y + ur.h)) < 1.5;
          const isW = Math.abs(x - ur.x) < 1.5;
          const isE = Math.abs((x + w) - (ur.x + ur.w)) < 1.5;
          if (!isN && !isS && !isW && !isE) return intMat;
          return {
            default: intMat,
            nz: isN ? extMat : intMat,
            pz: isS ? extMat : intMat,
            nx: isW ? extMat : intMat,
            px: isE ? extMat : intMat,
            py: extMat,
            ny: intMat
          };
        };

        const stairByLot = new Map();
        for (const sw of bp.stairwells || []) {
          if (sw.kind === "interior_stair") stairByLot.set(sw.lotId, sw);
        }
        const feByLot = new Map();
        for (const fe of bp.fireEscapes || []) {
          feByLot.set(fe.lotId, fe);
        }
        const lotMapMs = new Map((bp.lots || []).map((l) => [l.id, l]));
        const upperRoomByLot = new Map();
        for (const urObj of bp.upperRooms || []) {
          upperRoomByLot.set(urObj.lotId, urObj);
        }

        // 1. Accessible 2F floor slabs + inherited walkable floor theme (framed around interior stairwell & elevator cutouts)
        const slabInset = 15.5;
        const finishInset = 16.0;
        const slabT = 4.0;
        const emitCutoutRects = (x0, y0, rw, rh, cutoutOrList, fn) => {
          const list = Array.isArray(cutoutOrList) ? cutoutOrList.filter(Boolean) : (cutoutOrList ? [cutoutOrList] : []);
          let rects = [{ x: x0, y: y0, w: rw, h: rh }];
          for (const st of list) {
            const next = [];
            for (const r of rects) {
              const ix0 = Math.max(r.x, st.x);
              const iy0 = Math.max(r.y, st.y);
              const ix1 = Math.min(r.x + r.w, st.x + st.w);
              const iy1 = Math.min(r.y + r.h, st.y + st.h);
              if (ix1 <= ix0 + 0.5 || iy1 <= iy0 + 0.5) {
                next.push(r);
                continue;
              }
              const leftW = ix0 - r.x;
              const rightW = (r.x + r.w) - ix1;
              const topH = iy0 - r.y;
              const botH = (r.y + r.h) - iy1;
              if (leftW > 0.5) next.push({ x: r.x, y: r.y, w: leftW, h: r.h });
              if (rightW > 0.5) next.push({ x: ix1, y: r.y, w: rightW, h: r.h });
              if (topH > 0.5) next.push({ x: ix0, y: r.y, w: ix1 - ix0, h: topH });
              if (botH > 0.5) next.push({ x: ix0, y: iy1, w: ix1 - ix0, h: botH });
            }
            rects = next;
          }
          for (const r of rects) fn(r.x, r.y, r.w, r.h);
        };

        for (const lot of bp.lots || []) {
          if (!lot.hasUpperFloor || !lot.upperFloorRect) continue;
          const ur = lot.upperFloorRect;
          const topY = curbH + (lot.storyHeight || 92);
          const st = stairByLot.get(lot.id);
          const uRoom = upperRoomByLot.get(lot.id);
          const floorThemeKey = (uRoom && uRoom.floorTheme) || lot.floorTheme || "store";
          const floorEntry = FLOOR_THEME_MAP[floorThemeKey] || FLOOR_THEME_MAP.store;
          const floorMat = INT_FLOOR_MATS[floorEntry.key] || INT_FLOOR_MATS.linoleum;
          const slabMats = { default: msSlabMat, py: null, ny: ceilingMat };
          const uf2 = lot.isHeroTower && Array.isArray(lot.upperFloors) ? lot.upperFloors.find((u) => u.floor === 1) : null;
          const f2Cutouts = lot.isHeroTower
            ? [uf2 && uf2.stairCutout ? uf2.stairCutout : st, lot.elevatorRect].filter(Boolean)
            : (st ? [st] : []);

          // Underside structural slab: Y ∈ [topY - 4.0, topY - 0.25], inset 15.5u inside br (zero 1F seam bleed!)
          emitCutoutRects(ur.x + slabInset, ur.y + slabInset, ur.w - slabInset * 2, ur.h - slabInset * 2, f2Cutouts, (rx, ry, rw, rh) => {
            queueWorldBox(rx, topY - slabT, ry, rw, slabT - 0.25, rh, slabMats, 64, 64);
          });
          // Walkable top floor finish: Y = topY, inset 16.0u flush to 2F inner wall face
          emitCutoutRects(ur.x + finishInset, ur.y + finishInset, ur.w - finishInset * 2, ur.h - finishInset * 2, f2Cutouts, (rx, ry, rw, rh) => {
            queueWorldFloor(rx, ry, rw, rh, topY, floorMat, floorEntry.tile);
          });

          // M4 Pass B.2: Hero Tower 3F/4F shaft landings + 5F Penthouse slab + hollow-shaft sealed 3F/4F massing (ZERO 5F Z-fighting!)
          if (lot.isHeroTower && Array.isArray(lot.upperFloors)) {
            const shaftLandingMat = getSimpleMat("msShaftLanding", 0x94a3b8, { roughness: 0.78, metalness: 0.1 });
            for (const uf of lot.upperFloors) {
              if (uf.floor === 1) continue; // 2F already emitted above
              const r = uf.rect;
              if (!r) continue;
              const uTopY = uf.baseY;
              if (uf.sealed) {
                // 3F / 4F interior stairwell U-turn landing slab (solid concrete landing, zero overlap with flight hole)
                queueWorldBox(r.x, uTopY - slabT, r.y, r.w, slabT - 0.25, r.h, slabMats, 64, 64);
                queueWorldFloor(r.x, r.y, r.w, r.h, uTopY, shaftLandingMat, 64);
              } else {
                const ufCutouts = [uf.stairCutout || st, lot.elevatorRect].filter(Boolean);
                emitCutoutRects(r.x + slabInset, r.y + slabInset, r.w - slabInset * 2, r.h - slabInset * 2, ufCutouts, (rx, ry, rw, rh) => {
                  queueWorldBox(rx, uTopY - slabT, ry, rw, slabT - 0.25, rh, slabMats, 64, 64);
                });
                emitCutoutRects(r.x + finishInset, r.y + finishInset, r.w - finishInset * 2, r.h - finishInset * 2, ufCutouts, (rx, ry, rw, rh) => {
                  queueWorldFloor(rx, ry, rw, rh, uTopY, floorMat, floorEntry.tile);
                });
              }
            }
            const extMatTower = getLotExteriorMat(lot);
            const towerBandMat = getSimpleMat("towerBand", 0x1e293b, { roughness: 0.65, metalness: 0.25 });
            const sealedCutouts = [lot.shaftRect, lot.elevatorRect].filter(Boolean);
            for (const ss of lot.sealedStories || []) {
              const sr = ss.rect;
              const sy = ss.baseY;
              // Leave >= 4.5u clearance below 5F floor (and 0.5u between 3F/4F) so top face NEVER Z-fights with 5F slab!
              const sh = ss.floor === 3 ? ((ss.height || 112) - 4.5) : ((ss.height || 112) - 0.5);
              emitCutoutRects(sr.x, sr.y, sr.w, sr.h, sealedCutouts, (rx, ry, rw, rh) => {
                queueWorldBox(rx, sy, ry, rw, sh, rh, extMatTower, 128, 128);
              });
              // Architectural belt course trim between stories
              qBox(towerBandMat, sr.x - 4, sy - 2, sr.y - 4, sr.w + 8, 6, 4);
              qBox(towerBandMat, sr.x - 4, sy - 2, sr.y + sr.h, sr.w + 8, 6, 4);
              qBox(towerBandMat, sr.x - 4, sy - 2, sr.y, 4, 6, sr.h);
              qBox(towerBandMat, sr.x + sr.w, sy - 2, sr.y, 4, 6, sr.h);
              // Proud opaque lit/dark office windows along all 4 sides (zero coplanar clipping)
              const winW = 54, winH = 56, gap = 82;
              for (let wx = sr.x + 60; wx + winW <= sr.x + sr.w - 60; wx += gap) {
                const litN = ((Math.floor(wx) * 13 + ss.floor * 7) % 100) < 42;
                const litS = ((Math.floor(wx) * 17 + ss.floor * 11) % 100) < 42;
                qBox(litN ? msUpperLitWinMat : msUpperDarkWinMat, wx, sy + 26, sr.y - 1.6, winW, winH, 1.4);
                qBox(litS ? msUpperLitWinMat : msUpperDarkWinMat, wx, sy + 26, sr.y + sr.h + 0.2, winW, winH, 1.4);
              }
              const feW = (bp.fireEscapes || []).find((f) => f.lotId === lot.id);
              for (let wz = sr.y + 60; wz + winW <= sr.y + sr.h - 60; wz += gap) {
                const litE = ((Math.floor(wz) * 19 + ss.floor * 5) % 100) < 42;
                qBox(litE ? msUpperLitWinMat : msUpperDarkWinMat, sr.x + sr.w + 0.2, sy + 26, wz, 1.4, winH, winW);
                if (feW && wz + winW > feW.y - 12 && wz < feW.y + feW.h + 12) continue;
                const litW = ((Math.floor(wz) * 23 + ss.floor * 3) % 100) < 35;
                qBox(litW ? msUpperLitWinMat : msUpperDarkWinMat, sr.x - 1.6, sy + 26, wz, 1.4, winH, winW);
              }
            }
            // Corner architectural pilasters & rooftop parapet crown
            const brT = lot.buildingRect;
            if (brT) {
              const tTop = curbH + (lot.storyHeight || 112) * 5;
              const pW = 24;
              for (const [px, pz] of [
                [brT.x - 2, brT.y - 2],
                [brT.x + brT.w - pW + 2, brT.y - 2],
                [brT.x - 2, brT.y + brT.h - pW + 2],
                [brT.x + brT.w - pW + 2, brT.y + brT.h - pW + 2]
              ]) {
                qBox(towerBandMat, px, curbH, pz, pW, tTop - curbH + 34, pW);
              }
              // 4 thin perimeter crown trim strips (leaves 6F rooftop terrace & south overlook gap open)
              qBox(towerBandMat, brT.x - 6, tTop + 28, brT.y - 6, brT.w + 12, 10, 26);
              qBox(towerBandMat, brT.x - 6, tTop + 28, brT.y + brT.h - 20, brT.w * 0.35 + 6, 10, 26);
              qBox(towerBandMat, brT.x + brT.w * 0.65, tTop + 28, brT.y + brT.h - 20, brT.w * 0.35 + 6, 10, 26);
              qBox(towerBandMat, brT.x - 6, tTop + 28, brT.y - 6, 26, 10, brT.h + 12);
              qBox(towerBandMat, brT.x + brT.w - 20, tTop + 28, brT.y - 6, 26, 10, brT.h + 12);
            }
          }

          // Cleanly open fire-escape doorway trim + continuous sill bridge flush with topY
          const fe = feByLot.get(lot.id);
          if (fe && fe.upperDoor) {
            const ud = fe.upperDoor;
            const dH = ud.doorH || 78;
            const jT = 3.0;
            qBox(msSlabMat, ud.x, topY - 2.6, ud.y, ud.w, 2.6, ud.h);
            if (ud.side === "N" || ud.side === "S") {
              qBox(msDoorTrimMat, ud.x, topY, ud.y - 0.6, jT, dH, ud.h + 1.2);
              qBox(msDoorTrimMat, ud.x + ud.w - jT, topY, ud.y - 0.6, jT, dH, ud.h + 1.2);
              qBox(msDoorTrimMat, ud.x, topY + dH - jT, ud.y - 0.6, ud.w, jT, ud.h + 1.2);
              qBox(msDoorTrimMat, ud.x, topY, ud.y - 0.6, ud.w, 1.0, ud.h + 1.2);
            } else {
              qBox(msDoorTrimMat, ud.x - 0.6, topY, ud.y, ud.w + 1.2, dH, jT);
              qBox(msDoorTrimMat, ud.x - 0.6, topY, ud.y + ud.h - jT, ud.w + 1.2, dH, jT);
              qBox(msDoorTrimMat, ud.x - 0.6, topY + dH - jT, ud.y, ud.w + 1.2, jT, ud.h);
              qBox(msDoorTrimMat, ud.x - 0.6, topY, ud.y, ud.w + 1.2, 1.0, ud.h);
            }
          }
        }

        // 2. Upper-floor perimeter walls (host ext outside / softly lit interior bounce inside) & interior partitions
        const int2fMatCache = new Map();
        const get2fInteriorMat = (baseMat) => {
          if (!baseMat) return baseMat;
          if (int2fMatCache.has(baseMat.uuid)) return int2fMatCache.get(baseMat.uuid);
          const m = trackDisposable(baseMat.clone());
          m.emissive.setHex(0x4a3f30);
          m.emissiveIntensity = 0.42;
          int2fMatCache.set(baseMat.uuid, m);
          return m;
        };
        const msShaftWallMat = getSimpleMat("msShaftWall", 0xcbd5e1, { roughness: 0.85, metalness: 0.05, emissive: 0x334155, emissiveIntensity: 0.35 });
        for (const uw of bp.upperWalls || []) {
          const lot = lotMapMs.get(uw.lotId);
          const extMat = getLotExteriorMat(lot);
          const intMat = get2fInteriorMat(getLotInteriorMat(lot, false));
          const bY = uw.baseY != null ? uw.baseY : (curbH + 92);
          const h = uw.height || 92;
          if (uw.isShaftWall) {
            queueWorldBox(uw.x, bY, uw.y, uw.w, h, uw.h, uw.floor === 5 ? extMat : msShaftWallMat, 64, 120);
          } else if (uw.kind === "interior") {
            queueWorldBox(uw.x, bY, uw.y, uw.w, h, uw.h, intMat, 64, 120);
          } else {
            const ur = lot && lot.upperFloorRect;
            const faceMats = makeUpperFaceMats(extMat, intMat, ur, uw.x, uw.y, uw.w, uw.h);
            queueWorldBox(uw.x, bY, uw.y, uw.w, h, uw.h, faceMats, 64, 120);
          }
        }

        // 2b. Framed 2F exterior windows inside real clearance-checked wall openings
        const upperWins = bp.upperWindows || [];
        if (upperWins.length > 0) {
          upperWindowGlassIm = new THREE.InstancedMesh(unitBoxGeo, msUpperWinGlassMat, upperWins.length);
          upperWindowGlassIm.frustumCulled = false;
          upperWindowGlassIm.renderOrder = 2;
          const _uwDummy = new THREE.Object3D();
          for (let uwi = 0; uwi < upperWins.length; uwi++) {
            const win = upperWins[uwi];
            const bY = (win.baseY != null ? win.baseY : (curbH + 92)) + (win.sillH || 24);
            const wh = win.winH || 44;
            const horiz = win.side === "N" || win.side === "S";
            const proj = 1.8;
            if (horiz) {
              const offZ = win.side === "S" ? (win.y + win.h - 0.4) : (win.y - proj + 0.4);
              qBox(msUpperWinFrameMat, win.x, bY, win.y, 2.6, wh, win.h);
              qBox(msUpperWinFrameMat, win.x + win.w - 2.6, bY, win.y, 2.6, wh, win.h);
              qBox(msUpperWinFrameMat, win.x, bY, win.y, win.w, 2.4, win.h);
              qBox(msUpperWinFrameMat, win.x, bY + wh - 2.4, win.y, win.w, 2.4, win.h);
              qBox(msUpperWinFrameMat, win.x + win.w * 0.5 - 0.8, bY + 2.4, win.y + win.h * 0.5 - 1.2, 1.6, wh - 4.8, 2.4);
              qBox(msUpperWinFrameMat, win.x + 2.6, bY + wh * 0.55, win.y + win.h * 0.5 - 1.0, win.w - 5.2, 1.5, 2.0);
              qBox(msUpperWinSillMat, win.x - 1.6, bY - 2.0, offZ, win.w + 3.2, 2.4, proj);
              qBox(msUpperWinSillMat, win.x - 1.6, bY + wh - 0.4, offZ, win.w + 3.2, 2.4, proj);
              if (win.broken) {
                _uwDummy.scale.set(0, 0, 0);
              } else {
                _uwDummy.position.set(win.x + 2.6 + (win.w - 5.2) * 0.5, bY + 2.4 + (wh - 4.8) * 0.5, win.y + win.h * 0.5);
                _uwDummy.scale.set(win.w - 5.2, wh - 4.8, 1.6);
              }
            } else {
              const offX = win.side === "E" ? (win.x + win.w - 0.4) : (win.x - proj + 0.4);
              qBox(msUpperWinFrameMat, win.x, bY, win.y, win.w, wh, 2.6);
              qBox(msUpperWinFrameMat, win.x, bY, win.y + win.h - 2.6, win.w, wh, 2.6);
              qBox(msUpperWinFrameMat, win.x, bY, win.y, win.w, 2.4, win.h);
              qBox(msUpperWinFrameMat, win.x, bY + wh - 2.4, win.y, win.w, 2.4, win.h);
              qBox(msUpperWinFrameMat, win.x + win.w * 0.5 - 1.2, bY + 2.4, win.y + win.h * 0.5 - 0.8, 2.4, wh - 4.8, 1.6);
              qBox(msUpperWinFrameMat, win.x + win.w * 0.5 - 1.0, bY + wh * 0.55, win.y + 2.6, 2.0, 1.5, win.h - 5.2);
              qBox(msUpperWinSillMat, offX, bY - 2.0, win.y - 1.6, proj, 2.4, win.h + 3.2);
              qBox(msUpperWinSillMat, offX, bY + wh - 0.4, win.y - 1.6, proj, 2.4, win.h + 3.2);
              if (win.broken) {
                _uwDummy.scale.set(0, 0, 0);
              } else {
                _uwDummy.position.set(win.x + win.w * 0.5, bY + 2.4 + (wh - 4.8) * 0.5, win.y + 2.6 + (win.h - 5.2) * 0.5);
                _uwDummy.scale.set(1.6, wh - 4.8, win.h - 5.2);
              }
            }
            _uwDummy.rotation.set(0, 0, 0);
            _uwDummy.updateMatrix();
            upperWindowGlassIm.setMatrixAt(uwi, _uwDummy.matrix);
            upperWindowGlassEntries.push({ win, idx: uwi, hidden: Boolean(win.broken) });
          }
          upperWindowGlassIm.instanceMatrix.needsUpdate = true;
          worldGroup.add(upperWindowGlassIm);
          trackDisposable(upperWindowGlassIm);
        }

        // 3. Open metal fire escapes (edge-to-edge landings/flight, continuous sloped handrails) & interior stairs
        const STEPS = 10;
        const drawSlimRail = (rx, ry, rw, rd, baseY, railH, mat, withBalusters = false) => {
          const pSz = 2.0;
          // Top rail & lower rail
          qBox(mat, rx, baseY + railH - 1.8, ry, rw, 1.8, rd);
          qBox(mat, rx, baseY + 4.0, ry, rw, 1.4, rd);
          const horiz = rw >= rd;
          const span = horiz ? rw : rd;
          const step = withBalusters ? 6.5 : Math.max(12, span * 0.5);
          const count = Math.max(2, Math.round(span / step));
          for (let bi = 0; bi <= count; bi++) {
            const frac = bi / count;
            if (horiz) {
              const bx = rx + frac * (rw - pSz);
              const bw = (bi === 0 || bi === count) ? pSz : (withBalusters ? 1.0 : pSz);
              qBox(mat, bx, baseY, ry + (rd - bw) * 0.5, bw, railH, bw);
            } else {
              const bz = ry + frac * (rd - pSz);
              const bd = (bi === 0 || bi === count) ? pSz : (withBalusters ? 1.0 : pSz);
              qBox(mat, rx + (rw - bd) * 0.5, baseY, bz, bd, railH, bd);
            }
          }
        };

        for (const sw of bp.stairwells || []) {
          const bY = sw.baseY != null ? sw.baseY : curbH;
          const tY = sw.topY != null ? sw.topY : (curbH + 92);
          const rise = tY - bY;
          const dir = String(sw.dir || "s").toLowerCase();
          const isHoriz = dir === "e" || dir === "w";
          const isFe = sw.kind === "fire_escape";

          if (isFe && sw.flight && sw.highLanding && sw.lowLanding) {
            const lot = lotMapMs.get(sw.lotId);
            const useRust = Boolean(lot && lot.isBrickExterior && sw.metalVariant === "rust_red");
            const ironMat = useRust ? msFeRustIronMat : msFeIronMat;
            const deckMat = useRust ? msFeRustDeckMat : msFeDeckMat;
            const braceMat = useRust ? msFeRustBraceMat : msFeBraceMat;
            const hl = sw.highLanding;
            const ll = sw.lowLanding;
            const fl = sw.flight;
            const colSz = 2.4;
            const railH = 26;

            // High balcony deck (top surface dead-flush at tY)
            qBox(deckMat, hl.x, tY - 2.6, hl.y, hl.w, 2.6, hl.h);
            qBox(ironMat, hl.x - 0.3, tY - 3.0, hl.y - 0.3, hl.w + 0.6, 1.2, hl.h + 0.6);
            // Low arrival pad ONLY on ground tier (upper Hero Tower tiers share previous tier's highLanding!)
            if (!sw.isHeroTowerFe || (sw.feTier || 0) === 0) {
              qBox(deckMat, ll.x, bY, ll.y, ll.w, 1.6, ll.h);
            }

            if (!isHoriz) {
              const wallOnEast = sw.side === "W";
              const outerX = wallOnEast ? hl.x : (hl.x + hl.w - colSz);
              const wallEdgeX = wallOnEast ? (hl.x + hl.w) : hl.x;
              const outerMidX = wallOnEast ? (hl.x + colSz * 0.5) : (hl.x + hl.w - colSz * 0.5);
              if (sw.isHeroTowerFe) {
                // Continuous full-height vertical corner stanchions emitted once on tier 0 (ground -> 6F + railH)
                if ((sw.feTier || 0) === 0) {
                  const totalFeH = rise * (sw.feTotalTiers || 5) + railH;
                  for (const sz of [sw.y, fl.y - colSz * 0.5, fl.y + fl.h - colSz * 0.5, sw.y + sw.h - colSz]) {
                    qBox(ironMat, outerX, bY, sz, colSz, totalFeH, colSz);
                  }
                }
                // Per-tier X cross-bracing beneath highLanding outer face + diagonal wall brackets
                addSlopedBeam(braceMat, outerMidX, bY + 8, hl.y + colSz * 0.5, outerMidX, tY - 6, hl.y + hl.h - colSz * 0.5, 1.2, 1.2);
                addSlopedBeam(braceMat, outerMidX, tY - 6, hl.y + colSz * 0.5, outerMidX, bY + 8, hl.y + hl.h - colSz * 0.5, 1.2, 1.2);
                addSlopedBeam(braceMat, wallEdgeX, tY - 26, hl.y + 3, outerMidX, tY - 2.6, hl.y + 3, 1.8, 1.8);
                addSlopedBeam(braceMat, wallEdgeX, tY - 26, hl.y + hl.h - 3, outerMidX, tY - 2.6, hl.y + hl.h - 3, 1.8, 1.8);
              } else {
                const colH = rise + railH;
                qBox(ironMat, outerX, bY, hl.y, colSz, colH, colSz);
                qBox(ironMat, outerX, bY, hl.y + hl.h - colSz, colSz, colH, colSz);
                addSlopedBeam(braceMat, outerMidX, bY + 8, hl.y + colSz * 0.5, outerMidX, tY - 6, hl.y + hl.h - colSz * 0.5, 1.1, 1.1);
                addSlopedBeam(braceMat, outerMidX, tY - 6, hl.y + colSz * 0.5, outerMidX, bY + 8, hl.y + hl.h - colSz * 0.5, 1.1, 1.1);
                addSlopedBeam(braceMat, wallEdgeX, tY - 26, hl.y + 3, outerMidX, tY - 2.6, hl.y + 3, 1.8, 1.8);
                addSlopedBeam(braceMat, wallEdgeX, tY - 26, hl.y + hl.h - 3, outerMidX, tY - 2.6, hl.y + hl.h - 3, 1.8, 1.8);
              }
              // Open railings on outer edge + FAR-end edge ONLY (respects dir === "n" vs "s" so flight mouth is 100% open!)
              const outerRailX = wallOnEast ? hl.x : (hl.x + hl.w - 1.8);
              drawSlimRail(outerRailX, hl.y, 1.8, hl.h, tY, railH, ironMat, true);
              const farEndZ = dir === "n" ? hl.y : (hl.y + hl.h - 1.8);
              drawSlimRail(hl.x, farEndZ, hl.w, 1.8, tY, railH, ironMat, true);
              const wallPostX = wallOnEast ? (hl.x + hl.w - 2.0) : hl.x;
              qBox(ironMat, wallPostX, tY, hl.y, 2.0, railH, 2.0);
              qBox(ironMat, wallPostX, tY, hl.y + hl.h - 2.0, 2.0, railH, 2.0);

              // Direction-aware stringers, open treads, and continuous sloped handrails strictly along fe.flight
              const flZLow = dir === "s" ? fl.y : (fl.y + fl.h);
              const flZHigh = dir === "s" ? (fl.y + fl.h) : fl.y;
              const leftX = fl.x + 1.0;
              const rightX = fl.x + fl.w - 1.0;
              if (!sw.isHeroTowerFe || (sw.feTier || 0) === 0) {
                qBox(ironMat, fl.x, bY, flZLow - (dir === "s" ? 0 : 2.0), 2.0, railH, 2.0);
                qBox(ironMat, fl.x + fl.w - 2.0, bY, flZLow - (dir === "s" ? 0 : 2.0), 2.0, railH, 2.0);
              }
              addSlopedBeam(ironMat, leftX, bY + 1.5, flZLow, leftX, tY - 1.5, flZHigh, 2.0, 4.8);
              addSlopedBeam(ironMat, rightX, bY + 1.5, flZLow, rightX, tY - 1.5, flZHigh, 2.0, 4.8);
              const segD = fl.h / STEPS;
              for (let i = 0; i < STEPS; i++) {
                const z0 = dir === "s" ? (fl.y + i * segD) : (fl.y + fl.h - (i + 1) * segD);
                const yTop = bY + rise * ((i + 1) / (STEPS + 1));
                qBox(deckMat, fl.x + 2.0, yTop - 1.6, z0 + 0.4, fl.w - 4.0, 1.6, segD - 0.8);
                if (i % 2 === 1) {
                  qBox(ironMat, fl.x + 0.1, yTop - 1.5, z0 + segD * 0.5 - 0.6, 1.4, 27, 1.2);
                  qBox(ironMat, fl.x + fl.w - 1.5, yTop - 1.5, z0 + segD * 0.5 - 0.6, 1.4, 27, 1.2);
                }
              }
              addSlopedBeam(ironMat, leftX, bY + 25.5, flZLow, leftX, tY + 25.5, flZHigh, 1.8, 1.8);
              addSlopedBeam(ironMat, rightX, bY + 25.5, flZLow, rightX, tY + 25.5, flZHigh, 1.8, 1.8);
              addSlopedBeam(ironMat, leftX, bY + 13.5, flZLow, leftX, tY + 13.5, flZHigh, 1.3, 1.3);
              addSlopedBeam(ironMat, rightX, bY + 13.5, flZLow, rightX, tY + 13.5, flZHigh, 1.3, 1.3);
            } else {
              const colH = rise + railH;
              const wallOnSouth = sw.side === "N";
              const outerZ = wallOnSouth ? hl.y : (hl.y + hl.h - colSz);
              const wallEdgeZ = wallOnSouth ? (hl.y + hl.h) : hl.y;
              const outerMidZ = wallOnSouth ? (hl.y + colSz * 0.5) : (hl.y + hl.h - colSz * 0.5);
              qBox(ironMat, hl.x, bY, outerZ, colSz, colH, colSz);
              qBox(ironMat, hl.x + hl.w - colSz, bY, outerZ, colSz, colH, colSz);
              addSlopedBeam(braceMat, hl.x + colSz * 0.5, bY + 8, outerMidZ, hl.x + hl.w - colSz * 0.5, tY - 6, outerMidZ, 1.1, 1.1);
              addSlopedBeam(braceMat, hl.x + colSz * 0.5, tY - 6, outerMidZ, hl.x + hl.w - colSz * 0.5, bY + 8, outerMidZ, 1.1, 1.1);
              addSlopedBeam(braceMat, hl.x + 3, tY - 26, wallEdgeZ, hl.x + 3, tY - 2.6, outerMidZ, 1.8, 1.8);
              addSlopedBeam(braceMat, hl.x + hl.w - 3, tY - 26, wallEdgeZ, hl.x + hl.w - 3, tY - 2.6, outerMidZ, 1.8, 1.8);
              const outerRailZ = wallOnSouth ? hl.y : (hl.y + hl.h - 1.8);
              drawSlimRail(hl.x, outerRailZ, hl.w, 1.8, tY, railH, ironMat, true);
              const farEndX = dir === "w" ? hl.x : (hl.x + hl.w - 1.8);
              drawSlimRail(farEndX, hl.y, 1.8, hl.h, tY, railH, ironMat, true);
              const wallPostZ = wallOnSouth ? (hl.y + hl.h - 2.0) : hl.y;
              qBox(ironMat, hl.x, tY, wallPostZ, 2.0, railH, 2.0);
              qBox(ironMat, hl.x + hl.w - 2.0, tY, wallPostZ, 2.0, railH, 2.0);

              const flXLow = dir === "e" ? fl.x : (fl.x + fl.w);
              const flXHigh = dir === "e" ? (fl.x + fl.w) : fl.x;
              qBox(ironMat, flXLow - (dir === "e" ? 0 : 2.0), bY, fl.y, 2.0, railH, 2.0);
              qBox(ironMat, flXLow - (dir === "e" ? 0 : 2.0), bY, fl.y + fl.h - 2.0, 2.0, railH, 2.0);

              const topZ = fl.y + 1.0;
              const botZ = fl.y + fl.h - 1.0;
              addSlopedBeam(ironMat, flXLow, bY + 1.5, topZ, flXHigh, tY - 1.5, topZ, 2.0, 4.8);
              addSlopedBeam(ironMat, flXLow, bY + 1.5, botZ, flXHigh, tY - 1.5, botZ, 2.0, 4.8);
              const segW = fl.w / STEPS;
              for (let i = 0; i < STEPS; i++) {
                const x0 = dir === "e" ? (fl.x + i * segW) : (fl.x + fl.w - (i + 1) * segW);
                const yTop = bY + rise * ((i + 1) / (STEPS + 1));
                qBox(deckMat, x0 + 0.4, yTop - 1.6, fl.y + 2.0, segW - 0.8, 1.6, fl.h - 4.0);
                if (i % 2 === 1) {
                  qBox(ironMat, x0 + segW * 0.5 - 0.6, yTop - 1.5, fl.y + 0.1, 1.2, 27, 1.4);
                  qBox(ironMat, x0 + segW * 0.5 - 0.6, yTop - 1.5, fl.y + fl.h - 1.5, 1.2, 27, 1.4);
                }
              }
              addSlopedBeam(ironMat, flXLow, bY + 25.5, topZ, flXHigh, tY + 25.5, topZ, 1.8, 1.8);
              addSlopedBeam(ironMat, flXLow, bY + 25.5, botZ, flXHigh, tY + 25.5, botZ, 1.8, 1.8);
              addSlopedBeam(ironMat, flXLow, bY + 13.5, topZ, flXHigh, tY + 13.5, topZ, 1.3, 1.3);
              addSlopedBeam(ironMat, flXLow, bY + 13.5, botZ, flXHigh, tY + 13.5, botZ, 1.3, 1.3);
            }
          } else {
            // Interior stairwell: Hero Tower uses sw.flight (clean concrete/steel treads + recessed landing light); 2F shops use full sw
            const stBox = (sw.isHeroTowerCore && sw.flight) ? sw.flight : sw;
            const treadMat = sw.isHeroTowerCore ? msStairHighMat : msStairLowMat;
            const stepH = rise / STEPS;
            for (let i = 0; i < STEPS; i++) {
              const frac = i / STEPS;
              const isTopStep = i === STEPS - 1;
              const yTop = isTopStep ? (tY - 0.35) : (bY + (i + 1) * stepH);
              const capT = Math.min(2.6, stepH);
              if (!isHoriz) {
                const segD = stBox.h / STEPS;
                const z0 = dir === "s" ? (stBox.y + frac * stBox.h) : (stBox.y + stBox.h - (frac + 1 / STEPS) * stBox.h);
                const dSkirt = isTopStep ? segD : (segD + 0.2);
                const dTread = isTopStep ? segD : (segD + 0.2);
                if (yTop - capT > bY + 0.2) {
                  qBox(msStairSkirtMat, stBox.x + 2.0, bY, z0, stBox.w - 4.0, (yTop - capT) - bY, dSkirt);
                }
                qBox(treadMat, stBox.x + 2.0, yTop - capT, z0, stBox.w - 4.0, capT, dTread);
              } else {
                const segW = stBox.w / STEPS;
                const x0 = dir === "e" ? (stBox.x + frac * stBox.w) : (stBox.x + stBox.w - (frac + 1 / STEPS) * stBox.w);
                const wSkirt = isTopStep ? segW : (segW + 0.2);
                const wTread = isTopStep ? segW : (segW + 0.2);
                if (yTop - capT > bY + 0.2) {
                  qBox(msStairSkirtMat, x0, bY, stBox.y + 2.0, wSkirt, (yTop - capT) - bY, stBox.h - 4.0);
                }
                qBox(treadMat, x0, yTop - capT, stBox.y + 2.0, wTread, capT, stBox.h - 4.0);
              }
            }
            // Continuous sloped handrails (+23 top, +12 mid) + stanchions at start, 1/3, 2/3, end
            if (!isHoriz) {
              const zLow = dir === "s" ? stBox.y : (stBox.y + stBox.h);
              const zHigh = dir === "s" ? (stBox.y + stBox.h) : stBox.y;
              const lx = stBox.x + 1.0;
              const rx = stBox.x + stBox.w - 1.0;
              addSlopedBeam(msRailMat, lx, bY + 23, zLow, lx, tY + 23, zHigh, 2.0, 2.0);
              addSlopedBeam(msRailMat, rx, bY + 23, zLow, rx, tY + 23, zHigh, 2.0, 2.0);
              addSlopedBeam(msRailMat, lx, bY + 12, zLow, lx, tY + 12, zHigh, 1.3, 1.3);
              addSlopedBeam(msRailMat, rx, bY + 12, zLow, rx, tY + 12, zHigh, 1.3, 1.3);
              for (const f of [0.02, 0.34, 0.67, 0.98]) {
                const pz = zLow + (zHigh - zLow) * f;
                const py = bY + rise * f;
                qBox(msRailMat, stBox.x + 0.2, py - 1, pz - 0.8, 1.6, 24, 1.6);
                qBox(msRailMat, stBox.x + stBox.w - 1.8, py - 1, pz - 0.8, 1.6, 24, 1.6);
              }
            } else {
              const xLow = dir === "e" ? stBox.x : (stBox.x + stBox.w);
              const xHigh = dir === "e" ? (stBox.x + stBox.w) : stBox.x;
              const tz = stBox.y + 1.0;
              const bz = stBox.y + stBox.h - 1.0;
              addSlopedBeam(msRailMat, xLow, bY + 23, tz, xHigh, tY + 23, tz, 2.0, 2.0);
              addSlopedBeam(msRailMat, xLow, bY + 23, bz, xHigh, tY + 23, bz, 2.0, 2.0);
              addSlopedBeam(msRailMat, xLow, bY + 12, tz, xHigh, tY + 12, tz, 1.3, 1.3);
              addSlopedBeam(msRailMat, xLow, bY + 12, bz, xHigh, tY + 12, bz, 1.3, 1.3);
              for (const f of [0.02, 0.34, 0.67, 0.98]) {
                const px = xLow + (xHigh - xLow) * f;
                const py = bY + rise * f;
                qBox(msRailMat, px - 0.8, py - 1, stBox.y + 0.2, 1.6, 24, 1.6);
                qBox(msRailMat, px - 0.8, py - 1, stBox.y + stBox.h - 1.8, 1.6, 24, 1.6);
              }
            }
            // Recessed shaft landing light fixture inside Hero Tower enclosed stairwell core
            if (sw.isHeroTowerCore && sw.highLanding) {
              const hl = sw.highLanding;
              const lcx = hl.x + hl.w * 0.5;
              const lcz = hl.y + hl.h * 0.5;
              qBox(lightStripMat, lcx - 18, tY + 86, lcz - 4, 36, 1.4, 8);
            }

            // Slim guardrails along the 3 non-exit sides of the 2F floor cutout (leaves highLanding exit mouth open!)
            const ucList = sw.upperColliders || [];
            for (const uc of ucList) {
              drawSlimRail(uc.x, uc.y, uc.w, uc.h, tY, 24, msRailMat, false);
            }
          }
        }

        // 4. Full-height, host-cladded 2–4 story skyline fillers with pilasters, cornices, dusk/night lit windows & rooftop details
        const emitFillerWin = (side, x, y0, z, ww, wh, seedVal) => {
          const isLit = ((seedVal >>> 0) % 100) < 30;
          const paneMat = isLit ? msUpperLitWinMat : msUpperDarkWinMat;
          if (side === "N" || side === "S") {
            const zFrame = side === "S" ? z + 0.15 : z - 1.15;
            const zPane = side === "S" ? z + 0.95 : z - 1.65;
            const zMul = side === "S" ? z + 1.45 : z - 1.95;
            // Outer dark frame backing
            qBox(msUpperWinFrameMat, x, y0, zFrame, ww, wh, 1.0);
            // Pane sits strictly proud of frame face so lit/dark glass is never occluded!
            qBox(paneMat, x + 2.0, y0 + 2.0, zPane, ww - 4.0, wh - 4.0, 0.7);
            // Cross mullions proud of pane
            qBox(msUpperWinFrameMat, x + ww * 0.5 - 0.6, y0 + 2.0, zMul, 1.2, wh - 4.0, 0.5);
            qBox(msUpperWinFrameMat, x + 2.0, y0 + wh * 0.55, zMul, ww - 4.0, 1.2, 0.5);
            // Projecting sill & lintel
            qBox(msUpperWinSillMat, x - 1.6, y0 - 1.8, side === "S" ? z : z - 2.3, ww + 3.2, 2.2, 2.3);
            qBox(msUpperWinSillMat, x - 1.6, y0 + wh - 0.4, side === "S" ? z : z - 2.1, ww + 3.2, 2.2, 2.1);
          } else {
            const xFrame = side === "E" ? x + 0.15 : x - 1.15;
            const xPane = side === "E" ? x + 0.95 : x - 1.65;
            const xMul = side === "E" ? x + 1.45 : x - 1.95;
            qBox(msUpperWinFrameMat, xFrame, y0, z, 1.0, wh, ww);
            qBox(paneMat, xPane, y0 + 2.0, z + 2.0, 0.7, wh - 4.0, ww - 4.0);
            qBox(msUpperWinFrameMat, xMul, y0 + 2.0, z + ww * 0.5 - 0.6, 0.5, wh - 4.0, 1.2);
            qBox(msUpperWinFrameMat, xMul, y0 + wh * 0.55, z + 2.0, 0.5, 1.2, ww - 4.0);
            qBox(msUpperWinSillMat, side === "E" ? x : x - 2.3, y0 - 1.8, z - 1.6, 2.3, 2.2, ww + 3.2);
            qBox(msUpperWinSillMat, side === "E" ? x : x - 2.1, y0 + wh - 0.4, z - 1.6, 2.1, 2.2, ww + 3.2);
          }
        };

        for (const sf of bp.skylineFillers || []) {
          const lot = lotMapMs.get(sf.lotId);
          const hostMat = getLotExteriorMat(lot);
          const sfH = sf.height;
          // Host-cladded exterior volume (world-space UVs matching ground floor)
          queueWorldBox(sf.x, sf.baseY, sf.y, sf.w, sfH, sf.h, hostMat, 64, 120);
          // Proud base belt-course (+2.2u proud, 5.0u tall, Y = baseY-1.5..baseY+3.5) cleanly clears underlying roof accent strip
          qBox(msTrimMat, sf.x - 2.2, sf.baseY - 1.5, sf.y - 2.2, sf.w + 4.4, 5.0, sf.h + 4.4);
          qBox(msTrimMat, sf.x - 2.2, sf.baseY + sfH - 4.5, sf.y - 2.2, sf.w + 4.4, 4.8, sf.h + 4.4);
          // Corner pilasters (proud 2.0u, width 6.0u)
          const pW = 6.0;
          qBox(msTrimMat, sf.x - 1.2, sf.baseY, sf.y - 1.2, pW, sfH, pW);
          qBox(msTrimMat, sf.x + sf.w - pW + 1.2, sf.baseY, sf.y - 1.2, pW, sfH, pW);
          qBox(msTrimMat, sf.x - 1.2, sf.baseY, sf.y + sf.h - pW + 1.2, pW, sfH, pW);
          qBox(msTrimMat, sf.x + sf.w - pW + 1.2, sf.baseY, sf.y + sf.h - pW + 1.2, pW, sfH, pW);
          if (sf.w >= 260) {
            qBox(msTrimMat, sf.x + sf.w * 0.5 - 3.0, sf.baseY, sf.y - 1.4, 6.0, sfH, 2.0);
            qBox(msTrimMat, sf.x + sf.w * 0.5 - 3.0, sf.baseY, sf.y + sf.h - 0.6, 6.0, sfH, 2.0);
          }
          if (sf.h >= 260) {
            qBox(msTrimMat, sf.x - 1.4, sf.baseY, sf.y + sf.h * 0.5 - 3.0, 2.0, sfH, 6.0);
            qBox(msTrimMat, sf.x + sf.w - 0.6, sf.baseY, sf.y + sf.h * 0.5 - 3.0, 2.0, sfH, 6.0);
          }

          // Evenly spaced non-transparent upper-story windows (winW=28, winH=44, ~60u OC)
          const winW = 28;
          const winH = Math.min(44, Math.max(24, sfH - 36));
          const winY = sf.baseY + Math.round((sfH - winH) * 0.48);
          const baseHash = Math.abs(Math.round(sf.x * 7 + sf.y * 13 + sf.baseY * 3));
          const placeFaceWindows = (side, startC, span) => {
            const inner = span - 24;
            if (inner < winW) return;
            const nWin = Math.max(1, Math.floor((inner + 24) / 60));
            const step = inner / nWin;
            for (let wi = 0; wi < nWin; wi++) {
              const center = startC + 12 + (wi + 0.5) * step;
              const sVal = baseHash + wi * 37 + (side.charCodeAt(0) * 19);
              if (side === "N") emitFillerWin("N", center - winW * 0.5, winY, sf.y, winW, winH, sVal);
              else if (side === "S") emitFillerWin("S", center - winW * 0.5, winY, sf.y + sf.h, winW, winH, sVal);
              else if (side === "W") emitFillerWin("W", sf.x, winY, center - winW * 0.5, winW, winH, sVal);
              else emitFillerWin("E", sf.x + sf.w, winY, center - winW * 0.5, winW, winH, sVal);
            }
          };
          placeFaceWindows("N", sf.x, sf.w);
          placeFaceWindows("S", sf.x, sf.w);
          placeFaceWindows("W", sf.y, sf.h);
          placeFaceWindows("E", sf.y, sf.h);

          // Rooftop parapet coping & small HVAC units on top story
          if (sf.isTopStory) {
            const rY = sf.baseY + sfH;
            const pH = 9.0;
            const pT = 4.5;
            qBox(msTrimMat, sf.x, rY, sf.y, sf.w, pH, pT);
            qBox(msTrimMat, sf.x, rY, sf.y + sf.h - pT, sf.w, pH, pT);
            qBox(msTrimMat, sf.x, rY, sf.y + pT, pT, pH, sf.h - pT * 2);
            qBox(msTrimMat, sf.x + sf.w - pT, rY, sf.y + pT, pT, pH, sf.h - pT * 2);
            qBox(msHvacDarkMat, sf.x + pT, rY, sf.y + pT, sf.w - pT * 2, 1.5, sf.h - pT * 2);
            const hvacCount = (sf.w * sf.h >= 40000) ? 3 : (sf.w * sf.h >= 20000) ? 2 : 1;
            const rSeed = sf.roofSeed || 0.3;
            for (let hi = 0; hi < hvacCount; hi++) {
              const fracX = 0.25 + ((rSeed * (hi + 1) * 1.7) % 0.5);
              const fracZ = 0.28 + ((rSeed * (hi + 2) * 2.3) % 0.44);
              const hw = 18 + (hi % 2) * 8;
              const hd = 16 + ((hi + 1) % 2) * 6;
              const hh = 11 + (hi % 2) * 4;
              const hx = Math.max(sf.x + 10, Math.min(sf.x + sf.w - hw - 10, sf.x + sf.w * fracX - hw * 0.5));
              const hz = Math.max(sf.y + 10, Math.min(sf.y + sf.h - hd - 10, sf.y + sf.h * fracZ - hd * 0.5));
              qBox(msHvacMat, hx, rY + 1.5, hz, hw, hh, hd);
              qBox(msHvacDarkMat, hx + 2, rY + 1.5 + hh, hz + 2, hw - 4, 1.2, hd - 4);
            }
          }
        }
      }

      flushWorldBatches();
      flushStaticBatches();
      const _decalDrawCalls = flushDecalBatches();
      const _shadowDrawCalls = flushContactShadows();

      curbStaticCullList = [];
      if (curbLevelGroup) {
        for (let i = 0; i < curbLevelGroup.children.length; i++) {
          const ch = curbLevelGroup.children[i];
          if (ch && (!ch.userData || !ch.userData.dynamicVis)) {
            curbStaticCullList.push(ch);
          }
        }
      }

      // Pre-warm decal atlas texture & compile shaders on world build to prevent corner-turn stutter
      if (!opts.skipCompile) {
        try {
          if (webgl.initTexture) webgl.initTexture(decalAtlasTex);
          webgl.compile(scene, camera);
        } catch (_) {}
      }

      window.TF.LAST_DECAL_STATS = {
        drawCalls: _decalDrawCalls,
        shadowDrawCalls: _shadowDrawCalls,
        contactShadows: _contactShadowCount,
        skylineTowers: _skylineCount,
        atlasSprites: Object.keys(DECAL_ATLAS_RECTS).length,
        totalVariants: EXT_DECAL_POOL.length + EXT_DECAL_LARGE_POOL.length + EXT_DECAL_MEGA_POOL.length,
        graffitiPosterVariants: GRAFFITI_POSTER_VARIANT_COUNT,
        buildingDecals: _buildingDecalCount,
        perimeterDecals: _perimeterDecalCount,
        largeDecals: _largeDecalCount,
        megaDecals: _megaDecalCount,
        interiorDecals: _interiorDecalCount,
        roadDecals: _roadDecalCount,
        totalDecals: _buildingDecalCount + _perimeterDecalCount + _interiorDecalCount + _roadDecalCount
      };
    }

    function buildStaticProps(bp) {
      const fountainDropSpecs = [];
      const dualSigSpecs = [];
      const trunkMat = getSimpleMat("trunk_tex", 0x543e33, { map: barkTex });
      const leafMat = getSimpleMat("leaf_tex", 0x21422a, { map: foliageTex });
      const autumnLeafMat = getSimpleMat("autumnLeaf_tex", 0x7a3d14, { map: foliageTex });
      const willowLeafMat = getSimpleMat("willowLeaf_tex", 0x294d36, { map: foliageTex });
      const woodMat = getSimpleMat("wood_plank_mat", 0x8b6a4f, { map: woodPlankTex });
      const benchMetalMat = getSimpleMat("benchIron", 0x1b222e);
      const metalMat = getSimpleMat("metal", 0x475569, { roughness: 0.45, metalness: 0.55 });
      const stoneMat = getSimpleMat("stone_tex_mat", 0x8e98a6, { map: stoneTex });
      const warmGlowMat = getBasicMat("warmBulb", 0xffe4a8);
      const cyanGlowMat = getBasicMat("cyanScreen", 0x38bdf8);
      const goldMat = getSimpleMat("goldAccent", 0xf5b942, { roughness: 0.35, metalness: 0.65 });
      const whiteMat = getSimpleMat("whiteProp", 0xe2e8f0, { roughness: 0.65 });
      const purpleMat = getSimpleMat("purpleProp", 0x7e22ce, { roughness: 0.72 });
      const darkWoodMat = getSimpleMat("darkWoodTex", 0x5c4635, { map: woodPlankTex });
      const cabinetMat = getSimpleMat("cabinetMetal", 0x334155, { roughness: 0.55, metalness: 0.45 });
      const cabinetDrawerMat = getSimpleMat("cabinetDrawer", 0x415167, { roughness: 0.5, metalness: 0.42 });
      const cabinetSeamMat = getSimpleMat("cabinetSeam", 0x111827, { roughness: 0.85 });
      const loungeFabricMat = getSimpleMat("loungeFabric", 0x6e3b3b, { roughness: 0.92 });
      const labelPaperMat = getSimpleMat("labelPaper", 0xe2e8f0, { roughness: 0.85 });
      const bollardBodyMat = getSimpleMat("bollardBody", 0xffffff, { map: bollardTex, roughness: 0.72, metalness: 0.35 });
      const bollardCapMat = getSimpleMat("bollardCap", 0x525e6e, { map: stoneTex, roughness: 0.65, metalness: 0.35 });
      const flowerPlanterStoneMat = getSimpleMat("flowerPlanterStone", 0x566173, { map: stoneTex });
      const flowerSoilMat = getSimpleMat("flowerSoil", 0x241b14, { map: stoneTex, roughness: 0.98 });
      const flowerShrubMat = getSimpleMat("flowerShrub", 0x24482a, { map: foliageTex });
      const velvetMat = getSimpleMat("velvetStand", 0x4c1d45);
      const marbleStandMat = getSimpleMat("marbleStand", 0x2f3644, { map: stoneTex });
      const retailMat = getSimpleMat("retailShelf", 0x2a3342);
      const techStandMat = getSimpleMat("techStand", 0x1e293b);
      const fountainWaterMat = trackDisposable(new THREE.MeshBasicMaterial({
        map: fountainWaterTex,
        transparent: true,
        opacity: 0.86,
        depthWrite: false
      }));
      const fountainStreamMat = trackDisposable(new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false
      }));
      const fountainDropMat = trackDisposable(new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.78,
        depthWrite: false
      }));
      const fountainRippleMat = trackDisposable(new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false
      }));

      // Multi-slot & single loot display units (rendered strictly where active loot exists; zero empty displays)
      const sh = WORLD_POLISH.lootSurfaceHeight;
      for (const pr of bp.props || []) {
        if (pr.kind !== "display_unit") continue;
        const localBaseY = pr.baseY != null ? (pr.baseY - activeBuildY) : 0;
        if (localBaseY === 0) pushContactShadow(pr.x + pr.w / 2, pr.y + pr.h / 2, pr.w + 10, pr.h + 10, 0.34);
        const lot = findLotAt(bp.lots || [], pr.x + pr.w / 2, pr.y + pr.h / 2, pr.lotId);
        const lType = lot ? lot.type : "corner_store";
        const isVault = pr.roomKind === "vault";
        if (lType === "bank" || lType === "jewelry" || isVault) {
          addBox(worldGroup, pr.x + 0.5, localBaseY, pr.y + 0.5, pr.w - 1, 3, pr.h - 1, marbleStandMat);
          addBox(worldGroup, pr.x + 2, localBaseY + 3, pr.y + 2, Math.max(4, pr.w - 4), sh - 5.5, Math.max(4, pr.h - 4), marbleStandMat);
          addBox(worldGroup, pr.x, localBaseY + sh - 2.5, pr.y, pr.w, 2.5, pr.h, lType === "jewelry" ? velvetMat : marbleStandMat);
          addBox(worldGroup, pr.x - 0.4, localBaseY + sh - 3.6, pr.y - 0.4, pr.w + 0.8, 1.0, pr.h + 0.8, lType === "jewelry" ? getSimpleMat("pinkTrim", 0xf472b6) : goldMat);
        } else if (lType === "electronics") {
          addBox(worldGroup, pr.x + 0.5, localBaseY, pr.y + 0.5, pr.w - 1, sh - 2, pr.h - 1, techStandMat);
          addBox(worldGroup, pr.x, localBaseY + sh - 2, pr.y, pr.w, 2, pr.h, getSimpleMat("techTrim", 0x334155));
          addBox(worldGroup, pr.x - 0.3, localBaseY + sh - 3.0, pr.y - 0.3, pr.w + 0.6, 0.9, pr.h + 0.6, cyanGlowMat);
        } else if (lType === "pawn_shop") {
          addBox(worldGroup, pr.x + 1, localBaseY, pr.y + 1, 2.5, sh - 2.5, 2.5, darkWoodMat);
          addBox(worldGroup, pr.x + pr.w - 3.5, localBaseY, pr.y + 1, 2.5, sh - 2.5, 2.5, darkWoodMat);
          addBox(worldGroup, pr.x + 1, localBaseY, pr.y + pr.h - 3.5, 2.5, sh - 2.5, 2.5, darkWoodMat);
          addBox(worldGroup, pr.x + pr.w - 3.5, localBaseY, pr.y + pr.h - 3.5, 2.5, sh - 2.5, 2.5, darkWoodMat);
          addBox(worldGroup, pr.x, localBaseY + sh - 2.5, pr.y, pr.w, 2.5, pr.h, woodMat);
        } else if (lType === "liquor_store") {
          addBox(worldGroup, pr.x + 0.5, localBaseY, pr.y + 0.5, pr.w - 1, sh - 2, pr.h - 1, darkWoodMat);
          addBox(worldGroup, pr.x, localBaseY + sh - 2, pr.y, pr.w, 2, pr.h, woodMat);
          addBox(worldGroup, pr.x - 0.3, localBaseY + sh - 3.2, pr.y - 0.3, pr.w + 0.6, 1.0, pr.h + 0.6, goldMat);
          addBox(worldGroup, pr.x + 0.6, localBaseY + 12, pr.y + 0.6, pr.w - 1.2, 1.6, pr.h - 1.2, woodMat);
        } else {
          addBox(worldGroup, pr.x + 0.5, localBaseY, pr.y + 0.5, pr.w - 1, sh - 2, pr.h - 1, retailMat);
          addBox(worldGroup, pr.x, localBaseY + sh - 2, pr.y, pr.w, 2, pr.h, metalMat);
          addBox(worldGroup, pr.x + 0.6, localBaseY + 11, pr.y + 0.6, pr.w - 1.2, 1.5, pr.h - 1.2, metalMat);
        }
        if (pr.inGlassCase && pr.glassCaseId) {
          glassCaseSpecs.push({
            id: pr.glassCaseId,
            x: pr.x,
            y: pr.y,
            w: pr.w,
            h: pr.h,
            baseY: pr.baseY != null ? pr.baseY : null,
            isElec: lType === "electronics"
          });
        }
      }

      // Overhead Hero Park open-sided gazebos (batched stepped hipped roof + fascia, zero extra draw calls)
      if (bp.parkCanopies && bp.parkCanopies.length > 0) {
        const gzEaveMat = getSimpleMat("gazeboEave", 0x3b2f26, { roughness: 0.82 });
        const gzRoofMat = getSimpleMat("gazeboRoof", 0x1e3a34, { roughness: 0.78, metalness: 0.08 });
        const gzGoldMat = getSimpleMat("gazeboFinial", 0xd4af37, { roughness: 0.35, metalness: 0.78 });
        for (const gz of bp.parkCanopies) {
          const gcx = gz.x + gz.w * 0.5;
          const gcz = gz.y + gz.h * 0.5;
          const ry = gz.roofY != null ? gz.roofY : 88;
          queueStaticInstance("box", gzEaveMat, gcx, ry + 3, gcz, gz.w, 6, gz.h);
          queueStaticInstance("box", gzRoofMat, gcx, ry + 11, gcz, gz.w * 0.82, 10, gz.h * 0.82);
          queueStaticInstance("box", gzRoofMat, gcx, ry + 21, gcz, gz.w * 0.54, 10, gz.h * 0.54);
          queueStaticInstance("box", gzRoofMat, gcx, ry + 30, gcz, gz.w * 0.24, 8, gz.h * 0.24);
          queueStaticInstance("box", gzGoldMat, gcx, ry + 37, gcz, 8, 8, 8);
        }
      }

      // Overhead gas station fuel canopies (charcoal fascia, glowing LED trim, brand shield, recessed downlights)
      for (const c of bp.fuelCanopies || []) {
        const canopyBotY = 76;
        const fasciaH = 16;
        const ccx = c.x + c.w / 2;
        const ccz = c.y + c.h / 2;
        const fasciaMat = getSimpleMat("canopyFascia", 0x1e2530, { roughness: 0.48, metalness: 0.55 });
        const soffitMat = getSimpleMat("canopySoffit", 0xe5e7eb, { roughness: 0.82, emissive: 0x94a3b8, emissiveIntensity: 0.14 });
        const stripMat = getBasicMat(`canopyStrip_${c.accentColor}`, c.accentColor);
        const bezelMat = getSimpleMat("canopyDlBezel", 0x334155, { roughness: 0.5, metalness: 0.6 });
        const ledMat = getBasicMat("canopyDlLed", 0xf8fafc);

        // Main roof fascia block + white underside soffit
        addBox(worldGroup, c.x, canopyBotY, c.y, c.w, fasciaH, c.h, fasciaMat);
        addBox(worldGroup, c.x + 2, canopyBotY - 0.5, c.y + 2, c.w - 4, 0.7, c.h - 4, soffitMat);

        // Glowing emissive LED accent strips wrapping all 4 outer fascia faces
        const sy1 = canopyBotY + 3.2;
        const sy2 = canopyBotY + fasciaH - 4.2;
        for (const sy of [sy1, sy2]) {
          addBox(worldGroup, c.x - 0.6, sy, c.y + c.h - 0.2, c.w + 1.2, 2.0, 0.9, stripMat); // S
          addBox(worldGroup, c.x - 0.6, sy, c.y - 0.7, c.w + 1.2, 2.0, 0.9, stripMat); // N
          addBox(worldGroup, c.x - 0.7, sy, c.y - 0.6, 0.9, 2.0, c.h + 1.2, stripMat); // W
          addBox(worldGroup, c.x + c.w - 0.2, sy, c.y - 0.6, 0.9, 2.0, c.h + 1.2, stripMat); // E
        }

        // Illuminated brand shield on South & North fascias (texture owned by textureCache; never trackDisposable tex)
        const shieldW = Math.min(180, c.w * 0.48);
        const shieldH = 14.5;
        const shieldTex = makeSignTexture(c.brandName || "FUEL", c.accentHex || "#ef4444", "#0f172a", shieldW / shieldH, "neon", "condensed", "marquee", "fascia");
        const shieldMat = trackDisposable(new THREE.MeshBasicMaterial({ map: shieldTex, side: THREE.FrontSide }));
        const sSouth = new THREE.Mesh(unitPlaneGeo, shieldMat);
        sSouth.position.set(ccx, canopyBotY + fasciaH * 0.5, c.y + c.h + 1.15);
        sSouth.scale.set(shieldW, shieldH, 1);
        worldGroup.add(sSouth);
        const sNorth = new THREE.Mesh(unitPlaneGeo, shieldMat);
        sNorth.position.set(ccx, canopyBotY + fasciaH * 0.5, c.y - 1.15);
        sNorth.rotation.y = Math.PI;
        sNorth.scale.set(shieldW, shieldH, 1);
        worldGroup.add(sNorth);

        // Grid of recessed emissive LED downlights on underside soffit
        const dlCols = Math.max(2, c.cols || 3);
        const dlRows = Math.max(2, c.rows || 2);
        for (let r = 0; r < dlRows; r++) {
          const zf = (r + 0.5) / dlRows;
          const lz = c.y + 18 + zf * (c.h - 36);
          for (let k = 0; k < dlCols; k++) {
            const xf = (k + 0.5) / dlCols;
            const lx2 = c.x + 24 + xf * (c.w - 48);
            addBox(worldGroup, lx2 - 4.5, canopyBotY - 0.85, lz - 4.5, 9.0, 0.5, 9.0, bezelMat);
            addBox(worldGroup, lx2 - 3.2, canopyBotY - 1.0, lz - 3.2, 6.4, 0.35, 6.4, ledMat);
          }
        }

        // 1–2 overhead dynamic point lights illuminating pumps, bollards & forecourt concrete at dusk/night
        if (c.w >= 620) {
          animatedLights.push({ key: `can_${c.lotId}_0`, x: c.x + c.w * 0.3, y: canopyBotY - 2, z: ccz, color: 0xf8fafc, intensity: 3.1, distance: 370, kind: "canopy" });
          animatedLights.push({ key: `can_${c.lotId}_1`, x: c.x + c.w * 0.7, y: canopyBotY - 2, z: ccz, color: 0xf8fafc, intensity: 3.1, distance: 370, kind: "canopy" });
        } else if (c.h >= 280) {
          animatedLights.push({ key: `can_${c.lotId}_0`, x: ccx, y: canopyBotY - 2, z: c.y + c.h * 0.3, color: 0xf8fafc, intensity: 3.1, distance: 350, kind: "canopy" });
          animatedLights.push({ key: `can_${c.lotId}_1`, x: ccx, y: canopyBotY - 2, z: c.y + c.h * 0.7, color: 0xf8fafc, intensity: 3.1, distance: 350, kind: "canopy" });
        } else {
          animatedLights.push({ key: `can_${c.lotId}_0`, x: ccx, y: canopyBotY - 2, z: ccz, color: 0xf8fafc, intensity: 3.25, distance: 370, kind: "canopy" });
        }
      }

      for (const pr of bp.props || []) {
        if (pr.kind === "desk") {
          const ds = DESK_STYLES[pr.style] || DESK_STYLES.register;
          const localBaseY = pr.baseY != null ? (pr.baseY - activeBuildY) : 0;
          const topH = pr.surfaceH != null ? pr.surfaceH : 28.5;
          const bodyH = Math.max(4, topH - 3.5);
          if (localBaseY === 0) {
            pushContactShadow(pr.x + pr.w / 2, pr.y + pr.h / 2, pr.w + 6, pr.h + 6, 0.28);
          } else {
            // Subtle batched grounded base strip under 2F desks (keeps shadowDrawCalls === 1)
            addBox(worldGroup, pr.x - 1.0, localBaseY + 0.05, pr.y - 1.0, pr.w + 2.0, 0.4, pr.h + 2.0, cabinetSeamMat);
          }
          addBox(worldGroup, pr.x, localBaseY, pr.y, pr.w, bodyH, pr.h, getSimpleMat(`dBody_${pr.style}`, ds.body));
          // For L/U wing segments, omit overhang on joinSide so corners butt flush with zero Z-fighting
          const jSide = pr.counterRole === "wing" ? pr.joinSide : null;
          const ovN = jSide === "N" ? 0 : 1;
          const ovS = jSide === "S" ? 0 : 1;
          const ovW = jSide === "W" ? 0 : 1;
          const ovE = jSide === "E" ? 0 : 1;
          const tN = jSide === "N" ? 0 : 0.5;
          const tS = jSide === "S" ? 0 : 0.5;
          const tW = jSide === "W" ? 0 : 0.5;
          const tE = jSide === "E" ? 0 : 0.5;
          addBox(worldGroup, pr.x - ovW, localBaseY + bodyH, pr.y - ovN, pr.w + ovW + ovE, 3.5, pr.h + ovN + ovS, getSimpleMat(`dTop_${pr.style}`, ds.top));
          // Proud trim strip offset 0.5u outside body so it never Z-fights
          addBox(worldGroup, pr.x - tW, localBaseY + bodyH - 3.5, pr.y - tN, pr.w + tW + tE, 2.2, pr.h + tN + tS, getSimpleMat(`dTrim_${pr.style}`, ds.trim));
          if (pr.counterVariant === "bank_teller" && pr.counterRole !== "wing") {
            const bayCount = Math.max(2, pr.tellerBays || 3);
            const horiz = pr.w >= pr.h;
            const spanLen = horiz ? pr.w : pr.h;
            const postMat = getSimpleMat("tellerPost", 0x94a3b8, { roughness: 0.35, metalness: 0.72 });
            for (let bi = 0; bi <= bayCount; bi++) {
              const frac = bi / bayCount;
              if (horiz) {
                const px = pr.x + frac * (spanLen - 2.2);
                addBox(worldGroup, px, 28.5, pr.y + pr.h - 2.6, 2.2, 16, 2.2, postMat);
              } else {
                const pz = pr.y + frac * (spanLen - 2.2);
                addBox(worldGroup, pr.x + pr.w - 2.6, 28.5, pz, 2.2, 16, 2.2, postMat);
              }
            }
            if (horiz) {
              addBox(worldGroup, pr.x, 44, pr.y + pr.h - 2.9, pr.w, 1.8, 2.8, postMat);
            } else {
              addBox(worldGroup, pr.x + pr.w - 2.9, 44, pr.y, 2.8, 1.8, pr.h, postMat);
            }
          } else if (pr.counterVariant === "U" && pr.counterRole === "main") {
            const rimMat = getSimpleMat("uShowcaseRim", 0xcbd5e1, { roughness: 0.3, metalness: 0.75 });
            addBox(worldGroup, pr.x - 0.6, 28.6, pr.y - 0.6, pr.w + 1.2, 1.1, pr.h + 1.2, rimMat);
          } else if (pr.counterVariant === "wall_service" && pr.counterRole !== "wing") {
            const kickMat = getSimpleMat("serviceKick", 0x64748b, { roughness: 0.38, metalness: 0.68 });
            addBox(worldGroup, pr.x - 0.4, 0, pr.y - 0.4, pr.w + 0.8, 3.0, pr.h + 0.8, kickMat);
          }
          if (pr.hasRegister) {
            const dcx = pr.x + pr.w / 2;
            const dcy = pr.y + pr.h / 2;
            const hasLootHere = (bp.lootSockets || []).some((s) => Math.hypot(s.x - dcx, s.y - dcy) < 24);
            if (!hasLootHere) {
              const regBaseY = 28.6;
              addBox(worldGroup, dcx - 8, regBaseY, dcy - 6.5, 16, 4.5, 13, getSimpleMat("regDrawer", 0x1e2532));
              addBox(worldGroup, dcx - 7, regBaseY + 4.5, dcy - 3.5, 14, 5, 9, getSimpleMat("regUpper", 0x2d3748));
              addBox(worldGroup, dcx - 1, regBaseY + 9.5, dcy - 3.0, 6, 3.2, 1.5, getSimpleMat("regDisp", 0x052e16));
            }
          }
        } else if (pr.kind === "tree") {
          const r = pr.r || 24;
          // Soft ground contact shadow beneath canopy (batched single draw call)
          pushContactShadow(pr.x, pr.y, r * 2.1, r * 2.1, 0.27);
          // Single clean tapered trunk sitting flush on ground (no stepped base cylinder)
          queueStaticInstance("trunk", trunkMat, pr.x, 27, pr.y, r * 0.20, 54, r * 0.20);
          // Multi-lobe irregular crown (deterministic offsets from position)
          const lMat = pr.style === "autumn" ? autumnLeafMat : pr.style === "willow" ? willowLeafMat : leafMat;
          const seedAng = ((pr.x * 13 + pr.y * 7) % 360) * (Math.PI / 180);
          const cy = 58 + r * 0.42;
          queueStaticInstance("sphere", lMat, pr.x, cy + r * 0.14, pr.y, r * 0.86, r * 0.72, r * 0.86);
          for (let k = 0; k < 3; k++) {
            const ang = seedAng + k * 2.094;
            const ox = Math.cos(ang) * r * 0.42;
            const oz = Math.sin(ang) * r * 0.42;
            const oy = cy - r * 0.08 + (k % 2) * r * 0.12;
            const sc = r * (0.58 + (k % 2) * 0.10);
            queueStaticInstance("sphere", lMat, pr.x + ox, oy, pr.y + oz, sc, sc * 0.78, sc);
          }
        } else if (pr.kind === "bench") {
          // Slatted wood park bench with wrought-iron legs, armrests & back supports
          pushContactShadow(pr.x + pr.w / 2, pr.y + pr.h / 2, pr.w + 8, pr.h + 8, 0.28);
          if (pr.orientation !== "v") {
            // Seat slats (3 wood planks)
            for (let s = 0; s < 3; s++) {
              addBox(worldGroup, pr.x, 10.5, pr.y + 1.5 + s * 3.4, pr.w, 1.8, 2.7, woodMat);
            }
            // Backrest slats (2 tilted/offset planks along north edge)
            addBox(worldGroup, pr.x, 15.2, pr.y + 0.5, pr.w, 2.8, 1.6, woodMat);
            addBox(worldGroup, pr.x, 19.2, pr.y + 0.2, pr.w, 2.8, 1.6, woodMat);
            // Dark metal legs, crossbars & armrests (3 supports along span)
            [pr.x + 2, pr.x + pr.w - 4].forEach((lx) => {
              addBox(worldGroup, lx, 0, pr.y + 1, 2.0, 10.5, 2.0, benchMetalMat);
              addBox(worldGroup, lx, 0, pr.y + pr.h - 3, 2.0, 10.5, 2.0, benchMetalMat);
              addBox(worldGroup, lx, 8.8, pr.y + 1, 2.0, 1.8, pr.h - 2, benchMetalMat);
              addBox(worldGroup, lx, 10.5, pr.y + 0.2, 2.0, 12.2, 1.8, benchMetalMat);
              addBox(worldGroup, lx, 15.2, pr.y + 1.5, 2.0, 1.4, pr.h - 3, benchMetalMat);
            });
            addBox(worldGroup, pr.x + pr.w / 2 - 0.9, 0, pr.y + 1.2, 1.8, 10.5, pr.h - 2.4, benchMetalMat);
          } else {
            for (let s = 0; s < 3; s++) {
              addBox(worldGroup, pr.x + 1.5 + s * 3.4, 10.5, pr.y, 2.7, 1.8, pr.h, woodMat);
            }
            addBox(worldGroup, pr.x + 0.5, 15.2, pr.y, 1.6, 2.8, pr.h, woodMat);
            addBox(worldGroup, pr.x + 0.2, 19.2, pr.y, 1.6, 2.8, pr.h, woodMat);
            [pr.y + 2, pr.y + pr.h - 4].forEach((lz) => {
              addBox(worldGroup, pr.x + 1, 0, lz, 2.0, 10.5, 2.0, benchMetalMat);
              addBox(worldGroup, pr.x + pr.w - 3, 0, lz, 2.0, 10.5, 2.0, benchMetalMat);
              addBox(worldGroup, pr.x + 1, 8.8, lz, pr.w - 2, 1.8, 2.0, benchMetalMat);
              addBox(worldGroup, pr.x + 0.2, 10.5, lz, 1.8, 12.2, 2.0, benchMetalMat);
              addBox(worldGroup, pr.x + 1.5, 15.2, lz, pr.w - 3, 1.4, 2.0, benchMetalMat);
            });
          }
        } else if (pr.kind === "flowerbed") {
          const rim = 2.6;
          const rimH = 7.5;
          const rimMat = pr.palette === "royal" ? flowerPlanterStoneMat : darkWoodMat;
          // 4-sided textured stone/dark wood planter rim
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, rimH, rim, rimMat);
          addBox(worldGroup, pr.x, 0, pr.y + pr.h - rim, pr.w, rimH, rim, rimMat);
          addBox(worldGroup, pr.x, 0, pr.y + rim, rim, rimH, Math.max(1, pr.h - rim * 2), rimMat);
          addBox(worldGroup, pr.x + pr.w - rim, 0, pr.y + rim, rim, rimH, Math.max(1, pr.h - rim * 2), rimMat);
          // Recessed dark soil bed
          addBox(worldGroup, pr.x + rim, 0, pr.y + rim, Math.max(2, pr.w - rim * 2), 5.0, Math.max(2, pr.h - rim * 2), flowerSoilMat);
          // Textured leafy green shrub base
          const innerW = Math.max(4, pr.w - rim * 2 - 2);
          const innerD = Math.max(4, pr.h - rim * 2 - 2);
          const fbRand = makeLcg(Math.abs(Math.round(pr.x * 13 + pr.y * 31 + 17)));
          const shrubCount = 5;
          for (let si = 0; si < shrubCount; si++) {
            const frac = (si + 0.5) / shrubCount;
            const sx = pr.x + rim + 1 + frac * innerW;
            const sz = pr.y + rim + 1 + (0.35 + fbRand() * 0.3) * innerD;
            const rx = Math.max(3.6, innerW / shrubCount * 0.95);
            const rz = Math.max(3.2, innerD * 0.58);
            queueStaticInstance("sphere", flowerShrubMat, sx, 6.8 + fbRand() * 1.3, sz, rx, 3.0 + fbRand() * 0.9, rz);
          }
          // Clustered low-poly flower tufts in muted night-friendly tones
          const palCols = pr.palette === "royal"
            ? [0x9c2e44, 0x7d4c9c, 0xbd9d44, 0xad4d6a]
            : [0xb85d78, 0xc29944, 0x8a6cb0, 0xb34c56];
          const tuftCount = 14;
          for (let ti = 0; ti < tuftCount; ti++) {
            const col = palCols[Math.floor(fbRand() * palCols.length)];
            const tMat = getSimpleMat(`fl_tuft_${col}`, col, { roughness: 0.88 });
            const tx = pr.x + rim + 2 + fbRand() * Math.max(1, innerW - 2);
            const tz = pr.y + rim + 2 + fbRand() * Math.max(1, innerD - 2);
            const tr = 1.4 + fbRand() * 0.8;
            queueStaticInstance("sphere", tMat, tx, 8.6 + fbRand() * 2.1, tz, tr, tr * (1.1 + fbRand() * 0.45), tr);
          }
        } else if (pr.kind === "statue") {
          const r = pr.r || 16;
          addBox(worldGroup, pr.x - r, 0, pr.y - r, r * 2, 18, r * 2, stoneMat);
          queueStaticInstance("cone", stoneMat, pr.x, 42, pr.y, r * 0.55, 48, r * 0.55);
        } else if (pr.kind === "fountain") {
          const r = pr.r || 24;
          // Weathered stone apron, stepped rim, tiered central column & catch basin
          queueStaticInstance("cyl", marbleStandMat, pr.x, 0.7, pr.y, r * 1.32, 1.0, r * 1.32);
          queueStaticInstance("cyl", stoneMat, pr.x, 6.8, pr.y, r, 12.8, r);
          queueStaticInstance("cyl", stoneMat, pr.x, 13.8, pr.y, r * 1.07, 2.6, r * 1.07);
          queueStaticInstance("cyl", stoneMat, pr.x, 13, pr.y, r * 0.28, 24, r * 0.28);
          queueStaticInstance("cyl", stoneMat, pr.x, 26, pr.y, r * 0.56, 4.0, r * 0.56);
          queueStaticInstance("cyl", stoneMat, pr.x, 36.5, pr.y, r * 0.14, 17, r * 0.14);
          queueStaticInstance("cyl", stoneMat, pr.x, 46, pr.y, r * 0.20, 3.0, r * 0.20);

          // Animated lower & upper water discs (raised to sit visibly inside stone coping rim)
          const waterDisc = new THREE.Mesh(unitCylGeo, fountainWaterMat);
          waterDisc.position.set(pr.x, 15.18, pr.y);
          waterDisc.scale.set(r * 0.90, 0.5, r * 0.90);
          waterDisc.renderOrder = 2;
          curbLevelGroup.add(waterDisc);
          const midWaterDisc = new THREE.Mesh(unitCylGeo, fountainWaterMat);
          midWaterDisc.position.set(pr.x, 28.05, pr.y);
          midWaterDisc.scale.set(r * 0.46, 0.4, r * 0.46);
          midWaterDisc.renderOrder = 2;
          curbLevelGroup.add(midWaterDisc);

          // 2 pulsing ripple rings
          const ripples = [];
          for (let ri = 0; ri < 2; ri++) {
            const rm = new THREE.Mesh(unitRingGeo, fountainRippleMat);
            rm.rotation.x = -Math.PI / 2;
            rm.position.set(pr.x, 15.38, pr.y);
            rm.renderOrder = 3;
            curbLevelGroup.add(rm);
            ripples.push({ mesh: rm, phase: ri * 0.5 });
          }

          // 4 translucent vertical water cascade sheets from mid basin rim into pool
          const streams = [];
          for (let si = 0; si < 4; si++) {
            const ang = (si / 4) * Math.PI * 2 + Math.PI / 4;
            const sm = new THREE.Mesh(unitPlaneGeo, fountainStreamMat);
            sm.position.set(pr.x + Math.cos(ang) * r * 0.54, 21.0, pr.y + Math.sin(ang) * r * 0.54);
            sm.rotation.y = -ang + Math.PI / 2;
            sm.scale.set(5.5, 13.5, 1);
            sm.renderOrder = 2;
            curbLevelGroup.add(sm);
            streams.push({ mesh: sm, phase: si * 1.57 });
          }

          // Recycled water droplet particle pool specs (consolidated into 1 InstancedMesh at end of buildStaticProps)
          const droplets = [];
          const pCount = WORLD_POLISH.fountainParticleCount;
          for (let pi = 0; pi < pCount; pi++) {
            const upper = pi < Math.floor(pCount / 2);
            const idx = fountainDropSpecs.length;
            fountainDropSpecs.push(idx);
            droplets.push({
              idx,
              upper,
              angle: (pi / (pCount / 2)) * Math.PI * 2 + (upper ? 0 : 0.4),
              phase: (pi * 0.37) % 1
            });
          }
          fountainAnims.push({ x: pr.x, y: pr.y, r, waterDisc, midWaterDisc, ripples, streams, droplets });
        } else if (pr.kind === "filler_furniture") {
          const fw = pr.w || 18;
          const fh = pr.h || 18;
          const fcx = pr.x + fw / 2;
          const fcz = pr.y + fh / 2;
          const localBaseY = pr.baseY != null ? (pr.baseY - activeBuildY) : 0;
          if (localBaseY === 0) pushContactShadow(fcx, fcz, fw + 8, fh + 8, 0.34);
          const yaw = pr.wallSide === "N" ? 0
            : pr.wallSide === "S" ? Math.PI
            : pr.wallSide === "W" ? Math.PI / 2
            : pr.wallSide === "E" ? -Math.PI / 2
            : (pr.orientation === "v" ? Math.PI / 2 : 0);
          const isSideWall = pr.wallSide === "W" || pr.wallSide === "E" || (!pr.wallSide && pr.orientation === "v");
          if (pr.style === "filing_cabinet") {
            const cabW = isSideWall ? fh : fw;
            const cabD = isSideWall ? fw : fh;
            const cabH = 42;
            const g = new THREE.Group();
            g.position.set(fcx, localBaseY, fcz);
            g.rotation.y = yaw;
            // Steel cabinet carcass (back -Z sits flush against wall, drawers +Z face into room)
            addBox(g, -cabW / 2, 0, -cabD / 2, cabW, cabH, cabD - 0.6, cabinetMat);
            // Dark recessed seam backing so gaps between drawers read clearly
            addBox(g, -cabW / 2 + 0.6, 1.2, cabD / 2 - 0.65, cabW - 1.2, cabH - 2.4, 0.35, cabinetSeamMat);
            // 3 distinct framed drawer fronts with handles and label-card holders
            const drawerYs = [2.0, 14.6, 27.2];
            const drawerH = 11.4;
            const drawerW = cabW - 2.2;
            for (const dy of drawerYs) {
              addBox(g, -drawerW / 2, dy, cabD / 2 - 0.3, drawerW, drawerH, 0.7, cabinetDrawerMat);
              // Metallic pull handle
              addBox(g, -2.6, dy + 4.0, cabD / 2 + 0.4, 5.2, 1.1, 1.0, metalMat);
              // Centered metallic label-card holder above handle + paper insert
              addBox(g, -2.2, dy + 6.8, cabD / 2 + 0.4, 4.4, 2.0, 0.35, metalMat);
              addBox(g, -1.6, dy + 7.25, cabD / 2 + 0.42, 3.2, 1.1, 0.42, labelPaperMat);
            }
            // Tiny lock cylinder on top-right corner
            const lockCyl = new THREE.Mesh(unitCylGeo, metalMat);
            lockCyl.rotation.x = Math.PI / 2;
            lockCyl.position.set(cabW / 2 - 2.4, 40.3, cabD / 2 + 0.05);
            lockCyl.scale.set(0.7, 0.6, 0.7);
            g.add(lockCyl);
            bakeGroupToStaticBatches(g);
          } else if (pr.style === "lounge_chair") {
            const g = new THREE.Group();
            g.position.set(fcx, localBaseY, fcz);
            g.rotation.y = yaw;
            // 4 dark wood legs
            const lx = 5.4;
            const lz = 5.0;
            addBox(g, -lx - 0.8, 0, -lz - 0.8, 1.6, 8.5, 1.6, darkWoodMat);
            addBox(g, lx - 0.8, 0, -lz - 0.8, 1.6, 8.5, 1.6, darkWoodMat);
            addBox(g, -lx - 0.8, 0, lz - 0.8, 1.6, 8.5, 1.6, darkWoodMat);
            addBox(g, lx - 0.8, 0, lz - 0.8, 1.6, 8.5, 1.6, darkWoodMat);
            // Warm wooden side rails & armrests
            addBox(g, -7.2, 7.5, -6.2, 14.4, 1.8, 12.4, woodMat);
            addBox(g, -7.2, 9.3, -5.8, 1.6, 6.2, 11.4, woodMat);
            addBox(g, 5.6, 9.3, -5.8, 1.6, 6.2, 11.4, woodMat);
            // Plush upholstered seat cushion & backrest
            addBox(g, -5.6, 9.3, -4.4, 11.2, 3.2, 10.2, loungeFabricMat);
            addBox(g, -5.6, 12.2, -6.0, 11.2, 12.8, 3.0, loungeFabricMat);
            addBox(g, -6.6, 22.8, -6.4, 13.2, 1.6, 1.6, darkWoodMat);
            bakeGroupToStaticBatches(g);
          } else if (pr.style === "potted_plant") {
            const potMat = getSimpleMat("plantPot", 0x6b4f3a, { map: stoneTex });
            const plantMat = getSimpleMat("plantFoliage", 0x2a5432, { map: foliageTex });
            queueStaticInstance("cyl", potMat, fcx, 7, fcz, 6.2, 14, 6.2);
            queueStaticInstance("cyl", potMat, fcx, 13.5, fcz, 6.8, 2.2, 6.8);
            queueStaticInstance("sphere", plantMat, fcx, 24, fcz, 7.2, 8.5, 7.2);
            queueStaticInstance("sphere", plantMat, fcx + 3.2, 20, fcz - 2.2, 4.8, 5.5, 4.8);
          } else if (pr.style === "office_chair") {
            const seatMat = getSimpleMat("chairSeatDark", 0x1f2937);
            const g = new THREE.Group();
            g.position.set(fcx, 0, fcz);
            g.rotation.y = yaw;
            addBox(g, -5.5, 0, -5.5, 11, 1.5, 11, benchMetalMat);
            const stem = new THREE.Mesh(unitCylGeo, metalMat);
            stem.position.set(0, 6, 0);
            stem.scale.set(1.2, 12, 1.2);
            g.add(stem);
            addBox(g, -6, 12, -6, 12, 2.5, 12, seatMat);
            addBox(g, -6, 14.5, -6, 12, 14, 2.2, seatMat);
            bakeGroupToStaticBatches(g);
          } else {
            // utility_box (electrical / HVAC junction cabinet)
            addBox(worldGroup, pr.x, 0, pr.y, fw, 32, fh, getSimpleMat("utilBox", 0x3b4454));
            addBox(worldGroup, pr.x - 0.3, 22, pr.y - 0.3, fw + 0.6, 2.0, fh + 0.6, getSimpleMat("utilStripe", 0xf5b942));
            addBox(worldGroup, pr.x + 2, 6, pr.y - 0.4, fw - 4, 10, fh + 0.8, benchMetalMat);
          }
        } else if (pr.kind === "bollard") {
          const br = pr.r || 6;
          queueStaticInstance("cyl", benchMetalMat, pr.x, 1.5, pr.y, br * 1.12, 3, br * 1.12);
          queueStaticInstance("cyl", bollardBodyMat, pr.x, 13, pr.y, br, 26, br);
          queueStaticInstance("dome", bollardCapMat, pr.x, 26, pr.y, br, br * 0.78, br);
        } else if (pr.kind === "fuel_pump") {
          // Concrete pump island curb + flanking red protective bollards + fuel dispenser housing
          const pcx = pr.x + pr.w / 2;
          const pcz = pr.y + pr.h / 2;
          pushContactShadow(pcx, pcz, pr.w + 10, pr.h + 10, 0.30);
          const islandConcMat = getSimpleMat("pumpIslandConc", 0x9aa3b0, { roughness: 0.90 });
          const redBolMat = getSimpleMat("pumpBollardRed", 0xdc2626, { roughness: 0.42, metalness: 0.2 });
          const whiteBandMat = getSimpleMat("pumpBollardBand", 0xf8fafc, { roughness: 0.55 });
          const dispBodyMat = getSimpleMat("pumpDispBody", 0x1e293b, { roughness: 0.42, metalness: 0.55 });
          const dispHeadMat = getSimpleMat(`pumpHead_${pr.accentColor || 0xef4444}`, pr.accentColor || 0xef4444, {
            roughness: 0.38,
            metalness: 0.2,
            emissive: pr.accentColor || 0xef4444,
            emissiveIntensity: 0.25
          });
          const dispLcdMat = getBasicMat("pumpLcd", 0x4ade80);
          const hoseMat = getSimpleMat("pumpHose", 0x090d16, { roughness: 0.85 });

          // Island pad
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, 3.6, pr.h, islandConcMat);
          // Flanking red bollards with reflective white collars (folded inside island collider)
          for (const bx of [pr.x + 8, pr.x + pr.w - 8]) {
            queueStaticInstance("cyl", redBolMat, bx, 14.5, pcz, 3.6, 22, 3.6);
            queueStaticInstance("cyl", whiteBandMat, bx, 21.5, pcz, 3.85, 3.0, 3.85);
            queueStaticInstance("dome", redBolMat, bx, 25.5, pcz, 3.6, 2.6, 3.6);
          }
          // Centered fuel dispenser housing
          const dw = 28;
          const dd = 15;
          addBox(worldGroup, pcx - dw / 2, 3.6, pcz - dd / 2, dw, 42, dd, dispBodyMat);
          // Side frame pillars + upper brand header valance
          addBox(worldGroup, pcx - dw / 2 - 1.2, 3.6, pcz - dd / 2, 2.4, 46, dd, metalMat);
          addBox(worldGroup, pcx + dw / 2 - 1.2, 3.6, pcz - dd / 2, 2.4, 46, dd, metalMat);
          addBox(worldGroup, pcx - dw / 2 - 1.6, 44.5, pcz - dd / 2 - 0.8, dw + 3.2, 10.5, dd + 1.6, dispHeadMat);
          // Backlit LCD screens on both faces (N and S)
          addBox(worldGroup, pcx - 7.5, 30.5, pcz + dd / 2 - 0.2, 15, 7.5, 0.8, dispLcdMat);
          addBox(worldGroup, pcx - 7.5, 30.5, pcz - dd / 2 - 0.6, 15, 7.5, 0.8, dispLcdMat);
          // Side nozzle holsters / dark hose loops
          addBox(worldGroup, pcx - dw / 2 - 2.6, 14, pcz - 2.2, 1.8, 22, 4.4, hoseMat);
          addBox(worldGroup, pcx + dw / 2 + 0.8, 14, pcz - 2.2, 1.8, 22, 4.4, hoseMat);
        } else if (pr.kind === "canopy_column") {
          const colSteelMat = getSimpleMat("canopyColSteel", 0xe2e8f0, { roughness: 0.42, metalness: 0.45 });
          const colBaseMat = getSimpleMat("canopyColBase", 0x475569, { roughness: 0.72, metalness: 0.35 });
          const bumperMat = getSimpleMat(`canopyBumper_${pr.accentColor || 0xef4444}`, pr.accentColor || 0xef4444, { roughness: 0.48 });
          pushContactShadow(pr.x, pr.y, 18, 18, 0.28);
          addBox(worldGroup, pr.x - 7, 0, pr.y - 7, 14, 7, 14, colBaseMat);
          queueStaticInstance("cyl", bumperMat, pr.x, 15, pr.y, 5.8, 16, 5.8);
          queueStaticInstance("cyl", colSteelMat, pr.x, 49.5, pr.y, 5.0, 53, 5.0);
        } else if (pr.kind === "ice_chest") {
          const icx = pr.x + pr.w / 2;
          const icz = pr.y + pr.h / 2;
          pushContactShadow(icx, icz, pr.w + 6, pr.h + 6, 0.28);
          const iceBodyMat = getSimpleMat("iceChestBody", 0xe2e8f0, { roughness: 0.38, metalness: 0.15 });
          const iceLidMat = getSimpleMat("iceChestLid", 0x0284c7, { roughness: 0.42, metalness: 0.2 });
          const iceStripeMat = getSimpleMat("iceChestStripe", 0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 0.2 });
          addBox(worldGroup, pr.x + 2, 0, pr.y + 2, pr.w - 4, 2.5, pr.h - 4, benchMetalMat);
          addBox(worldGroup, pr.x, 2.5, pr.y, pr.w, 24, pr.h, iceBodyMat);
          addBox(worldGroup, pr.x - 0.5, 26.5, pr.y - 0.5, pr.w + 1, 4.0, pr.h + 1, iceLidMat);
          addBox(worldGroup, pr.x + 3, 14, pr.y + pr.h - 0.3, pr.w - 6, 6.0, 0.8, iceStripeMat);
          addBox(worldGroup, icx - 4, 22.5, pr.y + pr.h - 0.2, 8, 2.5, 1.2, metalMat);
        } else if (pr.kind === "dining_table") {
          const tcx = pr.x + pr.w / 2;
          const tcz = pr.y + pr.h / 2;
          pushContactShadow(tcx, tcz, pr.w + 6, pr.h + 6, 0.28);
          const tableTopMat = getSimpleMat("dinerTableTop", 0x7c4d32, { roughness: 0.62 });
          const chairPadMat = getSimpleMat("dinerChairPad", 0x8c232c, { roughness: 0.72 });
          // Central pedestal table
          queueStaticInstance("cyl", benchMetalMat, tcx, 1.2, tcz, 7.2, 2.4, 7.2);
          queueStaticInstance("cyl", benchMetalMat, tcx, 13.0, tcz, 2.2, 22, 2.2);
          addBox(worldGroup, tcx - 11, 24, tcz - 11, 22, 2.4, 22, tableTopMat);
          // Small napkin holder / menu tent accent
          addBox(worldGroup, tcx - 2.0, 26.4, tcz - 1.5, 4.0, 4.0, 3.0, getSimpleMat("dinerMenu", 0xfef3c7, { roughness: 0.8 }));
          // 2 neatly tucked café chairs inside 32x32 footprint (W & E sides)
          for (const side of [-1, 1]) {
            const chX = tcx + side * 12.2;
            addBox(worldGroup, chX - 3.6, 0, tcz - 4.2, 7.2, 13, 8.4, benchMetalMat);
            addBox(worldGroup, chX - 3.8, 13, tcz - 4.4, 7.6, 2.2, 8.8, chairPadMat);
            addBox(worldGroup, chX + (side > 0 ? 2.4 : -4.0), 15.2, tcz - 4.4, 1.6, 13, 8.8, chairPadMat);
          }
        } else if (pr.kind === "dining_booth") {
          const bcx = pr.x + pr.w / 2;
          const bcz = pr.y + pr.h / 2;
          pushContactShadow(bcx, bcz, pr.w + 6, pr.h + 6, 0.30);
          const boothVinylMat = getSimpleMat("boothVinyl", 0x7f1d1d, { roughness: 0.58 });
          const boothTopMat = getSimpleMat("boothTop", 0x6e4730, { roughness: 0.6 });
          const horiz = pr.w >= pr.h;
          const g = new THREE.Group();
          g.position.set(bcx, 0, bcz);
          const yaw = pr.wallSide === "N" ? 0
            : pr.wallSide === "S" ? Math.PI
            : pr.wallSide === "W" ? Math.PI / 2
            : pr.wallSide === "E" ? -Math.PI / 2
            : (horiz ? 0 : Math.PI / 2);
          g.rotation.y = yaw;
          const span = horiz ? pr.w : pr.h;
          const depth = horiz ? pr.h : pr.w;
          // Bench backrest against wall (-Z), padded seat cushion, and table in front (+Z)
          addBox(g, -span / 2 + 1, 0, -depth / 2, span - 2, 12, depth * 0.48, darkWoodMat);
          addBox(g, -span / 2 + 0.5, 12, -depth / 2, span - 1, 3.8, depth * 0.48, boothVinylMat);
          addBox(g, -span / 2 + 0.5, 15.5, -depth / 2, span - 1, 17, 4.4, boothVinylMat);
          // Booth table
          addBox(g, -span / 2 + 4, 0, depth * 0.16, span - 8, 22, 3.2, benchMetalMat);
          addBox(g, -span / 2 + 2, 22, 0.5, span - 4, 2.8, depth * 0.48, boothTopMat);
          bakeGroupToStaticBatches(g);
        } else if (pr.kind === "wheel_stop") {
          const wcx = pr.x + pr.w / 2;
          const wcz = pr.y + pr.h / 2;
          pushContactShadow(wcx, wcz, pr.w + 4, pr.h + 4, 0.26);
          queueStaticInstance("box", stoneMat, wcx, 2.5, wcz, pr.w, 5, pr.h);
        } else if (pr.kind === "yard_gate_post") {
          const gr = 1.8;
          const gateSteelMat = getSimpleMat("chainLinkSteel", 0x64748b, { roughness: 0.45, metalness: 0.6 });
          queueStaticInstance("cyl", gateSteelMat, pr.x, 23, pr.y, gr, 46, gr);
          queueStaticInstance("dome", gateSteelMat, pr.x, 46, pr.y, gr * 1.1, gr * 0.8, gr * 1.1);
        } else if (pr.kind === "bed") {
          const bcx = pr.x + pr.w / 2;
          const bcz = pr.y + pr.h / 2;
          pushContactShadow(bcx, bcz, pr.w + 6, pr.h + 6, 0.36);
          const bedWoodMat = getSimpleMat("resBedWood", 0x5c3e26, { roughness: 0.72 });
          const mattressMat = getSimpleMat("resMattress", 0xf4f1ea, { roughness: 0.9 });
          const comforterMat = getSimpleMat("resComforter", 0x3b5875, { roughness: 0.85 });
          const pillowMat = getSimpleMat("resPillow", 0xf8f6f0, { roughness: 0.92 });
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, 8, pr.h, bedWoodMat);
          addBox(worldGroup, pr.x + pr.w - 4, 8, pr.y, 4, 24, pr.h, bedWoodMat);
          addBox(worldGroup, pr.x + 2, 8, pr.y + 2, pr.w - 6, 7.5, pr.h - 4, mattressMat);
          addBox(worldGroup, pr.x + 1.5, 11, pr.y + 1.5, pr.w * 0.68, 5.2, pr.h - 3, comforterMat);
          addBox(worldGroup, pr.x + pr.w - 17, 15.5, pr.y + 6, 11, 4.2, 16, pillowMat);
          addBox(worldGroup, pr.x + pr.w - 17, 15.5, pr.y + pr.h - 22, 11, 4.2, 16, pillowMat);
        } else if (pr.kind === "nightstand") {
          // Exact surface top Y = 19.5 for flush loot placement
          const ncx = pr.x + pr.w / 2;
          const ncz = pr.y + pr.h / 2;
          pushContactShadow(ncx, ncz, pr.w + 4, pr.h + 4, 0.36);
          const nsWoodMat = getSimpleMat("resNsWood", 0x6b472d, { roughness: 0.68 });
          const nsTopMat = getSimpleMat("resNsTop", 0x7a5436, { roughness: 0.56 });
          const brassMat = getSimpleMat("resBrass", 0xd4a348, { metalness: 0.72, roughness: 0.32 });
          addBox(worldGroup, pr.x + 1, 0, pr.y + 1, pr.w - 2, 17.5, pr.h - 2, nsWoodMat);
          addBox(worldGroup, pr.x, 17.5, pr.y, pr.w, 2.0, pr.h, nsTopMat);
          addBox(worldGroup, pr.x - 0.5, 11, pr.y + 3, 1.0, 4.5, pr.h - 6, nsTopMat);
          addBox(worldGroup, pr.x - 0.5, 4, pr.y + 3, 1.0, 4.5, pr.h - 6, nsTopMat);
          addBox(worldGroup, pr.x - 1.1, 12.6, ncz - 1, 0.8, 1.4, 2, brassMat);
          addBox(worldGroup, pr.x - 1.1, 5.6, ncz - 1, 0.8, 1.4, 2, brassMat);
        } else if (pr.kind === "dresser") {
          // Exact surface top Y = 27.0 for flush loot placement
          const dcx = pr.x + pr.w / 2;
          const dcz = pr.y + pr.h / 2;
          pushContactShadow(dcx, dcz, pr.w + 6, pr.h + 6, 0.36);
          const drWoodMat = getSimpleMat("resDrWood", 0x5c3c24, { roughness: 0.66 });
          const drTopMat = getSimpleMat("resDrTop", 0x704a2e, { roughness: 0.52 });
          const brassMat = getSimpleMat("resBrass", 0xd4a348, { metalness: 0.72, roughness: 0.32 });
          addBox(worldGroup, pr.x + 1, 0, pr.y + 1, pr.w - 2, 25.0, pr.h - 2, drWoodMat);
          addBox(worldGroup, pr.x, 25.0, pr.y, pr.w, 2.0, pr.h, drTopMat);
          for (let ri = 0; ri < 3; ri++) {
            const ry = 3.5 + ri * 7.2;
            addBox(worldGroup, pr.x - 0.5, ry, pr.y + 3, 1.0, 5.2, pr.h * 0.43, drTopMat);
            addBox(worldGroup, pr.x - 0.5, ry, pr.y + pr.h * 0.53, 1.0, 5.2, pr.h * 0.43 - 3, drTopMat);
            addBox(worldGroup, pr.x - 1.1, ry + 1.9, pr.y + pr.h * 0.25, 0.8, 1.2, 3.0, brassMat);
            addBox(worldGroup, pr.x - 1.1, ry + 1.9, pr.y + pr.h * 0.72, 0.8, 1.2, 3.0, brassMat);
          }
        } else if (pr.kind === "sofa") {
          const scx = pr.x + pr.w / 2;
          const scz = pr.y + pr.h / 2;
          pushContactShadow(scx, scz, pr.w + 6, pr.h + 6, 0.36);
          const sofaMat = getSimpleMat("resSofa", 0x4b5c6e, { roughness: 0.86 });
          const cushionMat = getSimpleMat("resSofaCush", 0x5c7084, { roughness: 0.88 });
          const throwMat = getSimpleMat("resThrow", 0xc88a4b, { roughness: 0.88 });
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, 9, pr.h, sofaMat);
          addBox(worldGroup, pr.x, 9, pr.y, 7.5, 16, pr.h, sofaMat);
          addBox(worldGroup, pr.x, 9, pr.y, pr.w, 8.5, 5.5, sofaMat);
          addBox(worldGroup, pr.x, 9, pr.y + pr.h - 5.5, pr.w, 8.5, 5.5, sofaMat);
          addBox(worldGroup, pr.x + 7.5, 9, pr.y + 6, pr.w - 8.5, 4.2, (pr.h - 14) * 0.5, cushionMat);
          addBox(worldGroup, pr.x + 7.5, 9, pr.y + 7 + (pr.h - 14) * 0.5, pr.w - 8.5, 4.2, (pr.h - 14) * 0.5, cushionMat);
          addBox(worldGroup, pr.x + 8.5, 13.2, pr.y + 8, 5.5, 5.5, 7, throwMat);
        } else if (pr.kind === "coffee_table") {
          // Exact surface top Y = 14.5 for flush loot placement
          const ccx = pr.x + pr.w / 2;
          const ccz = pr.y + pr.h / 2;
          pushContactShadow(ccx, ccz, pr.w + 4, pr.h + 4, 0.36);
          const ctMat = getSimpleMat("resCtWood", 0x7c5636, { roughness: 0.56 });
          const ctLegMat = getSimpleMat("resCtLeg", 0x453020, { roughness: 0.72 });
          for (const lx0 of [pr.x + 2, pr.x + pr.w - 4.4]) {
            for (const lz0 of [pr.y + 2, pr.y + pr.h - 4.4]) {
              addBox(worldGroup, lx0, 0, lz0, 2.4, 12.5, 2.4, ctLegMat);
            }
          }
          addBox(worldGroup, pr.x + 2, 4.5, pr.y + 2, pr.w - 4, 1.4, pr.h - 4, ctLegMat);
          addBox(worldGroup, pr.x, 12.5, pr.y, pr.w, 2.0, pr.h, ctMat);
        } else if (pr.kind === "tv_stand") {
          // Exact surface top Y = 18.0 (slim TV mounted near East edge so loot sits flush in front)
          const tcx = pr.x + pr.w / 2;
          const tcz = pr.y + pr.h / 2;
          pushContactShadow(tcx, tcz, pr.w + 4, pr.h + 4, 0.36);
          const tvCabMat = getSimpleMat("resTvCab", 0x3b3530, { roughness: 0.65 });
          const tvScreenMat = getSimpleMat("resTvScreen", 0x111827, { roughness: 0.25, metalness: 0.45 });
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, 16.0, pr.h, tvCabMat);
          addBox(worldGroup, pr.x - 0.6, 16.0, pr.y - 0.6, pr.w + 1.2, 2.0, pr.h + 1.2, tvCabMat);
          addBox(worldGroup, pr.x + pr.w - 5.5, 18.0, pr.y + 7, 2.6, 22, pr.h - 14, tvScreenMat);
        } else if (pr.kind === "locked_safe") {
          const sw = pr.w || 22;
          const sh = pr.h || 22;
          const scx = pr.x + sw / 2;
          const scz = pr.y + sh / 2;
          // Subtract activeBuildY (curbH) because pr.baseY already includes curbBaseY and bakeGroupToStaticBatches adds activeBuildY
          const localBaseY = pr.baseY != null ? (pr.baseY - activeBuildY) : 0;
          if (localBaseY === 0) pushContactShadow(scx, scz, sw + 6, sh + 6, 0.34);
          else addBox(worldGroup, pr.x - 1.2, localBaseY + 0.05, pr.y - 1.2, sw + 2.4, 0.4, sh + 2.4, cabinetSeamMat);
          const yaw = pr.wallSide === "N" ? 0
            : pr.wallSide === "S" ? Math.PI
            : pr.wallSide === "W" ? Math.PI / 2
            : pr.wallSide === "E" ? -Math.PI / 2
            : 0;
          const safeSteelMat = getSimpleMat("safeSteel", 0x262f3b, { roughness: 0.42, metalness: 0.68 });
          const safeTrimMat = getSimpleMat("safeTrim", 0x111827, { roughness: 0.35, metalness: 0.78 });
          const safeInnerMat = getSimpleMat("safeInner", 0x0b0f17, { roughness: 0.85, metalness: 0.15 });
          const safeGoldMat = getSimpleMat("safeGold", 0xd4a348, { roughness: 0.32, metalness: 0.8 });
          const g = new THREE.Group();
          g.position.set(scx, localBaseY, scz);
          g.rotation.y = yaw;
          // Base plinth
          addBox(g, -sw / 2 - 0.8, 0, -sh / 2 - 0.8, sw + 1.6, 2.2, sh + 1.6, safeTrimMat);
          // Main steel carcass (recessed slightly on +Z front for dynamic hinged door)
          addBox(g, -sw / 2, 2.2, -sh / 2, sw, 26.8, sh - 2.2, safeSteelMat);
          // Dark interior cavity visible when door swings open
          addBox(g, -sw / 2 + 2.6, 4.8, sh / 2 - 3.6, sw - 5.2, 21.6, 1.8, safeInnerMat);
          // Gold treasure hint inside cavity when opened
          addBox(g, -4.5, 5.4, sh / 2 - 3.0, 9.0, 3.2, 1.6, safeGoldMat);
          // Top bevel cap & perimeter face frame
          addBox(g, -sw / 2 - 0.6, 29.0, -sh / 2 - 0.6, sw + 1.2, 2.0, sh + 1.2, safeTrimMat);
          addBox(g, -sw / 2, 2.2, sh / 2 - 2.2, 2.2, 26.8, 2.0, safeTrimMat);
          addBox(g, sw / 2 - 2.2, 2.2, sh / 2 - 2.2, 2.2, 26.8, 2.0, safeTrimMat);
          addBox(g, -sw / 2, 26.8, sh / 2 - 2.2, sw, 2.2, 2.0, safeTrimMat);
          addBox(g, -sw / 2, 2.2, sh / 2 - 2.2, sw, 2.2, 2.0, safeTrimMat);
          // Small top LED bezel housing
          addBox(g, sw / 2 - 6.6, 29.2, sh / 2 - 3.4, 3.8, 2.8, 3.4, safeTrimMat);
          bakeGroupToStaticBatches(g);
        } else if (pr.kind === "kitchen_counter") {
          // Exact surface top Y = 26.0 for flush loot placement
          const kcx = pr.x + pr.w / 2;
          const kcz = pr.y + pr.h / 2;
          pushContactShadow(kcx, kcz, pr.w + 4, pr.h + 4, 0.36);
          const kCabMat = getSimpleMat("resKCab", 0xddd4c6, { roughness: 0.72 });
          const kTopMat = getSimpleMat("resKTop", 0x8b867f, { roughness: 0.42, metalness: 0.08 });
          const brassMat = getSimpleMat("resBrass", 0xd4a348, { metalness: 0.72, roughness: 0.32 });
          addBox(worldGroup, pr.x, 0, pr.y, pr.w, 23.6, pr.h - 1, kCabMat);
          addBox(worldGroup, pr.x - 0.5, 23.6, pr.y - 0.5, pr.w + 1, 2.4, pr.h + 1, kTopMat);
          addBox(worldGroup, pr.x, 26.0, pr.y, pr.w, 5.0, 2.2, kTopMat);
          for (let dx = pr.x + 14; dx < pr.x + pr.w - 10; dx += 24) {
            addBox(worldGroup, dx, 18, pr.y + pr.h - 1, 2.4, 1.0, 1.0, brassMat);
          }
        } else if (pr.kind === "porch_post") {
          const whiteMat = getSimpleMat("resPorchWhite", 0xf1ede6, { roughness: 0.7 });
          addBox(worldGroup, pr.x - 4.5, 2.4, pr.y - 4.5, 9, 4.5, 9, whiteMat);
          addBox(worldGroup, pr.x - 3.2, 6.9, pr.y - 3.2, 6.4, 65.5, 6.4, whiteMat);
          addBox(worldGroup, pr.x - 4.5, 72.4, pr.y - 4.5, 9, 4.2, 9, whiteMat);
        } else if (pr.kind === "mailbox") {
          const mbPostMat = getSimpleMat("resMbPost", 0x6e4e34, { roughness: 0.9 });
          const mbBoxMat = getSimpleMat("resMbBox", 0x2f3b4a, { roughness: 0.45, metalness: 0.5 });
          const mbFlagMat = getBasicMat("resMbFlag", 0xdc2626);
          pushContactShadow(pr.x, pr.y, 12, 12, 0.28);
          addBox(worldGroup, pr.x - 2, 0, pr.y - 2, 4, 28, 4, mbPostMat);
          addBox(worldGroup, pr.x - 4.2, 28, pr.y - 7, 8.4, 7.2, 14, mbBoxMat);
          addBox(worldGroup, pr.x + 4.2, 31, pr.y - 1, 1.0, 5.5, 1.6, mbFlagMat);
        } else if (pr.kind === "patio_table") {
          const ptcx = pr.x + pr.w / 2;
          const ptcz = pr.y + pr.h / 2;
          pushContactShadow(ptcx, ptcz, pr.w + 6, pr.h + 6, 0.28);
          const ptMat = getSimpleMat("resPatioWood", 0x8b6747, { roughness: 0.78 });
          for (const lx0 of [pr.x + 3, pr.x + pr.w - 6]) {
            for (const lz0 of [pr.y + 3, pr.y + pr.h - 6]) {
              addBox(worldGroup, lx0, 0, lz0, 3, 20, 3, benchMetalMat);
            }
          }
          addBox(worldGroup, pr.x, 20, pr.y, pr.w, 2.2, pr.h, ptMat);
        } else if (pr.kind === "grill") {
          const gcx = pr.x + pr.w / 2;
          const gcz = pr.y + pr.h / 2;
          pushContactShadow(gcx, gcz, pr.w + 6, pr.h + 6, 0.28);
          const grillMat = getSimpleMat("resGrillBody", 0x1e222a, { roughness: 0.42, metalness: 0.65 });
          addBox(worldGroup, pr.x + 2, 0, pr.y + 2, pr.w - 4, 18, pr.h - 4, grillMat);
          addBox(worldGroup, pr.x, 18, pr.y, pr.w, 7, pr.h, grillMat);
          addBox(worldGroup, pr.x + 4, 25, pr.y + pr.h - 2, pr.w - 8, 2.5, 2.5, metalMat);
        } else if (pr.kind === "dumpster") {
          const dcx = pr.x + pr.w / 2;
          const dcz = pr.y + pr.h / 2;
          pushContactShadow(dcx, dcz, pr.w + 10, pr.h + 10, 0.28);
          const dumpsterMat = getSimpleMat("dumpsterBody", 0x263a32, { roughness: 0.78, metalness: 0.35 });
          queueStaticInstance("box", dumpsterMat, dcx, 17, dcz, pr.w, 34, pr.h);
          queueStaticInstance("box", benchMetalMat, dcx, 35.5, dcz, pr.w + 2, 3.5, pr.h + 2);
        } else if (pr.kind === "utility_crate") {
          const ucx = pr.x + pr.w / 2;
          const ucz = pr.y + pr.h / 2;
          pushContactShadow(ucx, ucz, pr.w + 8, pr.h + 8, 0.28);
          queueStaticInstance("box", darkWoodMat, ucx, 2.5, ucz, pr.w, 5, pr.h);
          queueStaticInstance("box", woodMat, ucx - pr.w * 0.14, 15, ucz - pr.h * 0.10, pr.w * 0.56, 20, pr.h * 0.56);
          queueStaticInstance("cyl", metalMat, ucx + pr.w * 0.24, 17, ucz + pr.h * 0.22, 8, 24, 8);
        } else if (pr.kind === "street_clutter") {
          const csSz = pr.style === "fire_hydrant" ? 16 : 20;
          pushContactShadow(pr.x, pr.y, csSz, csSz, 0.28);
          if (pr.style === "trash_can") {
            const tcMat = getSimpleMat("trashCanBody", 0xffffff, { map: trashCanTex, metalness: 0.45, roughness: 0.58 });
            const tcLidMat = getSimpleMat("trashCanLid", 0x262e3a, { metalness: 0.5, roughness: 0.5 });
            queueStaticInstance("cyl", tcMat, pr.x, 11, pr.y, 6.5, 22, 6.5);
            queueStaticInstance("cyl", benchMetalMat, pr.x, 22.1, pr.y, 6.8, 1.2, 6.8);
            queueStaticInstance("dome", tcLidMat, pr.x, 22.5, pr.y, 6.6, 3.8, 6.6);
          } else if (pr.style === "newspaper_box") {
            const tints = [0x3b6088, 0x8b3a3a, 0x9b7430];
            const nbCol = tints[(pr.variant || 0) % tints.length];
            const nbBodyMat = getSimpleMat(`newsBoxBody_${nbCol}`, nbCol, { metalness: 0.35, roughness: 0.55 });
            const nbFrontMat = getSimpleMat("newsBoxFront", 0xffffff, { map: newsBoxTex, metalness: 0.25, roughness: 0.45 });
            const yaw = (pr.facing != null ? -pr.facing + Math.PI / 2 : 0);
            queueStaticInstance("box", benchMetalMat, pr.x, 3, pr.y, 10, 6, 9, 0, yaw, 0);
            queueStaticInstance("box", nbBodyMat, pr.x, 17, pr.y, 12, 22, 11, 0, yaw, 0);
            queueStaticInstance("box", nbBodyMat, pr.x, 28.5, pr.y, 12.8, 1.8, 12.2, 0.08, yaw, 0);
            const fx = pr.x + Math.sin(yaw) * 5.65;
            const fz = pr.y + Math.cos(yaw) * 5.65;
            queueStaticInstance("plane", nbFrontMat, fx, 17, fz, 10.6, 20, 1, 0, yaw, 0, 0);
          } else {
            // fire_hydrant (weathered matte-satin municipal red under NeutralToneMapping)
            const hyMat = getSimpleMat("hydrantRed", 0x7d2d2a, { metalness: 0.12, roughness: 0.72 });
            const hyCapMat = getSimpleMat("hydrantCap", 0xb8b2a6, { metalness: 0.6, roughness: 0.4 });
            queueStaticInstance("cyl", hyMat, pr.x, 1.5, pr.y, 5.8, 3, 5.8);
            queueStaticInstance("cyl", hyMat, pr.x, 11, pr.y, 4.4, 17, 4.4);
            queueStaticInstance("cyl", hyMat, pr.x, 18.8, pr.y, 5.2, 1.8, 5.2);
            queueStaticInstance("dome", hyMat, pr.x, 19.6, pr.y, 4.6, 3.6, 4.6);
            queueStaticInstance("cyl", hyCapMat, pr.x, 23.8, pr.y, 1.6, 2.0, 1.6);
            queueStaticInstance("cyl", hyCapMat, pr.x + 4.8, 14.5, pr.y, 1.6, 2.6, 1.6, 0, 0, Math.PI / 2);
            queueStaticInstance("cyl", hyCapMat, pr.x - 4.8, 14.5, pr.y, 1.6, 2.6, 1.6, 0, 0, Math.PI / 2);
          }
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
            const bulbMat = trackDisposable(new THREE.MeshBasicMaterial({ color: 0xb08a4c }));
            const bulbMesh = new THREE.Mesh(unitBoxGeo, bulbMat);
            bulbMesh.position.set(lx, 111, lz);
            bulbMesh.scale.set(9, 4, 9);
            curbLevelGroup.add(bulbMesh);

            const haloMat = trackDisposable(new THREE.SpriteMaterial({
              map: radialGlowTex,
              color: 0xffbe64,
              transparent: true,
              opacity: NIGHT_THEME.haloBulbOpacity * 0.5,
              blending: THREE.AdditiveBlending,
              depthWrite: false
            }));
            const haloSprite = new THREE.Sprite(haloMat);
            haloSprite.position.set(lx, 110, lz);
            haloSprite.scale.set(26, 26, 1);
            curbLevelGroup.add(haloSprite);

            const baseGlowOpacity = NIGHT_THEME.streetGlowOpacity * 0.45;
            const glowMat = trackDisposable(new THREE.MeshBasicMaterial({
              map: radialGlowTex,
              color: NIGHT_THEME.streetGlowColor,
              transparent: true,
              opacity: baseGlowOpacity,
              blending: THREE.AdditiveBlending,
              depthWrite: false
            }));
            const glowMesh = new THREE.Mesh(unitPlaneGeo, glowMat);
            glowMesh.position.set(lx, 0.28, lz);
            glowMesh.rotation.x = -Math.PI / 2;
            glowMesh.scale.set(NIGHT_THEME.streetGlowSize, NIGHT_THEME.streetGlowSize, 1);
            glowMesh.renderOrder = 1;
            curbLevelGroup.add(glowMesh);

            const baseIntensity = NIGHT_THEME.streetLampDamagedIntensity;
            const lightEntry = { key: `st_${lx}_${lz}`, x: lx, y: 102, z: lz, color: NIGHT_THEME.streetLampColor, intensity: baseIntensity, distance: NIGHT_THEME.streetLampDistance, kind: "street", flicker: true };
            animatedLights.push(lightEntry);
            flickeringStreetlights.push({ bulbMat, glowMat, haloMat, baseGlowOpacity, lightEntry, baseIntensity, seed: pr.flickerSeed || 0 });
          } else {
            queueStaticInstance("box", getBasicMat("streetBulb", 0xffd28c), lx, 111, lz, 9, 4, 9);
            const haloSprite = new THREE.Sprite(bulbHaloMat);
            haloSprite.position.set(lx, 110, lz);
            haloSprite.scale.set(28, 28, 1);
            curbLevelGroup.add(haloSprite);
            // Persistent static ground light pool so distant streetlights never pop off
            queueStaticInstance("plane", streetGlowPoolMat, lx, 0.28, lz, NIGHT_THEME.streetGlowSize, NIGHT_THEME.streetGlowSize, 1, -Math.PI / 2, 0, 0, 1);
            animatedLights.push({ key: `st_${lx}_${lz}`, x: lx, y: 102, z: lz, color: NIGHT_THEME.streetLampColor, intensity: NIGHT_THEME.streetLampIntensity, distance: NIGHT_THEME.streetLampDistance, kind: "street" });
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
            const sigHaloMat = trackDisposable(new THREE.SpriteMaterial({
              map: radialGlowTex,
              color: 0xfb923c,
              transparent: true,
              opacity: NIGHT_THEME.haloSignalOpacity,
              blending: THREE.AdditiveBlending,
              depthWrite: false
            }));
            const sigHalo = new THREE.Sprite(sigHaloMat);
            sigHalo.position.set(9.2, 0, 0);
            sigHalo.scale.set(16, 16, 1);
            sigGroup.add(sigHalo);
            curbLevelGroup.add(sigGroup);
            signalHeads.push({ pr, mat: lensMat, haloMat: sigHaloMat });
          }
        } else if (pr.kind === "crosswalk_signal") {
          const sigHousingMat = getSimpleMat("sigHousing", 0x0f172a);
          const ang = pr.signalAngle || 0;
          const ry = -ang;
          const fx = Math.cos(ang);
          const fz = Math.sin(ang);
          // Slim non-blocking curb pole & vertical dual-lens housing (shared instanced geometry/materials)
          queueStaticInstance("cyl", metalMat, pr.x, 34, pr.y, 1.8, 68, 1.8);
          queueStaticInstance("box", sigHousingMat, pr.x + fx * 3.0, 58, pr.y + fz * 3.0, 6, 18, 9, 0, ry, 0);
          // Consolidated walk/wait lenses (2 InstancedMeshes total built at end of buildStaticProps)
          const lensOff = 6.2;
          dualSigSpecs.push({ pr, x: pr.x + fx * lensOff, z: pr.y + fz * lensOff, ry });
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
            const sigHaloMat = trackDisposable(new THREE.SpriteMaterial({
              map: radialGlowTex,
              color: 0xfb923c,
              transparent: true,
              opacity: NIGHT_THEME.haloSignalOpacity,
              blending: THREE.AdditiveBlending,
              depthWrite: false
            }));
            const sigHalo = new THREE.Sprite(sigHaloMat);
            sigHalo.position.set(8.2, 0, 0);
            sigHalo.scale.set(16, 16, 1);
            sigGroup.add(sigHalo);
            curbLevelGroup.add(sigGroup);
            signalHeads.push({ pr, mat: lensMat, haloMat: sigHaloMat });
          } else {
            addBox(worldGroup, pr.x - 4, 62, pr.y - 4, 8, 16, 8, getSimpleMat("sigBox", 0x1e293b));
          }
        } else if (pr.kind === "gazebo_post") {
          const gpWood = getSimpleMat("gazeboPostWood", 0x4b382a, { roughness: 0.85 });
          const gpBase = getSimpleMat("gazeboPostBase", 0x64748b, { roughness: 0.82 });
          queueStaticInstance("box", gpBase, pr.x, 4, pr.y, 12, 8, 12);
          queueStaticInstance("box", gpWood, pr.x, 48, pr.y, 8, 80, 8);
          pushContactShadow(pr.x, pr.y, 18, 18, 0.28);
        } else if (pr.kind === "park_atm") {
          const atmBaseMat = getSimpleMat("parkAtmPad", 0x334155, { roughness: 0.88 });
          queueStaticInstance("box", atmBaseMat, pr.x + (pr.w || 22) * 0.5, 1.5, pr.y + (pr.h || 16) * 0.5, (pr.w || 22) + 8, 3, (pr.h || 16) + 8);
          pushContactShadow(pr.x + (pr.w || 22) * 0.5, pr.y + (pr.h || 16) * 0.5, (pr.w || 22) + 12, (pr.h || 16) + 12, 0.32);
        } else if (pr.kind === "vending_machine") {
          const vw = pr.w || 28;
          const vd = pr.h || 20;
          const vcx = pr.x + vw * 0.5;
          const vcz = pr.y + vd * 0.5;
          const facing = pr.facing != null ? pr.facing : Math.PI * 0.5;
          const ry = Math.PI * 0.5 - facing;
          const bodyMat = getSimpleMat("vendingBody", 0x1e3a5f, { roughness: 0.45, metalness: 0.4 });
          const trimMat = getSimpleMat("vendingTrim", 0x0f172a, { roughness: 0.5, metalness: 0.6 });
          queueStaticInstance("box", bodyMat, vcx, 32, vcz, vw, 64, vd, 0, 0, 0);
          queueStaticInstance("box", trimMat, vcx, 65, vcz, vw + 1.5, 2.5, vd + 1.5, 0, 0, 0);
          pushContactShadow(vcx, vcz, vw + 10, vd + 10, 0.36);
          const fNx = Math.cos(facing);
          const fNz = Math.sin(facing);
          const frontOff = Math.abs(fNz) > Math.abs(fNx) ? vd * 0.5 + 0.55 : vw * 0.5 + 0.55;
          const fasciaW = Math.abs(fNz) > Math.abs(fNx) ? vw - 6 : vd - 4;
          const fasciaMesh = new THREE.Mesh(unitPlaneGeo, vendingLitMat);
          fasciaMesh.position.set(vcx + fNx * frontOff, 37, vcz + fNz * frontOff);
          fasciaMesh.rotation.y = ry;
          fasciaMesh.scale.set(fasciaW, 38, 1);
          curbLevelGroup.add(fasciaMesh);
          vendingMeshes.set(pr.id, { mesh: fasciaMesh, looted: false });
        } else if (pr.kind === "park_lamp" || pr.kind === "gate_lamp" || pr.kind === "path_lamp") {
          const h = pr.kind === "park_lamp" ? 72 : pr.kind === "gate_lamp" ? 56 : 36;
          queueStaticInstance("cyl", metalMat, pr.x, h / 2, pr.y, 2.5, h, 2.5);
          queueStaticInstance("sphere", warmGlowMat, pr.x, h + 3, pr.y, 4.5, 4.5, 4.5);
          const poolR = pr.kind === "park_lamp" ? 180 : pr.kind === "gate_lamp" ? 150 : 130;
          queueStaticInstance("plane", lampGlowPoolMat, pr.x, 0.29, pr.y, poolR, poolR, 1, -Math.PI / 2, 0, 0, 1);
          animatedLights.push({ key: `lp_${pr.x}_${pr.y}`, x: pr.x, y: h, z: pr.y, color: 0xffc970, intensity: 2.8, distance: 270, kind: "lamp" });
        } else if (pr.kind === "rv_porch_light" || pr.kind === "tent_lantern") {
          const by = pr.kind === "rv_porch_light" ? 64 : 26;
          queueStaticInstance("sphere", warmGlowMat, pr.x, by, pr.y, 3.5, 3.5, 3.5);
          animatedLights.push({ key: `pr_${pr.x}_${pr.y}`, x: pr.x, y: by - 2, z: pr.y, color: 0xffe4a8, intensity: 2.6, distance: 225, kind: "porch" });
        } else if (pr.kind === "van") {
          buildCargoVan(pr, "getaway_black");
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

      // Finalize consolidated fountain water droplets (1 draw call total)
      if (fountainDropSpecs.length > 0) {
        fountainDropIm = new THREE.InstancedMesh(lowPolySphereGeo, fountainDropMat, fountainDropSpecs.length);
        fountainDropIm.renderOrder = 3;
        fountainDropIm.frustumCulled = false;
        fountainDropIm.userData.dynamicVis = true;
        curbLevelGroup.add(fountainDropIm);
        trackDisposable(fountainDropIm);
      }

      // Finalize consolidated dual crosswalk signal lenses (2 draw calls total)
      if (dualSigSpecs.length > 0) {
        const walkMat = trackDisposable(new THREE.MeshBasicMaterial({ color: 0xffffff }));
        const waitMat = trackDisposable(new THREE.MeshBasicMaterial({ color: 0xffffff }));
        crosswalkWalkIm = new THREE.InstancedMesh(unitPlaneGeo, walkMat, dualSigSpecs.length);
        crosswalkWaitIm = new THREE.InstancedMesh(unitPlaneGeo, waitMat, dualSigSpecs.length);
        const _sigM = new THREE.Matrix4();
        for (let si = 0; si < dualSigSpecs.length; si++) {
          const sp = dualSigSpecs[si];
          batchEuler.set(0, sp.ry + Math.PI / 2, 0);
          batchQuat.setFromEuler(batchEuler);
          batchScale.set(5.2, 5.2, 1);
          batchPos.set(sp.x, 53.5, sp.z);
          _sigM.compose(batchPos, batchQuat, batchScale);
          crosswalkWalkIm.setMatrixAt(si, _sigM);
          crosswalkWalkIm.setColorAt(si, _sigWalkDimCol);
          batchPos.set(sp.x, 62.5, sp.z);
          _sigM.compose(batchPos, batchQuat, batchScale);
          crosswalkWaitIm.setMatrixAt(si, _sigM);
          crosswalkWaitIm.setColorAt(si, _sigWaitLitCol);
          crosswalkDualEntries.push({ pr: sp.pr, idx: si, lastWalkLit: false, lastWaitLit: true });
        }
        crosswalkWalkIm.instanceMatrix.needsUpdate = true;
        crosswalkWaitIm.instanceMatrix.needsUpdate = true;
        if (crosswalkWalkIm.instanceColor) crosswalkWalkIm.instanceColor.needsUpdate = true;
        if (crosswalkWaitIm.instanceColor) crosswalkWaitIm.instanceColor.needsUpdate = true;
        crosswalkWalkIm.computeBoundingBox();
        crosswalkWalkIm.computeBoundingSphere();
        crosswalkWaitIm.computeBoundingBox();
        crosswalkWaitIm.computeBoundingSphere();
        crosswalkWalkIm.frustumCulled = true;
        crosswalkWaitIm.frustumCulled = true;
        crosswalkWalkIm.userData.dynamicVis = true;
        crosswalkWaitIm.userData.dynamicVis = true;
        curbLevelGroup.add(crosswalkWalkIm);
        curbLevelGroup.add(crosswalkWaitIm);
        trackDisposable(crosswalkWalkIm);
        trackDisposable(crosswalkWaitIm);
      }
    }

    // --- Modular Cargo Van Factory (classic low-poly chassis, non-armored) ---
    const VEHICLE_PALETTES = {
      getaway_black: {
        body: 0x11151c,
        hood: 0x161c26,
        roof: 0x1b2230,
        trim: 0x2e3745,
        bumper: 0x1d2430,
        grille: 0x0b0f16,
        glass: 0x0b1524,
        glassEmissive: 0x38bdf8,
        rubber: 0x090c12,
        hub: 0x6b7280,
        seam: 0x070a0f,
        plate: 0xd1d5db,
        tail: 0xdc2626,
        turn: 0xf59e0b,
        beacon: 0xf5b942
      }
    };

    function buildCargoVan(pr, paletteKey = "getaway_black", targetGroup = worldGroup) {
      const pal = VEHICLE_PALETTES[paletteKey] || VEHICLE_PALETTES.getaway_black;
      const pk = paletteKey;
      const cx = pr.x + pr.w / 2;
      const cz = pr.y + pr.h / 2;
      const bodyMat = getSimpleMat(`van_${pk}_body`, pal.body);
      const hoodMat = getSimpleMat(`van_${pk}_hood`, pal.hood);
      const roofMat = getSimpleMat(`van_${pk}_roof`, pal.roof);
      const trimMat = getSimpleMat(`van_${pk}_trim`, pal.trim);
      const bumperMat = getSimpleMat(`van_${pk}_bumper`, pal.bumper);
      const grilleMat = getSimpleMat(`van_${pk}_grille`, pal.grille);
      const glassMatV = getSimpleMat(`van_${pk}_glass`, pal.glass, {
        emissive: pal.glassEmissive,
        emissiveIntensity: 0.14
      });
      const rubberMat = getSimpleMat(`van_${pk}_rubber`, pal.rubber);
      const hubMat = getSimpleMat(`van_${pk}_hub`, pal.hub);
      const seamMat = getSimpleMat(`van_${pk}_seam`, pal.seam);
      const plateMat = getSimpleMat(`van_${pk}_plate`, pal.plate);
      const tailMat = getBasicMat(`van_${pk}_tail`, pal.tail);
      const turnMat = getBasicMat(`van_${pk}_turn`, pal.turn);
      const beaconMat = getBasicMat(`van_${pk}_beacon`, pal.beacon);
      const headLightMat = getBasicMat("warmBulb", 0xffe4a8);

      const isWorld = targetGroup === worldGroup;
      const vanBox = (x, y0, z, w, h, d, mat) => addBox(targetGroup, x, y0, z, w, h, d, mat);
      const addPart = (geoKey, mat, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
        if (isWorld) {
          queueStaticInstance(geoKey, mat, px, py, pz, sx, sy, sz, rx, ry, rz);
          return null;
        }
        const m = new THREE.Mesh(batchGeos[geoKey], mat);
        m.position.set(px, py, pz);
        m.scale.set(sx, sy, sz);
        if (rx || ry || rz) m.rotation.set(rx, ry, rz);
        targetGroup.add(m);
        return m;
      };

      const baseY = 10.5;
      const bodyH = 53.5; // Cargo roof at y = 64
      const roofTop = baseY + bodyH;
      const cargoLen = Math.round(pr.w * 0.71);
      const cabStart = pr.x + cargoLen;
      const cabLen = pr.w - cargoLen;
      const wheelR = 10.5;
      const wheelW = 7.2;

      // Main cargo box & subtle beveled roof crown
      vanBox(pr.x, baseY, pr.y, cargoLen, bodyH, pr.h, bodyMat);
      vanBox(pr.x + 2.5, roofTop, pr.y + 3, cargoLen - 5, 3.2, pr.h - 6, roofMat);

      // Horizontal side beltline molding along cargo flanks
      vanBox(pr.x + 1, baseY + 21, pr.y - 0.6, cargoLen - 2, 2.2, 0.8, trimMat);
      vanBox(pr.x + 1, baseY + 21, pr.y + pr.h - 0.2, cargoLen - 2, 2.2, 0.8, trimMat);
      // Lower rocker trim skirts
      vanBox(pr.x + 2, baseY - 0.5, pr.y - 0.5, pr.w - 4, 3.2, 0.9, bumperMat);
      vanBox(pr.x + 2, baseY - 0.5, pr.y + pr.h - 0.4, pr.w - 4, 3.2, 0.9, bumperMat);

      // Subtle cargo side panel seam lines & sliding curb-side door (+Z)
      const slideStart = pr.x + cargoLen * 0.48;
      const slideW = cargoLen * 0.44;
      vanBox(slideStart, baseY + 4, pr.y + pr.h - 0.35, 1.0, bodyH - 9, 0.8, seamMat);
      vanBox(slideStart + slideW, baseY + 4, pr.y + pr.h - 0.35, 1.0, bodyH - 9, 0.8, seamMat);
      vanBox(slideStart, baseY + bodyH - 5.5, pr.y + pr.h - 0.35, slideW, 1.0, 0.8, seamMat);
      vanBox(slideStart, baseY + 20, pr.y + pr.h + 0.1, slideW * 0.72, 1.4, 0.7, seamMat); // track groove
      vanBox(slideStart + 5, baseY + 25, pr.y + pr.h + 0.2, 4.5, 1.8, 1.0, hubMat); // door handle
      // Subtle driver-side (-Z) vertical seam
      vanBox(pr.x + cargoLen * 0.52, baseY + 4, pr.y - 0.45, 1.0, bodyH - 9, 0.8, seamMat);

      // Rear double cargo doors (-X): split seam, perimeter seam, handles, plate, step bumper
      vanBox(pr.x - 0.6, baseY + 3, cz - 0.6, 0.9, bodyH - 6, 1.2, seamMat);
      vanBox(pr.x - 0.5, baseY + bodyH - 4, pr.y + 4, 0.8, 1.0, pr.h - 8, seamMat);
      vanBox(pr.x - 0.5, baseY + 3.5, pr.y + 4, 0.8, 1.0, pr.h - 8, seamMat);
      vanBox(pr.x - 0.5, baseY + 3.5, pr.y + 4, 0.8, bodyH - 7, 1.0, seamMat);
      vanBox(pr.x - 0.5, baseY + 3.5, pr.y + pr.h - 5, 0.8, bodyH - 7, 1.0, seamMat);
      vanBox(pr.x - 1.1, baseY + 23, cz - 5.2, 1.0, 5.2, 1.6, hubMat);
      vanBox(pr.x - 1.1, baseY + 23, cz + 3.6, 1.0, 5.2, 1.6, hubMat);
      vanBox(pr.x - 1.0, baseY + 12, cz - 6.5, 0.9, 5.0, 13, plateMat);
      // Molded rear step bumper
      vanBox(pr.x - 4.2, baseY - 2.0, pr.y + 1, 5.5, 5.2, pr.h - 2, bumperMat);
      vanBox(pr.x - 4.4, baseY + 3.0, pr.y + 6, 4.2, 1.1, pr.h - 12, trimMat);

      // Front cab upper cabin & sloped hood (+X)
      const cabMidLen = Math.round(cabLen * 0.44);
      const hoodStart = cabStart + cabMidLen - 2;
      const hoodLen = pr.x + pr.w - hoodStart;
      // Cab main box (tapered roof slightly shorter than cargo roof)
      vanBox(cabStart, baseY, pr.y + 1, cabMidLen, bodyH - 2.5, pr.h - 2, hoodMat);
      vanBox(cabStart + 1, roofTop - 2.5, pr.y + 3.5, cabMidLen - 3, 2.5, pr.h - 7, roofMat);
      // Cab lower door section continuing smoothly under windshield
      vanBox(cabStart, baseY, pr.y + 1, cabLen * 0.62, 27, pr.h - 2, hoodMat);
      // Front engine hood block
      vanBox(hoodStart, baseY, pr.y + 2, hoodLen, 25.5, pr.h - 4, hoodMat);
      // Sloped hood deck lid
      addPart(
        "box",
        roofMat,
        hoodStart + hoodLen * 0.48,
        baseY + 26.8,
        cz,
        hoodLen * 0.96,
        3.2,
        pr.h - 6,
        0,
        0,
        -0.16
      );
      // Sloped front windshield (positive rz leans +Y top toward -X cab roof)
      addPart(
        "box",
        glassMatV,
        cabStart + cabMidLen + 4.2,
        baseY + 37.5,
        cz,
        2.6,
        25.5,
        pr.h - 10,
        0,
        0,
        0.54
      );
      // Windshield A-pillars (left/right frames)
      addPart("box", hoodMat, cabStart + cabMidLen + 4.6, baseY + 37.5, pr.y + 3.2, 3.6, 26.5, 3.8, 0, 0, 0.54);
      addPart("box", hoodMat, cabStart + cabMidLen + 4.6, baseY + 37.5, pr.y + pr.h - 3.2, 3.6, 26.5, 3.8, 0, 0, 0.54);

      // Cab side windows (-Z and +Z) + door handles
      vanBox(cabStart + 1.5, baseY + 28, pr.y + 0.1, cabMidLen + 2, 16.5, 1.4, glassMatV);
      vanBox(cabStart + 1.5, baseY + 28, pr.y + pr.h - 1.5, cabMidLen + 2, 16.5, 1.4, glassMatV);
      vanBox(cabStart + 3.5, baseY + 21, pr.y - 0.5, 4.2, 1.8, 1.0, hubMat);
      vanBox(cabStart + 3.5, baseY + 21, pr.y + pr.h - 0.5, 4.2, 1.8, 1.0, hubMat);
      // Side wing mirrors on slim stalks
      vanBox(cabStart + cabMidLen - 3, baseY + 29, pr.y - 3.5, 2.2, 2.0, 4.0, trimMat);
      vanBox(cabStart + cabMidLen - 4, baseY + 28, pr.y - 5.5, 3.8, 9.0, 2.2, bumperMat);
      vanBox(cabStart + cabMidLen - 3, baseY + 29, pr.y + pr.h - 0.5, 2.2, 2.0, 4.0, trimMat);
      vanBox(cabStart + cabMidLen - 4, baseY + 28, pr.y + pr.h + 3.3, 3.8, 9.0, 2.2, bumperMat);

      // Molded front bumper & slatted dark-steel radiator grille (+X)
      vanBox(pr.x + pr.w - 1.2, baseY - 2.0, pr.y + 1, 5.2, 7.2, pr.h - 2, bumperMat);
      vanBox(pr.x + pr.w - 0.5, baseY + 7.5, pr.y + 14, 1.8, 13.5, pr.h - 28, grilleMat);
      for (let gi = 0; gi < 3; gi++) {
        vanBox(pr.x + pr.w + 0.5, baseY + 9.5 + gi * 4.0, pr.y + 15.5, 1.0, 1.4, pr.h - 31, trimMat);
      }
      vanBox(pr.x + pr.w + 3.5, baseY - 0.5, cz - 6.5, 0.9, 4.6, 13, plateMat);

      // Headlights + amber corner turn signals (+X)
      vanBox(pr.x + pr.w - 0.2, baseY + 12, pr.y + 4.5, 1.6, 6.2, 8.2, headLightMat);
      vanBox(pr.x + pr.w - 0.2, baseY + 12, pr.y + pr.h - 12.7, 1.6, 6.2, 8.2, headLightMat);
      vanBox(pr.x + pr.w - 0.3, baseY + 12, pr.y + 2.0, 1.6, 6.2, 2.6, turnMat);
      vanBox(pr.x + pr.w - 0.3, baseY + 12, pr.y + pr.h - 4.6, 1.6, 6.2, 2.6, turnMat);

      // Rear vertical taillight housings + high-mount center brake light (-X)
      vanBox(pr.x - 1.4, baseY + 11, pr.y + 1.8, 1.4, 16, 4.2, tailMat);
      vanBox(pr.x - 1.4, baseY + 11, pr.y + pr.h - 6.0, 1.4, 16, 4.2, tailMat);
      vanBox(pr.x - 1.0, roofTop - 3.6, cz - 6, 1.2, 2.2, 12, tailMat);

      // Four tucked rubber tires with steel/alloy hubcaps & matte wheel arch trim
      const wheelXs = [pr.x + Math.round(pr.w * 0.19), pr.x + Math.round(pr.w * 0.80)];
      const wheelZs = [pr.y + 3.2, pr.y + pr.h - 3.2];
      for (const wx of wheelXs) {
        for (const wz of wheelZs) {
          const isLeft = wz < cz;
          addPart("cyl", rubberMat, wx, wheelR, wz, wheelR, wheelW, wheelR, Math.PI / 2, 0, 0);
          addPart("cyl", hubMat, wx, wheelR, wz + (isLeft ? -3.4 : 3.4), wheelR * 0.52, 1.4, wheelR * 0.52, Math.PI / 2, 0, 0);
          // Matte fender arch brow over each wheel well
          vanBox(wx - wheelR - 1.8, wheelR + wheelR - 0.2, isLeft ? pr.y - 0.9 : pr.y + pr.h - 0.7, (wheelR + 1.8) * 2, 2.8, 1.6, seamMat);
        }
      }

      // Low-profile roof rack (2 side rails + 2 crossbars) + compact amber strobe beacon
      vanBox(pr.x + 12, roofTop + 3.0, pr.y + 7, cargoLen - 24, 1.8, 2.0, trimMat);
      vanBox(pr.x + 12, roofTop + 3.0, pr.y + pr.h - 9, cargoLen - 24, 1.8, 2.0, trimMat);
      const bar1X = pr.x + 28;
      const bar2X = pr.x + cargoLen - 26;
      vanBox(bar1X, roofTop + 3.8, pr.y + 7, 3.0, 1.6, pr.h - 14, trimMat);
      vanBox(bar2X, roofTop + 3.8, pr.y + 7, 3.0, 1.6, pr.h - 14, trimMat);
      const beacon = new THREE.Mesh(unitBoxGeo, beaconMat);
      beacon.position.set(bar2X + 1.5, roofTop + 6.9, cz);
      beacon.scale.set(5.8, 2.8, 16);
      targetGroup.add(beacon);
      if (isWorld) vanBeacons.push({ mesh: beacon, phase: 0 });
      return { group: targetGroup, beacon };
    }

    // --- Shared Articulated Low-Poly Humanoid Rig (Texture/Color-Swap Ready) ---
    function toCssHex(val, fallback) {
      if (typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val)) return val.toLowerCase();
      if (typeof val === "number" && Number.isFinite(val)) {
        return `#${(val & 0xffffff).toString(16).padStart(6, "0")}`;
      }
      return fallback;
    }

    function normalizeHumanoidVariant(input, role) {
      if (input && typeof input === "object" && input.shirt && input.skin) {
        return {
          id: input.id || `${role}_${input.shirt}_${input.pants || "#1e293b"}`,
          skin: toCssHex(input.skin, "#e8be9e"),
          hair: toCssHex(input.hair || input.head, "#1e293b"),
          hat: toCssHex(input.hat || input.hair || input.head, "#0f172a"),
          shirt: toCssHex(input.shirt, "#1d4ed8"),
          shirtAccent: toCssHex(input.shirtAccent, "#f5b942"),
          shirtPattern: input.shirtPattern || (role === "cop" ? "uniform" : role === "player" ? "hoodie" : "casual"),
          pants: toCssHex(input.pants, "#1e293b"),
          shoes: toCssHex(input.shoes, "#0f172a"),
          belt: toCssHex(input.belt, "#0b0f17"),
          badge: toCssHex(input.badge, "#facc15"),
          backpack: toCssHex(input.backpack, "#44403c"),
          shortSleeve: Boolean(input.shortSleeve),
          shorts: Boolean(input.shorts)
        };
      }
      const pal = input || {};
      return {
        id: `${role}_legacy_${pal.body || 0}_${pal.head || 0}_${pal.shoes || 0}_${pal.backpack || 0}`,
        skin: "#e8be9e",
        hair: toCssHex(pal.head, "#1e293b"),
        hat: toCssHex(pal.head, "#0f172a"),
        shirt: toCssHex(pal.body, "#1d4ed8"),
        shirtAccent: role === "cop" ? "#facc15" : "#e2e8f0",
        shirtPattern: role === "cop" ? "uniform" : role === "player" ? "hoodie" : "casual",
        pants: toCssHex(pal.pants, "#1e293b"),
        shoes: toCssHex(pal.shoes, "#0f172a"),
        belt: "#0b0f17",
        badge: "#facc15",
        backpack: toCssHex(pal.backpack, "#44403c"),
        shortSleeve: false,
        shorts: false
      };
    }

    function makeHumanTorsoTex(v) {
      const key = `hum_torso_${v.shirt}_${v.shirtAccent}_${v.shirtPattern}_${v.belt}`;
      return makeCanvasTex(key, 64, (ctx, s) => {
        // Base fabric + subtle shading
        ctx.fillStyle = v.shirt;
        ctx.fillRect(0, 0, s, s);
        const shade = ctx.createLinearGradient(0, 0, 0, s);
        shade.addColorStop(0, "rgba(255,255,255,0.10)");
        shade.addColorStop(0.55, "rgba(0,0,0,0)");
        shade.addColorStop(1, "rgba(0,0,0,0.22)");
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, s, s);

        // Pattern centered at u=0.5 (x=32 -> +X chest front when mesh rotation.y = -PI/2)
        const cx = s / 2;
        if (v.shirtPattern === "uniform") {
          // Collar & button placket
          ctx.fillStyle = "rgba(0,0,0,0.28)";
          ctx.fillRect(cx - 1, 8, 2, 46);
          ctx.fillStyle = v.shirtAccent;
          ctx.fillRect(cx - 10, 0, 20, 6);
          ctx.fillRect(cx - 18, 2, 8, 3); // epaulettes
          ctx.fillRect(cx + 10, 2, 8, 3);
          // Chest pockets
          ctx.fillStyle = "rgba(0,0,0,0.24)";
          ctx.fillRect(cx - 11, 18, 8, 9);
          ctx.fillRect(cx + 3, 18, 8, 9);
          ctx.fillStyle = v.shirtAccent;
          ctx.fillRect(cx - 11, 18, 8, 2);
          ctx.fillRect(cx + 3, 18, 8, 2);
        } else if (v.shirtPattern === "apron") {
          ctx.fillStyle = v.shirtAccent;
          ctx.fillRect(cx - 12, 14, 24, 42);
          ctx.fillRect(cx - 9, 0, 3, 14);
          ctx.fillRect(cx + 6, 0, 3, 14);
          ctx.fillStyle = "rgba(0,0,0,0.18)";
          ctx.fillRect(cx - 9, 34, 18, 12);
        } else if (v.shirtPattern === "suit") {
          // Crisp inner shirt V & tie
          ctx.fillStyle = "#f1f5f9";
          ctx.beginPath();
          ctx.moveTo(cx - 7, 0);
          ctx.lineTo(cx + 7, 0);
          ctx.lineTo(cx, 26);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = v.shirtAccent;
          ctx.fillRect(cx - 2, 4, 4, 28);
          ctx.fillStyle = "rgba(0,0,0,0.26)";
          ctx.fillRect(cx - 1, 26, 2, 28);
        } else if (v.shirtPattern === "vest") {
          ctx.fillStyle = v.shirtAccent;
          ctx.fillRect(cx - 16, 4, 13, 50);
          ctx.fillRect(cx + 3, 4, 13, 50);
          ctx.fillStyle = "rgba(0,0,0,0.22)";
          ctx.fillRect(cx - 14, 30, 8, 10);
          ctx.fillRect(cx + 6, 30, 8, 10);
        } else if (v.shirtPattern === "workshirt") {
          ctx.fillStyle = v.shirtAccent;
          ctx.fillRect(0, 34, s, 5);
          ctx.fillRect(0, 44, s, 4);
          ctx.fillStyle = "rgba(255,255,255,0.65)";
          ctx.fillRect(cx - 11, 16, 9, 5);
        } else if (v.shirtPattern === "hoodie") {
          ctx.fillStyle = "rgba(0,0,0,0.18)";
          ctx.fillRect(cx - 11, 36, 22, 13);
          ctx.fillStyle = v.shirtAccent;
          ctx.fillRect(cx - 4, 4, 2, 15);
          ctx.fillRect(cx + 2, 4, 2, 15);
          ctx.fillStyle = "rgba(0,0,0,0.22)";
          ctx.fillRect(0, 50, s, 4);
        } else {
          // Casual crew neck + subtle chest band
          ctx.fillStyle = v.shirtAccent;
          ctx.fillRect(0, 22, s, 6);
          ctx.fillStyle = "rgba(0,0,0,0.18)";
          ctx.fillRect(cx - 7, 0, 14, 4);
        }

        // Waist belt band + front buckle
        ctx.fillStyle = v.belt;
        ctx.fillRect(0, s - 9, s, 9);
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(cx - 3, s - 8, 6, 7);
      });
    }

    function makeHumanPantsTex(v) {
      const key = `hum_pants_${v.pants}_${v.belt}`;
      return makeCanvasTex(key, 64, (ctx, s) => {
        ctx.fillStyle = v.pants;
        ctx.fillRect(0, 0, s, s);
        const shade = ctx.createLinearGradient(0, 0, 0, s);
        shade.addColorStop(0, "rgba(255,255,255,0.06)");
        shade.addColorStop(1, "rgba(0,0,0,0.24)");
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = v.belt;
        ctx.fillRect(0, 0, s, 8);
        ctx.fillStyle = "rgba(0,0,0,0.18)";
        ctx.fillRect(s * 0.24, 8, 2, s - 8);
        ctx.fillRect(s * 0.74, 8, 2, s - 8);
      });
    }

    function getHumanoidMaterials(v) {
      const torsoTex = makeHumanTorsoTex(v);
      const shirtHex = parseInt(v.shirt.slice(1), 16);
      const skinHex = parseInt(v.skin.slice(1), 16);
      const hairHex = parseInt(v.hair.slice(1), 16);
      const hatHex = parseInt(v.hat.slice(1), 16);
      const pantsHex = parseInt(v.pants.slice(1), 16);
      const shoeHex = parseInt(v.shoes.slice(1), 16);
      const beltHex = parseInt(v.belt.slice(1), 16);
      const badgeHex = parseInt(v.badge.slice(1), 16);
      const bagHex = parseInt(v.backpack.slice(1), 16);
      const sleeveMat = getSimpleMat(`hum_sleeve_${v.shirt}`, shirtHex);
      const skinMat = getSimpleMat(`hum_skin_${v.skin}`, skinHex);
      const pantsSolidMat = getSimpleMat(`hum_pants_solid_${v.pants}`, pantsHex);
      const pantsTex = v.shorts ? makeHumanPantsTex(v) : null;
      return {
        skinMat,
        hairMat: getSimpleMat(`hum_hair_${v.hair}`, hairHex),
        hatMat: getSimpleMat(`hum_hat_${v.hat}`, hatHex),
        torsoMat: getSimpleMat(`hum_torso_mat_${v.id}`, 0xffffff, { map: torsoTex }),
        sleeveMat,
        forearmMat: v.shortSleeve ? skinMat : sleeveMat,
        pantsMat: v.shorts
          ? getSimpleMat(`hum_pants_mat_${v.pants}_${v.belt}`, 0xffffff, { map: pantsTex })
          : pantsSolidMat,
        pantsSolidMat,
        shinMat: v.shorts ? skinMat : pantsSolidMat,
        shoeMat: getSimpleMat(`hum_shoe_${v.shoes}`, shoeHex),
        beltMat: getSimpleMat(`hum_belt_${v.belt}`, beltHex),
        badgeMat: getSimpleMat(`hum_badge_${v.badge}`, badgeHex),
        backpackMat: getSimpleMat(`hum_bag_${v.backpack}`, bagHex),
        eyeMat: getBasicMat("hum_eye", 0x0f172a),
        gunMat: getSimpleMat("pistol", 0x111827)
      };
    }

    function applyHumanoidVariant(fig, variantInput, role) {
      const v = normalizeHumanoidVariant(variantInput, role);
      if (fig.variantKey === v.id) return;
      const m = getHumanoidMaterials(v);
      const s = fig.materialSlots;
      if (!s) return;
      for (const mesh of s.skin) mesh.material = m.skinMat;
      for (const mesh of s.hair) mesh.material = m.hairMat;
      for (const mesh of s.hat) mesh.material = m.hatMat;
      for (const mesh of s.torso) mesh.material = m.torsoMat;
      for (const mesh of s.sleeve) mesh.material = m.sleeveMat;
      for (const mesh of s.forearm) mesh.material = m.forearmMat;
      for (const mesh of s.pants) mesh.material = m.pantsMat;
      for (const mesh of s.pantsSolid) mesh.material = m.pantsSolidMat;
      for (const mesh of s.shin) mesh.material = m.shinMat;
      for (const mesh of s.shoes) mesh.material = m.shoeMat;
      for (const mesh of s.belt) mesh.material = m.beltMat;
      for (const mesh of s.badge) mesh.material = m.badgeMat;
      for (const mesh of s.backpack) mesh.material = m.backpackMat;
      fig.variantKey = v.id;
    }

    function createLowPolyHuman(paletteOrVariant, role) {
      const v = normalizeHumanoidVariant(paletteOrVariant, role);
      const m = getHumanoidMaterials(v);
      const slots = {
        skin: [], hair: [], hat: [], torso: [], sleeve: [], forearm: [],
        pants: [], pantsSolid: [], shin: [], shoes: [], belt: [], badge: [], backpack: []
      };
      const track = (arr, mesh) => {
        arr.push(mesh);
        return mesh;
      };

      const root = new THREE.Group();
      const bodyPivot = new THREE.Group();
      root.add(bodyPivot);

      // Pelvis bridging hips & lower torso
      const pelvis = track(slots.pantsSolid, new THREE.Mesh(humanTorsoGeo, m.pantsSolidMat));
      pelvis.name = `${role}_pelvis`;
      pelvis.position.set(0, 23.0, 0);
      pelvis.scale.set(4.5, 4.0, 7.6);
      bodyPivot.add(pelvis);

      // Legs: Hip -> Thigh -> Knee pivot -> Shin -> Shoe (solid uniform pants unless v.shorts)
      function buildLeg(zOffset) {
        const legTag = zOffset < 0 ? "L" : "R";
        const leg = new THREE.Group();
        leg.name = `${role}_leg${legTag}`;
        leg.position.set(0, 23.0, zOffset);

        const hipJoint = track(slots.pantsSolid, new THREE.Mesh(humanJointGeo, m.pantsSolidMat));
        hipJoint.name = `${role}_hipJoint${legTag}`;
        hipJoint.scale.set(2.15, 2.05, 2.1);
        leg.add(hipJoint);

        const thigh = track(slots.pantsSolid, new THREE.Mesh(humanLimbGeo, m.pantsSolidMat));
        thigh.name = `${role}_thigh${legTag}`;
        thigh.position.set(0, -5.2, 0);
        thigh.scale.set(3.0, 11.6, 2.95);
        leg.add(thigh);

        const knee = new THREE.Group();
        knee.name = `${role}_knee${legTag}`;
        knee.position.set(0, -11.2, 0);
        leg.add(knee);

        const kneeJoint = track(slots.shin, new THREE.Mesh(humanJointGeo, m.shinMat));
        kneeJoint.name = `${role}_kneeJoint${legTag}`;
        kneeJoint.scale.set(1.90, 1.82, 1.86);
        knee.add(kneeJoint);

        const shin = track(slots.shin, new THREE.Mesh(humanLimbGeo, m.shinMat));
        shin.name = `${role}_shin${legTag}`;
        shin.position.set(0, -4.6, 0);
        shin.scale.set(2.65, 10.6, 2.6);
        knee.add(shin);

        const footGeo = zOffset < 0 ? humanFootGeoL : humanFootGeoR;
        const shoe = track(slots.shoes, new THREE.Mesh(footGeo, m.shoeMat));
        shoe.position.set(0, -11.8, 0);
        knee.add(shoe);

        bodyPivot.add(leg);
        return { leg, knee };
      }
      const { leg: legL, knee: kneeL } = buildLeg(-3.7);
      const { leg: legR, knee: kneeR } = buildLeg(3.7);

      // Torso group (faces +X locally)
      const torsoGroup = new THREE.Group();
      torsoGroup.position.set(0, 24.0, 0);
      bodyPivot.add(torsoGroup);

      const torsoMesh = track(slots.torso, new THREE.Mesh(humanTorsoGeo, m.torsoMat));
      torsoMesh.position.set(0, 7.7, 0);
      torsoMesh.rotation.y = -Math.PI / 2; // Align u=0.5 front texture to +X
      torsoMesh.scale.set(8.2, 15.4, 5.4);
      torsoGroup.add(torsoMesh);

      // Tapered upper torso / shoulder slope joining torso rim smoothly into the neck base
      const shoulderSlope = track(slots.sleeve, new THREE.Mesh(humanShoulderSlopeGeo, m.sleeveMat));
      shoulderSlope.position.set(0, 16.85, 0);
      shoulderSlope.rotation.y = -Math.PI / 2;
      shoulderSlope.scale.set(8.2, 3.1, 5.4);
      torsoGroup.add(shoulderSlope);

      const neckMesh = track(slots.skin, new THREE.Mesh(humanNeckGeo, m.skinMat));
      neckMesh.position.set(0.25, 19.6, 0);
      neckMesh.scale.set(2.55, 4.6, 2.45);
      torsoGroup.add(neckMesh);

      // Rounded/faceted low-poly head
      const headGroup = new THREE.Group();
      headGroup.position.set(0.4, 23.4, 0);
      torsoGroup.add(headGroup);

      const headIsMasked = role === "player";
      const headMesh = track(headIsMasked ? slots.hair : slots.skin, new THREE.Mesh(lowPolySphereGeo, headIsMasked ? m.hairMat : m.skinMat));
      headMesh.scale.set(4.8, 5.5, 4.5);
      headGroup.add(headMesh);

      if (headIsMasked) {
        const eyeSlit = track(slots.skin, new THREE.Mesh(humanMaskSlitGeo, m.skinMat));
        eyeSlit.position.set(0, 0.65, 0);
        eyeSlit.scale.set(4.86, 1.65, 4.56);
        headGroup.add(eyeSlit);
      }

      // Flush curved low-profile eyes facing +X
      const eyeX = headIsMasked ? 4.54 : 4.44;
      const eyeL = new THREE.Mesh(humanEyeGeo, m.eyeMat);
      eyeL.position.set(eyeX, 0.65, -1.62);
      eyeL.scale.set(1.0, 0.72, 0.66);
      eyeL.rotation.set(0, 0.34, 0.08);
      headGroup.add(eyeL);
      const eyeR = new THREE.Mesh(humanEyeGeo, m.eyeMat);
      eyeR.position.set(eyeX, 0.65, 1.62);
      eyeR.scale.set(1.0, 0.72, 0.66);
      eyeR.rotation.set(0, -0.34, 0.08);
      headGroup.add(eyeR);

      // Arms: Shoulder -> Upper arm -> Elbow pivot -> Forearm -> Hand
      function buildArm(zOffset) {
        const armTag = zOffset < 0 ? "L" : "R";
        const arm = new THREE.Group();
        arm.name = `${role}_arm${armTag}`;
        arm.position.set(0, 15.2, zOffset);

        const shoulderCap = track(slots.sleeve, new THREE.Mesh(humanShoulderCapGeo, m.sleeveMat));
        shoulderCap.name = `${role}_shoulderCap${armTag}`;
        shoulderCap.position.set(0, -0.05, 0);
        shoulderCap.scale.set(2.22, 1.55, 2.22);
        arm.add(shoulderCap);

        const upperArm = track(slots.sleeve, new THREE.Mesh(humanLimbGeo, m.sleeveMat));
        upperArm.name = `${role}_upperArm${armTag}`;
        upperArm.position.set(0, -4.1, 0);
        upperArm.scale.set(2.22, 8.2, 2.22);
        arm.add(upperArm);

        const elbow = new THREE.Group();
        elbow.name = `${role}_elbow${armTag}`;
        elbow.position.set(0, -8.2, 0);
        arm.add(elbow);

        const elbowJoint = track(slots.forearm, new THREE.Mesh(humanJointGeo, m.forearmMat));
        elbowJoint.name = `${role}_elbowJoint${armTag}`;
        elbowJoint.scale.set(1.50, 1.46, 1.48);
        elbow.add(elbowJoint);

        const forearm = track(slots.forearm, new THREE.Mesh(humanLimbGeo, m.forearmMat));
        forearm.name = `${role}_forearm${armTag}`;
        forearm.position.set(0, -3.4, 0);
        forearm.scale.set(1.95, 8.0, 1.92);
        elbow.add(forearm);

        const hand = track(slots.skin, new THREE.Mesh(lowPolySphereGeo, m.skinMat));
        hand.name = `${role}_hand${armTag}`;
        hand.position.set(0.2, -8.0, 0);
        hand.scale.set(1.65, 1.85, 1.45);
        elbow.add(hand);

        torsoGroup.add(arm);
        return { arm, elbow };
      }
      const { arm: armL, elbow: elbowL } = buildArm(-7.75);
      const { arm: armR, elbow: elbowR } = buildArm(7.75);

      let gunMesh = null;
      let batonMesh = null;
      let phoneMesh = null;
      let sirenL = null;
      let sirenR = null;

      function attachNightstick(elbowPivot) {
        const g = new THREE.Group();
        g.name = "cop_batonGroup";
        g.position.set(0.35, -8.4, 0.2);
        const batonMat = getSimpleMat("copBaton", 0x111827);
        const gripMat = getSimpleMat("copBatonGrip", 0x1f2937);
        // Handle held in fist, long matte-black shaft extending along local -Y (forward when arm raised)
        const handle = new THREE.Mesh(unitCylGeo, gripMat);
        handle.name = "cop_batonHandle";
        handle.position.set(0, -1.5, 0);
        handle.scale.set(1.05, 5.4, 1.05);
        g.add(handle);
        const collar = new THREE.Mesh(unitCylGeo, gripMat);
        collar.name = "cop_batonCollar";
        collar.position.set(0, -4.4, 0);
        collar.scale.set(1.35, 1.2, 1.35);
        g.add(collar);
        const shaft = new THREE.Mesh(unitCylGeo, batonMat);
        shaft.name = "cop_batonShaft";
        shaft.position.set(0, -10.5, 0);
        shaft.scale.set(0.95, 12.6, 0.95);
        g.add(shaft);
        const sideHandle = new THREE.Mesh(unitCylGeo, gripMat);
        sideHandle.name = "cop_batonSideHandle";
        sideHandle.position.set(-1.7, -4.2, 0);
        sideHandle.rotation.z = Math.PI / 2;
        sideHandle.scale.set(0.75, 3.8, 0.75);
        g.add(sideHandle);
        g.visible = false;
        elbowPivot.add(g);
        return g;
      }

      function attachPistol(elbowPivot) {
        const g = new THREE.Group();
        g.position.set(0.4, -8.2, 0);
        // When arm is raised ~PI/2 around +Z, local -Y points forward (+X) and local -X points down (-Y)
        const grip = new THREE.Mesh(unitBoxGeo, m.gunMat);
        grip.position.set(-1.2, -0.4, 0);
        grip.scale.set(3.4, 1.9, 1.5);
        g.add(grip);
        const slide = new THREE.Mesh(unitBoxGeo, m.gunMat);
        slide.position.set(1.2, -2.5, 0);
        slide.scale.set(1.8, 6.8, 1.5);
        g.add(slide);
        g.visible = false;
        elbowPivot.add(g);
        return g;
      }

      if (role === "cop") {
        // Police peaked cap + dark visor + cap emblem + chest badge + duty buckle + pistol + shoulder sirens
        const capCrown = track(slots.hat, new THREE.Mesh(domeCapGeo, m.hatMat));
        capCrown.position.set(0.1, 3.2, 0);
        capCrown.scale.set(5.35, 3.2, 5.1);
        headGroup.add(capCrown);

        const capBand = track(slots.hat, new THREE.Mesh(unitBoxGeo, m.hatMat));
        capBand.position.set(0.2, 3.1, 0);
        capBand.scale.set(10.0, 1.6, 9.6);
        headGroup.add(capBand);

        const visor = new THREE.Mesh(unitBoxGeo, getSimpleMat("copVisor", 0x020617));
        visor.position.set(5.8, 2.7, 0);
        visor.scale.set(4.0, 0.9, 8.6);
        visor.rotation.z = -0.18;
        headGroup.add(visor);

        const capEmblem = track(slots.badge, new THREE.Mesh(unitOctGeo, m.badgeMat));
        capEmblem.position.set(5.2, 4.3, 0);
        capEmblem.scale.set(0.6, 1.1, 0.9);
        headGroup.add(capEmblem);

        const badge = track(slots.badge, new THREE.Mesh(unitBoxGeo, m.badgeMat));
        badge.position.set(5.0, 12.2, 3.1);
        badge.scale.set(0.8, 2.6, 2.1);
        torsoGroup.add(badge);

        const buckle = track(slots.badge, new THREE.Mesh(unitBoxGeo, m.badgeMat));
        buckle.position.set(4.5, 1.2, 0);
        buckle.scale.set(0.7, 1.6, 2.6);
        torsoGroup.add(buckle);

        gunMesh = attachPistol(elbowR);
        batonMesh = attachNightstick(elbowR);

        sirenL = new THREE.Mesh(lowPolySphereGeo, getBasicMat("sirenR", 0xef4444));
        sirenL.position.set(0, 19.8, -7.8);
        sirenL.scale.set(2.3, 2.3, 2.3);
        sirenL.visible = false;
        torsoGroup.add(sirenL);

        sirenR = new THREE.Mesh(lowPolySphereGeo, getBasicMat("sirenB", 0x3b82f6));
        sirenR.position.set(0, 19.8, 7.8);
        sirenR.scale.set(2.3, 2.3, 2.3);
        sirenR.visible = false;
        torsoGroup.add(sirenR);
      } else if (role === "civ") {
        // Layered low-poly hair dome + back hair block
        const hairDome = track(slots.hair, new THREE.Mesh(domeCapGeo, m.hairMat));
        hairDome.position.set(-0.35, 1.8, 0);
        hairDome.scale.set(5.1, 4.2, 4.85);
        hairDome.rotation.z = 0.22;
        headGroup.add(hairDome);

        const hairBack = track(slots.hair, new THREE.Mesh(lowPolySphereGeo, m.hairMat));
        hairBack.position.set(-2.5, 0.2, 0);
        hairBack.scale.set(2.8, 4.0, 4.15);
        headGroup.add(hairBack);

        phoneMesh = new THREE.Mesh(unitBoxGeo, getBasicMat("civPhone", 0x38bdf8));
        phoneMesh.position.set(1.2, -8.3, -0.8);
        phoneMesh.scale.set(1.5, 4.0, 2.5);
        phoneMesh.visible = false;
        elbowR.add(phoneMesh);
      } else if (role === "player") {
        // Snug beanie/balaclava top + contoured heist backpack + shoulder straps + optional pistol
        const beanie = track(slots.hair, new THREE.Mesh(domeCapGeo, m.hairMat));
        beanie.position.set(-0.1, 2.4, 0);
        beanie.scale.set(5.0, 3.6, 4.75);
        headGroup.add(beanie);

        const bagMain = track(slots.backpack, new THREE.Mesh(unitBoxGeo, m.backpackMat));
        bagMain.position.set(-6.4, 9.5, 0);
        bagMain.scale.set(5.2, 13.5, 10.6);
        torsoGroup.add(bagMain);

        const bagFlap = track(slots.backpack, new THREE.Mesh(unitBoxGeo, m.backpackMat));
        bagFlap.position.set(-6.9, 15.2, 0);
        bagFlap.scale.set(5.8, 3.4, 11.2);
        torsoGroup.add(bagFlap);

        const strapL = track(slots.belt, new THREE.Mesh(unitBoxGeo, m.beltMat));
        strapL.position.set(-0.2, 11.2, -4.6);
        strapL.scale.set(9.4, 11.5, 1.4);
        torsoGroup.add(strapL);

        const strapR = track(slots.belt, new THREE.Mesh(unitBoxGeo, m.beltMat));
        strapR.position.set(-0.2, 11.2, 4.6);
        strapR.scale.set(9.4, 11.5, 1.4);
        torsoGroup.add(strapR);

        gunMesh = attachPistol(elbowR);
      }

      return {
        root,
        bodyPivot,
        torsoGroup,
        headGroup,
        legL,
        legR,
        kneeL,
        kneeR,
        armL,
        armR,
        elbowL,
        elbowR,
        gunMesh,
        batonMesh,
        phoneMesh,
        sirenL,
        sirenR,
        materialSlots: slots,
        variantKey: v.id
      };
    }

    function animateHuman(fig, entity, role, time, groundY = 0) {
      fig.root.position.set(entity.x, groundY, entity.y);
      fig.root.rotation.y = -entity.angle;

      // Reset secondary pose rotations each frame
      fig.armL.rotation.set(0, 0, 0);
      fig.armR.rotation.set(0, 0, 0);
      fig.elbowL.rotation.set(0, 0, 0);
      fig.elbowR.rotation.set(0, 0, 0);
      fig.kneeL.rotation.set(0, 0, 0);
      fig.kneeR.rotation.set(0, 0, 0);
      fig.torsoGroup.rotation.set(0, 0, 0);
      fig.headGroup.rotation.set(0, 0, 0);

      const isDown = Boolean(entity.dead) || (entity.knockoutTimer && entity.knockoutTimer > 0);
      if (isDown) {
        fig.bodyPivot.rotation.set(0, 0, Math.PI / 2);
        fig.bodyPivot.position.set(0, 6.2, 0);
        fig.legL.rotation.z = 0.14;
        fig.legR.rotation.z = -0.08;
        fig.kneeL.rotation.z = -0.35;
        fig.kneeR.rotation.z = -0.18;
        fig.armL.rotation.z = 0.35;
        fig.armR.rotation.z = -0.25;
        fig.elbowL.rotation.z = 0.45;
        fig.elbowR.rotation.z = 0.30;
        if (fig.gunMesh) fig.gunMesh.visible = false;
        if (fig.batonMesh) fig.batonMesh.visible = false;
        if (fig.phoneMesh) fig.phoneMesh.visible = false;
        if (fig.sirenL) fig.sirenL.visible = false;
        if (fig.sirenR) fig.sirenR.visible = false;
        return;
      }

      const amp = Math.min(1.25, entity.strideAmp || 0);
      const phase = entity.walkPhase || 0;
      const isFast = Boolean(entity.sprinting) || entity.aiState === "fleeing" || (role === "cop" && entity.state === "chase") || amp > 0.95;

      fig.bodyPivot.rotation.set(0, 0, 0);
      fig.bodyPivot.position.set(0, Math.abs(Math.sin(phase)) * amp * (isFast ? 1.8 : 1.0), 0);
      fig.torsoGroup.rotation.z = -amp * (isFast ? 0.12 : 0.05);

      const swing = Math.sin(phase) * amp * (isFast ? 0.62 : 0.48);
      fig.legL.rotation.z = swing;
      fig.legR.rotation.z = -swing;
      // Negative knee rotation.z flexes shin backward (-X)
      fig.kneeL.rotation.z = -(0.05 + amp * (isFast ? 0.80 : 0.52) * Math.max(0, Math.sin(phase - 0.85)));
      fig.kneeR.rotation.z = -(0.05 + amp * (isFast ? 0.80 : 0.52) * Math.max(0, Math.sin(phase + Math.PI - 0.85)));

      // Positive elbow rotation.z bends forearm forward/upward (+X)
      const armBaseSwing = swing * (isFast ? 0.88 : 0.68);
      fig.armL.rotation.z = -armBaseSwing;
      fig.armR.rotation.z = armBaseSwing;
      fig.elbowL.rotation.z = 0.18 + amp * (isFast ? 0.68 : 0.34) + Math.max(0, -Math.sin(phase)) * amp * 0.24;
      fig.elbowR.rotation.z = 0.18 + amp * (isFast ? 0.68 : 0.34) + Math.max(0, Math.sin(phase)) * amp * 0.24;

      if (role === "cop") {
        const aiming = Boolean(entity.aiming);
        const nsState = entity.nightstickState || "idle";
        const batonActive = !aiming && (Boolean(entity.hasNightstickDrawn) || nsState === "windup" || nsState === "swing");
        if (aiming) {
          fig.armR.rotation.z = 1.38;
          fig.elbowR.rotation.z = 0.19;
          fig.armR.rotation.y = 0.22;
          fig.armL.rotation.z = 1.24;
          fig.elbowL.rotation.z = 0.36;
          fig.armL.rotation.y = -0.34;
        } else if (batonActive) {
          const tmr = entity.nightstickTimer != null ? entity.nightstickTimer : 0;
          if (nsState === "windup") {
            const u = Math.max(0, Math.min(1, 1 - tmr / 0.35));
            // Clearly raised right arm overhead/back telegraphing the nightstick strike
            fig.armR.rotation.z = 1.65 + u * 0.95;
            fig.armR.rotation.x = -0.35 * u;
            fig.elbowR.rotation.z = 0.65 + u * 0.55;
            fig.torsoGroup.rotation.y = -0.28 * u;
            fig.armL.rotation.z = 0.55;
            fig.elbowL.rotation.z = 0.65;
          } else if (nsState === "swing") {
            const u = Math.max(0, Math.min(1, 1 - tmr / 0.22));
            // Fast diagonal downward strike
            fig.armR.rotation.z = 2.6 - u * 2.2;
            fig.armR.rotation.x = -0.35 + u * 0.65;
            fig.elbowR.rotation.z = 1.15 - u * 0.85;
            fig.torsoGroup.rotation.y = -0.28 + u * 0.62;
            fig.armL.rotation.z = 0.32;
            fig.elbowL.rotation.z = 0.45;
          } else {
            // Ready-carry stance while closing into melee range
            fig.armR.rotation.z = 0.62 + armBaseSwing * 0.38;
            fig.elbowR.rotation.z = 0.68;
          }
        }
        if (fig.gunMesh) fig.gunMesh.visible = aiming;
        if (fig.batonMesh) fig.batonMesh.visible = batonActive;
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
          fig.armR.rotation.z = 0.85;
          fig.elbowR.rotation.z = 1.25;
          fig.armR.rotation.y = -0.22;
          fig.armL.rotation.z = 0.22;
          fig.elbowL.rotation.z = 0.45;
          if (fig.phoneMesh) fig.phoneMesh.visible = true;
        } else if (entity.aiState === "startled") {
          fig.armL.rotation.z = 1.15;
          fig.armR.rotation.z = 1.15;
          fig.elbowL.rotation.z = 1.10;
          fig.elbowR.rotation.z = 1.10;
          fig.torsoGroup.rotation.z = 0.08;
          fig.headGroup.rotation.z = -0.10;
          if (fig.phoneMesh) fig.phoneMesh.visible = false;
        } else if (entity.scaredTimer > 0) {
          const tremor = Math.sin((time || 0) * 14 + (entity.x || 0) * 0.1) * 0.06;
          fig.armL.rotation.z = 2.05 + tremor;
          fig.armR.rotation.z = 2.05 - tremor;
          fig.elbowL.rotation.z = 0.72;
          fig.elbowR.rotation.z = 0.72;
          fig.kneeL.rotation.z = -0.22;
          fig.kneeR.rotation.z = -0.22;
          fig.headGroup.rotation.z = -0.12;
          if (fig.phoneMesh) fig.phoneMesh.visible = false;
        } else {
          if (fig.phoneMesh) fig.phoneMesh.visible = false;
        }
      } else if (role === "player") {
        const aiming = Boolean(entity.aiming);
        if (aiming) {
          fig.armR.rotation.z = 1.38;
          fig.elbowR.rotation.z = 0.19;
          fig.armR.rotation.y = 0.22;
          fig.armL.rotation.z = 1.24;
          fig.elbowL.rotation.z = 0.36;
          fig.armL.rotation.y = -0.34;
        }
        if (fig.gunMesh) fig.gunMesh.visible = aiming;
      }
    }

    // --- First-person arm & pistol viewmodel attached to camera ---
    const viewmodel = new THREE.Group();
    const vmSleeveMat = new THREE.MeshStandardMaterial({ color: 0xf5b942, roughness: 0.88 });
    const vmHandMat = new THREE.MeshStandardMaterial({ color: 0xe8be9e, roughness: 0.88 });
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

    // --- First-person action sleeve & cuff materials (dark jacket, decoupled from player shirt tint) ---
    const vmJacketMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 });
    const vmCuffMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
    const _sleeveZ = new THREE.Vector3(0, 0, 1);
    function addAnchoredSleeve(parent, dirX, dirY, dirZ, length, width, height) {
      const dir = new THREE.Vector3(dirX, dirY, dirZ).normalize();
      const mesh = new THREE.Mesh(unitBoxGeo, vmJacketMat);
      mesh.scale.set(width, height, length);
      mesh.quaternion.setFromUnitVectors(_sleeveZ, dir);
      mesh.position.copy(dir).multiplyScalar(length * 0.5);
      parent.add(mesh);
      return mesh;
    }

    // --- First-person karate-chop melee rig (V knockout, origin = wrist) ---
    const vmChopGroup = new THREE.Group();
    addAnchoredSleeve(vmChopGroup, 0.58, -0.68, 0.45, 14.0, 1.35, 1.45);
    const vmChopCuff = new THREE.Mesh(unitBoxGeo, vmCuffMat);
    vmChopCuff.position.set(0.08, -0.08, 0.35);
    vmChopCuff.scale.set(1.15, 1.45, 0.75);
    vmChopGroup.add(vmChopCuff);
    // Flat knife-edge blade hand (palm inward, pinky edge leading down)
    const vmChopPalm = new THREE.Mesh(unitBoxGeo, vmHandMat);
    vmChopPalm.position.set(0.0, 0.05, -1.15);
    vmChopPalm.scale.set(0.62, 1.85, 2.35);
    vmChopGroup.add(vmChopPalm);
    const vmChopFingers = new THREE.Mesh(unitBoxGeo, vmHandMat);
    vmChopFingers.position.set(0.0, 0.12, -2.95);
    vmChopFingers.scale.set(0.48, 1.55, 1.65);
    vmChopGroup.add(vmChopFingers);
    const vmChopThumb = new THREE.Mesh(unitBoxGeo, vmHandMat);
    vmChopThumb.position.set(-0.22, 1.05, -1.15);
    vmChopThumb.scale.set(0.52, 0.62, 1.35);
    vmChopThumb.rotation.x = 0.25;
    vmChopGroup.add(vmChopThumb);
    vmChopGroup.visible = false;
    camera.add(vmChopGroup);

    // --- First-person dual stealing/rummaging hands rig (Hold E on loot/search/safe/lockpick, origin = wrist) ---
    const vmStealGroup = new THREE.Group();
    function buildStealHand(sideSign) {
      const hg = new THREE.Group();
      addAnchoredSleeve(hg, sideSign * 0.50, -0.72, 0.48, 13.0, 1.35, 1.25);
      const cuff = new THREE.Mesh(unitBoxGeo, vmCuffMat);
      cuff.position.set(sideSign * 0.06, -0.08, 0.30);
      cuff.scale.set(1.45, 1.15, 0.70);
      hg.add(cuff);
      const wrist = new THREE.Mesh(unitBoxGeo, vmHandMat);
      wrist.position.set(0, -0.05, -1.0);
      wrist.scale.set(1.55, 0.85, 1.95);
      hg.add(wrist);
      // Cupped grabbing fingers curving slightly downward
      const fingers = new THREE.Mesh(unitBoxGeo, vmHandMat);
      fingers.position.set(0, -0.35, -2.35);
      fingers.scale.set(1.42, 0.62, 1.55);
      fingers.rotation.x = 0.42;
      hg.add(fingers);
      const thumb = new THREE.Mesh(unitBoxGeo, vmHandMat);
      thumb.position.set(-sideSign * 0.78, -0.22, -1.15);
      thumb.scale.set(0.52, 0.55, 1.25);
      thumb.rotation.y = sideSign * 0.35;
      hg.add(thumb);
      return hg;
    }
    const vmStealL = buildStealHand(-1);
    const vmStealR = buildStealHand(1);
    vmStealGroup.add(vmStealL, vmStealR);
    vmStealGroup.visible = false;
    camera.add(vmStealGroup);
    let vmStealBlend = 0;

    // --- Dynamic entity registries ---
    const copMeshes = new Map();
    const cruiserMeshes = new Map();
    const civMeshes = new Map();
    const roamingCivMeshes = new Map();
    let roamingShadowIm = null;
    let roamingAnimFrame = 0;
    const ROAMING_SHADOW_CAP = 32;
    const CRUISER_SHADOW_CAP = 8;
    const TOTAL_SHADOW_CAP = ROAMING_SHADOW_CAP + CRUISER_SHADOW_CAP;
    const roamingCivCullStats = { total: 0, visible: 0, culled: 0, throttled: 0 };
    const cruiserCullStats = { total: 0, visible: 0, culled: 0, drawCallsPerCruiser: 0 };
    const _cullFrustum = new THREE.Frustum();
    const _cullProjScreen = new THREE.Matrix4();
    const _cullSphere = new THREE.Sphere();
    const _shadowMat4 = new THREE.Matrix4();
    const _shadowPos = new THREE.Vector3();
    const _shadowScale = new THREE.Vector3(22, 22, 1);
    const _shadowQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    const _cruiserShadowScale = new THREE.Vector3(154, 70, 1);
    const _cruiserShadowQuat = new THREE.Quaternion();
    const _cruiserYawQuat = new THREE.Quaternion();
    const _yAxis = new THREE.Vector3(0, 1, 0);
    const _wheelMat4 = new THREE.Matrix4();
    const _wheelPos = new THREE.Vector3();
    const _wheelEuler = new THREE.Euler(0, 0, 0, "YXZ");
    const _wheelQuat = new THREE.Quaternion();
    const _unitScale = new THREE.Vector3(1, 1, 1);

    // Shared vertex-colored procedural Police Patrol Cruiser geometries (7 day / 8 night draw calls per cruiser)
    let cruiserSharedAssets = null;
    function mergeColoredParts(parts) {
      const posArr = [];
      const normArr = [];
      const colArr = [];
      const tmpV = new THREE.Vector3();
      const tmpN = new THREE.Vector3();
      const tmpM = new THREE.Matrix4();
      const tmpNM = new THREE.Matrix3();
      const tmpQ = new THREE.Quaternion();
      const tmpE = new THREE.Euler();
      const tmpP = new THREE.Vector3();
      const tmpS = new THREE.Vector3();
      const tmpC = new THREE.Color();

      for (let i = 0; i < parts.length; i++) {
        const pt = parts[i];
        const srcGeo = pt.geo || unitBoxGeo;
        const pAttr = srcGeo.attributes.position;
        const nAttr = srcGeo.attributes.normal;
        const idx = srcGeo.index;
        tmpP.set(pt.px || 0, pt.py || 0, pt.pz || 0);
        tmpE.set(pt.rx || 0, pt.ry || 0, pt.rz || 0);
        tmpQ.setFromEuler(tmpE);
        tmpS.set(pt.sx != null ? pt.sx : 1, pt.sy != null ? pt.sy : 1, pt.sz != null ? pt.sz : 1);
        tmpM.compose(tmpP, tmpQ, tmpS);
        tmpNM.getNormalMatrix(tmpM);
        tmpC.setHex(pt.color != null ? pt.color : 0xffffff);

        const count = idx ? idx.count : pAttr.count;
        for (let k = 0; k < count; k++) {
          const vi = idx ? idx.getX(k) : k;
          tmpV.fromBufferAttribute(pAttr, vi).applyMatrix4(tmpM);
          posArr.push(tmpV.x, tmpV.y, tmpV.z);
          if (nAttr) {
            tmpN.fromBufferAttribute(nAttr, vi).applyMatrix3(tmpNM).normalize();
            normArr.push(tmpN.x, tmpN.y, tmpN.z);
          } else {
            normArr.push(0, 1, 0);
          }
          colArr.push(tmpC.r, tmpC.g, tmpC.b);
        }
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute("position", new THREE.Float32BufferAttribute(posArr, 3));
      out.setAttribute("normal", new THREE.Float32BufferAttribute(normArr, 3));
      out.setAttribute("color", new THREE.Float32BufferAttribute(colArr, 3));
      out.computeBoundingSphere();
      return out;
    }

    function ensureCruiserSharedAssets() {
      if (cruiserSharedAssets) return cruiserSharedAssets;
      const BLK = 0x161b24;
      const BLK_DEEP = 0x0e1218;
      const WHT = 0xe8edf4;
      const WHT_ROOF = 0xf1f5f9;
      const TRIM = 0x2f3744;
      const SLV = 0x9aa6b6;
      const GRILLE = 0x10141b;
      const PLATE = 0xdbe2eb;
      const GOLD = 0xf5b942;

      const box = (px, py, pz, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) => ({
        geo: unitBoxGeo, px, py, pz, sx, sy, sz, color, rx, ry, rz
      });
      const cyl = (px, py, pz, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) => ({
        geo: unitCylGeo, px, py, pz, sx, sy, sz, color, rx, ry, rz
      });

      // Local space: +X forward (-72..+72 = 144u), Z width (-31..+31 = 62u), ground y=0
      const bodyGeo = mergeColoredParts([
        // Lower rocker chassis & underbody skirt
        box(0, 10.5, 0, 138, 5, 58, BLK_DEEP),
        // Classic black-and-white interceptor body sections: rear black, middle white doors, front black hood/fenders
        box(-46, 20.5, 0, 48, 17, 60, BLK),
        box(0, 20.5, 0, 46, 17, 60.4, WHT),
        box(46, 20.0, 0, 48, 16, 60, BLK),
        // Subtle sloped hood & trunk lids
        box(48, 28.4, 0, 40, 2.2, 54, BLK, 0, 0, -0.055),
        box(-49, 29.0, 0, 38, 2.2, 54, BLK, 0, 0, 0.045),
        // Side beltline trim & crisp police door accent stripe + badge emblem
        box(0, 21.5, -30.5, 134, 1.4, 0.9, TRIM),
        box(0, 21.5, 30.5, 134, 1.4, 0.9, TRIM),
        box(0, 16.5, -30.55, 44, 1.6, 0.8, GOLD),
        box(0, 16.5, 30.55, 44, 1.6, 0.8, GOLD),
        box(2, 23.8, -30.65, 6, 4.2, 0.8, GOLD),
        box(2, 23.8, 30.65, 6, 4.2, 0.8, GOLD),
        // White cabin greenhouse roof & pillars
        box(-4, 46.8, 0, 56, 3.6, 52, WHT_ROOF),
        box(-4, 38.0, 0, 52, 16, 48, WHT), // inner solid core to prevent see-through gaps
        // Sloped front A-pillars & rear C-pillars
        box(26.5, 37.8, -23.5, 3.8, 20.5, 3.8, WHT, 0, 0, 0.44),
        box(26.5, 37.8, 23.5, 3.8, 20.5, 3.8, WHT, 0, 0, 0.44),
        box(-34.5, 38.2, -23.5, 4.4, 20.5, 4.2, WHT, 0, 0, -0.46),
        box(-34.5, 38.2, 23.5, 4.4, 20.5, 4.2, WHT, 0, 0, -0.46),
        // Center B-pillar (blackout trim)
        box(-2, 37.5, -24.8, 3.2, 17, 2.2, BLK_DEEP),
        box(-2, 37.5, 24.8, 3.2, 17, 2.2, BLK_DEEP),
        // Door handles & wing mirrors
        box(8, 24.2, -30.7, 4.2, 1.5, 1.0, SLV),
        box(8, 24.2, 30.7, 4.2, 1.5, 1.0, SLV),
        box(-12, 24.2, -30.7, 4.2, 1.5, 1.0, SLV),
        box(-12, 24.2, 30.7, 4.2, 1.5, 1.0, SLV),
        box(21, 30.5, -31.8, 3.0, 2.2, 4.2, BLK_DEEP),
        box(20, 31.2, -34.2, 4.4, 5.2, 2.4, BLK),
        box(21, 30.5, 31.8, 3.0, 2.2, 4.2, BLK_DEEP),
        box(20, 31.2, 34.2, 4.4, 5.2, 2.4, BLK),
        // Front & rear bumpers
        box(71.5, 12.2, 0, 6.2, 6.4, 62, BLK_DEEP),
        box(-71.5, 12.5, 0, 6.0, 6.2, 61, BLK_DEEP),
        // Heavy front steel push-bar (PIT bumper)
        box(75.5, 17.5, -13.5, 3.2, 16, 3.2, TRIM),
        box(75.5, 17.5, 13.5, 3.2, 16, 3.2, TRIM),
        box(76.2, 23.0, 0, 2.4, 2.6, 31, TRIM),
        box(76.2, 15.8, 0, 2.4, 2.6, 31, TRIM),
        // Radiator grille + silver slats + license plates
        box(70.5, 20.5, 0, 2.0, 8.6, 26, GRILLE),
        box(71.4, 22.4, 0, 1.0, 1.2, 24, SLV),
        box(71.4, 18.8, 0, 1.0, 1.2, 24, SLV),
        box(74.8, 12.0, 0, 1.0, 4.2, 11.5, PLATE),
        box(-74.6, 15.5, 0, 1.0, 4.4, 11.5, PLATE),
        // Roof lightbar mounting bridge & center aluminum pod
        box(-2, 49.4, -13, 4.0, 2.2, 4.0, TRIM),
        box(-2, 49.4, 13, 4.0, 2.2, 4.0, TRIM),
        box(-2, 51.8, 0, 9.5, 3.4, 9.0, SLV),
        // Whip antenna on rear trunk
        cyl(-58, 37.5, -19, 0.5, 17, 0.5, SLV)
      ]);

      const glassGeo = mergeColoredParts([
        box(27.2, 37.8, 0, 2.2, 19.5, 44, 0xffffff, 0, 0, 0.44),
        box(-35.2, 38.2, 0, 2.2, 19.5, 44, 0xffffff, 0, 0, -0.46),
        box(9.5, 37.2, -24.5, 20.5, 14.2, 1.6, 0xffffff),
        box(9.5, 37.2, 24.5, 20.5, 14.2, 1.6, 0xffffff),
        box(-14.5, 37.2, -24.5, 21.5, 14.2, 1.6, 0xffffff),
        box(-14.5, 37.2, 24.5, 21.5, 14.2, 1.6, 0xffffff)
      ]);

      // Single merged wheel geometry (rubber tire + alloy hubcap on both sides, spun around local Z)
      const wheelGeo = mergeColoredParts([
        cyl(0, 0, 0, 10.2, 6.8, 10.2, 0x16191f, Math.PI / 2, 0, 0),
        cyl(0, 0, 3.25, 5.4, 1.2, 5.4, 0xc0c9d6, Math.PI / 2, 0, 0),
        cyl(0, 0, -3.25, 5.4, 1.2, 5.4, 0xc0c9d6, Math.PI / 2, 0, 0),
        // Spokes so wheel rotation is visibly readable
        box(0, 0, 3.9, 9.2, 1.6, 0.7, 0x475569),
        box(0, 0, 3.9, 1.6, 9.2, 0.7, 0x475569),
        box(0, 0, -3.9, 9.2, 1.6, 0.7, 0x475569),
        box(0, 0, -3.9, 1.6, 9.2, 0.7, 0x475569)
      ]);

      const hlParts = [
        box(70.5, 21.2, -21.0, 1.8, 4.6, 8.8, 0xfff3cc),
        box(70.5, 21.2, 21.0, 1.8, 4.6, 8.8, 0xfff3cc),
        box(70.4, 21.2, -27.2, 1.8, 4.4, 3.2, 0xf59e0b),
        box(70.4, 21.2, 27.2, 1.8, 4.4, 3.2, 0xf59e0b)
      ];
      const tlParts = [
        box(-70.5, 21.4, -22.2, 1.8, 5.2, 10.5, 0x881414),
        box(-70.5, 21.4, 22.2, 1.8, 5.2, 10.5, 0x881414),
        box(-31.8, 46.2, 0, 1.4, 1.8, 12, 0x881414)
      ];
      const redParts = [box(-2, 52.0, -14.0, 9.6, 4.2, 18.0, 0x5c141c)];
      const blueParts = [box(-2, 52.0, 14.0, 9.6, 4.2, 18.0, 0x163266)];
      const countVerts = (parts) => {
        let n = 0;
        for (let i = 0; i < parts.length; i++) {
          const g = parts[i].geo || unitBoxGeo;
          n += g.index ? g.index.count : g.attributes.position.count;
        }
        return n;
      };
      const hlCount = countVerts(hlParts);
      const tlCount = countVerts(tlParts);
      const redCount = countVerts(redParts);
      const blueCount = countVerts(blueParts);
      const lightsGeoTemplate = mergeColoredParts([...hlParts, ...tlParts, ...redParts, ...blueParts]);
      const lightsRanges = {
        hlEnd: hlCount,
        tlStart: hlCount,
        tlEnd: hlCount + tlCount,
        redStart: hlCount + tlCount,
        redEnd: hlCount + tlCount + redCount,
        blueStart: hlCount + tlCount + redCount,
        blueEnd: hlCount + tlCount + redCount + blueCount
      };

      const coneGeo = new THREE.PlaneGeometry(175, 84);
      coneGeo.rotateX(-Math.PI / 2);
      coneGeo.translate(158, 1.1, 0);

      cruiserSharedAssets = {
        bodyGeo,
        bodyMat: new THREE.MeshLambertMaterial({ vertexColors: true }),
        glassGeo,
        glassMat: new THREE.MeshLambertMaterial({ color: 0x26384f, emissive: 0x16263b, emissiveIntensity: 0.42 }),
        wheelGeo,
        wheelMat: new THREE.MeshLambertMaterial({ vertexColors: true }),
        lightsGeoTemplate,
        lightsRanges,
        lightsMat: new THREE.MeshBasicMaterial({ vertexColors: true }),
        coneGeo,
        coneMat: new THREE.MeshBasicMaterial({ color: 0xffe8b0, transparent: true, opacity: 0.12, depthWrite: false })
      };
      return cruiserSharedAssets;
    }

    const _cruiserTmpCol = new THREE.Color();

    function fillCruiserColorRange(colorAttr, startVert, endVert, hex) {
      _cruiserTmpCol.setHex(hex);
      const arr = colorAttr.array;
      const r = _cruiserTmpCol.r;
      const g = _cruiserTmpCol.g;
      const b = _cruiserTmpCol.b;
      for (let vi = startVert; vi < endVert; vi++) {
        const off = vi * 3;
        arr[off] = r;
        arr[off + 1] = g;
        arr[off + 2] = b;
      }
    }

    function createPoliceCruiserRig() {
      const a = ensureCruiserSharedAssets();
      const root = new THREE.Group();
      const bodyMesh = new THREE.Mesh(a.bodyGeo, a.bodyMat);
      const glassMesh = new THREE.Mesh(a.glassGeo, a.glassMat);
      const wheelIm = new THREE.InstancedMesh(a.wheelGeo, a.wheelMat, 4);
      wheelIm.frustumCulled = false;

      // Single merged lightsMesh (headlights + taillights + red/blue lightbar) with cloned per-rig geometry
      const lightsGeo = a.lightsGeoTemplate.clone();
      const lightsColorAttr = lightsGeo.attributes.color;
      const lightsMesh = new THREE.Mesh(lightsGeo, a.lightsMat);

      const headlightConeMesh = new THREE.Mesh(a.coneGeo, a.coneMat);
      headlightConeMesh.visible = false;

      root.add(bodyMesh, glassMesh, wheelIm, lightsMesh, headlightConeMesh);
      const rig = {
        root,
        wheelIm,
        lightsGeo,
        lightsColorAttr,
        lightsRanges: a.lightsRanges,
        lastBraking: null,
        lastRedHex: -1,
        lastBlueHex: -1,
        headlightConeMesh,
        drawCallCount: 5,
        dispose() {
          lightsGeo.dispose();
          wheelIm.dispose();
        }
      };
      updatePoliceCruiserRig(rig, { wheelSpin: 0, steerAngle: 0, braking: false, lightbarActive: false, lightbarPhase: 0 }, 0);
      return rig;
    }

    const CRUISER_WHEEL_OFFSETS = [
      { x: 44, y: 10.2, z: -28.0, steer: true },
      { x: 44, y: 10.2, z: 28.0, steer: true },
      { x: -44, y: 10.2, z: -28.0, steer: false },
      { x: -44, y: 10.2, z: 28.0, steer: false }
    ];

    function updatePoliceCruiserRig(rig, c, nightFactor = 0) {
      const spin = c.wheelSpin || 0;
      const steer = c.steerAngle || 0;
      for (let wi = 0; wi < 4; wi++) {
        const off = CRUISER_WHEEL_OFFSETS[wi];
        _wheelPos.set(off.x, off.y, off.z);
        _wheelEuler.set(0, off.steer ? -steer : 0, -spin);
        _wheelQuat.setFromEuler(_wheelEuler);
        _wheelMat4.compose(_wheelPos, _wheelQuat, _unitScale);
        rig.wheelIm.setMatrixAt(wi, _wheelMat4);
      }
      rig.wheelIm.instanceMatrix.needsUpdate = true;

      const braking = Boolean(c.braking);
      let redHex = 0x5c141c;
      let blueHex = 0x163266;
      if (c.lightbarActive) {
        const ph = Math.sin(c.lightbarPhase || 0);
        const redOn = ph > 0;
        redHex = redOn ? 0xff2a3c : 0x5c141c;
        blueHex = !redOn ? 0x2a94ff : 0x163266;
      }
      const lr = rig.lightsRanges;
      let colDirty = false;
      if (braking !== rig.lastBraking) {
        fillCruiserColorRange(rig.lightsColorAttr, lr.tlStart, lr.tlEnd, braking ? 0xff2a2a : 0x881414);
        rig.lastBraking = braking;
        colDirty = true;
      }
      if (redHex !== rig.lastRedHex) {
        fillCruiserColorRange(rig.lightsColorAttr, lr.redStart, lr.redEnd, redHex);
        rig.lastRedHex = redHex;
        colDirty = true;
      }
      if (blueHex !== rig.lastBlueHex) {
        fillCruiserColorRange(rig.lightsColorAttr, lr.blueStart, lr.blueEnd, blueHex);
        rig.lastBlueHex = blueHex;
        colDirty = true;
      }
      if (colDirty) rig.lightsColorAttr.needsUpdate = true;

      rig.headlightConeMesh.visible = nightFactor > 0.25;
    }
    const lootMeshes = new Map();
    const glassCaseMeshes = new Map();
    const camMeshes = new Map();
    const doorMeshes = new Map();
    const panelMeshes = new Map();
    const safeMeshes = new Map();
    const hideoutItemMeshes = new Map();
    const coneMeshes = new Map();
    let playerThirdPerson = null;
    let placementGhost = null;

    const ZERO_MATRIX = new THREE.Matrix4().makeScale(0, 0, 0);

    function createDynamicInstanceBatch(parentGroup, chunkSize = 0) {
      const chunks = new Map();
      const slotsById = new Map();
      const visibleById = new Map();
      let finalized = false;

      function getChunk(cx, cz) {
        const key = `${cx},${cz}`;
        let ch = chunks.get(key);
        if (!ch) {
          ch = {
            key,
            group: new THREE.Group(),
            buckets: new Map(),
            instMeshes: [],
            minX: Infinity,
            maxX: -Infinity,
            minZ: Infinity,
            maxZ: -Infinity,
            visible: true
          };
          chunks.set(key, ch);
        }
        return ch;
      }

      function addGroup(id, group, skipSet = null) {
        group.updateMatrixWorld(true);
        const collected = [];
        const visit = (node) => {
          if (skipSet && skipSet.has(node)) return;
          if (node.isMesh && node.geometry && node.material) {
            collected.push(node);
          }
          const ch = node.children;
          for (let i = 0; i < ch.length; i++) visit(ch[i]);
        };
        visit(group);
        if (!visibleById.has(id)) visibleById.set(id, true);
        if (!collected.length) return;
        const e0 = collected[0].matrixWorld.elements;
        const cx = chunkSize > 0 ? Math.floor(e0[12] / chunkSize) : 0;
        const cz = chunkSize > 0 ? Math.floor(e0[14] / chunkSize) : 0;
        const chunk = getChunk(cx, cz);
        for (let i = 0; i < collected.length; i++) {
          const node = collected[i];
          const mw = node.matrixWorld;
          const x = mw.elements[12];
          const z = mw.elements[14];
          if (x < chunk.minX) chunk.minX = x;
          if (x > chunk.maxX) chunk.maxX = x;
          if (z < chunk.minZ) chunk.minZ = z;
          if (z > chunk.maxZ) chunk.maxZ = z;
          const ro = node.renderOrder || 0;
          const key = `${node.geometry.uuid}_${node.material.uuid}_${ro}`;
          let b = chunk.buckets.get(key);
          if (!b) {
            b = { geo: node.geometry, mat: node.material, renderOrder: ro, entries: [] };
            chunk.buckets.set(key, b);
          }
          b.entries.push({ id, matrix: mw.clone() });
        }
      }

      function finalize() {
        if (finalized) return;
        finalized = true;
        for (const chunk of chunks.values()) {
          if (chunk.minX === Infinity) continue;
          chunk.minX -= 64;
          chunk.maxX += 64;
          chunk.minZ -= 64;
          chunk.maxZ += 64;
          for (const b of chunk.buckets.values()) {
            const count = b.entries.length;
            if (!count) continue;
            const im = new THREE.InstancedMesh(b.geo, b.mat, count);
            im.frustumCulled = false;
            if (b.renderOrder) im.renderOrder = b.renderOrder;
            for (let i = 0; i < count; i++) {
              const e = b.entries[i];
              im.setMatrixAt(i, e.matrix);
              let slots = slotsById.get(e.id);
              if (!slots) {
                slots = [];
                slotsById.set(e.id, slots);
              }
              slots.push({ im, idx: i, origMatrix: e.matrix });
            }
            im.instanceMatrix.needsUpdate = true;
            im.computeBoundingBox();
            im.computeBoundingSphere();
            im.frustumCulled = true;
            chunk.group.add(im);
            chunk.instMeshes.push(im);
          }
          chunk.buckets.clear();
          parentGroup.add(chunk.group);
        }
      }

      function updateCulling(camX, camZ, maxDist = 2000) {
        if (chunkSize <= 0) return;
        const maxDistSq = maxDist * maxDist;
        for (const chunk of chunks.values()) {
          const dx = camX < chunk.minX ? chunk.minX - camX : (camX > chunk.maxX ? camX - chunk.maxX : 0);
          const dz = camZ < chunk.minZ ? chunk.minZ - camZ : (camZ > chunk.maxZ ? camZ - chunk.maxZ : 0);
          const vis = (dx * dx + dz * dz) <= maxDistSq;
          if (vis !== chunk.visible) {
            chunk.visible = vis;
            chunk.group.visible = vis;
          }
        }
      }

      function setVisible(id, visible) {
        const next = Boolean(visible);
        if (visibleById.get(id) === next) return;
        visibleById.set(id, next);
        const slots = slotsById.get(id);
        if (!slots) return;
        for (let i = 0; i < slots.length; i++) {
          const s = slots[i];
          s.im.setMatrixAt(s.idx, next ? s.origMatrix : ZERO_MATRIX);
          s.im.instanceMatrix.needsUpdate = true;
        }
      }

      function dispose() {
        for (const chunk of chunks.values()) {
          for (let i = 0; i < chunk.instMeshes.length; i++) {
            const im = chunk.instMeshes[i];
            chunk.group.remove(im);
            if (typeof im.dispose === "function") im.dispose();
          }
          chunk.instMeshes.length = 0;
          chunk.buckets.clear();
          if (chunk.group.parent) chunk.group.parent.remove(chunk.group);
        }
        chunks.clear();
        slotsById.clear();
        visibleById.clear();
      }

      return { addGroup, finalize, updateCulling, setVisible, dispose };
    }

    let _lastCullCamX = NaN;
    let _lastCullCamZ = NaN;
    let _lastDynCullX = NaN;
    let _lastDynCullZ = NaN;
    let _safeDirtyInit = true;
    let _drawerSearchedSig = -1;

    let lootBatch = null;
    let lootRingBatches = null;
    let glassCaseBatch = null;
    let doorBatch = null;
    let panelBatch = null;
    let doorLedIm = null;
    let doorLedEntries = []; // { id, idx, origMatrix, lastVis, lastOn, lastNightQ }
    const _doorLedOnCol = new THREE.Color(0xff3838);
    const _doorLedOffCol = new THREE.Color(0x2a0f14);
    const _lootRingMat4 = new THREE.Matrix4();
    let safeDoorIm = null;
    let safeWheelIm = null;
    let safeLedIm = null;
    let searchedDrawerIm = null;
    let searchableBeaconIm = null;
    const _safeDummy = new THREE.Object3D();
    const _safeEulerQ = new THREE.Quaternion();
    const _safeWheelQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
    const _safeEulerTmp = new THREE.Euler();
    const _safeColorRed = new THREE.Color(0xff3838);
    const _safeColorGreen = new THREE.Color(0x22c55e);

    function clearDynamicRegistries() {
      if (safeDoorIm) {
        if (safeDoorIm.parent) safeDoorIm.parent.remove(safeDoorIm);
        if (safeDoorIm.material && typeof safeDoorIm.material.dispose === "function") safeDoorIm.material.dispose();
        if (typeof safeDoorIm.dispose === "function") safeDoorIm.dispose();
        safeDoorIm = null;
      }
      if (safeWheelIm) {
        if (safeWheelIm.parent) safeWheelIm.parent.remove(safeWheelIm);
        if (safeWheelIm.material && typeof safeWheelIm.material.dispose === "function") safeWheelIm.material.dispose();
        if (typeof safeWheelIm.dispose === "function") safeWheelIm.dispose();
        safeWheelIm = null;
      }
      if (safeLedIm) {
        if (safeLedIm.parent) safeLedIm.parent.remove(safeLedIm);
        if (safeLedIm.material && typeof safeLedIm.material.dispose === "function") safeLedIm.material.dispose();
        if (typeof safeLedIm.dispose === "function") safeLedIm.dispose();
        safeLedIm = null;
      }
      if (searchedDrawerIm) {
        if (searchedDrawerIm.parent) searchedDrawerIm.parent.remove(searchedDrawerIm);
        if (searchedDrawerIm.material && typeof searchedDrawerIm.material.dispose === "function") searchedDrawerIm.material.dispose();
        if (typeof searchedDrawerIm.dispose === "function") searchedDrawerIm.dispose();
        searchedDrawerIm = null;
      }
      if (searchableBeaconIm) {
        if (searchableBeaconIm.parent) searchableBeaconIm.parent.remove(searchableBeaconIm);
        if (searchableBeaconIm.material && typeof searchableBeaconIm.material.dispose === "function") searchableBeaconIm.material.dispose();
        if (typeof searchableBeaconIm.dispose === "function") searchableBeaconIm.dispose();
        searchableBeaconIm = null;
      }
      safeMeshes.clear();
      if (lootBatch) {
        lootBatch.dispose();
        lootBatch = null;
      }
      if (lootRingBatches) {
        for (let i = 0; i < lootRingBatches.length; i++) {
          const rb = lootRingBatches[i];
          if (rb.im.parent) rb.im.parent.remove(rb.im);
          else entityGroup.remove(rb.im);
          if (typeof rb.im.dispose === "function") rb.im.dispose();
        }
        lootRingBatches = null;
      }
      if (doorLedIm) {
        if (doorLedIm.parent) doorLedIm.parent.remove(doorLedIm);
        if (doorLedIm.material && typeof doorLedIm.material.dispose === "function") doorLedIm.material.dispose();
        if (typeof doorLedIm.dispose === "function") doorLedIm.dispose();
        doorLedIm = null;
      }
      doorLedEntries = [];
      if (glassCaseBatch) {
        glassCaseBatch.dispose();
        glassCaseBatch = null;
      }
      if (doorBatch) {
        doorBatch.dispose();
        doorBatch = null;
      }
      if (panelBatch) {
        panelBatch.dispose();
        panelBatch = null;
      }
      clearGroup(entityGroup);
      copMeshes.clear();
      for (const rig of cruiserMeshes.values()) {
        if (rig && typeof rig.dispose === "function") rig.dispose();
      }
      cruiserMeshes.clear();
      cruiserCullStats.total = 0;
      cruiserCullStats.visible = 0;
      cruiserCullStats.culled = 0;
      civMeshes.clear();
      roamingCivMeshes.clear();
      if (roamingShadowIm) {
        if (roamingShadowIm.parent) roamingShadowIm.parent.remove(roamingShadowIm);
        if (typeof roamingShadowIm.dispose === "function") roamingShadowIm.dispose();
        roamingShadowIm = null;
      }
      roamingCivCullStats.total = 0;
      roamingCivCullStats.visible = 0;
      roamingCivCullStats.culled = 0;
      roamingCivCullStats.throttled = 0;
      lootMeshes.clear();
      glassCaseMeshes.clear();
      camMeshes.clear();
      doorMeshes.clear();
      panelMeshes.clear();
      for (const elRig of elevatorMeshes.values()) {
        if (elRig.root && elRig.root.parent) elRig.root.parent.remove(elRig.root);
      }
      elevatorMeshes.clear();
      hideoutItemMeshes.clear();
      for (const entry of coneMeshes.values()) {
        if (entry.geo) entry.geo.dispose();
        if (entry.mat) entry.mat.dispose();
      }
      coneMeshes.clear();
      playerThirdPerson = null;
      placementGhost = null;
      curbEntityGroup = null;
      _lastCullCamX = NaN;
      _lastCullCamZ = NaN;
      _lastDynCullX = NaN;
      _lastDynCullZ = NaN;
      _safeDirtyInit = true;
      _drawerSearchedSig = -1;
    }

    let lastStateRef = null;
    let coneUpdateCursor = 0;
    let coneFrameQueue = [];

    function syncVisionCone(key, originX, originY, angle, halfAngle, range, colorHex, opacity, bp, state, doRaycast, coneY = 1.6) {
      const { castVisionRay } = window.TF.geom;
      const steps = 14;
      let entry = coneMeshes.get(key);
      if (entry && !doRaycast) {
        entry.mat.color.setHex(colorHex);
        entry.mat.opacity = opacity;
        entry.mesh.position.y = coneY - 1.6;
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
        mesh.position.y = coneY - 1.6;
        mesh.renderOrder = 1;
        entityGroup.add(mesh);
        entry = { mesh, geo, mat };
        coneMeshes.set(key, entry);
      } else {
        entry.geo.attributes.position.needsUpdate = true;
        entry.mat.color.setHex(colorHex);
        entry.mat.opacity = opacity;
        entry.mesh.position.y = coneY - 1.6;
        entry.mesh.visible = true;
      }
    }

    function buildLootMesh(item, curbH = 0) {
      const def = item.def || {};
      const color = new THREE.Color(def.color || "#f5b942").getHex();
      const group = new THREE.Group();
      // Loot renders inside cEnt (offset by +curbH). Ground-floor surfaceY is curb-relative,
      // while 2F+ surfaceY is world-absolute (topY + 26, which already includes curbH).
      const rawSurfaceY = item.surfaceY != null
        ? ((item.floor || 0) >= 1 ? (item.surfaceY - curbH) : item.surfaceY)
        : (item.baseY != null && (item.floor || 0) >= 1 ? (item.baseY - curbH + WORLD_POLISH.lootSurfaceTopY) : null);
      const baseY = rawSurfaceY != null ? rawSurfaceY : (item.onDesk ? 28.65 : (def.id === "atm_cash" ? 0 : WORLD_POLISH.lootSurfaceTopY));
      const mat = getSimpleMat(`loot_${def.id || "x"}`, color, {
        emissive: color,
        emissiveIntensity: 0.28
      });

      if (def.id === "atm_cash") {
        // Armored dark charcoal ATM cabinet with trim, illuminated header, banking screen, keypad tray, card reader & cash slot
        const cabMat = getSimpleMat("atmBody", 0x1b2230);
        const trimMatA = getSimpleMat("atmTrim", 0x475569);
        const slotMat = getSimpleMat("atmSlot", 0x090d14);
        const atmHdrMat = getSimpleMat("atmHdrMat", 0xffffff, { map: atmHeaderTex });
        const atmScrMat = getSimpleMat("atmScrMat", 0xffffff, { map: atmScreenTex });
        const atmHdrBasic = getBasicMat("atmHdrBasic", 0xffffff, { map: atmHeaderTex });
        const atmScrBasic = getBasicMat("atmScrBasic", 0xffffff, { map: atmScreenTex });
        const atmKeyMat = getSimpleMat("atmKeyMat", 0xffffff, { map: atmKeypadTex });
        // Main armored cabinet + side steel trim rails + top backlit fascia
        addBox(group, -12, 0, -10, 24, 52, 20, cabMat);
        addBox(group, -12.4, 2, -9, 1.0, 48, 18, trimMatA);
        addBox(group, 11.4, 2, -9, 1.0, 48, 18, trimMatA);
        addBox(group, -12.5, 50, -10.5, 25, 7, 21.5, cabMat);
        addBox(group, -12.6, 56.5, -10.6, 25.2, 1.2, 21.7, trimMatA);
        // Backlit header graphic
        const hdrPlane = new THREE.Mesh(unitPlaneGeo, atmHdrBasic);
        hdrPlane.position.set(0, 53.5, 11.15);
        hdrPlane.scale.set(22, 5.2, 1);
        group.add(hdrPlane);
        // Recessed screen bezel + glowing ATM banking UI
        addBox(group, -9.2, 32, 9.8, 18.4, 14, 1.0, slotMat);
        const scrPlane = new THREE.Mesh(unitPlaneGeo, atmScrBasic);
        scrPlane.position.set(0, 39, 10.9);
        scrPlane.scale.set(16.4, 12.0, 1);
        group.add(scrPlane);
        // Angled keypad tray + metallic keypad plane
        addBox(group, -10, 25.5, 9.8, 20, 2.4, 6.2, trimMatA);
        const keyPlane = new THREE.Mesh(unitPlaneGeo, atmKeyMat);
        keyPlane.rotation.x = -Math.PI / 2 + 0.14;
        keyPlane.position.set(-1.5, 28.05, 12.8);
        keyPlane.scale.set(11.5, 4.8, 1);
        group.add(keyPlane);
        // Card reader slot + green LED
        addBox(group, 5.2, 29.2, 9.8, 3.6, 2.4, 1.2, slotMat);
        addBox(group, 6.2, 30.8, 10.6, 1.6, 0.7, 0.7, getBasicMat("atmLed", 0x22c55e));
        // Cash dispenser recessed slot
        addBox(group, -6.5, 18.2, 9.8, 13, 3.2, 1.0, slotMat);
        addBox(group, -5.8, 19.3, 10.5, 11.6, 1.0, 0.6, trimMatA);
      } else if (def.id === "register_cash") {
        // Detailed cash drawer + sloped keypad terminal + receipt roll + swivel LCD price display
        const drawerMat = getSimpleMat("regDrawer", 0x1e2532);
        const bodyMatR = getSimpleMat("regBodyR", 0x2d3748);
        const trimMatR = getSimpleMat("regTrimR", 0x64748b);
        const regKeyMat = getSimpleMat("regKeyMat", 0xffffff, { map: regKeypadTex });
        const regScrMat = getBasicMat("regScrBasic", 0xffffff, { map: regScreenTex });
        // Lower cash drawer with metallic front lip & keyhole
        addBox(group, -9, baseY, -7, 18, 5.0, 14, drawerMat);
        addBox(group, -8.5, baseY + 0.6, 6.8, 17, 3.8, 0.6, trimMatR);
        addBox(group, -0.8, baseY + 2.0, 7.2, 1.6, 1.2, 0.5, getBasicMat("regKeyhole", 0xf5b942));
        // Upper body + tilted keypad face
        addBox(group, -8.2, baseY + 5.0, -6.2, 16.4, 5.2, 10.5, bodyMatR);
        const rKey = new THREE.Mesh(unitPlaneGeo, regKeyMat);
        rKey.rotation.x = -Math.PI / 2 + 0.52;
        rKey.position.set(-1.0, baseY + 10.6, 1.4);
        rKey.scale.set(11.5, 7.5, 1);
        group.add(rKey);
        // White receipt paper roll
        addBox(group, 4.4, baseY + 9.2, -4.4, 3.2, 3.2, 1.4, getSimpleMat("regPaper", 0xe2e8f0));
        // Elevated swivel LCD price display pole + screen
        addBox(group, -5.2, baseY + 10.2, -4.8, 1.4, 2.8, 1.4, trimMatR);
        addBox(group, -8.0, baseY + 12.6, -5.4, 7.4, 4.2, 1.6, drawerMat);
        const rScr = new THREE.Mesh(unitPlaneGeo, regScrMat);
        rScr.position.set(-4.3, baseY + 14.7, -3.72);
        rScr.scale.set(6.4, 3.2, 1);
        group.add(rScr);
      } else {
        const addPart = (parent, geo, x, y, z, sx, sy, sz, m, rotX = 0, rotY = 0, rotZ = 0) => {
          const mesh = new THREE.Mesh(geo, m);
          mesh.position.set(x, y, z);
          mesh.scale.set(sx, sy, sz);
          if (rotX) mesh.rotation.x = rotX;
          if (rotY) mesh.rotation.y = rotY;
          if (rotZ) mesh.rotation.z = rotZ;
          parent.add(mesh);
          return mesh;
        };
        const addCyl = (parent, x, y, z, rx, h, rz, m, rotX = 0, rotY = 0, rotZ = 0) =>
          addPart(parent, unitCylGeo, x, y, z, rx, h, rz, m, rotX, rotY, rotZ);
        const addIngotBar = (parent, cx, y0, cz, len, h, wid, rotY, barMat, topMat) => {
          const bar = new THREE.Group();
          bar.position.set(cx, y0, cz);
          if (rotY) bar.rotation.y = rotY;
          addBox(bar, -len / 2, 0, -wid / 2, len, h * 0.6, wid, barMat);
          addBox(bar, -(len * 0.84) / 2, h * 0.6, -(wid * 0.78) / 2, len * 0.84, h * 0.32, wid * 0.78, topMat);
          addBox(bar, -(len * 0.72) / 2, h * 0.92, -(wid * 0.56) / 2, len * 0.72, h * 0.08, wid * 0.56, topMat);
          parent.add(bar);
          return bar;
        };

        // Shared cached trim/tray/accent materials
        const velvetMat = getSimpleMat("lootVelvet", 0x1e1b2e, { roughness: 0.92, metalness: 0.05 });
        const velvetTopMat = getSimpleMat("lootVelvetTop", 0x2a243f, { roughness: 0.9, metalness: 0.05 });
        const trayMat = getSimpleMat("lootTray", 0x1b2230, { roughness: 0.65, metalness: 0.35 });
        const goldTrimMat = getSimpleMat("lootGoldTrim", 0xf5b942, { roughness: 0.22, metalness: 0.76, emissive: 0x5c3d08, emissiveIntensity: 0.22 });
        const goldHiMat = getSimpleMat("lootGoldHi", 0xfde047, { roughness: 0.18, metalness: 0.8, emissive: 0x7a590a, emissiveIntensity: 0.26 });
        const silverBarMat = getSimpleMat("lootSilverBar", 0xcbd5e1, { roughness: 0.24, metalness: 0.74, emissive: 0x475569, emissiveIntensity: 0.18 });
        const silverHiMat = getSimpleMat("lootSilverHi", 0xf1f5f9, { roughness: 0.18, metalness: 0.8, emissive: 0x64748b, emissiveIntensity: 0.2 });
        const platBarMat = getSimpleMat("lootPlatBar", 0xe2e8f0, { roughness: 0.18, metalness: 0.8, emissive: 0x64748b, emissiveIntensity: 0.2 });
        const platHiMat = getSimpleMat("lootPlatHi", 0xffffff, { roughness: 0.14, metalness: 0.84, emissive: 0x94a3b8, emissiveIntensity: 0.22 });
        const screenGlassMat = getSimpleMat("lootScreenGlass", 0x0b1220, { roughness: 0.15, metalness: 0.35 });
        const chassisDarkMat = getSimpleMat("lootChassisDark", 0x1f2937, { roughness: 0.45, metalness: 0.55 });
        const chassisMidMat = getSimpleMat("lootChassisMid", 0x334155, { roughness: 0.4, metalness: 0.6 });
        const cyanGlowMat = getBasicMat("lootCyanGlow", 0x38bdf8);
        const greenGlowMat = getBasicMat("lootGreenGlow", 0x4ade80);
        const crimsonBandMat = getSimpleMat("lootCrimsonBand", 0x991b1b, { roughness: 0.65, metalness: 0.15 });
        const steelStrapMat = getSimpleMat("lootSteelStrap", 0x475569, { roughness: 0.35, metalness: 0.7 });

        const addTrayRim = (w, d, y0, rimH, rimT, rimMat) => {
          addBox(group, -w / 2, y0, -d / 2, w, rimH, rimT, rimMat);
          addBox(group, -w / 2, y0, d / 2 - rimT, w, rimH, rimT, rimMat);
          addBox(group, -w / 2, y0, -d / 2 + rimT, rimT, rimH, d - rimT * 2, rimMat);
          addBox(group, w / 2 - rimT, y0, -d / 2 + rimT, rimT, rimH, d - rimT * 2, rimMat);
        };

        if (def.category === "bullion") {
          if (def.id === "silver_ingot") {
            addIngotBar(group, -0.35, baseY, -3.1, 14.5, 4.2, 5.0, 0.05, silverBarMat, silverHiMat);
            addIngotBar(group, 0.35, baseY, 3.0, 14.5, 4.2, 5.0, -0.04, silverBarMat, silverHiMat);
            addIngotBar(group, 0, baseY + 4.2, -0.05, 13.8, 4.2, 4.8, 0.08, silverBarMat, silverHiMat);
          } else if (def.id === "platinum_bar") {
            addBox(group, -9, baseY, -6.5, 18, 1.2, 13, trayMat);
            addIngotBar(group, -0.25, baseY + 1.2, -3.0, 14.2, 4.6, 5.2, -0.05, platBarMat, platHiMat);
            addIngotBar(group, 0.25, baseY + 1.2, 3.0, 14.0, 4.6, 5.2, 0.06, platBarMat, platHiMat);
            addBox(group, -4.8, baseY + 5.75, -4.2, 9.6, 0.35, 2.4, platHiMat);
            addBox(group, -4.4, baseY + 5.75, 1.8, 9.2, 0.35, 2.4, platHiMat);
          } else if (def.id === "gold_bar") {
            addIngotBar(group, 0, baseY, -3.2, 15.0, 4.4, 5.2, 0.02, goldTrimMat, goldHiMat);
            addIngotBar(group, 0, baseY, 3.2, 15.0, 4.4, 5.2, -0.02, goldTrimMat, goldHiMat);
            addIngotBar(group, 0, baseY + 4.4, 0, 14.5, 4.4, 5.0, 0.03, goldTrimMat, goldHiMat);
          } else if (def.id === "gold_stack") {
            addBox(group, -9.3, baseY, -6.8, 18.6, 1.8, 13.6, trayMat);
            addTrayRim(18.6, 13.6, baseY + 1.8, 0.85, 0.55, goldTrimMat);
            addIngotBar(group, 0, baseY + 1.8, -3.1, 14.6, 4.2, 4.8, -0.03, goldTrimMat, goldHiMat);
            addIngotBar(group, 0, baseY + 1.8, 3.1, 14.6, 4.2, 4.8, 0.03, goldTrimMat, goldHiMat);
            addIngotBar(group, 0, baseY + 6.0, 0, 14.2, 4.2, 4.7, 0.22, goldTrimMat, goldHiMat);
          } else if (def.id === "mint_coins") {
            addBox(group, -8.5, baseY, -6.5, 17, 1.4, 13, velvetMat);
            addTrayRim(17, 13, baseY + 1.4, 0.7, 0.5, goldTrimMat);
            [[-4.2, -1.6, 2.7, 5.5], [1.6, -2.1, 2.9, 8.2], [2.4, 2.7, 2.6, 4.2]].forEach(([cx, cz, r, h]) => {
              addCyl(group, cx, baseY + 1.4 + h / 2, cz, r, h, r, goldTrimMat);
              addCyl(group, cx, baseY + 1.4 + h + 0.2, cz, r * 0.92, 0.42, r * 0.92, goldHiMat);
            });
          } else if (def.id === "bullion_medals") {
            addBox(group, -8.5, baseY, -6.5, 17, 1.6, 13, velvetMat);
            addTrayRim(17, 13, baseY + 1.6, 0.65, 0.5, goldTrimMat);
            [[-3.4, -2.6], [3.4, -2.6], [-3.4, 2.6], [3.4, 2.6]].forEach(([cx, cz]) => {
              addBox(group, cx - 0.85, baseY + 1.6, cz - 2.9, 1.7, 0.45, 5.8, crimsonBandMat);
              addCyl(group, cx, baseY + 2.2, cz, 2.4, 1.2, 2.4, goldTrimMat);
              addCyl(group, cx, baseY + 2.86, cz, 1.75, 0.25, 1.75, goldHiMat);
            });
          } else if (def.id === "bearer_bonds") {
            const bondPaperMat = getSimpleMat("lootBondPaper", 0xede4c9, { roughness: 0.72, metalness: 0.08, emissive: 0x3b2f10, emissiveIntensity: 0.14 });
            addBox(group, -8.0, baseY, -5.5, 16.0, 2.5, 11.0, bondPaperMat);
            addBox(group, -8.05, baseY + 2.5, -5.55, 16.1, 0.28, 11.1, trayMat);
            const upper = new THREE.Group();
            upper.position.set(0, baseY + 2.78, 0);
            upper.rotation.y = 0.06;
            addBox(upper, -8.0, 0, -5.5, 16.0, 2.5, 11.0, bondPaperMat);
            group.add(upper);
            addBox(group, -1.6, baseY, -5.85, 3.2, 5.65, 11.7, crimsonBandMat);
            addBox(group, -1.7, baseY + 5.25, -5.9, 3.4, 0.45, 11.8, goldTrimMat);
          } else {
            // treasury_plates & bullion fallback
            const plateMat = getSimpleMat("lootTreasuryPlate", color, { roughness: 0.26, metalness: 0.68, emissive: color, emissiveIntensity: 0.2 });
            addBox(group, -8.25, baseY, -5.75, 16.5, 1.6, 11.5, plateMat);
            addBox(group, -8.0, baseY + 1.6, -5.5, 16.0, 0.22, 11.0, trayMat);
            addBox(group, -8.05, baseY + 1.82, -5.9, 16.1, 1.6, 11.5, plateMat);
            addBox(group, -8.0, baseY + 3.42, -5.5, 16.0, 0.22, 11.0, trayMat);
            addBox(group, -8.4, baseY + 3.64, -5.6, 16.5, 1.6, 11.5, plateMat);
            addBox(group, -1.7, baseY, -6.1, 3.4, 5.55, 12.2, steelStrapMat);
            addBox(group, -1.9, baseY + 5.25, -2.1, 3.8, 0.55, 4.2, goldTrimMat);
          }
        } else if (def.category === "jewelry") {
          if (def.id === "faberge_egg") {
            const eggMat = getSimpleMat("lootFabergeEgg", color, { roughness: 0.25, metalness: 0.35, emissive: color, emissiveIntensity: 0.26 });
            addCyl(group, 0, baseY + 0.45, 0, 4.6, 0.9, 4.6, goldTrimMat);
            for (let i = 0; i < 3; i++) {
              const a = (i / 3) * Math.PI * 2 + 0.35;
              const legPivot = new THREE.Group();
              legPivot.rotation.y = a;
              addCyl(legPivot, 2.95, baseY + 2.65, 0, 0.55, 4.2, 0.55, goldTrimMat, 0, 0, 0.4);
              group.add(legPivot);
            }
            addPart(group, lowPolySphereGeo, 0, baseY + 8.8, 0, 4.8, 6.4, 4.8, eggMat);
            addPart(group, domeCapGeo, 0, baseY + 11.7, 0, 3.9, 3.2, 3.9, eggMat);
            addCyl(group, 0, baseY + 8.8, 0, 5.0, 1.0, 5.0, goldTrimMat);
            addCyl(group, 0, baseY + 14.7, 0, 1.4, 0.8, 1.4, goldTrimMat);
            addPart(group, unitOctGeo, 0, baseY + 15.65, 0, 1.25, 1.35, 1.25, goldHiMat);
          } else if (def.id === "royal_tiara") {
            const tiaraGemMat = getSimpleMat("lootTiaraGem", color, { roughness: 0.18, metalness: 0.25, emissive: color, emissiveIntensity: 0.4 });
            addBox(group, -7.5, baseY, -6.0, 15, 3.2, 12, velvetMat);
            addBox(group, -6.0, baseY + 3.2, -4.75, 12, 2.0, 9.5, velvetTopMat);
            const arcR = 4.6;
            const angles = [-0.95, -0.48, 0, 0.48, 0.95];
            angles.forEach((ang, idx) => {
              const seg = new THREE.Group();
              seg.position.set(Math.sin(ang) * arcR, baseY + 5.2, Math.cos(ang) * arcR - 0.8);
              seg.rotation.y = ang;
              const segH = idx === 2 ? 3.2 : (idx === 1 || idx === 3 ? 2.4 : 1.7);
              addBox(seg, -1.25, 0, -0.42, 2.5, segH, 0.85, goldTrimMat);
              if (idx === 1 || idx === 2 || idx === 3) {
                const gs = idx === 2 ? 1.55 : 1.1;
                const gy = idx === 2 ? segH + 1.1 : segH + 0.75;
                addPart(seg, unitOctGeo, 0, gy, 0.15, gs, gs * 1.25, gs, tiaraGemMat);
              }
              group.add(seg);
            });
          } else if (def.id === "diamond_case") {
            const diamondMat = getSimpleMat("lootDiamond", 0xf0abfc, { roughness: 0.12, metalness: 0.35, emissive: color, emissiveIntensity: 0.38 });
            addBox(group, -6.0, baseY, -3.8, 12.0, 3.2, 9.0, velvetMat);
            addBox(group, -6.0, baseY + 3.2, -3.8, 12.0, 0.6, 0.65, velvetTopMat);
            addBox(group, -6.0, baseY + 3.2, 4.55, 12.0, 0.6, 0.65, velvetTopMat);
            addBox(group, -6.0, baseY + 3.2, -3.15, 0.65, 0.6, 7.7, velvetTopMat);
            addBox(group, 5.35, baseY + 3.2, -3.15, 0.65, 0.6, 7.7, velvetTopMat);
            const lid = new THREE.Group();
            lid.position.set(0, baseY + 3.2, -3.8);
            lid.rotation.x = -0.34;
            addBox(lid, -6.0, 0, -0.55, 12.0, 7.6, 1.1, velvetMat);
            addBox(lid, -5.2, 0.7, 0.48, 10.4, 6.2, 0.25, velvetTopMat);
            group.add(lid);
            [[2.2, 2.9], [-2.2, 2.9], [2.2, -1.5], [-2.2, -1.5]].forEach(([px, pz]) => {
              addBox(group, px - 0.3, baseY + 3.2, pz - 0.3, 0.6, 4.2, 0.6, goldTrimMat);
            });
            addPart(group, unitOctGeo, 0, baseY + 7.0, 0.7, 3.5, 4.1, 3.5, diamondMat);
          } else if (def.id === "emerald_brooch") {
            const emeraldMat = getSimpleMat("lootEmerald", 0x34d399, { roughness: 0.14, metalness: 0.28, emissive: 0x10b981, emissiveIntensity: 0.36 });
            addBox(group, -7, baseY, -6, 14, 2.0, 12, velvetMat);
            addTrayRim(14, 12, baseY + 2.0, 0.5, 0.45, goldTrimMat);
            addCyl(group, 0, baseY + 2.8, 0, 4.8, 1.6, 5.8, goldTrimMat);
            [[-3.6, -4.1], [3.6, -4.1], [-3.6, 4.1], [3.6, 4.1]].forEach(([bx, bz]) => {
              addPart(group, lowPolySphereGeo, bx, baseY + 3.7, bz, 0.82, 0.82, 0.82, goldHiMat);
            });
            addPart(group, unitOctGeo, 0, baseY + 4.4, 0, 3.8, 2.2, 4.6, emeraldMat);
          } else if (def.id === "watch_tray") {
            addBox(group, -7.5, baseY, -5.5, 15, 1.6, 11, velvetMat);
            addTrayRim(15, 11, baseY + 1.6, 0.5, 0.45, goldTrimMat);
            addCyl(group, 0, baseY + 4.4, 0, 3.0, 8.0, 3.0, velvetTopMat, 0, 0, Math.PI / 2);
            addCyl(group, 0, baseY + 4.4, 0, 3.2, 2.4, 3.2, silverBarMat, 0, 0, Math.PI / 2);
            addCyl(group, 0, baseY + 7.5, 0, 2.8, 1.2, 2.8, goldTrimMat);
            addCyl(group, 0, baseY + 8.15, 0, 2.15, 0.3, 2.15, getBasicMat("lootWatchFace", 0xf8fafc));
          } else if (def.id === "gold_bracelet") {
            const studMat = getSimpleMat("lootBraceletStud", color, { roughness: 0.2, metalness: 0.25, emissive: color, emissiveIntensity: 0.38 });
            addBox(group, -7, baseY, -5, 14, 1.6, 10, velvetMat);
            addBox(group, -0.75, baseY + 1.6, -0.75, 1.5, 4.2, 1.5, velvetTopMat);
            addCyl(group, 0, baseY + 5.8, 0, 1.8, 10.5, 1.8, velvetTopMat, 0, 0, Math.PI / 2);
            const segs = [-1.4, -0.7, 0, 0.7, 1.4];
            segs.forEach((ang, idx) => {
              const s = new THREE.Group();
              s.position.set(0, baseY + 5.8 + Math.cos(ang) * 2.5, Math.sin(ang) * 2.5);
              s.rotation.x = ang;
              addBox(s, -2.1, -0.42, -0.92, 4.2, 0.85, 1.85, goldTrimMat);
              if (idx === 1 || idx === 2 || idx === 3) {
                addPart(s, unitOctGeo, 0, 0.72, 0, 0.72, 0.6, 0.72, studMat);
              }
              group.add(s);
            });
          } else if (def.id === "pearl_necklace") {
            const pearlMat = getSimpleMat("lootPearl", 0xfdf2f8, { roughness: 0.16, metalness: 0.2, emissive: 0xf9a8d4, emissiveIntensity: 0.2 });
            addBox(group, -7, baseY, -5.5, 14, 1.6, 11, velvetMat);
            const easel = new THREE.Group();
            easel.position.set(0, baseY + 1.6, 1.0);
            easel.rotation.x = -0.35;
            addBox(easel, -5.0, 0, -0.9, 10.0, 11.0, 1.8, velvetTopMat);
            addBox(easel, -3.2, 11.0, -0.8, 6.4, 1.2, 1.6, velvetTopMat);
            for (let i = 0; i < 7; i++) {
              const t = (i / 6) * 2 - 1;
              const px = t * 3.4;
              const py = 5.4 + t * t * 3.8;
              addPart(easel, lowPolySphereGeo, px, py, 1.25, 1.05, 1.05, 1.05, pearlMat);
            }
            group.add(easel);
          } else {
            // ruby_ring & jewelry fallback
            const rubyMat = getSimpleMat("lootRuby", color, { roughness: 0.14, metalness: 0.25, emissive: color, emissiveIntensity: 0.4 });
            addBox(group, -5, baseY, -5, 10, 3.8, 10, velvetMat);
            const lid = new THREE.Group();
            lid.position.set(0, baseY + 3.8, -5);
            lid.rotation.x = -1.1;
            addBox(lid, -5, 0, -0.65, 10, 8.0, 1.3, velvetMat);
            addBox(lid, -4.3, 0.7, 0.55, 8.6, 6.4, 0.28, velvetTopMat);
            group.add(lid);
            const ringR = 2.6;
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * Math.PI * 2;
              const seg = new THREE.Group();
              seg.position.set(Math.sin(a) * ringR, baseY + 6.8 + Math.cos(a) * ringR, 0);
              seg.rotation.z = -a;
              addBox(seg, -1.5, -0.4, -0.75, 3.0, 0.8, 1.5, goldTrimMat);
              group.add(seg);
            }
            addCyl(group, 0, baseY + 9.4, 0, 1.3, 0.9, 1.3, goldTrimMat);
            addPart(group, unitOctGeo, 0, baseY + 10.6, 0, 2.3, 2.7, 2.3, rubyMat);
          }
        } else if (def.category === "electronics") {
          if (def.id === "phone_box") {
            const p1 = new THREE.Group();
            p1.position.set(-1.3, baseY, -0.4);
            addBox(p1, -3.7, 0, -6.6, 7.4, 1.3, 13.2, chassisDarkMat);
            addBox(p1, -3.15, 1.25, -5.8, 6.3, 0.16, 11.6, screenGlassMat);
            addBox(p1, -2.4, 1.36, -4.2, 4.8, 0.1, 1.1, cyanGlowMat);
            group.add(p1);
            const p2 = new THREE.Group();
            p2.position.set(1.2, baseY + 1.4, 0.3);
            p2.rotation.y = 0.24;
            addBox(p2, -3.7, 0, -6.6, 7.4, 1.3, 13.2, chassisMidMat);
            addBox(p2, -3.15, 1.25, -5.8, 6.3, 0.16, 11.6, screenGlassMat);
            addBox(p2, -2.4, 1.36, -4.0, 4.8, 0.1, 1.4, cyanGlowMat);
            group.add(p2);
          } else if (def.id === "tablet_slate") {
            addBox(group, -6, baseY, -3.5, 12, 1.6, 7, chassisDarkMat);
            const tab = new THREE.Group();
            tab.position.set(0, baseY + 1.6, -1.0);
            tab.rotation.x = -0.45;
            addBox(tab, -8.25, 0, -0.6, 16.5, 10.5, 1.2, chassisMidMat);
            addBox(tab, -7.45, 0.8, 0.56, 14.9, 8.9, 0.16, screenGlassMat);
            addBox(tab, -6.0, 7.6, 0.68, 12.0, 0.75, 0.1, cyanGlowMat);
            group.add(tab);
          } else if (def.id === "laptop_case") {
            addBox(group, -8.25, baseY, -5.75, 16.5, 1.4, 11.5, chassisMidMat);
            addBox(group, -7.1, baseY + 1.36, -4.2, 14.2, 0.16, 5.4, chassisDarkMat);
            addBox(group, -2.5, baseY + 1.36, 2.0, 5.0, 0.14, 2.8, trayMat);
            addCyl(group, 0, baseY + 1.6, -5.4, 0.65, 12.8, 0.65, chassisDarkMat, 0, 0, Math.PI / 2);
            const lid = new THREE.Group();
            lid.position.set(0, baseY + 1.6, -5.4);
            lid.rotation.x = -0.32;
            addBox(lid, -8.25, 0, -0.5, 16.5, 10.2, 1.0, chassisMidMat);
            addBox(lid, -7.45, 0.75, 0.45, 14.9, 8.7, 0.16, screenGlassMat);
            addBox(lid, -6.2, 7.4, 0.58, 12.4, 0.7, 0.1, cyanGlowMat);
            group.add(lid);
          } else if (def.id === "camera_rig") {
            addBox(group, -6.25, baseY, -5.0, 12.5, 8.2, 7.0, chassisDarkMat);
            addBox(group, -2.8, baseY + 8.2, -4.1, 5.6, 2.8, 5.2, chassisDarkMat);
            addBox(group, 5.4, baseY + 0.2, -1.2, 2.4, 7.8, 4.0, trayMat);
            addBox(group, 3.8, baseY + 8.2, -0.4, 2.0, 0.9, 2.0, silverBarMat);
            addCyl(group, -0.5, baseY + 4.1, 4.6, 3.4, 5.2, 3.4, chassisDarkMat, Math.PI / 2, 0, 0);
            addCyl(group, -0.5, baseY + 4.1, 5.2, 3.55, 1.0, 3.55, silverBarMat, Math.PI / 2, 0, 0);
            addCyl(group, -0.5, baseY + 4.1, 7.25, 2.75, 0.4, 2.75, screenGlassMat, Math.PI / 2, 0, 0);
            addCyl(group, -0.5, baseY + 4.1, 7.48, 1.4, 0.18, 1.4, cyanGlowMat, Math.PI / 2, 0, 0);
          } else if (def.id === "gpu_crate") {
            addBox(group, -9.0, baseY, -4.8, 18.0, 6.2, 9.6, chassisDarkMat);
            addBox(group, -8.8, baseY + 6.0, -4.6, 17.6, 0.4, 9.2, chassisMidMat);
            addBox(group, -8.6, baseY + 1.0, -5.0, 17.2, 4.2, 0.35, silverBarMat);
            [-4.2, 4.2].forEach((fx) => {
              addCyl(group, fx, baseY + 6.42, 0, 2.8, 0.4, 2.8, trayMat);
              addCyl(group, fx, baseY + 6.66, 0, 0.8, 0.2, 0.8, cyanGlowMat);
            });
            addBox(group, -7.8, baseY + 5.75, 4.55, 15.6, 0.55, 0.45, cyanGlowMat);
          } else if (def.id === "server_blade") {
            addBox(group, -9.25, baseY, -6.5, 18.5, 4.4, 13.0, chassisDarkMat);
            addBox(group, -9.1, baseY + 0.4, 6.3, 18.2, 3.6, 0.45, trayMat);
            [-7.6, 7.6].forEach((hx) => {
              addBox(group, hx - 0.5, baseY + 0.9, 6.6, 1.0, 2.6, 1.2, silverBarMat);
            });
            for (let i = 0; i < 5; i++) {
              addBox(group, -7.5 + i * 3.4, baseY + 4.4, -5.2, 1.4, 0.65, 9.8, chassisMidMat);
            }
            addBox(group, -4.6, baseY + 1.9, 6.72, 1.2, 0.7, 0.2, cyanGlowMat);
            addBox(group, -2.8, baseY + 1.9, 6.72, 1.2, 0.7, 0.2, greenGlowMat);
            addBox(group, -1.0, baseY + 1.9, 6.72, 1.2, 0.7, 0.2, cyanGlowMat);
          } else if (def.id === "vr_headset") {
            addBox(group, -5.2, baseY, 0.2, 10.4, 1.0, 4.8, trayMat);
            addBox(group, -6.25, baseY + 0.8, -0.8, 12.5, 6.2, 6.8, chassisDarkMat);
            addBox(group, -5.6, baseY + 1.5, 5.75, 11.2, 4.8, 0.55, screenGlassMat);
            addBox(group, -5.0, baseY + 3.6, 6.25, 10.0, 0.75, 0.25, cyanGlowMat);
            addBox(group, -6.15, baseY + 2.8, -4.6, 0.9, 1.8, 4.0, chassisMidMat);
            addBox(group, 5.25, baseY + 2.8, -4.6, 0.9, 1.8, 4.0, chassisMidMat);
            addBox(group, -5.8, baseY + 1.8, -5.4, 11.6, 3.8, 1.6, trayMat);
          } else {
            // drone_pack & electronics fallback
            addBox(group, -2.8, baseY, -3.4, 0.7, 0.9, 6.8, chassisMidMat);
            addBox(group, 2.1, baseY, -3.4, 0.7, 0.9, 6.8, chassisMidMat);
            addBox(group, -3.75, baseY + 0.6, -4.5, 7.5, 3.4, 9.0, chassisDarkMat);
            addPart(group, lowPolySphereGeo, 0, baseY + 2.2, 4.6, 1.15, 1.0, 0.9, cyanGlowMat);
            [Math.PI / 4, -Math.PI / 4, (Math.PI * 3) / 4, -(Math.PI * 3) / 4].forEach((ang) => {
              const arm = new THREE.Group();
              arm.position.set(0, baseY + 2.5, 0);
              arm.rotation.y = ang;
              addBox(arm, -0.55, -0.45, 0, 1.1, 0.9, 5.8, chassisMidMat);
              addCyl(arm, 0, 0.1, 5.5, 2.9, 0.7, 2.9, chassisDarkMat);
              addCyl(arm, 0, 0.52, 5.5, 0.65, 0.25, 0.65, cyanGlowMat);
              group.add(arm);
            });
          }
        } else if (def.category === "alcohol") {
          const amberGlassMat = getSimpleMat("alcAmber", 0xb45309, { roughness: 0.16, metalness: 0.25, emissive: 0x78350f, emissiveIntensity: 0.18 });
          const greenGlassMat = getSimpleMat("alcGreen", 0x166534, { roughness: 0.18, metalness: 0.2 });
          const creamLabelMat = getSimpleMat("alcLabel", 0xfef3c7, { roughness: 0.85 });
          const redFoilMat = getSimpleMat("alcRedFoil", 0xbe123c, { roughness: 0.32, metalness: 0.55 });
          const kraftMat = getSimpleMat("alcKraft", 0x92400e, { roughness: 0.88 });
          const iceMat = getSimpleMat("alcIce", 0xe0f2fe, { roughness: 0.22, metalness: 0.1 });
          if (def.id === "craft_sixpack") {
            addBox(group, -6.5, baseY, -4.4, 13.0, 6.2, 8.8, kraftMat);
            addBox(group, -0.5, baseY + 6.2, -4.2, 1.0, 4.4, 8.4, kraftMat);
            for (const bx of [-3.9, 0, 3.9]) {
              for (const bz of [-2.0, 2.0]) {
                addCyl(group, bx, baseY + 7.6, bz, 1.35, 3.8, 1.35, amberGlassMat);
                addCyl(group, bx, baseY + 9.8, bz, 0.85, 0.65, 0.85, goldTrimMat);
              }
            }
          } else if (def.id === "house_wine") {
            addCyl(group, 0, baseY + 5.2, 0, 3.0, 10.4, 3.0, greenGlassMat);
            addCyl(group, 0, baseY + 11.4, 0, 1.85, 2.4, 1.85, greenGlassMat);
            addCyl(group, 0, baseY + 14.0, 0, 1.05, 3.2, 1.05, greenGlassMat);
            addCyl(group, 0, baseY + 15.6, 0, 1.12, 2.1, 1.12, redFoilMat);
            addCyl(group, 0, baseY + 5.4, 0, 3.12, 4.2, 3.12, creamLabelMat);
          } else if (def.id === "top_shelf_whiskey") {
            addBox(group, -4.2, baseY, -3.2, 8.4, 9.6, 6.4, amberGlassMat);
            addBox(group, -3.8, baseY + 9.6, -2.8, 7.6, 1.2, 5.6, amberGlassMat);
            addCyl(group, 0, baseY + 12.2, 0, 1.4, 2.8, 1.4, amberGlassMat);
            addCyl(group, 0, baseY + 14.2, 0, 1.9, 1.6, 1.9, chassisDarkMat);
            addBox(group, -3.2, baseY + 2.6, 3.1, 6.4, 4.8, 0.4, creamLabelMat);
            addBox(group, -2.2, baseY + 4.4, 3.35, 4.4, 1.0, 0.25, goldTrimMat);
          } else if (def.id === "vintage_champagne") {
            // Silver ice bucket + tilted gold-foil champagne bottle
            addCyl(group, 0, baseY + 4.2, 0, 4.6, 8.4, 4.6, silverBarMat);
            addCyl(group, 0, baseY + 8.3, 0, 4.8, 0.65, 4.8, silverBarMat);
            addCyl(group, 0, baseY + 7.9, 0, 4.1, 0.5, 4.1, iceMat);
            const bottle = new THREE.Group();
            bottle.position.set(0.4, baseY + 7.2, 0);
            bottle.rotation.z = -0.28;
            addCyl(bottle, 0, 2.0, 0, 2.35, 6.4, 2.35, greenGlassMat);
            addCyl(bottle, 0, 6.2, 0, 1.05, 3.4, 1.05, goldTrimMat);
            addCyl(bottle, 0, 3.2, 0, 2.45, 2.2, 2.45, creamLabelMat);
            group.add(bottle);
          } else {
            // rare_scotch: mahogany presentation box + velvet backing + faceted scotch bottle
            const mahogMat = getSimpleMat("alcMahog", 0x451a03, { roughness: 0.48 });
            const velvMat = getSimpleMat("alcVelvet", 0x7f1d1d, { roughness: 0.92 });
            addBox(group, -5.8, baseY, -4.6, 11.6, 1.8, 9.2, mahogMat);
            addBox(group, -5.8, baseY + 1.8, -4.6, 11.6, 14.0, 1.6, mahogMat);
            addBox(group, -4.8, baseY + 2.2, -3.0, 9.6, 12.6, 0.6, velvMat);
            addBox(group, -5.9, baseY + 1.6, -4.7, 11.8, 0.5, 9.4, goldTrimMat);
            addBox(group, -3.2, baseY + 1.8, -1.6, 6.4, 8.8, 4.8, amberGlassMat);
            addCyl(group, 0, baseY + 11.8, 0.8, 1.35, 2.6, 1.35, amberGlassMat);
            addCyl(group, 0, baseY + 13.6, 0.8, 1.65, 1.4, 1.65, goldTrimMat);
            addBox(group, -2.5, baseY + 3.8, 3.1, 5.0, 4.2, 0.35, creamLabelMat);
            addCyl(group, 0, baseY + 6.0, 3.35, 0.9, 0.3, 0.9, goldTrimMat, Math.PI / 2, 0, 0);
          }
        } else {
          if (def.id === "cash_box") {
            const boxMat = getSimpleMat("lootCashBox", 0x134e4a, { roughness: 0.42, metalness: 0.55, emissive: color, emissiveIntensity: 0.18 });
            addBox(group, -7.75, baseY, -5.5, 15.5, 7.6, 11.0, boxMat);
            addBox(group, -7.9, baseY + 5.1, -5.65, 15.8, 0.5, 11.3, silverBarMat);
            addBox(group, -1.6, baseY + 4.3, 5.4, 3.2, 2.0, 0.85, goldTrimMat);
            addBox(group, -5.2, baseY + 4.9, -5.85, 2.0, 1.0, 0.65, silverBarMat);
            addBox(group, 3.2, baseY + 4.9, -5.85, 2.0, 1.0, 0.65, silverBarMat);
            addBox(group, -3.4, baseY + 7.6, -0.6, 0.8, 1.9, 1.2, silverBarMat);
            addBox(group, 2.6, baseY + 7.6, -0.6, 0.8, 1.9, 1.2, silverBarMat);
            addBox(group, -3.4, baseY + 9.1, -0.6, 6.8, 0.85, 1.2, silverBarMat);
          } else if (def.id === "armored_bag") {
            const bagMat = getSimpleMat("lootArmoredBag", 0x0f5132, { roughness: 0.82, metalness: 0.08, emissive: color, emissiveIntensity: 0.16 });
            addPart(group, lowPolySphereGeo, 0, baseY + 5.0, 0, 7.0, 5.6, 5.6, bagMat);
            addCyl(group, 0, baseY + 10.2, 0, 2.8, 2.2, 2.8, bagMat);
            addPart(group, lowPolySphereGeo, 0, baseY + 12.0, 0, 3.4, 1.8, 3.0, bagMat);
            addCyl(group, 0, baseY + 10.1, 0, 3.05, 0.9, 3.05, chassisDarkMat);
            addBox(group, -0.85, baseY + 9.4, 2.85, 1.7, 1.7, 0.75, goldTrimMat);
          } else {
            addBox(group, -8, baseY, -6, 16, 9.5, 12, mat);
            addBox(group, -8.15, baseY + 6.8, -6.15, 16.3, 0.6, 12.3, silverBarMat);
          }
        }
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
      if (item.facing != null) {
        group.rotation.y = -item.facing + Math.PI / 2 + (def.id === "register_cash" ? Math.PI : 0);
      } else if (def.id === "register_cash") {
        group.rotation.y = Math.PI;
      }
      return { group, ring };
    }

    function buildLootOutline(lootGroup, ringMesh, outlineMat) {
      const outRoot = new THREE.Group();
      const cloneNode = (src, dst) => {
        for (let i = 0; i < src.children.length; i++) {
          const child = src.children[i];
          if (child === ringMesh || child === dst) continue;
          if (child.isGroup) {
            const g = new THREE.Group();
            g.position.copy(child.position);
            g.rotation.copy(child.rotation);
            g.scale.copy(child.scale);
            cloneNode(child, g);
            if (g.children.length > 0) dst.add(g);
          } else if (child.isMesh && child.geometry && child.geometry !== unitPlaneGeo) {
            const m = new THREE.Mesh(child.geometry, outlineMat);
            m.position.copy(child.position);
            m.rotation.copy(child.rotation);
            const sx = child.scale.x;
            const sy = child.scale.y;
            const sz = child.scale.z;
            if (child.geometry === unitBoxGeo) {
              m.scale.set(sx + 0.56, sy + 0.56, sz + 0.56);
            } else if (child.geometry === unitCylGeo) {
              m.scale.set(sx + 0.28, sy + 0.56, sz + 0.28);
            } else {
              m.scale.set(sx + 0.28, sy + 0.28, sz + 0.28);
            }
            m.renderOrder = 2;
            dst.add(m);
          }
        }
      };
      cloneNode(lootGroup, outRoot);
      outRoot.position.copy(lootGroup.position);
      outRoot.rotation.copy(lootGroup.rotation);
      (curbEntityGroup || entityGroup).add(outRoot);
      return outRoot;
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

    const perfTimers = {
      syncEntitiesCoreMs: 0,
      fxGroupMs: 0,
      updateDynamicLightsMs: 0,
      syncDynamicEntitiesMs: 0,
      webglRenderMs: 0,
      drawHudOverlayMs: 0
    };

    function syncDynamicEntities(state, isTitleBackdrop, dt, skipCompile = false) {
      const _perf = Boolean(window.TF && window.TF._perfEnabled);
      const _tSync0 = _perf ? performance.now() : 0;
      const bp = state.blueprint;
      const p = state.players[0];

      const isNewState = lastStateRef !== state;
      if (isNewState) {
        clearDynamicRegistries();
        lastStateRef = state;
      }

      // Sync breakable window glass panes + distance-cull unbatched curbLevelGroup meshes beyond 2400u
      const cullFarSq = 2400 * 2400;
      const camX = camera.position.x;
      const camZ = camera.position.z;
      const cullMoved = isNaN(_lastCullCamX) || ((camX - _lastCullCamX) * (camX - _lastCullCamX) + (camZ - _lastCullCamZ) * (camZ - _lastCullCamZ)) > 48 * 48;
      if (cullMoved) {
        _lastCullCamX = camX;
        _lastCullCamZ = camZ;
        if (windowPanesBm) {
          for (let i = 0; i < windowPanes.length; i++) {
            const wp = windowPanes[i];
            let wantVis = false;
            if (!wp.wall.broken) {
              const dx = wp.px - camX;
              const dz = wp.pz - camZ;
              wantVis = (dx * dx + dz * dz) <= cullFarSq;
            }
            if (wantVis !== wp.vis) {
              windowPanesBm.setVisibleAt(wp.instId, wantVis);
              wp.vis = wantVis;
            }
          }
        }
        for (let i = 0; i < curbStaticCullList.length; i++) {
          const obj = curbStaticCullList[i];
          const dx = obj.position.x - camX;
          const dz = obj.position.z - camZ;
          obj.visible = (dx * dx + dz * dz) <= cullFarSq;
        }
      } else if (windowPanesBm) {
        for (let i = 0; i < windowPanes.length; i++) {
          const wp = windowPanes[i];
          if (wp.vis && wp.wall.broken) {
            windowPanesBm.setVisibleAt(wp.instId, false);
            wp.vis = false;
          }
        }
      }
      if (upperWindowGlassIm && upperWindowGlassEntries.length) {
        let uwDirty = false;
        for (let i = 0; i < upperWindowGlassEntries.length; i++) {
          const entry = upperWindowGlassEntries[i];
          if (entry.win.broken && !entry.hidden) {
            _fxDummy.position.set(0, -9999, 0);
            _fxDummy.rotation.set(0, 0, 0);
            _fxDummy.scale.set(0, 0, 0);
            _fxDummy.updateMatrix();
            upperWindowGlassIm.setMatrixAt(entry.idx, _fxDummy.matrix);
            entry.hidden = true;
            uwDirty = true;
          }
        }
        if (uwDirty) upperWindowGlassIm.instanceMatrix.needsUpdate = true;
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
        if (sh.isDual) {
          const targetWalk = isWalk ? sh.walkLitMat : sh.walkDimMat;
          const targetWait = (!isWalk && (!isFlash || flashOn)) ? sh.waitLitMat : sh.waitDimMat;
          if (sh.walkLens.material !== targetWalk) sh.walkLens.material = targetWalk;
          if (sh.waitLens.material !== targetWait) sh.waitLens.material = targetWait;
          sh.walkLens.visible = true;
          sh.waitLens.visible = true;
          continue;
        }
        const targetTex = isWalk ? sigTexWalk : isFlash ? (flashOn ? sigTexWait : sigTexWaitDim) : sigTexWait;
        if (sh.mat.map !== targetTex) {
          sh.mat.map = targetTex;
          sh.mat.needsUpdate = true;
        }
        if (sh.haloMat) {
          sh.haloMat.color.setHex(isWalk ? 0xdbeafe : 0xfb923c);
          const sigScale = 0.55 + 0.60 * currentNightEmissive;
          sh.haloMat.opacity = (isFlash && !flashOn ? 0.08 : NIGHT_THEME.haloSignalOpacity) * sigScale;
        }
      }

      if (crosswalkDualEntries.length && crosswalkWalkIm && crosswalkWaitIm) {
        let walkDirty = false;
        let waitDirty = false;
        for (let i = 0; i < crosswalkDualEntries.length; i++) {
          const ce = crosswalkDualEntries[i];
          const pr = ce.pr;
          const cycle = pr.signalCycle || 20;
          const half = cycle / 2;
          const phase = pr.signalPhase || 0;
          const localT = (sigTime + phase + (pr.signalAxis === "v" ? half : 0)) % cycle;
          const isWalk = localT < half - 2.2;
          const isFlash = !isWalk && localT < half;
          const flashOn = isFlash && Math.floor(sigTime * 4) % 2 === 0;
          const wantWait = !isWalk && (!isFlash || flashOn);
          if (isWalk !== ce.lastWalkLit) {
            crosswalkWalkIm.setColorAt(ce.idx, isWalk ? _sigWalkLitCol : _sigWalkDimCol);
            ce.lastWalkLit = isWalk;
            walkDirty = true;
          }
          if (wantWait !== ce.lastWaitLit) {
            crosswalkWaitIm.setColorAt(ce.idx, wantWait ? _sigWaitLitCol : _sigWaitDimCol);
            ce.lastWaitLit = wantWait;
            waitDirty = true;
          }
        }
        if (walkDirty && crosswalkWalkIm.instanceColor) crosswalkWalkIm.instanceColor.needsUpdate = true;
        if (waitDirty && crosswalkWaitIm.instanceColor) crosswalkWaitIm.instanceColor.needsUpdate = true;
      }

      // Occasional flicker on damaged streetlights
      const streetLightFactor = 0.15 + 0.85 * currentNightEmissive;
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
        const fe = f * streetLightFactor;
        fs.lightEntry.intensity = fs.baseIntensity * fe;
        fs.glowMat.opacity = fs.baseGlowOpacity * fe;
        if (fs.haloMat) fs.haloMat.opacity = NIGHT_THEME.haloBulbOpacity * 0.5 * fe;
        fs.bulbMat.color.setRGB(0.10 + 0.62 * fe, 0.09 + 0.48 * fe, 0.10 + 0.24 * fe, THREE.SRGBColorSpace);
      }

      // Gentle rare flicker on buzzing storefront signs (stays readable during dips)
      const signHaloFactor = 0.28 + 0.72 * currentNightEmissive;
      for (let i = 0; i < flickeringSigns.length; i++) {
        const fsg = flickeringSigns[i];
        const t = sigTime + fsg.seed;
        const inBurst = Math.sin(t * 0.67) > 0.68 || Math.sin(t * 1.13 + 1.9) > 0.82;
        let f;
        if (!inBurst) {
          f = 0.95 + 0.05 * Math.sin(t * 5.2);
        } else {
          const p1 = Math.sin(t * 34.0) * Math.sin(t * 57.0 + 1.1);
          f = p1 > 0.14 ? 0.24 : p1 < -0.22 ? 0.48 : 0.85;
        }
        fsg.mat.color.setRGB(f, f, f, THREE.SRGBColorSpace);
        if (fsg.haloMat) {
          fsg.haloMat.opacity = fsg.baseHaloOpacity * signHaloFactor * Math.max(0.08, (f - 0.18) / 0.82);
        }
      }

      // Gentle shimmer scroll on park pond water
      pondWaterTex.offset.x = (sigTime * 0.018) % 1;
      pondWaterTex.offset.y = (sigTime * 0.009) % 1;

      // Animate flowing park fountain water ripples, cascades & parabolic droplet pool
      for (let fi = 0; fi < fountainAnims.length; fi++) {
        const fa = fountainAnims[fi];
        fa.waterDisc.rotation.y = sigTime * 0.32;
        fa.midWaterDisc.rotation.y = -sigTime * 0.48;
        for (let ri = 0; ri < fa.ripples.length; ri++) {
          const rp = fa.ripples[ri];
          const p = (sigTime * 0.65 + rp.phase) % 1;
          const sc = fa.r * (0.28 + p * 0.60);
          rp.mesh.scale.set(sc, sc, 1);
          rp.mesh.visible = p < 0.94;
        }
        for (let si = 0; si < fa.streams.length; si++) {
          const st = fa.streams[si];
          const wPulse = 5.0 + Math.sin(sigTime * 6.5 + st.phase) * 0.8;
          st.mesh.scale.set(wPulse, 13.5, 1);
        }
        if (fountainDropIm) {
          for (let pi = 0; pi < fa.droplets.length; pi++) {
            const dr = fa.droplets[pi];
            const t = (sigTime * 1.15 + dr.phase) % 1;
            if (dr.upper) {
              const rad = t * (fa.r * 0.42);
              const y = 46.5 + 8.5 * t - 27.5 * t * t;
              _fxDummy.position.set(fa.x + Math.cos(dr.angle) * rad, y, fa.y + Math.sin(dr.angle) * rad);
            } else {
              const rad = fa.r * (0.48 + t * 0.34);
              const y = 27.8 + 3.0 * t - 16.5 * t * t;
              _fxDummy.position.set(fa.x + Math.cos(dr.angle) * rad, y, fa.y + Math.sin(dr.angle) * rad);
            }
            _fxDummy.rotation.set(0, 0, 0);
            _fxDummy.scale.set(1.25, 1.45, 1.25);
            _fxDummy.updateMatrix();
            fountainDropIm.setMatrixAt(dr.idx, _fxDummy.matrix);
          }
        }
      }
      if (fountainDropIm && fountainAnims.length) {
        fountainDropIm.instanceMatrix.needsUpdate = true;
      }

      // Collect visible vision cones and round-robin raycast at most 3 per frame for flat CPU time
      for (const entry of coneMeshes.values()) {
        entry.mesh.visible = false;
      }
      coneFrameQueue.length = 0;
      const curbH = getCurbHeight(bp);
      const cEnt = getCurbEntityGroup(curbH);

      // Update frustum once per frame before culling cops, civilians, roaming civs & cruisers
      camera.updateMatrixWorld();
      _cullProjScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _cullFrustum.setFromProjectionMatrix(_cullProjScreen);

      // Cops (distance + frustum culled on fig.root)
      const liveCopIds = new Set();
      const rangeMult = state.heatLevel >= 3 ? 1.12 : 1;
      const { TUNING } = window.TF.config;
      const defCopRange = TUNING.copVisionRange || 340;
      const defCopHalfAngle = TUNING.copVisionHalfAngle || 0.68;
      const copCullDist = 1150;
      const copDistMult = isTitleBackdrop ? 1.15 : 1.0;
      for (const cop of state.cops || []) {
        liveCopIds.add(cop.id);
        const effCopCull = (cop.state === "chase" ? 1800 : copCullDist) * copDistMult;
        const cdx = cop.x - camX;
        const cdz = cop.y - camZ;
        const distSq = cdx * cdx + cdz * cdz;
        let fig = copMeshes.get(cop.id);
        if (distSq > effCopCull * effCopCull) {
          if (fig) fig.root.visible = false;
          continue;
        }
        const distToCam = Math.sqrt(distSq);
        const copTargetGY = getActorElevationY(bp, cop);
        if (cop._groundY == null) cop._groundY = copTargetGY;
        else cop._groundY += (copTargetGY - cop._groundY) * Math.min(1, (dt || 0.016) * 14);
        _cullSphere.center.set(cop.x, cop._groundY + 26, cop.y);
        _cullSphere.radius = 42;
        const copVisible = isTitleBackdrop || _cullFrustum.intersectsSphere(_cullSphere);
        if (!copVisible) {
          if (fig) fig.root.visible = false;
          continue;
        }
        if (!fig) {
          const variant = window.TF.config.resolveHumanoidVariant(
            "cop",
            cop.variantIdx != null ? cop.variantIdx : cop.id
          );
          fig = createLowPolyHuman(variant, "cop");
          entityGroup.add(fig.root);
          copMeshes.set(cop.id, fig);
        }
        fig.root.visible = true;
        animateHuman(fig, cop, "cop", state.time, cop._groundY);
        if (!cop.dead && distToCam < 950) {
          const col = cop.state === "chase" ? 0xef4444 : cop.state === "investigate" ? 0xf59e0b : 0x3b82f6;
          coneFrameQueue.push([`cop_${cop.id}`, cop.x, cop.y, cop.angle, cop.viewHalfAngle || defCopHalfAngle, (cop.viewRange || defCopRange) * rangeMult, col, cop.state === "chase" ? 0.22 : 0.14, cop._groundY + 1.6]);
        }
      }
      for (const [id, fig] of copMeshes) {
        if (!liveCopIds.has(id)) {
          entityGroup.remove(fig.root);
          copMeshes.delete(id);
        }
      }

      // Civilians & Shopkeepers (shared rig with role-specific variant textures/palettes; distance + frustum culled)
      const civCullDist = 1050;
      const civDistMult = isTitleBackdrop ? 1.15 : 1.0;
      for (let i = 0; i < (state.civilians || []).length; i++) {
        const civ = state.civilians[i];
        const effCivCull = ((civ.witnessTimer > 0 || civ.alerted || civ.panicked) ? 1400 : civCullDist) * civDistMult;
        const cdx = civ.x - camX;
        const cdz = civ.y - camZ;
        const distSq = cdx * cdx + cdz * cdz;
        let fig = civMeshes.get(civ.id);
        if (distSq > effCivCull * effCivCull) {
          if (fig) fig.root.visible = false;
          continue;
        }
        const civTargetGY = getActorElevationY(bp, civ);
        if (civ._groundY == null) civ._groundY = civTargetGY;
        else civ._groundY += (civTargetGY - civ._groundY) * Math.min(1, (dt || 0.016) * 14);
        _cullSphere.center.set(civ.x, civ._groundY + 26, civ.y);
        _cullSphere.radius = 42;
        const civVisible = isTitleBackdrop || _cullFrustum.intersectsSphere(_cullSphere);
        if (!civVisible) {
          if (fig) fig.root.visible = false;
          continue;
        }
        if (!fig) {
          const variant = window.TF.config.resolveHumanoidVariant(
            civ.role || "civilian",
            civ.variantIdx != null ? civ.variantIdx : i
          );
          fig = createLowPolyHuman(variant, "civ");
          entityGroup.add(fig.root);
          civMeshes.set(civ.id, fig);
        }
        fig.root.visible = true;
        animateHuman(fig, civ, "civ", state.time, civ._groundY);
      }

      // Roaming Civilians (distance + frustum culling, far animation throttling, single-draw-call contact shadow pool)
      {
        const rList = state.roamingCivs || [];
        roamingAnimFrame++;
        const civCfg = (TUNING && TUNING.civilians) || {};
        const cullDist = civCfg.cullDist != null ? civCfg.cullDist : 1050;
        const animThrottleDist = civCfg.animThrottleDist != null ? civCfg.animThrottleDist : 650;

        if ((rList.length > 0 || (state.cruisers && state.cruisers.length > 0)) && !roamingShadowIm) {
          roamingShadowIm = new THREE.InstancedMesh(unitPlaneGeo, contactShadowMat, TOTAL_SHADOW_CAP);
          roamingShadowIm.renderOrder = 1;
          roamingShadowIm.frustumCulled = false;
          entityGroup.add(roamingShadowIm);
        }

        roamingCivCullStats.total = rList.length;
        roamingCivCullStats.visible = 0;
        roamingCivCullStats.culled = 0;
        roamingCivCullStats.throttled = 0;
        const liveRoamingIds = new Set();

        const rcDistMult = isTitleBackdrop ? 1.15 : 1.0;
        for (let i = 0; i < rList.length; i++) {
          const rc = rList[i];
          liveRoamingIds.add(rc.id);
          const effRcCull = ((rc.witnessTimer > 0 || rc.alerted) ? Math.max(cullDist, 1400) : cullDist) * rcDistMult;
          const rdx = rc.x - camX;
          const rdz = rc.y - camZ;
          const distSq = rdx * rdx + rdz * rdz;
          let fig = roamingCivMeshes.get(rc.id);
          if (distSq > effRcCull * effRcCull) {
            if (fig) fig.root.visible = false;
            if (roamingShadowIm && i < ROAMING_SHADOW_CAP) roamingShadowIm.setMatrixAt(i, ZERO_MATRIX);
            roamingCivCullStats.culled++;
            continue;
          }
          const distToCam = Math.sqrt(distSq);
          const rcTargetGY = getGroundHeightAt(bp, rc.x, rc.y);
          if (rc._groundY == null) rc._groundY = rcTargetGY;
          else rc._groundY += (rcTargetGY - rc._groundY) * Math.min(1, (dt || 0.016) * 14);

          _cullSphere.center.set(rc.x, rc._groundY + 26, rc.y);
          _cullSphere.radius = 34;
          const inRangeAndFrustum = isTitleBackdrop || _cullFrustum.intersectsSphere(_cullSphere);

          if (!inRangeAndFrustum) {
            if (fig) fig.root.visible = false;
            if (roamingShadowIm && i < ROAMING_SHADOW_CAP) roamingShadowIm.setMatrixAt(i, ZERO_MATRIX);
            roamingCivCullStats.culled++;
            continue;
          }

          if (!fig) {
            const variant = window.TF.config.resolveHumanoidVariant(
              rc.role || "civ_commuter",
              rc.variantIdx != null ? rc.variantIdx : i
            );
            fig = createLowPolyHuman(variant, "civ");
            entityGroup.add(fig.root);
            roamingCivMeshes.set(rc.id, fig);
          }
          fig.root.visible = true;

          if (distToCam > animThrottleDist) {
            roamingCivCullStats.throttled++;
            fig.root.position.set(rc.x, rc._groundY, rc.y);
            fig.root.rotation.y = -rc.angle;
            if (((roamingAnimFrame + i) % 3) === 0 || !rc._animInit) {
              animateHuman(fig, rc, "civ", state.time, rc._groundY);
              rc._animInit = true;
            }
          } else {
            animateHuman(fig, rc, "civ", state.time, rc._groundY);
            rc._animInit = true;
          }

          if (roamingShadowIm && i < ROAMING_SHADOW_CAP) {
            if (!rc.dead && !(rc.knockoutTimer > 0)) {
              _shadowPos.set(rc.x, rc._groundY + 0.34, rc.y);
              _shadowMat4.compose(_shadowPos, _shadowQuat, _shadowScale);
              roamingShadowIm.setMatrixAt(i, _shadowMat4);
            } else {
              roamingShadowIm.setMatrixAt(i, ZERO_MATRIX);
            }
          }
          roamingCivCullStats.visible++;
        }

        if (roamingShadowIm) {
          for (let i = rList.length; i < ROAMING_SHADOW_CAP; i++) {
            roamingShadowIm.setMatrixAt(i, ZERO_MATRIX);
          }
          // Police patrol cruisers (distance + frustum culling, pooled shadow slots, <= 8 draw calls each)
          const crList = state.cruisers || [];
          const crCfg = (TUNING && TUNING.cruisers) || {};
          const crCullDist = crCfg.cullDist != null ? crCfg.cullDist : 1400;
          const crNight = (state.atmosphere && state.atmosphere.nightFactor) || 0;
          const crVisRange = (crCfg.visionRange || 250) * (1 - crNight * (1 - (crCfg.visionNightMult != null ? crCfg.visionNightMult : 0.68)));
          const crVisHalf = crCfg.visionHalfAngle != null ? crCfg.visionHalfAngle : 0.83;
          cruiserCullStats.total = crList.length;
          cruiserCullStats.visible = 0;
          cruiserCullStats.culled = 0;
          cruiserCullStats.drawCallsPerCruiser = crNight > 0.25 ? 5 : 4;
          window.TF.LAST_CRUISER_DRAW_CALLS = cruiserCullStats.drawCallsPerCruiser;
          const liveCruiserIds = new Set();

          for (let ci = 0; ci < crList.length; ci++) {
            const cr = crList[ci];
            liveCruiserIds.add(cr.id);
            const distToCam = Math.hypot(cr.x - camera.position.x, cr.y - camera.position.z);
            _cullSphere.center.set(cr.x, 26, cr.y);
            _cullSphere.radius = 92;
            const visible = isTitleBackdrop
              ? (distToCam <= crCullDist * 1.15)
              : (distToCam <= crCullDist && _cullFrustum.intersectsSphere(_cullSphere));
            let rig = cruiserMeshes.get(cr.id);
            const shadowSlot = ROAMING_SHADOW_CAP + ci;
            if (!visible) {
              if (rig) rig.root.visible = false;
              if (shadowSlot < TOTAL_SHADOW_CAP) roamingShadowIm.setMatrixAt(shadowSlot, ZERO_MATRIX);
              cruiserCullStats.culled++;
              continue;
            }
            if (!rig) {
              rig = createPoliceCruiserRig();
              entityGroup.add(rig.root);
              cruiserMeshes.set(cr.id, rig);
            }
            rig.root.visible = true;
            rig.root.position.set(cr.x, 0, cr.y);
            rig.root.rotation.y = -cr.angle;
            updatePoliceCruiserRig(rig, cr, crNight);

            if (shadowSlot < TOTAL_SHADOW_CAP) {
              _shadowPos.set(cr.x, 0.34, cr.y);
              _cruiserYawQuat.setFromAxisAngle(_yAxis, -cr.angle);
              _cruiserShadowQuat.copy(_cruiserYawQuat).multiply(_shadowQuat);
              _shadowMat4.compose(_shadowPos, _cruiserShadowQuat, _cruiserShadowScale);
              roamingShadowIm.setMatrixAt(shadowSlot, _shadowMat4);
            }
            if (cr.state === "patrol" && distToCam < 950) {
              const wx = cr.x + Math.cos(cr.angle) * 34;
              const wy = cr.y + Math.sin(cr.angle) * 34;
              coneFrameQueue.push([`cr_${cr.id}`, wx, wy, cr.angle, crVisHalf, crVisRange, 0x3b82f6, 0.11, 1.4]);
            }
            cruiserCullStats.visible++;
          }
          for (let i = ROAMING_SHADOW_CAP + crList.length; i < TOTAL_SHADOW_CAP; i++) {
            roamingShadowIm.setMatrixAt(i, ZERO_MATRIX);
          }
          for (const [id, rig] of cruiserMeshes) {
            if (!liveCruiserIds.has(id)) {
              entityGroup.remove(rig.root);
              if (rig && typeof rig.dispose === "function") rig.dispose();
              cruiserMeshes.delete(id);
            }
          }
          roamingShadowIm.instanceMatrix.needsUpdate = true;
        } else {
          window.TF.LAST_CRUISER_DRAW_CALLS = 4;
        }
        for (const [id, fig] of roamingCivMeshes) {
          if (!liveRoamingIds.has(id)) {
            entityGroup.remove(fig.root);
            roamingCivMeshes.delete(id);
          }
        }
      }

      // Loot (instanced per geometry+material; pulsing halo rings instanced separately; targeted outline in entityGroup)
      const brokenCaseIds = new Set();
      const targetedLootId = state.targetedLoot ? state.targetedLoot.id : null;
      const rarityCfg = (window.TF.config && window.TF.config.RARITY_INFO) || null;
      const dynChunkSize = (!bp.isHideout && bp.world && (bp.world.gridCols || 0) >= 4) ? 1856 : 0;
      const lootList = state.loot || [];
      if (!lootBatch && lootList.length) {
        lootBatch = createDynamicInstanceBatch(cEnt, dynChunkSize);
        const ringEntries = [];
        for (let i = 0; i < lootList.length; i++) {
          const item = lootList[i];
          const entry = buildLootMesh(item, curbH);
          lootBatch.addGroup(item.id, entry.group, new Set([entry.ring]));
          ringEntries.push({
            item,
            baseY: entry.ring.position.y,
            color: entry.ring.material.color,
            wasVisible: true
          });
          entry.outlineGroup = null;
          lootMeshes.set(item.id, entry);
        }
        lootBatch.finalize();
        lootRingBatches = [];
        if (ringEntries.length) {
          const sharedLootRingMat = getBasicMat("lring_shared", 0xffffff, {
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
            depthWrite: false
          });
          const im = new THREE.InstancedMesh(unitRingGeo, sharedLootRingMat, ringEntries.length);
          im.frustumCulled = false;
          batchEuler.set(-Math.PI / 2, 0, 0);
          batchQuat.setFromEuler(batchEuler);
          batchScale.set(13, 13, 1);
          for (let i = 0; i < ringEntries.length; i++) {
            const re = ringEntries[i];
            batchPos.set(re.item.x, re.baseY, re.item.y);
            _lootRingMat4.compose(batchPos, batchQuat, batchScale);
            im.setMatrixAt(i, _lootRingMat4);
            im.setColorAt(i, re.color);
          }
          im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
          cEnt.add(im);
          lootRingBatches.push({ im, entries: ringEntries });
        }
      }
      const tmpRingMat = tmpTarget;
      if (lootBatch) {
        for (let i = 0; i < lootList.length; i++) {
          const item = lootList[i];
          const entry = lootMeshes.get(item.id);
          if (!entry) continue;
          lootBatch.setVisible(item.id, !item.taken);
          const isTargeted = !item.taken && targetedLootId === item.id;
          if (isTargeted && !entry.outlineGroup) {
            const rLvl = (item.def && item.def.rarity) || 1;
            const rHexStr = (rarityCfg && rarityCfg[rLvl] && rarityCfg[rLvl].color) || "#f5b942";
            const rHex = parseInt(rHexStr.replace("#", ""), 16);
            const outlineMat = getBasicMat(`lootOutline_${rHexStr}`, rHex, {
              side: THREE.BackSide,
              transparent: true,
              opacity: 0.92,
              depthWrite: false
            });
            entry.outlineGroup = buildLootOutline(entry.group, entry.ring, outlineMat);
          }
          if (entry.outlineGroup) {
            entry.outlineGroup.visible = isTargeted;
          }
          if (item.glassCaseId && item.caseBroken) brokenCaseIds.add(item.glassCaseId);
        }
      }
      if (lootRingBatches) {
        batchEuler.set(-Math.PI / 2, 0, 0);
        batchQuat.setFromEuler(batchEuler);
        const pulseMaxSq = 1600 * 1600;
        for (let bi = 0; bi < lootRingBatches.length; bi++) {
          const rb = lootRingBatches[bi];
          let dirty = false;
          for (let i = 0; i < rb.entries.length; i++) {
            const re = rb.entries[i];
            if (re.item.taken) {
              if (re.wasVisible) {
                re.wasVisible = false;
                rb.im.setMatrixAt(i, ZERO_MATRIX);
                dirty = true;
              }
            } else {
              const rdx = re.item.x - camX;
              const rdz = re.item.y - camZ;
              if (rdx * rdx + rdz * rdz <= pulseMaxSq) {
                re.wasVisible = true;
                const pulse = 0.85 + Math.sin(state.time * 3.5 + re.item.x * 0.03) * 0.15;
                const s = 13 * pulse;
                batchPos.set(re.item.x, re.baseY, re.item.y);
                batchScale.set(s, s, 1);
                _lootRingMat4.compose(batchPos, batchQuat, batchScale);
                rb.im.setMatrixAt(i, _lootRingMat4);
                dirty = true;
              }
            }
          }
          if (dirty) rb.im.instanceMatrix.needsUpdate = true;
        }
      }
      void tmpRingMat;

      // Shared breakable glass display case hoods (batched via InstancedMesh, hidden per case when smashed)
      if (!glassCaseBatch && glassCaseSpecs.length) {
        glassCaseBatch = createDynamicInstanceBatch(cEnt, dynChunkSize);
        for (const spec of glassCaseSpecs) {
          const caseGroup = new THREE.Group();
          const cx = spec.x + spec.w / 2;
          const cz = spec.y + spec.h / 2;
          const gcBaseY = spec.baseY != null ? (spec.baseY - curbH) : 0;
          caseGroup.position.set(cx, gcBaseY, cz);
          const postMat = getSimpleMat(spec.isElec ? "gcPostTech" : "gcPostGold", spec.isElec ? 0x38bdf8 : 0xd4a24c);
          const capMat = getSimpleMat(spec.isElec ? "gcCapTech" : "gcCapDark", spec.isElec ? 0x1e293b : 0x272c38);
          const glassCaseMat = getSimpleMat("glassCaseHood", 0x93c5fd, {
            transparent: true,
            opacity: 0.22,
            depthWrite: false,
            side: THREE.DoubleSide
          });
          const cy0 = WORLD_POLISH.lootSurfaceHeight;
          const ch = 22;
          const hw = spec.w / 2;
          const hh = spec.h / 2;
          // 4 slim vertical corner posts matching the exact multi-slot unit footprint
          [[-hw + 0.1, -hh + 0.1], [hw - 1.2, -hh + 0.1], [-hw + 0.1, hh - 1.2], [hw - 1.2, hh - 1.2]].forEach(([px, pz]) => {
            addBox(caseGroup, px, cy0, pz, 1.1, ch, 1.1, postMat);
          });
          // 4 vertical glass panes inset strictly above stand top / below cap and between corner posts (zero coplanar clipping)
          const paneEps = 0.28;
          const paneH = ch - paneEps * 2;
          const paneMidY = cy0 + paneEps + paneH / 2;
          const paneW = Math.max(2, spec.w - 2.4);
          const paneD = Math.max(2, spec.h - 2.4);
          const zOff = Math.max(0.5, hh - 0.65);
          const xOff = Math.max(0.5, hw - 0.65);
          [
            [0, zOff, paneW, 0],
            [0, -zOff, paneW, 0],
            [xOff, 0, paneD, Math.PI / 2],
            [-xOff, 0, paneD, Math.PI / 2]
          ].forEach(([px, pz, pw, ry]) => {
            const pane = new THREE.Mesh(unitPlaneGeo, glassCaseMat);
            pane.position.set(px, paneMidY, pz);
            pane.scale.set(pw, paneH, 1);
            if (ry) pane.rotation.y = ry;
            pane.renderOrder = 3;
            caseGroup.add(pane);
          });
          addBox(caseGroup, -hw - 0.6, cy0 + ch, -hh - 0.6, spec.w + 1.2, 2.2, spec.h + 1.2, capMat);
          glassCaseBatch.addGroup(spec.id, caseGroup);
          glassCaseMeshes.set(spec.id, caseGroup);
        }
        glassCaseBatch.finalize();
      }
      if (glassCaseBatch) {
        for (const spec of glassCaseSpecs) {
          glassCaseBatch.setVisible(spec.id, !brokenCaseIds.has(spec.id));
        }
      }

      // Shared LED on/off lens materials (physical lens stays visible at all times)
      const ledOnMat = getBasicMat("ledOnRed", 0xff3838);
      ledOnMat.color.setRGB(0.93 + 0.07 * currentNightEmissive, 0.22 + 0.05 * currentNightEmissive, 0.22 + 0.05 * currentNightEmissive, THREE.SRGBColorSpace);
      const ledOffMat = getSimpleMat("ledOffLens", 0x2a0f14, { roughness: 0.2, metalness: 0.15 });
      const ledBezelMat = getSimpleMat("ledBezel", 0x111827, { roughness: 0.4, metalness: 0.6 });

      // Security cameras
      for (const cam of state.cameras || []) {
        let entry = camMeshes.get(cam.id);
        if (!entry) {
          const camLot = findLotAt(bp.lots || [], cam.x, cam.y, cam.lotId);
          const ceilY = cam.mountY != null ? cam.mountY : (camLot && camLot.isIndoor ? getLotWallHeight(camLot) - 0.15 : 76);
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
            const bezel = new THREE.Mesh(unitCylGeo, ledBezelMat);
            bezel.position.set(5.2, -1, 0);
            bezel.rotation.z = Math.PI / 2;
            bezel.scale.set(2.2, 0.9, 2.2);
            head.add(bezel);
            led = new THREE.Mesh(lowPolySphereGeo, ledOffMat);
            led.position.set(5.6, -1, 0);
            led.scale.set(1.6, 1.6, 1.6);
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
            const bezel = new THREE.Mesh(unitCylGeo, ledBezelMat);
            bezel.position.set(10.5, 0, 0);
            bezel.rotation.z = Math.PI / 2;
            bezel.scale.set(2.2, 0.9, 2.2);
            head.add(bezel);
            led = new THREE.Mesh(lowPolySphereGeo, ledOffMat);
            led.position.set(10.9, 0, 0);
            led.scale.set(1.6, 1.6, 1.6);
            head.add(led);
          }
          pivot.add(head);
          cEnt.add(pivot);
          entry = { pivot, head, led };
          camMeshes.set(cam.id, entry);
        }
        const camDx = cam.x - camX;
        const camDz = cam.y - camZ;
        const camDistSq = camDx * camDx + camDz * camDz;
        const camVisible = camDistSq <= 1400 * 1400;
        entry.pivot.visible = camVisible;
        if (!camVisible) continue;
        entry.head.rotation.y = -cam.angle;
        entry.head.rotation.z = cam.disabled ? -0.65 : -0.22;
        const camLedOn = !cam.disabled && (cam.alertTimer > 0 || Math.sin(state.time * 5 + cam.phase) > 0);
        entry.led.visible = true;
        entry.led.material = camLedOn ? ledOnMat : ledOffMat;
        if (!cam.disabled && camDistSq < 750 * 750) {
          const col = cam.alertTimer > 0 ? 0xef4444 : 0xf59e0b;
          coneFrameQueue.push([`cam_${cam.id}`, cam.x, cam.y, cam.angle, cam.halfAngle || 0.34, cam.range || 200, col, cam.alertTimer > 0 ? 0.24 : 0.14, curbH + 1.6]);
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
          syncVisionCone(q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], bp, state, doRay, q[8] != null ? q[8] : 1.6);
        }
        coneUpdateCursor = (start + Math.min(3, qLen)) % qLen;
      }

      // Locked doors — static frame/leaf/hardware batched via InstancedMesh; exterior LED stays live
      const doorList = state.lockedDoors || [];
      if (!doorBatch && doorList.length) {
        doorBatch = createDynamicInstanceBatch(cEnt, dynChunkSize);
        const extDoorLedSpecs = [];
        for (const d of doorList) {
          const g = new THREE.Group();
          const isVault = d.variant === "vault" || d.label === "VAULT";
          const dLot = (bp.lots || []).find((ll) => ll.id === d.lotId);
          const isResidential = d.style === "residential" || (dLot && dLot.type === "residential_home");
          const horiz = d.w >= d.h;
          const cx = d.x + d.w / 2;
          const cz = d.y + d.h / 2;
          const frameMatD = isResidential
            ? getSimpleMat("resDoorTrim", 0xf1ede6, { roughness: 0.72 })
            : getSimpleMat("secDoorFrame", 0x111827, { roughness: 0.45, metalness: 0.55 });
          const resLeafHex = dLot && dLot.variant === "brick_ranch" ? 0x244234 : dLot && dLot.variant === "craftsman_sage" ? 0x24344c : 0x6e262c;
          const leafMat = isResidential
            ? getSimpleMat(`resDoorLeaf_${dLot ? dLot.variant : "def"}`, resLeafHex, { roughness: 0.65 })
            : getSimpleMat(isVault ? "vaultDoorLeaf" : "secDoorLeaf", isVault ? 0x9aa8bc : 0x7c8a9e, { map: brushedMetalDoorTex, metalness: 0.55, roughness: 0.44 });
          const panelMat = isResidential
            ? getSimpleMat(`resDoorPanel_${dLot ? dLot.variant : "def"}`, resLeafHex, { roughness: 0.78 })
            : getSimpleMat("secDoorPanel", 0x1e2633, { metalness: 0.35, roughness: 0.6 });
          const stripeMat = getBasicMat(isVault ? "vaultStripe" : "secDoorStripe", isVault ? 0xf5b942 : 0xf97316);
          const hwMat = isResidential
            ? getSimpleMat("resBrass", 0xd4a348, { metalness: 0.72, roughness: 0.32 })
            : getSimpleMat("secDoorHw", 0xb8c4d4, { metalness: 0.72, roughness: 0.28 });
          const plateMat = getSimpleMat("secDoorPlate", 0x475569, { metalness: 0.6, roughness: 0.4 });

          const thick = horiz ? d.h : d.w;
          const span = horiz ? d.w : d.h;
          const leafThick = Math.max(4, thick - 4.5);
          const jambThick = Math.min(4.8, span * 0.14);

          if (horiz) {
            // Thicker stepped frame/casing trim proud by 1.2 past wall face
            addBox(g, d.x, 0, d.y - 1.2, jambThick, 72, d.h + 2.4, frameMatD);
            addBox(g, d.x + d.w - jambThick, 0, d.y - 1.2, jambThick, 72, d.h + 2.4, frameMatD);
            addBox(g, d.x - 0.5, 68.5, d.y - 1.4, d.w + 1.0, 3.8, d.h + 2.8, frameMatD);
            const leafZ = cz - leafThick / 2;
            const leafW = Math.max(4, d.w - jambThick * 2);
            addBox(g, d.x + jambThick, 0, leafZ, leafW, 68.5, leafThick, leafMat);
            if (isResidential) {
              // 4-panel recessed wood molding + brass knob (no crash bar, stripe, or keypad)
              const pw = Math.max(2, leafW * 0.36);
              addBox(g, d.x + jambThick + 3, 42, leafZ - 0.4, pw, 19, leafThick + 0.8, panelMat);
              addBox(g, d.x + d.w - jambThick - pw - 3, 42, leafZ - 0.4, pw, 19, leafThick + 0.8, panelMat);
              addBox(g, d.x + jambThick + 3, 10, leafZ - 0.4, pw, 24, leafThick + 0.8, panelMat);
              addBox(g, d.x + d.w - jambThick - pw - 3, 10, leafZ - 0.4, pw, 24, leafThick + 0.8, panelMat);
              const knobX = d.x + d.w - jambThick - 6;
              addBox(g, knobX - 1.5, 31.5, leafZ - 2.2, 3.0, 3.0, leafThick + 4.4, hwMat);
            } else {
              // Upper/lower recessed molding panels
              addBox(g, d.x + jambThick + 3, 44, leafZ - 0.45, Math.max(2, leafW - 6), 18, leafThick + 0.9, panelMat);
              addBox(g, d.x + jambThick + 3, 8, leafZ - 0.45, Math.max(2, leafW - 6), 20, leafThick + 0.9, panelMat);
              // Slimmer recessed accent/warning strip
              addBox(g, d.x + jambThick + 1.5, 35.5, leafZ - 0.55, Math.max(2, leafW - 3), 3.5, leafThick + 1.1, stripeMat);
              // Horizontal metallic crash/push-bar on two mounting brackets
              const pushW = Math.max(8, leafW * 0.56);
              const pushX = cx - pushW / 2;
              addBox(g, pushX, 28.5, leafZ - 2.1, pushW, 2.4, leafThick + 4.2, hwMat);
              addBox(g, pushX, 27.6, leafZ - 1.2, 2.8, 4.2, leafThick + 2.4, plateMat);
              addBox(g, pushX + pushW - 2.8, 27.6, leafZ - 1.2, 2.8, 4.2, leafThick + 2.4, plateMat);
              // Metallic lock plate / cylinder escutcheon & keypad
              const barX = d.x + d.w - jambThick - Math.min(10, leafW * 0.25);
              addBox(g, barX - 0.5, 39.5, leafZ - 0.9, 5.2, 9.5, leafThick + 1.8, getSimpleMat("keypad", 0x0f172a));
              addBox(g, barX + 0.8, 45.2, leafZ - 1.1, 2.6, 2.0, leafThick + 2.2, getBasicMat("kpLed", 0xf5b942));
              addBox(g, barX - 4.8, 29.0, leafZ - 0.85, 3.2, 6.2, leafThick + 1.7, plateMat);
            }
          } else {
            // Thicker stepped frame/casing trim proud by 1.2 past wall face
            addBox(g, d.x - 1.2, 0, d.y, d.w + 2.4, 72, jambThick, frameMatD);
            addBox(g, d.x - 1.2, 0, d.y + d.h - jambThick, d.w + 2.4, 72, jambThick, frameMatD);
            addBox(g, d.x - 1.4, 68.5, d.y - 0.5, d.w + 2.8, 3.8, d.h + 1.0, frameMatD);
            const leafX = cx - leafThick / 2;
            const leafD = Math.max(4, d.h - jambThick * 2);
            addBox(g, leafX, 0, d.y + jambThick, leafThick, 68.5, leafD, leafMat);
            if (isResidential) {
              const pd = Math.max(2, leafD * 0.36);
              addBox(g, leafX - 0.4, 42, d.y + jambThick + 3, leafThick + 0.8, 19, pd, panelMat);
              addBox(g, leafX - 0.4, 42, d.y + d.h - jambThick - pd - 3, leafThick + 0.8, 19, pd, panelMat);
              addBox(g, leafX - 0.4, 10, d.y + jambThick + 3, leafThick + 0.8, 24, pd, panelMat);
              addBox(g, leafX - 0.4, 10, d.y + d.h - jambThick - pd - 3, leafThick + 0.8, 24, pd, panelMat);
              const knobZ = d.y + d.h - jambThick - 6;
              addBox(g, leafX - 2.2, 31.5, knobZ - 1.5, leafThick + 4.4, 3.0, 3.0, hwMat);
            } else {
              // Upper/lower recessed molding panels
              addBox(g, leafX - 0.45, 44, d.y + jambThick + 3, leafThick + 0.9, 18, Math.max(2, leafD - 6), panelMat);
              addBox(g, leafX - 0.45, 8, d.y + jambThick + 3, leafThick + 0.9, 20, Math.max(2, leafD - 6), panelMat);
              // Slimmer recessed accent/warning strip
              addBox(g, leafX - 0.55, 35.5, d.y + jambThick + 1.5, leafThick + 1.1, 3.5, Math.max(2, leafD - 3), stripeMat);
              // Horizontal metallic crash/push-bar on two mounting brackets
              const pushD = Math.max(8, leafD * 0.56);
              const pushZ = cz - pushD / 2;
              addBox(g, leafX - 2.1, 28.5, pushZ, leafThick + 4.2, 2.4, pushD, hwMat);
              addBox(g, leafX - 1.2, 27.6, pushZ, leafThick + 2.4, 4.2, 2.8, plateMat);
              addBox(g, leafX - 1.2, 27.6, pushZ + pushD - 2.8, leafThick + 2.4, 4.2, 2.8, plateMat);
              // Metallic lock plate / cylinder escutcheon & keypad
              const barZ = d.y + d.h - jambThick - Math.min(10, leafD * 0.25);
              addBox(g, leafX - 0.9, 39.5, barZ - 0.5, leafThick + 1.8, 9.5, 5.2, getSimpleMat("keypad", 0x0f172a));
              addBox(g, leafX - 1.1, 45.2, barZ + 0.8, leafThick + 2.2, 2.0, 2.6, getBasicMat("kpLed", 0xf5b942));
              addBox(g, leafX - 0.85, 29.0, barZ - 4.8, leafThick + 1.7, 6.2, 3.2, plateMat);
            }
          }

          let ledEntry = null;
          if (d.isExterior) {
            // Permanent dark metallic bezel housing around always-visible lens
            const bzW = horiz ? 7.2 : thick * 0.60;
            const bzD = horiz ? thick * 0.60 : 7.2;
            addBox(g, cx - bzW / 2, 55.2, cz - bzD / 2, bzW, 5.6, bzD, ledBezelMat);
            const sx = horiz ? Math.min(2.6, thick * 0.30) : thick * 0.44;
            const sz = horiz ? thick * 0.44 : Math.min(2.6, thick * 0.30);
            const origMatrix = new THREE.Matrix4().compose(
              batchPos.set(cx, 58, cz),
              batchQuat.identity(),
              batchScale.set(sx, 2.4, sz)
            );
            ledEntry = { id: d.id, idx: extDoorLedSpecs.length, origMatrix, lastVis: true, lastOn: false, lastNightQ: -1 };
            extDoorLedSpecs.push(ledEntry);
          }
          const dBaseY = d.baseY != null ? (d.baseY - curbH) : 0;
          if (dBaseY) g.position.y = dBaseY;
          doorBatch.addGroup(d.id, g);
          doorMeshes.set(d.id, { ledEntry });
        }
        doorBatch.finalize();
        if (extDoorLedSpecs.length > 0) {
          doorLedIm = new THREE.InstancedMesh(
            lowPolySphereGeo,
            new THREE.MeshBasicMaterial({ color: 0xffffff }),
            extDoorLedSpecs.length
          );
          doorLedIm.frustumCulled = false;
          for (let li = 0; li < extDoorLedSpecs.length; li++) {
            const le = extDoorLedSpecs[li];
            doorLedIm.setMatrixAt(li, le.origMatrix);
            doorLedIm.setColorAt(li, _doorLedOffCol);
          }
          doorLedIm.instanceMatrix.needsUpdate = true;
          if (doorLedIm.instanceColor) doorLedIm.instanceColor.needsUpdate = true;
          cEnt.add(doorLedIm);
          doorLedEntries = extDoorLedSpecs;
        }
      }
      if (doorBatch) {
        let ledMatDirty = false;
        let ledColDirty = false;
        const nightQ = Math.round(currentNightEmissive * 20);
        if (doorLedIm) {
          _doorLedOnCol.setRGB(
            0.93 + 0.07 * currentNightEmissive,
            0.22 + 0.05 * currentNightEmissive,
            0.22 + 0.05 * currentNightEmissive,
            THREE.SRGBColorSpace
          );
        }
        for (const d of doorList) {
          const entry = doorMeshes.get(d.id);
          const locked = Boolean(d.locked);
          doorBatch.setVisible(d.id, locked);
          const le = entry && entry.ledEntry;
          if (le && doorLedIm) {
            if (locked !== le.lastVis) {
              doorLedIm.setMatrixAt(le.idx, locked ? le.origMatrix : ZERO_MATRIX);
              le.lastVis = locked;
              ledMatDirty = true;
            }
            if (locked) {
              const ddx = d.x - camX;
              const ddz = d.y - camZ;
              if (ddx * ddx + ddz * ddz <= 1800 * 1800) {
                const disabled = window.TF.sim.isBuildingSecurityDisabled(state, d.lotId, d.x + d.w / 2, d.y + d.h / 2);
                const doorLedOn = !disabled && Math.sin(state.time * 7) > -0.1;
                if (doorLedOn !== le.lastOn || (doorLedOn && nightQ !== le.lastNightQ)) {
                  doorLedIm.setColorAt(le.idx, doorLedOn ? _doorLedOnCol : _doorLedOffCol);
                  le.lastOn = doorLedOn;
                  le.lastNightQ = nightQ;
                  ledColDirty = true;
                }
              }
            }
          }
        }
        if (doorLedIm && ledMatDirty) doorLedIm.instanceMatrix.needsUpdate = true;
        if (doorLedIm && ledColDirty && doorLedIm.instanceColor) doorLedIm.instanceColor.needsUpdate = true;
      }

      // Security panels — static housing/bezel/faceplate batched via InstancedMesh; screen & LED stay live
      const panelList = state.securityPanels || [];
      if (!panelBatch && panelList.length) {
        panelBatch = createDynamicInstanceBatch(cEnt, dynChunkSize);
        for (const sp of panelList) {
          const g = new THREE.Group();
          const sz = sp.size || 14;
          const panelW = sz * 1.5; // 21
          const panelH = 22 * 1.5; // 33
          const panelD = sz * 0.5; // 7
          const y0 = 26;
          let ax = sp.x;
          let az = sp.y;
          let ry = 0;
          if (sp.side === "S") {
            az = sp.y - sz / 2;
            ry = 0;
          } else if (sp.side === "N") {
            az = sp.y + sz / 2;
            ry = Math.PI;
          } else if (sp.side === "E") {
            ax = sp.x - sz / 2;
            ry = Math.PI / 2;
          } else if (sp.side === "W") {
            ax = sp.x + sz / 2;
            ry = -Math.PI / 2;
          }
          g.position.set(ax, 0, az);
          g.rotation.y = ry;
          // Slim wall-mounted housing body (z = 0 flush against wall, +Z outward)
          const bodyMat = getSimpleMat("spBox", 0x2a3545, { metalness: 0.55, roughness: 0.45 });
          const bezelMat = getSimpleMat("spBezel", 0x121822, { metalness: 0.65, roughness: 0.35 });
          const faceMat = getSimpleMat("spFace", 0xffffff, { map: secPanelFaceTex, metalness: 0.3, roughness: 0.5 });
          addBox(g, -panelW / 2, y0, 0, panelW, panelH, panelD, bodyMat);
          // Slim raised dark metallic bezel framing the recessed front face
          const bzT = 1.4;
          const bzD = 0.9;
          addBox(g, -panelW / 2, y0 + panelH - bzT, panelD, panelW, bzT, bzD, bezelMat);
          addBox(g, -panelW / 2, y0, panelD, panelW, bzT, bzD, bezelMat);
          addBox(g, -panelW / 2, y0 + bzT, panelD, bzT, panelH - bzT * 2, bzD, bezelMat);
          addBox(g, panelW / 2 - bzT, y0 + bzT, panelD, bzT, panelH - bzT * 2, bzD, bezelMat);
          // Recessed front keypad & faceplate texture
          const face = new THREE.Mesh(unitPlaneGeo, faceMat);
          face.position.set(0, y0 + panelH / 2, panelD + 0.08);
          face.scale.set(panelW - bzT * 2, panelH - bzT * 2, 1);
          g.add(face);
          panelBatch.addGroup(sp.id, g);
          // Dynamic status screen & LED kept in a lightweight group for per-panel color updates
          const dynGroup = new THREE.Group();
          dynGroup.position.set(ax, 0, az);
          dynGroup.rotation.y = ry;
          const screenMat = getBasicMat(`spScreen_${sp.id}`, 0xf97316);
          const screen = new THREE.Mesh(unitPlaneGeo, screenMat);
          screen.position.set(0, y0 + panelH - 7.0, panelD + 0.16);
          screen.scale.set(panelW - 6.0, 6.2, 1);
          dynGroup.add(screen);
          const led = new THREE.Mesh(unitBoxGeo, getBasicMat(`spLed_${sp.id}`, 0xf97316));
          led.position.set(panelW / 2 - 3.6, y0 + panelH - 2.6, panelD + 0.25);
          led.scale.set(1.8, 1.8, 0.8);
          dynGroup.add(led);
          cEnt.add(dynGroup);
          panelMeshes.set(sp.id, { g: dynGroup, screen, led });
        }
        panelBatch.finalize();
      }
      for (const sp of panelList) {
        const entry = panelMeshes.get(sp.id);
        if (!entry) continue;
        const pdx = sp.x - camX;
        const pdz = sp.y - camZ;
        const pVis = pdx * pdx + pdz * pdz <= 1400 * 1400;
        if (entry.g.visible !== pVis) entry.g.visible = pVis;
        const dis = Boolean(sp.disabled);
        if (entry._lastDisabled !== dis) {
          entry._lastDisabled = dis;
          entry.screen.material.color.setHex(dis ? 0x334155 : 0xf97316);
          entry.led.material.color.setHex(dis ? 0x64748b : 0xf97316);
        }
      }

      // Dynamic chunk distance culling (re-evaluated when camera moves > 32u)
      if (dynChunkSize > 0 && (isNaN(_lastDynCullX) || ((camX - _lastDynCullX) * (camX - _lastDynCullX) + (camZ - _lastDynCullZ) * (camZ - _lastDynCullZ)) > 32 * 32)) {
        _lastDynCullX = camX;
        _lastDynCullZ = camZ;
        if (lootBatch) lootBatch.updateCulling(camX, camZ, 2000);
        if (glassCaseBatch) glassCaseBatch.updateCulling(camX, camZ, 2000);
        if (doorBatch) doorBatch.updateCulling(camX, camZ, 2000);
        if (panelBatch) panelBatch.updateCulling(camX, camZ, 2000);
      }

      // Priority 3: Locked safes (batched doors, wheel handles & red/green LEDs — 3 draw calls total)
      const safeList = state.safes || [];
      if (safeList.length) {
        if (!safeDoorIm) {
          const n = safeList.length;
          safeDoorIm = new THREE.InstancedMesh(
            unitBoxGeo,
            new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.36, metalness: 0.72 }),
            n
          );
          safeWheelIm = new THREE.InstancedMesh(
            unitCylGeo,
            new THREE.MeshStandardMaterial({ color: 0xd4a348, roughness: 0.28, metalness: 0.85 }),
            n
          );
          safeLedIm = new THREE.InstancedMesh(
            lowPolySphereGeo,
            new THREE.MeshBasicMaterial({ color: 0xffffff }),
            n
          );
          safeDoorIm.frustumCulled = false;
          safeWheelIm.frustumCulled = false;
          safeLedIm.frustumCulled = false;
          cEnt.add(safeDoorIm);
          cEnt.add(safeWheelIm);
          cEnt.add(safeLedIm);
          for (let i = 0; i < n; i++) {
            const sf = safeList[i];
            safeMeshes.set(sf.id, { idx: i, led: { visible: true, mesh: safeLedIm } });
          }
          _safeDirtyInit = true;
        }
        let safeDirty = _safeDirtyInit;
        if (!safeDirty) {
          for (let i = 0; i < safeList.length; i++) {
            const sf = safeList[i];
            if (sf._rAnim !== (sf.openAnim || 0) || sf._rUnl !== Boolean(sf.unlocked)) {
              safeDirty = true;
              break;
            }
          }
        }
        if (safeDirty) {
          for (let i = 0; i < safeList.length; i++) {
            const sf = safeList[i];
            sf._rAnim = sf.openAnim || 0;
            sf._rUnl = Boolean(sf.unlocked);
            const sw = sf.w || 22;
            const sh = sf.h || 22;
            const yaw = sf.wallSide === "N" ? 0
              : sf.wallSide === "S" ? Math.PI
              : sf.wallSide === "W" ? Math.PI / 2
              : sf.wallSide === "E" ? -Math.PI / 2
              : 0;
            const cosY = Math.cos(yaw);
            const sinY = Math.sin(yaw);
            const openAng = sf._rAnim * -1.85;
            const doorW = sw - 4.4;
            // Hinge at local (-sw/2 + 2.2, 15.6, sh/2 - 1.2)
            const hx = -sw / 2 + 2.2;
            const hz = sh / 2 - 1.2;
            const rx = hx + Math.cos(openAng) * (doorW / 2);
            const rz = hz + Math.sin(openAng) * (doorW / 2);
            const wx = sf.cx + rx * cosY + rz * sinY;
            const wz = sf.cy - rx * sinY + rz * cosY;
            const sBaseY = sf.baseY != null ? (sf.baseY - curbH) : 0;
            _safeDummy.position.set(wx, sBaseY + 15.6, wz);
            _safeDummy.rotation.set(0, yaw - openAng, 0);
            _safeDummy.scale.set(doorW, 22.4, 2.0);
            _safeDummy.updateMatrix();
            safeDoorIm.setMatrixAt(i, _safeDummy.matrix);

            // Brass wheel handle attached to door face
            const lxW = hx + Math.cos(openAng) * (doorW * 0.65) - Math.sin(openAng) * 1.6;
            const lzW = hz + Math.sin(openAng) * (doorW * 0.65) + Math.cos(openAng) * 1.6;
            const wwx = sf.cx + lxW * cosY + lzW * sinY;
            const wwz = sf.cy - lxW * sinY + lzW * cosY;
            _safeDummy.position.set(wwx, sBaseY + 15.6, wwz);
            _safeEulerTmp.set(0, yaw - openAng, 0);
            _safeEulerQ.setFromEuler(_safeEulerTmp);
            _safeDummy.quaternion.copy(_safeEulerQ).multiply(_safeWheelQ);
            _safeDummy.scale.set(3.8, 1.4, 3.8);
            _safeDummy.updateMatrix();
            safeWheelIm.setMatrixAt(i, _safeDummy.matrix);

            // Status LED (solid red when locked, solid green when unlocked; always visible=true)
            const lxL = sw / 2 - 4.7;
            const lzL = sh / 2 - 1.7;
            const lwx = sf.cx + lxL * cosY + lzL * sinY;
            const lwz = sf.cy - lxL * sinY + lzL * cosY;
            _safeDummy.position.set(lwx, sBaseY + 31.4, lwz);
            _safeDummy.rotation.set(0, yaw, 0);
            _safeDummy.scale.set(1.9, 1.9, 1.9);
            _safeDummy.updateMatrix();
            safeLedIm.setMatrixAt(i, _safeDummy.matrix);
            safeLedIm.setColorAt(i, sf._rUnl ? _safeColorGreen : _safeColorRed);
          }
          safeDoorIm.instanceMatrix.needsUpdate = true;
          safeWheelIm.instanceMatrix.needsUpdate = true;
          safeLedIm.instanceMatrix.needsUpdate = true;
          if (safeLedIm.instanceColor) safeLedIm.instanceColor.needsUpdate = true;
          _safeDirtyInit = false;
        }
        safeLedIm.visible = true;
        window.TF._lastSafeLedVisible = true;
      }

      // M4 Pass B: Hero Tower animated elevator cabs + sliding doors
      const elevList = state.elevators || [];
      for (let i = 0; i < elevList.length; i++) {
        const el = elevList[i];
        let rig = elevatorMeshes.get(el.id);
        if (!rig) {
          const root = new THREE.Group();
          const wallMat = getSimpleMat("elevCabWall", 0x334155, { metalness: 0.65, roughness: 0.35 });
          const doorMat = getSimpleMat("elevDoor", 0x94a3b8, { metalness: 0.78, roughness: 0.25 });
          const floorMat = getSimpleMat("elevFloor", 0x1e293b, { roughness: 0.55 });
          const lampMat = getBasicMat("elevLamp", 0xfef08a);
          const hw = el.w * 0.5, hd = el.h * 0.5, ch = 88;
          addBox(root, -hw, 0, -hd, el.w, 2.2, el.h, floorMat);
          addBox(root, -hw, ch - 3, -hd, el.w, 3, el.h, wallMat);
          addBox(root, -hw, 0, -hd, el.w, ch, 3, wallMat);
          addBox(root, -hw, 0, -hd, 3, ch, el.h, wallMat);
          addBox(root, hw - 3, 0, -hd, 3, ch, el.h, wallMat);
          const lamp = new THREE.Mesh(unitBoxGeo, lampMat);
          lamp.position.set(0, ch - 3.6, 0);
          lamp.scale.set(22, 0.8, 22);
          root.add(lamp);
          const doorL = new THREE.Mesh(unitBoxGeo, doorMat);
          doorL.scale.set(hw - 3, ch - 6, 2.4);
          root.add(doorL);
          const doorR = new THREE.Mesh(unitBoxGeo, doorMat);
          doorR.scale.set(hw - 3, ch - 6, 2.4);
          root.add(doorR);
          cEnt.add(root);
          rig = { root, doorL, doorR, hw, hd, ch };
          elevatorMeshes.set(el.id, rig);
        }
        rig.root.position.set(el.cx, el.z - curbH, el.cy);
        const openAmt = el.doorOpen != null ? el.doorOpen : 1;
        const slide = openAmt * (rig.hw * 0.88);
        rig.doorL.position.set(-rig.hw * 0.5 - slide + 1.5, (rig.ch - 6) * 0.5, rig.hd - 1.2);
        rig.doorR.position.set(rig.hw * 0.5 + slide - 1.5, (rig.ch - 6) * 0.5, rig.hd - 1.2);
      }

      // M4 Pass A: Park vending machine glowing fascia state
      const vmList = state.vendingMachines || [];
      if (vmList.length && vendingMeshes.size > 0) {
        for (let i = 0; i < vmList.length; i++) {
          const vm = vmList[i];
          const entry = vendingMeshes.get(vm.id);
          if (!entry) continue;
          const want = Boolean(vm.looted);
          if (entry.looted !== want) {
            entry.looted = want;
            entry.mesh.material = want ? vendingEmptyMat : vendingLitMat;
          }
        }
      }

      // Priority 3: Searchable cabinet visual state (1 InstancedMesh ajar drawer + 1 InstancedMesh cyan unsearched trim beacon)
      const srchList = state.searchables || [];
      if (srchList.length) {
        let searchedCount = 0;
        let anyUnsearched = false;
        for (let i = 0; i < srchList.length; i++) {
          if (srchList[i].searched) searchedCount++;
          else anyUnsearched = true;
        }
        if (anyUnsearched) {
          if (!searchableBeaconIm) {
            searchableBeaconIm = new THREE.InstancedMesh(
              unitBoxGeo,
              new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
              srchList.length
            );
            searchableBeaconIm.frustumCulled = false;
            cEnt.add(searchableBeaconIm);
          }
          searchableBeaconIm.visible = true;
          const beaconMaxSq = 1600 * 1600;
          let beaconDirty = false;
          for (let i = 0; i < srchList.length; i++) {
            const sr = srchList[i];
            if (sr.searched) {
              if (!sr._beaconHidden) {
                searchableBeaconIm.setMatrixAt(i, ZERO_MATRIX);
                sr._beaconHidden = true;
                beaconDirty = true;
              }
              continue;
            }
            const sdx = sr.cx - camX;
            const sdz = sr.cy - camZ;
            if (sdx * sdx + sdz * sdz > beaconMaxSq && sr._beaconInit) continue;
            const yaw = sr.wallSide === "N" ? 0
              : sr.wallSide === "S" ? Math.PI
              : sr.wallSide === "W" ? Math.PI / 2
              : sr.wallSide === "E" ? -Math.PI / 2
              : (sr.orientation === "v" ? Math.PI / 2 : 0);
            const isSide = sr.wallSide === "W" || sr.wallSide === "E" || (!sr.wallSide && sr.orientation === "v");
            const cabW = isSide ? (sr.h || 18) : (sr.w || 18);
            const cabD = isSide ? (sr.w || 18) : (sr.h || 18);
            const srBaseY = sr.baseY != null ? (sr.baseY - curbH) : 0;
            const topY = srBaseY + (sr.propKind === "nightstand" ? 19.9
              : sr.propKind === "dresser" ? 27.4
              : sr.propKind === "desk" ? 26.8
              : sr.propKind === "locker" ? 46.4
              : 42.4);
            const fwd = Math.max(0, cabD * 0.5 - 0.9);
            const pulse = 0.9 + 0.1 * Math.sin(state.time * 4.2 + i * 0.9);
            const wx = sr.cx + Math.sin(yaw) * fwd;
            const wz = sr.cy + Math.cos(yaw) * fwd;
            _safeDummy.position.set(wx, topY, wz);
            _safeDummy.rotation.set(0, yaw, 0);
            _safeDummy.scale.set(Math.max(10, Math.min(26, cabW - 2.4)) * pulse, 1.3, 1.8);
            _safeDummy.updateMatrix();
            searchableBeaconIm.setMatrixAt(i, _safeDummy.matrix);
            sr._beaconHidden = false;
            sr._beaconInit = true;
            beaconDirty = true;
          }
          if (beaconDirty) searchableBeaconIm.instanceMatrix.needsUpdate = true;
        } else if (searchableBeaconIm) {
          searchableBeaconIm.visible = false;
        }
        if (searchedCount > 0) {
          if (!searchedDrawerIm) {
            searchedDrawerIm = new THREE.InstancedMesh(
              unitBoxGeo,
              new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.82, metalness: 0.10 }),
              srchList.length
            );
            searchedDrawerIm.frustumCulled = false;
            cEnt.add(searchedDrawerIm);
            _drawerSearchedSig = -1;
          }
          searchedDrawerIm.visible = true;
          if (searchedCount !== _drawerSearchedSig) {
            _drawerSearchedSig = searchedCount;
            for (let i = 0; i < srchList.length; i++) {
              const sr = srchList[i];
              if (!sr.searched) {
                searchedDrawerIm.setMatrixAt(i, ZERO_MATRIX);
                continue;
              }
              const yaw = sr.wallSide === "N" ? 0
                : sr.wallSide === "S" ? Math.PI
                : sr.wallSide === "W" ? Math.PI / 2
                : sr.wallSide === "E" ? -Math.PI / 2
                : (sr.orientation === "v" ? Math.PI / 2 : 0);
              const isSide = sr.wallSide === "W" || sr.wallSide === "E" || (!sr.wallSide && sr.orientation === "v");
              const cabW = isSide ? (sr.h || 18) : (sr.w || 18);
              const cabD = isSide ? (sr.w || 18) : (sr.h || 18);
              const fwd = cabD * 0.5 + 3.2;
              const srBaseY = sr.baseY != null ? (sr.baseY - curbH) : 0;
              const dy = srBaseY + (sr.propKind === "nightstand" ? 13.0 : sr.propKind === "dresser" ? 18.0 : sr.propKind === "desk" ? 16.0 : 28.0);
              const wx = sr.cx + Math.sin(yaw) * fwd;
              const wz = sr.cy + Math.cos(yaw) * fwd;
              _safeDummy.position.set(wx, dy, wz);
              _safeDummy.rotation.set(0, yaw, 0);
              _safeDummy.scale.set(Math.max(8, Math.min(22, cabW - 2.6)), 6.2, 6.2);
              _safeDummy.updateMatrix();
              searchedDrawerIm.setMatrixAt(i, _safeDummy.matrix);
            }
            searchedDrawerIm.instanceMatrix.needsUpdate = true;
          }
        } else if (searchedDrawerIm) {
          searchedDrawerIm.visible = false;
          _drawerSearchedSig = 0;
        }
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
        const pVariant = window.TF.config.resolveHumanoidVariant(
          "player",
          0,
          p.appearance || window.TF.config.PLAYER_APPEARANCE_DEFAULTS
        );
        if (!playerThirdPerson) {
          playerThirdPerson = createLowPolyHuman(pVariant, "player");
          entityGroup.add(playerThirdPerson.root);
        } else {
          applyHumanoidVariant(playerThirdPerson, pVariant, "player");
        }
        playerThirdPerson.root.visible = true;
        const pTargetGY = getActorElevationY(bp, p);
        if (p._groundY == null) p._groundY = pTargetGY;
        else p._groundY += (pTargetGY - p._groundY) * Math.min(1, (dt || 0.016) * 14);
        animateHuman(playerThirdPerson, p, "player", state.time, p._groundY);
      } else if (playerThirdPerson) {
        playerThirdPerson.root.visible = false;
      }

      // --- FX Group (pooled smoke clouds, tracers, noise rings, glass shards, rain & snow — zero per-frame allocations) ---
      const _tFx0 = _perf ? performance.now() : 0;

      // Smoke clouds (pooled InstancedMesh)
      const smokeList = state.smokeClouds;
      if (smokeList && smokeList.length) {
        const smokeMat = getSimpleMat("smokePuff", 0xcbd5e1, {
          roughness: 1,
          transparent: true,
          opacity: 0.72,
          depthWrite: false
        });
        const ensured = ensureFxPoolIm(smokePoolIm, smokePoolCap, lowPolySphereGeo, smokeMat, smokeList.length);
        smokePoolIm = ensured.im;
        smokePoolCap = ensured.cap;
        for (let i = 0; i < smokeList.length; i++) {
          const s = smokeList[i];
          const ratio = Math.min(1, s.life / Math.max(0.01, s.maxLife || 1));
          const r = s.r * (0.75 + (1 - ratio) * 0.25);
          _fxDummy.position.set(s.x, getGroundHeightAt(bp, s.x, s.y) + 30, s.y);
          _fxDummy.rotation.set(0, 0, 0);
          _fxDummy.scale.set(r, 42, r);
          _fxDummy.updateMatrix();
          smokePoolIm.setMatrixAt(i, _fxDummy.matrix);
        }
        smokePoolIm.count = smokeList.length;
        smokePoolIm.visible = true;
        smokePoolIm.instanceMatrix.needsUpdate = true;
      } else if (smokePoolIm && smokePoolIm.visible) {
        smokePoolIm.visible = false;
        smokePoolIm.count = 0;
      }

      // Update FPS viewmodel BEFORE tracers so muzzle world position matches the gun barrel
      if (!isTitleBackdrop) {
        if (p.appearance && p.appearance.body) {
          vmSleeveMat.color.set(p.appearance.body);
        }
        if (p.appearance && p.appearance.skin) {
          vmHandMat.color.set(p.appearance.skin);
        }
        const dtUse = dt || 0.016;
        const chopDur = p.chopAnimDuration || 0.38;
        const chopActive = (p.chopAnimTimer || 0) > 0;
        const targetSteal = (!chopActive && p.stealAnimActive) ? 1 : 0;
        vmStealBlend += (targetSteal - vmStealBlend) * Math.min(1, dtUse * (targetSteal > vmStealBlend ? 12 : 9));
        if (vmStealBlend < 0.01 && targetSteal === 0) vmStealBlend = 0;

        const hideGunForAction = chopActive || vmStealBlend > 0.05;
        viewmodel.visible = true;
        if (p.gunCooldown > lastGunCooldown + 0.05) {
          viewmodelRecoil = 1.0;
        }
        lastGunCooldown = p.gunCooldown;
        viewmodelRecoil = Math.max(0, viewmodelRecoil - dtUse * 7.5);

        const targetX = p.aiming && !hideGunForAction ? 2.6 : 7.4;
        const targetY = hideGunForAction ? -18.5 : (p.aiming ? -4.3 : -12.5);
        const targetZ = p.aiming && !hideGunForAction ? -9.5 : -11.5;
        const bobX = Math.cos(fpsBobPhase * 0.5) * fpsBobAmp * 0.35;
        const bobY = Math.sin(fpsBobPhase) * fpsBobAmp * 0.32;
        viewmodel.position.x += (targetX + bobX - viewmodel.position.x) * 0.22;
        viewmodel.position.y += (targetY - bobY + viewmodelRecoil * 0.9 - viewmodel.position.y) * 0.22;
        viewmodel.position.z += (targetZ + viewmodelRecoil * 1.8 - viewmodel.position.z) * 0.25;
        viewmodel.rotation.x = viewmodelRecoil * 0.24 - (p.aiming && !hideGunForAction ? 0 : 0.35);
        vmMuzzleFlash.visible = p.aiming && !hideGunForAction && viewmodelRecoil > 0.65;

        // Karate-chop melee animation (V knockout)
        if (chopActive) {
          vmChopGroup.visible = true;
          const u = Math.max(0, Math.min(1, 1 - p.chopAnimTimer / chopDur));
          let cx = 4.6, cy = 0.8, cz = -12.2, rx = 0.28, ry = -0.22, rz = -0.18;
          if (u < 0.28) {
            const k = u / 0.28;
            const e = 1 - (1 - k) * (1 - k);
            cx = 6.4 + (4.6 - 6.4) * e;
            cy = -7.8 + (0.8 - -7.8) * e;
            cz = -12.2;
            rx = -0.25 + (0.28 - -0.25) * e;
            ry = -0.12 + (-0.22 - -0.12) * e;
            rz = -0.05 + (-0.18 - -0.05) * e;
          } else if (u < 0.62) {
            const k = (u - 0.28) / 0.34;
            const e = k * k * (3 - 2 * k);
            cx = 4.6 + (1.8 - 4.6) * e;
            cy = 0.8 + (-3.6 - 0.8) * e;
            cz = -12.2 + (-13.4 - -12.2) * e;
            rx = 0.28 + (-0.38 - 0.28) * e;
            ry = -0.22 + (0.22 - -0.22) * e;
            rz = -0.18 + (0.28 - -0.18) * e;
          } else {
            const k = (u - 0.62) / 0.38;
            const e = k * k;
            cx = 1.8 + (6.6 - 1.8) * e;
            cy = -3.6 + (-8.8 - -3.6) * e;
            cz = -13.4 + (-12.2 - -13.4) * e;
            rx = -0.38 + (-0.25 - -0.38) * e;
            ry = 0.22 * (1 - e);
            rz = 0.28 * (1 - e);
          }
          vmChopGroup.position.set(cx, cy, cz);
          vmChopGroup.rotation.set(rx, ry, rz);
        } else {
          vmChopGroup.visible = false;
        }

        // Dual stealing/rummaging hands animation (Hold E on loot/search/safe/lockpick)
        if (vmStealBlend > 0.01) {
          vmStealGroup.visible = true;
          const ph = p.stealAnimPhase || 0;
          const sL = Math.sin(ph);
          const sR = Math.sin(ph + Math.PI);
          const cL = Math.cos(ph);
          const cR = Math.cos(ph + Math.PI);
          const dropY = (1 - vmStealBlend) * -8.5;
          vmStealL.position.set(
            -3.8 + cL * 0.65,
            -4.4 + dropY + Math.max(0, sL) * 0.75 - Math.max(0, -sL) * 0.35,
            -12.6 - sL * 1.15
          );
          vmStealL.rotation.set(
            -0.18 + sL * 0.22,
            0.20 - cL * 0.12,
            -0.12 + cL * 0.08
          );
          vmStealR.position.set(
            3.8 - cR * 0.65,
            -4.4 + dropY + Math.max(0, sR) * 0.75 - Math.max(0, -sR) * 0.35,
            -12.6 - sR * 1.15
          );
          vmStealR.rotation.set(
            -0.18 + sR * 0.22,
            -0.20 + cR * 0.12,
            0.12 - cR * 0.08
          );
        } else {
          vmStealGroup.visible = false;
        }

        if (state.tracers && state.tracers.length) {
          camera.updateMatrixWorld(true);
        }
      } else {
        viewmodel.visible = false;
        vmChopGroup.visible = false;
        vmStealGroup.visible = false;
      }

      // Bullet tracers (pooled InstancedMeshes, zero per-frame allocations)
      const tracerList = state.tracers;
      if (tracerList && tracerList.length) {
        let redCount = 0;
        let goldCount = 0;
        for (let i = 0; i < tracerList.length; i++) {
          const tr = tracerList[i];
          const red = tr.hitKind === "civ" || tr.hitKind === "cop" || tr.hitKind === "player" || tr.hitKind === "cop_shot";
          if (red) redCount++;
          else goldCount++;
        }
        if (redCount > 0 && (!tracerRedIm || redCount > tracerRedCap)) {
          const er = ensureFxPoolIm(tracerRedIm, tracerRedCap, unitBoxGeo, tracerRedMat, redCount);
          tracerRedIm = er.im;
          tracerRedCap = er.cap;
        }
        if (goldCount > 0 && (!tracerGoldIm || goldCount > tracerGoldCap)) {
          const eg = ensureFxPoolIm(tracerGoldIm, tracerGoldCap, unitBoxGeo, tracerGoldMat, goldCount);
          tracerGoldIm = eg.im;
          tracerGoldCap = eg.cap;
        }
        let rIdx = 0;
        let gIdx = 0;
        for (let i = 0; i < tracerList.length; i++) {
          const tr = tracerList[i];
          const red = tr.hitKind === "civ" || tr.hitKind === "cop" || tr.hitKind === "player" || tr.hitKind === "cop_shot";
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
            _fxDummy.position.copy(tmpVec).add(tmpTarget).multiplyScalar(0.5);
            _fxDummy.lookAt(tmpTarget);
            _fxDummy.scale.set(0.65, 0.65, len3d);
          } else {
            const dx = tr.x2 - tr.x1;
            const dz = tr.y2 - tr.y1;
            const len = Math.max(1, Math.hypot(dx, dz));
            _fxDummy.position.set((tr.x1 + tr.x2) / 2, 39, (tr.y1 + tr.y2) / 2);
            _fxDummy.rotation.set(0, -Math.atan2(dz, dx), 0);
            _fxDummy.scale.set(len, 1.4, 1.4);
          }
          _fxDummy.updateMatrix();
          if (red) tracerRedIm.setMatrixAt(rIdx++, _fxDummy.matrix);
          else tracerGoldIm.setMatrixAt(gIdx++, _fxDummy.matrix);
        }
        if (tracerRedIm) {
          tracerRedIm.count = rIdx;
          tracerRedIm.visible = rIdx > 0;
          if (rIdx > 0) tracerRedIm.instanceMatrix.needsUpdate = true;
        }
        if (tracerGoldIm) {
          tracerGoldIm.count = gIdx;
          tracerGoldIm.visible = gIdx > 0;
          if (gIdx > 0) tracerGoldIm.instanceMatrix.needsUpdate = true;
        }
      } else {
        if (tracerRedIm && tracerRedIm.visible) { tracerRedIm.visible = false; tracerRedIm.count = 0; }
        if (tracerGoldIm && tracerGoldIm.visible) { tracerGoldIm.visible = false; tracerGoldIm.count = 0; }
      }

      // Expanding noise rings on ground (reusable mesh pool + shared unitRingGeo + opacity-stepped materials)
      const ringList = state.noiseRings;
      const ringCount = ringList ? ringList.length : 0;
      while (noiseRingPool.length < ringCount) {
        const ring = new THREE.Mesh(unitRingGeo, noiseRingMats[0]);
        ring.rotation.x = -Math.PI / 2;
        ring.visible = false;
        fxGroup.add(ring);
        noiseRingPool.push(ring);
      }
      for (let i = 0; i < ringCount; i++) {
        const nr = ringList[i];
        const progress = 1 - Math.max(0, nr.life / Math.max(0.01, nr.maxLife));
        const r = Math.max(4, nr.r * progress);
        const matIdx = Math.max(0, Math.min(7, Math.floor((1 - progress) * 7.99)));
        const ring = noiseRingPool[i];
        if (ring.material !== noiseRingMats[matIdx]) ring.material = noiseRingMats[matIdx];
        ring.position.set(nr.x, getGroundHeightAt(bp, nr.x, nr.y) + 1.2, nr.y);
        ring.scale.set(r, r, 1);
        ring.visible = true;
      }
      for (let i = ringCount; i < noiseRingPool.length; i++) {
        if (noiseRingPool[i].visible) noiseRingPool[i].visible = false;
      }

      // Floor glass shards (pooled InstancedMesh, cap 64, dirty-checked for settled shards)
      const shardList = state.glassShards;
      const shardCount = shardList ? Math.min(shardList.length, GLASS_SHARD_POOL_CAP) : 0;
      if (shardCount > 0) {
        if (!glassShardIm) {
          const shardMat = getBasicMat("shard", 0xbae6fd, { transparent: true, opacity: 0.72, side: THREE.DoubleSide });
          glassShardIm = new THREE.InstancedMesh(unitBoxGeo, shardMat, GLASS_SHARD_POOL_CAP);
          glassShardIm.frustumCulled = false;
          glassShardIm.visible = false;
          glassShardIm.count = 0;
          fxGroup.add(glassShardIm);
        }
        const s0 = shardList[0];
        const sLast = shardList[shardCount - 1];
        let anyMoving = false;
        for (let i = 0; i < shardCount; i++) {
          if (shardList[i].settleTime > 0) { anyMoving = true; break; }
        }
        const shardKey = `${shardCount}|${s0.x.toFixed(1)},${s0.y.toFixed(1)},${(s0.rot || 0).toFixed(2)}|${sLast.x.toFixed(1)},${sLast.y.toFixed(1)},${(sLast.rot || 0).toFixed(2)}`;
        if (anyMoving || shardKey !== lastGlassShardKey || !glassShardIm.visible) {
          for (let i = 0; i < shardCount; i++) {
            const sh = shardList[i];
            let shY = getGroundHeightAt(bp, sh.x, sh.y) + 0.8;
            if (sh.baseY != null && sh.floor >= 1) {
              shY = sh.baseY + 0.8;
            }
            _fxDummy.position.set(sh.x, shY, sh.y);
            _fxDummy.rotation.set(0, sh.rot || 0, 0);
            _fxDummy.scale.set(4.5, 0.5, 3.0);
            _fxDummy.updateMatrix();
            glassShardIm.setMatrixAt(i, _fxDummy.matrix);
          }
          glassShardIm.count = shardCount;
          glassShardIm.visible = true;
          glassShardIm.instanceMatrix.needsUpdate = true;
          lastGlassShardKey = shardKey;
        }
      } else if (glassShardIm && glassShardIm.visible) {
        glassShardIm.visible = false;
        glassShardIm.count = 0;
        lastGlassShardKey = "";
      }

      // Pooled Rain & Snow FX inside fxGroup (zero per-frame allocations, indoor culled)
      const _isHideout = Boolean(bp && bp.isHideout);
      const _playerIndoors = _isHideout || isInsideBuildingFootprint(camera.position.x, camera.position.z);
      weatherFxStats.activeRain = 0;
      weatherFxStats.visibleRain = 0;
      weatherFxStats.indoorCulledRain = 0;
      weatherFxStats.minVy = 0;
      weatherFxStats.maxVy = 0;
      weatherFxStats.slantX = 0;
      weatherFxStats.slantZ = 0;
      weatherFxStats.activeSnow = 0;
      weatherFxStats.visibleSnow = 0;
      weatherFxStats.indoorCulledSnow = 0;
      weatherFxStats.playerIndoors = _playerIndoors;
      weatherFxStats.isHideout = _isHideout;

      if (!_isHideout && currentRainDensity > 0.01) {
        const activeRain = Math.min(RAIN_COUNT, Math.max(12, Math.floor(RAIN_COUNT * currentRainDensity)));
        const t = state.time || 0;
        const stormW = (state.atmosphere && state.atmosphere.weights && state.atmosphere.weights.weather && state.atmosphere.weights.weather.thunderstorm) || 0;
        const gust = (state.atmosphere && state.atmosphere.windGust) || 0;
        // Calm rain falls straight down; horizontal wind tilt only during active thunderstorm gusts outdoors
        let slantX = 0;
        let slantZ = 0;
        if (stormW >= 0.15 && !_playerIndoors) {
          const tilt = stormW * (0.25 + 0.75 * gust);
          slantX = tilt * 9.5;
          slantZ = tilt * 3.5;
        }
        const streakLen = 7.5 + currentRainDensity * 3.5;
        const camX = camera.position.x;
        const camZ = camera.position.z;
        let minVy = 0;
        let maxVy = -Infinity;
        let visibleRain = 0;
        let culledRain = 0;
        for (let i = 0; i < activeRain; i++) {
          const baseIdx = i * 4;
          const s = rainSeeds[baseIdx + 3];
          // Strict downward vertical velocity clamp (vy < 0 always — rain can never blow upward)
          const vy = -Math.max(240, 290 + currentWindSpeed * 32) * s;
          if (vy < minVy) minVy = vy;
          if (vy > maxVy) maxVy = vy;
          const driftX = slantX * 1.4;
          const driftZ = slantZ * 1.4;
          const rx = camX + ((((rainSeeds[baseIdx + 0] - camX + t * driftX * s) % RAIN_VOL_X) + RAIN_VOL_X) % RAIN_VOL_X) - RAIN_VOL_X * 0.5;
          const ry = (((rainSeeds[baseIdx + 1] + t * vy) % RAIN_VOL_Y) + RAIN_VOL_Y) % RAIN_VOL_Y;
          const rz = camZ + ((((rainSeeds[baseIdx + 2] - camZ + t * driftZ * s) % RAIN_VOL_Z) + RAIN_VOL_Z) % RAIN_VOL_Z) - RAIN_VOL_Z * 0.5;
          const bx = rx + slantX * 0.22;
          const bz = rz + slantZ * 0.22;
          const pIdx = i * 6;
          if (isInsideBuildingFootprint(rx, rz) || isInsideBuildingFootprint(bx, bz)) {
            rainPositions[pIdx + 0] = 0;
            rainPositions[pIdx + 1] = -9999;
            rainPositions[pIdx + 2] = 0;
            rainPositions[pIdx + 3] = 0;
            rainPositions[pIdx + 4] = -9999;
            rainPositions[pIdx + 5] = 0;
            culledRain++;
          } else {
            rainPositions[pIdx + 0] = rx;
            rainPositions[pIdx + 1] = ry + streakLen;
            rainPositions[pIdx + 2] = rz;
            rainPositions[pIdx + 3] = bx;
            rainPositions[pIdx + 4] = ry;
            rainPositions[pIdx + 5] = bz;
            visibleRain++;
          }
        }
        weatherFxStats.activeRain = activeRain;
        weatherFxStats.visibleRain = visibleRain;
        weatherFxStats.indoorCulledRain = culledRain;
        weatherFxStats.minVy = minVy;
        weatherFxStats.maxVy = maxVy === -Infinity ? 0 : maxVy;
        weatherFxStats.slantX = slantX;
        weatherFxStats.slantZ = slantZ;
        if (visibleRain > 0) {
          rainGeo.setDrawRange(0, activeRain * 2);
          rainGeo.attributes.position.needsUpdate = true;
          rainMat.color.setHex(0xc8dff6);
          rainMat.opacity = Math.min(0.30, 0.14 + 0.12 * currentRainDensity + currentLightningFlash * 0.10);
          rainLines.visible = true;
        } else {
          rainLines.visible = false;
        }
      } else {
        rainLines.visible = false;
      }

      if (!_isHideout && currentSnowDensity > 0.01) {
        const activeSnow = Math.min(SNOW_COUNT, Math.max(16, Math.floor(SNOW_COUNT * currentSnowDensity)));
        const t = state.time || 0;
        const fallRate = 24 + currentWindSpeed * 6;
        const windMult = _playerIndoors ? 0.15 : 1.0;
        const camX = camera.position.x;
        const camZ = camera.position.z;
        let visibleSnow = 0;
        let culledSnow = 0;
        for (let i = 0; i < activeSnow; i++) {
          const baseIdx = i * 4;
          const ph = snowSeeds[baseIdx + 3];
          const driftX = (Math.sin(t * 0.9 + ph) * 14 + t * currentWindSpeed * 8) * windMult;
          const driftZ = (Math.cos(t * 0.7 + ph * 1.3) * 11 + t * currentWindSpeed * 3.5) * windMult;
          const sx = camX + ((((snowSeeds[baseIdx + 0] - camX + driftX) % SNOW_VOL_X) + SNOW_VOL_X) % SNOW_VOL_X) - SNOW_VOL_X * 0.5;
          const sy = (((snowSeeds[baseIdx + 1] - t * fallRate * (0.75 + (ph % 0.5))) % SNOW_VOL_Y) + SNOW_VOL_Y) % SNOW_VOL_Y;
          const sz = camZ + ((((snowSeeds[baseIdx + 2] - camZ + driftZ) % SNOW_VOL_Z) + SNOW_VOL_Z) % SNOW_VOL_Z) - SNOW_VOL_Z * 0.5;
          const pIdx = i * 3;
          if (isInsideBuildingFootprint(sx, sz)) {
            snowPositions[pIdx + 0] = 0;
            snowPositions[pIdx + 1] = -9999;
            snowPositions[pIdx + 2] = 0;
            culledSnow++;
          } else {
            snowPositions[pIdx + 0] = sx;
            snowPositions[pIdx + 1] = sy;
            snowPositions[pIdx + 2] = sz;
            visibleSnow++;
          }
        }
        weatherFxStats.activeSnow = activeSnow;
        weatherFxStats.visibleSnow = visibleSnow;
        weatherFxStats.indoorCulledSnow = culledSnow;
        if (visibleSnow > 0) {
          snowGeo.setDrawRange(0, activeSnow);
          snowGeo.attributes.position.needsUpdate = true;
          snowMat.opacity = Math.min(0.92, 0.35 + 0.48 * currentSnowDensity);
          snowPoints.visible = true;
        } else {
          snowPoints.visible = false;
        }
      } else {
        snowPoints.visible = false;
      }

      // Dynamic point light assignment (with smooth distance falloff & intensity lerping)
      const _tLights0 = _perf ? performance.now() : 0;
      updateDynamicLights(state, p, isTitleBackdrop, dt);
      if (isNewState && !skipCompile) {
        try {
          webgl.compile(scene, camera);
        } catch (_) {}
      }
      lastSyncedCounts = {
        cops: (state.cops || []).length,
        cruisers: (state.cruisers || []).length,
        civs: (state.civilians || []).length,
        roamingTotal: roamingCivCullStats.total,
        roamingVisible: roamingCivCullStats.visible,
        loot: (state.loot || []).length
      };
      if (_perf) {
        const _tSyncEnd = performance.now();
        perfTimers.syncEntitiesCoreMs = _tFx0 - _tSync0;
        perfTimers.fxGroupMs = _tLights0 - _tFx0;
        perfTimers.updateDynamicLightsMs = _tSyncEnd - _tLights0;
        perfTimers.syncDynamicEntitiesMs = _tSyncEnd - _tSync0;
      }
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
          intensity: 3.0,
          distance: 240,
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
          intensity: 3.0 * fade,
          distance: 260,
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
            intensity: 2.8 * fade,
            distance: 290,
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
        const streetScale = al.kind === "street"
          ? (0.15 + 0.85 * currentNightEmissive)
          : al.kind === "canopy"
          ? (0.35 + 0.65 * currentNightEmissive)
          : 1.0;
        const prioBase = al.kind === "canopy" ? 460 : 400;
        candidates.push({
          key: al.key || `al_${i}`,
          x: al.x,
          y: al.y,
          z: al.z,
          color: al.color,
          intensity: al.intensity * fade * streetScale,
          distance: al.distance,
          flicker: !!al.flicker,
          prio: prioBase - d * 0.5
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

      // Crosshair (subtle dark drop shadow keeps readability on bright day+sunny / day+snow surfaces)
      const cx = w / 2;
      const cy = h / 2;
      const spread = p.aiming ? 5 : 10;
      const arm = p.aiming ? 7 : 8;
      hctx.save();
      hctx.shadowColor = "rgba(2, 6, 23, 0.78)";
      hctx.shadowBlur = 2.5;
      hctx.strokeStyle = p.aiming ? "rgba(245, 185, 66, 0.92)" : "rgba(241, 245, 249, 0.78)";
      hctx.lineWidth = 1.7;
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
      hctx.fillStyle = p.aiming ? "#f5b942" : "rgba(241, 245, 249, 0.88)";
      hctx.beginPath();
      hctx.arc(cx, cy, 1.7, 0, Math.PI * 2);
      hctx.fill();
      hctx.restore();

      // Pointer-lock hint when unlocked (suppressed while targeting loot or interactable so it never overlaps the tooltip)
      if (!pointerLocked && !state.targetedLoot && !state.targetedInteract) {
        hctx.save();
        const text = "Click canvas to lock mouse & look around  (Esc to unlock)";
        hctx.font = "700 13px Segoe UI, sans-serif";
        const tw = hctx.measureText(text).width + 28;
        const bx = cx - tw / 2;
        const by = cy + 34;
        hctx.fillStyle = "rgba(9, 13, 21, 0.68)";
        hctx.strokeStyle = "rgba(245, 185, 66, 0.40)";
        hctx.lineWidth = 1.5;
        hctx.beginPath();
        hctx.roundRect(bx, by, tw, 30, 8);
        hctx.fill();
        hctx.stroke();
        hctx.fillStyle = "rgba(226, 232, 240, 0.86)";
        hctx.textAlign = "center";
        hctx.textBaseline = "middle";
        hctx.fillText(text, cx, by + 15.5);
        hctx.restore();
      }

      // Crosshair-adjacent 3-line loot tooltip
      if (state.targetedLoot) {
        const tl = state.targetedLoot;
        const rColor = tl.rarityColor || "#94a3b8";
        const rLabel = tl.rarityName || "Common";
        const priceStr = `$${tl.value}`;
        const keyStr = tl.bagFull ? "!" : "E";
        const actionStr = tl.bagFull
          ? "BAG FULL"
          : (tl.wouldAlarm && tl.canSilentPick ? "SILENT PICK" : "HOLD TO STEAL");
        const actionColor = tl.bagFull
          ? "#f87171"
          : (tl.wouldAlarm && tl.canSilentPick ? "#38bdf8" : "#e2e8f0");

        const hexAlpha = (hex, alpha) => {
          const clean = String(hex || "#94a3b8").replace("#", "");
          const n = parseInt(clean, 16);
          const rr = (n >> 16) & 255;
          const gg = (n >> 8) & 255;
          const bb = n & 255;
          return `rgba(${rr}, ${gg}, ${bb}, ${alpha})`;
        };

        const drawFlameIcon = (ctx, x, y, r) => {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(x, y - r * 1.15);
          ctx.bezierCurveTo(x + r * 0.95, y - r * 0.35, x + r * 0.95, y + r * 0.78, x, y + r * 0.95);
          ctx.bezierCurveTo(x - r * 0.95, y + r * 0.78, x - r * 0.95, y - r * 0.35, x, y - r * 1.15);
          ctx.closePath();
          ctx.fillStyle = "#f97316";
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(x, y - r * 0.4);
          ctx.bezierCurveTo(x + r * 0.42, y + r * 0.02, x + r * 0.42, y + r * 0.56, x, y + r * 0.68);
          ctx.bezierCurveTo(x - r * 0.42, y + r * 0.56, x - r * 0.42, y + r * 0.02, x, y - r * 0.4);
          ctx.closePath();
          ctx.fillStyle = "#fde047";
          ctx.fill();
          ctx.restore();
        };

        const drawBellIcon = (ctx, x, y, r, color, crossed, ringing) => {
          ctx.save();
          ctx.strokeStyle = color;
          ctx.fillStyle = color;
          ctx.lineWidth = 1.4;
          ctx.lineCap = "round";
          // Bell dome + flared rim
          ctx.beginPath();
          ctx.moveTo(x - r * 0.72, y + r * 0.48);
          ctx.lineTo(x - r * 0.56, y - r * 0.16);
          ctx.arc(x, y - r * 0.16, r * 0.56, Math.PI, 0, false);
          ctx.lineTo(x + r * 0.72, y + r * 0.48);
          ctx.closePath();
          ctx.fill();
          // Clapper
          ctx.beginPath();
          ctx.arc(x, y + r * 0.68, r * 0.2, 0, Math.PI * 2);
          ctx.fill();
          // Top knob
          ctx.beginPath();
          ctx.arc(x, y - r * 0.8, r * 0.16, 0, Math.PI * 2);
          ctx.fill();
          if (ringing) {
            ctx.beginPath();
            ctx.arc(x - r * 0.18, y - r * 0.1, r * 1.05, Math.PI * 0.78, Math.PI * 1.22);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(x + r * 0.18, y - r * 0.1, r * 1.05, -Math.PI * 0.22, Math.PI * 0.22);
            ctx.stroke();
          }
          if (crossed) {
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.75;
            ctx.beginPath();
            ctx.moveTo(x - r * 0.88, y - r * 0.88);
            ctx.lineTo(x + r * 0.88, y + r * 0.88);
            ctx.stroke();
          }
          ctx.restore();
        };

        hctx.save();
        hctx.font = "800 14px Segoe UI, sans-serif";
        const nameW = hctx.measureText(tl.name).width;
        hctx.font = "700 11px Segoe UI, sans-serif";
        const pillTextW = hctx.measureText(rLabel).width;
        const pillW = pillTextW + 14;
        const pillH = 20;
        hctx.font = "900 19px Segoe UI, sans-serif";
        const priceW = hctx.measureText(priceStr).width;
        const badgeD = 20;
        const row2Gap = 8;
        const row2W = pillW + row2Gap + priceW + row2Gap + (tl.isHot ? badgeD + 6 : 0) + badgeD;
        hctx.font = "700 11px Segoe UI, sans-serif";
        const actionW = hctx.measureText(actionStr).width;
        const keycapW = keyStr.length > 1 ? 26 : 19;
        const row3W = keycapW + 7 + actionW;

        const cardW = Math.min(320, Math.max(186, Math.ceil(Math.max(nameW, row2W, row3W) + 32)));
        const cardH = 88;
        const bx = Math.max(14, Math.min(w - cardW - 14, Math.round(cx - cardW / 2)));
        const by = Math.max(14, Math.min(h - cardH - 14, Math.round(cy - 22 - cardH)));
        const midX = bx + cardW / 2;

        // Card container
        hctx.fillStyle = "rgba(9, 13, 21, 0.86)";
        hctx.strokeStyle = hexAlpha(rColor, 0.55);
        hctx.lineWidth = 1.4;
        hctx.beginPath();
        hctx.roundRect(bx, by, cardW, cardH, 10);
        hctx.fill();
        hctx.stroke();

        // Subtle top rarity accent bar
        hctx.fillStyle = hexAlpha(rColor, 0.85);
        hctx.beginPath();
        hctx.roundRect(bx + 18, by + 1, cardW - 36, 2, 1);
        hctx.fill();

        // Line 1: Header (item name)
        hctx.font = "800 14px Segoe UI, sans-serif";
        hctx.fillStyle = "#f8fafc";
        hctx.textAlign = "center";
        hctx.textBaseline = "middle";
        hctx.fillText(tl.name, midX, by + 18);

        // Line 2: Stats & icons (rarity pill + larger price + icon-only hot + icon-only alarm)
        const r2Y = by + 44;
        let rx = midX - row2W / 2;
        // Rarity pill
        hctx.fillStyle = hexAlpha(rColor, 0.16);
        hctx.strokeStyle = hexAlpha(rColor, 0.72);
        hctx.lineWidth = 1.2;
        hctx.beginPath();
        hctx.roundRect(rx, r2Y - pillH / 2, pillW, pillH, 999);
        hctx.fill();
        hctx.stroke();
        hctx.font = "700 11px Segoe UI, sans-serif";
        hctx.fillStyle = rColor;
        hctx.textAlign = "center";
        hctx.textBaseline = "middle";
        hctx.fillText(rLabel, rx + pillW / 2, r2Y + 0.5);
        rx += pillW + row2Gap;

        // Larger price readout
        hctx.font = "900 19px Segoe UI, sans-serif";
        hctx.fillStyle = tl.isCash ? "#4ade80" : "#fde047";
        hctx.textAlign = "left";
        hctx.textBaseline = "middle";
        hctx.fillText(priceStr, rx, r2Y + 0.5);
        rx += priceW + row2Gap;

        // Icon-only Hot badge
        if (tl.isHot) {
          hctx.fillStyle = "rgba(249, 115, 22, 0.18)";
          hctx.strokeStyle = "rgba(249, 115, 22, 0.58)";
          hctx.lineWidth = 1.1;
          hctx.beginPath();
          hctx.arc(rx + badgeD / 2, r2Y, badgeD / 2, 0, Math.PI * 2);
          hctx.fill();
          hctx.stroke();
          drawFlameIcon(hctx, rx + badgeD / 2, r2Y + 0.5, 5.2);
          rx += badgeD + 6;
        }

        // Icon-only Alarm badge
        const alarmBg = tl.wouldAlarm
          ? (tl.canSilentPick ? "rgba(56, 189, 248, 0.18)" : "rgba(248, 113, 113, 0.18)")
          : "rgba(148, 163, 184, 0.14)";
        const alarmBorder = tl.wouldAlarm
          ? (tl.canSilentPick ? "rgba(56, 189, 248, 0.62)" : "rgba(248, 113, 113, 0.68)")
          : "rgba(148, 163, 184, 0.36)";
        const alarmFg = tl.wouldAlarm
          ? (tl.canSilentPick ? "#38bdf8" : "#f87171")
          : "#94a3b8";
        hctx.fillStyle = alarmBg;
        hctx.strokeStyle = alarmBorder;
        hctx.lineWidth = 1.1;
        hctx.beginPath();
        hctx.arc(rx + badgeD / 2, r2Y, badgeD / 2, 0, Math.PI * 2);
        hctx.fill();
        hctx.stroke();
        drawBellIcon(hctx, rx + badgeD / 2, r2Y, 5.2, alarmFg, !tl.wouldAlarm || tl.canSilentPick, tl.wouldAlarm && !tl.canSilentPick);

        // Divider above footer
        hctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
        hctx.lineWidth = 1;
        hctx.beginPath();
        hctx.moveTo(bx + 12, by + 61);
        hctx.lineTo(bx + cardW - 12, by + 61);
        hctx.stroke();

        // Line 3: Footer ([E] + HOLD TO STEAL / SILENT PICK / BAG FULL)
        const r3Y = by + 74;
        let fx = midX - row3W / 2;
        hctx.fillStyle = tl.bagFull ? "rgba(248, 113, 113, 0.2)" : "rgba(245, 185, 66, 0.22)";
        hctx.strokeStyle = tl.bagFull ? "rgba(248, 113, 113, 0.72)" : "rgba(245, 185, 66, 0.72)";
        hctx.lineWidth = 1.2;
        hctx.beginPath();
        hctx.roundRect(fx, r3Y - 9, keycapW, 18, 4);
        hctx.fill();
        hctx.stroke();
        hctx.font = "800 11px Segoe UI, sans-serif";
        hctx.fillStyle = tl.bagFull ? "#fca5a5" : "#fef08a";
        hctx.textAlign = "center";
        hctx.textBaseline = "middle";
        hctx.fillText(keyStr, fx + keycapW / 2, r3Y + 0.5);
        fx += keycapW + 7;
        hctx.font = "700 11px Segoe UI, sans-serif";
        hctx.fillStyle = actionColor;
        hctx.textAlign = "left";
        hctx.textBaseline = "middle";
        hctx.fillText(actionStr, fx, r3Y + 0.5);

        hctx.restore();
      }

      // Crosshair-adjacent center-cursor tooltip for Safes & Searchables
      if (state.targetedInteract && !state.targetedLoot) {
        const ti = state.targetedInteract;
        const accent = ti.accentColor || "#38bdf8";
        const keyCap = String(ti.keyCap || "E");
        const title = String(ti.title || "");
        const subtitle = String(ti.subtitle || "");
        const prog = Math.max(0, Math.min(1, ti.progress || 0));

        hctx.save();
        hctx.font = "800 11px Segoe UI, sans-serif";
        const titleW = hctx.measureText(title).width;
        hctx.font = "700 11px Segoe UI, sans-serif";
        const subW = hctx.measureText(subtitle).width;
        const keycapW = Math.max(22, hctx.measureText(keyCap).width + 10);
        const textW = Math.max(titleW, subW);
        const cardW = Math.max(176, Math.round(keycapW + 12 + textW + 24));
        const cardH = prog > 0 ? 52 : 46;
        const bx = cx - cardW / 2;
        const by = cy + 32;

        hctx.fillStyle = "rgba(10, 15, 25, 0.90)";
        hctx.strokeStyle = accent;
        hctx.lineWidth = 1.6;
        hctx.beginPath();
        hctx.roundRect(bx, by, cardW, cardH, 9);
        hctx.fill();
        hctx.stroke();

        // Keycap badge on left
        const kx = bx + 10;
        const ky = by + (cardH - 22) / 2;
        hctx.fillStyle = "rgba(30, 41, 59, 0.92)";
        hctx.strokeStyle = accent;
        hctx.lineWidth = 1.2;
        hctx.beginPath();
        hctx.roundRect(kx, ky, keycapW, 22, 5);
        hctx.fill();
        hctx.stroke();
        hctx.font = "800 11px Segoe UI, sans-serif";
        hctx.fillStyle = accent;
        hctx.textAlign = "center";
        hctx.textBaseline = "middle";
        hctx.fillText(keyCap, kx + keycapW / 2, ky + 11.5);

        // Title + subtitle
        const tx = kx + keycapW + 10;
        hctx.textAlign = "left";
        hctx.textBaseline = "middle";
        hctx.font = "800 11px Segoe UI, sans-serif";
        hctx.fillStyle = accent;
        hctx.fillText(title, tx, by + 16);
        hctx.font = "700 11px Segoe UI, sans-serif";
        hctx.fillStyle = "#e2e8f0";
        hctx.fillText(subtitle, tx, by + 32);

        // Inline hold progress bar
        if (prog > 0) {
          const barX = bx + 10;
          const barY = by + cardH - 7;
          const barW = cardW - 20;
          hctx.fillStyle = "rgba(30, 41, 59, 0.9)";
          hctx.beginPath();
          hctx.roundRect(barX, barY, barW, 4, 2);
          hctx.fill();
          hctx.fillStyle = accent;
          hctx.beginPath();
          hctx.roundRect(barX, barY, Math.max(4, barW * prog), 4, 2);
          hctx.fill();
        }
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
        if (p.activeAction.label && !state.targetedInteract) {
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

      // Roaming civilian overhead state indicators (startled !, calling vector phone + arc, fleeing chevron, KO)
      for (const rc of state.roamingCivs || []) {
        if (rc.dead) continue;
        if (rc.aiState === "routine" && !(rc.knockoutTimer > 0)) continue;
        if (Math.hypot(rc.x - p.x, rc.y - p.y) > 680) continue;
        const sp = projectToScreen(rc.x, (rc._groundY || 0) + 64, rc.y, w, h);
        if (!sp || sp.x < -24 || sp.x > w + 24 || sp.y < -24 || sp.y > h + 24) continue;
        hctx.save();
        if (rc.knockoutTimer > 0) {
          hctx.font = "800 11px Segoe UI, sans-serif";
          hctx.textAlign = "center";
          hctx.fillStyle = "#cbd5e1";
          hctx.fillText(`KO ${Math.ceil(rc.knockoutTimer)}s`, sp.x, sp.y);
        } else if (rc.aiState === "startled") {
          hctx.fillStyle = "rgba(15, 23, 42, 0.88)";
          hctx.strokeStyle = "#fde047";
          hctx.lineWidth = 2;
          hctx.beginPath();
          hctx.arc(sp.x, sp.y - 6, 11, 0, Math.PI * 2);
          hctx.fill();
          hctx.stroke();
          hctx.fillStyle = "#fde047";
          hctx.font = "900 14px Segoe UI, sans-serif";
          hctx.textAlign = "center";
          hctx.textBaseline = "middle";
          hctx.fillText("!", sp.x, sp.y - 5.5);
        } else if (rc.aiState === "calling") {
          const pulse = 0.5 + 0.5 * Math.sin(state.time * 12);
          const ringColor = pulse > 0.5 ? "#ef4444" : "#f59e0b";
          const cy = sp.y - 8;
          // Dark pill + pulsing outer ring
          hctx.fillStyle = "rgba(15, 23, 42, 0.92)";
          hctx.beginPath();
          hctx.arc(sp.x, cy, 14, 0, Math.PI * 2);
          hctx.fill();
          hctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
          hctx.lineWidth = 2.5;
          hctx.beginPath();
          hctx.arc(sp.x, cy, 14, 0, Math.PI * 2);
          hctx.stroke();
          // Radial progress arc
          const prog = Math.max(0, Math.min(1, rc.callProgress || 0));
          hctx.strokeStyle = ringColor;
          hctx.lineWidth = 3;
          hctx.beginPath();
          hctx.arc(sp.x, cy, 14, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
          hctx.stroke();
          // Crisp vector phone-handset glyph
          hctx.save();
          hctx.translate(sp.x, cy);
          hctx.rotate(-0.65);
          hctx.strokeStyle = ringColor;
          hctx.lineWidth = 2.4;
          hctx.lineCap = "round";
          hctx.beginPath();
          hctx.arc(0, 2, 6, Math.PI * 1.15, Math.PI * 1.85);
          hctx.stroke();
          hctx.fillStyle = ringColor;
          hctx.beginPath();
          hctx.arc(-5, -1.8, 1.9, 0, Math.PI * 2);
          hctx.arc(5, -1.8, 1.9, 0, Math.PI * 2);
          hctx.fill();
          hctx.restore();
          // Compact bar beneath badge
          const bw = 28;
          const bh = 3.5;
          hctx.fillStyle = "rgba(15, 23, 42, 0.85)";
          hctx.fillRect(sp.x - bw / 2, cy + 17, bw, bh);
          hctx.fillStyle = ringColor;
          hctx.fillRect(sp.x - bw / 2, cy + 17, bw * prog, bh);
        } else if (rc.aiState === "fleeing") {
          hctx.font = "900 13px Segoe UI, sans-serif";
          hctx.textAlign = "center";
          hctx.fillStyle = "rgba(252, 165, 165, 0.82)";
          hctx.fillText("»", sp.x, sp.y - 2);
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
      const ab = !isDebug && !bp.isHideout && bp.world && bp.world.activeBounds ? bp.world.activeBounds : null;
      let scale;
      let offsetX = 0;
      let offsetY = 0;
      let canvasW = size;
      let canvasH;
      if (ab && ab.width > 0 && ab.height > 0) {
        const margin = 6;
        const inner = Math.max(16, size - margin * 2);
        scale = inner / Math.max(1, ab.width, ab.height);
        offsetX = margin + (inner - ab.width * scale) * 0.5 - ab.minX * scale;
        offsetY = margin + (inner - ab.height * scale) * 0.5 - ab.minY * scale;
        canvasH = size;
      } else {
        scale = isDebug
          ? size / bp.world.width
          : size / Math.max(bp.world.width, bp.world.height);
        canvasH = Math.max(size, Math.ceil(bp.world.height * scale));
      }
      const mc = document.createElement("canvas");
      mc.width = canvasW;
      mc.height = canvasH;
      const mctx = mc.getContext("2d");

      mctx.fillStyle = bp.isHideout ? "#141d17" : "#0b0f17";
      mctx.fillRect(0, 0, canvasW, canvasH);
      mctx.save();
      mctx.translate(offsetX, offsetY);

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
          } else if (z.kind === "alley") {
            mctx.fillStyle = "#171c26";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "parking_pad") {
            mctx.fillStyle = "#1d2533";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "service_yard") {
            mctx.fillStyle = "#252c38";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "walkway") {
            mctx.fillStyle = "#232833";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "park") {
            mctx.fillStyle = "#1f4733";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "lawn") {
            mctx.fillStyle = "#244a32";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "driveway") {
            mctx.fillStyle = "#3e4654";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "porch") {
            mctx.fillStyle = "#6b513b";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "pond" || z.kind === "water") {
            mctx.fillStyle = "#1e4e79";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "dead_grass" || z.kind === "blank_concrete") {
            mctx.fillStyle = z.kind === "dead_grass" ? "#2c3324" : "#333a46";
            if (Array.isArray(z.polygon) && z.polygon.length >= 3) {
              mctx.beginPath();
              mctx.moveTo(z.polygon[0][0] * scale, z.polygon[0][1] * scale);
              for (let pi = 1; pi < z.polygon.length; pi++) {
                mctx.lineTo(z.polygon[pi][0] * scale, z.polygon[pi][1] * scale);
              }
              mctx.closePath();
              mctx.fill();
            } else {
              mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
            }
          }
        }

        // Subtle district washes on static minimap canvas (zero per-frame overhead)
        const districtTints = {
          downtown: "rgba(99, 102, 241, 0.22)",
          commercial: "rgba(245, 158, 11, 0.16)",
          residential: "rgba(52, 211, 153, 0.14)",
          park: "rgba(22, 163, 74, 0.28)"
        };
        for (const l of bp.lots || []) {
          if (!l.rect) continue;
          const dtint = l.district && districtTints[l.district];
          if (dtint) {
            mctx.fillStyle = dtint;
            mctx.fillRect(l.rect.x * scale, l.rect.y * scale, l.rect.w * scale, l.rect.h * scale);
          }
        }

        // Lots
        for (const l of bp.lots || []) {
          if (l.type === "residential_home") continue;
          let color = l.district === "downtown" ? "#2e3556" : l.district === "commercial" ? "#3b352a" : "#273041";
          if (l.type === "park") color = l.isHeroPark ? "#1a5236" : "#1f4733";
          else if (l.type === "bank") color = "#544323";
          else if (l.type === "pawn_shop") color = "#4f3a24";
          else if (l.type === "restaurant") color = "#523228";
          else if (l.type === "gas_station") color = "#2c3b4d";
          else if (l.type === "liquor_store") color = "#3f284a";
          else if (l.type === "fence_alley") color = "#144234";
          else if (l.type === "extract_lot") color = "#3b3520";
          const sRects = Array.isArray(l.sidewalkRects) && l.sidewalkRects.length
            ? l.sidewalkRects
            : (l.rect ? [l.rect] : []);
          mctx.fillStyle = color;
          for (const sr of sRects) {
            if (!sr) continue;
            mctx.fillRect(sr.x * scale, sr.y * scale, sr.w * scale, sr.h * scale);
          }
          if (l.isHeroPark && l.rect) {
            mctx.strokeStyle = "#34d399";
            mctx.lineWidth = 1.25;
            mctx.strokeRect(l.rect.x * scale + 0.5, l.rect.y * scale + 0.5, Math.max(2, l.rect.w * scale - 1), Math.max(2, l.rect.h * scale - 1));
          }
          if (l.walkwayRect) {
            mctx.fillStyle = "#475569";
            mctx.fillRect(l.walkwayRect.x * scale, l.walkwayRect.y * scale, Math.max(2, l.walkwayRect.w * scale), Math.max(2, l.walkwayRect.h * scale));
          }
          if (l.alleyRect) {
            mctx.fillStyle = "#171c26";
            mctx.fillRect(l.alleyRect.x * scale, l.alleyRect.y * scale, Math.max(2, l.alleyRect.w * scale), Math.max(2, l.alleyRect.h * scale));
          }
        }

        // Interior floors, extra rooms & vaults
        for (const z of bp.zones || []) {
          if (z.kind === "floor") {
            mctx.fillStyle = z.theme === "bank" ? "#3b3629" : z.theme === "jewelry" ? "#3d2c48" : z.theme === "tech" ? "#213347" : z.theme === "pawn" ? "#383024" : z.theme === "diner" ? "#473129" : z.theme === "gas_station" ? "#334155" : z.theme === "liquor" ? "#33243b" : z.theme === "res_hardwood" ? "#6b523e" : z.theme === "res_tile" ? "#5c5248" : z.theme === "res_carpet" ? "#755c48" : "#2f3746";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "gas_forecourt") {
            mctx.fillStyle = "#3d4554";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "extra_room") {
            mctx.fillStyle = "#262d38";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          } else if (z.kind === "vault") {
            mctx.fillStyle = "#423a22";
            mctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          }
        }
        // Gas station overhead fuel canopy outlines
        for (const c of bp.fuelCanopies || []) {
          mctx.strokeStyle = c.accentHex || "#ef4444";
          mctx.lineWidth = 1.4;
          mctx.strokeRect(c.x * scale, c.y * scale, c.w * scale, c.h * scale);
        }

        // Walls, windows, counters, pillars, hedges, fences
        for (const w of bp.walls || []) {
          if (w.kind === "water" || w.kind === "vehicle" || w.kind === "prop_collider") continue;
          if (w.shape === "diagonal") {
            mctx.strokeStyle = "#475569";
            mctx.lineWidth = Math.max(1.5, (w.thickness || 20) * scale);
            mctx.beginPath();
            mctx.moveTo(w.x1 * scale, w.y1 * scale);
            mctx.lineTo(w.x2 * scale, w.y2 * scale);
            mctx.stroke();
            continue;
          }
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
      mctx.restore();

      return { bp, canvas: mc, scale, offsetX, offsetY };
    }

    function isPointHiddenOnMinimap(state, x, y, roomId) {
      const bp = state.blueprint;
      if (bp && (bp.isDebug || bp.isHideout)) return false;
      if (roomId !== undefined) {
        return roomId !== null && (!state.revealedRooms || !state.revealedRooms.has(roomId));
      }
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
        minimapMidCache.bp = null;
      }
      const scale = minimapCache.scale;
      const viewWorldH = size / scale;
      const scrollY = isDebug
        ? Math.max(0, Math.min(bp.world.height - viewWorldH, p.y - viewWorldH / 2))
        : 0;

      // 2-tier offscreen dynamic mid-layer canvas (refreshed at ~10 Hz or immediately when dirty)
      if (!minimapMidCache.canvas || minimapMidCache.canvas.width !== size || minimapMidCache.canvas.height !== size) {
        const mc = document.createElement("canvas");
        mc.width = size;
        mc.height = size;
        minimapMidCache.canvas = mc;
        minimapMidCache.ctx = mc.getContext("2d");
        minimapMidCache.bp = null;
      }
      const revealedCount = state.revealedRooms ? state.revealedRooms.size : 0;
      const reconCount = state.reconDiscovered ? state.reconDiscovered.size : 0;
      const hideoutSig = bp.isHideout ? String((state.hideoutItems || []).length) : "";
      let lootTakenCount = 0;
      if (!bp.isHideout && state.loot) {
        for (let i = 0; i < state.loot.length; i++) {
          if (state.loot[i].taken) lootTakenCount++;
        }
      }
      const lootSig = bp.isHideout ? "" : String(lootTakenCount);
      const midDirty =
        minimapMidCache.bp !== bp ||
        minimapMidCache.scrollY !== scrollY ||
        minimapMidCache.revealedCount !== revealedCount ||
        minimapMidCache.reconCount !== reconCount ||
        minimapMidCache.hideoutSig !== hideoutSig ||
        minimapMidCache.lootSig !== lootSig ||
        Math.abs((state.time || 0) - minimapMidCache.lastTime) >= 0.10;

      if (midDirty) {
        const mctx = minimapMidCache.ctx;
        mctx.clearRect(0, 0, size, size);
        mctx.save();
        if (scrollY > 0) mctx.translate(0, -scrollY * scale);
        mctx.drawImage(minimapCache.canvas, 0, 0);
        mctx.translate(minimapCache.offsetX || 0, minimapCache.offsetY || 0);

        if (bp.isHideout) {
          if (bp.computerPoint) {
            mctx.fillStyle = "#38bdf8";
            mctx.beginPath();
            mctx.arc(bp.computerPoint.x * scale, bp.computerPoint.y * scale, 3, 0, Math.PI * 2);
            mctx.fill();
          }
          if (bp.safePoint) {
            mctx.fillStyle = "#f5b942";
            mctx.beginPath();
            mctx.arc(bp.safePoint.x * scale, bp.safePoint.y * scale, 2.8, 0, Math.PI * 2);
            mctx.fill();
          }
          if (bp.closetPoint) {
            mctx.fillStyle = "#c084fc";
            mctx.beginPath();
            mctx.arc(bp.closetPoint.x * scale, bp.closetPoint.y * scale, 2.6, 0, Math.PI * 2);
            mctx.fill();
          }
          if (bp.leaveZone) {
            mctx.fillStyle = "#f5b942";
            mctx.fillRect(bp.leaveZone.x * scale, bp.leaveZone.y * scale, Math.max(5, bp.leaveZone.w * scale), Math.max(5, bp.leaveZone.h * scale));
          }
          for (const it of state.hideoutItems || []) {
            if (!it.placed) continue;
            mctx.fillStyle =
              it.id === "campfire" ? "#fb923c" : it.id === "shooting_target" ? "#ef4444" : it.id === "lawn_chair" ? "#38bdf8" : it.id === "lawn_flamingo" ? "#f472b6" : "#cbd5e1";
            mctx.beginPath();
            mctx.arc(it.x * scale, it.y * scale, 2.8, 0, Math.PI * 2);
            mctx.fill();
          }
        } else {
          if (bp.fenceZone) {
            mctx.fillStyle = "#34d399";
            mctx.fillRect(bp.fenceZone.x * scale, bp.fenceZone.y * scale, Math.max(5, bp.fenceZone.w * scale), Math.max(5, bp.fenceZone.h * scale));
          }
          if (bp.extractZone) {
            mctx.fillStyle = "#f5b942";
            mctx.fillRect(bp.extractZone.x * scale, bp.extractZone.y * scale, Math.max(5, bp.extractZone.w * scale), Math.max(5, bp.extractZone.h * scale));
          }
          for (const it of state.loot || []) {
            if (it.taken) continue;
            if (isPointHiddenOnMinimap(state, it.x, it.y, it.roomId)) continue;
            mctx.fillStyle = it.def.color;
            mctx.fillRect(it.x * scale - 1.5, it.y * scale - 1.5, 3, 3);
          }
          for (const civ of state.civilians || []) {
            if (civ.dead) continue;
            if (isPointHiddenOnMinimap(state, civ.x, civ.y, civ.roomId)) continue;
            mctx.fillStyle = civ.knockoutTimer > 0 ? "#38bdf8" : civ.scaredTimer > 0 ? "#fde68a" : civ.calling ? "#f87171" : "#cbd5e1";
            mctx.fillRect(civ.x * scale - 1.5, civ.y * scale - 1.5, 3, 3);
          }
          for (const rc of state.roamingCivs || []) {
            if (rc.dead || rc.knockoutTimer > 0 || rc.aiState === "calling") continue;
            if (rc.roomId && isPointHiddenOnMinimap(state, rc.x, rc.y, rc.roomId)) continue;
            mctx.fillStyle = rc.aiState === "startled" ? "#fde047" : "rgba(203, 213, 225, 0.72)";
            mctx.beginPath();
            mctx.arc(rc.x * scale, rc.y * scale, rc.aiState === "startled" ? 2.1 : 1.7, 0, Math.PI * 2);
            mctx.fill();
          }
          for (const d of state.lockedDoors || []) {
            mctx.fillStyle = d.locked ? "#f59e0b" : "#34d399";
            mctx.fillRect(d.x * scale - 1, d.y * scale - 1, Math.max(3.5, d.w * scale), Math.max(2, d.h * scale));
          }
          // Single-run LOS recon icons stamped on the dirty-flagged 160x160 mid-layer
          const recon = state.reconDiscovered;
          if (recon && recon.size > 0) {
            for (const cam of state.cameras || []) {
              if (cam.disabled || !recon.has(`cam_${cam.id}`)) continue;
              mctx.fillStyle = "#f87171";
              mctx.beginPath();
              mctx.arc(cam.x * scale, cam.y * scale, 2.3, 0, Math.PI * 2);
              mctx.fill();
            }
            for (const sp of bp.securityPanels || []) {
              if (!recon.has(`panel_${sp.id}`)) continue;
              mctx.fillStyle = "#22d3ee";
              mctx.fillRect(sp.x * scale - 2, sp.y * scale - 2, 4, 4);
            }
            for (const sw of bp.stairwells || []) {
              if (!recon.has(`stair_${sw.id}`)) continue;
              mctx.fillStyle = sw.kind === "fire_escape" ? "rgba(245, 158, 11, 0.9)" : "rgba(56, 189, 248, 0.9)";
              mctx.fillRect(sw.x * scale - 1, sw.y * scale - 1, Math.max(3, sw.w * scale), Math.max(3, sw.h * scale));
            }
            for (const sf of state.safes || []) {
              if (sf.unlocked || !recon.has(`safe_${sf.id}`)) continue;
              mctx.fillStyle = "#f5b942";
              mctx.fillRect(sf.cx * scale - 2, sf.cy * scale - 2, 4, 4);
            }
          }
        }
        mctx.restore();
        minimapMidCache.bp = bp;
        minimapMidCache.scrollY = scrollY;
        minimapMidCache.revealedCount = revealedCount;
        minimapMidCache.reconCount = reconCount;
        minimapMidCache.hideoutSig = hideoutSig;
        minimapMidCache.lootSig = lootSig;
        minimapMidCache.lastTime = state.time || 0;
      }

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

      // Blit cached mid-layer (static map + throttled zones/loot/doors/indoor civs/passive roaming civs)
      hctx.drawImage(minimapMidCache.canvas, 0, 0);

      hctx.save();
      if (scrollY > 0) hctx.translate(0, -scrollY * scale);
      hctx.translate(minimapCache.offsetX || 0, minimapCache.offsetY || 0);

      if (!bp.isHideout) {
        // Priority 3: Pulsing gold highlight on Tracked Target building (cached lot lookup)
        if (bp.trackedTargetLotId) {
          if (trackedLotCache.bp !== bp || trackedLotCache.lotId !== bp.trackedTargetLotId) {
            const tLot = (bp.lots || []).find((l) => l.id === bp.trackedTargetLotId) || null;
            const parts = tLot
              ? (Array.isArray(tLot.buildingParts) && tLot.buildingParts.length
                ? tLot.buildingParts
                : [tLot.buildingRect].filter(Boolean))
              : null;
            let center = null;
            if (parts && parts.length > 0) {
              let cxSum = 0, cySum = 0;
              for (const pr of parts) {
                cxSum += pr.x + pr.w * 0.5;
                cySum += pr.y + pr.h * 0.5;
              }
              center = { x: cxSum / parts.length, y: cySum / parts.length };
            }
            trackedLotCache = { bp, lotId: bp.trackedTargetLotId, parts, center };
          }
          if (trackedLotCache.parts && trackedLotCache.parts.length > 0) {
            const pulse = 0.65 + 0.35 * Math.sin(state.time * 5.2);
            hctx.save();
            hctx.strokeStyle = `rgba(250, 204, 21, ${pulse.toFixed(2)})`;
            hctx.fillStyle = `rgba(245, 185, 66, ${(0.18 + 0.14 * pulse).toFixed(2)})`;
            hctx.lineWidth = 2.2;
            for (const pr of trackedLotCache.parts) {
              hctx.fillRect(pr.x * scale, pr.y * scale, pr.w * scale, pr.h * scale);
              hctx.strokeRect(pr.x * scale, pr.y * scale, pr.w * scale, pr.h * scale);
            }
            if (trackedLotCache.center) {
              const mx = trackedLotCache.center.x * scale;
              const my = trackedLotCache.center.y * scale;
              const dr = 3.8 + 1.4 * pulse;
              hctx.fillStyle = "#fde047";
              hctx.beginPath();
              hctx.moveTo(mx, my - dr);
              hctx.lineTo(mx + dr, my);
              hctx.lineTo(mx, my + dr);
              hctx.lineTo(mx - dr, my);
              hctx.closePath();
              hctx.fill();
              hctx.strokeStyle = "#78350f";
              hctx.lineWidth = 0.9;
              hctx.stroke();
            }
            hctx.restore();
          }
        }

        // 2F floor badge on minimap (stairwell/fire-escape icons now render only after single-run LOS recon!)
        if (!bp.isHideout && (p.floor || 0) >= 1) {
          hctx.save();
          hctx.fillStyle = "rgba(15, 23, 42, 0.88)";
          hctx.fillRect(4, 4, 24, 14);
          hctx.strokeStyle = "#38bdf8";
          hctx.lineWidth = 1;
          hctx.strokeRect(4, 4, 24, 14);
          hctx.fillStyle = "#38bdf8";
          hctx.font = "bold 9px monospace";
          hctx.fillText(`${(p.floor || 0) + 1}F`, 10, 14);
          hctx.restore();
        }

        // Live calling/witness roaming civilian pulsing markers
        for (const rc of state.roamingCivs || []) {
          if (rc.dead || rc.knockoutTimer > 0 || rc.aiState !== "calling") continue;
          if (rc.roomId && isPointHiddenOnMinimap(state, rc.x, rc.y, rc.roomId)) continue;
          const rx = rc.x * scale;
          const ry = rc.y * scale;
          const pulse = 0.5 + 0.5 * Math.sin(state.time * 12);
          const col = pulse > 0.5 ? "#ef4444" : "#f59e0b";
          hctx.strokeStyle = col;
          hctx.lineWidth = 1.2;
          hctx.beginPath();
          hctx.arc(rx, ry, 4.2 + pulse * 2.2, 0, Math.PI * 2);
          hctx.stroke();
          hctx.fillStyle = col;
          hctx.beginPath();
          hctx.arc(rx, ry, 2.5 + pulse * 0.8, 0, Math.PI * 2);
          hctx.fill();
        }

        const { TUNING } = window.TF.config;
        const mmRangeMult = state.heatLevel >= 3 ? 1.12 : 1;
        const mmDefRange = TUNING.copVisionRange || 340;
        const mmDefHalf = TUNING.copVisionHalfAngle || 0.68;
        for (const cop of state.cops || []) {
          if (cop.dead) continue;
          const cx = cop.x * scale;
          const cy = cop.y * scale;
          const half = cop.viewHalfAngle || mmDefHalf;
          const wedgeR = Math.min(44, (cop.viewRange || mmDefRange) * mmRangeMult * scale);
          hctx.fillStyle =
            cop.state === "chase"
              ? "rgba(239, 68, 68, 0.28)"
              : cop.state === "investigate"
              ? "rgba(245, 158, 11, 0.24)"
              : "rgba(96, 165, 250, 0.22)";
          hctx.beginPath();
          hctx.moveTo(cx, cy);
          hctx.arc(cx, cy, wedgeR, cop.angle - half, cop.angle + half);
          hctx.closePath();
          hctx.fill();
          hctx.fillStyle = cop.state === "chase" ? "#ef4444" : "#60a5fa";
          hctx.beginPath();
          hctx.arc(cx, cy, cop.state === "chase" ? 3.2 : 2.5, 0, Math.PI * 2);
          hctx.fill();
        }

        // Directional police cruiser icons (with flashing red/blue halo when responding or parked on alert)
        for (const cr of state.cruisers || []) {
          const cx = cr.x * scale;
          const cy = cr.y * scale;
          if (cr.lightbarActive) {
            const flashRed = Math.sin(cr.lightbarPhase || state.time * 10) > 0;
            hctx.save();
            hctx.strokeStyle = flashRed ? "rgba(239, 68, 68, 0.92)" : "rgba(59, 130, 246, 0.92)";
            hctx.fillStyle = flashRed ? "rgba(239, 68, 68, 0.28)" : "rgba(59, 130, 246, 0.28)";
            hctx.lineWidth = 1.4;
            hctx.beginPath();
            hctx.arc(cx, cy, 6.2, 0, Math.PI * 2);
            hctx.fill();
            hctx.stroke();
            hctx.restore();
          }
          hctx.save();
          hctx.translate(cx, cy);
          hctx.rotate(cr.angle || 0);
          hctx.fillStyle = "#111827";
          hctx.fillRect(-3.6, -1.9, 7.2, 3.8);
          hctx.fillStyle = "#f1f5f9";
          hctx.fillRect(-1.3, -1.7, 2.6, 3.4);
          hctx.fillRect(2.1, -1.3, 1.4, 2.6);
          if (cr.lightbarActive) {
            hctx.fillStyle = Math.sin(cr.lightbarPhase || 0) > 0 ? "#ef4444" : "#3b82f6";
          } else {
            hctx.fillStyle = "#60a5fa";
          }
          hctx.fillRect(-0.5, -1.6, 1.0, 3.2);
          hctx.restore();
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
      const targetDpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (webgl.getPixelRatio() !== targetDpr) {
        webgl.setPixelRatio(targetDpr);
        currentWidth = 0;
      }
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

    function updateAtmosphereVisuals(state, dt) {
      const cfg = window.TF.config;
      const TUNING = cfg.TUNING;
      const todKeys = cfg.TIME_OF_DAY_STATES;
      const weatherKeys = cfg.WEATHER_STATES;
      const todPresets = TUNING.timeOfDayPresets;
      const weatherPresets = TUNING.weatherPresets;
      const atmo = state && state.atmosphere;

      const tw = (atmo && atmo.weights && atmo.weights.tod) || { dawn: 0, day: 0, dusk: 0, night: 1 };
      const ww = (atmo && atmo.weights && atmo.weights.weather) || { sunny: 1, clouds: 0, rain: 0, thunderstorm: 0, snow: 0 };

      let fogDensity = 0;
      let ambientIntensity = 0;
      let hemiIntensity = 0;
      let dirIntensity = 0;
      let rimIntensity = 0;
      let sunElev = 0;
      let moonElev = 0;
      let sunAzim = 0;
      let starOpacity = 0;
      let moonOpacity = 0;
      let sunOpacity = 0;
      let nightFactor = 0;
      let cloudBaseOpacity = 0;
      for (let i = 0; i < todKeys.length; i++) {
        const k = todKeys[i];
        const w = tw[k] || 0;
        if (w <= 0) continue;
        const p = todPresets[k];
        fogDensity += w * p.fogDensity;
        ambientIntensity += w * (p.ambientIntensity != null ? p.ambientIntensity : 0.45);
        hemiIntensity += w * p.hemiIntensity;
        dirIntensity += w * p.dirIntensity;
        rimIntensity += w * p.rimIntensity;
        sunElev += w * p.sunElev;
        moonElev += w * p.moonElev;
        sunAzim += w * p.sunAzim;
        starOpacity += w * p.starOpacity;
        moonOpacity += w * p.moonOpacity;
        sunOpacity += w * p.sunOpacity;
        nightFactor += w * p.nightFactor;
        cloudBaseOpacity += w * p.cloudBaseOpacity;
      }

      const fogRgb = blendHexChannels(tw, todKeys, todPresets, "fogColor");
      const ambientRgb = blendHexChannels(tw, todKeys, todPresets, "ambientColor");
      const hemiSkyRgb = blendHexChannels(tw, todKeys, todPresets, "hemiSkyColor");
      const hemiGroundRgb = blendHexChannels(tw, todKeys, todPresets, "hemiGroundColor");
      const dirRgb = blendHexChannels(tw, todKeys, todPresets, "dirColor");
      const rimRgb = blendHexChannels(tw, todKeys, todPresets, "rimColor");
      const cloudRgb = blendHexChannels(tw, todKeys, todPresets, "cloudTint");
      const skyTopRgb = blendHexChannels(tw, todKeys, todPresets, "skyTop");
      const skyMidRgb = blendHexChannels(tw, todKeys, todPresets, "skyMid");
      const skyHorRgb = blendHexChannels(tw, todKeys, todPresets, "skyHorizon");
      const skyBotRgb = blendHexChannels(tw, todKeys, todPresets, "skyBottom");

      let fogDensityMult = 0;
      let dirMult = 0;
      let hemiMult = 0;
      let cloudOpacityMult = 0;
      let cloudDarken = 0;
      let fogTintStrength = 0;
      let fogTintR = 0;
      let fogTintG = 0;
      let fogTintB = 0;
      let rainDensity = 0;
      let snowDensity = 0;
      let wetness = 0;
      let snowCover = 0;
      let windSpeed = 0;
      for (let i = 0; i < weatherKeys.length; i++) {
        const k = weatherKeys[i];
        const w = ww[k] || 0;
        if (w <= 0) continue;
        const p = weatherPresets[k];
        fogDensityMult += w * p.fogDensityMult;
        dirMult += w * p.dirMult;
        hemiMult += w * p.hemiMult;
        cloudOpacityMult += w * p.cloudOpacityMult;
        cloudDarken += w * p.cloudDarken;
        rainDensity += w * p.rainDensity;
        snowDensity += w * p.snowDensity;
        wetness += w * p.wetness;
        snowCover += w * p.snowCover;
        windSpeed += w * p.windSpeed;
        if (p.fogTint != null && p.fogTintStrength > 0) {
          atmoScratch.fogTint.setHex(p.fogTint);
          const s = w * p.fogTintStrength;
          fogTintStrength += s;
          fogTintR += atmoScratch.fogTint.r * s;
          fogTintG += atmoScratch.fogTint.g * s;
          fogTintB += atmoScratch.fogTint.b * s;
        }
      }

      const flash = Math.max(0, Math.min(1.25, (atmo && atmo.lightningFlash) || 0));
      currentRainDensity = rainDensity;
      currentSnowDensity = snowDensity;
      currentWindSpeed = windSpeed;
      currentLightningFlash = flash;

      atmoScratch.fog.setRGB(fogRgb.r, fogRgb.g, fogRgb.b);
      if (fogTintStrength > 0.001) {
        atmoScratch.fogTint.setRGB(fogTintR / fogTintStrength, fogTintG / fogTintStrength, fogTintB / fogTintStrength);
        atmoScratch.fog.lerp(atmoScratch.fogTint, Math.min(0.75, fogTintStrength));
      }
      if (flash > 0.01) {
        atmoScratch.fog.lerp(atmoScratch.lightning, Math.min(0.72, flash * 0.65));
      }

      scene.background.copy(atmoScratch.fog);
      scene.fog.color.copy(atmoScratch.fog);
      scene.fog.density = fogDensity * fogDensityMult;

      ambientLight.color.setRGB(ambientRgb.r, ambientRgb.g, ambientRgb.b);
      ambientLight.intensity = ambientIntensity * (0.7 + 0.3 * hemiMult) + flash * 0.4;

      hemiLight.color.setRGB(hemiSkyRgb.r, hemiSkyRgb.g, hemiSkyRgb.b);
      hemiLight.groundColor.setRGB(hemiGroundRgb.r, hemiGroundRgb.g, hemiGroundRgb.b);
      hemiLight.intensity = hemiIntensity * hemiMult + flash * 0.85;

      moonLight.color.setRGB(dirRgb.r, dirRgb.g, dirRgb.b);
      if (flash > 0.01) moonLight.color.lerp(atmoScratch.lightning, Math.min(0.85, flash * 0.8));
      moonLight.intensity = dirIntensity * dirMult + flash * 1.1;

      rimLight.color.setRGB(rimRgb.r, rimRgb.g, rimRgb.b);
      rimLight.intensity = rimIntensity * (0.65 + 0.35 * hemiMult) + flash * 0.35;

      const activeElev = sunOpacity >= moonOpacity ? sunElev : moonElev;
      const distSky = 6800;
      const clampedElev = Math.max(-0.2, activeElev);
      const horiz = Math.cos(clampedElev) * distSky;
      moonLight.position.set(Math.cos(sunAzim) * horiz * 0.85, Math.max(850, Math.sin(Math.max(0.18, clampedElev)) * 5600), Math.sin(sunAzim) * horiz * 0.85);

      const sunVis = Math.max(0, sunOpacity * (1 - Math.min(0.88, cloudDarken * 1.15)));
      sunMesh.material.opacity = sunVis;
      sunMesh.visible = sunVis > 0.01;
      if (sunMesh.visible) {
        const sh = Math.cos(Math.max(0.05, sunElev)) * 6800;
        sunMesh.position.set(Math.cos(sunAzim) * sh, Math.sin(Math.max(0.05, sunElev)) * 6800, Math.sin(sunAzim) * sh);
        sunMesh.lookAt(0, 0, 0);
      }

      const moonVis = Math.max(0, moonOpacity * (1 - Math.min(0.75, cloudDarken * 0.9)));
      moonMesh.material.opacity = moonVis;
      moonMesh.visible = moonVis > 0.01;
      if (moonMesh.visible) {
        const mh = Math.cos(Math.max(0.08, moonElev)) * 6800;
        moonMesh.position.set(-Math.cos(sunAzim + 0.35) * mh, Math.sin(Math.max(0.08, moonElev)) * 6800, -Math.sin(sunAzim + 0.35) * mh);
        moonMesh.lookAt(0, 0, 0);
      }

      const starVis = Math.max(0, starOpacity * (1 - Math.min(0.95, cloudDarken * 1.45)));
      starMat.opacity = starVis;
      stars.visible = starVis > 0.01;

      const darken = Math.max(0.28, 1 - cloudDarken * 0.72);
      atmoScratch.cloud.setRGB(cloudRgb.r * darken, cloudRgb.g * darken, cloudRgb.b * darken);
      if (flash > 0.01) atmoScratch.cloud.lerp(atmoScratch.lightning, Math.min(0.6, flash * 0.5));
      cloudMat.color.copy(atmoScratch.cloud);
      cloudMat.opacity = Math.min(0.62, cloudBaseOpacity * cloudOpacityMult);
      skyClouds.rotation.y += dt * 0.004 * windSpeed;

      const skyMix = Math.min(0.55, fogTintStrength * 0.65);
      const tR = skyTopRgb.r + (atmoScratch.fogTint.r * 0.65 - skyTopRgb.r) * skyMix + flash * 0.45;
      const tG = skyTopRgb.g + (atmoScratch.fogTint.g * 0.65 - skyTopRgb.g) * skyMix + flash * 0.48;
      const tB = skyTopRgb.b + (atmoScratch.fogTint.b * 0.65 - skyTopRgb.b) * skyMix + flash * 0.56;
      const mR = skyMidRgb.r + (atmoScratch.fog.r - skyMidRgb.r) * skyMix * 0.6 + flash * 0.38;
      const mG = skyMidRgb.g + (atmoScratch.fog.g - skyMidRgb.g) * skyMix * 0.6 + flash * 0.42;
      const mB = skyMidRgb.b + (atmoScratch.fog.b - skyMidRgb.b) * skyMix * 0.6 + flash * 0.50;
      const hR = atmoScratch.fog.r;
      const hG = atmoScratch.fog.g;
      const hB = atmoScratch.fog.b;
      redrawSkyGradient(
        rgbToHexStr(tR, tG, tB),
        rgbToHexStr(mR, mG, mB),
        rgbToHexStr(hR, hG, hB),
        rgbToHexStr(skyBotRgb.r, skyBotRgb.g, skyBotRgb.b)
      );

      // Emissive signage, uplights & street glow tie-in
      const stormW = ww.thunderstorm || 0;
      currentNightEmissive = Math.min(1, nightFactor + rainDensity * 0.18 + stormW * 0.25);
      webgl.toneMappingExposure = 1.04 + 0.10 * nightFactor;
      const signScale = 0.28 + 0.72 * currentNightEmissive;
      for (let i = 0; i < emissiveSigns.length; i++) {
        const es = emissiveSigns[i];
        if (es.mode === "neon" && es.haloMat) {
          es.haloMat.opacity = es.baseHaloOpacity * signScale;
        }
      }
      const washScale = 0.18 + 0.82 * currentNightEmissive;
      for (let i = 0; i < uplightWashes.length; i++) {
        const uw = uplightWashes[i];
        uw.washMat.opacity = uw.baseOpacity * washScale;
      }
      streetGlowPoolMat.opacity = NIGHT_THEME.streetGlowOpacity * (0.12 + 0.88 * currentNightEmissive);
      bulbHaloMat.opacity = NIGHT_THEME.haloBulbOpacity * (0.15 + 0.85 * currentNightEmissive);
      if (msUpperLitWinMat) {
        msUpperLitWinMat.emissiveIntensity = currentNightEmissive * 2.8;
      }
      for (let i = 0; i < skylineRingMats.length; i++) {
        const sm = skylineRingMats[i];
        if (sm) sm.emissiveIntensity = currentNightEmissive * ((sm.userData && sm.userData.emMult) || 1.55);
      }

      // Weather-driven road surface state (dry / wet / snowy)
      const curW = atmo && atmo.weather ? atmo.weather.current : "sunny";
      const roadState = (curW === "snow" || snowCover >= 0.4)
        ? "snowy"
        : (curW === "rain" || curW === "thunderstorm" || wetness >= 0.4)
        ? "wet"
        : "dry";
      if (worldAsphaltMat && worldRoadSurfaceMaps && roadState !== lastRoadSurfaceState) {
        lastRoadSurfaceState = roadState;
        const pair = worldRoadSurfaceMaps[roadState] || worldRoadSurfaceMaps.dry;
        const rp = (TUNING.roadSurfacePresets && TUNING.roadSurfacePresets[roadState]) || { roughness: 0.94, metalness: 0.0, color: 0xffffff };
        worldAsphaltMat.map = pair.map;
        worldAsphaltMat.roughnessMap = pair.roughnessMap;
        worldAsphaltMat.roughness = rp.roughness;
        worldAsphaltMat.metalness = rp.metalness;
        worldAsphaltMat.color.setHex(rp.color);
        worldAsphaltMat.needsUpdate = true;
        window.TF._roadSurfaceState = roadState;
        window.TF._roadSurfaceProps = { state: roadState, roughness: rp.roughness, metalness: rp.metalness };
        for (let i = 0; i < worldGroundSurfaces.length; i++) {
          const entry = worldGroundSurfaces[i];
          const gPreset = (TUNING.groundSurfacePresets && TUNING.groundSurfacePresets[entry.key]) || {};
          const gp = gPreset[roadState] || gPreset.dry || { roughness: 0.94, metalness: 0.0, color: 0xffffff };
          entry.mat.map = entry.maps[roadState] || entry.maps.dry;
          entry.mat.roughness = gp.roughness;
          entry.mat.metalness = gp.metalness;
          entry.mat.color.setHex(gp.color);
          entry.mat.needsUpdate = true;
        }
        window.TF._groundSurfaceState = roadState;
        window.TF._groundSurfaceCount = worldGroundSurfaces.length;
      }
      lastWetness = wetness;
      lastSnowCover = snowCover;
    }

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
        const groundH = getActorElevationY(bp, p);
        const _tun = (window.TF.config && window.TF.config.TUNING) || {};
        const crouchEye = _tun.crouchEyeHeight != null ? _tun.crouchEyeHeight : 28;
        const standEye = _tun.standEyeHeight != null ? _tun.standEyeHeight : 46;
        const isCrouch = Boolean(p.crouched || p.sneaking);
        const targetEye = groundH + (isCrouch ? crouchEye : standEye) - (p.landingDip || 0);
        if (eyeHeightCurrent < 0) {
          eyeHeightCurrent = targetEye;
        } else {
          eyeHeightCurrent += (targetEye - eyeHeightCurrent) * Math.min(1, dt * 12);
        }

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

        const punchAmt = p.cameraPunch || 0;
        const effPitch = camPitch + punchAmt * 0.075;
        const cosP = Math.cos(effPitch);
        const sinP = Math.sin(effPitch);
        const dirX = Math.cos(p.angle) * cosP;
        const dirY = sinP;
        const dirZ = Math.sin(p.angle) * cosP;
        tmpTarget.set(camera.position.x + dirX * 100, camera.position.y + dirY * 100, camera.position.z + dirZ * 100);
        camera.lookAt(tmpTarget);
        if (punchAmt > 0.001) {
          camera.rotation.z += punchAmt * (p.cameraPunchDir || 1) * 0.055;
        }

        // Subtle ADS FOV zoom
        const targetFov = p.aiming ? 58 : 72;
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov += (targetFov - camera.fov) * 0.22;
          camera.updateProjectionMatrix();
        }
      }

      // Keep skybox centered on camera & update weather/day-night atmosphere
      skyGroup.position.copy(camera.position);
      updateAtmosphereVisuals(state, dt);

      syncDynamicEntities(state, isTitleBackdrop, dt);
      if (window.TF && window.TF._perfEnabled) {
        const _tRender0 = performance.now();
        webgl.render(scene, camera);
        const _tHud0 = performance.now();
        drawHudOverlay(state, w, h, isTitleBackdrop);
        const _tHudEnd = performance.now();
        perfTimers.webglRenderMs = _tHud0 - _tRender0;
        perfTimers.drawHudOverlayMs = _tHudEnd - _tHud0;
      } else {
        webgl.render(scene, camera);
        drawHudOverlay(state, w, h, isTitleBackdrop);
      }
    }

    function resetCamera() {
      eyeHeightCurrent = -1;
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

    function getPerfInfo() {
      const info = webgl.info || {};
      const renderInfo = info.render || {};
      const memInfo = info.memory || {};
      return {
        timings: {
          syncEntitiesCoreMs: perfTimers.syncEntitiesCoreMs,
          fxGroupMs: perfTimers.fxGroupMs,
          updateDynamicLightsMs: perfTimers.updateDynamicLightsMs,
          syncDynamicEntitiesMs: perfTimers.syncDynamicEntitiesMs,
          webglRenderMs: perfTimers.webglRenderMs,
          drawHudOverlayMs: perfTimers.drawHudOverlayMs
        },
        info: {
          calls: renderInfo.calls || 0,
          triangles: renderInfo.triangles || 0,
          geometries: memInfo.geometries || 0,
          textures: memInfo.textures || 0,
          programs: info.programs ? info.programs.length : 0
        },
        roamingCivs: { ...roamingCivCullStats },
        cruisers: { ...cruiserCullStats },
        cruiserDrawCalls: cruiserCullStats.drawCallsPerCruiser || window.TF.LAST_CRUISER_DRAW_CALLS || 4
      };
    }

    async function prepareScene(state, opts = {}) {
      const onProgress = typeof opts.onProgress === "function" ? opts.onProgress : null;
      const yieldPaint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      const isTitleBackdrop = Boolean(opts.isTitleBackdrop);

      if (onProgress) onProgress(52, "Building world geometry & decals...");
      await yieldPaint();
      resize();
      if (state.blueprint !== cachedBlueprint) {
        buildWorldScene(state.blueprint, { skipCompile: true });
      }

      if (onProgress) onProgress(72, "Batching static & dynamic instances...");
      await yieldPaint();
      syncDynamicEntities(state, isTitleBackdrop, 0.016, true);

      if (onProgress) onProgress(86, "Pre-warming shaders & textures...");
      await yieldPaint();
      try {
        // Pre-warm pooled rain & snow FX shaders/textures cleanly (stay attached to fxGroup)
        rainGeo.setDrawRange(0, 2);
        snowGeo.setDrawRange(0, 1);
        rainLines.visible = true;
        snowPoints.visible = true;
        if (webgl.initTexture) {
          webgl.initTexture(decalAtlasTex);
          webgl.initTexture(snowTex);
          if (worldRoadSurfaceMaps) {
            webgl.initTexture(worldRoadSurfaceMaps.dry.map);
            webgl.initTexture(worldRoadSurfaceMaps.dry.roughnessMap);
            webgl.initTexture(worldRoadSurfaceMaps.wet.map);
            webgl.initTexture(worldRoadSurfaceMaps.wet.roughnessMap);
            webgl.initTexture(worldRoadSurfaceMaps.snowy.map);
            webgl.initTexture(worldRoadSurfaceMaps.snowy.roughnessMap);
          }
          for (let i = 0; i < worldGroundSurfaces.length; i++) {
            const m = worldGroundSurfaces[i].maps;
            webgl.initTexture(m.dry);
            webgl.initTexture(m.wet);
            webgl.initTexture(m.snowy);
          }
        }
        webgl.compile(scene, camera);
        rainLines.visible = false;
        snowPoints.visible = false;
      } catch (_) {}

      if (onProgress) onProgress(95, "Rendering first frame...");
      await yieldPaint();
      render(state, isTitleBackdrop);
      if (onProgress) onProgress(100, "Ready");
    }

    // --- Dev/Debug-Only Isolated In-Session Asset Viewer ---
    const AV_ROLES = ["cop", "clerk", "jeweler", "pawnbroker", "teller", "attendant", "barista_clerk", "attendant_clerk", "liquor_clerk", "guard", "civilian", "civ_commuter", "civ_shopper", "civ_jogger", "player"];
    let av = null;

    function roleToRigKind(role) {
      if (role === "cop") return "cop";
      if (role === "player") return "player";
      return "civ";
    }

    function ensureAssetViewer() {
      if (av) return av;
      const avScene = new THREE.Scene();
      avScene.background = new THREE.Color(0x141b26);

      const avCamera = new THREE.PerspectiveCamera(44, (currentWidth || 1280) / Math.max(1, currentHeight || 720), 1, 2000);
      avScene.add(new THREE.AmbientLight(0xcbd5e1, 1.6));
      avScene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.4));

      const keyLight = new THREE.DirectionalLight(0xfff4df, 2.8);
      keyLight.position.set(180, 260, 160);
      avScene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x7dd3fc, 1.5);
      rimLight.position.set(-200, 140, -180);
      avScene.add(rimLight);

      // Clean flat studio test pad + crisp grid
      const padGeo = new THREE.PlaneGeometry(760, 760);
      const padMat = new THREE.MeshLambertMaterial({ color: 0x1e2633 });
      const padMesh = new THREE.Mesh(padGeo, padMat);
      padMesh.rotation.x = -Math.PI / 2;
      padMesh.position.y = -0.05;
      avScene.add(padMesh);

      const avGrid = new THREE.GridHelper(640, 32, 0x475569, 0x2a3444);
      avScene.add(avGrid);

      const avRoot = new THREE.Group();
      avScene.add(avRoot);

      av = {
        scene: avScene,
        camera: avCamera,
        root: avRoot,
        padGeo,
        padMat,
        grid: avGrid,
        modeKey: "",
        entries: [],
        beacons: [],
        cruisers: []
      };
      return av;
    }

    function clearAssetViewerContent() {
      if (!av) return;
      for (const crRig of av.cruisers) {
        if (crRig && typeof crRig.dispose === "function") crRig.dispose();
      }
      while (av.root.children.length > 0) {
        av.root.remove(av.root.children[0]);
      }
      av.entries = [];
      av.beacons = [];
      av.cruisers = [];
      av.modeKey = "";
    }

    function disposeAssetViewer() {
      if (!av) return;
      clearAssetViewerContent();
      av.scene.remove(av.grid);
      if (av.grid.geometry && av.grid.geometry.dispose) av.grid.geometry.dispose();
      if (av.grid.material && av.grid.material.dispose) av.grid.material.dispose();
      av.padGeo.dispose();
      av.padMat.dispose();
      av = null;
    }

    function applyAvPose(fig, rigKind, pose, phase, timeSec) {
      const dummy = {
        x: fig.root.position.x,
        y: fig.root.position.z,
        angle: -fig.root.rotation.y,
        dead: pose === "downed",
        knockoutTimer: pose === "knockout" ? 10 : 0,
        sprinting: pose === "sprint",
        aiming: pose === "aim",
        calling: pose === "calling",
        scaredTimer: pose === "scared" ? 5 : 0,
        state: pose === "sprint" && rigKind === "cop" ? "chase" : "patrol",
        sirenPhase: timeSec * 8,
        walkPhase: phase,
        strideAmp: pose === "walk" ? 0.85 : pose === "sprint" ? 1.15 : 0
      };
      animateHuman(fig, dummy, rigKind, timeSec);
    }

    function renderAssetViewer(avState, dt = 0.016) {
      const ctx = ensureAssetViewer();
      const mode = avState.mode || "human";
      const role = avState.role || "cop";
      const variantIdx = Math.max(0, Math.floor(avState.variantIdx || 0));
      const pose = avState.pose || "idle";
      const phase = avState.phase || 0;
      const preset = avState.cameraPreset || "three_quarter";

      const key = `${mode}|${role}|${variantIdx}`;
      if (ctx.modeKey !== key) {
        clearAssetViewerContent();
        ctx.modeKey = key;

        if (mode === "human") {
          const rigKind = roleToRigKind(role);
          const v = window.TF.config.resolveHumanoidVariant(
            role,
            variantIdx,
            window.TF.config.PLAYER_APPEARANCE_DEFAULTS
          );
          const fig = createLowPolyHuman(v, rigKind);
          fig.root.position.set(0, 0, 0);
          fig.root.rotation.y = 0;
          ctx.root.add(fig.root);
          ctx.entries.push({ fig, rigKind, role });
        } else if (mode === "lineup") {
          const spacing = 30;
          const startZ = -((AV_ROLES.length - 1) * spacing) / 2;
          for (let i = 0; i < AV_ROLES.length; i++) {
            const r = AV_ROLES[i];
            const rigKind = roleToRigKind(r);
            const v = window.TF.config.resolveHumanoidVariant(
              r,
              variantIdx,
              window.TF.config.PLAYER_APPEARANCE_DEFAULTS
            );
            const fig = createLowPolyHuman(v, rigKind);
            fig.root.position.set(0, 0, startZ + i * spacing);
            fig.root.rotation.y = 0;
            ctx.root.add(fig.root);
            ctx.entries.push({ fig, rigKind, role: r });
          }
        } else if (mode === "van" || mode === "van_scale") {
          const vanGroup = new THREE.Group();
          const built = buildCargoVan({ x: -78, y: -33, w: 156, h: 66 }, "getaway_black", vanGroup);
          ctx.root.add(vanGroup);
          if (built && built.beacon) ctx.beacons.push(built.beacon);

          if (mode === "van_scale") {
            const copV = window.TF.config.resolveHumanoidVariant("cop", variantIdx);
            const copFig = createLowPolyHuman(copV, "cop");
            copFig.root.position.set(42, 0, 62);
            copFig.root.rotation.y = 0;
            ctx.root.add(copFig.root);
            ctx.entries.push({ fig: copFig, rigKind: "cop", role: "cop" });

            const pV = window.TF.config.resolveHumanoidVariant(
              "player",
              0,
              window.TF.config.PLAYER_APPEARANCE_DEFAULTS
            );
            const pFig = createLowPolyHuman(pV, "player");
            pFig.root.position.set(-16, 0, 62);
            pFig.root.rotation.y = 0;
            ctx.root.add(pFig.root);
            ctx.entries.push({ fig: pFig, rigKind: "player", role: "player" });
          }
        } else if (mode === "cruiser") {
          const rig = createPoliceCruiserRig();
          rig.root.position.set(0, 0, 0);
          ctx.root.add(rig.root);
          ctx.cruisers.push(rig);
        }
      }

      const timeSec = avState.timeSec || 0;
      for (const entry of ctx.entries) {
        applyAvPose(entry.fig, entry.rigKind, pose, phase, timeSec);
      }
      for (const b of ctx.beacons) {
        b.visible = Math.sin(timeSec * 4.5) > -0.2;
      }
      for (const crRig of ctx.cruisers) {
        updatePoliceCruiserRig(crRig, {
          wheelSpin: avState.paused ? phase : timeSec * 4.0,
          steerAngle: 0,
          braking: Math.sin(timeSec * 1.5) > 0.35,
          lightbarActive: true,
          lightbarPhase: timeSec * 11.0
        }, 0);
      }

      // Deterministic camera presets + interactive orbit override
      let targetX = 0, targetY = 28, targetZ = 0;
      let yaw = avState.yaw != null ? avState.yaw : 0.65;
      let pitch = avState.pitch != null ? avState.pitch : 0.22;
      let dist = avState.dist != null ? avState.dist : 96;

      if (!avState.orbitActive) {
        if (preset === "front") { yaw = 0; pitch = 0.14; dist = 94; targetY = 28; }
        else if (preset === "side") { yaw = Math.PI / 2; pitch = 0.12; dist = 96; targetY = 28; }
        else if (preset === "back") { yaw = Math.PI; pitch = 0.16; dist = 96; targetY = 28; }
        else if (preset === "three_quarter") { yaw = 0.65; pitch = 0.22; dist = 96; targetY = 28; }
        else if (preset === "lineup") { yaw = 0.14; pitch = 0.16; dist = 365; targetY = 27; }
        else if (preset === "van_hero") { yaw = 0.68; pitch = 0.24; dist = 250; targetY = 30; targetZ = 10; }
        else if (preset === "van_rear") { yaw = Math.PI - 0.58; pitch = 0.22; dist = 240; targetY = 30; targetZ = 10; }
      } else if (mode === "van" || mode === "van_scale" || mode === "cruiser") {
        targetY = mode === "cruiser" ? 26 : 30;
        targetZ = mode === "van_scale" ? 10 : 0;
      }

      const cp = Math.cos(pitch);
      ctx.camera.aspect = currentWidth / Math.max(1, currentHeight);
      ctx.camera.updateProjectionMatrix();
      ctx.camera.position.set(
        targetX + Math.cos(yaw) * cp * dist,
        Math.max(4, targetY + Math.sin(pitch) * dist),
        targetZ + Math.sin(yaw) * cp * dist
      );
      ctx.camera.lookAt(targetX, targetY, targetZ);

      const t0 = performance.now();
      webgl.render(ctx.scene, ctx.camera);
      perfTimers.webglRenderMs = performance.now() - t0;

      if (hctx) hctx.clearRect(0, 0, currentWidth, currentHeight);
      void dt;
    }

    window.TF.getLightingAudit = () => ({
      ambient: { color: "#" + ambientLight.color.getHexString(), intensity: Number(ambientLight.intensity.toFixed(3)) },
      hemi: {
        sky: "#" + hemiLight.color.getHexString(),
        ground: "#" + hemiLight.groundColor.getHexString(),
        intensity: Number(hemiLight.intensity.toFixed(3))
      },
      dir: {
        color: "#" + moonLight.color.getHexString(),
        intensity: Number(moonLight.intensity.toFixed(3)),
        pos: moonLight.position.toArray().map((n) => Math.round(n))
      },
      rim: {
        color: "#" + rimLight.color.getHexString(),
        intensity: Number(rimLight.intensity.toFixed(3)),
        pos: rimLight.position.toArray().map((n) => Math.round(n))
      },
      fog: {
        type: scene.fog ? scene.fog.type || "FogExp2" : null,
        color: scene.fog ? "#" + scene.fog.color.getHexString() : null,
        density: scene.fog ? Number(scene.fog.density.toFixed(6)) : 0
      },
      toneMapping: webgl.toneMapping,
      toneMappingExposure: Number(webgl.toneMappingExposure.toFixed(3)),
      cameraNear: camera.near,
      cameraFar: camera.far,
      farNearRatio: Math.round(camera.far / camera.near),
      skylineCount: lastSkylineCount,
      skylineDrawCalls: skylineRingMats.length ? skylineRingMats.length + 1 : 0,
      viewmodelMinZCheck: (() => {
        const vmZ = viewmodel.position.z;
        return {
          pistolGroupZ: vmZ,
          chopSleeveTipDistEstimate: Number(Math.abs(Math.min(0, -14 * 0.45) - 0).toFixed(2)),
          cameraNear: camera.near,
          safeClearance: Math.abs(vmZ) - 7.5 > camera.near
        };
      })(),
      syncedEntityCounts: lastSyncedCounts,
      worldRenderInfo: {
        calls: webgl.info.render.calls,
        triangles: webgl.info.render.triangles,
        geometries: webgl.info.memory.geometries,
        textures: webgl.info.memory.textures
      }
    });

    return { render, prepareScene, resetCamera, screenToWorld, setCameraPitch, setPointerLocked, getPerfInfo, renderAssetViewer, disposeAssetViewer };
  }

  window.TF.createRenderer = createRenderer;
})();
