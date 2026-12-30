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
    </svg>`,
    craft_sixpack: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="4" y="12" width="20" height="12.5" rx="1.5" fill="#92400e" stroke="#fb923c" stroke-width="1.1"/>
      <rect x="6.5" y="6" width="3.5" height="7" rx="1" fill="#b45309"/>
      <rect x="12.2" y="6" width="3.5" height="7" rx="1" fill="#d97706"/>
      <rect x="18" y="6" width="3.5" height="7" rx="1" fill="#b45309"/>
      <rect x="10.5" y="9" width="7" height="3.2" rx="1" fill="#78350f" stroke="#fde68a" stroke-width="0.7"/>
      <circle cx="8.25" cy="5.5" r="1.4" fill="#fbbf24"/>
      <circle cx="14" cy="5.5" r="1.4" fill="#fbbf24"/>
      <circle cx="19.75" cy="5.5" r="1.4" fill="#fbbf24"/>
    </svg>`,
    house_wine: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="12" y="3" width="4" height="5" rx="0.8" fill="#9f1239"/>
      <path d="M12 8 L10 12 L10 24.5 Q10 25.5 11 25.5 L17 25.5 Q18 25.5 18 24.5 L18 12 L16 8 Z" fill="#14532d" stroke="#4ade80" stroke-width="0.7"/>
      <rect x="10.6" y="14.5" width="6.8" height="6.2" rx="0.6" fill="#fef3c7"/>
      <circle cx="14" cy="17.6" r="1.8" fill="#be123c"/>
    </svg>`,
    top_shelf_whiskey: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="11.5" y="3.2" width="5" height="3.2" rx="0.8" fill="#451a03"/>
      <rect x="12.3" y="6.2" width="3.4" height="3.8" fill="#d97706"/>
      <path d="M8.5 11 Q14 9 19.5 11 L20.5 23.5 Q20.5 25 19 25 L9 25 Q7.5 25 7.5 23.5 Z" fill="#b45309" stroke="#fbbf24" stroke-width="1"/>
      <rect x="9.5" y="14" width="9" height="7" rx="0.8" fill="#fef3c7"/>
      <line x1="11" y1="16.4" x2="17" y2="16.4" stroke="#78350f" stroke-width="1"/>
      <line x1="11.5" y1="18.8" x2="16.5" y2="18.8" stroke="#92400e" stroke-width="0.9"/>
    </svg>`,
    vintage_champagne: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <path d="M7.5 14 L20.5 14 L18.8 24.5 L9.2 24.5 Z" fill="#94a3b8" stroke="#e2e8f0" stroke-width="1"/>
      <ellipse cx="14" cy="14" rx="6.5" ry="2.2" fill="#cbd5e1"/>
      <g transform="rotate(18 14 11)">
        <rect x="12" y="2.2" width="4" height="5.5" rx="0.8" fill="#fde047"/>
        <path d="M11.6 7.5 L10.2 12 L17.8 12 L16.4 7.5 Z" fill="#166534" stroke="#facc15" stroke-width="0.6"/>
      </g>
      <circle cx="11.2" cy="13.2" r="1.3" fill="#e0f2fe"/>
      <circle cx="16.8" cy="13.5" r="1.1" fill="#e0f2fe"/>
    </svg>`,
    rare_scotch: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="4" y="4" width="20" height="20.5" rx="2" fill="#451a03" stroke="#f59e0b" stroke-width="1.3"/>
      <rect x="6.5" y="6.2" width="15" height="16.1" rx="1" fill="#7c2d12"/>
      <rect x="12.2" y="6.5" width="3.6" height="3.2" fill="#facc15"/>
      <path d="M10.2 10.6 L17.8 10.6 L18.5 21.2 L9.5 21.2 Z" fill="#d97706" stroke="#fde047" stroke-width="0.8"/>
      <rect x="11" y="13.4" width="6" height="4.8" fill="#fef3c7"/>
      <circle cx="14" cy="15.8" r="1.4" fill="#b45309"/>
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
    </svg>`,
    brass_knuckles: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="3.5" y="13.5" width="21" height="7" rx="3.2" fill="#b45309" stroke="#fbbf24" stroke-width="1.4"/>
      <circle cx="6.2" cy="11.5" r="3.4" fill="#1e293b" stroke="#f59e0b" stroke-width="2.1"/>
      <circle cx="11.4" cy="10.2" r="3.4" fill="#1e293b" stroke="#fbbf24" stroke-width="2.1"/>
      <circle cx="16.6" cy="10.2" r="3.4" fill="#1e293b" stroke="#fbbf24" stroke-width="2.1"/>
      <circle cx="21.8" cy="11.5" r="3.4" fill="#1e293b" stroke="#f59e0b" stroke-width="2.1"/>
      <rect x="6" y="16" width="16" height="2" rx="1" fill="#fde68a" opacity="0.7"/>
    </svg>`,
    zapper: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="8.5" y="10" width="11" height="14" rx="2.5" fill="#0f172a" stroke="#22d3ee" stroke-width="1.7"/>
      <rect x="10.5" y="18.5" width="7" height="3.2" rx="1" fill="#0891b2"/>
      <rect x="9.5" y="6" width="2.4" height="4" rx="0.8" fill="#cbd5e1"/>
      <rect x="16.1" y="6" width="2.4" height="4" rx="0.8" fill="#cbd5e1"/>
      <polygon points="14.6,2.5 11.4,10.2 14.2,10.2 12.6,16.5 17.2,8.5 14.3,8.5" fill="#67e8f9" stroke="#ecfeff" stroke-width="0.6" stroke-linejoin="round"/>
    </svg>`
  };

  const HIDEOUT_ITEM_SVGS = {
    campfire: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="17.5" r="9" fill="#1c1917" stroke="#57534e" stroke-width="1.2"/>
      <circle cx="7.5" cy="18.5" r="2.2" fill="#78716c"/>
      <circle cx="20.5" cy="18.5" r="2.2" fill="#78716c"/>
      <circle cx="10.5" cy="23.2" r="2.1" fill="#6b7280"/>
      <circle cx="17.5" cy="23.2" r="2.1" fill="#6b7280"/>
      <circle cx="14" cy="24.2" r="2" fill="#57534e"/>
      <line x1="8.5" y1="20.5" x2="19.5" y2="15" stroke="#5c3a21" stroke-width="3" stroke-linecap="round"/>
      <line x1="19.5" y1="20.5" x2="8.5" y2="15" stroke="#452c19" stroke-width="3" stroke-linecap="round"/>
      <path d="M14 4 C18.5 9.5 20 13 18.2 17 C16.8 19.5 11.2 19.5 9.8 17 C8 13 9.5 9.5 14 4 Z" fill="#f97316"/>
      <path d="M14 7.5 C16.8 11.2 17.5 13.8 16.3 16.5 C15.4 18.1 12.6 18.1 11.7 16.5 C10.5 13.8 11.2 11.2 14 7.5 Z" fill="#fbbf24"/>
      <ellipse cx="14" cy="15.2" rx="2" ry="2.8" fill="#fef08a"/>
    </svg>`,
    shooting_target: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <line x1="14" y1="18" x2="8.5" y2="25.5" stroke="#64748b" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="14" y1="18" x2="19.5" y2="25.5" stroke="#64748b" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="14" y1="17" x2="14" y2="25.5" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/>
      <circle cx="14" cy="11.5" r="8.6" fill="#e2e8f0" stroke="#334155" stroke-width="1.6"/>
      <circle cx="14" cy="11.5" r="6.2" fill="#ef4444"/>
      <circle cx="14" cy="11.5" r="3.9" fill="#f8fafc"/>
      <circle cx="14" cy="11.5" r="1.9" fill="#dc2626"/>
    </svg>`,
    shelter_tent: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <polygon points="14,5 25,22 3,22" fill="#78866b" stroke="#3b4634" stroke-width="1.5" stroke-linejoin="round"/>
      <polygon points="14,11 19,22 9,22" fill="#1e2922"/>
      <line x1="14" y1="5" x2="14" y2="11" stroke="#cbd5e1" stroke-width="1"/>
      <line x1="3" y1="22" x2="1" y2="24" stroke="#94a3b8" stroke-width="1.2"/>
      <line x1="25" y1="22" x2="27" y2="24" stroke="#94a3b8" stroke-width="1.2"/>
    </svg>`,
    shelter_rv: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="2.5" y="7" width="23" height="14" rx="2.5" fill="#e2e8f0" stroke="#475569" stroke-width="1.4"/>
      <rect x="2.5" y="13.5" width="23" height="2.4" fill="#d97706"/>
      <rect x="5" y="9.5" width="5.5" height="3.2" rx="0.6" fill="#38bdf8"/>
      <rect x="12" y="9.5" width="5.5" height="3.2" rx="0.6" fill="#38bdf8"/>
      <rect x="19.5" y="9.5" width="4.5" height="6" rx="0.6" fill="#0f172a"/>
      <circle cx="8" cy="21" r="2.6" fill="#1e293b" stroke="#94a3b8" stroke-width="1"/>
      <circle cx="20" cy="21" r="2.6" fill="#1e293b" stroke="#94a3b8" stroke-width="1"/>
    </svg>`,
    shelter_luxury_rv: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="1.5" y="6.5" width="25" height="14.5" rx="2.5" fill="#1e293b" stroke="#f5b942" stroke-width="1.3"/>
      <rect x="2" y="13.2" width="24" height="2.2" fill="#f5b942"/>
      <rect x="4" y="8.8" width="5" height="3.2" rx="0.6" fill="#38bdf8"/>
      <rect x="10.2" y="8.8" width="5" height="3.2" rx="0.6" fill="#38bdf8"/>
      <rect x="16.4" y="8.8" width="4" height="3.2" rx="0.6" fill="#38bdf8"/>
      <rect x="21.5" y="8.8" width="3.8" height="6.2" rx="0.6" fill="#0ea5e9"/>
      <circle cx="6.2" cy="21" r="2.4" fill="#0f172a" stroke="#f5b942" stroke-width="1"/>
      <circle cx="11.2" cy="21" r="2.4" fill="#0f172a" stroke="#f5b942" stroke-width="1"/>
      <circle cx="21.4" cy="21" r="2.4" fill="#0f172a" stroke="#f5b942" stroke-width="1"/>
    </svg>`,
    grass: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="3" y="19" width="22" height="5" rx="2" fill="#254c2b"/>
      <path d="M7 20 C6.5 14 4.5 11 4 9 C6.5 12 8.2 15 9 20 Z" fill="#4ade80"/>
      <path d="M12 20 C12 13 13 8.5 14 6 C14.5 10 15.2 14.5 15 20 Z" fill="#22c55e"/>
      <path d="M18 20 C18.5 14 20.5 10.5 22.5 8.5 C21 12.5 20.2 16 20 20 Z" fill="#4ade80"/>
      <circle cx="10" cy="10" r="1.4" fill="#fef08a"/>
      <circle cx="19" cy="12" r="1.2" fill="#f8fafc"/>
    </svg>`,
    path: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <polygon points="8,4 20,4 25,24 3,24" fill="#383d42" stroke="#64748b" stroke-width="1.2"/>
      <rect x="9.5" y="6" width="9" height="4" rx="1" fill="#94a3b8"/>
      <rect x="6.5" y="11.5" width="7" height="4.5" rx="1" fill="#7b8187"/>
      <rect x="14.5" y="11.5" width="7" height="4.5" rx="1" fill="#62686e"/>
      <rect x="5" y="17.5" width="10" height="4.8" rx="1" fill="#878d93"/>
      <rect x="16" y="17.5" width="7" height="4.8" rx="1" fill="#7b8187"/>
    </svg>`,
    lawn_chair: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <line x1="6" y1="6" x2="6" y2="23" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/>
      <line x1="22" y1="6" x2="22" y2="23" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/>
      <rect x="7" y="5" width="14" height="9" rx="1.5" fill="#f8fafc" stroke="#0369a1" stroke-width="1"/>
      <rect x="8.5" y="5" width="2.8" height="9" fill="#0284c7"/>
      <rect x="14.1" y="5" width="2.8" height="9" fill="#0284c7"/>
      <rect x="7" y="15" width="14" height="8" rx="1.5" fill="#f8fafc" stroke="#0369a1" stroke-width="1"/>
      <rect x="8.5" y="15" width="2.8" height="8" fill="#0ea5e9"/>
      <rect x="14.1" y="15" width="2.8" height="8" fill="#0ea5e9"/>
      <rect x="4.5" y="11.5" width="3" height="9.5" rx="1" fill="#e2e8f0"/>
      <rect x="20.5" y="11.5" width="3" height="9.5" rx="1" fill="#e2e8f0"/>
    </svg>`,
    lawn_flamingo: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <line x1="12" y1="16" x2="11" y2="25" stroke="#94a3b8" stroke-width="1.6" stroke-linecap="round"/>
      <line x1="15" y1="16" x2="16.5" y2="22" stroke="#94a3b8" stroke-width="1.5" stroke-linecap="round"/>
      <line x1="16.5" y1="22" x2="13" y2="19.5" stroke="#94a3b8" stroke-width="1.4" stroke-linecap="round"/>
      <ellipse cx="12" cy="14" rx="6.5" ry="4.5" fill="#ec4899"/>
      <ellipse cx="10.8" cy="13" rx="3.8" ry="2.2" fill="#fbcfe8"/>
      <path d="M16.5 13 C21 11 20 5.5 16 5.2" fill="none" stroke="#f472b6" stroke-width="3" stroke-linecap="round"/>
      <circle cx="16" cy="5.5" r="2.6" fill="#f472b6"/>
      <polygon points="18.2,4.8 22.8,6.6 18,7" fill="#f8fafc"/>
      <polygon points="20.8,5.8 23.2,7.2 20.4,6.9" fill="#0f172a"/>
      <circle cx="16.8" cy="5" r="0.7" fill="#0f172a"/>
    </svg>`,
    shed: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="4" y="4" width="20" height="20" rx="2" fill="#433628" stroke="#8c6747" stroke-width="2.4"/>
      <rect x="11.5" y="2.5" width="5" height="3" fill="#213724"/>
      <rect x="11.5" y="22.5" width="5" height="3" fill="#213724"/>
      <rect x="2.5" y="11.5" width="3" height="5" fill="#213724"/>
      <rect x="22.5" y="11.5" width="3" height="5" fill="#213724"/>
      <rect x="6" y="6" width="3" height="3" fill="#4b321e"/>
      <rect x="19" y="6" width="3" height="3" fill="#4b321e"/>
      <rect x="6" y="19" width="3" height="3" fill="#4b321e"/>
      <rect x="19" y="19" width="3" height="3" fill="#4b321e"/>
    </svg>`,
    shed_metal: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="4" y="4" width="20" height="20" rx="2" fill="#2a323d" stroke="#94a3b8" stroke-width="2.4"/>
      <line x1="6" y1="8" x2="22" y2="8" stroke="rgba(148,163,184,0.22)" stroke-width="1"/>
      <line x1="6" y1="14" x2="22" y2="14" stroke="rgba(148,163,184,0.22)" stroke-width="1"/>
      <line x1="6" y1="20" x2="22" y2="20" stroke="rgba(148,163,184,0.22)" stroke-width="1"/>
      <rect x="11.5" y="2.5" width="5" height="3" fill="#213724"/>
      <rect x="11.5" y="22.5" width="5" height="3" fill="#213724"/>
      <rect x="2.5" y="11.5" width="3" height="5" fill="#213724"/>
      <rect x="22.5" y="11.5" width="3" height="5" fill="#213724"/>
      <rect x="5.5" y="5.5" width="3.5" height="3.5" fill="#334155" stroke="#cbd5e1" stroke-width="0.6"/>
      <rect x="19" y="5.5" width="3.5" height="3.5" fill="#334155" stroke="#cbd5e1" stroke-width="0.6"/>
      <rect x="5.5" y="19" width="3.5" height="3.5" fill="#334155" stroke="#cbd5e1" stroke-width="0.6"/>
      <rect x="19" y="19" width="3.5" height="3.5" fill="#334155" stroke="#cbd5e1" stroke-width="0.6"/>
      <circle cx="7.2" cy="7.2" r="0.9" fill="#bae6fd"/>
      <circle cx="20.7" cy="7.2" r="0.9" fill="#bae6fd"/>
      <circle cx="7.2" cy="20.7" r="0.9" fill="#bae6fd"/>
      <circle cx="20.7" cy="20.7" r="0.9" fill="#bae6fd"/>
    </svg>`,
    shed_couch: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="2.5" y="8" width="23" height="12.5" rx="2.5" fill="#3f2718"/>
      <rect x="3" y="8.5" width="22" height="4.8" rx="1.8" fill="#7f1d1d"/>
      <rect x="3" y="9" width="3.2" height="11" rx="1.2" fill="#7f1d1d"/>
      <rect x="21.8" y="9" width="3.2" height="11" rx="1.2" fill="#7f1d1d"/>
      <rect x="6.5" y="13" width="4.8" height="6.8" rx="1" fill="#b91c1c"/>
      <rect x="11.6" y="13" width="4.8" height="6.8" rx="1" fill="#b91c1c"/>
      <rect x="16.7" y="13" width="4.8" height="6.8" rx="1" fill="#b91c1c"/>
      <rect x="17.8" y="11" width="4" height="4" rx="0.8" transform="rotate(14 19.8 13)" fill="#fde68a" stroke="#b45309" stroke-width="0.6"/>
    </svg>`,
    path_lights: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="12.5" y="11" width="3" height="14" rx="1" fill="#334155"/>
      <rect x="9" y="23.5" width="10" height="2.5" rx="1" fill="#1e293b"/>
      <circle cx="14" cy="9" r="7.5" fill="rgba(253, 224, 71, 0.22)"/>
      <circle cx="14" cy="9" r="5" fill="#1e293b" stroke="#64748b" stroke-width="1.2"/>
      <circle cx="14" cy="9" r="3" fill="#fde68a"/>
      <circle cx="14" cy="9" r="1.4" fill="#fef9c3"/>
    </svg>`
  };

  function createUI(callbacks) {
    const els = {
      hud: document.getElementById("hud"),
      hudBank: document.getElementById("hudBank"),
      hudRunLoot: document.getElementById("hudRunLoot"),
      hudBagInfo: document.getElementById("hudBagInfo"),
      hudToolBeltGrid: document.getElementById("hudToolBeltGrid"),
      hudKeyring: document.getElementById("hudKeyring"),
      hudKeyringLabel: document.getElementById("hudKeyringLabel"),
      hudKeyringGrid: document.getElementById("hudKeyringGrid"),
      hudGearLabel: document.getElementById("hudGearLabel"),
      hudGearGrid: document.getElementById("hudGearGrid"),
      hudConcealBadge: document.getElementById("hudConcealBadge"),
      hudZoneBadge: document.getElementById("hudZoneBadge"),
      hudBagGrid: document.getElementById("hudBagGrid"),
      hudHeatLabel: document.getElementById("hudHeatLabel"),
      hudHeatStars: document.getElementById("hudHeatStars"),
      hudEvadeBar: document.getElementById("hudEvadeBar"),
      hudSeedTag: document.getElementById("hudSeedTag"),
      hudHpBar: document.getElementById("hudHpBar"),
      hudStaminaBar: document.getElementById("hudStaminaBar"),
      hudSmokeCount: document.getElementById("hudSmokeCount"),
      hudStealthPill: document.getElementById("hudStealthPill"),
      hudStanceLabel: document.getElementById("hudStanceLabel"),
      hudHotDemand: document.getElementById("hudHotDemand"),
      hudPrompt: document.getElementById("hudPrompt"),
      hudWitnessAlert: document.getElementById("hudWitnessAlert"),
      hudWitnessDot: document.getElementById("hudWitnessDot"),
      hudWitnessText: document.getElementById("hudWitnessText"),
      hudWitnessTime: document.getElementById("hudWitnessTime"),
      hudWitnessBarTrack: document.getElementById("hudWitnessBarTrack"),
      hudWitnessBar: document.getElementById("hudWitnessBar"),

      titleOverlay: document.getElementById("titleOverlay"),
      seedInput: document.getElementById("seedInput"),
      citySizeSelect: document.getElementById("citySizeSelect"),
      cityShapeSelect: document.getElementById("cityShapeSelect"),
      timeOfDaySelect: document.getElementById("timeOfDaySelect"),
      weatherSelect: document.getElementById("weatherSelect"),
      titleBank: document.getElementById("titleBank"),
      titleRuns: document.getElementById("titleRuns"),
      titleBest: document.getElementById("titleBest"),

      hideoutOverlay: document.getElementById("hideoutOverlay"),
      hideoutTerminalEyebrow: document.getElementById("hideoutTerminalEyebrow"),
      hideoutBank: document.getElementById("hideoutBank"),
      hudHideoutSub: document.getElementById("hudHideoutSub"),
      tabUpgrades: document.getElementById("tabUpgrades"),
      tabShop: document.getElementById("tabShop"),
      tabKeys: document.getElementById("tabKeys"),
      tabHideout: document.getElementById("tabHideout"),
      tabShed: document.getElementById("tabShed"),
      upgradeGrid: document.getElementById("upgradeGrid"),
      shopSection: document.getElementById("shopSection"),
      keysSection: document.getElementById("keysSection"),
      heistSetupKeysPanel: document.getElementById("heistSetupKeysPanel"),
      shopBeltPanel: document.getElementById("shopBeltPanel"),
      shopGrid: document.getElementById("shopGrid"),
      hideoutShopSection: document.getElementById("hideoutShopSection"),
      hideoutPropertyGrid: document.getElementById("hideoutPropertyGrid"),
      hideoutShopGrid: document.getElementById("hideoutShopGrid"),
      shedSection: document.getElementById("shedSection"),
      shedStatusSub: document.getElementById("shedStatusSub"),
      shedUpgradeGrid: document.getElementById("shedUpgradeGrid"),
      btnRepositionShedFromTab: document.getElementById("btnRepositionShedFromTab"),
      heistSetupOverlay: document.getElementById("heistSetupOverlay"),
      departSeedInput: document.getElementById("departSeedInput"),
      departCitySizeSelect: document.getElementById("departCitySizeSelect"),
      departCityShapeSelect: document.getElementById("departCityShapeSelect"),
      departTimeOfDaySelect: document.getElementById("departTimeOfDaySelect"),
      departWeatherSelect: document.getElementById("departWeatherSelect"),

      safeOverlay: document.getElementById("safeOverlay"),
      safeCapacityBadge: document.getElementById("safeCapacityBadge"),
      safeGridLabel: document.getElementById("safeGridLabel"),
      safeGrid: document.getElementById("safeGrid"),
      safeToolBeltGrid: document.getElementById("safeToolBeltGrid"),
      safeBagLabel: document.getElementById("safeBagLabel"),
      safeBagGrid: document.getElementById("safeBagGrid"),
      safeTransferHint: document.getElementById("safeTransferHint"),
      btnMoveToSafe: document.getElementById("btnMoveToSafe"),
      btnMoveToBelt: document.getElementById("btnMoveToBelt"),
      btnMoveToBag: document.getElementById("btnMoveToBag"),

      closetOverlay: document.getElementById("closetOverlay"),
      closetControls: document.getElementById("closetControls"),
      closetPreviewHead: document.getElementById("closetPreviewHead"),
      closetPreviewBody: document.getElementById("closetPreviewBody"),
      closetPreviewShoeL: document.getElementById("closetPreviewShoeL"),
      closetPreviewShoeR: document.getElementById("closetPreviewShoeR"),
      closetPreviewBag: document.getElementById("closetPreviewBag"),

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

    const getSelectedCityOpts = () => {
      const cfg = window.TF.config;
      const rawSize = els.citySizeSelect ? els.citySizeSelect.value : "medium";
      const rawShape = els.cityShapeSelect ? els.cityShapeSelect.value : "grid";
      const rawTod = els.timeOfDaySelect ? els.timeOfDaySelect.value : "random";
      const rawWeather = els.weatherSelect ? els.weatherSelect.value : "random";
      return {
        size: cfg.sanitizeCitySize(rawSize),
        shape: cfg.sanitizeCityShape(rawShape),
        tod: cfg.sanitizeTimeOfDayChoice ? cfg.sanitizeTimeOfDayChoice(rawTod) : "random",
        weather: cfg.sanitizeWeatherChoice ? cfg.sanitizeWeatherChoice(rawWeather) : "random"
      };
    };

    const getDepartCityOpts = () => {
      const cfg = window.TF.config;
      const rawSize = els.departCitySizeSelect ? els.departCitySizeSelect.value : "medium";
      const rawShape = els.departCityShapeSelect ? els.departCityShapeSelect.value : "grid";
      const rawTod = els.departTimeOfDaySelect ? els.departTimeOfDaySelect.value : "random";
      const rawWeather = els.departWeatherSelect ? els.departWeatherSelect.value : "random";
      return {
        size: cfg.sanitizeCitySize(rawSize),
        shape: cfg.sanitizeCityShape(rawShape),
        tod: cfg.sanitizeTimeOfDayChoice ? cfg.sanitizeTimeOfDayChoice(rawTod) : "random",
        weather: cfg.sanitizeWeatherChoice ? cfg.sanitizeWeatherChoice(rawWeather) : "random"
      };
    };

    const syncCityOptionSelects = (size, shape, tod, weather) => {
      const cfg = window.TF.config;
      const cleanSize = cfg.sanitizeCitySize(size);
      const cleanShape = cfg.sanitizeCityShape(shape);
      const cleanTod = cfg.sanitizeTimeOfDayChoice ? cfg.sanitizeTimeOfDayChoice(tod) : "random";
      const cleanWeather = cfg.sanitizeWeatherChoice ? cfg.sanitizeWeatherChoice(weather) : "random";
      if (els.citySizeSelect) els.citySizeSelect.value = cleanSize;
      if (els.departCitySizeSelect) els.departCitySizeSelect.value = cleanSize;
      if (els.cityShapeSelect) els.cityShapeSelect.value = cleanShape;
      if (els.departCityShapeSelect) els.departCityShapeSelect.value = cleanShape;
      if (els.timeOfDaySelect) els.timeOfDaySelect.value = cleanTod;
      if (els.departTimeOfDaySelect) els.departTimeOfDaySelect.value = cleanTod;
      if (els.weatherSelect) els.weatherSelect.value = cleanWeather;
      if (els.departWeatherSelect) els.departWeatherSelect.value = cleanWeather;
      return { size: cleanSize, shape: cleanShape, tod: cleanTod, weather: cleanWeather };
    };

    // Wire buttons
    document.getElementById("btnRerollTitle").addEventListener("click", () => {
      const s = window.TF.rng.randomSeedString();
      els.seedInput.value = s;
      if (els.departSeedInput) els.departSeedInput.value = s;
      callbacks.onPreviewSeed(s, getSelectedCityOpts());
    });
    const btnRerollDepart = document.getElementById("btnRerollDepart");
    if (btnRerollDepart) {
      btnRerollDepart.addEventListener("click", () => {
        const s = window.TF.rng.randomSeedString();
        els.seedInput.value = s;
        if (els.departSeedInput) els.departSeedInput.value = s;
        if (callbacks.onSelectSeed) callbacks.onSelectSeed(s, getDepartCityOpts());
      });
    }
    if (els.departSeedInput) {
      els.departSeedInput.addEventListener("input", () => {
        const s = els.departSeedInput.value.trim();
        els.seedInput.value = s;
        if (callbacks.onSelectSeed && s) callbacks.onSelectSeed(s, getDepartCityOpts());
      });
    }
    const onTitleOptionChange = () => {
      const opts = syncCityOptionSelects(
        els.citySizeSelect ? els.citySizeSelect.value : "medium",
        els.cityShapeSelect ? els.cityShapeSelect.value : "grid",
        els.timeOfDaySelect ? els.timeOfDaySelect.value : "random",
        els.weatherSelect ? els.weatherSelect.value : "random"
      );
      const s = els.seedInput.value.trim() || "48219";
      callbacks.onPreviewSeed(s, opts);
    };
    const onDepartOptionChange = () => {
      const opts = syncCityOptionSelects(
        els.departCitySizeSelect ? els.departCitySizeSelect.value : "medium",
        els.departCityShapeSelect ? els.departCityShapeSelect.value : "grid",
        els.departTimeOfDaySelect ? els.departTimeOfDaySelect.value : "random",
        els.departWeatherSelect ? els.departWeatherSelect.value : "random"
      );
      const s = (els.departSeedInput ? els.departSeedInput.value.trim() : "") || els.seedInput.value.trim() || "48219";
      if (callbacks.onSelectSeed) callbacks.onSelectSeed(s, opts);
    };
    if (els.citySizeSelect) els.citySizeSelect.addEventListener("change", onTitleOptionChange);
    if (els.cityShapeSelect) els.cityShapeSelect.addEventListener("change", onTitleOptionChange);
    if (els.timeOfDaySelect) els.timeOfDaySelect.addEventListener("change", onTitleOptionChange);
    if (els.weatherSelect) els.weatherSelect.addEventListener("change", onTitleOptionChange);
    if (els.departCitySizeSelect) els.departCitySizeSelect.addEventListener("change", onDepartOptionChange);
    if (els.departCityShapeSelect) els.departCityShapeSelect.addEventListener("change", onDepartOptionChange);
    if (els.departTimeOfDaySelect) els.departTimeOfDaySelect.addEventListener("change", onDepartOptionChange);
    if (els.departWeatherSelect) els.departWeatherSelect.addEventListener("change", onDepartOptionChange);

    const btnLaunchHeistFromHideout = document.getElementById("btnLaunchHeistFromHideout");
    if (btnLaunchHeistFromHideout) {
      btnLaunchHeistFromHideout.addEventListener("click", () => {
        const s = (els.departSeedInput ? els.departSeedInput.value.trim() : "") || window.TF.rng.randomSeedString();
        if (callbacks.onLaunchFromHideout) callbacks.onLaunchFromHideout(s, getDepartCityOpts());
      });
    }
    const btnCancelHeistSetup = document.getElementById("btnCancelHeistSetup");
    if (btnCancelHeistSetup) {
      btnCancelHeistSetup.addEventListener("click", () => {
        if (callbacks.onCancelHeistSetup) callbacks.onCancelHeistSetup();
      });
    }

    document.getElementById("btnStartRun").addEventListener("click", () => {
      callbacks.onStartRun(els.seedInput.value.trim() || window.TF.rng.randomSeedString(), getSelectedCityOpts());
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
    document.getElementById("btnCloseSafe").addEventListener("click", () => {
      if (callbacks.onCloseSafe) callbacks.onCloseSafe();
    });
    document.getElementById("btnCloseCloset").addEventListener("click", () => {
      if (callbacks.onCloseCloset) callbacks.onCloseCloset();
    });
    document.getElementById("btnResetAppearance").addEventListener("click", () => {
      if (callbacks.onResetAppearance) callbacks.onResetAppearance();
    });
    let selectedStorage = null; // { zone: "safe"|"toolbelt"|"bag", index: number } | null
    let dragSourceStorage = null;
    els.btnMoveToSafe.addEventListener("click", () => {
      if (selectedStorage && callbacks.onTransferStorage) {
        const from = selectedStorage;
        selectedStorage = null;
        callbacks.onTransferStorage(from, { zone: "safe" });
      }
    });
    els.btnMoveToBelt.addEventListener("click", () => {
      if (selectedStorage && callbacks.onTransferStorage) {
        const from = selectedStorage;
        selectedStorage = null;
        callbacks.onTransferStorage(from, { zone: "toolbelt" });
      }
    });
    els.btnMoveToBag.addEventListener("click", () => {
      if (selectedStorage && callbacks.onTransferStorage) {
        const from = selectedStorage;
        selectedStorage = null;
        callbacks.onTransferStorage(from, { zone: "bag" });
      }
    });
    let activeTerminalTab = "upgrades";
    function setTerminalTab(tab) {
      activeTerminalTab =
        tab === "shop"
          ? "shop"
          : tab === "keys"
          ? "keys"
          : tab === "hideout"
          ? "hideout"
          : tab === "shed"
          ? "shed"
          : "upgrades";
      els.tabUpgrades.classList.toggle("active", activeTerminalTab === "upgrades");
      els.tabShop.classList.toggle("active", activeTerminalTab === "shop");
      if (els.tabKeys) els.tabKeys.classList.toggle("active", activeTerminalTab === "keys");
      els.tabHideout.classList.toggle("active", activeTerminalTab === "hideout");
      if (els.tabShed) els.tabShed.classList.toggle("active", activeTerminalTab === "shed");
      els.upgradeGrid.classList.toggle("hidden", activeTerminalTab !== "upgrades");
      els.shopSection.classList.toggle("hidden", activeTerminalTab !== "shop");
      if (els.keysSection) els.keysSection.classList.toggle("hidden", activeTerminalTab !== "keys");
      els.hideoutShopSection.classList.toggle("hidden", activeTerminalTab !== "hideout");
      if (els.shedSection) els.shedSection.classList.toggle("hidden", activeTerminalTab !== "shed");
    }
    els.tabUpgrades.addEventListener("click", () => setTerminalTab("upgrades"));
    els.tabShop.addEventListener("click", () => setTerminalTab("shop"));
    if (els.tabKeys) els.tabKeys.addEventListener("click", () => setTerminalTab("keys"));
    els.tabHideout.addEventListener("click", () => setTerminalTab("hideout"));
    if (els.tabShed) els.tabShed.addEventListener("click", () => setTerminalTab("shed"));
    if (els.btnRepositionShedFromTab) {
      els.btnRepositionShedFromTab.addEventListener("click", () => {
        if (callbacks.onRepositionShed) callbacks.onRepositionShed();
      });
    }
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
    let lastGearBeltSig = "";
    const GEAR_SVGS = {
      waist_pouch: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10h18l-1.5 7.5a2 2 0 0 1-2 1.5h-11a2 2 0 0 1-2-1.5L3 10Z" fill="#0ea5e9" fill-opacity="0.35" stroke="#38bdf8" stroke-width="1.6" stroke-linejoin="round"/><path d="M5 10V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v2" fill="none" stroke="#bae6fd" stroke-width="1.5"/><rect x="10" y="11" width="4" height="3" rx="0.8" fill="#e0f2fe"/></svg>`,
      false_bottom_satchel: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" fill="#7c3aed" fill-opacity="0.35" stroke="#a78bfa" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 8V6a4 4 0 0 1 8 0v2" fill="none" stroke="#ddd6fe" stroke-width="1.5"/><line x1="4" y1="15" x2="20" y2="15" stroke="#f5b942" stroke-width="1.5" stroke-dasharray="2.5 1.8"/></svg>`
    };

    function showScreen(screen) {
      const inWorld = screen === "playing" || screen === "hideout";
      els.hud.classList.toggle("hidden", !inWorld);
      els.hud.classList.toggle("hud-hideout", screen === "hideout");
      els.titleOverlay.classList.toggle("hidden", screen !== "title");
      els.hideoutOverlay.classList.add("hidden");
      if (els.heistSetupOverlay) els.heistSetupOverlay.classList.add("hidden");
      els.safeOverlay.classList.add("hidden");
      if (els.closetOverlay) els.closetOverlay.classList.add("hidden");
      els.resultOverlay.classList.toggle("hidden", screen !== "result");
      if (els.btnAbort) {
        els.btnAbort.title =
          screen === "hideout"
            ? "Return to Title Screen"
            : "Return to Hideout (forfeit run loot)";
      }
      if (inWorld) {
        lastBagSig = "";
        lastToolBeltSig = "";
      }
    }

    function setComputerModal(visible, save) {
      els.hideoutOverlay.classList.toggle("hidden", !visible);
      if (visible && save) {
        setTerminalTab(activeTerminalTab);
        refreshHideout(save);
      }
    }

    function renderKeysPanel(container, save) {
      if (!container) return;
      const cfg = window.TF.config;
      const maxSlots = cfg.MAX_KEY_LOADOUT || 3;
      const stash = cfg.sanitizeKeyStash(save && save.keyStash);
      const loadout = cfg.sanitizeKeyLoadout(save && save.keyLoadout, stash);
      const tracked = cfg.sanitizeTrackedTarget(save && save.trackedTarget, stash);
      const entries = Object.entries(stash).sort((a, b) => a[0].localeCompare(b[0]));

      const equippedCounts = {};
      for (const k of loadout) equippedCounts[k] = (equippedCounts[k] || 0) + 1;

      const wrap = document.createElement("div");
      wrap.className = "keys-panel";

      const head = document.createElement("div");
      head.className = "keys-header";
      const targetText = tracked ? `Target: ${cfg.formatKeyName(tracked).replace(/ Key$/, "")}` : "Target: None";
      const curSizeEl = els.departCitySizeSelect || els.citySizeSelect;
      const curSizeVal = curSizeEl ? curSizeEl.value : "medium";
      const t4Warn = tracked && /:t4$/.test(tracked) && (curSizeVal === "small" || curSizeVal === "medium");
      head.innerHTML = `
        <div class="keys-title">KEYS &amp; TARGET · ${loadout.length} / ${maxSlots} Equipped</div>
        <div class="keys-target-badge${tracked ? " active" : ""}">${targetText}</div>
      `;
      wrap.appendChild(head);
      if (t4Warn) {
        const hint = document.createElement("div");
        hint.className = "keys-empty";
        hint.style.color = "#f5b942";
        hint.style.padding = "6px 8px";
        hint.textContent = "Hero Towers spawn on Large & XL cities";
        wrap.appendChild(hint);
      }

      const list = document.createElement("div");
      list.className = "keys-list";
      if (!entries.length) {
        const empty = document.createElement("div");
        empty.className = "keys-empty";
        empty.textContent = "No keys stashed yet. Search cabinets, desks, and dressers during heists.";
        list.appendChild(empty);
      } else {
        for (const [k, count] of entries) {
          const isEquipped = (equippedCounts[k] || 0) > 0;
          const isTracked = tracked === k;
          const row = document.createElement("div");
          row.className = `key-row${isTracked ? " tracked" : ""}`;

          const info = document.createElement("div");
          info.className = "key-row-info";
          info.innerHTML = `
            <span class="key-row-name">🔑 ${cfg.formatKeyName(k)}</span>
            <span class="key-count-badge">×${count}</span>
          `;
          row.appendChild(info);

          const actions = document.createElement("div");
          actions.className = "key-row-actions";

          const eqBtn = document.createElement("button");
          eqBtn.type = "button";
          eqBtn.className = `key-action-btn${isEquipped ? " equipped" : ""}`;
          eqBtn.textContent = isEquipped ? `Equipped (${equippedCounts[k]})` : "Equip";
          eqBtn.addEventListener("click", () => {
            if (callbacks.onToggleKeyLoadout) callbacks.onToggleKeyLoadout(k);
          });
          actions.appendChild(eqBtn);

          const trBtn = document.createElement("button");
          trBtn.type = "button";
          trBtn.className = `key-action-btn${isTracked ? " tracking" : ""}`;
          trBtn.textContent = isTracked ? "★ Tracking" : "Track Target";
          trBtn.addEventListener("click", () => {
            if (callbacks.onToggleTrackedTarget) callbacks.onToggleTrackedTarget(k);
          });
          actions.appendChild(trBtn);

          row.appendChild(actions);
          list.appendChild(row);
        }
      }
      wrap.appendChild(list);

      // Unified Gear Belt Prep Section (right alongside the 3-slot key loadout)
      const gearSlots = cfg.maxGearSlots ? cfg.maxGearSlots(save && save.upgrades) : 1;
      const gearLoadout = cfg.sanitizeGearLoadout ? cfg.sanitizeGearLoadout(save && save.gearLoadout, gearSlots) : [];
      const baseConc = cfg.baseConcealLimit ? cfg.baseConcealLimit(save && save.upgrades) : 2;
      const effConc = cfg.getEffectiveConcealLimit ? cfg.getEffectiveConcealLimit(save && save.upgrades, gearLoadout) : baseConc;
      const gearWrap = document.createElement("div");
      gearWrap.className = "gear-prep-section";
      gearWrap.innerHTML = `
        <div class="keys-header gear-prep-header">
          <div class="keys-title">GEAR BELT · ${gearLoadout.length} / ${gearSlots} Slots</div>
          <div class="keys-target-badge${effConc > baseConc ? " active" : ""}">Conceal ${effConc} (${baseConc}+${effConc - baseConc})</div>
        </div>
      `;
      const gSlotsRow = document.createElement("div");
      gSlotsRow.className = "gear-prep-slots";
      for (let i = 0; i < gearSlots; i++) {
        const gId = gearLoadout[i];
        const gDef = gId && cfg.GEAR_ITEMS ? cfg.GEAR_ITEMS[gId] : null;
        const slotEl = document.createElement("div");
        if (gDef) {
          slotEl.className = "gear-prep-slot filled";
          slotEl.title = `${gDef.name} (+${gDef.concealBonus} concealed)`;
          slotEl.innerHTML = `${GEAR_SVGS[gDef.id] || ""}<span class="gear-prep-slot-name">${gDef.shortName}</span><span class="gear-bonus-badge">+${gDef.concealBonus}</span>`;
          const rmBtn = document.createElement("button");
          rmBtn.type = "button";
          rmBtn.className = "shop-belt-clear";
          rmBtn.title = `Unequip / discard ${gDef.name}`;
          rmBtn.textContent = "×";
          rmBtn.addEventListener("click", () => {
            if (callbacks.onDiscardGearSlot) callbacks.onDiscardGearSlot(i);
          });
          slotEl.appendChild(rmBtn);
        } else {
          slotEl.className = "gear-prep-slot";
          slotEl.textContent = "Empty";
        }
        gSlotsRow.appendChild(slotEl);
      }
      gearWrap.appendChild(gSlotsRow);

      const gShopList = document.createElement("div");
      gShopList.className = "gear-prep-list";
      const gOrder = cfg.GEAR_SHOP_ORDER || [];
      for (const itemId of gOrder) {
        const gDef = cfg.GEAR_ITEMS && cfg.GEAR_ITEMS[itemId];
        if (!gDef) continue;
        const equipped = gearLoadout.includes(itemId);
        const canEquip = !equipped && gearLoadout.length < gearSlots;
        const canAfford = canEquip && ((save && save.bank) || 0) >= gDef.cost;
        const row = document.createElement("div");
        row.className = "key-row gear-prep-row";
        row.innerHTML = `
          <div class="key-row-info">
            <span class="gear-inline-icon">${GEAR_SVGS[gDef.id] || ""}</span>
            <div>
              <div class="key-row-name">${gDef.name} <span class="gear-inline-bonus">+${gDef.concealBonus}</span></div>
              <div class="gear-prep-desc">${gDef.desc}</div>
            </div>
          </div>
        `;
        const actions = document.createElement("div");
        actions.className = "key-row-actions";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `key-action-btn${equipped ? " equipped" : canAfford ? " buy-ready" : ""}`;
        btn.disabled = equipped || !canEquip || !canAfford;
        btn.textContent = equipped ? "Equipped" : gearLoadout.length >= gearSlots ? "Belt Full" : `Buy · ${money(gDef.cost)}`;
        btn.addEventListener("click", () => {
          if (callbacks.onBuyEquipGear) callbacks.onBuyEquipGear(itemId);
        });
        actions.appendChild(btn);
        row.appendChild(actions);
        gShopList.appendChild(row);
      }
      gearWrap.appendChild(gShopList);
      wrap.appendChild(gearWrap);

      container.innerHTML = "";
      container.appendChild(wrap);
    }

    function setHeistSetupModal(visible, save) {
      if (!els.heistSetupOverlay) return;
      els.heistSetupOverlay.classList.toggle("hidden", !visible);
      if (visible && save) {
        const s = save.lastSeed || "48219";
        if (els.departSeedInput) els.departSeedInput.value = s;
        syncCityOptionSelects(save.lastCitySize, save.lastCityShape, save.lastTimeOfDay, save.lastWeather);
        renderKeysPanel(els.heistSetupKeysPanel, save);
      }
    }

    function setSafeModal(visible, save) {
      els.safeOverlay.classList.toggle("hidden", !visible);
      if (visible) {
        selectedStorage = null;
        dragSourceStorage = null;
        if (save) refreshSafe(save);
      } else {
        selectedStorage = null;
        dragSourceStorage = null;
      }
    }

    function darkenHex(hex, factor = 0.52) {
      if (typeof hex !== "string" || !/^#[0-9a-fA-F]{6}$/.test(hex)) return "#0f172a";
      const r = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(1, 3), 16) * factor)));
      const g = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(3, 5), 16) * factor)));
      const b = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(5, 7), 16) * factor)));
      return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
    }

    function refreshCloset(save) {
      if (!els.closetControls) return;
      const { PLAYER_COLOR_SWATCHES, sanitizeAppearance } = window.TF.config;
      const app = sanitizeAppearance(save && save.appearance);
      if (els.closetPreviewHead) {
        els.closetPreviewHead.setAttribute("fill", app.head);
        els.closetPreviewHead.setAttribute("stroke", darkenHex(app.head, 0.52));
      }
      if (els.closetPreviewBody) {
        els.closetPreviewBody.setAttribute("fill", app.body);
        els.closetPreviewBody.setAttribute("stroke", darkenHex(app.body, 0.52));
      }
      if (els.closetPreviewShoeL) {
        els.closetPreviewShoeL.setAttribute("fill", app.shoes);
        els.closetPreviewShoeL.setAttribute("stroke", darkenHex(app.shoes, 0.45));
      }
      if (els.closetPreviewShoeR) {
        els.closetPreviewShoeR.setAttribute("fill", app.shoes);
        els.closetPreviewShoeR.setAttribute("stroke", darkenHex(app.shoes, 0.45));
      }
      if (els.closetPreviewBag) {
        els.closetPreviewBag.setAttribute("fill", app.backpack);
        els.closetPreviewBag.setAttribute("stroke", darkenHex(app.backpack, 0.5));
      }

      const parts = [
        { key: "head", label: "Head" },
        { key: "body", label: "Body" },
        { key: "shoes", label: "Shoes" },
        { key: "backpack", label: "Backpack" }
      ];
      els.closetControls.innerHTML = "";
      for (const part of parts) {
        const cur = app[part.key];
        const row = document.createElement("div");
        row.className = "closet-row";
        row.innerHTML = `
          <div class="closet-row-head">
            <span class="closet-row-label">${part.label}</span>
          </div>
        `;
        const swatchesWrap = document.createElement("div");
        swatchesWrap.className = "closet-swatches";
        for (const hex of PLAYER_COLOR_SWATCHES) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `closet-swatch${cur === hex.toLowerCase() ? " active" : ""}`;
          btn.style.background = hex;
          btn.title = hex;
          btn.addEventListener("click", () => {
            if (callbacks.onChangeAppearance) callbacks.onChangeAppearance(part.key, hex);
          });
          swatchesWrap.appendChild(btn);
        }
        const picker = document.createElement("input");
        picker.type = "color";
        picker.className = "closet-color-input";
        picker.value = cur;
        picker.title = `Custom ${part.label} color`;
        picker.addEventListener("input", () => {
          if (callbacks.onChangeAppearance) callbacks.onChangeAppearance(part.key, picker.value);
        });
        swatchesWrap.appendChild(picker);
        row.appendChild(swatchesWrap);
        els.closetControls.appendChild(row);
      }
    }

    function setClosetModal(visible, save) {
      if (!els.closetOverlay) return;
      els.closetOverlay.classList.toggle("hidden", !visible);
      if (visible && save) refreshCloset(save);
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

    function renderGearBeltGrid(p) {
      if (!els.hudGearGrid) return;
      const cfg = window.TF.config;
      const slots = (p.stats && p.stats.gearSlots) || 1;
      const gear = Array.isArray(p.runGear) ? p.runGear : [];
      const sig = `${slots}|${gear.join(",")}`;
      if (sig === lastGearBeltSig) return;
      lastGearBeltSig = sig;
      if (els.hudGearLabel) {
        els.hudGearLabel.textContent = `GEAR ${gear.length}/${slots}`;
      }
      els.hudGearGrid.innerHTML = "";
      for (let i = 0; i < slots; i++) {
        const slot = document.createElement("div");
        const gId = gear[i];
        const def = gId && cfg.GEAR_ITEMS ? cfg.GEAR_ITEMS[gId] : null;
        if (def) {
          slot.className = "gear-slot filled";
          slot.innerHTML = `${GEAR_SVGS[def.id] || ""}<span class="gear-bonus-badge">+${def.concealBonus}</span>
            <div class="bag-tooltip">
              <div class="bag-tooltip-name">${def.name}</div>
              <div class="bag-tooltip-val">+${def.concealBonus} Concealed Item${def.concealBonus === 1 ? "" : "s"}</div>
              <div class="bag-tooltip-sub toolbelt-tooltip-desc">${def.desc}</div>
            </div>`;
        } else {
          slot.className = "gear-slot";
        }
        els.hudGearGrid.appendChild(slot);
      }
    }

    function renderBagGrid(p, bp) {
      const { TUNING, RARITY_INFO, TOOLBELT_ITEMS, getEffectiveConcealLimit } = window.TF.config;
      const slots = p.stats.bagSlots;
      const gearArr = Array.isArray(p.runGear) ? p.runGear : [];
      const concealLimit = getEffectiveConcealLimit
        ? getEffectiveConcealLimit(
            { concealment: Math.max(0, ((p.stats && p.stats.baseConcealLimit) || 2) - 2) },
            gearArr
          )
        : 2;
      let physCount = 0;
      for (let i = 0; i < p.bag.length; i++) {
        const it = p.bag[i];
        if (it && it.kind !== "cash" && it.kind !== "tool") physCount++;
      }
      const isExposed = physCount > concealLimit;
      if (els.hudConcealBadge) {
        els.hudConcealBadge.textContent = isExposed
          ? `EXPOSED ${physCount}/${concealLimit}`
          : `CONCEALED ${physCount}/${concealLimit}`;
        els.hudConcealBadge.classList.toggle("exposed", isExposed);
      }
      const sig = `${slots}|${concealLimit}|${bp.hotCategory}|${p.stats.fenceMult}|${p.bag.map((it) => `${it.id}:${it.count || 1}`).join(",")}`;
      if (sig === lastBagSig) return;
      lastBagSig = sig;

      els.hudBagGrid.innerHTML = "";
      let physSeen = 0;
      for (let i = 0; i < slots; i++) {
        const slot = document.createElement("div");
        const isOverflowSlot = i >= concealLimit;
        if (i < p.bag.length) {
          const item = p.bag[i];
          if (item.kind === "tool") {
            const def = TOOLBELT_ITEMS[item.id] || item;
            const count = item.count || 1;
            slot.className = "bag-slot filled";
            slot.style.borderColor = "rgba(96, 165, 250, 0.55)";
            slot.style.background = "rgba(23, 37, 84, 0.65)";
            slot.innerHTML = `${TOOLBELT_SVGS[item.id] || ""}<span class="toolbelt-count">${count}</span>
              <div class="bag-tooltip">
                <div class="bag-tooltip-name">${def.name}</div>
                <div class="bag-tooltip-val">Stack: ${count}/${def.maxStack || 3}</div>
                <div class="bag-tooltip-sub toolbelt-tooltip-desc">${def.desc || ""}</div>
              </div>`;
          } else {
            const isPhysical = item.kind !== "cash";
            if (isPhysical) physSeen++;
            const itemExposed = isPhysical && physSeen > concealLimit;
            const isHotDemand = item.kind === "hot" && item.category === bp.hotCategory;
            slot.className = `bag-slot filled${isHotDemand ? " hot-demand" : ""}${itemExposed ? " overflow-slot" : isOverflowSlot ? " overflow-slot" : " concealed-slot"}`;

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
              valLine = `Fence: ${money(fenceVal)}`;
              subLine = "Kept on Extract · Store in Safe or Fence";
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
          }
        } else {
          slot.className = `bag-slot${isOverflowSlot ? " overflow-slot" : " concealed-slot"}`;
        }
        els.hudBagGrid.appendChild(slot);
      }
    }

    function refreshSafe(save) {
      const {
        TOOLBELT_ITEMS,
        RARITY_INFO,
        safeGridSize,
        maxSafeSlots,
        maxToolBeltSlots,
        maxBagSlots
      } = window.TF.config;

      const gridN = safeGridSize(save.upgrades);
      const safeMax = maxSafeSlots(save.upgrades);
      const tbMax = maxToolBeltSlots(save.upgrades);
      const bagMax = maxBagSlots(save.upgrades);
      const safeArr = Array.isArray(save.safe) ? save.safe : [];
      const tbArr = Array.isArray(save.toolBelt) ? save.toolBelt : [];
      const bagArr = Array.isArray(save.bag) ? save.bag : [];

      const safeUsed = safeArr.slice(0, safeMax).filter(Boolean).length;
      els.safeCapacityBadge.textContent = `${gridN}×${gridN} · ${safeUsed}/${safeMax}`;
      els.safeGridLabel.textContent = `${gridN}×${gridN} Grid`;
      els.safeBagLabel.textContent = `${bagArr.length}/${bagMax} Slots`;
      els.safeGrid.style.setProperty("--safe-cols", String(gridN));

      // Normalize selectedStorage if slot no longer holds an item
      const readNormalized = (zone, index) => {
        if (zone === "safe") return safeArr[index] || null;
        if (zone === "toolbelt") {
          const s = tbArr[index];
          return s ? { kind: "tool", id: s.id, count: s.count } : null;
        }
        return bagArr[index] || null;
      };
      if (selectedStorage && !readNormalized(selectedStorage.zone, selectedStorage.index)) {
        selectedStorage = null;
      }

      const buildSlotEl = (zone, index, entry) => {
        const el = document.createElement("div");
        const isSelected = selectedStorage && selectedStorage.zone === zone && selectedStorage.index === index;
        const classes = ["storage-slot"];
        if (zone === "toolbelt") classes.push("toolbelt-zone");
        if (entry) classes.push("filled");
        if (entry && entry.kind === "tool") classes.push("is-tool");
        if (isSelected) classes.push("selected");
        el.className = classes.join(" ");

        if (entry) {
          el.draggable = true;
          if (entry.kind === "tool") {
            const def = TOOLBELT_ITEMS[entry.id] || entry;
            const count = entry.count || 1;
            el.innerHTML = `${TOOLBELT_SVGS[entry.id] || ""}<span class="toolbelt-count">${count}</span>
              <div class="bag-tooltip">
                <div class="bag-tooltip-name">${def.name}</div>
                <div class="bag-tooltip-val">Stack: ${count}/${def.maxStack || 3}</div>
                <div class="bag-tooltip-sub toolbelt-tooltip-desc">${def.desc || ""}</div>
              </div>`;
          } else {
            const rarityLvl = entry.rarity || 1;
            const rarityInfo = (RARITY_INFO && RARITY_INFO[rarityLvl]) || { name: "Common" };
            el.innerHTML = `${ITEM_SVGS[entry.id] || ""}
              <div class="bag-tooltip">
                <div class="bag-tooltip-name">${entry.name}</div>
                <div class="bag-tooltip-rarity rarity-${rarityLvl}">Rarity ${rarityLvl} · ${rarityInfo.name}</div>
                <div class="bag-tooltip-val">Value: ${money(entry.value)}</div>
                <div class="bag-tooltip-sub">${entry.kind === "cash" ? "Clean Cash" : "Hot Loot"}</div>
              </div>`;
          }

          el.addEventListener("dragstart", (e) => {
            dragSourceStorage = { zone, index };
            selectedStorage = { zone, index };
            if (e.dataTransfer) {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", `${zone}:${index}`);
            }
          });
          el.addEventListener("dragend", () => {
            dragSourceStorage = null;
            el.classList.remove("drag-over");
          });
        }

        el.addEventListener("dragover", (e) => {
          if (!dragSourceStorage) return;
          e.preventDefault();
          el.classList.add("drag-over");
        });
        el.addEventListener("dragleave", () => {
          el.classList.remove("drag-over");
        });
        el.addEventListener("drop", (e) => {
          e.preventDefault();
          el.classList.remove("drag-over");
          if (!dragSourceStorage) return;
          const from = dragSourceStorage;
          dragSourceStorage = null;
          selectedStorage = null;
          if (callbacks.onTransferStorage) {
            callbacks.onTransferStorage(from, { zone, index });
          }
        });

        el.addEventListener("click", () => {
          if (!selectedStorage) {
            if (entry) {
              selectedStorage = { zone, index };
              refreshSafe(save);
            }
            return;
          }
          if (selectedStorage.zone === zone && selectedStorage.index === index) {
            selectedStorage = null;
            refreshSafe(save);
            return;
          }
          const from = selectedStorage;
          selectedStorage = null;
          if (callbacks.onTransferStorage) {
            callbacks.onTransferStorage(from, { zone, index });
          }
        });

        el.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          if (!entry || !callbacks.onTransferStorage) return;
          selectedStorage = null;
          if (zone === "safe") {
            if (entry.kind === "tool") {
              const targetZone = window.TF.config.canAddToolBeltItem(tbArr, tbMax, entry.id) ? "toolbelt" : "bag";
              callbacks.onTransferStorage({ zone, index }, { zone: targetZone });
            } else {
              callbacks.onTransferStorage({ zone, index }, { zone: "bag" });
            }
          } else {
            callbacks.onTransferStorage({ zone, index }, { zone: "safe" });
          }
        });

        return el;
      };

      els.safeGrid.innerHTML = "";
      for (let i = 0; i < safeMax; i++) {
        els.safeGrid.appendChild(buildSlotEl("safe", i, safeArr[i] || null));
      }

      els.safeToolBeltGrid.innerHTML = "";
      for (let i = 0; i < tbMax; i++) {
        const s = tbArr[i];
        const entry = s ? { kind: "tool", id: s.id, count: s.count } : null;
        els.safeToolBeltGrid.appendChild(buildSlotEl("toolbelt", i, entry));
      }

      els.safeBagGrid.innerHTML = "";
      for (let i = 0; i < bagMax; i++) {
        els.safeBagGrid.appendChild(buildSlotEl("bag", i, bagArr[i] || null));
      }

      // Update quick-transfer bar
      if (selectedStorage) {
        const sel = readNormalized(selectedStorage.zone, selectedStorage.index);
        const selDef = sel && sel.kind === "tool" ? TOOLBELT_ITEMS[sel.id] : sel;
        const label = selDef ? selDef.name : "Item";
        const countTag = sel && sel.kind === "tool" ? ` (×${sel.count})` : "";
        els.safeTransferHint.textContent = `Selected: ${label}${countTag} — pick a destination slot or click below.`;
        els.btnMoveToSafe.disabled = selectedStorage.zone === "safe";
        els.btnMoveToBelt.disabled = selectedStorage.zone === "toolbelt" || !sel || sel.kind !== "tool";
        els.btnMoveToBag.disabled = selectedStorage.zone === "bag";
      } else {
        els.safeTransferHint.textContent = "Drag & drop, click to select, or right-click to quick-move.";
        els.btnMoveToSafe.disabled = true;
        els.btnMoveToBelt.disabled = true;
        els.btnMoveToBag.disabled = true;
      }
    }

    function refreshTitle(save) {
      els.seedInput.value = save.lastSeed || "48219";
      if (els.departSeedInput) els.departSeedInput.value = save.lastSeed || "48219";
      syncCityOptionSelects(save.lastCitySize, save.lastCityShape, save.lastTimeOfDay, save.lastWeather);
      els.titleBank.textContent = money(save.bank);
      els.titleRuns.textContent = String(save.runs);
      els.titleBest.textContent = money(save.bestRun);
    }

    function refreshHideout(save) {
      const {
        UPGRADES,
        TOOLBELT_ITEMS,
        TOOLBELT_SHOP_ORDER,
        HIDEOUT_ITEMS,
        HIDEOUT_SHOP_ORDER,
        HIDEOUT_SHELTER_LEVELS,
        HIDEOUT_PATH_STYLES,
        HIDEOUT_PATH_ORDER,
        HIDEOUT_PATH_LIGHTS_DEF,
        HIDEOUT_GRASS_LEVELS,
        HIDEOUT_SHED_DEF,
        SHED_UPGRADES,
        sanitizeHideoutUpgrades,
        upgradeCost,
        maxToolBeltSlots,
        canAddToolBeltItem
      } = window.TF.config;
      const hu = sanitizeHideoutUpgrades(save.hideoutUpgrades);
      const hasRv = hu.shelterLevel >= 1;
      if (els.hideoutTerminalEyebrow) {
        els.hideoutTerminalEyebrow.textContent =
          hu.shelterLevel >= 2
            ? "COACH COMMAND TERMINAL · SAFEHOUSE"
            : hasRv
            ? "RV COMPUTER · SAFEHOUSE"
            : "CAMP LAPTOP · SAFEHOUSE";
      }
      els.hideoutBank.textContent = money(save.bank);
      els.upgradeGrid.innerHTML = "";

      for (const def of UPGRADES) {
        const lvl = save.upgrades[def.id] || 0;
        const maxed = lvl >= def.maxLevel;
        const lockedByTent = def.id === "safe" && !hasRv;
        const cost = maxed ? 0 : upgradeCost(def, lvl);
        const canAfford = !maxed && !lockedByTent && save.bank >= cost;

        const card = document.createElement("div");
        card.className = "upgrade-card";

        let pipsHtml = "";
        for (let i = 0; i < def.maxLevel; i++) {
          pipsHtml += `<span class="pip${i < lvl ? " filled" : ""}"></span>`;
        }

        const descText = lockedByTent
          ? `${def.desc} (Unlock Hideout RV in the Hideout tab first.)`
          : def.desc;

        card.innerHTML = `
          <div class="upgrade-top">
            <span class="upgrade-name">${def.name}</span>
            <span class="upgrade-lvl">LV ${lvl}/${def.maxLevel}</span>
          </div>
          <div class="upgrade-pips">${pipsHtml}</div>
          <div class="upgrade-desc">${descText}</div>
        `;

        const btn = document.createElement("button");
        btn.className = `btn ${maxed || lockedByTent ? "secondary" : canAfford ? "primary" : "secondary"} small`;
        btn.disabled = maxed || lockedByTent || !canAfford;
        btn.textContent = maxed ? "MAXED" : lockedByTent ? "Requires RV" : `Buy · ${money(cost)}`;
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

      // Render Hideout tab: property upgrades (shelter, grass, pathway) + placeable yard items
      if (els.hideoutPropertyGrid) {
        els.hideoutPropertyGrid.innerHTML = "";

        // 1. Shelter upgrade card (Camp Tent -> Hideout RV)
        const shelterMax = HIDEOUT_SHELTER_LEVELS.length - 1;
        const shelterCur = HIDEOUT_SHELTER_LEVELS[hu.shelterLevel] || HIDEOUT_SHELTER_LEVELS[0];
        const shelterNext = hu.shelterLevel < shelterMax ? HIDEOUT_SHELTER_LEVELS[hu.shelterLevel + 1] : null;
        const shelterCanAfford = shelterNext ? save.bank >= shelterNext.cost : false;
        const shelterCard = document.createElement("div");
        shelterCard.className = "shop-card";
        let shelterPips = "";
        for (let i = 0; i < shelterMax; i++) {
          shelterPips += `<span class="pip${i < hu.shelterLevel ? " filled" : ""}"></span>`;
        }
        shelterCard.innerHTML = `
          <div class="shop-card-top">
            <div class="shop-card-icon">${hu.shelterLevel >= 2 ? HIDEOUT_ITEM_SVGS.shelter_luxury_rv : hasRv ? HIDEOUT_ITEM_SVGS.shelter_rv : HIDEOUT_ITEM_SVGS.shelter_tent}</div>
            <div class="shop-card-meta">
              <div class="upgrade-name">Shelter · ${shelterCur.name}</div>
            </div>
            <span class="upgrade-lvl">LV ${hu.shelterLevel}/${shelterMax}</span>
          </div>
          <div class="upgrade-pips">${shelterPips}</div>
          <div class="upgrade-desc">${shelterNext ? `Next: ${shelterNext.name} — ${shelterNext.desc}` : shelterCur.desc}</div>
        `;
        const shelterBtn = document.createElement("button");
        shelterBtn.className = `btn ${shelterNext && shelterCanAfford ? "primary" : "secondary"} small`;
        shelterBtn.disabled = !shelterNext || !shelterCanAfford;
        shelterBtn.textContent = shelterNext ? `Upgrade · ${money(shelterNext.cost)}` : "MAXED";
        shelterBtn.addEventListener("click", () => {
          if (callbacks.onUpgradeShelter) callbacks.onUpgradeShelter();
        });
        shelterCard.appendChild(shelterBtn);
        els.hideoutPropertyGrid.appendChild(shelterCard);

        // 2. Yard grass upgrade card (Patchy -> Filled-In -> Lush)
        const grassMax = HIDEOUT_GRASS_LEVELS.length - 1;
        const grassCur = HIDEOUT_GRASS_LEVELS[hu.grassLevel] || HIDEOUT_GRASS_LEVELS[0];
        const grassNext = hu.grassLevel < grassMax ? HIDEOUT_GRASS_LEVELS[hu.grassLevel + 1] : null;
        const grassCanAfford = grassNext ? save.bank >= grassNext.cost : false;
        const grassCard = document.createElement("div");
        grassCard.className = "shop-card";
        let grassPips = "";
        for (let i = 0; i < grassMax; i++) {
          grassPips += `<span class="pip${i < hu.grassLevel ? " filled" : ""}"></span>`;
        }
        grassCard.innerHTML = `
          <div class="shop-card-top">
            <div class="shop-card-icon">${HIDEOUT_ITEM_SVGS.grass}</div>
            <div class="shop-card-meta">
              <div class="upgrade-name">Lawn · ${grassCur.name}</div>
            </div>
            <span class="upgrade-lvl">LV ${hu.grassLevel}/${grassMax}</span>
          </div>
          <div class="upgrade-pips">${grassPips}</div>
          <div class="upgrade-desc">${grassNext ? `Next: ${grassNext.name} — ${grassNext.desc}` : grassCur.desc}</div>
        `;
        const grassBtn = document.createElement("button");
        grassBtn.className = `btn ${grassNext && grassCanAfford ? "primary" : "secondary"} small`;
        grassBtn.disabled = !grassNext || !grassCanAfford;
        grassBtn.textContent = grassNext ? `Upgrade · ${money(grassNext.cost)}` : "MAXED";
        grassBtn.addEventListener("click", () => {
          if (callbacks.onUpgradeGrass) callbacks.onUpgradeGrass();
        });
        grassCard.appendChild(grassBtn);
        els.hideoutPropertyGrid.appendChild(grassCard);

        // 3. Pathway style card (full width with Dirt / Stone / Paved options)
        const activePathDef = HIDEOUT_PATH_STYLES[hu.pathStyle] || HIDEOUT_PATH_STYLES.dirt;
        const pathCard = document.createElement("div");
        pathCard.className = "shop-card wide";
        pathCard.innerHTML = `
          <div class="shop-card-top">
            <div class="shop-card-icon">${HIDEOUT_ITEM_SVGS.path}</div>
            <div class="shop-card-meta">
              <div class="upgrade-name">Pathway Style</div>
            </div>
            <span class="shop-card-stack placed">Active: ${activePathDef.name}</span>
          </div>
          <div class="upgrade-desc">Unlock Stone or Paved walkways, then switch between any unlocked style anytime for free.</div>
        `;
        const pathRow = document.createElement("div");
        pathRow.className = "path-style-row";
        for (const styleId of HIDEOUT_PATH_ORDER) {
          const sDef = HIDEOUT_PATH_STYLES[styleId];
          if (!sDef) continue;
          const unlocked = hu.pathUnlocked.includes(styleId);
          const isActive = hu.pathStyle === styleId;
          const canAfford = save.bank >= sDef.cost;

          const opt = document.createElement("div");
          opt.className = `path-style-option${isActive ? " active" : ""}`;
          opt.innerHTML = `
            <div>
              <div class="path-style-head">
                <span class="path-style-name">${sDef.name}</span>
                <span class="path-style-swatch ${styleId}"></span>
              </div>
              <div class="path-style-desc">${sDef.desc}</div>
            </div>
          `;
          const pBtn = document.createElement("button");
          pBtn.type = "button";
          if (isActive) {
            pBtn.className = "btn secondary small path-style-btn active";
            pBtn.disabled = true;
            pBtn.textContent = "Active";
          } else if (unlocked) {
            pBtn.className = "btn secondary small path-style-btn";
            pBtn.textContent = "Use";
            pBtn.addEventListener("click", () => {
              if (callbacks.onSelectPathStyle) callbacks.onSelectPathStyle(styleId);
            });
          } else {
            pBtn.className = `btn ${canAfford ? "primary" : "secondary"} small path-style-btn`;
            pBtn.disabled = !canAfford;
            pBtn.textContent = `Buy · ${money(sDef.cost)}`;
            pBtn.addEventListener("click", () => {
              if (callbacks.onBuyPathStyle) callbacks.onBuyPathStyle(styleId);
            });
          }
          opt.appendChild(pBtn);
          pathRow.appendChild(opt);
        }
        pathCard.appendChild(pathRow);
        els.hideoutPropertyGrid.appendChild(pathCard);

        // 3b. Pathway Lights card (1-col, pairs with Hideout Shed)
        const hasPathLights = Boolean(hu.pathLights);
        const lightsCanAfford = !hasPathLights && save.bank >= HIDEOUT_PATH_LIGHTS_DEF.cost;
        const lightsCard = document.createElement("div");
        lightsCard.className = "shop-card";
        lightsCard.innerHTML = `
          <div class="shop-card-top">
            <div class="shop-card-icon">${HIDEOUT_ITEM_SVGS.path_lights}</div>
            <div class="shop-card-meta">
              <div class="upgrade-name">${HIDEOUT_PATH_LIGHTS_DEF.name}</div>
            </div>
            <span class="${hasPathLights ? "shop-card-stack placed" : "shop-card-stack"}">${hasPathLights ? "Installed" : "Not Owned"}</span>
          </div>
          <div class="upgrade-desc">${HIDEOUT_PATH_LIGHTS_DEF.desc}</div>
        `;
        const lightsBtn = document.createElement("button");
        lightsBtn.className = `btn ${hasPathLights ? "secondary" : lightsCanAfford ? "primary" : "secondary"} small`;
        lightsBtn.disabled = hasPathLights || !lightsCanAfford;
        lightsBtn.textContent = hasPathLights ? "INSTALLED" : `Buy · ${money(HIDEOUT_PATH_LIGHTS_DEF.cost)}`;
        lightsBtn.addEventListener("click", () => {
          if (callbacks.onBuyPathLights) callbacks.onBuyPathLights();
        });
        lightsCard.appendChild(lightsBtn);
        els.hideoutPropertyGrid.appendChild(lightsCard);

        // 4. Hideout Shed card (1-col next to Pathway Lights; unlocks Shed tab, metal upgrade & repositioning)
        const shed = hu.shed || { owned: false, placed: false, x: 0, y: 0, upgrades: {} };
        const shedIsMetal = Boolean(shed.upgrades && shed.upgrades.metal);
        const shedMetalDef = SHED_UPGRADES.find((u) => u.id === "metal");
        const shedBadgeText = !shed.owned ? "Not Owned" : shed.placed ? "Placed" : "In Storage";
        const shedBadgeClass = shed.placed ? "shop-card-stack placed" : "shop-card-stack";
        const shedCanAfford = save.bank >= HIDEOUT_SHED_DEF.cost;
        const shedTitle = !shed.owned
          ? HIDEOUT_SHED_DEF.name
          : shedIsMetal
          ? "Hideout Shed · Metal"
          : "Hideout Shed · Wood";
        const shedCard = document.createElement("div");
        shedCard.className = "shop-card";
        shedCard.innerHTML = `
          <div class="shop-card-top">
            <div class="shop-card-icon">${shedIsMetal ? HIDEOUT_ITEM_SVGS.shed_metal : HIDEOUT_ITEM_SVGS.shed}</div>
            <div class="shop-card-meta">
              <div class="upgrade-name">${shedTitle}</div>
            </div>
            <span class="${shedBadgeClass}">${shedBadgeText}</span>
          </div>
          <div class="upgrade-desc">${shedIsMetal ? "Reinforced corrugated steel shed with epoxy workshop flooring, diamond-plate thresholds, and corner LED sconces." : HIDEOUT_SHED_DEF.desc}</div>
        `;
        if (!shed.owned) {
          const shedBtn = document.createElement("button");
          shedBtn.className = `btn ${shedCanAfford ? "primary" : "secondary"} small`;
          shedBtn.disabled = !shedCanAfford;
          shedBtn.textContent = `Buy · ${money(HIDEOUT_SHED_DEF.cost)}`;
          shedBtn.addEventListener("click", () => {
            if (callbacks.onBuyShed) callbacks.onBuyShed();
          });
          shedCard.appendChild(shedBtn);
        } else {
          const shedActions = document.createElement("div");
          shedActions.className = "shop-card-actions";
          if (!shedIsMetal && shedMetalDef) {
            const canAffordMetal = save.bank >= shedMetalDef.cost;
            const metalBtn = document.createElement("button");
            metalBtn.className = `btn ${canAffordMetal ? "primary" : "secondary"} small`;
            metalBtn.disabled = !canAffordMetal;
            metalBtn.textContent = `Upgrade to Metal · ${money(shedMetalDef.cost)}`;
            metalBtn.addEventListener("click", () => {
              if (callbacks.onBuyShedUpgrade) callbacks.onBuyShedUpgrade("metal");
            });
            shedActions.appendChild(metalBtn);
          }
          const repoBtn = document.createElement("button");
          repoBtn.className = `btn ${!shed.placed ? "primary" : "secondary"} small`;
          repoBtn.textContent = !shed.placed ? "Place Shed" : "Reposition";
          repoBtn.addEventListener("click", () => {
            if (callbacks.onRepositionShed) callbacks.onRepositionShed();
          });
          shedActions.appendChild(repoBtn);
          shedCard.appendChild(shedActions);
        }
        els.hideoutPropertyGrid.appendChild(shedCard);
      }

      // Render Keys & Target panels in Hideout Terminal + Pre-Run Setup modal
      renderKeysPanel(els.keysSection, save);
      renderKeysPanel(els.heistSetupKeysPanel, save);

      // Toggle Shed tab visibility and render Shed upgrades
      const shedState = hu.shed || { owned: false, placed: false, x: 0, y: 0, upgrades: {} };
      const shedStateMetal = Boolean(shedState.upgrades && shedState.upgrades.metal);
      if (els.tabShed) {
        els.tabShed.classList.toggle("hidden", !shedState.owned);
        if (!shedState.owned && activeTerminalTab === "shed") {
          setTerminalTab("upgrades");
        }
      }
      if (els.shedStatusSub) {
        els.shedStatusSub.textContent = shedState.placed
          ? shedStateMetal
            ? "Reinforced metal shed with doors on all 4 sides · Placed in your yard."
            : "Square wooden shed with doors on all 4 sides · Placed in your yard."
          : shedStateMetal
          ? "Reinforced metal shed purchased — place it in your yard to walk inside."
          : "Shed is purchased — place it in your yard to walk inside.";
      }
      if (els.btnRepositionShedFromTab) {
        els.btnRepositionShedFromTab.textContent = shedState.placed ? "Reposition Shed" : "Place Shed";
      }
      if (els.shedUpgradeGrid) {
        els.shedUpgradeGrid.innerHTML = "";
        for (const def of SHED_UPGRADES) {
          const installed = Boolean(shedState.upgrades && shedState.upgrades[def.id]);
          const canAfford = !installed && save.bank >= def.cost;
          const card = document.createElement("div");
          card.className = "shop-card";
          card.innerHTML = `
            <div class="shop-card-top">
              <div class="shop-card-icon">${HIDEOUT_ITEM_SVGS[`shed_${def.id}`] || HIDEOUT_ITEM_SVGS.shed}</div>
              <div class="shop-card-meta">
                <div class="upgrade-name">${def.name}</div>
              </div>
              <span class="${installed ? "shop-card-stack placed" : "shop-card-stack"}">${installed ? "Installed" : "Not Owned"}</span>
            </div>
            <div class="upgrade-desc">${def.desc}</div>
          `;
          const btn = document.createElement("button");
          btn.className = `btn ${installed ? "secondary" : canAfford ? "primary" : "secondary"} small`;
          btn.disabled = installed || !canAfford;
          btn.textContent = installed ? "INSTALLED" : `Buy · ${money(def.cost)}`;
          btn.addEventListener("click", () => {
            if (callbacks.onBuyShedUpgrade) callbacks.onBuyShedUpgrade(def.id);
          });
          card.appendChild(btn);
          els.shedUpgradeGrid.appendChild(card);
        }
      }

      const ownedHideout = Array.isArray(save.hideoutItems) ? save.hideoutItems : [];
      els.hideoutShopGrid.innerHTML = "";
      for (const itemId of HIDEOUT_SHOP_ORDER) {
        const def = HIDEOUT_ITEMS[itemId];
        if (!def) continue;
        const matching = ownedHideout.filter((it) => it.id === itemId);
        const totalOwned = matching.length;
        const placedCount = matching.filter((it) => it.placed).length;
        const storedCount = totalOwned - placedCount;
        const canAfford = save.bank >= def.cost;
        const badgeText =
          totalOwned === 0
            ? "Owned 0"
            : storedCount > 0
            ? `Placed ${placedCount} · Stored ${storedCount}`
            : `Placed ${placedCount}`;
        const badgeClass = placedCount > 0 ? "shop-card-stack placed" : "shop-card-stack";

        const card = document.createElement("div");
        card.className = "shop-card";
        card.innerHTML = `
          <div class="shop-card-top">
            <div class="shop-card-icon">${HIDEOUT_ITEM_SVGS[def.id] || ""}</div>
            <div class="shop-card-meta">
              <div class="upgrade-name">${def.name}</div>
            </div>
            <span class="${badgeClass}">${badgeText}</span>
          </div>
          <div class="upgrade-desc">${def.desc}</div>
        `;

        const actions = document.createElement("div");
        actions.className = "shop-card-actions";

        const buyBtn = document.createElement("button");
        buyBtn.className = `btn ${canAfford ? "primary" : "secondary"} small`;
        buyBtn.disabled = !canAfford;
        buyBtn.textContent = `Buy · ${money(def.cost)}`;
        buyBtn.addEventListener("click", () => {
          if (callbacks.onBuyHideoutItem) callbacks.onBuyHideoutItem(itemId);
        });
        actions.appendChild(buyBtn);

        if (storedCount > 0) {
          const placeBtn = document.createElement("button");
          placeBtn.className = "btn primary small";
          placeBtn.textContent = `Place (${storedCount})`;
          placeBtn.addEventListener("click", () => {
            if (callbacks.onPlaceHideoutItem) callbacks.onPlaceHideoutItem(itemId);
          });
          actions.appendChild(placeBtn);
        }

        card.appendChild(actions);
        els.hideoutShopGrid.appendChild(card);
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
          ? `Seed #${result.seed} · Extracted in ${result.durationSec}s. ${result.hotLeftUnfenced} unfenced hot item(s) kept in your bag.`
          : `Seed #${result.seed} · Extracted in ${result.durationSec}s with peak Heat ${result.peakHeat}.`;

        const rows = [
          ["Fenced Hot Loot", money(result.fencedCash)],
          ["Fence Bonus Earned", `+${money(result.fenceBonusEarned)}`],
          ["Clean Cash (Registers/ATMs/Bags)", money(result.cleanCash)],
          ["Unfenced Hot Loot (Kept in Bag)", `${result.hotLeftUnfenced} item${result.hotLeftUnfenced === 1 ? "" : "s"} (${money(result.rawHotValue)})`]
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
        const knockedOut = result.cause === "knocked_out";
        const fatalFall = result.cause === "fall";
        els.resultEyebrow.textContent = fatalFall ? "FATAL FALL" : shotDown ? "GUNNED DOWN" : "BUSTED";
        els.resultTitle.textContent = fatalFall
          ? "Fell From Height"
          : shotDown
          ? "Shot Down by Police"
          : knockedOut
          ? "Knocked Out by Police"
          : "Cornered by Police";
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
      renderGearBeltGrid(p);
      renderBagGrid(p, bp);
      if (els.hudZoneBadge) {
        const z = state.playerZoneTier || "public";
        const zText = z === "high_security" ? "HIGH SECURITY" : z === "restricted" ? "RESTRICTED" : "PUBLIC";
        els.hudZoneBadge.textContent = zText;
        els.hudZoneBadge.className = `hud-zone-badge zone-${z === "high_security" ? "high" : z}`;
      }
      if (els.hudKeyringGrid && !bp.isHideout) {
        const cfg = window.TF.config;
        const rKeys = Array.isArray(p.runKeys) ? p.runKeys : [];
        const minSlots = cfg.MAX_KEY_LOADOUT || 3;
        const slotCount = Math.max(minSlots, rKeys.length);
        const sig = `${slotCount}|${rKeys.join(",")}`;
        if (els.hudKeyringLabel) {
          els.hudKeyringLabel.textContent = `KEYS ${rKeys.length}/${slotCount}`;
        }
        if (els.hudKeyringGrid.dataset.sig !== sig) {
          els.hudKeyringGrid.dataset.sig = sig;
          els.hudKeyringGrid.innerHTML = "";
          for (let i = 0; i < slotCount; i++) {
            const slot = document.createElement("div");
            if (i < rKeys.length) {
              const k = rKeys[i];
              const shortLabel = cfg.formatKeyShortLabel ? cfg.formatKeyShortLabel(k) : (cfg.formatKeyName(k) || k).replace(/ Key$/, "");
              const fullLabel = cfg.formatKeyName ? cfg.formatKeyName(k) : k;
              slot.className = "keyring-slot filled";
              slot.title = fullLabel;
              slot.textContent = `🔑 ${shortLabel}`;
            } else {
              slot.className = "keyring-slot";
            }
            els.hudKeyringGrid.appendChild(slot);
          }
        }
      }

      const atmo = state.atmosphere;
      const todTag = atmo && atmo.tod ? atmo.tod.current.toUpperCase() : "";
      const weatherTag = atmo && atmo.weather ? atmo.weather.current.toUpperCase() : "";
      const atmoSuffix = todTag && weatherTag ? ` · ${todTag} · ${weatherTag}` : "";

      if (bp.isHideout) {
        if (els.hudHideoutSub) {
          els.hudHideoutSub.textContent =
            bp.shelterType === "luxury_rv"
              ? "Walk into Luxury Coach for Terminal & Safe · Exit North to Rob"
              : bp.shelterType === "tent"
              ? "Walk into Tent for Laptop · Exit North to Rob"
              : "Walk into RV for Computer & Safe · Exit North to Rob";
        }
        const nextSeed = activeSeed || bp.seed;
        const nextOpts = getSelectedCityOpts();
        els.hudSeedTag.textContent = `HIDEOUT · NEXT #${nextSeed} · ${nextOpts.size.toUpperCase()} · ${nextOpts.shape.toUpperCase()}${atmoSuffix}`;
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
        if (els.hudWitnessAlert) {
          els.hudWitnessAlert.classList.add("hidden");
          els.hudWitnessAlert.classList.remove("is-calling", "is-broken", "is-reported");
        }
        return;
      }

      const totals = window.TF.sim.calcBagTotals(p, bp);
      const runTotal = p.fencedCash + totals.cash + totals.hotAtFence;

      els.hudRunLoot.textContent = money(runTotal);
      els.hudBagInfo.textContent = `Hot ${money(totals.hotAtFence)} · Fenced ${money(p.fencedCash)}`;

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

      const sizeTag = ((bp.world && bp.world.citySize) || "medium").toUpperCase();
      const shapeTag = ((bp.world && bp.world.cityShape) || "grid").toUpperCase();
      els.hudSeedTag.textContent = (bp.isDebug ? `DEBUG CITY · #${bp.seed}` : `SEED #${bp.seed} · ${sizeTag} · ${shapeTag}`) + atmoSuffix;
      els.hudSmokeCount.textContent = String(p.smokes);
      const isCrouched = Boolean(p.crouched || p.sneaking);
      els.hudStealthPill.classList.toggle("active", isCrouched);
      if (els.hudStanceLabel) {
        els.hudStanceLabel.textContent = isCrouched ? "CROUCH" : "STAND";
      }
      els.hudHotDemand.textContent = `Hot: ${bp.hotCategoryName} +40%`;

      if (state.prompt) {
        els.hudPrompt.classList.remove("hidden");
        els.hudPrompt.innerHTML = `<kbd>${state.prompt.key}</kbd>${state.prompt.text}`;
      } else {
        els.hudPrompt.classList.add("hidden");
      }

      if (els.hudWitnessAlert) {
        const wa = state.witnessAlert;
        if (wa && wa.active) {
          els.hudWitnessAlert.classList.remove("hidden", "is-broken", "is-reported");
          els.hudWitnessAlert.classList.add("is-calling");
          if (els.hudWitnessText) els.hudWitnessText.textContent = "WITNESS CALLING COPS!";
          if (els.hudWitnessTime) {
            els.hudWitnessTime.classList.remove("hidden");
            els.hudWitnessTime.textContent = `${Math.max(0, wa.remainingSec || 0).toFixed(1)}s`;
          }
          if (els.hudWitnessBarTrack) els.hudWitnessBarTrack.classList.remove("hidden");
          if (els.hudWitnessBar) els.hudWitnessBar.style.width = `${Math.round(Math.max(0, Math.min(1, wa.progress || 0)) * 100)}%`;
        } else if (wa && wa.feedback && wa.feedbackTimer > 0) {
          const isBroken = wa.feedback === "CALL BROKEN";
          els.hudWitnessAlert.classList.remove("hidden", "is-calling", "is-broken", "is-reported");
          els.hudWitnessAlert.classList.add(isBroken ? "is-broken" : "is-reported");
          if (els.hudWitnessText) els.hudWitnessText.textContent = wa.feedback;
          if (els.hudWitnessTime) els.hudWitnessTime.classList.add("hidden");
          if (els.hudWitnessBarTrack) els.hudWitnessBarTrack.classList.add("hidden");
        } else {
          els.hudWitnessAlert.classList.add("hidden");
          els.hudWitnessAlert.classList.remove("is-calling", "is-broken", "is-reported");
        }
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
      refreshSafe,
      showResult,
      updateHUD,
      setBlueprintModal,
      setComputerModal,
      setHeistSetupModal,
      setSafeModal,
      setClosetModal,
      refreshCloset,
      setTerminalTab
    };
  }

  window.TF.createUI = createUI;
})();
