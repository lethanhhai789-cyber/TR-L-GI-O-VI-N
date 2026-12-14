import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  createUserProfile,
  deleteLessonPlan,
  fetchUserProfile,
  listExamAttempts,
  listExamBankItems,
  listLessonPlans,
  saveExamAttempt,
  saveExamBankItem,
  saveLessonPlan,
  signInWithGoogle,
  signOutUser,
  subscribeToAuth,
  updatePreferredGrade,
  type ExamAttemptRecord,
  type ExamBankItemRecord,
  type LessonPlanRecord,
  type UserProfile,
  type UserRole,
} from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { HeroAndGrades } from './components/HeroAndGrades';
import { CodingLabSection } from './components/CodingLabSection';
import { ExamStationSection } from './components/ExamStationSection';
import { KnowledgeArenaSection } from './components/KnowledgeArenaSection';
import { InteractiveClassSection } from './components/InteractiveClassSection';
import { TeacherWorkbenchSection } from './components/TeacherWorkbenchSection';
import { OnboardingDialog } from './components/OnboardingDialog';
import { RoleDashboard } from './components/RoleDashboard';

const INITIAL_DEMO_PLANS: LessonPlanRecord[] = [
  {
    id: 'demo-plan-1',
    ownerId: 'demo',
    title: 'Bài 12: Cấu trúc lặp trong Python',
    subject: 'Tin học',
    grade: 8,
    objectives:
      'Hiểu cú pháp vòng lặp for và hàm range(); vận dụng tính tổng các số chẵn.',
    materials: 'Máy chiếu, Góc Lập Trình Tri Thức Số',
    activities:
      'Hoạt động 1: Khởi động (5p)\nHoạt động 2: Hình thành kiến thức (15p)\nHoạt động 3: Luyện tập thực hành (15p)\nHoạt động 4: Vận dụng (10p)',
    updatedAtLabel: 'Mẫu có sẵn',
  },
];

