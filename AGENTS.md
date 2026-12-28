# AGENTS.md — project context for AI Input Assistant

Quick reference for an agent continuing work on this repository. Read this first.

## What it is

A Chrome extension (Manifest V3) for WhatsApp Web (`web.whatsapp.com`), Telegram Web (`web.telegram.org`) and YouTube (`www.youtube.com`: comments under a video and inline reply in the notifications popup). It adds an **AI** button near the message composer; clicking it opens a floating panel: template selector, draft textarea, "Translate to English" checkbox, "Process" button → DeepSeek API → result appears in the textarea → "Insert into field" puts it into the messenger composer. Sending is always done by the user — the extension never presses Send.

The project owner is a Russian-speaking user; conversation and UI are in Russian. He enters his DeepSeek API key himself in the options page.

## Hard constraints

- DeepSeek API only, a single provider, no provider abstractions or layers.
- Model is pinned: `deepseek-flash` (`background.js`, `MODEL`). Verified against DeepSeek docs: `POST https://api.deepseek.com/chat/completions`, parameter `reasoning_effort` ∈ `none | low | high | max` (`none` disables thinking).
- No bundler, no npm dependencies. Extension files live in `src/`; Chrome loads that folder unpacked. Repo root holds only docs and `package.json`.
- Content scripts are classic scripts (not ES modules), loaded in order `templates.js`, `prompt.js`, `adapters.js`, `content.js`. For Node tests each file ends with `if (typeof module !== 'undefined') module.exports = ...`.
- API requests go only from `background.js` (service worker): in MV3 cross-origin fetch from a content script is blocked; the key stays invisible to the page.
- Key and settings live only in `chrome.storage.local`.
- Bump `"version"` in `manifest.json` on every change (the user identifies the loaded version via the label in the panel; current version 0.6.0).

## Files

