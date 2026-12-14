import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import mammoth from 'mammoth';
import { rebalanceCV7991TopicsToStandard, type CV7991TopicRow } from './src/utils/cv7991';
import {
  stripOptionPrefix,
  stripQuestionPrefix,
  stripStatementPrefix,
} from './src/utils/examTools';

const FAST_GEMINI_MODEL = 'gemini-3.5-flash-lite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw === 'MISSING_GEMINI_API_KEY') {
    return {
      status: 503,
      message:
        'Chưa tìm thấy GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong mục Settings > Secrets của AI Studio.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'GEMINI_API_KEY không hợp lệ hoặc không có quyền truy cập. Vui lòng kiểm tra lại trong Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Đã chạm giới hạn lượt gọi Gemini API. Vui lòng thử lại sau ít phút hoặc kiểm tra hạn mức API key.',
    };
  }
  if (raw === 'AI_TIMEOUT') {
    return {
      status: 504,
      message: 'Gemini AI phản hồi chậm hơn dự kiến. Vui lòng thu gọn phạm vi hoặc thử lại.',
    };
  }
  if (raw.includes('UNAVAILABLE') || raw.includes('high demand') || raw.includes('"code":503')) {
    return {
      status: 503,
      message: 'Máy chủ Gemini AI đang cao điểm tạm thời. Vui lòng bấm thử lại sau vài giây.',
    };
  }
  return {
    status: 502,
    message: 'Không thể kết nối tới Gemini AI vào lúc này. Vui lòng thử lại.',
  };
}

async function generateWithTransientRetry<T>(fn: () => Promise<T>, timeoutMs = 50000): Promise<T> {
  const runWithTimeout = () =>
    Promise.race([
      fn(),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('AI_TIMEOUT')), timeoutMs);
      }),
    ]);

  try {
    return await runWithTimeout();
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('UNAVAILABLE') || raw.includes('high demand') || raw.includes('"code":503')) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      return await runWithTimeout();
    }
    throw err;
  }
}

interface LessonPlanBody {
  title?: string;
  subject?: string;
  grade?: number;
  durationMinutes?: number;
  focusNotes?: string;
}

