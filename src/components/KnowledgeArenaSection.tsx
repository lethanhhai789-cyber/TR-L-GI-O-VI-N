import { useEffect, useState } from 'react';
import { Award, Compass, Flag, RotateCcw, Users, Zap } from 'lucide-react';
import { ARENA_QUESTIONS } from '../data/curriculumData';

type ArenaModeId = 'conquer' | 'journey' | 'speed' | 'summit' | 'teamwork';

const ARENA_MODES: {
  id: ArenaModeId;
  title: string;
  subtitle: string;
  rule: string;
  icon: typeof Award;
}[] = [
  {
    id: 'conquer',
    title: 'Chinh Phục Tri Thức',
    subtitle: 'Cá nhân · Vượt 6 chặng',
    rule: 'Trả lời lần lượt 6 câu hỏi tổng hợp để tích lũy điểm tối đa.',
    icon: Award,
  },
  {
    id: 'speed',
    title: 'Thử Thách Nhanh Trí',
    subtitle: 'Phản xạ · 60 giây',
    rule: 'Trả lời nhanh trong 60 giây, đúng liên tiếp được nhân hệ số chuỗi.',
    icon: Zap,
  },
  {
    id: 'journey',
    title: 'Hành Trình Khám Phá',
    subtitle: 'Theo nhóm · 2 đội đấu',
    rule: 'Đội Xanh và Đội Đỏ luân phiên trả lời để giành vị trí dẫn đầu.',
    icon: Compass,
  },
  {
    id: 'summit',
    title: 'Vươn Tới Đỉnh Cao',
    subtitle: 'Thi đua · Mục tiêu 500 điểm',
    rule: 'Chinh phục mốc 500 điểm với câu hỏi nâng dần độ khó.',
    icon: Flag,
  },
  {
    id: 'teamwork',
    title: 'Đồng Đội Nhịp Nhàng',
    subtitle: 'Cả lớp · Mục tiêu chung',
    rule: 'Cả lớp cùng đóng góp điểm đúng vào quỹ chung để mở khóa huy hiệu.',
    icon: Users,
  },
];

