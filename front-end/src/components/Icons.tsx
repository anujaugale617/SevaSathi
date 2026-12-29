import React from "react";

interface IconProps {
  className?: string;
}

export function BrandMark({ className = "w-8 h-8" }: IconProps) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="#14534B" />
      <path
        d="M11 19.5C11 15.3579 14.3579 12 18.5 12H25V15.5H18.5C16.2909 15.5 14.5 17.2909 14.5 19.5V24.5H11V19.5Z"
        fill="#F9F8F4"
      />
      <circle cx="22.5" cy="22" r="3.5" fill="#E38A3C" />
    </svg>
  );
}

export function ArrowRightIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.167 10h11.666m0 0-4.166-4.167M15.833 10l-4.166 4.167"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CheckCircleIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="m6.75 10.25 2.25 2.25 4.25-4.75"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ShieldIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M10 2.5 4 5v4.5c0 4.1 2.55 7.4 6 8.5 3.45-1.1 6-4.4 6-8.5V5l-6-2.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="m7.5 10.2 1.75 1.75 3.5-3.75"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DocumentCheckIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M5.5 3h6l3 3v10.5a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M7.5 11.2 9.2 12.9l3.3-3.6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MenuIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.5 5.5h13M3.5 10h13M3.5 14.5h13"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CloseIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="m5 5 10 10M15 5 5 15"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function DeskIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="4" width="14" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M6.5 16h7M10 13v3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function CategoryIcon({ id, className = "w-5 h-5" }: { id: string; className?: string }) {
  switch (id) {
    case "women":
      return (
        <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
          <circle cx="10" cy="7.5" r="3.75" stroke="currentColor" strokeWidth="1.6" />
          <path d="M10 11.5v6M7.25 14.5h5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "children_adolescents":
      return (
        <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
          <circle cx="10" cy="6.25" r="2.75" stroke="currentColor" strokeWidth="1.6" />
          <path d="M5.5 16.5c.4-3.1 2.2-5 4.5-5s4.1 1.9 4.5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "students_youth":
      return (
        <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
          <path d="m2.5 8 7.5-3.5L17.5 8 10 11.5 2.5 8Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M5.5 9.8V13.8c1.4 1.2 3 1.7 4.5 1.7s3.1-.5 4.5-1.7V9.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "farmers_agricultural_workers":
      return (
        <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
          <path d="M10 17V7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M10 11c-3.5 0-5.5-2-5.5-5.5 3.5 0 5.5 2 5.5 5.5ZM10 8.5c3.5 0 5.5-2 5.5-5.5-3.5 0-5.5 2-5.5 5.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case "unorganised_daily_wage_workers":
      return (
        <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
          <rect x="3" y="7" width="14" height="9.5" rx="1.6" stroke="currentColor" strokeWidth="1.6" />
          <path d="M7.2 7V5.3A1.3 1.3 0 0 1 8.5 4h3a1.3 1.3 0 0 1 1.3 1.3V7" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
    case "senior_citizens":
      return (
        <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
          <circle cx="9.2" cy="5.8" r="2.3" stroke="currentColor" strokeWidth="1.6" />
          <path d="M6.5 16.5v-5.2a2.7 2.7 0 0 1 5.4 0v5.2M14.5 10.5v6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M14.5 10.5c0-.8.7-1.4 1.4-1.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "persons_with_disabilities":
      return (
        <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
          <circle cx="10" cy="4.8" r="1.6" stroke="currentColor" strokeWidth="1.5" />
          <path d="M6.5 8.5h7M10 8.5v4.2l2.8 4M10 12.7l-2.8 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    default:
      return <CheckCircleIcon className={className} />;
  }
}
