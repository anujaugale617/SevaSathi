import type { LocaleCode } from "@/types/profile";
import { en } from "./en";
import { hi } from "./hi";
import { mr } from "./mr";
import type { Dictionary } from "./types";

export const DICTIONARIES: Record<LocaleCode, Dictionary> = {
  en,
  mr,
  hi,
};

export const LOCALE_OPTIONS: Array<{ code: LocaleCode; nativeLabel: string; label: string }> = [
  { code: "en", nativeLabel: "English", label: "English" },
  { code: "mr", nativeLabel: "मराठी", label: "Marathi" },
  { code: "hi", nativeLabel: "हिन्दी", label: "Hindi" },
];
