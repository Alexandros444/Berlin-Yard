import React from 'react';

export const BrassGear: React.FC<{
  className?: string;
  teeth?: number;
  spin?: boolean;
}> = ({ className = 'w-8 h-8 text-[#8C6D32]', teeth = 10, spin = false }) => {
  const outerR = 44;
  const innerR = 34;
  const points: string[] = [];
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.45;
    const a3 = a0 + step * 0.67;

    points.push(`${50 + innerR * Math.cos(a0)},${50 + innerR * Math.sin(a0)}`);
    points.push(`${50 + outerR * Math.cos(a1)},${50 + outerR * Math.sin(a1)}`);
    points.push(`${50 + outerR * Math.cos(a2)},${50 + outerR * Math.sin(a2)}`);
    points.push(`${50 + innerR * Math.cos(a3)},${50 + innerR * Math.sin(a3)}`);
  }

  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={`${spin ? 'gear-spin-slow' : ''} ${className}`}
      fill="none"
    >
      <polygon
        points={points.join(' ')}
        stroke="currentColor"
        strokeWidth="3.5"
        fill="currentColor"
        fillOpacity="0.14"
        strokeLinejoin="round"
      />
      <circle cx="50" cy="50" r="22" stroke="currentColor" strokeWidth="3" />
      <circle cx="50" cy="50" r="8" stroke="currentColor" strokeWidth="3" fill="currentColor" fillOpacity="0.25" />
      <line x1="28" y1="50" x2="72" y2="50" stroke="currentColor" strokeWidth="2.5" />
      <line x1="50" y1="28" x2="50" y2="72" stroke="currentColor" strokeWidth="2.5" />
    </svg>
  );
};

export const OilLampIcon: React.FC<{ className?: string }> = ({
  className = 'w-6 h-6 text-[#B45309]',
}) => (
  <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
    <path
      d="M16 4C16 4 12.5 8 12.5 11C12.5 12.933 14.067 14.5 16 14.5C17.933 14.5 19.5 12.933 19.5 11C19.5 8 16 4 16 4Z"
      fill="#F59E0B"
      stroke="#92400E"
      strokeWidth="1.5"
    />
    <path
      d="M10 15H22L20.5 22.5H11.5L10 15Z"
      stroke="#78350F"
      strokeWidth="1.7"
      fill="#FDE68A"
      fillOpacity="0.45"
    />
    <path
      d="M9 22.5H23M11 26H21M12.5 22.5L11.5 26M19.5 22.5L20.5 26"
      stroke="#78350F"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path d="M11 11C8.5 12 7 15 8 18.5" stroke="#92400E" strokeWidth="1.4" strokeLinecap="round" />
    <path d="M21 11C23.5 12 25 15 24 18.5" stroke="#92400E" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);
