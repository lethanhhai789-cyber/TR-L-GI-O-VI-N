type Mode = 'extract' | 'allocate' | 'generate-exam';

interface NormalizedFile {
  name: string;
  mimeType: string;
  textContent: string;
  base64: string;
}

const INLINE_MEDIA_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const TEXT_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.tsv',
  '.json',
  '.log',
  '.py',
  '.js',
  '.ts',
  '.tsx',
  '.jsx',
  '.html',
  '.css',
  '.sql',
  '.xml',
  '.yaml',
  '.yml',
]);

const OFFICE_ZIP_EXTENSIONS = new Set(['.docx', '.xlsx', '.pptx', '.odt', '.ods']);

const MAX_BASE64_CHARS = 11_000_000; // ~8MB file sau mã hóa base64
const MAX_TEXT_CHARS = 45_000;
const MAX_FILES = 8;

function setCors(res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function getExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

function stripDataUrlPrefix(input: string): { mimeFromUrl: string; cleanBase64: string } {
  const trimmed = input.trim();
  if (trimmed.startsWith('data:')) {
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx > 0) {
      const header = trimmed.slice(5, commaIdx);
      const mimeFromUrl = header.split(';')[0]?.trim().toLowerCase() || '';
      return {
        mimeFromUrl,
        cleanBase64: trimmed.slice(commaIdx + 1).replace(/\s+/g, ''),
      };
    }
  }
  return { mimeFromUrl: '', cleanBase64: trimmed.replace(/\s+/g, '') };
}

function detectMimeType(file: NormalizedFile, mimeFromUrl: string, cleanBase64: string): string {
  const explicit = (file.mimeType || mimeFromUrl || '').trim().toLowerCase();
  if (explicit === 'image/jpg') return 'image/jpeg';
  if (INLINE_MEDIA_MIMES.has(explicit)) return explicit;

  const ext = getExtension(file.name);
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.csv') return 'text/csv';
  if (ext === '.md' || ext === '.markdown') return 'text/markdown';
  if (ext === '.json') return 'application/json';
  if (TEXT_EXTENSIONS.has(ext)) return 'text/plain';

  // Nhận diện nhanh PDF qua magic bytes "%PDF" -> "JVBERi0"
  if (cleanBase64.startsWith('JVBERi0')) return 'application/pdf';
  // Nhận diện PNG -> "iVBORw0KGgo"
  if (cleanBase64.startsWith('iVBORw0KGgo')) return 'image/png';
  // Nhận diện JPEG -> "/9j/"
  if (cleanBase64.startsWith('/9j/')) return 'image/jpeg';

  return explicit || 'application/octet-stream';
}

function looksLikeZipOrOffice(name: string, mimeType: string, cleanBase64: string): boolean {
  const ext = getExtension(name);
  if (OFFICE_ZIP_EXTENSIONS.has(ext)) return true;
  if (
    mimeType.includes('openxmlformats') ||
    mimeType.includes('vnd.ms-word') ||
    mimeType.includes('vnd.ms-excel') ||
    mimeType.includes('vnd.ms-powerpoint')
  ) {
    return true;
  }
  return cleanBase64.startsWith('UEsDB');
}

function normalizeBody(req: any): any {
  if (req?.body == null) return {};
  if (typeof req.body === 'string') {
    const trimmed = req.body.trim();
    if (!trimmed) return {};
    return JSON.parse(trimmed);
  }
  if (Buffer.isBuffer(req.body)) {
    const str = req.body.toString('utf8').trim();
    return str ? JSON.parse(str) : {};
  }
  return req.body;
}

function normalizeFiles(body: any): NormalizedFile[] {
  const rawList: any[] = [];

  if (Array.isArray(body?.files)) rawList.push(...body.files);
  if (Array.isArray(body?.attachments)) rawList.push(...body.attachments);
  if (Array.isArray(body?.data?.files)) rawList.push(...body.data.files);

  if (body?.file && typeof body.file === 'object') {
    rawList.push(body.file);
  }

  const singleBase64 =
    body?.dataBase64 ??
    body?.base64 ??
    body?.dataUrl ??
    body?.fileBase64 ??
    body?.base64Data ??
    body?.data?.dataBase64 ??
    body?.data?.base64 ??
    '';

  const singleText =
    body?.fileText ??
    body?.textContent ??
    body?.data?.textContent ??
    '';

  if (rawList.length === 0 && (singleBase64 || singleText)) {
    rawList.push({
      name: body?.fileName ?? body?.name ?? body?.data?.fileName ?? 'tai-lieu.txt',
      mimeType: body?.mimeType ?? body?.type ?? body?.data?.mimeType ?? '',
      textContent: singleText,
      base64: singleBase64,
    });
  }

  return rawList
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      name: String(
        item.name ?? item.fileName ?? body?.fileName ?? 'tai-lieu.txt'
      ).trim(),
      mimeType: String(
        item.mimeType ?? item.type ?? body?.mimeType ?? ''
      ).trim(),
      textContent: String(
        item.textContent ??
          item.text ??
          item.content ??
          item.rawText ??
          item.extractedText ??
          ''
      ),
      base64: String(
        item.dataBase64 ??
          item.base64 ??
          item.dataUrl ??
          item.fileBase64 ??
          item.base64Data ??
          item.data ??
          ''
      ),
    }));
}