interface Exam7991TopicInput {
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

interface ReferenceFilePayload {
  name?: string;
  mimeType?: string;
  dataBase64?: string;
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
  topics?: Exam7991TopicInput[];
  referenceText?: string;
  referenceFile?: ReferenceFilePayload | null;
}

const ALLOWED_INLINE_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

function buildReferenceGrounding(
  referenceText?: string,
  referenceFile?: ReferenceFilePayload | null
): {
  hasGrounding: boolean;
  inlinePart: { inlineData: { mimeType: string; data: string } } | null;
  groundingInstruction: string;
} {
  const cleanText = String(referenceText || '').trim().slice(0, 40000);
  let inlinePart: { inlineData: { mimeType: string; data: string } } | null = null;
  let fileLabel = '';

  if (referenceFile?.dataBase64 && referenceFile?.mimeType) {
    const mime = String(referenceFile.mimeType).trim().toLowerCase();
    if (!ALLOWED_INLINE_MIMES.has(mime)) {
      throw new Error('UNSUPPORTED_REFERENCE_FILE');
    }
    const base64 = String(referenceFile.dataBase64).replace(/^data:[^;]+;base64,/, '').trim();
    if (base64.length > 14_000_000) {
      throw new Error('REFERENCE_FILE_TOO_LARGE');
    }
    if (base64.length > 0) {
      inlinePart = { inlineData: { mimeType: mime, data: base64 } };
      fileLabel = String(referenceFile.name || 'tai-lieu-dinh-kem').trim().slice(0, 120);
    }
  }

  const hasGrounding = Boolean(cleanText || inlinePart);
  if (!hasGrounding) {
    return { hasGrounding: false, inlinePart: null, groundingInstruction: '' };
  }

  const parts: string[] = [
    '=== CHẾ ĐỘ BÁM SÁT TUYỆT ĐỐI TÀI LIỆU GIỚI HẠN KIẾN THỨC ===',
    inlinePart
      ? `Giáo viên đã tải lên tệp tài liệu giới hạn kiến thức: "${fileLabel}" (được đính kèm trong nội dung đa phương thức).`
      : '',
    cleanText
      ? `Nội dung tài liệu ôn tập / giới hạn kiến thức giáo viên cung cấp:\n"""\n${cleanText}\n"""`
      : '',
    'QUY TẮC BẮT BUỘC TUYỆT ĐỐI:',
    '1. CHỈ được phép xây dựng chủ đề, yêu cầu cần đạt, câu hỏi và đáp án dựa trên kiến thức, khái niệm, công thức, dữ kiện, ngữ liệu có trong TÀI LIỆU GIỚI HẠN KIẾN THỨC ở trên.',
    '2. TUYỆT ĐỐI KHÔNG tự ý đưa kiến thức, chương/bài hoặc thuật ngữ ngoài tài liệu, ngay cả khi thuộc cùng môn học và khối lớp.',
    '3. Mọi phương án đúng/sai và hướng dẫn chấm đều phải kiểm chứng được trực tiếp từ tài liệu đã cung cấp.',
  ].filter(Boolean);

  return {
    hasGrounding: true,
    inlinePart,
    groundingInstruction: parts.join('\n'),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/ai/lesson-plan', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as LessonPlanBody;
      const title = String(body.title || '').trim().slice(0, 180);
      const subject = String(body.subject || 'Tin học').trim().slice(0, 80);
      const grade = Math.min(12, Math.max(1, Math.round(Number(body.grade || 8))));
      const durationMinutes = Math.min(180, Math.max(15, Math.round(Number(body.durationMinutes || 45))));
      const focusNotes = String(body.focusNotes || '').trim().slice(0, 600);

      if (!title) {
        res.status(400).json({ error: 'Vui lòng nhập tên bài dạy hoặc chủ đề.' });
        return;
      }

      const ai = createGeminiClient();
      const prompt = [
        `Hãy soạn Kế hoạch bài dạy chi tiết theo chuẩn Công văn 5512/BGDĐT-GDTrH của Bộ GDĐT Việt Nam (Chương trình GDPT 2018).`,
        `- Tên bài dạy: ${title}`,
        `- Môn học: ${subject}`,
        `- Khối lớp: Lớp ${grade}`,
        `- Thời lượng: ${durationMinutes} phút`,
        focusNotes ? `- Trọng tâm yêu cầu của giáo viên: ${focusNotes}` : '',
        `Yêu cầu trình bày bằng tiếng Việt chuẩn sư phạm, rõ ràng, thực tế trên lớp học phổ thông.`,
        `Mục tiêu phải tách rõ 3 phần: Kiến thức, Năng lực (năng lực chung & đặc thù), Phẩm chất.`,
        `Tiến trình dạy học phải gồm đủ 4 hoạt động: Hoạt động 1: Khởi động; Hoạt động 2: Hình thành kiến thức mới; Hoạt động 3: Luyện tập; Hoạt động 4: Vận dụng, ghi rõ mục tiêu, nội dung, sản phẩm và tổ chức thực hiện ngắn gọn, súc tích.`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await generateWithTransientRetry(() =>
        ai.models.generateContent({
          model: FAST_GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction:
              'Bạn là chuyên gia sư phạm Việt Nam am hiểu Chương trình GDPT 2018 và Công văn 5512. Luôn trả về JSON đúng cấu trúc yêu cầu.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: 'Tên bài dạy hoàn chỉnh' },
                objectives: {
                  type: Type.STRING,
                  description: 'Mục tiêu về Kiến thức, Năng lực và Phẩm chất',
                },
                materials: {
                  type: Type.STRING,
                  description: 'Thiết bị dạy học và học liệu của giáo viên và học sinh',
                },
                activities: {
                  type: Type.STRING,
                  description: 'Tiến trình 4 hoạt động Khởi động, Hình thành kiến thức, Luyện tập, Vận dụng',
                },
              },
              required: ['title', 'objectives', 'materials', 'activities'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/extract-reference', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        fileName?: string;
        dataBase64?: string;
      };
      const fileName = String(body.fileName || '').toLowerCase();
      const base64 = String(body.dataBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
      if (!base64) {
        res.status(400).json({ error: 'Tệp tải lên trống hoặc không đọc được.' });
        return;
      }
      if (base64.length > 14_000_000) {
        res.status(413).json({ error: 'Dung lượng tệp vượt quá 10 MB. Vui lòng chọn tệp nhỏ hơn.' });
        return;
      }
      const buffer = Buffer.from(base64, 'base64');
      let text = '';

      if (fileName.endsWith('.docx')) {
        const result = await mammoth.extractRawText({ buffer });
        text = result.value || '';
      } else {
        const rawText = buffer.toString('utf8');
        if (/<html|<!doctype/i.test(rawText)) {
          text = rawText
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>');
        } else {
          text = rawText;
        }
      }

      const normalized = text
        .replace(/\r\n/g, '\n')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, 40000);

      if (!normalized) {
        res.status(400).json({
          error:
            'Không trích xuất được văn bản từ tệp này (nếu là Word .doc nhị phân cũ, vui lòng lưu thành .docx hoặc .pdf rồi tải lại).',
        });
        return;
      }
      res.json({ text: normalized });
    } catch {
      res.status(400).json({
        error:
          'Không đọc được định dạng tệp này. Hãy dùng tệp .docx, .pdf, .txt hoặc ảnh trang sách.',
      });
    }
  });

  app.post('/api/ai/exam-7991', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Exam7991Body;
      const subject = String(body.subject || 'Toán học').trim().slice(0, 80);
      const grade = Math.min(12, Math.max(1, Math.round(Number(body.grade || 8))));
      const examTitle = String(body.examTitle || 'Kiểm tra định kì').trim().slice(0, 140);
      const durationMinutes = Math.min(180, Math.max(15, Math.round(Number(body.durationMinutes || 90))));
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

      const grounding = buildReferenceGrounding(body.referenceText, body.referenceFile);

      const totals = topics.reduce(
        (acc, t) => {
          acc.mc += enableMc ? (t.mcBiet || 0) + (t.mcHieu || 0) + (t.mcVd || 0) : 0;
          acc.tf += enableTf ? (t.tfBiet || 0) + (t.tfHieu || 0) + (t.tfVd || 0) : 0;
          acc.sa += useShortAnswer ? (t.saBiet || 0) + (t.saHieu || 0) + (t.saVd || 0) : 0;
          acc.essay += enableEssay ? (t.essayBiet || 0) + (t.essayHieu || 0) + (t.essayVd || 0) : 0;
          return acc;
        },
        { mc: 0, tf: 0, sa: 0, essay: 0 }
      );

      const matrixSummaryText = topics
        .map(
          (t, i) =>
            `${i + 1}. ${t.topic} (${t.unit}) | Yêu cầu: Biết: ${t.outcomesBiet}; Hiểu: ${t.outcomesHieu}; VD: ${t.outcomesVd}; Năng lực: ${t.competencyCode}\n   Số câu: Nhiều lựa chọn (B=${enableMc ? t.mcBiet : 0}, H=${enableMc ? t.mcHieu : 0}, VD=${enableMc ? t.mcVd : 0}); Đúng-Sai (B=${enableTf ? t.tfBiet : 0}, H=${enableTf ? t.tfHieu : 0}, VD=${enableTf ? t.tfVd : 0}); Trả lời ngắn (B=${useShortAnswer ? t.saBiet : 0}, H=${useShortAnswer ? t.saHieu : 0}, VD=${useShortAnswer ? t.saVd : 0}); Tự luận (B=${enableEssay ? t.essayBiet : 0}, H=${enableEssay ? t.essayHieu : 0}, VD=${enableEssay ? t.essayVd : 0}).`
        )
        .join('\n');

      const ai = createGeminiClient();
      const prompt = [
        `Hãy xây dựng trọn bộ BẢN ĐẶC TẢ, ĐỀ KIỂM TRA và HƯỚNG DẪN CHẤM chuẩn theo Công văn 7991/BGDĐT-GDTrH ngày 17/12/2024 của Bộ GDĐT (Thông tư 22/2021, Chương trình GDPT 2018).`,
        `Thông tin chung: Môn ${subject}, Lớp ${grade}, Kỳ kiểm tra: ${examTitle}, Thời gian: ${durationMinutes} phút.`,
        grounding.groundingInstruction,
        `Cơ cấu ma trận bắt buộc tuân thủ CHÍNH XÁC số lượng câu ở từng phần và từng mức độ Biết / Hiểu / Vận dụng:`,
        matrixSummaryText,
        `Tổng số câu bắt buộc phải tạo:`,
        `- multipleChoice (Nhiều lựa chọn A/B/C/D, mỗi câu ${pointsPerMc} điểm): đúng ${totals.mc} câu${!enableMc || totals.mc === 0 ? ' (trả về mảng rỗng [] vì đề không sử dụng phần này)' : ''}. LƯU Ý ĐỊNH DẠNG: trong mảng options[] CHỈ ghi nội dung phương án (ví dụ "Lỗi cú pháp"), TUYỆT ĐỐI KHÔNG tự thêm chữ cái "A. ", "B. ", "C. ", "D. " ở đầu mỗi phần tử options[], và KHÔNG ghi "Câu 1:" ở đầu prompt.`,
        `- trueFalse (Đúng - Sai, tối đa ${pointsPerTf} điểm/câu; mỗi câu có 1 dẫn đề và đúng ${tfStatementsPerQuestion} ý ${tfLabels.join(', ')}): đúng ${totals.tf} câu${!enableTf || totals.tf === 0 ? ' (trả về mảng rỗng [] vì đề không sử dụng phần này)' : ''}. KHÔNG thêm "a) ", "b) "... vào đầu statements[].text và KHÔNG thêm "Câu 1:" vào đầu stem; statements[].label phải lần lượt là ${tfLabels.join(', ')}.`,
        `- shortAnswer (Trả lời ngắn, mỗi câu ${pointsPerSa} điểm): đúng ${totals.sa} câu${!useShortAnswer || totals.sa === 0 ? ' (trả về mảng rỗng [] vì đề không sử dụng trả lời ngắn)' : ''}.`,
        `- essay (Tự luận, mỗi câu ${pointsPerEssay} điểm): đúng ${totals.essay} câu${!enableEssay || totals.essay === 0 ? ' (trả về mảng rỗng [] vì đề không sử dụng tự luận)' : `, mỗi câu có hướng dẫn chấm chia từng bước điểm cộng lại bằng đúng ${pointsPerEssay}`}.`,
        `Yêu cầu học thuật & trình bày: BẮT BUỘC viết toàn bộ nội dung (đặc tả, câu hỏi, phương án, đáp án, giải thích, hướng dẫn chấm) bằng tiếng Việt CÓ DẤU ĐẦY ĐỦ, chuẩn chính tả (tuyệt đối KHÔNG viết không dấu kiểu "cu phap" hay "Biet"); trường level chỉ ghi đúng một trong ba giá trị "Biết", "Hiểu", "Vận dụng". Câu hỏi chính xác khoa học${grounding.hasGrounding ? ' và TUYỆT ĐỐI chỉ lấy kiến thức trong tài liệu giới hạn ở trên' : ' theo SGK GDPT 2018 Việt Nam'}, tính toán kiểm tra kỹ trước khi ghi đáp án. Biểu thức toán học viết bằng ký hiệu Unicode chuẩn Word (ví dụ: a/b, x², ≠, ≤, ≥, ΔABC ∽ ΔDEF, ∠AHB, ·, ⇒, °, √x), KHÔNG dùng mã LaTeX có dấu gạch chéo như \\frac, \\neq, \\Delta. Phần giải thích ngắn gọn, dứt khoát, tuyệt đối không ghi lời nháp hay tự sửa ("khoan...", "chỉnh lại...").`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const contents = grounding.inlinePart
        ? { parts: [grounding.inlinePart, { text: prompt }] }
        : prompt;

      const response = await generateWithTransientRetry(() =>
        ai.models.generateContent({
          model: FAST_GEMINI_MODEL,
          contents,
          config: {
            systemInstruction:
              'Bạn là chuyên gia khảo thí Bộ GDĐT Việt Nam, thành thạo Công văn 7991/BGDĐT-GDTrH. Luôn viết tiếng Việt CÓ DẤU ĐẦY ĐỦ (không bao giờ viết không dấu), kiểm tra tính đúng đắn toán học trước khi xuất JSON, sinh chính xác số lượng câu hỏi theo ma trận, KHÔNG tự thêm ký hiệu "A. ", "B. ", "a) ", "Câu N:" vào nội dung câu hỏi/đáp án, viết công thức dạng Unicode sạch sẽ (không dùng cú pháp LaTeX \\frac/\\neq), giải thích ngắn gọn súc tích. Nếu có tài liệu giới hạn kiến thức, tuyệt đối không ra câu hỏi ngoài tài liệu.',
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
                      options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      correctIndex: { type: Type.INTEGER },
                      explanation: { type: Type.STRING },
                    },
                    required: ['number', 'topic', 'level', 'prompt', 'options', 'correctIndex', 'explanation'],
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
        })
      );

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

      res.json({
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
      const raw = err instanceof Error ? err.message : '';
      if (raw === 'UNSUPPORTED_REFERENCE_FILE') {
        res.status(400).json({ error: 'Định dạng tệp đính kèm không được hỗ trợ. Vui lòng chọn PDF, DOCX, TXT hoặc ảnh.' });
        return;
      }
      if (raw === 'REFERENCE_FILE_TOO_LARGE') {
        res.status(413).json({ error: 'Dung lượng tệp vượt quá 10 MB.' });
        return;
      }
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/matrix-topics', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        subject?: string;
        grade?: number;
        scopeText?: string;
        useShortAnswer?: boolean;
        referenceText?: string;
        referenceFile?: ReferenceFilePayload | null;
      };
      const subject = String(body.subject || 'Toán học').trim().slice(0, 80);
      const grade = Math.min(12, Math.max(1, Math.round(Number(body.grade || 8))));
      const scopeText = String(body.scopeText || '').trim().slice(0, 800);
      const useShortAnswer = Boolean(body.useShortAnswer);
      const grounding = buildReferenceGrounding(body.referenceText, body.referenceFile);

      if (!scopeText && !grounding.hasGrounding) {
        res.status(400).json({
          error: 'Vui lòng nhập phạm vi chương/chủ đề hoặc tải lên/dán tài liệu giới hạn kiến thức.',
        });
        return;
      }

      const ai = createGeminiClient();
      const prompt = [
        `Hãy lập danh sách 3 chủ đề cho Ma trận đề kiểm tra định kì theo chuẩn Công văn 7991/BGDĐT-GDTrH.`,
        `Môn: ${subject}, Lớp ${grade}.${scopeText ? ` Ghi chú phạm vi của giáo viên: ${scopeText}.` : ''}`,
        grounding.groundingInstruction,
        useShortAnswer
          ? `Tổng điểm toàn đề phải đúng 10 điểm với 4 dạng: Nhiều lựa chọn 12 câu (0,25đ/câu = 3đ), Đúng-Sai 2 câu (1đ/câu = 2đ), Trả lời ngắn 4 câu (0,5đ/câu = 2đ), Tự luận 3 câu (1đ/câu = 3đ). Tỉ lệ điểm theo mức độ: Biết 40% (4đ), Hiểu 30% (3đ), Vận dụng 30% (3đ).`
          : `Môn này không dùng Trả lời ngắn (đặt saBiet=0, saHieu=0, saVd=0). Tổng điểm toàn đề phải đúng 10 điểm: Nhiều lựa chọn 12 câu (0,25đ/câu = 3đ), Đúng-Sai 4 câu (1đ/câu = 4đ), Tự luận 3 câu (1đ/câu = 3đ). Tỉ lệ điểm theo mức độ: Biết 40% (4đ), Hiểu 30% (3đ), Vận dụng 30% (3đ).`,
        `Hãy điền đầy đủ tên chủ đề, đơn vị kiến thức, yêu cầu cần đạt Biết/Hiểu/Vận dụng, mã năng lực và số câu từng ô${grounding.hasGrounding ? ' ĐÚNG THEO nội dung trong tài liệu giới hạn ở trên' : ''}. Bắt buộc viết bằng tiếng Việt có dấu đầy đủ, chuẩn sư phạm.`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const contents = grounding.inlinePart
        ? { parts: [grounding.inlinePart, { text: prompt }] }
        : prompt;

      const response = await generateWithTransientRetry(() =>
        ai.models.generateContent({
          model: FAST_GEMINI_MODEL,
          contents,
          config: {
            systemInstruction:
              'Bạn là chuyên gia khảo thí Bộ GDĐT Việt Nam, am hiểu Công văn 7991. Luôn viết tiếng Việt CÓ DẤU ĐẦY ĐỦ, phân bổ số câu cộng lại đạt chuẩn 10 điểm và trả về JSON đúng schema. Nếu có tài liệu giới hạn kiến thức, chỉ lấy các chủ đề và yêu cầu cần đạt nằm trong tài liệu đó.',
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
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        topics?: CV7991TopicRow[];
      };
      const rawTopics = Array.isArray(parsed.topics) ? parsed.topics : [];
      const normalizedTopics = rebalanceCV7991TopicsToStandard(rawTopics, useShortAnswer);
      res.json({ topics: normalizedTopics });
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw === 'UNSUPPORTED_REFERENCE_FILE') {
        res.status(400).json({ error: 'Định dạng tệp đính kèm không được hỗ trợ. Vui lòng chọn PDF, DOCX, TXT hoặc ảnh.' });
        return;
      }
      if (raw === 'REFERENCE_FILE_TOO_LARGE') {
        res.status(413).json({ error: 'Dung lượng tệp vượt quá 10 MB.' });
        return;
      }
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/clone-questions', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        subject?: string;
        grade?: number;
        topicHint?: string;
        count?: number;
        sampleQuestions?: { prompt: string; options: string[] }[];
      };
      const subject = String(body.subject || 'Tin học').trim().slice(0, 80);
      const grade = Math.min(12, Math.max(1, Math.round(Number(body.grade || 8))));
      const topicHint = String(body.topicHint || '').trim().slice(0, 240);
      const count = Math.min(8, Math.max(1, Math.round(Number(body.count || 3))));
      const samples = Array.isArray(body.sampleQuestions) ? body.sampleQuestions.slice(0, 4) : [];

      if (samples.length === 0 && !topicHint) {
        res.status(400).json({ error: 'Cần ít nhất 1 câu hỏi mẫu hoặc chủ đề để nhân bản đề.' });
        return;
      }

      const sampleText = samples
        .map((s, idx) => `${idx + 1}. ${s.prompt} (${(s.options || []).join(' | ')})`)
        .join('\n');

      const ai = createGeminiClient();
      const prompt = [
        `Hãy tạo đúng ${count} câu hỏi trắc nghiệm 4 lựa chọn (A/B/C/D) mới tương đương về mức độ và dạng bài để nhân bản đề thi cho Môn ${subject}, Lớp ${grade}.`,
        topicHint ? `Chủ đề ưu tiên: ${topicHint}.` : '',
        sampleText ? `Câu hỏi mẫu tham khảo để tạo biến thể tương tự (không lặp lại nguyên văn):\n${sampleText}` : '',
        `Mỗi câu phải có đúng 4 phương án khác nhau (CHỈ ghi nội dung phương án, KHÔNG thêm "A. ", "B. ", "C. ", "D. " ở đầu), 1 đáp án đúng (correctIndex từ 0 đến 3) và level là một trong: nhan_biet, thong_hieu, van_dung.`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const response = await generateWithTransientRetry(() =>
        ai.models.generateContent({
          model: FAST_GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction:
              'Bạn là chuyên gia ra đề kiểm tra phổ thông Việt Nam. Luôn trả về câu hỏi mới chính xác khoa học dạng JSON đúng schema. Không tự thêm "A. ", "B. ", "Câu N:" vào nội dung.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      prompt: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      correctIndex: { type: Type.INTEGER },
                      level: {
                        type: Type.STRING,
                        description: 'Một trong: nhan_biet, thong_hieu, van_dung',
                      },
                    },
                    required: ['prompt', 'options', 'correctIndex', 'level'],
                  },
                },
              },
              required: ['questions'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        questions?: {
          prompt?: string;
          options?: string[];
          correctIndex?: number;
          level?: string;
        }[];
      };
      const normalizeLevel = (raw?: string): 'nhan_biet' | 'thong_hieu' | 'van_dung' | 'van_dung_cao' => {
        const s = String(raw || '').toLowerCase();
        if (s.includes('nhan_biet') || s.includes('nhận biết') || s.includes('biết')) {
          return 'nhan_biet';
        }
        if (s.includes('van_dung_cao') || s.includes('vận dụng cao')) {
          return 'van_dung_cao';
        }
        if (s.includes('van_dung') || s.includes('vận dụng')) {
          return 'van_dung';
        }
        return 'thong_hieu';
      };
      const questions = (Array.isArray(parsed.questions) ? parsed.questions : [])
        .map((q) => {
          const opts = Array.isArray(q.options)
            ? q.options.map((o) => stripOptionPrefix(String(o))).filter(Boolean).slice(0, 4)
            : [];
          const cleanPrompt = stripQuestionPrefix(q.prompt ?? '');
          if (!cleanPrompt || opts.length < 4) return null;
          return {
            prompt: cleanPrompt,
            options: opts,
            correctIndex: Math.min(3, Math.max(0, Math.round(Number(q.correctIndex) || 0))),
            level: normalizeLevel(q.level),
          };
        })
        .filter((q): q is NonNullable<typeof q> => q !== null);
      res.json({ questions });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tri Thuc So server running at http://0.0.0.0:${PORT}`);
  });
}

void startServer();
