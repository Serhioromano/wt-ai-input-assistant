const keyInput = document.getElementById('key');
const statusEl = document.getElementById('status');

function setStatus(text, cls) {
  statusEl.textContent = text;
  statusEl.className = cls || '';
}

chrome.storage.local.get('apiKey').then(({ apiKey }) => {
  if (apiKey) keyInput.value = apiKey;
});

document.getElementById('save').addEventListener('click', async () => {
  const apiKey = keyInput.value.trim();
  await chrome.storage.local.set({ apiKey });
  setStatus(apiKey ? 'Ключ сохранён.' : 'Ключ очищен.', 'ok');
});

document.getElementById('test').addEventListener('click', async () => {
  const apiKey = keyInput.value.trim();
  await chrome.storage.local.set({ apiKey });
  setStatus('Проверяю…');
  try {
    const res = await chrome.runtime.sendMessage({
      type: 'complete',
      system: 'Отвечай одним словом.',
      user: 'Скажи «ок».'
    });
    if (!res || !res.ok) throw new Error(res ? res.error : 'NO_RESPONSE');
    setStatus('OK. Ответ модели: ' + res.text, 'ok');
  } catch (err) {
    setStatus('Ошибка: ' + (err.message || err), 'err');
  }
});
