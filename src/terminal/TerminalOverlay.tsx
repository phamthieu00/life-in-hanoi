import { useEffect, useRef, useState } from 'react';
import { useApp } from '../core/clock';
import { stage } from '../core/stage';
import { NvimPane } from './nvim/NvimPane';
import { TERM_COLORS } from './Screen';

/** Bản phóng to của terminal mà nhân vật đang dùng. */
export function TerminalOverlay() {
  const open = useApp((s) => s.termOpen);
  const setOpen = useApp((s) => s.setTermOpen);
  const [, tick] = useState(0);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => tick((n) => n + 1), 80);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);

  useEffect(() => {
    if (body.current) body.current.scrollTop = body.current.scrollHeight;
  });

  if (!open) return null;
  const term = stage.term;
  const blink = Math.floor(Date.now() / 500) % 2 === 0;

  return (
    <div className="term-wrap" onClick={() => setOpen(false)}>
      <div className={`term ${term?.mood === 'panic' ? 'term-panic' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="term-bar">
          <span className="dot" style={{ background: '#ff5f57' }} onClick={() => setOpen(false)} />
          <span className="dot" style={{ background: '#febc2e' }} />
          <span className="dot" style={{ background: '#28c840' }} />
          <span className="term-title">{term?.title ?? 'terminal'}</span>
          {term?.allowIncidents && (
            <button className="term-btn" onClick={() => term.triggerIncident()} disabled={term.mood !== 'normal'}>
              🔥 Gây sự cố
            </button>
          )}
          {/* Chỉ hiện trên màn hình nhỏ, nơi ba chấm tròn quá bé để chạm. */}
          <button className="term-close" onClick={() => setOpen(false)} aria-label="Đóng terminal">
            ✕
          </button>
        </div>
        {term?.editor && <NvimPane state={term.editor.state} blink={blink} />}
        <div className="term-body" ref={body} hidden={!!term?.editor}>
          {!term && <div style={{ color: TERM_COLORS.d }}>Chưa ngồi vào máy. Quay lại khi nhân vật đang làm việc nhé.</div>}
          {term?.lines.slice(-60).map((line, i) =>
            line.cmd ? (
              <div key={i}>
                <span style={{ color: '#7ee787' }}>
                  {term.user}@{term.host}
                </span>
                :<span style={{ color: '#79c0ff' }}>{line.cwd}</span>$ <span style={{ color: '#f3f6fb' }}>{line.t}</span>
              </div>
            ) : (
              <div key={i} style={{ color: TERM_COLORS[line.c] ?? TERM_COLORS[''] }}>
                {line.t || '\u00a0'}
              </div>
            ),
          )}
          {term && term.mood !== 'panic' && (
            <div>
              <span style={{ color: '#7ee787' }}>
                {term.user}@{term.host}
              </span>
              :<span style={{ color: '#79c0ff' }}>{term.cwd}</span>$ <span style={{ color: '#f3f6fb' }}>{term.input}</span>
              <span className="term-cursor" style={{ opacity: blink ? 1 : 0 }} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
