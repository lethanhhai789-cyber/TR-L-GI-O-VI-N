import { useState } from 'react';
import { Code2, FileCheck2, GraduationCap, Moon, School, Sun, Trophy } from 'lucide-react';
import { GRADES, type GradeInfo } from '../data/curriculumData';

interface HeroAndGradesProps {
  selectedGrade: number;
  onSelectGrade: (grade: number) => void;
  onStartGoogle: () => void;
  onStartDemo: () => void;
  onJumpSection: (sectionId: string) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  isSignedInOrDemo: boolean;
}

const QUICK_ROUTES = [
  { id: 'code', label: 'Lập trình', desc: 'HTML · Python · C++', icon: Code2, accent: 'text-[#c93d20] dark:text-orange-400' },
  { id: 'exam', label: 'Khảo thí', desc: 'Đề thi · Phiếu PDF', icon: FileCheck2, accent: 'text-sky-700 dark:text-sky-400' },
  { id: 'play', label: 'Thử thách', desc: '5 chế độ thi đua', icon: Trophy, accent: 'text-amber-700 dark:text-amber-400' },
  { id: 'class', label: 'Lớp học', desc: 'Bảng vẽ · Vòng quay', icon: School, accent: 'text-teal-700 dark:text-teal-400' },
  { id: 'teacher', label: 'Thầy cô', desc: 'Giáo án · Trộn đề', icon: GraduationCap, accent: 'text-indigo-700 dark:text-indigo-400' },
];

