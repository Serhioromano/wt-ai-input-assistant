const MAX_CONTEXT_CHARS = 6000;

function formatContext(messages, limit = MAX_CONTEXT_CHARS) {
  if (!messages || !messages.length) return '';
  const lines = [];
  let total = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    const text = String(m.text || '').trim();
    if (!text) continue;
    const label = m.role === 'me' ? 'Я: ' : 'Собеседник: ';
    const line = label + text;
    const size = line.length + (lines.length ? 1 : 0); // Разделитель между сообщениями.
    if (total + size > limit) {
      if (lines.length) break;
      // Если даже последнее сообщение не помещается, оставляем его конец.
      const prefix = label + '…';
      if (limit <= prefix.length) return '';
      const tail = text.slice(prefix.length - limit).replace(/^[\uDC00-\uDFFF]/, '');
      return tail ? prefix + tail : '';
    }
    lines.push(line);
    total += size;
  }
  return lines.reverse().join('\n');
}

// Исправляем только явные стыки предложений в ответе модели, до ручных правок.
function fixSentenceSpacing(text) {
  return text.replace(/\S+/gu, (word) => {
    if (/[@/:`\\]|^www\./i.test(word)) return word;
    return word.replace(/(\p{L}\p{Ll}\.)\u200b*(?=[А-ЯЁ][а-яё]|[A-Z][a-z]{3}|[А-ЯЁI]$)/gu, '$1 ');
  });
}

function buildMessages(template, draft, context, globalInstruction, translateToEnglish) {
  let system =
    'Ты помогаешь редактировать сообщения в переписке. ' +
    'Верни ТОЛЬКО готовый текст сообщения, без пояснений и кавычек. ' +
    'Между предложениями оставляй пробел даже если после предложения перенос строки. ' +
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

if (typeof module !== 'undefined') module.exports = { buildMessages, formatContext, fixSentenceSpacing, MAX_CONTEXT_CHARS };
