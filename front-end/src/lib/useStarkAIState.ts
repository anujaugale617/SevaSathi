"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { IDLE, StarkAIProcessingManager } from "./starkProcessing";

/** One isolated request owner per surface; no chat can overwrite another's status. */
export function useStarkAIState() {
  const [manager] = useState(() => new StarkAIProcessingManager());
  const state = useSyncExternalStore(manager.subscribe, manager.getSnapshot, () => IDLE);
  useEffect(() => () => manager.reset(), [manager]);
  return { state, manager };
}
