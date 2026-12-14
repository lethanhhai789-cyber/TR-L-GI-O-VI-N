export interface PythonRunResult {
  stdout: string[];
  error: string | null;
  stepsExecuted: number;
  variables: Record<string, string>;
}

type PyVal = number | string | boolean | PyVal[];

interface ExecContext {
  vars: Record<string, PyVal>;
  funcs: Record<string, { params: string[]; body: CodeLine[] }>;
  stdout: string[];
  steps: number;
  maxSteps: number;
}

interface CodeLine {
  indent: number;
  raw: string;
  lineNo: number;
}

function formatPyVal(val: PyVal): string {
  if (Array.isArray(val)) {
    return `[${val.map((item) => (typeof item === 'string' ? `'${item}'` : formatPyVal(item))).join(', ')}]`;
  }
  if (typeof val === 'boolean') return val ? 'True' : 'False';
  return String(val);
}

function splitTopLevel(expr: string, sep: string): string[] {
  const parts: string[] = [];
  let depthParen = 0;
  let depthBracket = 0;
  let quote: string | null = null;
  let current = '';

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (quote) {
      current += ch;
      if (ch === quote && expr[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(') depthParen++;
    else if (ch === ')') depthParen--;
    else if (ch === '[') depthBracket++;
    else if (ch === ']') depthBracket--;

    if (
      depthParen === 0 &&
      depthBracket === 0 &&
      expr.slice(i, i + sep.length) === sep
    ) {
      parts.push(current.trim());
      current = '';
      i += sep.length - 1;
      continue;
    }
    current += ch;
  }
  if (current.trim().length > 0 || parts.length > 0) {
    parts.push(current.trim());
  }
  return parts;
}

function evalExpr(rawExpr: string, ctx: ExecContext): PyVal {
  const expr = rawExpr.trim();
  if (!expr) throw new Error('Biểu thức trống');

  // Boolean / Logical operators (lowest precedence: or, and)
  const orParts = splitTopLevel(expr, ' or ');
  if (orParts.length > 1) {
    for (const part of orParts) {
      const val = evalExpr(part, ctx);
      if (Boolean(val)) return true;
    }
    return false;
  }

  const andParts = splitTopLevel(expr, ' and ');
  if (andParts.length > 1) {
    for (const part of andParts) {
      const val = evalExpr(part, ctx);
      if (!Boolean(val)) return false;
    }
    return true;
  }

  if (expr.startsWith('not ')) {
    return !Boolean(evalExpr(expr.slice(4), ctx));
  }

  // Comparisons
  for (const op of ['==', '!=', '>=', '<=', '>', '<']) {
    const cmpParts = splitTopLevel(expr, op);
    if (cmpParts.length === 2 && cmpParts[0] && cmpParts[1]) {
      const l = evalExpr(cmpParts[0], ctx);
      const r = evalExpr(cmpParts[1], ctx);
      switch (op) {
        case '==':
          return l === r;
        case '!=':
          return l !== r;
        case '>=':
          return Number(l) >= Number(r);
        case '<=':
          return Number(l) <= Number(r);
        case '>':
          return Number(l) > Number(r);
        case '<':
          return Number(l) < Number(r);
      }
    }
  }

  // Addition / Subtraction (avoid splitting unary or inside brackets)
  const addSubTokens = splitAddSub(expr);
  if (addSubTokens.length > 1) {
    let acc = evalExpr(addSubTokens[0].term, ctx);
    for (let i = 1; i < addSubTokens.length; i++) {
      const right = evalExpr(addSubTokens[i].term, ctx);
      if (addSubTokens[i].op === '+') {
        if (typeof acc === 'string' || typeof right === 'string') {
          acc = `${acc}${right}`;
        } else if (Array.isArray(acc) && Array.isArray(right)) {
          acc = [...acc, ...right];
        } else {
          acc = Number(acc) + Number(right);
        }
      } else {
        acc = Number(acc) - Number(right);
      }
    }
    return acc;
  }

  // Multiplication, Division, Floor Division, Modulo
  const mulTokens = splitMulDiv(expr);
  if (mulTokens.length > 1) {
    let acc = Number(evalExpr(mulTokens[0].term, ctx));
    for (let i = 1; i < mulTokens.length; i++) {
      const right = Number(evalExpr(mulTokens[i].term, ctx));
      if (mulTokens[i].op === '*') acc *= right;
      else if (mulTokens[i].op === '//') {
        if (right === 0) throw new Error('Lỗi chia cho 0');
        acc = Math.floor(acc / right);
      } else if (mulTokens[i].op === '/') {
        if (right === 0) throw new Error('Lỗi chia cho 0');
        acc /= right;
      } else if (mulTokens[i].op === '%') {
        if (right === 0) throw new Error('Lỗi chia lấy dư cho 0');
        acc %= right;
      }
    }
    return acc;
  }

  // Parenthesized expression
  if (expr.startsWith('(') && expr.endsWith(')') && isWrappedPair(expr, '(', ')')) {
    return evalExpr(expr.slice(1, -1), ctx);
  }

  // List literal
  if (expr.startsWith('[') && expr.endsWith(']') && isWrappedPair(expr, '[', ']')) {
    const inner = expr.slice(1, -1).trim();
    if (!inner) return [];
    return splitTopLevel(inner, ',').map((item) => evalExpr(item, ctx));
  }

  // String literal or f-string
  if (
    (expr.startsWith('f"') && expr.endsWith('"')) ||
    (expr.startsWith("f'") && expr.endsWith("'"))
  ) {
    const body = expr.slice(2, -1);
    return body.replace(/\{([^}]+)\}/g, (_, inner) => formatPyVal(evalExpr(inner, ctx)));
  }

  if (
    (expr.startsWith('"') && expr.endsWith('"')) ||
    (expr.startsWith("'") && expr.endsWith("'"))
  ) {
    return expr.slice(1, -1);
  }

  // Booleans / Numbers
  if (expr === 'True') return true;
  if (expr === 'False') return false;
  if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);

  // Indexing: arr[idx]
  const indexMatch = expr.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\[(.+)\]$/);
  if (indexMatch) {
    const target = ctx.vars[indexMatch[1]];
    const idx = Number(evalExpr(indexMatch[2], ctx));
    if (!Array.isArray(target) && typeof target !== 'string') {
      throw new Error(`Không thể truy cập chỉ số của '${indexMatch[1]}'`);
    }
    const resolvedIdx = idx < 0 ? target.length + idx : idx;
    if (resolvedIdx < 0 || resolvedIdx >= target.length) {
      throw new Error(`Chỉ số ${idx} vượt quá giới hạn`);
    }
    return target[resolvedIdx];
  }

  // Function call
  const callMatch = expr.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\((.*)\)$/);
  if (callMatch && isWrappedPair(expr.slice(callMatch[1].length), '(', ')')) {
    const fnName = callMatch[1];
    const argsRaw = callMatch[2].trim();
    const args = argsRaw ? splitTopLevel(argsRaw, ',').map((a) => evalExpr(a, ctx)) : [];
    return callFunction(fnName, args, ctx);
  }

  // Variable lookup
  if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(expr)) {
    if (expr in ctx.vars) return ctx.vars[expr];
    throw new Error(`Biến '${expr}' chưa được khai báo`);
  }

  throw new Error(`Không hiểu biểu thức: ${expr}`);
}

