# Mouse Keys

Turns mouse buttons into keyboard keys – and keys into a double click on the video – on chosen websites. For example: a double click sends `Space`, or `Space` double-clicks the right part of a player to skip 10 s.

## Configuration

Click the extension icon in the toolbar (or open the extension's *Options*). Settings are made of **site groups**; each group has:

- **Sites** – one pattern per line:
  - `example.com` – exact host (any port)
  - `localhost:8124` – host with a specific port
  - `*.example.com` – the domain and all its subdomains
  - `github.com/my-org/*` – host and path; `*` matches anything
- **Mouse → key** – which mouse action sends which key. Click the key field and press the key (modifiers such as `Ctrl+S` work too).
- **Key → mouse** – which key double-clicks the video (see below).

| Button | What happens |
| --- | --- |
| Double click (two quick left clicks) | The key is sent on the double click. The first click still reaches the page; the second one (and the word selection it would cause) does not. |
| Right click (two-finger click on a trackpad) | The key is held while the button is down; the context menu is blocked. Ctrl+click on macOS sends a single key press. |
| Middle click | The key is held while the button is down; auto-scroll and opening links in a new tab are blocked. |
| Back / Forward side buttons (mouse buttons 4 / 5) | The key is held while the button is down; history navigation is blocked. |

### Key → mouse

The key stops doing what it did on the page (e.g. `Space` no longer pauses the player) and instead double-clicks the largest video on the page – on its **right** part, **left** part or **center**. Players such as Netia GO skip forward / back 10 s on such a double click. The full click sequence is sent (two presses, releases and clicks, then `dblclick`), because many players count clicks themselves. Holding the key down does not repeat the action, and the key keeps working normally in text fields.

A site group also covers iframes embedded in its pages (e.g. a video player from another host). If a page matches several groups, the first group that defines a given button or key wins.

Settings are stored in `chrome.storage.sync`, so they follow your browser profile. Changes apply to open tabs immediately.

The toolbar icon shows a green **ON** badge on tabs where the extension is active; hover over it to see which buttons and keys are mapped there. No badge on a page you configured means the page was opened before the extension was (re)loaded – reload the tab – or no site pattern matches it.

## Limitations

Keys and clicks are script-generated events (`isTrusted === false`). For **mouse → key**, the key is sent to the clicked element, so it bubbles through the player or widget you clicked up to `document`:

- it works with sites that handle keys in their own JavaScript (video players, slides, editors, games),
- it does not trigger browser shortcuts (`Ctrl+T`, `Cmd+L`, …) or built-in behaviour such as scrolling the page with `Space` or typing into a text field,
- a site that explicitly ignores untrusted events will not react.

## Install locally

- **Brave / Chrome / Edge:** `brave://extensions` (or `chrome://extensions`) → enable *Developer mode* → *Load unpacked* → select this `mouse-keys` folder.
- **Firefox (128+):** `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on…* → select `mouse-keys/manifest.json`.