function collectFallbackText(body: any): string {
  const candidates = [
    body?.referenceText,
    body?.data?.referenceText,
    body?.data?.text,
    body?.rawText,
    body?.extractedText,
    body?.prompt,
    body?.notes,
    body?.topicScope,
    !Array.isArray(body?.files) ? body?.text : '',
    !Array.isArray(body?.files) ? body?.content : '',
  ];

  return candidates
    .filter((v) => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim())
    .join('\n\n');
}

function inferMode(body: any): Mode {
  const raw = String(body?.mode || '').trim().toLowerCase();
  if (raw === 'extract' || raw === 'allocate' || raw === 'generate-exam') {
    return raw;
  }
  if (raw === 'generate_exam' || raw === 'exam') return 'generate-exam';
  if (raw === 'matrix' || raw === 'allocation') return 'allocate';
  if (body?.matrix && typeof body.matrix === 'object') return 'generate-exam';
  if (body?.matrixConfig && typeof body.matrixConfig === 'object') return 'allocate';
  return 'extract';
}

function extractGeminiText(data: any): string {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((p: any) => (typeof p?.text === 'string' ? p.text : ''))
    .join('\n')
    .trim();
}

function parseJsonLoose(raw: string): any {
  try {
    return JSON.parse(raw);
  } catch {
    const cleaned = raw
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    try {
      return JSON.parse(cleaned);
    } catch {
      return null;
    }
  }
}

