import { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Cloud,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  OPEN_RESOURCES,
  QUIZ_PACKS,
  type OpenResource,
} from '../data/curriculumData';
import type { ExamBankItemRecord, LessonPlanRecord, UserProfile } from '../firebase';
import {
  applyShortAnswerToggle,
  buildCV7991WordHtml,
  createDefaultCV7991Config,
  getEffectivePointsPerTf,
  normalizeTfRubric,
  summarizeCV7991Matrix,
  type CV7991ExamPackage,
  type CV7991Level,
  type CV7991MatrixConfig,
  type CV7991TopicRow,
} from '../utils/cv7991';
import { CV7991LayoutAndScoringPanel } from './CV7991LayoutAndScoringPanel';
import {
  buildWordDocumentHtml,
  generateExamVariants,
  stripOptionPrefix,
  stripQuestionPrefix,
  stripStatementPrefix,
  type BloomLevel,
  type QuizQuestion,
} from '../utils/examTools';

type TeacherTab = 'plan' | 'shuffle' | 'matrix' | 'resources' | 'cloud';
type CV7991PreviewTab = 'matrix' | 'spec' | 'exam' | 'key';

interface TeacherWorkbenchSectionProps {
  profile: UserProfile | null;
  isDemoMode: boolean;
  lessonPlans: LessonPlanRecord[];
  examItems: ExamBankItemRecord[];
  onSaveLessonPlan: (
    plan: Omit<LessonPlanRecord, 'id' | 'ownerId' | 'updatedAtLabel'>
  ) => Promise<void>;
  onDeleteLessonPlan: (id: string) => Promise<void>;
  onSaveExamItem: (item: Omit<ExamBankItemRecord, 'id' | 'ownerId'>) => Promise<void>;
  onRequestGoogleSignIn: () => void;
  onNotify: (msg: string) => void;
}

const mapCV7991LevelToBloom = (level: CV7991Level): BloomLevel => {
  if (level === 'Biết') return 'nhan_biet';
  if (level === 'Hiểu') return 'thong_hieu';
  return 'van_dung';
};

