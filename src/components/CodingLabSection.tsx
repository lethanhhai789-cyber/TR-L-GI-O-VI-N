import { useState } from 'react';
import { CheckCircle2, Code2, Play, RotateCcw, Terminal, XCircle } from 'lucide-react';
import {
  CPP_ALGORITHMS,
  HTML_TEMPLATES,
  PYTHON_CHALLENGES,
  type CppAlgorithmPreset,
} from '../data/curriculumData';
import { runCppAlgorithm, runPythonCode, type CppSimResult, type PythonRunResult } from '../utils/pythonRunner';

type LabTab = 'html' | 'python' | 'cpp';

export function CodingLabSection() {
  const [activeTab, setActiveTab] = useState<LabTab>('html');
  const [visualFailed, setVisualFailed] = useState(false);

  // HTML/CSS State
  const [selectedTemplateId, setSelectedTemplateId] = useState(HTML_TEMPLATES[0].id);
  const [htmlCode, setHtmlCode] = useState(HTML_TEMPLATES[0].code);

  // Python State
  const [selectedPyId, setSelectedPyId] = useState(PYTHON_CHALLENGES[0].id);
  const [pyCode, setPyCode] = useState(PYTHON_CHALLENGES[0].starterCode);
  const [pyResult, setPyResult] = useState<PythonRunResult>(() =>
    runPythonCode(PYTHON_CHALLENGES[0].starterCode)
  );

  // C/C++ State
  const [selectedCppId, setSelectedCppId] = useState<CppAlgorithmPreset['id']>(
    CPP_ALGORITHMS[0].id
  );
  const [cppInput, setCppInput] = useState<number>(CPP_ALGORITHMS[0].defaultInput);
  const [cppSim, setCppSim] = useState<CppSimResult>(() =>
    runCppAlgorithm(CPP_ALGORITHMS[0].id, CPP_ALGORITHMS[0].defaultInput)
  );

  const currentPyChallenge =
    PYTHON_CHALLENGES.find((c) => c.id === selectedPyId) ?? PYTHON_CHALLENGES[0];
  const pyOutputJoined = pyResult.stdout.join('\n').trim();
  const pyPassed = !pyResult.error && pyOutputJoined === currentPyChallenge.expectedOutput;

  const currentCppAlgo =
    CPP_ALGORITHMS.find((a) => a.id === selectedCppId) ?? CPP_ALGORITHMS[0];

  const handleSelectTemplate = (id: string) => {
    const tpl = HTML_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    setSelectedTemplateId(id);
    setHtmlCode(tpl.code);
  };

  const handleSelectPythonChallenge = (id: string) => {
    const ch = PYTHON_CHALLENGES.find((c) => c.id === id);
    if (!ch) return;
    setSelectedPyId(id);
    setPyCode(ch.starterCode);
    setPyResult(runPythonCode(ch.starterCode));
  };

  const handleSelectCppAlgo = (id: CppAlgorithmPreset['id']) => {
    const algo = CPP_ALGORITHMS.find((a) => a.id === id);
    if (!algo) return;
    setSelectedCppId(id);
    setCppInput(algo.defaultInput);
    setCppSim(runCppAlgorithm(algo.id, algo.defaultInput));
  };

  return (
    <section id="code" className="py-10 border-t border-slate-200 dark:border-slate-800">
      <div className="grid lg:grid-cols-12 gap-6 items-end mb-6">
        <div className="lg:col-span-8">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Thực hành trực tiếp trên trình duyệt
          </p>
          <h2 className="mt-1 font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
            Góc sáng tạo lập trình
          </h2>
          <p className="mt-2 text-sm md:text-base text-slate-600 dark:text-slate-300">
            Viết mã HTML/CSS thấy ngay giao diện, chạy thử Python có chấm kết quả tự động và mô phỏng từng bước thuật toán C/C++.
          </p>
        </div>
        <div className="lg:col-span-4 hidden lg:block">
          <div className="h-28 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
            {visualFailed ? (
              <div className="h-full flex items-center justify-center gap-2 text-slate-600 dark:text-slate-300 text-sm">
                <Code2 className="w-5 h-5" />
                <span>HTML · Python · C/C++</span>
              </div>
            ) : (
              <img
                src="/src/assets/images/coding_craft_visual_1797260772488.jpg"
                alt="Minh họa khối lập trình và sơ đồ thuật toán"
                referrerPolicy="no-referrer"
                onError={() => setVisualFailed(true)}
                className="w-full h-full object-cover"
              />
            )}
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div
        role="tablist"
        aria-label="Chọn phòng thực hành lập trình"
        className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-4"
      >
        {[
          { id: 'html' as LabTab, label: 'HTML/CSS Web Craft' },
          { id: 'python' as LabTab, label: 'Python Explorer' },
          { id: 'cpp' as LabTab, label: 'C/C++ Logic Lab' },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-lab={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
                active
                  ? 'bg-white dark:bg-slate-900 text-[#c93d20] dark:text-orange-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Lab Container */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 md:p-6">
        {activeTab === 'html' && (
          <div id="webLab" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  HTML/CSS Web Craft
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Chỉnh sửa mã HTML/CSS bên trái · Xem kết quả trực tiếp bên phải
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="html-template-select" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Mẫu khởi đầu:
                </label>
                <select
                  id="html-template-select"
                  value={selectedTemplateId}
                  onChange={(e) => handleSelectTemplate(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-sm"
                >
                  {HTML_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleSelectTemplate(selectedTemplateId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Đặt lại mẫu</span>
                </button>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-5">
              <div>
                <label htmlFor="src" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Mã nguồn HTML/CSS
                </label>
                <textarea
                  id="src"
                  spellCheck={false}
                  value={htmlCode}
                  onChange={(e) => setHtmlCode(e.target.value)}
                  className="w-full h-64 rounded-xl p-3.5 font-mono text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 focus:outline-none"
                />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Kết quả hiển thị
                </p>
                <iframe
                  id="out"
                  title="Kết quả HTML/CSS"
                  sandbox=""
                  srcDoc={htmlCode}
                  className="w-full h-64 rounded-xl bg-white border border-slate-300 dark:border-slate-700"
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'python' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Python Explorer
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {currentPyChallenge.gradeHint} · {currentPyChallenge.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="py-challenge-select" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Bài tập:
                </label>
                <select
                  id="py-challenge-select"
                  value={selectedPyId}
                  onChange={(e) => handleSelectPythonChallenge(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-sm"
                >
                  {PYTHON_CHALLENGES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setPyResult(runPythonCode(pyCode))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0b7a6c] hover:bg-[#096458] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4" />
                  <span>Chạy mã Python</span>
                </button>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-5">
              <div>
                <label htmlFor="py-editor" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Trình soạn mã Python
                </label>
                <textarea
                  id="py-editor"
                  spellCheck={false}
                  value={pyCode}
                  onChange={(e) => setPyCode(e.target.value)}
                  className="w-full h-64 rounded-xl p-3.5 font-mono text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div className="flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
                      <Terminal className="w-4 h-4" />
                      <span>Kết quả đầu ra</span>
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {pyResult.stepsExecuted} bước thực thi
                    </span>
                  </div>
                  <pre
                    data-testid="python-output"
                    className="h-44 overflow-auto rounded-xl p-3.5 font-mono text-sm bg-slate-950 text-slate-100 border border-slate-800"
                  >
                    {pyResult.error
                      ? `Lỗi: ${pyResult.error}`
                      : pyResult.stdout.length > 0
                        ? pyResult.stdout.join('\n')
                        : '(Chưa có dòng print nào)'}
                  </pre>
                </div>

                <div
                  className={`rounded-xl p-3.5 border text-sm flex items-start gap-2.5 ${
                    pyPassed
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                      : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  {pyPassed ? (
                    <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-semibold">
                      {pyPassed
                        ? 'Đạt yêu cầu bài tập'
                        : 'Chưa khớp đầu ra kỳ vọng'}
                    </p>
                    <p className="text-xs mt-0.5 font-mono">
                      Kỳ vọng: {currentPyChallenge.expectedOutput.replace(/\n/g, ' | ')}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'cpp' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  C/C++ Logic Lab
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Độ phức tạp {currentCppAlgo.complexity} · {currentCppAlgo.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="cpp-algo-select" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Thuật toán:
                </label>
                <select
                  id="cpp-algo-select"
                  value={selectedCppId}
                  onChange={(e) => handleSelectCppAlgo(e.target.value as CppAlgorithmPreset['id'])}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-sm"
                >
                  {CPP_ALGORITHMS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-5">
              <div>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Mã nguồn C++ minh họa
                </p>
                <pre className="h-64 overflow-auto rounded-xl p-3.5 font-mono text-xs sm:text-sm bg-slate-950 text-slate-100 border border-slate-800">
                  {currentCppAlgo.code}
                </pre>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                  <label className="flex-1 min-w-[140px]">
                    <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {currentCppAlgo.inputLabel}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={cppInput}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 1;
                        setCppInput(val);
                        setCppSim(runCppAlgorithm(selectedCppId, val));
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setCppSim(runCppAlgorithm(selectedCppId, cppInput))}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#c93d20] hover:bg-[#b2341a] text-white text-sm font-semibold transition-colors whitespace-nowrap min-h-[40px]"
                  >
                    <Play className="w-4 h-4" />
                    <span>Mô phỏng</span>
                  </button>
                </div>

                <div className="rounded-xl p-3 bg-slate-950 text-emerald-300 font-mono text-sm">
                  {cppSim.stdout.join(' ')}
                </div>

                <div className="max-h-36 overflow-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="px-3 py-2">Bước</th>
                        <th className="px-3 py-2">Biến trạng thái</th>
                        <th className="px-3 py-2">Diễn giải</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 tabular-nums">
                      {cppSim.trace.map((row) => (
                        <tr key={row.step}>
                          <td className="px-3 py-1.5 font-mono font-semibold">{row.step}</td>
                          <td className="px-3 py-1.5 font-mono">
                            {Object.entries(row.variables)
                              .map(([k, v]) => `${k}=${v}`)
                              .join(', ')}
                          </td>
                          <td className="px-3 py-1.5 text-slate-600 dark:text-slate-300">
                            {row.note}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
