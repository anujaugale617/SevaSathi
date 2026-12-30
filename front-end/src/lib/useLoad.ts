"use client";

import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "./LanguageContext";
import { useStarkAIState } from "./useStarkAIState";
import type { StarkMode } from "./starkProcessing";

interface LoadState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
}

/** Runs a memoised request and ignores answers that arrive after a newer request. */
export function useLoad<T>(run: () => Promise<T>, mode?: Exclude<StarkMode, "completed">) {
  const { state: processing, manager } = useStarkAIState();
  const [state, setState] = useState<LoadState<T>>({ data: null, error: null, loading: true });
  const [attempt, setAttempt] = useState(0);
  const { ready } = useLanguage();

  useEffect(() => {
    if (!ready) return;
    let current = true;
    const id = mode ? manager.begin(mode) : null;
    setState({ data: null, error: null, loading: true });
    Promise.resolve().then(run).then(
      (data) => {
        if (!current) return;
        setState({ data, error: null, loading: false });
        if (id !== null) manager.complete(id);
      },
      (err: Error) => {
        if (!current) return;
        setState({ data: null, error: err.message, loading: false });
        if (id !== null) manager.fail(id);
      }
    );
    return () => {
      current = false;
      if (id !== null) manager.reset();
    };
  }, [run, attempt, ready, mode, manager]);

  return { ...state, processing, reload: useCallback(() => setAttempt((n) => n + 1), []) };
}