function isWrappedPair(s: string, open: string, close: string): boolean {
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote) {
      if (ch === quote && s[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0 && i < s.length - 1) return false;
    }
  }
  return depth === 0;
}

function splitAddSub(expr: string): { op: '+' | '-'; term: string }[] {
  const result: { op: '+' | '-'; term: string }[] = [];
  let depthParen = 0;
  let depthBracket = 0;
  let quote: string | null = null;
  let start = 0;
  let lastOp: '+' | '-' = '+';

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (quote) {
      if (ch === quote && expr[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(') depthParen++;
    else if (ch === ')') depthParen--;
    else if (ch === '[') depthBracket++;
    else if (ch === ']') depthBracket--;

    if (depthParen === 0 && depthBracket === 0 && (ch === '+' || ch === '-') && i > 0) {
      const prev = expr.slice(0, i).trimEnd();
      const lastChar = prev[prev.length - 1];
      if (lastChar && !['+', '-', '*', '/', '%', '=', '<', '>', '(' , '[' , ','].includes(lastChar)) {
        result.push({ op: lastOp, term: expr.slice(start, i).trim() });
        lastOp = ch;
        start = i + 1;
      }
    }
  }
  result.push({ op: lastOp, term: expr.slice(start).trim() });
  return result;
}

function splitMulDiv(expr: string): { op: '*' | '/' | '//' | '%'; term: string }[] {
  const result: { op: '*' | '/' | '//' | '%'; term: string }[] = [];
  let depthParen = 0;
  let depthBracket = 0;
  let quote: string | null = null;
  let start = 0;
  let lastOp: '*' | '/' | '//' | '%' = '*';

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (quote) {
      if (ch === quote && expr[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(') depthParen++;
    else if (ch === ')') depthParen--;
    else if (ch === '[') depthBracket++;
    else if (ch === ']') depthBracket--;

    if (depthParen === 0 && depthBracket === 0) {
      if (expr.slice(i, i + 2) === '//') {
        result.push({ op: lastOp, term: expr.slice(start, i).trim() });
        lastOp = '//';
        start = i + 2;
        i++;
      } else if (ch === '*' || ch === '/' || ch === '%') {
        result.push({ op: lastOp, term: expr.slice(start, i).trim() });
        lastOp = ch;
        start = i + 1;
      }
    }
  }
  result.push({ op: lastOp, term: expr.slice(start).trim() });
  return result;
}

function callFunction(name: string, args: PyVal[], ctx: ExecContext): PyVal {
  if (name === 'range') {
    let start = 0;
    let stop = 0;
    let step = 1;
    if (args.length === 1) stop = Number(args[0]);
    else if (args.length === 2) {
      start = Number(args[0]);
      stop = Number(args[1]);
    } else if (args.length === 3) {
      start = Number(args[0]);
      stop = Number(args[1]);
      step = Number(args[2]);
    }
    if (step === 0) throw new Error('range() step không thể bằng 0');
    const out: number[] = [];
    for (let v = start; step > 0 ? v < stop : v > stop; v += step) {
      out.push(v);
      if (out.length > 500) break;
    }
    return out;
  }
  if (name === 'len') {
    const target = args[0];
    if (Array.isArray(target) || typeof target === 'string') return target.length;
    throw new Error('len() cần chuỗi hoặc danh sách');
  }
  if (name === 'sum') {
    const target = args[0];
    if (!Array.isArray(target)) throw new Error('sum() cần danh sách số');
    return target.reduce<number>((acc, x) => acc + Number(x), 0);
  }
  if (name === 'max') {
    const arr = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    return Math.max(...arr.map(Number));
  }
  if (name === 'min') {
    const arr = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    return Math.min(...arr.map(Number));
  }
  if (name === 'abs') return Math.abs(Number(args[0]));
  if (name === 'int') return Math.trunc(Number(args[0]));
  if (name === 'float') return Number(args[0]);
  if (name === 'str') return formatPyVal(args[0]);
  if (name === 'round') {
    const digits = args.length > 1 ? Number(args[1]) : 0;
    const factor = Math.pow(10, digits);
    return Math.round(Number(args[0]) * factor) / factor;
  }

  const userFn = ctx.funcs[name];
  if (userFn) {
    const localVars: Record<string, PyVal> = { ...ctx.vars };
    userFn.params.forEach((param, idx) => {
      localVars[param] = args[idx] ?? 0;
    });
    const localCtx: ExecContext = {
      vars: localVars,
      funcs: ctx.funcs,
      stdout: ctx.stdout,
      steps: ctx.steps,
      maxSteps: ctx.maxSteps,
    };
    const res = execBlock(userFn.body, localCtx);
    ctx.steps = localCtx.steps;
    return res.returned ? res.returnValue : 0;
  }

  throw new Error(`Hàm '${name}' chưa được hỗ trợ`);
}

function collectBlock(lines: CodeLine[], startIdx: number, parentIndent: number): { block: CodeLine[]; nextIdx: number } {
  const block: CodeLine[] = [];
  let i = startIdx;
  while (i < lines.length) {
    if (lines[i].indent <= parentIndent) break;
    block.push(lines[i]);
    i++;
  }
  return { block, nextIdx: i };
}

function execBlock(
  lines: CodeLine[],
  ctx: ExecContext
): { returned: boolean; returnValue: PyVal } {
  let i = 0;
  while (i < lines.length) {
    ctx.steps++;
    if (ctx.steps > ctx.maxSteps) {
      throw new Error('Vượt quá giới hạn số bước thực thi (kiểm tra vòng lặp vô hạn)');
    }

    const line = lines[i];
    const stmt = line.raw;

    if (stmt.startsWith('def ')) {
      const m = stmt.match(/^def\s+([a-zA-Z_][a-zA-Z0-9_]*)\(([^)]*)\):$/);
      if (!m) throw new Error(`Dòng ${line.lineNo}: Cú pháp def không hợp lệ`);
      const { block, nextIdx } = collectBlock(lines, i + 1, line.indent);
      ctx.funcs[m[1]] = {
        params: m[2].trim() ? m[2].split(',').map((p) => p.trim()) : [],
        body: block,
      };
      i = nextIdx;
      continue;
    }

    if (stmt.startsWith('return')) {
      const rest = stmt.slice(6).trim();
      return {
        returned: true,
        returnValue: rest ? evalExpr(rest, ctx) : 0,
      };
    }

    if (stmt.startsWith('print(') && stmt.endsWith(')')) {
      const inner = stmt.slice(6, -1).trim();
      if (!inner) {
        ctx.stdout.push('');
      } else {
        const parts = splitTopLevel(inner, ',').map((p) => formatPyVal(evalExpr(p, ctx)));
        ctx.stdout.push(parts.join(' '));
      }
      i++;
      continue;
    }

    if (stmt.startsWith('if ')) {
      const condText = stmt.slice(3, -1).trim();
      const { block: ifBlock, nextIdx } = collectBlock(lines, i + 1, line.indent);
      let cursor = nextIdx;
      const branches: { cond: string | null; block: CodeLine[] }[] = [
        { cond: condText, block: ifBlock },
      ];

      while (cursor < lines.length && lines[cursor].indent === line.indent) {
        const nextRaw = lines[cursor].raw;
        if (nextRaw.startsWith('elif ')) {
          const elifCond = nextRaw.slice(5, -1).trim();
          const sub = collectBlock(lines, cursor + 1, line.indent);
          branches.push({ cond: elifCond, block: sub.block });
          cursor = sub.nextIdx;
        } else if (nextRaw === 'else:') {
          const sub = collectBlock(lines, cursor + 1, line.indent);
          branches.push({ cond: null, block: sub.block });
          cursor = sub.nextIdx;
          break;
        } else {
          break;
        }
      }

      for (const branch of branches) {
        if (branch.cond === null || Boolean(evalExpr(branch.cond, ctx))) {
          const res = execBlock(branch.block, ctx);
          if (res.returned) return res;
          break;
        }
      }
      i = cursor;
      continue;
    }

    if (stmt.startsWith('for ')) {
      const m = stmt.match(/^for\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+in\s+(.+):$/);
      if (!m) throw new Error(`Dòng ${line.lineNo}: Cú pháp for không hợp lệ`);
      const iterVal = evalExpr(m[2], ctx);
      if (!Array.isArray(iterVal)) {
        throw new Error(`Dòng ${line.lineNo}: Đối tượng lặp phải là danh sách hoặc range()`);
      }
      const { block, nextIdx } = collectBlock(lines, i + 1, line.indent);
      for (const item of iterVal) {
        ctx.vars[m[1]] = item;
        const res = execBlock(block, ctx);
        if (res.returned) return res;
      }
      i = nextIdx;
      continue;
    }

    if (stmt.startsWith('while ')) {
      const condText = stmt.slice(6, -1).trim();
      const { block, nextIdx } = collectBlock(lines, i + 1, line.indent);
      while (Boolean(evalExpr(condText, ctx))) {
        ctx.steps++;
        if (ctx.steps > ctx.maxSteps) {
          throw new Error('Vòng lặp while vượt quá giới hạn thực thi');
        }
        const res = execBlock(block, ctx);
        if (res.returned) return res;
      }
      i = nextIdx;
      continue;
    }

    // List append: listName.append(val)
    const appendMatch = stmt.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\.append\((.+)\)$/);
    if (appendMatch) {
      const target = ctx.vars[appendMatch[1]];
      if (!Array.isArray(target)) throw new Error(`'${appendMatch[1]}' không phải danh sách`);
      target.push(evalExpr(appendMatch[2], ctx));
      i++;
      continue;
    }

    // Augmented assignment (+=, -=, *=)
    const augMatch = stmt.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*(\+=|-=|\*=)\s*(.+)$/);
    if (augMatch) {
      const [, name, op, rhs] = augMatch;
      const cur = Number(ctx.vars[name] ?? 0);
      const val = Number(evalExpr(rhs, ctx));
      ctx.vars[name] = op === '+=' ? cur + val : op === '-=' ? cur - val : cur * val;
      i++;
      continue;
    }

    // Assignment
    const assignMatch = stmt.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)$/);
    if (assignMatch) {
      ctx.vars[assignMatch[1]] = evalExpr(assignMatch[2], ctx);
      i++;
      continue;
    }

    // Standalone expression
    evalExpr(stmt, ctx);
    i++;
  }
  return { returned: false, returnValue: 0 };
}

export function runPythonCode(source: string): PythonRunResult {
  const lines: CodeLine[] = [];
  const rawLines = source.split(/\r?\n/);

  rawLines.forEach((line, idx) => {
    const noComment = stripInlineComment(line);
    const trimmed = noComment.trim();
    if (!trimmed) return;
    const indent = noComment.search(/\S/);
    lines.push({ indent, raw: trimmed, lineNo: idx + 1 });
  });

  const ctx: ExecContext = {
    vars: {},
    funcs: {},
    stdout: [],
    steps: 0,
    maxSteps: 3000,
  };

  try {
    execBlock(lines, ctx);
    const formattedVars: Record<string, string> = {};
    for (const [k, v] of Object.entries(ctx.vars)) {
      formattedVars[k] = formatPyVal(v);
    }
    return {
      stdout: ctx.stdout,
      error: null,
      stepsExecuted: ctx.steps,
      variables: formattedVars,
    };
  } catch (err) {
    return {
      stdout: ctx.stdout,
      error: err instanceof Error ? err.message : String(err),
      stepsExecuted: ctx.steps,
      variables: {},
    };
  }
}

function stripInlineComment(line: string): string {
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote && line[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '#') return line.slice(0, i);
  }
  return line;
}

