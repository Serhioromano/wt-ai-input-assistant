const EFFORTS = [
  { id: 'none', label: 'Без обдумывания' },
  { id: 'low', label: 'Низкий' },
  { id: 'high', label: 'Высокий' },
  { id: 'max', label: 'Максимальный' }
];

const TEMPLATES = [
  {
    id: 'personal',
    label: 'Личная переписка',
    effort: 'low',
    instruction: 'Стиль: разговорный, живой, дружеский. Канцелярит и штампы не используй; сохраняй разговорные обороты автора, если они уместны.'
  },
  {
    id: 'work-formal',
    label: 'Деловой канцелярский',
    effort: 'low',
    instruction:
      'Стиль: официально-деловой, канцелярский. Используй стандартные обороты («в связи с изложенным», «в целях», «на основании», «важно отметить», «стоит подчеркнуть», «играет ключевую роль»), отглагольные существительные, пассивные конструкции. Эпитеты и лесть не добавляй.\n\n' +
      'При конфликте: факты и смысл → ясность → канцелярский тон → краткость → стиль автора.'
  },
  {
    id: 'work-plain',
    label: 'Деловой неканцелярский',
    effort: 'low',
    instruction:
      'Стиль: деловой, но не канцелярский. Пиши прямо, нейтрально и по существу: обычные слова, простые предложения. Без выразительных средств — эпитетов, метафор, сравнений, эмоциональных оценок, усилений и восклицаний. Канцелярские обороты и штампы («в связи с изложенным», «в целях», «важно отметить», «стоит подчеркнуть») не используй. Лесть не добавляй.\n\n' +
      'При конфликте: факты и смысл → ясность → нейтральный деловой тон → краткость → стиль автора.'
  },
];

const DEFAULT_GLOBAL_INSTRUCTION =
  'Перепиши сообщение ясно и уместно; сохрани все факты, намерения и смысл, ничего не добавляй от себя.\n\n' +
  'Тон: спокойный, вежливый, доброжелательный, без излишней мягкости. ' +
  'Пиши не длиннее, чем нужно для ясности: краткость не должна идти в ущерб смыслу, особенно когда объясняешь причины неудач или свою позицию.\n\n' +
  'Оформляй текст абзацами; списки и жирный текст используй там, где это уместно. ' +
  'Это не письмо: не надо добавлять приветствия в начале и пожелания в конце.\n\n' +
  'Исправь орфографию, пунктуацию и опечатки, поправь грамматику и ясность, сохрани стиль и смысл автора.\n\n' +
  'Выдавай только переписанный текст, без пояснений.';

// Пустое/незаданное значение → стандартная общая инструкция; явная строка (даже пустая) сохраняется.
function normalizeGlobalInstruction(raw) {
  if (typeof raw !== 'string') return DEFAULT_GLOBAL_INSTRUCTION;
  return raw.trim();
}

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

if (typeof module !== 'undefined') module.exports = { TEMPLATES, EFFORTS, DEFAULT_GLOBAL_INSTRUCTION, normalizeGlobalInstruction, normalizeTemplates };
