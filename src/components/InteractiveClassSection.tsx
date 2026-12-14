import { useEffect, useRef, useState } from 'react';
import { BarChart2, Download, Eraser, Grid, PenTool, Plus, RotateCw, Trash2 } from 'lucide-react';
import { computeNextRotation, getWinnerIndexFromRotation } from '../utils/wheelMath';

type ClassToolTab = 'board' | 'wheel' | 'poll';

interface InteractiveClassSectionProps {
  onNotify: (msg: string) => void;
}

const WHEEL_COLORS = ['#c93d20', '#0b7a6c', '#0284c7', '#d97706', '#4f46e5', '#0f766e'];
const DEFAULT_STUDENTS = ['An', 'Bình', 'Chi', 'Dũng', 'Hà', 'Minh'];

export function InteractiveClassSection({ onNotify }: InteractiveClassSectionProps) {
  const [activeTab, setActiveTab] = useState<ClassToolTab>('board');
  const [sceneFailed, setSceneFailed] = useState(false);

  // Whiteboard state
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [penColor, setPenColor] = useState('#0f172a');
  const [lineWidth, setLineWidth] = useState(3);
  const [eraser, setEraser] = useState(false);
  const [showGrid, setShowGrid] = useState(true);

  // Honor Wheel state
  const [students, setStudents] = useState<string[]>(DEFAULT_STUDENTS);
  const [newStudent, setNewStudent] = useState('');
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [removeAfterWin, setRemoveAfterWin] = useState(false);

  // Live Poll state
  const [pollQuestion, setPollQuestion] = useState(
    'Phần kiến thức nào hôm nay lớp mình muốn luyện thêm?'
  );
  const [pollOptions, setPollOptions] = useState([
    { id: 'p1', label: 'Giải thích thuật toán vòng lặp', votes: 8 },
    { id: 'p2', label: 'Bài tập hình học tọa độ', votes: 12 },
    { id: 'p3', label: 'Thiết kế trang web HTML/CSS', votes: 6 },
  ]);
  const [newPollOption, setNewPollOption] = useState('');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pt = getCanvasPoint(e);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = eraser ? '#ffffff' : penColor;
    ctx.lineWidth = eraser ? 18 : lineWidth;
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleClearBoard = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const handleDownloadBoard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bang-tuong-tac.png';
    a.click();
  };

  const handleSpin = () => {
    if (spinning || students.length === 0) return;
    const targetIdx = Math.floor(Math.random() * students.length);
    const nextDeg = computeNextRotation(rotation, targetIdx, students.length, 5);
    setSpinning(true);
    setWinner(null);
    setRotation(nextDeg);

    window.setTimeout(() => {
      const resolvedIdx = getWinnerIndexFromRotation(nextDeg, students.length);
      const pickedName = students[resolvedIdx] ?? students[targetIdx];
      setWinner(pickedName);
      setSpinning(false);
      onNotify(`Mời bạn ${pickedName} tham gia phát biểu!`);
      if (removeAfterWin && students.length > 1) {
        setStudents((prev) => prev.filter((_, i) => i !== resolvedIdx));
      }
    }, 3200);
  };

  const totalVotes = pollOptions.reduce((sum, o) => sum + o.votes, 0);

  return (
    <section id="class" className="py-10 border-t border-slate-200 dark:border-slate-800">
      <div className="grid lg:grid-cols-12 gap-6 items-end mb-6">
        <div className="lg:col-span-8">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Điều phối hoạt động trực tiếp trên lớp
          </p>
          <h2 className="mt-1 font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
            Lớp học tương tác
          </h2>
          <p className="mt-2 text-sm md:text-base text-slate-600 dark:text-slate-300">
            Viết và vẽ trực tiếp trên bảng lưới tọa độ, quay vòng quay gọi tên ngẫu nhiên hoặc mở bình chọn ý kiến cả lớp.
          </p>
        </div>
        <div className="lg:col-span-4 hidden lg:block">
          <div className="h-28 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
            {sceneFailed ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-600 dark:text-slate-300">
                Bảng tương tác · Vòng quay · Bình chọn
              </div>
            ) : (
              <img
                src="/src/assets/images/interactive_classroom_scene_1797260771701.jpg"
                alt="Không gian lớp học tương tác với bảng đồ thị"
                referrerPolicy="no-referrer"
                onError={() => setSceneFailed(true)}
                className="w-full h-full object-cover"
              />
            )}
          </div>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Công cụ lớp học tương tác"
        className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-4"
      >
        {[
          { id: 'board' as ClassToolTab, label: 'Bảng tương tác' },
          { id: 'wheel' as ClassToolTab, label: 'Vòng quay vinh danh' },
          { id: 'poll' as ClassToolTab, label: 'Bình chọn ý kiến' },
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
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 md:p-6">
        {activeTab === 'board' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { hex: '#0f172a', name: 'Mực đen' },
                  { hex: '#0284c7', name: 'Xanh dương' },
                  { hex: '#c93d20', name: 'Đỏ cam' },
                  { hex: '#0b7a6c', name: 'Xanh ngọc' },
                ].map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    aria-label={`Chọn bút ${c.name}`}
                    onClick={() => {
                      setEraser(false);
                      setPenColor(c.hex);
                    }}
                    style={{ backgroundColor: c.hex }}
                    className={`w-8 h-8 rounded-full border-2 ${
                      !eraser && penColor === c.hex
                        ? 'border-amber-400 ring-2 ring-slate-900 dark:ring-white'
                        : 'border-white dark:border-slate-700'
                    }`}
                  />
                ))}

                <label className="inline-flex items-center gap-1.5 text-xs ml-2">
                  <PenTool className="w-3.5 h-3.5" />
                  <span>Nét:</span>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    value={lineWidth}
                    onChange={(e) => setLineWidth(Number(e.target.value))}
                    className="w-20"
                  />
                </label>

                <button
                  type="button"
                  aria-pressed={eraser}
                  onClick={() => setEraser((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                    eraser
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Tẩy</span>
                </button>

                <button
                  type="button"
                  aria-pressed={showGrid}
                  onClick={() => setShowGrid((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                    showGrid
                      ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-700 text-sky-800 dark:text-sky-200'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>Lưới tọa độ</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClearBoard}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa bảng</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBoard}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Lưu ảnh PNG</span>
                </button>
              </div>
            </div>

            <div className="relative rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-white">
              {showGrid && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-25"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
                    backgroundSize: '32px 32px',
                  }}
                />
              )}
              <canvas
                ref={canvasRef}
                data-testid="whiteboard-canvas"
                width={960}
                height={360}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
                className="w-full h-72 sm:h-80 touch-none cursor-crosshair block"
              />
            </div>
          </div>
        )}

        {activeTab === 'wheel' && (
          <div className="grid md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-6 flex flex-col items-center">
              <div className="relative w-64 h-64 sm:w-72 sm:h-72">
                {/* Pointer triangle */}
                <div
                  aria-hidden="true"
                  className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 w-0 h-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-slate-900 dark:border-t-white"
                />
                <svg
                  viewBox="-110 -110 220 220"
                  aria-label="Vòng quay vinh danh học sinh"
                  className="w-full h-full rounded-full ring-4 ring-slate-200 dark:ring-slate-700"
                  style={{
                    transform: `rotate(${rotation}deg)`,
                    transition: 'transform 3.2s cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  {students.map((name, i) => {
                    const count = students.length;
                    const slice = 360 / count;
                    const startDeg = i * slice - 90;
                    const endDeg = startDeg + slice;
                    const startRad = (startDeg * Math.PI) / 180;
                    const endRad = (endDeg * Math.PI) / 180;
                    const r = 100;
                    const x1 = Math.cos(startRad) * r;
                    const y1 = Math.sin(startRad) * r;
                    const x2 = Math.cos(endRad) * r;
                    const y2 = Math.sin(endRad) * r;
                    const largeArc = slice > 180 ? 1 : 0;
                    const midRad = ((startDeg + slice / 2) * Math.PI) / 180;
                    const tx = Math.cos(midRad) * 62;
                    const ty = Math.sin(midRad) * 62;

                    return (
                      <g key={`${name}-${i}`}>
                        <path
                          d={`M 0 0 L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`}
                          fill={WHEEL_COLORS[i % WHEEL_COLORS.length]}
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                        <text
                          x={tx}
                          y={ty}
                          fill="#ffffff"
                          fontSize="11"
                          fontWeight="700"
                          textAnchor="middle"
                          dominantBaseline="middle"
                          transform={`rotate(${startDeg + slice / 2 + 90}, ${tx}, ${ty})`}
                        >
                          {name.slice(0, 10)}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="0" cy="0" r="14" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
                </svg>
              </div>

              <button
                type="button"
                data-spin="true"
                disabled={spinning || students.length === 0}
                onClick={handleSpin}
                className="mt-5 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#c93d20] hover:bg-[#b2341a] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                <RotateCw className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} />
                <span>{spinning ? 'Đang quay...' : 'Quay vòng vinh danh'}</span>
              </button>

              {winner && (
                <p
                  data-testid="wheel-winner"
                  role="status"
                  className="mt-3 font-display text-lg font-bold text-teal-700 dark:text-teal-400"
                >
                  Xin mời bạn: {winner}
                </p>
              )}
            </div>

            <div className="md:col-span-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold">Danh sách học sinh</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Thêm hoặc xóa tên học sinh trước khi quay.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStudents(DEFAULT_STUDENTS);
                    setWinner(null);
                  }}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap"
                >
                  Khôi phục danh sách mẫu
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newStudent.trim();
                  if (!clean) return;
                  setStudents((prev) => [...prev, clean.slice(0, 24)]);
                  setNewStudent('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newStudent}
                  onChange={(e) => setNewStudent(e.target.value)}
                  placeholder="Nhập tên học sinh..."
                  aria-label="Tên học sinh mới"
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm</span>
                </button>
              </form>

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={removeAfterWin}
                  onChange={(e) => setRemoveAfterWin(e.target.checked)}
                />
                <span>Tự động bỏ tên bạn đã trúng khỏi lượt quay tiếp theo</span>
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-auto">
                {students.map((name, idx) => (
                  <div
                    key={`${name}-${idx}`}
                    className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm"
                  >
                    <span className="truncate">{name}</span>
                    {students.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Xóa ${name}`}
                        onClick={() => setStudents((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-600 ml-2 text-xs"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'poll' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <label className="flex-1 min-w-[240px]">
                <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Câu hỏi bình chọn lớp học
                </span>
                <input
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-semibold"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  setPollOptions((prev) =>
                    prev.map((o, idx) => ({
                      ...o,
                      votes: o.votes + ((idx + 1) % 3) + 1,
                    }))
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <BarChart2 className="w-4 h-4" />
                <span>Mô phỏng thêm phiếu lớp</span>
              </button>
            </div>

            <div className="space-y-3">
              {pollOptions.map((opt) => {
                const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
                return (
                  <div
                    key={opt.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-medium">{opt.label}</span>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {opt.votes} phiếu ({pct}%)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPollOptions((prev) =>
                              prev.map((item) =>
                                item.id === opt.id ? { ...item, votes: item.votes + 1 } : item
                              )
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                        >
                          Bình chọn
                        </button>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-teal-600 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const label = newPollOption.trim();
                if (!label) return;
                setPollOptions((prev) => [
                  ...prev,
                  { id: `p-${Date.now()}`, label, votes: 0 },
                ]);
                setNewPollOption('');
              }}
              className="flex gap-2 pt-2"
            >
              <input
                type="text"
                value={newPollOption}
                onChange={(e) => setNewPollOption(e.target.value)}
                placeholder="Thêm phương án bình chọn mới..."
                aria-label="Phương án bình chọn mới"
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold"
              >
                Thêm lựa chọn
              </button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
}
