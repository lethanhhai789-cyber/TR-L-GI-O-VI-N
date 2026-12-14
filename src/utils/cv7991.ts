import {
  stripOptionPrefix,
  stripQuestionPrefix,
  stripStatementPrefix,
} from './examTools';

export type CV7991Level = 'Biết' | 'Hiểu' | 'Vận dụng';

export interface CV7991TopicRow {
  id: string;
  topic: string;
  unit: string;
  outcomesBiet: string;
  outcomesHieu: string;
  outcomesVd: string;
  competencyCode: string;
  mcBiet: number;
  mcHieu: number;
  mcVd: number;
  tfBiet: number;
  tfHieu: number;
  tfVd: number;
  saBiet: number;
  saHieu: number;
  saVd: number;
  essayBiet: number;
  essayHieu: number;
  essayVd: number;
}

export type CV7991LayoutPreset =
  | 'full_4_parts'
  | 'three_parts_no_sa'
  | 'objective_only'
  | 'mc_and_essay'
  | 'custom';

export type CV7991OptionLayout = 'vertical' | 'two_cols' | 'four_cols';
export type CV7991HeaderStyle = 'standard_2col' | 'compact_1col';

export const DEFAULT_TF_RUBRIC_4: number[] = [0.1, 0.25, 0.5, 1.0];
export const TF_STATEMENT_LABELS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export type CV7991TfLabel = (typeof TF_STATEMENT_LABELS)[number];

export interface CV7991MatrixConfig {
  schoolName?: string;
  departmentName?: string;
  academicYear?: string;
  examCode?: string;
  subject: string;
  grade: number;
  examTitle: string;
  durationMinutes: number;
  layoutPreset?: CV7991LayoutPreset;
  optionLayout?: CV7991OptionLayout;
  headerStyle?: CV7991HeaderStyle;
  enableMc?: boolean;
  enableTf?: boolean;
  useShortAnswer: boolean;
  enableEssay?: boolean;
  pointsPerMc: number;
  pointsPerTf: number;
  pointsPerSa: number;
  pointsPerEssay: number;
  tfStatementsPerQuestion?: number;
  tfScoringRubric?: number[];
  topics: CV7991TopicRow[];
}

export interface CV7991RowSummary {
  id: string;
  totalBiet: number;
  totalHieu: number;
  totalVd: number;
  pointsBiet: number;
  pointsHieu: number;
  pointsVd: number;
  totalPoints: number;
  percentPoints: number;
}

export interface CV7991MatrixSummary {
  rows: CV7991RowSummary[];
  counts: {
    mcBiet: number;
    mcHieu: number;
    mcVd: number;
    tfBiet: number;
    tfHieu: number;
    tfVd: number;
    saBiet: number;
    saHieu: number;
    saVd: number;
    essayBiet: number;
    essayHieu: number;
    essayVd: number;
    totalBiet: number;
    totalHieu: number;
    totalVd: number;
    totalQuestions: number;
  };
  pointsByFormat: {
    mc: number;
    tf: number;
    sa: number;
    essay: number;
    total: number;
  };
  percentByFormat: {
    mc: number;
    tf: number;
    sa: number;
    essay: number;
  };
  pointsByLevel: {
    biet: number;
    hieu: number;
    vd: number;
  };
  percentByLevel: {
    biet: number;
    hieu: number;
    vd: number;
  };
  isTenPoints: boolean;
}

