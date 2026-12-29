const API_URL = 'https://api.deepseek.com/chat/completions';
const MODEL = 'deepseek-flash';

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'complete') {
    const stats = {};
    complete(msg.system, msg.user, msg.effort, stats)
      .then((text) => sendResponse({ ok: true, text, stats }))
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err), stats }));
    return true;
  }
  if (msg && msg.type === 'open-options') {
    chrome.runtime.openOptionsPage();
  }
});

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

async function complete(system, user, effort, stats) {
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
    // Reasoning tokens count toward max_tokens; 1000 left content empty at higher effort.
    max_tokens: 16384,
    stream: false
  };

  const request = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + apiKey
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000)
  };

  let data;
  const started = performance.now();
  try {
    const res = await fetch(API_URL, request);
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error('API ' + res.status + ': ' + detail.slice(0, 200));
    }
    data = await res.json();
  } finally {
    // DeepSeek может вернуть заголовки раньше, чем будет готов сам ответ.
    stats.apiMs = performance.now() - started;
  }
  stats.input = data?.usage?.prompt_tokens;
  stats.output = data?.usage?.completion_tokens;
  stats.reasoning = data?.usage?.completion_tokens_details?.reasoning_tokens;
  const choice = data && data.choices && data.choices[0];
  const text = choice && choice.message && choice.message.content;
  if (!text || !text.trim()) {
    const reason = choice && choice.finish_reason ? ' (finish_reason=' + choice.finish_reason + ')' : '';
    throw new Error('EMPTY_RESPONSE' + reason);
  }
  return text.trim();
}
