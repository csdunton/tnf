(function () {
  window.TF = window.TF || {};

  function money(n) {
    return "$" + Math.round(n || 0).toLocaleString();
  }

  function moneyCents(n) {
    return "$" + (Number(n) || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  // Crisp inline SVG icons matching all 28 in-game loot items
  const ITEM_SVGS = {
    register_cash: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="4" y="5" width="7" height="5" rx="1" fill="#f1f5f9"/>
      <rect x="5" y="7" width="5" height="1" fill="#94a3b8"/>
      <rect x="2" y="8" width="24" height="16" rx="3" fill="#0f172a" stroke="#4ade80" stroke-width="1.6"/>
      <rect x="5" y="11" width="13" height="6" rx="1" fill="#166534"/>
      <text x="11.5" y="16" text-anchor="middle" font-size="6.5" font-weight="900" fill="#86efac" font-family="Segoe UI, sans-serif">$</text>
      <rect x="20" y="11" width="1.5" height="1.8" fill="#cbd5e1"/>
      <rect x="22.3" y="11" width="1.5" height="1.8" fill="#cbd5e1"/>
      <rect x="20" y="14" width="1.5" height="1.8" fill="#cbd5e1"/>
      <rect x="22.3" y="14" width="1.5" height="1.8" fill="#cbd5e1"/>
      <rect x="5" y="19" width="18" height="3.2" rx="1" fill="#334155"/>
      <circle cx="21" cy="20.6" r="1.3" fill="#4ade80"/>
    </svg>`,
    atm_cash: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="3" y="2" width="22" height="24" rx="3" fill="#1e293b" stroke="#4ade80" stroke-width="1.6"/>
      <rect x="6" y="5" width="16" height="8" rx="1" fill="#0ea5e9"/>
      <text x="10.5" y="11.2" text-anchor="middle" font-size="6.8" font-weight="900" fill="#dcfce7" font-family="Segoe UI, sans-serif">$</text>
      <rect x="14.5" y="7" width="6" height="1.5" fill="#bae6fd"/>
      <rect x="14.5" y="9.8" width="4.5" height="1.5" fill="#bae6fd"/>
      <rect x="6" y="15.5" width="8.5" height="7.5" rx="1" fill="#0f172a"/>
      <rect x="7.5" y="17" width="1.5" height="1.3" fill="#cbd5e1"/>
      <rect x="9.6" y="17" width="1.5" height="1.3" fill="#cbd5e1"/>
      <rect x="11.7" y="17" width="1.5" height="1.3" fill="#cbd5e1"/>
      <rect x="7.5" y="19.6" width="1.5" height="1.3" fill="#cbd5e1"/>
      <rect x="9.6" y="19.6" width="1.5" height="1.3" fill="#cbd5e1"/>
      <rect x="11.7" y="19.6" width="1.5" height="1.3" fill="#cbd5e1"/>
      <rect x="16.5" y="16" width="5.5" height="2.4" fill="#090d14" stroke="#22c55e" stroke-width="0.9"/>
      <rect x="16.5" y="20" width="5.5" height="3" fill="#090d14" stroke="#4ade80" stroke-width="0.9"/>
    </svg>`,
    phone_box: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <g transform="rotate(-10 14 14)">
        <rect x="7.5" y="3" width="13" height="22" rx="2.8" fill="#1e293b" stroke="#94a3b8" stroke-width="1.3"/>
        <rect x="9.2" y="5.8" width="9.6" height="15.5" rx="0.8" fill="#38bdf8"/>
        <polygon points="9.2,10.5 14.5,5.8 17.5,5.8 9.2,13.5" fill="rgba(255,255,255,0.42)"/>
        <rect x="12" y="4.2" width="4" height="1.2" rx="0.6" fill="#0f172a"/>
        <rect x="11.5" y="22.4" width="5" height="1.2" rx="0.6" fill="#cbd5e1"/>
      </g>
    </svg>`,
    gpu_crate: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="2" y="7" width="24" height="14" rx="1.8" fill="#0f172a" stroke="#38bdf8" stroke-width="1.4"/>
      <circle cx="9" cy="14" r="4.6" fill="#1e293b" stroke="#38bdf8" stroke-width="1"/>
      <line x1="6" y1="14" x2="12" y2="14" stroke="#7dd3fc" stroke-width="1.2"/>
      <line x1="9" y1="11" x2="9" y2="17" stroke="#7dd3fc" stroke-width="1.2"/>
      <circle cx="19" cy="14" r="4.6" fill="#1e293b" stroke="#38bdf8" stroke-width="1"/>
      <line x1="16" y1="14" x2="22" y2="14" stroke="#7dd3fc" stroke-width="1.2"/>
      <line x1="19" y1="11" x2="19" y2="17" stroke="#7dd3fc" stroke-width="1.2"/>
      <rect x="6.5" y="21" width="12" height="2.4" rx="0.5" fill="#fbbf24"/>
    </svg>`,
    watch_tray: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="10.2" y="2" width="7.6" height="24" rx="1.2" fill="#7c2d12" stroke="#b45309" stroke-width="0.9"/>
      <circle cx="14" cy="14" r="7.2" fill="#f472b6"/>
      <circle cx="14" cy="14" r="5.3" fill="#fdf2f8"/>
      <rect x="21" y="12.6" width="2.2" height="2.8" rx="0.5" fill="#fde68a"/>
      <line x1="14" y1="14" x2="14" y2="10.2" stroke="#0f172a" stroke-width="1.4" stroke-linecap="round"/>
      <line x1="14" y1="14" x2="17" y2="15.5" stroke="#0f172a" stroke-width="1.4" stroke-linecap="round"/>
    </svg>`,
    diamond_case: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="3" y="3" width="22" height="22" rx="4" fill="#1e1b2e" stroke="#c084fc" stroke-width="1.4"/>
      <polygon points="14,6.5 21.5,12 18.5,21 9.5,21 6.5,12" fill="#e879f9"/>
      <polygon points="14,9 18,12.2 14,17.8 10,12.2" fill="#fae8ff"/>
      <line x1="19" y1="7.5" x2="22.5" y2="7.5" stroke="#ffffff" stroke-width="1.2"/>
      <line x1="20.75" y1="5.75" x2="20.75" y2="9.25" stroke="#ffffff" stroke-width="1.2"/>
    </svg>`,
    gold_bar: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <polygon points="2.5,20 25.5,20 22,8.5 6,8.5" fill="#b45309"/>
      <polygon points="5,17 23,17 20,9.8 8,9.8" fill="#f5b942"/>
      <polygon points="9.5,17 13,17 16,9.8 12.5,9.8" fill="#fef08a"/>
    </svg>`,
    bearer_bonds: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <g transform="rotate(7 14 14)">
        <rect x="3.5" y="6.5" width="21" height="15" rx="1.4" fill="#fef3c7" stroke="#b45309" stroke-width="1.4"/>
        <line x1="6.5" y1="10.5" x2="21.5" y2="10.5" stroke="#92400e" stroke-width="1.2"/>
        <line x1="6.5" y1="14" x2="17" y2="14" stroke="#92400e" stroke-width="1.2"/>
        <line x1="6.5" y1="17.5" x2="15" y2="17.5" stroke="#92400e" stroke-width="1.2"/>
        <circle cx="19.5" cy="17" r="3.4" fill="#dc2626" stroke="#fca5a5" stroke-width="0.9"/>
      </g>
    </svg>`,
    cash_box: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="6" y="4.5" width="10" height="5" rx="0.8" fill="#4ade80"/>
      <rect x="11" y="3.5" width="10" height="5" rx="0.8" fill="#22c55e"/>
      <rect x="2.5" y="8" width="23" height="15.5" rx="2.5" fill="#0f172a" stroke="#34d399" stroke-width="1.5"/>
      <rect x="4" y="9.5" width="20" height="5.5" fill="#1e293b"/>
      <rect x="11" y="13" width="6" height="3.4" rx="0.6" fill="#cbd5e1"/>
      <text x="19.5" y="21.2" text-anchor="middle" font-size="7" font-weight="900" fill="#86efac" font-family="Segoe UI, sans-serif">$</text>
    </svg>`,
    armored_bag: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <polygon points="9.5,8.5 18.5,8.5 16.5,3.5 11.5,3.5" fill="#065f46"/>
      <path d="M10 8.5 Q2.5 14 4 22 Q14 26 24 22 Q25.5 14 18 8.5 Z" fill="#10b981" stroke="#a7f3d0" stroke-width="1.3"/>
      <rect x="9" y="7.2" width="10" height="2.6" rx="0.8" fill="#fbbf24"/>
      <rect x="18.8" y="9.2" width="4.4" height="3" rx="0.5" fill="#fef3c7"/>
      <text x="14" y="19.8" text-anchor="middle" font-size="9.5" font-weight="900" fill="#064e3b" font-family="Segoe UI, sans-serif">$</text>
    </svg>`,
    laptop_case: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <polygon points="4.5,5 23.5,5 24.5,17 3.5,17" fill="#0f172a" stroke="#0ea5e9" stroke-width="1.3"/>
      <polygon points="6.2,6.8 21.8,6.8 22.4,15.2 5.6,15.2" fill="#38bdf8"/>
      <polygon points="6.2,12 13.5,6.8 17,6.8 8.5,15.2" fill="rgba(255,255,255,0.42)"/>
      <polygon points="3.5,17 24.5,17 26.8,22.8 1.2,22.8" fill="#1e293b" stroke="#64748b" stroke-width="1.1"/>
      <rect x="6" y="18.8" width="16" height="2" rx="0.5" fill="#475569"/>
    </svg>`,
    vr_headset: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <path d="M3 13 A11 10 0 0 1 25 13" fill="none" stroke="#334155" stroke-width="2"/>
      <rect x="1.5" y="11" width="4.5" height="6" rx="1" fill="#334155"/>
      <rect x="22" y="11" width="4.5" height="6" rx="1" fill="#334155"/>
      <rect x="3.5" y="8.5" width="21" height="12.5" rx="5.5" fill="#0f172a" stroke="#22d3ee" stroke-width="1.4"/>
      <rect x="6" y="11" width="16" height="7.5" rx="3.5" fill="#06b6d4"/>
      <ellipse cx="10.2" cy="14.2" rx="2.8" ry="1.4" transform="rotate(-14 10.2 14.2)" fill="rgba(224,242,254,0.7)"/>
      <ellipse cx="17.8" cy="14.2" rx="2.2" ry="1" transform="rotate(-14 17.8 14.2)" fill="rgba(224,242,254,0.6)"/>
    </svg>`,
    pearl_necklace: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <path d="M5 11 A9.5 9.8 0 0 0 23 11" fill="none" stroke="#f9a8d4" stroke-width="1.4"/>
      <circle cx="5.2" cy="12" r="2.3" fill="#fce7f3" stroke="#f472b6" stroke-width="0.7"/>
      <circle cx="6.5" cy="16.2" r="2.4" fill="#fce7f3" stroke="#f472b6" stroke-width="0.7"/>
      <circle cx="9.6" cy="19.8" r="2.5" fill="#fce7f3" stroke="#f472b6" stroke-width="0.7"/>
      <circle cx="14" cy="21.4" r="3" fill="#fce7f3" stroke="#f472b6" stroke-width="0.8"/>
      <circle cx="18.4" cy="19.8" r="2.5" fill="#fce7f3" stroke="#f472b6" stroke-width="0.7"/>
      <circle cx="21.5" cy="16.2" r="2.4" fill="#fce7f3" stroke="#f472b6" stroke-width="0.7"/>
      <circle cx="22.8" cy="12" r="2.3" fill="#fce7f3" stroke="#f472b6" stroke-width="0.7"/>
      <rect x="11" y="4.5" width="6" height="3.6" rx="1.1" fill="#fbbf24" stroke="#b45309" stroke-width="0.8"/>
      <line x1="5" y1="11" x2="11" y2="6.3" stroke="#f9a8d4" stroke-width="1"/>
      <line x1="23" y1="11" x2="17" y2="6.3" stroke="#f9a8d4" stroke-width="1"/>
    </svg>`,
    royal_tiara: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <polygon points="3,21 2,10 9,15.5 14,5 19,15.5 26,10 25,21" fill="#f5b942" stroke="#b45309" stroke-width="1.2"/>
      <rect x="4" y="17.8" width="20" height="2.2" fill="#fef08a"/>
      <polygon points="14,8.2 16.8,13 14,16.5 11.2,13" fill="#d946ef"/>
      <circle cx="14" cy="13" r="1.2" fill="#fae8ff"/>
      <circle cx="6.2" cy="14.5" r="1.8" fill="#e879f9"/>
      <circle cx="21.8" cy="14.5" r="1.8" fill="#e879f9"/>
      <line x1="19" y1="6.5" x2="23" y2="6.5" stroke="#ffffff" stroke-width="1.2"/>
      <line x1="21" y1="4.5" x2="21" y2="8.5" stroke="#ffffff" stroke-width="1.2"/>
    </svg>`,
    silver_ingot: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <polygon points="2,22 21,22 18.5,14 4.5,14" fill="#64748b"/>
      <polygon points="4,20 19,20 16.8,15 6.2,15" fill="#cbd5e1"/>
      <polygon points="7.5,20 10.5,20 13,15 10,15" fill="#f8fafc"/>
      <polygon points="7,14.5 26,14.5 23.5,6.5 9.5,6.5" fill="#64748b"/>
      <polygon points="9,12.5 24,12.5 21.8,7.5 11.2,7.5" fill="#cbd5e1"/>
      <polygon points="12.5,12.5 15.5,12.5 18,7.5 15,7.5" fill="#f8fafc"/>
    </svg>`,
    mint_coins: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <ellipse cx="10.2" cy="20.2" rx="6" ry="3.4" fill="#b45309"/>
      <ellipse cx="10.2" cy="18.6" rx="6" ry="3.4" fill="#facc15" stroke="#fef08a" stroke-width="0.7"/>
      <ellipse cx="10.2" cy="16.4" rx="6" ry="3.4" fill="#b45309"/>
      <ellipse cx="10.2" cy="14.8" rx="6" ry="3.4" fill="#facc15" stroke="#fef08a" stroke-width="0.7"/>
      <ellipse cx="17.8" cy="18.2" rx="6" ry="3.4" fill="#b45309"/>
      <ellipse cx="17.8" cy="16.6" rx="6" ry="3.4" fill="#facc15" stroke="#fef08a" stroke-width="0.7"/>
      <ellipse cx="17.8" cy="14.2" rx="6" ry="3.4" fill="#b45309"/>
      <ellipse cx="17.8" cy="12.6" rx="6" ry="3.4" fill="#facc15" stroke="#fef08a" stroke-width="0.7"/>
      <ellipse cx="17.8" cy="10.2" rx="6" ry="3.4" fill="#b45309"/>
      <ellipse cx="17.8" cy="8.6" rx="6" ry="3.4" fill="#facc15" stroke="#fef08a" stroke-width="0.7"/>
      <ellipse cx="16.2" cy="8" rx="2" ry="1" fill="#fef9c3"/>
    </svg>`,
    tablet_slate: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="2.5" y="6" width="23" height="16" rx="2.6" fill="#0f172a" stroke="#7dd3fc" stroke-width="1.4"/>
      <rect x="4.8" y="8.2" width="18.4" height="11.6" rx="1" fill="#0284c7"/>
      <line x1="11" y1="8.2" x2="11" y2="19.8" stroke="rgba(186,230,253,0.45)" stroke-width="0.9"/>
      <line x1="4.8" y1="14" x2="23.2" y2="14" stroke="rgba(186,230,253,0.45)" stroke-width="0.9"/>
      <line x1="14" y1="21" x2="24.5" y2="12" stroke="#f8fafc" stroke-width="2" stroke-linecap="round"/>
      <circle cx="24.5" cy="12" r="1.2" fill="#38bdf8"/>
    </svg>`,
    camera_rig: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="9.5" y="4.5" width="9" height="4.5" rx="1" fill="#1e293b"/>
      <rect x="19.5" y="6" width="4" height="2.2" rx="0.5" fill="#cbd5e1"/>
      <rect x="2.5" y="8" width="23" height="14.5" rx="2.8" fill="#0f172a" stroke="#38bdf8" stroke-width="1.4"/>
      <circle cx="6.2" cy="11.2" r="1.3" fill="#ef4444"/>
      <circle cx="15" cy="15.2" r="5.6" fill="#334155"/>
      <circle cx="15" cy="15.2" r="3.8" fill="#0ea5e9"/>
      <circle cx="15" cy="15.2" r="1.9" fill="#0f172a"/>
      <circle cx="13.5" cy="13.7" r="1" fill="rgba(224,242,254,0.85)"/>
    </svg>`,
    drone_pack: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <line x1="6" y1="6" x2="22" y2="22" stroke="#475569" stroke-width="2.4"/>
      <line x1="22" y1="6" x2="6" y2="22" stroke="#475569" stroke-width="2.4"/>
      <circle cx="6" cy="6" r="4.2" fill="rgba(6,182,212,0.22)" stroke="#22d3ee" stroke-width="1.1"/>
      <circle cx="22" cy="6" r="4.2" fill="rgba(6,182,212,0.22)" stroke="#22d3ee" stroke-width="1.1"/>
      <circle cx="6" cy="22" r="4.2" fill="rgba(6,182,212,0.22)" stroke="#22d3ee" stroke-width="1.1"/>
      <circle cx="22" cy="22" r="4.2" fill="rgba(6,182,212,0.22)" stroke="#22d3ee" stroke-width="1.1"/>
      <rect x="9" y="9.8" width="10" height="8.4" rx="2.2" fill="#0f172a" stroke="#06b6d4" stroke-width="1.2"/>
      <circle cx="14" cy="14" r="2" fill="#67e8f9"/>
    </svg>`,
    server_blade: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="2" y="6.5" width="24" height="15" rx="2" fill="#0f172a" stroke="#67e8f9" stroke-width="1.4"/>
      <rect x="4.5" y="9.2" width="15" height="1.8" fill="#f59e0b"/>
      <rect x="4.5" y="17" width="15" height="1.8" fill="#f59e0b"/>
      <rect x="5" y="12.2" width="2.2" height="3.6" fill="#0891b2"/>
      <rect x="8.6" y="12.2" width="2.2" height="3.6" fill="#0891b2"/>
      <rect x="12.2" y="12.2" width="2.2" height="3.6" fill="#0891b2"/>
      <rect x="15.8" y="12.2" width="2.2" height="3.6" fill="#0891b2"/>
      <circle cx="22" cy="10.5" r="1.4" fill="#67e8f9"/>
      <circle cx="22" cy="14" r="1.2" fill="#22c55e"/>
      <circle cx="22" cy="17.5" r="1.2" fill="#38bdf8"/>
    </svg>`,
    gold_bracelet: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <g transform="rotate(-12 14 14)">
        <ellipse cx="14" cy="14" rx="9.5" ry="6.8" fill="none" stroke="#f5b942" stroke-width="4.2"/>
        <ellipse cx="14" cy="14" rx="9.5" ry="6.8" fill="none" stroke="#fef08a" stroke-width="1.1" stroke-dasharray="14 40"/>
        <circle cx="4.8" cy="14" r="1.6" fill="#f472b6"/>
        <circle cx="8" cy="8.5" r="1.6" fill="#f472b6"/>
        <circle cx="14" cy="7.2" r="1.6" fill="#f472b6"/>
        <circle cx="8" cy="19.5" r="1.6" fill="#f472b6"/>
      </g>
    </svg>`,
    ruby_ring: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="16.5" r="7" fill="none" stroke="#f5b942" stroke-width="3.2"/>
      <polygon points="14,3.5 19.6,8.2 17.5,12.2 10.5,12.2 8.4,8.2" fill="#e11d48" stroke="#fda4af" stroke-width="1"/>
      <polygon points="14,5.2 16.8,8.2 14,10.8 11.2,8.2" fill="#ffe4e6"/>
    </svg>`,
    emerald_brooch: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <ellipse cx="14" cy="14" rx="9.5" ry="11.2" fill="#f5b942" stroke="#b45309" stroke-width="1.1"/>
      <polygon points="10,8 18,8 19.6,10.5 19.6,17.5 18,20 10,20 8.4,17.5 8.4,10.5" fill="#10b981"/>
      <rect x="11" y="10.2" width="6" height="6.8" fill="#6ee7b7"/>
      <circle cx="14" cy="4.8" r="1.1" fill="#fef08a"/>
      <circle cx="14" cy="23.2" r="1.1" fill="#fef08a"/>
      <circle cx="6.2" cy="14" r="1.1" fill="#fef08a"/>
      <circle cx="21.8" cy="14" r="1.1" fill="#fef08a"/>
    </svg>`,
    faberge_egg: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <polygon points="8,24.5 20,24.5 17.5,20.5 10.5,20.5" fill="#b45309"/>
      <ellipse cx="14" cy="13.5" rx="7.8" ry="9.4" fill="#7e22ce" stroke="#f5b942" stroke-width="1.4"/>
      <rect x="6.4" y="12.2" width="15.2" height="2.6" fill="#f5b942"/>
      <circle cx="9.6" cy="13.5" r="1.1" fill="#fae8ff"/>
      <circle cx="14" cy="13.5" r="1.1" fill="#fae8ff"/>
      <circle cx="18.4" cy="13.5" r="1.1" fill="#fae8ff"/>
      <polygon points="11.2,4.6 14,1.6 16.8,4.6" fill="#fde047"/>
    </svg>`,
    bullion_medals: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="2.5" y="6" width="23" height="16" rx="2.5" fill="#1e293b" stroke="#fde047" stroke-width="1.2"/>
      <rect x="7.5" y="7" width="3.8" height="7" fill="#dc2626"/>
      <rect x="16.7" y="7" width="3.8" height="7" fill="#dc2626"/>
      <circle cx="9.5" cy="15.2" r="5" fill="#fde047" stroke="#b45309" stroke-width="1"/>
      <circle cx="18.5" cy="15.2" r="5" fill="#fde047" stroke="#b45309" stroke-width="1"/>
      <circle cx="9.5" cy="15.2" r="1.9" fill="#b45309"/>
      <circle cx="18.5" cy="15.2" r="1.9" fill="#b45309"/>
    </svg>`,
    platinum_bar: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <polygon points="2.5,20 25.5,20 22,8.5 6,8.5" fill="#64748b"/>
      <polygon points="5,17 23,17 20,9.8 8,9.8" fill="#e2e8f0"/>
      <polygon points="9.5,17 13,17 16,9.8 12.5,9.8" fill="#ffffff"/>
    </svg>`,
    gold_stack: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="2.5" y="6" width="23" height="16" rx="2.4" fill="#334155" stroke="#f59e0b" stroke-width="1.4"/>
      <rect x="5" y="8.5" width="18" height="11" fill="#0f172a"/>
      <rect x="6.5" y="9.8" width="15" height="2.4" fill="#f5b942"/>
      <rect x="6.5" y="12.8" width="15" height="2.4" fill="#f5b942"/>
      <rect x="6.5" y="15.8" width="15" height="2.4" fill="#f5b942"/>
      <rect x="8.5" y="9.8" width="4" height="1.1" fill="#fef08a"/>
      <rect x="8.5" y="12.8" width="4" height="1.1" fill="#fef08a"/>
      <rect x="8.5" y="15.8" width="4" height="1.1" fill="#fef08a"/>
    </svg>`,
    treasury_plates: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="2.5" y="6" width="19.5" height="12.5" rx="1" fill="#92400e" stroke="#fbbf24" stroke-width="1"/>
      <rect x="6" y="9.5" width="19.5" height="12.5" rx="1" fill="#f59e0b" stroke="#fef3c7" stroke-width="1.2"/>
      <line x1="15.75" y1="9.5" x2="15.75" y2="22" stroke="#78350f" stroke-width="0.9"/>
      <line x1="6" y1="15.75" x2="25.5" y2="15.75" stroke="#78350f" stroke-width="0.9"/>
      <text x="10.8" y="14.5" text-anchor="middle" font-size="5.5" font-weight="900" fill="#fef3c7" font-family="Segoe UI, sans-serif">$</text>
      <text x="20.6" y="20.6" text-anchor="middle" font-size="5.5" font-weight="900" fill="#fef3c7" font-family="Segoe UI, sans-serif">$</text>
    </svg>`
  };

  const TOOLBELT_SVGS = {
    silent_lockpick: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="9" cy="18.5" r="5" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
      <circle cx="9" cy="18.5" r="2" fill="#38bdf8"/>
      <line x1="12.6" y1="14.9" x2="22.5" y2="5" stroke="#7dd3fc" stroke-width="2.2" stroke-linecap="round"/>
      <polyline points="19.5,8 22.8,11.3 25,9" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M5 10 A5.5 5.5 0 0 1 11 5.5" fill="none" stroke="#bae6fd" stroke-width="1.4" stroke-dasharray="2 2"/>
      <line x1="4" y1="4.5" x2="11.5" y2="12" stroke="#94a3b8" stroke-width="1.3" stroke-linecap="round"/>
    </svg>`,
    speed_lockpick: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="8.5" cy="19" r="4.8" fill="#0f172a" stroke="#f5b942" stroke-width="2"/>
      <line x1="12" y1="15.5" x2="22.5" y2="5" stroke="#fde047" stroke-width="2.2" stroke-linecap="round"/>
      <polyline points="19.2,8.3 22.6,11.6 25.2,9" fill="none" stroke="#f5b942" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
      <polygon points="8.5,3 11,8.5 8,8.5 9.8,13 5.2,7.2 8.2,7.2" fill="#fbbf24"/>
    </svg>`,
    armor_plate: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <path d="M7 4.5 L21 4.5 L24 8.5 L22.5 21.5 L14 25 L5.5 21.5 L4 8.5 Z" fill="#1e293b" stroke="#60a5fa" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M9 7.5 L19 7.5 L20.8 10 L19.8 19.6 L14 22 L8.2 19.6 L7.2 10 Z" fill="#1d4ed8"/>
      <line x1="9" y1="12.5" x2="19" y2="12.5" stroke="#93c5fd" stroke-width="1.5"/>
      <line x1="9.5" y1="16.5" x2="18.5" y2="16.5" stroke="#93c5fd" stroke-width="1.3"/>
      <line x1="14" y1="7.5" x2="14" y2="22" stroke="rgba(191,219,254,0.45)" stroke-width="1.2"/>
    </svg>`
  };

  function createUI(callbacks) {
    const els = {
      hud: document.getElementById("hud"),
      hudBank: document.getElementById("hudBank"),
      hudRunLoot: document.getElementById("hudRunLoot"),
      hudBagInfo: document.getElementById("hudBagInfo"),
      hudToolBeltGrid: document.getElementById("hudToolBeltGrid"),
      hudBagGrid: document.getElementById("hudBagGrid"),
      hudHeatLabel: document.getElementById("hudHeatLabel"),
      hudHeatStars: document.getElementById("hudHeatStars"),
      hudEvadeBar: document.getElementById("hudEvadeBar"),
      hudSeedTag: document.getElementById("hudSeedTag"),
      hudHpBar: document.getElementById("hudHpBar"),
      hudStaminaBar: document.getElementById("hudStaminaBar"),
      hudSmokeCount: document.getElementById("hudSmokeCount"),
      hudStealthPill: document.getElementById("hudStealthPill"),
      hudHotDemand: document.getElementById("hudHotDemand"),
      hudPrompt: document.getElementById("hudPrompt"),

      titleOverlay: document.getElementById("titleOverlay"),
      seedInput: document.getElementById("seedInput"),
      titleBank: document.getElementById("titleBank"),
      titleRuns: document.getElementById("titleRuns"),
      titleBest: document.getElementById("titleBest"),

      hideoutOverlay: document.getElementById("hideoutOverlay"),
      hideoutBank: document.getElementById("hideoutBank"),
      tabUpgrades: document.getElementById("tabUpgrades"),
      tabShop: document.getElementById("tabShop"),
      upgradeGrid: document.getElementById("upgradeGrid"),
      shopSection: document.getElementById("shopSection"),
      shopBeltPanel: document.getElementById("shopBeltPanel"),
      shopGrid: document.getElementById("shopGrid"),
      hideoutSeedInput: document.getElementById("hideoutSeedInput"),

      resultOverlay: document.getElementById("resultOverlay"),
      resultEyebrow: document.getElementById("resultEyebrow"),
      resultTitle: document.getElementById("resultTitle"),
      resultSub: document.getElementById("resultSub"),
      resultBreakdown: document.getElementById("resultBreakdown"),

      blueprintOverlay: document.getElementById("blueprintOverlay"),
      blueprintJsonView: document.getElementById("blueprintJsonView"),

      btnMute: document.getElementById("btnMute"),
      btnAbort: document.getElementById("btnAbort")
    };

    // Wire buttons
    document.getElementById("btnRerollTitle").addEventListener("click", () => {
      const s = window.TF.rng.randomSeedString();
      els.seedInput.value = s;
      els.hideoutSeedInput.value = s;
      callbacks.onPreviewSeed(s);
    });
    document.getElementById("btnRerollHideout").addEventListener("click", () => {
      const s = window.TF.rng.randomSeedString();
      els.seedInput.value = s;
      els.hideoutSeedInput.value = s;
      if (callbacks.onSelectSeed) callbacks.onSelectSeed(s);
    });
    els.hideoutSeedInput.addEventListener("input", () => {
      const s = els.hideoutSeedInput.value.trim();
      els.seedInput.value = s;
      if (callbacks.onSelectSeed && s) callbacks.onSelectSeed(s);
    });
    document.getElementById("btnStartRun").addEventListener("click", () => {
      callbacks.onStartRun(els.seedInput.value.trim() || window.TF.rng.randomSeedString());
    });
    document.getElementById("btnDebugCity").addEventListener("click", () => {
      callbacks.onStartDebugCity(els.seedInput.value.trim() || "48219");
    });
    document.getElementById("btnOpenHideoutFromTitle").addEventListener("click", () => {
      callbacks.onOpenHideout();
    });
    document.getElementById("btnCloseComputer").addEventListener("click", () => {
      if (callbacks.onCloseComputer) callbacks.onCloseComputer();
    });
    let activeTerminalTab = "upgrades";
    function setTerminalTab(tab) {
      activeTerminalTab = tab === "shop" ? "shop" : "upgrades";
      els.tabUpgrades.classList.toggle("active", activeTerminalTab === "upgrades");
      els.tabShop.classList.toggle("active", activeTerminalTab === "shop");
      els.upgradeGrid.classList.toggle("hidden", activeTerminalTab !== "upgrades");
      els.shopSection.classList.toggle("hidden", activeTerminalTab !== "shop");
    }
    els.tabUpgrades.addEventListener("click", () => setTerminalTab("upgrades"));
    els.tabShop.addEventListener("click", () => setTerminalTab("shop"));
    function handleResetSaveClick() {
      if (confirm("Reset your bankroll and all hideout upgrades?")) {
        callbacks.onResetSave();
      }
    }
    document.getElementById("btnResetSave").addEventListener("click", handleResetSaveClick);
    document.getElementById("btnResetSaveTitle").addEventListener("click", handleResetSaveClick);
    document.getElementById("btnResultHideout").addEventListener("click", () => callbacks.onOpenHideout());
    document.getElementById("btnResultRetry").addEventListener("click", () => callbacks.onRetrySeed());
    document.getElementById("btnResultNewSeed").addEventListener("click", () => callbacks.onNewSeedRun());
    document.getElementById("btnAbort").addEventListener("click", () => {
      if (callbacks.onAbort) callbacks.onAbort();
      else callbacks.onOpenHideout();
    });
    document.getElementById("btnBlueprint").addEventListener("click", () => callbacks.onToggleBlueprint(true));
    document.getElementById("btnCloseBlueprint").addEventListener("click", () => callbacks.onToggleBlueprint(false));
    els.btnMute.addEventListener("click", () => {
      const muted = window.TF.audio.toggleMute();
      els.btnMute.textContent = muted ? "🔇" : "🔊";
    });

    let lastBagSig = "";
    let lastToolBeltSig = "";

    function showScreen(screen) {
      const inWorld = screen === "playing" || screen === "hideout";
      els.hud.classList.toggle("hidden", !inWorld);
      els.hud.classList.toggle("hud-hideout", screen === "hideout");
      els.titleOverlay.classList.toggle("hidden", screen !== "title");
      els.hideoutOverlay.classList.add("hidden");
      els.resultOverlay.classList.toggle("hidden", screen !== "result");
      if (els.btnAbort) {
        els.btnAbort.title =
          screen === "hideout"
            ? "Return to Title Screen"
            : "Return to Hideout (forfeit run loot)";
      }
      if (screen === "playing") lastBagSig = "";
      if (inWorld) lastToolBeltSig = "";
    }

    function setComputerModal(visible, save) {
      els.hideoutOverlay.classList.toggle("hidden", !visible);
      if (visible && save) {
        setTerminalTab(activeTerminalTab);
        refreshHideout(save);
      }
    }

    function renderToolBeltGrid(p) {
      const { TOOLBELT_ITEMS } = window.TF.config;
      const slots = p.stats.toolBeltSlots || 1;
      const belt = Array.isArray(p.toolBelt) ? p.toolBelt : [];
      const sig = `${slots}|${belt.map((s) => `${s.id}:${s.count}`).join(",")}`;
      if (sig === lastToolBeltSig) return;
      lastToolBeltSig = sig;

      els.hudToolBeltGrid.innerHTML = "";
      for (let i = 0; i < slots; i++) {
        const slot = document.createElement("div");
        const entry = belt[i];
        const def = entry ? TOOLBELT_ITEMS[entry.id] : null;
        if (entry && def) {
          slot.className = "toolbelt-slot filled";
          const iconSvg = TOOLBELT_SVGS[def.id] || "";
          slot.innerHTML = `${iconSvg}<span class="toolbelt-count">${entry.count}</span>
            <div class="bag-tooltip">
              <div class="bag-tooltip-name">${def.name}</div>
              <div class="bag-tooltip-val">Stack: ${entry.count}/${def.maxStack}</div>
              <div class="bag-tooltip-sub toolbelt-tooltip-desc">${def.desc}</div>
            </div>`;
        } else {
          slot.className = "toolbelt-slot";
        }
        els.hudToolBeltGrid.appendChild(slot);
      }
    }

    function renderBagGrid(p, bp) {
      const { TUNING, RARITY_INFO } = window.TF.config;
      const slots = p.stats.bagSlots;
      const sig = `${slots}|${bp.hotCategory}|${p.stats.fenceMult}|${p.bag.map((it) => it.id).join(",")}`;
      if (sig === lastBagSig) return;
      lastBagSig = sig;

      els.hudBagGrid.innerHTML = "";
      for (let i = 0; i < slots; i++) {
        const slot = document.createElement("div");
        if (i < p.bag.length) {
          const item = p.bag[i];
          const isHotDemand = item.kind === "hot" && item.category === bp.hotCategory;
          slot.className = `bag-slot filled${isHotDemand ? " hot-demand" : ""}`;

          const iconSvg = ITEM_SVGS[item.id] || "";
          const starHtml = isHotDemand ? `<span class="bag-slot-star">★</span>` : "";

          let valLine = "";
          let subLine = "";
          if (item.kind === "cash") {
            valLine = `Worth: ${money(item.value)}`;
            subLine = "Clean Cash (100% at Extract)";
          } else {
            const demandMult = isHotDemand ? 1 + TUNING.hotCategoryBonus : 1;
            const fenceVal = Math.round(item.value * demandMult * p.stats.fenceMult);
            const rawVal = Math.round(item.value * TUNING.rawHotPenalty);
            valLine = `Fence: ${money(fenceVal)}`;
            subLine = `Raw Extract: ${money(rawVal)} (55%)`;
          }

          const badgeHtml = isHotDemand ? `<span class="bag-tooltip-badge">HOT +40%</span>` : "";
          const rarityLvl = item.rarity || 1;
          const rarityInfo = (RARITY_INFO && RARITY_INFO[rarityLvl]) || { name: "Common" };
          slot.innerHTML = `${iconSvg}${starHtml}
            <div class="bag-tooltip">
              <div class="bag-tooltip-name">${item.name}${badgeHtml}</div>
              <div class="bag-tooltip-rarity rarity-${rarityLvl}">Rarity ${rarityLvl} · ${rarityInfo.name}</div>
              <div class="bag-tooltip-val">${valLine}</div>
              <div class="bag-tooltip-sub">${subLine}</div>
            </div>`;
        } else {
          slot.className = "bag-slot";
        }
        els.hudBagGrid.appendChild(slot);
      }
    }

    function refreshTitle(save) {
      els.seedInput.value = save.lastSeed || "48219";
      els.hideoutSeedInput.value = save.lastSeed || "48219";
      els.titleBank.textContent = money(save.bank);
      els.titleRuns.textContent = String(save.runs);
      els.titleBest.textContent = money(save.bestRun);
    }

    function refreshHideout(save) {
      const {
        UPGRADES,
        TOOLBELT_ITEMS,
        TOOLBELT_SHOP_ORDER,
        upgradeCost,
        maxToolBeltSlots,
        canAddToolBeltItem
      } = window.TF.config;
      els.hideoutBank.textContent = money(save.bank);
      els.hideoutSeedInput.value = save.lastSeed || "48219";
      els.upgradeGrid.innerHTML = "";

      for (const def of UPGRADES) {
        const lvl = save.upgrades[def.id] || 0;
        const maxed = lvl >= def.maxLevel;
        const cost = maxed ? 0 : upgradeCost(def, lvl);
        const canAfford = !maxed && save.bank >= cost;

        const card = document.createElement("div");
        card.className = "upgrade-card";

        let pipsHtml = "";
        for (let i = 0; i < def.maxLevel; i++) {
          pipsHtml += `<span class="pip${i < lvl ? " filled" : ""}"></span>`;
        }

        card.innerHTML = `
          <div class="upgrade-top">
            <span class="upgrade-name">${def.name}</span>
            <span class="upgrade-lvl">LV ${lvl}/${def.maxLevel}</span>
          </div>
          <div class="upgrade-pips">${pipsHtml}</div>
          <div class="upgrade-desc">${def.desc}</div>
        `;

        const btn = document.createElement("button");
        btn.className = `btn ${maxed ? "secondary" : canAfford ? "primary" : "secondary"} small`;
        btn.disabled = maxed || !canAfford;
        btn.textContent = maxed ? "MAXED" : `Buy · ${money(cost)}`;
        btn.addEventListener("click", () => callbacks.onBuyUpgrade(def.id));
        card.appendChild(btn);

        els.upgradeGrid.appendChild(card);
      }

      // Render Shop tab: current Tool Belt slots + consumable items
      const maxSlots = maxToolBeltSlots(save.upgrades);
      const belt = Array.isArray(save.toolBelt) ? save.toolBelt : [];

      els.shopBeltPanel.innerHTML = "";
      const info = document.createElement("div");
      info.className = "shop-belt-info";
      info.innerHTML = `
        <div class="shop-belt-title">EQUIPPED TOOL BELT (${belt.length}/${maxSlots} SLOTS)</div>
        <div class="shop-belt-sub">${maxSlots < 3 ? "Upgrade Tool Belt in the Upgrades tab for up to 3 slots." : "Max capacity unlocked (3/3 slots)."}</div>
      `;
      els.shopBeltPanel.appendChild(info);

      const slotsWrap = document.createElement("div");
      slotsWrap.className = "shop-belt-slots";
      for (let i = 0; i < maxSlots; i++) {
        const entry = belt[i];
        const def = entry ? TOOLBELT_ITEMS[entry.id] : null;
        const slotEl = document.createElement("div");
        if (entry && def) {
          slotEl.className = "shop-belt-slot filled";
          slotEl.title = `${def.name} (${entry.count}/${def.maxStack})`;
          slotEl.innerHTML = `${TOOLBELT_SVGS[def.id] || ""}<span class="toolbelt-count">${entry.count}</span>`;
          const clearBtn = document.createElement("button");
          clearBtn.type = "button";
          clearBtn.className = "shop-belt-clear";
          clearBtn.title = `Discard ${def.name} stack`;
          clearBtn.textContent = "×";
          clearBtn.addEventListener("click", () => {
            if (callbacks.onDiscardToolBeltSlot) callbacks.onDiscardToolBeltSlot(i);
          });
          slotEl.appendChild(clearBtn);
        } else {
          slotEl.className = "shop-belt-slot";
          slotEl.title = "Empty Tool Belt Slot";
        }
        slotsWrap.appendChild(slotEl);
      }
      els.shopBeltPanel.appendChild(slotsWrap);

      els.shopGrid.innerHTML = "";
      for (const itemId of TOOLBELT_SHOP_ORDER) {
        const def = TOOLBELT_ITEMS[itemId];
        const owned = belt.reduce((sum, s) => sum + (s.id === itemId ? s.count : 0), 0);
        const canFit = canAddToolBeltItem(belt, maxSlots, itemId);
        const canAfford = save.bank >= def.cost;

        const card = document.createElement("div");
        card.className = "shop-card";
        card.innerHTML = `
          <div class="shop-card-top">
            <div class="shop-card-icon">${TOOLBELT_SVGS[def.id] || ""}</div>
            <div class="shop-card-meta">
              <div class="upgrade-name">${def.name}</div>
            </div>
            <span class="shop-card-stack">Owned ${owned}</span>
          </div>
          <div class="upgrade-desc">${def.desc}</div>
        `;

        const btn = document.createElement("button");
        btn.className = `btn ${canFit && canAfford ? "primary" : "secondary"} small`;
        btn.disabled = !canFit || !canAfford;
        btn.textContent = !canFit ? "BELT FULL" : `Buy · ${money(def.cost)}`;
        btn.addEventListener("click", () => {
          if (callbacks.onBuyToolBeltItem) callbacks.onBuyToolBeltItem(itemId);
        });
        card.appendChild(btn);

        els.shopGrid.appendChild(card);
      }
    }

    function showResult(result) {
      els.resultBreakdown.innerHTML = "";
      if (result.status === "extracted") {
        els.resultEyebrow.textContent = "CLEAN EXTRACTION";
        els.resultTitle.textContent = "You Made It Out!";
        els.resultSub.textContent = result.isDebug
          ? `Debug City (#${result.seed}) · Extracted in ${result.durationSec}s (bankroll unchanged).`
          : result.hotLeftUnfenced > 0
          ? `Seed #${result.seed} · Extracted in ${result.durationSec}s. ${result.hotLeftUnfenced} unfenced hot item(s) took a 45% cut.`
          : `Seed #${result.seed} · Extracted in ${result.durationSec}s with peak Heat ${result.peakHeat}.`;

        const rows = [
          ["Fenced Hot Loot", money(result.fencedCash)],
          ["Fence Bonus Earned", `+${money(result.fenceBonusEarned)}`],
          ["Clean Cash (Registers/ATMs/Bags)", money(result.cleanCash)],
          ["Unfenced Hot Loot (55% rate)", money(result.rawHotPayout)]
        ];
        rows.forEach(([k, v]) => {
          const d = document.createElement("div");
          d.className = "breakdown-row";
          d.innerHTML = `<span>${k}</span><span>${v}</span>`;
          els.resultBreakdown.appendChild(d);
        });
        const total = document.createElement("div");
        total.className = "breakdown-row total";
        total.innerHTML = `<span>BANKED PAYOUT</span><span>+${money(result.totalPayout)}</span>`;
        els.resultBreakdown.appendChild(total);
      } else {
        const shotDown = result.cause === "shot";
        els.resultEyebrow.textContent = shotDown ? "GUNNED DOWN" : "BUSTED";
        els.resultTitle.textContent = shotDown ? "Shot Down by Police" : "Cornered by Police";
        els.resultSub.textContent = result.isDebug
          ? `Debug City (#${result.seed}) · Bankroll unchanged.`
          : `Seed #${result.seed} · You lost this run's haul, but your hideout cash & upgrades are safe.`;
        const rows = [
          ["Lost Fenced Cash", `-${money(result.fencedCash)}`],
          ["Lost Clean Cash", `-${money(result.cleanCash)}`],
          ["Lost Hot Goods Value", `-${money(result.rawHotValue)}`]
        ];
        rows.forEach(([k, v]) => {
          const d = document.createElement("div");
          d.className = "breakdown-row loss";
          d.innerHTML = `<span>${k}</span><span>${v}</span>`;
          els.resultBreakdown.appendChild(d);
        });
      }
      showScreen("result");
    }

    function updateHUD(state, save, activeSeed) {
      const p = state.players[0];
      const bp = state.blueprint;

      els.hudBank.textContent = "BANK: " + moneyCents(save.bank);
      if (els.hudHpBar) {
        els.hudHpBar.style.width = `${Math.max(0, (p.hp / p.maxHp) * 100)}%`;
      }
      els.hudStaminaBar.style.width = `${(p.stamina / p.maxStamina) * 100}%`;
      renderToolBeltGrid(p);

      if (bp.isHideout) {
        const nextSeed = activeSeed || bp.seed;
        els.hudSeedTag.textContent = `HIDEOUT · NEXT SEED #${nextSeed}`;
        if (state.prompt) {
          els.hudPrompt.classList.remove("hidden");
          const text =
            bp.leaveZone && state.prompt.text.includes("Leaving")
              ? `${state.prompt.text} · Seed #${nextSeed}`
              : state.prompt.text;
          els.hudPrompt.innerHTML = `<kbd>${state.prompt.key}</kbd>${text}`;
        } else {
          els.hudPrompt.classList.add("hidden");
        }
        return;
      }

      const totals = window.TF.sim.calcBagTotals(p, bp);
      const runTotal = p.fencedCash + totals.cash + totals.hotAtFence;

      els.hudRunLoot.textContent = money(runTotal);
      els.hudBagInfo.textContent = `Hot ${money(totals.hotAtFence)} · Fenced ${money(p.fencedCash)}`;
      renderBagGrid(p, bp);

      els.hudHeatLabel.textContent =
        state.heatLevel === 0
          ? state.committedCrime
            ? "FLAGGED"
            : "CLEAN (SAFE)"
          : window.TF.sim.heatLabel(state.heatLevel);
      const permStars = state.permanentHeatStars || 0;
      const stars = els.hudHeatStars.children;
      for (let i = 0; i < stars.length; i++) {
        const isPerm = i < permStars;
        const isFilled = state.heatLevel >= i + 1;
        stars[i].classList.toggle("permanent", isPerm);
        stars[i].classList.toggle("active", !isPerm && isFilled && state.heatLevel >= 2);
        stars[i].classList.toggle("suspicious", !isPerm && isFilled && state.heatLevel === 1);
      }

      const evadePct =
        state.heat > window.TF.sim.minHeatForStars(permStars)
          ? Math.min(100, (state.evadeTimer / window.TF.config.TUNING.evadeCooldown) * 100)
          : 0;
      els.hudEvadeBar.style.width = `${evadePct}%`;

      els.hudSeedTag.textContent = bp.isDebug ? `DEBUG CITY · #${bp.seed}` : `SEED #${bp.seed}`;
      els.hudSmokeCount.textContent = String(p.smokes);
      els.hudStealthPill.classList.toggle("active", p.sneaking);
      els.hudHotDemand.textContent = `Hot: ${bp.hotCategoryName} +40%`;

      if (state.prompt) {
        els.hudPrompt.classList.remove("hidden");
        els.hudPrompt.innerHTML = `<kbd>${state.prompt.key}</kbd>${state.prompt.text}`;
      } else {
        els.hudPrompt.classList.add("hidden");
      }
    }

    function setBlueprintModal(visible, blueprint) {
      els.blueprintOverlay.classList.toggle("hidden", !visible);
      if (visible && blueprint) {
        els.blueprintJsonView.textContent = JSON.stringify(
          window.TF.blueprint.exportBlueprint(blueprint),
          null,
          2
        );
      }
    }

    return {
      showScreen,
      refreshTitle,
      refreshHideout,
      showResult,
      updateHUD,
      setBlueprintModal,
      setComputerModal
    };
  }

  window.TF.createUI = createUI;
})();
