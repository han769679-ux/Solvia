import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentToText, toTextTurns, joinContinuation, CONTINUE_PROMPT } from '../js/turns.js';

test('contentToText keeps only text blocks', () => {
  assert.equal(contentToText('hi'), 'hi');
  assert.equal(contentToText([
    { type: 'image', source: {} }, { type: 'thinking', thinking: '' },
    { type: 'text', text: 'a' }, { type: 'web_search_tool_result', content: [] }, { type: 'text', text: 'b' },
  ]), 'a\nb');
  assert.equal(contentToText(undefined), '');
});

test('toTextTurns converts API history and drops empty or unknown turns', () => {
  assert.deepEqual(toTextTurns([
    { role: 'user', content: [{ type: 'image' }, { type: 'text', text: '근거' }] },
    { role: 'assistant', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '표' }] },
    { role: 'assistant', content: [{ type: 'server_tool_use' }] },
    { role: 'system', content: 'x' },
    { role: 'user', content: '콘티' },
  ]), [
    { role: 'user', content: '근거' },
    { role: 'assistant', content: '표' },
    { role: 'user', content: '콘티' },
  ]);
  assert.deepEqual(toTextTurns(undefined), []);
});

test('joinContinuation strips a repeated opening fence', () => {
  assert.equal(joinContinuation('<div>a', '```html\n</div>'), '<div>a</div>');
  assert.equal(joinContinuation('ab', 'cd'), 'abcd');
  assert.match(CONTINUE_PROMPT, /이어서/);
});
