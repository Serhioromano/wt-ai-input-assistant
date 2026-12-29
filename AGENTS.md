# AI Input Assistant

Chrome MV3 extension for WhatsApp Web, Telegram Web and YouTube (video comments and replies in the notifications popup). **Communicate with the user and write UI text in Russian.**

## Project rules

- Load `src/` unpacked. No build step, bundler, npm dependencies or ES modules.
- DeepSeek only, pinned to `deepseek-flash`. No provider layer. Only the `src/background.js` service worker may call the API. The user enters the key in extension options; never put it in page DOM or messages to content scripts. Never log keys, drafts, chat context or results.
- Processing updates the panel, not the site. Insert only on explicit user action. **Never send a message or submit a comment.** Preserve the draft on errors.
- Bump `version` in `src/manifest.json` for every extension change. The panel reads this version, not `package.json`. Update `README.md` for user-visible changes and this file for new constraints or architectural decisions.

## Git workflow for version bumps

- Whenever you bump `src/manifest.json`, run the applicable checks below. Once they pass, immediately commit only the changes for that version and push the current branch to GitHub (`origin`) without waiting for a separate request.
- Write the commit message in Russian. Include the new version and a short summary in the subject. In the body, describe what changed, why, how it affects users, and what was tested.
- Verify the push and report the commit hash and branch. If checks, commit or push fail, report the blocker. Never force-push.
- Documentation-only edits do not require a version bump or trigger automatic commit and push.

## Where to work

`src/manifest.json` defines permissions, sites and the load order of classic content scripts. They share globals:

1. `src/templates.js` — defaults, effort choices and storage normalization.
2. `src/prompt.js` — `buildMessages()` creates `system` and `user`. An empty draft asks for a reply to the last incoming message. Context favors recent whole messages; only an oversized newest message is shortened.
3. `src/adapters.js` — **all site-specific DOM selectors**. Each adapter implements `findComposer`, `getDraft`, `getContext`, `setDraft`.
4. `src/content.js` and `src/content.css` — floating UI. Process reads context, builds the prompt and sends `{type: 'complete', system, user, effort}` to the worker. Fix sentence spacing on model output before preview and history, never on manual edits. Show timing and token counts only in the panel. Measure the API call in the worker through body read, not just headers.

`src/options.html` and `src/options.js` manage the key, templates and history. Checking the key saves it first and uses `complete` with effort `none`.

## Local data

Use only `chrome.storage.local`. Preserve existing data and key formats:

- `apiKey`, `lastTemplate` (ID), `lastTranslate` (boolean).
- `templates`: `{id, label, instruction, effort}[]`. Keep at least one valid template. Missing `globalInstruction` selects the default; an explicit empty string disables it.
- `history`: newest 100 successful panel runs, `{id, ts, template, draft, result}`. Store the template label, not its ID. Do not store chat context.
- Reset restores only `templates` and `globalInstruction`. Clearing history is separate.

## Regressions to avoid

- Keep fixed overlays on `document.body`; WhatsApp replaces its footer. Keep explicit colors, `all: initial` and `color-scheme: light` for dark themes.
- Keep `blockOutsideClicks()` on both overlays so YouTube notifications stay open. Re-find the composer before insertion and report a disconnected field.
- Await `setDraft` before closing the panel. Preserve line breaks and blank lines. Never retry a canceled `paste` or an edited field: sites can process paste asynchronously. Only replace the selection if paste was ignored.
- Keep `storageAvailable()` guards: old tabs can lose extension APIs after reload.
- Site markup varies. For context failures inspect the panel request with sample data and ask for sanitized DOM snippets. Check Telegram `/a/` vs `/k/`, WhatsApp role detection by bubble position, and YouTube notification scope separately.

## Verification

- Run `npm test` (Node 18+) and `node --check` on changed JS. Parse changed JSON. `src/test/prompt.test.js` tests only prompt and template logic via guarded CommonJS exports in those two scripts, not browser behavior.
- Open `src/test/insert.html` in Chromium for asynchronous paste, paragraph and undo checks. Expect `PASS`.
- In the owner's Chrome: reload the extension at `chrome://extensions`, refresh the site tab/PWA, verify the panel version. Report checks not run.
- Test affected paths: key check, templates/reset, empty draft, translation, request preview, errors retaining drafts, history save/clear. For DOM changes verify chat switching, private and group chats, dark mode, YouTube replies, multiline insertion without sending and Ctrl+Z.

