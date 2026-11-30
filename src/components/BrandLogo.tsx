import { useState } from 'react';

interface BrandLogoProps {
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_MAP = {
  sm: 'w-8 h-8',
  md: 'w-9 h-9',
  lg: 'w-12 h-12',
};

export function BrandEmblem({ size = 'md', className = '' }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`${SIZE_MAP[size]} rounded-full shrink-0 ${className}`}
      >
        <circle cx="32" cy="32" r="29" fill="#FFFFFF" stroke="#8C1D7D" strokeWidth="4" />
        <circle cx="32" cy="32" r="5" fill="#8C1D7D" />
        <circle cx="32" cy="32" r="8" stroke="#8C1D7D" strokeWidth="1.5" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const x1 = 32 + Math.cos(rad) * 8;
          const y1 = 32 + Math.sin(rad) * 8;
          const x2 = 32 + Math.cos(rad) * 20;
          const y2 = 32 + Math.sin(rad) * 20;
          return (
            <g key={deg}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#8C1D7D" strokeWidth="1.75" />
              <circle cx={x2} cy={y2} r="2.75" fill="#8C1D7D" />
            </g>
          );
        })}
      </svg>
    );
  }

  return (
    <img
      src="/assets/aistudio/image_33aae190.png"
      alt="Superior Learning Hub emblem"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${SIZE_MAP[size]} rounded-full object-contain bg-white shrink-0 ${className}`}
    />
  );
}

export function BrandLogo({ compact = false, size = 'md' }: BrandLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <BrandEmblem size={size} />
      {!compact && (
        <span
          className={`font-display font-bold tracking-tight text-[#1E1B24] whitespace-nowrap ${
            size === 'sm' ? 'text-[15px]' : 'text-base'
          }`}
        >
          Superior Learning Hub
        </span>
      )}
    </div>
  );
}
