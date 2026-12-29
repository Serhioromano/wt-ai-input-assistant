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

function textMatches(a, b) {
  const normalize = (s) => s.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').trim();
  return normalize(a) === normalize(b);
}

function selectAllIn(el) {
  el.focus();
  const sel = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(el);
  sel.removeAllRanges();
  sel.addRange(range);
}

async function insertDraft(composer, text) {
  const before = readDraft(composer);
  if (textMatches(before, text)) return true;

  // innerText экранирует разметку и превращает каждый перенос в <br>.
  const fragment = document.createElement('div');
  fragment.innerText = text;
  const html = fragment.innerHTML;
  const dt = new DataTransfer();
  dt.setData('text/plain', text);
  if (text.includes('\n')) dt.setData('text/html', html);

  selectAllIn(composer);
  const paste = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
  composer.dispatchEvent(paste);

  // Редактор может принять paste сейчас, а обновить поле позже.
  await new Promise(resolve => setTimeout(resolve, 150));
  if (!composer.isConnected) return false;
  const actual = readDraft(composer);
  if (paste.defaultPrevented || actual !== before) return textMatches(actual, text);

  // Только если сайт проигнорировал paste. Замена выделения за один шаг Ctrl+Z.
  if (document.activeElement !== composer) return false;
  selectAllIn(composer);
  document.execCommand('insertHTML', false, html);
  return composer.isConnected && textMatches(readDraft(composer), text);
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

// --- YouTube (комментарии под видео и в окне уведомлений) ---

function visibleAll(selectors) {
  const out = [];
  for (const sel of selectors) {
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && !out.includes(el)) out.push(el);
    }
  }
  return out;
}

const YouTubeAdapter = {
  _composer: null,

  findComposer() {
    const els = visibleAll([
      'ytd-commentbox #contenteditable-root',
      'ytd-commentbox div[contenteditable="true"]',
      'ytd-comment-dialog-renderer #contenteditable-root',
      'ytd-comment-simplebox-renderer div[contenteditable="true"]',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]'
    ]).filter((el) => !el.isContentEditable || el.closest('ytd-commentbox, ytd-comment-dialog-renderer, ytd-comment-simplebox-renderer') || el.getAttribute('role') === 'textbox');
    let composer = els.find((el) => el.contains(document.activeElement));
    if (!composer) composer = els[els.length - 1] || null;
    this._composer = composer;
    return composer;
  },

  getDraft: readDraft,
  setDraft: insertDraft,

  getContext() {
    const comp = this._composer || this.findComposer();
    let scope = comp && comp.closest(
      'ytd-comment-thread-renderer, ytd-notification-renderer, ytd-comment-renderer, ytd-comment-view-model, tp-yt-paper-dialog, ytd-multi-page-menu-renderer'
    );
    if (!scope) scope = document;
    const els = scope.querySelectorAll('#content-text, .content-text');
    const out = [];
    for (const el of els) {
      if (el.closest('ytd-commentbox, ytd-comment-dialog-renderer, ytd-comment-simplebox-renderer')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const text = (el.innerText || '').trim();
      if (!text) continue;
      out.push({ role: 'them', text });
    }
    return out.slice(-MAX_CONTEXT_MESSAGES);
  }
};

const IS_WHATSAPP = location.hostname === 'web.whatsapp.com';
const IS_YOUTUBE = location.hostname.endsWith('youtube.com');
const ADAPTER = IS_WHATSAPP ? WhatsAppAdapter : IS_YOUTUBE ? YouTubeAdapter : TelegramAdapter;
