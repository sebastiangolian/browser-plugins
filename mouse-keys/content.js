// Runs in the extension's isolated world: reads the settings, catches mouse events
// on matching sites before the page sees them, and asks page.js (main world) to
// dispatch the mapped key, so the page's own code sees keyCode/which as well.
// The key goes to the element that was clicked (not the focused one), so players
// that listen for keys only on their own element still receive it.
// The other direction works too: a key can be turned into a double click on the
// page's video (e.g. Space → double click on its right part to skip 10 s).
(function () {
  const SEND_EVENT = "mouse-keys-extension:send-key";
  const BUTTON_TRIGGERS = { 1: "middle-click", 2: "right-click", 3: "back", 4: "forward" };
  const TRIGGER_LABELS = {
    "double-click": "double click",
    "right-click": "right / two-finger click",
    "middle-click": "middle click",
    back: "back button",
    forward: "forward button",
  };
  // Horizontal point of the video that a key's double click hits.
  const VIDEO_SPOTS = {
    "video-double-click-right": { x: 0.8, label: "right" },
    "video-double-click-center": { x: 0.5, label: "center" },
    "video-double-click-left": { x: 0.2, label: "left" },
  };

  let bindings = new Map(); // mouse trigger → key
  let keyActions = []; // { key, action }
  const swallowedCodes = new Set(); // keys whose keydown was taken, so keyup is taken too
  const pressed = new Map(); // mouse button → { key, target } held down
  let rightPressHandled = false;

  // The frame's own URL, plus the top page's origin when running inside an iframe,
  // so a site pattern also covers players and editors embedded from other hosts.
  function candidateLocations() {
    const locations = [window.location];
    const ancestors = window.location.ancestorOrigins;
    try {
      if (ancestors?.length) {
        locations.push(new URL(ancestors[ancestors.length - 1]));
      } else if (window.top !== window) {
        locations.push(window.top.location);
      }
    } catch {
      // Cross-origin top frame without ancestorOrigins (Firefox): only the frame's URL counts.
    }
    return locations;
  }

  function sameKey(a, b) {
    const sameBase = a.code && b.code ? a.code === b.code : a.key === b.key;
    return (
      sameBase &&
      Boolean(a.ctrlKey) === Boolean(b.ctrlKey) &&
      Boolean(a.altKey) === Boolean(b.altKey) &&
      Boolean(a.shiftKey) === Boolean(b.shiftKey) &&
      Boolean(a.metaKey) === Boolean(b.metaKey)
    );
  }

  // The first matching site group wins for a given mouse trigger or key.
  function activeBindings(rules) {
    const buttons = new Map();
    const keys = [];
    const locations = candidateLocations();

    for (const rule of Array.isArray(rules) ? rules : []) {
      const sites = Array.isArray(rule?.sites) ? rule.sites : [];
      if (!locations.some((location) => MouseKeysMatch.matchesAnySite(sites, location))) continue;

      for (const binding of Array.isArray(rule.bindings) ? rule.bindings : []) {
        if (binding?.trigger && binding.key?.key && !buttons.has(binding.trigger)) {
          buttons.set(binding.trigger, binding.key);
        }
      }
      for (const binding of Array.isArray(rule.keyBindings) ? rule.keyBindings : []) {
        if (binding?.key?.key && VIDEO_SPOTS[binding.action] && !keys.some((k) => sameKey(k.key, binding.key))) {
          keys.push({ key: binding.key, action: binding.action });
        }
      }
    }
    return { buttons, keys };
  }

  function eventTarget(event) {
    return event.composedPath()[0] ?? event.target;
  }

  // page.js picks the request up at window (capture) and dispatches the key on its target.
  function sendKey(type, key, target) {
    const origin = target?.isConnected ? target : document;
    origin.dispatchEvent(
      new CustomEvent(SEND_EVENT, { detail: JSON.stringify({ type, key }), bubbles: true, composed: true }),
    );
  }

  function tapKey(key, target) {
    sendKey("keydown", key, target);
    sendKey("keyup", key, target);
  }

  function releaseAll() {
    for (const { key, target } of pressed.values()) sendKey("keyup", key, target);
    pressed.clear();
  }

  function block(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  // Second (and further) click of a double click. Blocking its mousedown also stops
  // the browser from selecting a word.
  function isDoubleClickPart(event) {
    return event.button === 0 && event.detail >= 2 && bindings.has("double-click");
  }

  function buttonKey(event) {
    const trigger = BUTTON_TRIGGERS[event.button];
    return trigger ? bindings.get(trigger) : undefined;
  }

  const handlers = {
    mousedown(event) {
      if (isDoubleClickPart(event)) return block(event);

      const key = buttonKey(event);
      if (!key) return;
      block(event);
      if (event.button === 2) rightPressHandled = true;
      if (pressed.has(event.button)) return;
      const target = eventTarget(event);
      pressed.set(event.button, { key, target });
      sendKey("keydown", key, target);
    },

    mouseup(event) {
      if (isDoubleClickPart(event)) return block(event);

      const held = pressed.get(event.button);
      if (!held && !buttonKey(event)) return;
      block(event);
      if (held) {
        pressed.delete(event.button);
        sendKey("keyup", held.key, held.target);
      }
    },

    click(event) {
      if (isDoubleClickPart(event)) block(event);
    },

    auxclick(event) {
      if (buttonKey(event)) block(event);
    },

    dblclick(event) {
      const key = bindings.get("double-click");
      if (!key || event.button !== 0) return;
      block(event);
      tapKey(key, eventTarget(event));
    },

    // macOS fires it on press (two-finger click or Ctrl+click), Windows/Linux on release.
    contextmenu(event) {
      const key = bindings.get("right-click");
      if (!key) return;
      block(event);
      if (rightPressHandled) {
        rightPressHandled = false;
        return;
      }
      tapKey(key, eventTarget(event)); // Ctrl+click on macOS: no right-button mousedown came before.
    },

    pointerdown(event) {
      if (buttonKey(event)) event.stopImmediatePropagation();
    },

    pointerup(event) {
      if (buttonKey(event) || pressed.has(event.button)) event.stopImmediatePropagation();
    },
  };

  for (const [type, handler] of Object.entries(handlers)) {
    window.addEventListener(
      type,
      (event) => {
        if (event.isTrusted && bindings.size > 0) handler(event);
      },
      true,
    );
  }
  window.addEventListener("blur", releaseAll);

  // --- Key → double click on the video ---

  function largestVideo() {
    let best = null;
    let bestArea = 0;
    for (const video of document.querySelectorAll("video")) {
      const rect = video.getBoundingClientRect();
      const area = rect.width * rect.height;
      if (area > bestArea) {
        best = rect;
        bestArea = area;
      }
    }
    return best;
  }

  // A full double click (two presses, releases and clicks, then dblclick): many
  // players count clicks themselves and ignore a lone dblclick event.
  function doubleClickAt(x, y) {
    const target = document.elementFromPoint(x, y);
    if (!target) return;
    const base = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX: x,
      clientY: y,
      screenX: window.screenX + x,
      screenY: window.screenY + y,
      button: 0,
    };
    const pointer = { ...base, pointerId: 1, pointerType: "mouse", isPrimary: true };
    for (const detail of [1, 2]) {
      target.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, buttons: 1, detail }));
      target.dispatchEvent(new MouseEvent("mousedown", { ...base, buttons: 1, detail }));
      target.dispatchEvent(new PointerEvent("pointerup", { ...pointer, buttons: 0, detail }));
      target.dispatchEvent(new MouseEvent("mouseup", { ...base, buttons: 0, detail }));
      target.dispatchEvent(new MouseEvent("click", { ...base, buttons: 0, detail }));
    }
    target.dispatchEvent(new MouseEvent("dblclick", { ...base, buttons: 0, detail: 2 }));
  }

  function runKeyAction(action) {
    const rect = largestVideo();
    if (!rect) return;
    const x = Math.min(Math.max(rect.left + rect.width * VIDEO_SPOTS[action].x, 0), window.innerWidth - 1);
    const y = Math.min(Math.max(rect.top + rect.height / 2, 0), window.innerHeight - 1);
    doubleClickAt(x, y);
  }

  // Typing in a text field keeps the key's normal meaning.
  function isEditable(element) {
    return (
      element instanceof HTMLElement &&
      (element.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName))
    );
  }

  window.addEventListener(
    "keydown",
    (event) => {
      if (!event.isTrusted || keyActions.length === 0 || isEditable(eventTarget(event))) return;
      const match = keyActions.find((binding) => sameKey(binding.key, event));
      if (!match) return;
      block(event);
      swallowedCodes.add(event.code);
      if (!event.repeat) runKeyAction(match.action); // holding the key does not repeat
    },
    true,
  );
  for (const type of ["keypress", "keyup"]) {
    window.addEventListener(
      type,
      (event) => {
        if (!event.isTrusted || !swallowedCodes.has(event.code)) return;
        block(event);
        if (type === "keyup") swallowedCodes.delete(event.code);
      },
      true,
    );
  }

  // Lets the toolbar icon show whether the tab has active bindings. Iframes report
  // only when active, so an inactive iframe cannot clear the top page's badge.
  function reportStatus() {
    const labels = [
      ...[...bindings.keys()].map((trigger) => TRIGGER_LABELS[trigger] ?? trigger),
      ...keyActions.map(({ key, action }) => `${key.key === " " ? "Space" : key.key} → ${VIDEO_SPOTS[action].label} double click`),
    ];
    if (window.top !== window && labels.length === 0) return;
    try {
      chrome.runtime.sendMessage({ type: "status", labels });
    } catch {
      // The extension was reloaded; the badge belongs to the fresh script now.
    }
  }

  function load() {
    try {
      chrome.storage.sync.get({ rules: [] }, (config) => {
        releaseAll();
        ({ buttons: bindings, keys: keyActions } = activeBindings(config.rules));
        reportStatus();
      });
    } catch {
      // The extension was reloaded; this orphaned script keeps its last settings.
    }
  }

  load();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes.rules) load();
  });
})();
