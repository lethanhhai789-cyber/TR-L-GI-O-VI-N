import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyShortAnswerToggle,
  buildCV7991WordHtml,
  createDefaultCV7991Config,
  summarizeCV7991Matrix,
  type CV7991ExamPackage,
} from './cv7991';

test('default CV 7991 config hits exact 30/20/20/30 format and 40/30/30 cognitive ratios', () => {
  const cfg = createDefaultCV7991Config(true);
  const summary = summarizeCV7991Matrix(cfg);

  assert.equal(summary.pointsByFormat.total, 10);
  assert.equal(summary.isTenPoints, true);
  assert.equal(summary.pointsByFormat.mc, 3);
  assert.equal(summary.pointsByFormat.tf, 2);
  assert.equal(summary.pointsByFormat.sa, 2);
  assert.equal(summary.pointsByFormat.essay, 3);

  assert.equal(summary.percentByFormat.mc, 30);
  assert.equal(summary.percentByFormat.tf, 20);
  assert.equal(summary.percentByFormat.sa, 20);
  assert.equal(summary.percentByFormat.essay, 30);

  assert.equal(summary.percentByLevel.biet, 40);
  assert.equal(summary.percentByLevel.hieu, 30);
  assert.equal(summary.percentByLevel.vd, 30);
});

test('applyShortAnswerToggle transfers 2.0 points to True-False per CV 7991 footnote 3', () => {
  const cfg = createDefaultCV7991Config(true);
  const toggled = applyShortAnswerToggle(cfg, false);
  const summary = summarizeCV7991Matrix(toggled);

  assert.equal(toggled.useShortAnswer, false);
  assert.equal(summary.pointsByFormat.sa, 0);
  assert.equal(summary.pointsByFormat.tf, 4);
  assert.equal(summary.pointsByFormat.total, 10);
  assert.equal(summary.isTenPoints, true);
});

test('buildCV7991WordHtml renders A4 landscape Matrix/Spec and A4 portrait Exam/Answer Key with sample margins', () => {
  const cfg = createDefaultCV7991Config(true);
  cfg.schoolName = 'TRƯỜNG THPT NGUYỄN TẤT THÀNH';
  cfg.departmentName = 'TỔ TIN HỌC – TIẾNG ANH';
  const summary = summarizeCV7991Matrix(cfg);
  const pkg: CV7991ExamPackage = {
    specifications: [
      {
        topic: 'Chủ đề 1',
        unit: 'Đơn vị 1',
        biet: 'Nêu được khái niệm',
        hieu: 'Giải thích được quy tắc',
        vd: 'Giải quyết vấn đề thực tiễn',
        competencyCode: 'NLa',
      },
    ],
    multipleChoice: [
      {
        number: 1,
        topic: 'Chủ đề 1',
        level: 'Biết',
        prompt: 'Câu 1: 1 + 1 = ?',
        options: ['A. 1', 'B. Lỗi cú pháp', 'C. 3', 'D. 4'],
        correctIndex: 1,
        explanation: '1 + 1 = 2',
      },
    ],
    trueFalse: [
      {
        number: 1,
        topic: 'Chủ đề 1',
        stem: 'Câu 1: Xét các mệnh đề sau:',
        statements: [
          { label: 'a', text: 'a) Ý a', isTrue: true, level: 'Biết' },
          { label: 'b', text: 'b) Ý b', isTrue: false, level: 'Biết' },
          { label: 'c', text: 'Ý c', isTrue: true, level: 'Hiểu' },
          { label: 'd', text: 'Ý d', isTrue: true, level: 'Hiểu' },
        ],
        explanation: 'Ý b sai.',
      },
    ],
    shortAnswer: [],
    essay: [
      {
        number: 1,
        topic: 'Chủ đề 1',
        level: 'Vận dụng',
        prompt: 'Giải bài toán sau.',
        points: 1.5,
        rubricSteps: [{ step: 'Trình bày đúng lời giải', points: 1.5 }],
      },
    ],
  };
  const html = buildCV7991WordHtml(cfg, summary, pkg);
  assert.match(html, /@page SectionLandscape\s*\{[^}]*29\.7cm 21\.0cm[^}]*mso-page-orientation:\s*landscape[^}]*margin:\s*1\.5cm 1\.5cm 1\.5cm 2\.0cm/);
  assert.match(html, /@page SectionPortrait\s*\{[^}]*21\.0cm 29\.7cm[^}]*mso-page-orientation:\s*portrait[^}]*margin:\s*2\.0cm 1\.5cm 2\.0cm 2\.5cm/);
  assert.match(html, /mso-break-type:\s*section-break/);
  assert.match(html, /class="SectionLandscape"[\s\S]*PHẦN 1: MA TRẬN ĐỀ KIỂM TRA[\s\S]*PHẦN 2: BẢN ĐẶC TẢ ĐỀ KIỂM TRA[\s\S]*class="SectionPortrait"[\s\S]*PHẦN 3: ĐỀ KIỂM TRA[\s\S]*PHẦN 4: ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM/);
  assert.match(html, /Câu 1: ĐSĐĐ/);
  assert.match(html, /table class="key-grid"/);
  assert.match(html, /table class="rubric-table"/);
  assert.equal(html.includes('A. A.'), false);
  assert.equal(html.includes('B. B.'), false);
  assert.equal(html.includes('a) a)'), false);
  assert.equal(html.includes('Câu 1:</b> Câu 1:'), false);
  assert.equal(html.includes('B. Lỗi cú pháp'), true);
});

