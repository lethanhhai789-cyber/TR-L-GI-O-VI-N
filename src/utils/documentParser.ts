export interface NormalizedUploadFile {
  fileName: string;
  mimeType: string;
  textContent?: string;
  dataBase64?: string;
  extractionMethod?: 'text' | 'docx-xml' | 'mammoth' | 'base64';
  warning?: string;
}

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

const MEDIA_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
]);

function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : '';
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () =>
      reject(reader.error || new Error('Không thể đọc dữ liệu tệp.'));
    reader.readAsDataURL(file);
  });
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );
}

function xmlToPlainText(xml: string): string {
  if (!xml) return '';
  const withBreaks = xml
    .replace(/<w:tab\s*\/?>/g, '\t')
    .replace(/<w:br\s*\/?>/g, '\n')
    .replace(/<\/w:tc>/g, ' | ')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<\/w:p>/g, '\n');

  const stripped = withBreaks.replace(/<[^>]+>/g, '');
  return decodeXmlEntities(stripped)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function inflateRawDeflate(bytes: Uint8Array): Promise<string> {
  const Decomp = (globalThis as any).DecompressionStream;
  if (!Decomp) {
    throw new Error('Trình duyệt không hỗ trợ DecompressionStream.');
  }

  const stream = new Blob([bytes]).stream().pipeThrough(new Decomp('deflate-raw'));
  const buffer = await new Response(stream).arrayBuffer();
  return new TextDecoder('utf-8', { fatal: false }).decode(buffer);
}

/**
 * Đọc trực tiếp các entry XML bên trong file .docx (ZIP store hoặc deflate)
 * không cần thư viện ngoài.
 */
async function extractZipXmlEntries(
  arrayBuffer: ArrayBuffer,
  targetNames: Set<string>
): Promise<Record<string, string>> {
  const view = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const results: Record<string, string> = {};

  let offset = 0;
  while (offset + 30 <= bytes.length) {
    const signature = view.getUint32(offset, true);
    if (signature !== 0x04034b50) break; // Local file header

    const compressionMethod = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const fileNameLength = view.getUint16(offset + 26, true);
    const extraFieldLength = view.getUint16(offset + 28, true);

    const nameStart = offset + 30;
    const nameEnd = nameStart + fileNameLength;
    if (nameEnd > bytes.length) break;

    const entryName = decoder.decode(bytes.subarray(nameStart, nameEnd));
    const dataStart = nameEnd + extraFieldLength;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > bytes.length) break;

    if (targetNames.has(entryName)) {
      const slice = bytes.subarray(dataStart, dataEnd);
      if (compressionMethod === 0) {
        results[entryName] = decoder.decode(slice);
      } else if (compressionMethod === 8) {
        results[entryName] = await inflateRawDeflate(slice);
      }
    }

    offset = dataEnd;
  }

  return results;
}

async function tryExtractDocxWithMammoth(file: File): Promise<string | null> {
  try {
    const mod: any = await import('mammoth');
    const mammoth = mod?.default ?? mod;
    if (typeof mammoth?.extractRawText !== 'function') return null;
    const arrayBuffer = await file.arrayBuffer();
    const res = await mammoth.extractRawText({ arrayBuffer });
    const text = String(res?.value || '').trim();
    return text || null;
  } catch {
    return null;
  }
}

async function extractDocxText(
  file: File
): Promise<{ text: string; method: 'mammoth' | 'docx-xml' } | null> {
  // 1. Ưu tiên mammoth nếu dự án đã cài
  const mammothText = await tryExtractDocxWithMammoth(file);
  if (mammothText) {
    return { text: mammothText, method: 'mammoth' };
  }

  // 2. Fallback bóc trực tiếp XML trong gói .docx (nội dung chính, header, footer)
  try {
    const arrayBuffer = await file.arrayBuffer();
    const targets = new Set([
      'word/document.xml',
      'word/header1.xml',
      'word/header2.xml',
      'word/footer1.xml',
      'word/footer2.xml',
    ]);
    const entries = await extractZipXmlEntries(arrayBuffer, targets);

    const sections: string[] = [];
    for (const key of [
      'word/header1.xml',
      'word/header2.xml',
      'word/document.xml',
      'word/footer1.xml',
      'word/footer2.xml',
    ]) {
      if (entries[key]) {
        const plain = xmlToPlainText(entries[key]);
        if (plain) sections.push(plain);
      }
    }

    const combined = sections.join('\n\n').trim();
    return combined ? { text: combined, method: 'docx-xml' } : null;
  } catch {
    return null;
  }
}

export async function prepareReferenceFile(
  file: File
): Promise<NormalizedUploadFile> {
  const fileName = (file.name || 'tai-lieu').trim();
  const ext = getExtension(fileName);
  const mimeType =
    file.type ||
    (ext === '.docx'
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : ext === '.pdf'
      ? 'application/pdf'
      : 'application/octet-stream');

  // 1. Tệp văn bản / mã nguồn / bảng dữ liệu dạng text
  if (TEXT_EXTENSIONS.has(ext) || mimeType.startsWith('text/')) {
    const textContent = (await file.text()).trim();
    return {
      fileName,
      mimeType,
      textContent,
      extractionMethod: 'text',
    };
  }

  // 2. Tệp Word (.docx): luôn bóc chữ ở client trước khi gửi API
  if (ext === '.docx') {
    const extracted = await extractDocxText(file);
    if (extracted?.text) {
      return {
        fileName,
        mimeType,
        textContent: extracted.text,
        extractionMethod: extracted.method,
      };
    }

    const dataBase64 = await fileToDataUrl(file);
    return {
      fileName,
      mimeType,
      dataBase64,
      extractionMethod: 'base64',
      warning:
        'Không bóc được chữ tự động từ tệp .docx (có thể là tệp .doc cũ hoặc mã hóa). Hãy lưu sang PDF/TXT hoặc dán nội dung vào ô tham chiếu.',
    };
  }

  // 3. Tệp .doc cũ (binary): không phải ZIP XML, cảnh báo rõ để chuyển đổi
  if (ext === '.doc') {
    const dataBase64 = await fileToDataUrl(file);
    return {
      fileName,
      mimeType,
      dataBase64,
      extractionMethod: 'base64',
      warning:
        'Định dạng .doc cũ chưa hỗ trợ đọc trực tiếp; hãy mở bằng Word/LibreOffice và lưu thành .docx hoặc .pdf.',
    };
  }

  // 4. PDF / Ảnh: giữ base64 để Gemini đọc trực tiếp
  if (
    MEDIA_EXTENSIONS.has(ext) ||
    mimeType === 'application/pdf' ||
    mimeType.startsWith('image/')
  ) {
    const dataBase64 = await fileToDataUrl(file);
    return {
      fileName,
      mimeType,
      dataBase64,
      extractionMethod: 'base64',
    };
  }

  // 5. Các định dạng khác
  const dataBase64 = await fileToDataUrl(file);
  return {
    fileName,
    mimeType,
    dataBase64,
    extractionMethod: 'base64',
  };
}

export async function prepareReferenceFiles(
  files: File[]
): Promise<NormalizedUploadFile[]> {
  return Promise.all(files.map(prepareReferenceFile));
}
