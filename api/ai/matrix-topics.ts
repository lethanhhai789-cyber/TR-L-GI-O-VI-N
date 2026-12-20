import { GoogleGenAI, Type } from '@google/genai';

const FAST_GEMINI_MODEL = 'gemini-3.5-flash-lite';

interface ReferenceFilePayload {
  name?: string;
  mimeType?: string;
  dataBase64?: string;
  base64?: string;
  textContent?: string;
}

interface TopicRow {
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

function toNonNegInt(value: unknown, fallback = 0): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n);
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
        'Chỉ xây dựng chủ đề, yêu cầu cần đạt và phân bổ câu hỏi bám sát tài liệu trên.',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  return { hasGrounding, inlinePart, instruction };
}

function rebalanceTopics(rawTopics: TopicRow[], useShortAnswer: boolean): TopicRow[] {
  const base: TopicRow[] =
    rawTopics.length > 0
      ? rawTopics.slice(0, 6).map((t, idx) => ({
          topic: String(t.topic || `Chủ đề ${idx + 1}`).trim(),
          unit: String(t.unit || 'Đơn vị kiến thức trọng tâm').trim(),
          outcomesBiet: String(t.outcomesBiet || 'Nhận biết khái niệm cơ bản.').trim(),
          outcomesHieu: String(t.outcomesHieu || 'Hiểu và giải thích nội dung.').trim(),
          outcomesVd: String(t.outcomesVd || 'Vận dụng giải quyết bài toán.').trim(),
          competencyCode: String(t.competencyCode || 'TD, GQVĐ').trim(),
          mcBiet: toNonNegInt(t.mcBiet),
          mcHieu: toNonNegInt(t.mcHieu),
          mcVd: toNonNegInt(t.mcVd),
          tfBiet: toNonNegInt(t.tfBiet),
          tfHieu: toNonNegInt(t.tfHieu),
          tfVd: toNonNegInt(t.tfVd),
          saBiet: useShortAnswer ? toNonNegInt(t.saBiet) : 0,
          saHieu: useShortAnswer ? toNonNegInt(t.saHieu) : 0,
          saVd: useShortAnswer ? toNonNegInt(t.saVd) : 0,
          essayBiet: toNonNegInt(t.essayBiet),
          essayHieu: toNonNegInt(t.essayHieu),
          essayVd: toNonNegInt(t.essayVd),
        }))
      : [
          {
            topic: 'Chủ đề 1',
            unit: 'Nội dung trọng tâm 1',
            outcomesBiet: 'Nhận biết kiến thức nền tảng.',
            outcomesHieu: 'Giải thích và so sánh.',
            outcomesVd: 'Vận dụng thực hành.',
            competencyCode: 'TD, GQVĐ',
            mcBiet: 4,
            mcHieu: 2,
            mcVd: 0,
            tfBiet: 1,
            tfHieu: 1,
            tfVd: 0,
            saBiet: useShortAnswer ? 1 : 0,
            saHieu: useShortAnswer ? 1 : 0,
            saVd: 0,
            essayBiet: 0,
            essayHieu: 1,
            essayVd: 0,
          },
          {
            topic: 'Chủ đề 2',
            unit: 'Nội dung trọng tâm 2',
            outcomesBiet: 'Nhận biết khái niệm và quy tắc.',
            outcomesHieu: 'Vận dụng quy tắc vào bài tập.',
            outcomesVd: 'Giải quyết tình huống thực tế.',
            competencyCode: 'TD, GQVĐ',
            mcBiet: 3,
            mcHieu: 2,
            mcVd: 1,
            tfBiet: 0,
            tfHieu: 1,
            tfVd: 1,
            saBiet: useShortAnswer ? 1 : 0,
            saHieu: 0,
            saVd: useShortAnswer ? 1 : 0,
            essayBiet: 0,
            essayHieu: 0,
            essayVd: 1,
          },
        ];

  if (!useShortAnswer) {
    return base.map((row) => ({ ...row, saBiet: 0, saHieu: 0, saVd: 0 }));
  }
  return base;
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

    const body = (req.body || {}) as {
      subject?: string;
      grade?: number;
      scopeText?: string;
      useShortAnswer?: boolean;
      referenceText?: string;
      referenceFile?: ReferenceFilePayload | null;
    };

    const subject = String(body.subject || 'Tin học').trim().slice(0, 80);
    const grade = Math.min(12, Math.max(1, Math.round(Number(body.grade || 10))));
    const scopeText = String(body.scopeText || '').trim().slice(0, 800);
    const useShortAnswer = Boolean(body.useShortAnswer);

    const grounding = buildGrounding(body.referenceText, body.referenceFile);
    if (!scopeText && !grounding.hasGrounding) {
      res.status(400).json({
        error:
          'Vui lòng nhập phạm vi chương/chủ đề hoặc tải lên/dán tài liệu giới hạn kiến thức.',
      });
      return;
    }

    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      'Hãy lập danh sách 3 chủ đề cho Ma trận đề kiểm tra định kì theo chuẩn Công văn 7991/BGDĐT-GDTrH.',
      `Môn: ${subject}, Lớp ${grade}.${scopeText ? ` Phạm vi: ${scopeText}.` : ''}`,
      grounding.instruction,
      useShortAnswer
        ? 'Cấu trúc tham chiếu: MC 12 câu, Đúng-Sai 2 câu, Trả lời ngắn 4 câu, Tự luận 3 câu.'
        : 'Không dùng Trả lời ngắn (saBiet=saHieu=saVd=0). Cấu trúc tham chiếu: MC 12 câu, Đúng-Sai 4 câu, Tự luận 3 câu.',
      'Viết tiếng Việt có dấu đầy đủ, trả về JSON đúng schema.',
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
          'Bạn là chuyên gia khảo thí Bộ GDĐT Việt Nam, thành thạo Công văn 7991. Trả về JSON hợp lệ.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            topics: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  topic: { type: Type.STRING },
                  unit: { type: Type.STRING },
                  outcomesBiet: { type: Type.STRING },
                  outcomesHieu: { type: Type.STRING },
                  outcomesVd: { type: Type.STRING },
                  competencyCode: { type: Type.STRING },
                  mcBiet: { type: Type.INTEGER },
                  mcHieu: { type: Type.INTEGER },
                  mcVd: { type: Type.INTEGER },
                  tfBiet: { type: Type.INTEGER },
                  tfHieu: { type: Type.INTEGER },
                  tfVd: { type: Type.INTEGER },
                  saBiet: { type: Type.INTEGER },
                  saHieu: { type: Type.INTEGER },
                  saVd: { type: Type.INTEGER },
                  essayBiet: { type: Type.INTEGER },
                  essayHieu: { type: Type.INTEGER },
                  essayVd: { type: Type.INTEGER },
                },
                required: [
                  'topic',
                  'unit',
                  'outcomesBiet',
                  'outcomesHieu',
                  'outcomesVd',
                  'competencyCode',
                  'mcBiet',
                  'mcHieu',
                  'mcVd',
                  'tfBiet',
                  'tfHieu',
                  'tfVd',
                  'saBiet',
                  'saHieu',
                  'saVd',
                  'essayBiet',
                  'essayHieu',
                  'essayVd',
                ],
              },
            },
          },
          required: ['topics'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as { topics?: TopicRow[] };
    const topics = rebalanceTopics(Array.isArray(parsed.topics) ? parsed.topics : [], useShortAnswer);
    res.status(200).json({ topics });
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
    res.status(502).json({ error: 'Không thể phân bổ ma trận từ Gemini AI lúc này.' });
  }
}