async function callGemini(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  parts: any[];
  jsonMode?: boolean;
}): Promise<string> {
  const endpoint = `[https://generativelanguage.googleapis.com/v1beta/models/$](https://generativelanguage.googleapis.com/v1beta/models/$){encodeURIComponent(
    params.model
  )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  const payload: any = {
    system_instruction: {
      parts: [{ text: params.systemInstruction }],
    },
    contents: [{ role: 'user', parts: params.parts }],
    generationConfig: {
      temperature: params.jsonMode ? 0.2 : 0.35,
      ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err: any = new Error(
      data?.error?.message || `Gemini API error (${response.status})`
    );
    err.status = response.status;
    err.details = data;
    throw err;
  }

  return extractGeminiText(data);
}

export default async function handler(req: any, res: any) {
  setCors(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({
      ok: false,
      error: 'Method not allowed. Use POST.',
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      ok: false,
      error: 'Thiếu GEMINI_API_KEY trên Vercel Environment Variables.',
    });
  }

  let body: any;
  try {
    body = normalizeBody(req);
  } catch {
    return res.status(400).json({
      ok: false,
      error: 'Payload JSON không hợp lệ.',
    });
  }

  const mode = inferMode(body);
  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const files = normalizeFiles(body);

  const parts: any[] = [];
  const fileLabels: string[] = [];
  const unsupportedFiles: string[] = [];

  for (const file of files.slice(0, MAX_FILES)) {
    fileLabels.push(file.name);

    if (file.textContent.trim()) {
      parts.push({
        text: `[Tài liệu: ${file.name}]\n${file.textContent.slice(0, MAX_TEXT_CHARS)}`,
      });
    }

    if (file.base64.trim()) {
      const { mimeFromUrl, cleanBase64 } = stripDataUrlPrefix(file.base64);
      if (!cleanBase64) continue;

      if (cleanBase64.length > MAX_BASE64_CHARS) {
        return res.status(413).json({
          ok: false,
          error: `Tệp "${file.name}" vượt giới hạn gửi trực tiếp (~8MB). Hãy tách nhỏ hoặc chuyển sang PDF/TXT gọn hơn.`,
        });
      }

      const detectedMime = detectMimeType(file, mimeFromUrl, cleanBase64);

      if (INLINE_MEDIA_MIMES.has(detectedMime)) {
        parts.push({
          inline_data: {
            mime_type: detectedMime,
            data: cleanBase64,
          },
        });
      } else if (looksLikeZipOrOffice(file.name, detectedMime, cleanBase64)) {
        unsupportedFiles.push(file.name);
      } else {
        const decoded = Buffer.from(cleanBase64, 'base64').toString('utf8').trim();
        if (decoded) {
          parts.push({
            text: `[Tệp ${file.name} (${detectedMime})]\n${decoded.slice(0, MAX_TEXT_CHARS)}`,
          });
        }
      }
    }
  }

  const fallbackText = collectFallbackText(body);
  if (fallbackText) {
    parts.push({
      text: `[Nội dung tham chiếu bổ sung]\n${fallbackText.slice(0, MAX_TEXT_CHARS)}`,
    });
  }

  if (parts.length === 0) {
    const officeHint =
      unsupportedFiles.length > 0
        ? ` Tệp ${unsupportedFiles.join(', ')} là định dạng Word/Excel nén chưa có văn bản trích xuất; hãy chuyển sang PDF/TXT hoặc trích xuất chữ ở trình duyệt trước khi gửi.`
        : '';

    return res.status(400).json({
      ok: false,
      error: `Chưa có tệp hoặc nội dung tham chiếu hợp lệ để xử lý.${officeHint}`.trim(),
      receivedKeys: Object.keys(body || {}),
      filesCount: files.length,
      unsupportedFiles,
    });
  }

  try {
    if (mode === 'extract') {
      const text = await callGemini({
        apiKey,
        model,
        systemInstruction:
          'Bạn là trợ lý trích xuất học liệu phổ thông Việt Nam. Trích xuất đầy đủ chương/bài, khái niệm, công thức, ví dụ/mã lệnh và yêu cầu cần đạt theo Markdown rõ ràng. Không tự bịa thêm ngoài tài liệu.',
        parts: [
          {
            text: `Danh sách tệp: ${
              fileLabels.join(', ') || 'nhập tay'
            }. Hãy trích xuất nội dung sạch thành Markdown.`,
          },
          ...parts,
        ],
      });

      return res.status(200).json({
        ok: true,
        mode,
        text,
        extractedText: text,
        content: text,
        unsupportedFiles,
      });
    }

    if (mode === 'allocate') {
      const matrixConfig = body.matrixConfig || {
        subject: body.subject || 'Tin học',
        grade: body.grade || '10',
        totalQuestions: Number(body.totalQuestions) || 28,
        ratios: body.ratios || { nhanBiet: 0.4, thongHieu: 0.3, vanDung: 0.3 },
      };

      const rawJson = await callGemini({
        apiKey,
        model,
        jsonMode: true,
        systemInstruction:
          'Bạn là chuyên gia khảo thí theo Công văn 7991/BGDĐT. Phân bổ ma trận đề kiểm tra bám sát tài liệu và trả về JSON hợp lệ.',
        parts: [
          {
            text:
              'Cấu hình ma trận:\n' +
              JSON.stringify(matrixConfig, null, 2) +
              '\nTrả về đúng cấu trúc JSON:\n' +
              '{"overview":{"subject":"","grade":"","totalQuestions":0},"rows":[{"topic":"","objective":"","nhanBiet":0,"thongHieu":0,"vanDung":0,"questionTypes":["MCQ"]}]}',
          },
          ...parts,
        ],
      });

      const matrix = parseJsonLoose(rawJson);
      return res.status(200).json({
        ok: true,
        mode,
        matrix,
        rawText: rawJson,
        unsupportedFiles,
      });
    }

    const matrix = body.matrix || {};
    const examOptions = body.examOptions || {
      title: body.title || 'Đề kiểm tra',
      durationMinutes: Number(body.durationMinutes) || 45,
      includeAnswerKey: true,
    };

    const rawJson = await callGemini({
      apiKey,
      model,
      jsonMode: true,
      systemInstruction:
        'Bạn là giáo viên ra đề chuẩn Công văn 7991. Sinh đề kiểm tra đúng số lượng và mức độ theo ma trận, kèm đáp án và lời giải ngắn gọn, trả về JSON hợp lệ.',
      parts: [
        {
          text:
            'Tùy chọn đề:\n' +
            JSON.stringify(examOptions, null, 2) +
            '\nMa trận đã phân bổ:\n' +
            JSON.stringify(matrix, null, 2) +
            '\nTrả về đúng cấu trúc JSON:\n' +
            '{"title":"","durationMinutes":45,"sections":[{"name":"","questions":[{"id":1,"topic":"","level":"NB|TH|VD","type":"MCQ|TF|SHORT|ESSAY","prompt":"","options":["A.","B.","C.","D."],"answer":"","explanation":""}]}]}',
        },
        ...parts,
      ],
    });

    const exam = parseJsonLoose(rawJson);
    return res.status(200).json({
      ok: true,
      mode,
      exam,
      rawText: rawJson,
      unsupportedFiles,
    });
  } catch (err: any) {
    const status = typeof err?.status === 'number' ? err.status : 500;
    return res.status(status).json({
      ok: false,
      mode,
      error: err?.message || 'Lỗi xử lý AI phía máy chủ.',
      upstreamStatus: err?.status,
      details: err?.details,
    });
  }
}
