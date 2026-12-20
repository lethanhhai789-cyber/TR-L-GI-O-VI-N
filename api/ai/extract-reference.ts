type Mode = 'extract' | 'allocate' | 'generate-exam';

interface UploadedFilePayload {
  name?: string;
  mimeType?: string;
  textContent?: string;
  base64?: string;
}

const SAFE_INLINE_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/csv',
  'text/markdown',
]);

function setCors(res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function extractGeminiText(data: any): string {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((p: any) => (typeof p?.text === 'string' ? p.text : ''))
    .join('\n')
    .trim();
}

function parseJsonLoose(raw: string) {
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

function inferMimeType(file: UploadedFilePayload, cleanBase64: string): string {
  if (file.mimeType && SAFE_INLINE_MIMES.has(file.mimeType)) {
    return file.mimeType;
  }

  const lower = (file.name || '').toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'text/markdown';
  if (lower.endsWith('.txt')) return 'text/plain';

  if (file.base64?.startsWith('data:')) {
    const mime = file.base64.slice(5, file.base64.indexOf(';')).trim();
    if (mime) return mime;
  }

  return cleanBase64 ? 'application/pdf' : 'text/plain';
}

function normalizeFiles(body: any): UploadedFilePayload[] {
  const rawFiles = Array.isArray(body?.files)
    ? body.files
    : Array.isArray(body?.attachments)
    ? body.attachments
    : Array.isArray(body?.data?.files)
    ? body.data.files
    : body?.file
    ? [body.file]
    : body?.base64 || body?.dataUrl || body?.fileBase64 || body?.text || body?.content
    ? [
        {
          name: body.fileName || body.name || 'document',
          mimeType: body.mimeType || body.type || '',
          textContent: body.text ?? body.content ?? '',
          base64: body.base64 ?? body.dataUrl ?? body.fileBase64 ?? '',
        },
      ]
    : [];

  return rawFiles.map((f: any) => ({
    name: f?.name || f?.fileName || 'tai-lieu.txt',
    mimeType: f?.mimeType || f?.type || '',
    textContent:
      f?.textContent ?? f?.text ?? f?.content ?? f?.rawText ?? f?.dataText ?? '',
    base64:
      f?.base64 ?? f?.dataUrl ?? f?.fileBase64 ?? f?.base64Data ?? f?.data ?? '',
  }));
}

function collectFallbackText(body: any): string {
  const candidates = [
    body?.referenceText,
    body?.data?.referenceText,
    body?.data?.text,
    body?.text,
    body?.content,
    body?.rawText,
    body?.prompt,
    body?.notes,
    body?.topicScope,
  ];

  return candidates
    .filter((v: any) => typeof v === 'string' && v.trim())
    .join('\n\n')
    .trim();
}

async function callGemini(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  parts: any[];
  jsonMode?: boolean;
}) {
  const url = `[https://generativelanguage.googleapis.com/v1beta/models/$](https://generativelanguage.googleapis.com/v1beta/models/$){encodeURIComponent(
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

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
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
    return res
      .status(405)
      .json({ ok: false, error: 'Method not allowed. Use POST.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      ok: false,
      error: 'Thiếu GEMINI_API_KEY trên Vercel Environment Variables.',
    });
  }

  try {
    const body =
      typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const mode: Mode = body.mode || 'extract';
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

    const files = normalizeFiles(body);
    const parts: any[] = [];
    const fileLabels: string[] = [];

    for (const file of files.slice(0, 8)) {
      const name = file.name || 'tai-lieu';
      fileLabels.push(name);

      if (typeof file.textContent === 'string' && file.textContent.trim()) {
        parts.push({
          text: `[Tài liệu: ${name}]\n${file.textContent.slice(0, 45000)}`,
        });
      }

      const rawBase64 = typeof file.base64 === 'string' ? file.base64 : '';
      if (rawBase64.trim()) {
        const cleanBase64 = rawBase64.includes(',')
          ? rawBase64.split(',')[1]
          : rawBase64;

        if (cleanBase64.length > 11_000_000) {
          return res.status(413).json({
            ok: false,
            error: `Tệp "${name}" vượt giới hạn gửi trực tiếp (~8MB). Hãy tách nhỏ hoặc chuyển sang TXT/PDF gọn hơn.`,
          });
        }

        const mimeType = inferMimeType(file, cleanBase64);
        if (mimeType === 'application/pdf' || mimeType.startsWith('image/')) {
          parts.push({
            inline_data: {
              mime_type: mimeType,
              data: cleanBase64,
            },
          });
        } else {
          const decodedText = Buffer.from(cleanBase64, 'base64').toString('utf8');
          if (decodedText.trim()) {
            parts.push({
              text: `[Tệp ${name} (${mimeType})]\n${decodedText.slice(0, 45000)}`,
            });
          }
        }
      }
    }

    const fallbackText = collectFallbackText(body);
    if (fallbackText) {
      parts.push({
        text: `[Nội dung tham chiếu bổ sung]\n${fallbackText.slice(0, 45000)}`,
      });
    }

    if (mode === 'extract') {
      if (parts.length === 0) {
        return res.status(400).json({
          ok: false,
          error: 'Chưa có tệp hoặc nội dung tham chiếu để trích xuất.',
          receivedKeys: Object.keys(body || {}),
          filesCount: files.length,
        });
      }

      const text = await callGemini({
        apiKey,
        model,
        systemInstruction:
          'Bạn là trợ lý trích xuất học liệu phổ thông Việt Nam. Trích xuất đầy đủ đề mục, công thức, khái niệm, ví dụ/mã lệnh và yêu cầu cần đạt theo Markdown rõ ràng. Không suy diễn ngoài tài liệu.',
        parts: [
          {
            text: `Danh sách tệp: ${
              fileLabels.join(', ') || 'nhập tay'
            }. Hãy trích xuất sạch nội dung làm tư liệu soạn ma trận.`,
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
      });
    }

    if (mode === 'allocate') {
      const matrixConfig = body.matrixConfig || {
        subject: 'Tin học',
        grade: '10',
        totalQuestions: 28,
        ratios: { nhanBiet: 0.4, thongHieu: 0.3, vanDung: 0.3 },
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
      });
    }

    const matrix = body.matrix || {};
    const examOptions = body.examOptions || {
      title: 'Đề kiểm tra',
      durationMinutes: 45,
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
    });
  } catch (err: any) {
    return res.status(err?.status || 500).json({
      ok: false,
      error: err?.message || 'Lỗi xử lý AI phía máy chủ.',
      details: err?.details,
    });
  }
}