export function HeroAndGrades({
  selectedGrade,
  onSelectGrade,
  onStartGoogle,
  onStartDemo,
  onJumpSection,
  isDark,
  onToggleTheme,
  isSignedInOrDemo,
}: HeroAndGradesProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const currentGradeInfo: GradeInfo = GRADES[selectedGrade - 1] ?? GRADES[0];

  return (
    <section id="home" className="pt-8 pb-10 md:pt-12 md:pb-14 space-y-12">
      {/* Split Hero */}
      <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between py-2">
          <div>
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Lớp 1 – Lớp 12 · Học sinh & Giáo viên Việt Nam
            </p>
            <h1 className="mt-3 font-display text-4xl md:text-5xl font-extrabold tracking-tight leading-[1.12] text-slate-900 dark:text-white text-balance">
              Mỗi ngày bước thêm một bậc tri thức
            </h1>
            <p className="mt-4 text-base md:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Học sinh thực hành lập trình, làm đề khảo thí và thử thách phản xạ cùng bạn bè.
              Thầy cô soạn kế hoạch bài dạy, trộn đề và tổ chức lớp học tương tác ngay trên một nền tảng.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-login="true"
              onClick={onStartGoogle}
              className="px-6 py-3 rounded-xl bg-[#c93d20] hover:bg-[#b2341a] text-white text-sm md:text-base font-semibold transition-colors whitespace-nowrap min-h-[44px]"
            >
              {isSignedInOrDemo ? 'Mở bảng điều khiển' : 'Bắt đầu với Google'}
            </button>
            {!isSignedInOrDemo && (
              <button
                type="button"
                onClick={onStartDemo}
                className="px-5 py-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm md:text-base font-semibold transition-colors whitespace-nowrap min-h-[44px]"
              >
                Vào chế độ dùng thử
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors whitespace-nowrap min-h-[44px]"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{isDark ? 'Sáng' : 'Tối'}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="h-full min-h-[260px] lg:min-h-[340px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
            {heroImgFailed ? (
              <div className="h-full w-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-100 to-sky-50 dark:from-slate-800 dark:to-slate-900">
                <GraduationCap className="w-12 h-12 text-sky-700 dark:text-sky-400 mb-3" />
                <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Không gian học tập tương tác K–12
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  Thực hành lập trình, khảo thí trực tuyến và công cụ giảng dạy số
                </p>
              </div>
            ) : (
              <img
                src="/src/assets/images/hero_learning_studio_1797260770459.jpg"
                alt="Góc học tập tương tác với mô hình hình học, vở ghi Toán và bảng đồ thị số"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            )}
          </div>
        </div>
      </div>

      {/* Quick Navigation Strip (Mobile + Desktop) */}
      <nav aria-label="Lối tắt chuyên mục" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {QUICK_ROUTES.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              aria-label={`${item.label} — ${item.desc}`}
              onClick={() => onJumpSection(item.id)}
              className="group text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-4 transition-all hover:-translate-y-0.5 min-h-[44px]"
            >
              <div className="flex items-center justify-between">
                <Icon className={`w-5 h-5 ${item.accent}`} aria-hidden="true" />
                <span className="text-xs text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-300">
                  Mở →
                </span>
              </div>
              <p className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
                {item.label}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 truncate">
                {item.desc}
              </p>
            </button>
          );
        })}
      </nav>

      {/* Interactive 12-Grade Staircase */}
      <div
        id="grades"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 md:p-8"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
              Em đang học lớp mấy?
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Chọn bậc lớp từ 1 đến 12 để xem lộ trình môn học và bài thực hành gợi ý.
            </p>
          </div>
          <div className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
            <span>Tiểu học (1–5)</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>THCS (6–9)</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>THPT (10–12)</span>
          </div>
        </div>

        <div
          id="stairs"
          role="group"
          aria-label="Chọn lớp học từ 1 đến 12"
          className="mt-6 flex items-end gap-1.5 sm:gap-2 h-44 sm:h-52 pt-4 border-b border-slate-200 dark:border-slate-800"
        >
          {GRADES.map((g) => {
            const isActive = g.grade === selectedGrade;
            const heightPct = 28 + g.grade * 6;
            const tierColor =
              g.grade <= 5
                ? isActive
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-amber-100 dark:bg-amber-900/40 text-amber-950 dark:text-amber-200 hover:bg-amber-200 dark:hover:bg-amber-900/60'
                : g.grade <= 9
                  ? isActive
                    ? 'bg-[#c93d20] text-white'
                    : 'bg-orange-100 dark:bg-orange-950/50 text-orange-950 dark:text-orange-200 hover:bg-orange-200 dark:hover:bg-orange-900/60'
                  : isActive
                    ? 'bg-teal-700 text-white'
                    : 'bg-teal-100 dark:bg-teal-950/50 text-teal-950 dark:text-teal-200 hover:bg-teal-200 dark:hover:bg-teal-900/60';

            return (
              <button
                key={g.grade}
                type="button"
                aria-label={`Lớp ${g.grade}`}
                aria-pressed={isActive}
                onClick={() => onSelectGrade(g.grade)}
                style={{ height: `${heightPct}%` }}
                className={`flex-1 rounded-t-lg font-display font-bold text-sm sm:text-base tabular-nums transition-all flex items-start justify-center pt-2 min-w-[24px] ${tierColor} ${
                  isActive ? 'ring-2 ring-slate-900 dark:ring-white ring-offset-2 ring-offset-white dark:ring-offset-slate-900' : ''
                }`}
              >
                {g.grade}
              </button>
            );
          })}
        </div>

        <div
          id="gradeInfo"
          aria-live="polite"
          className="mt-6 grid md:grid-cols-12 gap-6 items-center"
        >
          <div className="md:col-span-8 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Cấp {currentGradeInfo.levelLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{currentGradeInfo.subjects.join(' / ')}</span>
            </div>
            <p className="text-base md:text-lg font-semibold text-slate-900 dark:text-white">
              {currentGradeInfo.summary}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Gợi ý thực hành: {currentGradeInfo.recommendedLab} · {currentGradeInfo.sampleGoal}
            </p>
          </div>
          <div className="md:col-span-4 flex flex-wrap md:justify-end gap-2">
            <button
              type="button"
              onClick={() => onJumpSection('code')}
              className="px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 transition-opacity whitespace-nowrap min-h-[44px]"
            >
              Mở góc lập trình
            </button>
            <button
              type="button"
              onClick={() => onJumpSection('exam')}
              className="px-4 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap min-h-[44px]"
            >
              Luyện đề ngay
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