import {
  applyLayoutPreset,
  detectLayoutPreset,
  formatWordMathText,
  getDefaultTfRubric,
  getEffectivePointsPerTf,
  normalizeTfRubric,
  rebalanceCV7991TopicsToStandard,
  syncPartLevelCountToTopics,
} from './cv7991';

test('rebalanceCV7991TopicsToStandard normalizes over-counted AI matrix to exact 10 points and 40/30/30', () => {
  const base = createDefaultCV7991Config(true);
  const inflated = base.topics.map((t) => ({ ...t, mcBiet: 6, essayVd: 2 }));
  const balancedSa = rebalanceCV7991TopicsToStandard(inflated, true);
  const sumSa = summarizeCV7991Matrix({ ...base, useShortAnswer: true, topics: balancedSa });
  assert.equal(sumSa.isTenPoints, true);
  assert.equal(sumSa.percentByLevel.biet, 40);
  assert.equal(sumSa.percentByLevel.hieu, 30);
  assert.equal(sumSa.percentByLevel.vd, 30);
  const rowPctSum = sumSa.rows.reduce((acc, r) => acc + r.percentPoints, 0);
  assert.equal(Math.round(rowPctSum * 10) / 10, 100);

  const balancedNoSa = rebalanceCV7991TopicsToStandard(inflated, false);
  const sumNoSa = summarizeCV7991Matrix({ ...base, useShortAnswer: false, topics: balancedNoSa });
  assert.equal(sumNoSa.isTenPoints, true);
  assert.equal(sumNoSa.pointsByFormat.sa, 0);
  assert.equal(sumNoSa.pointsByFormat.tf, 4);
  assert.equal(sumNoSa.percentByLevel.biet, 40);
  assert.equal(sumNoSa.percentByLevel.hieu, 30);
  assert.equal(sumNoSa.percentByLevel.vd, 30);
});

test('formatWordMathText converts raw LaTeX expressions into Word-readable Unicode', () => {
  const formatted = formatWordMathText(
    'Cho \\Delta ABC \\sim \\Delta DEF với k = \\frac{1}{2}, x \\neq 2, \\widehat{AHB} = 90^\\circ và P = \\frac{x+1}{x-1}.'
  );
  assert.equal(
    formatted,
    'Cho Δ ABC ∽ Δ DEF với k = 1/2, x ≠ 2, ∠AHB = 90° và P = (x+1)/(x-1).'
  );
});

test('syncPartLevelCountToTopics adjusts topic counts up and down accurately and updates custom point totals', () => {
  const cfg = createDefaultCV7991Config(true);
  // Default mcBiet = 10, mcHieu = 2, mcVd = 0 (total 12 MC)
  const increased = syncPartLevelCountToTopics(cfg.topics, 'mc', 'Biet', 12);
  const sumUp = summarizeCV7991Matrix({ ...cfg, pointsPerMc: 0.5, topics: increased });
  assert.equal(sumUp.counts.mcBiet, 12);
  // 12 + 2 + 0 = 14 MC questions * 0.5 = 7.0 points
  assert.equal(sumUp.pointsByFormat.mc, 7);

  const decreased = syncPartLevelCountToTopics(increased, 'mc', 'Biet', 6);
  const sumDown = summarizeCV7991Matrix({ ...cfg, pointsPerMc: 0.5, topics: decreased });
  assert.equal(sumDown.counts.mcBiet, 6);
  // 6 + 2 + 0 = 8 MC questions * 0.5 = 4.0 points
  assert.equal(sumDown.pointsByFormat.mc, 4);
});

test('TF rubric helpers adapt to statement count and propagate custom max score to summary', () => {
  assert.deepEqual(getDefaultTfRubric(4), [0.1, 0.25, 0.5, 1.0]);
  assert.deepEqual(getDefaultTfRubric(3), [0.25, 0.5, 1.0]);
  assert.equal(getDefaultTfRubric(5).length, 5);
  assert.equal(getDefaultTfRubric(5)[4], 1.0);

  const custom3 = normalizeTfRubric(3, [0.2, 0.6, 1.5, 9.9]);
  assert.deepEqual(custom3, [0.2, 0.6, 1.5]);

  const base = createDefaultCV7991Config(true);
  const updated = {
    ...base,
    tfStatementsPerQuestion: 3,
    tfScoringRubric: custom3,
  };
  assert.equal(getEffectivePointsPerTf(updated), 1.5);
  const summary = summarizeCV7991Matrix(updated);
  // Default has 2 TF questions -> 2 * 1.5 = 3.0 points
  assert.equal(summary.pointsByFormat.tf, 3);
  assert.equal(summary.pointsByFormat.total, 11);
});