export interface CV7991McQuestion {
  number: number;
  topic: string;
  level: CV7991Level;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface CV7991TrueFalseStatement {
  label: CV7991TfLabel | string;
  text: string;
  isTrue: boolean;
  level: CV7991Level;
}

export interface CV7991TrueFalseQuestion {
  number: number;
  topic: string;
  stem: string;
  statements: CV7991TrueFalseStatement[];
  explanation: string;
}

export interface CV7991ShortAnswerQuestion {
  number: number;
  topic: string;
  level: CV7991Level;
  prompt: string;
  answer: string;
  explanation: string;
}

export interface CV7991EssayQuestion {
  number: number;
  topic: string;
  level: CV7991Level;
  prompt: string;
  points: number;
  rubricSteps: { step: string; points: number }[];
}

export interface CV7991ExamPackage {
  specifications: {
    topic: string;
    unit: string;
    biet: string;
    hieu: string;
    vd: string;
    competencyCode: string;
  }[];
  multipleChoice: CV7991McQuestion[];
  trueFalse: CV7991TrueFalseQuestion[];
  shortAnswer: CV7991ShortAnswerQuestion[];
  essay: CV7991EssayQuestion[];
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const pos = (n: number): number => Math.max(0, Math.round(n || 0));
const posScore = (n: number): number => Math.max(0, round2(Number(n) || 0));

export function getDefaultTfRubric(statementCount: number): number[] {
  const count = Math.min(8, Math.max(1, Math.round(statementCount || 4)));
  if (count === 4) return [...DEFAULT_TF_RUBRIC_4];
  if (count === 1) return [1.0];
  if (count === 2) return [0.5, 1.0];
  if (count === 3) return [0.25, 0.5, 1.0];
  const out: number[] = [];
  for (let i = 1; i <= count; i++) {
    if (i === count) {
      out.push(1.0);
    } else {
      const ratio = i / count;
      out.push(round2(Math.max(0.05, Math.pow(ratio, 1.6))));
    }
  }
  return out;
}

export function normalizeTfRubric(statementCount: number, existing?: number[]): number[] {
  const count = Math.min(8, Math.max(1, Math.round(statementCount || 4)));
  const defaults = getDefaultTfRubric(count);
  return Array.from({ length: count }, (_, idx) => {
    const val = existing && idx < existing.length ? Number(existing[idx]) : defaults[idx];
    return Number.isFinite(val) && val >= 0 ? round2(val) : defaults[idx];
  });
}

export function getEffectivePointsPerTf(config: CV7991MatrixConfig): number {
  const stmtCount = Math.min(8, Math.max(1, Math.round(config.tfStatementsPerQuestion ?? 4)));
  if (Array.isArray(config.tfScoringRubric) && config.tfScoringRubric.length > 0) {
    const rubric = normalizeTfRubric(stmtCount, config.tfScoringRubric);
    return posScore(rubric[rubric.length - 1] ?? config.pointsPerTf);
  }
  return posScore(config.pointsPerTf);
}

export function detectLayoutPreset(config: CV7991MatrixConfig): CV7991LayoutPreset {
  const mc = config.enableMc !== false;
  const tf = config.enableTf !== false;
  const sa = Boolean(config.useShortAnswer);
  const es = config.enableEssay !== false;
  if (mc && tf && sa && es) return 'full_4_parts';
  if (mc && tf && !sa && es) return 'three_parts_no_sa';
  if (mc && tf && sa && !es) return 'objective_only';
  if (mc && !tf && !sa && es) return 'mc_and_essay';
  return 'custom';
}

export function applyLayoutPreset(
  config: CV7991MatrixConfig,
  preset: CV7991LayoutPreset
): CV7991MatrixConfig {
  if (preset === 'custom') {
    return { ...config, layoutPreset: 'custom' };
  }
  if (preset === 'full_4_parts') {
    return {
      ...config,
      layoutPreset: 'full_4_parts',
      enableMc: true,
      enableTf: true,
      useShortAnswer: true,
      enableEssay: true,
    };
  }
  if (preset === 'three_parts_no_sa') {
    return {
      ...config,
      layoutPreset: 'three_parts_no_sa',
      enableMc: true,
      enableTf: true,
      useShortAnswer: false,
      enableEssay: true,
    };
  }
  if (preset === 'objective_only') {
    return {
      ...config,
      layoutPreset: 'objective_only',
      enableMc: true,
      enableTf: true,
      useShortAnswer: true,
      enableEssay: false,
    };
  }
  return {
    ...config,
    layoutPreset: 'mc_and_essay',
    enableMc: true,
    enableTf: false,
    useShortAnswer: false,
    enableEssay: true,
  };
}

export function syncPartLevelCountToTopics(
  topics: CV7991TopicRow[],
  format: 'mc' | 'tf' | 'sa' | 'essay',
  level: 'Biet' | 'Hieu' | 'Vd',
  targetTotal: number
): CV7991TopicRow[] {
  if (topics.length === 0) return topics;
  const field = `${format}${level}` as keyof Pick<
    CV7991TopicRow,
    | 'mcBiet'
    | 'mcHieu'
    | 'mcVd'
    | 'tfBiet'
    | 'tfHieu'
    | 'tfVd'
    | 'saBiet'
    | 'saHieu'
    | 'saVd'
    | 'essayBiet'
    | 'essayHieu'
    | 'essayVd'
  >;
  const safeTarget = Math.max(0, Math.round(targetTotal || 0));
  const next = topics.map((row) => ({ ...row }));
  let current = next.reduce((sum, row) => sum + pos(row[field]), 0);

  let guard = 0;
  while (current < safeTarget && guard < 500) {
    next[guard % next.length][field] = pos(next[guard % next.length][field]) + 1;
    current++;
    guard++;
  }

  let cursor = next.length - 1;
  while (current > safeTarget && guard < 1000) {
    const idx = ((cursor % next.length) + next.length) % next.length;
    if (pos(next[idx][field]) > 0) {
      next[idx][field] = pos(next[idx][field]) - 1;
      current--;
    }
    cursor--;
    guard++;
  }
  return next;
}

export function createDefaultCV7991Config(useShortAnswer = true): CV7991MatrixConfig {
  return {
    schoolName: 'TRƯỜNG THPT / THCS',
    departmentName: 'TỔ CHUYÊN MÔN',
    academicYear: '2026 – 2027',
    examCode: '000',
    subject: 'Toán học',
    grade: 8,
    examTitle: 'Kiểm tra định kì giữa học kì II',
    durationMinutes: 90,
    layoutPreset: useShortAnswer ? 'full_4_parts' : 'three_parts_no_sa',
    optionLayout: 'vertical',
    headerStyle: 'standard_2col',
    enableMc: true,
    enableTf: true,
    useShortAnswer,
    enableEssay: true,
    pointsPerMc: 0.25,
    pointsPerTf: 1.0,
    pointsPerSa: 0.5,
    pointsPerEssay: 1.0,
    tfStatementsPerQuestion: 4,
    tfScoringRubric: [...DEFAULT_TF_RUBRIC_4],
    topics: [
      {
        id: 't1',
        topic: 'Chủ đề 1: Phân thức đại số',
        unit: 'Tính chất cơ bản và phép tính trên phân thức',
        outcomesBiet: 'Nhận biết được điều kiện xác định và mẫu thức chung của phân thức.',
        outcomesHieu: 'Thực hiện được rút gọn, quy đồng, cộng trừ nhân chia phân thức.',
        outcomesVd: 'Vận dụng biến đổi phân thức giải bài toán thực tế.',
        competencyCode: 'TD, GQVĐ',
        mcBiet: 4,
        mcHieu: 1,
        mcVd: 0,
        tfBiet: 1,
        tfHieu: 0,
        tfVd: 0,
        saBiet: useShortAnswer ? 1 : 0,
        saHieu: 0,
        saVd: 0,
        essayBiet: 0,
        essayHieu: 1,
        essayVd: 0,
      },
      {
        id: 't2',
        topic: 'Chủ đề 2: Phương trình bậc nhất & Hàm số bậc nhất',
        unit: 'Giải phương trình ax + b = 0 và đồ thị y = ax + b',
        outcomesBiet: 'Nhận biết nghiệm phương trình bậc nhất một ẩn và hệ số góc.',
        outcomesHieu: 'Vẽ và xác định giao điểm đồ thị hàm số bậc nhất.',
        outcomesVd: 'Lập phương trình giải bài toán chuyển động, năng suất.',
        competencyCode: 'MHH, GTTH',
        mcBiet: 4,
        mcHieu: 1,
        mcVd: 0,
        tfBiet: 0,
        tfHieu: useShortAnswer ? 1 : 2,
        tfVd: 0,
        saBiet: 0,
        saHieu: useShortAnswer ? 1 : 0,
        saVd: useShortAnswer ? 1 : 0,
        essayBiet: 0,
        essayHieu: 0,
        essayVd: 1,
      },
      {
        id: 't3',
        topic: 'Chủ đề 3: Tam giác đồng dạng & Định lí Pythagore',
        unit: 'Các trường hợp đồng dạng của hai tam giác',
        outcomesBiet: 'Phát biểu được định lí Pythagore và tỉ số đồng dạng.',
        outcomesHieu: 'Chứng minh hai tam giác đồng dạng theo các trường hợp cơ bản.',
        outcomesVd: 'Tính độ dài cạnh, chiều cao ứng dụng thực tiễn.',
        competencyCode: 'TD, MHH',
        mcBiet: 2,
        mcHieu: 0,
        mcVd: 0,
        tfBiet: 0,
        tfHieu: 0,
        tfVd: useShortAnswer ? 0 : 1,
        saBiet: 0,
        saHieu: 0,
        saVd: useShortAnswer ? 1 : 0,
        essayBiet: 0,
        essayHieu: 0,
        essayVd: 1,
      },
    ],
  };
}

export function applyShortAnswerToggle(
  config: CV7991MatrixConfig,
  useShortAnswer: boolean
): CV7991MatrixConfig {
  if (config.useShortAnswer === useShortAnswer) return config;

  const effectiveTfPts = getEffectivePointsPerTf(config);

  if (!useShortAnswer) {
    const totalSaPts = config.topics.reduce(
      (sum, row) =>
        sum + (pos(row.saBiet) + pos(row.saHieu) + pos(row.saVd)) * posScore(config.pointsPerSa),
      0
    );
    let tfToAdd = effectiveTfPts > 0 ? Math.round(totalSaPts / effectiveTfPts) : 0;
    const topics = config.topics.map((row) => ({
      ...row,
      saBiet: 0,
      saHieu: 0,
      saVd: 0,
    }));

    // Distribute extra True/False questions across topics preferring Hiểu/VD
    let cursor = 0;
    while (tfToAdd > 0 && topics.length > 0) {
      const target = topics[cursor % topics.length];
      if (cursor % 2 === 0) target.tfHieu += 1;
      else target.tfVd += 1;
      tfToAdd--;
      cursor++;
    }
    const nextConfig: CV7991MatrixConfig = {
      ...config,
      useShortAnswer: false,
      topics,
    };
    return { ...nextConfig, layoutPreset: detectLayoutPreset(nextConfig) };
  }

  // Re-enable Short Answer: convert excess True/False points back into Short Answer
  const totalTfPts = config.topics.reduce(
    (sum, row) =>
      sum + (pos(row.tfBiet) + pos(row.tfHieu) + pos(row.tfVd)) * config.pointsPerTf,
    0
  );
  const topics = config.topics.map((row) => ({ ...row }));
  let tfToConvert = Math.max(0, Math.round((totalTfPts - 2.0) / config.pointsPerTf));
  let saToAdd = Math.round((tfToConvert * config.pointsPerTf) / config.pointsPerSa);

  for (let i = topics.length - 1; i >= 0 && tfToConvert > 0; i--) {
    while (topics[i].tfVd > 0 && tfToConvert > 0) {
      topics[i].tfVd -= 1;
      tfToConvert--;
    }
    while (topics[i].tfHieu > 0 && tfToConvert > 0) {
      topics[i].tfHieu -= 1;
      tfToConvert--;
    }
    while (topics[i].tfBiet > 0 && tfToConvert > 0) {
      topics[i].tfBiet -= 1;
      tfToConvert--;
    }
  }

  let cursor = 0;
  while (saToAdd > 0 && topics.length > 0) {
    const target = topics[cursor % topics.length];
    if (cursor === 0) target.saBiet += 1;
    else if (cursor === 1) target.saHieu += 1;
    else target.saVd += 1;
    saToAdd--;
    cursor++;
  }

  const nextConfig: CV7991MatrixConfig = { ...config, useShortAnswer: true, topics };
  return { ...nextConfig, layoutPreset: detectLayoutPreset(nextConfig) };
}

export function rebalanceCV7991TopicsToStandard(
  rawTopics: CV7991TopicRow[],
  useShortAnswer: boolean
): CV7991TopicRow[] {
  if (rawTopics.length === 0) {
    return createDefaultCV7991Config(useShortAnswer).topics;
  }

  const sanitized: CV7991TopicRow[] = rawTopics.map((row, idx) => ({
    ...row,
    id: row.id || `ai-t-${idx + 1}`,
    topic: String(row.topic || `Chủ đề ${idx + 1}`).trim(),
    unit: String(row.unit || 'Đơn vị kiến thức').trim(),
    outcomesBiet: String(row.outcomesBiet || '').trim(),
    outcomesHieu: String(row.outcomesHieu || '').trim(),
    outcomesVd: String(row.outcomesVd || '').trim(),
    competencyCode: String(row.competencyCode || 'TD, GQVĐ').trim(),
    mcBiet: pos(row.mcBiet),
    mcHieu: pos(row.mcHieu),
    mcVd: pos(row.mcVd),
    tfBiet: pos(row.tfBiet),
    tfHieu: pos(row.tfHieu),
    tfVd: pos(row.tfVd),
    saBiet: useShortAnswer ? pos(row.saBiet) : 0,
    saHieu: useShortAnswer ? pos(row.saHieu) : 0,
    saVd: useShortAnswer ? pos(row.saVd) : 0,
    essayBiet: pos(row.essayBiet),
    essayHieu: pos(row.essayHieu),
    essayVd: pos(row.essayVd),
  }));

  const probeConfig: CV7991MatrixConfig = {
    ...createDefaultCV7991Config(useShortAnswer),
    topics: sanitized,
  };
  const check = summarizeCV7991Matrix(probeConfig);
  if (
    check.isTenPoints &&
    check.percentByLevel.biet >= 35 &&
    check.percentByLevel.biet <= 45 &&
    check.percentByLevel.hieu >= 25 &&
    check.percentByLevel.hieu <= 35
  ) {
    return sanitized;
  }

  // Deterministically distribute standard 10-point (40% Biết / 30% Hiểu / 30% VD) quotas
  const rebalanced: CV7991TopicRow[] = sanitized.map((row) => ({
    ...row,
    mcBiet: 0,
    mcHieu: 0,
    mcVd: 0,
    tfBiet: 0,
    tfHieu: 0,
    tfVd: 0,
    saBiet: 0,
    saHieu: 0,
    saVd: 0,
    essayBiet: 0,
    essayHieu: 0,
    essayVd: 0,
  }));

  const distribute = (
    field: keyof Pick<
      CV7991TopicRow,
      | 'mcBiet'
      | 'mcHieu'
      | 'mcVd'
      | 'tfBiet'
      | 'tfHieu'
      | 'tfVd'
      | 'saBiet'
      | 'saHieu'
      | 'saVd'
      | 'essayBiet'
      | 'essayHieu'
      | 'essayVd'
    >,
    total: number,
    startOffset = 0
  ) => {
    for (let i = 0; i < total; i++) {
      const target = rebalanced[(i + startOffset) % rebalanced.length];
      target[field] += 1;
    }
  };

  // Standard 30% MC (12*0.25=3đ) + 20%/40% TF + 20%/0% SA + 30% Essay (3*1đ=3đ)
  if (useShortAnswer) {
    distribute('mcBiet', 10, 0);
    distribute('mcHieu', 2, 1);
    distribute('tfBiet', 1, 0);
    distribute('tfHieu', 1, 1);
    distribute('saBiet', 1, 0);
    distribute('saHieu', 1, 1);
    distribute('saVd', 2, 1);
    distribute('essayHieu', 1, 0);
    distribute('essayVd', 2, 1);
  } else {
    distribute('mcBiet', 8, 0);
    distribute('mcHieu', 4, 1);
    distribute('tfBiet', 1, 0);
    distribute('tfHieu', 2, 1);
    distribute('tfVd', 1, 2);
    distribute('essayBiet', 1, 0);
    distribute('essayVd', 2, 1);
  }

  return rebalanced;
}

export function summarizeCV7991Matrix(config: CV7991MatrixConfig): CV7991MatrixSummary {
  const enableMc = config.enableMc !== false;
  const enableTf = config.enableTf !== false;
  const enableSa = Boolean(config.useShortAnswer);
  const enableEssay = config.enableEssay !== false;

  const ptsMc = enableMc ? posScore(config.pointsPerMc) : 0;
  const ptsTf = enableTf ? getEffectivePointsPerTf(config) : 0;
  const ptsSa = enableSa ? posScore(config.pointsPerSa) : 0;
  const ptsEssay = enableEssay ? posScore(config.pointsPerEssay) : 0;

  const counts = {
    mcBiet: 0,
    mcHieu: 0,
    mcVd: 0,
    tfBiet: 0,
    tfHieu: 0,
    tfVd: 0,
    saBiet: 0,
    saHieu: 0,
    saVd: 0,
    essayBiet: 0,
    essayHieu: 0,
    essayVd: 0,
    totalBiet: 0,
    totalHieu: 0,
    totalVd: 0,
    totalQuestions: 0,
  };

  const rawRows = config.topics.map((row) => {
    const mcB = enableMc ? pos(row.mcBiet) : 0;
    const mcH = enableMc ? pos(row.mcHieu) : 0;
    const mcV = enableMc ? pos(row.mcVd) : 0;
    const tfB = enableTf ? pos(row.tfBiet) : 0;
    const tfH = enableTf ? pos(row.tfHieu) : 0;
    const tfV = enableTf ? pos(row.tfVd) : 0;
    const saB = enableSa ? pos(row.saBiet) : 0;
    const saH = enableSa ? pos(row.saHieu) : 0;
    const saV = enableSa ? pos(row.saVd) : 0;
    const esB = enableEssay ? pos(row.essayBiet) : 0;
    const esH = enableEssay ? pos(row.essayHieu) : 0;
    const esV = enableEssay ? pos(row.essayVd) : 0;

    counts.mcBiet += mcB;
    counts.mcHieu += mcH;
    counts.mcVd += mcV;
    counts.tfBiet += tfB;
    counts.tfHieu += tfH;
    counts.tfVd += tfV;
    counts.saBiet += saB;
    counts.saHieu += saH;
    counts.saVd += saV;
    counts.essayBiet += esB;
    counts.essayHieu += esH;
    counts.essayVd += esV;

    const totalBiet = mcB + tfB + saB + esB;
    const totalHieu = mcH + tfH + saH + esH;
    const totalVd = mcV + tfV + saV + esV;

    const pointsBiet = mcB * ptsMc + tfB * ptsTf + saB * ptsSa + esB * ptsEssay;
    const pointsHieu = mcH * ptsMc + tfH * ptsTf + saH * ptsSa + esH * ptsEssay;
    const pointsVd = mcV * ptsMc + tfV * ptsTf + saV * ptsSa + esV * ptsEssay;

    const totalPoints = round2(pointsBiet + pointsHieu + pointsVd);

    return {
      id: row.id,
      totalBiet,
      totalHieu,
      totalVd,
      pointsBiet: round2(pointsBiet),
      pointsHieu: round2(pointsHieu),
      pointsVd: round2(pointsVd),
      totalPoints,
      percentPoints: 0,
    };
  });

  counts.totalBiet = counts.mcBiet + counts.tfBiet + counts.saBiet + counts.essayBiet;
  counts.totalHieu = counts.mcHieu + counts.tfHieu + counts.saHieu + counts.essayHieu;
  counts.totalVd = counts.mcVd + counts.tfVd + counts.saVd + counts.essayVd;
  counts.totalQuestions = counts.totalBiet + counts.totalHieu + counts.totalVd;

  const mcPoints = round2((counts.mcBiet + counts.mcHieu + counts.mcVd) * ptsMc);
  const tfPoints = round2((counts.tfBiet + counts.tfHieu + counts.tfVd) * ptsTf);
  const saPoints = round2((counts.saBiet + counts.saHieu + counts.saVd) * ptsSa);
  const essayPoints = round2(
    (counts.essayBiet + counts.essayHieu + counts.essayVd) * ptsEssay
  );
  const totalPoints = round2(mcPoints + tfPoints + saPoints + essayPoints);

  const bietPoints = round2(rawRows.reduce((s, r) => s + r.pointsBiet, 0));
  const hieuPoints = round2(rawRows.reduce((s, r) => s + r.pointsHieu, 0));
  const vdPoints = round2(rawRows.reduce((s, r) => s + r.pointsVd, 0));

  const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
  const pct1 = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

  const rows = rawRows.map((r) => ({
    ...r,
    percentPoints: pct1(r.totalPoints, totalPoints),
  }));

  return {
    rows,
    counts,
    pointsByFormat: {
      mc: mcPoints,
      tf: tfPoints,
      sa: saPoints,
      essay: essayPoints,
      total: totalPoints,
    },
    percentByFormat: {
      mc: pct(mcPoints, totalPoints),
      tf: pct(tfPoints, totalPoints),
      sa: pct(saPoints, totalPoints),
      essay: pct(essayPoints, totalPoints),
    },
    pointsByLevel: {
      biet: bietPoints,
      hieu: hieuPoints,
      vd: vdPoints,
    },
    percentByLevel: {
      biet: pct(bietPoints, totalPoints),
      hieu: pct(hieuPoints, totalPoints),
      vd: pct(vdPoints, totalPoints),
    },
    isTenPoints: Math.abs(totalPoints - 10) < 0.01,
  };
}

export function formatWordMathText(raw: string): string {
  let out = String(raw ?? '');
  // Convert nested/simple \frac{a}{b} up to 2 passes
  for (let pass = 0; pass < 2; pass++) {
    out = out.replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, (_m, num: string, den: string) => {
      const cleanNum = num.trim();
      const cleanDen = den.trim();
      const wrapNum = /[+\-*/\s]/.test(cleanNum) && !/^\([^()]+\)$/.test(cleanNum) ? `(${cleanNum})` : cleanNum;
      const wrapDen = /[+\-*/\s]/.test(cleanDen) && !/^\([^()]+\)$/.test(cleanDen) ? `(${cleanDen})` : cleanDen;
      return `${wrapNum}/${wrapDen}`;
    });
  }
  out = out
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\widehat\{([^{}]+)\}/g, '∠$1')
    .replace(/\\angle\s*/g, '∠')
    .replace(/\\Delta\b/g, 'Δ')
    .replace(/\\sim\b/g, '∽')
    .replace(/\\cong\b/g, '≅')
    .replace(/\\neq\b/g, '≠')
    .replace(/\\leq?\b/g, '≤')
    .replace(/\\geq?\b/g, '≥')
    .replace(/\\pm\b/g, '±')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\Rightarrow\b/g, '⇒')
    .replace(/\\rightarrow\b|\\to\b/g, '→')
    .replace(/\\Leftrightarrow\b/g, '⇔')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\times\b/g, '×')
    .replace(/\\div\b/g, ':')
    .replace(/\\infty\b/g, '∞')
    .replace(/\\pi\b/g, 'π')
    .replace(/\\alpha\b/g, 'α')
    .replace(/\\beta\b/g, 'β')
    .replace(/\\gamma\b/g, 'γ')
    .replace(/\\in\b/g, '∈')
    .replace(/\\notin\b/g, '∉')
    .replace(/\\subset\b/g, '⊂')
    .replace(/\\cup\b/g, '∪')
    .replace(/\\cap\b/g, '∩')
    .replace(/\\perp\b/g, '⊥')
    .replace(/\\parallel\b/g, '∥')
    .replace(/\\left\(/g, '(')
    .replace(/\\right\)/g, ')')
    .replace(/\\left\[/g, '[')
    .replace(/\\right\]/g, ']')
    .replace(/\^\s*\\circ|\^\{\\circ\}/g, '°')
    .replace(/\^2\b|\^\{2\}/g, '²')
    .replace(/\^3\b|\^\{3\}/g, '³')
    .replace(/\$\$/g, '')
    .replace(/\$/g, '');
  return out;
}

