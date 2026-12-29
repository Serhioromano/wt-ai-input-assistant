const test = require('node:test');
const assert = require('node:assert/strict');
const { TEMPLATES, EFFORTS, DEFAULT_GLOBAL_INSTRUCTION, normalizeGlobalInstruction, normalizeTemplates } = require('../templates.js');
const { buildMessages, formatContext, fixSentenceSpacing, MAX_CONTEXT_CHARS } = require('../prompt.js');

const tpl = TEMPLATES[0];

test('template list has 3 unique templates', () => {
  assert.equal(TEMPLATES.length, 3);
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, 3);
  assert.deepEqual(TEMPLATES.map((t) => t.label), ['Личная переписка', 'Деловой канцелярский', 'Деловой неканцелярский']);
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

test('system prompt includes template instruction and global instruction', () => {
  const { system } = buildMessages(TEMPLATES[1], 'привет', [], DEFAULT_GLOBAL_INSTRUCTION);
  assert.ok(system.includes(TEMPLATES[1].instruction));
  assert.ok(system.includes(DEFAULT_GLOBAL_INSTRUCTION));
  assert.ok(system.includes('ТОЛЬКО готовый текст'));
});

test('translate flag adds English instruction', () => {
  const no = buildMessages(TEMPLATES[0], 'привет', [], '', false);
  assert.ok(!no.system.includes('на английском'));
  const yes = buildMessages(TEMPLATES[0], 'привет', [], '', true);
  assert.ok(yes.system.includes('на английском'));
});

test('global instruction is omitted when empty', () => {
  const { system } = buildMessages(TEMPLATES[0], 'привет', [], '');
  assert.ok(!system.includes('Общие правила'));
  assert.equal(normalizeGlobalInstruction(undefined), DEFAULT_GLOBAL_INSTRUCTION);
  assert.equal(normalizeGlobalInstruction('  своё  '), 'своё');
  assert.equal(normalizeGlobalInstruction(''), '');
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

test('separates merged sentences without flattening paragraphs', () => {
  assert.equal(fixSentenceSpacing('Привет.Как дела?\n\nСпасибо.Я приду.\u200bЗавтра.'),
    'Привет. Как дела?\n\nСпасибо. Я приду. Завтра.');
  assert.equal(fixSentenceSpacing('Да.Это так. Done.Next step.'), 'Да. Это так. Done. Next step.');
});

test('keeps URLs, email, numbers, initials and abbreviations intact', () => {
  const text = 'А.С. Пушкин, т.е. 3.14, example.com, https://example.com/hello.World, test.Name@mail.ru';
  assert.equal(fixSentenceSpacing(text), text);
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

test('context limit includes separators and keeps older messages whole', () => {
  const messages = [{ role: 'me', text: 'A' }, { role: 'me', text: 'B' }];
  assert.equal(formatContext(messages, 9), 'Я: A\nЯ: B');
  assert.equal(formatContext(messages, 8), 'Я: B');
  assert.equal(formatContext(messages, 0), '');
});

test('oversized newest message keeps its author and ending without splitting emoji', () => {
  const prefix = 'Собеседник: …';
  const messages = [{ role: 'them', text: 'начало🙂конец' }];
  assert.equal(formatContext(messages, prefix.length + 6), prefix + 'конец');
  assert.equal(formatContext(messages, prefix.length + 7), prefix + '🙂конец');
});

test('empty/whitespace context items are skipped', () => {
  const ctx = formatContext([{ role: 'me', text: '  ' }, { role: 'them', text: 'привет' }]);
  assert.equal(ctx, 'Собеседник: привет');
});