| File | Purpose |
|---|---|
| `src/manifest.json` | MV3: `storage` permission, `https://api.deepseek.com/*` host permission, content_scripts for WhatsApp, Telegram and YouTube (`https://www.youtube.com/*`), `options_ui`, action → open options. No icons. |
| `src/background.js` | `chrome.runtime.onMessage`: `complete` {system, user, effort} → fetch DeepSeek (temperature 0.3, max_tokens 16384 — reasoning tokens count toward it; 1000 exhausted by thinking left content empty; stream false, `reasoning_effort`, 60s timeout via `AbortSignal.timeout`) → `{ok, text}` / `{ok:false, error}`. Error codes: `NO_KEY`, `API <status>: ...`, `EMPTY_RESPONSE`. Also handles `open-options` and action click → `openOptionsPage()`. |
| `src/options.html/js` | API key (save + "Check key" via `complete` with effort `none`). Template management: shared `globalInstruction` field, template rows (label, instruction, depth `none/low/high/max`), add/delete/save/reset. |
| `src/templates.js` | `EFFORTS`, `TEMPLATES` (3 built-ins, all effort `low`: `personal` «Личная переписка» — conversational/friendly; `work-formal` «Деловой канцелярский» — formal bureaucratic; `work-plain` «Деловой неканцелярский» — plain neutral business style without bureaucratic clichés), `DEFAULT_GLOBAL_INSTRUCTION` (owner's text: rewrite clearly preserving facts/intent, calm polite tone, no padding, paragraphs/lists/bold, no greetings or sign-offs, spelling/grammar, output only rewritten text), `normalizeTemplates(raw)`, `normalizeGlobalInstruction(raw)`. |
| `src/prompt.js` | `formatContext(messages, limit=6000)` — recent messages labelled `Я:` / `Собеседник:`, truncated from the end by characters; `buildMessages(template, draft, context, globalInstruction, translateToEnglish)` → `{system, user}`. Empty draft → "write a reply to the last message". |
| `src/adapters.js` | `WhatsAppAdapter` / `TelegramAdapter` / `YouTubeAdapter`: `findComposer`, `getDraft`, `setDraft` (select all + synthetic `paste` ClipboardEvent to preserve paragraphs, fallback line-by-line `insertText`/`insertLineBreak`, fallback textContent + InputEvent), `getContext` (last 15 messages). `ADAPTER` selected by `location.hostname`. **All fragile selectors live only here.** |
| `src/content.js` | UI: `#aia-btn` button and `#aia-panel` panel appended to `document.body`; `MutationObserver` + resize/scroll + `setInterval(1000)` call `ensureButton()`; button is a fixed overlay positioned above the composer (`rect.top - 36`); panel positioned next to the button; state handling; error handling; translation checkbox; `details.aia-debug` with the exact request; version label `vX.Y.Z` at the bottom of the panel. |
| `src/content.css` | Full isolation from messenger CSS: `all: initial` on `#aia-btn`/`#aia-panel`, `color-scheme: light`, explicit background/color/font for every element including `select option` and `textarea::placeholder`. |
| `src/test/prompt.test.js` | `node --test src/test/` — 12 tests: templates, normalization, prompt, context, empty draft, translate flag. |
| `README.md` | User-facing guide: install, settings, usage. |

## Data flow

1. `content.js` click on `#aia-btn` → `openPanel()`: reads `chrome.storage.local` (`templates`, `lastTemplate`, `globalInstruction`, `lastTranslate`), fills the select, gets the draft via `ADAPTER.getDraft(composer)`.
2. "Process" → `ADAPTER.getContext()` (messenger DOM) → `buildMessages(...)` → `chrome.runtime.sendMessage({type:'complete', system, user, effort})` → `background.js` fetch → result in textarea, `debugEl` shows `system`/`user`/`reasoning_effort`.
3. "Insert into field" → `ADAPTER.setDraft(composer, text)`; panel closes. No sending.
4. `console.log('[AIA] context:', context)` — context collection debugging.

## `chrome.storage.local` keys

- `apiKey` — DeepSeek API key.
- `templates` — array of `{id, label, instruction, effort}`; when missing — defaults from `templates.js` (via `normalizeTemplates`).
- `globalInstruction` — string; when key is absent — `DEFAULT_GLOBAL_INSTRUCTION`; empty string means "append nothing".
- `lastTemplate` — id of last selected template.
- `lastTranslate` — boolean for the "Translate to English" checkbox.
- `history` — array (newest first, max 100) of `{id, ts, template, draft, result}` saved by `saveHistory()` in `src/content.js` after each successful run; shown and clearable in the options page ("История обработки").

Storage survives extension reload/update; it is only lost when the extension is removed or "Reset to defaults" is clicked. Reloading the messenger tab after reloading the extension is mandatory (Chrome cannot re-inject the content script into an existing tab).

## Key decisions and pitfalls (do not repeat these mistakes)

- **Paragraphs lost on insert**: `execCommand('insertText', ..., text)` with `\n` collapsed newlines into one line in Lexical (WhatsApp) / YouTube. `insertDraft` now dispatches a synthetic `paste` event with `text/plain` (verified via `textMatches` on `innerText`), falls back to per-line `insertText` + `insertLineBreak`.
- **YouTube notifications popup closes on outside click**: our button/panel are body overlays, so clicks on them are "outside" and YouTube closes the popup (removing the composer). Fix: `blockOutsideClicks()` in `src/content.js` stops bubble-phase pointer/mouse/click events on `#aia-btn` and `#aia-panel`; `doInsert()` re-finds the composer and reports if it is gone.
- **Never inject the button into the messenger DOM** (inside the React tree): WhatsApp re-renders the footer and removes it. The button and panel live in `document.body` with `position: fixed` and are repositioned on changes.
- **Orphaned content script**: after an extension reload, the old tab's script loses `chrome.storage` (`TypeError: Cannot read properties of undefined (reading 'local')`). Guarded by `storageAvailable()` in `content.js`: button hides, request is not sent, panel says "refresh the page". Do not remove this guard.
- **WhatsApp dark theme**: native `select`/`textarea` inherit the theme and turn white-on-white. Fixed by `all: initial` + `color-scheme: light` + explicit styles for everything in `content.css`.
- **Chat context** — heuristics, not verified across all messenger builds:
  - WhatsApp: `#main div[data-id]` (leaf nodes only), text — last `span.selectable-text` inside; role — `.message-out`/`.message-in` if present, else geometry (`whatsAppRole`: bubble closer to right edge of `#main` = `me`; 2026 WhatsApp Web removed message-in/out classes). Fallback `#main div.message-in, #main div.message-out`. Composer — `#main footer div[contenteditable="true"][data-lexical-editor="true"]`, fallbacks `#main footer div[contenteditable="true"]`, `footer div[contenteditable="true"]`.
  - Telegram (Web A/K): composer — `.input-message-input[contenteditable="true"]`, `#editable-message-text`, `.message-input[contenteditable="true"]`, `div[contenteditable="true"][data-placeholder]`; messages — `.message-list-item, .Message, .bubble`, role by `.own`/`.is-out`, text from `.text-content, .message-text, .translatable-message, .message`. The owner's Telegram version is not confirmed — if context breaks, ask for the URL (`/a/` or `/k/`) and the composer/message DOM.
  - YouTube: composer — `ytd-commentbox #contenteditable-root` / contenteditable inside `ytd-commentbox`, `ytd-comment-dialog-renderer`, `ytd-comment-simplebox-renderer`, generic `div[contenteditable="true"][role="textbox"]`; picks active one, else last visible. Context — `#content-text, .content-text` inside nearest `ytd-comment-thread-renderer` / `ytd-notification-renderer` / dialog / popup, fallback whole document; all messages role `them`. Notification popup reply box selectors are a best guess — verify live.
- **The model may return markdown** (`**bold**`) — WhatsApp/Telegram paste it as text; "no markdown" was removed from the system prompt because the global instruction asks for formatting.
- **"Check key" button** sends `effort: 'none'` so the reply is fast.
- `normalizeTemplates` guarantees at least one template and fixes effort/id; `normalizeGlobalInstruction` distinguishes "key missing" (→ default) from an explicit empty string (→ empty).

## Verification and testing

- `npm test` or `node --test src/test/` (Node 18+, owner has Node 26). Syntax check: `node --check <file>`, JSON: `node -e "JSON.parse(...)"`.
- Manual checks happen only in the owner's Chrome: `chrome://extensions` → "Reload" → refresh the messenger tab/PWA window → AI button → bottom of the panel shows `vX.Y.Z`.
- Manual checklist: key / "Check key"; all 3 templates; empty draft → reply to last message; translate checkbox; context visible in "Show request to model"; "Insert into field" does not send; Ctrl+Z undoes; 1:1 chat and group; errors (bad key, no network) keep the draft; switching chats; WhatsApp dark theme.

## Open questions / possible future work

- Telegram selectors for a concrete version (`/a/` or `/k/`) — pin down if context fails.
- Export/backup of settings (templates + key) to a file was not implemented.
- Auto-reconnecting the content script without refreshing the tab is impossible with Chrome APIs.
