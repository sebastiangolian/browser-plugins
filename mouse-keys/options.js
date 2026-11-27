const TRIGGERS = [
  { id: "double-click", label: "Double click (two quick left clicks)" },
  { id: "right-click", label: "Right click (two-finger click on a trackpad)" },
  { id: "middle-click", label: "Middle click" },
  { id: "back", label: "Back side button (mouse button 4)" },
  { id: "forward", label: "Forward side button (mouse button 5)" },
];
const KEY_ACTIONS = [
  { id: "video-double-click-right", label: "Double-click video: right (e.g. +10 s)" },
  { id: "video-double-click-left", label: "Double-click video: left (e.g. −10 s)" },
  { id: "video-double-click-center", label: "Double-click video: center" },
];
const SPACE = { key: " ", code: "Space", keyCode: 32, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false };
const DEFAULT_BINDING = { trigger: "double-click", key: SPACE };
const MODIFIER_KEYS = new Set(["Control", "Shift", "Alt", "AltGraph", "Meta", "OS", "CapsLock", "Fn", "FnLock"]);
const KEY_NAMES = { " ": "Space", Escape: "Esc", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };
const IS_MAC = navigator.platform.toUpperCase().includes("MAC");

const rulesContainer = document.getElementById("rules");
const ruleTemplate = document.getElementById("rule-card");
const bindingTemplate = document.getElementById("binding-row");
const keyBindingTemplate = document.getElementById("key-binding-row");
const status = document.getElementById("status");

// Each key input keeps the recorded key here.
const recordedKeys = new WeakMap();

function formatKey(key) {
  if (!key?.key) return "";
  const parts = [];
  if (key.ctrlKey) parts.push("Ctrl");
  if (key.altKey) parts.push(IS_MAC ? "Option" : "Alt");
  if (key.shiftKey) parts.push("Shift");
  if (key.metaKey) parts.push(IS_MAC ? "Cmd" : "Meta");
  const name = KEY_NAMES[key.key] ?? (key.key.length === 1 ? key.key.toUpperCase() : key.key);
  parts.push(name);
  return parts.join("+");
}

function keyFromEvent(event) {
  return {
    key: event.key,
    code: event.code,
    keyCode: event.keyCode,
    ctrlKey: event.ctrlKey,
    altKey: event.altKey,
    shiftKey: event.shiftKey,
    metaKey: event.metaKey,
  };
}

function setKey(input, key) {
  recordedKeys.set(input, key);
  input.value = formatKey(key);
  input.classList.remove("invalid");
}

function setUpKeyRecorder(keyInput, key) {
  if (key?.key) setKey(keyInput, key);

  keyInput.addEventListener("focus", () => {
    keyInput.classList.add("recording");
    keyInput.placeholder = "Press a key…";
  });
  keyInput.addEventListener("blur", () => {
    keyInput.classList.remove("recording");
    keyInput.placeholder = "Click here and press a key";
  });
  keyInput.addEventListener("keydown", (event) => {
    // Plain Tab still moves focus, so the form stays usable from the keyboard.
    if (event.key === "Tab" && !event.ctrlKey && !event.altKey && !event.metaKey) return;
    event.preventDefault();
    if (MODIFIER_KEYS.has(event.key)) return;
    setKey(keyInput, keyFromEvent(event));
    keyInput.blur();
  });
}

function addBindingRow(bindingsContainer, binding = DEFAULT_BINDING) {
  const row = bindingTemplate.content.firstElementChild.cloneNode(true);
  const select = row.querySelector(".trigger");

  for (const trigger of TRIGGERS) {
    select.add(new Option(trigger.label, trigger.id));
  }
  select.value = binding.trigger;
  setUpKeyRecorder(row.querySelector(".key"), binding.key);

  row.querySelector(".remove").addEventListener("click", () => row.remove());
  bindingsContainer.appendChild(row);
  return row;
}

function addKeyBindingRow(container, binding = { key: null, action: KEY_ACTIONS[0].id }) {
  const row = keyBindingTemplate.content.firstElementChild.cloneNode(true);
  const select = row.querySelector(".action");

  for (const action of KEY_ACTIONS) {
    select.add(new Option(action.label, action.id));
  }
  select.value = binding.action;
  setUpKeyRecorder(row.querySelector(".key"), binding.key);

  row.querySelector(".remove").addEventListener("click", () => row.remove());
  container.appendChild(row);
  return row;
}

