import type { MatrixRow, QuizQuestion } from '../utils/examTools';

export interface GradeInfo {
  grade: number;
  levelLabel: 'Tiểu học' | 'THCS' | 'THPT';
  summary: string;
  subjects: string[];
  recommendedLab: string;
  sampleGoal: string;
}

export const GRADES: GradeInfo[] = Array.from({ length: 12 }, (_, idx) => {
  const grade = idx + 1;
  if (grade <= 5) {
    return {
      grade,
      levelLabel: 'Tiểu học',
      summary: `Lớp ${grade}: Toán, Tiếng Việt và làm quen tư duy máy tính qua trò chơi trực quan.`,
      subjects: ['Toán học', 'Tiếng Việt', 'Tin học & Công nghệ', 'Tiếng Anh'],
      recommendedLab: 'HTML/CSS Web Craft — Thiệp màu sắc',
      sampleGoal: 'Hoàn thành 1 bài luyện tập 5 câu và thử viết thẻ tiêu đề đầu tiên.',
    };
  }
  if (grade <= 9) {
    return {
      grade,
      levelLabel: 'THCS',
      summary: `Lớp ${grade}: Củng cố kiến thức nền tảng, thiết kế web HTML/CSS và lập trình Python cơ bản.`,
      subjects: ['Toán học', 'Ngữ văn', 'Khoa học tự nhiên', 'Tin học'],
      recommendedLab: 'Python Explorer — Vòng lặp & Hàm',
      sampleGoal: 'Luyện đề 10 phút theo chủ đề và hoàn thành thử thách Python cơ bản.',
    };
  }
  return {
    grade,
    levelLabel: 'THPT',
    summary: `Lớp ${grade}: Ôn thi theo chuyên đề trọng tâm, thuật toán C/C++ và đề tổng hợp chuẩn cấu trúc.`,
    subjects: ['Toán học', 'Vật lí', 'Hóa học', 'Tin học'],
    recommendedLab: 'C/C++ Logic Lab — Thuật toán & Độ phức tạp',
    sampleGoal: 'Làm đề tổng hợp tính giờ và phân tích thuật toán tìm kiếm nhị phân.',
  };
});

export interface HtmlTemplate {
  id: string;
  label: string;
  code: string;
}

export const HTML_TEMPLATES: HtmlTemplate[] = [
  {
    id: 'greeting',
    label: 'Thiệp chào mừng',
    code: `<div style="font-family: sans-serif; padding: 20px; background: #f0f9ff; border-radius: 14px; border: 1px solid #bae6fd;">
  <h1 style="color: #0369a1; margin: 0 0 8px;">Xin chào Tri Thức Số!</h1>
  <p style="color: #334155; margin: 0;">Hôm nay mình bắt đầu thiết kế trang web đầu tiên từ lớp 1 đến lớp 12.</p>
</div>`,
  },
  {
    id: 'profile',
    label: 'Hồ sơ học tập',
    code: `<section style="font-family: sans-serif; padding: 18px; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px;">
  <h2 style="margin: 0 0 6px; color: #0f172a;">Góc học tập của Minh</h2>
  <p style="color: #475569; margin: 0 0 12px;">Mục tiêu tuần này: Hoàn thành 3 bài Python và ôn Toán hình học.</p>
  <ul style="margin: 0; padding-left: 18px; color: #0b7a6c;">
    <li>Toán học · Đã xong 4/5 chuyên đề</li>
    <li>Tin học · Đang thực hành HTML & CSS</li>
  </ul>
</section>`,
  },
  {
    id: 'timetable',
    label: 'Thời khóa biểu',
    code: `<table style="width: 100%; border-collapse: collapse; font-family: sans-serif; font-size: 14px;">
  <tr style="background: #1e293b; color: white;">
    <th style="padding: 8px; text-align: left;">Buổi</th>
    <th style="padding: 8px; text-align: left;">Môn học</th>
    <th style="padding: 8px; text-align: left;">Thời lượng</th>
  </tr>
  <tr style="border-bottom: 1px solid #e2e8f0;">
    <td style="padding: 8px;">Sáng</td>
    <td style="padding: 8px;">Toán đại số</td>
    <td style="padding: 8px;">45 phút</td>
  </tr>
  <tr>
    <td style="padding: 8px;">Chiều</td>
    <td style="padding: 8px;">Lập trình Python</td>
    <td style="padding: 8px;">60 phút</td>
  </tr>
</table>`,
  },
];

