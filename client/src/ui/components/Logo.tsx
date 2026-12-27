import { LETTERS } from './logoLetters.ts';

interface Placed { ch: string; x: number }
function set(word: string, x0: number): { glyphs: Placed[]; end: number } {
  let x = x0;
  const glyphs = [...word].map((ch) => { const g = { ch, x }; x += (LETTERS[ch]?.w ?? 0) - 5; return g; });
  return { glyphs, end: x };
}
const TOP = set('CAT', 0), TOP2 = set('ACT', TOP.end + 34), LOW = set('NORMAL', 0);
const O_X = (LOW.glyphs.find((g) => g.ch === 'O')?.x ?? 0) + 57.7;

const Word = ({ glyphs, className }: { glyphs: Placed[]; className: string }) => (
  <g className={className}>{glyphs.map((g) => g.ch === 'O' ? null : <path key={g.x} transform={`translate(${g.x.toFixed(1)} 0)`} d={LETTERS[g.ch]?.d ?? ''} />)}</g>
);

/** The O of NORMAL is a cat looking the other way. */
const Face = () => (
  <g transform={`translate(${O_X.toFixed(1)} 50)`}>
    <path className="logo-face" d="M-47 -14 -49 -57Q-49 -66 -40 -62L-17 -48Q0 -53 17 -48L40 -62Q49 -66 49 -57L47 -14Q54 2 51 18Q44 53 0 53Q-44 53 -51 18Q-54 2 -47 -14Z" />
    <path className="logo-inner-ear" d="M-39 -47 -38 -30 -25 -40ZM39 -47 38 -30 25 -40Z" />
    <g className="logo-eyes">
      <ellipse className="logo-eye" cx="-21" cy="2" rx="16" ry="17" /><ellipse className="logo-eye" cx="21" cy="2" rx="16" ry="17" />
      <g className="logo-pupils"><ellipse cx="-13" cy="1" rx="7" ry="12" /><ellipse cx="29" cy="1" rx="7" ry="12" /></g>
    </g>
    <path className="logo-mouth" d="M-11 27Q-5 34 0 27Q5 34 11 27" />
  </g>
);

export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg className={`logo ${className}`} viewBox="-16 -22 660 262" role="img" aria-label="CAT ACT NORMAL">
      {/* The first pass is the thick outline behind both lines. */}
      {['logo-back', 'logo-front'].map((layer) => (
        <g key={layer} className={layer}>
          <g transform="translate(4 0)"><Word glyphs={TOP.glyphs} className="logo-milk" /><Word glyphs={TOP2.glyphs} className="logo-milk" /></g>
          <g transform="translate(0 128) rotate(-2.2 300 50)"><Word glyphs={LOW.glyphs} className="logo-mango" /><Face /></g>
        </g>
      ))}
    </svg>
  );
}
