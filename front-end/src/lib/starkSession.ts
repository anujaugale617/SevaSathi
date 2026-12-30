"use client";

import { useSyncExternalStore } from "react";
import type { ChatReply } from "@/types/chat";
import type { InterviewReply } from "@/types/interview";
import type { LocaleCode } from "@/types/profile";

/** The profile choice that means "what I told STARK". */
export const STARK = "stark";

export interface StarkMessage {
  role: "visitor" | "assistant";
  text: string;
  language: LocaleCode;
  reply?: Pick<ChatReply, "sources" | "identifiers_removed">;
}

/**
 * The conversation stays in this browser tab only. It survives moving between
 * pages and disappears when the tab closes, which matters on shared computers.
 */
export interface StarkSession {
  messages: StarkMessage[];
  interview: InterviewReply | null;
  /** The saved profile the answers came from, if any. */
  profileId: string | null;
}

const KEY = "seva-sathi-stark";
const SAVED_KEY = "seva-sathi-saved-schemes";
const EMPTY: StarkSession = { messages: [], interview: null, profileId: null };
const NONE: string[] = [];
const MAX_MESSAGES = 60;
const listeners = new Set<() => void>();
let session: StarkSession | null = null;
let savedSchemes: string[] | null = null;

function load<T>(storage: () => Storage, key: string, valid: (v: unknown) => v is T, fallback: T): T {
  try {
    const value: unknown = JSON.parse(storage().getItem(key) ?? "null");
    return valid(value) ? value : fallback;
  } catch {
    return fallback; // Storage is blocked or holds something unexpected.
  }
}
function store(storage: () => Storage, key: string, value: unknown) {
  try {
    storage().setItem(key, JSON.stringify(value));
  } catch {
    // Still works until this page closes.
  }
  listeners.forEach((fn) => fn());
}

const isSession = (v: unknown): v is StarkSession =>
  typeof v === "object" && v !== null && Array.isArray((v as StarkSession).messages) && "interview" in v;
const isIds = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

export function readSession(): StarkSession {
  if (typeof window === "undefined") return EMPTY;
  return (session ??= load(() => window.sessionStorage, KEY, isSession, EMPTY));
}
export function writeSession(next: StarkSession) {
  session = { ...next, messages: next.messages.slice(-MAX_MESSAGES) };
  store(() => window.sessionStorage, KEY, session);
}
export const clearSession = () => writeSession(EMPTY);
export function updateInterviewAnswers(answers: InterviewReply["answers"]) {
  const now = readSession();
  if (now.interview) writeSession({ ...now, interview: { ...now.interview, answers } });
}

function readSaved(): string[] {
  if (typeof window === "undefined") return NONE;
  return (savedSchemes ??= load(() => window.localStorage, SAVED_KEY, isIds, NONE));
}
export function toggleSavedScheme(id: string) {
  const now = readSaved();
  savedSchemes = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
  store(() => window.localStorage, SAVED_KEY, savedSchemes);
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const useStarkSession = () => useSyncExternalStore(subscribe, readSession, () => EMPTY);
export const useSavedSchemes = () => useSyncExternalStore(subscribe, readSaved, () => NONE);