export interface PythonChallenge {
  id: string;
  title: string;
  gradeHint: string;
  description: string;
  starterCode: string;
  expectedOutput: string;
}

export const PYTHON_CHALLENGES: PythonChallenge[] = [
  {
    id: 'even_sum',
    title: 'Tổng số chẵn từ 1 đến 10',
    gradeHint: 'Lớp 6–8 · Vòng lặp for',
    description: 'Tính tổng các số chẵn từ 1 đến 10 và in đúng kết quả bằng print().',
    starterCode: `tong = 0
for i in range(1, 11):
  if i % 2 == 0:
    tong += i
print(tong)`,
    expectedOutput: '30',
  },
  {
    id: 'rect_area',
    title: 'Hàm tính chu vi hình chữ nhật',
    gradeHint: 'Lớp 8–10 · Hàm def',
    description: 'Viết hàm chu_vi(dai, rong) trả về (dai + rong) * 2 và in kết quả với dai=8, rong=5.',
    starterCode: `def chu_vi(dai, rong):
  return (dai + rong) * 2

kq = chu_vi(8, 5)
print(f"Chu vi: {kq}")`,
    expectedOutput: 'Chu vi: 26',
  },
  {
    id: 'list_stats',
    title: 'Thống kê điểm kiểm tra',
    gradeHint: 'Lớp 10–11 · Danh sách',
    description: 'Tính điểm cao nhất và trung bình cộng của danh sách [7, 8, 9, 8].',
    starterCode: `diem = [7, 8, 9, 8]
cao_nhat = max(diem)
tb = sum(diem) / len(diem)
print("Cao nhat:", cao_nhat)
print("Trung binh:", tb)`,
    expectedOutput: 'Cao nhat: 9\nTrung binh: 8',
  },
];

export interface CppAlgorithmPreset {
  id: 'sum_n' | 'prime_check' | 'binary_search';
  title: string;
  complexity: string;
  description: string;
  defaultInput: number;
  inputLabel: string;
  code: string;
}

export const CPP_ALGORITHMS: CppAlgorithmPreset[] = [
  {
    id: 'sum_n',
    title: 'Tổng dãy số 1..N',
    complexity: 'O(N)',
    description: 'Duyệt vòng lặp for từ 1 đến N và cộng dồn vào biến tổng s.',
    defaultInput: 10,
    inputLabel: 'Giá trị N',
    code: `#include <iostream>
using namespace std;

int main() {
    int n = 10, s = 0;
    for (int i = 1; i <= n; i++) {
        s += i;
    }
    cout << "Tong tu 1 den " << n << " la: " << s;
    return 0;
}`,
  },
  {
    id: 'prime_check',
    title: 'Kiểm tra số nguyên tố',
    complexity: 'O(√N)',
    description: 'Thử chia N cho các ước từ 2 đến căn bậc hai của N để kết luận tính nguyên tố.',
    defaultInput: 29,
    inputLabel: 'Số cần kiểm tra N',
    code: `#include <iostream>
using namespace std;

int main() {
    int n = 29;
    bool isPrime = n >= 2;
    for (int i = 2; i * i <= n; i++) {
        if (n % i == 0) {
            isPrime = false;
            break;
        }
    }
    cout << (isPrime ? "La so nguyen to" : "Khong phai so nguyen to");
    return 0;
}`,
  },
  {
    id: 'binary_search',
    title: 'Tìm kiếm nhị phân',
    complexity: 'O(log N)',
    description: 'Chia đôi đoạn [l, r] trên mảng tăng dần [2, 5, 8, 12, 16, 23, 38, 56, 72, 91].',
    defaultInput: 23,
    inputLabel: 'Giá trị x cần tìm',
    code: `#include <iostream>
using namespace std;

int binarySearch(int a[], int n, int x) {
    int l = 0, r = n - 1;
    while (l <= r) {
        int mid = (l + r) / 2;
        if (a[mid] == x) return mid;
        if (a[mid] < x) l = mid + 1;
        else r = mid - 1;
    }
    return -1;
}`,
  },
];

