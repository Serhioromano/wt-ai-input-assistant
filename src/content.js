(function () {
  let composer = null;
  let btn = null;
  let panel = null;
  let select = null;
  let textarea = null;
  let runBtn = null;
  let insertBtn = null;
  let statusEl = null;
  let statsEl = null;
  let busy = false;
  let translateEl = null;
  let debugEl = null;

  // После обновления/перезагрузки расширения старый content script теряет chrome.storage.
  function storageAvailable() {
    try { return !!(chrome && chrome.storage && chrome.storage.local); } catch (e) { return false; }
  }
  let templates = TEMPLATES;
  let globalInstruction = DEFAULT_GLOBAL_INSTRUCTION;

  // Клики в нашей панели не должны считаться «кликом снаружи» и закрывать попапы YouTube.
  const BLOCKED_EVENTS = ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'touchstart', 'contextmenu'];
  function blockOutsideClicks(el) {
    for (const ev of BLOCKED_EVENTS) el.addEventListener(ev, (e) => e.stopPropagation());
  }

  function ensureButton() {
    if (!storageAvailable()) {
      if (btn) btn.hidden = true;
      return;
    }
    const c = ADAPTER.findComposer();
    composer = c;
    if (!c) {
      if (btn) btn.hidden = true;
      return;
    }
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'aia-btn';
      btn.type = 'button';
      btn.title = 'AI-ассистент v' + (chrome.runtime && chrome.runtime.getManifest ? chrome.runtime.getManifest().version : '?');
      btn.textContent = 'AI';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openPanel();
      });
      blockOutsideClicks(btn);
      // Кнопка живёт вне React-дерева мессенджера: позиционируем fixed по композеру.
      document.body.appendChild(btn);
    }
    btn.hidden = false;
    const r = c.getBoundingClientRect();
    const size = 32;
    const left = Math.max(4, Math.min(r.left, window.innerWidth - size - 4));
    const top = Math.max(4, r.top - size - 4);
    btn.style.left = left + 'px';
    btn.style.top = top + 'px';
  }

  function buildPanel() {
    panel = document.createElement('div');
    panel.id = 'aia-panel';
    panel.hidden = true;
    panel.innerHTML =
      '<select></select>' +
      '<textarea placeholder="Ваш текст (или оставьте пустым — напишет ответ)"></textarea>' +
      '<label class="aia-en"><input type="checkbox"> Перевести на английский</label>' +
      '<div class="aia-actions">' +
      '<button type="button" class="aia-primary" data-act="run">Обработать</button>' +
      '<button type="button" data-act="insert" disabled>Вставить в поле</button>' +
      '<button type="button" data-act="close">Закрыть</button>' +
      '</div>' +
      '<div class="aia-status"></div>' +
      '<details class="aia-debug"><summary>Показать запрос к модели</summary><pre></pre></details>' +
      '<details class="aia-debug aia-stats"><summary>Статистика обработки</summary><pre></pre></details>' +
      '<div class="aia-ver"></div>';
    document.body.appendChild(panel);
    blockOutsideClicks(panel);

    select = panel.querySelector('select');
    textarea = panel.querySelector('textarea');
    runBtn = panel.querySelector('[data-act="run"]');
    insertBtn = panel.querySelector('[data-act="insert"]');
    statusEl = panel.querySelector('.aia-status');
    translateEl = panel.querySelector('.aia-en input');
    debugEl = panel.querySelector('.aia-debug pre');
    statsEl = panel.querySelector('.aia-stats pre');
    for (const details of panel.querySelectorAll('details')) details.addEventListener('toggle', positionPanel);
    var ver = '?';
    try { ver = chrome.runtime.getManifest().version; } catch (e) {}
    panel.querySelector('.aia-ver').textContent = 'AI Input Assistant v' + ver;

    translateEl.addEventListener('change', () => {
      if (storageAvailable()) chrome.storage.local.set({ lastTranslate: translateEl.checked });
    });

    select.addEventListener('change', () => {
      if (storageAvailable()) chrome.storage.local.set({ lastTemplate: select.value });
    });

    panel.querySelector('[data-act="close"]').addEventListener('click', closePanel);
    insertBtn.addEventListener('click', doInsert);
    runBtn.addEventListener('click', doRun);
    textarea.addEventListener('input', () => {
      insertBtn.disabled = busy || !textarea.value.trim();
    });
    panel.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closePanel();
      e.stopPropagation();
    });
  }

  async function openPanel() {
    if (busy) return;
    if (!composer) ensureButton();
    if (!composer) return;
    if (!panel) buildPanel();

    const stored = storageAvailable()
      ? await chrome.storage.local.get(['templates', 'lastTemplate', 'globalInstruction', 'lastTranslate'])
      : {};
    translateEl.checked = !!stored.lastTranslate;
    debugEl.textContent = '';
    statsEl.textContent = 'Статистика появится после обработки.';
    for (const details of panel.querySelectorAll('details')) details.open = false;
    templates = normalizeTemplates(stored.templates);
    globalInstruction = normalizeGlobalInstruction(stored.globalInstruction);
    select.textContent = '';
    for (const t of templates) {
      const o = document.createElement('option');
      o.value = t.id;
      o.textContent = t.label;
      select.appendChild(o);
    }
    select.value = templates.some((t) => t.id === stored.lastTemplate) ? stored.lastTemplate : templates[0].id;

    textarea.value = ADAPTER.getDraft(composer);
    insertBtn.disabled = !textarea.value.trim();
    setStatus('');
    panel.hidden = false;
    positionPanel();
    textarea.focus();
  }

  function closePanel() {
    if (panel) panel.hidden = true;
  }

  function positionPanel() {
    if (!panel || !btn) return;
    const r = btn.getBoundingClientRect();
    const pw = panel.offsetWidth;
    const ph = panel.offsetHeight;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - pw - 8));
    let top = r.top - ph - 8;
    if (top < 8) top = Math.min(r.bottom + 8, window.innerHeight - ph - 8);
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
  }

  function setStatus(text, isError, withSettingsLink) {
    statusEl.textContent = text || '';
    statusEl.className = 'aia-status' + (isError ? ' aia-error' : '');
    if (withSettingsLink) {
      const a = document.createElement('a');
      a.textContent = 'Открыть настройки';
      a.addEventListener('click', () => {
        if (storageAvailable()) chrome.runtime.sendMessage({ type: 'open-options' });
      });
      statusEl.append(' ');
      statusEl.appendChild(a);
    }
  }

  function setBusy(action) {
    busy = !!action;
    runBtn.disabled = busy;
    insertBtn.disabled = busy || !textarea.value.trim();
    textarea.readOnly = action === 'insert';
    runBtn.textContent = action === 'run' ? 'Обрабатываю…' : 'Обработать';
    insertBtn.textContent = action === 'insert' ? 'Вставляю…' : 'Вставить в поле';
  }

  function showStats(start, collected, sent, received, stats = {}) {
    const end = performance.now();
    const seconds = (ms) => (ms / 1000).toFixed(3).replace('.', ',') + ' с';
    const wait = received - sent;
    const lines = [
      'Сбор контекста: ' + seconds(collected - start),
      'Подготовка запроса: ' + seconds(sent - collected),
      'DeepSeek и сеть: ' + (stats.apiMs == null ? '—' : seconds(stats.apiMs)),
      'Фоновый скрипт и связь: ' + seconds(Math.max(0, wait - (stats.apiMs ?? 0))),
      'Обработка ответа: ' + seconds(end - received),
      'Всего: ' + seconds(end - start),
      '',
      'Входных токенов: ' + (stats.input ?? '—'),
      'Выходных токенов: ' + (stats.output ?? '—'),
      'Из них на обдумывание: ' + (stats.reasoning ?? '—')
    ];
    statsEl.textContent = lines.join('\n');
  }

  async function doRun() {
    if (busy) return;
    if (!storageAvailable()) {
      setStatus('Расширение обновилось. Обновите страницу (F5) и попробуйте снова.', true, false);
      return;
    }
    const tpl = templates.find((t) => t.id === select.value) || templates[0];
    const draft = textarea.value;
    const start = performance.now();
    const context = ADAPTER.getContext();
    const collected = performance.now();
    const { system, user } = buildMessages(tpl, draft, context, globalInstruction, translateEl.checked);
    debugEl.textContent =
      (context.length ? '' : '=== контекст переписки не найден (селекторы не сработали) ===\n\n') +
      '=== system ===\n' + system +
      '\n\n=== user ===\n' + user +
      '\n\n=== reasoning_effort ===\n' + tpl.effort;

    setBusy('run');
    setStatus('Запрос к DeepSeek…');
    statsEl.textContent = 'Идёт обработка…';
    const sent = performance.now();
    let res, received;
    try {
      res = await chrome.runtime.sendMessage({ type: 'complete', system, user, effort: tpl.effort });
      received = performance.now();
      if (!res || !res.ok) throw new Error(res ? res.error : 'NO_RESPONSE');
      textarea.value = fixSentenceSpacing(res.text);
      saveHistory(tpl, draft, textarea.value);
      setStatus('Готово. Можно поправить и вставить в поле.');
    } catch (err) {
      const msg = err.message || String(err);
      if (msg === 'NO_KEY') {
        setStatus('API-ключ DeepSeek не задан.', true, true);
      } else if (msg.includes('401')) {
        setStatus('Неверный API-ключ (401).', true, true);
      } else if (msg.includes('429')) {
        setStatus('Лимит запросов DeepSeek (429). Попробуйте позже.', true, false);
      } else if (msg.includes('EMPTY_RESPONSE')) {
        setStatus('Модель вернула пустой ответ.', true, false);
      } else {
        setStatus('Ошибка: ' + msg, true, false);
      }
    } finally {
      setBusy();
      showStats(start, collected, sent, received ?? performance.now(), res?.stats);
      positionPanel();
    }
  }

  async function doInsert() {
    if (busy || panel.hidden) return;
    const c = ADAPTER.findComposer() || composer;
    if (!c || !c.isConnected) {
      setStatus('Поле ввода не найдено — откройте ответ снова.', true, false);
      return;
    }
    const text = textarea.value.trim();
    if (!text) return;
    setBusy('insert');
    try {
      if (await ADAPTER.setDraft(c, text)) return closePanel();
    } catch {
      // Сайт может заблокировать вставку.
    } finally {
      setBusy();
    }
    setStatus('Проверьте текст и абзацы в поле. Если они отличаются, замените содержимое поля вручную, скопировав текст из панели.', true, false);
  }

  function saveHistory(tpl, draft, result) {
    chrome.storage.local.get('history').then(({ history }) => {
      const list = Array.isArray(history) ? history : [];
      list.unshift({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        ts: Date.now(),
        template: tpl.label,
        draft: draft.trim(),
        result
      });
      chrome.storage.local.set({ history: list.slice(0, 100) });
    }).catch(() => {});
  }

  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      ensureButton();
      if (panel && !panel.hidden) positionPanel();
    });
  }

  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', schedule);
  window.addEventListener('scroll', schedule, true);
  setInterval(ensureButton, 1000);
  schedule();
})();
