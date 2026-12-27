const test = require('node:test');
const assert = require('node:assert/strict');
const { TEMPLATES, EFFORTS, normalizeTemplates } = require('../templates.js');
const { buildMessages, formatContext, MAX_CONTEXT_CHARS } = require('../prompt.js');

const tpl = TEMPLATES.find((t) => t.id === 'polite');

test('template list has 6 unique templates', () => {
  assert.equal(TEMPLATES.length, 6);
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, 6);
  for (const t of TEMPLATES) {
    assert.ok(t.label && t.instruction);
  }
});

test('templates have valid effort values', () => {
  for (const t of TEMPLATES) {
    assert.ok(EFFORTS.some((e) => e.id === t.effort), t.id);
  }
});

test('normalizeTemplates: invalid input falls back to defaults', () => {
  assert.equal(normalizeTemplates(null).length, TEMPLATES.length);
  assert.equal(normalizeTemplates([]).length, TEMPLATES.length);
});

test('normalizeTemplates: filters empty rows, fixes effort, dedupes ids', () => {
  const res = normalizeTemplates([
    { id: 'a', label: 'Раз', instruction: 'Инстр 1', effort: 'max' },
    { id: 'a', label: 'Два', instruction: 'Инстр 2', effort: 'bogus' },
    { id: 'b', label: '', instruction: 'нет названия', effort: 'low' },
    { id: 'c', label: 'Три', instruction: '  ', effort: 'low' }
  ]);
  assert.equal(res.length, 2);
  assert.equal(res[0].id, 'a');
  assert.notEqual(res[1].id, 'a');
  assert.equal(res[1].effort, 'low');
});

test('system prompt includes template instruction', () => {
  const { system } = buildMessages(tpl, 'привет', []);
  assert.ok(system.includes(tpl.instruction));
  assert.ok(system.includes('ТОЛЬКО готовый текст'));
});

test('draft is included, context labels are correct', () => {
  const { user } = buildMessages(tpl, '  хочу встретиться  ', [
    { role: 'them', text: 'Когда пойдём?' },
    { role: 'me', text: 'Наверно завтра' }
  ]);
  assert.ok(user.includes('Я: Наверно завтра'));
  assert.ok(user.includes('Собеседник: Когда пойдём?'));
  assert.ok(user.includes('хочу встретиться'));
  assert.ok(user.indexOf('Собеседник: Когда пойдём?') < user.indexOf('Я: Наверно завтра'));
});

test('empty draft asks for a reply', () => {
  const { user } = buildMessages(tpl, '', [{ role: 'them', text: 'Ты тут?' }]);
  assert.ok(user.includes('Черновик пуст'));
  assert.ok(user.includes('Собеседник: Ты тут?'));
});

test('no context omits context header', () => {
  const { user } = buildMessages(tpl, 'тест', []);
  assert.ok(!user.includes('Контекст переписки'));
});

test('context is truncated to char limit keeping newest messages', () => {
  const msgs = [];
  for (let i = 0; i < 50; i++) msgs.push({ role: i % 2 ? 'me' : 'them', text: 'x'.repeat(200) + i });
  const ctx = formatContext(msgs);
  assert.ok(ctx.length <= MAX_CONTEXT_CHARS);
  assert.ok(ctx.includes('x'.repeat(200) + '49'));
  assert.ok(!ctx.includes('x'.repeat(200) + '0\n'));
});

test('empty/whitespace context items are skipped', () => {
  const ctx = formatContext([{ role: 'me', text: '  ' }, { role: 'them', text: 'привет' }]);
  assert.equal(ctx, 'Собеседник: привет');
});
