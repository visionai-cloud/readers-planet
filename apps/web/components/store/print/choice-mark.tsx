import type { PrintSpec } from '@rp/shared/print';

const INK = '#7C414B';
const RED = '#CC2B3E';
const LINE = '#D68F98';

const SIZES: Record<string, [number, number]> = { A5: [17, 24], '6x9': [17.5, 26], B5: [20, 28.5], A4: [24, 34] };

/** A small picture of a choice: a size among the others, how a binding is held, the inside, the paper, the cover. */
export function ChoiceMark({ name, value }: { name: keyof PrintSpec; value: string }) {
  return (
    <svg aria-hidden viewBox="0 0 44 36" className="h-9 w-11" fill="none" strokeLinejoin="round" strokeLinecap="round">
      {picture(name, value)}
    </svg>
  );
}

function picture(name: keyof PrintSpec, value: string) {
  const page = (fill: string) => <path d="M3 2.5h25v31.5H3z" fill={fill} stroke={INK} strokeWidth="1.6" />;
  if (name === 'size') {
    const [w, h] = SIZES[value] ?? [20, 28];
    return (
      <>
        <path d="M2 1h24v34H2z" stroke={LINE} strokeWidth="1.3" strokeDasharray="2.5 3" />
        <path d={`M2 ${35 - h}h${w}v${h}H2z`} fill="#FAD9DD" stroke={INK} strokeWidth="1.7" />
      </>
    );
  }
  if (name === 'binding') {
    return value === 'spiral' ? (
      <>
        <path d="M8 2.5h22v31H8z" fill={RED} stroke={INK} strokeWidth="1.7" />
        {[6, 12, 18, 24, 30].map((y) => (
          <path key={y} d={`M11.5 ${y}c-9 -3 -11 2.5 -4 2.5`} stroke={INK} strokeWidth="1.6" />
        ))}
      </>
    ) : value === 'hardcover' ? (
      <>
        <path d="M6 5l5-3h23v28l-4 4z" fill="#FFFDFB" stroke={INK} strokeWidth="1.5" />
        <path d="M3 5h27v29.5H3z" fill={RED} stroke={INK} strokeWidth="2.1" />
        <path d="M8.5 6v27.5" stroke={INK} strokeWidth="1.5" />
      </>
    ) : (
      <>
        <path d="M5 5l3-2h22v28l-3 3z" fill="#FFFDFB" stroke={INK} strokeWidth="1.5" />
        <path d="M4 5h23v29H4z" fill={RED} stroke={INK} strokeWidth="1.6" />
      </>
    );
  }
  if (name === 'interior') {
    return (
      <>
        {page('#FFFDFB')}
        {value === 'bw' && <path d="M8 9h15M8 14h15M8 19h15M8 24h15M8 29h8" stroke="#6E6A74" strokeWidth="1.7" />}
        {value === 'std' && (
          <>
            <path d="M8 8h15M8 12h9" stroke="#8C93B8" strokeWidth="1.7" />
            <path d="M8.5 23h3.5v6H8.5z" fill="#8FB8DE" />
            <path d="M14 19h3.5v10H14z" fill="#9CCFB4" />
            <path d="M19.5 16h3.5v13h-3.5z" fill={RED} />
          </>
        )}
        {value === 'prem' && (
          <>
            <path d="M6 6h19v24H6z" fill="#BFDDF0" />
            <circle cx="19.5" cy="12" r="3" fill="#F4C95D" />
            <path d="M6 22l6-6 5 6 4-3 4 4v7H6z" fill="#4F9271" />
          </>
        )}
      </>
    );
  }
  if (name === 'paper') {
    const fill = value === '80c' ? '#F6E8CF' : '#FFFFFF';
    return (
      <>
        {value !== '70w' && <path d="M8 1.5h25v31" stroke={INK} strokeWidth="1.5" />}
        {page(fill)}
        <path d="M20 2.5v8h8" stroke={INK} strokeWidth="1.4" fill={fill} />
      </>
    );
  }
  return (
    <>
      <path d="M4 2.5h24V34H4z" fill={RED} stroke={INK} strokeWidth="1.7" />
      {value === 'gloss' ? (
        <path d="M14 3.5h7L8 24.5h-3.5V18z" fill="#fff" opacity="0.42" />
      ) : (
        <path d="M15 31l10-12M19 31l6-7M22.5 31l2.5-3" stroke="#AE1F31" strokeWidth="1.5" />
      )}
    </>
  );
}
