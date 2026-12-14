import { RotateCcw } from 'lucide-react';
import {
  applyLayoutPreset,
  DEFAULT_TF_RUBRIC_4,
  detectLayoutPreset,
  getEffectivePointsPerTf,
  normalizeTfRubric,
  syncPartLevelCountToTopics,
  type CV7991HeaderStyle,
  type CV7991LayoutPreset,
  type CV7991MatrixConfig,
  type CV7991MatrixSummary,
  type CV7991OptionLayout,
} from '../utils/cv7991';

interface CV7991LayoutAndScoringPanelProps {
  config: CV7991MatrixConfig;
  summary: CV7991MatrixSummary;
  onChange: (updater: (prev: CV7991MatrixConfig) => CV7991MatrixConfig) => void;
}

const fmtPt = (n: number): string => {
  const rounded = Math.round(n * 100) / 100;
  return rounded.toString().replace('.', ',');
};

export function CV7991LayoutAndScoringPanel({
  config,
  summary,
  onChange,
}: CV7991LayoutAndScoringPanelProps) {
  const enableMc = config.enableMc !== false;
  const enableTf = config.enableTf !== false;
  const enableSa = Boolean(config.useShortAnswer);
  const enableEssay = config.enableEssay !== false;

  const activeLayoutPreset = config.layoutPreset ?? detectLayoutPreset(config);
  const optionLayout = config.optionLayout ?? 'vertical';
  const headerStyle = config.headerStyle ?? 'standard_2col';

  const tfStmtCount = Math.min(8, Math.max(1, Math.round(config.tfStatementsPerQuestion ?? 4)));
  const tfRubric = normalizeTfRubric(tfStmtCount, config.tfScoringRubric);
  const effectiveTfPts = getEffectivePointsPerTf(config);

  const romanNumerals = ['I', 'II', 'III', 'IV'] as const;
  const partRoman: Record<'mc' | 'tf' | 'sa' | 'essay', string> = {
    mc: '',
    tf: '',
    sa: '',
    essay: '',
  };
  let romanCursor = 0;
  if (enableMc) partRoman.mc = romanNumerals[romanCursor++] || 'I';
  if (enableTf) partRoman.tf = romanNumerals[romanCursor++] || 'II';
  if (enableSa) partRoman.sa = romanNumerals[romanCursor++] || 'III';
  if (enableEssay) partRoman.essay = romanNumerals[romanCursor++] || 'IV';

  const partRows: {
    format: 'mc' | 'tf' | 'sa' | 'essay';
    enabled: boolean;
    label: string;
    shortLabel: string;
    biet: number;
    hieu: number;
    vd: number;
    pointsPerQuestion: number;
    totalQuestions: number;
    totalPoints: number;
  }[] = [
    {
      format: 'mc',
      enabled: enableMc,
      label: `${partRoman.mc ? `Phần ${partRoman.mc}. ` : ''}Trắc nghiệm nhiều lựa chọn`,
      shortLabel: 'Nhiều lựa chọn',
      biet: summary.counts.mcBiet,
      hieu: summary.counts.mcHieu,
      vd: summary.counts.mcVd,
      pointsPerQuestion: config.pointsPerMc,
      totalQuestions: summary.counts.mcBiet + summary.counts.mcHieu + summary.counts.mcVd,
      totalPoints: summary.pointsByFormat.mc,
    },
    {
      format: 'tf',
      enabled: enableTf,
      label: `${partRoman.tf ? `Phần ${partRoman.tf}. ` : ''}Trắc nghiệm Đúng – Sai (${tfStmtCount} ý/câu)`,
      shortLabel: 'Đúng – Sai',
      biet: summary.counts.tfBiet,
      hieu: summary.counts.tfHieu,
      vd: summary.counts.tfVd,
      pointsPerQuestion: effectiveTfPts,
      totalQuestions: summary.counts.tfBiet + summary.counts.tfHieu + summary.counts.tfVd,
      totalPoints: summary.pointsByFormat.tf,
    },
    {
      format: 'sa',
      enabled: enableSa,
      label: `${partRoman.sa ? `Phần ${partRoman.sa}. ` : ''}Trắc nghiệm trả lời ngắn`,
      shortLabel: 'Trả lời ngắn',
      biet: summary.counts.saBiet,
      hieu: summary.counts.saHieu,
      vd: summary.counts.saVd,
      pointsPerQuestion: config.pointsPerSa,
      totalQuestions: summary.counts.saBiet + summary.counts.saHieu + summary.counts.saVd,
      totalPoints: summary.pointsByFormat.sa,
    },
    {
      format: 'essay',
      enabled: enableEssay,
      label: `${partRoman.essay ? `Phần ${partRoman.essay}. ` : ''}Tự luận`,
      shortLabel: 'Tự luận',
      biet: summary.counts.essayBiet,
      hieu: summary.counts.essayHieu,
      vd: summary.counts.essayVd,
      pointsPerQuestion: config.pointsPerEssay,
      totalQuestions:
        summary.counts.essayBiet + summary.counts.essayHieu + summary.counts.essayVd,
      totalPoints: summary.pointsByFormat.essay,
    },
  ];

  const handleTogglePart = (format: 'mc' | 'tf' | 'sa' | 'essay', checked: boolean) => {
    onChange((prev) => {
      const next: CV7991MatrixConfig = {
        ...prev,
        enableMc: format === 'mc' ? checked : prev.enableMc,
        enableTf: format === 'tf' ? checked : prev.enableTf,
        useShortAnswer: format === 'sa' ? checked : prev.useShortAnswer,
        enableEssay: format === 'essay' ? checked : prev.enableEssay,
      };
      return { ...next, layoutPreset: detectLayoutPreset(next) };
    });
  };

  const handleChangePointsPerQuestion = (
    format: 'mc' | 'tf' | 'sa' | 'essay',
    rawValue: number
  ) => {
    const safeVal = Math.max(0, Math.round((Number(rawValue) || 0) * 100) / 100);
    onChange((prev) => {
      if (format === 'mc') return { ...prev, pointsPerMc: safeVal };
      if (format === 'sa') return { ...prev, pointsPerSa: safeVal };
      if (format === 'essay') return { ...prev, pointsPerEssay: safeVal };
      const count = Math.min(8, Math.max(1, Math.round(prev.tfStatementsPerQuestion ?? 4)));
      const nextRubric = normalizeTfRubric(count, prev.tfScoringRubric);
      nextRubric[count - 1] = safeVal;
      return {
        ...prev,
        pointsPerTf: safeVal,
        tfScoringRubric: nextRubric,
      };
    });
  };

  const handleChangeTfStatementCount = (nextCount: number) => {
    const count = Math.min(8, Math.max(1, Math.round(nextCount || 4)));
    onChange((prev) => {
      const nextRubric = normalizeTfRubric(count, prev.tfScoringRubric);
      return {
        ...prev,
        tfStatementsPerQuestion: count,
        tfScoringRubric: nextRubric,
        pointsPerTf: nextRubric[count - 1] ?? prev.pointsPerTf,
      };
    });
  };

  const handleChangeTfTierScore = (tierIdx: number, rawValue: number) => {
    const safeVal = Math.max(0, Math.round((Number(rawValue) || 0) * 100) / 100);
    onChange((prev) => {
      const count = Math.min(8, Math.max(1, Math.round(prev.tfStatementsPerQuestion ?? 4)));
      const nextRubric = normalizeTfRubric(count, prev.tfScoringRubric);
      nextRubric[tierIdx] = safeVal;
      return {
        ...prev,
        tfScoringRubric: nextRubric,
        pointsPerTf: nextRubric[count - 1] ?? prev.pointsPerTf,
      };
    });
  };

  return (
    <div className="space-y-4">
      {/* 1. Exam Layout Selector */}
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Bố cục đề thi & Kiểu dàn trang
          </h4>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Áp dụng trực tiếp cho xem trước và file Word xuất ra
          </span>
        </div>

        <div className="grid sm:grid-cols-12 gap-3">
          <label className="sm:col-span-5">
            <span className="block text-xs font-semibold mb-1">Cơ cấu các phần của đề thi</span>
            <select
              aria-label="Chọn bố cục đề thi"
              value={activeLayoutPreset}
              onChange={(e) =>
                onChange((prev) => applyLayoutPreset(prev, e.target.value as CV7991LayoutPreset))
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm"
            >
              <option value="full_4_parts">
                Đầy đủ 4 phần (NL chọn · Đúng–Sai · Trả lời ngắn · Tự luận)
              </option>
              <option value="three_parts_no_sa">
                3 phần (Nhiều lựa chọn · Đúng–Sai · Tự luận)
              </option>
              <option value="objective_only">
                100% Trắc nghiệm khách quan (Không Tự luận)
              </option>
              <option value="mc_and_essay">
                Truyền thống 2 phần (Nhiều lựa chọn + Tự luận)
              </option>
              <option value="custom">Tùy chỉnh bật/tắt từng phần bên dưới</option>
            </select>
          </label>

          <label className="sm:col-span-4">
            <span className="block text-xs font-semibold mb-1">
              Trình bày đáp án Phần Nhiều lựa chọn
            </span>
            <select
              aria-label="Kiểu trình bày đáp án Phần I"
              value={optionLayout}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  optionLayout: e.target.value as CV7991OptionLayout,
                }))
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm"
            >
              <option value="vertical">Xếp dọc từng dòng (A, B, C, D)</option>
              <option value="two_cols">Chia 2 cột (A–B / C–D) tiết kiệm giấy</option>
              <option value="four_cols">Xếp ngang 4 cột (A · B · C · D)</option>
            </select>
          </label>

          <label className="sm:col-span-3">
            <span className="block text-xs font-semibold mb-1">Kiểu đầu đề trang thi</span>
            <select
              aria-label="Kiểu đầu đề thi"
              value={headerStyle}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  headerStyle: e.target.value as CV7991HeaderStyle,
                }))
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm"
            >
              <option value="standard_2col">2 cột chuẩn Sở / Trường</option>
              <option value="compact_1col">1 cột giữa gọn gàng</option>
            </select>
          </label>
        </div>
      </div>

      {/* 2. Part-by-Part Question Count & Scoring Table */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Bảng cấu hình số lượng câu hỏi, mức độ nhận thức & điểm từng phần
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Chọn số lượng ở từng mức độ (Biết / Hiểu / Vận dụng) và điểm mỗi câu — hệ thống tự động tính tổng câu, tổng điểm từng phần và toàn bài thi.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse tabular-nums">
            <thead className="bg-slate-50/70 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="w-10 px-2.5 py-2 text-center border-r border-slate-200 dark:border-slate-700">
                  Bật
                </th>
                <th className="px-3 py-2 border-r border-slate-200 dark:border-slate-700">
                  Phần thi
                </th>
                <th className="w-20 px-2 py-2 text-center border-r border-slate-200 dark:border-slate-700">
                  Biết
                </th>
                <th className="w-20 px-2 py-2 text-center border-r border-slate-200 dark:border-slate-700">
                  Hiểu
                </th>
                <th className="w-20 px-2 py-2 text-center border-r border-slate-200 dark:border-slate-700">
                  Vận dụng
                </th>
                <th className="w-28 px-2 py-2 text-center border-r border-slate-200 dark:border-slate-700">
                  Điểm / 1 câu
                </th>
                <th className="w-28 px-3 py-2 text-center border-r border-slate-200 dark:border-slate-700">
                  Tổng số câu
                </th>
                <th className="w-28 px-3 py-2 text-right">Tổng điểm phần</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {partRows.map((part) => (
                <tr
                  key={part.format}
                  className={
                    part.enabled
                      ? 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                      : 'bg-slate-100/70 dark:bg-slate-800/40 opacity-60'
                  }
                >
                  <td className="px-2.5 py-2 text-center border-r border-slate-200 dark:border-slate-800">
                    <input
                      type="checkbox"
                      checked={part.enabled}
                      aria-label={`Bật ${part.shortLabel}`}
                      onChange={(e) => handleTogglePart(part.format, e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 accent-indigo-600 cursor-pointer"
                    />
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-800">
                    {part.label}
                    {!part.enabled && (
                      <span className="ml-2 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        (Đã ẩn)
                      </span>
                    )}
                  </td>
                  {(['Biet', 'Hieu', 'Vd'] as const).map((lvl) => {
                    const currentVal =
                      lvl === 'Biet' ? part.biet : lvl === 'Hieu' ? part.hieu : part.vd;
                    const lvlLabel =
                      lvl === 'Biet' ? 'Biết' : lvl === 'Hieu' ? 'Hiểu' : 'Vận dụng';
                    return (
                      <td
                        key={`${part.format}-${lvl}`}
                        className="px-2 py-1.5 text-center border-r border-slate-200 dark:border-slate-800"
                      >
                        <input
                          type="number"
                          min={0}
                          max={60}
                          disabled={!part.enabled}
                          aria-label={`${part.shortLabel} - Số lượng ${lvlLabel}`}
                          value={part.enabled ? currentVal : 0}
                          onChange={(e) => {
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            onChange((prev) => ({
                              ...prev,
                              topics: syncPartLevelCountToTopics(
                                prev.topics,
                                part.format,
                                lvl,
                                val
                              ),
                            }));
                          }}
                          className="w-14 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-center font-mono text-xs disabled:opacity-40"
                        />
                      </td>
                    );
                  })}
                  <td className="px-2 py-1.5 text-center border-r border-slate-200 dark:border-slate-800">
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.05}
                      disabled={!part.enabled}
                      aria-label={`${part.shortLabel} - Điểm mỗi câu`}
                      value={part.enabled ? part.pointsPerQuestion : 0}
                      onChange={(e) =>
                        handleChangePointsPerQuestion(part.format, Number(e.target.value))
                      }
                      className="w-20 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-center font-mono text-xs disabled:opacity-40"
                    />
                  </td>
                  <td className="px-3 py-2 text-center font-semibold border-r border-slate-200 dark:border-slate-800">
                    <span>{part.totalQuestions} câu</span>
                    {part.format === 'tf' && part.enabled && part.totalQuestions > 0 && (
                      <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        ({part.totalQuestions * tfStmtCount} ý)
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-bold text-slate-900 dark:text-white">
                    {fmtPt(part.totalPoints)} đ
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 dark:bg-slate-800/80 border-t-2 border-slate-300 dark:border-slate-700 font-semibold">
              <tr>
                <td colSpan={2} className="px-3 py-2.5 border-r border-slate-200 dark:border-slate-700">
                  Tổng toàn bộ bài thi
                </td>
                <td className="px-2 py-2.5 text-center border-r border-slate-200 dark:border-slate-700">
                  <div>{summary.counts.totalBiet}</div>
                  <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                    {summary.percentByLevel.biet}%
                  </div>
                </td>
                <td className="px-2 py-2.5 text-center border-r border-slate-200 dark:border-slate-700">
                  <div>{summary.counts.totalHieu}</div>
                  <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                    {summary.percentByLevel.hieu}%
                  </div>
                </td>
                <td className="px-2 py-2.5 text-center border-r border-slate-200 dark:border-slate-700">
                  <div>{summary.counts.totalVd}</div>
                  <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                    {summary.percentByLevel.vd}%
                  </div>
                </td>
                <td className="px-2 py-2.5 text-center border-r border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                  Tỉ lệ: {summary.percentByLevel.biet}-{summary.percentByLevel.hieu}-
                  {summary.percentByLevel.vd}
                </td>
                <td
                  data-testid="part-table-total-questions"
                  className="px-3 py-2.5 text-center border-r border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white"
                >
                  {summary.counts.totalQuestions} câu
                </td>
                <td
                  data-testid="part-table-total-points"
                  className={`px-3 py-2.5 text-right font-mono font-bold text-sm ${
                    summary.isTenPoints
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {fmtPt(summary.pointsByFormat.total)} điểm
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 3. True / False Statement Count & Editable Scoring Rubric */}
      {enableTf && (
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Cấu hình Phần Đúng – Sai (Số lượng ý & Bảng điểm theo số ý đúng)
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mặc định chuẩn CV 7991: 4 ý/câu (đúng 1 ý: 0,1đ · 2 ý: 0,25đ · 3 ý: 0,5đ · 4 ý: 1đ). Thầy cô có thể sửa trực tiếp số ý hoặc điểm từng mức.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-2 text-xs font-semibold">
                <span>Số ý / 1 câu:</span>
                <select
                  aria-label="Số ý mỗi câu Đúng – Sai"
                  value={tfStmtCount}
                  onChange={(e) => handleChangeTfStatementCount(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold"
                >
                  {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} ý {n === 4 ? '(Chuẩn CV 7991)' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    tfStatementsPerQuestion: 4,
                    tfScoringRubric: [...DEFAULT_TF_RUBRIC_4],
                    pointsPerTf: 1.0,
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Khôi phục thang điểm mặc định</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900">
            <table className="w-full text-xs text-center border-collapse tabular-nums">
              <thead className="bg-slate-100/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="w-36 px-3 py-2 text-left border-r border-slate-200 dark:border-slate-700">
                    Số ý trả lời đúng
                  </th>
                  {tfRubric.map((_, idx) => (
                    <th
                      key={`tf-hdr-${idx + 1}`}
                      className="px-2 py-2 border-r last:border-r-0 border-slate-200 dark:border-slate-700"
                    >
                      Đúng {idx + 1} ý
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="px-3 py-2 text-left font-semibold border-r border-slate-200 dark:border-slate-800">
                    Điểm đạt được
                  </td>
                  {tfRubric.map((val, idx) => (
                    <td
                      key={`tf-cell-${idx + 1}`}
                      className="px-2 py-2 border-r last:border-r-0 border-slate-200 dark:border-slate-800"
                    >
                      <input
                        type="number"
                        step={0.05}
                        min={0}
                        max={10}
                        aria-label={`Điểm khi đúng ${idx + 1} ý`}
                        value={val}
                        onChange={(e) => handleChangeTfTierScore(idx, Number(e.target.value))}
                        className="w-20 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-center font-mono text-xs font-semibold"
                      />
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
