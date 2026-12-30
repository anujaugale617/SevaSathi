"use client";

import { useLanguage } from "@/lib/LanguageContext";

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useLanguage();
  return <div role="alert" className="my-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-base text-red-900">
    <p>{message}</p>
    <button type="button" onClick={onRetry} className="mt-3 min-h-11 rounded-xl border border-red-800 px-4 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-4">
      {t.errors.retry}
    </button>
  </div>;
}