export function TeacherWorkbenchSection({
  profile,
  isDemoMode,
  lessonPlans,
  examItems,
  onSaveLessonPlan,
  onDeleteLessonPlan,
  onSaveExamItem,
  onRequestGoogleSignIn,
  onNotify,
}: TeacherWorkbenchSectionProps) {
  const [activeTab, setActiveTab] = useState<TeacherTab>('plan');

  // Lesson Plan state
  const [planTitle, setPlanTitle] = useState('Bài 12: Cấu trúc lặp trong Python');
  const [planSubject, setPlanSubject] = useState('Tin học');
  const [planGrade, setPlanGrade] = useState(8);
  const [planDuration, setPlanDuration] = useState(45);
  const [planFocusNotes, setPlanFocusNotes] = useState('');
  const [planObjectives, setPlanObjectives] = useState(
    '1. Kiến thức: Hiểu cú pháp vòng lặp for và range().\n2. Năng lực: Viết được chương trình tính tổng dãy số.\n3. Phẩm chất: Kiên trì kiểm thử và sửa lỗi chương trình.'
  );
  const [planMaterials, setPlanMaterials] = useState(
    'Máy chiếu, phòng thực hành Góc Lập Trình Tri Thức Số, phiếu học tập nhóm.'
  );
  const [planActivities, setPlanActivities] = useState(
    'Hoạt động 1 (Khởi động - 5p): Trò chơi đếm số chẵn.\nHoạt động 2 (Hình thành kiến thức - 15p): Khám phá cú pháp for i in range().\nHoạt động 3 (Luyện tập - 15p): Học sinh giải bài tập trên Python Explorer.\nHoạt động 4 (Vận dụng - 10p): Chia sẻ kết quả và đánh giá chéo.'
  );
  const [savingPlan, setSavingPlan] = useState(false);
  const [aiPlanLoading, setAiPlanLoading] = useState(false);
  const [aiPlanError, setAiPlanError] = useState<string | null>(null);

  // Shuffler & AI Clone state
  const [variantCount, setVariantCount] = useState(3);
  const [newPrompt, setNewPrompt] = useState('');
  const [newOpts, setNewOpts] = useState<[string, string, string, string]>(['', '', '', '']);
  const [newCorrectIdx, setNewCorrectIdx] = useState(0);
  const [newLevel, setNewLevel] = useState<BloomLevel>('nhan_biet');
  const [activeVariantIdx, setActiveVariantIdx] = useState(0);
  const [cloneTopicHint, setCloneTopicHint] = useState('');
  const [cloneCount, setCloneCount] = useState(3);
  const [aiCloneLoading, setAiCloneLoading] = useState(false);
  const [aiCloneError, setAiCloneError] = useState<string | null>(null);

  // CV 7991 Matrix & Exam state
  const [cvConfig, setCvConfig] = useState<CV7991MatrixConfig>(() =>
    createDefaultCV7991Config(true)
  );
  const [cvScopeInput, setCvScopeInput] = useState('');
  const [cvReferenceText, setCvReferenceText] = useState('');
  const [cvReferenceFile, setCvReferenceFile] = useState<{
    name: string;
    mimeType: string;
    dataBase64: string;
    sizeLabel: string;
  } | null>(null);
  const [cvExtractedFileName, setCvExtractedFileName] = useState<string | null>(null);
  const [cvFileLoading, setCvFileLoading] = useState(false);
  const [aiMatrixLoading, setAiMatrixLoading] = useState(false);
  const [showOutcomesEditor, setShowOutcomesEditor] = useState(false);
  const [cvPreviewTab, setCvPreviewTab] = useState<CV7991PreviewTab>('matrix');
  const [cvExamPackage, setCvExamPackage] = useState<CV7991ExamPackage | null>(null);
  const [aiExamLoading, setAiExamLoading] = useState(false);
  const [aiExamError, setAiExamError] = useState<string | null>(null);
  const [pushingBank, setPushingBank] = useState(false);

  // Open resources state
  const [resourceFilter, setResourceFilter] = useState('Tất cả');
  const [previewResource, setPreviewResource] = useState<OpenResource>(OPEN_RESOURCES[0]);

  const baseQuestions: QuizQuestion[] = [
    ...QUIZ_PACKS[1].questions,
    ...examItems.map((item) => ({
      id: item.id,
      prompt: item.prompt,
      options: item.options,
      correctIndex: item.correctIndex,
      explanation: 'Câu hỏi từ ngân hàng giáo viên.',
      level: item.level,
    })),
  ];

  const variantCodes = Array.from({ length: variantCount }, (_, i) => String(101 + i));
  const variants = generateExamVariants(baseQuestions, variantCodes);
  const activeVariant = variants[activeVariantIdx] ?? variants[0];

  const cvSummary = summarizeCV7991Matrix(cvConfig);

  const downloadDocFile = (filename: string, html: string) => {
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerateLessonPlanAI = async () => {
    if (!planTitle.trim()) {
      setAiPlanError('Vui lòng nhập Tên bài dạy / Chủ đề trước khi gọi Gemini AI.');
      return;
    }
    setAiPlanLoading(true);
    setAiPlanError(null);
    try {
      const res = await fetch('/api/ai/lesson-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: planTitle,
          subject: planSubject,
          grade: planGrade,
          durationMinutes: planDuration,
          focusNotes: planFocusNotes,
        }),
      });
      const data = (await res.json()) as Partial<{
        title: string;
        objectives: string;
        materials: string;
        activities: string;
        error: string;
      }>;
      if (!res.ok) {
        throw new Error(data.error || 'Không thể tạo kế hoạch bài dạy từ Gemini AI.');
      }
      if (data.title) setPlanTitle(data.title);
      if (data.objectives) setPlanObjectives(data.objectives);
      if (data.materials) setPlanMaterials(data.materials);
      if (data.activities) setPlanActivities(data.activities);
      onNotify('Gemini AI đã soạn xong kế hoạch bài dạy theo chuẩn Công văn 5512.');
    } catch (err) {
      setAiPlanError(
        err instanceof Error ? err.message : 'Lỗi không xác định khi gọi Gemini AI.'
      );
    } finally {
      setAiPlanLoading(false);
    }
  };

  const handleExportLessonWord = () => {
    const html = buildWordDocumentHtml(
      planTitle,
      `Môn: ${planSubject} · Khối lớp ${planGrade} · Thời lượng: ${planDuration} phút · Theo khung Công văn 5512`,
      [
        { heading: 'I. Mục tiêu bài dạy', body: planObjectives },
        { heading: 'II. Thiết bị dạy học và học liệu', body: planMaterials },
        { heading: 'III. Tiến trình dạy học', body: planActivities },
      ]
    );
    downloadDocFile('ke-hoach-bai-day.doc', html);
    onNotify('Đã xuất file Word kế hoạch bài dạy.');
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planTitle.trim()) {
      onNotify('Vui lòng nhập tên bài dạy.');
      return;
    }
    setSavingPlan(true);
    try {
      await onSaveLessonPlan({
        title: planTitle,
        subject: planSubject,
        grade: planGrade,
        objectives: planObjectives,
        materials: planMaterials,
        activities: planActivities,
      });
    } finally {
      setSavingPlan(false);
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrompt.trim() || newOpts.some((o) => !o.trim())) {
      onNotify('Vui lòng điền đầy đủ nội dung câu hỏi và 4 phương án.');
      return;
    }
    const cleanedOpts = newOpts.map((o) => stripOptionPrefix(o)) as [
      string,
      string,
      string,
      string,
    ];
    await onSaveExamItem({
      subject: planSubject,
      grade: planGrade,
      level: newLevel,
      prompt: stripQuestionPrefix(newPrompt),
      options: cleanedOpts,
      correctIndex: newCorrectIdx,
    });
    setNewPrompt('');
    setNewOpts(['', '', '', '']);
    setNewCorrectIdx(0);
  };

  const handleExportVariantWord = () => {
    if (!activeVariant) return;
    const body = activeVariant.questions
      .map(
        (q) =>
          `Câu ${q.orderNumber}: ${q.prompt}\nA. ${q.options[0]}   B. ${q.options[1]}\nC. ${q.options[2]}   D. ${q.options[3]}`
      )
      .join('\n\n');
    const keyLine = activeVariant.questions
      .map((q) => `${q.orderNumber}-${q.correctLetter}`)
      .join(' · ');
    const html = buildWordDocumentHtml(
      `Đề kiểm tra · Mã đề ${activeVariant.code}`,
      `Tổng số câu: ${activeVariant.questions.length}`,
      [
        { heading: 'Nội dung đề thi', body },
        { heading: 'Bảng đáp án chuẩn', body: keyLine },
      ]
    );
    downloadDocFile(`de-thi-ma-${activeVariant.code}.doc`, html);
    onNotify(`Đã xuất file Word Mã đề ${activeVariant.code}.`);
  };

  const updateTopicRow = (
    idx: number,
    patch: Partial<CV7991TopicRow>
  ) => {
    setCvConfig((prev) => ({
      ...prev,
      topics: prev.topics.map((row, rIdx) => (rIdx === idx ? { ...row, ...patch } : row)),
    }));
  };

  const handleAddTopicRow = () => {
    setCvConfig((prev) => {
      const nextNum = prev.topics.length + 1;
      const newRow: CV7991TopicRow = {
        id: `t-${Date.now()}`,
        topic: `Chủ đề ${nextNum}: Chủ đề mới`,
        unit: 'Đơn vị kiến thức trọng tâm',
        outcomesBiet: 'Nêu/nhận biết được khái niệm cơ bản.',
        outcomesHieu: 'Giải thích/thực hiện được quy trình tính toán.',
        outcomesVd: 'Vận dụng giải quyết vấn đề thực tiễn.',
        competencyCode: 'TD, GQVĐ',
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
      };
      return { ...prev, topics: [...prev.topics, newRow] };
    });
  };

  const handleRemoveTopicRow = (idx: number) => {
    setCvConfig((prev) => {
      if (prev.topics.length <= 1) return prev;
      return { ...prev, topics: prev.topics.filter((_, i) => i !== idx) };
    });
  };

  const handleGenerateExam7991AI = async () => {
    if (cvSummary.counts.totalQuestions <= 0) {
      setAiExamError('Ma trận phải có ít nhất 1 câu hỏi trước khi tạo đề kiểm tra.');
      return;
    }
    setAiExamLoading(true);
    setAiExamError(null);
    try {
      const res = await fetch('/api/ai/exam-7991', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: cvConfig.subject,
          grade: cvConfig.grade,
          examTitle: cvConfig.examTitle,
          durationMinutes: cvConfig.durationMinutes,
          enableMc: cvConfig.enableMc !== false,
          enableTf: cvConfig.enableTf !== false,
          useShortAnswer: cvConfig.useShortAnswer,
          enableEssay: cvConfig.enableEssay !== false,
          pointsPerMc: cvConfig.pointsPerMc,
          pointsPerTf: getEffectivePointsPerTf(cvConfig),
          pointsPerSa: cvConfig.pointsPerSa,
          pointsPerEssay: cvConfig.pointsPerEssay,
          tfStatementsPerQuestion: cvConfig.tfStatementsPerQuestion ?? 4,
          topics: cvConfig.topics,
          referenceText: cvReferenceText,
          referenceFile: cvReferenceFile
            ? {
                name: cvReferenceFile.name,
                mimeType: cvReferenceFile.mimeType,
                dataBase64: cvReferenceFile.dataBase64,
              }
            : null,
        }),
      });
      const data = (await res.json()) as Partial<CV7991ExamPackage> & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Không thể tạo bộ đề Công văn 7991 từ Gemini AI.');
      }
      setCvExamPackage({
        specifications: Array.isArray(data.specifications) ? data.specifications : [],
        multipleChoice: (Array.isArray(data.multipleChoice) ? data.multipleChoice : []).map((q) => {
          const rawOpts = Array.isArray(q.options) ? q.options : [];
          return {
            ...q,
            prompt: stripQuestionPrefix(q.prompt),
            options: [
              stripOptionPrefix(rawOpts[0] ?? ''),
              stripOptionPrefix(rawOpts[1] ?? ''),
              stripOptionPrefix(rawOpts[2] ?? ''),
              stripOptionPrefix(rawOpts[3] ?? ''),
            ] as [string, string, string, string],
          };
        }),
        trueFalse: (Array.isArray(data.trueFalse) ? data.trueFalse : []).map((q) => ({
          ...q,
          stem: stripQuestionPrefix(q.stem),
          statements: (Array.isArray(q.statements) ? q.statements : []).map((st) => ({
            ...st,
            text: stripStatementPrefix(st.text),
          })),
        })),
        shortAnswer: (Array.isArray(data.shortAnswer) ? data.shortAnswer : []).map((q) => ({
          ...q,
          prompt: stripQuestionPrefix(q.prompt),
        })),
        essay: (Array.isArray(data.essay) ? data.essay : []).map((q) => ({
          ...q,
          prompt: stripQuestionPrefix(q.prompt),
        })),
      });
      setCvPreviewTab('exam');
      onNotify(
        cvReferenceText.trim() || cvReferenceFile
          ? 'Gemini AI đã tạo xong đề bám sát tuyệt đối tài liệu giới hạn theo chuẩn CV 7991.'
          : 'Gemini AI đã tạo xong Ma trận, Bản đặc tả, Đề thi & Đáp án theo CV 7991.'
      );
    } catch (err) {
      setAiExamError(
        err instanceof Error ? err.message : 'Lỗi không xác định khi tạo đề với Gemini AI.'
      );
    } finally {
      setAiExamLoading(false);
    }
  };

  const handlePushMcToBank = async () => {
    if (!cvExamPackage || cvExamPackage.multipleChoice.length === 0) return;
    setPushingBank(true);
    try {
      let pushed = 0;
      for (const q of cvExamPackage.multipleChoice) {
        const opts = q.options.slice(0, 4).map((o) => stripOptionPrefix(o));
        if (opts.length < 4 || opts.some((o) => !String(o).trim())) continue;
        await onSaveExamItem({
          subject: cvConfig.subject,
          grade: cvConfig.grade,
          level: mapCV7991LevelToBloom(q.level),
          prompt: stripQuestionPrefix(q.prompt),
          options: [opts[0], opts[1], opts[2], opts[3]],
          correctIndex: Math.min(3, Math.max(0, q.correctIndex)),
        });
        pushed++;
      }
      onNotify(`Đã nạp ${pushed} câu trắc nghiệm Phần I vào ngân hàng Trộn mã đề.`);
      setActiveTab('shuffle');
    } finally {
      setPushingBank(false);
    }
  };

  const handleExportCV7991Word = () => {
    const pkg: CV7991ExamPackage = cvExamPackage ?? {
      specifications: [],
      multipleChoice: [],
      trueFalse: [],
      shortAnswer: [],
      essay: [],
    };
    const html = buildCV7991WordHtml(cvConfig, cvSummary, pkg);
    downloadDocFile(
      `bo-de-cv7991-${cvConfig.subject.toLowerCase().replace(/\s+/g, '-')}-lop-${cvConfig.grade}.doc`,
      html
    );
    onNotify(
      'Đã xuất file Word (.doc): Ma trận & Đặc tả (A4 ngang) · Đề & Đáp án (A4 dọc).'
    );
  };

  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = result.indexOf(',');
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = () => reject(new Error('Không thể đọc tệp từ máy tính.'));
      reader.readAsDataURL(file);
    });

  const handleUploadReferenceFile = async (file: File | undefined) => {
    if (!file) return;
    setAiExamError(null);
    if (file.size > 10 * 1024 * 1024) {
      setAiExamError('Tệp tải lên vượt quá giới hạn 10 MB. Vui lòng chọn tệp nhẹ hơn.');
      return;
    }

    const lower = file.name.toLowerCase();
    const sizeLabel =
      file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;

    setCvFileLoading(true);
    try {
      if (
        lower.endsWith('.txt') ||
        lower.endsWith('.md') ||
        lower.endsWith('.csv') ||
        lower.endsWith('.json') ||
        file.type.startsWith('text/')
      ) {
        const text = (await file.text()).trim().slice(0, 40000);
        if (!text) {
          throw new Error('Tệp văn bản trống, chưa có nội dung.');
        }
        setCvReferenceText(text);
        setCvExtractedFileName(file.name);
        setCvReferenceFile(null);
        onNotify(`Đã nạp nội dung từ "${file.name}". AI sẽ chỉ ra đề trong phạm vi tài liệu này.`);
        return;
      }

      const dataBase64 = await readFileAsBase64(file);

      if (lower.endsWith('.docx') || lower.endsWith('.doc')) {
        const res = await fetch('/api/ai/extract-reference', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: file.name, dataBase64 }),
        });
        const data = (await res.json()) as { text?: string; error?: string };
        if (!res.ok || !data.text) {
          throw new Error(data.error || 'Không trích xuất được nội dung từ tệp Word.');
        }
        setCvReferenceText(data.text);
        setCvExtractedFileName(file.name);
        setCvReferenceFile(null);
        onNotify(`Đã trích xuất tài liệu Word "${file.name}" vào khung phạm vi kiến thức.`);
        return;
      }

      const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';
      const isImage =
        file.type === 'image/png' ||
        file.type === 'image/jpeg' ||
        file.type === 'image/webp' ||
        /\.(png|jpe?g|webp)$/.test(lower);

      if (isPdf || isImage) {
        const resolvedMime = isPdf
          ? 'application/pdf'
          : lower.endsWith('.png')
            ? 'image/png'
            : lower.endsWith('.webp')
              ? 'image/webp'
              : 'image/jpeg';
        setCvReferenceFile({
          name: file.name,
          mimeType: resolvedMime,
          dataBase64,
          sizeLabel,
        });
        setCvExtractedFileName(null);
        onNotify(`Đã đính kèm "${file.name}" (${sizeLabel}). AI sẽ đọc trực tiếp tệp để ra đề.`);
        return;
      }

      throw new Error('Định dạng tệp chưa hỗ trợ. Vui lòng dùng .pdf, .docx, .txt, .md hoặc ảnh (.png, .jpg).');
    } catch (err) {
      setAiExamError(err instanceof Error ? err.message : 'Lỗi khi đọc tệp tài liệu.');
    } finally {
      setCvFileLoading(false);
    }
  };

  const handleAllocateMatrixAI = async () => {
    if (!cvScopeInput.trim() && !cvReferenceText.trim() && !cvReferenceFile) {
      setAiExamError(
        'Vui lòng nhập phạm vi chương/chủ đề hoặc tải lên/dán tài liệu giới hạn kiến thức.'
      );
      return;
    }
    setAiMatrixLoading(true);
    setAiExamError(null);
    try {
      const res = await fetch('/api/ai/matrix-topics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: cvConfig.subject,
          grade: cvConfig.grade,
          scopeText: cvScopeInput,
          useShortAnswer: cvConfig.useShortAnswer,
          referenceText: cvReferenceText,
          referenceFile: cvReferenceFile
            ? {
                name: cvReferenceFile.name,
                mimeType: cvReferenceFile.mimeType,
                dataBase64: cvReferenceFile.dataBase64,
              }
            : null,
        }),
      });
      const data = (await res.json()) as {
        topics?: Omit<CV7991TopicRow, 'id'>[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Không thể phân bổ ma trận từ Gemini AI.');
      }
      if (Array.isArray(data.topics) && data.topics.length > 0) {
        setCvConfig((prev) => ({
          ...prev,
          topics: data.topics!.map((t, idx) => ({
            ...t,
            id: `ai-t-${Date.now()}-${idx}`,
            mcBiet: prev.enableMc !== false ? Math.max(0, t.mcBiet || 0) : 0,
            mcHieu: prev.enableMc !== false ? Math.max(0, t.mcHieu || 0) : 0,
            mcVd: prev.enableMc !== false ? Math.max(0, t.mcVd || 0) : 0,
            tfBiet: prev.enableTf !== false ? Math.max(0, t.tfBiet || 0) : 0,
            tfHieu: prev.enableTf !== false ? Math.max(0, t.tfHieu || 0) : 0,
            tfVd: prev.enableTf !== false ? Math.max(0, t.tfVd || 0) : 0,
            saBiet: prev.useShortAnswer ? Math.max(0, t.saBiet || 0) : 0,
            saHieu: prev.useShortAnswer ? Math.max(0, t.saHieu || 0) : 0,
            saVd: prev.useShortAnswer ? Math.max(0, t.saVd || 0) : 0,
            essayBiet: prev.enableEssay !== false ? Math.max(0, t.essayBiet || 0) : 0,
            essayHieu: prev.enableEssay !== false ? Math.max(0, t.essayHieu || 0) : 0,
            essayVd: prev.enableEssay !== false ? Math.max(0, t.essayVd || 0) : 0,
          })),
        }));
        onNotify('Gemini AI đã phân bổ chủ đề, yêu cầu cần đạt và ma trận điểm CV 7991.');
      }
    } catch (err) {
      setAiExamError(
        err instanceof Error ? err.message : 'Lỗi không xác định khi phân bổ ma trận AI.'
      );
    } finally {
      setAiMatrixLoading(false);
    }
  };

  const handleCloneQuestionsAI = async () => {
    setAiCloneLoading(true);
    setAiCloneError(null);
    try {
      const sampleQuestions = baseQuestions.slice(0, 3).map((q) => ({
        prompt: q.prompt,
        options: q.options,
      }));
      const res = await fetch('/api/ai/clone-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: planSubject,
          grade: planGrade,
          topicHint: cloneTopicHint,
          count: cloneCount,
          sampleQuestions,
        }),
      });
      const data = (await res.json()) as {
        questions?: {
          prompt: string;
          options: string[];
          correctIndex: number;
          level?: string;
        }[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Không thể nhân bản câu hỏi từ Gemini AI.');
      }
      const validLevels: BloomLevel[] = ['nhan_biet', 'thong_hieu', 'van_dung', 'van_dung_cao'];
      let added = 0;
      for (const q of data.questions ?? []) {
        const opts = Array.isArray(q.options) ? q.options.slice(0, 4) : [];
        if (!q.prompt?.trim() || opts.length < 4 || opts.some((o) => !String(o).trim())) continue;
        const safeLevel: BloomLevel = validLevels.includes(q.level as BloomLevel)
          ? (q.level as BloomLevel)
          : 'thong_hieu';
        await onSaveExamItem({
          subject: planSubject,
          grade: planGrade,
          level: safeLevel,
          prompt: q.prompt.trim(),
          options: [opts[0], opts[1], opts[2], opts[3]],
          correctIndex: Math.min(3, Math.max(0, Number(q.correctIndex) || 0)),
        });
        added++;
      }
      onNotify(`Gemini AI đã nhân bản thêm ${added} câu hỏi mới và trộn lại các mã đề.`);
    } catch (err) {
      setAiCloneError(
        err instanceof Error ? err.message : 'Lỗi không xác định khi nhân bản câu hỏi AI.'
      );
    } finally {
      setAiCloneLoading(false);
    }
  };

  const filteredResources = OPEN_RESOURCES.filter(
    (r) => resourceFilter === 'Tất cả' || r.subject === resourceFilter
  );

  return (
    <section id="teacher" className="py-10 border-t border-slate-200 dark:border-slate-800">
      <div className="mb-6">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Dành cho giáo viên phổ thông · Tích hợp Gemini AI
        </p>
        <h2 className="mt-1 font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
          Góc thầy cô
        </h2>
        <p className="mt-2 text-sm md:text-base text-slate-600 dark:text-slate-300">
          Soạn kế hoạch bài dạy bằng Gemini AI, xây dựng Ma trận · Đặc tả · Đề · Đáp án chuẩn Công văn 7991, trộn mã đề và đồng bộ kho học liệu.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Công cụ Góc thầy cô"
        className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-4"
      >
        {[
          { id: 'plan' as TeacherTab, label: 'Kế hoạch bài dạy' },
          { id: 'shuffle' as TeacherTab, label: 'Soạn và trộn đề' },
          { id: 'matrix' as TeacherTab, label: 'Ma trận & Đề CV 7991' },
          { id: 'resources' as TeacherTab, label: 'Kho học liệu mở' },
          { id: 'cloud' as TeacherTab, label: 'Lưu trữ đám mây' },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
                active
                  ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 md:p-6">
        {activeTab === 'plan' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <form onSubmit={handleSavePlan} className="lg:col-span-8 space-y-4">
              {/* Gemini AI Lesson Plan Assistant */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Trợ lý Gemini AI soạn Kế hoạch bài dạy (Công văn 5512)
                    </h3>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Tự điền mục tiêu, học liệu và 4 hoạt động
                  </span>
                </div>

                <div className="grid sm:grid-cols-12 gap-3">
                  <label className="sm:col-span-4">
                    <span className="block text-xs font-semibold mb-1">Thời lượng (phút)</span>
                    <input
                      type="number"
                      min={15}
                      max={180}
                      value={planDuration}
                      onChange={(e) => setPlanDuration(Math.max(15, Number(e.target.value) || 45))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                    />
                  </label>
                  <label className="sm:col-span-8">
                    <span className="block text-xs font-semibold mb-1">
                      Trọng tâm / Yêu cầu thêm cho AI (tuỳ chọn)
                    </span>
                    <input
                      type="text"
                      value={planFocusNotes}
                      onChange={(e) => setPlanFocusNotes(e.target.value)}
                      placeholder="Ví dụ: Dạy theo mô hình trạm, nhấn mạnh thực hành nhóm đôi"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={aiPlanLoading}
                    onClick={() => void handleGenerateLessonPlanAI()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-sm font-semibold"
                  >
                    {aiPlanLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>
                      {aiPlanLoading ? 'Đang soạn giáo án...' : 'Soạn giáo án bằng Gemini AI'}
                    </span>
                  </button>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Lấy theo Tên bài dạy, Môn học và Khối lớp bên dưới.
                  </span>
                </div>

                {aiPlanError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{aiPlanError}</span>
                  </div>
                )}
              </div>

              <div className="grid sm:grid-cols-12 gap-3">
                <label className="sm:col-span-6">
                  <span className="block text-xs font-semibold mb-1">Tên bài dạy</span>
                  <input
                    type="text"
                    required
                    value={planTitle}
                    onChange={(e) => setPlanTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </label>
                <label className="sm:col-span-3">
                  <span className="block text-xs font-semibold mb-1">Môn học</span>
                  <input
                    type="text"
                    required
                    value={planSubject}
                    onChange={(e) => setPlanSubject(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </label>
                <label className="sm:col-span-3">
                  <span className="block text-xs font-semibold mb-1">Khối lớp</span>
                  <select
                    value={planGrade}
                    onChange={(e) => setPlanGrade(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                      <option key={g} value={g}>
                        Lớp {g}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="block text-xs font-semibold mb-1">
                  I. Mục tiêu (Kiến thức, Năng lực, Phẩm chất)
                </span>
                <textarea
                  rows={3}
                  value={planObjectives}
                  onChange={(e) => setPlanObjectives(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-sm"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-semibold mb-1">II. Thiết bị dạy học & Học liệu</span>
                <textarea
                  rows={2}
                  value={planMaterials}
                  onChange={(e) => setPlanMaterials(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-sm"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-semibold mb-1">
                  III. Tiến trình 4 hoạt động (CV 5512)
                </span>
                <textarea
                  rows={6}
                  value={planActivities}
                  onChange={(e) => setPlanActivities(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-sm"
                />
              </label>

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#c93d20] hover:bg-[#b2341a] text-white text-sm font-semibold"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingPlan ? 'Đang lưu...' : 'Lưu kế hoạch'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportLessonWord}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold"
                >
                  <Download className="w-4 h-4" />
                  <span>Xuất file Word (.doc)</span>
                </button>
              </div>
            </form>

            <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 pt-5 lg:pt-0 lg:pl-6 space-y-3">
              <h3 className="font-display text-base font-bold">
                Giáo án đã lưu ({lessonPlans.length})
              </h3>
              {lessonPlans.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Chưa có giáo án nào. Bấm Lưu kế hoạch để thêm vào danh sách của bạn.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {lessonPlans.map((p) => (
                    <li
                      key={p.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2"
                    >
                      <button
                        type="button"
                        aria-label={`Mở lại giáo án ${p.title}`}
                        onClick={() => {
                          setPlanTitle(p.title);
                          setPlanSubject(p.subject);
                          setPlanGrade(p.grade);
                          setPlanObjectives(p.objectives);
                          setPlanMaterials(p.materials);
                          setPlanActivities(p.activities);
                          onNotify(`Đã mở lại giáo án: ${p.title}`);
                        }}
                        className="text-left flex-1 min-w-0"
                      >
                        <p className="font-semibold text-sm truncate">{p.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {p.subject} · Lớp {p.grade}
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa giáo án ${p.title}`}
                        onClick={() => void onDeleteLessonPlan(p.id)}
                        className="text-slate-400 hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {activeTab === 'shuffle' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-display text-xl font-bold">Soạn ngân hàng & Trộn mã đề</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  Ngân hàng hiện có {baseQuestions.length} câu hỏi · Đảo thứ tự câu hỏi và 4 phương án A/B/C/D tự động
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-semibold flex items-center gap-2">
                  <span>Số mã đề:</span>
                  <select
                    value={variantCount}
                    onChange={(e) => {
                      setVariantCount(Number(e.target.value));
                      setActiveVariantIdx(0);
                    }}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-sm tabular-nums"
                  >
                    {[2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {n} mã đề
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={handleExportVariantWord}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold"
                >
                  <Download className="w-4 h-4" />
                  <span>Xuất Mã đề {activeVariant?.code}</span>
                </button>
              </div>
            </div>

            {/* Gemini AI Clone & Variant Generator */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <h4 className="font-display text-sm font-bold">
                    Nhân bản bộ đề & Sinh câu hỏi tương tự bằng Gemini AI
                  </h4>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Sinh câu hỏi mới từ ngân hàng hiện có rồi trộn sang {variantCount} mã đề
                </span>
              </div>
              <div className="grid sm:grid-cols-12 gap-3 items-end">
                <label className="sm:col-span-6">
                  <span className="block text-xs font-semibold mb-1">
                    Chủ đề / Trọng tâm nhân bản (tuỳ chọn)
                  </span>
                  <input
                    type="text"
                    value={cloneTopicHint}
                    onChange={(e) => setCloneTopicHint(e.target.value)}
                    placeholder={`Ví dụ: ${planSubject} lớp ${planGrade} — bài tập tương tự ngân hàng hiện tại`}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </label>
                <label className="sm:col-span-2">
                  <span className="block text-xs font-semibold mb-1">Số câu thêm</span>
                  <select
                    value={cloneCount}
                    onChange={(e) => setCloneCount(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm tabular-nums"
                  >
                    {[2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} câu
                      </option>
                    ))}
                  </select>
                </label>
                <div className="sm:col-span-4">
                  <button
                    type="button"
                    disabled={aiCloneLoading}
                    onClick={() => void handleCloneQuestionsAI()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-sm font-semibold"
                  >
                    {aiCloneLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>
                      {aiCloneLoading ? 'Đang nhân bản...' : 'Nhân bản đề (Gemini AI)'}
                    </span>
                  </button>
                </div>
              </div>
              {aiCloneError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{aiCloneError}</span>
                </div>
              )}
            </div>

            <div className="grid lg:grid-cols-12 gap-6">
              <form onSubmit={handleAddQuestion} className="lg:col-span-5 space-y-3">
                <h4 className="font-display text-base font-bold">Thêm câu hỏi vào ngân hàng</h4>
                <label className="block">
                  <span className="block text-xs font-semibold mb-1">Nội dung câu hỏi</span>
                  <textarea
                    rows={2}
                    value={newPrompt}
                    onChange={(e) => setNewPrompt(e.target.value)}
                    placeholder="Ví dụ: Kết quả của phép tính 2 ** 3 trong Python là?"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5 text-sm"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {['A', 'B', 'C', 'D'].map((letter, idx) => (
                    <label key={letter} className="block">
                      <span className="block text-xs font-medium mb-1">Phương án {letter}</span>
                      <input
                        type="text"
                        value={newOpts[idx]}
                        onChange={(e) => {
                          const next = [...newOpts] as [string, string, string, string];
                          next[idx] = e.target.value;
                          setNewOpts(next);
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-sm"
                      />
                    </label>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="block text-xs font-medium mb-1">Đáp án đúng</span>
                    <select
                      value={newCorrectIdx}
                      onChange={(e) => setNewCorrectIdx(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-sm"
                    >
                      <option value={0}>Đáp án A</option>
                      <option value={1}>Đáp án B</option>
                      <option value={2}>Đáp án C</option>
                      <option value={3}>Đáp án D</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium mb-1">Mức độ</span>
                    <select
                      value={newLevel}
                      onChange={(e) => setNewLevel(e.target.value as BloomLevel)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-sm"
                    >
                      <option value="nhan_biet">Nhận biết</option>
                      <option value="thong_hieu">Thông hiểu</option>
                      <option value="van_dung">Vận dụng</option>
                      <option value="van_dung_cao">Vận dụng cao</option>
                    </select>
                  </label>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0b7a6c] hover:bg-[#096458] text-white text-sm font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm & Trộn lại</span>
                </button>
              </form>

              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Shuffle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  {variants.map((v, i) => (
                    <button
                      key={v.code}
                      type="button"
                      onClick={() => setActiveVariantIdx(i)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-semibold border tabular-nums ${
                        activeVariantIdx === i
                          ? 'bg-indigo-700 text-white border-indigo-700'
                          : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      Mã đề {v.code}
                    </button>
                  ))}
                </div>

                {activeVariant && (
                  <div className="space-y-3 max-h-80 overflow-auto pr-1">
                    {activeVariant.questions.map((q) => (
                      <div
                        key={`${activeVariant.code}-${q.originalId}`}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 text-sm"
                      >
                        <p className="font-semibold">
                          Câu {q.orderNumber}: {stripQuestionPrefix(q.prompt)}
                        </p>
                        <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                          {q.options.map((opt, idx) => (
                            <span
                              key={`${q.originalId}-${idx}`}
                              className={
                                idx === q.correctIndex
                                  ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                  : ''
                              }
                            >
                              {['A', 'B', 'C', 'D'][idx]}. {stripOptionPrefix(opt)}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeVariant && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs font-mono tabular-nums">
                    <span className="font-semibold mr-2">Bảng đáp án Mã {activeVariant.code}:</span>
                    {activeVariant.questions.map((q) => `${q.orderNumber}${q.correctLetter}`).join(' · ')}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'matrix' && (
          <div className="space-y-5">
            {/* Header & Overall Status */}
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 className="inline-flex items-center gap-2 font-display text-xl font-bold">
                  <FileSpreadsheet className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <span>Soạn đề chuẩn Công văn 7991/BGDĐT-GDTrH</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Khung 3 mức độ (Biết 40% · Hiểu 30% · Vận dụng 30%) và 4 định dạng câu hỏi (Nhiều lựa chọn · Đúng–Sai · Trả lời ngắn · Tự luận).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono font-semibold tabular-nums">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  Tổng: {cvSummary.counts.totalQuestions} câu
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg ${
                    cvSummary.isTenPoints
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800'
                  }`}
                >
                  {cvSummary.pointsByFormat.total}/10 điểm
                </span>
              </div>
            </div>

            {/* Metadata Configuration Bar */}
            <div className="grid sm:grid-cols-12 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <label className="sm:col-span-4">
                <span className="block text-xs font-semibold mb-1">Tên trường (tiêu đề Word)</span>
                <input
                  type="text"
                  value={cvConfig.schoolName ?? ''}
                  onChange={(e) =>
                    setCvConfig((prev) => ({ ...prev, schoolName: e.target.value }))
                  }
                  placeholder="TRƯỜNG THPT / THCS..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm"
                />
              </label>
              <label className="sm:col-span-4">
                <span className="block text-xs font-semibold mb-1">Tổ chuyên môn</span>
                <input
                  type="text"
                  value={cvConfig.departmentName ?? ''}
                  onChange={(e) =>
                    setCvConfig((prev) => ({ ...prev, departmentName: e.target.value }))
                  }
                  placeholder="TỔ TOÁN – TIN"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm"
                />
              </label>
              <label className="sm:col-span-2">
                <span className="block text-xs font-semibold mb-1">Năm học</span>
                <input
                  type="text"
                  value={cvConfig.academicYear ?? ''}
                  onChange={(e) =>
                    setCvConfig((prev) => ({ ...prev, academicYear: e.target.value }))
                  }
                  placeholder="2026 – 2027"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm"
                />
              </label>
              <label className="sm:col-span-2">
                <span className="block text-xs font-semibold mb-1">Mã đề</span>
                <input
                  type="text"
                  value={cvConfig.examCode ?? ''}
                  onChange={(e) =>
                    setCvConfig((prev) => ({ ...prev, examCode: e.target.value }))
                  }
                  placeholder="000"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm tabular-nums"
                />
              </label>
              <label className="sm:col-span-3">
                <span className="block text-xs font-semibold mb-1">Môn học</span>
                <input
                  type="text"
                  value={cvConfig.subject}
                  onChange={(e) => setCvConfig((prev) => ({ ...prev, subject: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm"
                />
              </label>
              <label className="sm:col-span-2">
                <span className="block text-xs font-semibold mb-1">Khối lớp</span>
                <select
                  value={cvConfig.grade}
                  onChange={(e) =>
                    setCvConfig((prev) => ({ ...prev, grade: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                    <option key={g} value={g}>
                      Lớp {g}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-5">
                <span className="block text-xs font-semibold mb-1">Tên kỳ kiểm tra</span>
                <input
                  type="text"
                  value={cvConfig.examTitle}
                  onChange={(e) =>
                    setCvConfig((prev) => ({ ...prev, examTitle: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm"
                />
              </label>
              <label className="sm:col-span-2">
                <span className="block text-xs font-semibold mb-1">Thời lượng (phút)</span>
                <input
                  type="number"
                  min={15}
                  max={180}
                  value={cvConfig.durationMinutes}
                  onChange={(e) =>
                    setCvConfig((prev) => ({
                      ...prev,
                      durationMinutes: Math.max(15, Number(e.target.value) || 45),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm tabular-nums"
                />
              </label>

              <div className="sm:col-span-12 pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
                <div className="grid sm:grid-cols-12 gap-2.5 items-end">
                  <label className="sm:col-span-5">
                    <span className="block text-xs font-semibold mb-1">
                      Phạm vi kiến thức (tên chương / bài tóm tắt)
                    </span>
                    <input
                      type="text"
                      value={cvScopeInput}
                      onChange={(e) => setCvScopeInput(e.target.value)}
                      placeholder="Ví dụ: Chương 5 Phân thức đại số, Chương 6 Phương trình bậc nhất"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm"
                    />
                  </label>
                  <div className="sm:col-span-3">
                    <span className="block text-xs font-semibold mb-1">
                      Tài liệu ôn tập / SGK đính kèm
                    </span>
                    <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-indigo-400 dark:border-indigo-600 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer transition-colors">
                      {cvFileLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {cvFileLoading ? 'Đang đọc tệp...' : 'Tải tệp (.pdf, .docx, .txt, ảnh)'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.docx,.doc,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
                        className="sr-only"
                        aria-label="Tải tài liệu giới hạn kiến thức"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          void handleUploadReferenceFile(file);
                        }}
                      />
                    </label>
                  </div>
                  <div className="sm:col-span-4">
                    <button
                      type="button"
                      disabled={aiMatrixLoading}
                      onClick={() => void handleAllocateMatrixAI()}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-xs font-semibold"
                    >
                      {aiMatrixLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {aiMatrixLoading ? 'Đang phân bổ...' : 'Phân bổ ma trận 7991 bằng AI'}
                      </span>
                    </button>
                  </div>
                </div>

                {(cvReferenceFile || cvExtractedFileName || cvReferenceText.trim()) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
                    <div className="flex flex-wrap items-center gap-2">
                      <FileText className="w-4 h-4 shrink-0" />
                      <span className="font-semibold">
                        Bám sát tuyệt đối tài liệu: AI chỉ ra đề và ma trận trong nội dung đã nạp
                      </span>
                      {cvReferenceFile && (
                        <span className="font-mono bg-white/80 dark:bg-slate-900/70 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-700">
                          {cvReferenceFile.name} ({cvReferenceFile.sizeLabel})
                        </span>
                      )}
                      {cvExtractedFileName && (
                        <span className="font-mono bg-white/80 dark:bg-slate-900/70 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-700">
                          {cvExtractedFileName}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCvReferenceFile(null);
                        setCvExtractedFileName(null);
                        setCvReferenceText('');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded hover:bg-emerald-100 dark:hover:bg-emerald-900/60 font-semibold"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Xóa tài liệu</span>
                    </button>
                  </div>
                )}

                <label className="block">
                  <span className="block text-xs font-semibold mb-1">
                    Nội dung giới hạn kiến thức / tài liệu ôn tập (dán trực tiếp hoặc xem nội dung trích xuất từ tệp)
                  </span>
                  <textarea
                    rows={4}
                    value={cvReferenceText}
                    onChange={(e) => setCvReferenceText(e.target.value)}
                    placeholder="Dán đoạn sách giáo khoa, đề cương ôn tập hoặc ghi chú kiến thức tại đây. Khi có nội dung này hoặc tệp đính kèm, AI sẽ tuyệt đối chỉ soạn câu hỏi dựa trên tài liệu cung cấp."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm leading-relaxed"
                  />
                </label>
              </div>

              <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cvConfig.useShortAnswer}
                    onChange={(e) =>
                      setCvConfig((prev) => applyShortAnswerToggle(prev, e.target.checked))
                    }
                    className="w-4 h-4 rounded border-slate-300 accent-indigo-600"
                  />
                  <span>
                    Sử dụng dạng Trả lời ngắn (nếu tắt sẽ chuyển 2,0đ sang dạng “Đúng – Sai” theo Chú thích 3)
                  </span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowOutcomesEditor((v) => !v)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {showOutcomesEditor ? 'Ẩn chỉnh Yêu cầu cần đạt' : 'Chỉnh Yêu cầu cần đạt (Đặc tả)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCvConfig(createDefaultCV7991Config(true));
                      onNotify('Đã khôi phục ma trận mẫu chuẩn Công văn 7991.');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Khôi phục mẫu 7991</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Layout, Part-Level Question Counts, Scoring & True/False Rubric Panel */}
            <CV7991LayoutAndScoringPanel
              config={cvConfig}
              summary={cvSummary}
              onChange={setCvConfig}
            />

            {/* 12-Subcolumn CV 7991 Matrix Table */}
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-[11px] text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  <tr>
                    <th rowSpan={3} className="w-7 px-1 py-2 border-b border-r border-slate-200 dark:border-slate-700 text-center">
                      TT
                    </th>
                    <th rowSpan={3} className="w-36 px-2 py-2 border-b border-r border-slate-200 dark:border-slate-700">
                      Chủ đề / Chương
                    </th>
                    <th rowSpan={3} className="w-36 px-2 py-2 border-b border-r border-slate-200 dark:border-slate-700">
                      Đơn vị kiến thức
                    </th>
                    <th colSpan={12} className="px-1 py-1.5 border-b border-r border-slate-200 dark:border-slate-700 text-center font-bold">
                      Mức độ đánh giá theo từng chủ đề
                    </th>
                    <th colSpan={3} className="px-1 py-1.5 border-b border-r border-slate-200 dark:border-slate-700 text-center font-bold">
                      Tổng
                    </th>
                    <th rowSpan={3} className="w-10 px-1 py-2 border-b border-r border-slate-200 dark:border-slate-700 text-center leading-tight">
                      % điểm
                    </th>
                    <th rowSpan={3} className="w-8 px-1 py-2 border-b border-slate-200 dark:border-slate-700 text-center">
                      Xoá
                    </th>
                  </tr>
                  <tr>
                    <th
                      colSpan={3}
                      className={`px-1 py-1 border-b border-r border-slate-200 dark:border-slate-700 text-center leading-tight ${
                        cvConfig.enableMc === false ? 'opacity-45 line-through' : ''
                      }`}
                    >
                      Nhiều lựa chọn
                      <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400">
                        ({cvConfig.pointsPerMc}đ)
                      </span>
                    </th>
                    <th
                      colSpan={3}
                      className={`px-1 py-1 border-b border-r border-slate-200 dark:border-slate-700 text-center leading-tight ${
                        cvConfig.enableTf === false ? 'opacity-45 line-through' : ''
                      }`}
                    >
                      “Đúng – Sai”
                      <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400">
                        ({getEffectivePointsPerTf(cvConfig)}đ · {cvConfig.tfStatementsPerQuestion ?? 4} ý)
                      </span>
                    </th>
                    <th
                      colSpan={3}
                      className={`px-1 py-1 border-b border-r border-slate-200 dark:border-slate-700 text-center leading-tight ${
                        !cvConfig.useShortAnswer ? 'opacity-45 line-through' : ''
                      }`}
                    >
                      Trả lời ngắn
                      <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400">
                        ({cvConfig.pointsPerSa}đ)
                      </span>
                    </th>
                    <th
                      colSpan={3}
                      className={`px-1 py-1 border-b border-r border-slate-200 dark:border-slate-700 text-center leading-tight ${
                        cvConfig.enableEssay === false ? 'opacity-45 line-through' : ''
                      }`}
                    >
                      Tự luận
                      <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400">
                        ({cvConfig.pointsPerEssay}đ)
                      </span>
                    </th>
                    <th rowSpan={2} className="w-8 px-1 py-1 border-b border-r border-slate-200 dark:border-slate-700 text-center">
                      Biết
                    </th>
                    <th rowSpan={2} className="w-8 px-1 py-1 border-b border-r border-slate-200 dark:border-slate-700 text-center">
                      Hiểu
                    </th>
                    <th rowSpan={2} className="w-8 px-1 py-1 border-b border-r border-slate-200 dark:border-slate-700 text-center">
                      VD
                    </th>
                  </tr>
                  <tr>
                    {(['MC', 'TF', 'SA', 'ES'] as const).map((grp) =>
                      ['Biết', 'Hiểu', 'VD'].map((lvl) => {
                        const isOff =
                          (grp === 'MC' && cvConfig.enableMc === false) ||
                          (grp === 'TF' && cvConfig.enableTf === false) ||
                          (grp === 'SA' && !cvConfig.useShortAnswer) ||
                          (grp === 'ES' && cvConfig.enableEssay === false);
                        return (
                          <th
                            key={`${grp}-${lvl}`}
                            className={`px-0.5 py-1 border-b border-r border-slate-200 dark:border-slate-700 text-center font-medium ${
                              isOff ? 'opacity-45' : ''
                            }`}
                          >
                            {lvl}
                          </th>
                        );
                      })
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 tabular-nums">
                  {cvConfig.topics.map((row, idx) => {
                    const rSum = cvSummary.rows[idx];
                    const numericFields = [
                      { field: 'mcBiet', label: 'Nhiều lựa chọn - Biết', disabled: cvConfig.enableMc === false },
                      { field: 'mcHieu', label: 'Nhiều lựa chọn - Hiểu', disabled: cvConfig.enableMc === false },
                      { field: 'mcVd', label: 'Nhiều lựa chọn - Vận dụng', disabled: cvConfig.enableMc === false },
                      { field: 'tfBiet', label: 'Đúng Sai - Biết', disabled: cvConfig.enableTf === false },
                      { field: 'tfHieu', label: 'Đúng Sai - Hiểu', disabled: cvConfig.enableTf === false },
                      { field: 'tfVd', label: 'Đúng Sai - Vận dụng', disabled: cvConfig.enableTf === false },
                      {
                        field: 'saBiet',
                        label: 'Trả lời ngắn - Biết',
                        disabled: !cvConfig.useShortAnswer,
                      },
                      {
                        field: 'saHieu',
                        label: 'Trả lời ngắn - Hiểu',
                        disabled: !cvConfig.useShortAnswer,
                      },
                      {
                        field: 'saVd',
                        label: 'Trả lời ngắn - Vận dụng',
                        disabled: !cvConfig.useShortAnswer,
                      },
                      { field: 'essayBiet', label: 'Tự luận - Biết', disabled: cvConfig.enableEssay === false },
                      { field: 'essayHieu', label: 'Tự luận - Hiểu', disabled: cvConfig.enableEssay === false },
                      { field: 'essayVd', label: 'Tự luận - Vận dụng', disabled: cvConfig.enableEssay === false },
                    ] as const;

                    return (
                      <tr key={row.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="px-1 py-1.5 text-center font-semibold border-r border-slate-200 dark:border-slate-800">
                          {idx + 1}
                        </td>
                        <td className="px-1.5 py-1.5 border-r border-slate-200 dark:border-slate-800">
                          <textarea
                            rows={2}
                            aria-label={`Tên chủ đề ${idx + 1}`}
                            value={row.topic}
                            onChange={(e) => updateTopicRow(idx, { topic: e.target.value })}
                            className="w-full min-w-[116px] rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-1 text-[11px] font-medium leading-snug resize-none"
                          />
                        </td>
                        <td className="px-1.5 py-1.5 border-r border-slate-200 dark:border-slate-800">
                          <textarea
                            rows={2}
                            aria-label={`Đơn vị kiến thức ${idx + 1}`}
                            value={row.unit}
                            onChange={(e) => updateTopicRow(idx, { unit: e.target.value })}
                            className="w-full min-w-[120px] rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-1 text-[11px] leading-snug resize-none"
                          />
                        </td>
                        {numericFields.map((nf) => (
                          <td
                            key={nf.field}
                            className={`px-0.5 py-1.5 border-r border-slate-200 dark:border-slate-800 text-center ${
                              nf.disabled ? 'bg-slate-100/80 dark:bg-slate-800/40' : ''
                            }`}
                          >
                            <input
                              type="number"
                              min={0}
                              max={20}
                              disabled={nf.disabled}
                              aria-label={`${row.topic} - ${nf.label}`}
                              value={nf.disabled ? 0 : row[nf.field]}
                              onChange={(e) =>
                                updateTopicRow(idx, {
                                  [nf.field]: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                })
                              }
                              className="w-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-0.5 py-1 text-center font-mono text-[11px] disabled:opacity-40"
                            />
                          </td>
                        ))}
                        <td className="px-1 py-1.5 text-center font-semibold border-r border-slate-200 dark:border-slate-800">
                          {rSum.totalBiet}
                        </td>
                        <td className="px-1 py-1.5 text-center font-semibold border-r border-slate-200 dark:border-slate-800">
                          {rSum.totalHieu}
                        </td>
                        <td className="px-1 py-1.5 text-center font-semibold border-r border-slate-200 dark:border-slate-800">
                          {rSum.totalVd}
                        </td>
                        <td className="px-1 py-1.5 text-center font-mono font-semibold border-r border-slate-200 dark:border-slate-800">
                          {rSum.percentPoints}%
                        </td>
                        <td className="px-1 py-1.5 text-center">
                          <button
                            type="button"
                            disabled={cvConfig.topics.length <= 1}
                            aria-label={`Xóa chủ đề ${row.topic}`}
                            onClick={() => handleRemoveTopicRow(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-50 dark:bg-slate-800/80 font-semibold tabular-nums border-t border-slate-300 dark:border-slate-700">
                  <tr>
                    <td colSpan={3} className="px-2.5 py-2 border-r border-slate-200 dark:border-slate-700">
                      Tổng số câu
                    </td>
                    <td className="px-1 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.mcBiet}</td>
                    <td className="px-1 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.mcHieu}</td>
                    <td className="px-1 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.mcVd}</td>
                    <td className="px-1 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.tfBiet}</td>
                    <td className="px-1 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.tfHieu}</td>
                    <td className="px-1 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.tfVd}</td>
                    <td className="px-1 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.saBiet}</td>
                    <td className="px-1 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.saHieu}</td>
                    <td className="px-1 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.saVd}</td>
                    <td className="px-1 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.essayBiet}</td>
                    <td className="px-1 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.essayHieu}</td>
                    <td className="px-1 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.essayVd}</td>
                    <td className="px-1.5 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.totalBiet}</td>
                    <td className="px-1.5 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.totalHieu}</td>
                    <td className="px-1.5 py-2 text-center border-r border-slate-200 dark:border-slate-700">{cvSummary.counts.totalVd}</td>
                    <td colSpan={2} className="px-2 py-2 text-center">
                      {cvSummary.counts.totalQuestions} câu
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={3} className="px-2.5 py-2 border-t border-r border-slate-200 dark:border-slate-700">
                      Tổng số điểm
                    </td>
                    <td colSpan={3} className="px-2 py-2 text-center border-t border-r border-slate-200 dark:border-slate-700">
                      {cvSummary.pointsByFormat.mc}đ
                    </td>
                    <td colSpan={3} className="px-2 py-2 text-center border-t border-r border-slate-200 dark:border-slate-700">
                      {cvSummary.pointsByFormat.tf}đ
                    </td>
                    <td colSpan={3} className="px-2 py-2 text-center border-t border-r border-slate-200 dark:border-slate-700">
                      {cvSummary.pointsByFormat.sa}đ
                    </td>
                    <td colSpan={3} className="px-2 py-2 text-center border-t border-r border-slate-200 dark:border-slate-700">
                      {cvSummary.pointsByFormat.essay}đ
                    </td>
                    <td className="px-1.5 py-2 text-center border-t border-r border-slate-200 dark:border-slate-700">
                      {cvSummary.pointsByLevel.biet}
                    </td>
                    <td className="px-1.5 py-2 text-center border-t border-r border-slate-200 dark:border-slate-700">
                      {cvSummary.pointsByLevel.hieu}
                    </td>
                    <td className="px-1.5 py-2 text-center border-t border-r border-slate-200 dark:border-slate-700">
                      {cvSummary.pointsByLevel.vd}
                    </td>
                    <td colSpan={2} className="px-2 py-2 text-center border-t border-slate-200 dark:border-slate-700 font-bold">
                      {cvSummary.pointsByFormat.total}đ
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={3} className="px-2.5 py-2 border-t border-r border-slate-200 dark:border-slate-700">
                      Tỉ lệ % (Chuẩn 40-30-30)
                    </td>
                    <td colSpan={3} className="px-2 py-2 text-center border-t border-r border-slate-200 dark:border-slate-700">
                      {cvSummary.percentByFormat.mc}%
                    </td>
                    <td colSpan={3} className="px-2 py-2 text-center border-t border-r border-slate-200 dark:border-slate-700">
                      {cvSummary.percentByFormat.tf}%
                    </td>
                    <td colSpan={3} className="px-2 py-2 text-center border-t border-r border-slate-200 dark:border-slate-700">
                      {cvSummary.percentByFormat.sa}%
                    </td>
                    <td colSpan={3} className="px-2 py-2 text-center border-t border-r border-slate-200 dark:border-slate-700">
                      {cvSummary.percentByFormat.essay}%
                    </td>
                    <td className="px-1.5 py-2 text-center border-t border-r border-slate-200 dark:border-slate-700 text-indigo-700 dark:text-indigo-300">
                      {cvSummary.percentByLevel.biet}%
                    </td>
                    <td className="px-1.5 py-2 text-center border-t border-r border-slate-200 dark:border-slate-700 text-indigo-700 dark:text-indigo-300">
                      {cvSummary.percentByLevel.hieu}%
                    </td>
                    <td className="px-1.5 py-2 text-center border-t border-r border-slate-200 dark:border-slate-700 text-indigo-700 dark:text-indigo-300">
                      {cvSummary.percentByLevel.vd}%
                    </td>
                    <td colSpan={2} className="px-2 py-2 text-center border-t border-slate-200 dark:border-slate-700">
                      100%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Expandable Outcomes & Competency Codes Editor */}
            {showOutcomesEditor && (
              <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <h4 className="font-display text-sm font-bold">
                  Yêu cầu cần đạt & Mã năng lực theo từng chủ đề (dùng cho Bản đặc tả)
                </h4>
                <div className="space-y-3">
                  {cvConfig.topics.map((row, idx) => (
                    <div
                      key={`outcomes-${row.id}`}
                      className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-xs text-slate-900 dark:text-white">
                          {idx + 1}. {row.topic}
                        </p>
                        <label className="inline-flex items-center gap-1.5 text-xs">
                          <span className="text-slate-500 dark:text-slate-400">Mã năng lực:</span>
                          <input
                            type="text"
                            value={row.competencyCode}
                            onChange={(e) =>
                              updateTopicRow(idx, { competencyCode: e.target.value })
                            }
                            className="w-32 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs"
                          />
                        </label>
                      </div>
                      <div className="grid md:grid-cols-3 gap-2">
                        <label className="block">
                          <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                            Biết
                          </span>
                          <textarea
                            rows={2}
                            value={row.outcomesBiet}
                            onChange={(e) =>
                              updateTopicRow(idx, { outcomesBiet: e.target.value })
                            }
                            className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2 text-xs"
                          />
                        </label>
                        <label className="block">
                          <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                            Hiểu
                          </span>
                          <textarea
                            rows={2}
                            value={row.outcomesHieu}
                            onChange={(e) =>
                              updateTopicRow(idx, { outcomesHieu: e.target.value })
                            }
                            className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2 text-xs"
                          />
                        </label>
                        <label className="block">
                          <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                            Vận dụng
                          </span>
                          <textarea
                            rows={2}
                            value={row.outcomesVd}
                            onChange={(e) =>
                              updateTopicRow(idx, { outcomesVd: e.target.value })
                            }
                            className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2 text-xs"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Matrix Row Add + AI CTA Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleAddTopicRow}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm chủ đề</span>
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={aiExamLoading}
                  onClick={() => void handleGenerateExam7991AI()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#c93d20] hover:bg-[#b2341a] disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {aiExamLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>
                    {aiExamLoading
                      ? 'Gemini AI đang soạn bộ đề 7991...'
                      : 'Soạn Ma trận, Đặc tả, Đề & Đáp án (Gemini AI)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCV7991Word}
                  title="Ma trận & Đặc tả khổ A4 ngang (lề 1.5/1.5/1.5/2.0cm); Đề & Đáp án khổ A4 dọc (lề 2.0/1.5/2.0/2.5cm)"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold"
                >
                  <Download className="w-4 h-4" />
                  <span>Xuất Word (.doc) A4 Ngang + Dọc</span>
                </button>
              </div>
            </div>

            {aiExamError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{aiExamError}</span>
              </div>
            )}

            {/* 4-Part CV 7991 Preview Panel */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                <div role="tablist" aria-label="Xem trước 4 phần Công văn 7991" className="flex flex-wrap gap-1">
                  {[
                    { id: 'matrix' as CV7991PreviewTab, label: '1. Ma trận' },
                    { id: 'spec' as CV7991PreviewTab, label: '2. Bản đặc tả' },
                    { id: 'exam' as CV7991PreviewTab, label: '3. Đề kiểm tra' },
                    { id: 'key' as CV7991PreviewTab, label: '4. Đáp án & Biểu điểm' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      role="tab"
                      aria-selected={cvPreviewTab === st.id}
                      onClick={() => setCvPreviewTab(st.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        cvPreviewTab === st.id
                          ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-400 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
                {cvExamPackage && cvExamPackage.multipleChoice.length > 0 && (
                  <button
                    type="button"
                    disabled={pushingBank}
                    onClick={() => void handlePushMcToBank()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0b7a6c] hover:bg-[#096458] disabled:opacity-60 text-white text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{pushingBank ? 'Đang nạp...' : 'Nạp Phần I vào Trộn đề'}</span>
                  </button>
                )}
              </div>

              <div className="p-4 md:p-5 text-sm">
                {cvPreviewTab === 'matrix' && (
                  <div className="space-y-3 tabular-nums">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Tóm tắt Ma trận: {cvConfig.examTitle} · Môn {cvConfig.subject} (Lớp {cvConfig.grade}) · {cvConfig.durationMinutes} phút
                    </p>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                        <p className="text-xs text-slate-500 dark:text-slate-400">Phần I · Nhiều lựa chọn</p>
                        <p className="mt-1 font-mono font-bold text-base">
                          {cvSummary.counts.mcBiet + cvSummary.counts.mcHieu + cvSummary.counts.mcVd} câu · {cvSummary.pointsByFormat.mc}đ ({cvSummary.percentByFormat.mc}%)
                        </p>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                        <p className="text-xs text-slate-500 dark:text-slate-400">Phần II · “Đúng – Sai”</p>
                        <p className="mt-1 font-mono font-bold text-base">
                          {cvSummary.counts.tfBiet + cvSummary.counts.tfHieu + cvSummary.counts.tfVd} câu · {cvSummary.pointsByFormat.tf}đ ({cvSummary.percentByFormat.tf}%)
                        </p>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                        <p className="text-xs text-slate-500 dark:text-slate-400">Phần III · Trả lời ngắn</p>
                        <p className="mt-1 font-mono font-bold text-base">
                          {cvConfig.useShortAnswer
                            ? `${cvSummary.counts.saBiet + cvSummary.counts.saHieu + cvSummary.counts.saVd} câu · ${cvSummary.pointsByFormat.sa}đ (${cvSummary.percentByFormat.sa}%)`
                            : 'Chuyển sang Đúng–Sai'}
                        </p>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                        <p className="text-xs text-slate-500 dark:text-slate-400">Phần Tự luận</p>
                        <p className="mt-1 font-mono font-bold text-base">
                          {cvSummary.counts.essayBiet + cvSummary.counts.essayHieu + cvSummary.counts.essayVd} câu · {cvSummary.pointsByFormat.essay}đ ({cvSummary.percentByFormat.essay}%)
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {cvPreviewTab === 'spec' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        <tr>
                          <th className="px-3 py-2 border border-slate-200 dark:border-slate-700">TT</th>
                          <th className="px-3 py-2 border border-slate-200 dark:border-slate-700">Chủ đề / Đơn vị kiến thức</th>
                          <th className="px-3 py-2 border border-slate-200 dark:border-slate-700">Yêu cầu cần đạt & Năng lực</th>
                          <th className="px-3 py-2 border border-slate-200 dark:border-slate-700 text-center">NL chọn</th>
                          <th className="px-3 py-2 border border-slate-200 dark:border-slate-700 text-center">Đúng–Sai</th>
                          <th className="px-3 py-2 border border-slate-200 dark:border-slate-700 text-center">Trả lời ngắn</th>
                          <th className="px-3 py-2 border border-slate-200 dark:border-slate-700 text-center">Tự luận</th>
                        </tr>
                      </thead>
                      <tbody className="tabular-nums">
                        {cvConfig.topics.map((row, idx) => {
                          const aiSpec = cvExamPackage?.specifications[idx];
                          return (
                            <tr key={`spec-${row.id}`}>
                              <td className="px-3 py-2 border border-slate-200 dark:border-slate-800 text-center font-semibold">
                                {idx + 1}
                              </td>
                              <td className="px-3 py-2 border border-slate-200 dark:border-slate-800">
                                <p className="font-semibold">{row.topic}</p>
                                <p className="text-slate-500 dark:text-slate-400">{row.unit}</p>
                              </td>
                              <td className="px-3 py-2 border border-slate-200 dark:border-slate-800 space-y-1">
                                <p>
                                  <b>- Biết:</b> {aiSpec?.biet || row.outcomesBiet}
                                </p>
                                <p>
                                  <b>- Hiểu:</b> {aiSpec?.hieu || row.outcomesHieu}
                                </p>
                                <p>
                                  <b>- Vận dụng:</b> {aiSpec?.vd || row.outcomesVd}
                                </p>
                                <p className="text-indigo-700 dark:text-indigo-300 font-medium">
                                  ({aiSpec?.competencyCode || row.competencyCode})
                                </p>
                              </td>
                              <td className="px-3 py-2 border border-slate-200 dark:border-slate-800 text-center">
                                {row.mcBiet}/{row.mcHieu}/{row.mcVd}
                              </td>
                              <td className="px-3 py-2 border border-slate-200 dark:border-slate-800 text-center">
                                {row.tfBiet}/{row.tfHieu}/{row.tfVd}
                              </td>
                              <td className="px-3 py-2 border border-slate-200 dark:border-slate-800 text-center">
                                {cvConfig.useShortAnswer ? `${row.saBiet}/${row.saHieu}/${row.saVd}` : '—'}
                              </td>
                              <td className="px-3 py-2 border border-slate-200 dark:border-slate-800 text-center">
                                {row.essayBiet}/{row.essayHieu}/{row.essayVd}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {cvPreviewTab === 'exam' && (
                  <>
                    {!cvExamPackage ? (
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Nhấn <b>Soạn Ma trận, Đặc tả, Đề & Đáp án (Gemini AI)</b> để hệ thống sinh đề kiểm tra đầy đủ các phần theo đúng số câu và bố cục trên ma trận.
                      </p>
                    ) : (
                      (() => {
                        const romans = ['I', 'II', 'III', 'IV'] as const;
                        let rIdx = 0;
                        const mcRoman =
                          cvConfig.enableMc !== false && cvExamPackage.multipleChoice.length > 0
                            ? romans[rIdx++]
                            : '';
                        const tfRoman =
                          cvConfig.enableTf !== false && cvExamPackage.trueFalse.length > 0
                            ? romans[rIdx++]
                            : '';
                        const saRoman =
                          cvConfig.useShortAnswer && cvExamPackage.shortAnswer.length > 0
                            ? romans[rIdx++]
                            : '';
                        const esRoman =
                          cvConfig.enableEssay !== false && cvExamPackage.essay.length > 0
                            ? romans[rIdx++]
                            : '';
                        const optGridCls =
                          cvConfig.optionLayout === 'four_cols'
                            ? 'grid-cols-2 sm:grid-cols-4'
                            : cvConfig.optionLayout === 'two_cols'
                              ? 'sm:grid-cols-2'
                              : 'grid-cols-1';
                        return (
                          <div className="space-y-6">
                            {mcRoman && (
                              <div className="space-y-3">
                                <h4 className="font-display font-bold text-base">
                                  Phần {mcRoman}. Trắc nghiệm nhiều lựa chọn ({cvSummary.pointsByFormat.mc} điểm)
                                </h4>
                                {cvExamPackage.multipleChoice.map((q) => (
                                  <div key={`mc-${q.number}`} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                                    <p className="font-semibold">
                                      Câu {q.number} ({q.level}): {stripQuestionPrefix(q.prompt)}
                                    </p>
                                    <div className={`mt-1.5 grid ${optGridCls} gap-1.5 text-xs text-slate-700 dark:text-slate-300`}>
                                      {q.options.map((opt, idx) => (
                                        <span key={`mc-${q.number}-${idx}`}>
                                          <b>{['A', 'B', 'C', 'D'][idx]}.</b> {stripOptionPrefix(opt)}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {tfRoman && (
                              <div className="space-y-3">
                                <h4 className="font-display font-bold text-base">
                                  Phần {tfRoman}. Câu hỏi trắc nghiệm Đúng – Sai ({cvSummary.pointsByFormat.tf} điểm · {cvConfig.tfStatementsPerQuestion ?? 4} ý/câu)
                                </h4>
                                {cvExamPackage.trueFalse.map((q) => (
                                  <div key={`tf-${q.number}`} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                                    <p className="font-semibold">
                                      Câu {q.number}: {stripQuestionPrefix(q.stem)}
                                    </p>
                                    <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                                      {q.statements.map((st) => (
                                        <li key={`tf-${q.number}-${st.label}`}>
                                          <b>{st.label})</b> {stripStatementPrefix(st.text)} <span className="text-slate-400">({st.level})</span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                ))}
                              </div>
                            )}

                            {saRoman && (
                              <div className="space-y-3">
                                <h4 className="font-display font-bold text-base">
                                  Phần {saRoman}. Trắc nghiệm trả lời ngắn ({cvSummary.pointsByFormat.sa} điểm)
                                </h4>
                                {cvExamPackage.shortAnswer.map((q) => (
                                  <div key={`sa-${q.number}`} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                                    <p className="font-semibold">
                                      Câu {q.number} ({q.level}): {stripQuestionPrefix(q.prompt)}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}

                            {esRoman && (
                              <div className="space-y-3">
                                <h4 className="font-display font-bold text-base">
                                  Phần {esRoman}. Tự luận ({cvSummary.pointsByFormat.essay} điểm)
                                </h4>
                                {cvExamPackage.essay.map((q) => (
                                  <div key={`es-${q.number}`} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                                    <p className="font-semibold">
                                      Câu {q.number} ({q.points} điểm · {q.level}): {stripQuestionPrefix(q.prompt)}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()
                    )}
                  </>
                )}

                {cvPreviewTab === 'key' && (
                  <>
                    {!cvExamPackage ? (
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Chưa có hướng dẫn chấm. Hãy chạy Gemini AI để tạo đáp án và biểu điểm chi tiết cho từng câu hỏi.
                      </p>
                    ) : (
                      (() => {
                        const romans = ['I', 'II', 'III', 'IV'] as const;
                        let rIdx = 0;
                        const mcRoman =
                          cvConfig.enableMc !== false && cvExamPackage.multipleChoice.length > 0
                            ? romans[rIdx++]
                            : '';
                        const tfRoman =
                          cvConfig.enableTf !== false && cvExamPackage.trueFalse.length > 0
                            ? romans[rIdx++]
                            : '';
                        const saRoman =
                          cvConfig.useShortAnswer && cvExamPackage.shortAnswer.length > 0
                            ? romans[rIdx++]
                            : '';
                        const esRoman =
                          cvConfig.enableEssay !== false && cvExamPackage.essay.length > 0
                            ? romans[rIdx++]
                            : '';
                        const tfCount = Math.min(
                          8,
                          Math.max(1, Math.round(cvConfig.tfStatementsPerQuestion ?? 4))
                        );
                        const tfRubric = normalizeTfRubric(tfCount, cvConfig.tfScoringRubric);
                        return (
                          <div className="space-y-5">
                            {mcRoman && (
                              <div className="space-y-2">
                                <h4 className="font-display font-bold text-base">
                                  Đáp án Phần {mcRoman} (Nhiều lựa chọn · {cvConfig.pointsPerMc}đ/câu)
                                </h4>
                                <p className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 font-mono text-xs tabular-nums">
                                  {cvExamPackage.multipleChoice
                                    .map((q) => `${q.number}.${['A', 'B', 'C', 'D'][q.correctIndex] ?? 'A'}`)
                                    .join(' · ')}
                                </p>
                              </div>
                            )}

                            {tfRoman && (
                              <div className="space-y-2">
                                <h4 className="font-display font-bold text-base">
                                  Đáp án Phần {tfRoman} (Đúng – Sai · Tối đa {getEffectivePointsPerTf(cvConfig)}đ/câu)
                                </h4>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  Thang điểm đang áp dụng:{' '}
                                  {tfRubric
                                    .map((pts, i) => `Đúng ${i + 1} ý = ${pts}đ`)
                                    .join(' · ')}
                                </p>
                                {cvExamPackage.trueFalse.map((q) => (
                                  <div key={`key-tf-${q.number}`} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                                    <p className="font-semibold">
                                      Câu {q.number}:{' '}
                                      {q.statements.map((st) => `${st.label}) ${st.isTrue ? 'Đúng' : 'Sai'}`).join(' | ')}
                                    </p>
                                    <p className="text-slate-600 dark:text-slate-300">{q.explanation}</p>
                                  </div>
                                ))}
                              </div>
                            )}

                            {saRoman && (
                              <div className="space-y-2">
                                <h4 className="font-display font-bold text-base">
                                  Đáp án Phần {saRoman} (Trả lời ngắn · {cvConfig.pointsPerSa}đ/câu)
                                </h4>
                                {cvExamPackage.shortAnswer.map((q) => (
                                  <div key={`key-sa-${q.number}`} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
                                    <p className="font-semibold">
                                      Câu {q.number}: {q.answer}
                                    </p>
                                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">{q.explanation}</p>
                                  </div>
                                ))}
                              </div>
                            )}

                            {esRoman && (
                              <div className="space-y-2">
                                <h4 className="font-display font-bold text-base">
                                  Hướng dẫn chấm Phần {esRoman} (Tự luận)
                                </h4>
                                {cvExamPackage.essay.map((q) => (
                                  <div key={`key-es-${q.number}`} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                                    <p className="font-semibold">
                                      Câu {q.number} ({q.points} điểm)
                                    </p>
                                    <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                                      {q.rubricSteps.map((s, i) => (
                                        <li key={`step-${q.number}-${i}`} className="flex justify-between gap-4">
                                          <span>- {s.step}</span>
                                          <span className="font-mono font-semibold shrink-0 tabular-nums">
                                            {s.points}đ
                                          </span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'resources' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="inline-flex items-center gap-2 font-display text-xl font-bold">
                <BookOpen className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                <span>Kho học liệu mở</span>
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {['Tất cả', 'Toán học', 'Tin học', 'Khoa học tự nhiên'].map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setResourceFilter(sub)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                      resourceFilter === sub
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                        : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 space-y-3">
                {filteredResources.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => setPreviewResource(res)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors ${
                      previewResource.id === res.id
                        ? 'border-teal-600 bg-teal-50/50 dark:bg-teal-950/20'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {res.gradeRange} · {res.subject} · {res.format}
                    </p>
                    <p className="mt-1 font-display font-bold text-base">{res.title}</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{res.summary}</p>
                  </button>
                ))}
              </div>
              <div className="lg:col-span-6 p-5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {previewResource.gradeRange} · {previewResource.subject}
                  </p>
                  <h4 className="mt-1 font-display text-lg font-bold">{previewResource.title}</h4>
                  <pre className="mt-3 whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {previewResource.content}
                  </pre>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPlanTitle(previewResource.title);
                    setPlanSubject(previewResource.subject);
                    setPlanActivities(previewResource.content);
                    setActiveTab('plan');
                    onNotify('Đã nạp nội dung học liệu vào trình soạn Kế hoạch bài dạy.');
                  }}
                  className="self-start px-4 py-2 rounded-lg bg-[#c93d20] hover:bg-[#b2341a] text-white text-sm font-semibold"
                >
                  Dùng làm khung giáo án
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'cloud' && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 py-2">
            <div className="space-y-2 max-w-xl">
              <div className="inline-flex items-center gap-2 text-sky-700 dark:text-sky-400 font-semibold text-sm">
                <Cloud className="w-5 h-5" />
                <span>
                  {profile && !isDemoMode
                    ? 'Đang đồng bộ trực tiếp với Firebase Firestore'
                    : 'Đang lưu tạm cục bộ trên trình duyệt'}
                </span>
              </div>
              <h3 className="font-display text-xl font-bold">
                {profile && !isDemoMode
                  ? `Tài khoản: ${profile.displayName} (${profile.email})`
                  : 'Đăng nhập Google để đồng bộ giáo án và kết quả học tập'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Mọi giáo án, câu hỏi tự soạn và lịch sử bài làm đều được bảo vệ theo tài khoản cá nhân để bạn tiếp tục làm việc trên bất kỳ thiết bị nào.
              </p>
            </div>
            {(!profile || isDemoMode) && (
              <button
                type="button"
                onClick={onRequestGoogleSignIn}
                className="px-5 py-3 rounded-xl bg-[#c93d20] hover:bg-[#b2341a] text-white text-sm font-semibold whitespace-nowrap"
              >
                Kết nối tài khoản Google
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
