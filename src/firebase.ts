import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export type UserRole = 'teacher' | 'student';

export interface UserProfile {
  uid: string;
  role: UserRole;
  displayName: string;
  email: string;
  teacherVerified: boolean;
  preferredGrade: number;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface ExamAttemptRecord {
  id: string;
  ownerId: string;
  quizId: string;
  quizTitle: string;
  subject: string;
  grade: number;
  score: number;
  total: number;
  durationSeconds: number;
  createdAtLabel: string;
}

export interface LessonPlanRecord {
  id: string;
  ownerId: string;
  title: string;
  subject: string;
  grade: number;
  objectives: string;
  materials: string;
  activities: string;
  updatedAtLabel: string;
}

export interface ExamBankItemRecord {
  id: string;
  ownerId: string;
  subject: string;
  grade: number;
  level: 'nhan_biet' | 'thong_hieu' | 'van_dung' | 'van_dung_cao';
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
}

const sanitizeId = (val: string, maxLen = 128): string =>
  val.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen) || 'item';

const clampInt = (val: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Math.round(val)));

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserProfile(input: {
  uid: string;
  role: UserRole;
  displayName: string;
  email: string;
  preferredGrade: number;
}): Promise<UserProfile> {
  const path = `users/${input.uid}`;
  const payload = {
    uid: sanitizeId(input.uid, 128),
    role: input.role,
    displayName: (input.displayName || 'Thành viên').trim().slice(0, 100),
    email: (input.email || '').trim().slice(0, 160),
    teacherVerified: false,
    preferredGrade: clampInt(input.preferredGrade, 1, 12),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', input.uid), payload);
    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePreferredGrade(uid: string, displayName: string, grade: number): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: (displayName || 'Thành viên').trim().slice(0, 100),
      preferredGrade: clampInt(grade, 1, 12),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listExamAttempts(uid: string): Promise<ExamAttemptRecord[]> {
  const path = `users/${uid}/examAttempts`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt as Timestamp | undefined;
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        quizId: String(data.quizId || ''),
        quizTitle: String(data.quizTitle || ''),
        subject: String(data.subject || ''),
        grade: Number(data.grade || 1),
        score: Number(data.score || 0),
        total: Number(data.total || 1),
        durationSeconds: Number(data.durationSeconds || 0),
        createdAtLabel: ts?.toDate ? ts.toDate().toLocaleString('vi-VN') : 'Vừa xong',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveExamAttempt(
  uid: string,
  attempt: Omit<ExamAttemptRecord, 'id' | 'ownerId' | 'createdAtLabel'>
): Promise<ExamAttemptRecord> {
  const path = `users/${uid}/examAttempts`;
  const total = clampInt(attempt.total, 1, 200);
  const score = Math.min(total, Math.max(0, Number(attempt.score)));
  const payload = {
    ownerId: uid,
    quizId: sanitizeId(attempt.quizId, 64),
    quizTitle: attempt.quizTitle.trim().slice(0, 140) || 'Bài luyện tập',
    subject: attempt.subject.trim().slice(0, 60) || 'Tổng hợp',
    grade: clampInt(attempt.grade, 1, 12),
    score,
    total,
    durationSeconds: clampInt(attempt.durationSeconds, 0, 14400),
    createdAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, path), payload);
    return {
      id: ref.id,
      ownerId: uid,
      quizId: payload.quizId,
      quizTitle: payload.quizTitle,
      subject: payload.subject,
      grade: payload.grade,
      score: payload.score,
      total: payload.total,
      durationSeconds: payload.durationSeconds,
      createdAtLabel: new Date().toLocaleString('vi-VN'),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listLessonPlans(uid: string): Promise<LessonPlanRecord[]> {
  const path = `users/${uid}/lessonPlans`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.updatedAt as Timestamp | undefined;
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        title: String(data.title || ''),
        subject: String(data.subject || ''),
        grade: Number(data.grade || 6),
        objectives: String(data.objectives || ''),
        materials: String(data.materials || ''),
        activities: String(data.activities || ''),
        updatedAtLabel: ts?.toDate ? ts.toDate().toLocaleString('vi-VN') : 'Vừa lưu',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveLessonPlan(
  uid: string,
  plan: Omit<LessonPlanRecord, 'id' | 'ownerId' | 'updatedAtLabel'>
): Promise<LessonPlanRecord> {
  const path = `users/${uid}/lessonPlans`;
  const payload = {
    ownerId: uid,
    title: plan.title.trim().slice(0, 160) || 'Kế hoạch bài dạy mới',
    subject: plan.subject.trim().slice(0, 60) || 'Tin học',
    grade: clampInt(plan.grade, 1, 12),
    objectives: plan.objectives.slice(0, 1500),
    materials: plan.materials.slice(0, 800),
    activities: plan.activities.slice(0, 4000),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, path), payload);
    return {
      id: ref.id,
      ownerId: uid,
      title: payload.title,
      subject: payload.subject,
      grade: payload.grade,
      objectives: payload.objectives,
      materials: payload.materials,
      activities: payload.activities,
      updatedAtLabel: new Date().toLocaleString('vi-VN'),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteLessonPlan(uid: string, planId: string): Promise<void> {
  const path = `users/${uid}/lessonPlans/${planId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'lessonPlans', planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listExamBankItems(uid: string): Promise<ExamBankItemRecord[]> {
  const path = `users/${uid}/examItems`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const opts = Array.isArray(data.options) ? data.options : ['', '', '', ''];
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        subject: String(data.subject || 'Tin học'),
        grade: Number(data.grade || 6),
        level: (data.level || 'nhan_biet') as ExamBankItemRecord['level'],
        prompt: String(data.prompt || ''),
        options: [
          String(opts[0] || ''),
          String(opts[1] || ''),
          String(opts[2] || ''),
          String(opts[3] || ''),
        ],
        correctIndex: clampInt(Number(data.correctIndex || 0), 0, 3),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveExamBankItem(
  uid: string,
  item: Omit<ExamBankItemRecord, 'id' | 'ownerId'>
): Promise<ExamBankItemRecord> {
  const path = `users/${uid}/examItems`;
  const options: [string, string, string, string] = [
    (item.options[0] || 'Phương án A').trim().slice(0, 240),
    (item.options[1] || 'Phương án B').trim().slice(0, 240),
    (item.options[2] || 'Phương án C').trim().slice(0, 240),
    (item.options[3] || 'Phương án D').trim().slice(0, 240),
  ];
  const payload = {
    ownerId: uid,
    subject: item.subject.trim().slice(0, 60) || 'Tin học',
    grade: clampInt(item.grade, 1, 12),
    level: item.level,
    prompt: item.prompt.trim().slice(0, 800),
    options,
    correctIndex: clampInt(item.correctIndex, 0, 3),
    createdAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, path), payload);
    return {
      id: ref.id,
      ownerId: uid,
      subject: payload.subject,
      grade: payload.grade,
      level: payload.level,
      prompt: payload.prompt,
      options: payload.options,
      correctIndex: payload.correctIndex,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
