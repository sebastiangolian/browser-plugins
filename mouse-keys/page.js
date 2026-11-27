// Runs in the page's main world. Events created here carry keyCode/which/charCode
// that the page's own scripts can read (values set from the isolated world are not
// visible to the page). Keys still arrive with isTrusted === false.
(function () {
  const SEND_EVENT = "mouse-keys-extension:send-key";

  function focusedElement() {
    let element = document.activeElement;
    while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
    return element || document.body || document.documentElement;
  }

  function charCodeOf(key) {
    if (key.key === "Enter") return 13;
    return key.key.length === 1 ? key.key.charCodeAt(0) : 0;
  }

  function createEvent(type, key) {
    const charCode = type === "keypress" ? charCodeOf(key) : 0;
    const keyCode = type === "keypress" ? charCode : Number(key.keyCode) || 0;
    const event = new KeyboardEvent(type, {
      key: key.key,
      code: key.code || "",
      ctrlKey: Boolean(key.ctrlKey),
      altKey: Boolean(key.altKey),
      shiftKey: Boolean(key.shiftKey),
      metaKey: Boolean(key.metaKey),
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
    });
    Object.defineProperties(event, {
      keyCode: { get: () => keyCode },
      which: { get: () => keyCode },
      charCode: { get: () => charCode },
    });
    return event;
  }

  // Capture at window, so the request is handled before any page listener sees it.
  window.addEventListener(
    SEND_EVENT,
    (event) => {
      event.stopImmediatePropagation();

      let message;
      try {
        message = JSON.parse(event.detail);
      } catch {
        return;
      }
      const { type, key } = message ?? {};
      if (!["keydown", "keyup"].includes(type) || typeof key?.key !== "string") return;

      // The clicked element, so the key bubbles through the player that was clicked;
      // the focused element when the request was not sent from an element.
      const origin = event.composedPath()[0];
      const target = origin instanceof Element && origin.isConnected ? origin : focusedElement();
      const notCancelled = target.dispatchEvent(createEvent(type, key));

      // Like a real keyboard: printable keys also fire keypress unless keydown was cancelled.
      const printable = charCodeOf(key) && !key.ctrlKey && !key.altKey && !key.metaKey;
      if (type === "keydown" && notCancelled && printable) {
        target.dispatchEvent(createEvent("keypress", key));
      }
    },
    true,
  );
})();
