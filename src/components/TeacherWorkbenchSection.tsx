import { prepareReferenceFile, type NormalizedUploadFile } from '../utils/documentParser';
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

interface ReferenceFileState {
  name: string;
  mimeType: string;
  dataBase64: string;
  textContent?: string;
  sizeLabel: string;
}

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

const toSafeNumber = (value: unknown, fallback = 0): number => {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const formatFixedSafe = (value: unknown, digits = 2, fallback = '0.00'): string => {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(digits) : fallback;
};

const mapCV7991LevelToBloom = (level: CV7991Level): BloomLevel => {
  if (level === 'Biết') return 'nhan_biet';
  if (level === 'Hiểu') return 'thong_hieu';
  return 'van_dung';
};

const ensureSafeCVConfig = (raw?: Partial<CV7991MatrixConfig> | null): CV7991MatrixConfig => {
  const base = createDefaultCV7991Config(true);
  const topics = Array.isArray(raw?.topics) && raw.topics.length > 0 ? raw.topics : base.topics;

  return {
    ...base,
    ...raw,
    schoolName: raw?.schoolName ?? base.schoolName,
    departmentName: raw?.departmentName ?? base.departmentName,
    schoolYear: raw?.schoolYear ?? base.schoolYear,
    examCode: raw?.examCode ?? base.examCode,
    subject: raw?.subject ?? base.subject,
    grade: toSafeNumber(raw?.grade, base.grade),
    examTitle: raw?.examTitle ?? base.examTitle,
    durationMinutes: toSafeNumber(raw?.durationMinutes, base.durationMinutes),
    enableMc: raw?.enableMc !== false,
    enableTf: raw?.enableTf !== false,
    useShortAnswer: Boolean(raw?.useShortAnswer),
    enableEssay: raw?.enableEssay !== false,
    pointsPerMc: toSafeNumber(raw?.pointsPerMc, base.pointsPerMc),
    pointsPerTf: toSafeNumber(raw?.pointsPerTf, base.pointsPerTf),
    pointsPerSa: toSafeNumber(raw?.pointsPerSa, base.pointsPerSa),
    pointsPerEssay: toSafeNumber(raw?.pointsPerEssay, base.pointsPerEssay),
    tfStatementsPerQuestion: toSafeNumber(raw?.tfStatementsPerQuestion, base.tfStatementsPerQuestion ?? 4),
    topics: topics.map((row, idx) => ({
      id: row?.id || `topic-${idx}`,
      topic: row?.topic || `Chủ đề ${idx + 1}`,
      unit: row?.unit || 'Đơn vị kiến thức',
      outcomesBiet: row?.outcomesBiet || '',
      outcomesHieu: row?.outcomesHieu || '',
      outcomesVd: row?.outcomesVd || '',
      competencyCode: row?.competencyCode || 'TD, GQVĐ',
      mcBiet: toSafeNumber(row?.mcBiet, 0),
      mcHieu: toSafeNumber(row?.mcHieu, 0),
      mcVd: toSafeNumber(row?.mcVd, 0),
      tfBiet: toSafeNumber(row?.tfBiet, 0),
      tfHieu: toSafeNumber(row?.tfHieu, 0),
      tfVd: toSafeNumber(row?.tfVd, 0),
      saBiet: toSafeNumber(row?.saBiet, 0),
      saHieu: toSafeNumber(row?.saHieu, 0),
      saVd: toSafeNumber(row?.saVd, 0),
      essayBiet: toSafeNumber(row?.essayBiet, 0),
      essayHieu: toSafeNumber(row?.essayHieu, 0),
      essayVd: toSafeNumber(row?.essayVd, 0),
    })),
  };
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
    ensureSafeCVConfig(createDefaultCV7991Config(true))
  );
  const [cvScopeInput, setCvScopeInput] = useState('');
  const [cvReferenceText, setCvReferenceText] = useState('');
  const [cvReferenceFile, setCvReferenceFile] = useState<ReferenceFileState | null>(null);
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
  const [previewResource, setPreviewResource] = useState<OpenResource | undefined>(
    OPEN_RESOURCES[0]
  );

  const baseQuestions: QuizQuestion[] = [
    ...(QUIZ_PACKS[1]?.questions ?? []),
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

  const safeCvConfig = ensureSafeCVConfig(cvConfig);
  const rawSummary = summarizeCV7991Matrix(safeCvConfig) as Partial<{
    totalPoints: number;
    counts: {
      totalQuestions?: number;
      mc?: number;
      tf?: number;
      sa?: number;
      essay?: number;
    };
  }> | null;

  const cvSummary = {
    ...(rawSummary ?? {}),
    totalPoints: toSafeNumber(rawSummary?.totalPoints, 0),
    counts: {
      totalQuestions: toSafeNumber(rawSummary?.counts?.totalQuestions, 0),
      mc: toSafeNumber(rawSummary?.counts?.mc, 0),
      tf: toSafeNumber(rawSummary?.counts?.tf, 0),
      sa: toSafeNumber(rawSummary?.counts?.sa, 0),
      essay: toSafeNumber(rawSummary?.counts?.essay, 0),
    },
  };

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

  const updateTopicRow = (idx: number, patch: Partial<CV7991TopicRow>) => {
    setCvConfig((prev) => {
      const safe = ensureSafeCVConfig(prev);
      return {
        ...safe,
        topics: safe.topics.map((row, rIdx) => (rIdx === idx ? { ...row, ...patch } : row)),
      };
    });
  };

  const handleAddTopicRow = () => {
    setCvConfig((prev) => {
      const safe = ensureSafeCVConfig(prev);
      const nextNum = safe.topics.length + 1;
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
      return { ...safe, topics: [...safe.topics, newRow] };
    });
  };

  const handleRemoveTopicRow = (idx: number) => {
    setCvConfig((prev) => {
      const safe = ensureSafeCVConfig(prev);
      if (safe.topics.length <= 1) return safe;
      return { ...safe, topics: safe.topics.filter((_, i) => i !== idx) };
    });
  };

  const buildReferencePayload = () => {
    const trimmedText = cvReferenceText.trim();
    const hasText = Boolean(trimmedText || cvReferenceFile?.textContent?.trim());
    const referenceFile = cvReferenceFile
      ? {
          name: cvReferenceFile.name,
          mimeType: cvReferenceFile.mimeType,
          textContent: cvReferenceFile.textContent || '',
          dataBase64: cvReferenceFile.textContent ? '' : cvReferenceFile.dataBase64,
        }
      : null;

    return {
      referenceText: trimmedText,
      referenceFile,
      files: referenceFile
        ? [
            {
              name: referenceFile.name,
              mimeType: referenceFile.mimeType,
              textContent: referenceFile.textContent || (hasText ? trimmedText : ''),
              base64: referenceFile.dataBase64 || '',
            },
          ]
        : [],
    };
  };

  const handleGenerateExam7991AI = async () => {
    if (cvSummary.counts.totalQuestions <= 0) {
      setAiExamError('Ma trận phải có ít nhất 1 câu hỏi trước khi tạo đề kiểm tra.');
      return;
    }
    setAiExamLoading(true);
    setAiExamError(null);
    try {
      const refPayload = buildReferencePayload();
      const res = await fetch('/api/ai/exam-7991', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: safeCvConfig.subject,
          grade: safeCvConfig.grade,
          examTitle: safeCvConfig.examTitle,
          durationMinutes: safeCvConfig.durationMinutes,
          enableMc: safeCvConfig.enableMc !== false,
          enableTf: safeCvConfig.enableTf !== false,
          useShortAnswer: safeCvConfig.useShortAnswer,
          enableEssay: safeCvConfig.enableEssay !== false,
          pointsPerMc: safeCvConfig.pointsPerMc,
          pointsPerTf: getEffectivePointsPerTf(safeCvConfig),
          pointsPerSa: safeCvConfig.pointsPerSa,
          pointsPerEssay: safeCvConfig.pointsPerEssay,
          tfStatementsPerQuestion: safeCvConfig.tfStatementsPerQuestion ?? 4,
          topics: safeCvConfig.topics,
          ...refPayload,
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
          subject: safeCvConfig.subject,
          grade: safeCvConfig.grade,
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
    const html = buildCV7991WordHtml(safeCvConfig, cvSummary as never, pkg);
    downloadDocFile(
      `bo-de-cv7991-${safeCvConfig.subject.toLowerCase().replace(/\s+/g, '-')}-lop-${safeCvConfig.grade}.doc`,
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

  const handleClearReferenceFile = () => {
    setCvReferenceFile(null);
    setCvExtractedFileName(null);
  };

  const handleUploadReferenceFile = async (file: File | undefined) => {
    if (!file) return;
    setAiExamError(null);
    if (file.size > 10 * 1024 * 1024) {
      setAiExamError('Tệp tải lên vượt quá giới hạn 10 MB. Vui lòng chọn tệp nhẹ hơn.');
      return;
    }

    const sizeLabel =
      file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;

    setCvFileLoading(true);
    try {
      const prepared: NormalizedUploadFile = await prepareReferenceFile(file);
      if (prepared.warning) {
        setAiExamError(prepared.warning);
      }

      if (prepared.textContent && prepared.textContent.trim().length > 0) {
        const clipped = prepared.textContent.trim().slice(0, 40000);
        setCvReferenceText((prev) =>
          prev.trim() ? `${prev.trim()}\n\n${clipped}` : clipped
        );
        setCvExtractedFileName(file.name);
        setCvReferenceFile({
          name: prepared.fileName,
          mimeType: prepared.mimeType,
          dataBase64: '',
          textContent: clipped,
          sizeLabel,
        });
        onNotify(
          `Đã trích xuất "${file.name}" (${prepared.extractionMethod || 'text'}) vào khung phạm vi kiến thức.`
        );
        return;
      }

      const lower = file.name.toLowerCase();
      const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';
      const isImage =
        file.type === 'image/png' ||
        file.type === 'image/jpeg' ||
        file.type === 'image/webp' ||
        /\.(png|jpe?g|webp)$/.test(lower);

      const rawBase64 = prepared.dataBase64 || (await readFileAsBase64(file));
      const cleanBase64 = rawBase64.includes(',')
        ? rawBase64.split(',')[1]
        : rawBase64;

      if (isPdf || isImage) {
        const resolvedMime = isPdf
          ? 'application/pdf'
          : lower.endsWith('.png')
            ? 'image/png'
            : lower.endsWith('.webp')
              ? 'image/webp'
              : 'image/jpeg';
        setCvReferenceFile({
          name: prepared.fileName,
          mimeType: resolvedMime,
          dataBase64: cleanBase64,
          textContent: '',
          sizeLabel,
        });
        setCvExtractedFileName(null);
        onNotify(`Đã đính kèm "${file.name}" (${sizeLabel}). AI sẽ đọc trực tiếp tệp để ra đề.`);
        return;
      }

      if (lower.endsWith('.doc') || lower.endsWith('.docx')) {
        const res = await fetch('/api/ai/extract-reference', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'extract',
            fileName: file.name,
            mimeType: prepared.mimeType,
            dataBase64: cleanBase64,
          }),
        });
        const data = (await res.json()) as { text?: string; error?: string };
        if (!res.ok || !data.text) {
          throw new Error(
            data.error ||
              'Không trích xuất được nội dung từ tệp Word. Hãy xuất sang PDF/TXT hoặc dán nội dung.'
          );
        }
        const clipped = data.text.trim().slice(0, 40000);
        setCvReferenceText(clipped);
        setCvExtractedFileName(file.name);
        setCvReferenceFile({
          name: prepared.fileName,
          mimeType: prepared.mimeType,
          dataBase64: '',
          textContent: clipped,
          sizeLabel,
        });
        onNotify(`Đã trích xuất tài liệu Word "${file.name}" vào khung phạm vi kiến thức.`);
        return;
      }

      throw new Error(
        'Định dạng tệp chưa hỗ trợ. Vui lòng dùng .pdf, .docx, .txt, .md hoặc ảnh (.png, .jpg).'
      );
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
      const refPayload = buildReferencePayload();
      const res = await fetch('/api/ai/matrix-topics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: safeCvConfig.subject,
          grade: safeCvConfig.grade,
          scopeText: cvScopeInput,
          useShortAnswer: safeCvConfig.useShortAnswer,
          ...refPayload,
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
        setCvConfig((prev) => {
          const safe = ensureSafeCVConfig(prev);
          return {
            ...safe,
            topics: data.topics!.map((t, idx) => ({
              ...t,
              id: `ai-t-${Date.now()}-${idx}`,
              mcBiet: safe.enableMc !== false ? Math.max(0, toSafeNumber(t.mcBiet, 0)) : 0,
              mcHieu: safe.enableMc !== false ? Math.max(0, toSafeNumber(t.mcHieu, 0)) : 0,
              mcVd: safe.enableMc !== false ? Math.max(0, toSafeNumber(t.mcVd, 0)) : 0,
              tfBiet: safe.enableTf !== false ? Math.max(0, toSafeNumber(t.tfBiet, 0)) : 0,
              tfHieu: safe.enableTf !== false ? Math.max(0, toSafeNumber(t.tfHieu, 0)) : 0,
              tfVd: safe.enableTf !== false ? Math.max(0, toSafeNumber(t.tfVd, 0)) : 0,
              saBiet: safe.useShortAnswer ? Math.max(0, toSafeNumber(t.saBiet, 0)) : 0,
              saHieu: safe.useShortAnswer ? Math.max(0, toSafeNumber(t.saHieu, 0)) : 0,
              saVd: safe.useShortAnswer ? Math.max(0, toSafeNumber(t.saVd, 0)) : 0,
              essayBiet: safe.enableEssay !== false ? Math.max(0, toSafeNumber(t.essayBiet, 0)) : 0,
              essayHieu: safe.enableEssay !== false ? Math.max(0, toSafeNumber(t.essayHieu, 0)) : 0,
              essayVd: safe.enableEssay !== false ? Math.max(0, toSafeNumber(t.essayVd, 0)) : 0,
            })),
          };
        });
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
                  <input
                    type="number"
                    min={6}
                    max={12}
                    value={planGrade}
                    onChange={(e) => setPlanGrade(Number(e.target.value) || 8)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
                  />
                </label>
              </div>

              <label className="block">
                <span className="block text-xs font-semibold mb-1">Mục tiêu bài dạy</span>
                <textarea
                  rows={4}
                  value={planObjectives}
                  onChange={(e) => setPlanObjectives(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-semibold mb-1">Thiết bị & học liệu</span>
                <textarea
                  rows={2}
                  value={planMaterials}
                  onChange={(e) => setPlanMaterials(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-semibold mb-1">Tiến trình dạy học</span>
                <textarea
                  rows={5}
                  value={planActivities}
                  onChange={(e) => setPlanActivities(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </label>

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-semibold disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingPlan ? 'Đang lưu...' : 'Lưu giáo án'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportLessonWord}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-4 h-4" />
                  <span>Xuất Word (.doc)</span>
                </button>
              </div>
            </form>

            <aside className="lg:col-span-4 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Giáo án đã lưu ({lessonPlans.length})
              </h3>
              {lessonPlans.length === 0 ? (
                <p className="text-sm text-slate-500">Chưa có giáo án nào được lưu.</p>
              ) : (
                <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                  {lessonPlans.map((lp) => (
                    <div
                      key={lp.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPlanTitle(lp.title);
                            setPlanSubject(lp.subject);
                            setPlanGrade(lp.grade);
                            setPlanObjectives(lp.objectives);
                            setPlanMaterials(lp.materials);
                            setPlanActivities(lp.activities);
                            onNotify(`Đã nạp giáo án "${lp.title}".`);
                          }}
                          className="text-left font-semibold text-sm text-slate-900 dark:text-white hover:text-indigo-600"
                        >
                          {lp.title}
                        </button>
                        <button
                          type="button"
                          aria-label={`Xóa ${lp.title}`}
                          onClick={() => void onDeleteLessonPlan(lp.id)}
                          className="text-slate-400 hover:text-rose-600 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {lp.subject} · Lớp {lp.grade} · {lp.updatedAtLabel}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </aside>
          </div>
        )}

        {activeTab === 'shuffle' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Nhân bản câu hỏi tương tự bằng Gemini AI
                  </h3>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="col-span-2">
                    <span className="block text-xs font-semibold mb-1">Chủ đề / Gợi ý</span>
                    <input
                      type="text"
                      value={cloneTopicHint}
                      onChange={(e) => setCloneTopicHint(e.target.value)}
                      placeholder="Ví dụ: Vòng lặp Python"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                  </label>
                  <label>
                    <span className="block text-xs font-semibold mb-1">Số câu</span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={cloneCount}
                      onChange={(e) =>
                        setCloneCount(Math.min(10, Math.max(1, Number(e.target.value) || 3)))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  disabled={aiCloneLoading}
                  onClick={() => void handleCloneQuestionsAI()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {aiCloneLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>{aiCloneLoading ? 'Đang sinh câu hỏi...' : 'Sinh câu hỏi tương tự'}</span>
                </button>
                {aiCloneError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{aiCloneError}</p>
                )}
              </div>

              <form onSubmit={handleAddQuestion} className="space-y-3">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Thêm câu hỏi thủ công vào ngân hàng
                </h3>
                <textarea
                  rows={3}
                  value={newPrompt}
                  onChange={(e) => setNewPrompt(e.target.value)}
                  placeholder="Nội dung câu hỏi..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  {(['A', 'B', 'C', 'D'] as const).map((label, idx) => (
                    <input
                      key={label}
                      type="text"
                      value={newOpts[idx]}
                      onChange={(e) => {
                        const next: [string, string, string, string] = [...newOpts] as [
                          string,
                          string,
                          string,
                          string,
                        ];
                        next[idx] = e.target.value;
                        setNewOpts(next);
                      }}
                      placeholder={`Đáp án ${label}`}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-xs font-semibold">
                    Đáp án đúng:
                    <select
                      value={newCorrectIdx}
                      onChange={(e) => setNewCorrectIdx(Number(e.target.value))}
                      className="ml-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-sm"
                    >
                      <option value={0}>A</option>
                      <option value={1}>B</option>
                      <option value={2}>C</option>
                      <option value={3}>D</option>
                    </select>
                  </label>
                  <label className="text-xs font-semibold">
                    Mức độ:
                    <select
                      value={newLevel}
                      onChange={(e) => setNewLevel(e.target.value as BloomLevel)}
                      className="ml-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-sm"
                    >
                      <option value="nhan_biet">Nhận biết</option>
                      <option value="thong_hieu">Thông hiểu</option>
                      <option value="van_dung">Vận dụng</option>
                      <option value="van_dung_cao">Vận dụng cao</option>
                    </select>
                  </label>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-indigo-600 text-white text-xs font-semibold"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Thêm câu</span>
                  </button>
                </div>
              </form>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Shuffle className="w-4 h-4 text-indigo-600" />
                  <label className="text-xs font-semibold">
                    Số mã đề:
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={variantCount}
                      onChange={(e) =>
                        setVariantCount(Math.min(8, Math.max(1, Number(e.target.value) || 3)))
                      }
                      className="ml-2 w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-sm tabular-nums"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={handleExportVariantWord}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  <Download className="w-4 h-4" />
                  <span>Xuất Word mã đề</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {variants.map((v, idx) => (
                  <button
                    key={v.code}
                    type="button"
                    onClick={() => setActiveVariantIdx(idx)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      idx === activeVariantIdx
                        ? 'bg-indigo-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Mã đề {v.code}
                  </button>
                ))}
              </div>

              {activeVariant && (
                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                  {activeVariant.questions.map((q) => (
                    <div
                      key={q.id}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-sm"
                    >
                      <p className="font-semibold text-slate-900 dark:text-white">
                        Câu {q.orderNumber}: {q.prompt}
                      </p>
                      <div className="grid sm:grid-cols-2 gap-1.5 mt-2 text-xs text-slate-600 dark:text-slate-300">
                        {q.options.map((opt, idx) => (
                          <span key={idx}>
                            {['A', 'B', 'C', 'D'][idx]}. {opt}
                          </span>
                        ))}
                      </div>
                      <p className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        Đáp án: {q.correctLetter}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'matrix' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Soạn đề chuẩn Công văn 7991/BGDĐT-GDTrH
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tổng: {cvSummary.counts.totalQuestions} câu · {formatFixedSafe(cvSummary.totalPoints, 2)}/10 điểm
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCvConfig(ensureSafeCVConfig(createDefaultCV7991Config(true)));
                    setCvExamPackage(null);
                    setAiExamError(null);
                    onNotify('Đã đặt lại khung ma trận mặc định.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Đặt lại khung</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCV7991Word}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Xuất Word (.doc)</span>
                </button>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label>
                <span className="block text-xs font-semibold mb-1">Tên trường (tiêu đề Word)</span>
                <input
                  type="text"
                  value={safeCvConfig.schoolName}
                  onChange={(e) => setCvConfig((p) => ({ ...p, schoolName: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </label>
              <label>
                <span className="block text-xs font-semibold mb-1">Tổ chuyên môn</span>
                <input
                  type="text"
                  value={safeCvConfig.departmentName}
                  onChange={(e) => setCvConfig((p) => ({ ...p, departmentName: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </label>
              <label>
                <span className="block text-xs font-semibold mb-1">Năm học</span>
                <input
                  type="text"
                  value={safeCvConfig.schoolYear}
                  onChange={(e) => setCvConfig((p) => ({ ...p, schoolYear: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </label>
              <label>
                <span className="block text-xs font-semibold mb-1">Mã đề</span>
                <input
                  type="text"
                  value={safeCvConfig.examCode}
                  onChange={(e) => setCvConfig((p) => ({ ...p, examCode: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </label>
              <label>
                <span className="block text-xs font-semibold mb-1">Môn học</span>
                <input
                  type="text"
                  value={safeCvConfig.subject}
                  onChange={(e) => setCvConfig((p) => ({ ...p, subject: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </label>
              <label>
                <span className="block text-xs font-semibold mb-1">Khối lớp</span>
                <select
                  value={safeCvConfig.grade}
                  onChange={(e) => setCvConfig((p) => ({ ...p, grade: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  {[6, 7, 8, 9, 10, 11, 12].map((g) => (
                    <option key={g} value={g}>
                      Lớp {g}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="block text-xs font-semibold mb-1">Tên kỳ kiểm tra</span>
                <input
                  type="text"
                  value={safeCvConfig.examTitle}
                  onChange={(e) => setCvConfig((p) => ({ ...p, examTitle: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </label>
              <label>
                <span className="block text-xs font-semibold mb-1">Thời lượng (phút)</span>
                <input
                  type="number"
                  min={15}
                  max={180}
                  value={safeCvConfig.durationMinutes}
                  onChange={(e) =>
                    setCvConfig((p) => ({
                      ...p,
                      durationMinutes: Math.max(15, Number(e.target.value) || 45),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
                />
              </label>
            </div>

            <CV7991LayoutAndScoringPanel
              config={safeCvConfig}
              summary={cvSummary as never}
              onChangeConfig={(patch) => setCvConfig((prev) => ensureSafeCVConfig({ ...prev, ...patch }))}
              onNormalizeTfRubric={() =>
                setCvConfig((prev) => ({
                  ...prev,
                  tfScoringMode: normalizeTfRubric(prev.tfScoringMode),
                }))
              }
            />

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                <label className="flex-1 min-w-[240px]">
                  <span className="block text-xs font-semibold mb-1">
                    Phạm vi kiến thức (tên chương / bài tóm tắt)
                  </span>
                  <input
                    type="text"
                    value={cvScopeInput}
                    onChange={(e) => setCvScopeInput(e.target.value)}
                    placeholder="Ví dụ: Chủ đề 5 Tin học 10, Bài 16 - Bài 19"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </label>

                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-dashed border-indigo-400 text-indigo-700 dark:text-indigo-300 text-sm font-semibold cursor-pointer hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30">
                  {cvFileLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>Tải tệp (.pdf, .docx, .txt, ảnh)</span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.doc,.txt,.md,.csv,.json,image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadReferenceFile(e.target.files?.[0]);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>

                <button
                  type="button"
                  disabled={aiMatrixLoading}
                  onClick={() => void handleAllocateMatrixAI()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {aiMatrixLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>
                    {aiMatrixLoading ? 'Đang phân bổ...' : 'Phân bổ ma trận 7991 bằng AI'}
                  </span>
                </button>
              </div>

              {(cvExtractedFileName || cvReferenceFile) && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200">
                  <span className="flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    Bám sát tuyệt đối tài liệu:
                    <strong>{cvExtractedFileName || cvReferenceFile?.name}</strong>
                    {cvReferenceFile?.sizeLabel ? ` (${cvReferenceFile.sizeLabel})` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={handleClearReferenceFile}
                    className="inline-flex items-center gap-1 font-semibold hover:underline"
                  >
                    <X className="w-3.5 h-3.5" />
                    Xóa tài liệu
                  </button>
                </div>
              )}

              <label className="block">
                <span className="block text-xs font-semibold mb-1">
                  Nội dung giới hạn kiến thức / tài liệu ôn tập (dán trực tiếp hoặc xem nội dung trích xuất từ tệp)
                </span>
                <textarea
                  rows={5}
                  value={cvReferenceText}
                  onChange={(e) => setCvReferenceText(e.target.value)}
                  placeholder="Dán nội dung tài liệu ôn tập hoặc chọn tệp .docx / .txt để tự trích xuất..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </label>

              {aiExamError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{aiExamError}</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowOutcomesEditor((v) => !v)}
                  className="text-xs font-semibold text-indigo-700 dark:text-indigo-400 hover:underline"
                >
                  {showOutcomesEditor ? 'Ẩn yêu cầu cần đạt' : 'Chỉnh sửa yêu cầu cần đạt'}
                </button>
                <button
                  type="button"
                  onClick={handleAddTopicRow}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm chủ đề</span>
                </button>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                      <th className="p-2 text-left border-b border-slate-200 dark:border-slate-700">
                        Chủ đề / Bài
                      </th>
                      <th className="p-2 border-b border-slate-200 dark:border-slate-700">MC (B/H/VD)</th>
                      <th className="p-2 border-b border-slate-200 dark:border-slate-700">TF (B/H/VD)</th>
                      <th className="p-2 border-b border-slate-200 dark:border-slate-700">SA (B/H/VD)</th>
                      <th className="p-2 border-b border-slate-200 dark:border-slate-700">TL (B/H/VD)</th>
                      <th className="p-2 border-b border-slate-200 dark:border-slate-700">Xóa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {safeCvConfig.topics.map((row, idx) => (
                      <tr key={row.id} className="border-b border-slate-100 dark:border-slate-800">
                        <td className="p-2 space-y-1">
                          <input
                            type="text"
                            value={row.topic}
                            onChange={(e) => updateTopicRow(idx, { topic: e.target.value })}
                            className="w-full rounded border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1"
                          />
                          {showOutcomesEditor && (
                            <textarea
                              rows={2}
                              value={row.outcomesBiet}
                              onChange={(e) => updateTopicRow(idx, { outcomesBiet: e.target.value })}
                              className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1"
                            />
                          )}
                        </td>
                        <td className="p-2">
                          <div className="flex gap-1 justify-center">
                            {(['mcBiet', 'mcHieu', 'mcVd'] as const).map((k) => (
                              <input
                                key={k}
                                type="number"
                                min={0}
                                value={row[k]}
                                onChange={(e) =>
                                  updateTopicRow(idx, { [k]: Math.max(0, Number(e.target.value) || 0) })
                                }
                                className="w-11 rounded border border-slate-300 dark:border-slate-700 bg-transparent px-1 py-0.5 text-center tabular-nums"
                              />
                            ))}
                          </div>
                        </td>
                        <td className="p-2">
                          <div className="flex gap-1 justify-center">
                            {(['tfBiet', 'tfHieu', 'tfVd'] as const).map((k) => (
                              <input
                                key={k}
                                type="number"
                                min={0}
                                value={row[k]}
                                onChange={(e) =>
                                  updateTopicRow(idx, { [k]: Math.max(0, Number(e.target.value) || 0) })
                                }
                                className="w-11 rounded border border-slate-300 dark:border-slate-700 bg-transparent px-1 py-0.5 text-center tabular-nums"
                              />
                            ))}
                          </div>
                        </td>
                        <td className="p-2">
                          <div className="flex gap-1 justify-center">
                            {(['saBiet', 'saHieu', 'saVd'] as const).map((k) => (
                              <input
                                key={k}
                                type="number"
                                min={0}
                                value={row[k]}
                                onChange={(e) =>
                                  updateTopicRow(idx, { [k]: Math.max(0, Number(e.target.value) || 0) })
                                }
                                className="w-11 rounded border border-slate-300 dark:border-slate-700 bg-transparent px-1 py-0.5 text-center tabular-nums"
                              />
                            ))}
                          </div>
                        </td>
                        <td className="p-2">
                          <div className="flex gap-1 justify-center">
                            {(['essayBiet', 'essayHieu', 'essayVd'] as const).map((k) => (
                              <input
                                key={k}
                                type="number"
                                min={0}
                                value={row[k]}
                                onChange={(e) =>
                                  updateTopicRow(idx, { [k]: Math.max(0, Number(e.target.value) || 0) })
                                }
                                className="w-11 rounded border border-slate-300 dark:border-slate-700 bg-transparent px-1 py-0.5 text-center tabular-nums"
                              />
                            ))}
                          </div>
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveTopicRow(idx)}
                            className="text-slate-400 hover:text-rose-600 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={aiExamLoading}
                onClick={() => void handleGenerateExam7991AI()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-sm font-semibold"
              >
                {aiExamLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  {aiExamLoading ? 'Đang sinh bộ đề...' : 'Sinh Đặc tả · Đề · Đáp án bằng AI'}
                </span>
              </button>

              {cvExamPackage && cvExamPackage.multipleChoice.length > 0 && (
                <button
                  type="button"
                  disabled={pushingBank}
                  onClick={() => void handlePushMcToBank()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-indigo-300 text-indigo-700 dark:text-indigo-300 text-sm font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {pushingBank ? 'Đang nạp...' : 'Nạp câu trắc nghiệm sang Trộn mã đề'}
                  </span>
                </button>
              )}
            </div>

            {cvExamPackage && (
              <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['matrix', 'Ma trận'],
                      ['spec', 'Bản đặc tả'],
                      ['exam', 'Đề kiểm tra'],
                      ['key', 'Đáp án & Hướng dẫn'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCvPreviewTab(id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        cvPreviewTab === id
                          ? 'bg-indigo-700 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm space-y-3 max-h-[560px] overflow-y-auto">
                  {cvPreviewTab === 'matrix' && (
                    <pre className="text-xs whitespace-pre-wrap">{JSON.stringify(cvSummary, null, 2)}</pre>
                  )}
                  {cvPreviewTab === 'spec' && (
                    <pre className="text-xs whitespace-pre-wrap">
                      {JSON.stringify(cvExamPackage.specifications, null, 2)}
                    </pre>
                  )}
                  {cvPreviewTab === 'exam' && (
                    <div className="space-y-4">
                      {cvExamPackage.multipleChoice.map((q, i) => (
                        <div key={`mc-${i}`}>
                          <p className="font-semibold">
                            Câu {i + 1} ({q.level}): {q.prompt}
                          </p>
                          <ul className="list-disc pl-5 text-xs mt-1">
                            {q.options.map((o, idx) => (
                              <li key={idx}>
                                {['A', 'B', 'C', 'D'][idx]}. {o}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                      {cvExamPackage.essay.map((q, i) => (
                        <div key={`es-${i}`}>
                          <p className="font-semibold">
                            Tự luận {i + 1} ({q.level}): {q.prompt}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                  {cvPreviewTab === 'key' && (
                    <pre className="text-xs whitespace-pre-wrap">
                      {JSON.stringify(
                        {
                          multipleChoice: cvExamPackage.multipleChoice.map((q, i) => ({
                            cau: i + 1,
                            dapAn: ['A', 'B', 'C', 'D'][q.correctIndex] ?? 'A',
                            goiY: q.explanation,
                          })),
                          essay: cvExamPackage.essay,
                        },
                        null,
                        2
                      )}
                    </pre>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'resources' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {['Tất cả', ...Array.from(new Set(OPEN_RESOURCES.map((r) => r.subject)))].map(
                  (subj) => (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => setResourceFilter(subj)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        resourceFilter === subj
                          ? 'bg-indigo-700 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {subj}
                    </button>
                  )
                )}
              </div>
              <div className="space-y-2">
                {filteredResources.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => setPreviewResource(res)}
                    className={`w-full text-left p-3 rounded-xl border ${
                      previewResource?.id === res.id
                        ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <p className="font-semibold text-sm flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>{res.title}</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {res.subject} · Lớp {res.grade}
                    </p>
                  </button>
                ))}
              </div>
            </div>
            <div className="lg:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
              {previewResource && (
                <div className="space-y-2">
                  <h3 className="font-display text-base font-bold">{previewResource.title}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">
                    {previewResource.summary}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'cloud' && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Cloud className="w-5 h-5 text-indigo-600" />
              <div>
                <h3 className="font-display text-base font-bold">
                  Đồng bộ đám mây · {profile?.displayName || 'Giáo viên'}
                </h3>
                <p className="text-xs text-slate-500">
                  {isDemoMode
                    ? 'Đang ở chế độ xem thử cục bộ.'
                    : `Đã lưu ${lessonPlans.length} giáo án và ${examItems.length} câu hỏi ngân hàng.`}
                </p>
              </div>
            </div>
            {isDemoMode && (
              <button
                type="button"
                onClick={onRequestGoogleSignIn}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-700 text-white text-sm font-semibold"
              >
                <FileText className="w-4 h-4" />
                <span>Đăng nhập Google để đồng bộ</span>
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}