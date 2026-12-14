import { useEffect, useRef, useState } from 'react';
import type { UserRole } from '../firebase';

interface OnboardingDialogProps {
  open: boolean;
  defaultGrade: number;
  userName: string;
  submitting: boolean;
  onSubmitRole: (role: UserRole, grade: number) => void;
  onCancel?: () => void;
}

export function OnboardingDialog({
  open,
  defaultGrade,
  userName,
  submitting,
  onSubmitRole,
  onCancel,
}: OnboardingDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [role, setRole] = useState<UserRole>('student');
  const [grade, setGrade] = useState<number>(defaultGrade);

  useEffect(() => {
    setGrade(defaultGrade);
  }, [defaultGrade]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      id="onboard"
      onCancel={(e) => {
        if (!onCancel) {
          e.preventDefault();
        } else {
          onCancel();
        }
      }}
      className="m-auto rounded-2xl p-6 w-[min(92vw,30rem)] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 shadow-xl backdrop:bg-slate-950/60"
    >
      <form
        id="roleForm"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmitRole(role, grade);
        }}
        className="space-y-4"
      >
        <div>
          <h2 className="font-display text-2xl font-bold">Bạn là ai?</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Chào {userName}, hãy chọn vai trò để cá nhân hóa bảng điều khiển của bạn.
          </p>
        </div>

        <label className="flex items-start gap-3 border border-slate-200 dark:border-slate-700 rounded-xl p-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60">
          <input
            type="radio"
            name="role"
            value="teacher"
            checked={role === 'teacher'}
            onChange={() => setRole('teacher')}
            className="mt-1"
          />
          <span>
            <strong className="block font-semibold">Tôi là Giáo viên</strong>
            <span className="text-sm text-slate-600 dark:text-slate-300">
              Soạn kế hoạch bài dạy, trộn mã đề và quản lý kho học liệu.
            </span>
          </span>
        </label>

        <label className="flex items-start gap-3 border border-slate-200 dark:border-slate-700 rounded-xl p-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60">
          <input
            type="radio"
            name="role"
            value="student"
            checked={role === 'student'}
            onChange={() => setRole('student')}
            className="mt-1"
          />
          <span>
            <strong className="block font-semibold">Tôi là Học sinh</strong>
            <span className="text-sm text-slate-600 dark:text-slate-300">
              Thực hành lập trình, làm bài khảo thí và thi đua từ lớp 1 đến 12.
            </span>
          </span>
        </label>

        <div>
          <label htmlFor="onboard-grade" className="block text-sm font-medium mb-1">
            Khối lớp quan tâm
          </label>
          <select
            id="onboard-grade"
            value={grade}
            onChange={(e) => setGrade(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
              <option key={g} value={g}>
                Lớp {g}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-[#c93d20] hover:bg-[#b2341a] disabled:opacity-60 text-white font-semibold py-3 text-sm transition-colors"
        >
          {submitting ? 'Đang lưu hồ sơ...' : 'Xác nhận vai trò'}
        </button>
      </form>
    </dialog>
  );
}
