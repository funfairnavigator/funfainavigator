/* Original inline SVG icons: UI icons (stroke style) and colourful inventory item pictures. */
(function () {
  const ui = (paths, size = 20) => `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  const UI = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    zoomIn: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M11 8v6M8 11h6"/>',
    zoomOut: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M8 11h6"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    play: '<path d="M7 4l13 8-13 8z"/>', pause: '<path d="M8 4v16M16 4v16"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    skip: '<path d="M5 4l10 8-10 8z"/><path d="M19 5v14"/>', route: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5"/>',
    box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
    truck: '<path d="M2 6h11v10H2zM13 10h5l3 3v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5M12 7v5l3 3"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    graph: '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M7.5 6h9M6.3 8.2l4.4 7.6M17.7 8.2l-4.4 7.6"/>',
    build: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
    check: '<path d="M5 12l5 5 9-10"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', download: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>',
    pin: '<path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    walk: '<circle cx="13" cy="4" r="2"/><path d="M10 21l2-6 3 3v3M9 12l2-5 3 2 2 3M11 7l-3 3"/>',
    gift: '<rect x="3" y="8" width="18" height="5"/><path d="M5 13v8h14v-8M12 8v13M12 8C9 8 7 4 9.5 4 11 4 12 8 12 8s1-4 2.5-4C17 4 15 8 12 8"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    speed: '<path d="M12 14l4-6"/><path d="M4 18a9 9 0 1 1 16 0"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    musicOff: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/><path d="M3 3l18 18"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  };

  // Colourful item illustrations (viewBox 48)
  const s = (body) => `<svg class="item-ico" viewBox="0 0 48 48" aria-hidden="true"><g stroke="#4b3a6e" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
  const ITEM = {
    ticket: s('<path d="M6 14h36v6a4 4 0 0 0 0 8v6H6v-6a4 4 0 0 0 0-8z" fill="#f08cb0"/><path d="M30 14v20" stroke-dasharray="3 3"/><path d="M12 22h12M12 27h8" stroke="#fff"/>'),
    bear: s('<circle cx="14" cy="13" r="5" fill="#d9a066"/><circle cx="34" cy="13" r="5" fill="#d9a066"/><circle cx="24" cy="22" r="11" fill="#d9a066"/><ellipse cx="24" cy="38" rx="11" ry="8" fill="#d9a066"/><ellipse cx="24" cy="25" rx="5" ry="3.5" fill="#f3d3b8"/><circle cx="20" cy="19" r="1.3" fill="#4b3a6e"/><circle cx="28" cy="19" r="1.3" fill="#4b3a6e"/><path d="M21 34l3 2 3-2" stroke="#f08cb0"/>'),
    token: s('<circle cx="24" cy="24" r="16" fill="#ffd66b"/><circle cx="24" cy="24" r="10" fill="#fff1b0"/><path d="M24 17l2 4.5 5 .6-3.7 3.3 1 5L24 28l-4.3 2.4 1-5L17 22.1l5-.6z" fill="#f08cb0" stroke-width="1.4"/>'),
    bottle: s('<path d="M20 4h8v6l3 5v27a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3V15l3-5z" fill="#a8d3f6"/><path d="M17 22h14v10H17z" fill="#fff"/><path d="M20 4h8v4h-8z" fill="#6f4fb8"/><path d="M21 27h6" stroke="#2f6fa8"/>'),
    keychain: s('<circle cx="16" cy="14" r="7" fill="none"/><path d="M21 19l4 4"/><path d="M24 22l14 4-4 14-14-4z" fill="#c9b6ee"/><circle cx="29" cy="31" r="4" fill="#f08cb0"/>'),
    aidkit: s('<rect x="6" y="14" width="36" height="26" rx="5" fill="#2f8f6b"/><path d="M18 14v-4h12v4" fill="none"/><path d="M21 21h6v5h5v6h-5v5h-6v-5h-5v-6h5z" fill="#fff" stroke-width="1.6"/>'),
    popcorn: s('<path d="M12 18h24l-4 26H16z" fill="#fff"/><path d="M18 18l1 26M24 18v26M30 18l-1 26" stroke="#f08cb0" stroke-width="3"/><circle cx="15" cy="15" r="5" fill="#fff1b0"/><circle cx="22" cy="11" r="5.5" fill="#fff1b0"/><circle cx="29" cy="12" r="5" fill="#fff1b0"/><circle cx="34" cy="16" r="4.5" fill="#fff1b0"/>'),
    balloon: s('<path d="M24 33c-2 4 2 6 0 11" fill="none"/><ellipse cx="24" cy="18" rx="11" ry="14" fill="#f08cb0"/><ellipse cx="20" cy="13" rx="3" ry="5" fill="#fff" stroke="none" opacity=".6"/><path d="M22 32h4l-2 3z" fill="#f08cb0"/>'),
    gift: s('<rect x="8" y="18" width="32" height="24" rx="3" fill="#c9b6ee"/><rect x="6" y="13" width="36" height="7" rx="2" fill="#a8d3f6"/><path d="M24 13v29" stroke="#f08cb0" stroke-width="4"/><path d="M24 13c-4-6-11-6-9-1 1 2 9 1 9 1zM24 13c4-6 11-6 9-1-1 2-9 1-9 1z" fill="#f08cb0"/>'),
    broom: s('<path d="M30 4l-8 22" stroke-width="3"/><path d="M16 24l12 4-4 16c-5-1-10-4-13-8z" fill="#ffd66b"/><path d="M15 33l8 3M18 28l9 3" stroke-width="1.5"/>'),
    box: s('<path d="M6 15l18-8 18 8v19l-18 8-18-8z" fill="#d9a066"/><path d="M6 15l18 8 18-8M24 23v19" fill="none"/><path d="M15 11l18 8v6" fill="none"/>'),
    glow: s('<path d="M14 40l20-32" stroke="#4b3a6e" stroke-width="7"/><path d="M14 40l20-32" stroke="#b9ecd6" stroke-width="4"/><circle cx="34" cy="8" r="3" fill="#ffd66b"/>'),
  };

  /** Picks a picture from the item name first, then its category. */
  function itemIcon(item) {
    const n = `${item.name || item.item_name || ''} ${item.category || ''}`.toLowerCase();
    const key = /ticket/.test(n) ? 'ticket' : /bear|plush/.test(n) ? 'bear' : /token|coin/.test(n) ? 'token'
      : /water|drink|bottle|juice/.test(n) ? 'bottle' : /keychain|souvenir/.test(n) ? 'keychain' : /first aid|aid kit|medical|safety/.test(n) ? 'aidkit'
      : /popcorn|food|snack/.test(n) ? 'popcorn' : /balloon/.test(n) ? 'balloon' : /prize|gift/.test(n) ? 'gift'
      : /clean|maintenance|broom/.test(n) ? 'broom' : /glow|light|decor/.test(n) ? 'glow' : 'box';
    return ITEM[key];
  }

  window.FFIcons = { ui: (name, size) => ui(UI[name] || UI.box, size), item: itemIcon, ITEM };
})();
