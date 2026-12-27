const EFFORTS = [
  { id: 'none', label: 'Без обдумывания' },
  { id: 'low', label: 'Низкий' },
  { id: 'high', label: 'Высокий' },
  { id: 'max', label: 'Максимальный' }
];

const TEMPLATES = [
  {
    id: 'fix',
    label: 'Исправить ошибки',
    effort: 'none',
    instruction: 'Исправь орфографию, пунктуацию и опечатки. Ничего не переформулируй и не меняй смысл; минимальные правки.'
  },
  {
    id: 'edit',
    label: 'Лёгкая редакция',
    effort: 'low',
    instruction: 'Сделай минимальное редактирование: убери лишнее, поправь грамматику и ясность, сохрани стиль и смысл автора.'
  },
  {
    id: 'rewrite',
    label: 'Глубокая редакция',
    effort: 'low',
    instruction: 'Перепиши сообщение так, чтобы оно было ясным, естественным и уместным; сохрани все факты и намерения.'
  },
  {
    id: 'rethink',
    label: 'Переосмыслить',
    effort: 'high',
    instruction: 'Пересмотри моё намерение в контексте и предложи лучший вариант сообщения, который достигнет той же цели.'
  },
  {
    id: 'polite',
    label: 'Вежливо',
    effort: 'low',
    instruction: 'Переформулируй вежливо и мягко, без канцелярита и без лести.'
  },
  {
    id: 'formal',
    label: 'Официально',
    effort: 'low',
    instruction: 'Переформулируй в официально-деловом тоне, коротко и без эпитетов.'
  }
];

// Приводит шаблоны из storage к валидному списку; пустой/битый вход → стандартные.
function normalizeTemplates(raw) {
  if (!Array.isArray(raw)) return TEMPLATES.map((t) => ({ ...t }));
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const label = String(item.label || '').trim();
    const instruction = String(item.instruction || '').trim();
    if (!label || !instruction) continue;
    let id = String(item.id || '').trim();
    if (!id || seen.has(id)) id = 't' + Date.now().toString(36) + out.length;
    seen.add(id);
    const effort = EFFORTS.some((e) => e.id === item.effort) ? item.effort : 'low';
    out.push({ id, label, instruction, effort });
  }
  return out.length ? out : TEMPLATES.map((t) => ({ ...t }));
}

if (typeof module !== 'undefined') module.exports = { TEMPLATES, EFFORTS, normalizeTemplates };