export function KnowledgeArenaSection() {
  const [mode, setMode] = useState<ArenaModeId>('conquer');
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [teamScores, setTeamScores] = useState<[number, number]>([0, 0]);
  const [streak, setStreak] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [timeLeft, setTimeLeft] = useState(60);

  const currentMode = ARENA_MODES.find((m) => m.id === mode) ?? ARENA_MODES[0];
  const currentQuestion = ARENA_QUESTIONS[idx];

  useEffect(() => {
    if (mode !== 'speed' || finished) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, finished]);

  const resetArena = (nextMode: ArenaModeId) => {
    setMode(nextMode);
    setIdx(0);
    setScore(0);
    setTeamScores([0, 0]);
    setStreak(0);
    setFeedback(null);
    setFinished(false);
    setTimeLeft(60);
  };

  const handleAnswer = (optIdx: number) => {
    if (finished || feedback) return;
    const isRight = optIdx === currentQuestion.correctIndex;
    const bonus = isRight ? currentQuestion.points + streak * 25 : 0;

    if (isRight) {
      setScore((s) => s + bonus);
      setStreak((st) => st + 1);
      if (mode === 'journey') {
        const teamTurn = idx % 2;
        setTeamScores((prev) =>
          teamTurn === 0 ? [prev[0] + bonus, prev[1]] : [prev[0], prev[1] + bonus]
        );
      }
      setFeedback(`Chính xác! +${bonus} điểm`);
    } else {
      setStreak(0);
      setFeedback(
        `Chưa đúng. Đáp án là ${['A', 'B', 'C', 'D'][currentQuestion.correctIndex]}. ${
          currentQuestion.options[currentQuestion.correctIndex]
        }`
      );
    }

    window.setTimeout(() => {
      setFeedback(null);
      if (idx + 1 >= ARENA_QUESTIONS.length) {
        setFinished(true);
      } else {
        setIdx((i) => i + 1);
      }
    }, 900);
  };

  return (
    <section id="play" className="py-10 border-t border-slate-200 dark:border-slate-800">
      <div className="mb-6">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Học qua trò chơi & Thi đua lành mạnh
        </p>
        <h2 className="mt-1 font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
          Thử thách tri thức
        </h2>
        <p className="mt-2 text-sm md:text-base text-slate-600 dark:text-slate-300">
          Chọn một trong 5 chế độ chơi cá nhân, theo đội hoặc cả lớp để rèn phản xạ và ôn kiến thức liên môn.
        </p>
      </div>

      {/* Mode Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-5">
        {ARENA_MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              aria-label={`${m.title} (${m.subtitle})`}
              aria-pressed={active}
              onClick={() => resetArena(m.id)}
              className={`text-left p-4 rounded-xl border transition-all min-h-[44px] ${
                active
                  ? 'bg-[#c93d20] text-white border-[#c93d20]'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-900 dark:text-white'
              }`}
            >
              <Icon className="w-5 h-5 mb-2" aria-hidden="true" />
              <p className="font-display text-sm font-bold leading-snug">{m.title}</p>
              <p className={`mt-1 text-xs ${active ? 'text-orange-100' : 'text-slate-500 dark:text-slate-400'}`}>
                {m.subtitle}
              </p>
            </button>
          );
        })}
      </div>

      {/* Arena Stage */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="font-display text-xl font-bold">{currentMode.title}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{currentMode.rule}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm font-mono tabular-nums">
            {mode === 'journey' ? (
              <>
                <span className="font-semibold text-sky-700 dark:text-sky-400">
                  Đội Xanh: {teamScores[0]}
                </span>
                <span className="font-semibold text-[#c93d20] dark:text-orange-400">
                  Đội Đỏ: {teamScores[1]}
                </span>
              </>
            ) : (
              <>
                <span data-testid="arena-score" className="font-semibold text-teal-700 dark:text-teal-400">
                  Điểm: {score}
                </span>
                <span className="text-slate-600 dark:text-slate-300">Chuỗi: {streak}</span>
              </>
            )}
            {mode === 'speed' && (
              <span className="font-semibold text-amber-700 dark:text-amber-400">
                {timeLeft}s
              </span>
            )}
          </div>
        </div>

        {finished ? (
          <div className="py-8 text-center space-y-4">
            <p className="font-display text-2xl font-bold">
              {mode === 'journey'
                ? teamScores[0] === teamScores[1]
                  ? `Hai đội hòa nhau với ${teamScores[0]} điểm!`
                  : teamScores[0] > teamScores[1]
                    ? `Đội Xanh chiến thắng (${teamScores[0]} – ${teamScores[1]})`
                    : `Đội Đỏ chiến thắng (${teamScores[1]} – ${teamScores[0]})`
                : `Tổng điểm đạt được: ${score}`}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {score >= 500
                ? 'Xuất sắc! Bạn đã vượt qua thử thách với phong độ rất ổn định.'
                : 'Hoàn thành vòng thi! Bạn có thể chơi lại hoặc thử chế độ khác.'}
            </p>
            <button
              type="button"
              onClick={() => resetArena(mode)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#c93d20] hover:bg-[#b2341a] text-white text-sm font-semibold"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Chơi lại vòng này</span>
            </button>
          </div>
        ) : (
          <div className="pt-5 space-y-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>
                {currentQuestion.category}
                {mode === 'journey' && ` · Lượt ${idx % 2 === 0 ? 'Đội Xanh' : 'Đội Đỏ'}`}
              </span>
              <span className="font-mono tabular-nums">
                Chặng {idx + 1}/{ARENA_QUESTIONS.length}
              </span>
            </div>

            <p className="font-display text-lg md:text-xl font-bold text-slate-900 dark:text-white">
              {currentQuestion.prompt}
            </p>

            <div className="grid sm:grid-cols-2 gap-3">
              {currentQuestion.options.map((opt, optIdx) => (
                <button
                  key={opt}
                  type="button"
                  disabled={!!feedback}
                  onClick={() => handleAnswer(optIdx)}
                  className="text-left px-4 py-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors min-h-[44px]"
                >
                  <span className="font-mono font-bold mr-2">
                    {['A', 'B', 'C', 'D'][optIdx]}.{' '}
                  </span>
                  <span>{opt}</span>
                </button>
              ))}
            </div>

            {feedback && (
              <p
                role="status"
                className="text-sm font-semibold text-teal-700 dark:text-teal-400"
              >
                {feedback}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