export interface QuizPack {
  id: string;
  title: string;
  subject: string;
  grade: number;
  durationMinutes: number;
  questions: QuizQuestion[];
}

export const QUIZ_PACKS: QuizPack[] = [
  {
    id: 'math-primary-5',
    title: 'Toán tư duy & Phân số',
    subject: 'Toán học',
    grade: 5,
    durationMinutes: 8,
    questions: [
      {
        id: 'm5-1',
        prompt: 'Phân số nào bằng với phân số 3/4?',
        options: ['6/12', '9/12', '12/15', '15/24'],
        correctIndex: 1,
        explanation: 'Nhân cả tử và mẫu của 3/4 với 3 ta được 9/12.',
        level: 'nhan_biet',
      },
      {
        id: 'm5-2',
        prompt: 'Một hình chữ nhật có chiều dài 12 cm và chiều rộng 7 cm. Chu vi hình chữ nhật đó là bao nhiêu?',
        options: ['19 cm', '38 cm', '84 cm', '24 cm'],
        correctIndex: 1,
        explanation: 'Chu vi = (12 + 7) × 2 = 38 cm.',
        level: 'thong_hieu',
      },
      {
        id: 'm5-3',
        prompt: 'Số thập phân gồm 4 đơn vị, 5 phần trăm được viết là:',
        options: ['4,5', '4,05', '4,005', '0,45'],
        correctIndex: 1,
        explanation: '5 phần trăm ở hàng phần trăm nên phần mười là 0: 4,05.',
        level: 'nhan_biet',
      },
      {
        id: 'm5-4',
        prompt: 'Một ô tô đi quãng đường 135 km trong 3 giờ. Vận tốc của ô tô là:',
        options: ['40 km/giờ', '45 km/giờ', '50 km/giờ', '55 km/giờ'],
        correctIndex: 1,
        explanation: 'Vận tốc = Quãng đường / Thời gian = 135 / 3 = 45 km/giờ.',
        level: 'van_dung',
      },
    ],
  },
  {
    id: 'info-sec-8',
    title: 'Tin học & Thuật toán cơ bản',
    subject: 'Tin học',
    grade: 8,
    durationMinutes: 10,
    questions: [
      {
        id: 'i8-1',
        prompt: 'Trong HTML, thẻ nào dùng để tạo tiêu đề lớn nhất trên trang web?',
        options: ['<head>', '<h6>', '<h1>', '<title>'],
        correctIndex: 2,
        explanation: 'Thẻ <h1> biểu diễn tiêu đề cấp 1 có kích thước và trọng số lớn nhất.',
        level: 'nhan_biet',
      },
      {
        id: 'i8-2',
        prompt: 'Kết quả của phép toán 17 // 5 trong Python là bao nhiêu?',
        options: ['3.4', '3', '2', '4'],
        correctIndex: 1,
        explanation: 'Toán tử // chia lấy phần nguyên, 17 chia 5 được 3 dư 2.',
        level: 'thong_hieu',
      },
      {
        id: 'i8-3',
        prompt: 'Vòng lặp for i in range(2, 9, 2) sẽ lặp qua các giá trị nào?',
        options: ['2, 4, 6, 8', '2, 3, 4, 5, 6, 7, 8', '2, 4, 6, 8, 10', '0, 2, 4, 6, 8'],
        correctIndex: 0,
        explanation: 'range(2, 9, 2) bắt đầu từ 2, bước nhảy 2 và dừng trước 9.',
        level: 'thong_hieu',
      },
      {
        id: 'i8-4',
        prompt: 'Cấu trúc dữ liệu nào thích hợp để áp dụng tìm kiếm nhị phân?',
        options: [
          'Danh sách ngẫu nhiên chưa sắp xếp',
          'Danh sách đã được sắp xếp theo thứ tự',
          'Chỉ dùng cho chuỗi ký tự',
          'Danh sách có độ dài lẻ',
        ],
        correctIndex: 1,
        explanation: 'Tìm kiếm nhị phân chỉ đúng khi dãy đã được sắp xếp tăng hoặc giảm dần.',
        level: 'van_dung',
      },
    ],
  },
  {
    id: 'math-high-11',
    title: 'Giải tích & Tổ hợp THPT',
    subject: 'Toán học',
    grade: 11,
    durationMinutes: 12,
    questions: [
      {
        id: 'm11-1',
        prompt: 'Đạo hàm của hàm số f(x) = x³ - 3x² + 2 tại điểm x = 1 là:',
        options: ['0', '-3', '3', '1'],
        correctIndex: 1,
        explanation: "f'(x) = 3x² - 6x, thay x = 1 ta được f'(1) = 3 - 6 = -3.",
        level: 'thong_hieu',
      },
      {
        id: 'm11-2',
        prompt: 'Có bao nhiêu cách chọn 2 học sinh từ một tổ gồm 6 học sinh?',
        options: ['12', '15', '30', '36'],
        correctIndex: 1,
        explanation: 'Số tổ hợp chập 2 của 6 phần tử là C(6,2) = 6×5/2 = 15.',
        level: 'nhan_biet',
      },
      {
        id: 'm11-3',
        prompt: 'Giới hạn lim (2n + 1)/(n + 3) khi n tiến ra vô cực bằng:',
        options: ['0', '1/3', '2', '3'],
        correctIndex: 2,
        explanation: 'Chia cả tử và mẫu cho n, giới hạn bằng 2/1 = 2.',
        level: 'thong_hieu',
      },
      {
        id: 'm11-4',
        prompt: 'Cho cấp số cộng (uₙ) có u₁ = 3 và công sai d = 4. Giá trị u₅ bằng:',
        options: ['15', '19', '23', '20'],
        correctIndex: 1,
        explanation: 'u₅ = u₁ + 4d = 3 + 4×4 = 19.',
        level: 'van_dung',
      },
    ],
  },
];

