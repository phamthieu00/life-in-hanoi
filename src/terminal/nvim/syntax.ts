import { C, type Run, type Style } from './cobalt';

export type Lang = 'typescript' | 'typescriptreact' | 'python' | 'go' | 'yaml' | 'markdown' | 'oil';

const words = (s: string) => new Set(s.split(' '));

interface Rules {
  comment: string;
  include: Set<string>;
  flow: Set<string>;
  loop: Set<string>;
  keyword: Set<string>;
  type: Set<string>;
  constant: Set<string>;
}

const TS: Rules = {
  comment: '//',
  include: words('import from export default'),
  flow: words('if else switch case return throw await try catch finally'),
  loop: words('for while of in do'),
  keyword: words('const let var function class interface type extends implements new async private readonly public static as typeof this'),
  type: words('string number boolean void unknown any never'),
  constant: words('true false null undefined'),
};

const RULES: Partial<Record<Lang, Rules>> = {
  typescript: TS,
  typescriptreact: TS,
  python: {
    comment: '#',
    include: words('import from as'),
    flow: words('if elif else return raise try except finally with yield await match case'),
    loop: words('for while in'),
    keyword: words('def class lambda async not and or is pass global self'),
    type: words('int str float bool list dict set tuple bytes'),
    constant: words('True False None'),
  },
  go: {
    comment: '//',
    include: words('package import'),
    flow: words('if else switch case return go defer select default'),
    loop: words('for range break continue'),
    keyword: words('func type struct interface map chan var const'),
    type: words('string int int64 bool error byte float64 any'),
    constant: words('true false nil iota'),
  },
};

const S = {
  text: { c: C.white },
  comment: { c: C.deepBlue, i: true },
  string: { c: C.lightGreen },
  number: { c: C.pink },
  constant: { c: C.pink, i: true },
  include: { c: C.pink, i: true },
  flow: { c: C.orange },
  loop: { c: C.pink },
  keyword: { c: C.cyan, i: true },
  type: { c: C.yellow },
  func: { c: C.lightPink, i: true },
  operator: { c: C.deepBlue },
  delimiter: { c: C.dirtyBlue },
  decorator: { c: C.orange },
  tag: { c: C.cyan },
} satisfies Record<string, Style>;

const CODE = /(\/\*.*?(?:\*\/|$)|\/\/.*|#.*)|([rf]?"""[^"]*(?:"""|$)|[rf]*"(?:\\.|[^"\\])*"?|[rf]?'(?:\\.|[^'\\])*'?|`(?:\\.|[^`\\])*`?)|(@\w+)|(\b\d[\w.]*)|([A-Za-z_]\w*)|([-+*/%=<>!&|?:~^]+)|([()[\]{}.,;])|(\s+)|(.)/g;

function code(line: string, rules: Rules): Run[] {
  const out: Run[] = [];
  CODE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while (CODE.lastIndex < line.length && (m = CODE.exec(line))) {
    const t = m[0];
    if (m[1] !== undefined) {
      // Dấu mở chú thích của ngôn ngữ khác thì chỉ là ký tự thường.
      if (t.startsWith(rules.comment) || (t.startsWith('/*') && rules.comment === '//')) out.push({ t, ...S.comment });
      else {
        const head = t.startsWith('#') ? '#' : t.slice(0, 2);
        out.push({ t: head, ...S.operator });
        CODE.lastIndex = m.index + head.length;
      }
    } else if (m[2] !== undefined) out.push({ t, ...S.string });
    else if (m[3] !== undefined) out.push({ t, ...S.decorator });
    else if (m[4] !== undefined) out.push({ t, ...S.number });
    else if (m[5] !== undefined) {
      const next = line[CODE.lastIndex];
      let style: Style = S.text;
      if (rules.include.has(t)) style = S.include;
      else if (rules.flow.has(t)) style = S.flow;
      else if (rules.loop.has(t)) style = S.loop;
      else if (rules.keyword.has(t)) style = S.keyword;
      else if (rules.constant.has(t)) style = S.constant;
      else if (rules.type.has(t)) style = S.type;
      else if (next === '(') style = S.func;
      else if (/^[A-Z]/.test(t)) style = S.type;
      out.push({ t, ...style });
    } else if (m[6] !== undefined) out.push({ t, ...S.operator });
    else if (m[7] !== undefined) out.push({ t, ...S.delimiter });
    else out.push({ t, ...S.text });
  }
  return out;
}

function yaml(line: string): Run[] {
  const m = /^(\s*(?:- )?)([\w./-]+)(:)(.*)$/.exec(line);
  if (line.trimStart().startsWith('#')) return [{ t: line, ...S.comment }];
  if (!m) return [{ t: line, ...S.string }];
  const value = /^\s*\d+$/.test(m[4]) ? S.number : S.string;
  return [
    { t: m[1], ...S.delimiter },
    { t: m[2], ...S.tag },
    { t: m[3], ...S.delimiter },
    { t: m[4], ...value },
  ].filter((r) => r.t);
}

function markdown(line: string): Run[] {
  if (/^#+ /.test(line)) return [{ t: line, c: C.yellow, b: true }];
  const out: Run[] = [];
  for (const t of line.split(/(`[^`]*`?|\*\*[^*]+\*\*|^\s*(?:-|\d+\.) )/)) {
    if (!t) continue;
    if (t.startsWith('`')) out.push({ t, ...S.string });
    else if (t.startsWith('**')) out.push({ t, c: C.pink, b: true });
    else if (/^\s*(?:-|\d+\.) $/.test(t)) out.push({ t, ...S.flow });
    else out.push({ t, ...S.text });
  }
  return out;
}

/** Tô màu một dòng. Dòng đang gõ dở vẫn tô được, chuỗi chưa đóng thì tô tới hết dòng. */
export function highlight(line: string, lang: Lang): Run[] {
  const rules = RULES[lang];
  if (rules) return code(line, rules);
  if (lang === 'yaml') return yaml(line);
  if (lang === 'markdown') return markdown(line);
  if (lang === 'oil') return [{ t: line, c: line.endsWith('/') ? C.blue : C.white }];
  return [{ t: line, ...S.text }];
}
