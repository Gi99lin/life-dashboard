interface IconProps {
  size?: number;
  className?: string;
}

export function ExternalLinkIcon({ size = 14, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M7 17 17 7" />
      <path d="M8 7h9v9" />
    </svg>
  );
}

export function RefreshIcon({ size = 14, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </svg>
  );
}

export function AlertIcon({ size = 14, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </svg>
  );
}

export function ShieldIcon({ size = 12, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 3 5 6v6c0 4.5 3 8 7 9 4-1 7-4.5 7-9V6l-7-3Z" />
    </svg>
  );
}

export function WeatherGlyph({ icon, size = 15, className }: IconProps & { icon?: string }) {
  const value = icon || '';
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    className,
  };

  if (value.includes('⛈')) {
    return (
      <svg {...common}>
        <path d="M6 16h11a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 9a3.5 3.5 0 0 0 0 7Z" />
        <path d="m13 13-2 4h3l-2 4" />
      </svg>
    );
  }
  if (value.includes('🌧')) {
    return (
      <svg {...common}>
        <path d="M6 15h11a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 8a3.5 3.5 0 0 0 0 7Z" />
        <path d="M9 18v2M13 18v3M17 18v2" />
      </svg>
    );
  }
  if (value.includes('🌨')) {
    return (
      <svg {...common}>
        <path d="M6 15h11a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 8a3.5 3.5 0 0 0 0 7Z" />
        <path d="M9 19h.01M13 20h.01M17 19h.01" />
      </svg>
    );
  }
  if (value.includes('☀')) {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
      </svg>
    );
  }
  if (value.includes('🌤') || value.includes('⛅')) {
    return (
      <svg {...common}>
        <path d="M12 3v1.5M5.6 5.6l1.1 1.1M18.4 5.6l-1.1 1.1M4 12h1.5" />
        <path d="M9.5 11a3.5 3.5 0 0 1 6.4-1.5" />
        <path d="M7 18h10a3.5 3.5 0 0 0 .4-6.98 5 5 0 0 0-9.6-.82A3.5 3.5 0 0 0 7 18Z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M6 17h11a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 10a3.5 3.5 0 0 0 0 7Z" />
    </svg>
  );
}