function addRuleCard(rule = { sites: [], bindings: [DEFAULT_BINDING], keyBindings: [] }) {
  const card = ruleTemplate.content.firstElementChild.cloneNode(true);
  const bindingsContainer = card.querySelector(".bindings");
  const keyBindingsContainer = card.querySelector(".key-bindings");

  card.querySelector(".sites").value = rule.sites.join("\n");
  rule.bindings.forEach((binding) => addBindingRow(bindingsContainer, binding));
  rule.keyBindings.forEach((binding) => addKeyBindingRow(keyBindingsContainer, binding));

  card.querySelector(".add-key-binding").addEventListener("click", () => {
    addKeyBindingRow(keyBindingsContainer).querySelector(".key").focus();
  });

  card.querySelector(".add-binding").addEventListener("click", () => {
    const used = new Set([...bindingsContainer.querySelectorAll(".trigger")].map((select) => select.value));
    const trigger = TRIGGERS.find((candidate) => !used.has(candidate.id))?.id ?? TRIGGERS[0].id;
    addBindingRow(bindingsContainer, { trigger, key: null }).querySelector(".key").focus();
  });
  card.querySelector(".remove-rule").addEventListener("click", () => card.remove());

  rulesContainer.appendChild(card);
  return card;
}

function readRules() {
  const rules = [];
  const errors = new Set();

  for (const card of rulesContainer.querySelectorAll(".rule")) {
    const sitesInput = card.querySelector(".sites");
    const sites = sitesInput.value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const bindings = [];
    const usedTriggers = new Set();

    for (const row of card.querySelectorAll(".binding-row")) {
      const select = row.querySelector(".trigger");
      const keyInput = row.querySelector(".key");
      const key = recordedKeys.get(keyInput);

      select.classList.remove("invalid");
      keyInput.classList.remove("invalid");

      if (!key) {
        keyInput.classList.add("invalid");
        errors.add("Record a key for every button.");
      }
      if (usedTriggers.has(select.value)) {
        select.classList.add("invalid");
        errors.add("A button can be used only once in a site group.");
      }
      usedTriggers.add(select.value);
      if (key) bindings.push({ trigger: select.value, key });
    }

    const keyBindings = [];
    const usedKeys = new Set();

    for (const row of card.querySelectorAll(".key-binding-row")) {
      const keyInput = row.querySelector(".key");
      const key = recordedKeys.get(keyInput);

      keyInput.classList.remove("invalid");
      if (!key) {
        keyInput.classList.add("invalid");
        errors.add("Record a key for every key binding.");
        continue;
      }
      const label = formatKey(key);
      if (usedKeys.has(label)) {
        keyInput.classList.add("invalid");
        errors.add("A key can be used only once in a site group.");
      }
      usedKeys.add(label);
      keyBindings.push({ key, action: row.querySelector(".action").value });
    }

    const hasBindings = bindings.length > 0 || keyBindings.length > 0;
    sitesInput.classList.remove("invalid");
    if (sites.length === 0 && hasBindings) {
      sitesInput.classList.add("invalid");
      errors.add("Add at least one site to every site group.");
    }
    if (sites.length > 0 || hasBindings) rules.push({ sites, bindings, keyBindings });
  }

  return { rules, errors: [...errors] };
}

function showStatus(message, type) {
  status.textContent = message;
  status.className = type;
  if (type === "ok") {
    setTimeout(() => {
      if (status.textContent === message) status.textContent = "";
    }, 2000);
  }
}

function save() {
  const { rules, errors } = readRules();
  if (errors.length > 0) {
    showStatus(errors.join(" "), "error");
    return;
  }

  chrome.storage.sync.set({ rules }, () => {
    if (chrome.runtime.lastError) {
      showStatus(`Save failed: ${chrome.runtime.lastError.message}`, "error");
      return;
    }
    showStatus("Saved.", "ok");
  });
}

chrome.storage.sync.get({ rules: [] }, (config) => {
  const rules = Array.isArray(config.rules) ? config.rules : [];
  rules.forEach((rule) =>
    addRuleCard({
      sites: Array.isArray(rule.sites) ? rule.sites : [],
      bindings: Array.isArray(rule.bindings) ? rule.bindings : [],
      keyBindings: Array.isArray(rule.keyBindings) ? rule.keyBindings : [],
    }),
  );
  if (rules.length === 0) addRuleCard();
});

document.getElementById("add-rule").addEventListener("click", () => {
  addRuleCard().querySelector(".sites").focus();
});
document.getElementById("save").addEventListener("click", save);
