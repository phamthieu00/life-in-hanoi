/** Bảng màu theme cobalt2 (lalitmee/cobalt2.nvim, giấy phép MIT), theme đang dùng trong neovim trên máy. */
export const C = {
  bg: '#193549',
  dark: '#122738',
  line: '#0d3a58',
  hover: '#185294',
  white: '#ffffff',
  grey: '#9e9e9e',
  darkGrey: '#626262',
  yellow: '#ffc600',
  paleYellow: '#f2ed7f',
  orange: '#ff9a00',
  green: '#3ad900',
  lightGreen: '#88ff88',
  cyan: '#80fcff',
  blue: '#00aaff',
  deepBlue: '#0088ff',
  dirtyBlue: '#668799',
  pink: '#ff628c',
  lightPink: '#ee80e1',
  red: '#ff5555',
  claude: '#d97757',
  addBg: '#1d4a35',
  delBg: '#57283a',
} as const;

export interface Style {
  c: string;
  bg?: string;
  b?: boolean;
  i?: boolean;
}

/** Một đoạn chữ cùng kiểu trên một dòng màn hình. */
export interface Run extends Style {
  t: string;
}
