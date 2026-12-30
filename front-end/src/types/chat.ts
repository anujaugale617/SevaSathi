import type { InterviewReply } from "./interview";
import type { LocaleCode } from "./profile";

export interface ChatTurn {
  role: "visitor" | "assistant";
  text: string;
}

export interface ChatReply {
  status: "generated" | "catalog_only";
  answer: string;
  language: LocaleCode;
  sources: Array<{ scheme_id: string; name: string; official_url: string; last_verified_date: string }>;
  identifiers_removed: boolean;
  interview: InterviewReply | null;
}
