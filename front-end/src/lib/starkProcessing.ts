/** Shared, request-scoped state machine. Timers never invent backend stages. */
export const STARK_MODES = {
  searching: { label: "Searching Available Schemes", detail: "Loading SevaSathi’s reviewed scheme catalogue." },
  analyzing: { label: "Understanding Citizen Information", detail: "Working with the details you provided." },
  matching: { label: "Comparing Eligibility Criteria", detail: "Comparing your details with catalogue rules." },
  eligibility: { label: "Comparing Eligibility Criteria", detail: "Requesting a rule-based check, not official approval." },
  fetching: { label: "Fetching Official Information", detail: "Retrieving information from an official source." },
  documents: { label: "Reviewing Document Requirements", detail: "Checking supplied details and document requirements; no identity verification." },
  recommendations: { label: "Preparing Recommendations", detail: "Requesting your application plan from SevaSathi." },
  waiting: { label: "Processing Your Request", detail: "Waiting for SevaSathi’s response." },
  extended: { label: "Processing Is Taking Longer", detail: "The request is taking longer. You can keep browsing." },
  almost: { label: "Response Received", detail: "The server has responded. Reading the result." },
  generating: { label: "Finalizing Results", detail: "Preparing the response for display." },
  completed: { label: "Request Completed", detail: "The result is ready." },
} as const;

export type StarkMode = keyof typeof STARK_MODES;
export type StarkState = { requestId: number; mode: StarkMode | "idle"; active: boolean };
export const IDLE: StarkState = { requestId: 0, mode: "idle", active: false };
export type ProcessingEvent = "response_received" | "response_ready";

export class StarkAIProcessingManager {
  private state: StarkState = IDLE;
  private sequence = 0;
  private listeners = new Set<() => void>();
  private timers: ReturnType<typeof setTimeout>[] = [];

  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  private publish(state: StarkState) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
  private clearTimers() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }
  isCurrent = (id: number) => this.state.requestId === id && this.state.active;
  begin = (mode: Exclude<StarkMode, "completed"> = "waiting") => {
    this.clearTimers();
    const id = ++this.sequence;
    this.publish({ requestId: id, mode, active: true });
    this.timers.push(setTimeout(() => {
      if (this.state.mode !== "almost" && this.state.mode !== "generating") this.stage(id, "extended");
    }, 12000));
    return id;
  };
  /** Only explicit operation/transport events call this, never simulated progress. */
  stage = (id: number, mode: Exclude<StarkMode, "completed">) => {
    if (this.isCurrent(id)) this.publish({ requestId: id, mode, active: true });
  };
  event = (id: number, event: ProcessingEvent) => {
    this.stage(id, event === "response_received" ? "almost" : "generating");
  };
  complete = (id: number) => {
    if (!this.isCurrent(id)) return;
    this.clearTimers();
    this.publish({ requestId: id, mode: "completed", active: false });
    this.timers.push(setTimeout(() => {
      if (this.state.requestId === id) this.publish({ requestId: id, mode: "idle", active: false });
    }, 1400));
  };
  fail = (id: number) => {
    if (!this.isCurrent(id)) return;
    this.clearTimers();
    this.publish({ requestId: id, mode: "idle", active: false });
  };
  reset = () => {
    this.clearTimers();
    this.publish({ requestId: ++this.sequence, mode: "idle", active: false });
  };
}
