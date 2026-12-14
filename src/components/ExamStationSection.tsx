import { useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, Clock, FileText, Upload } from 'lucide-react';
import { QUIZ_PACKS, SAMPLE_PDF_WORKSHEET } from '../data/curriculumData';
import type { ExamAttemptRecord } from '../firebase';
import { gradeQuiz, type GradeResult } from '../utils/examTools';

type ExamTab = 'online' | 'pdf' | 'progress' | 'grading';

interface ExamStationSectionProps {
  attempts: ExamAttemptRecord[];
  onRecordAttempt: (attempt: Omit<ExamAttemptRecord, 'id' | 'ownerId' | 'createdAtLabel'>) => void;
  onNotify: (msg: string) => void;
}

export function ExamStationSection({
  attempts,
  onRecordAttempt,
  onNotify,
}: ExamStationSectionProps) {
  const [activeTab, setActiveTab] = useState<ExamTab>('online');

  // Online Quiz state
  const [selectedPackId, setSelectedPackId] = useState(QUIZ_PACKS[0].id);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<GradeResult | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(QUIZ_PACKS[0].durationMinutes * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  // PDF Worksheet state
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfAnswers, setPdfAnswers] = useState<Record<number, number>>({});
  const [pdfGraded, setPdfGraded] = useState<{ score: number; total: number } | null>(null);

  // Quick Batch Grading state
  const [keyInput, setKeyInput] = useState('B, B, B, A');
  const [studentInput, setStudentInput] = useState('B, A, B, A');
  const [batchResult, setBatchResult] = useState<{
    correct: number;
    total: number;
    score10: number;
    details: { num: number; expected: string; got: string; ok: boolean }[];
  } | null>(null);

  const currentPack = QUIZ_PACKS.find((q) => q.id === selectedPackId) ?? QUIZ_PACKS[0];

  useEffect(() => {
    if (!timerRunning || quizResult) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, quizResult]);

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  const handleSelectPack = (id: string) => {
    const pack = QUIZ_PACKS.find((p) => p.id === id) ?? QUIZ_PACKS[0];
    setSelectedPackId(id);
    setAnswers({});
    setQuizResult(null);
    setSecondsLeft(pack.durationMinutes * 60);
    setTimerRunning(false);
  };

  const handleSubmitQuiz = () => {
    const result = gradeQuiz(currentPack.questions, answers);
    setQuizResult(result);
    setTimerRunning(false);
    const spent = Math.max(1, currentPack.durationMinutes * 60 - secondsLeft);
    onRecordAttempt({
      quizId: currentPack.id,
      quizTitle: currentPack.title,
      subject: currentPack.subject,
      grade: currentPack.grade,
      score: result.score,
      total: result.total,
      durationSeconds: spent,
    });
    onNotify(`Hoàn thành bài thi: ${result.score}/${result.total} câu đúng (${result.percentage}%).`);
  };

  const handleGradePdf = () => {
    let score = 0;
    for (const item of SAMPLE_PDF_WORKSHEET.items) {
      if (pdfAnswers[item.number] === item.correctIndex) score++;
    }
    const total = SAMPLE_PDF_WORKSHEET.items.length;
    setPdfGraded({ score, total });
    onRecordAttempt({
      quizId: SAMPLE_PDF_WORKSHEET.id,
      quizTitle: SAMPLE_PDF_WORKSHEET.title,
      subject: SAMPLE_PDF_WORKSHEET.subject,
      grade: SAMPLE_PDF_WORKSHEET.grade,
      score,
      total,
      durationSeconds: 120,
    });
    onNotify(`Đã chấm phiếu bài tập: ${score}/${total} điểm.`);
  };

  const handleBatchGrade = () => {
    const parseTokens = (s: string) =>
      s
        .toUpperCase()
        .split(/[\s,;]+/)
        .map((t) => t.trim())
        .filter(Boolean);
    const expected = parseTokens(keyInput);
    const got = parseTokens(studentInput);
    if (expected.length === 0) {
      onNotify('Vui lòng nhập chuỗi đáp án chuẩn.');
      return;
    }
    let correct = 0;
    const details = expected.map((exp, idx) => {
      const g = got[idx] || '—';
      const ok = g === exp;
      if (ok) correct++;
      return { num: idx + 1, expected: exp, got: g, ok };
    });
    const score10 = Math.round((correct / expected.length) * 100) / 10;
    setBatchResult({ correct, total: expected.length, score10, details });
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const avgPct =
    attempts.length > 0
      ? Math.round(
          attempts.reduce((sum, a) => sum + (a.total > 0 ? (a.score / a.total) * 100 : 0), 0) /
            attempts.length
        )
      : 0;

  return (
    <section id="exam" className="py-10 border-t border-slate-200 dark:border-slate-800">
      <div className="mb-6">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Đánh giá năng lực & Theo dõi tiến độ
        </p>
        <h2 className="mt-1 font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
          Trạm khảo thí
        </h2>
        <p className="mt-2 text-sm md:text-base text-slate-600 dark:text-slate-300">
          Luyện đề tính giờ có giải thích chi tiết, làm bài song song trên phiếu PDF và xem thống kê điểm mạnh, điểm cần ôn tập.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Chức năng Trạm khảo thí"
        className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-4"
      >
        {[
          { id: 'online' as ExamTab, label: 'Ôn luyện trực tuyến' },
          { id: 'pdf' as ExamTab, label: 'Làm bài trên PDF' },
          { id: 'progress' as ExamTab, label: 'Tiến trình học tập' },
          { id: 'grading' as ExamTab, label: 'Giao bài, chấm điểm' },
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
                  ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 md:p-6">
        {activeTab === 'online' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor="quiz-pack-select" className="text-sm font-semibold">
                  Chọn bộ đề:
                </label>
                <select
                  id="quiz-pack-select"
                  value={selectedPackId}
                  onChange={(e) => handleSelectPack(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  {QUIZ_PACKS.map((pack) => (
                    <option key={pack.id} value={pack.id}>
                      Lớp {pack.grade} · {pack.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                  <Clock className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                  <span>{formatTimer(secondsLeft)}</span>
                </span>
                {!timerRunning && !quizResult && (
                  <button
                    type="button"
                    onClick={() => setTimerRunning(true)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Bắt đầu tính giờ
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-6">
              {currentPack.questions.map((q, qIdx) => {
                const picked = answers[q.id];
                const isCorrect = quizResult ? quizResult.correctMap[q.id] : undefined;
                return (
                  <div
                    key={q.id}
                    className="pb-5 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0"
                  >
                    <p className="font-semibold text-slate-900 dark:text-white">
                      <span className="font-mono tabular-nums mr-2 text-slate-500 dark:text-slate-400">
                        Câu {qIdx + 1}.
                      </span>
                      {q.prompt}
                    </p>
                    <div className="mt-3 grid sm:grid-cols-2 gap-2.5">
                      {q.options.map((opt, optIdx) => {
                        const letter = ['A', 'B', 'C', 'D'][optIdx];
                        const isSelected = picked === optIdx;
                        let styleClass =
                          'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800';
                        if (quizResult) {
                          if (optIdx === q.correctIndex) {
                            styleClass =
                              'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200';
                          } else if (isSelected && optIdx !== q.correctIndex) {
                            styleClass =
                              'border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200';
                          }
                        } else if (isSelected) {
                          styleClass =
                            'border-sky-600 bg-sky-50 dark:bg-sky-950/30 text-sky-900 dark:text-sky-100';
                        }

                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={!!quizResult}
                            onClick={() => {
                              if (!timerRunning) setTimerRunning(true);
                              setAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                            }}
                            className={`text-left px-4 py-3 rounded-xl border text-sm transition-colors min-h-[44px] ${styleClass}`}
                          >
                            <span className="font-mono font-semibold mr-2">{letter}. </span>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                    {quizResult && (
                      <p
                        className={`mt-2.5 text-xs ${
                          isCorrect
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {isCorrect ? 'Chính xác' : 'Cần xem lại'} · {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              {quizResult ? (
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  <p className="text-sm font-semibold tabular-nums">
                    Kết quả: {quizResult.score}/{quizResult.total} câu đúng ({quizResult.percentage}%)
                  </p>
                </div>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                  Đã chọn {Object.keys(answers).length}/{currentPack.questions.length} câu
                </p>
              )}

              <div className="flex items-center gap-2">
                {quizResult ? (
                  <button
                    type="button"
                    onClick={() => handleSelectPack(selectedPackId)}
                    className="px-5 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90"
                  >
                    Làm lại đề này
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmitQuiz}
                    className="px-5 py-2.5 rounded-lg bg-[#c93d20] hover:bg-[#b2341a] text-white text-sm font-semibold transition-colors"
                  >
                    Nộp bài & Chấm điểm
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'pdf' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-display text-xl font-bold">Làm bài song song trên PDF</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Xem đề mẫu hoặc tải file PDF của bạn ở khung trái · Tô đáp án ở khung phải
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                <Upload className="w-4 h-4" />
                <span>Mở file PDF từ máy</span>
                <input
                  type="file"
                  accept="application/pdf"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
                    setPdfUrl(URL.createObjectURL(file));
                    onNotify(`Đã mở tài liệu: ${file.name}`);
                  }}
                />
              </label>
            </div>

            <div className="grid lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-950">
                {pdfUrl ? (
                  <iframe
                    src={pdfUrl}
                    title="Tài liệu đề PDF"
                    className="w-full h-96"
                  />
                ) : (
                  <div className="p-5 space-y-4 h-96 overflow-auto">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-3">
                      <FileText className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                      <span>{SAMPLE_PDF_WORKSHEET.title}</span>
                    </div>
                    {SAMPLE_PDF_WORKSHEET.items.map((item) => (
                      <div key={item.number} className="text-sm space-y-1.5">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          Câu {item.number}. {item.question}
                        </p>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-slate-600 dark:text-slate-300">
                          {item.choices.map((c, idx) => (
                            <span key={c}>
                              {['A', 'B', 'C', 'D'][idx]}. {c}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between space-y-4">
                <div>
                  <h4 className="font-display text-base font-bold mb-3">Phiếu tô đáp án</h4>
                  <div className="space-y-3">
                    {SAMPLE_PDF_WORKSHEET.items.map((item) => (
                      <div
                        key={item.number}
                        className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800"
                      >
                        <span className="font-mono text-sm font-semibold tabular-nums">
                          Câu {item.number}
                        </span>
                        <div className="flex gap-2">
                          {['A', 'B', 'C', 'D'].map((letter, idx) => {
                            const selected = pdfAnswers[item.number] === idx;
                            return (
                              <button
                                key={letter}
                                type="button"
                                aria-label={`Câu ${item.number} đáp án ${letter}`}
                                onClick={() => {
                                  setPdfGraded(null);
                                  setPdfAnswers((prev) => ({ ...prev, [item.number]: idx }));
                                }}
                                className={`w-10 h-10 rounded-lg font-mono text-sm font-semibold border transition-colors ${
                                  selected
                                    ? 'bg-sky-700 text-white border-sky-700'
                                    : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                {letter}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  {pdfGraded && (
                    <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      Kết quả phiếu bài: {pdfGraded.score}/{pdfGraded.total} câu đúng
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleGradePdf}
                    className="w-full py-2.5 rounded-lg bg-[#0b7a6c] hover:bg-[#096458] text-white text-sm font-semibold transition-colors"
                  >
                    Chấm điểm phiếu bài
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'progress' && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <p className="text-xs text-slate-500 dark:text-slate-400">Số bài đã hoàn thành</p>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums">
                  {attempts.length}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <p className="text-xs text-slate-500 dark:text-slate-400">Tỉ lệ chính xác trung bình</p>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums">{avgPct}%</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <p className="text-xs text-slate-500 dark:text-slate-400">Nhận xét nhanh</p>
                <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {attempts.length === 0
                    ? 'Hãy làm bài đầu tiên'
                    : avgPct >= 75
                      ? 'Nắm chắc kiến thức nền tảng'
                      : 'Nên ôn thêm phần giải thích'}
                </p>
              </div>
            </div>

            <div>
              <h3 className="inline-flex items-center gap-2 font-display text-lg font-bold mb-3">
                <BarChart3 className="w-5 h-5 text-sky-700 dark:text-sky-400" />
                <span>Lịch sử kết quả</span>
              </h3>
              {attempts.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Chưa có dữ liệu luyện tập. Hãy chuyển sang tab Ôn luyện trực tuyến để làm thử một đề.
                </p>
              ) : (
                <div className="overflow-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="px-4 py-2.5">Bài kiểm tra</th>
                        <th className="px-4 py-2.5">Môn · Lớp</th>
                        <th className="px-4 py-2.5">Điểm</th>
                        <th className="px-4 py-2.5">Thời gian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 tabular-nums">
                      {attempts.map((a) => (
                        <tr key={a.id}>
                          <td className="px-4 py-2.5 font-medium">{a.quizTitle}</td>
                          <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                            {a.subject} · Lớp {a.grade}
                          </td>
                          <td className="px-4 py-2.5 font-mono font-semibold text-teal-700 dark:text-teal-400">
                            {a.score}/{a.total}
                          </td>
                          <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                            {a.createdAtLabel}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'grading' && (
          <div className="space-y-5">
            <div>
              <h3 className="font-display text-xl font-bold">Chấm nhanh trắc nghiệm theo chuỗi đáp án</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Nhập đáp án chuẩn và bài làm của học sinh (cách nhau bằng dấu phẩy hoặc khoảng trắng) để chấm thang điểm 10.
              </p>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <label className="block">
                <span className="block text-sm font-semibold mb-1.5">Đáp án chuẩn</span>
                <input
                  type="text"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono text-sm"
                />
              </label>
              <label className="block">
                <span className="block text-sm font-semibold mb-1.5">Bài làm học sinh</span>
                <input
                  type="text"
                  value={studentInput}
                  onChange={(e) => setStudentInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono text-sm"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={handleBatchGrade}
              className="px-5 py-2.5 rounded-lg bg-[#c93d20] hover:bg-[#b2341a] text-white text-sm font-semibold transition-colors"
            >
              Chấm điểm ngay
            </button>

            {batchResult && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <p className="text-base font-bold tabular-nums">
                  Điểm số: {batchResult.score10}/10 · Đúng {batchResult.correct}/{batchResult.total} câu
                </p>
                <div className="flex flex-wrap gap-2">
                  {batchResult.details.map((d) => (
                    <div
                      key={d.num}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono border tabular-nums ${
                        d.ok
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      #{d.num}: {d.got} ({d.ok ? 'Đúng' : `Đáp án ${d.expected}`})
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