function MainApp() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const [selectedGrade, setSelectedGrade] = useState<number>(1);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Auth & Profile state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [demoProfile, setDemoProfile] = useState<UserProfile | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [savingRole, setSavingRole] = useState(false);
  const [inDashboard, setInDashboard] = useState(false);

  // Workspace Data
  const [attempts, setAttempts] = useState<ExamAttemptRecord[]>([]);
  const [lessonPlans, setLessonPlans] = useState<LessonPlanRecord[]>(INITIAL_DEMO_PLANS);
  const [examItems, setExamItems] = useState<ExamBankItemRecord[]>([]);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const id = window.setTimeout(() => setToastMsg(null), 3600);
    return () => window.clearTimeout(id);
  }, [toastMsg]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  // Support ?autostart=1 query param
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setShowOnboarding(false);
      setInDashboard(false);
    }
  }, []);

  // Sync hash changes for dashboard view
  useEffect(() => {
    const syncHash = () => {
      const hasDashHash = window.location.hash.startsWith('#dashboard');
      if (hasDashHash && (profile || demoProfile)) {
        setInDashboard(true);
      } else if (!hasDashHash) {
        setInDashboard(false);
      }
    };
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, [profile, demoProfile]);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = subscribeToAuth(async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setAuthReady(true);
        setShowOnboarding(false);
        return;
      }

      setIsDemoMode(false);
      setDemoProfile(null);

      try {
        const loadedProfile = await fetchUserProfile(user.uid);
        setProfile(loadedProfile);
        setAuthReady(true);
        if (!loadedProfile) {
          setShowOnboarding(true);
        } else {
          setSelectedGrade(loadedProfile.preferredGrade || 1);
          setShowOnboarding(false);
        }
      } catch {
        setAuthReady(true);
        notify('Không đọc được hồ sơ tài khoản, vui lòng thử tải lại.');
      }
    });
    return unsub;
  }, [notify]);

  // Load user collections once authenticated & profile exists
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile) return;
    let active = true;
    const uid = firebaseUser.uid;
    const isTeacher = profile.role === 'teacher';

    void (async () => {
      try {
        const fetchedAttempts = await listExamAttempts(uid);
        if (active) setAttempts(fetchedAttempts);

        if (isTeacher) {
          const [plans, items] = await Promise.all([
            listLessonPlans(uid),
            listExamBankItems(uid),
          ]);
          if (active) {
            setLessonPlans(plans);
            setExamItems(items);
          }
        }
      } catch {
        if (active) notify('Không tải được dữ liệu đồng bộ từ Firestore.');
      }
    })();

    return () => {
      active = false;
    };
  }, [authReady, firebaseUser, profile, notify]);

  const activeProfile = firebaseUser ? profile : demoProfile;

  const handleGoogleSignIn = async () => {
    if (firebaseUser && profile) {
      window.location.hash = `dashboard-${profile.role}`;
      setInDashboard(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (firebaseUser && !profile) {
      setShowOnboarding(true);
      return;
    }
    try {
      await signInWithGoogle();
    } catch {
      notify('Đăng nhập Google chưa hoàn tất. Bạn vẫn có thể sử dụng chế độ dùng thử.');
    }
  };

  const handleStartDemo = () => {
    setIsDemoMode(true);
    setShowOnboarding(true);
  };

  const handleHeaderPrimaryAction = async () => {
    if (firebaseUser) {
      if (inDashboard) {
        await signOutUser();
        setInDashboard(false);
        window.location.hash = 'home';
        notify('Đã đăng xuất tài khoản.');
      } else if (profile) {
        window.location.hash = `dashboard-${profile.role}`;
        setInDashboard(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setShowOnboarding(true);
      }
      return;
    }

    if (isDemoMode && demoProfile) {
      if (inDashboard) {
        setIsDemoMode(false);
        setDemoProfile(null);
        setInDashboard(false);
        window.location.hash = 'home';
        notify('Đã thoát chế độ dùng thử.');
      } else {
        window.location.hash = `dashboard-${demoProfile.role}`;
        setInDashboard(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    await handleGoogleSignIn();
  };

  const handleSubmitRole = async (role: UserRole, grade: number) => {
    setSelectedGrade(grade);
    if (!firebaseUser) {
      const nextDemo: UserProfile = {
        uid: 'demo',
        role,
        displayName: role === 'teacher' ? 'Giáo viên dùng thử' : 'Học sinh dùng thử',
        email: 'demo@trithucso.local',
        teacherVerified: false,
        preferredGrade: grade,
      };
      setIsDemoMode(true);
      setDemoProfile(nextDemo);
      setShowOnboarding(false);
      window.location.hash = `dashboard-${role}`;
      setInDashboard(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      notify('Đã kích hoạt bảng điều khiển dùng thử.');
      return;
    }

    setSavingRole(true);
    try {
      const created = await createUserProfile({
        uid: firebaseUser.uid,
        role,
        displayName: firebaseUser.displayName || 'Thành viên',
        email: firebaseUser.email || '',
        preferredGrade: grade,
      });
      setProfile(created);
      setShowOnboarding(false);
      window.location.hash = `dashboard-${role}`;
      setInDashboard(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      notify('Đã lưu vai trò tài khoản.');
    } catch {
      notify('Chưa lưu được vai trò, vui lòng thử lại.');
    } finally {
      setSavingRole(false);
    }
  };

  const handleNavigateSection = (sectionId: string) => {
    setInDashboard(false);
    window.location.hash = sectionId;
    window.requestAnimationFrame(() => {
      const el = document.getElementById(sectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    });
  };

  const handleRecordAttempt = async (
    attempt: Omit<ExamAttemptRecord, 'id' | 'ownerId' | 'createdAtLabel'>
  ) => {
    if (firebaseUser && profile) {
      try {
        const saved = await saveExamAttempt(firebaseUser.uid, attempt);
        setAttempts((prev) => [saved, ...prev]);
        return;
      } catch {
        notify('Lưu tạm cục bộ vì chưa đồng bộ được lên đám mây.');
      }
    }
    const localRecord: ExamAttemptRecord = {
      ...attempt,
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ownerId: 'demo',
      createdAtLabel: new Date().toLocaleTimeString('vi-VN'),
    };
    setAttempts((prev) => [localRecord, ...prev]);
  };

  const handleSavePlan = async (
    plan: Omit<LessonPlanRecord, 'id' | 'ownerId' | 'updatedAtLabel'>
  ) => {
    if (firebaseUser && profile?.role === 'teacher') {
      try {
        const saved = await saveLessonPlan(firebaseUser.uid, plan);
        setLessonPlans((prev) => [saved, ...prev]);
        notify('Đã lưu kế hoạch bài dạy lên Firestore.');
        return;
      } catch {
        notify('Không lưu được lên máy chủ, đã lưu tạm cục bộ.');
      }
    }
    const localPlan: LessonPlanRecord = {
      ...plan,
      id: `local-plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ownerId: 'demo',
      updatedAtLabel: new Date().toLocaleTimeString('vi-VN'),
    };
    setLessonPlans((prev) => [localPlan, ...prev]);
    notify('Đã lưu kế hoạch bài dạy vào danh sách.');
  };

  const handleDeletePlan = async (planId: string) => {
    if (firebaseUser && profile?.role === 'teacher' && !planId.startsWith('demo-') && !planId.startsWith('local-')) {
      try {
        await deleteLessonPlan(firebaseUser.uid, planId);
      } catch {
        notify('Chưa xóa được giáo án trên máy chủ.');
        return;
      }
    }
    setLessonPlans((prev) => prev.filter((p) => p.id !== planId));
    notify('Đã xóa kế hoạch bài dạy.');
  };

  const handleSaveExamItem = async (
    item: Omit<ExamBankItemRecord, 'id' | 'ownerId'>
  ) => {
    if (firebaseUser && profile?.role === 'teacher') {
      try {
        const saved = await saveExamBankItem(firebaseUser.uid, item);
        setExamItems((prev) => [saved, ...prev]);
        notify('Đã thêm câu hỏi vào ngân hàng và trộn lại đề.');
        return;
      } catch {
        notify('Không lưu được câu hỏi lên máy chủ, đã thêm tạm cục bộ.');
      }
    }
    const localItem: ExamBankItemRecord = {
      ...item,
      id: `local-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ownerId: 'demo',
    };
    setExamItems((prev) => [localItem, ...prev]);
    notify('Đã thêm câu hỏi và trộn lại các mã đề.');
  };

  const handleUpdateGrade = async (grade: number) => {
    setSelectedGrade(grade);
    if (firebaseUser && profile) {
      setProfile({ ...profile, preferredGrade: grade });
      try {
        await updatePreferredGrade(firebaseUser.uid, profile.displayName, grade);
        notify(`Đã cập nhật khối lớp mặc định: Lớp ${grade}.`);
      } catch {
        notify('Chưa đồng bộ được khối lớp.');
      }
    } else if (demoProfile) {
      setDemoProfile({ ...demoProfile, preferredGrade: grade });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc] dark:bg-[#0f172a] text-slate-900 dark:text-slate-100">
      <Header
        isAuthenticated={!!firebaseUser}
        isDemoMode={isDemoMode && !!demoProfile}
        profile={activeProfile}
        userDisplayName={activeProfile?.displayName || firebaseUser?.displayName || null}
        inDashboard={inDashboard}
        onNavigateSection={handleNavigateSection}
        onPrimaryAuthAction={() => void handleHeaderPrimaryAction()}
      />

      {inDashboard && activeProfile ? (
        <RoleDashboard
          profile={activeProfile}
          isDemoMode={!firebaseUser}
          attempts={attempts}
          lessonPlans={lessonPlans}
          onBackHome={(target) => handleNavigateSection(target || 'home')}
          onUpdateGrade={(g) => void handleUpdateGrade(g)}
        />
      ) : (
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 md:px-6">
          <HeroAndGrades
            selectedGrade={selectedGrade}
            onSelectGrade={setSelectedGrade}
            onStartGoogle={() => void handleGoogleSignIn()}
            onStartDemo={handleStartDemo}
            onJumpSection={handleNavigateSection}
            isDark={isDark}
            onToggleTheme={() => setIsDark((d) => !d)}
            isSignedInOrDemo={!!activeProfile}
          />
          <CodingLabSection />
          <ExamStationSection
            attempts={attempts}
            onRecordAttempt={(att) => void handleRecordAttempt(att)}
            onNotify={notify}
          />
          <KnowledgeArenaSection />
          <InteractiveClassSection onNotify={notify} />
          <TeacherWorkbenchSection
            profile={activeProfile}
            isDemoMode={!firebaseUser}
            lessonPlans={lessonPlans}
            examItems={examItems}
            onSaveLessonPlan={handleSavePlan}
            onDeleteLessonPlan={handleDeletePlan}
            onSaveExamItem={handleSaveExamItem}
            onRequestGoogleSignIn={() => void handleGoogleSignIn()}
            onNotify={notify}
          />
        </main>
      )}

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-12">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-10 grid md:grid-cols-3 gap-8 text-sm">
          <div>
            <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Tri Thức Số
            </p>
            <p className="mt-2 text-slate-600 dark:text-slate-300 leading-relaxed">
              Để mỗi học sinh tự tin khám phá từ lớp 1 đến lớp 12 và mỗi thầy cô có thêm thời gian đồng hành cùng học trò.
            </p>
          </div>
          <div>
            <p className="font-display font-bold text-slate-900 dark:text-white">
              Không gian thực hành
            </p>
            <ul className="mt-2 space-y-1.5 text-slate-600 dark:text-slate-300">
              <li>
                <button
                  type="button"
                  onClick={() => handleNavigateSection('code')}
                  className="hover:underline"
                >
                  Câu lạc bộ lập trình HTML · Python · C++
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleNavigateSection('play')}
                  className="hover:underline"
                >
                  Đấu trường Thử thách tri thức
                </button>
              </li>
            </ul>
          </div>
          <div>
            <p className="font-display font-bold text-slate-900 dark:text-white">
              Dành cho lớp học
            </p>
            <ul className="mt-2 space-y-1.5 text-slate-600 dark:text-slate-300">
              <li>
                <button
                  type="button"
                  onClick={() => handleNavigateSection('teacher')}
                  className="hover:underline"
                >
                  Soạn giáo án & Trộn mã đề
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleNavigateSection('class')}
                  className="hover:underline"
                >
                  Bảng tương tác & Vòng quay vinh danh
                </button>
              </li>
            </ul>
          </div>
        </div>
      </footer>

      <OnboardingDialog
        open={showOnboarding}
        defaultGrade={selectedGrade}
        userName={firebaseUser?.displayName || 'Bạn'}
        submitting={savingRole}
        onSubmitRole={(role, grade) => void handleSubmitRole(role, grade)}
        onCancel={!firebaseUser ? () => setShowOnboarding(false) : undefined}
      />

      {toastMsg && (
        <div
          id="toast"
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 max-w-sm rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 text-sm font-semibold shadow-lg flex items-center gap-3"
        >
          <span>{toastMsg}</span>
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => setToastMsg(null)}
            className="text-xs opacity-75 hover:opacity-100 px-1"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
