import test from 'node:test';
import assert from 'node:assert/strict';
import { runCppAlgorithm, runPythonCode } from './pythonRunner';

test('runPythonCode executes loops, conditionals, and f-strings', () => {
  const code = `
tong = 0
for i in range(1, 6):
  if i % 2 == 0:
    tong += i
print(f"Ket qua: {tong}")
`;
  const res = runPythonCode(code);
  assert.equal(res.error, null);
  assert.deepEqual(res.stdout, ['Ket qua: 6']);
});

test('runPythonCode supports def functions and list sum', () => {
  const code = `
def dien_tich(a, b):
  return a * b

ds = [2, 4, 6]
print(dien_tich(5, 3))
print(sum(ds))
`;
  const res = runPythonCode(code);
  assert.equal(res.error, null);
  assert.deepEqual(res.stdout, ['15', '12']);
});

test('runPythonCode stops infinite loops cleanly', () => {
  const code = `
x = 1
while x > 0:
  x += 1
`;
  const res = runPythonCode(code);
  assert.ok(res.error !== null);
});

test('runCppAlgorithm traces prime check and binary search accurately', () => {
  const prime = runCppAlgorithm('prime_check', 29);
  assert.match(prime.stdout[0], /la so nguyen to/);

  const notPrime = runCppAlgorithm('prime_check', 21);
  assert.match(notPrime.stdout[0], /chia het cho 3/);

  const bs = runCppAlgorithm('binary_search', 23);
  assert.match(bs.stdout[0], /chi so 5/);
});
