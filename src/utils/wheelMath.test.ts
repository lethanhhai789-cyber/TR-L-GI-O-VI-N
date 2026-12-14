import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNextRotation, getWinnerIndexFromRotation } from './wheelMath';

test('getWinnerIndexFromRotation aligns with computeNextRotation for every slice', () => {
  const count = 6;
  let current = 0;
  for (let target = 0; target < count; target++) {
    current = computeNextRotation(current, target, count, 4);
    const resolved = getWinnerIndexFromRotation(current, count);
    assert.equal(resolved, target);
  }
});
