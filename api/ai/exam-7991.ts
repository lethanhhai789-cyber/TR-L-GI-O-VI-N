import { GoogleGenAI, Type } from '@google/genai';

const FAST_GEMINI_MODEL = 'gemini-3.5-flash-lite';

interface ReferenceFilePayload {
  name?: string;
  mimeType?: string;
  dataBase64?: string;
  base64?: string;
  textContent?: string;
}

interface TopicInput {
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

interface Exam7991Body {
  subject?: string;
  grade?: number;
  examTitle?: string;
  durationMinutes?: number;
  enableMc?: boolean;
  enableTf?: boolean;
  useShortAnswer?: boolean;
  enableEssay?: boolean;
  pointsPerMc?: number;
  pointsPerTf?: number;
  pointsPerSa?: number;
  pointsPerEssay?: number;
  tfStatementsPerQuestion?: number;
  topics?: TopicInput[];
  referenceText?: string;
  referenceFile?: ReferenceFilePayload | null;
}

interface VercelRequest {
  method?: string;
  body?: unknown;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (payload: unknown) => void;
}

const ALLOWED_INLINE_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

function stripQuestionPrefix(text?: string): string {
  return String(text || '')
    .replace(/^\s*(câu|bài)\s*\d+\s*[:.)-]?\s*/i, '')
    .trim();
}

function stripOptionPrefix(text?: string): string {
  return String(text || '')
    .replace(/^\s*[A-D]\s*[.):-]\s*/i, '')
    .trim();
}

function stripStatementPrefix(text?: string): string {
  return String(text || '')
    .replace(/^\s*[a-h]\s*[).:-]\s*/i, '')
    .trim();
}

