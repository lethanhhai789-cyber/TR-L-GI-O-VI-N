import type { UserProfile } from '../firebase';

interface HeaderProps {
  isAuthenticated: boolean;
  isDemoMode: boolean;
  profile: UserProfile | null;
  userDisplayName: string | null;
  inDashboard: boolean;
  onNavigateSection: (sectionId: string) => void;
  onPrimaryAuthAction: () => void;
}

const NAV_LINKS = [
  { id: 'home', label: 'Trang chủ' },
  { id: 'code', label: 'Lập trình' },
  { id: 'exam', label: 'Khảo thí' },
  { id: 'play', label: 'Thử thách' },
  { id: 'teacher', label: 'Thầy cô' },
];

export function Header({
  isAuthenticated,
  isDemoMode,
  profile,
  userDisplayName,
  inDashboard,
  onNavigateSection,
  onPrimaryAuthAction,
}: HeaderProps) {
  const ctaLabel = isAuthenticated
    ? inDashboard
      ? 'Đăng xuất'
      : profile
        ? 'Bảng điều khiển'
        : 'Chọn vai trò'
    : isDemoMode
      ? inDashboard
        ? 'Thoát dùng thử'
        : 'Bảng dùng thử'
      : 'Đăng nhập Google';

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
      <div className="max-w-6xl mx-auto px-4 md:px-6 h-14 flex items-center justify-between gap-4 md:gap-8">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            onNavigateSection('home');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          Tri Thức Số
        </a>

        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.id}
              href={`#${link.id}`}
              onClick={(e) => {
                e.preventDefault();
                onNavigateSection(link.id);
              }}
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 min-w-0">
          {userDisplayName && (
            <span
              data-testid="header-user-name"
              title={userDisplayName}
              className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 max-w-[115px] sm:max-w-[180px] truncate"
            >
              {userDisplayName}
            </span>
          )}
          <button
            type="button"
            id="auth"
            onClick={onPrimaryAuthAction}
            className="px-3.5 sm:px-4 py-2 rounded-lg bg-[#c93d20] hover:bg-[#b2341a] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            {ctaLabel}
          </button>
        </div>
      </div>
    </header>
  );
}