export interface PdfWorksheet {
  id: string;
  title: string;
  grade: number;
  subject: string;
  items: {
    number: number;
    question: string;
    choices: [string, string, string, string];
    correctIndex: number;
  }[];
}

export const SAMPLE_PDF_WORKSHEET: PdfWorksheet = {
  id: 'ws-toan-tin-9',
  title: 'Phiếu bài tập tổng hợp · Toán & Tư duy thuật toán',
  grade: 9,
  subject: 'Toán · Tin học',
  items: [
    {
      number: 1,
      question: 'Phương trình x² - 5x + 6 = 0 có tập nghiệm là:',
      choices: ['{1; 6}', '{2; 3}', '{-2; -3}', '{-1; 6}'],
      correctIndex: 1,
    },
    {
      number: 2,
      question: 'Số lượng bit trong 1 Byte bằng:',
      choices: ['4 bit', '8 bit', '16 bit', '32 bit'],
      correctIndex: 1,
    },
    {
      number: 3,
      question: 'Hàm số y = 2x - 4 cắt trục hoành tại điểm có hoành độ bằng:',
      choices: ['-4', '2', '-2', '4'],
      correctIndex: 1,
    },
    {
      number: 4,
      question: 'Biểu thức √(49) + √(16) có giá trị bằng:',
      choices: ['11', '13', '65', '9'],
      correctIndex: 0,
    },
  ],
};

export interface ArenaQuestion {
  id: string;
  category: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  points: number;
}

