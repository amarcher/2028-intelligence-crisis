import { useState, useEffect } from 'react';
import { COLORS } from '../lib/constants';

const NAV = [
  { href: '#section-thesis', label: '2028 crisis', color: COLORS.accent },
  { href: '#section-neocloud', label: 'Neocloud policy', color: COLORS.purple },
  { href: '#section-agent', label: 'Paper agent', color: COLORS.textDim },
];

export default function Header() {
  const [glitch, setGlitch] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => {
      setGlitch(true);
      setTimeout(() => setGlitch(false), 150);
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="mb-10 text-center">
      <div
        className="text-[10px] tracking-[0.25em] font-bold font-mono mb-3"
        style={{ color: COLORS.accent }}
      >
        INDEPENDENT FORECAST TRACKER
      </div>
      <h1 className="text-[clamp(28px,5vw,44px)] font-black leading-[1.1] tracking-[-0.03em] m-0 font-display relative">
        <span
          className="inline-block transition-all duration-50"
          style={{
            color: COLORS.textBright,
            opacity: glitch ? 0.6 : 1,
            transform: glitch ? 'translateX(-2px)' : 'none',
          }}
        >
          THE 2028 GLOBAL
        </span>
        <br />
        <span style={{ color: COLORS.accent }}>INTELLIGENCE CRISIS</span>
      </h1>
      <p
        className="text-sm max-w-[500px] mx-auto mt-5 leading-[1.7] text-center"
        style={{ color: COLORS.textDim }}
      >
        Two hypotheses, tested against live data:{' '}
        <a
          href="https://www.citriniresearch.com/p/2028gic"
          style={{ color: COLORS.text, textDecoration: 'underline', textUnderlineOffset: '2px' }}
        >
          a February 2026 AI-crisis scenario
        </a>
        , and whether data center regulation moves the neocloud stocks.
      </p>

      <nav className="flex justify-center items-center gap-2 mt-7 flex-wrap">
        {NAV.map((s) => (
          <a
            key={s.href}
            href={s.href}
            className="text-[10px] font-bold tracking-[0.06em] font-mono py-1.5 px-3.5 rounded no-underline"
            style={{ background: `${s.color}20`, border: `1px solid ${s.color}40`, color: s.color }}
          >
            {s.label}
          </a>
        ))}
      </nav>
    </header>
  );
}
