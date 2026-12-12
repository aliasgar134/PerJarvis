import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSavedAssistantContext } from '../lib/assistant/context.ts';

const memories = [{ category: 'preference', content: 'Likes concise answers.' }];

test('saved memory context is omitted unless the persisted preference is true', () => {
  assert.deepEqual(buildSavedAssistantContext({ memory_enabled: false }, memories), {
    personality: 'Helpful, calm, intelligent, direct, honest about uncertainty.', memories: [],
  });
  assert.deepEqual(buildSavedAssistantContext({ memory_enabled: true }, memories), {
    personality: 'Helpful, calm, intelligent, direct, honest about uncertainty.', memories: ['preference: Likes concise answers.'],
  });
});

test('saved personality and memory values are bounded and malformed rows are ignored', () => {
  const context = buildSavedAssistantContext({ memory_enabled: true, personality: 'p'.repeat(3000) }, [
    { category: 'c'.repeat(100), content: 'x'.repeat(500) },
    { category: 'note', content: null },
  ]);
  assert.equal(context.personality.length, 2500);
  assert.equal(context.memories.length, 1);
  assert.equal(context.memories[0], `${'c'.repeat(60)}: ${'x'.repeat(400)}`);
});
