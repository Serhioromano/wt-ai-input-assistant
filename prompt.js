const MAX_CONTEXT_CHARS = 6000;

function formatContext(messages, limit) {
  if (!messages || !messages.length) return '';
  const max = limit || MAX_CONTEXT_CHARS;
  const lines = [];
  let total = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    const text = String(m.text || '').trim();
    if (!text) continue;
    const line = (m.role === 'me' ? 'Я: ' : 'Собеседник: ') + text;
    if (total + line.length > max) break;
    lines.push(line);
    total += line.length;
  }
  return lines.reverse().join('\n');
}

function buildMessages(template, draft, context, globalInstruction, translateToEnglish) {
  let system =
    'Ты помогаешь редактировать сообщения в переписке. ' +
    'Верни ТОЛЬКО готовый текст сообщения, без пояснений и кавычек. ' +
    'Инструкция: ' + template.instruction;
  const global = String(globalInstruction || '').trim();
  if (global) system += '\n\nОбщие правила для любого шаблона: ' + global;
  if (translateToEnglish) system += '\n\nГотовое сообщение напиши на английском языке (переведи результат).';

  const ctx = formatContext(context);
  let user = '';
  if (ctx) user += 'Контекст переписки (для понимания):\n' + ctx + '\n\n';
  if (String(draft || '').trim()) {
    user += 'Моё сообщение (черновик):\n' + draft.trim();
  } else {
    user += 'Черновик пуст. Напиши ответ на последнее сообщение собеседника по контексту переписки.';
  }
  return { system, user };
}

if (typeof module !== 'undefined') module.exports = { buildMessages, formatContext, MAX_CONTEXT_CHARS };
