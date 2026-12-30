(function () {
  window.TF = window.TF || {};

  // Loot catalog:
  // kind: "cash" banks 100% directly at extraction.
  // kind: "hot" sells at the Fence for 100% (+ hot category & Fence Rep bonus),
  //       or is kept in your bag on extraction to store in the RV Safe or fence on a future run.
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
    },
    craft_sixpack: {
      id: "craft_sixpack",
      name: "Craft Six-Pack",
      kind: "hot",
      category: "alcohol",
      rarity: 1,
      value: 65,
      lootTime: 0.75,
      heatGain: 7,
      color: "#fb923c",
      label: "6PK"
    },
    house_wine: {
      id: "house_wine",
      name: "House Wine Bottle",
      kind: "hot",
      category: "alcohol",
      rarity: 1,
      value: 110,
      lootTime: 0.85,
      heatGain: 9,
      color: "#e11d48",
      label: "WIN"
    },
    top_shelf_whiskey: {
      id: "top_shelf_whiskey",
      name: "Top-Shelf Whiskey",
      kind: "hot",
      category: "alcohol",
      rarity: 2,
      value: 240,
      lootTime: 1.0,
      heatGain: 13,
      color: "#d97706",
      label: "WHK"
    },
    vintage_champagne: {
      id: "vintage_champagne",
      name: "Vintage Champagne",
      kind: "hot",
      category: "alcohol",
      rarity: 3,
      value: 420,
      lootTime: 1.35,
      heatGain: 18,
      color: "#fde047",
      label: "CHP"
    },
    rare_scotch: {
      id: "rare_scotch",
      name: "30-Yr Rare Scotch",
      kind: "hot",
      category: "alcohol",
      rarity: 4,
      value: 680,
      lootTime: 1.7,
      heatGain: 26,
      color: "#b45309",
      label: "SCT"
    }
  };

  const HOT_CATEGORIES = [
    { id: "electronics", name: "Electronics", color: "#38bdf8" },
    { id: "jewelry", name: "Jewelry", color: "#e879f9" },
    { id: "bullion", name: "Bullion", color: "#f5b942" },
    { id: "alcohol", name: "Alcohol", color: "#f97316" }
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
    },
    {
      id: "toolbelt",
      name: "Tool Belt",
      desc: "Add +1 extra gear slot to your tool belt (up to 3 slots).",
      maxLevel: 2,
      baseCost: 400,
      costMult: 2.0
    },
    {
      id: "concealment",
      name: "Concealment",
      desc: "Carry more stolen physical items unseen (2 → 3 → 4 → 5 → 6). Permanent.",
      maxLevel: 4,
      baseCost: 750,
      costMult: 2.2,
      tierCosts: [750, 2000, 4500, 9000]
    },
    {
      id: "gearSlots",
      name: "Gear Belt",
      desc: "Add +1 permanent slot to your Gear Belt (up to 3 slots). Equip distinct bags or future M6 gear.",
      maxLevel: 2,
      baseCost: 400,
      costMult: 2.0,
      tierCosts: [400, 800]
    },
    {
      id: "safe",
      name: "RV Safe",
      desc: "Expand your RV Safe storage grid from 3×3 up to 6×6 (9 → 16 → 25 → 36 slots).",
      maxLevel: 3,
      baseCost: 450,
      costMult: 1.9
    }
  ];

  // Extensible Gear Belt registry (M2 bags; M6 utility tools plug in here later)
  const GEAR_ITEMS = {
    waist_pouch: {
      id: "waist_pouch",
      name: "Hidden Waist Pouch",
      shortName: "Pouch",
      category: "bag",
      cost: 600,
      concealBonus: 1,
      color: "#38bdf8",
      desc: "Adds +1 concealed physical item while equipped. Lost on capture or fatal fall. Cannot stack duplicates."
    },
    false_bottom_satchel: {
      id: "false_bottom_satchel",
      name: "False-Bottom Satchel",
      shortName: "Satchel",
      category: "bag",
      cost: 2200,
      concealBonus: 2,
      color: "#a78bfa",
      desc: "Adds +2 concealed physical items while equipped. Distinct bags stack across slots. Lost on capture or fatal fall."
    }
  };

  const GEAR_SHOP_ORDER = ["waist_pouch", "false_bottom_satchel"];

  const TOOLBELT_ITEMS = {
    silent_lockpick: {
      id: "silent_lockpick",
      name: "Silent Lockpick",
      shortName: "Silent Pick",
      cost: 220,
      maxStack: 3,
      color: "#38bdf8",
      desc: "Steal your next alarmed item without setting off the alarm. Consumed on use. Stacks up to 3."
    },
    speed_lockpick: {
      id: "speed_lockpick",
      name: "Speed Lockpick",
      shortName: "Speed Pick",
      cost: 160,
      maxStack: 3,
      color: "#f5b942",
      desc: "Lockpick your next locked door 2× faster. Consumed on unlock. Stacks up to 3."
    },
    armor_plate: {
      id: "armor_plate",
      name: "Armor Plate",
      shortName: "Armor Plate",
      cost: 260,
      maxStack: 3,
      color: "#60a5fa",
      desc: "Absorb the next police bullet hit without taking damage. Consumed on hit. Stacks up to 3."
    },
    brass_knuckles: {
      id: "brass_knuckles",
      name: "Brass Knuckles",
      shortName: "Knuckles",
      cost: 180,
      maxStack: 3,
      color: "#f59e0b",
      desc: "Your next takedown lasts 30s longer (60s total). Consumed on use. Stacks up to 3."
    },
    zapper: {
      id: "zapper",
      name: "Zapper",
      shortName: "Zapper",
      cost: 300,
      maxStack: 3,
      color: "#22d3ee",
      desc: "Hack your next security box 2× faster and open all locked doors in that building on completion. Consumed on use. Stacks up to 3."
    }
  };

  const TOOLBELT_SHOP_ORDER = ["silent_lockpick", "speed_lockpick", "armor_plate", "brass_knuckles", "zapper"];

  const HIDEOUT_ITEMS = {
    campfire: {
      id: "campfire",
      name: "Campfire",
      cost: 250,
      radius: 20,
      desc: "A stone-ring campfire that casts warm flickering light across your hideout yard. Place anywhere in the yard."
    },
    shooting_target: {
      id: "shooting_target",
      name: "Shooting Target",
      cost: 300,
      radius: 16,
      hitRadius: 19,
      desc: "A steel bullseye target that rings a metallic bell when shot. Practice your aim in the hideout yard."
    },
    lawn_chair: {
      id: "lawn_chair",
      name: "Lawn Chair",
      cost: 120,
      radius: 15,
      desc: "A striped folding lawn chair for kicking back between heists. Place as many as you like."
    },
    lawn_flamingo: {
      id: "lawn_flamingo",
      name: "Lawn Flamingo",
      cost: 80,
      radius: 11,
      desc: "A classic bright-pink plastic yard flamingo. Nothing says subtle safehouse like a whole flock."
    }
  };

  const HIDEOUT_SHOP_ORDER = ["campfire", "shooting_target", "lawn_chair", "lawn_flamingo"];

  const HIDEOUT_SHELTER_LEVELS = [
    {
      level: 0,
      id: "tent",
      name: "Camp Tent",
      cost: 0,
      desc: "Compact canvas tent with a sleeping bag and laptop terminal. No safe."
    },
    {
      level: 1,
      id: "rv",
      name: "Hideout RV",
      cost: 900,
      desc: "Walk-in RV with desktop computer, bunk, kitchenette, and an RV Safe for storing loot & gear."
    },
    {
      level: 2,
      id: "luxury_rv",
      name: "Luxury Coach RV",
      cost: 2400,
      desc: "Massive obsidian-and-gold luxury motor coach with a triple-monitor command desk, king bed, lounge sofa, granite galley, and gold-trimmed vault safe."
    }
  ];

  const HIDEOUT_PATH_STYLES = {
    dirt: {
      id: "dirt",
      name: "Dirt Path",
      cost: 0,
      desc: "Worn dirt track from the front gate to your shelter."
    },
    stone: {
      id: "stone",
      name: "Stone Path",
      cost: 350,
      desc: "Hand-laid flagstone walkway with mortar seams and mossy edges."
    },
    paved: {
      id: "paved",
      name: "Paved Path",
      cost: 500,
      desc: "Smooth dark asphalt walkway with crisp concrete curbing."
    }
  };

  const HIDEOUT_PATH_ORDER = ["dirt", "stone", "paved"];

  const HIDEOUT_GRASS_LEVELS = [
    {
      level: 0,
      id: "patchy",
      name: "Patchy Grass",
      cost: 0,
      desc: "Overgrown yard with bare dirt blotches, pebbles, and dry weeds."
    },
    {
      level: 1,
      id: "seeded",
      name: "Filled-In Lawn",
      cost: 300,
      desc: "Reseeded lawn that fills in bare dirt patches and pebbles with healthy green grass."
    },
    {
      level: 2,
      id: "lush",
      name: "Lush Turf",
      cost: 600,
      desc: "Manicured emerald turf with mowing stripes, soft grass tufts, and clover blossoms."
    }
  ];

  const HIDEOUT_PATH_LIGHTS_DEF = {
    cost: 400,
    name: "Pathway Lights",
    desc: "Warm driveway lamp posts spaced wide along both sides of your entrance path — plenty of clearance for a getaway vehicle."
  };

  const PLAYER_APPEARANCE_DEFAULTS = {
    head: "#1e293b",
    body: "#f5b942",
    shoes: "#0f172a",
    backpack: "#44403c"
  };

  const PLAYER_COLOR_SWATCHES = [
    "#1e293b",
    "#0f172a",
    "#f5b942",
    "#ef4444",
    "#3b82f6",
    "#22c55e",
    "#a855f7",
    "#ec4899",
    "#f97316",
    "#14b8a6",
    "#6b7280",
    "#e2e8f0",
    "#78350f"
  ];

  function sanitizeAppearance(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const hexRe = /^#[0-9a-fA-F]{6}$/;
    const pick = (key) =>
      typeof src[key] === "string" && hexRe.test(src[key])
        ? src[key].toLowerCase()
        : PLAYER_APPEARANCE_DEFAULTS[key];
    return {
      head: pick("head"),
      body: pick("body"),
      shoes: pick("shoes"),
      backpack: pick("backpack")
    };
  }

  function cloneAppearance(a) {
    return { ...sanitizeAppearance(a) };
  }

  const HUMANOID_VARIANTS = {
    cop: [
      { id: "cop_navy", skin: "#e6ba96", hair: "#1f1916", hat: "#0f172a", shirt: "#1e3a8a", shirtAccent: "#facc15", shirtPattern: "uniform", pants: "#0f172a", shoes: "#020617", belt: "#0b0f17", badge: "#facc15", shortSleeve: false },
      { id: "cop_cobalt", skin: "#c88f65", hair: "#141414", hat: "#111827", shirt: "#1d4ed8", shirtAccent: "#e2e8f0", shirtPattern: "uniform", pants: "#111827", shoes: "#090d16", belt: "#0b0f17", badge: "#facc15", shortSleeve: true },
      { id: "cop_slate", skin: "#8d5b3c", hair: "#0f0f10", hat: "#0f172a", shirt: "#334155", shirtAccent: "#38bdf8", shirtPattern: "uniform", pants: "#0f172a", shoes: "#020617", belt: "#090d16", badge: "#cbd5e1", shortSleeve: false },
      { id: "cop_patrol", skin: "#f0c8a8", hair: "#4a3321", hat: "#172554", shirt: "#1e40af", shirtAccent: "#facc15", shirtPattern: "uniform", pants: "#172554", shoes: "#020617", belt: "#0b0f17", badge: "#facc15", shortSleeve: true }
    ],
    clerk: [
      { id: "clerk_blue", skin: "#e8be9e", hair: "#3f2e21", shirt: "#0ea5e9", shirtAccent: "#1e3a8a", shirtPattern: "apron", pants: "#334155", shoes: "#1e293b", belt: "#111827", shortSleeve: true },
      { id: "clerk_green", skin: "#c68e62", hair: "#1c1917", shirt: "#16a34a", shirtAccent: "#f8fafc", shirtPattern: "apron", pants: "#1f2937", shoes: "#111827", belt: "#1c1917", shortSleeve: true },
      { id: "clerk_red", skin: "#f0cbb0", hair: "#6b3d24", shirt: "#dc2626", shirtAccent: "#fef3c7", shirtPattern: "apron", pants: "#374151", shoes: "#0f172a", belt: "#1f2937", shortSleeve: true }
    ],
    jeweler: [
      { id: "jeweler_charcoal", skin: "#f0c9ad", hair: "#27272a", shirt: "#1f2937", shirtAccent: "#f5b942", shirtPattern: "suit", pants: "#111827", shoes: "#090d16", belt: "#090d16", shortSleeve: false },
      { id: "jeweler_burgundy", skin: "#d19b72", hair: "#1e1b18", shirt: "#581c3a", shirtAccent: "#e2e8f0", shirtPattern: "suit", pants: "#18181b", shoes: "#090d16", belt: "#090d16", shortSleeve: false },
      { id: "jeweler_navy", skin: "#9a6443", hair: "#141414", shirt: "#1e293b", shirtAccent: "#d946ef", shirtPattern: "suit", pants: "#0f172a", shoes: "#090d16", belt: "#090d16", shortSleeve: false }
    ],
    pawnbroker: [
      { id: "pawn_olive", skin: "#dfaf8c", hair: "#475569", shirt: "#6b4f35", shirtAccent: "#4d7c0f", shirtPattern: "vest", pants: "#292524", shoes: "#1c1917", belt: "#1c1917", shortSleeve: false },
      { id: "pawn_rust", skin: "#b87f58", hair: "#292524", shirt: "#9a3412", shirtAccent: "#334155", shirtPattern: "vest", pants: "#1e293b", shoes: "#0f172a", belt: "#111827", shortSleeve: true },
      { id: "pawn_denim", skin: "#ecc3a5", hair: "#78350f", shirt: "#3b5998", shirtAccent: "#78350f", shirtPattern: "vest", pants: "#334155", shoes: "#1c1917", belt: "#1c1917", shortSleeve: false }
    ],
    teller: [
      { id: "teller_crisp", skin: "#e8be9e", hair: "#3b2618", shirt: "#e2e8f0", shirtAccent: "#1e3a8a", shirtPattern: "suit", pants: "#1e293b", shoes: "#0f172a", belt: "#0f172a", shortSleeve: false },
      { id: "teller_sky", skin: "#c99269", hair: "#18181b", shirt: "#bae6fd", shirtAccent: "#0f172a", shirtPattern: "suit", pants: "#1f2937", shoes: "#090d16", belt: "#0f172a", shortSleeve: false },
      { id: "teller_slate", skin: "#8d5b3c", hair: "#141414", shirt: "#cbd5e1", shirtAccent: "#b45309", shirtPattern: "suit", pants: "#0f172a", shoes: "#090d16", belt: "#0f172a", shortSleeve: false }
    ],
    attendant: [
      { id: "att_teal", skin: "#e4b693", hair: "#27272a", shirt: "#0f766e", shirtAccent: "#facc15", shirtPattern: "workshirt", pants: "#1e293b", shoes: "#0f172a", belt: "#0f172a", shortSleeve: true },
      { id: "att_cobalt", skin: "#b98057", hair: "#18181b", shirt: "#2563eb", shirtAccent: "#fb923c", shirtPattern: "workshirt", pants: "#1f2937", shoes: "#111827", belt: "#111827", shortSleeve: true },
      { id: "att_gray", skin: "#f0cbb0", hair: "#52525b", shirt: "#475569", shirtAccent: "#38bdf8", shirtPattern: "workshirt", pants: "#0f172a", shoes: "#020617", belt: "#111827", shortSleeve: true }
    ],
    guard: [
      { id: "guard_slate", skin: "#d9a37b", hair: "#1f2937", hat: "#1f2937", shirt: "#475569", shirtAccent: "#e2e8f0", shirtPattern: "uniform", pants: "#1e293b", shoes: "#0f172a", belt: "#0b0f17", badge: "#cbd5e1", shortSleeve: false },
      { id: "guard_dark", skin: "#915d3e", hair: "#0f0f10", hat: "#0f172a", shirt: "#334155", shirtAccent: "#facc15", shirtPattern: "uniform", pants: "#0f172a", shoes: "#020617", belt: "#0b0f17", badge: "#cbd5e1", shortSleeve: true },
      { id: "guard_steel", skin: "#e8be9e", hair: "#3f2e21", hat: "#1e293b", shirt: "#64748b", shirtAccent: "#38bdf8", shirtPattern: "uniform", pants: "#1e293b", shoes: "#0f172a", belt: "#111827", badge: "#cbd5e1", shortSleeve: false }
    ],
    barista_clerk: [
      { id: "barista_espresso", skin: "#e8be9e", hair: "#3f2e21", shirt: "#292524", shirtAccent: "#d97706", shirtPattern: "apron", pants: "#1c1917", shoes: "#0c0a09", belt: "#1c1917", shortSleeve: true },
      { id: "barista_charcoal", skin: "#c68e62", hair: "#1c1917", shirt: "#334155", shirtAccent: "#fef3c7", shirtPattern: "apron", pants: "#0f172a", shoes: "#090d16", belt: "#111827", shortSleeve: true },
      { id: "barista_forest", skin: "#f0cbb0", hair: "#6b3d24", shirt: "#14532d", shirtAccent: "#f59e0b", shirtPattern: "apron", pants: "#1f2937", shoes: "#0f172a", belt: "#1c1917", shortSleeve: true }
    ],
    attendant_clerk: [
      { id: "attclerk_red", skin: "#e4b693", hair: "#27272a", hat: "#991b1b", shirt: "#334155", shirtAccent: "#ef4444", shirtPattern: "vest", pants: "#1e293b", shoes: "#0f172a", belt: "#0f172a", shortSleeve: true },
      { id: "attclerk_amber", skin: "#b98057", hair: "#18181b", hat: "#b45309", shirt: "#1f2937", shirtAccent: "#f59e0b", shirtPattern: "vest", pants: "#111827", shoes: "#090d16", belt: "#111827", shortSleeve: true },
      { id: "attclerk_teal", skin: "#f0cbb0", hair: "#52525b", hat: "#0f766e", shirt: "#475569", shirtAccent: "#14b8a6", shirtPattern: "vest", pants: "#0f172a", shoes: "#020617", belt: "#111827", shortSleeve: true }
    ],
    liquor_clerk: [
      { id: "liq_cream", skin: "#dfaf8c", hair: "#3b2618", shirt: "#e7e5e4", shirtAccent: "#1f2937", shirtPattern: "vest", pants: "#18181b", shoes: "#090d16", belt: "#090d16", shortSleeve: false },
      { id: "liq_burgundy", skin: "#9a6443", hair: "#141414", shirt: "#9f1239", shirtAccent: "#111827", shirtPattern: "vest", pants: "#0f172a", shoes: "#090d16", belt: "#090d16", shortSleeve: false },
      { id: "liq_slate", skin: "#ecc3a5", hair: "#27272a", shirt: "#cbd5e1", shirtAccent: "#27272a", shirtPattern: "vest", pants: "#1e293b", shoes: "#0f172a", belt: "#111827", shortSleeve: false }
    ],
    civilian: [
      { id: "civ_sky", skin: "#e8be9e", hair: "#3f2e21", shirt: "#0ea5e9", shirtAccent: "#e0f2fe", shirtPattern: "casual", pants: "#334155", shoes: "#1e293b", belt: "#1e293b", shortSleeve: true },
      { id: "civ_emerald", skin: "#c68e62", hair: "#1e293b", shirt: "#10b981", shirtAccent: "#064e3b", shirtPattern: "hoodie", pants: "#1f2937", shoes: "#111827", belt: "#111827", shortSleeve: false },
      { id: "civ_amber", skin: "#8d5b3c", hair: "#18181b", shirt: "#f97316", shirtAccent: "#fef3c7", shirtPattern: "casual", pants: "#374151", shoes: "#0f172a", belt: "#1f2937", shortSleeve: true },
      { id: "civ_violet", skin: "#f0cbb0", hair: "#52525b", shirt: "#a855f7", shirtAccent: "#f3e8ff", shirtPattern: "hoodie", pants: "#1e293b", shoes: "#0f172a", belt: "#0f172a", shortSleeve: false }
    ],
    civ_commuter: [
      { id: "comm_navy", skin: "#e8be9e", hair: "#27272a", shirt: "#1e3a5f", shirtAccent: "#cbd5e1", shirtPattern: "suit", pants: "#1e293b", shoes: "#0f172a", belt: "#111827", shortSleeve: false, shorts: false },
      { id: "comm_camel", skin: "#c88f65", hair: "#1c1917", shirt: "#9a7b56", shirtAccent: "#1f2937", shirtPattern: "vest", pants: "#292524", shoes: "#1c1917", belt: "#1c1917", shortSleeve: false, shorts: false },
      { id: "comm_charcoal", skin: "#f0cbb0", hair: "#52525b", shirt: "#334155", shirtAccent: "#38bdf8", shirtPattern: "suit", pants: "#0f172a", shoes: "#090d16", belt: "#090d16", shortSleeve: false, shorts: false },
      { id: "comm_plum", skin: "#8d5b3c", hair: "#141414", shirt: "#5b2140", shirtAccent: "#e2e8f0", shirtPattern: "suit", pants: "#18181b", shoes: "#090d16", belt: "#090d16", shortSleeve: false, shorts: false }
    ],
    civ_shopper: [
      { id: "shop_coral", skin: "#ecc3a5", hair: "#4a3321", shirt: "#fb7185", shirtAccent: "#fff1f2", shirtPattern: "casual", pants: "#334155", shoes: "#1e293b", belt: "#1e293b", shortSleeve: true, shorts: false },
      { id: "shop_teal", skin: "#c68e62", hair: "#1e1b18", shirt: "#14b8a6", shirtAccent: "#0f172a", shirtPattern: "hoodie", pants: "#1e293b", shoes: "#0f172a", belt: "#111827", shortSleeve: false, shorts: false },
      { id: "shop_ochre", skin: "#9a6443", hair: "#141414", shirt: "#eab308", shirtAccent: "#422006", shirtPattern: "vest", pants: "#374151", shoes: "#111827", belt: "#111827", shortSleeve: true, shorts: false },
      { id: "shop_indigo", skin: "#f0c8a8", hair: "#6b3d24", shirt: "#6366f1", shirtAccent: "#e0e7ff", shirtPattern: "hoodie", pants: "#1f2937", shoes: "#0f172a", belt: "#111827", shortSleeve: false, shorts: false }
    ],
    civ_jogger: [
      { id: "jog_lime", skin: "#e8be9e", hair: "#27272a", shirt: "#84cc16", shirtAccent: "#1a2e05", shirtPattern: "workshirt", pants: "#1e293b", shoes: "#f8fafc", belt: "#0f172a", shortSleeve: true, shorts: true },
      { id: "jog_cyan", skin: "#b87f58", hair: "#141414", shirt: "#06b6d4", shirtAccent: "#ecfeff", shirtPattern: "casual", pants: "#0f172a", shoes: "#fb923c", belt: "#0f172a", shortSleeve: true, shorts: true },
      { id: "jog_orange", skin: "#f0cbb0", hair: "#78350f", shirt: "#f97316", shirtAccent: "#1e293b", shirtPattern: "workshirt", pants: "#334155", shoes: "#38bdf8", belt: "#1e293b", shortSleeve: true, shorts: true },
      { id: "jog_magenta", skin: "#8d5b3c", hair: "#0f0f10", shirt: "#ec4899", shirtAccent: "#fdf2f8", shirtPattern: "casual", pants: "#18181b", shoes: "#facc15", belt: "#111827", shortSleeve: true, shorts: true }
    ]
  };

  function hashVariantSeed(val) {
    if (typeof val === "number" && Number.isFinite(val)) return Math.abs(Math.floor(val));
    const s = String(val == null ? 0 : val);
    let h = 0;
    for (let i = 0; i < s.length; i++) {
      h = ((h * 31) + s.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  function resolveHumanoidVariant(role, seedOrIndex, customAppearance) {
    if (role === "player") {
      const app = sanitizeAppearance(customAppearance);
      return {
        id: `player_${app.head}_${app.body}_${app.shoes}_${app.backpack}`,
        skin: "#e8be9e",
        hair: app.head,
        hat: app.head,
        shirt: app.body,
        shirtAccent: "#f5b942",
        shirtPattern: "hoodie",
        pants: "#1e293b",
        shoes: app.shoes,
        belt: "#111827",
        backpack: app.backpack,
        shortSleeve: false,
        shorts: false
      };
    }
    const list = HUMANOID_VARIANTS[role] || HUMANOID_VARIANTS.civilian;
    const idx = hashVariantSeed(seedOrIndex) % list.length;
    const entry = list[idx];
    return { ...entry, shorts: Boolean(entry.shorts) };
  }

  const HIDEOUT_SHED_DEF = {
    cost: 750,
    size: 200,
    wallThickness: 10,
    name: "Hideout Shed",
    desc: "A square wooden shed (~RV size) with doors on all 4 sides. Unlocks the Shed tab and can be repositioned anytime."
  };

  const SHED_UPGRADES = [
    {
      id: "metal",
      name: "Reinforced Metal Shed",
      cost: 950,
      desc: "Upgrades your wooden shed to corrugated brushed steel walls, epoxy workshop flooring, diamond-plate thresholds, and corner LED sconces."
    },
    {
      id: "couch",
      name: "Comfy Couch",
      cost: 350,
      desc: "A plush three-seater couch tucked neatly inside your shed for kicking back between heists."
    }
  ];

  function defaultHideoutUpgrades() {
    return {
      shelterLevel: 0,
      pathUnlocked: ["dirt"],
      pathStyle: "dirt",
      pathLights: false,
      grassLevel: 0,
      shed: {
        owned: false,
        placed: false,
        x: 0,
        y: 0,
        upgrades: {
          metal: false,
          couch: false
        }
      }
    };
  }

  function sanitizeHideoutUpgrades(raw) {
    const def = defaultHideoutUpgrades();
    if (!raw || typeof raw !== "object") return def;

    const maxShelter = HIDEOUT_SHELTER_LEVELS.length - 1;
    const rawShelter = Math.floor(Number(raw.shelterLevel));
    const shelterLevel = Number.isFinite(rawShelter)
      ? Math.max(0, Math.min(maxShelter, rawShelter))
      : 0;

    const maxGrass = HIDEOUT_GRASS_LEVELS.length - 1;
    const rawGrass = Math.floor(Number(raw.grassLevel));
    const grassLevel = Number.isFinite(rawGrass)
      ? Math.max(0, Math.min(maxGrass, rawGrass))
      : 0;

    const pathUnlocked = ["dirt"];
    if (Array.isArray(raw.pathUnlocked)) {
      for (const id of raw.pathUnlocked) {
        if (HIDEOUT_PATH_STYLES[id] && !pathUnlocked.includes(id)) {
          pathUnlocked.push(id);
        }
      }
    }

    const pathStyle =
      typeof raw.pathStyle === "string" && pathUnlocked.includes(raw.pathStyle)
        ? raw.pathStyle
        : "dirt";

    const rawShed = raw.shed && typeof raw.shed === "object" ? raw.shed : {};
    const shedOwned = Boolean(rawShed.owned);
    const sx = Number(rawShed.x);
    const sy = Number(rawShed.y);
    const shedPlaced = shedOwned && Boolean(rawShed.placed) && Number.isFinite(sx) && Number.isFinite(sy);
    const rawShedUpgrades = rawShed.upgrades && typeof rawShed.upgrades === "object" ? rawShed.upgrades : {};

    return {
      shelterLevel,
      pathUnlocked,
      pathStyle,
      pathLights: Boolean(raw.pathLights),
      grassLevel,
      shed: {
        owned: shedOwned,
        placed: shedPlaced,
        x: shedPlaced ? Math.round(sx) : 0,
        y: shedPlaced ? Math.round(sy) : 0,
        upgrades: {
          metal: shedOwned && Boolean(rawShedUpgrades.metal),
          couch: shedOwned && Boolean(rawShedUpgrades.couch)
        }
      }
    };
  }

  function cloneHideoutUpgrades(u) {
    const clean = sanitizeHideoutUpgrades(u);
    return {
      shelterLevel: clean.shelterLevel,
      pathUnlocked: clean.pathUnlocked.slice(),
      pathStyle: clean.pathStyle,
      pathLights: clean.pathLights,
      grassLevel: clean.grassLevel,
      shed: {
        owned: clean.shed.owned,
        placed: clean.shed.placed,
        x: clean.shed.x,
        y: clean.shed.y,
        upgrades: {
          metal: clean.shed.upgrades.metal,
          couch: clean.shed.upgrades.couch
        }
      }
    };
  }

  function createHideoutItemUid(existingItems) {
    const used = new Set();
    let maxNum = 0;
    if (Array.isArray(existingItems)) {
      for (const it of existingItems) {
        if (it && typeof it.uid === "string" && it.uid) {
          used.add(it.uid);
          const m = /^hi_(\d+)$/.exec(it.uid);
          if (m) {
            const n = Number(m[1]);
            if (Number.isFinite(n) && n > maxNum) maxNum = n;
          }
        }
      }
    }
    let next = maxNum + 1;
    while (used.has(`hi_${next}`)) next++;
    return `hi_${next}`;
  }

  function sanitizeHideoutItems(raw) {
    if (!Array.isArray(raw)) return [];
    const reservedUids = new Set();
    for (let i = 0; i < raw.length; i++) {
      const entry = raw[i];
      if (entry && typeof entry === "object" && typeof entry.uid === "string" && entry.uid.trim()) {
        reservedUids.add(entry.uid.trim());
      }
    }
    const usedUids = new Set();
    const out = [];
    let nextSeq = 1;
    for (let i = 0; i < raw.length; i++) {
      const entry = raw[i];
      if (!entry || typeof entry !== "object") continue;
      if (!HIDEOUT_ITEMS[entry.id]) continue;
      let uid = typeof entry.uid === "string" && entry.uid.trim() ? entry.uid.trim() : "";
      if (!uid || usedUids.has(uid)) {
        while (usedUids.has(`hi_${nextSeq}`) || reservedUids.has(`hi_${nextSeq}`)) nextSeq++;
        uid = `hi_${nextSeq++}`;
      }
      usedUids.add(uid);
      const wantsPlaced = Boolean(entry.placed);
      const x = Number(entry.x);
      const y = Number(entry.y);
      const validCoords = wantsPlaced && Number.isFinite(x) && Number.isFinite(y);
      out.push({
        uid,
        id: entry.id,
        placed: validCoords,
        x: validCoords ? Math.round(x) : 0,
        y: validCoords ? Math.round(y) : 0
      });
    }
    return out;
  }

  function cloneHideoutItems(items) {
    return sanitizeHideoutItems(items).map((it) => ({ ...it }));
  }

  function upgradeCost(upgradeDef, currentLevel) {
    if (Array.isArray(upgradeDef.tierCosts) && upgradeDef.tierCosts[currentLevel] != null) {
      return upgradeDef.tierCosts[currentLevel];
    }
    return Math.round((upgradeDef.baseCost * Math.pow(upgradeDef.costMult, currentLevel)) / 10) * 10;
  }

  function baseConcealLimit(upgrades) {
    const base = (TUNING && TUNING.baseConcealLimit != null) ? TUNING.baseConcealLimit : 2;
    const lvl = Math.min(4, Math.max(0, (upgrades && upgrades.concealment) || 0));
    return base + lvl;
  }

  function maxGearSlots(upgrades) {
    const base = (TUNING && TUNING.baseGearSlots != null) ? TUNING.baseGearSlots : 1;
    const cap = (TUNING && TUNING.maxGearSlots != null) ? TUNING.maxGearSlots : 3;
    const lvl = Math.min(cap - base, Math.max(0, (upgrades && upgrades.gearSlots) || 0));
    return base + lvl;
  }

  function sanitizeGearLoadout(raw, maxSlots) {
    const cap = Math.max(0, maxSlots != null ? maxSlots : 1);
    if (!Array.isArray(raw) || cap <= 0) return [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < raw.length && out.length < cap; i++) {
      const id = typeof raw[i] === "string" ? raw[i] : (raw[i] && raw[i].id);
      if (!id || !GEAR_ITEMS[id] || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
    return out;
  }

  function cloneGearLoadout(raw) {
    return Array.isArray(raw) ? raw.slice() : [];
  }

  function canEquipGearItem(gearLoadout, maxSlots, itemId) {
    if (!GEAR_ITEMS[itemId]) return false;
    const list = Array.isArray(gearLoadout) ? gearLoadout : [];
    if (list.includes(itemId)) return false;
    return list.length < maxSlots;
  }

  function getEffectiveConcealLimit(upgrades, gearLoadout) {
    let total = baseConcealLimit(upgrades);
    const list = Array.isArray(gearLoadout) ? gearLoadout : [];
    const seen = new Set();
    for (let i = 0; i < list.length; i++) {
      const id = list[i];
      if (!id || seen.has(id) || !GEAR_ITEMS[id]) continue;
      seen.add(id);
      total += GEAR_ITEMS[id].concealBonus || 0;
    }
    return total;
  }

  function maxToolBeltSlots(upgrades) {
    return TUNING.baseToolBeltSlots + Math.min(2, Math.max(0, (upgrades && upgrades.toolbelt) || 0));
  }

  function safeGridSize(upgrades) {
    return TUNING.baseSafeGrid + Math.min(3, Math.max(0, (upgrades && upgrades.safe) || 0));
  }

  function maxSafeSlots(upgrades) {
    const g = safeGridSize(upgrades);
    return g * g;
  }

  function maxBagSlots(upgrades) {
    return TUNING.baseBagSlots + ((upgrades && upgrades.bag) || 0) * 2;
  }

  function sanitizeStorageEntry(entry) {
    if (!entry || typeof entry !== "object") return null;
    if (entry.kind === "tool" && TOOLBELT_ITEMS[entry.id]) {
      const def = TOOLBELT_ITEMS[entry.id];
      const count = Math.floor(Number(entry.count));
      if (!Number.isFinite(count) || count <= 0) return null;
      return { kind: "tool", id: def.id, count: Math.min(def.maxStack, count) };
    }
    if (ITEMS[entry.id]) {
      return { ...ITEMS[entry.id] };
    }
    return null;
  }

  function cloneStorageEntry(entry) {
    if (!entry) return null;
    return entry.kind === "tool"
      ? { kind: "tool", id: entry.id, count: entry.count }
      : { ...entry };
  }

  function cloneBag(bag) {
    if (!Array.isArray(bag)) return [];
    return bag.map(cloneStorageEntry).filter(Boolean);
  }

  function sanitizeBag(rawBag, maxSlots) {
    if (!Array.isArray(rawBag)) return [];
    const cap = Math.max(0, maxSlots || 0);
    const out = [];
    for (let i = 0; i < rawBag.length && out.length < cap; i++) {
      const clean = sanitizeStorageEntry(rawBag[i]);
      if (clean) out.push(clean);
    }
    return out;
  }

  function cloneSafe(safe) {
    if (!Array.isArray(safe)) return [];
    return safe.map((e) => (e ? cloneStorageEntry(e) : null));
  }

  function sanitizeSafe(rawSafe, maxSlots) {
    const cap = Math.max(0, maxSlots || 0);
    const out = new Array(cap).fill(null);
    if (!Array.isArray(rawSafe)) return out;
    for (let i = 0; i < rawSafe.length && i < cap; i++) {
      out[i] = sanitizeStorageEntry(rawSafe[i]);
    }
    return out;
  }

  function transferStorageItem(save, from, to) {
    if (!save || !from || !to) return false;
    const zones = { safe: true, toolbelt: true, bag: true };
    if (!zones[from.zone] || !zones[to.zone]) return false;

    const tbMax = maxToolBeltSlots(save.upgrades);
    const bagMax = maxBagSlots(save.upgrades);
    const safeMax = maxSafeSlots(save.upgrades);

    save.toolBelt = sanitizeToolBelt(save.toolBelt, tbMax);
    save.bag = sanitizeBag(save.bag, bagMax);
    save.safe = sanitizeSafe(save.safe, safeMax);

    const canAccept = (zone, item) => (zone === "toolbelt" ? item.kind === "tool" : true);

    const readSlot = (zone, idx) => {
      if (!Number.isInteger(idx) || idx < 0) return null;
      if (zone === "safe") return idx < safeMax ? save.safe[idx] : null;
      if (zone === "toolbelt") {
        const s = save.toolBelt[idx];
        return s ? { kind: "tool", id: s.id, count: s.count } : null;
      }
      const b = save.bag[idx];
      return b ? cloneStorageEntry(b) : null;
    };

    const writeSlot = (zone, idx, item) => {
      if (zone === "safe") {
        save.safe[idx] = item ? cloneStorageEntry(item) : null;
      } else if (zone === "toolbelt") {
        if (!item) {
          save.toolBelt.splice(idx, 1);
        } else if (idx < save.toolBelt.length) {
          save.toolBelt[idx] = { id: item.id, count: item.count };
        } else {
          save.toolBelt.push({ id: item.id, count: item.count });
        }
      } else {
        if (!item) {
          save.bag.splice(idx, 1);
        } else if (idx < save.bag.length) {
          save.bag[idx] = cloneStorageEntry(item);
        } else {
          save.bag.push(cloneStorageEntry(item));
        }
      }
    };

    const srcItem = readSlot(from.zone, from.index);
    if (!srcItem) return false;
    if (!canAccept(to.zone, srcItem)) return false;

    const zoneCap = (zone) => (zone === "safe" ? safeMax : zone === "toolbelt" ? tbMax : bagMax);

    // Explicit target slot transfer (merge / swap / place)
    if (to.index != null && Number.isInteger(to.index)) {
      if (to.index < 0 || to.index >= zoneCap(to.zone)) return false;
      if (from.zone === to.zone && from.index === to.index) return false;

      const dstItem = readSlot(to.zone, to.index);
      if (dstItem) {
        if (srcItem.kind === "tool" && dstItem.kind === "tool" && srcItem.id === dstItem.id) {
          const maxStack = TOOLBELT_ITEMS[srcItem.id].maxStack;
          const room = maxStack - dstItem.count;
          if (room <= 0) return false;
          const move = Math.min(room, srcItem.count);
          dstItem.count += move;
          srcItem.count -= move;
          writeSlot(to.zone, to.index, dstItem);
          writeSlot(from.zone, from.index, srcItem.count > 0 ? srcItem : null);
          return true;
        }
        // Swap
        if (!canAccept(from.zone, dstItem)) return false;
        writeSlot(to.zone, to.index, srcItem);
        writeSlot(from.zone, from.index, dstItem);
        return true;
      }

      // Target slot is empty
      if (from.zone === to.zone && to.zone !== "safe") {
        // Compact arrays have no meaningful empty slot at the end
        return false;
      }
      if (from.zone === "safe" && to.zone === "safe") {
        save.safe[to.index] = cloneStorageEntry(srcItem);
        save.safe[from.index] = null;
        return true;
      }
      // Cross-zone move to empty slot
      writeSlot(from.zone, from.index, null);
      if (to.zone === "safe") {
        save.safe[to.index] = cloneStorageEntry(srcItem);
      } else if (to.zone === "toolbelt") {
        save.toolBelt.push({ id: srcItem.id, count: srcItem.count });
      } else {
        save.bag.push(cloneStorageEntry(srcItem));
      }
      return true;
    }

    // Auto-placement transfer (to.index == null)
    if (from.zone === to.zone) return false;

    let remaining = srcItem.kind === "tool" ? srcItem.count : 1;
    let movedAny = false;

    // 1. Top up matching tool stacks in destination zone
    if (srcItem.kind === "tool") {
      const maxStack = TOOLBELT_ITEMS[srcItem.id].maxStack;
      const dstArr = to.zone === "safe" ? save.safe : to.zone === "toolbelt" ? save.toolBelt : save.bag;
      for (let i = 0; i < dstArr.length && remaining > 0; i++) {
        const entry = dstArr[i];
        if (!entry) continue;
        const isMatch = to.zone === "toolbelt"
          ? entry.id === srcItem.id
          : entry.kind === "tool" && entry.id === srcItem.id;
        if (isMatch && entry.count < maxStack) {
          const take = Math.min(remaining, maxStack - entry.count);
          entry.count += take;
          remaining -= take;
          movedAny = true;
        }
      }
    }

    // 2. Place remaining item / stack into first empty slot
    if (remaining > 0) {
      const payload = srcItem.kind === "tool"
        ? { kind: "tool", id: srcItem.id, count: remaining }
        : cloneStorageEntry(srcItem);
      if (to.zone === "safe") {
        const emptyIdx = save.safe.findIndex((s) => s === null);
        if (emptyIdx >= 0) {
          save.safe[emptyIdx] = payload;
          remaining = 0;
          movedAny = true;
        }
      } else if (to.zone === "toolbelt") {
        if (save.toolBelt.length < tbMax) {
          save.toolBelt.push({ id: payload.id, count: payload.count });
          remaining = 0;
          movedAny = true;
        }
      } else {
        if (save.bag.length < bagMax) {
          save.bag.push(payload);
          remaining = 0;
          movedAny = true;
        }
      }
    }

    if (!movedAny) return false;

    if (remaining <= 0) {
      writeSlot(from.zone, from.index, null);
    } else {
      srcItem.count = remaining;
      writeSlot(from.zone, from.index, srcItem);
    }
    return true;
  }

  function cloneToolBelt(toolBelt) {
    if (!Array.isArray(toolBelt)) return [];
    return toolBelt.map((slot) => ({ id: slot.id, count: slot.count }));
  }

  function sanitizeToolBelt(rawBelt, maxSlots) {
    if (!Array.isArray(rawBelt)) return [];
    const cap = Math.max(0, maxSlots || 0);
    const out = [];
    for (let i = 0; i < rawBelt.length && out.length < cap; i++) {
      const slot = rawBelt[i];
      if (!slot || typeof slot !== "object") continue;
      const def = TOOLBELT_ITEMS[slot.id];
      if (!def) continue;
      const count = Math.floor(Number(slot.count));
      if (!Number.isFinite(count) || count <= 0) continue;
      out.push({ id: def.id, count: Math.min(def.maxStack, count) });
    }
    return out;
  }

  function canAddToolBeltItem(toolBelt, maxSlots, itemId) {
    const def = TOOLBELT_ITEMS[itemId];
    if (!def || !Array.isArray(toolBelt)) return false;
    for (let i = 0; i < toolBelt.length; i++) {
      if (toolBelt[i].id === itemId && toolBelt[i].count < def.maxStack) {
        return true;
      }
    }
    return toolBelt.length < maxSlots;
  }

  function addToolBeltItem(toolBelt, maxSlots, itemId) {
    const def = TOOLBELT_ITEMS[itemId];
    if (!def || !Array.isArray(toolBelt)) return false;
    for (let i = 0; i < toolBelt.length; i++) {
      if (toolBelt[i].id === itemId && toolBelt[i].count < def.maxStack) {
        toolBelt[i].count += 1;
        return true;
      }
    }
    if (toolBelt.length < maxSlots) {
      toolBelt.push({ id: itemId, count: 1 });
      return true;
    }
    return false;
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
      lastCitySize: "medium",
      lastCityShape: "grid",
      lastTimeOfDay: "random",
      lastWeather: "random",
      upgrades: {
        bag: 0,
        lockpick: 0,
        shoes: 0,
        stealth: 0,
        smoke: 0,
        fence: 0,
        toolbelt: 0,
        concealment: 0,
        gearSlots: 0,
        safe: 0
      },
      toolBelt: [],
      gearUnlocked: GEAR_SHOP_ORDER.slice(),
      gearLoadout: [],
      bag: [],
      safe: Array(9).fill(null),
      hideoutItems: [],
      hideoutUpgrades: defaultHideoutUpgrades(),
      appearance: cloneAppearance(PLAYER_APPEARANCE_DEFAULTS),
      keyStash: {},
      keyLoadout: [],
      trackedTarget: null
    };
  }

  const MAX_KEY_LOADOUT = 3;

  const SAFE_SPAWN_CHANCES = {
    1: { vault: 0.35, public: 0.10 },
    2: { vault: 0.55, public: 0.20 },
    3: { vault: 0.75, public: 0.30 },
    4: { vault: 1.00, public: 0.40 }
  };

  const SEARCHABLE_CONFIG = {
    searchTime: 1.3,
    weights: { cash: 0.45, item: 0.25, key: 0.20, empty: 0.10 },
    cashRangeByTier: {
      1: [15, 40],
      2: [25, 60],
      3: [40, 80],
      4: [65, 130]
    },
    smallLootPool: [
      "phone_box",
      "tablet_slate",
      "watch_tray",
      "gold_bracelet",
      "craft_sixpack",
      "house_wine",
      "cash_box"
    ]
  };

  const SAFE_UNLOCK_TIME = 1.5;

  const SAFE_BONUS_KEY_CHANCE = 0.05;

  const SAFE_T3_GLOBAL_POOL = Object.values(ITEMS)
    .filter((it) => it && it.kind !== "cash" && (it.rarity || 0) >= 3)
    .map((it) => it.id);

  const SAFE_PAYLOAD_BY_TIER = {
    1: { cashRange: [500, 1100], itemCount: 1 },
    2: { cashRange: [900, 1550], itemCount: 1 },
    3: { cashRange: [1350, 2000], itemCount: 1 },
    4: { cashRange: [2200, 3500], itemCount: 1, bonusKeyChance: 0.10 }
  };

  const SAFE_BUILDING_LOOT_POOLS = {
    corner_store: ["vr_headset", "drone_pack", "vintage_champagne", "diamond_case", "gold_bar"],
    electronics: ["vr_headset", "drone_pack", "gpu_crate", "server_blade"],
    jewelry: ["diamond_case", "emerald_brooch", "royal_tiara", "faberge_egg"],
    pawn_shop: ["gold_bar", "gold_stack", "bearer_bonds", "diamond_case", "royal_tiara"],
    atm_plaza: ["gold_bar", "gold_stack", "bearer_bonds", "treasury_plates"],
    bank: ["gold_bar", "gold_stack", "bearer_bonds", "treasury_plates", "diamond_case"],
    restaurant: ["vintage_champagne", "rare_scotch"],
    gas_station: ["vintage_champagne", "rare_scotch", "vr_headset", "drone_pack"],
    liquor_store: ["vintage_champagne", "rare_scotch"],
    residential_home: ["diamond_case", "emerald_brooch", "royal_tiara", "vr_headset", "drone_pack", "vintage_champagne"]
  };

  const BUILDING_SHORT_NAMES = {
    bank: "Bank",
    jewelry: "Jewelry",
    electronics: "Tech",
    pawn_shop: "Pawn",
    corner_store: "Corner",
    atm_plaza: "ATM",
    restaurant: "Diner",
    gas_station: "Gas",
    liquor_store: "Liquor",
    residential_home: "Home"
  };

  const BUILDING_DISPLAY_NAMES = {
    bank: "Bank",
    jewelry: "Jewelry Store",
    electronics: "Electronics",
    pawn_shop: "Pawn Shop",
    corner_store: "Corner Store",
    atm_plaza: "ATM Plaza",
    restaurant: "Restaurant",
    gas_station: "Gas Station",
    liquor_store: "Liquor Store",
    residential_home: "Residential Home"
  };

  const KEY_POOL_BY_TIER = {
    1: [
      "corner_store:t1",
      "electronics:t1",
      "jewelry:t1",
      "pawn_shop:t1",
      "atm_plaza:t1",
      "bank:t1",
      "restaurant:t1",
      "gas_station:t1",
      "residential_home:t1"
    ],
    2: [
      "corner_store:t2",
      "electronics:t2",
      "jewelry:t2",
      "pawn_shop:t2",
      "atm_plaza:t2",
      "bank:t2",
      "restaurant:t2",
      "gas_station:t2",
      "liquor_store:t2"
    ],
    3: [
      "corner_store:t3",
      "electronics:t3",
      "jewelry:t3",
      "pawn_shop:t3",
      "atm_plaza:t3",
      "bank:t3",
      "restaurant:t3",
      "liquor_store:t3"
    ],
    4: [
      "bank:t4",
      "jewelry:t4",
      "electronics:t4"
    ]
  };

  const HEISTABLE_BUILDING_TYPES = new Set(Object.keys(SAFE_BUILDING_LOOT_POOLS));

  function parseArchetypeKey(key) {
    if (typeof key !== "string") return null;
    const m = /^([a-z_]+):t([1-4])$/.exec(key.trim());
    if (!m) return null;
    const type = m[1];
    const tier = Number(m[2]);
    if (!Object.prototype.hasOwnProperty.call(BUILDING_ARCHETYPES, type)) return null;
    return { type, tier, key: `${type}:t${tier}` };
  }

  function isValidKeyArchetype(key) {
    const parsed = parseArchetypeKey(key);
    if (!parsed) return false;
    if (!HEISTABLE_BUILDING_TYPES.has(parsed.type)) return false;
    return resolveArchetype(parsed.type, parsed.tier).archetypeKey === parsed.key;
  }

  function formatKeyName(archetypeKey) {
    const parsed = parseArchetypeKey(archetypeKey);
    if (!parsed) return String(archetypeKey || "Unknown Key");
    const label = BUILDING_DISPLAY_NAMES[parsed.type] || parsed.type;
    return `${label} T${parsed.tier} Key`;
  }

  function formatKeyShortLabel(archetypeKey) {
    const parsed = parseArchetypeKey(archetypeKey);
    if (!parsed) return String(archetypeKey || "Key");
    const label = BUILDING_SHORT_NAMES[parsed.type] || parsed.type;
    return `${label} T${parsed.tier}`;
  }

  function rollKeyDrop(rngObj, lotTier) {
    const t = Math.max(1, Math.min(4, Math.floor(Number(lotTier) || 1)));
    const next = typeof rngObj === "function" ? rngObj : () => rngObj.next();
    const r = next();
    let targetTier = t;
    if (t === 1) {
      targetTier = r < 0.82 ? 1 : 2;
    } else if (t === 2) {
      targetTier = r < 0.20 ? 1 : r < 0.80 ? 2 : 3;
    } else if (t === 3) {
      targetTier = r < 0.08 ? 1 : r < 0.36 ? 2 : r < 0.88 ? 3 : 4;
    } else {
      targetTier = r < 0.15 ? 2 : r < 0.55 ? 3 : 4;
    }
    const pool = KEY_POOL_BY_TIER[targetTier] || KEY_POOL_BY_TIER[1];
    const idx = Math.floor(next() * pool.length) % pool.length;
    return pool[idx];
  }

  function sanitizeKeyStash(raw) {
    const out = {};
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
    for (const k of Object.keys(raw)) {
      if (!isValidKeyArchetype(k)) continue;
      const n = Math.floor(Number(raw[k]));
      if (Number.isFinite(n) && n > 0) out[k] = n;
    }
    return out;
  }

  function cloneKeyStash(stash) {
    return sanitizeKeyStash(stash);
  }

  function sanitizeKeyLoadout(raw, keyStash) {
    if (!Array.isArray(raw)) return [];
    const stash = sanitizeKeyStash(keyStash);
    const used = {};
    const out = [];
    for (let i = 0; i < raw.length && out.length < MAX_KEY_LOADOUT; i++) {
      const k = raw[i];
      if (!isValidKeyArchetype(k)) continue;
      const avail = stash[k] || 0;
      const already = used[k] || 0;
      if (already >= avail) continue;
      used[k] = already + 1;
      out.push(k);
    }
    return out;
  }

  function sanitizeTrackedTarget(raw, keyStash) {
    if (!isValidKeyArchetype(raw)) return null;
    const stash = sanitizeKeyStash(keyStash);
    return (stash[raw] || 0) > 0 ? raw : null;
  }

  const SAVE_KEY = "tf_save_v1";

  const CITY_PRESETS = {
    small: {
      id: "small",
      label: "Small",
      gridSize: 3,
      freeformGridSize: 4,
      tileCount: 9,
      multiTileMode: "small",
      lClusterTarget: 1,
      copDelta: 0,
      cruiserCount: 1
    },
    medium: {
      id: "medium",
      label: "Medium",
      gridSize: 4,
      freeformGridSize: 5,
      tileCount: 16,
      multiTileMode: "medium",
      lClusterTarget: 1,
      copDelta: 1,
      cruiserCount: 1
    },
    large: {
      id: "large",
      label: "Large",
      gridSize: 5,
      freeformGridSize: 6,
      tileCount: 25,
      multiTileMode: "large",
      lClusterTarget: 2,
      copDelta: 2,
      cruiserCount: 2
    },
    xl: {
      id: "xl",
      label: "XL",
      gridSize: 8,
      freeformGridSize: 9,
      tileCount: 64,
      multiTileMode: "xl",
      lClusterTarget: 3,
      copDelta: 3,
      cruiserCount: 2
    }
  };

  const CITY_SHAPES = ["grid", "freeform"];
  const CORNER_STYLE_MODES = ["mixed", "diagonal", "square_90"];

  function sanitizeCitySize(size) {
    const s = String(size || "").trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(CITY_PRESETS, s) ? s : "medium";
  }

  function sanitizeCityShape(shape) {
    const s = String(shape || "").trim().toLowerCase();
    return CITY_SHAPES.includes(s) ? s : "grid";
  }

  function sanitizeCornerStyleMode(mode) {
    const m = String(mode || "").trim().toLowerCase();
    return CORNER_STYLE_MODES.includes(m) ? m : "mixed";
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaultSave();
      const parsed = JSON.parse(raw);
      const base = defaultSave();
      const mergedUpgrades = { ...base.upgrades, ...(parsed.upgrades || {}) };
      const cleanKeyStash = sanitizeKeyStash(parsed.keyStash);
      return {
        ...base,
        ...parsed,
        lastCitySize: sanitizeCitySize(parsed.lastCitySize),
        lastCityShape: sanitizeCityShape(parsed.lastCityShape),
        lastTimeOfDay: sanitizeTimeOfDayChoice(parsed.lastTimeOfDay),
        lastWeather: sanitizeWeatherChoice(parsed.lastWeather),
        upgrades: mergedUpgrades,
        toolBelt: sanitizeToolBelt(parsed.toolBelt, maxToolBeltSlots(mergedUpgrades)),
        gearUnlocked: Array.isArray(parsed.gearUnlocked)
          ? Array.from(new Set([...GEAR_SHOP_ORDER, ...parsed.gearUnlocked.filter((id) => Boolean(GEAR_ITEMS[id]))]))
          : GEAR_SHOP_ORDER.slice(),
        gearLoadout: sanitizeGearLoadout(parsed.gearLoadout, maxGearSlots(mergedUpgrades)),
        bag: sanitizeBag(parsed.bag, maxBagSlots(mergedUpgrades)),
        safe: sanitizeSafe(parsed.safe, maxSafeSlots(mergedUpgrades)),
        hideoutItems: sanitizeHideoutItems(parsed.hideoutItems),
        hideoutUpgrades: sanitizeHideoutUpgrades(parsed.hideoutUpgrades),
        appearance: sanitizeAppearance(parsed.appearance),
        keyStash: cleanKeyStash,
        keyLoadout: sanitizeKeyLoadout(parsed.keyLoadout, cleanKeyStash),
        trackedTarget: sanitizeTrackedTarget(parsed.trackedTarget, cleanKeyStash)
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
    cornerStyleMode: "mixed",
    cornerDiagonalChamfer: 148,
    cornerSquareStep: 112,
    baseRoadWidth: 144,
    roadScale: 2,
    roadWidth: 288,
    roadLanes: 2,
    baseSidewalkPad: 48,
    sidewalkScale: 2,
    sidewalkPad: 96,
    alleyWidth: 96,
    alleyPairChance: 0.45,
    flankPadWeights: { parking_pad: 0.55, service_yard: 0.45 },
    buildingSize: 448,
    lotSize: 640,
    hideoutLotSize: 440,
    sidewalkCurbHeight: 4.0,
    crosswalkWidth: 68,
    extraCrosswalkRatio: 0.25,
    borderWall: 20,
    wallThickness: 16,
    singleDoorWidth: 38,
    doubleDoorWidth: 68,
    doorWidth: 68,
    playerRadius: 13,
    copRadius: 14,
    baseBagSlots: 6,
    baseToolBeltSlots: 1,
    baseConcealLimit: 2,
    baseGearSlots: 1,
    maxGearSlots: 3,
    softBounceGraceSec: 3.8,
    reconRange: 420,
    clerkCheckInDelaySec: 5.5,
    baseSafeGrid: 3,
    rawHotPenalty: 0.55,
    hotCategoryBonus: 0.4,
    fenceSellTime: 0.85,
    baseExtractTime: 1.15,
    heatMax: 100,
    evadeCooldown: 9.0,
    captureTime: 0.85,
    smokeDuration: 5.5,
    smokeRadius: 112,
    jumpVelocity: 252,
    gravity: 610,
    jumpFootGrace: 6,
    jumpStaminaCost: 12,
    jumpBufferSec: 0.12,
    coyoteTimeSec: 0.10,
    crouchEyeHeight: 28,
    standEyeHeight: 46,
    curbGrace: 10,
    oneStoryDropFactor: 0.80,
    fatalDropFactor: 1.35,
    fallDamagePct: 0.10,
    hardLandingNoiseRadius: 310,
    upperWindowShatterNoiseRadius: 360,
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
    copLethalHeatLevel: 3,
    copKillHeat: 50,
    copKnockoutHeat: 25, // Math.round(copKillHeat * 0.5)
    copNightstick: {
      range: 46,
      strikeReach: 56,
      damage: 24,
      windupSec: 0.35,
      swingVisualSec: 0.22,
      cooldownSec: 0.95,
      hitSlow: 0
    },
    copPatrolSpeed: 96,
    copPatrolHeatSpeed: 16,
    copInvestigateSpeed: 132,
    copInvestigateHeatSpeed: 22,
    copChaseSpeed: 164,
    copChaseHeatSpeed: 28,
    copSearchDuration: 1.0,
    copVisionRange: 340,
    copReinforcementVisionRange: 375,
    copVisionHalfAngle: 0.68,
    copPeripheralRadius: 54,
    copScanSpeed: 1.75,
    copScanAmp: 0.58,
    copScanJunctionAmp: 0.88,
    copScanJunctionSpeedMult: 1.35,
    civilians: {
      baseCaps: { small: 5, medium: 9, large: 13, xl: 18 },
      todMult: { day: 1.0, dawn: 0.7, dusk: 0.7, night: 0.35 },
      nightMinMediumLarge: 2,
      weatherMult: { sunny: 1.0, clouds: 1.0, rain: 0.6, snow: 0.6, thunderstorm: 0.35 },
      noJoggerWeathers: ["rain", "snow", "thunderstorm"],
      roleWeights: { civ_commuter: 0.44, civ_shopper: 0.34, civ_jogger: 0.22 },
      radius: 12,
      speeds: {
        civ_commuter: 68,
        civ_shopper: 56,
        civ_jogger: 108,
        rainHurryMult: 1.22,
        stormHurryMult: 1.38,
        flee: 148,
        callingBackpedal: 22
      },
      shopBrowse: {
        minSec: 6.0,
        maxSec: 12.0,
        visitChanceAtNode: 0.38,
        cooldownSec: 22.0,
        maxAnchorDist: 380,
        commercialTypes: ["restaurant", "corner_store", "gas_station", "liquor_store", "electronics", "pawn_shop"]
      },
      vision: {
        range: 260,
        halfAngle: 0.96,
        nightRangeMult: 0.65,
        closeSprintRange: 135,
        peripheralRange: 44
      },
      startledDuration: 0.6,
      callDuration: 2.8,
      callHeatAmount: 24,
      callDispatchRadius: 520,
      callCooldownSec: 8.0,
      fleeDurationSec: 12.0,
      lethalNoiseRadius: 460,
      lethalPanicRadius: 340,
      cullDist: 1050,
      animThrottleDist: 650
    },
    cruisers: {
      length: 144,
      width: 62,
      laneOffset: 72, // ±72u off 288u road centerline (right-hand traffic)
      basePlayerWalkSpeed: 185,
      basePlayerSprintMult: 1.56,
      patrolSpeedMul: 1.0, // 1.0× base player walk speed (~185 u/s)
      responseSpeedMul: 1.2, // 1.2× base player sprint speed (~346.3 u/s)
      turnSpeedMul: 0.56, // eased through 90° intersection arcs
      uturnSpeedMul: 0.42, // eased through dead-end/boundary turnarounds
      accel: 260,
      brakeDecel: 440,
      emergencyAccel: 420,
      emergencyBrakeDecel: 560,
      sirenPostExitDuration: 120, // 120s (2 min) after officer exits OR until re-board
      visionRange: 250,
      visionHalfAngle: 0.83, // ~95° total windshield cone
      visionNightMult: 0.68,
      crosswalkYieldDist: 180,
      pedBrakeDist: 145,
      curbsideOffset: 98, // 72 + 26 = 98u from road center -> outer edge 129u -> 15u clear of 144u curb
      curbsideClearance: 14,
      blockPushSpeed: 165,
      blockDisembarkSec: 1.35,
      cullDist: 1400,
      maxDrawCallsPerCruiser: 8
    },
    atmosphere: {
      todHoldSec: 75,
      todBlendSec: 18,
      weatherHoldSec: 65,
      weatherBlendSec: 14,
      lightningFlashDuration: 0.24,
      thunderDelayMin: 0.45,
      thunderDelayMax: 1.85
    },
    timeOfDayPresets: {
      dawn: {
        fogColor: 0x3b3556,
        fogDensity: 0.00058,
        ambientColor: 0x7c8eb8,
        ambientIntensity: 0.76,
        hemiSkyColor: 0xadc2e8,
        hemiGroundColor: 0x4e5d7a,
        hemiIntensity: 1.85,
        dirColor: 0xffab6e,
        dirIntensity: 2.35,
        rimColor: 0x7ea2dc,
        rimIntensity: 1.05,
        skyTop: "#242a52",
        skyMid: "#5c4a70",
        skyHorizon: "#c4846c",
        skyBottom: "#28223c",
        sunElev: 0.22,
        moonElev: 0.12,
        sunAzim: -1.1,
        starOpacity: 0.10,
        moonOpacity: 0.14,
        sunOpacity: 0.82,
        nightFactor: 0.35,
        cloudTint: 0xd89684,
        cloudBaseOpacity: 0.15
      },
      day: {
        fogColor: 0x86a8cc,
        fogDensity: 0.00034,
        ambientColor: 0x9cb4d0,
        ambientIntensity: 0.78,
        hemiSkyColor: 0xd8e8fa,
        hemiGroundColor: 0x62748c,
        hemiIntensity: 2.25,
        dirColor: 0xfff2d8,
        dirIntensity: 3.10,
        rimColor: 0x94b8e0,
        rimIntensity: 1.35,
        skyTop: "#205896",
        skyMid: "#5490c8",
        skyHorizon: "#a2c4e2",
        skyBottom: "#56708a",
        sunElev: 0.92,
        moonElev: -0.5,
        sunAzim: 0.45,
        starOpacity: 0.0,
        moonOpacity: 0.0,
        sunOpacity: 0.95,
        nightFactor: 0.0,
        cloudTint: 0xe6edf5,
        cloudBaseOpacity: 0.20
      },
      dusk: {
        fogColor: 0x26223e,
        fogDensity: 0.00064,
        ambientColor: 0x6b7ba8,
        ambientIntensity: 0.68,
        hemiSkyColor: 0x98aed8,
        hemiGroundColor: 0x424e6e,
        hemiIntensity: 1.68,
        dirColor: 0xff824c,
        dirIntensity: 2.05,
        rimColor: 0x6e90d0,
        rimIntensity: 0.98,
        skyTop: "#161d3e",
        skyMid: "#3a2e54",
        skyHorizon: "#b8644a",
        skyBottom: "#1b172c",
        sunElev: 0.18,
        moonElev: 0.25,
        sunAzim: 2.15,
        starOpacity: 0.22,
        moonOpacity: 0.28,
        sunOpacity: 0.72,
        nightFactor: 0.55,
        cloudTint: 0xc06e58,
        cloudBaseOpacity: 0.16
      },
      night: {
        fogColor: 0x0b1324,
        fogDensity: 0.00072,
        ambientColor: 0x2e4470,
        ambientIntensity: 0.48,
        hemiSkyColor: 0x46669a,
        hemiGroundColor: 0x1e2c46,
        hemiIntensity: 1.25,
        dirColor: 0x7a9dd6,
        dirIntensity: 0.72,
        rimColor: 0x365284,
        rimIntensity: 0.52,
        skyTop: "#030712",
        skyMid: "#091124",
        skyHorizon: "#0c162c",
        skyBottom: "#050914",
        sunElev: -0.35,
        moonElev: 0.72,
        sunAzim: 0.9,
        starOpacity: 0.55,
        moonOpacity: 0.58,
        sunOpacity: 0.0,
        nightFactor: 1.0,
        cloudTint: 0x425678,
        cloudBaseOpacity: 0.10
      }
    },
    weatherPresets: {
      sunny: {
        fogDensityMult: 1.0,
        fogTint: null,
        fogTintStrength: 0,
        dirMult: 1.0,
        hemiMult: 1.0,
        cloudOpacityMult: 0.65,
        cloudDarken: 0.0,
        rainDensity: 0,
        snowDensity: 0,
        wetness: 0,
        snowCover: 0,
        windSpeed: 1.0,
        lightningCadence: 0
      },
      clouds: {
        fogDensityMult: 1.12,
        fogTint: 0x56657a,
        fogTintStrength: 0.24,
        dirMult: 0.66,
        hemiMult: 0.92,
        cloudOpacityMult: 1.9,
        cloudDarken: 0.25,
        rainDensity: 0,
        snowDensity: 0,
        wetness: 0.1,
        snowCover: 0,
        windSpeed: 1.45,
        lightningCadence: 0
      },
      rain: {
        fogDensityMult: 1.26,
        fogTint: 0x2f4054,
        fogTintStrength: 0.36,
        dirMult: 0.44,
        hemiMult: 0.86,
        cloudOpacityMult: 2.3,
        cloudDarken: 0.45,
        rainDensity: 0.72,
        snowDensity: 0,
        wetness: 0.85,
        snowCover: 0,
        windSpeed: 2.1,
        lightningCadence: 0
      },
      thunderstorm: {
        fogDensityMult: 1.38,
        fogTint: 0x1a263a,
        fogTintStrength: 0.48,
        dirMult: 0.32,
        hemiMult: 0.78,
        cloudOpacityMult: 2.8,
        cloudDarken: 0.65,
        rainDensity: 1.0,
        snowDensity: 0,
        wetness: 1.0,
        snowCover: 0,
        windSpeed: 3.0,
        lightningCadence: 6.5
      },
      snow: {
        fogDensityMult: 1.28,
        fogTint: 0xaabed4,
        fogTintStrength: 0.38,
        dirMult: 0.62,
        hemiMult: 0.98,
        cloudOpacityMult: 2.1,
        cloudDarken: 0.10,
        rainDensity: 0,
        snowDensity: 0.92,
        wetness: 0.15,
        snowCover: 0.88,
        windSpeed: 1.35,
        lightningCadence: 0
      }
    },
    roadSurfacePresets: {
      dry: { roughness: 0.96, metalness: 0.0, color: 0xffffff },
      wet: { roughness: 0.62, metalness: 0.02, color: 0xaab4c2 },
      snowy: { roughness: 0.92, metalness: 0.0, color: 0xffffff }
    },
    groundSurfacePresets: {
      sidewalk: {
        dry: { roughness: 0.96, metalness: 0.0, color: 0xffffff },
        wet: { roughness: 0.66, metalness: 0.02, color: 0xaab4c2 },
        snowy: { roughness: 0.92, metalness: 0.0, color: 0xffffff }
      },
      perimWalk: {
        dry: { roughness: 0.96, metalness: 0.0, color: 0xffffff },
        wet: { roughness: 0.68, metalness: 0.02, color: 0xaab4c2 },
        snowy: { roughness: 0.92, metalness: 0.0, color: 0xffffff }
      },
      alley: {
        dry: { roughness: 0.98, metalness: 0.0, color: 0xffffff },
        wet: { roughness: 0.64, metalness: 0.02, color: 0xa4b0be },
        snowy: { roughness: 0.92, metalness: 0.0, color: 0xffffff }
      },
      walkway: {
        dry: { roughness: 0.95, metalness: 0.0, color: 0xffffff },
        wet: { roughness: 0.64, metalness: 0.02, color: 0xaab4c2 },
        snowy: { roughness: 0.90, metalness: 0.0, color: 0xffffff }
      },
      parkingPad: {
        dry: { roughness: 0.97, metalness: 0.0, color: 0xffffff },
        wet: { roughness: 0.64, metalness: 0.02, color: 0xa4b0be },
        snowy: { roughness: 0.92, metalness: 0.0, color: 0xffffff }
      },
      serviceYard: {
        dry: { roughness: 0.97, metalness: 0.0, color: 0xffffff },
        wet: { roughness: 0.66, metalness: 0.02, color: 0xaab4c2 },
        snowy: { roughness: 0.92, metalness: 0.0, color: 0xffffff }
      },
      blankConcrete: {
        dry: { roughness: 0.97, metalness: 0.0, color: 0xffffff },
        wet: { roughness: 0.68, metalness: 0.02, color: 0xaab4c2 },
        snowy: { roughness: 0.92, metalness: 0.0, color: 0xffffff }
      },
      lawn: {
        dry: { roughness: 0.98, metalness: 0.0, color: 0xffffff },
        wet: { roughness: 0.72, metalness: 0.01, color: 0x9ab0a2 },
        snowy: { roughness: 0.92, metalness: 0.0, color: 0xffffff }
      },
      driveway: {
        dry: { roughness: 0.96, metalness: 0.0, color: 0xffffff },
        wet: { roughness: 0.62, metalness: 0.02, color: 0xa4b0be },
        snowy: { roughness: 0.92, metalness: 0.0, color: 0xffffff }
      },
      porch: {
        dry: { roughness: 0.95, metalness: 0.0, color: 0xffffff },
        wet: { roughness: 0.66, metalness: 0.02, color: 0xa8b0ba },
        snowy: { roughness: 0.90, metalness: 0.0, color: 0xffffff }
      },
      roofShingle: {
        dry: { roughness: 0.95, metalness: 0.0, color: 0xffffff },
        wet: { roughness: 0.64, metalness: 0.02, color: 0x9aa4b2 },
        snowy: { roughness: 0.90, metalness: 0.0, color: 0xffffff }
      }
    }
  };

  const TIME_OF_DAY_STATES = ["dawn", "day", "dusk", "night"];
  const WEATHER_STATES = ["sunny", "clouds", "rain", "thunderstorm", "snow"];

  function sanitizeTimeOfDay(val) {
    if (val == null) return null;
    const s = String(val).trim().toLowerCase();
    return TIME_OF_DAY_STATES.includes(s) ? s : null;
  }

  function sanitizeTimeOfDayChoice(val) {
    if (val == null) return "random";
    const s = String(val).trim().toLowerCase();
    if (s === "random") return "random";
    return TIME_OF_DAY_STATES.includes(s) ? s : "random";
  }

  function sanitizeWeather(val) {
    if (val == null) return null;
    const s = String(val).trim().toLowerCase();
    return WEATHER_STATES.includes(s) ? s : null;
  }

  function sanitizeWeatherChoice(val) {
    if (val == null) return "random";
    const s = String(val).trim().toLowerCase();
    if (s === "random") return "random";
    return WEATHER_STATES.includes(s) ? s : "random";
  }

  const NON_COLLIDING_PROP_KINDS = ["wheel_stop"];

  const PROP_COLLIDER_SPECS = {
    display_unit: { mode: "rect", navBlock: true, navInflate: 11, heightZ: 26, standable: true },
    filler_furniture: {
      mode: "rect",
      navBlock: true,
      navInflate: 11,
      heightZ: 32,
      standable: true,
      styleHeights: {
        filing_cabinet: { heightZ: 42, standable: true },
        lounge_chair: { heightZ: 25, standable: true },
        office_chair: { heightZ: 28.5, standable: true },
        potted_plant: { heightZ: 32, standable: false },
        utility_box: { heightZ: 32, standable: true }
      }
    },
    dining_table: { mode: "rect", navBlock: true, navInflate: 10, heightZ: 26.5, standable: true },
    dining_booth: { mode: "rect", navBlock: true, navInflate: 10, heightZ: 32, standable: true },
    fuel_pump: { mode: "rect", navBlock: true, navInflate: 10, heightZ: 56, standable: false },
    canopy_column: { mode: "center", w: 14, h: 14, navBlock: true, navInflate: 7, heightZ: 96, standable: false },
    ice_chest: { mode: "rect", navBlock: true, navInflate: 9, heightZ: 30.5, standable: true },
    bench: { mode: "rect", navBlock: true, navInflate: 11, heightZ: 22, standable: true },
    flowerbed: { mode: "rect", navBlock: true, navInflate: 11, heightZ: 12, standable: false },
    streetlight: { mode: "center", w: 8, h: 8, navBlock: true, navInflate: 6, heightZ: 120, standable: false },
    crosswalk_signal: { mode: "center", w: 6, h: 6, navBlock: true, navInflate: 6, heightZ: 100, standable: false },
    crosswalk_pole: { mode: "center", w: 6, h: 6, navBlock: true, navInflate: 6, heightZ: 100, standable: false },
    park_lamp: { mode: "center", w: 6, h: 6, navBlock: true, navInflate: 8, heightZ: 80, standable: false },
    vending_machine: { mode: "rect", navBlock: true, navInflate: 9, heightZ: 64, standable: false },
    park_atm: { mode: "rect", navBlock: true, navInflate: 9, heightZ: 62, standable: false },
    gazebo_post: { mode: "center", w: 10, h: 10, navBlock: true, navInflate: 6, heightZ: 96, standable: false },
    bed: { mode: "rect", navBlock: true, navInflate: 10, heightZ: 20, standable: true },
    nightstand: { mode: "rect", navBlock: true, navInflate: 9, heightZ: 19.5, standable: true },
    dresser: { mode: "rect", navBlock: true, navInflate: 9, heightZ: 27, standable: true },
    sofa: { mode: "rect", navBlock: true, navInflate: 10, heightZ: 25, standable: true },
    coffee_table: { mode: "rect", navBlock: true, navInflate: 9, heightZ: 14.5, standable: true },
    tv_stand: { mode: "rect", navBlock: true, navInflate: 9, heightZ: 20, standable: true },
    kitchen_counter: { mode: "rect", navBlock: true, navInflate: 9, heightZ: 26, standable: true },
    porch_post: { mode: "center", w: 8, h: 8, navBlock: true, navInflate: 6, heightZ: 80, standable: false },
    mailbox: { mode: "center", w: 10, h: 10, navBlock: true, navInflate: 7, heightZ: 35, standable: false },
    patio_table: { mode: "rect", navBlock: true, navInflate: 9, heightZ: 22.5, standable: true },
    grill: { mode: "rect", navBlock: true, navInflate: 9, heightZ: 27.5, standable: true },
    locked_safe: { mode: "rect", navBlock: true, navInflate: 10, heightZ: 96, standable: false },
    fire_escape_post: { mode: "rect", navBlock: true, navInflate: 4, heightZ: 96, standable: false },
    street_clutter: {
      mode: "style_center",
      navBlock: true,
      navInflate: 7,
      heightZ: 28,
      standable: true,
      styles: {
        fire_hydrant: { w: 10, h: 10, heightZ: 25, standable: true },
        trash_can: { w: 12, h: 12, heightZ: 26, standable: true },
        newspaper_box: { w: 12, h: 12, heightZ: 30, standable: true },
        default: { w: 12, h: 12, heightZ: 28, standable: true }
      }
    }
  };

  function getPropColliderRect(pr) {
    if (!pr || !pr.kind) return null;
    const spec = PROP_COLLIDER_SPECS[pr.kind];
    if (!spec) return null;
    if (spec.mode === "rect") {
      if (pr.w == null || pr.h == null) return null;
      const sh = (spec.styleHeights && pr.style && spec.styleHeights[pr.style]) || null;
      const heightZ = sh && sh.heightZ != null ? sh.heightZ : (spec.heightZ != null ? spec.heightZ : 96);
      const standable = sh && sh.standable != null ? Boolean(sh.standable) : Boolean(spec.standable);
      return {
        x: pr.x,
        y: pr.y,
        w: pr.w,
        h: pr.h,
        navBlock: spec.navBlock !== false,
        navInflate: spec.navInflate,
        heightZ,
        standable
      };
    }
    if (spec.mode === "center") {
      const cw = spec.w;
      const ch = spec.h;
      return {
        x: pr.x - cw * 0.5,
        y: pr.y - ch * 0.5,
        w: cw,
        h: ch,
        navBlock: spec.navBlock !== false,
        navInflate: spec.navInflate,
        heightZ: spec.heightZ != null ? spec.heightZ : 96,
        standable: Boolean(spec.standable)
      };
    }
    if (spec.mode === "style_center") {
      const st = (spec.styles && (spec.styles[pr.style] || spec.styles.default)) || { w: 12, h: 12, heightZ: 28, standable: true };
      return {
        x: pr.x - st.w * 0.5,
        y: pr.y - st.h * 0.5,
        w: st.w,
        h: st.h,
        navBlock: spec.navBlock !== false,
        navInflate: spec.navInflate,
        heightZ: st.heightZ != null ? st.heightZ : (spec.heightZ != null ? spec.heightZ : 28),
        standable: st.standable != null ? Boolean(st.standable) : Boolean(spec.standable)
      };
    }
    return null;
  }

  const COMMERCIAL_BASE_FLAGS = {
    category: "commercial",
    hasSign: true,
    hasAwning: true,
    hasSecurityPanel: true,
    hasCameras: true,
    hasRoofHvac: true,
    hasCeilingTroffers: true,
    hasCommercialWindows: true,
    hasCommercialDoorMat: true,
    hasExteriorGraffiti: true,
    hasInteriorPromoDecals: true,
    hasDisplayUnits: true,
    hasFillerFurniture: true,
    hasCommercialCounters: true,
    hasFullLotSidewalk: true,
    hasStreetClutter: true,
    defaultAlarmed: true,
    allowSameTypeAdjacency: false,
    hasUpperFloor: false,
    hasFireEscape: false,
    skylineFillerFloors: 1
  };

  const MULTI_STORY_CONFIG = {
    maxTotalStories: 4,
    fireEscape: {
      depth: 42,
      lowLen: 20,
      flightLen: 64,
      highLen: 46,
      doorW: 42,
      doorH: 78
    },
    skylineTierRules: {
      // [totalStories, weight] probabilities for eligible commercial/civic lots
      1: [[1, 0.85], [2, 0.15]],
      2: [[2, 0.50], [3, 0.50]],
      3: [[2, 0.20], [3, 0.40], [4, 0.40]]
    }
  };

  const NON_COMMERCIAL_BASE_FLAGS = {
    category: "civic",
    hasSign: false,
    hasAwning: false,
    hasSecurityPanel: false,
    hasCameras: false,
    hasRoofHvac: false,
    hasCeilingTroffers: false,
    hasCommercialWindows: false,
    hasCommercialDoorMat: false,
    hasExteriorGraffiti: false,
    hasInteriorPromoDecals: false,
    hasDisplayUnits: false,
    hasFillerFurniture: false,
    hasCommercialCounters: false,
    hasFullLotSidewalk: true,
    hasStreetClutter: false,
    defaultAlarmed: false,
    allowSameTypeAdjacency: false,
    hasUpperFloor: false,
    hasFireEscape: false,
    skylineFillerFloors: 0
  };

  const BUILDING_ARCHETYPES = {
    corner_store: { ...COMMERCIAL_BASE_FLAGS },
    electronics: { ...COMMERCIAL_BASE_FLAGS, hasUpperFloor: true, hasFireEscape: true, skylineFillerFloors: 2 },
    jewelry: { ...COMMERCIAL_BASE_FLAGS },
    pawn_shop: { ...COMMERCIAL_BASE_FLAGS },
    atm_plaza: { ...COMMERCIAL_BASE_FLAGS },
    bank: { ...COMMERCIAL_BASE_FLAGS, hasUpperFloor: true, hasFireEscape: true, skylineFillerFloors: 2 },
    restaurant: { ...COMMERCIAL_BASE_FLAGS, hasAwning: true, hasUpperFloor: true, hasFireEscape: true, skylineFillerFloors: 1 },
    gas_station: { ...COMMERCIAL_BASE_FLAGS, hasAwning: false, hasSign: true, hasSecurityPanel: true, hasCameras: true, defaultAlarmed: true, hasUpperFloor: false, hasFireEscape: false, skylineFillerFloors: 0 },
    liquor_store: { ...COMMERCIAL_BASE_FLAGS, hasAwning: true, hasSign: true, hasSecurityPanel: true, hasCameras: true, defaultAlarmed: true, hasUpperFloor: true, hasFireEscape: true, skylineFillerFloors: 1 },
    "bank:t4": { ...COMMERCIAL_BASE_FLAGS, hasUpperFloor: true, hasFireEscape: true, isHeroTower: true, stories: 6, storyHeight: 112, towerTitle: "CENTRAL RESERVE TOWER", skylineFillerFloors: 0 },
    "jewelry:t4": { ...COMMERCIAL_BASE_FLAGS, hasUpperFloor: true, hasFireEscape: true, isHeroTower: true, stories: 6, storyHeight: 112, towerTitle: "DIAMOND EXCHANGE SPIRE", skylineFillerFloors: 0 },
    "electronics:t4": { ...COMMERCIAL_BASE_FLAGS, hasUpperFloor: true, hasFireEscape: true, isHeroTower: true, stories: 6, storyHeight: 112, towerTitle: "APEX TECH TOWER", skylineFillerFloors: 0 },
    residential_home: {
      ...NON_COMMERCIAL_BASE_FLAGS,
      category: "residential",
      hasSecurityPanel: true,
      hasCameras: true,
      hasFullLotSidewalk: false,
      defaultAlarmed: false,
      allowSameTypeAdjacency: true
    },
    park: { ...NON_COMMERCIAL_BASE_FLAGS, category: "civic", hasFullLotSidewalk: true, hasStreetClutter: true },
    extract_lot: { ...NON_COMMERCIAL_BASE_FLAGS, category: "civic", hasFullLotSidewalk: true },
    fence_alley: { ...NON_COMMERCIAL_BASE_FLAGS, category: "civic", hasFullLotSidewalk: true },
    hideout_tent: { ...NON_COMMERCIAL_BASE_FLAGS, category: "residential", hasFullLotSidewalk: false },
    hideout_rv: { ...NON_COMMERCIAL_BASE_FLAGS, category: "residential", hasFullLotSidewalk: false },
    hideout_shed: { ...NON_COMMERCIAL_BASE_FLAGS, category: "residential", hasFullLotSidewalk: false }
  };

  function resolveArchetype(type, tier) {
    const t = String(type || "");
    const tierNum = Number.isFinite(Number(tier)) ? Math.max(0, Math.floor(Number(tier))) : 0;
    const key = `${t}:t${tierNum}`;
    const base =
      BUILDING_ARCHETYPES[key] ||
      BUILDING_ARCHETYPES[t] ||
      (t.startsWith("hideout_")
        ? { ...NON_COMMERCIAL_BASE_FLAGS, category: "residential", hasFullLotSidewalk: false }
        : NON_COMMERCIAL_BASE_FLAGS);
    return {
      ...base,
      type: t,
      tier: tierNum,
      archetypeKey: key
    };
  }

  window.TF.config = {
    BUILDING_ARCHETYPES,
    resolveArchetype,
    MULTI_STORY_CONFIG,
    MAX_KEY_LOADOUT,
    SAFE_SPAWN_CHANCES,
    SEARCHABLE_CONFIG,
    SAFE_UNLOCK_TIME,
    SAFE_BONUS_KEY_CHANCE,
    SAFE_T3_GLOBAL_POOL,
    SAFE_PAYLOAD_BY_TIER,
    SAFE_BUILDING_LOOT_POOLS,
    BUILDING_DISPLAY_NAMES,
    BUILDING_SHORT_NAMES,
    KEY_POOL_BY_TIER,
    parseArchetypeKey,
    isValidKeyArchetype,
    formatKeyName,
    formatKeyShortLabel,
    rollKeyDrop,
    sanitizeKeyStash,
    cloneKeyStash,
    sanitizeKeyLoadout,
    sanitizeTrackedTarget,
    ITEMS,
    HOT_CATEGORIES,
    RARITY_INFO,
    UPGRADES,
    TOOLBELT_ITEMS,
    TOOLBELT_SHOP_ORDER,
    GEAR_ITEMS,
    GEAR_SHOP_ORDER,
    HIDEOUT_ITEMS,
    HIDEOUT_SHOP_ORDER,
    HIDEOUT_SHELTER_LEVELS,
    HIDEOUT_PATH_STYLES,
    HIDEOUT_PATH_ORDER,
    HIDEOUT_PATH_LIGHTS_DEF,
    HIDEOUT_GRASS_LEVELS,
    PLAYER_APPEARANCE_DEFAULTS,
    PLAYER_COLOR_SWATCHES,
    HUMANOID_VARIANTS,
    resolveHumanoidVariant,
    sanitizeAppearance,
    cloneAppearance,
    HIDEOUT_SHED_DEF,
    SHED_UPGRADES,
    CITY_PRESETS,
    CITY_SHAPES,
    TIME_OF_DAY_STATES,
    WEATHER_STATES,
    TUNING,
    NON_COLLIDING_PROP_KINDS,
    PROP_COLLIDER_SPECS,
    getPropColliderRect,
    sanitizeCitySize,
    sanitizeCityShape,
    sanitizeCornerStyleMode,
    sanitizeTimeOfDay,
    sanitizeTimeOfDayChoice,
    sanitizeWeather,
    sanitizeWeatherChoice,
    upgradeCost,
    maxToolBeltSlots,
    baseConcealLimit,
    maxGearSlots,
    sanitizeGearLoadout,
    cloneGearLoadout,
    canEquipGearItem,
    getEffectiveConcealLimit,
    safeGridSize,
    maxSafeSlots,
    maxBagSlots,
    sanitizeStorageEntry,
    cloneToolBelt,
    sanitizeToolBelt,
    cloneBag,
    sanitizeBag,
    cloneSafe,
    sanitizeSafe,
    createHideoutItemUid,
    sanitizeHideoutItems,
    cloneHideoutItems,
    defaultHideoutUpgrades,
    sanitizeHideoutUpgrades,
    cloneHideoutUpgrades,
    transferStorageItem,
    canAddToolBeltItem,
    addToolBeltItem,
    defaultSave,
    loadSave,
    persistSave
  };
})();
