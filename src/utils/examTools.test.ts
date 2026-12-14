import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateExamVariants,
  gradeQuiz,
  stripOptionPrefix,
  stripQuestionPrefix,
  stripStatementPrefix,
  summarizeKnowledgeMatrix,
  type QuizQuestion,
} from './examTools';

const sampleQuestions: QuizQuestion[] = [
  {
    id: 'q1',
    prompt: '2 + 3 = ?',
    options: ['4', '5', '6', '7'],
    correctIndex: 1,
    explanation: '2 + 3 = 5',
  },
  {
    id: 'q2',
    prompt: 'Thủ đô của Việt Nam là?',
    options: ['Hà Nội', 'Đà Nẵng', 'Huế', 'Cần Thơ'],
    correctIndex: 0,
    explanation: 'Hà Nội là thủ đô.',
  },
  {
    id: 'q3',
    prompt: 'Số nguyên tố nhỏ nhất là?',
    options: ['0', '1', '2', '3'],
    correctIndex: 2,
    explanation: '2 là số nguyên tố chẵn duy nhất.',
  },
];

test('gradeQuiz computes accurate score and percentage', () => {
  const result = gradeQuiz(sampleQuestions, { q1: 1, q2: 2, q3: 2 });
  assert.equal(result.score, 2);
  assert.equal(result.total, 3);
  assert.equal(result.percentage, 67);
  assert.equal(result.correctMap.q1, true);
  assert.equal(result.correctMap.q2, false);
});

test('generateExamVariants preserves exact correct answer mapping after shuffling', () => {
  const variants = generateExamVariants(sampleQuestions, ['101', '102']);
  assert.equal(variants.length, 2);
  for (const variant of variants) {
    assert.equal(variant.questions.length, 3);
    for (const q of variant.questions) {
      const orig = sampleQuestions.find((s) => s.id === q.originalId);
      assert.ok(orig);
      assert.equal(q.options[q.correctIndex], orig.options[orig.correctIndex]);
    }
  }
});

test('stripOptionPrefix removes redundant A./B./C./D. prefixes without damaging valid expressions', () => {
  assert.equal(stripOptionPrefix('A. Lỗi cú pháp'), 'Lỗi cú pháp');
  assert.equal(stripOptionPrefix('A. A. Lỗi cú pháp'), 'Lỗi cú pháp');
  assert.equal(stripOptionPrefix('B) 2x + 1'), '2x + 1');
  assert.equal(stripOptionPrefix('c: Đáp án đúng'), 'Đáp án đúng');
  assert.equal(stripOptionPrefix('a.length'), 'a.length');
  assert.equal(stripOptionPrefix('A - B'), 'A - B');
  assert.equal(stripStatementPrefix('a) Ý thứ nhất'), 'Ý thứ nhất');
  assert.equal(stripQuestionPrefix('Câu 1: Nội dung câu hỏi'), 'Nội dung câu hỏi');

  const variants = generateExamVariants(
    [
      {
        id: 'pref',
        prompt: 'Câu 5: Lỗi nào xảy ra?',
        options: ['A. Lỗi cú pháp', 'B. Lỗi logic', 'C. Lỗi chia 0', 'D. Lỗi tràn bộ nhớ'],
        correctIndex: 0,
        explanation: 'Lỗi cú pháp',
      },
    ],
    ['101']
  );
  for (const opt of variants[0].questions[0].options) {
    assert.equal(/^[A-D]\./.test(opt), false);
  }
});

test('summarizeKnowledgeMatrix totals questions, points, and percentages', () => {
  const summary = summarizeKnowledgeMatrix([
    { topic: 'Đại số', nhan_biet: 4, thong_hieu: 3, van_dung: 2, van_dung_cao: 1, pointsPerQuestion: 0.5 },
    { topic: 'Hình học', nhan_biet: 2, thong_hieu: 3, van_dung: 3, van_dung_cao: 2, pointsPerQuestion: 0.5 },
  ]);
  assert.equal(summary.totalQuestions, 20);
  assert.equal(summary.totalPoints, 10);
  assert.equal(summary.byLevel.nhan_biet.count, 6);
  assert.equal(summary.byLevel.nhan_biet.percent, 30);
});
