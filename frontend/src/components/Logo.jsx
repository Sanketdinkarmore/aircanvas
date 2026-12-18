import { useId } from 'react';

export default function Logo({ size = 30 }) {
  const rawId = useId();
  const gradId = `ac-logo-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <span className="logo-mark" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 32 32" width={size} height={size}>
        <defs>
          <linearGradient id={gradId} x1="4" y1="2" x2="28" y2="30" gradientUnits="userSpaceOnUse">
            <stop stopColor="#A78BFA" />
            <stop offset="1" stopColor="#6366F1" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill={`url(#${gradId})`} />
        <path
          d="M8.5 22.6c3.6 0 5.3-3.1 6.9-7.2 1.5-3.8 3.6-7.6 8.6-7.9-1.4 4.1-2.6 8.1-6.1 11.6-2.6 2.6-5.7 3.5-9.4 3.5Z"
          fill="#fff"
          fillOpacity="0.95"
        />
        <circle cx="23.4" cy="23.2" r="1.7" fill="#fff" fillOpacity="0.9" />
      </svg>
    </span>
  );
}
