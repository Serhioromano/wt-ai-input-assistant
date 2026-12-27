# AGENTS.md — контекст проекта AI Input Assistant

Краткий справочник для агента, который продолжает работу над репозиторием. Читай его первым.

## Что это

Расширение Chrome (Manifest V3) для WhatsApp Web (`web.whatsapp.com`) и Telegram Web (`web.telegram.org`). Добавляет кнопку **AI** возле поля ввода в чате; по клику открывается всплывающая панель: выбор шаблона обработки, черновик сообщения, галочка перевода на английский, кнопка «Обработать» → DeepSeek API → результат в textarea → «Вставить в поле» ввода мессенджера. Отправку сообщения делает только пользователь — расширение никогда не нажимает «Отправить».

Владелец проекта — русскоязычный пользователь; общение и UI — на русском. Ключ DeepSeek API он вводит сам в настройках.

## Жёсткие ограничения

- Только DeepSeek API, один провайдер, без абстракций и слоёв провайдеров.
- Модель зафиксирована: `deepseek-flash` (`background.js`, `MODEL`). Проверено по докам DeepSeek: `POST https://api.deepseek.com/chat/completions`, параметр `reasoning_effort` ∈ `none | low | high | max` (`none` выключает обдумывание).
- Без сборщика, без npm-зависимостей. Файлы расширения лежат в корне репозитория; Chrome грузит папку как unpacked.
- Content scripts — классические скрипты (не ES-модули), подключаются в порядке `templates.js`, `prompt.js`, `adapters.js`, `content.js`. Для Node-тестов в конце модулей есть guard `if (typeof module !== 'undefined') module.exports = ...`.
- Запрос к API идёт только из `background.js` (service worker): в MV3 cross-origin fetch из content script заблокирован; ключ не виден странице.
- Ключ и настройки — только в `chrome.storage.local`.
- При каждом изменении поднимать `"version"` в `manifest.json` (пользователь ориентируется по метке версии в панели; текущая 0.3.1).

## Файлы

| Файл | Назначение |
|---|---|
| `manifest.json` | MV3: permissions `storage`, host_permissions `https://api.deepseek.com/*`, content_scripts на 2 хоста, `options_ui`, action → открыть настройки. Без иконок. |
| `background.js` | `chrome.runtime.onMessage`: `complete` {system, user, effort} → fetch DeepSeek (temperature 0.3, max_tokens 1000, stream false, `reasoning_effort`, timeout 60с, `AbortSignal.timeout`) → `{ok, text}` / `{ok:false, error}`. Ошибки-коды: `NO_KEY`, `API <status>: ...`, `EMPTY_RESPONSE`. Также `open-options` и клик по action → `openOptionsPage()`. |
| `options.html/js` | Ключ API (сохранение + «Проверить ключ» через `complete` с effort `none`). Управление шаблонами: общее поле `globalInstruction`, строки шаблонов (название, инструкция, глубина `none/low/high/max`), добавить/удалить/сохранить/сбросить. |
| `templates.js` | `EFFORTS`, `TEMPLATES` (4 стандартных: `fix`, `edit`, `rewrite`, `rethink`), `DEFAULT_GLOBAL_INSTRUCTION` (пользовательский текст: вежливо/официально/коротко, без штампов ИИ, абзацы/списки/жирный, без приветствий и пожеланий, орфография/грамматика), `normalizeTemplates(raw)`, `normalizeGlobalInstruction(raw)`. |
| `prompt.js` | `formatContext(messages, limit=6000)` — последние сообщения с метками `Я:`/`Собеседник:`, обрезка по символам с конца; `buildMessages(template, draft, context, globalInstruction, translateToEnglish)` → `{system, user}`. Пустой черновик → «напиши ответ на последнее сообщение». |
| `adapters.js` | `WhatsAppAdapter` / `TelegramAdapter`: `findComposer`, `getDraft`, `setDraft` (focus + select all + `document.execCommand('insertText')`, фолбэк textContent+InputEvent), `getContext` (последние 15 сообщений). `ADAPTER` выбирается по `location.hostname`. **Все хрупкие селекторы — только здесь.** |
| `content.js` | UI: кнопка `#aia-btn` и панель `#aia-panel` в `document.body`; `MutationObserver` + resize/scroll + `setInterval(1000)` вызывают `ensureButton()`; позиционирование кнопки — fixed-оверлей над композером (`rect.top - 36`); панель позиционируется у кнопки; состояние; обработка ошибок; галочка перевода; `details.aia-debug` с точным запросом; метка версии `vX.Y.Z` внизу панели. |
| `content.css` | Полная изоляция от CSS мессенджеров: `all: initial` на `#aia-btn`/`#aia-panel`, `color-scheme: light`, явные фон/цвет/шрифт у всех элементов, включая `select option` и `textarea::placeholder`. |
| `test/prompt.test.js` | `node --test test/` — 12 тестов: шаблоны, нормализация, промпт, контекст, пустой черновик, translate-флаг. |
| `README.md` | Инструкция для пользователя: установка, настройки, использование. |

