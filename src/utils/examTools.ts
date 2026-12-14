export type BloomLevel = 'nhan_biet' | 'thong_hieu' | 'van_dung' | 'van_dung_cao';

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  level?: BloomLevel;
}

export interface GradeResult {
  score: number;
  total: number;
  percentage: number;
  correctMap: Record<string, boolean>;
}

export function gradeQuiz(
  questions: QuizQuestion[],
  answers: Record<string, number>
): GradeResult {
  const correctMap: Record<string, boolean> = {};
  let score = 0;

  for (const q of questions) {
    const isCorrect = answers[q.id] === q.correctIndex;
    correctMap[q.id] = isCorrect;
    if (isCorrect) score++;
  }

  const total = questions.length;
  const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
  return { score, total, percentage, correctMap };
}

export interface ShuffledQuestion {
  originalId: string;
  orderNumber: number;
  prompt: string;
  options: [string, string, string, string];
  correctLetter: 'A' | 'B' | 'C' | 'D';
  correctIndex: number;
}

export interface ExamVariant {
  code: string;
  questions: ShuffledQuestion[];
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const LETTERS: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];

export function stripOptionPrefix(text: string): string {
  let out = String(text ?? '').trim();
  while (true) {
    const next = out
      .replace(/^(?:[A-D][.):]\s*|[a-d][.):]\s+)/, '')
      .trim();
    if (next === out) break;
    out = next;
  }
  return out;
}

export function stripStatementPrefix(text: string): string {
  let out = String(text ?? '').trim();
  while (true) {
    const next = out.replace(/^[a-dA-D][.)]\s+/, '').trim();
    if (next === out) break;
    out = next;
  }
  return out;
}

export function stripQuestionPrefix(text: string): string {
  return String(text ?? '')
    .trim()
    .replace(/^Câu\s+\d+\s*(?:\([^)]*\))?\s*[:.]\s*/i, '')
    .trim();
}

export function generateExamVariants(
  questions: QuizQuestion[],
  variantCodes: string[]
): ExamVariant[] {
  return variantCodes.map((code, idx) => {
    const numericSeed =
      code.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 17) + idx * 101;
    const rng = seededRandom(numericSeed);
    const shuffledQuestions = shuffleWithRng(questions, rng);

    const formatted: ShuffledQuestion[] = shuffledQuestions.map((q, qIdx) => {
      const tagged = q.options.map((text, optIdx) => ({
        text: stripOptionPrefix(text),
        isCorrect: optIdx === q.correctIndex,
      }));
      const shuffledOpts = shuffleWithRng(tagged, rng);
      const correctIdx = shuffledOpts.findIndex((o) => o.isCorrect);
      return {
        originalId: q.id,
        orderNumber: qIdx + 1,
        prompt: stripQuestionPrefix(q.prompt),
        options: [
          shuffledOpts[0].text,
          shuffledOpts[1].text,
          shuffledOpts[2].text,
          shuffledOpts[3].text,
        ],
        correctIndex: correctIdx,
        correctLetter: LETTERS[correctIdx] ?? 'A',
      };
    });

    return { code, questions: formatted };
  });
}

export interface MatrixRow {
  topic: string;
  nhan_biet: number;
  thong_hieu: number;
  van_dung: number;
  van_dung_cao: number;
  pointsPerQuestion: number;
}

export interface MatrixSummary {
  totalQuestions: number;
  totalPoints: number;
  byLevel: Record<BloomLevel, { count: number; percent: number }>;
}

export function summarizeKnowledgeMatrix(rows: MatrixRow[]): MatrixSummary {
  const counts: Record<BloomLevel, number> = {
    nhan_biet: 0,
    thong_hieu: 0,
    van_dung: 0,
    van_dung_cao: 0,
  };
  let totalPoints = 0;

  for (const row of rows) {
    const nb = Math.max(0, row.nhan_biet);
    const th = Math.max(0, row.thong_hieu);
    const vd = Math.max(0, row.van_dung);
    const vdc = Math.max(0, row.van_dung_cao);
    counts.nhan_biet += nb;
    counts.thong_hieu += th;
    counts.van_dung += vd;
    counts.van_dung_cao += vdc;
    totalPoints += (nb + th + vd + vdc) * row.pointsPerQuestion;
  }

  const totalQuestions =
    counts.nhan_biet + counts.thong_hieu + counts.van_dung + counts.van_dung_cao;

  const pct = (c: number) => (totalQuestions > 0 ? Math.round((c / totalQuestions) * 100) : 0);

  return {
    totalQuestions,
    totalPoints: Math.round(totalPoints * 100) / 100,
    byLevel: {
      nhan_biet: { count: counts.nhan_biet, percent: pct(counts.nhan_biet) },
      thong_hieu: { count: counts.thong_hieu, percent: pct(counts.thong_hieu) },
      van_dung: { count: counts.van_dung, percent: pct(counts.van_dung) },
      van_dung_cao: { count: counts.van_dung_cao, percent: pct(counts.van_dung_cao) },
    },
  };
}

export function buildWordDocumentHtml(title: string, subtitle: string, sections: { heading: string; body: string }[]): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br/>');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>${esc(title)}</title>
<style>
  body { font-family: "Times New Roman", serif; line-height: 1.5; color: #111; margin: 2cm; }
  h1 { font-size: 18pt; margin-bottom: 4pt; }
  .sub { font-size: 11pt; color: #444; margin-bottom: 16pt; }
  h2 { font-size: 13pt; margin-top: 14pt; margin-bottom: 6pt; border-bottom: 1px solid #ccc; padding-bottom: 2pt; }
  p { font-size: 12pt; margin: 0 0 8pt; }
</style>
</head>
<body>
  <h1>${esc(title)}</h1>
  <p class="sub">${esc(subtitle)}</p>
  ${sections.map((s) => `<h2>${esc(s.heading)}</h2><p>${esc(s.body)}</p>`).join('\n')}
</body>
</html>`;
}
