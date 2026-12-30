(function () {
  const { config, blueprint, sim, audio, rng, createRenderer, createUI } = window.TF;

  const canvas = document.getElementById("gameCanvas");
  let renderer = null;

  let save = config.loadSave();
  let screen = "title"; // "title" | "hideout" | "playing" | "result"
  let blueprintModalOpen = false;
  let computerModalOpen = false;
  let heistSetupModalOpen = false;
  let safeModalOpen = false;
  let closetModalOpen = false;
  let activeSeed = save.lastSeed || "48219";
  let activeCitySize = config.sanitizeCitySize(save.lastCitySize);
  let activeCityShape = config.sanitizeCityShape(save.lastCityShape);
  let activeTimeOfDayChoice = config.sanitizeTimeOfDayChoice(save.lastTimeOfDay);
  let activeWeatherChoice = config.sanitizeWeatherChoice(save.lastWeather);
  let activeCornerStyleMode = null;
  let activeDebug = false;

  function applyCityOptions(opts) {
    if (!opts) return;
    if (opts.size != null) activeCitySize = config.sanitizeCitySize(opts.size);
    if (opts.shape != null || opts.type != null) {
      activeCityShape = config.sanitizeCityShape(opts.shape != null ? opts.shape : opts.type);
    }
    if (opts.tod != null) {
      activeTimeOfDayChoice = config.sanitizeTimeOfDayChoice(opts.tod);
    }
    if (opts.weather != null) {
      activeWeatherChoice = config.sanitizeWeatherChoice(opts.weather);
    }
    if (opts.cornerStyleMode != null) {
      activeCornerStyleMode = config.sanitizeCornerStyleMode(opts.cornerStyleMode);
    }
  }

  function getCityOptions() {
    const out = {
      size: activeCitySize,
      type: activeCityShape,
      shape: activeCityShape
    };
    if (activeCornerStyleMode) out.cornerStyleMode = activeCornerStyleMode;
    const tt = config.sanitizeTrackedTarget(save.trackedTarget, save.keyStash);
    if (tt) out.trackedTarget = tt;
    return out;
  }
  let runState = null;
  let cityPrepared = false;
  let freezeAnim = false;
  let previewAnimMode = null;
  let assetViewerOpen = false;
  let avPanelEl = null;
  let avTelemetryEl = null;
  let avLastFps = 0;
  let avFpsFrames = 0;
  let avFpsAccum = 0;
  let avDragging = false;
  let avDragX = 0;
  let avDragY = 0;
  let avHiddenEls = [];
  const AV_ROLES = ["cop", "clerk", "jeweler", "pawnbroker", "teller", "attendant", "barista_clerk", "attendant_clerk", "liquor_clerk", "guard", "civilian", "civ_commuter", "civ_shopper", "civ_jogger", "player"];
  const AV_POSES = ["idle", "walk", "sprint", "aim", "calling", "scared", "knockout", "downed"];
  const AV_MODES = ["human", "lineup", "van", "van_scale", "cruiser"];
  const AV_PRESETS = ["three_quarter", "front", "side", "back", "lineup", "van_hero", "van_rear"];
  const assetViewerState = {
    mode: "lineup",
    role: "cop",
    variantIdx: 0,
    pose: "idle",
    paused: false,
    phase: 0,
    timeSec: 0,
    cameraPreset: "lineup",
    orbitActive: false,
    yaw: 0.65,
    pitch: 0.22,
    dist: 96
  };
  let avRuntimeTelemetry = {
    pageErrors: [],
    consoleErrors: [],
    webglContextLost: 0
  };
  window.addEventListener("error", (ev) => {
    avRuntimeTelemetry.pageErrors.push(ev && ev.message ? ev.message : String(ev));
  });
  window.addEventListener("unhandledrejection", (ev) => {
    avRuntimeTelemetry.pageErrors.push(ev && ev.reason ? String(ev.reason) : "unhandledrejection");
  });
  if (canvas) {
    canvas.addEventListener("webglcontextlost", () => {
      avRuntimeTelemetry.webglContextLost += 1;
    });
  }

  // Atmosphere override state (URL params ?tod=&weather= or window.TF.setAtmosphere)
  const atmosphereOverrides = {
    tod: null,
    weather: null
  };

  function applyAtmosphereOverrides(state) {
    if (!state || !sim.setAtmosphereOverride) return;
    const opts = {};
    // Explicit URL/debug override takes precedence over heist selector choice
    if (atmosphereOverrides.tod !== null) {
      opts.tod = atmosphereOverrides.tod;
    } else if (activeTimeOfDayChoice && activeTimeOfDayChoice !== "random") {
      opts.tod = activeTimeOfDayChoice;
    }
    if (atmosphereOverrides.weather !== null) {
      opts.weather = atmosphereOverrides.weather;
    } else if (activeWeatherChoice && activeWeatherChoice !== "random") {
      opts.weather = activeWeatherChoice;
    }
    if (Object.keys(opts).length > 0) {
      sim.setAtmosphereOverride(state, opts);
    }
  }

  // Input state
  const keys = new Set();
  let smokePressed = false;
  let jumpPressed = false;
  let crouchTogglePressed = false;
  let firePressed = false;
  let interactPressed = false;
  let knockoutPressed = false;
  let placePressed = false;
  let cancelPlacementPressed = false;
  let rightMouseDown = false;
  let fpsYaw = 0;
  let fpsPitch = 0;
  let isPointerLocked = false;

  // Real-stage loading overlay helpers
  const loadingOverlayEl = document.getElementById("loadingOverlay");
  const loadingBarFillEl = document.getElementById("loadingBarFill");
  const loadingStatusEl = document.getElementById("loadingStatus");
  const loadingPctEl = document.getElementById("loadingPct");
  const loadingErrorEl = document.getElementById("loadingError");
  const loadingErrorMsgEl = document.getElementById("loadingErrorMsg");
  window.TF._loadingStages = [];

  const yieldPaint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

  function setLoading(pct, label) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (loadingBarFillEl) loadingBarFillEl.style.width = `${clamped}%`;
    if (loadingStatusEl) loadingStatusEl.textContent = label;
    if (loadingPctEl) loadingPctEl.textContent = `${clamped}%`;
    if (loadingOverlayEl) loadingOverlayEl.dataset.stage = label;
    window.TF._loadingStages.push({ pct: clamped, label, t: Math.round(performance.now()) });
  }

  function failLoading(err) {
    const msg = err && err.message ? err.message : String(err);
    if (loadingOverlayEl) {
      loadingOverlayEl.dataset.status = "error";
      loadingOverlayEl.classList.remove("loading-done");
      loadingOverlayEl.style.display = "flex";
    }
    if (loadingStatusEl) loadingStatusEl.textContent = "Initialization failed";
    if (loadingErrorMsgEl) loadingErrorMsgEl.textContent = msg;
    if (loadingErrorEl) loadingErrorEl.classList.remove("hidden");
  }

  function dismissLoading(immediate = false) {
    if (!loadingOverlayEl) return;
    loadingOverlayEl.dataset.status = "done";
    loadingOverlayEl.classList.add("loading-done");
    if (immediate) {
      loadingOverlayEl.style.display = "none";
    } else {
      setTimeout(() => {
        if (loadingOverlayEl.dataset.status === "done") {
          loadingOverlayEl.style.display = "none";
        }
      }, 300);
    }
  }

  function exitPointerLockSafe() {
    if (document.pointerLockElement && document.exitPointerLock) {
      try {
        document.exitPointerLock();
      } catch (_) {}
    }
  }

  function syncFpsAnglesFromPlayer() {
    if (runState && runState.players && runState.players[0]) {
      fpsYaw = runState.players[0].angle;
    }
    fpsPitch = 0;
    if (renderer.setCameraPitch) renderer.setCameraPitch(fpsPitch);
  }

  document.addEventListener("pointerlockchange", () => {
    isPointerLocked = document.pointerLockElement === canvas;
    if (renderer && renderer.setPointerLocked) renderer.setPointerLocked(isPointerLocked);
    if (!isPointerLocked) {
      rightMouseDown = false;
    }
  });

  function startHeistRun(seed, opts) {
    audio.unlock();
    blueprintModalOpen = false;
    computerModalOpen = false;
    heistSetupModalOpen = false;
    safeModalOpen = false;
    closetModalOpen = false;
    ui.setBlueprintModal(false);
    ui.setComputerModal(false);
    ui.setHeistSetupModal(false);
    ui.setSafeModal(false);
    ui.setClosetModal(false);
    activeDebug = false;
    applyCityOptions(opts);
    activeSeed = String(seed == null ? "" : seed).trim() || rng.randomSeedString();
    save.lastSeed = activeSeed;
    save.lastCitySize = activeCitySize;
    save.lastCityShape = activeCityShape;
    save.lastTimeOfDay = activeTimeOfDayChoice;
    save.lastWeather = activeWeatherChoice;
    config.persistSave(save);
    runState = sim.createRunState(blueprint.buildCityBlueprint(activeSeed, getCityOptions()), save);
    applyAtmosphereOverrides(runState);
    renderer.resetCamera();
    syncFpsAnglesFromPlayer();
    smokePressed = false;
    jumpPressed = false;
    crouchTogglePressed = false;
    firePressed = false;
    interactPressed = false;
    knockoutPressed = false;
    placePressed = false;
    cancelPlacementPressed = false;
    rightMouseDown = false;
    screen = "playing";
    ui.showScreen("playing");
    ui.updateHUD(runState, save, activeSeed);
  }

  function enterHideout() {
    audio.unlock();
    blueprintModalOpen = false;
    computerModalOpen = false;
    heistSetupModalOpen = false;
    safeModalOpen = false;
    closetModalOpen = false;
    ui.setBlueprintModal(false);
    ui.setComputerModal(false);
    ui.setHeistSetupModal(false);
    ui.setSafeModal(false);
    ui.setClosetModal(false);
    activeDebug = false;
    keys.clear();
    smokePressed = false;
    jumpPressed = false;
    crouchTogglePressed = false;
    firePressed = false;
    interactPressed = false;
    knockoutPressed = false;
    placePressed = false;
    cancelPlacementPressed = false;
    rightMouseDown = false;
    runState = sim.createRunState(blueprint.buildHideoutBlueprint(activeSeed, save.hideoutUpgrades), save);
    applyAtmosphereOverrides(runState);
    renderer.resetCamera();
    syncFpsAnglesFromPlayer();
    screen = "hideout";
    ui.refreshHideout(save);
    ui.showScreen("hideout");
    ui.setComputerModal(false);
    ui.updateHUD(runState, save, activeSeed);
  }

  function rebuildHideoutInPlace(options) {
    if (screen !== "hideout" || !runState || !runState.blueprint || !runState.blueprint.isHideout) return;
    const prevP = runState.players[0];
    const prevTime = runState.time;
    const prevItems = Array.isArray(runState.hideoutItems)
      ? runState.hideoutItems.map((it) => ({ ...it }))
      : [];

    const buildUpgrades = options && options.hideShed
      ? (() => {
          const clone = config.cloneHideoutUpgrades(save.hideoutUpgrades);
          clone.shed.placed = false;
          return clone;
        })()
      : save.hideoutUpgrades;

    let nextBp = blueprint.buildHideoutBlueprint(activeSeed, buildUpgrades);
    const nextState = sim.createRunState(nextBp, save);
    applyAtmosphereOverrides(nextState);
    nextState.time = prevTime;
    nextState.hideoutItems = prevItems;

    const p = nextState.players[0];
    p.x = prevP.x;
    p.y = prevP.y;
    p.angle = prevP.angle;

    if (options && options.shelterUpgraded) {
      const rvLot = (nextBp.lots || []).find((l) => l.type === "hideout_rv");
      const insideRv = nextBp.shelterInteriorRect
        && p.x >= nextBp.shelterInteriorRect.x + p.radius
        && p.x <= nextBp.shelterInteriorRect.x + nextBp.shelterInteriorRect.w - p.radius
        && p.y >= nextBp.shelterInteriorRect.y + p.radius
        && p.y <= nextBp.shelterInteriorRect.y + nextBp.shelterInteriorRect.h - p.radius;
      const hitsRvWall = (nextBp.walls || []).some((w) => {
        const cx = Math.max(w.x, Math.min(p.x, w.x + w.w));
        const cy = Math.max(w.y, Math.min(p.y, w.y + w.h));
        const dx = p.x - cx;
        const dy = p.y - cy;
        return dx * dx + dy * dy < (p.radius + 1) * (p.radius + 1);
      });
      if (!insideRv || hitsRvWall) {
        p.x = 528;
        p.y = 636;
      }

      // If a placed shed now overlaps the new RV, return it to storage to reposition
      const hu = config.sanitizeHideoutUpgrades(save.hideoutUpgrades);
      if (hu.shed.placed && rvLot && rvLot.buildingRect) {
        const sz = (config.HIDEOUT_SHED_DEF && config.HIDEOUT_SHED_DEF.size) || 200;
        const sr = { x: hu.shed.x - sz / 2, y: hu.shed.y - sz / 2, w: sz, h: sz };
        const rr = rvLot.buildingRect;
        const pad = 10;
        const overlaps =
          sr.x < rr.x + rr.w + pad &&
          sr.x + sr.w > rr.x - pad &&
          sr.y < rr.y + rr.h + pad &&
          sr.y + sr.h > rr.y - pad;
        if (overlaps) {
          save.hideoutUpgrades.shed.placed = false;
          save.hideoutUpgrades.shed.x = 0;
          save.hideoutUpgrades.shed.y = 0;
          config.persistSave(save);
          nextBp = blueprint.buildHideoutBlueprint(activeSeed, save.hideoutUpgrades);
          nextState.blueprint = nextBp;
        }
      }

      // Return any placed yard item that now overlaps the larger RV or its doorway apron
      const apron = { x: 492, y: 534, w: 72, h: 56 };
      let relocatedAny = false;
      const circleHitsRect = (cx, cy, cr, rect) => {
        const nx = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
        const ny = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
        const dx = cx - nx;
        const dy = cy - ny;
        return dx * dx + dy * dy < cr * cr;
      };
      for (const it of nextState.hideoutItems) {
        if (!it.placed) continue;
        const def = config.HIDEOUT_ITEMS[it.id];
        const r = (def && def.radius) || 16;
        const overlapsRv = rvLot && rvLot.buildingRect && circleHitsRect(it.x, it.y, r + 8, rvLot.buildingRect);
        const overlapsApron = circleHitsRect(it.x, it.y, r, apron);
        if (overlapsRv || overlapsApron) {
          it.placed = false;
          it.x = 0;
          it.y = 0;
          relocatedAny = true;
        }
      }
      if (relocatedAny) {
        save.hideoutItems = config.sanitizeHideoutItems(nextState.hideoutItems);
        config.persistSave(save);
      }
    }

    runState = nextState;
  }

  function openComputerModal() {
    computerModalOpen = true;
    exitPointerLockSafe();
    keys.clear();
    interactPressed = false;
    rightMouseDown = false;
    audio.computer();
    ui.setComputerModal(true, save);
  }

  function closeComputerModal() {
    computerModalOpen = false;
    keys.clear();
    interactPressed = false;
    rightMouseDown = false;
    ui.setComputerModal(false);
  }

  function openHeistSetupModal() {
    heistSetupModalOpen = true;
    exitPointerLockSafe();
    keys.clear();
    interactPressed = false;
    rightMouseDown = false;
    audio.unlock();
    ui.setHeistSetupModal(true, save);
  }

  function closeHeistSetupModal() {
    heistSetupModalOpen = false;
    keys.clear();
    interactPressed = false;
    rightMouseDown = false;
    ui.setHeistSetupModal(false);
    if (screen === "hideout" && runState && runState.blueprint && runState.blueprint.leaveZone && runState.players && runState.players[0]) {
      const p = runState.players[0];
      const lz = runState.blueprint.leaveZone;
      if (p.x >= lz.x && p.x <= lz.x + lz.w && p.y >= lz.y && p.y <= lz.y + lz.h) {
        p.y = lz.y + lz.h + 24;
      }
      p.activeAction = null;
    }
  }

  function openSafeModal() {
    safeModalOpen = true;
    exitPointerLockSafe();
    keys.clear();
    interactPressed = false;
    rightMouseDown = false;
    audio.unlock();
    ui.setSafeModal(true, save);
  }

  function closeSafeModal() {
    safeModalOpen = false;
    keys.clear();
    interactPressed = false;
    rightMouseDown = false;
    ui.setSafeModal(false);
  }

  function openClosetModal() {
    closetModalOpen = true;
    exitPointerLockSafe();
    keys.clear();
    interactPressed = false;
    rightMouseDown = false;
    audio.unlock();
    ui.setClosetModal(true, save);
  }

  function closeClosetModal() {
    closetModalOpen = false;
    keys.clear();
    interactPressed = false;
    rightMouseDown = false;
    ui.setClosetModal(false);
  }

  const ui = createUI({
    onPreviewSeed(seed, opts) {
      activeDebug = false;
      applyCityOptions(opts);
      activeSeed = seed;
      save.lastSeed = seed;
      save.lastCitySize = activeCitySize;
      save.lastCityShape = activeCityShape;
      save.lastTimeOfDay = activeTimeOfDayChoice;
      save.lastWeather = activeWeatherChoice;
      config.persistSave(save);
      runState = sim.createRunState(blueprint.buildCityBlueprint(seed, getCityOptions()), save);
      applyAtmosphereOverrides(runState);
      renderer.resetCamera();
    },
    onSelectSeed(seed, opts) {
      activeDebug = false;
      applyCityOptions(opts);
      activeSeed = String(seed == null ? "" : seed).trim() || "48219";
      save.lastSeed = activeSeed;
      save.lastCitySize = activeCitySize;
      save.lastCityShape = activeCityShape;
      save.lastTimeOfDay = activeTimeOfDayChoice;
      save.lastWeather = activeWeatherChoice;
      config.persistSave(save);
      if (screen === "hideout") {
        ui.updateHUD(runState, save, activeSeed);
      }
    },
    onStartRun(seed, opts) {
      startHeistRun(seed, opts);
    },
    onLaunchFromHideout(seed, opts) {
      startHeistRun(seed, opts);
    },
    onCancelHeistSetup() {
      closeHeistSetupModal();
    },
    onStartDebugCity(seed) {
      audio.unlock();
      blueprintModalOpen = false;
      computerModalOpen = false;
      heistSetupModalOpen = false;
      safeModalOpen = false;
      closetModalOpen = false;
      ui.setBlueprintModal(false);
      ui.setComputerModal(false);
      ui.setHeistSetupModal(false);
      ui.setSafeModal(false);
      ui.setClosetModal(false);
      activeDebug = true;
      activeSeed = seed;
      runState = sim.createRunState(blueprint.buildDebugCityBlueprint(seed), save);
      applyAtmosphereOverrides(runState);
      renderer.resetCamera();
      syncFpsAnglesFromPlayer();
      smokePressed = false;
      jumpPressed = false;
      crouchTogglePressed = false;
      firePressed = false;
      interactPressed = false;
      knockoutPressed = false;
      placePressed = false;
      cancelPlacementPressed = false;
      rightMouseDown = false;
      screen = "playing";
      ui.showScreen("playing");
      ui.updateHUD(runState, save, activeSeed);
    },
    onOpenHideout() {
      enterHideout();
    },
    onCloseComputer() {
      closeComputerModal();
    },
    onCloseSafe() {
      closeSafeModal();
    },
    onCloseCloset() {
      closeClosetModal();
    },
    onChangeAppearance(part, color) {
      if (!["head", "body", "shoes", "backpack"].includes(part)) return;
      save.appearance = config.sanitizeAppearance({ ...save.appearance, [part]: color });
      config.persistSave(save);
      if (runState && runState.players && runState.players[0]) {
        runState.players[0].appearance = config.cloneAppearance(save.appearance);
      }
      ui.refreshCloset(save);
    },
    onResetAppearance() {
      save.appearance = config.cloneAppearance(config.PLAYER_APPEARANCE_DEFAULTS);
      config.persistSave(save);
      if (runState && runState.players && runState.players[0]) {
        runState.players[0].appearance = config.cloneAppearance(save.appearance);
      }
      ui.refreshCloset(save);
    },
    onAbort() {
      if (screen === "hideout") {
        blueprintModalOpen = false;
        computerModalOpen = false;
        heistSetupModalOpen = false;
        safeModalOpen = false;
        closetModalOpen = false;
        ui.setBlueprintModal(false);
        ui.setComputerModal(false);
        ui.setHeistSetupModal(false);
        ui.setSafeModal(false);
        ui.setClosetModal(false);
        keys.clear();
        exitPointerLockSafe();
        runState = sim.createRunState(blueprint.buildCityBlueprint(activeSeed, getCityOptions()), save);
        applyAtmosphereOverrides(runState);
        renderer.resetCamera();
        syncFpsAnglesFromPlayer();
        screen = "title";
        ui.refreshTitle(save);
        ui.showScreen("title");
      } else {
        enterHideout();
      }
    },
    onBuyUpgrade(id) {
      const def = config.UPGRADES.find((u) => u.id === id);
      if (!def) return;
      if (id === "safe" && (((save.hideoutUpgrades && save.hideoutUpgrades.shelterLevel) || 0) < 1)) return;
      const lvl = save.upgrades[id] || 0;
      if (lvl >= def.maxLevel) return;
      const cost = config.upgradeCost(def, lvl);
      if (save.bank < cost) return;
      save.bank -= cost;
      save.upgrades[id] = lvl + 1;
      if (id === "safe") {
        save.safe = config.sanitizeSafe(save.safe, config.maxSafeSlots(save.upgrades));
      } else if (id === "gearSlots") {
        save.gearLoadout = config.sanitizeGearLoadout(save.gearLoadout, config.maxGearSlots(save.upgrades));
      }
      config.persistSave(save);
      audio.upgrade();
      if (screen === "hideout" && runState.blueprint.isHideout) {
        const p = runState.players[0];
        p.stats = sim.computePlayerStats(save.upgrades);
        p.smokes = p.stats.smokeCharges;
        p.runGear = config.cloneGearLoadout(save.gearLoadout);
        ui.updateHUD(runState, save, activeSeed);
      }
      ui.refreshHideout(save);
      ui.refreshTitle(save);
    },
    onBuyEquipGear(itemId) {
      const def = config.GEAR_ITEMS && config.GEAR_ITEMS[itemId];
      if (!def) return;
      const maxSlots = config.maxGearSlots(save.upgrades);
      save.gearLoadout = config.sanitizeGearLoadout(save.gearLoadout, maxSlots);
      if (!config.canEquipGearItem(save.gearLoadout, maxSlots, itemId)) return;
      if (save.bank < def.cost) return;
      save.bank -= def.cost;
      save.gearLoadout.push(itemId);
      if (!Array.isArray(save.gearUnlocked)) save.gearUnlocked = [];
      if (!save.gearUnlocked.includes(itemId)) save.gearUnlocked.push(itemId);
      config.persistSave(save);
      audio.upgrade();
      if (screen === "hideout" && runState.blueprint.isHideout) {
        const p = runState.players[0];
        p.stats = sim.computePlayerStats(save.upgrades);
        p.runGear = config.cloneGearLoadout(save.gearLoadout);
        ui.updateHUD(runState, save, activeSeed);
      }
      ui.refreshHideout(save);
      ui.refreshTitle(save);
    },
    onDiscardGearSlot(slotIndex) {
      if (!Array.isArray(save.gearLoadout) || slotIndex < 0 || slotIndex >= save.gearLoadout.length) return;
      save.gearLoadout.splice(slotIndex, 1);
      config.persistSave(save);
      if (screen === "hideout" && runState.blueprint.isHideout) {
        runState.players[0].runGear = config.cloneGearLoadout(save.gearLoadout);
        ui.updateHUD(runState, save, activeSeed);
      }
      ui.refreshHideout(save);
    },
    onBuyToolBeltItem(itemId) {
      const def = config.TOOLBELT_ITEMS[itemId];
      if (!def) return;
      const maxSlots = config.maxToolBeltSlots(save.upgrades);
      if (save.bank < def.cost) return;
      if (!config.canAddToolBeltItem(save.toolBelt, maxSlots, itemId)) return;
      save.bank -= def.cost;
      config.addToolBeltItem(save.toolBelt, maxSlots, itemId);
      config.persistSave(save);
      audio.upgrade();
      if (screen === "hideout" && runState.blueprint.isHideout) {
        const p = runState.players[0];
        p.stats = sim.computePlayerStats(save.upgrades);
        p.toolBelt = config.cloneToolBelt(save.toolBelt);
        ui.updateHUD(runState, save, activeSeed);
      }
      ui.refreshHideout(save);
      ui.refreshTitle(save);
    },
    onDiscardToolBeltSlot(slotIndex) {
      if (!Array.isArray(save.toolBelt) || slotIndex < 0 || slotIndex >= save.toolBelt.length) return;
      save.toolBelt.splice(slotIndex, 1);
      config.persistSave(save);
      if (screen === "hideout" && runState.blueprint.isHideout) {
        runState.players[0].toolBelt = config.cloneToolBelt(save.toolBelt);
        ui.updateHUD(runState, save, activeSeed);
      }
      ui.refreshHideout(save);
    },
    onToggleKeyLoadout(archetypeKey) {
      if (!config.isValidKeyArchetype(archetypeKey)) return;
      save.keyStash = config.sanitizeKeyStash(save.keyStash);
      const avail = save.keyStash[archetypeKey] || 0;
      if (avail <= 0) return;
      save.keyLoadout = config.sanitizeKeyLoadout(save.keyLoadout, save.keyStash);
      const idx = save.keyLoadout.indexOf(archetypeKey);
      if (idx >= 0) {
        save.keyLoadout.splice(idx, 1);
        if (save.trackedTarget === archetypeKey && !save.keyLoadout.includes(archetypeKey)) {
          save.trackedTarget = null;
        }
      } else if (save.keyLoadout.length < (config.MAX_KEY_LOADOUT || 3)) {
        save.keyLoadout.push(archetypeKey);
      } else {
        // Replace last non-tracked slot if loadout is full
        let repIdx = -1;
        for (let i = save.keyLoadout.length - 1; i >= 0; i--) {
          if (save.keyLoadout[i] !== save.trackedTarget) { repIdx = i; break; }
        }
        if (repIdx >= 0) save.keyLoadout[repIdx] = archetypeKey;
      }
      config.persistSave(save);
      audio.unlock();
      ui.refreshHideout(save);
    },
    onToggleTrackedTarget(archetypeKey) {
      if (!config.isValidKeyArchetype(archetypeKey)) return;
      save.keyStash = config.sanitizeKeyStash(save.keyStash);
      if ((save.keyStash[archetypeKey] || 0) <= 0) return;
      save.keyLoadout = config.sanitizeKeyLoadout(save.keyLoadout, save.keyStash);
      if (save.trackedTarget === archetypeKey) {
        save.trackedTarget = null;
      } else {
        save.trackedTarget = archetypeKey;
        if (!save.keyLoadout.includes(archetypeKey)) {
          if (save.keyLoadout.length < (config.MAX_KEY_LOADOUT || 3)) {
            save.keyLoadout.push(archetypeKey);
          } else {
            save.keyLoadout[save.keyLoadout.length - 1] = archetypeKey;
          }
        }
      }
      config.persistSave(save);
      audio.unlock();
      ui.refreshHideout(save);
    },
    onBuyHideoutItem(itemId) {
      const def = config.HIDEOUT_ITEMS[itemId];
      if (!def) return;
      save.hideoutItems = config.sanitizeHideoutItems(save.hideoutItems);
      if (save.bank < def.cost) return;
      const uid = config.createHideoutItemUid(save.hideoutItems);
      save.bank -= def.cost;
      save.hideoutItems.push({ uid, id: itemId, placed: false, x: 0, y: 0 });
      config.persistSave(save);
      audio.upgrade();
      if (screen === "hideout" && runState.blueprint.isHideout) {
        if (!Array.isArray(runState.hideoutItems)) runState.hideoutItems = [];
        runState.hideoutItems.push({
          uid,
          id: itemId,
          placed: false,
          x: 0,
          y: 0,
          hitFlash: 0,
          wobble: 0,
          hitCount: 0
        });
        closeComputerModal();
        sim.startHideoutPlacement(runState, uid, null);
        ui.updateHUD(runState, save, activeSeed);
      }
      ui.refreshHideout(save);
      ui.refreshTitle(save);
    },
    onPlaceHideoutItem(itemId) {
      save.hideoutItems = config.sanitizeHideoutItems(save.hideoutItems);
      const stored = save.hideoutItems.find((it) => it.id === itemId && !it.placed);
      if (!stored) return;
      if (screen === "hideout" && runState.blueprint.isHideout) {
        if (!Array.isArray(runState.hideoutItems)) runState.hideoutItems = [];
        let simItem = runState.hideoutItems.find((it) => it.uid === stored.uid);
        if (!simItem) {
          simItem = {
            uid: stored.uid,
            id: itemId,
            placed: false,
            x: 0,
            y: 0,
            hitFlash: 0,
            wobble: 0,
            hitCount: 0
          };
          runState.hideoutItems.push(simItem);
        }
        closeComputerModal();
        sim.startHideoutPlacement(runState, simItem.uid, null);
        ui.updateHUD(runState, save, activeSeed);
      }
    },
    onUpgradeShelter() {
      save.hideoutUpgrades = config.sanitizeHideoutUpgrades(save.hideoutUpgrades);
      const curLvl = save.hideoutUpgrades.shelterLevel;
      const nextDef = config.HIDEOUT_SHELTER_LEVELS[curLvl + 1];
      if (!nextDef || save.bank < nextDef.cost) return;
      save.bank -= nextDef.cost;
      save.hideoutUpgrades.shelterLevel = nextDef.level;
      config.persistSave(save);
      audio.upgrade();
      rebuildHideoutInPlace({ shelterUpgraded: true });
      if (screen === "hideout") ui.updateHUD(runState, save, activeSeed);
      ui.refreshHideout(save);
      ui.refreshTitle(save);
    },
    onUpgradeGrass() {
      save.hideoutUpgrades = config.sanitizeHideoutUpgrades(save.hideoutUpgrades);
      const curLvl = save.hideoutUpgrades.grassLevel;
      const nextDef = config.HIDEOUT_GRASS_LEVELS[curLvl + 1];
      if (!nextDef || save.bank < nextDef.cost) return;
      save.bank -= nextDef.cost;
      save.hideoutUpgrades.grassLevel = nextDef.level;
      config.persistSave(save);
      audio.upgrade();
      rebuildHideoutInPlace();
      if (screen === "hideout") ui.updateHUD(runState, save, activeSeed);
      ui.refreshHideout(save);
      ui.refreshTitle(save);
    },
    onBuyPathStyle(styleId) {
      const def = config.HIDEOUT_PATH_STYLES[styleId];
      if (!def) return;
      save.hideoutUpgrades = config.sanitizeHideoutUpgrades(save.hideoutUpgrades);
      if (save.hideoutUpgrades.pathUnlocked.includes(styleId)) return;
      if (save.bank < def.cost) return;
      save.bank -= def.cost;
      save.hideoutUpgrades.pathUnlocked.push(styleId);
      save.hideoutUpgrades.pathStyle = styleId;
      config.persistSave(save);
      audio.upgrade();
      rebuildHideoutInPlace();
      if (screen === "hideout") ui.updateHUD(runState, save, activeSeed);
      ui.refreshHideout(save);
      ui.refreshTitle(save);
    },
    onSelectPathStyle(styleId) {
      save.hideoutUpgrades = config.sanitizeHideoutUpgrades(save.hideoutUpgrades);
      if (!save.hideoutUpgrades.pathUnlocked.includes(styleId)) return;
      if (save.hideoutUpgrades.pathStyle === styleId) return;
      save.hideoutUpgrades.pathStyle = styleId;
      config.persistSave(save);
      audio.placeItem();
      rebuildHideoutInPlace();
      if (screen === "hideout") ui.updateHUD(runState, save, activeSeed);
      ui.refreshHideout(save);
    },
    onBuyPathLights() {
      save.hideoutUpgrades = config.sanitizeHideoutUpgrades(save.hideoutUpgrades);
      if (save.hideoutUpgrades.pathLights) return;
      if (save.bank < config.HIDEOUT_PATH_LIGHTS_DEF.cost) return;
      save.bank -= config.HIDEOUT_PATH_LIGHTS_DEF.cost;
      save.hideoutUpgrades.pathLights = true;
      config.persistSave(save);
      audio.upgrade();
      rebuildHideoutInPlace();
      if (screen === "hideout") ui.updateHUD(runState, save, activeSeed);
      ui.refreshHideout(save);
      ui.refreshTitle(save);
    },
    onBuyShed() {
      save.hideoutUpgrades = config.sanitizeHideoutUpgrades(save.hideoutUpgrades);
      const shed = save.hideoutUpgrades.shed;
      if (shed.owned) return;
      if (save.bank < config.HIDEOUT_SHED_DEF.cost) return;
      save.bank -= config.HIDEOUT_SHED_DEF.cost;
      shed.owned = true;
      shed.placed = false;
      config.persistSave(save);
      audio.upgrade();
      if (screen === "hideout" && runState.blueprint.isHideout) {
        closeComputerModal();
        sim.startShedPlacement(runState, null);
        ui.updateHUD(runState, save, activeSeed);
      }
      ui.refreshHideout(save);
      ui.refreshTitle(save);
    },
    onRepositionShed() {
      save.hideoutUpgrades = config.sanitizeHideoutUpgrades(save.hideoutUpgrades);
      const shed = save.hideoutUpgrades.shed;
      if (!shed.owned) return;
      const origPos = shed.placed ? { x: shed.x, y: shed.y } : null;
      if (screen === "hideout" && runState.blueprint.isHideout) {
        closeComputerModal();
        if (origPos) {
          rebuildHideoutInPlace({ hideShed: true });
        }
        sim.startShedPlacement(runState, origPos);
        ui.updateHUD(runState, save, activeSeed);
      }
    },
    onBuyShedUpgrade(upgradeId) {
      const def = (config.SHED_UPGRADES || []).find((u) => u.id === upgradeId);
      if (!def) return;
      save.hideoutUpgrades = config.sanitizeHideoutUpgrades(save.hideoutUpgrades);
      const shed = save.hideoutUpgrades.shed;
      if (!shed.owned || shed.upgrades[upgradeId]) return;
      if (save.bank < def.cost) return;
      save.bank -= def.cost;
      shed.upgrades[upgradeId] = true;
      config.persistSave(save);
      audio.upgrade();
      rebuildHideoutInPlace();
      if (screen === "hideout") ui.updateHUD(runState, save, activeSeed);
      ui.refreshHideout(save);
      ui.refreshTitle(save);
    },
    onTransferStorage(from, to) {
      if (!config.transferStorageItem(save, from, to)) return;
      config.persistSave(save);
      audio.loot();
      if (screen === "hideout" && runState.blueprint.isHideout) {
        const p = runState.players[0];
        p.toolBelt = config.cloneToolBelt(save.toolBelt);
        p.bag = config.cloneBag(save.bag);
        ui.updateHUD(runState, save, activeSeed);
      }
      ui.refreshSafe(save);
      ui.refreshHideout(save);
    },
    onRetrySeed() {
      audio.unlock();
      runState = sim.createRunState(
        activeDebug
          ? blueprint.buildDebugCityBlueprint(activeSeed)
          : blueprint.buildCityBlueprint(activeSeed, getCityOptions()),
        save
      );
      applyAtmosphereOverrides(runState);
      renderer.resetCamera();
      syncFpsAnglesFromPlayer();
      screen = "playing";
      ui.showScreen("playing");
      ui.updateHUD(runState, save, activeSeed);
    },
    onNewSeedRun() {
      startHeistRun(rng.randomSeedString());
    },
    onResetSave() {
      activeDebug = false;
      save = config.defaultSave();
      activeSeed = save.lastSeed;
      activeCitySize = config.sanitizeCitySize(save.lastCitySize);
      activeCityShape = config.sanitizeCityShape(save.lastCityShape);
      activeTimeOfDayChoice = config.sanitizeTimeOfDayChoice(save.lastTimeOfDay);
      activeWeatherChoice = config.sanitizeWeatherChoice(save.lastWeather);
      activeCornerStyleMode = null;
      config.persistSave(save);
      if (screen === "hideout") {
        runState = sim.createRunState(blueprint.buildHideoutBlueprint(activeSeed, save.hideoutUpgrades), save);
        applyAtmosphereOverrides(runState);
        ui.updateHUD(runState, save, activeSeed);
      } else {
        runState = sim.createRunState(blueprint.buildCityBlueprint(activeSeed, getCityOptions()), save);
        applyAtmosphereOverrides(runState);
      }
      renderer.resetCamera();
      syncFpsAnglesFromPlayer();
      ui.refreshHideout(save);
      ui.refreshTitle(save);
    },
    onToggleBlueprint(show) {
      blueprintModalOpen = show;
      if (show) exitPointerLockSafe();
      ui.setBlueprintModal(show, runState.blueprint);
    }
  });

  function isTypingTarget(el) {
    return el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
  }

  function ensureAssetViewerPanel() {
    if (avPanelEl) return avPanelEl;
    const panel = document.createElement("div");
    panel.id = "assetViewerPanel";
    panel.style.cssText =
      "position:fixed;top:12px;left:12px;z-index:99990;width:248px;background:rgba(15,23,42,0.92);border:1px solid rgba(148,163,184,0.35);border-radius:10px;padding:10px 12px;color:#e2e8f0;font:12px/1.35 Segoe UI,system-ui,sans-serif;box-shadow:0 10px 28px rgba(0,0,0,0.45);user-select:none;backdrop-filter:blur(6px);";
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <strong style="font-size:12px;letter-spacing:0.06em;color:#f5b942;">ASSET VIEWER (DEV)</strong>
        <button id="avCloseBtn" style="background:#334155;color:#f8fafc;border:1px solid #475569;border-radius:5px;padding:2px 7px;cursor:pointer;font-size:11px;">Close (F6)</button>
      </div>
      <div style="display:grid;grid-template-columns:64px 1fr;gap:5px 6px;align-items:center;">
        <label style="color:#94a3b8;">Mode</label>
        <select id="avMode" style="background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:4px;padding:2px 4px;">
          ${AV_MODES.map((m) => `<option value="${m}">${m}</option>`).join("")}
        </select>
        <label style="color:#94a3b8;">Role</label>
        <select id="avRole" style="background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:4px;padding:2px 4px;">
          ${AV_ROLES.map((r) => `<option value="${r}">${r}</option>`).join("")}
        </select>
        <label style="color:#94a3b8;">Variant</label>
        <input id="avVariant" type="number" min="0" max="9" value="0" style="background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:4px;padding:2px 6px;width:64px;" />
        <label style="color:#94a3b8;">Pose</label>
        <select id="avPose" style="background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:4px;padding:2px 4px;">
          ${AV_POSES.map((p) => `<option value="${p}">${p}</option>`).join("")}
        </select>
        <label style="color:#94a3b8;">Camera</label>
        <select id="avPreset" style="background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:4px;padding:2px 4px;">
          ${AV_PRESETS.map((c) => `<option value="${c}">${c}</option>`).join("")}
        </select>
        <label style="color:#94a3b8;">Phase</label>
        <div style="display:flex;align-items:center;gap:6px;">
          <input id="avPhase" type="range" min="0" max="6.28" step="0.05" value="0" style="flex:1;" />
          <button id="avPauseBtn" style="background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:4px;padding:2px 6px;cursor:pointer;font-size:11px;">Pause</button>
        </div>
      </div>
      <div id="avTelemetry" style="margin-top:8px;padding-top:6px;border-top:1px solid rgba(148,163,184,0.2);font:11px/1.35 Consolas,monospace;color:#94a3b8;">FPS: --</div>
      <div style="margin-top:4px;display:flex;justify-content:space-between;color:#64748b;font-size:10px;">
        <span>Drag orbit · Scroll zoom</span>
        <span id="avPhaseVal">0.00</span>
      </div>
    `;
    document.body.appendChild(panel);
    avPanelEl = panel;
    avTelemetryEl = panel.querySelector("#avTelemetry");

    panel.querySelector("#avCloseBtn").addEventListener("click", () => closeAssetViewer());
    panel.querySelector("#avMode").addEventListener("change", (e) => {
      const m = e.target.value;
      assetViewerState.mode = m;
      assetViewerState.orbitActive = false;
      if (m === "lineup") assetViewerState.cameraPreset = "lineup";
      else if (m === "van" || m === "van_scale" || m === "cruiser") assetViewerState.cameraPreset = "van_hero";
      else assetViewerState.cameraPreset = "three_quarter";
      syncAssetViewerPanel();
    });
    panel.querySelector("#avRole").addEventListener("change", (e) => {
      assetViewerState.role = e.target.value;
    });
    panel.querySelector("#avVariant").addEventListener("change", (e) => {
      assetViewerState.variantIdx = Math.max(0, parseInt(e.target.value || "0", 10) || 0);
    });
    panel.querySelector("#avPose").addEventListener("change", (e) => {
      assetViewerState.pose = e.target.value;
    });
    panel.querySelector("#avPreset").addEventListener("change", (e) => {
      assetViewerState.cameraPreset = e.target.value;
      assetViewerState.orbitActive = false;
    });
    panel.querySelector("#avPhase").addEventListener("input", (e) => {
      assetViewerState.phase = parseFloat(e.target.value) || 0;
      assetViewerState.paused = true;
      syncAssetViewerPanel();
    });
    panel.querySelector("#avPauseBtn").addEventListener("click", () => {
      assetViewerState.paused = !assetViewerState.paused;
      syncAssetViewerPanel();
    });
    return panel;
  }

  function syncAssetViewerPanel() {
    if (!avPanelEl) return;
    avPanelEl.querySelector("#avMode").value = assetViewerState.mode;
    avPanelEl.querySelector("#avRole").value = assetViewerState.role;
    avPanelEl.querySelector("#avVariant").value = String(assetViewerState.variantIdx);
    avPanelEl.querySelector("#avPose").value = assetViewerState.pose;
    avPanelEl.querySelector("#avPreset").value = assetViewerState.cameraPreset;
    avPanelEl.querySelector("#avPhase").value = String((assetViewerState.phase % (Math.PI * 2)).toFixed(2));
    const pv = avPanelEl.querySelector("#avPhaseVal");
    if (pv) pv.textContent = (assetViewerState.phase % (Math.PI * 2)).toFixed(2);
    avPanelEl.querySelector("#avPauseBtn").textContent = assetViewerState.paused ? "Play" : "Pause";
  }

  function openAssetViewer(overrides) {
    if (!renderer) return { ok: false, reason: "no_renderer" };
    if (overrides && typeof overrides === "object") {
      Object.assign(assetViewerState, overrides);
    }
    if (!assetViewerOpen) {
      exitPointerLockSafe();
      assetViewerOpen = true;
      avHiddenEls = [];
      for (const id of ["titleOverlay", "hud", "hideoutOverlay", "heistSetupOverlay", "safeOverlay", "closetOverlay", "resultOverlay", "blueprintOverlay"]) {
        const el = document.getElementById(id);
        if (el && !el.classList.contains("hidden")) {
          el.classList.add("hidden");
          avHiddenEls.push(el);
        }
      }
      const p = ensureAssetViewerPanel();
      p.style.display = "block";
    }
    syncAssetViewerPanel();
    return { ok: true, state: { ...assetViewerState } };
  }

  async function ensureCityPrepared() {
    if (cityPrepared && runState) return;
    runState = sim.createRunState(blueprint.buildCityBlueprint(activeSeed, getCityOptions()), save);
    applyAtmosphereOverrides(runState);
    fpsYaw = runState.players[0].angle;
    await renderer.prepareScene(runState, { isTitleBackdrop: true });
    cityPrepared = true;
  }

  function closeAssetViewer() {
    if (!assetViewerOpen) return { ok: true };
    assetViewerOpen = false;
    avDragging = false;
    if (avPanelEl) avPanelEl.style.display = "none";
    for (const el of avHiddenEls) {
      el.classList.remove("hidden");
    }
    avHiddenEls = [];
    if (!cityPrepared) {
      const titleEl = document.getElementById("titleOverlay");
      if (titleEl) titleEl.classList.remove("hidden");
      ensureCityPrepared().catch((err) => console.error("Deferred city init failed:", err));
    }
    return { ok: true };
  }

  window.TF.assetViewer = {
    open: (opts) => openAssetViewer(opts),
    close: () => closeAssetViewer(),
    setState: (patch) => {
      if (patch && typeof patch === "object") {
        if ("cameraPreset" in patch && !("orbitActive" in patch)) {
          assetViewerState.orbitActive = false;
        }
        Object.assign(assetViewerState, patch);
        syncAssetViewerPanel();
      }
      if (assetViewerOpen && renderer && renderer.renderAssetViewer) {
        renderer.renderAssetViewer(assetViewerState, 0);
      }
      return { ...assetViewerState };
    },
    getState: () => ({ open: assetViewerOpen, ...assetViewerState }),
    getTelemetry: () => {
      const perf = renderer && renderer.getPerfInfo ? renderer.getPerfInfo() : null;
      return {
        open: assetViewerOpen,
        fps: avLastFps,
        pageErrors: avRuntimeTelemetry.pageErrors.slice(),
        consoleErrors: avRuntimeTelemetry.consoleErrors.slice(),
        webglContextLost: avRuntimeTelemetry.webglContextLost,
        info: perf ? perf.info : null,
        renderMs: perf && perf.timings ? perf.timings.webglRenderMs : 0,
        state: { ...assetViewerState }
      };
    }
  };

  window.addEventListener("keydown", (e) => {
    if (!renderer) return;
    if (isTypingTarget(e.target)) return;
    const code = e.code;

    if (code === "F6") {
      e.preventDefault();
      if (assetViewerOpen) closeAssetViewer();
      else openAssetViewer();
      return;
    }
    if (assetViewerOpen) return;
    if (!runState) return;

    if (
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code) &&
      (screen === "playing" || screen === "hideout")
    ) {
      e.preventDefault();
    }

    if (!keys.has(code)) {
      if (code === "KeyQ") smokePressed = true;
      if (code === "Space") jumpPressed = true;
      if (code === "KeyC" || code === "ControlLeft") crouchTogglePressed = true;
      if (code === "KeyG") firePressed = true;
      if (code === "KeyE") interactPressed = true;
      if (code === "KeyV") knockoutPressed = true;
      if (code === "Escape") {
        if (blueprintModalOpen) {
          blueprintModalOpen = false;
          ui.setBlueprintModal(false);
        } else if (computerModalOpen) {
          closeComputerModal();
        } else if (heistSetupModalOpen) {
          closeHeistSetupModal();
        } else if (safeModalOpen) {
          closeSafeModal();
        } else if (closetModalOpen) {
          closeClosetModal();
        } else if (screen === "hideout" && runState.placement) {
          cancelPlacementPressed = true;
        }
      }
      if (code === "KeyM") {
        const muted = audio.toggleMute();
        document.getElementById("btnMute").textContent = muted ? "🔇" : "🔊";
      }
    }
    keys.add(code);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  window.addEventListener("blur", () => {
    keys.clear();
    rightMouseDown = false;
  });

  window.addEventListener("mousemove", (e) => {
    if (assetViewerOpen && avDragging) {
      const dx = e.clientX - avDragX;
      const dy = e.clientY - avDragY;
      avDragX = e.clientX;
      avDragY = e.clientY;
      assetViewerState.orbitActive = true;
      assetViewerState.yaw += dx * 0.008;
      assetViewerState.pitch = Math.max(-0.2, Math.min(1.25, assetViewerState.pitch + dy * 0.006));
      return;
    }
    if (!renderer || !runState || assetViewerOpen) return;
    if (
      document.pointerLockElement === canvas &&
      (screen === "playing" || screen === "hideout") &&
      !blueprintModalOpen &&
      !computerModalOpen &&
      !heistSetupModalOpen &&
      !safeModalOpen &&
      !closetModalOpen
    ) {
      fpsYaw += (e.movementX || 0) * 0.0024;
      fpsPitch = Math.max(-0.82, Math.min(0.82, fpsPitch - (e.movementY || 0) * 0.0020));
    }
  });

  window.addEventListener("mouseup", () => {
    avDragging = false;
  });

  canvas.addEventListener("wheel", (e) => {
    if (!assetViewerOpen) return;
    e.preventDefault();
    assetViewerState.orbitActive = true;
    assetViewerState.dist = Math.max(40, Math.min(520, assetViewerState.dist + (e.deltaY > 0 ? 18 : -18)));
  }, { passive: false });

  canvas.addEventListener("mousedown", (e) => {
    if (assetViewerOpen) {
      if (e.button === 0) {
        avDragging = true;
        avDragX = e.clientX;
        avDragY = e.clientY;
        if (!assetViewerState.orbitActive) {
          const p = assetViewerState.cameraPreset;
          if (p === "front") { assetViewerState.yaw = 0; assetViewerState.pitch = 0.14; assetViewerState.dist = 94; }
          else if (p === "side") { assetViewerState.yaw = Math.PI / 2; assetViewerState.pitch = 0.12; assetViewerState.dist = 96; }
          else if (p === "back") { assetViewerState.yaw = Math.PI; assetViewerState.pitch = 0.16; assetViewerState.dist = 96; }
          else if (p === "lineup") { assetViewerState.yaw = 0.14; assetViewerState.pitch = 0.16; assetViewerState.dist = 345; }
          else if (p === "van_hero") { assetViewerState.yaw = 0.68; assetViewerState.pitch = 0.24; assetViewerState.dist = 250; }
          else if (p === "van_rear") { assetViewerState.yaw = Math.PI - 0.58; assetViewerState.pitch = 0.22; assetViewerState.dist = 240; }
          else { assetViewerState.yaw = 0.65; assetViewerState.pitch = 0.22; assetViewerState.dist = 96; }
        }
      }
      return;
    }
    if (!renderer || !runState) return;
    if (
      (screen !== "playing" && screen !== "hideout") ||
      blueprintModalOpen ||
      computerModalOpen ||
      heistSetupModalOpen ||
      safeModalOpen ||
      closetModalOpen
    ) {
      return;
    }
    audio.unlock();
    if (document.pointerLockElement !== canvas) {
      if (canvas.requestPointerLock) {
        try {
          const req = canvas.requestPointerLock();
          if (req && typeof req.catch === "function") req.catch(() => {});
        } catch (_) {}
      }
      return;
    }
    if (screen === "hideout" && runState.placement) {
      if (e.button === 0) placePressed = true;
      if (e.button === 2) cancelPlacementPressed = true;
      return;
    }
    if (e.button === 0 && (rightMouseDown || keys.has("KeyF"))) firePressed = true;
    if (e.button === 2) rightMouseDown = true;
  });

  window.addEventListener("mouseup", (e) => {
    if (e.button === 2) rightMouseDown = false;
  });

  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
  });

  function consumeAudioEvents() {
    while (runState.events.length) {
      const ev = runState.events.shift();
      if (ev.type === "loot") audio.loot();
      else if (ev.type === "fence_sell") audio.fenceSell();
      else if (ev.type === "smoke") audio.smoke();
      else if (ev.type === "jump" && audio.jump) audio.jump();
      else if (ev.type === "land_soft" && audio.landSoft) audio.landSoft();
      else if (ev.type === "land_hard" && audio.landHard) audio.landHard();
      else if (ev.type === "soft_bounce" && audio.softBounce) audio.softBounce();
      else if (ev.type === "recon_ping" && audio.reconPing) audio.reconPing();
      else if (ev.type === "alert") audio.alert();
      else if (ev.type === "heat_up") audio.heatUp();
      else if (ev.type === "extract") audio.extract();
      else if (ev.type === "busted") audio.busted();
      else if (ev.type === "gunshot") audio.gunshot();
      else if (ev.type === "cam_break") audio.camBreak();
      else if (ev.type === "window_break") audio.windowBreak();
      else if (ev.type === "intimidate") audio.intimidate();
      else if (ev.type === "knockout") audio.knockout();
      else if (ev.type === "chop_whoosh" && audio.chopWhoosh) audio.chopWhoosh();
      else if (ev.type === "nightstick_whoosh" && audio.nightstickWhoosh) audio.nightstickWhoosh();
      else if (ev.type === "nightstick_hit" && audio.nightstickHit) audio.nightstickHit();
      else if (ev.type === "civ_kill") audio.civKill();
      else if (ev.type === "civ_gasp" && audio.civGasp) audio.civGasp();
      else if (ev.type === "civ_dial" && audio.civDial) audio.civDial();
      else if (ev.type === "civ_call_cancel" && audio.civCallCancel) audio.civCallCancel();
      else if (ev.type === "civ_report" && audio.civReport) audio.civReport();
      else if (ev.type === "civ_panic" && audio.civPanic) audio.civPanic();
      else if (ev.type === "cop_gunshot") audio.copGunshot();
      else if (ev.type === "player_hit") audio.playerHit();
      else if (ev.type === "armor_block") audio.armorBlock();
      else if (ev.type === "cop_kill") audio.copKill();
      else if (ev.type === "unlock") audio.unlock();
      else if (ev.type === "panel_disable") audio.panelDisable();
      else if (ev.type === "search_done" && audio.searchDone) audio.searchDone();
      else if (ev.type === "key_found" && audio.keyFound) audio.keyFound();
      else if (ev.type === "safe_unlock" && audio.safeUnlock) audio.safeUnlock();
      else if (ev.type === "safe_locked" && audio.safeLocked) audio.safeLocked();
      else if (ev.type === "target_bell") audio.targetBell();
      else if (ev.type === "place_item") audio.placeItem();
      else if (ev.type === "pickup_item") audio.pickupItem();
      else if (ev.type === "thunder" && audio.thunder) audio.thunder(ev.intensity || 0.85);
      else if (ev.type === "open_computer") {
        openComputerModal();
      } else if (ev.type === "open_safe") {
        openSafeModal();
      } else if (ev.type === "open_closet") {
        openClosetModal();
      } else if (ev.type === "leave_hideout") {
        openHeistSetupModal();
        break;
      }
    }
  }

  function handleRunFinished() {
    const res = runState.result;
    if (!res) return;
    res.isDebug = Boolean(runState.blueprint.isDebug);

    if (!runState.blueprint.isDebug) {
      save.runs += 1;
      const nextKeyStash = config.cloneKeyStash(save.keyStash);
      const deployedKeys = Array.isArray(runState.deployedLoadout) ? runState.deployedLoadout : [];
      for (let i = 0; i < deployedKeys.length; i++) {
        const k = deployedKeys[i];
        if (nextKeyStash[k]) {
          nextKeyStash[k] -= 1;
          if (nextKeyStash[k] <= 0) delete nextKeyStash[k];
        }
      }
      if (res.status === "extracted") {
        save.extractions += 1;
        save.bank += res.totalPayout;
        save.totalStolen += res.totalPayout;
        save.bestRun = Math.max(save.bestRun, res.totalPayout);
        save.bag = config.sanitizeBag(
          runState.players[0].bag.filter((it) => it && it.kind !== "cash"),
          config.maxBagSlots(save.upgrades)
        );
        const extractedKeys = Array.isArray(runState.players[0].runKeys) ? runState.players[0].runKeys : [];
        for (let i = 0; i < extractedKeys.length; i++) {
          const k = extractedKeys[i];
          if (config.isValidKeyArchetype(k)) {
            nextKeyStash[k] = (nextKeyStash[k] || 0) + 1;
          }
        }
        save.gearLoadout = config.sanitizeGearLoadout(
          runState.players[0].runGear,
          config.maxGearSlots(save.upgrades)
        );
      } else {
        save.bag = [];
        save.gearLoadout = [];
      }
      save.keyStash = config.sanitizeKeyStash(nextKeyStash);
      save.keyLoadout = config.sanitizeKeyLoadout(save.keyLoadout, save.keyStash);
      save.trackedTarget = config.sanitizeTrackedTarget(save.trackedTarget, save.keyStash);
      config.persistSave(save);
    }
    exitPointerLockSafe();
    ui.refreshTitle(save);
    ui.refreshHideout(save);
    screen = "result";
    ui.showResult(res);
  }

  // Initial UI sync
  ui.refreshTitle(save);
  ui.refreshHideout(save);
  ui.showScreen("title");

  const hudFpsEl = document.getElementById("hudFps");
  let fpsFrameCount = 0;
  let fpsAccumTime = 0;

  // --- Temporary Read-Only Perf Telemetry (Phase 0, gated by ?perf=1 or window.TF.perf.enable()) ---
  try {
    window.TF._perfEnabled = new URLSearchParams(window.location.search).get("perf") === "1";
  } catch (_) {
    window.TF._perfEnabled = false;
  }
  const perfState = {
    samples: [],
    maxSamples: 600,
    warmupRemaining: 0,
    captureRemaining: 0,
    onDone: null,
    sprintPan: null
  };

  function calcStats(values) {
    if (!values.length) return { avg: 0, p50: 0, p95: 0, max: 0, min: 0 };
    const sorted = values.slice().sort((a, b) => a - b);
    const sum = sorted.reduce((acc, v) => acc + v, 0);
    const pct = (p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)))];
    const r = (v) => Number(v.toFixed(3));
    return {
      avg: r(sum / sorted.length),
      p50: r(pct(0.5)),
      p95: r(pct(0.95)),
      max: r(sorted[sorted.length - 1]),
      min: r(sorted[0])
    };
  }

  function buildPerfSnapshot() {
    const s = perfState.samples;
    if (!s.length) return { count: 0, fps: null, timings: null, rendererInfo: null };
    const fpsVals = s.map((x) => (x.rafDeltaMs > 0 ? 1000 / x.rafDeltaMs : 0)).filter((v) => v > 0 && v < 1000);
    const keys = [
      "rafDeltaMs",
      "stepSimulationMs",
      "syncDynamicEntitiesMs",
      "syncEntitiesCoreMs",
      "fxGroupMs",
      "updateDynamicLightsMs",
      "webglRenderMs",
      "drawHudOverlayMs",
      "uiUpdateHudMs",
      "hudTotalMs"
    ];
    const timings = {};
    for (const k of keys) {
      timings[k] = calcStats(s.map((x) => x[k] || 0));
    }
    const lastInfo = s[s.length - 1].rendererInfo;
    const lastRoamingCivs = s[s.length - 1].roamingCivs || null;
    const maxCalls = Math.max(...s.map((x) => x.rendererInfo.calls));
    const maxTris = Math.max(...s.map((x) => x.rendererInfo.triangles));
    return {
      count: s.length,
      fps: calcStats(fpsVals),
      timings,
      roamingCivs: lastRoamingCivs,
      rendererInfo: {
        last: lastInfo,
        calls: calcStats(s.map((x) => x.rendererInfo.calls)),
        triangles: calcStats(s.map((x) => x.rendererInfo.triangles)),
        maxCalls,
        maxTriangles: maxTris
      }
    };
  }

  function checkInvariants(seedOverride, optsOverride) {
    const rawOpts = optsOverride || getCityOptions();
    const normOpts = rawOpts
      ? {
          ...rawOpts,
          size: rawOpts.size != null ? rawOpts.size : rawOpts.citySize,
          shape: rawOpts.shape != null ? rawOpts.shape : (rawOpts.cityShape != null ? rawOpts.cityShape : rawOpts.type)
        }
      : getCityOptions();
    const cityBp = blueprint.buildCityBlueprint(seedOverride != null ? String(seedOverride) : (activeSeed || "48219"), normOpts);
    const rw = (cityBp.world && cityBp.world.roadWidth) || 0;
    const hw = rw * 0.5;
    const pNodes = cityBp.patrolNodes || [];
    const roads = [];
    for (const [a, b] of (cityBp.patrolEdges || [])) {
      const na = pNodes[a];
      const nb = pNodes[b];
      if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
      roads.push({
        x: Math.min(na.x, nb.x) - hw,
        y: Math.min(na.y, nb.y) - hw,
        w: Math.abs(nb.x - na.x) + rw,
        h: Math.abs(nb.y - na.y) + rw
      });
    }
    let lotRoadOverlaps = 0;
    const overlapPairs = [];
    for (const lot of cityBp.lots || []) {
      const parts = Array.isArray(lot.buildingParts) && lot.buildingParts.length
        ? lot.buildingParts
        : [lot.buildingRect, lot.extraRect].filter(Boolean);
      for (const br of parts) {
        if (!br) continue;
        for (const rd of roads) {
          const hit =
            br.x < rd.x + rd.w &&
            br.x + br.w > rd.x &&
            br.y < rd.y + rd.h &&
            br.y + br.h > rd.y;
          if (hit) {
            lotRoadOverlaps++;
            if (overlapPairs.length < 5) overlapPairs.push({ lotId: lot.id, road: rd });
          }
        }
      }
    }
    // Active patrol graph connectivity & isolated alley node check
    const activeIds = [];
    for (let i = 0; i < pNodes.length; i++) {
      if (pNodes[i] && pNodes[i].kind !== "inactive") activeIds.push(i);
    }
    const activeSet = new Set(activeIds);
    const pAdj = new Map();
    for (const id of activeIds) pAdj.set(id, []);
    for (const [a, b] of (cityBp.patrolEdges || [])) {
      if (activeSet.has(a) && activeSet.has(b)) {
        pAdj.get(a).push(b);
        pAdj.get(b).push(a);
      }
    }
    const pSeen = new Set();
    let patrolConnectedComponents = 0;
    for (const id of activeIds) {
      if (pSeen.has(id)) continue;
      patrolConnectedComponents++;
      const q = [id];
      pSeen.add(id);
      while (q.length) {
        const u = q.shift();
        for (const v of pAdj.get(u)) {
          if (!pSeen.has(v)) {
            pSeen.add(v);
            q.push(v);
          }
        }
      }
    }
    const isolatedAlleyNodes = pNodes.filter((n) => n && n.kind === "alley").length;
    const doorlessIndoorParts = (cityBp.lots || []).filter((l) => l.isIndoor && (!l.doors || l.doors.length === 0)).length;
    const displayUnits = (cityBp.props || []).filter((pr) => pr.kind === "display_unit" && pr.floor !== 1);
    const emptyDisplayUnits = displayUnits.filter((du) =>
      !(cityBp.lootSockets || []).some((ls) =>
        (du.glassCaseId && ls.glassCaseId === du.glassCaseId) ||
        Math.hypot(ls.x - (du.x + du.w / 2), ls.y - (du.y + du.h / 2)) < Math.max(du.w, du.h)
      )
    ).length;
    const validGlassIds = new Set(displayUnits.filter((du) => du.glassCaseId).map((du) => du.glassCaseId));
    const orphanGlassCaseIds = (cityBp.lootSockets || []).filter((ls) => ls.glassCaseId && !validGlassIds.has(ls.glassCaseId)).length;
    const allWalls = cityBp.walls || [];
    const blocksWindow = (u) => {
      for (let i = 0; i < allWalls.length; i++) {
        const w = allWalls[i];
        if (w.kind !== "window") continue;
        if (w.w >= w.h) {
          if (u.x < w.x + w.w + 2 && u.x + u.w > w.x - 2) {
            if (Math.max(0, w.y - (u.y + u.h), u.y - (w.y + w.h)) < 48) return true;
          }
        } else {
          if (u.y < w.y + w.h + 2 && u.y + u.h > w.y - 2) {
            if (Math.max(0, w.x - (u.x + u.w), u.x - (w.x + w.w)) < 48) return true;
          }
        }
      }
      return false;
    };
    const nearestWallGap = (u) => {
      let minGap = Infinity;
      for (let i = 0; i < allWalls.length; i++) {
        const w = allWalls[i];
        if (w.kind !== "building") continue;
        if (w.w >= w.h) {
          if (u.x < w.x + w.w && u.x + u.w > w.x) {
            const g = Math.max(0, w.y - (u.y + u.h), u.y - (w.y + w.h));
            if (g < minGap) minGap = g;
          }
        } else {
          if (u.y < w.y + w.h && u.y + u.h > w.y) {
            const g = Math.max(0, w.x - (u.x + u.w), u.x - (w.x + w.w));
            if (g < minGap) minGap = g;
          }
        }
      }
      return minGap;
    };
    let displayUnitDeadZoneCount = 0;
    let displayUnitWallFlush = 0;
    let displayUnitFreestanding = 0;
    for (const du of displayUnits) {
      const g = nearestWallGap(du);
      const bad = blocksWindow(du) || (g > 4 && g < 48);
      if (bad) displayUnitDeadZoneCount++;
      if (g <= 4) displayUnitWallFlush++;
      else displayUnitFreestanding++;
    }
    const APRON_LAT = 12;
    const APRON_DEPTH = 68;
    const apronWt = (cityBp.world && cityBp.world.wallThickness) || 16;
    const doorwayAprons = [];
    for (const lot of cityBp.lots || []) {
      if (!lot || !lot.isIndoor || !lot.doors) continue;
      for (const d of lot.doors) {
        const dw = d.w || 68;
        if (d.side === "N") {
          doorwayAprons.push({ lotId: lot.id, src: "door:N", x: d.x - dw * 0.5 - APRON_LAT, y: d.y, w: dw + APRON_LAT * 2, h: apronWt + APRON_DEPTH });
        } else if (d.side === "S") {
          doorwayAprons.push({ lotId: lot.id, src: "door:S", x: d.x - dw * 0.5 - APRON_LAT, y: d.y - apronWt - APRON_DEPTH, w: dw + APRON_LAT * 2, h: apronWt + APRON_DEPTH });
        } else if (d.side === "W") {
          doorwayAprons.push({ lotId: lot.id, src: "door:W", x: d.x, y: d.y - dw * 0.5 - APRON_LAT, w: apronWt + APRON_DEPTH, h: dw + APRON_LAT * 2 });
        } else if (d.side === "E") {
          doorwayAprons.push({ lotId: lot.id, src: "door:E", x: d.x - apronWt - APRON_DEPTH, y: d.y - dw * 0.5 - APRON_LAT, w: apronWt + APRON_DEPTH, h: dw + APRON_LAT * 2 });
        }
      }
    }
    for (const ld of cityBp.lockedDoors || []) {
      if (ld.orientation === "h") {
        doorwayAprons.push({ lotId: ld.lotId, src: "locked:h", x: ld.x - APRON_LAT, y: ld.y - APRON_DEPTH, w: ld.w + APRON_LAT * 2, h: ld.h + APRON_DEPTH * 2 });
      } else {
        doorwayAprons.push({ lotId: ld.lotId, src: "locked:v", x: ld.x - APRON_DEPTH, y: ld.y - APRON_LAT, w: ld.w + APRON_DEPTH * 2, h: ld.h + APRON_LAT * 2 });
      }
    }
    for (const id of cityBp.interiorDoors || []) {
      const iw = id.w || 68;
      if (id.orientation === "h") {
        doorwayAprons.push({ lotId: id.lotId || null, src: "int:h", x: id.x - iw * 0.5 - APRON_LAT, y: id.y - APRON_DEPTH, w: iw + APRON_LAT * 2, h: apronWt + APRON_DEPTH * 2 });
      } else {
        doorwayAprons.push({ lotId: id.lotId || null, src: "int:v", x: id.x - APRON_DEPTH, y: id.y - iw * 0.5 - APRON_LAT, w: apronWt + APRON_DEPTH * 2, h: iw + APRON_LAT * 2 });
      }
    }
    const hitsAnyApron = (r) => doorwayAprons.some((a) => r.x < a.x + a.w && r.x + r.w > a.x && r.y < a.y + a.h && r.y + r.h > a.y);
    const allDesks = (cityBp.props || []).filter((pr) => pr.kind === "desk" && pr.floor !== 1);
    const counterWalls = allWalls.filter((w) => w.kind === "counter");
    let counterDoorwayViolations = 0;
    for (const pr of allDesks) {
      if (hitsAnyApron(pr)) counterDoorwayViolations++;
    }
    for (const cw of counterWalls) {
      const hasDesk = allDesks.some((pr) => Math.abs(pr.x - cw.x) < 1 && Math.abs(pr.y - cw.y) < 1 && Math.abs(pr.w - cw.w) < 1 && Math.abs(pr.h - cw.h) < 1);
      if (!hasDesk && hitsAnyApron(cw)) counterDoorwayViolations++;
    }
    let counterOverlaps = 0;
    for (let i = 0; i < counterWalls.length; i++) {
      const a = counterWalls[i];
      for (let j = i + 1; j < counterWalls.length; j++) {
        const b = counterWalls[j];
        const ow = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oh = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ow > 1 && oh > 1) counterOverlaps++;
      }
    }
    const rectEdgeDist = (a, b) =>
      Math.max(
        Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w)),
        Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h))
      );
    let counterDisplayViolations = 0;
    for (const du of displayUnits) {
      let bad = false;
      for (const pr of allDesks) {
        if (pr.lotId !== du.lotId) continue;
        if (rectEdgeDist(du, pr) < 44) { bad = true; break; }
      }
      if (!bad) {
        for (const cw of counterWalls) {
          if (rectEdgeDist(du, cw) < 44) { bad = true; break; }
        }
      }
      if (bad) counterDisplayViolations++;
    }
    const countertopLootCount = (cityBp.lootSockets || []).filter((s) => s.onCounterWing === true).length;
    const counterVariants = { L: 0, U: 0, bank_teller: 0, wall_service: 0 };
    for (const pr of allDesks) {
      if (pr.counterRole !== "wing") {
        const v = pr.counterVariant || "wall_service";
        if (Object.prototype.hasOwnProperty.call(counterVariants, v)) counterVariants[v]++;
      }
    }
    const irregularBuildings = (cityBp.lots || []).filter((l) => Boolean(l.footprintShape)).map((l) => ({
      id: l.id,
      type: l.type,
      shape: l.footprintShape,
      parts: (l.buildingParts || []).length
    }));
    // Prop collider integrity, uncollided solid props, spawn/NPC/cop overlaps, filler window blocks, signals & perimeter cops
    const nonCollidingKinds = new Set(config.NON_COLLIDING_PROP_KINDS || []);
    const propColliderCount = allWalls.filter((w) => w.kind === "prop_collider").length;
    let uncollidedSolidProps = 0;
    for (const pr of cityBp.props || []) {
      if (pr.floor === 1) continue; // 2F props collide directly in moveEntityWithCollisions (Floor >= 1)
      if (nonCollidingKinds.has(pr.kind)) continue;
      const pcx = pr.w != null ? pr.x + pr.w * 0.5 : pr.x;
      const pcy = pr.h != null ? pr.y + pr.h * 0.5 : pr.y;
      let covered = false;
      for (let i = 0; i < allWalls.length; i++) {
        const w = allWalls[i];
        if (w.shape === "diagonal") continue;
        if (pcx >= w.x - 1 && pcx <= w.x + w.w + 1 && pcy >= w.y - 1 && pcy <= w.y + w.h + 1) {
          covered = true;
          break;
        }
      }
      if (!covered) uncollidedSolidProps++;
    }
    const circleHitsRectInv = (cx, cy, r, rect) => {
      const clx = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
      const cly = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
      const dx = cx - clx;
      const dy = cy - cly;
      return dx * dx + dy * dy < r * r;
    };
    const tuning = config.TUNING || {};
    const pRad = tuning.playerRadius || 13;
    const cRad = tuning.copRadius || 14;
    let spawnColliderOverlaps = 0;
    if (cityBp.spawn) {
      for (let i = 0; i < allWalls.length; i++) {
        const w = allWalls[i];
        if (w.shape === "diagonal") continue;
        if (circleHitsRectInv(cityBp.spawn.x, cityBp.spawn.y, pRad, w)) spawnColliderOverlaps++;
      }
    }
    for (const civ of cityBp.civilians || []) {
      for (let i = 0; i < allWalls.length; i++) {
        const w = allWalls[i];
        if (w.shape === "diagonal") continue;
        const rad = w.kind === "counter" ? 9 : 12;
        if (circleHitsRectInv(civ.x, civ.y, rad, w)) spawnColliderOverlaps++;
      }
    }
    const checkRunState = sim.createRunState(cityBp, save);
    let outerPerimeterCopSpawns = 0;
    const swNodesAll = cityBp.sidewalkNodes || [];
    for (const cop of checkRunState.cops || []) {
      for (let i = 0; i < allWalls.length; i++) {
        const w = allWalls[i];
        if (w.shape === "diagonal") continue;
        if (circleHitsRectInv(cop.x, cop.y, cRad, w)) spawnColliderOverlaps++;
      }
      if (swNodesAll.some((n) => n && n.isPerimeterSidewalk && Math.hypot(n.x - cop.x, n.y - cop.y) < 16)) {
        outerPerimeterCopSpawns++;
      }
    }
    const outerPerimeterCopNodes = (cityBp.innerPerimeterLoop || []).filter((nid) => swNodesAll[nid] && swNodesAll[nid].isPerimeterSidewalk).length;
    const fillerWindowBlocks = (cityBp.props || []).filter((pr) => pr.kind === "filler_furniture" && blocksWindow(pr)).length;
    const signalIndicators = (cityBp.props || []).filter((pr) => pr.kind === "crosswalk_signal").length;
    const crosswalkCount = (cityBp.crosswalks || []).length;
    // Priority 3 invariants
    const lotsByIdInv = new Map((cityBp.lots || []).map((l) => [l.id, l]));
    const safePropsInv = new Map((cityBp.props || []).filter((pr) => pr.kind === "locked_safe").map((pr) => [pr.id, pr]));
    const srchPropsInv = new Map((cityBp.props || []).filter((pr) => pr.searchable).map((pr) => [pr.searchableId, pr]));
    let orphanSafeIds = 0;
    let orphanSearchableIds = 0;
    let invalidKeyArchetypes = 0;
    for (const sf of cityBp.safes || []) {
      const lot = lotsByIdInv.get(sf.lotId);
      if (!lot || lot.archetypeKey !== sf.archetypeKey || !safePropsInv.has(sf.id)) orphanSafeIds++;
      if (!config.isValidKeyArchetype(sf.archetypeKey)) invalidKeyArchetypes++;
    }
    for (const sr of cityBp.searchables || []) {
      const lot = lotsByIdInv.get(sr.lotId);
      if (!lot || !srchPropsInv.has(sr.id)) orphanSearchableIds++;
      if (!config.isValidKeyArchetype(sr.archetypeKey)) invalidKeyArchetypes++;
    }
    for (const k of Object.keys(save.keyStash || {})) {
      if (!config.isValidKeyArchetype(k)) invalidKeyArchetypes++;
    }
    for (const k of save.keyLoadout || []) {
      if (!config.isValidKeyArchetype(k)) invalidKeyArchetypes++;
    }
    const activeTT = (optsOverride && optsOverride.trackedTarget) || cityBp.trackedTarget || null;
    if (activeTT && !config.isValidKeyArchetype(activeTT)) invalidKeyArchetypes++;
    const trackedTargetSpawned = activeTT
      ? (cityBp.lots || []).some((l) => l.archetypeKey === activeTT && (cityBp.safes || []).some((sf) => sf.lotId === l.id && sf.anchorKind === "vault"))
      : null;
    const validDistricts = new Set(["downtown", "commercial", "residential", "park"]);
    const districtCounts = { downtown: 0, commercial: 0, residential: 0, park: 0 };
    for (const l of cityBp.lots || []) {
      if (l.district && Object.prototype.hasOwnProperty.call(districtCounts, l.district)) {
        districtCounts[l.district]++;
      }
    }
    const heroParks = (cityBp.lots || []).filter((l) => l.isHeroPark === true);
    const heroParkCount = heroParks.length;
    const smallHeroParkCount = (cityBp.world && cityBp.world.citySize === "small") ? heroParkCount : 0;
    let freeformEmptyBorderViolations = 0;
    if (cityBp.world && cityBp.world.cityShape === "freeform" && !cityBp.isDebug) {
      let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
      for (const lot of cityBp.lots || []) {
        if (Array.isArray(lot.cells) && lot.cells.length) {
          for (const c of lot.cells) {
            if (c.gx < minC) minC = c.gx;
            if (c.gx > maxC) maxC = c.gx;
            if (c.gy < minR) minR = c.gy;
            if (c.gy > maxR) maxR = c.gy;
          }
        } else if (lot.gx != null && lot.gy != null) {
          const x0 = lot.gx, x1 = lot.gx + (lot.spanW || 1) - 1;
          const y0 = lot.gy, y1 = lot.gy + (lot.spanH || 1) - 1;
          if (x0 < minC) minC = x0;
          if (x1 > maxC) maxC = x1;
          if (y0 < minR) minR = y0;
          if (y1 > maxR) maxR = y1;
        }
      }
      if (minC !== 0 || maxC !== cityBp.world.gridCols - 1 || minR !== 0 || maxR !== cityBp.world.gridRows - 1) {
        freeformEmptyBorderViolations++;
      }
    }
    let parkRoadStubViolations = 0;
    let parkClerkCount = 0;
    let parkInteractableClearanceViolations = 0;
    const pNodeAdjDeg = new Map();
    for (const [a, b] of cityBp.patrolEdges || []) {
      pNodeAdjDeg.set(a, (pNodeAdjDeg.get(a) || 0) + 1);
      pNodeAdjDeg.set(b, (pNodeAdjDeg.get(b) || 0) + 1);
    }
    // M4 Pass B: Hero Tower invariants
    const heroTowers = (cityBp.lots || []).filter((l) => l.isHeroTower === true);
    const heroTowerCount = heroTowers.length;
    const smallMediumHeroTowerCount = (cityBp.world && (cityBp.world.citySize === "small" || cityBp.world.citySize === "medium")) ? heroTowerCount : 0;
    let heroTowerRoadStubViolations = 0;
    let t4SafePresenceViolations = 0;
    let sealedFloorLeakCount = 0;
    let elevatorLinkViolations = 0;
    let multiFloorLosLeakCount = 0;
    // M4 Pass B.2: 6 hard Hero Tower structural invariants
    let heroTowerFloatingLintelCount = 0;
    let heroTower1fLobbyZoneViolations = 0;
    let heroTower1fGhostColliderCount = 0;
    let safeBodyElevationViolations = 0;
    let heroTowerRoofCutoutMissingCount = 0;
    let heroTowerFireEscapeGapCount = 0;
    const curbHInv = (window.TF.config && window.TF.config.TUNING && window.TF.config.TUNING.sidewalkCurbHeight) || 4.0;
    for (const ht of heroTowers) {
      const r = ht.rect;
      if (!r) continue;
      for (const [a, b] of cityBp.patrolEdges || []) {
        const na = pNodes[a], nb = pNodes[b];
        if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
        const mx = (na.x + nb.x) * 0.5, my = (na.y + nb.y) * 0.5;
        if (mx > r.x + 10 && mx < r.x + r.w - 10 && my > r.y + 10 && my < r.y + r.h - 10) {
          heroTowerRoadStubViolations++;
        }
      }
      for (let ni = 0; ni < pNodes.length; ni++) {
        const pn = pNodes[ni];
        if (!pn || pn.kind !== "road") continue;
        if (pn.x >= r.x - rw && pn.x <= r.x + r.w + rw && pn.y >= r.y - rw && pn.y <= r.y + r.h + rw) {
          if ((pNodeAdjDeg.get(ni) || 0) < 2) heroTowerRoadStubViolations++;
        }
      }
      const t4Safe = (cityBp.safes || []).find((s) => s.lotId === ht.id && s.tier === 4 && s.floor === 4);
      if (!t4Safe) t4SafePresenceViolations++;
      for (const it of cityBp.lootSockets || []) {
        if (it.lotId === ht.id && (it.floor === 2 || it.floor === 3)) sealedFloorLeakCount++;
      }
      for (const sf of cityBp.safes || []) {
        if (sf.lotId === ht.id && (sf.floor === 2 || sf.floor === 3)) sealedFloorLeakCount++;
      }
      for (const cv of cityBp.civilians || []) {
        if (cv.lotId === ht.id && (cv.floor === 2 || cv.floor === 3)) sealedFloorLeakCount++;
      }
      const elev = (cityBp.elevators || []).find((el) => el.lotId === ht.id);
      if (!elev || !Array.isArray(elev.stops) || !elev.stops.includes(0) || !elev.stops.includes(1) || !elev.stops.includes(4)) {
        elevatorLinkViolations++;
      }
      if (ht.buildingRect && sim.hasFloorAwareLOS) {
        const br = ht.buildingRect;
        const cx = br.x + br.w * 0.5, cy = br.y + br.h * 0.5;
        for (const [fA, fB] of [[0, 1], [0, 4], [1, 4], [4, 5]]) {
          if (sim.hasFloorAwareLOS(cityBp, cx, cy, fA, cx, cy, fB, cityBp.walls, [], cityBp.lockedDoors)) {
            multiFloorLosLeakCount++;
          }
        }
      }
      // 1. heroTowerFloatingLintelCount: every lockedDoor on an upper floor must have baseY === curbH + floor * storyH
      const sh = ht.storyHeight || 112;
      for (const ld of cityBp.lockedDoors || []) {
        if (ld.lotId !== ht.id) continue;
        const expY = curbHInv + (ld.floor || 0) * sh;
        if (ld.baseY == null || Math.abs(ld.baseY - expY) > 0.5) heroTowerFloatingLintelCount++;
      }
      // 2. heroTower1fLobbyZoneViolations: public 1F lobby in front of counters & beneath 5F vault must be "public"
      if (ht.buildingRect && sim.getZoneTierAt) {
        const br = ht.buildingRect;
        const samplePts = [
          [br.x + 280, br.y + 390], // directly in front of north teller counter & beneath 5F vault!
          [br.x + 280, br.y + 460], // mid-lobby
          [br.x + 280, br.y + 650], // directly in front of south teller counter
          [br.x + br.w * 0.5, br.y + br.h - 120] // south entrance lobby
        ];
        for (const [sx, sy] of samplePts) {
          if (sim.getZoneTierAt(cityBp, sx, sy, 0) !== "public") heroTower1fLobbyZoneViolations++;
        }
      }
      // 3. heroTower1fGhostColliderCount: zero upper-floor walls/prop_colliders in 1F bp.walls
      const upperPropIds = new Set((cityBp.props || []).filter((pr) => pr.lotId === ht.id && (pr.floor || 0) > 0 && pr.id).map((pr) => pr.id));
      for (const w of cityBp.walls || []) {
        if (w.lotId !== ht.id) continue;
        if ((w.floor || 0) > 0) heroTower1fGhostColliderCount++;
        if (w.kind === "prop_collider" && w.propId && upperPropIds.has(w.propId)) heroTower1fGhostColliderCount++;
      }
      // 4. safeBodyElevationViolations: every Hero Tower safe must have a matching locked_safe prop at exact baseY
      for (const sf of cityBp.safes || []) {
        if (sf.lotId !== ht.id) continue;
        const expY = curbHInv + (sf.floor || 0) * sh;
        const bodyProp = (cityBp.props || []).find((pr) => pr.kind === "locked_safe" && (pr.id === sf.id || pr.safeId === sf.id));
        if (!bodyProp || bodyProp.baseY == null || Math.abs(bodyProp.baseY - expY) > 0.5 || (bodyProp.floor || 0) !== (sf.floor || 0)) {
          safeBodyElevationViolations++;
        }
      }
      // 5. heroTowerRoofCutoutMissingCount: 6F roof must subtract stairwell opening + have enclosed bulkhead walls
      const hasBulkheadWalls = (cityBp.upperWalls || []).filter((uw) => uw.lotId === ht.id && uw.floor === 5 && uw.isShaftWall).length >= 4;
      if (!ht.roofStairCutout || !ht.roofBulkhead || !hasBulkheadWalls) {
        heroTowerRoofCutoutMissingCount++;
      }
      // 6. heroTowerFireEscapeGapCount: consecutive fire escape flights must share exact landing elevation & contiguous footprint
      const htFe = (cityBp.fireEscapes || []).filter((fe) => fe.lotId === ht.id).sort((a, b) => (a.fromFloor || 0) - (b.fromFloor || 0));
      if (htFe.length !== 5) {
        heroTowerFireEscapeGapCount++;
      } else {
        for (let fi = 0; fi < htFe.length - 1; fi++) {
          const a = htFe[fi], b = htFe[fi + 1];
          if (Math.abs((a.topY || 0) - (b.baseY || 0)) > 0.5) heroTowerFireEscapeGapCount++;
          if (!a.highLanding || !b.lowLanding ||
              Math.abs(a.highLanding.x - b.lowLanding.x) > 0.5 ||
              Math.abs(a.highLanding.y - b.lowLanding.y) > 0.5 ||
              Math.abs(a.highLanding.w - b.lowLanding.w) > 0.5 ||
              Math.abs(a.highLanding.h - b.lowLanding.h) > 0.5) {
            heroTowerFireEscapeGapCount++;
          }
        }
      }
    }
    for (const hp of heroParks) {
      const r = hp.rect;
      if (!r) continue;
      // No road edges/lanes bisecting Hero Park interior
      for (const [a, b] of cityBp.patrolEdges || []) {
        const na = pNodes[a];
        const nb = pNodes[b];
        if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
        const mx = (na.x + nb.x) * 0.5;
        const my = (na.y + nb.y) * 0.5;
        if (mx > r.x + 10 && mx < r.x + r.w - 10 && my > r.y + 10 && my < r.y + r.h - 10) {
          parkRoadStubViolations++;
        }
      }
      // No degree-1 dead-end active road node adjacent to Hero Park perimeter
      for (let ni = 0; ni < pNodes.length; ni++) {
        const pn = pNodes[ni];
        if (!pn || pn.kind !== "road") continue;
        if (pn.x >= r.x - rw && pn.x <= r.x + r.w + rw && pn.y >= r.y - rw && pn.y <= r.y + r.h + rw) {
          if ((pNodeAdjDeg.get(ni) || 0) < 2) parkRoadStubViolations++;
        }
      }
      // Zero clerks inside Hero Park
      for (const civ of cityBp.civilians || []) {
        if (civ.lotId === hp.id || (civ.x >= r.x && civ.x <= r.x + r.w && civ.y >= r.y && civ.y <= r.y + r.h)) {
          parkClerkCount++;
        }
      }
      // Park ATM & vending_machine collider registration + non-overlap + clear of jogger loop waypoints
      const parkInteractables = (cityBp.props || []).filter(
        (pr) => pr.lotId === hp.id && (pr.kind === "vending_machine" || pr.kind === "park_atm")
      );
      const specMap = config.PROP_COLLIDER_SPECS || {};
      const swAll = cityBp.sidewalkNodes || [];
      const joggerLoop = cityBp.parkJoggerLoop || [];
      for (const pi of parkInteractables) {
        if (!specMap[pi.kind]) {
          parkInteractableClearanceViolations++;
          continue;
        }
        for (let wi = 0; wi < allWalls.length; wi++) {
          const w = allWalls[wi];
          if (w.shape === "diagonal") continue;
          if (w.kind === "prop_collider" && w.propId === pi.id) continue;
          if (pi.x < w.x + w.w && pi.x + (pi.w || 20) > w.x && pi.y < w.y + w.h && pi.y + (pi.h || 20) > w.y) {
            parkInteractableClearanceViolations++;
            break;
          }
        }
        const icx = pi.x + (pi.w || 20) * 0.5;
        const icy = pi.y + (pi.h || 20) * 0.5;
        for (let ji = 0; ji < joggerLoop.length; ji++) {
          const jn = swAll[joggerLoop[ji]];
          if (jn && Math.hypot(icx - jn.x, icy - jn.y) < 24) {
            parkInteractableClearanceViolations++;
            break;
          }
        }
      }
    }
    const districtTrackedTargetFailures = activeTT
      ? ((trackedTargetSpawned && (cityBp.lots || []).some((l) => l.archetypeKey === activeTT && validDistricts.has(l.district))) ? 0 : 1)
      : 0;
    const hideoutBp = blueprint.buildHideoutBlueprint(activeSeed || "48219", save.hideoutUpgrades);
    const hideoutRunState = sim.createRunState(hideoutBp, save);
    const resLots = (cityBp.lots || []).filter((l) => l.type === "residential_home");
    const resLotIds = new Set(resLots.map((l) => l.id));
    const inResBuilding = (x, y) => {
      for (let i = 0; i < resLots.length; i++) {
        const l = resLots[i];
        const parts = Array.isArray(l.buildingParts) && l.buildingParts.length
          ? l.buildingParts
          : [l.buildingRect, l.extraRect].filter(Boolean);
        for (let j = 0; j < parts.length; j++) {
          const br = parts[j];
          if (br && x >= br.x && x <= br.x + br.w && y >= br.y && y <= br.y + br.h) return true;
        }
      }
      return false;
    };
    let roamingCivColliderOverlaps = 0;
    for (const rc of checkRunState.roamingCivs || []) {
      const rRad = rc.radius || 12;
      for (let i = 0; i < allWalls.length; i++) {
        const w = allWalls[i];
        if (w.shape === "diagonal") continue;
        if (circleHitsRectInv(rc.x, rc.y, rRad, w)) roamingCivColliderOverlaps++;
      }
    }
    let residentialInteriorNpcCount = 0;
    for (const c of cityBp.civilians || []) {
      if ((c.lotId && resLotIds.has(c.lotId)) || inResBuilding(c.x, c.y)) residentialInteriorNpcCount++;
    }
    for (const c of checkRunState.civilians || []) {
      if ((c.lotId && resLotIds.has(c.lotId)) || inResBuilding(c.x, c.y)) residentialInteriorNpcCount++;
    }
    for (const rc of checkRunState.roamingCivs || []) {
      if (inResBuilding(rc.x, rc.y)) residentialInteriorNpcCount++;
    }
    for (const a of cityBp.shopBrowseAnchors || []) {
      if ((a.lotId && resLotIds.has(a.lotId)) || inResBuilding(a.x, a.y)) residentialInteriorNpcCount++;
    }
    // Priority 5A invariants: police replacement counts, roadLaneGraph, cruiser spawn clearance & draw calls
    const footCopCount = (checkRunState.cops || []).length;
    const cruiserCount = (checkRunState.cruisers || []).length;
    const totalPoliceCount = footCopCount + cruiserCount;
    const expectedCruisers = (cityBp.world && cityBp.world.cruiserCount) || 0;
    const expectedTotalPolice = (tuning.startingCops || 3) + ((cityBp.world && cityBp.world.copDelta) || 0);
    const expectedFootCops = expectedTotalPolice - expectedCruisers;
    const policeCountsOk =
      footCopCount === expectedFootCops &&
      cruiserCount === expectedCruisers &&
      totalPoliceCount === expectedTotalPolice;
    const rlg = cityBp.roadLaneGraph;
    const roadLaneGraphNodes = (rlg && rlg.nodes && rlg.nodes.length) || 0;
    const roadLaneGraphEdges = (rlg && rlg.edges && rlg.edges.length) || 0;
    const roadLaneGraphConnected = Boolean(rlg && rlg.stronglyConnected);
    const cruiserSpawnsArr = cityBp.cruiserSpawns || [];
    const obbHitsRectInv = (cx, cy, ang, hL, hW, rect) => {
      const fx = Math.cos(ang), fy = Math.sin(ang), rx = -fy, ry = fx;
      const rcx = rect.x + (rect.w || 0) * 0.5;
      const rcy = rect.y + (rect.h || 0) * 0.5;
      const rhx = (rect.w || 0) * 0.5;
      const rhy = (rect.h || 0) * 0.5;
      const dx = rcx - cx, dy = rcy - cy;
      if (Math.abs(dx) > rhx + Math.abs(fx) * hL + Math.abs(rx) * hW) return false;
      if (Math.abs(dy) > rhy + Math.abs(fy) * hL + Math.abs(ry) * hW) return false;
      if (Math.abs(dx * fx + dy * fy) > hL + Math.abs(fx) * rhx + Math.abs(fy) * rhy) return false;
      if (Math.abs(dx * rx + dy * ry) > hW + Math.abs(rx) * rhx + Math.abs(ry) * rhy) return false;
      return true;
    };
    const cruiserObs = [];
    for (const pr of cityBp.props || []) {
      if (pr.kind === "van") cruiserObs.push({ x: pr.x, y: pr.y, w: pr.w || 156, h: pr.h || 66 });
      else if (config.getPropColliderRect) {
        const sr = config.getPropColliderRect(pr);
        if (sr) cruiserObs.push(sr);
      }
    }
    const cruiserCwRects = (cityBp.crosswalks || []).map((cw) => cw.rect || cw);
    let cruiserSpawnClearanceViolations = 0;
    for (const cs of cruiserSpawnsArr) {
      for (const w of allWalls) {
        if (w.shape === "diagonal") continue;
        if (obbHitsRectInv(cs.x, cs.y, cs.angle, 72, 31, w)) cruiserSpawnClearanceViolations++;
      }
      for (const ob of cruiserObs) {
        if (obbHitsRectInv(cs.x, cs.y, cs.angle, 72, 31, ob)) cruiserSpawnClearanceViolations++;
      }
      for (const cr of cruiserCwRects) {
        if (obbHitsRectInv(cs.x, cs.y, cs.angle, 72, 31, cr)) cruiserSpawnClearanceViolations++;
      }
    }
    const decalStats = window.TF.LAST_DECAL_STATS || {};
    // Multi-story invariants
    const lotByIdMs = new Map((cityBp.lots || []).map((l) => [l.id, l]));
    const upperFloorLots = (cityBp.lots || []).filter((l) => l.hasUpperFloor).length;
    const fireEscapeList = cityBp.fireEscapes || [];
    const fireEscapeCount = fireEscapeList.length;
    const skylineFillerCount = (cityBp.skylineFillers || []).length;
    let fireEscapeRoadOverlaps = 0;
    for (const fe of fireEscapeList) {
      for (const rd of roads) {
        if (fe.x < rd.x + rd.w && fe.x + fe.w > rd.x && fe.y < rd.y + rd.h && fe.y + fe.h > rd.y) {
          fireEscapeRoadOverlaps++;
        }
      }
    }
    let upperFloorOrphanAnchors = 0;
    const inRectMs = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    for (const l of (cityBp.lootSockets || []).filter((x) => x.floor === 1)) {
      const lot = lotByIdMs.get(l.lotId);
      if (!lot || !lot.upperFloorRect || !inRectMs(l.x, l.y, lot.upperFloorRect)) upperFloorOrphanAnchors++;
    }
    for (const sf of (cityBp.safes || []).filter((x) => x.floor === 1)) {
      const lot = lotByIdMs.get(sf.lotId);
      if (!lot || !lot.upperFloorRect || !inRectMs(sf.cx, sf.cy, lot.upperFloorRect)) upperFloorOrphanAnchors++;
    }
    for (const sr of (cityBp.searchables || []).filter((x) => x.floor === 1)) {
      const lot = lotByIdMs.get(sr.lotId);
      if (!lot || !lot.upperFloorRect || !inRectMs(sr.cx, sr.cy, lot.upperFloorRect)) upperFloorOrphanAnchors++;
    }
    let stairwellDoorwayViolations = 0;
    let missingUpperWalls = 0;
    let stairwellPropOverlaps = 0;
    let stairwellWallClearanceViolations = 0;
    let fireEscapeDoorGapCount = 0;
    const stairwellPartitionsRemaining = 0;
    const ovMs = (a, b, pad = 0) => a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
    const blockPropsMs = new Set(["desk", "display_unit", "filler_furniture", "dining_table", "dining_booth", "counter", "shelf"]);
    const blockWallsMs = new Set(["building", "interior", "vault", "counter", "window", "pillar", "prop_collider"]);
    for (const lot of cityBp.lots || []) {
      if (!lot.hasUpperFloor || !lot.upperFloorRect) continue;
      const uw = (cityBp.upperWalls || []).filter((w) => w.lotId === lot.id && w.kind === "building" && !w.isLintel);
      const ur = lot.upperFloorRect;
      const hasN = uw.some((w) => Math.abs(w.y - ur.y) < 3);
      const hasS = uw.some((w) => Math.abs((w.y + w.h) - (ur.y + ur.h)) < 3);
      const hasW = uw.some((w) => Math.abs(w.x - ur.x) < 3);
      const hasE = uw.some((w) => Math.abs((w.x + w.w) - (ur.x + ur.w)) < 3);
      if (!hasN || !hasS || !hasW || !hasE) missingUpperWalls++;
    }
    let missingDoorLintelCount = 0;
    for (const ld of cityBp.lockedDoors || []) {
      if (!ld.isExterior) continue;
      const lot = lotByIdMs.get(ld.lotId);
      const cx = ld.x + ld.w / 2;
      const cy = ld.y + ld.h / 2;
      const hasDoor = lot && (lot.doors || []).some((d) => Math.hypot(d.x - cx, d.y - cy) < 20);
      if (!hasDoor) missingDoorLintelCount++;
    }
    for (const fe of fireEscapeList) {
      const ud = fe.upperDoor;
      const lot = lotByIdMs.get(fe.lotId);
      const storyH = (lot && lot.storyHeight) || 92;
      const dH = (ud && ud.doorH) || 78;
      const curbHInv = (window.TF.config && window.TF.config.TUNING && window.TF.config.TUNING.sidewalkCurbHeight) || 0;
      const topY = ud && ud.baseY != null ? ud.baseY : (fe.topY != null ? fe.topY : (curbHInv + storyH));
      const hasLintel = ud && (cityBp.upperWalls || []).some((w) => {
        if (w.lotId !== fe.lotId || !w.isLintel) return false;
        const coverW = w.x <= ud.x + 1 && (w.x + w.w) >= (ud.x + ud.w - 1) && w.y <= ud.y + 1 && (w.y + w.h) >= (ud.y + ud.h - 1);
        const expectedLintelH = storyH - dH;
        const coverH = expectedLintelH <= 1 || (w.height != null && w.height >= expectedLintelH - 1 && Math.abs((w.baseY != null ? w.baseY : topY + dH) - (topY + dH)) < 2);
        return coverW && coverH;
      });
      if (!hasLintel) {
        fireEscapeDoorGapCount++;
        missingDoorLintelCount++;
      }
    }
    let concaveExteriorWallMatMismatches = 0;
    for (const lot of cityBp.lots || []) {
      if (!lot.isIndoor) continue;
      const rects = Array.isArray(lot.buildingParts) && lot.buildingParts.length
        ? lot.buildingParts
        : [lot.buildingRect, lot.extraRect].filter(Boolean);
      if (rects.length < 2) continue;
      const ptInAny = (px, py) => rects.some((o) => px > o.x + 0.5 && px < o.x + o.w - 0.5 && py > o.y + 0.5 && py < o.y + o.h - 0.5);
      for (const w of cityBp.walls || []) {
        if (w.kind !== "building" && w.kind !== "window") continue;
        const midX = w.x + w.w * 0.5;
        const midZ = w.y + w.h * 0.5;
        const belongs = w.lotId === lot.id || rects.some((b) => midX >= b.x - 4 && midX <= b.x + b.w + 4 && midZ >= b.y - 4 && midZ <= b.y + b.h + 4);
        if (!belongs) continue;
        let isN = !ptInAny(midX, w.y - 4) && ptInAny(midX, w.y + w.h + 4);
        let isS = !ptInAny(midX, w.y + w.h + 4) && ptInAny(midX, w.y - 4);
        let isW = !ptInAny(w.x - 4, midZ) && ptInAny(w.x + w.w + 4, midZ);
        let isE = !ptInAny(w.x + w.w + 4, midZ) && ptInAny(w.x - 4, midZ);
        for (const rr of rects) {
          const ox = w.x + w.w > rr.x - 2 && w.x < rr.x + rr.w + 2;
          const oz = w.y + w.h > rr.y - 2 && w.y < rr.y + rr.h + 2;
          if (ox && Math.abs(w.y - rr.y) < 1.5 && !ptInAny(midX, rr.y - 4)) isN = true;
          if (ox && Math.abs(w.y + w.h - (rr.y + rr.h)) < 1.5 && !ptInAny(midX, rr.y + rr.h + 4)) isS = true;
          if (oz && Math.abs(w.x - rr.x) < 1.5 && !ptInAny(rr.x - 4, midZ)) isW = true;
          if (oz && Math.abs(w.x + w.w - (rr.x + rr.w)) < 1.5 && !ptInAny(rr.x + rr.w + 4, midZ)) isE = true;
        }
        if (w.w >= w.h) {
          const xs = [w.x + Math.min(4, w.w * 0.25), midX, w.x + w.w - Math.min(4, w.w * 0.25)];
          const nOut = xs.map((px) => !ptInAny(px, w.y - 4));
          const sOut = xs.map((px) => !ptInAny(px, w.y + w.h + 4));
          if (nOut.some((v) => v) && nOut.some((v) => !v)) concaveExteriorWallMatMismatches++;
          else if (sOut.some((v) => v) && sOut.some((v) => !v)) concaveExteriorWallMatMismatches++;
          else if (xs.some((px) => !ptInAny(px, w.y - 4) && ptInAny(px, w.y + w.h + 4)) && !isN) concaveExteriorWallMatMismatches++;
          else if (xs.some((px) => !ptInAny(px, w.y + w.h + 4) && ptInAny(px, w.y - 4)) && !isS) concaveExteriorWallMatMismatches++;
        } else {
          const ys = [w.y + Math.min(4, w.h * 0.25), midZ, w.y + w.h - Math.min(4, w.h * 0.25)];
          const wOut = ys.map((py) => !ptInAny(w.x - 4, py));
          const eOut = ys.map((py) => !ptInAny(w.x + w.w + 4, py));
          if (wOut.some((v) => v) && wOut.some((v) => !v)) concaveExteriorWallMatMismatches++;
          else if (eOut.some((v) => v) && eOut.some((v) => !v)) concaveExteriorWallMatMismatches++;
          else if (ys.some((py) => !ptInAny(w.x - 4, py) && ptInAny(w.x + w.w + 4, py)) && !isW) concaveExteriorWallMatMismatches++;
          else if (ys.some((py) => !ptInAny(w.x + w.w + 4, py) && ptInAny(w.x - 4, py)) && !isE) concaveExteriorWallMatMismatches++;
        }
      }
    }
    let fireEscapeLandingOverlapCount = 0;
    let fireEscapeDisplayWindowViolations = 0;
    const inv1fWindows = (cityBp.walls || []).filter((w) => w.kind === "window");
    for (const fe of fireEscapeList) {
      const ll = fe.lowLanding;
      const fl = fe.flight;
      const hl = fe.highLanding;
      if (ll && fl && ovMs(ll, fl, 0)) fireEscapeLandingOverlapCount++;
      if (fl && hl && ovMs(fl, hl, 0)) fireEscapeLandingOverlapCount++;
      if (ll && hl && ovMs(ll, hl, 0)) fireEscapeLandingOverlapCount++;
      const wx0 = fe.x - (fe.side === "E" ? 12 : 0);
      const wx1 = fe.x + fe.w + (fe.side === "W" ? 12 : 0);
      const wy0 = fe.y - (fe.side === "S" ? 12 : 0);
      const wy1 = fe.y + fe.h + (fe.side === "N" ? 12 : 0);
      for (const w of inv1fWindows) {
        if (w.lotId && fe.lotId && w.lotId !== fe.lotId) continue;
        if (wx0 < w.x + w.w && wx1 > w.x && wy0 < w.y + w.h && wy1 > w.y) {
          fireEscapeDisplayWindowViolations++;
        }
      }
    }
    let fillerHeightViolations = 0;
    for (const sf of cityBp.skylineFillers || []) {
      if (sf.baseFloorHeight != null && sf.height < sf.baseFloorHeight) fillerHeightViolations++;
    }
    let hiddenUpperContainerCount = 0;
    const upperPropsInv = (cityBp.props || []).filter((pr) => pr.floor === 1);
    for (const sf of (cityBp.safes || []).filter((x) => x.floor === 1)) {
      if (!upperPropsInv.some((p) => p.kind === "locked_safe" && p.id === sf.id)) hiddenUpperContainerCount++;
    }
    for (const sr of (cityBp.searchables || []).filter((x) => x.floor === 1)) {
      if (!upperPropsInv.some((p) => p.searchableId === sr.id && p.kind === "desk")) hiddenUpperContainerCount++;
    }
    for (const ls of (cityBp.lootSockets || []).filter((x) => x.floor === 1)) {
      if (!upperPropsInv.some((p) => (p.kind === "desk" || p.kind === "display_unit") && inRectMs(ls.x, ls.y, p))) hiddenUpperContainerCount++;
    }
    let maxStories = 0;
    const storyDistributionByTier = {
      1: { 1: 0, 2: 0, 3: 0, 4: 0 },
      2: { 1: 0, 2: 0, 3: 0, 4: 0 },
      3: { 1: 0, 2: 0, 3: 0, 4: 0 }
    };
    for (const lot of cityBp.lots || []) {
      if (!lot.isIndoor || lot.type === "gas_station" || lot.type === "residential_home" || lot.type === "park") continue;
      const bt = lot.buildingTier || 1;
      const ts = lot.totalStories || 1;
      if (ts > maxStories) maxStories = ts;
      if (storyDistributionByTier[bt] && storyDistributionByTier[bt][ts] != null) {
        storyDistributionByTier[bt][ts]++;
      }
    }
    for (const sw of cityBp.stairwells || []) {
      if (sw.kind !== "interior_stair") continue;
      for (const ld of cityBp.lockedDoors || []) {
        if (ld.lotId === sw.lotId && sw.x < ld.x + ld.w + 4 && sw.x + sw.w + 4 > ld.x && sw.y < ld.y + ld.h + 4 && sw.y + sw.h + 4 > ld.y) {
          stairwellDoorwayViolations++;
        }
      }
      const floor0Regions = [sw, sw.bottomApron].filter(Boolean);
      const floor1Regions = [sw, sw.topApron].filter(Boolean);
      for (const pr of cityBp.props || []) {
        if (pr.lotId !== sw.lotId || !blockPropsMs.has(pr.kind)) continue;
        const pRect = { x: pr.x, y: pr.y, w: pr.w || 18, h: pr.h || 18 };
        const regs = pr.floor === 1 ? floor1Regions : floor0Regions;
        for (const reg of regs) {
          if (ovMs(reg, pRect, 0)) stairwellPropOverlaps++;
        }
      }
      const regions = [sw, sw.bottomApron, sw.topApron].filter(Boolean);
      for (const reg of regions) {
        for (const w of cityBp.walls || []) {
          if (!blockWallsMs.has(w.kind)) continue;
          const pad = w.kind === "window" ? 22 : 0;
          if (ovMs(reg, w, pad)) stairwellWallClearanceViolations++;
        }
      }
    }
    let counterBackAisleViolations = 0;
    let clerkCounterAlignmentViolations = 0;
    let stairwellSlabOverlapCount = 0;
    const clerkRolesInv = new Set(["teller", "clerk", "jeweler", "pawnbroker", "attendant", "barista_clerk", "attendant_clerk", "liquor_clerk"]);
    const structWallKindsInv = new Set(["building", "interior", "vault", "window"]);
    const mainDesksInv = (cityBp.props || []).filter((p) => p.kind === "desk" && p.floor !== 1 && p.counterRole !== "wing");
    for (const civ of cityBp.civilians || []) {
      if (!clerkRolesInv.has(civ.role)) continue;
      const lotDesks = mainDesksInv.filter((d) => d.lotId === civ.lotId);
      if (!lotDesks.length) continue;
      let bestD = null, bestDist = Infinity;
      for (const d of lotDesks) {
        const nx = Math.max(d.x, Math.min(civ.x, d.x + d.w));
        const ny = Math.max(d.y, Math.min(civ.y, d.y + d.h));
        const dist = Math.hypot(civ.x - nx, civ.y - ny);
        if (dist < bestDist) { bestDist = dist; bestD = d; }
      }
      if (!bestD || bestDist > 48) { clerkCounterAlignmentViolations++; continue; }
      const dcx = bestD.x + bestD.w * 0.5, dcy = bestD.y + bestD.h * 0.5;
      const isH = bestD.w >= bestD.h;
      const staffDir = isH ? (civ.y <= dcy ? -1 : 1) : (civ.x <= dcx ? -1 : 1);
      const custNormX = isH ? 0 : -staffDir;
      const custNormY = isH ? -staffDir : 0;
      const dotNorm = Math.cos(civ.facing || 0) * custNormX + Math.sin(civ.facing || 0) * custNormY;
      if (dotNorm < 0.7) clerkCounterAlignmentViolations++;
      const roomForD = (cityBp.rooms || []).find((r) => r.lotId === civ.lotId && dcx >= r.x - 4 && dcx <= r.x + r.w + 4 && dcy >= r.y - 4 && dcy <= r.y + r.h + 4);
      const sideGapInv = (dir) => {
        let g = Infinity;
        if (roomForD) {
          if (isH) g = Math.min(g, dir < 0 ? (bestD.y - roomForD.y) : ((roomForD.y + roomForD.h) - (bestD.y + bestD.h)));
          else g = Math.min(g, dir < 0 ? (bestD.x - roomForD.x) : ((roomForD.x + roomForD.w) - (bestD.x + bestD.w)));
        }
        for (const w of cityBp.walls || []) {
          if (!structWallKindsInv.has(w.kind)) continue;
          if (isH) {
            if (w.x < bestD.x + bestD.w - 2 && w.x + w.w > bestD.x + 2) {
              if (dir < 0 && w.y + w.h <= bestD.y + 1) g = Math.min(g, bestD.y - (w.y + w.h));
              if (dir > 0 && w.y >= bestD.y + bestD.h - 1) g = Math.min(g, w.y - (bestD.y + bestD.h));
            }
          } else {
            if (w.y < bestD.y + bestD.h - 2 && w.y + w.h > bestD.y + 2) {
              if (dir < 0 && w.x + w.w <= bestD.x + 1) g = Math.min(g, bestD.x - (w.x + w.w));
              if (dir > 0 && w.x >= bestD.x + bestD.w - 1) g = Math.min(g, w.x - (bestD.x + bestD.w));
            }
          }
        }
        return g;
      };
      const staffGap = sideGapInv(staffDir);
      const frontGap = sideGapInv(-staffDir);
      if (staffGap < 28) counterBackAisleViolations++;
      if (frontGap < staffGap - 16 && frontGap < 80) clerkCounterAlignmentViolations++;
    }
    for (const sw of cityBp.stairwells || []) {
      if (sw.kind !== "interior_stair") continue;
      const lot = lotByIdMs.get(sw.lotId);
      const ur = lot && lot.upperFloorRect;
      if (!ur || sw.w < 12 || sw.h < 12 || sw.x < ur.x + 15 || sw.x + sw.w > ur.x + ur.w - 15 || sw.y < ur.y + 15 || sw.y + sw.h > ur.y + ur.h - 15) {
        stairwellSlabOverlapCount++;
      }
    }
    let stairwellInvisibleFloorCount = 0;
    let roofIndoorSnapViolations = 0;
    let roofSlabMissingCount = 0;
    let ceilingLosLeakCount = 0;
    let roofVisibilityFloorViolations = 0;
    if (sim && sim.getSupportElevationAt) {
      const curbHInv = (tuning && tuning.sidewalkCurbHeight) || 4;
      const nearAnySw = (px, py, pad) => (cityBp.stairwells || []).some((s) =>
        px >= s.x - pad && px <= s.x + s.w + pad && py >= s.y - pad && py <= s.y + s.h + pad
      );
      if (sim.getRoofSlabs && sim.getRoofFloorIndex) {
        for (const rs of sim.getRoofSlabs(cityBp)) {
          const rf = sim.getRoofFloorIndex({ y: rs.topY, kind: rs.kind, storyHeight: rs.storyHeight }, cityBp);
          if (rs.kind === "roof_1f" && rf !== 1) roofVisibilityFloorViolations++;
          if (rs.kind === "roof_2f" && rf !== 2) roofVisibilityFloorViolations++;
          if (rs.kind === "roof_filler" && rf < 2) roofVisibilityFloorViolations++;
          if (rs.kind === "roof_1f" && sim.hasFloorAwareLOS) {
            const rcx = rs.x + rs.w * 0.5;
            const rcy = rs.y + rs.h * 0.5;
            if (!nearAnySw(rcx, rcy, 40) && sim.hasFloorAwareLOS(cityBp, rcx, rcy, 0, rcx, rcy, 1, cityBp.walls, [], [])) {
              ceilingLosLeakCount++;
            }
          }
        }
      }
      if (sim.hasFloorAwareLOS) {
        for (const lot of cityBp.lots || []) {
          const ur = lot && lot.hasUpperFloor && lot.upperFloorRect;
          if (!ur) continue;
          let tx = ur.x + ur.w * 0.5;
          let ty = ur.y + ur.h * 0.5;
          if (nearAnySw(tx, ty, 40)) {
            tx = ur.x + 28;
            ty = ur.y + 28;
          }
          if (!nearAnySw(tx, ty, 40)) {
            if (sim.hasFloorAwareLOS(cityBp, tx, ty, 0, tx, ty, 1, cityBp.walls, [], [])) ceilingLosLeakCount++;
            if (sim.hasFloorAwareLOS(cityBp, tx, ty, 1, tx, ty, 2, cityBp.walls, [], [])) ceilingLosLeakCount++;
          }
        }
      }
      for (const sw of cityBp.stairwells || []) {
        if (sw.kind !== "interior_stair") continue;
        const sup = sim.getSupportElevationAt(cityBp, sw.x + sw.w * 0.5, sw.y + sw.h * 0.5, sw.topY, 12, sw, 1);
        if (sup.y >= sw.topY - 10) stairwellInvisibleFloorCount++;
      }
      for (const lot of cityBp.lots || []) {
        if (!lot || !lot.isIndoor || lot.type === "hideout_tent") continue;
        const parts = Array.isArray(lot.buildingParts) && lot.buildingParts.length
          ? lot.buildingParts
          : [lot.buildingRect, lot.extraRect].filter(Boolean);
        const storyHInv = lot.storyHeight || (lot.type === "residential_home" ? 78 : (lot.type === "bank" || (lot.tileCount || 1) >= 2 || (lot.spanW || 1) > 1 || (lot.spanH || 1) > 1) ? 112 : 92);
        const ur0 = lot.hasUpperFloor && lot.upperFloorRect;
        for (const br of parts) {
          if (!br) continue;
          const isUpperPart = Boolean(ur0 && Math.abs(br.x - ur0.x) < 1 && Math.abs(br.y - ur0.y) < 1 && Math.abs(br.w - ur0.w) < 1 && Math.abs(br.h - ur0.h) < 1);
          const cx = br.x + br.w * 0.5;
          const cy = br.y + br.h * 0.5;
          // 1F indoor max jump apex must never snap onto a roof
          const sup1f = sim.getSupportElevationAt(cityBp, cx, cy, curbHInv + 49.97, 12, null, 0);
          if (sup1f.y >= curbHInv + 60) roofIndoorSnapViolations++;
          if (isUpperPart) {
            // 2F indoor max jump apex outside interior stairwell must stay on 2F slab
            let testX = cx;
            let testY = cy;
            const swLot = (cityBp.stairwells || []).find((s) => s.lotId === lot.id && s.kind === "interior_stair");
            if (swLot && testX >= swLot.x - 16 && testX <= swLot.x + swLot.w + 16 && testY >= swLot.y - 16 && testY <= swLot.y + swLot.h + 16) {
              testX = (br.x + 24 < swLot.x - 16) ? (br.x + 24) : (br.x + br.w - 24);
              testY = br.y + 24;
            }
            const sup2f = sim.getSupportElevationAt(cityBp, testX, testY, curbHInv + storyHInv + 49.97, 12, null, 1);
            if (Math.abs(sup2f.y - (curbHInv + storyHInv)) > 1.0) roofIndoorSnapViolations++;
          } else if (lot.type !== "residential_home") {
            // 1F-only building part must have walkable roof slab matching rendered height (curbH + storyH + 8)
            const expectedRoofY = curbHInv + storyHInv + 8;
            const hasFillerOver = (cityBp.skylineFillers || []).some((sf) =>
              cx >= sf.x && cx <= sf.x + sf.w && cy >= sf.y && cy <= sf.y + sf.h
            );
            if (!hasFillerOver) {
              const supRoof = sim.getSupportElevationAt(cityBp, cx, cy, expectedRoofY + 2, 12, null, 0);
              if (Math.abs(supRoof.y - expectedRoofY) > 1.0) roofSlabMissingCount++;
            }
          }
        }
      }
    }
    let malformedUpperWindowCount = 0;
    let crossFloorLosLeakCount = 0;
    const uWinArr = cityBp.upperWindows || [];
    const uWallSills = new Set((cityBp.upperWalls || []).filter((w) => w.isWindowSill && w.upperWindowId).map((w) => w.upperWindowId));
    for (const uw of uWinArr) {
      if (!uw || !uw.id || !uw.lotId || !uw.side || uw.broken !== false || !uWallSills.has(uw.id)) {
        malformedUpperWindowCount++;
      } else if (sim && sim.hasFloorAwareLOS) {
        const cx = uw.x + uw.w * 0.5;
        const cy = uw.y + uw.h * 0.5;
        const prevBroken = uw.broken;
        uw.broken = true;
        const dx = uw.side === "E" ? 18 : uw.side === "W" ? -18 : 0;
        const dy = uw.side === "S" ? 18 : uw.side === "N" ? -18 : 0;
        const nearStair = sim.isNearFloorTransition && (sim.isNearFloorTransition(cityBp, cx - dx, cy - dy, 72) || sim.isNearFloorTransition(cityBp, cx + dx, cy + dy, 72));
        if (!nearStair && sim.hasFloorAwareLOS(cityBp, cx - dx, cy - dy, 1, cx + dx, cy + dy, 0, cityBp.walls, [], [])) {
          crossFloorLosLeakCount++;
        }
        uw.broken = prevBroken;
      }
    }
    const upperWindowDataValid = malformedUpperWindowCount === 0 && crossFloorLosLeakCount === 0;
    const gearItemsObj = config.GEAR_ITEMS || {};
    const gearRegistryValid =
      Boolean(gearItemsObj.waist_pouch && gearItemsObj.waist_pouch.concealBonus === 1) &&
      Boolean(gearItemsObj.false_bottom_satchel && gearItemsObj.false_bottom_satchel.concealBonus === 2) &&
      config.canEquipGearItem(["waist_pouch"], 2, "waist_pouch") === false &&
      config.getEffectiveConcealLimit({ concealment: 0 }, ["waist_pouch", "false_bottom_satchel"]) === 5;
    const concDef = (config.UPGRADES || []).find((u) => u.id === "concealment");
    const concealmentTreeValid = Boolean(
      concDef &&
      concDef.maxLevel === 4 &&
      config.baseConcealLimit({ concealment: 0 }) === 2 &&
      config.baseConcealLimit({ concealment: 4 }) === 6 &&
      config.upgradeCost(concDef, 0) === 750 &&
      config.upgradeCost(concDef, 1) === 2000 &&
      config.upgradeCost(concDef, 2) === 4500 &&
      config.upgradeCost(concDef, 3) === 9000
    );
    const validZones = new Set(["public", "restricted", "high_security"]);
    const zoneClassifierValid = Boolean(
      sim && sim.getZoneTierAt &&
      validZones.has(sim.getZoneTierAt(cityBp, 20, 20, 0)) &&
      (() => {
        const ul = (cityBp.lots || []).find((l) => l.hasUpperFloor && l.upperFloorRect);
        return !ul || sim.getZoneTierAt(cityBp, ul.upperFloorRect.x + 40, ul.upperFloorRect.y + 40, 1) === "restricted";
      })() &&
      (() => {
        const vl = (cityBp.rooms || []).find((r) => r.kind === "vault");
        return !vl || sim.getZoneTierAt(cityBp, vl.x + vl.w * 0.5, vl.y + vl.h * 0.5, 0) === "high_security";
      })()
    );
    return {
      upperFloorLots,
      upperWindowDataValid,
      malformedUpperWindowCount,
      crossFloorLosLeakCount,
      gearRegistryValid,
      concealmentTreeValid,
      zoneClassifierValid,
      counterBackAisleViolations,
      clerkCounterAlignmentViolations,
      stairwellSlabOverlapCount,
      stairwellInvisibleFloorCount,
      roofIndoorSnapViolations,
      roofSlabMissingCount,
      ceilingLosLeakCount,
      roofVisibilityFloorViolations,
      fireEscapeCount,
      skylineFillerCount,
      fireEscapeRoadOverlaps,
      upperFloorOrphanAnchors,
      stairwellDoorwayViolations,
      missingUpperWalls,
      stairwellPropOverlaps,
      stairwellWallClearanceViolations,
      fireEscapeDoorGapCount,
      missingDoorLintelCount,
      concaveExteriorWallMatMismatches,
      fireEscapeLandingOverlapCount,
      fireEscapeDisplayWindowViolations,
      fillerHeightViolations,
      hiddenUpperContainerCount,
      maxStories,
      storyDistributionByTier,
      stairwellPartitionsRemaining,
      copCount: footCopCount,
      footCopCount,
      cruiserCount,
      totalPoliceCount,
      expectedFootCops,
      expectedCruisers,
      expectedTotalPolice,
      policeCountsOk,
      hideoutCruiserCount: (hideoutRunState.cruisers || []).length,
      roadWidth: cityBp.world && cityBp.world.roadWidth,
      sidewalkCurbHeight: tuning.sidewalkCurbHeight,
      roadLaneGraphNodes,
      roadLaneGraphEdges,
      roadLaneGraphConnected,
      cruiserSpawnCount: cruiserSpawnsArr.length,
      cruiserSpawnClearanceViolations,
      cruiserDrawCalls: window.TF.LAST_CRUISER_DRAW_CALLS || 7,
      avModes: AV_MODES.slice(),
      roamingCivSpawnCount: (cityBp.roamingCivSpawns || []).length,
      roamingCivCount: (checkRunState.roamingCivs || []).length,
      shopBrowseAnchorCount: (cityBp.shopBrowseAnchors || []).length,
      roamingCivColliderOverlaps,
      residentialInteriorNpcCount,
      hideoutRoamingCivCount: (hideoutRunState.roamingCivs || []).length,
      avRoleCount: AV_ROLES.length,
      safeCount: (cityBp.safes || []).length,
      searchableCount: (cityBp.searchables || []).length,
      orphanSafeIds,
      orphanSearchableIds,
      invalidKeyArchetypes,
      trackedTargetSpawned,
      heroParkCount,
      smallHeroParkCount,
      heroTowerCount,
      smallMediumHeroTowerCount,
      heroTowerRoadStubViolations,
      t4SafePresenceViolations,
      sealedFloorLeakCount,
      elevatorLinkViolations,
      multiFloorLosLeakCount,
      heroTowerFloatingLintelCount,
      heroTower1fLobbyZoneViolations,
      heroTower1fGhostColliderCount,
      safeBodyElevationViolations,
      heroTowerRoofCutoutMissingCount,
      heroTowerFireEscapeGapCount,
      freeformEmptyBorderViolations,
      parkRoadStubViolations,
      parkClerkCount,
      parkInteractableClearanceViolations,
      districtTrackedTargetFailures,
      districtCounts,
      roadCorridors: roads.length,
      lotRoadOverlaps,
      overlapPairs,
      patrolConnectedComponents,
      isolatedAlleyNodes,
      doorlessIndoorParts,
      emptyDisplayUnits,
      orphanGlassCaseIds,
      displayUnitDeadZoneCount,
      displayUnitStats: {
        total: displayUnits.length,
        wallFlush: displayUnitWallFlush,
        freestanding: displayUnitFreestanding,
        deadZone: displayUnitDeadZoneCount
      },
      propColliderCount,
      uncollidedSolidProps,
      spawnColliderOverlaps,
      fillerWindowBlocks,
      signalIndicators,
      crosswalkCount,
      outerPerimeterCopNodes,
      outerPerimeterCopSpawns,
      counterDoorwayViolations,
      counterOverlaps,
      counterDisplayViolations,
      countertopLootCount,
      counterVariants,
      irregularBuildingCount: irregularBuildings.length,
      irregularBuildings,
      buildingSize: cityBp.world && cityBp.world.buildingSize,
      lotSize: cityBp.world && cityBp.world.lotSize,
      cityWorld: cityBp.world ? { width: cityBp.world.width, height: cityBp.world.height } : null,
      hideoutWorld: { width: hideoutBp.world.width, height: hideoutBp.world.height },
      hideoutOk: hideoutBp.world.width === 1056 && hideoutBp.world.height === 1076,
      decalDrawCalls: decalStats.drawCalls,
      shadowDrawCalls: decalStats.shadowDrawCalls,
      decalsOk: decalStats.drawCalls === 2,
      contactShadowsOk: decalStats.shadowDrawCalls === 1,
      totalDecals: decalStats.totalDecals,
      contactShadows: decalStats.contactShadows
    };
  }

  function positionForSprintPan() {
    const bp = runState && runState.blueprint;
    const p = runState && runState.players && runState.players[0];
    if (!bp || !p) return null;
    const roads = (bp.zones || []).filter((z) => z.kind === "road" && z.w > z.h);
    const road = roads[Math.floor(roads.length / 2)] || roads[0];
    const startX = road ? road.x + Math.min(260, road.w * 0.15) : bp.world.width * 0.25;
    const startY = road ? road.y + road.h * 0.5 : bp.world.height * 0.5;
    p.x = startX;
    p.y = startY;
    p.angle = 0;
    p.vx = 0;
    p.vy = 0;
    syncFpsAnglesFromPlayer();
    fpsPitch = 0;
    if (renderer.setCameraPitch) renderer.setCameraPitch(0);
    return { baseYaw: 0, x: Math.round(startX), y: Math.round(startY), roadY: road ? road.y : null, roadH: road ? road.h : null };
  }

  window.TF.perf = {
    enable() {
      window.TF._perfEnabled = true;
      return true;
    },
    disable() {
      window.TF._perfEnabled = false;
      perfState.sprintPan = null;
      return true;
    },
    reset() {
      perfState.samples.length = 0;
      perfState.warmupRemaining = 0;
      perfState.captureRemaining = 0;
      perfState.onDone = null;
      perfState.sprintPan = null;
    },
    snapshot() {
      return buildPerfSnapshot();
    },
    checkInvariants,
    runScenario(name, frames = 150, warmup = 25) {
      window.TF._perfEnabled = true;
      if (screen !== "playing") {
        startHeistRun(activeSeed || "48219");
      }
      perfState.sprintPan = null;
      perfState.samples.length = 0;
      let jumpInfo = null;
      if (name === "sprint_pan") {
        jumpInfo = positionForSprintPan();
        perfState.sprintPan = {
          baseYaw: jumpInfo ? jumpInfo.baseYaw : 0,
          t: 0,
          amp: 0.75,
          freq: 0.6
        };
      } else {
        jumpInfo = window.TF.debugJump(name);
      }
      return new Promise((resolve) => {
        perfState.warmupRemaining = warmup;
        perfState.captureRemaining = frames;
        perfState.onDone = () => {
          perfState.sprintPan = null;
          const snap = buildPerfSnapshot();
          snap.scenario = name;
          snap.jump = jumpInfo;
          resolve(snap);
        };
      });
    },
    async runAllScenarios(seed = "48219", frames = 150, warmup = 25) {
      window.TF._perfEnabled = true;
      if (screen !== "playing" || activeSeed !== String(seed)) {
        startHeistRun(seed);
      }
      const names = ["street", "alley", "sprint_pan", "vault", "storefront"];
      const scenarios = {};
      for (const n of names) {
        scenarios[n] = await window.TF.perf.runScenario(n, frames, warmup);
      }
      return {
        seed: String(activeSeed),
        viewport: { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio || 1 },
        scenarios,
        invariants: checkInvariants()
      };
    }
  };

  let lastTs = performance.now();
  function frame(ts) {
    requestAnimationFrame(frame);
    const rawDt = (ts - lastTs) / 1000;
    const dt = Math.max(0, Math.min(rawDt, 0.05));
    lastTs = ts;

    if (hudFpsEl && rawDt > 0 && rawDt < 1) {
      fpsFrameCount += 1;
      fpsAccumTime += rawDt;
      if (fpsAccumTime >= 0.25) {
        const fps = Math.round(fpsFrameCount / fpsAccumTime);
        hudFpsEl.textContent = `${fps} FPS`;
        hudFpsEl.style.color = fps >= 50 ? "#34d399" : fps >= 30 ? "#f5b942" : "#f87171";
        fpsFrameCount = 0;
        fpsAccumTime = 0;
      }
    }

    if (assetViewerOpen && renderer && renderer.renderAssetViewer) {
      avFpsFrames += 1;
      avFpsAccum += rawDt > 0 && rawDt < 1 ? rawDt : 0;
      if (avFpsAccum >= 0.35) {
        avLastFps = Math.round(avFpsFrames / avFpsAccum);
        avFpsFrames = 0;
        avFpsAccum = 0;
        if (avTelemetryEl) {
          const perf = renderer.getPerfInfo ? renderer.getPerfInfo() : null;
          const info = perf ? perf.info : { calls: 0, triangles: 0, geometries: 0, textures: 0 };
          const renderMs = perf && perf.timings ? perf.timings.webglRenderMs : 0;
          const summary = {
            fps: avLastFps,
            calls: info.calls,
            tris: info.triangles,
            geos: info.geometries,
            tex: info.textures,
            renderMs: Number(renderMs.toFixed(2)),
            pageErrors: avRuntimeTelemetry.pageErrors.length,
            webglLost: avRuntimeTelemetry.webglContextLost,
            mode: assetViewerState.mode,
            role: assetViewerState.role,
            variantIdx: assetViewerState.variantIdx,
            pose: assetViewerState.pose,
            preset: assetViewerState.cameraPreset
          };
          avTelemetryEl.dataset.telemetry = JSON.stringify(summary);
          avTelemetryEl.textContent = `FPS:${avLastFps} Calls:${info.calls} Tris:${info.triangles} Err:${summary.pageErrors} Lost:${summary.webglLost}`;
        }
      }
      if (!assetViewerState.paused) {
        assetViewerState.timeSec += dt;
        if (assetViewerState.pose === "walk") assetViewerState.phase = (assetViewerState.phase + dt * 5.2) % (Math.PI * 2);
        else if (assetViewerState.pose === "sprint") assetViewerState.phase = (assetViewerState.phase + dt * 8.4) % (Math.PI * 2);
      }
      renderer.renderAssetViewer(assetViewerState, dt);
      return;
    }

    if (!runState) return;

    if ((screen === "playing" || screen === "hideout") && !blueprintModalOpen && !computerModalOpen && !heistSetupModalOpen && !safeModalOpen && !closetModalOpen) {
      if (renderer.setCameraPitch) renderer.setCameraPitch(fpsPitch);
      if (renderer.setPointerLocked) renderer.setPointerLocked(isPointerLocked);

      const worldMouse = runState.placement ? renderer.screenToWorld() : null;
      const _sp = perfState.sprintPan;
      if (_sp && screen === "playing") {
        _sp.t += dt;
        fpsYaw = _sp.baseYaw + Math.sin(_sp.t * _sp.freq) * _sp.amp;
      }

      const input = {
        up: _sp ? true : (keys.has("KeyW") || keys.has("ArrowUp")),
        down: _sp ? false : (keys.has("KeyS") || keys.has("ArrowDown")),
        left: _sp ? false : (keys.has("KeyA") || keys.has("ArrowLeft")),
        right: _sp ? false : (keys.has("KeyD") || keys.has("ArrowRight")),
        sprint: _sp ? true : (keys.has("ShiftLeft") || keys.has("ShiftRight")),
        crouchTogglePressed: _sp ? false : crouchTogglePressed,
        interact: keys.has("KeyE"),
        interactPressed,
        aim: rightMouseDown || keys.has("KeyF"),
        fpsMode: true,
        hasAim: true,
        aimAngle: fpsYaw,
        mouseWorldX: worldMouse ? worldMouse.x : NaN,
        mouseWorldY: worldMouse ? worldMouse.y : NaN,
        placePressed,
        cancelPlacementPressed,
        firePressed,
        smokePressed,
        jumpPressed,
        knockoutPressed
      };
      smokePressed = false;
      jumpPressed = false;
      crouchTogglePressed = false;
      firePressed = false;
      interactPressed = false;
      knockoutPressed = false;
      placePressed = false;
      cancelPlacementPressed = false;

      const _perf = Boolean(window.TF._perfEnabled && screen === "playing");
      const _tSim0 = _perf ? performance.now() : 0;
      if (!freezeAnim) {
        sim.stepSimulation(runState, input, dt);
      } else if (previewAnimMode === "steal" && runState && runState.players && runState.players[0]) {
        runState.players[0].stealAnimActive = true;
        runState.players[0].stealAnimPhase = 1.65;
      } else if (previewAnimMode === "chop" && runState && runState.players && runState.players[0]) {
        runState.players[0].chopAnimTimer = 0.21;
      }
      const _simMs = _perf ? (performance.now() - _tSim0) : 0;
      if (runState.hideoutItemsDirty) {
        runState.hideoutItemsDirty = false;
        save.hideoutItems = config.sanitizeHideoutItems(runState.hideoutItems);
        config.persistSave(save);
        ui.refreshHideout(save);
      }
      if (runState.shedPlacementResult) {
        const res = runState.shedPlacementResult;
        runState.shedPlacementResult = null;
        save.hideoutUpgrades = config.sanitizeHideoutUpgrades(save.hideoutUpgrades);
        save.hideoutUpgrades.shed.placed = Boolean(res.placed);
        save.hideoutUpgrades.shed.x = res.placed ? Math.round(res.x) : 0;
        save.hideoutUpgrades.shed.y = res.placed ? Math.round(res.y) : 0;
        config.persistSave(save);
        rebuildHideoutInPlace();
        ui.refreshHideout(save);
        ui.updateHUD(runState, save, activeSeed);
      }
      if (runState.players[0].toolBeltDirty) {
        runState.players[0].toolBeltDirty = false;
        if (!runState.blueprint.isDebug) {
          save.toolBelt = config.cloneToolBelt(runState.players[0].toolBelt);
          config.persistSave(save);
        }
      }
      consumeAudioEvents();
      if (audio && audio.updateWeather) {
        const _p0 = runState && runState.players && runState.players[0];
        const _isIndoors = Boolean(
          _p0 && runState && runState.blueprint && (
            runState.blueprint.isHideout ||
            (sim.isPointInsideBuilding && sim.isPointInsideBuilding(runState.blueprint, _p0.x, _p0.y, 2))
          )
        );
        audio.updateWeather(runState && runState.atmosphere, dt, true, _isIndoors);
        if (audio.updateCruisers) {
          audio.updateCruisers(runState && runState.cruisers, _p0, dt, true, _isIndoors, (_p0 && _p0.floor) || 0);
        }
      }
      const _tUi0 = _perf ? performance.now() : 0;
      ui.updateHUD(runState, save, activeSeed);
      const _uiMs = _perf ? (performance.now() - _tUi0) : 0;

      if (screen === "playing" && (runState.mode === "extracted" || runState.mode === "busted")) {
        handleRunFinished();
      }
      renderer.render(runState, false);

      if (_perf && renderer.getPerfInfo) {
        if (perfState.warmupRemaining > 0) {
          perfState.warmupRemaining--;
        } else {
          const rPerf = renderer.getPerfInfo();
          const rt = rPerf.timings;
          const sample = {
            rafDeltaMs: rawDt * 1000,
            stepSimulationMs: _simMs,
            syncDynamicEntitiesMs: rt.syncDynamicEntitiesMs,
            syncEntitiesCoreMs: rt.syncEntitiesCoreMs,
            fxGroupMs: rt.fxGroupMs,
            updateDynamicLightsMs: rt.updateDynamicLightsMs,
            webglRenderMs: rt.webglRenderMs,
            drawHudOverlayMs: rt.drawHudOverlayMs,
            uiUpdateHudMs: _uiMs,
            hudTotalMs: _uiMs + rt.drawHudOverlayMs,
            rendererInfo: rPerf.info,
            roamingCivs: rPerf.roamingCivs || null
          };
          if (perfState.captureRemaining > 0) {
            perfState.samples.push(sample);
            perfState.captureRemaining--;
            if (perfState.captureRemaining === 0 && perfState.onDone) {
              const done = perfState.onDone;
              perfState.onDone = null;
              done();
            }
          } else {
            perfState.samples.push(sample);
            if (perfState.samples.length > perfState.maxSamples) perfState.samples.shift();
          }
        }
      }
    } else if (screen === "hideout") {
      // Keep camera centered on player inside RV when terminal/blueprint modal is open
      runState.time += dt;
      if (audio && audio.updateWeather) {
        audio.updateWeather(runState && runState.atmosphere, dt, true, true);
        if (audio.updateCruisers) audio.updateCruisers(null, null, dt, false, true);
      }
      renderer.render(runState, false);
    } else {
      // Gentle living city preview behind overlays
      runState.time += dt;
      if (audio && audio.updateWeather) {
        audio.updateWeather(runState && runState.atmosphere, dt, false);
        if (audio.updateCruisers) audio.updateCruisers(null, null, dt, false, false);
      }
      renderer.render(runState, screen !== "result");
    }
  }

  // Dev/inspection teleport helper: snaps player & camera yaw/pitch directly in front of target
  // Deterministic Atmosphere Debug Hooks
  window.TF.getRunState = function () {
    return runState;
  };
  window.TF.syncCameraFromPlayer = (pitch) => { syncFpsAnglesFromPlayer(); if (Number.isFinite(pitch)) fpsPitch = pitch; };
  window.TF.getAtmosphere = function () {
    return sim.getAtmosphereSnapshot ? sim.getAtmosphereSnapshot(runState) : null;
  };
  window.TF.setAtmosphere = function (opts = {}) {
    if (!opts || typeof opts !== "object") return window.TF.getAtmosphere();
    if (Object.prototype.hasOwnProperty.call(opts, "tod")) {
      atmosphereOverrides.tod = opts.tod === null ? null : config.sanitizeTimeOfDay(opts.tod);
    }
    if (Object.prototype.hasOwnProperty.call(opts, "weather")) {
      atmosphereOverrides.weather = opts.weather === null ? null : config.sanitizeWeather(opts.weather);
    }
    return sim.setAtmosphereOverride ? sim.setAtmosphereOverride(runState, opts) : null;
  };
  window.TF.setTimeOfDay = function (tod) {
    return window.TF.setAtmosphere({ tod });
  };
  window.TF.setWeather = function (weather) {
    return window.TF.setAtmosphere({ weather });
  };
  window.TF.triggerLightning = function (intensity = 1) {
    return sim.triggerLightning ? sim.triggerLightning(runState, intensity) : false;
  };

  window.TF.debugJump = function (label) {
    const key = String(label || "").toLowerCase();
    if (key === "hideout_exit") {
      if (screen !== "hideout") enterHideout();
      const bpH = runState && runState.blueprint;
      const pH = runState && runState.players && runState.players[0];
      if (!bpH || !bpH.leaveZone || !pH) return { ok: false, reason: "no_leave_zone" };
      pH.x = bpH.leaveZone.x + bpH.leaveZone.w / 2;
      pH.y = bpH.leaveZone.y + bpH.leaveZone.h / 2;
      pH.angle = -Math.PI / 2;
      pH.vx = 0;
      pH.vy = 0;
      syncFpsAnglesFromPlayer();
      return { ok: true, label: "hideout_exit", x: Math.round(pH.x), y: Math.round(pH.y) };
    }
    if (screen !== "playing") {
      startHeistRun(activeSeed || "48219");
    }
    const bp = runState && runState.blueprint;
    const p = runState && runState.players && runState.players[0];
    if (!bp || !p) return { ok: false, reason: "no_state" };
    const geom = window.TF.geom;
    const solidWalls = (bp.walls || []).filter((w) => w.kind === "building" || w.kind === "perimeter");
    const blockWalls = (bp.walls || []).filter((w) => w.kind === "building" || w.kind === "perimeter" || w.kind === "interior" || w.kind === "vault" || w.kind === "prop_collider" || w.kind === "counter" || w.kind === "pillar" || w.kind === "hedge" || w.kind === "vehicle" || w.kind === "water");
    const blockProps = (bp.props || []).filter((pr) => pr.kind === "display_unit" || pr.kind === "desk" || pr.kind === "filler_furniture" || pr.kind === "counter" || pr.kind === "shelf" || pr.kind === "pillar");
    const playerPad = 11;

    const isInBounds = (x, y) => {
      const m = (bp.world && bp.world.borderWall) || 20;
      return x >= m && y >= m && x <= bp.world.width - m && y <= bp.world.height - m;
    };
    const hitsRect = (x, y, r, pad) =>
      x >= r.x - pad && x <= r.x + (r.w || 0) + pad && y >= r.y - pad && y <= r.y + (r.h || 0) + pad;
    const isStandClear = (x, y) => {
      if (!isInBounds(x, y)) return false;
      for (let i = 0; i < blockWalls.length; i++) {
        if (hitsRect(x, y, blockWalls[i], playerPad)) return false;
      }
      for (let i = 0; i < blockProps.length; i++) {
        const pr = blockProps[i];
        const pw = pr.w != null ? pr.w : 18;
        const ph = pr.h != null ? pr.h : 18;
        if (x >= pr.x - playerPad && x <= pr.x + pw + playerPad && y >= pr.y - playerPad && y <= pr.y + ph + playerPad) return false;
      }
      return true;
    };
    const hasClearLos = (x1, y1, x2, y2) => {
      if (geom && geom.hasLineOfSight) {
        return geom.hasLineOfSight(x1, y1, x2, y2, solidWalls, [], runState.lockedDoors || []);
      }
      return true;
    };
    const computeLootPitch = (item, px, py) => {
      const d = Math.max(1, Math.hypot(item.x - px, item.y - py));
      const targetY = item.surfaceY != null ? item.surfaceY + 6 : (item.def && item.def.id === "atm_cash" ? 34 : (item.onDesk ? 35.65 : 33.65));
      return Math.max(-0.82, Math.min(0.82, Math.atan2(targetY - 46, d)));
    };
    const findClearLootStand = (item, prefAngle) => {
      const maxDist = item.onDesk ? 42 : (item.def && item.def.id === "atm_cash" ? 41 : 39);
      const dists = [34, 38, 31, maxDist].filter((v, i, a) => v <= maxDist && a.indexOf(v) === i);
      const offsets = [0, 0.35, -0.35, 0.72, -0.72, 1.15, -1.15, 1.57, -1.57, 2.1, -2.1, Math.PI];
      let fallback = null;
      for (let di = 0; di < dists.length; di++) {
        const dist = dists[di];
        for (let oi = 0; oi < offsets.length; oi++) {
          const ang = prefAngle + offsets[oi];
          const sx = item.x + Math.cos(ang) * dist;
          const sy = item.y + Math.sin(ang) * dist;
          const clear = isStandClear(sx, sy);
          const los = clear && hasClearLos(sx, sy, item.x, item.y);
          if (clear && los) return { x: sx, y: sy };
          if (!fallback && isInBounds(sx, sy) && los) fallback = { x: sx, y: sy };
        }
      }
      if (fallback) return fallback;
      return { x: item.x + Math.cos(prefAngle) * 34, y: item.y + Math.sin(prefAngle) * 34 };
    };
    const pickItemForUnit = (unit) => {
      const loot = (runState.loot || []).filter((it) => !it.taken);
      if (unit.glassCaseId) {
        const inCase = loot.find((it) => it.glassCaseId === unit.glassCaseId);
        if (inCase) return inCase;
      }
      const ucx = unit.x + unit.w / 2;
      const ucy = unit.y + unit.h / 2;
      let best = null;
      let bestD = 42;
      for (let i = 0; i < loot.length; i++) {
        const d = Math.hypot(loot[i].x - ucx, loot[i].y - ucy);
        if (d < bestD) { bestD = d; best = loot[i]; }
      }
      return best;
    };
    const makeLootTarget = (item, prefAngle) => {
      const stand = findClearLootStand(item, prefAngle);
      return {
        x: stand.x,
        y: stand.y,
        lookX: item.x,
        lookY: item.y,
        pitch: computeLootPitch(item, stand.x, stand.y),
        targetItem: item
      };
    };

    const isOnSidewalk = (sx, sy) => {
      if (!isInBounds(sx, sy)) return false;
      const zones = bp.zones || [];
      let onSw = false;
      for (let i = 0; i < zones.length; i++) {
        const z = zones[i];
        if (sx >= z.x && sx <= z.x + z.w && sy >= z.y && sy <= z.y + z.h) {
          if (z.kind === "road") return false;
          if (z.kind === "sidewalk" || z.kind === "perimeter_sidewalk") onSw = true;
        }
      }
      return onSw;
    };

    let target = null;
    if (key === "cruiser" || key === "cruiser_emergency") {
      const cr = (runState.cruisers || [])[0];
      if (cr) {
        if (key === "cruiser_emergency" && sim.dispatchNearestCruiser) {
          cr.state = "responding";
          cr.lightbarActive = true;
          cr.sirenActive = true;
          cr.lightbarPhase = 1.0;
          sim.dispatchNearestCruiser(
            runState,
            cr.x + Math.cos(cr.angle) * 260,
            cr.y + Math.sin(cr.angle) * 260,
            "verify_alarm"
          );
          cr.lightbarActive = true;
          cr.sirenActive = true;
        }
        const fx = Math.cos(cr.angle || 0);
        const fy = Math.sin(cr.angle || 0);
        const rx = -fy;
        const ry = fx;
        // Cruiser sits at +72u off road centerline; +94..+136u lands on right-hand sidewalk, -240..-256u on opposite sidewalk
        const latOffsets = [104, 120, 94, 136, -240, -256];
        const fwdOffsets = [55, 20, 90, -25, -65, 125];
        outerCr: for (const lat of latOffsets) {
          for (const fwd of fwdOffsets) {
            const sx = cr.x + fx * fwd + rx * lat;
            const sy = cr.y + fy * fwd + ry * lat;
            if (isOnSidewalk(sx, sy) && isStandClear(sx, sy) && hasClearLos(sx, sy, cr.x, cr.y)) {
              const dLook = Math.max(1, Math.hypot(cr.x - sx, cr.y - sy));
              const pitch = Math.max(-0.32, Math.min(0.1, Math.atan2(26 - 46, dLook)));
              target = { x: sx, y: sy, lookX: cr.x, lookY: cr.y, pitch, targetCruiser: cr };
              break outerCr;
            }
          }
        }
        if (!target) {
          // Fallback: nearest clear sidewalk node within 260u with LOS to cruiser
          const swNodes = (bp.sidewalkNodes || []).filter((n) => n && !n.isPerimeterSidewalk);
          const sorted = swNodes
            .map((n) => ({ n, d: Math.hypot(n.x - cr.x, n.y - cr.y) }))
            .filter((o) => o.d <= 320)
            .sort((a, b) => a.d - b.d);
          for (const cand of sorted) {
            if (isOnSidewalk(cand.n.x, cand.n.y) && isStandClear(cand.n.x, cand.n.y) && hasClearLos(cand.n.x, cand.n.y, cr.x, cr.y)) {
              const pitch = Math.max(-0.32, Math.min(0.1, Math.atan2(26 - 46, Math.max(1, cand.d))));
              target = { x: cand.n.x, y: cand.n.y, lookX: cr.x, lookY: cr.y, pitch, targetCruiser: cr };
              break;
            }
          }
        }
        if (!target) {
          target = {
            x: cr.x + fx * 45 + rx * 104,
            y: cr.y + fy * 45 + ry * 104,
            lookX: cr.x,
            lookY: cr.y,
            pitch: -0.14,
            targetCruiser: cr
          };
        }
      }
    } else if (key === "nightstick") {
      const cop = (runState.cops || []).find((c) => !c.dead) || (runState.cops || [])[0];
      if (cop) {
        runState.committedCrime = true;
        runState.heat = 15;
        runState.heatLevel = 1;
        cop.knockoutTimer = 0;
        cop.state = "chase";
        cop.suspicion = 1;
        cop.aiming = false;
        cop.hasNightstickDrawn = true;
        cop.nightstickState = "windup";
        cop.nightstickTimer = 0.12;
        cop.strideAmp = 0.85;
        const dStand = 80;
        let sx = cop.x, sy = cop.y + dStand;
        for (const ang of [Math.PI / 2 + 0.35, Math.PI / 2 - 0.35, Math.PI / 2, 0.35, -Math.PI / 2 + 0.35, Math.PI + 0.35]) {
          const tx = cop.x + Math.cos(ang) * dStand;
          const ty = cop.y + Math.sin(ang) * dStand;
          if (isStandClear(tx, ty) && hasClearLos(tx, ty, cop.x, cop.y)) {
            sx = tx; sy = ty;
            break;
          }
        }
        cop.angle = Math.atan2(sy - cop.y, sx - cop.x);
        target = {
          x: sx,
          y: sy,
          lookX: cop.x,
          lookY: cop.y,
          pitch: Math.max(-0.28, Math.min(0.12, Math.atan2(32 - 46, dStand))),
          targetCop: cop
        };
      }
    } else if (key === "civilian") {
      const rList = (runState.roamingCivs || []).filter((c) => !c.dead);
      const rc = rList.find((c) => c.shopPhase === "sidewalk") || rList[0];
      if (rc) {
        const dists = [84, 96, 72, 110, 64];
        const offsets = [0, 0.45, -0.45, 0.9, -0.9, 1.57, -1.57, Math.PI];
        outerCiv: for (const d of dists) {
          for (const oa of offsets) {
            const ang = (rc.angle || 0) + oa;
            const sx = rc.x + Math.cos(ang) * d;
            const sy = rc.y + Math.sin(ang) * d;
            if (isStandClear(sx, sy) && hasClearLos(sx, sy, rc.x, rc.y)) {
              const pitch = Math.max(-0.45, Math.min(0.15, Math.atan2(26 - 46, d)));
              target = { x: sx, y: sy, lookX: rc.x, lookY: rc.y, pitch, targetCiv: rc };
              break outerCiv;
            }
          }
        }
        if (!target) {
          target = { x: rc.x + 84, y: rc.y, lookX: rc.x, lookY: rc.y, pitch: -0.23, targetCiv: rc };
        }
      }
    } else if (key === "herotower") {
      const ht = (bp.lots || []).find((l) => l.isHeroTower);
      if (ht && ht.buildingRect) {
        const br = ht.buildingRect;
        const cx = br.x + br.w * 0.5;
        target = { x: cx, y: br.y + br.h + 460, lookX: cx, lookY: br.y + br.h * 0.5, pitch: 0.36 };
      }
    } else if (key === "elevator") {
      const el = (bp.elevators || [])[0];
      if (el) {
        target = { x: el.lobbyX, y: el.lobbyY + 60, lookX: el.cx, lookY: el.cy, pitch: 0.04, floor: 0 };
      }
    } else if (key === "park") {
      const heroPark = (bp.lots || []).find((l) => l.isHeroPark) || (bp.lots || []).find((l) => l.type === "park");
      if (heroPark && heroPark.rect) {
        const r = heroPark.rect;
        const cx = r.x + r.w * 0.5;
        const cy = r.y + r.h * 0.5;
        const cands = heroPark.isHeroPark
          ? [
              { x: cx - 10, y: cy + 82, lookX: cx, lookY: cy - 30, pitch: -0.05 },
              { x: cx, y: cy + 110, lookX: cx + 80, lookY: cy - 80, pitch: -0.04 },
              { x: cx, y: cy - 84, lookX: cx, lookY: cy, pitch: -0.05 }
            ]
          : [
              { x: cx, y: cy + 92, lookX: cx, lookY: cy, pitch: -0.06 },
              { x: cx + 88, y: cy, lookX: cx, lookY: cy, pitch: -0.06 }
            ];
        for (const c of cands) {
          if (isStandClear(c.x, c.y)) {
            target = c;
            break;
          }
        }
        if (!target) target = cands[0];
      }
    } else if (key === "pond") {
      const pond = (bp.zones || []).find((z) => z.kind === "pond");
      if (pond) {
        const tx = pond.x + pond.w / 2;
        const ty = pond.y + pond.h / 2;
        target = { x: tx - 28, y: pond.y + pond.h + 44, lookX: tx, lookY: ty };
      }
    } else if (key === "vault") {
      const unit = (bp.props || []).find((pr) => pr.kind === "display_unit" && pr.roomKind === "vault" && pr.inGlassCase && pr.slotCount >= 2)
        || (bp.props || []).find((pr) => pr.kind === "display_unit" && pr.roomKind === "vault" && pr.inGlassCase)
        || (bp.props || []).find((pr) => pr.kind === "display_unit" && pr.inGlassCase);
      if (unit) {
        const cx = unit.x + unit.w / 2;
        const cy = unit.y + unit.h / 2;
        const room = (bp.rooms || []).find((r) => cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h);
        const prefAngle = room ? Math.atan2((room.y + room.h / 2) - cy, (room.x + room.w / 2) - cx) : -Math.PI / 2;
        const item = pickItemForUnit(unit);
        if (item) {
          target = makeLootTarget(item, prefAngle);
        } else {
          target = { x: cx + Math.cos(prefAngle) * 38, y: cy + Math.sin(prefAngle) * 38, lookX: cx, lookY: cy };
        }
      }
    } else if (key === "register") {
      const reg = (runState.loot || []).find((it) => !it.taken && it.def && it.def.id === "register_cash");
      if (reg) {
        const ang = (reg.facing != null ? reg.facing : Math.PI / 2);
        target = makeLootTarget(reg, ang);
      }
    } else if (key === "storefront") {
      const obstructingKinds = new Set(["tree", "streetlight", "street_clutter", "bench", "van", "dumpster"]);
      const extProps = (bp.props || []).filter((pr) => obstructingKinds.has(pr.kind));
      const isPropClear = (sx, sy) => {
        for (let i = 0; i < extProps.length; i++) {
          const pr = extProps[i];
          const pcx = pr.x + (pr.w || 0) * 0.5;
          const pcy = pr.y + (pr.h || 0) * 0.5;
          if (Math.hypot(sx - pcx, sy - pcy) < 22) return false;
        }
        return true;
      };
      const candidateLots = (bp.lots || [])
        .filter((l) => l.isIndoor && l.buildingRect && l.doors && l.doors.length)
        .slice()
        .sort((a, b) => {
          const aScore = ((a.windows && a.windows.length) ? 2 : 0) + (a.doors.some((d) => d.variant === "double") ? 1 : 0);
          const bScore = ((b.windows && b.windows.length) ? 2 : 0) + (b.doors.some((d) => d.variant === "double") ? 1 : 0);
          return bScore - aScore;
        });
      const dists = [185, 160, 140, 210, 120];
      const lateralOffsets = [0, 36, -36, 72, -72];
      outer: for (const lot of candidateLots) {
        const doors = lot.doors.slice().sort((a, b) => (b.variant === "double" ? 1 : 0) - (a.variant === "double" ? 1 : 0));
        for (const door of doors) {
          let nx = 0, ny = 1;
          if (door.side === "N") { nx = 0; ny = -1; }
          else if (door.side === "S") { nx = 0; ny = 1; }
          else if (door.side === "W") { nx = -1; ny = 0; }
          else if (door.side === "E") { nx = 1; ny = 0; }
          const tx = -ny, ty = nx;
          const lookProbeX = door.x + nx * 14;
          const lookProbeY = door.y + ny * 14;
          for (const dist of dists) {
            for (const lat of lateralOffsets) {
              const sx = door.x + nx * dist + tx * lat;
              const sy = door.y + ny * dist + ty * lat;
              if (isStandClear(sx, sy) && isPropClear(sx, sy) && hasClearLos(sx, sy, lookProbeX, lookProbeY)) {
                target = { x: sx, y: sy, lookX: door.x, lookY: door.y, pitch: 0.04 };
                break outer;
              }
            }
          }
        }
      }
      if (!target) {
        const fallbackLot = (bp.lots || []).find((l) => l.isIndoor && l.buildingRect);
        if (fallbackLot) {
          const br = fallbackLot.buildingRect;
          target = { x: br.x + br.w / 2, y: br.y + br.h + 160, lookX: br.x + br.w / 2, lookY: br.y + br.h, pitch: 0.04 };
        }
      }
    } else if (key === "singlecase" || key === "single_case") {
      const unit = (bp.props || []).find((pr) => pr.kind === "display_unit" && pr.slotCount === 1 && pr.inGlassCase && pickItemForUnit(pr))
        || (bp.props || []).find((pr) => pr.kind === "display_unit" && pr.slotCount === 1 && pr.inGlassCase);
      if (unit) {
        const cx = unit.x + unit.w / 2;
        const cy = unit.y + unit.h / 2;
        const room = (bp.rooms || []).find((r) => cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h);
        const prefAngle = room ? Math.atan2((room.y + room.h / 2) - cy, (room.x + room.w / 2) - cx) : Math.PI / 2;
        const item = pickItemForUnit(unit);
        if (item) {
          target = makeLootTarget(item, prefAngle);
        } else {
          target = { x: cx + Math.cos(prefAngle) * 36, y: cy + Math.sin(prefAngle) * 36, lookX: cx, lookY: cy };
        }
      }
    } else if (key === "perimeter") {
      const northWall = (bp.walls || []).find((w) => w.kind === "perimeter" && w.w > w.h && w.y < bp.world.height / 2);
      if (northWall) {
        const px = northWall.x + 560;
        const wy = northWall.y + northWall.h;
        const standY = wy + (bp.world.sidewalkWidth || 96) + Math.round((bp.world.roadWidth || 288) * 0.45);
        target = { x: px + 40, y: standY, lookX: px, lookY: wy };
      }
    } else if (key === "walkway") {
      const rwMin = bp.world.roadWidth || 288;
      const wz = (bp.zones || []).find((z) => z.kind === "walkway" && (z.orientation === "v" || z.orientation === "h") && (z.w >= rwMin || z.h >= rwMin))
        || (bp.zones || []).find((z) => z.kind === "walkway");
      if (wz) {
        const cx = wz.x + wz.w / 2;
        const cy = wz.y + wz.h / 2;
        target = wz.orientation === "h"
          ? { x: wz.x + wz.w + 40, y: cy, lookX: cx, lookY: cy }
          : { x: cx, y: wz.y + wz.h + 40, lookX: cx, lookY: cy };
      }
    } else if (key === "upperfloor") {
      const lot = (bp.lots || []).find((l) => l.hasUpperFloor && l.upperFloorRect);
      if (!lot) return { ok: false, reason: "no_upper_floor" };
      const ur = lot.upperFloorRect;
      const curbH = (window.TF.config && window.TF.config.TUNING && window.TF.config.TUNING.sidewalkCurbHeight) || 4.0;
      const topY = curbH + (lot.storyHeight || 92);
      const st = (bp.stairwells || []).find((sw) => sw.lotId === lot.id && sw.kind === "interior_stair");
      const sf = (bp.safes || []).find((s) => s.lotId === lot.id && s.floor === 1);
      const targetX = st ? st.x + st.w * 0.5 : (sf ? sf.cx : ur.x + ur.w * 0.5);
      const targetY = st ? st.y + st.h * 0.5 : (sf ? sf.cy : ur.y + ur.h * 0.5);
      const lotUpperWalls = (bp.upperWalls || []).filter((w) => w.lotId === lot.id);
      const isUpperClear = (cx, cy) => {
        if (cx < ur.x + 28 || cx > ur.x + ur.w - 28 || cy < ur.y + 28 || cy > ur.y + ur.h - 28) return false;
        if (st && cx >= st.x - 18 && cx <= st.x + st.w + 18 && cy >= st.y - 18 && cy <= st.y + st.h + 18) return false;
        for (const w of lotUpperWalls) {
          if (cx >= w.x - 14 && cx <= w.x + w.w + 14 && cy >= w.y - 14 && cy <= w.y + w.h + 14) return false;
        }
        return true;
      };
      // Prefer standing 110–155u from stairwell center on same side of any interior partition
      const cands = [];
      const dists = [132, 118, 148, 110, 155, 96, 172];
      const angles = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, Math.PI * 0.5, -Math.PI * 0.5, Math.PI * 0.75, -Math.PI * 0.75, Math.PI];
      const baseAng = Math.atan2((ur.y + ur.h * 0.5) - targetY, (ur.x + ur.w * 0.5) - targetX);
      for (const dist of dists) {
        for (const da of angles) {
          const ang = baseAng + da;
          cands.push({ x: targetX + Math.cos(ang) * dist, y: targetY + Math.sin(ang) * dist });
        }
      }
      let sx = ur.x + Math.round(ur.w * 0.5);
      let sy = ur.y + Math.round(ur.h * 0.5);
      for (const c of cands) {
        if (isUpperClear(c.x, c.y)) { sx = Math.round(c.x); sy = Math.round(c.y); break; }
      }
      p.x = sx;
      p.y = sy;
      p.floor = 1;
      p.elevation = topY;
      p.z = topY;
      p.vz = 0;
      p.grounded = true;
      p.fallStartY = topY;
      p.angle = Math.atan2(targetY - sy, targetX - sx);
      p.vx = 0;
      p.vy = 0;
      syncFpsAnglesFromPlayer();
      if (typeof fpsPitch === "number") fpsPitch = -0.14;
      if (renderer.setCameraPitch) renderer.setCameraPitch(fpsPitch);
      return { ok: true, label: "upperfloor", lotId: lot.id, floor: 1, x: Math.round(p.x), y: Math.round(p.y), inBounds: isInBounds(p.x, p.y), clear: isUpperClear(p.x, p.y) };
    } else if (key === "fireescape") {
      const fe = (bp.fireEscapes || [])[0];
      if (!fe) return { ok: false, reason: "no_fire_escape" };
      const fcx = fe.x + fe.w * 0.5;
      const fcy = fe.y + fe.h * 0.5;
      let nx = 0, ny = 0, tx = 0, ty = 0;
      if (fe.side === "W") { nx = -1; ny = 0; tx = 0; ty = 1; }
      else if (fe.side === "E") { nx = 1; ny = 0; tx = 0; ty = 1; }
      else if (fe.side === "N") { nx = 0; ny = -1; tx = 1; ty = 0; }
      else { nx = 0; ny = 1; tx = 1; ty = 0; }
      const outDists = [148, 134, 164, 178, 122];
      const latOffsets = [45, -45, 70, -70, 0];
      let px = fcx + nx * 148 + tx * 45;
      let py = fcy + ny * 148 + ty * 45;
      for (const od of outDists) {
        let found = false;
        for (const lat of latOffsets) {
          const cx = fcx + nx * od + tx * lat;
          const cy = fcy + ny * od + ty * lat;
          if (isStandClear(cx, cy)) { px = cx; py = cy; found = true; break; }
        }
        if (found) break;
      }
      px = Math.max(24, Math.min(bp.world.width - 24, px));
      py = Math.max(24, Math.min(bp.world.height - 24, py));
      const dToFe = Math.max(1, Math.hypot(fcx - px, fcy - py));
      const midY = (fe.baseY || 4) + (fe.storyHeight || 92) * 0.55;
      const eyeY = 4 + 46;
      const wantPitch = Math.max(0.14, Math.min(0.28, Math.atan2(midY - eyeY, dToFe)));
      p.x = px;
      p.y = py;
      p.floor = 0;
      p.elevation = null;
      p.z = 0;
      p.vz = 0;
      p.grounded = true;
      p.fallStartY = 0;
      p.angle = Math.atan2(fcy - py, fcx - px);
      p.vx = 0;
      p.vy = 0;
      syncFpsAnglesFromPlayer();
      if (typeof fpsPitch === "number") fpsPitch = wantPitch;
      if (renderer.setCameraPitch) renderer.setCameraPitch(fpsPitch);
      return { ok: true, label: "fireescape", lotId: fe.lotId, floor: 0, x: Math.round(p.x), y: Math.round(p.y), pitch: Number(wantPitch.toFixed(3)), inBounds: isInBounds(p.x, p.y), clear: isStandClear(p.x, p.y) };
    } else if (key === "alley") {
      const az = (bp.zones || []).find((z) => z.kind === "alley" && z.isPairedAlley)
        || (bp.zones || []).find((z) => z.kind === "alley");
      if (az) {
        const cx = az.x + az.w / 2;
        const cy = az.y + az.h / 2;
        target = (az.orientation === "h" || az.w > az.h)
          ? { x: az.x + az.w - 28, y: cy, lookX: az.x + 28, lookY: cy }
          : { x: cx, y: az.y + az.h - 28, lookX: cx, lookY: az.y + 28 };
      }
    } else if (key === "panel") {
      const sp = (bp.securityPanels || [])[0];
      if (sp) {
        const dist = 44;
        let ox = 0, oy = dist;
        if (sp.side === "N") { ox = 0; oy = -dist; }
        else if (sp.side === "S") { ox = 0; oy = dist; }
        else if (sp.side === "W") { ox = -dist; oy = 0; }
        else if (sp.side === "E") { ox = dist; oy = 0; }
        target = { x: sp.x + ox, y: sp.y + oy, lookX: sp.x, lookY: sp.y };
      }
    } else if (key === "cabinet" || key === "chair") {
      const wantStyle = key === "cabinet" ? "filing_cabinet" : "lounge_chair";
      const pr = (bp.props || []).find((p0) => p0.kind === "filler_furniture" && p0.style === wantStyle);
      if (pr) {
        const cx = pr.x + (pr.w || 18) / 2;
        const cy = pr.y + (pr.h || 18) / 2;
        const dist = 38;
        let ox = 0, oy = dist;
        if (pr.wallSide === "N") { ox = 0; oy = dist; }
        else if (pr.wallSide === "S") { ox = 0; oy = -dist; }
        else if (pr.wallSide === "W") { ox = dist; oy = 0; }
        else if (pr.wallSide === "E") { ox = -dist; oy = 0; }
        target = { x: cx + ox, y: cy + oy, lookX: cx, lookY: cy };
      }
    } else if (key === "silicon") {
      const lot = (bp.lots || []).find((l) => l.isIndoor && /SILICON/i.test(l.label || ""))
        || (bp.lots || []).find((l) => l.isIndoor && l.type === "electronics");
      if (lot) {
        const rm = (bp.rooms || []).find((r) => r.lotId === lot.id && r.kind === "main");
        if (rm) {
          const cx = rm.x + rm.w / 2;
          target = { x: cx, y: rm.y + 18, lookX: cx, lookY: rm.y + rm.h * 0.72 };
        }
      }
    } else if (key === "lbuilding") {
      const lot = (bp.lots || []).find((l) => l.isIndoor && (l.tileCount === 3 || (Array.isArray(l.cells) && l.cells.length === 3)) && l.buildingParts && l.buildingParts.length >= 2);
      if (lot) {
        const partH = lot.buildingParts[0];
        const partV = lot.buildingParts[1];
        const mc = lot.missingCorner || "BR";
        const icX = (mc === "BR" || mc === "TR") ? (partV.x + partV.w) : partV.x;
        const icY = (mc === "BR" || mc === "BL") ? (partH.y + partH.h) : partH.y;
        const dx = (mc === "BR" || mc === "TR") ? 1 : -1;
        const dy = (mc === "BR" || mc === "BL") ? 1 : -1;
        const norm = Math.SQRT1_2;
        const nx = dx * norm;
        const ny = dy * norm;
        const tx = -ny;
        const ty = nx;
        const lookX = icX - dx * 28;
        const lookY = icY - dy * 28;
        const poles = (bp.props || []).filter((pr) => pr.kind === "streetlight");
        const isPoleNearRay = (sx, sy) => {
          const rdx = lookX - sx;
          const rdy = lookY - sy;
          const rLen2 = Math.max(1, rdx * rdx + rdy * rdy);
          for (let pi = 0; pi < poles.length; pi++) {
            const pl = poles[pi];
            const t = Math.max(0, Math.min(1, ((pl.x - sx) * rdx + (pl.y - sy) * rdy) / rLen2));
            const px = sx + rdx * t;
            const py = sy + rdy * t;
            if (Math.hypot(pl.x - px, pl.y - py) < 34) return true;
          }
          return false;
        };
        const dists = [340, 380, 300, 420, 260, 220];
        const lats = [75, -75, 110, -110, 48, -48, 0];
        let fallbackTarget = null;
        outerL: for (const d of dists) {
          for (const lat of lats) {
            const sx = icX + nx * d + tx * lat;
            const sy = icY + ny * d + ty * lat;
            if (isStandClear(sx, sy) && hasClearLos(sx, sy, icX + dx * 6, icY + dy * 6)) {
              const cand = { x: sx, y: sy, lookX, lookY, pitch: 0.04 };
              if (!isPoleNearRay(sx, sy)) {
                target = cand;
                break outerL;
              }
              if (!fallbackTarget) fallbackTarget = cand;
            }
          }
        }
        if (!target) {
          target = fallbackTarget || {
            x: Math.max(40, Math.min(bp.world.width - 40, icX + nx * 340 + tx * 75)),
            y: Math.max(40, Math.min(bp.world.height - 40, icY + ny * 340 + ty * 75)),
            lookX,
            lookY,
            pitch: 0.04
          };
        }
      }
    } else if (key === "irregular") {
      const lot = (bp.lots || []).find((l) => Boolean(l.footprintShape) && l.extraRect);
      if (lot) {
        const pa = lot.buildingRect;
        const pb = lot.extraRect;
        const rightGap = (pa.x + pa.w) - (pb.x + pb.w);
        const leftGap = pb.x - pa.x;
        const lookX = leftGap > rightGap ? pb.x - 10 : pb.x + pb.w + 10;
        const lookY = pb.y + pb.h * 0.45;
        const sx = leftGap > rightGap ? pb.x - 150 : pb.x + pb.w + 150;
        const sy = pb.y + pb.h + 150;
        target = {
          x: Math.max(40, Math.min(bp.world.width - 40, sx)),
          y: Math.max(40, Math.min(bp.world.height - 40, sy)),
          lookX,
          lookY,
          pitch: 0.08
        };
      }
    } else if (key === "safe") {
      const sf = (runState.safes || []).find((s) => !s.unlocked) || (runState.safes || [])[0];
      if (sf) {
        const nx = sf.wallSide === "W" ? 1 : sf.wallSide === "E" ? -1 : 0;
        const ny = sf.wallSide === "N" ? 1 : sf.wallSide === "S" ? -1 : 0;
        const baseAng = Math.atan2(ny || 1, nx || 0);
        const dists = [36, 40, 32, 44];
        const offsets = [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1];
        let stand = null;
        outerSafe: for (const d of dists) {
          for (const oa of offsets) {
            const ang = baseAng + oa;
            const sx = sf.cx + Math.cos(ang) * d;
            const sy = sf.cy + Math.sin(ang) * d;
            if (isStandClear(sx, sy) && hasClearLos(sx, sy, sf.cx, sf.cy)) {
              stand = { x: sx, y: sy };
              break outerSafe;
            }
          }
        }
        if (!stand) stand = { x: sf.cx + (nx || 0) * 36, y: sf.cy + (ny || 1) * 36 };
        const dLook = Math.max(1, Math.hypot(sf.cx - stand.x, sf.cy - stand.y));
        const pitch = Math.max(-0.82, Math.min(0.82, Math.atan2(22 - 46, dLook)));
        target = { x: stand.x, y: stand.y, lookX: sf.cx, lookY: sf.cy, pitch };
      }
    } else if (key === "searchable") {
      const sr =
        (runState.searchables || []).find((s) => !s.searched && s.propStyle === "filing_cabinet") ||
        (runState.searchables || []).find((s) => !s.searched && (s.propKind === "dresser" || s.propKind === "nightstand")) ||
        (runState.searchables || []).find((s) => !s.searched) ||
        (runState.searchables || [])[0];
      if (sr) {
        const nx = sr.wallSide === "W" ? 1 : sr.wallSide === "E" ? -1 : (sr.orientation === "v" ? 1 : 0);
        const ny = sr.wallSide === "N" ? 1 : sr.wallSide === "S" ? -1 : (sr.orientation === "h" ? 1 : 0);
        const baseAng = Math.atan2(ny || 1, nx || 0);
        const dists = [34, 38, 30, 42];
        const offsets = [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, Math.PI];
        let stand = null;
        outerSr: for (const d of dists) {
          for (const oa of offsets) {
            const ang = baseAng + oa;
            const sx = sr.cx + Math.cos(ang) * d;
            const sy = sr.cy + Math.sin(ang) * d;
            if (isStandClear(sx, sy) && hasClearLos(sx, sy, sr.cx, sr.cy)) {
              stand = { x: sx, y: sy };
              break outerSr;
            }
          }
        }
        if (!stand) stand = { x: sr.cx + (nx || 0) * 34, y: sr.cy + (ny || 1) * 34 };
        const dLook = Math.max(1, Math.hypot(sr.cx - stand.x, sr.cy - stand.y));
        const pitch = Math.max(-0.82, Math.min(0.82, Math.atan2(24 - 46, dLook)));
        target = { x: stand.x, y: stand.y, lookX: sr.cx, lookY: sr.cy, pitch };
      }
    } else if (key === "counterwing") {
      const wingSock = (bp.lootSockets || []).find((s) => s.onCounterWing === true);
      const item = wingSock && (runState.loot || []).find((it) => !it.taken && it.id === wingSock.id);
      if (item) {
        const room = (bp.rooms || []).find((r) => item.x >= r.x && item.x <= r.x + r.w && item.y >= r.y && item.y <= r.y + r.h);
        const prefAngle = room
          ? Math.atan2((room.y + room.h / 2) - item.y, (room.x + room.w / 2) - item.x)
          : Math.PI / 2;
        const base = makeLootTarget(item, prefAngle);
        if (base) {
          target = {
            ...base,
            pitch: base.pitch != null ? Math.min(base.pitch, -0.22) : -0.25
          };
        }
      }
    } else if (key === "street") {
      const sc = (bp.props || []).find((p0) => p0.kind === "street_clutter");
      if (sc) {
        const dx = Math.cos(sc.facing || 0);
        const dy = Math.sin(sc.facing || 0);
        target = { x: sc.x + dx * 68 - dy * 42, y: sc.y + dy * 68 + dx * 42, lookX: sc.x, lookY: sc.y };
      }
    } else if (key === "secdoor") {
      const ld = (bp.lockedDoors || []).find((d) => d.isExterior);
      if (ld) {
        const cx = ld.x + ld.w / 2;
        const cy = ld.y + ld.h / 2;
        const lot = (bp.lots || []).find((l) => l.id === ld.lotId);
        const br = lot && lot.buildingRect;
        let ox = 0, oy = 56;
        if (br) {
          const lcx = br.x + br.w / 2;
          const lcy = br.y + br.h / 2;
          if (ld.w >= ld.h) { ox = 0; oy = cy < lcy ? -56 : 56; }
          else { ox = cx < lcx ? -56 : 56; oy = 0; }
        }
        target = { x: cx + ox, y: cy + oy, lookX: cx, lookY: cy };
      }
    } else if (key === "gasstation") {
      const lot = (bp.lots || []).find((l) => l.type === "gas_station" && Array.isArray(l.fuelCanopies) && l.fuelCanopies.length)
        || (bp.lots || []).find((l) => l.type === "gas_station");
      if (lot) {
        const canopy = (lot.fuelCanopies && lot.fuelCanopies[0]) || null;
        const br = lot.buildingRect;
        const focusX = canopy ? (canopy.x + canopy.w / 2) : (br ? br.x + br.w / 2 : lot.rect.x + lot.rect.w / 2);
        const focusY = canopy ? (canopy.y + canopy.h * 0.45) : (br ? br.y + br.h : lot.rect.y + lot.rect.h / 2);
        const baseY = canopy ? (canopy.y + canopy.h) : focusY;
        const dists = [195, 165, 225, 140, 260];
        const lats = [0, 38, -38, 72, -72];
        outerGas: for (const d of dists) {
          for (const lat of lats) {
            const sx = focusX + lat;
            const sy = baseY + d;
            if (isStandClear(sx, sy) && hasClearLos(sx, sy, focusX, focusY)) {
              target = { x: sx, y: sy, lookX: focusX, lookY: focusY, pitch: 0.05 };
              break outerGas;
            }
          }
        }
        if (!target) {
          target = { x: focusX, y: Math.min(bp.world.height - 40, baseY + 185), lookX: focusX, lookY: focusY, pitch: 0.05 };
        }
      }
    } else if (key === "restaurant" || key === "liquor") {
      const wantType = key === "restaurant" ? "restaurant" : "liquor_store";
      const obstructingKinds = new Set(["tree", "streetlight", "street_clutter", "bench", "van", "dumpster"]);
      const extProps = (bp.props || []).filter((pr) => obstructingKinds.has(pr.kind));
      const isPropClear = (sx, sy) => {
        for (let i = 0; i < extProps.length; i++) {
          const pr = extProps[i];
          const pcx = pr.x + (pr.w || 0) * 0.5;
          const pcy = pr.y + (pr.h || 0) * 0.5;
          if (Math.hypot(sx - pcx, sy - pcy) < 22) return false;
        }
        return true;
      };
      const matchLots = (bp.lots || []).filter((l) => l.isIndoor && l.type === wantType && l.doors && l.doors.length);
      const dists = [150, 130, 170, 115, 190];
      const lateralOffsets = [0, 32, -32, 64, -64];
      outerBiz: for (const lot of matchLots) {
        const doors = lot.doors.slice().sort((a, b) => (b.variant === "double" ? 1 : 0) - (a.variant === "double" ? 1 : 0));
        for (const door of doors) {
          let nx = 0, ny = 1;
          if (door.side === "N") { nx = 0; ny = -1; }
          else if (door.side === "S") { nx = 0; ny = 1; }
          else if (door.side === "W") { nx = -1; ny = 0; }
          else if (door.side === "E") { nx = 1; ny = 0; }
          const tx = -ny, ty = nx;
          const lookProbeX = door.x + nx * 14;
          const lookProbeY = door.y + ny * 14;
          for (const dist of dists) {
            for (const lat of lateralOffsets) {
              const sx = door.x + nx * dist + tx * lat;
              const sy = door.y + ny * dist + ty * lat;
              if (isStandClear(sx, sy) && isPropClear(sx, sy) && hasClearLos(sx, sy, lookProbeX, lookProbeY)) {
                target = { x: sx, y: sy, lookX: door.x, lookY: door.y, pitch: 0.04 };
                break outerBiz;
              }
            }
          }
        }
      }
      if (!target && matchLots.length) {
        const br = matchLots[0].buildingRect;
        if (br) target = { x: br.x + br.w / 2, y: br.y + br.h + 145, lookX: br.x + br.w / 2, lookY: br.y + br.h, pitch: 0.04 };
      }
    } else if (key === "house") {
      const resLots = (bp.lots || []).filter((l) => l.isIndoor && l.type === "residential_home" && l.buildingRect);
      const scoredRes = resLots.map((l) => {
        const hasAdj = resLots.some((o) => o !== l && Math.abs(o.gx - l.gx) + Math.abs(o.gy - l.gy) === 1);
        const hasPanel = (bp.securityPanels || []).some((sp) => sp.lotId === l.id);
        const hasExtCam = (bp.cameras || []).some((c) => c.lotId === l.id && c.isExterior);
        return { lot: l, score: (hasAdj ? 4 : 0) + (hasExtCam ? 2 : 0) + (hasPanel ? 1 : 0) };
      }).sort((a, b) => b.score - a.score);
      const picked = scoredRes[0] && scoredRes[0].lot;
      if (picked) {
        const br = picked.buildingRect;
        const lookX = br.x + br.w * 0.56;
        const lookY = br.y + br.h;
        const latPref = picked.driveOnEast ? [44, 24, 68, 0, -32] : [-44, -24, -68, 0, 32];
        const dists = [240, 220, 260, 200, 285];
        outerHouse: for (const d of dists) {
          for (const lat of latPref) {
            const sx = lookX + lat;
            const sy = lookY + d;
            if (isStandClear(sx, sy) && hasClearLos(sx, sy, lookX, lookY + 8)) {
              target = { x: sx, y: sy, lookX, lookY, pitch: 0.05 };
              break outerHouse;
            }
          }
        }
        if (!target) {
          target = { x: Math.max(40, Math.min(bp.world.width - 40, lookX + (picked.driveOnEast ? 40 : -40))), y: Math.min(bp.world.height - 40, lookY + 235), lookX, lookY, pitch: 0.05 };
        }
      }
    } else if (key === "bedroom") {
      const resLots = (bp.lots || []).filter((l) => l.isIndoor && l.type === "residential_home" && l.buildingRect);
      const picked = resLots[0];
      if (picked) {
        const rm = (bp.rooms || []).find((r) => r.lotId === picked.id && r.kind === "vault");
        if (rm) {
          const lookX = rm.x + rm.w - 18;
          const lookY = rm.y + rm.h * 0.52;
          const candPts = [
            [rm.x + 26, rm.y + rm.h - 46],
            [rm.x + 24, rm.y + rm.h - 32],
            [rm.x + 34, rm.y + rm.h * 0.65],
            [rm.x + 26, rm.y + rm.h * 0.5]
          ];
          for (const [sx, sy] of candPts) {
            if (isStandClear(sx, sy)) {
              target = { x: sx, y: sy, lookX, lookY, pitch: -0.18 };
              break;
            }
          }
          if (!target) {
            target = { x: rm.x + 26, y: rm.y + rm.h - 46, lookX, lookY, pitch: -0.18 };
          }
        }
      }
    } else {
      const wantedId = key.startsWith("loot:") ? key.slice(5) : key;
      const item = (runState.loot || []).find((it) => !it.taken && it.def && it.def.id === wantedId);
      if (item) {
        const room = (bp.rooms || []).find((r) => item.x >= r.x && item.x <= r.x + r.w && item.y >= r.y && item.y <= r.y + r.h);
        const prefAngle = room
          ? Math.atan2((room.y + room.h / 2) - item.y, (room.x + room.w / 2) - item.x)
          : (item.facing != null ? item.facing : Math.PI / 2);
        target = makeLootTarget(item, prefAngle);
      }
    }
    if (!target) return { ok: false, reason: "target_not_found", label: key };
    p.x = target.x;
    p.y = target.y;
    p.floor = 0;
    p.elevation = null;
    p.activeStairId = null;
    p.z = 0;
    p.vz = 0;
    p.grounded = true;
    p.fallStartY = 0;
    p.angle = Math.atan2(target.lookY - target.y, target.lookX - target.x);
    p.vx = 0;
    p.vy = 0;
    if (typeof syncFpsAnglesFromPlayer === "function") syncFpsAnglesFromPlayer();
    fpsPitch = target.pitch != null ? target.pitch : 0;
    if (renderer.resetCamera) renderer.resetCamera();
    if (renderer.setCameraPitch) renderer.setCameraPitch(fpsPitch);
    sim.stepSimulation(runState, { fpsMode: true, hasAim: true, aimAngle: fpsYaw }, 0);
    renderer.render(runState, false);

    const tgtItem = target.targetItem || null;
    const distToTarget = tgtItem ? Number(Math.hypot(tgtItem.x - p.x, tgtItem.y - p.y).toFixed(2)) : null;
    let inCone = null;
    if (tgtItem) {
      let angDiff = Math.atan2(tgtItem.y - p.y, tgtItem.x - p.x) - p.angle;
      while (angDiff > Math.PI) angDiff -= Math.PI * 2;
      while (angDiff < -Math.PI) angDiff += Math.PI * 2;
      inCone = Math.abs(angDiff) <= (distToTarget < 24 ? 1.05 : 0.82);
    }
    return {
      ok: true,
      label: key,
      x: Math.round(p.x),
      y: Math.round(p.y),
      angle: Number(p.angle.toFixed(2)),
      pitch: Number(fpsPitch.toFixed(3)),
      inBounds: isInBounds(p.x, p.y),
      clear: isStandClear(p.x, p.y),
      targetItemId: tgtItem ? tgtItem.id : null,
      targetDefId: tgtItem && tgtItem.def ? tgtItem.def.id : null,
      targetedLootId: runState.targetedLoot ? runState.targetedLoot.id : null,
      inCone,
      dist: distToTarget,
      targetCivId: target.targetCiv ? target.targetCiv.id : null,
      targetCivRole: target.targetCiv ? target.targetCiv.role : null,
      targetCruiserId: target.targetCruiser ? target.targetCruiser.id : null,
      targetCruiserState: target.targetCruiser ? target.targetCruiser.state : null,
      onSidewalk: isOnSidewalk(p.x, p.y)
    };
  };

  // Optional URL query triggers + staged async bootstrap
  async function bootstrap() {
    try {
      const _params = new URLSearchParams(window.location.search);
      const _jumpParam = _params.get("jump");
      const _previewAnim = _params.get("previewAnim");
      const _freezeAnim = _params.get("freezeAnim") === "1";
      freezeAnim = _freezeAnim;
      previewAnimMode = _previewAnim ? _previewAnim.trim().toLowerCase() : null;
      const _assetViewerParam = _params.get("assetViewer") === "1";
      const _isAutorun = _params.get("perf") === "1" && _params.get("autorun") === "1";
      const _seedParam = _params.get("seed");
      const _sizeParam = _params.get("size") || _params.get("citySize");
      const _shapeParam = _params.get("shape") || _params.get("type") || _params.get("cityShape");
      const _cornerStyleParam = _params.get("cornerStyle");
      const _todParam = config.sanitizeTimeOfDay(_params.get("tod"));
      const _weatherParam = config.sanitizeWeather(_params.get("weather"));
      if (_todParam) atmosphereOverrides.tod = _todParam;
      if (_weatherParam) atmosphereOverrides.weather = _weatherParam;
      if (_seedParam && _seedParam.trim()) {
        activeSeed = _seedParam.trim();
      }
      if (_sizeParam && _sizeParam.trim()) {
        activeCitySize = config.sanitizeCitySize(_sizeParam);
        save.lastCitySize = activeCitySize;
      }
      if (_shapeParam && _shapeParam.trim()) {
        activeCityShape = config.sanitizeCityShape(_shapeParam);
        save.lastCityShape = activeCityShape;
      }
      if (_cornerStyleParam && _cornerStyleParam.trim()) {
        activeCornerStyleMode = config.sanitizeCornerStyleMode(_cornerStyleParam);
      }
      if (ui && ui.refreshTitle) ui.refreshTitle(save);

      if (_assetViewerParam) {
        setLoading(40, "Initializing Asset Viewer...");
        await yieldPaint();
        renderer = createRenderer(canvas);
        openAssetViewer({ mode: "lineup", pose: "idle", cameraPreset: "lineup" });
        dismissLoading(true);
        lastTs = performance.now();
        requestAnimationFrame(frame);
        return;
      }

      setLoading(14, "Generating city blueprint...");
      await yieldPaint();
      runState = sim.createRunState(blueprint.buildCityBlueprint(activeSeed, getCityOptions()), save);
      applyAtmosphereOverrides(runState);
      fpsYaw = runState.players[0].angle;

      setLoading(34, "Building procedural textures & decals...");
      await yieldPaint();
      renderer = createRenderer(canvas);

      await renderer.prepareScene(runState, {
        isTitleBackdrop: true,
        onProgress: setLoading
      });
      cityPrepared = true;

      dismissLoading(Boolean(_jumpParam || _isAutorun));
      lastTs = performance.now();
      requestAnimationFrame(frame);

      if (_jumpParam) {
        window.TF.debugJump(_jumpParam);
      }
      if (previewAnimMode && runState && runState.players && runState.players[0]) {
        const _pa = runState.players[0];
        if (previewAnimMode === "chop") {
          _pa.chopAnimTimer = 0.21;
        } else if (previewAnimMode === "steal") {
          _pa.stealAnimActive = true;
          _pa.stealAnimPhase = 1.65;
        }
      }
      if (_isAutorun) {
        const _seed = _seedParam || activeSeed || "48219";
        const _frames = Math.max(10, parseInt(_params.get("frames") || "150", 10) || 150);
        const _warmup = Math.max(0, parseInt(_params.get("warmup") || "25", 10) || 25);
        const el = document.createElement("pre");
        el.id = "perfReport";
        el.dataset.status = "running";
        el.style.cssText = "display:none;position:fixed;inset:8px;z-index:99999;background:rgba(2,6,23,0.96);color:#e2e8f0;font:11px/1.35 monospace;padding:12px;overflow:auto;user-select:text;white-space:pre-wrap;border:1px solid #334155;";
        el.textContent = "PERF_RUNNING...";
        document.body.appendChild(el);
        try {
          const result = await window.TF.perf.runAllScenarios(_seed, _frames, _warmup);
          result.loadingStages = window.TF._loadingStages.slice();
          el.dataset.status = "done";
          el.textContent = JSON.stringify(result, null, 2);
          el.style.display = "block";
        } catch (err) {
          el.dataset.status = "error";
          el.textContent = "PERF_ERROR: " + (err && err.stack ? err.stack : String(err));
          el.style.display = "block";
        }
      }
    } catch (err) {
      failLoading(err);
      console.error("Bootstrap failed:", err);
    }
  }

  bootstrap();
})();