export const ARENA_QUESTIONS: ArenaQuestion[] = [
  {
    id: 'ar-1',
    category: 'Toán học',
    prompt: 'Tổng số đo ba góc trong một tam giác phẳng luôn bằng:',
    options: ['90°', '180°', '270°', '360°'],
    correctIndex: 1,
    points: 100,
  },
  {
    id: 'ar-2',
    category: 'Tin học',
    prompt: 'Giao thức nào dùng để truyền tải siêu văn bản bảo mật trên Web?',
    options: ['FTP', 'SMTP', 'HTTPS', 'ICMP'],
    correctIndex: 2,
    points: 100,
  },
  {
    id: 'ar-3',
    category: 'Khoa học tự nhiên',
    prompt: 'Công thức hóa học của nước tinh khiết là:',
    options: ['CO₂', 'H₂O', 'NaCl', 'O₂'],
    correctIndex: 1,
    points: 100,
  },
  {
    id: 'ar-4',
    category: 'Lịch sử & Địa lí',
    prompt: 'Đỉnh núi cao nhất Việt Nam nằm trên dãy Hoàng Liên Sơn là:',
    options: ['Bạch Mã', 'Ngọc Linh', 'Fansipan', 'Langbiang'],
    correctIndex: 2,
    points: 150,
  },
  {
    id: 'ar-5',
    category: 'Tư duy logic',
    prompt: 'Số tiếp theo trong dãy Fibonacci 1, 1, 2, 3, 5, 8, ... là:',
    options: ['11', '12', '13', '15'],
    correctIndex: 2,
    points: 150,
  },
  {
    id: 'ar-6',
    category: 'Vật lí',
    prompt: 'Đơn vị đo cường độ dòng điện trong hệ SI là:',
    options: ['Vôn (V)', 'Ampe (A)', 'Ôm (Ω)', 'Oát (W)'],
    correctIndex: 1,
    points: 150,
  },
];

export const DEFAULT_MATRIX_ROWS: MatrixRow[] = [
  {
    topic: 'Chủ đề 1: Kiến thức nền tảng',
    nhan_biet: 4,
    thong_hieu: 2,
    van_dung: 1,
    van_dung_cao: 0,
    pointsPerQuestion: 0.5,
  },
  {
    topic: 'Chủ đề 2: Tư duy & Thực hành',
    nhan_biet: 2,
    thong_hieu: 3,
    van_dung: 2,
    van_dung_cao: 1,
    pointsPerQuestion: 0.5,
  },
  {
    topic: 'Chủ đề 3: Giải quyết vấn đề',
    nhan_biet: 0,
    thong_hieu: 2,
    van_dung: 2,
    van_dung_cao: 1,
    pointsPerQuestion: 0.5,
  },
];

export interface OpenResource {
  id: string;
  title: string;
  gradeRange: string;
  subject: string;
  format: string;
  summary: string;
  content: string;
}

export const OPEN_RESOURCES: OpenResource[] = [
  {
    id: 'res-1',
    title: 'Bộ bài giảng Tỉ số & Phần trăm trực quan',
    gradeRange: 'Lớp 5–6',
    subject: 'Toán học',
    format: 'Giáo án mẫu · 2 tiết',
    summary: 'Kịch bản hoạt động nhóm giúp học sinh chuyển đổi nhanh giữa phân số, số thập phân và tỉ lệ phần trăm.',
    content:
      'Hoạt động 1: Khởi động với tình huống chia bánh theo phần trăm.\nHoạt động 2: Lập bảng quy đổi 1/2 = 0,5 = 50%.\nHoạt động 3: Thực hành tính giảm giá sản phẩm trong siêu thị.',
  },
  {
    id: 'res-2',
    title: 'Chuyên đề Thuật toán Sắp xếp & Tìm kiếm',
    gradeRange: 'Lớp 10–11',
    subject: 'Tin học',
    format: 'Tài liệu + Mã nguồn Python/C++',
    summary: 'Minh họa từng bước sắp xếp nổi bọt, sắp xếp chọn và tìm kiếm nhị phân kèm bài tập tự luyện.',
    content:
      'Mục tiêu: Phân biệt độ phức tạp O(n²) và O(n log n).\nBài tập mẫu: Đếm số lần hoán đổi và tìm chỉ số phần tử đầu tiên lớn hơn hoặc bằng X.',
  },
  {
    id: 'res-3',
    title: 'Phiếu hướng dẫn Thí nghiệm Áp suất chất lỏng',
    gradeRange: 'Lớp 8',
    subject: 'Khoa học tự nhiên',
    format: 'Phiếu học tập',
    summary: 'Quy trình quan sát cột nước theo độ sâu và câu hỏi thảo luận theo nhóm 4 học sinh.',
    content:
      'Công thức trọng tâm: p = d × h.\nNhiệm vụ nhóm: Ghi lại độ lệch mực chất lỏng tại 3 mức độ sâu 5cm, 10cm, 15cm và rút ra nhận xét.',
  },
];
