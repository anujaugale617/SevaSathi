"use client";

import { useSyncExternalStore } from "react";
import { STARK, readSession, clearSession, updateInterviewAnswers } from "./starkSession";

/**
 * Keys for profiles this browser created. The key proves the browser made the
 * profile; it does not prove who the person is. Profiles made at a CSC desk stay
 * in sessionStorage, so they disappear from a shared computer with the tab.
 */
export interface SavedProfile {
  id: string;
  token: string;
  name: string;
  shared: boolean;
}

const KEY = "seva-sathi-profiles";
const EMPTY: SavedProfile[] = [];
const listeners = new Set<() => void>();
let snapshot: SavedProfile[] | null = null;

function readFrom(storage: Storage): SavedProfile[] {
  try {
    const value = JSON.parse(storage.getItem(KEY) || "[]");
    return Array.isArray(value) ? value.filter((p) => p?.id && p?.token) : [];
  } catch {
    return [];
  }
}

function read(): SavedProfile[] {
  if (typeof window === "undefined") return EMPTY;
  try {
    snapshot ??= [...readFrom(window.sessionStorage), ...readFrom(window.localStorage)];
  } catch {
    snapshot = EMPTY; // Storage is blocked by the browser.
  }
  return snapshot;
}

function write(next: SavedProfile[]) {
  snapshot = next;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(next.filter((p) => p.shared)));
    window.localStorage.setItem(KEY, JSON.stringify(next.filter((p) => !p.shared)));
  } catch {
    // Keys still work until this page closes.
  }
  listeners.forEach((fn) => fn());
}

export const rememberProfile = (p: SavedProfile) => write([p, ...read().filter((x) => x.id !== p.id)]);
export const forgetProfile = (id: string) => {
  answers.delete(id);
  if (readSession().profileId === id) clearSession();
  try { sessionStorage.removeItem("seva-draft-" + id); } catch {}
  write(read().filter((p) => p.id !== id));
};
export const profileToken = (id?: string | null) => read().find((p) => p.id === id)?.token;

function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = () => {
    snapshot = null;
    fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

export const useSavedProfiles = () => useSyncExternalStore(subscribe, read, () => EMPTY);

export type Answers = Record<string, boolean | number>;

/** Follow-up answers, kept in memory so the checklist and STARK use them too. */
const answers = new Map<string, Answers>();
export const answersFor = (choice: string): Answers => 
  choice === STARK ? readSession().interview?.answers ?? {} : answers.get(choice) ?? {};
export const saveAnswers = (choice: string, value: Answers) =>
  choice === STARK ? updateInterviewAnswers(value) : void answers.set(choice, value);
