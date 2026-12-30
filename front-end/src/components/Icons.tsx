import React from "react";
import Image from "next/image";

interface IconProps {
  className?: string;
}

/** The SEVA SATHI emblem. Decorative: the brand name is always written beside it. Made by scripts/make-logo.cjs. */
export function BrandMark({ className = "h-8" }: IconProps) {
  return <Image src="/brand/emblem.png" alt="" width={199} height={150} loading="eager" className={`w-auto ${className}`} />;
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

export function PersonIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="10" cy="6.5" r="3.25" />
      <path d="M3.75 17c.5-3.4 3-5.25 6.25-5.25S15.75 13.6 16.25 17" />
    </svg>
  );
}

export function ChatIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 5.5A1.5 1.5 0 0 1 4.500 4h11A1.500 1.500 0 0 1 17 5.500v7a1.500 1.500 0 0 1-1.500 1.500H8l-4 3v-3.100A1.500 1.500 0 0 1 3 12.500v-7Z" />
      <path d="M6.500 7.750h7M6.500 10.500h4.500" />
    </svg>
  );
}

export function PhoneIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 3h3l1.500 4-2 1.500a10 10 0 0 0 5 5l1.500-2 4 1.500v3a1.500 1.500 0 0 1-1.600 1.500A14 14 0 0 1 2.500 4.600 1.500 1.500 0 0 1 4 3Z" />
    </svg>
  );
}

export function MicIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="7.5" y="2.500" width="5" height="9" rx="2.500" />
      <path d="M4.500 9.500a5.500 5.500 0 0 0 11 0M10 15v2.500" />
    </svg>
  );
}

export function SpeakerIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 8v4h3l4 3.500v-11L6 8H3Z" />
      <path d="M13 7.500a3.500 3.500 0 0 1 0 5M15.250 5.250a6.700 6.700 0 0 1 0 9.500" />
    </svg>
  );
}

export function SpeakerOffIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 8v4h3l4 3.500v-11L6 8H3Z" />
      <path d="m13 8 4 4M17 8l-4 4" />
    </svg>
  );
}

export function SendIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 10 17 3.500 12.500 17 9.500 11 3 10Z" />
    </svg>
  );
}

export function QuestionIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="10" cy="10" r="7" />
      <path d="M8 8a2 2 0 1 1 2.750 1.850c-.5.25-.75.6-.75 1.150M10 13.500v.010" />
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
