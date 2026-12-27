# AI Input Assistant

A Chrome extension that helps you compose messages in WhatsApp Web and Telegram Web (including when they are installed as a PWA app from Chrome). An **AI** button appears next to the message input: pick a processing template ("Не работа" — casual/friendly, "Работа" — formal/bureaucratic, or your own), and the extension sends your draft together with the context of the current conversation to DeepSeek, then inserts the result back into the input field. You always send the message yourself — the extension never presses Send.

Requires a DeepSeek API key. No other providers are supported.

## Installation

1. Open `chrome://extensions` and enable Developer mode.
2. Click "Load unpacked" and select the `src` folder of this repository.
3. Click the extension icon (or "Details → Extension options").
4. Paste your DeepSeek API key and click "Check key". The key is stored only in your browser.
5. If WhatsApp or Telegram is installed as a Chrome app: `chrome://extensions` → AI Input Assistant → "Details" → "Site access" → allow `web.whatsapp.com` and `web.telegram.org`.
6. Refresh the messenger window (Ctrl+R, or close and reopen it). A blue round **AI** button appears next to the message input.

## Usage

1. In a chat, click **AI**.
2. Choose a template from the dropdown. Edit the draft if needed. If the field is left empty, the assistant writes a reply to the last incoming message.
3. Tick "Translate to English" if you want the result in English.
4. Click "Process" — the result appears in the panel field. You can tweak it or process it again with another template.
5. Click "Insert into field" — the text goes into the messenger input. Review it and send it yourself.

Want to see exactly what is sent to the model? Expand "Show request to model" at the bottom of the panel: it shows the instructions, chat context, your draft, and the reasoning depth.

## Settings

- **DeepSeek API** — the key and a check button.
- **Shared addition to all templates** — text appended to every template: tone, no AI clichés, formatting, spelling rules. Pre-filled by default and editable.
- **Processing templates** — label, instruction, and model reasoning depth per template (off / low / high / max). Templates can be added and removed. "Reset to defaults" restores the 2 built-in templates and the default shared addition.

## Troubleshooting

- **AI button disappeared** — refresh the messenger window after reloading the extension.
- **Panel says "The extension was updated"** — press F5 in the messenger window.
- **Request preview shows no chat context** — the messenger changed its markup; selectors in `src/adapters.js` need updating.
- **Version label** at the bottom of the panel (`v0.4.0` etc.) shows which version of the extension is loaded.

## Limitations

- Context — last 15 messages, 6000 characters max.
- Model — `deepseek-flash`; maximum reasoning depth takes noticeably longer.
- The extension relies on messenger markup: UI updates may require selector fixes.

## For developers

- `npm test` (or `node --test src/test/`) — prompt-building tests, Node 18+.
- File map and architecture decisions — see `AGENTS.md`.
