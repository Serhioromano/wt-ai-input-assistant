const API_URL = 'https://api.deepseek.com/chat/completions';
const MODEL = 'deepseek-flash';

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'complete') {
    complete(msg.system, msg.user, msg.effort)
      .then((text) => sendResponse({ ok: true, text }))
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
    return true;
  }
  if (msg && msg.type === 'open-options') {
    chrome.runtime.openOptionsPage();
  }
});

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

async function complete(system, user, effort) {
  const { apiKey } = await chrome.storage.local.get('apiKey');
  if (!apiKey) throw new Error('NO_KEY');

  const allowed = ['none', 'low', 'high', 'max'];
  const body = {
    model: MODEL,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user }
    ],
    reasoning_effort: allowed.includes(effort) ? effort : 'high',
    temperature: 0.3,
    max_tokens: 1000,
    stream: false
  };

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + apiKey
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000)
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error('API ' + res.status + ': ' + body.slice(0, 200));
  }

  const data = await res.json();
  const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!text || !text.trim()) throw new Error('EMPTY_RESPONSE');
  return text.trim();
}