function buildGrounding(referenceText?: string, referenceFile?: ReferenceFilePayload | null) {
  const fileText = String(referenceFile?.textContent || '').trim();
  const cleanText = [String(referenceText || '').trim(), fileText]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 40000);

  let inlinePart: { inlineData: { mimeType: string; data: string } } | null = null;
  let fileLabel = '';

  const rawBase64 = referenceFile?.dataBase64 || referenceFile?.base64 || '';
  if (rawBase64 && referenceFile?.mimeType) {
    const mime = String(referenceFile.mimeType).trim().toLowerCase();
    if (!ALLOWED_INLINE_MIMES.has(mime)) {
      throw new Error('UNSUPPORTED_REFERENCE_FILE');
    }
    const base64 = String(rawBase64).replace(/^data:[^;]+;base64,/, '').trim();
    if (base64.length > 14_000_000) {
      throw new Error('REFERENCE_FILE_TOO_LARGE');
    }
    if (base64.length > 0) {
      inlinePart = { inlineData: { mimeType: mime, data: base64 } };
      fileLabel = String(referenceFile.name || 'tai-lieu-dinh-kem').trim().slice(0, 120);
    }
  }

  const hasGrounding = Boolean(cleanText || inlinePart);
  const instruction = hasGrounding
    ? [
        '=== CHẾ ĐỘ BÁM SÁT TUYỆT ĐỐI TÀI LIỆU GIỚI HẠN KIẾN THỨC ===',
        inlinePart ? `Tệp đính kèm: "${fileLabel}".` : '',
        cleanText ? `Nội dung tài liệu:\n"""\n${cleanText}\n"""` : '',
        'CHỈ tạo câu hỏi và đáp án dựa trên nội dung trong tài liệu giới hạn ở trên.',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  return { hasGrounding, inlinePart, instruction };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Chưa cấu hình GEMINI_API_KEY trên Vercel Environment Variables.',
      });
      return;
    }

    const body = (req.body || {}) as Exam7991Body;
    const subject = String(body.subject || 'Tin học').trim().slice(0, 80);
    const grade = Math.min(12, Math.max(1, Math.round(Number(body.grade || 10))));
    const examTitle = String(body.examTitle || 'Kiểm tra định kì').trim().slice(0, 140);
    const durationMinutes = Math.min(
      180,
      Math.max(15, Math.round(Number(body.durationMinutes || 45)))
    );
    const enableMc = body.enableMc !== false;
    const enableTf = body.enableTf !== false;
    const useShortAnswer = Boolean(body.useShortAnswer);
    const enableEssay = body.enableEssay !== false;
    const pointsPerMc = Math.max(0, Number(body.pointsPerMc ?? 0.25));
    const pointsPerTf = Math.max(0, Number(body.pointsPerTf ?? 1.0));
    const pointsPerSa = Math.max(0, Number(body.pointsPerSa ?? 0.5));
    const pointsPerEssay = Math.max(0, Number(body.pointsPerEssay ?? 1.0));
    const tfStatementsPerQuestion = Math.min(
      8,
      Math.max(1, Math.round(Number(body.tfStatementsPerQuestion ?? 4)))
    );
    const tfLabels = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].slice(0, tfStatementsPerQuestion);
    const topics = Array.isArray(body.topics) ? body.topics.slice(0, 12) : [];

    if (topics.length === 0) {
      res.status(400).json({ error: 'Ma trận cần ít nhất 1 chủ đề kiến thức.' });
      return;
    }

    const grounding = buildGrounding(body.referenceText, body.referenceFile);

    const totals = topics.reduce(
      (acc, t) => {
        acc.mc += enableMc ? (t.mcBiet || 0) + (t.mcHieu || 0) + (t.mcVd || 0) : 0;
        acc.tf += enableTf ? (t.tfBiet || 0) + (t.tfHieu || 0) + (t.tfVd || 0) : 0;
        acc.sa += useShortAnswer ? (t.saBiet || 0) + (t.saHieu || 0) + (t.saVd || 0) : 0;
        acc.essay += enableEssay
          ? (t.essayBiet || 0) + (t.essayHieu || 0) + (t.essayVd || 0)
          : 0;
        return acc;
      },
      { mc: 0, tf: 0, sa: 0, essay: 0 }
    );

    const matrixSummaryText = topics
      .map(
        (t, i) =>
          `${i + 1}. ${t.topic} (${t.unit}) | Yêu cầu: Biết: ${t.outcomesBiet}; Hiểu: ${t.outcomesHieu}; VD: ${t.outcomesVd}; Năng lực: ${t.competencyCode}\n   Số câu: MC (B=${enableMc ? t.mcBiet : 0}, H=${enableMc ? t.mcHieu : 0}, VD=${enableMc ? t.mcVd : 0}); TF (B=${enableTf ? t.tfBiet : 0}, H=${enableTf ? t.tfHieu : 0}, VD=${enableTf ? t.tfVd : 0}); SA (B=${useShortAnswer ? t.saBiet : 0}, H=${useShortAnswer ? t.saHieu : 0}, VD=${useShortAnswer ? t.saVd : 0}); TL (B=${enableEssay ? t.essayBiet : 0}, H=${enableEssay ? t.essayHieu : 0}, VD=${enableEssay ? t.essayVd : 0}).`
      )
      .join('\n');

    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      'Hãy xây dựng trọn bộ BẢN ĐẶC TẢ, ĐỀ KIỂM TRA và HƯỚNG DẪN CHẤM chuẩn theo Công văn 7991/BGDĐT-GDTrH.',
      `Thông tin chung: Môn ${subject}, Lớp ${grade}, Kỳ kiểm tra: ${examTitle}, Thời gian: ${durationMinutes} phút.`,
      grounding.instruction,
      'Cơ cấu ma trận:',
      matrixSummaryText,
      `Tổng số câu: multipleChoice=${totals.mc} (${pointsPerMc}đ/câu), trueFalse=${totals.tf} (${pointsPerTf}đ/câu, ${tfStatementsPerQuestion} ý ${tfLabels.join(', ')}), shortAnswer=${totals.sa} (${pointsPerSa}đ/câu), essay=${totals.essay} (${pointsPerEssay}đ/câu).`,
      'Không thêm tiền tố A./B./C./D. vào options[], không thêm "Câu N:" vào prompt/stem, viết tiếng Việt có dấu đầy đủ.',
    ]
      .filter(Boolean)
      .join('\n\n');

    const contents = grounding.inlinePart
      ? { parts: [grounding.inlinePart, { text: prompt }] }
      : prompt;

    const response = await ai.models.generateContent({
      model: FAST_GEMINI_MODEL,
      contents,
      config: {
        systemInstruction:
          'Bạn là chuyên gia khảo thí Bộ GDĐT Việt Nam, thành thạo Công văn 7991. Trả về JSON đúng schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            specifications: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  topic: { type: Type.STRING },
                  unit: { type: Type.STRING },
                  biet: { type: Type.STRING },
                  hieu: { type: Type.STRING },
                  vd: { type: Type.STRING },
                  competencyCode: { type: Type.STRING },
                },
                required: ['topic', 'unit', 'biet', 'hieu', 'vd', 'competencyCode'],
              },
            },
            multipleChoice: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  number: { type: Type.INTEGER },
                  topic: { type: Type.STRING },
                  level: { type: Type.STRING },
                  prompt: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: [
                  'number',
                  'topic',
                  'level',
                  'prompt',
                  'options',
                  'correctIndex',
                  'explanation',
                ],
              },
            },
            trueFalse: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  number: { type: Type.INTEGER },
                  topic: { type: Type.STRING },
                  stem: { type: Type.STRING },
                  statements: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        text: { type: Type.STRING },
                        isTrue: { type: Type.BOOLEAN },
                        level: { type: Type.STRING },
                      },
                      required: ['label', 'text', 'isTrue', 'level'],
                    },
                  },
                  explanation: { type: Type.STRING },
                },
                required: ['number', 'topic', 'stem', 'statements', 'explanation'],
              },
            },
            shortAnswer: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  number: { type: Type.INTEGER },
                  topic: { type: Type.STRING },
                  level: { type: Type.STRING },
                  prompt: { type: Type.STRING },
                  answer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ['number', 'topic', 'level', 'prompt', 'answer', 'explanation'],
              },
            },
            essay: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  number: { type: Type.INTEGER },
                  topic: { type: Type.STRING },
                  level: { type: Type.STRING },
                  prompt: { type: Type.STRING },
                  points: { type: Type.NUMBER },
                  rubricSteps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        step: { type: Type.STRING },
                        points: { type: Type.NUMBER },
                      },
                      required: ['step', 'points'],
                    },
                  },
                },
                required: ['number', 'topic', 'level', 'prompt', 'points', 'rubricSteps'],
              },
            },
          },
          required: ['specifications', 'multipleChoice', 'trueFalse', 'shortAnswer', 'essay'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      specifications?: unknown[];
      multipleChoice?: {
        number: number;
        topic: string;
        level: string;
        prompt: string;
        options: string[];
        correctIndex: number;
        explanation: string;
      }[];
      trueFalse?: {
        number: number;
        topic: string;
        stem: string;
        statements: { label: string; text: string; isTrue: boolean; level: string }[];
        explanation: string;
      }[];
      shortAnswer?: {
        number: number;
        topic: string;
        level: string;
        prompt: string;
        answer: string;
        explanation: string;
      }[];
      essay?: {
        number: number;
        topic: string;
        level: string;
        prompt: string;
        points: number;
        rubricSteps: { step: string; points: number }[];
      }[];
    };

    res.status(200).json({
      specifications: Array.isArray(parsed.specifications) ? parsed.specifications : [],
      multipleChoice:
        !enableMc || totals.mc === 0
          ? []
          : (Array.isArray(parsed.multipleChoice) ? parsed.multipleChoice : []).map((q) => ({
              ...q,
              prompt: stripQuestionPrefix(q.prompt),
              options: (Array.isArray(q.options) ? q.options : []).map((o) => stripOptionPrefix(o)),
            })),
      trueFalse:
        !enableTf || totals.tf === 0
          ? []
          : (Array.isArray(parsed.trueFalse) ? parsed.trueFalse : []).map((q) => ({
              ...q,
              stem: stripQuestionPrefix(q.stem),
              statements: (Array.isArray(q.statements) ? q.statements : [])
                .slice(0, tfStatementsPerQuestion)
                .map((st, idx) => ({
                  ...st,
                  label: tfLabels[idx] || st.label,
                  text: stripStatementPrefix(st.text),
                })),
            })),
      shortAnswer:
        !useShortAnswer || totals.sa === 0
          ? []
          : (Array.isArray(parsed.shortAnswer) ? parsed.shortAnswer : []).map((q) => ({
              ...q,
              prompt: stripQuestionPrefix(q.prompt),
            })),
      essay:
        !enableEssay || totals.essay === 0
          ? []
          : (Array.isArray(parsed.essay) ? parsed.essay : []).map((q) => ({
              ...q,
              prompt: stripQuestionPrefix(q.prompt),
            })),
    });
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw === 'UNSUPPORTED_REFERENCE_FILE') {
      res.status(400).json({ error: 'Định dạng tệp đính kèm không được hỗ trợ.' });
      return;
    }
    if (raw === 'REFERENCE_FILE_TOO_LARGE') {
      res.status(413).json({ error: 'Dung lượng tệp vượt quá 10 MB.' });
      return;
    }
    res.status(502).json({ error: 'Không thể tạo bộ đề CV 7991 từ Gemini AI lúc này.' });
  }
}
