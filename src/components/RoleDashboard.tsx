import type { ExamAttemptRecord, LessonPlanRecord, UserProfile } from '../firebase';

interface RoleDashboardProps {
  profile: UserProfile;
  isDemoMode: boolean;
  attempts: ExamAttemptRecord[];
  lessonPlans: LessonPlanRecord[];
  onBackHome: (sectionId?: string) => void;
  onUpdateGrade: (grade: number) => void;
}

export function RoleDashboard({
  profile,
  isDemoMode,
  attempts,
  lessonPlans,
  onBackHome,
  onUpdateGrade,
}: RoleDashboardProps) {
  const isTeacher = profile.role === 'teacher';
  const avgAccuracy =
    attempts.length > 0
      ? Math.round(
          attempts.reduce((sum, a) => sum + (a.total > 0 ? (a.score / a.total) * 100 : 0), 0) /
            attempts.length
        )
      : 0;

  return (
    <main id="dash" className="max-w-6xl mx-auto px-4 md:px-6 py-10 min-h-[72vh] space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isTeacher ? 'Không gian Giáo viên' : 'Không gian Học sinh'}
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{isDemoMode ? 'Chế độ dùng thử' : 'Đồng bộ Firestore'}</span>
            {isTeacher && !profile.teacherVerified && (
              <>
                <span className="mx-2" aria-hidden="true">·</span>
                <span>Chờ xác minh trường học</span>
              </>
            )}
          </p>
          <h1 id="dashTitle" className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
            Chào {isTeacher ? 'thầy/cô ' : ''}
            {profile.displayName}
          </h1>
          <p id="dashNote" className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {isTeacher
              ? 'Quản lý giáo án, ma trận đề và lớp học tương tác của bạn.'
              : 'Theo dõi kết quả ôn luyện và tiếp tục thực hành theo khối lớp.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            <span>Khối lớp:</span>
            <select
              value={profile.preferredGrade}
              onChange={(e) => onUpdateGrade(Number(e.target.value))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                <option key={g} value={g}>
                  Lớp {g}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => onBackHome('home')}
            className="px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            Về trang chính
          </button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Lớp đang chọn</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums">
            Lớp {profile.preferredGrade}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Bài đã hoàn thành</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums">{attempts.length}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Độ chính xác TB</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums">{avgAccuracy}%</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isTeacher ? 'Giáo án đã lưu' : 'Chế độ tài khoản'}
          </p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums">
            {isTeacher ? lessonPlans.length : 'Học sinh'}
          </p>
        </div>
      </div>

      {/* Role Shortcuts */}
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-4">
          {isTeacher ? 'Công cụ giảng dạy' : 'Hoạt động luyện tập'}
        </h2>
        <div id="dashGrid" className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(isTeacher
            ? [
                { id: 'teacher', title: 'Kế hoạch bài dạy', desc: 'Soạn theo Công văn 5512 & xuất Word' },
                { id: 'teacher', title: 'Soạn và trộn đề', desc: 'Tạo nhiều mã đề & đáp án tự động' },
                { id: 'class', title: 'Bảng & Vòng quay', desc: 'Điều phối lớp học trực tiếp' },
                { id: 'exam', title: 'Chấm điểm nhanh', desc: 'Đối chiếu đáp án và thống kê điểm' },
              ]
            : [
                { id: 'code', title: 'Góc Lập Trình', desc: 'Thực hành HTML, Python & C++' },
                { id: 'exam', title: 'Trạm Khảo Thí', desc: 'Làm đề tính giờ & phiếu PDF' },
                { id: 'play', title: 'Thử Thách Tri Thức', desc: 'Đua phản xạ 60s & chinh phục' },
                { id: 'class', title: 'Bảng Tương Tác', desc: 'Vẽ hình học & vòng quay lớp' },
              ]
          ).map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => onBackHome(item.id)}
              className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-5 transition-all hover:-translate-y-0.5"
            >
              <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {item.title}
              </p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{item.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Recent Records */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          {isTeacher ? 'Giáo án gần đây' : 'Lịch sử làm bài gần đây'}
        </h2>
        {isTeacher ? (
          lessonPlans.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              Chưa có giáo án nào được lưu. Mở mục Góc Thầy Cô để soạn và lưu giáo án đầu tiên.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
              {lessonPlans.map((p) => (
                <li key={p.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{p.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.subject} · Lớp {p.grade} · {p.updatedAtLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onBackHome('teacher')}
                    className="text-sm font-semibold text-[#c93d20] hover:underline whitespace-nowrap"
                  >
                    Mở soạn thảo
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : attempts.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            Chưa có bài làm nào. Hãy mở Trạm Khảo Thí để bắt đầu bài luyện tập đầu tiên.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {attempts.map((a) => (
              <li key={a.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{a.quizTitle}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {a.subject} · Lớp {a.grade} · {a.createdAtLabel}
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                  {a.score}/{a.total}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