## Поток данных

1. `content.js` клик по `#aia-btn` → `openPanel()`: читает `chrome.storage.local` (`templates`, `lastTemplate`, `globalInstruction`, `lastTranslate`), заполняет select, берёт черновик через `ADAPTER.getDraft(composer)`.
2. «Обработать» → `ADAPTER.getContext()` (DOM мессенджера) → `buildMessages(...)` → `chrome.runtime.sendMessage({type:'complete', system, user, effort})` → `background.js` fetch → результат в textarea, `debugEl` показывает `system`/`user`/`reasoning_effort`.
3. «Вставить в поле» → `ADAPTER.setDraft(composer, text)`; панель закрывается. Отправку не делает.
4. `console.log('[AIA] context:', context)` — отладка сбора контекста.

## Ключи `chrome.storage.local`

- `apiKey` — ключ DeepSeek.
- `templates` — массив `{id, label, instruction, effort}`; если нет — стандартные из `templates.js` (через `normalizeTemplates`).
- `globalInstruction` — строка; если ключа нет — `DEFAULT_GLOBAL_INSTRUCTION`; пустая строка = не добавлять.
- `lastTemplate` — id последнего выбранного шаблона.
- `lastTranslate` — boolean галочки «Перевести на английский».

Хранилище переживает reload/обновление расширения; теряется только при удалении расширения или «Сбросить к стандартным». Любое обновление вкладки мессенджера после reload расширения обязательно (Chrome не может переинжектить content script).

## Важные решения и грабли (не повторять ошибки)

- **Кнопку нельзя вставлять в DOM мессенджера** (внутрь React-дерева): WhatsApp перерисовывает футер и выкидывает её. Поэтому кнопка и панель живут в `document.body` через `position: fixed` и перепозиционируются.
- **Осиротевший content script**: после reload расширения в старой вкладке `chrome.storage` = undefined (`TypeError: Cannot read properties of undefined (reading 'local')`). Защита — `storageAvailable()` в `content.js`: кнопка скрывается, запрос не отправляется, панель пишет «обновите страницу». Не убирать.
- **Тёмная тема WhatsApp**: нативные `select`/`textarea` наследуют тему и становятся белым на белом. Лечится `all: initial` + `color-scheme: light` + явные стили всего в `content.css`.
- **Контекст переписки** — эвристики, проверены не на всех сборках мессенджеров:
  - WhatsApp: `#main div.message-in, #main div.message-out`, текст — последний `span.selectable-text` внутри; композер — `#main footer div[contenteditable="true"][data-lexical-editor="true"]`, фолбэк `#main footer div[contenteditable="true"]`, `footer div[contenteditable="true"]`.
  - Telegram (Web A/K): композер — `.input-message-input[contenteditable="true"]`, `#editable-message-text`, `.message-input[contenteditable="true"]`, `div[contenteditable="true"][data-placeholder]`; сообщения — `.message-list-item, .Message, .bubble`, роль по `.own`/`.is-out`, текст из `.text-content, .message-text, .translatable-message, .message`. Версия Telegram у пользователя не зафиксирована — при поломке уточнить URL (`/a/` или `/k/`) и прислать DOM композера/сообщений.
- **Модель может возвращать markdown** (`**жирный**`) — в WhatsApp/Telegram вставляется как текст; в system убрано «без markdown», т.к. общая инструкция требует форматирование.
- **Кнопка «Проверить ключ»** шлёт `effort: 'none'`, чтобы ответ был быстрым.
- `normalizeTemplates` гарантирует хотя бы один шаблон и чинит effort/id; `normalizeGlobalInstruction` отличает «ключа нет» (→ default) от явной пустой строки (→ пусто).

## Проверка и тестирование

- `npm test` или `node --test test/` (Node 18+, у владельца Node 26). Синтаксис: `node --check <file>`, JSON — `node -e "JSON.parse(...)"`.
- Ручная проверка — только в Chrome владельца: `chrome://extensions` → «Обновить» → обновить вкладку/PWA мессенджера → кнопка AI → внизу панели версия `vX.Y.Z`.
- Чек-лист ручного прогона: ключ/«Проверить ключ»; все 4 шаблона; пустой черновик → ответ на последнее сообщение; галочка перевода; контекст виден в «Показать запрос к модели»; «Вставить в поле» не отправляет; Ctrl+Z отменяет; личка и группа; ошибки (неверный ключ, нет сети) не теряют черновик; переключение чатов; тёмная тема WhatsApp.

## Открытые вопросы / возможные доработки

- Селекторы Telegram под конкретную версию (`/a/` или `/k/`) — при проблемах с контекстом закрепить.
- Экспорт/бэкап настроек (шаблоны + ключ) в файл не делались.
- Автопереподключение content script без обновления вкладки невозможно средствами Chrome.