export interface CppTraceStep {
  step: number;
  note: string;
  variables: Record<string, number | string>;
}

export interface CppSimResult {
  stdout: string[];
  trace: CppTraceStep[];
  error: string | null;
}

export function runCppAlgorithm(
  algorithmId: 'sum_n' | 'prime_check' | 'binary_search',
  inputN: number
): CppSimResult {
  const n = Math.max(1, Math.min(1000, Math.round(inputN)));
  if (algorithmId === 'sum_n') {
    const trace: CppTraceStep[] = [];
    let s = 0;
    const limit = Math.min(n, 8);
    for (let i = 1; i <= n; i++) {
      s += i;
      if (i <= limit || i === n) {
        trace.push({
          step: i,
          note: `Cộng i = ${i} vào biến tổng s`,
          variables: { n, i, s },
        });
      }
    }
    return {
      stdout: [`Tong tu 1 den ${n} la: ${s}`],
      trace,
      error: null,
    };
  }

  if (algorithmId === 'prime_check') {
    if (n < 2) {
      return {
        stdout: [`${n} khong phai so nguyen to`],
        trace: [{ step: 1, note: 'n < 2 nên kết luận ngay', variables: { n, isPrime: 'false' } }],
        error: null,
      };
    }
    const trace: CppTraceStep[] = [];
    let isPrime = true;
    let divisor = -1;
    for (let i = 2; i * i <= n; i++) {
      const rem = n % i;
      trace.push({
        step: trace.length + 1,
        note: `Kiểm tra ${n} % ${i} = ${rem}`,
        variables: { n, i, du: rem },
      });
      if (rem === 0) {
        isPrime = false;
        divisor = i;
        break;
      }
      if (trace.length >= 12) break;
    }
    return {
      stdout: [
        isPrime
          ? `${n} la so nguyen to`
          : `${n} khong phai so nguyen to (chia het cho ${divisor})`,
      ],
      trace,
      error: null,
    };
  }

  // binary_search in sorted array [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]
  const arr = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91];
  const trace: CppTraceStep[] = [];
  let l = 0;
  let r = arr.length - 1;
  let found = -1;
  while (l <= r) {
    const mid = Math.floor((l + r) / 2);
    trace.push({
      step: trace.length + 1,
      note: `So sánh a[${mid}] = ${arr[mid]} với x = ${n}`,
      variables: { l, r, mid, 'a[mid]': arr[mid] },
    });
    if (arr[mid] === n) {
      found = mid;
      break;
    }
    if (arr[mid] < n) l = mid + 1;
    else r = mid - 1;
  }
  return {
    stdout: [
      found >= 0
        ? `Tim thay ${n} tai vi tri chi so ${found}`
        : `Khong tim thay ${n} trong mang`,
    ],
    trace,
    error: null,
  };
}