const esc = (s: string): string =>
  formatWordMathText(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>');

const fmtDec = (n: number, decimals = 1): string => {
  const fixed =
    decimals === 2
      ? (Math.round(n * 100) / 100).toString()
      : n.toFixed(decimals);
  return fixed.replace('.', ',');
};

const fmtScore = (n: number): string => {
  const rounded = Math.round(n * 100) / 100;
  if (Math.abs(rounded) < 0.001) return '0';
  if (Math.abs(rounded * 10 - Math.round(rounded * 10)) < 0.001) {
    return rounded.toFixed(1).replace('.', ',');
  }
  return rounded.toString().replace('.', ',');
};

const formatOutcomeBullets = (text: string): string => {
  const parts = String(text ?? '')
    .split(/\n|;/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return '';
  return parts
    .map((p) => `<div style="margin:1pt 0 1pt 8pt;text-indent:-6pt;">&bull; ${esc(p)}</div>`)
    .join('');
};

export function buildCV7991WordHtml(
  config: CV7991MatrixConfig,
  summary: CV7991MatrixSummary,
  pkg: CV7991ExamPackage
): string {
  const letters = ['A', 'B', 'C', 'D'];
  const schoolName = (config.schoolName || 'TRƯỜNG THPT / THCS').trim().toUpperCase();
  const departmentName = (config.departmentName || 'TỔ CHUYÊN MÔN').trim().toUpperCase();
  const academicYear = (config.academicYear || '2026 – 2027').trim();
  const examCode = (config.examCode || '000').trim();
  const examUpper = config.examTitle.trim().toUpperCase();
  const subjectUpper = config.subject.trim().toUpperCase();

  const enableMc = config.enableMc !== false;
  const enableTf = config.enableTf !== false;
  const enableSa = Boolean(config.useShortAnswer);
  const enableEssay = config.enableEssay !== false;

  const optionLayout = config.optionLayout ?? 'vertical';
  const headerStyle = config.headerStyle ?? 'standard_2col';
  const tfStmtCount = Math.min(8, Math.max(1, Math.round(config.tfStatementsPerQuestion ?? 4)));
  const tfRubric = normalizeTfRubric(tfStmtCount, config.tfScoringRubric);
  const effectiveTfPts = getEffectivePointsPerTf(config);
  const tfLabelsPrompt = TF_STATEMENT_LABELS.slice(0, tfStmtCount)
    .map((l) => `${l})`)
    .join(', ');
  const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  const tfRubricParts = tfRubric.map((pts, idx) =>
    idx === tfRubric.length - 1 && tfRubric.length > 1
      ? `cả ${pad2(idx + 1)} ý được ${fmtScore(pts)} điểm`
      : `${pad2(idx + 1)} ý trong 1 câu hỏi được ${fmtScore(pts)} điểm`
  );
  const tfRubricDescription = `Điểm tối đa của 01 câu hỏi là ${fmtScore(effectiveTfPts)} điểm. Thí sinh lựa chọn chính xác ${tfRubricParts.join('; ')}`;

  const mcCountTotal = enableMc ? summary.counts.mcBiet + summary.counts.mcHieu + summary.counts.mcVd : 0;
  const tfCountTotal = enableTf ? summary.counts.tfBiet + summary.counts.tfHieu + summary.counts.tfVd : 0;
  const saCountTotal = enableSa ? summary.counts.saBiet + summary.counts.saHieu + summary.counts.saVd : 0;
  const essayCountTotal = enableEssay
    ? summary.counts.essayBiet + summary.counts.essayHieu + summary.counts.essayVd
    : 0;

  const romanNumerals = ['I', 'II', 'III', 'IV'] as const;
  const sectionRomanMap: Record<'mc' | 'tf' | 'sa' | 'essay', string> = {
    mc: '',
    tf: '',
    sa: '',
    essay: '',
  };
  let romanCursor = 0;
  if (enableMc && (mcCountTotal > 0 || pkg.multipleChoice.length > 0)) {
    sectionRomanMap.mc = romanNumerals[romanCursor++] || 'I';
  }
  if (enableTf && (tfCountTotal > 0 || pkg.trueFalse.length > 0)) {
    sectionRomanMap.tf = romanNumerals[romanCursor++] || 'II';
  }
  if (enableSa && (saCountTotal > 0 || pkg.shortAnswer.length > 0)) {
    sectionRomanMap.sa = romanNumerals[romanCursor++] || 'III';
  }
  if (enableEssay && (essayCountTotal > 0 || pkg.essay.length > 0)) {
    sectionRomanMap.essay = romanNumerals[romanCursor++] || 'IV';
  }

  const scopeSummary = config.topics.map((t) => t.topic).join('; ');
  const structureParts = [
    sectionRomanMap.mc
      ? `Phần ${sectionRomanMap.mc} – ${mcCountTotal} câu nhiều lựa chọn (${fmtScore(summary.pointsByFormat.mc)}đ)`
      : '',
    sectionRomanMap.tf
      ? `Phần ${sectionRomanMap.tf} – ${tfCountTotal} câu Đúng/Sai, mỗi câu ${tfStmtCount} ý (${fmtScore(summary.pointsByFormat.tf)}đ)`
      : '',
    sectionRomanMap.sa
      ? `Phần ${sectionRomanMap.sa} – ${saCountTotal} câu trả lời ngắn (${fmtScore(summary.pointsByFormat.sa)}đ)`
      : '',
    sectionRomanMap.essay
      ? `Phần ${sectionRomanMap.essay} – ${essayCountTotal} câu tự luận (${fmtScore(summary.pointsByFormat.essay)}đ)`
      : '',
  ].filter(Boolean);

  let mcCursor = 1;
  let tfCursor = 1;
  let saCursor = 1;
  let esCursor = 1;

  const formatCellRef = (
    count: number,
    prefix: string,
    cursorStart: number,
    nlCode: string
  ): { html: string; nextCursor: number } => {
    if (!count || count <= 0) return { html: '0', nextCursor: cursorStart };
    const refs: string[] = [];
    for (let i = 0; i < count; i++) {
      refs.push(`${prefix}${cursorStart + i}`);
    }
    const refStr = `(${refs.join(', ')})`;
    const nlLine = nlCode ? `<br/>(${esc(nlCode)})` : '';
    return {
      html: `<b>${count}</b><br/>${refStr}${nlLine}`,
      nextCursor: cursorStart + count,
    };
  };

  const matrixRowsHtml = config.topics
    .map((row, idx) => {
      const rSum = summary.rows[idx];
      return `<tr>
        <td class="c">${idx + 1}</td>
        <td class="l">${esc(row.topic)}</td>
        <td class="l">${esc(row.unit)}</td>
        <td class="c">${enableMc ? row.mcBiet || 0 : 0}</td>
        <td class="c">${enableMc ? row.mcHieu || 0 : 0}</td>
        <td class="c">${enableMc ? row.mcVd || 0 : 0}</td>
        <td class="c">${enableTf ? row.tfBiet || 0 : 0}</td>
        <td class="c">${enableTf ? row.tfHieu || 0 : 0}</td>
        <td class="c">${enableTf ? row.tfVd || 0 : 0}</td>
        <td class="c">${enableSa ? row.saBiet || 0 : 0}</td>
        <td class="c">${enableSa ? row.saHieu || 0 : 0}</td>
        <td class="c">${enableSa ? row.saVd || 0 : 0}</td>
        <td class="c">${enableEssay ? row.essayBiet || 0 : 0}</td>
        <td class="c">${enableEssay ? row.essayHieu || 0 : 0}</td>
        <td class="c">${enableEssay ? row.essayVd || 0 : 0}</td>
        <td class="c"><b>${rSum.totalBiet}</b></td>
        <td class="c"><b>${rSum.totalHieu}</b></td>
        <td class="c"><b>${rSum.totalVd}</b></td>
        <td class="c"><b>${fmtScore(rSum.percentPoints)}%</b></td>
      </tr>`;
    })
    .join('\n');

  const specRowsHtml = config.topics
    .map((row, idx) => {
      const aiSpec = pkg.specifications[idx];
      const bietTxt = aiSpec?.biet || row.outcomesBiet;
      const hieuTxt = aiSpec?.hieu || row.outcomesHieu;
      const vdTxt = aiSpec?.vd || row.outcomesVd;
      const nl = aiSpec?.competencyCode || row.competencyCode || '';

      const mcB = enableMc
        ? formatCellRef(row.mcBiet, 'C', mcCursor, nl)
        : { html: '0', nextCursor: mcCursor };
      mcCursor = mcB.nextCursor;
      const mcH = enableMc
        ? formatCellRef(row.mcHieu, 'C', mcCursor, nl)
        : { html: '0', nextCursor: mcCursor };
      mcCursor = mcH.nextCursor;
      const mcV = enableMc
        ? formatCellRef(row.mcVd, 'C', mcCursor, nl)
        : { html: '0', nextCursor: mcCursor };
      mcCursor = mcV.nextCursor;

      const tfB = enableTf
        ? formatCellRef(row.tfBiet, 'ĐS', tfCursor, nl)
        : { html: '0', nextCursor: tfCursor };
      tfCursor = tfB.nextCursor;
      const tfH = enableTf
        ? formatCellRef(row.tfHieu, 'ĐS', tfCursor, nl)
        : { html: '0', nextCursor: tfCursor };
      tfCursor = tfH.nextCursor;
      const tfV = enableTf
        ? formatCellRef(row.tfVd, 'ĐS', tfCursor, nl)
        : { html: '0', nextCursor: tfCursor };
      tfCursor = tfV.nextCursor;

      const saB = enableSa
        ? formatCellRef(row.saBiet, 'TN', saCursor, nl)
        : { html: '0', nextCursor: saCursor };
      saCursor = saB.nextCursor;
      const saH = enableSa
        ? formatCellRef(row.saHieu, 'TN', saCursor, nl)
        : { html: '0', nextCursor: saCursor };
      saCursor = saH.nextCursor;
      const saV = enableSa
        ? formatCellRef(row.saVd, 'TN', saCursor, nl)
        : { html: '0', nextCursor: saCursor };
      saCursor = saV.nextCursor;

      const esB = enableEssay
        ? formatCellRef(row.essayBiet, 'TL', esCursor, nl)
        : { html: '0', nextCursor: esCursor };
      esCursor = esB.nextCursor;
      const esH = enableEssay
        ? formatCellRef(row.essayHieu, 'TL', esCursor, nl)
        : { html: '0', nextCursor: esCursor };
      esCursor = esH.nextCursor;
      const esV = enableEssay
        ? formatCellRef(row.essayVd, 'TL', esCursor, nl)
        : { html: '0', nextCursor: esCursor };
      esCursor = esV.nextCursor;

      const outcomeBlocks = [
        bietTxt.trim()
          ? `<div><b>Nhận biết:</b>${formatOutcomeBullets(bietTxt)}</div>`
          : '',
        hieuTxt.trim()
          ? `<div style="margin-top:2pt;"><b>Hiểu:</b>${formatOutcomeBullets(hieuTxt)}</div>`
          : '',
        vdTxt.trim()
          ? `<div style="margin-top:2pt;"><b>Vận dụng:</b>${formatOutcomeBullets(vdTxt)}</div>`
          : '',
      ]
        .filter(Boolean)
        .join('');

      return `<tr>
        <td class="c">${idx + 1}</td>
        <td class="l">${esc(row.topic)}</td>
        <td class="l">${esc(row.unit)}</td>
        <td class="l" style="vertical-align:top;">${outcomeBlocks}</td>
        <td class="c">${mcB.html}</td>
        <td class="c">${mcH.html}</td>
        <td class="c">${mcV.html}</td>
        <td class="c">${tfB.html}</td>
        <td class="c">${tfH.html}</td>
        <td class="c">${tfV.html}</td>
        <td class="c">${saB.html}</td>
        <td class="c">${saH.html}</td>
        <td class="c">${saV.html}</td>
        <td class="c">${esB.html}</td>
        <td class="c">${esH.html}</td>
        <td class="c">${esV.html}</td>
      </tr>`;
    })
    .join('\n');

  const renderMcOptionsHtml = (options: [string, string, string, string]) => {
    const o0 = esc(stripOptionPrefix(options[0]));
    const o1 = esc(stripOptionPrefix(options[1]));
    const o2 = esc(stripOptionPrefix(options[2]));
    const o3 = esc(stripOptionPrefix(options[3]));
    if (optionLayout === 'four_cols') {
      return `<table class="opt-grid">
        <tr>
          <td style="width:25%;">A. ${o0}</td>
          <td style="width:25%;">B. ${o1}</td>
          <td style="width:25%;">C. ${o2}</td>
          <td style="width:25%;">D. ${o3}</td>
        </tr>
      </table>`;
    }
    if (optionLayout === 'two_cols') {
      return `<table class="opt-grid">
        <tr>
          <td style="width:50%;">A. ${o0}</td>
          <td style="width:50%;">B. ${o1}</td>
        </tr>
        <tr>
          <td style="width:50%;">C. ${o2}</td>
          <td style="width:50%;">D. ${o3}</td>
        </tr>
      </table>`;
    }
    return `<div class="q-opts">
      <div>A. ${o0}</div>
      <div>B. ${o1}</div>
      <div>C. ${o2}</div>
      <div>D. ${o3}</div>
    </div>`;
  };

  const mcHtml = pkg.multipleChoice
    .map(
      (q) =>
        `<div class="q-block">
          <p class="q-stem"><b>Câu ${q.number}:</b> ${esc(stripQuestionPrefix(q.prompt))}</p>
          ${renderMcOptionsHtml(q.options)}
        </div>`
    )
    .join('\n');

  const tfHtml = pkg.trueFalse
    .map(
      (q) =>
        `<div class="q-block">
          <p class="q-stem"><b>Câu ${q.number}:</b> ${esc(stripQuestionPrefix(q.stem))}</p>
          <div class="q-opts">
            ${q.statements
              .map(
                (st, sIdx) =>
                  `<div>${st.label || TF_STATEMENT_LABELS[sIdx] || 'a'}) ${esc(stripStatementPrefix(st.text))}</div>`
              )
              .join('\n')}
          </div>
        </div>`
    )
    .join('\n');

  const saHtml = pkg.shortAnswer
    .map(
      (q) =>
        `<div class="q-block">
          <p class="q-stem"><b>Câu ${q.number}:</b> ${esc(stripQuestionPrefix(q.prompt))}</p>
        </div>`
    )
    .join('\n');

  const esHtml = pkg.essay
    .map(
      (q) =>
        `<div class="q-block">
          <p class="q-stem"><b>Câu ${q.number} (${fmtScore(q.points)} điểm):</b> ${esc(stripQuestionPrefix(q.prompt))}</p>
        </div>`
    )
    .join('\n');

  const mcKeyTablesHtml = (() => {
    if (pkg.multipleChoice.length === 0) {
      return '<p class="note">Chưa có câu hỏi trắc nghiệm nhiều lựa chọn.</p>';
    }
    const chunkSize = 12;
    const chunks: typeof pkg.multipleChoice[] = [];
    for (let i = 0; i < pkg.multipleChoice.length; i += chunkSize) {
      chunks.push(pkg.multipleChoice.slice(i, i + chunkSize));
    }
    return chunks
      .map(
        (chunk) => `<table class="key-grid">
          <tr>
            <th style="width:14%;">Câu</th>
            ${chunk.map((q) => `<th>${q.number}</th>`).join('')}
          </tr>
          <tr>
            <th>Đáp án</th>
            ${chunk.map((q) => `<td class="c"><b>${letters[q.correctIndex] ?? 'A'}</b></td>`).join('')}
          </tr>
        </table>`
      )
      .join('\n');
  })();

  const tfCompactLinesHtml = pkg.trueFalse
    .map((q) => {
      const code = q.statements.map((st) => (st.isTrue ? 'Đ' : 'S')).join('');
      return `<p style="margin:2pt 0;"><b>Câu ${q.number}: ${code}</b></p>`;
    })
    .join('\n');

  const tfExplanationsHtml = pkg.trueFalse
    .filter((q) => q.explanation?.trim())
    .map(
      (q) =>
        `<div style="margin:2pt 0 2pt 12pt;text-indent:-8pt;">&bull; <b>Câu ${q.number}:</b> ${esc(q.explanation)}</div>`
    )
    .join('\n');

  const saKeyTableHtml =
    pkg.shortAnswer.length > 0
      ? `<table class="rubric-table">
          <thead>
            <tr>
              <th style="width:12%;">Câu</th>
              <th style="width:28%;">Đáp án chuẩn</th>
              <th style="width:60%;">Giải thích ngắn gọn</th>
            </tr>
          </thead>
          <tbody>
            ${pkg.shortAnswer
              .map(
                (q) => `<tr>
                  <td class="c"><b>Câu ${q.number}</b></td>
                  <td class="c"><b>${esc(q.answer)}</b></td>
                  <td class="l">${esc(q.explanation)}</td>
                </tr>`
              )
              .join('\n')}
          </tbody>
        </table>`
      : '<p class="note">Không có câu hỏi trả lời ngắn.</p>';

  const esKeyTableHtml =
    pkg.essay.length > 0
      ? `<table class="rubric-table">
          <thead>
            <tr>
              <th style="width:12%;">Câu</th>
              <th style="width:76%;">Sản phẩm cần đạt / Hướng dẫn chấm</th>
              <th style="width:12%;">Điểm</th>
            </tr>
          </thead>
          <tbody>
            ${pkg.essay
              .map(
                (q) => `<tr>
                  <td class="c"><b>Câu ${q.number}</b></td>
                  <td class="l">
                    <div><b>Thang điểm chi tiết:</b></div>
                    ${q.rubricSteps
                      .map(
                        (s) =>
                          `<div style="margin:2pt 0 2pt 10pt;text-indent:-7pt;">&bull; ${esc(s.step)}: <b>${fmtScore(s.points)} điểm</b>.</div>`
                      )
                      .join('')}
                  </td>
                  <td class="c"><b>${fmtScore(q.points)}</b></td>
                </tr>`
              )
              .join('\n')}
          </tbody>
        </table>`
      : '<p class="note">Chưa có câu hỏi tự luận.</p>';

  const examHeaderHtml =
    headerStyle === 'compact_1col'
      ? `<div class="center" style="margin-bottom:8pt;">
          <div class="upper-bold" style="font-size:11.5pt;">${esc(schoolName)} &ndash; ${esc(departmentName)}</div>
          <div class="upper-bold" style="font-size:12.5pt;margin-top:2pt;">${examUpper} &ndash; NĂM HỌC ${esc(academicYear)}</div>
          <div style="font-size:11.5pt;"><b>Môn: ${esc(config.subject)} ${config.grade}</b> &ndash; Thời gian làm bài: <i>${config.durationMinutes} phút</i></div>
        </div>`
      : `<table class="exam-header">
          <tr>
            <td style="width:45%;">
              <div class="upper-bold" style="font-size:11.5pt;">${esc(schoolName)}</div>
              <div class="upper-bold" style="font-size:11.5pt;">${esc(departmentName)}</div>
            </td>
            <td style="width:55%;">
              <div class="upper-bold" style="font-size:11.5pt;">${examUpper} &ndash; NĂM HỌC ${esc(academicYear)}</div>
              <div style="font-size:11.5pt;"><b>Môn: ${esc(config.subject)} ${config.grade}</b></div>
              <div style="font-size:11pt;font-style:italic;">Thời gian làm bài: ${config.durationMinutes} phút (không kể thời gian phát đề)</div>
            </td>
          </tr>
        </table>`;

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40"
      lang="vi">
<head>
<meta charset="utf-8" />
<title>${esc(config.examTitle)} - ${esc(config.subject)} Lớp ${config.grade}</title>
<!--[if gte mso 9]>
<xml>
  <w:WordDocument>
    <w:View>Print</w:View>
    <w:Zoom>100</w:Zoom>
    <w:DoNotOptimizeForBrowser/>
  </w:WordDocument>
</xml>
<![endif]-->
<style>
  @page SectionLandscape {
    size: 29.7cm 21.0cm;
    mso-page-orientation: landscape;
    margin: 1.5cm 1.5cm 1.5cm 2.0cm;
    mso-header-margin: 1.0cm;
    mso-footer-margin: 1.0cm;
  }
  @page SectionPortrait {
    size: 21.0cm 29.7cm;
    mso-page-orientation: portrait;
    margin: 2.0cm 1.5cm 2.0cm 2.5cm;
    mso-header-margin: 1.0cm;
    mso-footer-margin: 1.0cm;
  }
  div.SectionLandscape { page: SectionLandscape; }
  div.SectionPortrait { page: SectionPortrait; }

  body {
    font-family: "Times New Roman", Times, serif;
    font-size: 12pt;
    line-height: 1.35;
    color: #000000;
    margin: 0;
    padding: 0;
  }
  p { margin: 3pt 0; }
  .center { text-align: center; }
  .upper-bold { font-weight: bold; text-transform: uppercase; }
  .section-title {
    font-size: 12pt;
    font-weight: bold;
    text-transform: uppercase;
    margin: 8pt 0 5pt;
  }
  .part-heading {
    font-size: 12pt;
    font-weight: bold;
    margin: 10pt 0 4pt;
  }
  .note {
    font-size: 10.5pt;
    font-style: italic;
    margin-top: 5pt;
  }

  table.cv-table {
    width: 100%;
    border-collapse: collapse;
    margin: 4pt 0 6pt;
    font-size: 9.5pt;
    mso-table-lspace: 0pt;
    mso-table-rspace: 0pt;
  }
  table.cv-table thead { display: table-header-group; }
  table.cv-table tr { page-break-inside: avoid; }
  table.cv-table th,
  table.cv-table td {
    border: 0.5pt solid #000000;
    padding: 3pt 4pt;
    vertical-align: middle;
  }
  table.cv-table th {
    background: #edf2f8;
    font-weight: bold;
    text-align: center;
  }
  table.cv-table td.c { text-align: center; }
  table.cv-table td.l { text-align: left; }

  table.exam-header {
    width: 100%;
    border-collapse: collapse;
    border: none;
    margin-bottom: 10pt;
  }
  table.exam-header td {
    border: none;
    vertical-align: top;
    text-align: center;
    padding: 2pt 4pt;
  }
  table.student-bar {
    width: 100%;
    border-collapse: collapse;
    border: none;
    margin: 6pt 0 10pt;
  }
  table.student-bar td {
    border: none;
    padding: 2pt 0;
    font-size: 12pt;
  }

  .q-block {
    margin: 5pt 0 7pt;
    page-break-inside: avoid;
  }
  .q-stem {
    margin: 0 0 2pt;
    text-align: justify;
  }
  .q-opts {
    margin-left: 18pt;
  }
  .q-opts div {
    margin: 1.5pt 0;
  }
  table.opt-grid {
    width: calc(100% - 18pt);
    margin-left: 18pt;
    border-collapse: collapse;
    border: none;
  }
  table.opt-grid td {
    border: none;
    padding: 1.5pt 6pt 1.5pt 0;
    vertical-align: top;
    font-size: 12pt;
  }

  table.key-grid {
    width: 100%;
    border-collapse: collapse;
    margin: 6pt 0 10pt;
    font-size: 11pt;
  }
  table.key-grid th,
  table.key-grid td {
    border: 0.5pt solid #000000;
    padding: 4pt 3pt;
    text-align: center;
  }
  table.key-grid th {
    background: #edf2f8;
    font-weight: bold;
  }

  table.rubric-table {
    width: 100%;
    border-collapse: collapse;
    margin: 6pt 0;
    font-size: 11pt;
  }
  table.rubric-table thead { display: table-header-group; }
  table.rubric-table tr { page-break-inside: avoid; }
  table.rubric-table th,
  table.rubric-table td {
    border: 0.5pt solid #000000;
    padding: 4pt 6pt;
    vertical-align: middle;
  }
  table.rubric-table th {
    background: #edf2f8;
    font-weight: bold;
    text-align: center;
  }
  table.rubric-table td.c { text-align: center; }
  table.rubric-table td.l { text-align: left; }
</style>
</head>
<body>

<div class="SectionLandscape">
  <p class="center upper-bold" style="font-size:12pt;">${esc(schoolName)} &ndash; ${esc(departmentName)}</p>
  <p class="center upper-bold" style="font-size:13pt;">${examUpper} &ndash; ${subjectUpper} ${config.grade}</p>
  <p class="center" style="font-style:italic;font-size:11pt;margin-bottom:6pt;">
    Năm học ${esc(academicYear)}; Thời gian làm bài: ${config.durationMinutes} phút; Hình thức: ${enableEssay && (enableMc || enableTf || enableSa) ? 'Trắc nghiệm + Tự luận' : enableEssay ? 'Tự luận' : 'Trắc nghiệm khách quan'} (theo Công văn 7991/BGDĐT-GDTrH)
  </p>
  <p style="font-size:11pt;"><b>Phạm vi kiểm tra:</b> ${esc(scopeSummary)}.</p>
  <p style="font-size:11pt;"><b>Cấu trúc đề:</b> ${esc(structureParts.join('; '))}. Tổng điểm: ${fmtScore(summary.pointsByFormat.total)}đ. Mức độ: Biết ${summary.percentByLevel.biet}% &ndash; Hiểu ${summary.percentByLevel.hieu}% &ndash; Vận dụng ${summary.percentByLevel.vd}%.</p>

  <p class="section-title">PHẦN 1: MA TRẬN ĐỀ KIỂM TRA</p>
  <table class="cv-table">
    <thead>
      <tr>
        <th rowspan="4" style="width:3%;">TT</th>
        <th rowspan="4" style="width:12%;">Chủ đề/Chương</th>
        <th rowspan="4" style="width:19%;">Nội dung/đơn vị kiến thức</th>
        <th colspan="12">Mức độ đánh giá</th>
        <th colspan="3">Tổng</th>
        <th rowspan="4" style="width:7%;">Tỉ lệ % điểm</th>
      </tr>
      <tr>
        <th colspan="9">TNKQ</th>
        <th colspan="3" rowspan="2">Tự luận</th>
        <th rowspan="3" style="width:3.5%;">B</th>
        <th rowspan="3" style="width:3.5%;">H</th>
        <th rowspan="3" style="width:3.5%;">VD</th>
      </tr>
      <tr>
        <th colspan="3">Nhiều lựa chọn</th>
        <th colspan="3">Đúng - Sai</th>
        <th colspan="3">Trả lời ngắn</th>
      </tr>
      <tr>
        <th>B</th><th>H</th><th>VD</th>
        <th>B</th><th>H</th><th>VD</th>
        <th>B</th><th>H</th><th>VD</th>
        <th>B</th><th>H</th><th>VD</th>
      </tr>
    </thead>
    <tbody>
      ${matrixRowsHtml}
      <tr>
        <th colspan="3">Tổng số câu / ý</th>
        <th>${summary.counts.mcBiet}</th><th>${summary.counts.mcHieu}</th><th>${summary.counts.mcVd}</th>
        <th>${summary.counts.tfBiet}</th><th>${summary.counts.tfHieu}</th><th>${summary.counts.tfVd}</th>
        <th>${summary.counts.saBiet}</th><th>${summary.counts.saHieu}</th><th>${summary.counts.saVd}</th>
        <th>${summary.counts.essayBiet}</th><th>${summary.counts.essayHieu}</th><th>${summary.counts.essayVd}</th>
        <th>${summary.counts.totalBiet}</th><th>${summary.counts.totalHieu}</th><th>${summary.counts.totalVd}</th>
        <th>${summary.counts.totalQuestions} câu</th>
      </tr>
      <tr>
        <th colspan="3">Tổng số điểm</th>
        <th colspan="3">${fmtDec(summary.pointsByFormat.mc)}</th>
        <th colspan="3">${fmtDec(summary.pointsByFormat.tf)}</th>
        <th colspan="3">${enableSa ? fmtDec(summary.pointsByFormat.sa) : '0'}</th>
        <th colspan="3">${fmtDec(summary.pointsByFormat.essay)}</th>
        <th>${fmtDec(summary.pointsByLevel.biet)}</th>
        <th>${fmtDec(summary.pointsByLevel.hieu)}</th>
        <th>${fmtDec(summary.pointsByLevel.vd)}</th>
        <th>${fmtDec(summary.pointsByFormat.total)}</th>
      </tr>
      <tr>
        <th colspan="3">Tỉ lệ %</th>
        <th colspan="3">${summary.percentByFormat.mc}%</th>
        <th colspan="3">${summary.percentByFormat.tf}%</th>
        <th colspan="3">${summary.percentByFormat.sa}%</th>
        <th colspan="3">${summary.percentByFormat.essay}%</th>
        <th>${summary.percentByLevel.biet}%</th>
        <th>${summary.percentByLevel.hieu}%</th>
        <th>${summary.percentByLevel.vd}%</th>
        <th>100%</th>
      </tr>
    </tbody>
  </table>
  <p class="note">
    Ghi chú: B – Nhận biết; H – Hiểu; VD – Vận dụng.${
      enableTf
        ? ` Mỗi câu Đúng - Sai gồm ${tfStmtCount} ý nhỏ (điểm tối đa ${fmtScore(effectiveTfPts)}đ/câu).`
        : ''
    }${
      !enableSa && enableTf
        ? ' Môn học không sử dụng dạng Trả lời ngắn.'
        : ''
    }
  </p>

  <br clear="all" style="page-break-before: always;" />

  <p class="section-title">PHẦN 2: BẢN ĐẶC TẢ ĐỀ KIỂM TRA</p>
  <table class="cv-table">
    <thead>
      <tr>
        <th rowspan="4" style="width:3%;">TT</th>
        <th rowspan="4" style="width:10%;">Chủ đề/Chương</th>
        <th rowspan="4" style="width:14%;">Nội dung/đơn vị kiến thức</th>
        <th rowspan="4" style="width:31%;">Yêu cầu cần đạt</th>
        <th colspan="12">Số câu hỏi ở các mức độ đánh giá</th>
      </tr>
      <tr>
        <th colspan="9">TNKQ</th>
        <th colspan="3" rowspan="2">Tự luận</th>
      </tr>
      <tr>
        <th colspan="3">Nhiều lựa chọn</th>
        <th colspan="3">Đúng - Sai</th>
        <th colspan="3">Trả lời ngắn</th>
      </tr>
      <tr>
        <th>B</th><th>H</th><th>VD</th>
        <th>B</th><th>H</th><th>VD</th>
        <th>B</th><th>H</th><th>VD</th>
        <th>B</th><th>H</th><th>VD</th>
      </tr>
    </thead>
    <tbody>
      ${specRowsHtml}
      <tr>
        <th colspan="4">Tổng số câu / ý</th>
        <th>${summary.counts.mcBiet}</th><th>${summary.counts.mcHieu}</th><th>${summary.counts.mcVd}</th>
        <th>${summary.counts.tfBiet}</th><th>${summary.counts.tfHieu}</th><th>${summary.counts.tfVd}</th>
        <th>${summary.counts.saBiet}</th><th>${summary.counts.saHieu}</th><th>${summary.counts.saVd}</th>
        <th>${summary.counts.essayBiet}</th><th>${summary.counts.essayHieu}</th><th>${summary.counts.essayVd}</th>
      </tr>
      <tr>
        <th colspan="4">Tổng số điểm</th>
        <th colspan="3">${fmtDec(summary.pointsByFormat.mc)}</th>
        <th colspan="3">${fmtDec(summary.pointsByFormat.tf)}</th>
        <th colspan="3">${enableSa ? fmtDec(summary.pointsByFormat.sa) : '0'}</th>
        <th colspan="3">${fmtDec(summary.pointsByFormat.essay)}</th>
      </tr>
      <tr>
        <th colspan="4">Tỉ lệ %</th>
        <th colspan="3">${summary.percentByFormat.mc}%</th>
        <th colspan="3">${summary.percentByFormat.tf}%</th>
        <th colspan="3">${summary.percentByFormat.sa}%</th>
        <th colspan="3">${summary.percentByFormat.essay}%</th>
      </tr>
    </tbody>
  </table>
  <p class="note">
    Ghi chú: C = câu trắc nghiệm nhiều lựa chọn; ĐS = câu hỏi Đúng - Sai;${
      enableSa ? ' TN = câu trả lời ngắn;' : ''
    } TL = câu tự luận. Ký hiệu trong ngoặc đơn cuối ô là mã năng lực môn học.
  </p>
</div>

<br clear="all" style="page-break-before: always; mso-break-type: section-break;" />

<div class="SectionPortrait">
  <p class="section-title" style="margin-top:0;">PHẦN 3: ĐỀ KIỂM TRA</p>
  ${examHeaderHtml}

  <table class="student-bar">
    <tr>
      <td style="width:55%;">Họ và tên: .............................................</td>
      <td style="width:23%;">Lớp: ............</td>
      <td style="width:22%;text-align:right;">Mã đề: <b>${esc(examCode)}</b></td>
    </tr>
  </table>

  ${
    sectionRomanMap.mc
      ? `<p class="part-heading">
          PHẦN ${sectionRomanMap.mc}. Câu trắc nghiệm nhiều phương án lựa chọn.
          <span style="font-weight:normal;">(${fmtDec(summary.pointsByFormat.mc)} điểm) Thí sinh trả lời từ câu 1 đến câu ${pkg.multipleChoice.length || mcCountTotal}. Mỗi câu hỏi thí sinh chỉ chọn một phương án.</span>
        </p>
        ${mcHtml || `<p class="note">Chưa sinh nội dung câu hỏi Phần ${sectionRomanMap.mc}.</p>`}`
      : ''
  }

  ${
    sectionRomanMap.tf
      ? `<p class="part-heading">
          PHẦN ${sectionRomanMap.tf}. Câu trắc nghiệm đúng sai.
          <span style="font-weight:normal;">(${fmtDec(summary.pointsByFormat.tf)} điểm) Thí sinh trả lời từ câu 1 đến câu ${pkg.trueFalse.length || tfCountTotal}. Trong mỗi ý ${tfLabelsPrompt} ở mỗi câu, thí sinh chọn đúng hoặc sai.</span>
        </p>
        ${tfHtml || `<p class="note">Chưa sinh nội dung câu hỏi Phần ${sectionRomanMap.tf}.</p>`}`
      : ''
  }

  ${
    sectionRomanMap.sa
      ? `<p class="part-heading">
          PHẦN ${sectionRomanMap.sa}. Câu trắc nghiệm trả lời ngắn.
          <span style="font-weight:normal;">(${fmtDec(summary.pointsByFormat.sa)} điểm) Thí sinh trả lời từ câu 1 đến câu ${pkg.shortAnswer.length || saCountTotal}.</span>
        </p>
        ${saHtml || `<p class="note">Chưa sinh nội dung câu hỏi Phần ${sectionRomanMap.sa}.</p>`}`
      : ''
  }

  ${
    sectionRomanMap.essay
      ? `<p class="part-heading">
          PHẦN ${sectionRomanMap.essay}. Tự luận.
          <span style="font-weight:normal;">(${fmtDec(summary.pointsByFormat.essay)} điểm) Thí sinh trình bày lời giải chi tiết từ câu 1 đến câu ${pkg.essay.length || essayCountTotal}.</span>
        </p>
        ${esHtml || `<p class="note">Chưa sinh nội dung câu hỏi Tự luận.</p>`}`
      : ''
  }

  <p class="center" style="margin-top:16pt;font-weight:bold;">&ndash;&ndash;&ndash;&ndash;&ndash;&ndash;&ndash;&ndash;&ndash;&ndash;&ndash; HẾT &ndash;&ndash;&ndash;&ndash;&ndash;&ndash;&ndash;&ndash;&ndash;&ndash;&ndash;</p>
  <p class="center note">Thí sinh không được sử dụng tài liệu. Giám thị không giải thích gì thêm.</p>

  <br clear="all" style="page-break-before: always;" />

  <p class="center section-title" style="margin-top:0;">PHẦN 4: ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM</p>

  ${
    sectionRomanMap.mc
      ? `<p class="part-heading">Phần ${sectionRomanMap.mc}. Câu trắc nghiệm nhiều phương án lựa chọn</p>
        <p class="note" style="margin-top:0;">(Mỗi câu trả lời đúng được ${fmtScore(config.pointsPerMc)} điểm)</p>
        ${mcKeyTablesHtml}`
      : ''
  }

  ${
    sectionRomanMap.tf
      ? `<p class="part-heading">Phần ${sectionRomanMap.tf}. Câu trắc nghiệm đúng sai</p>
        <p class="note" style="margin-top:0;">
          (${tfRubricDescription})
        </p>
        ${tfCompactLinesHtml || `<p class="note">Chưa có đáp án Phần ${sectionRomanMap.tf}.</p>`}
        ${
          tfExplanationsHtml
            ? `<p style="font-weight:bold;margin-top:6pt;">Giải thích các ý:</p>${tfExplanationsHtml}`
            : ''
        }`
      : ''
  }

  ${
    sectionRomanMap.sa
      ? `<p class="part-heading">Phần ${sectionRomanMap.sa}. Câu trắc nghiệm trả lời ngắn</p>
        <p class="note" style="margin-top:0;">(Mỗi câu trả lời đúng được ${fmtScore(config.pointsPerSa)} điểm)</p>
        ${saKeyTableHtml}`
      : ''
  }

  ${
    sectionRomanMap.essay
      ? `<p class="part-heading">Phần ${sectionRomanMap.essay}. Tự luận</p>
        <p class="note" style="margin-top:0;">(Chấp nhận các cách giải đúng khác theo thang điểm tương đương)</p>
        ${esKeyTableHtml}`
      : ''
  }
</div>

</body>
</html>`;
}
