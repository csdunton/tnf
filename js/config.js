(function () {
  window.TF = window.TF || {};

  // Loot catalog:
  // kind: "cash" banks 100% directly at extraction.
  // kind: "hot" sells at the Fence for 100% (+ hot category & Fence Rep bonus),
  //       or 55% if extracted raw back to the hideout.
  const ITEMS = {
    register_cash: {
      id: "register_cash",
      name: "Register Cash",
      kind: "cash",
      category: "cash",
      rarity: 2,
      value: 160,
      lootTime: 0.75,
      heatGain: 10,
      color: "#4ade80",
      label: "$"
    },
    cash_box: {
      id: "cash_box",
      name: "Petty Cash Box",
      kind: "cash",
      category: "cash",
      rarity: 1,
      value: 220,
      lootTime: 0.95,
      heatGain: 14,
      color: "#34d399",
      label: "BOX"
    },
    atm_cash: {
      id: "atm_cash",
      name: "ATM Stack",
      kind: "cash",
      category: "cash",
      rarity: 3,
      value: 900,
      lootTime: 4.05,
      heatGain: 22,
      color: "#22c55e",
      label: "$$"
    },
    armored_bag: {
      id: "armored_bag",
      name: "Cash Drop Bag",
      kind: "cash",
      category: "cash",
      rarity: 4,
      value: 420,
      lootTime: 1.55,
      heatGain: 26,
      color: "#10b981",
      label: "BAG"
    },
    phone_box: {
      id: "phone_box",
      name: "Stolen Phones",
      kind: "hot",
      category: "electronics",
      rarity: 1,
      value: 260,
      lootTime: 0.95,
      heatGain: 12,
      color: "#60a5fa",
      label: "PHN"
    },
    tablet_slate: {
      id: "tablet_slate",
      name: "Pro Tablet",
      kind: "hot",
      category: "electronics",
      rarity: 1,
      value: 280,
      lootTime: 1.0,
      heatGain: 13,
      color: "#7dd3fc",
      label: "TAB"
    },
    laptop_case: {
      id: "laptop_case",
      name: "Ultrabook Laptop",
      kind: "hot",
      category: "electronics",
      rarity: 2,
      value: 340,
      lootTime: 1.15,
      heatGain: 15,
      color: "#0ea5e9",
      label: "LPT"
    },
    camera_rig: {
      id: "camera_rig",
      name: "DSLR Camera",
      kind: "hot",
      category: "electronics",
      rarity: 2,
      value: 390,
      lootTime: 1.25,
      heatGain: 16,
      color: "#38bdf8",
      label: "CAM"
    },
    gpu_crate: {
      id: "gpu_crate",
      name: "GPU Crate",
      kind: "hot",
      category: "electronics",
      rarity: 4,
      value: 460,
      lootTime: 1.45,
      heatGain: 18,
      color: "#38bdf8",
      label: "GPU"
    },
    server_blade: {
      id: "server_blade",
      name: "AI Server Blade",
      kind: "hot",
      category: "electronics",
      rarity: 4,
      value: 690,
      lootTime: 1.8,
      heatGain: 26,
      color: "#67e8f9",
      label: "SRV"
    },
    vr_headset: {
      id: "vr_headset",
      name: "VR Headset",
      kind: "hot",
      category: "electronics",
      rarity: 3,
      value: 580,
      lootTime: 1.6,
      heatGain: 22,
      color: "#22d3ee",
      label: "VR"
    },
    drone_pack: {
      id: "drone_pack",
      name: "Stealth Drone",
      kind: "hot",
      category: "electronics",
      rarity: 3,
      value: 610,
      lootTime: 1.65,
      heatGain: 23,
      color: "#06b6d4",
      label: "DRN"
    },
    watch_tray: {
      id: "watch_tray",
      name: "Luxury Watch",
      kind: "hot",
      category: "jewelry",
      rarity: 1,
      value: 380,
      lootTime: 1.05,
      heatGain: 15,
      color: "#f472b6",
      label: "WTC"
    },
    gold_bracelet: {
      id: "gold_bracelet",
      name: "Gold Cuff Bracelet",
      kind: "hot",
      category: "jewelry",
      rarity: 1,
      value: 360,
      lootTime: 1.0,
      heatGain: 14,
      color: "#f9a8d4",
      label: "BRC"
    },
    pearl_necklace: {
      id: "pearl_necklace",
      name: "Pearl Necklace",
      kind: "hot",
      category: "jewelry",
      rarity: 2,
      value: 500,
      lootTime: 1.3,
      heatGain: 19,
      color: "#f9a8d4",
      label: "PRL"
    },
    ruby_ring: {
      id: "ruby_ring",
      name: "Ruby Ring",
      kind: "hot",
      category: "jewelry",
      rarity: 2,
      value: 540,
      lootTime: 1.35,
      heatGain: 20,
      color: "#fb7185",
      label: "RNG"
    },
    diamond_case: {
      id: "diamond_case",
      name: "Diamond Case",
      kind: "hot",
      category: "jewelry",
      rarity: 3,
      value: 680,
      lootTime: 1.65,
      heatGain: 26,
      color: "#e879f9",
      label: "GEM"
    },
    emerald_brooch: {
      id: "emerald_brooch",
      name: "Emerald Brooch",
      kind: "hot",
      category: "jewelry",
      rarity: 3,
      value: 710,
      lootTime: 1.7,
      heatGain: 27,
      color: "#34d399",
      label: "BRH"
    },
    royal_tiara: {
      id: "royal_tiara",
      name: "Royal Tiara",
      kind: "hot",
      category: "jewelry",
      rarity: 4,
      value: 820,
      lootTime: 1.85,
      heatGain: 30,
      color: "#d946ef",
      label: "TIR"
    },
    faberge_egg: {
      id: "faberge_egg",
      name: "Imperial Egg",
      kind: "hot",
      category: "jewelry",
      rarity: 4,
      value: 880,
      lootTime: 1.95,
      heatGain: 32,
      color: "#c084fc",
      label: "EGG"
    },
    silver_ingot: {
      id: "silver_ingot",
      name: "Silver Ingots",
      kind: "hot",
      category: "bullion",
      rarity: 2,
      value: 740,
      lootTime: 1.7,
      heatGain: 28,
      color: "#cbd5e1",
      label: "SLV"
    },
    platinum_bar: {
      id: "platinum_bar",
      name: "Platinum Ingot",
      kind: "hot",
      category: "bullion",
      rarity: 2,
      value: 860,
      lootTime: 1.85,
      heatGain: 32,
      color: "#e2e8f0",
      label: "PLT"
    },
    gold_bar: {
      id: "gold_bar",
      name: "Gold Bullion",
      kind: "hot",
      category: "bullion",
      rarity: 3,
      value: 920,
      lootTime: 1.9,
      heatGain: 34,
      color: "#f5b942",
      label: "GLD"
    },
    gold_stack: {
      id: "gold_stack",
      name: "Gold Reserve Case",
      kind: "hot",
      category: "bullion",
      rarity: 3,
      value: 1020,
      lootTime: 2.0,
      heatGain: 36,
      color: "#f59e0b",
      label: "RSV"
    },
    mint_coins: {
      id: "mint_coins",
      name: "Sovereign Coins",
      kind: "hot",
      category: "bullion",
      rarity: 1,
      value: 1040,
      lootTime: 2.05,
      heatGain: 38,
      color: "#facc15",
      label: "CON"
    },
    bullion_medals: {
      id: "bullion_medals",
      name: "Gold Medallions",
      kind: "hot",
      category: "bullion",
      rarity: 1,
      value: 820,
      lootTime: 1.8,
      heatGain: 30,
      color: "#fde047",
      label: "MED"
    },
    bearer_bonds: {
      id: "bearer_bonds",
      name: "Bearer Bonds",
      kind: "hot",
      category: "bullion",
      rarity: 4,
      value: 1150,
      lootTime: 2.25,
      heatGain: 42,
      color: "#fbbf24",
      label: "BND"
    },
    treasury_plates: {
      id: "treasury_plates",
      name: "Treasury Plates",
      kind: "hot",
      category: "bullion",
      rarity: 4,
      value: 1250,
      lootTime: 2.4,
      heatGain: 46,
      color: "#fbbf24",
      label: "TRZ"
    }
  };

  const HOT_CATEGORIES = [
    { id: "electronics", name: "Electronics", color: "#38bdf8" },
    { id: "jewelry", name: "Jewelry", color: "#e879f9" },
    { id: "bullion", name: "Bullion", color: "#f5b942" }
  ];

  const RARITY_INFO = {
    1: { level: 1, name: "Common", weight: 50, color: "#94a3b8" },
    2: { level: 2, name: "Uncommon", weight: 28, color: "#38bdf8" },
    3: { level: 3, name: "Rare", weight: 15, color: "#c084fc" },
    4: { level: 4, name: "Epic", weight: 7, color: "#f5b942" }
  };

  // Hideout upgrades persisted to localStorage
  const UPGRADES = [
    {
      id: "bag",
      name: "Duffel Bag",
      desc: "Carry +2 extra loot items per run so you can sweep more blocks.",
      maxLevel: 5,
      baseCost: 350,
      costMult: 1.75
    },
    {
      id: "lockpick",
      name: "Quick Hands",
      desc: "Crack safes, ATMs, and registers 16% faster per level.",
      maxLevel: 5,
      baseCost: 300,
      costMult: 1.7
    },
    {
      id: "shoes",
      name: "Street Shoes",
      desc: "Boosts move speed, sprint speed, and stamina recovery.",
      maxLevel: 5,
      baseCost: 320,
      costMult: 1.72
    },
    {
      id: "stealth",
      name: "Low Profile",
      desc: "Quieter footsteps and slower police/camera spotting.",
      maxLevel: 5,
      baseCost: 380,
      costMult: 1.75
    },
    {
      id: "smoke",
      name: "Smoke Pouch",
      desc: "Pack +1 extra smoke bomb per run to break line of sight.",
      maxLevel: 4,
      baseCost: 420,
      costMult: 1.85
    },
    {
      id: "fence",
      name: "Fence Rep",
      desc: "Permanent +12% payout bonus on every hot item sold at the Fence.",
      maxLevel: 5,
      baseCost: 500,
      costMult: 1.8
    }
  ];

  function upgradeCost(upgradeDef, currentLevel) {
    return Math.round((upgradeDef.baseCost * Math.pow(upgradeDef.costMult, currentLevel)) / 10) * 10;
  }

  function defaultSave() {
    return {
      version: 1,
      bank: 0,
      runs: 0,
      extractions: 0,
      bestRun: 0,
      totalStolen: 0,
      lastSeed: "48219",
      upgrades: {
        bag: 0,
        lockpick: 0,
        shoes: 0,
        stealth: 0,
        smoke: 0,
        fence: 0
      }
    };
  }

  const SAVE_KEY = "tf_save_v1";

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaultSave();
      const parsed = JSON.parse(raw);
      const base = defaultSave();
      return {
        ...base,
        ...parsed,
        upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) }
      };
    } catch (_) {
      return defaultSave();
    }
  }

  function persistSave(save) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (_) {
      // Ignore storage quota / privacy mode issues
    }
  }

  const TUNING = {
    gridCols: 4,
    gridRows: 4,
    roadWidth: 144,
    lotSize: 440,
    sidewalkPad: 40,
    crosswalkWidth: 68,
    borderWall: 20,
    wallThickness: 16,
    singleDoorWidth: 38,
    doubleDoorWidth: 68,
    doorWidth: 68,
    playerRadius: 13,
    copRadius: 14,
    baseBagSlots: 6,
    rawHotPenalty: 0.55,
    hotCategoryBonus: 0.4,
    fenceSellTime: 0.85,
    baseExtractTime: 1.15,
    heatMax: 100,
    evadeCooldown: 9.0,
    captureTime: 0.85,
    smokeDuration: 5.5,
    smokeRadius: 112,
    dashCooldown: 2.8,
    dashDuration: 0.16,
    dashSpeedMult: 2.75,
    startingCops: 3,
    aimRange: 250,
    aimHalfAngle: 0.24,
    civScaredDuration: 10.0,
    civCallTime: 2.2,
    civDetectRange: 280,
    civHitRadius: 15,
    civKnockoutRange: 52,
    civKnockoutDuration: 30.0,
    gunshotNoiseRadius: 210,
    windowBreakNoiseRadius: 290,
    gunshotCooldown: 0.36,
    gunRange: 390,
    cameraHitRadius: 18,
    playerMaxHp: 100,
    copBulletDamage: 25,
    copGunRange: 290,
    copFireCooldown: 0.95,
    copAimWindup: 0.35,
    copAimSpread: 0.08,
    copHitRadius: 16,
    copDoorOpenTime: 0.55,
    copPatrolSpeed: 96,
    copPatrolHeatSpeed: 16,
    copInvestigateSpeed: 132,
    copInvestigateHeatSpeed: 22,
    copChaseSpeed: 164,
    copChaseHeatSpeed: 28,
    copSearchDuration: 1.0
  };

  window.TF.config = {
    ITEMS,
    HOT_CATEGORIES,
    RARITY_INFO,
    UPGRADES,
    TUNING,
    upgradeCost,
    defaultSave,
    loadSave,
    persistSave
  };
})();
