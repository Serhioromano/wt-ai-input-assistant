const keyInput = document.getElementById('key');
const statusEl = document.getElementById('status');
const listEl = document.getElementById('templates');
const tplStatusEl = document.getElementById('tplStatus');
const globalEl = document.getElementById('global');

function setStatus(el, text, cls) {
  el.textContent = text;
  el.className = cls || '';
}

// --- Ключ ---

chrome.storage.local.get('apiKey').then(({ apiKey }) => {
  if (apiKey) keyInput.value = apiKey;
});

document.getElementById('save').addEventListener('click', async () => {
  const apiKey = keyInput.value.trim();
  await chrome.storage.local.set({ apiKey });
  setStatus(statusEl, apiKey ? 'Ключ сохранён.' : 'Ключ очищен.', 'ok');
});

document.getElementById('test').addEventListener('click', async () => {
  const apiKey = keyInput.value.trim();
  await chrome.storage.local.set({ apiKey });
  setStatus(statusEl, 'Проверяю…');
  try {
    const res = await chrome.runtime.sendMessage({
      type: 'complete',
      system: 'Отвечай одним словом.',
      user: 'Скажи «ок».',
      effort: 'none'
    });
    if (!res || !res.ok) throw new Error(res ? res.error : 'NO_RESPONSE');
    setStatus(statusEl, 'OK. Ответ модели: ' + res.text, 'ok');
  } catch (err) {
    setStatus(statusEl, 'Ошибка: ' + (err.message || err), 'err');
  }
});

// --- Шаблоны ---

function addRow(tpl) {
  const row = document.createElement('div');
  row.className = 'tpl';
  row.dataset.id = tpl.id || '';

  const head = document.createElement('div');
  head.className = 'tpl-head';
  const labelInput = document.createElement('input');
  labelInput.type = 'text';
  labelInput.placeholder = 'Название';
  labelInput.value = tpl.label || '';
  labelInput.className = 'tpl-label';

  const effortSelect = document.createElement('select');
  effortSelect.className = 'tpl-effort';
  for (const e of EFFORTS) {
    const o = document.createElement('option');
    o.value = e.id;
    o.textContent = e.label;
    effortSelect.appendChild(o);
  }
  effortSelect.value = EFFORTS.some((e) => e.id === tpl.effort) ? tpl.effort : 'low';
  head.append(labelInput, effortSelect);

  const instruction = document.createElement('textarea');
  instruction.className = 'tpl-instruction';
  instruction.placeholder = 'Текст инструкции для модели';
  instruction.value = tpl.instruction || '';

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'del';
  del.textContent = 'Удалить';
  del.addEventListener('click', () => row.remove());

  row.append(head, instruction, del);
  listEl.appendChild(row);
}

function readRows() {
  const out = [];
  for (const row of listEl.querySelectorAll('.tpl')) {
    out.push({
      id: row.dataset.id || '',
      label: row.querySelector('.tpl-label').value.trim(),
      effort: row.querySelector('.tpl-effort').value,
      instruction: row.querySelector('.tpl-instruction').value.trim()
    });
  }
  return out;
}

function renderTemplates(templates) {
  listEl.textContent = '';
  for (const t of templates) addRow(t);
}

chrome.storage.local.get(['templates', 'globalInstruction']).then((stored) => {
  renderTemplates(normalizeTemplates(stored.templates));
  globalEl.value = normalizeGlobalInstruction(stored.globalInstruction);
});

document.getElementById('addTpl').addEventListener('click', () => {
  addRow({ id: 't' + Date.now().toString(36), label: '', effort: 'low', instruction: '' });
});

document.getElementById('saveTpl').addEventListener('click', async () => {
  const rows = readRows();
  const bad = rows.findIndex((r) => !r.label || !r.instruction);
  if (bad !== -1) {
    setStatus(tplStatusEl, `Заполните название и инструкцию (строка ${bad + 1}).`, 'err');
    return;
  }
  if (!rows.length) {
    setStatus(tplStatusEl, 'Нужен хотя бы один шаблон.', 'err');
    return;
  }
  const templates = normalizeTemplates(rows);
  const globalInstruction = normalizeGlobalInstruction(globalEl.value);
  await chrome.storage.local.set({ templates, globalInstruction });
  renderTemplates(templates);
  globalEl.value = globalInstruction;
  setStatus(tplStatusEl, 'Шаблоны сохранены.', 'ok');
});

document.getElementById('resetTpl').addEventListener('click', async () => {
  const templates = normalizeTemplates(TEMPLATES);
  const globalInstruction = DEFAULT_GLOBAL_INSTRUCTION;
  await chrome.storage.local.set({ templates, globalInstruction });
  renderTemplates(templates);
  globalEl.value = globalInstruction;
  setStatus(tplStatusEl, 'Сброшено к стандартным шаблонам.', 'ok');
});

// --- История обработки ---

const historyEl = document.getElementById('history');
const histStatusEl = document.getElementById('histStatus');

function renderHistory(list) {
  historyEl.textContent = '';
  if (!Array.isArray(list) || !list.length) {
    const p = document.createElement('p');
    p.textContent = 'История пуста.';
    historyEl.appendChild(p);
    return;
  }
  for (const item of list) {
    const box = document.createElement('div');
    box.className = 'hist';

    const meta = document.createElement('div');
    meta.className = 'hist-meta';
    const d = new Date(item.ts || 0);
    meta.textContent = (isNaN(d) ? '' : d.toLocaleString() + ' · ') + (item.template || '');

    const l1 = document.createElement('div');
    l1.className = 'hist-label';
    l1.textContent = 'Было:';
    const pre1 = document.createElement('pre');
    pre1.textContent = item.draft || '—';

    const l2 = document.createElement('div');
    l2.className = 'hist-label';
    l2.textContent = 'Стало:';
    const pre2 = document.createElement('pre');
    pre2.textContent = item.result || '';

    box.append(meta, l1, pre1, l2, pre2);
    historyEl.appendChild(box);
  }
}

function loadHistory() {
  chrome.storage.local.get('history').then(({ history }) => renderHistory(history));
}

loadHistory();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.history) renderHistory(changes.history.newValue);
});

document.getElementById('clearHistory').addEventListener('click', async () => {
  await chrome.storage.local.set({ history: [] });
  renderHistory([]);
  setStatus(histStatusEl, 'История очищена.', 'ok');
});