test('applyLayoutPreset & detectLayoutPreset toggle section flags and keep disabled sections out of totals', () => {
  const base = createDefaultCV7991Config(true);
  assert.equal(detectLayoutPreset(base), 'full_4_parts');

  const mcEssay = applyLayoutPreset(base, 'mc_and_essay');
  assert.equal(detectLayoutPreset(mcEssay), 'mc_and_essay');
  assert.equal(mcEssay.enableMc, true);
  assert.equal(mcEssay.enableTf, false);
  assert.equal(mcEssay.useShortAnswer, false);
  assert.equal(mcEssay.enableEssay, true);
  const sumMcEssay = summarizeCV7991Matrix(mcEssay);
  assert.equal(sumMcEssay.pointsByFormat.tf, 0);
  assert.equal(sumMcEssay.pointsByFormat.sa, 0);
  assert.equal(sumMcEssay.pointsByFormat.total, 6); // 3đ MC + 3đ Essay

  const objOnly = applyLayoutPreset(base, 'objective_only');
  assert.equal(detectLayoutPreset(objOnly), 'objective_only');
  const sumObjOnly = summarizeCV7991Matrix(objOnly);
  assert.equal(sumObjOnly.pointsByFormat.essay, 0);
  assert.equal(sumObjOnly.pointsByFormat.total, 7); // 3đ MC + 2đ TF + 2đ SA
});

test('buildCV7991WordHtml respects optionLayout, compact header, dynamic Roman numerals, and custom TF rubric', () => {
  const base = createDefaultCV7991Config(false);
  const cfg = {
    ...base,
    optionLayout: 'two_cols' as const,
    headerStyle: 'compact_1col' as const,
    tfStatementsPerQuestion: 3,
    tfScoringRubric: [0.25, 0.75, 1.5],
  };
  const summary = summarizeCV7991Matrix(cfg);
  const pkg: CV7991ExamPackage = {
    specifications: [],
    multipleChoice: [
      {
        number: 1,
        topic: 'Chủ đề 1',
        level: 'Biết',
        prompt: 'Chọn đáp án đúng',
        options: ['Đáp án A', 'Đáp án B', 'Đáp án C', 'Đáp án D'],
        correctIndex: 0,
        explanation: 'A đúng.',
      },
    ],
    trueFalse: [
      {
        number: 1,
        topic: 'Chủ đề 1',
        stem: 'Xét 3 nhận định:',
        statements: [
          { label: 'a', text: 'Ý thứ nhất', isTrue: true, level: 'Biết' },
          { label: 'b', text: 'Ý thứ hai', isTrue: false, level: 'Hiểu' },
          { label: 'c', text: 'Ý thứ ba', isTrue: true, level: 'Vận dụng' },
        ],
        explanation: 'a, c đúng.',
      },
    ],
    shortAnswer: [],
    essay: [
      {
        number: 1,
        topic: 'Chủ đề 1',
        level: 'Vận dụng',
        prompt: 'Trình bày lời giải.',
        points: 1,
        rubricSteps: [{ step: 'Đúng kết quả', points: 1 }],
      },
    ],
  };

  const html = buildCV7991WordHtml(cfg, summary, pkg);
  assert.match(html, /table class="opt-grid"[\s\S]*width:50%[\s\S]*A\. Đáp án A[\s\S]*C\. Đáp án C/);
  assert.equal(html.includes('table class="exam-header"'), false);
  assert.match(html, /Trong mỗi ý a\), b\), c\) ở mỗi câu/);
  assert.match(
    html,
    /chính xác 01 ý trong 1 câu hỏi được 0,25 điểm; 02 ý trong 1 câu hỏi được 0,75 điểm; cả 03 ý được 1,5 điểm/
  );
  assert.match(html, /PHẦN III\. Tự luận\./);

  // Also check mc_and_essay omits TF and SA and renumbers Essay to PHẦN II
  const mcEssayCfg = applyLayoutPreset({ ...cfg, optionLayout: 'four_cols' }, 'mc_and_essay');
  const mcEssayHtml = buildCV7991WordHtml(mcEssayCfg, summarizeCV7991Matrix(mcEssayCfg), {
    ...pkg,
    trueFalse: [],
  });
  assert.match(mcEssayHtml, /PHẦN II\. Tự luận\./);
  assert.equal(mcEssayHtml.includes('Câu trắc nghiệm đúng sai'), false);
  assert.match(mcEssayHtml, /width:25%.*A\. Đáp án A.*D\. Đáp án D/s);
});



