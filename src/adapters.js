// Адаптеры DOM мессенджеров. Все хрупкие селекторы живут только здесь.

const MAX_CONTEXT_MESSAGES = 15;

function firstVisible(selectors) {
  for (const sel of selectors) {
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return null;
}

function insertDraft(composer, text) {
  composer.focus();
  const sel = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(composer);
  sel.removeAllRanges();
  sel.addRange(range);
  if (document.execCommand('insertText', false, text)) return;
  // Фолбэк: прямое присвоение + событие input
  composer.textContent = text;
  composer.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
}

function readDraft(composer) {
  return (composer.innerText || '').replace(/\u200b/g, '').trim();
}

// --- WhatsApp Web ---

// WhatsApp Web (2026): классы message-in/message-out удалены; сообщения — div[data-id],
// направление по геометрии: исходящие прижаты вправо в колонке #main.
function whatsAppRole(el, mainRect) {
  if (el.classList.contains('message-out')) return 'me';
  if (el.classList.contains('message-in')) return 'them';
  const r = el.getBoundingClientRect();
  const rightGap = mainRect.right - r.right;
  const leftGap = r.left - mainRect.left;
  if (Math.abs(rightGap - leftGap) < 2) return (r.left + r.right) / 2 > (mainRect.left + mainRect.right) / 2 ? 'me' : 'them';
  return rightGap < leftGap ? 'me' : 'them';
}

const WhatsAppAdapter = {
  findComposer() {
    return firstVisible([
      '#main footer div[contenteditable="true"][data-lexical-editor="true"]',
      '#main footer div[contenteditable="true"]',
      'footer div[contenteditable="true"]'
    ]);
  },

  getDraft: readDraft,
  setDraft: insertDraft,

  getContext() {
    const main = document.querySelector('#main');
    if (!main) return [];
    const mainRect = main.getBoundingClientRect();
    let els = Array.from(main.querySelectorAll('div[data-id]')).filter(
      (el) => !el.querySelector('div[data-id]') && el.getBoundingClientRect().height > 0
    );
    if (!els.length) els = Array.from(main.querySelectorAll('div.message-in, div.message-out'));
    const out = [];
    for (const el of els) {
      const nodes = el.querySelectorAll('span.selectable-text');
      const text = nodes.length ? (nodes[nodes.length - 1].innerText || '').trim() : '';
      if (!text) continue;
      out.push({ role: whatsAppRole(el, mainRect), text });
    }
    return out.slice(-MAX_CONTEXT_MESSAGES);
  }
};

// --- Telegram Web (A и K) ---

function telegramRole(el) {
  if (el.closest('.own') || el.classList.contains('own')) return 'me';
  if (el.closest('.is-out') || el.classList.contains('is-out')) return 'me';
  return 'them';
}

const TelegramAdapter = {
  findComposer() {
    return firstVisible([
      '.input-message-input[contenteditable="true"]',
      '#editable-message-text',
      '.message-input[contenteditable="true"]',
      'div[contenteditable="true"][data-placeholder]'
    ]);
  },

  getDraft: readDraft,
  setDraft: insertDraft,

  getContext() {
    const out = [];
    const els = document.querySelectorAll('.message-list-item, .Message, .bubble');
    for (const el of els) {
      const textEl = el.querySelector('.text-content, .message-text, .translatable-message, .message');
      const text = textEl ? (textEl.innerText || '').trim() : '';
      if (!text) continue;
      out.push({ role: telegramRole(el), text });
    }
    return out.slice(-MAX_CONTEXT_MESSAGES);
  }
};

const IS_WHATSAPP = location.hostname === 'web.whatsapp.com';
const ADAPTER = IS_WHATSAPP ? WhatsAppAdapter : TelegramAdapter;
