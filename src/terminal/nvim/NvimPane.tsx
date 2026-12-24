import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { C } from './cobalt';
import type { EditorState } from './editor';
import { NvimView } from './view';

const ROW = 18;

/** Neovim trong terminal phóng to. Số cột và số dòng theo kích thước khung. */
export function NvimPane({ state, blink }: { state: EditorState; blink: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState({ cols: 0, rows: 0 });
  const view = useMemo(() => new NvimView(), []);

  useLayoutEffect(() => {
    const measure = () => {
      const cell = probe.current!.getBoundingClientRect().width / 10;
      setSize({ cols: Math.floor(box.current!.clientWidth / cell), rows: Math.floor(box.current!.clientHeight / ROW) });
    };
    measure();
    // Theo dõi cả chữ mẫu: font tải xong thì bề rộng ô đổi.
    const seen = new ResizeObserver(measure);
    seen.observe(box.current!);
    seen.observe(probe.current!);
    return () => seen.disconnect();
  }, []);

  const frame = size.cols > 0 && size.rows > 0 ? view.render(state, size.cols, size.rows) : null;
  return (
    <div className="nvim" ref={box}>
      <span className="nvim-probe" ref={probe}>
        0000000000
      </span>
      {frame?.rows.map((runs, r) => (
        <div className="nvim-row" key={r}>
          {runs.map((run, i) => (
            <span
              key={i}
              style={{ width: `${[...run.t].length}ch`, color: run.c, background: run.bg === C.bg ? undefined : run.bg, fontWeight: run.b ? 700 : undefined, fontStyle: run.i ? 'italic' : undefined }}
            >
              {run.t}
            </span>
          ))}
        </div>
      ))}
      {frame?.cursor && blink && (
        <div
          className="nvim-cursor"
          style={{ left: `${frame.cursor.c}ch`, top: frame.cursor.r * ROW, width: frame.cursor.bar ? 2 : '1ch', opacity: frame.cursor.bar ? 1 : 0.75 }}
        />
      )}
    </div>
  );
}
