import type { VercelRequest, VercelResponse } from '@vercel/node';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '12mb',
    },
  },
};

function extractTextFromGeminiResponse(data: any): string {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((p: any) => (typeof p?.text === 'string' ? p.text : ''))
    .join('\n')
    .trim();
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'Missing GEMINI_API_KEY in Vercel Environment Variables.',
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};

    const rawText: string =
      body.text || body.content || body.prompt || body.notes || '';
    const fileName: string = body.fileName || body.name || 'document';
    const mimeType: string = body.mimeType || body.type || '';
    const base64Data: string =
      body.base64 || body.dataUrl || body.fileBase64 || '';

    const parts: any[] = [
      {
        text:
          'Bạn là trợ lý trích xuất tài liệu giáo dục cho giáo viên phổ thông Việt Nam. ' +
          'Hãy trích xuất sạch, đầy đủ, giữ nguyên công thức, đề mục và ý chính của tài liệu ' +
          `(tên tệp: ${fileName}) để phục vụ lập ma trận đề kiểm tra theo Công văn 7991. ` +
          'Không bịa thêm thông tin ngoài tài liệu. ' +
          (rawText ? `\n\nNội dung đính kèm:\n${rawText}` : ''),
      },
    ];

    if (base64Data) {
      const cleanedBase64 = base64Data.includes(',')
        ? base64Data.split(',')[1]
        : base64Data;
      const detectedMime =
        mimeType ||
        (base64Data.startsWith('data:')
          ? base64Data.slice(5, base64Data.indexOf(';'))
          : 'application/octet-stream');

      parts.push({
        inline_data: {
          mime_type: detectedMime,
          data: cleanedBase64,
        },
      });
    }

    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const geminiRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
      }),
    });

    const geminiJson = await geminiRes.json();

    if (!geminiRes.ok) {
      return res.status(geminiRes.status).json({
        error: geminiJson?.error?.message || 'Gemini API request failed',
        details: geminiJson,
      });
    }

    const extractedText = extractTextFromGeminiResponse(geminiJson);

    return res.status(200).json({
      ok: true,
      fileName,
      text: extractedText,
      extractedText,
      content: extractedText,
      summary: extractedText.slice(0, 1200),
    });
  } catch (err: any) {
    return res.status(500).json({
      error: err?.message || 'Failed to extract reference document',
    });
  }
}
