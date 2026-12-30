import { DICTIONARIES } from "./i18n";
import { profileToken } from "./profiles";
import type { ProcessingEvent } from "./starkProcessing";
import type {
  ApiResponse,
  LocaleCode,
  PlatformMetadata,
  ProfileReadinessSummary,
  UniversalCitizenProfileInput,
  UniversalCitizenProfileRecord,
} from "@/types/profile";
import type { ChatReply, ChatTurn } from "@/types/chat";
import type { InterviewRequest } from "@/types/interview";
import type {
  EligibilityEvaluationRequest,
  MultiSchemeFinderResponse,
  SchemeListPayload,
} from "@/types/scheme";
import type {
  StarkAIEnvelope,
  StarkBlueprintRequest,
  StarkBlueprintResponse,
  StarkCapability,
  StarkStatusInfo,
  UploadValidationResponse,
} from "@/types/phase3";
import type {
  ApplicationReadinessReport,
  AssistedReadinessSummary,
  AssistedSessionCreatedResponse,
  AssistedSessionPublic,
  ConsentScope,
  DeadlineItem,
  HelperMode,
  ReadinessRequest,
} from "@/types/phase4";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ||
  "http://127.0.0.1:8000/api/v1";

export class ApiError extends Error {
  constructor(message: string, public code: string, public status = 0, public fields: Array<{field: string; code: string}> = []) {
    super(message);
    this.name = "ApiError";
  }
}

function errorMessage(code: string, locale: LocaleCode): string {
  const t = DICTIONARIES[locale].errors;
  const messages: Record<string, string> = {
    unreachable: t.unreachable, timeout: t.timeout, invalid_input: t.invalid,
    access_denied: t.access, forbidden: t.access, unauthorized: t.access, not_found: t.notFound, payload_too_large: t.tooLarge,
    rate_limited: t.rateLimited, blocked_no_api_key: t.aiUnavailable,
    error_provider_unavailable: t.aiUnavailable, ai_unavailable: t.aiUnavailable,
  };
  return messages[code] || t.server;
}

async function request<T>(
  path: string,
  options: RequestInit & { profileId?: string | null; onProcessing?: (event: ProcessingEvent) => void } = {},
  locale: LocaleCode = "en",
  format: "json" | "text" = "json"
): Promise<ApiResponse<T>> {
  const controller = new AbortController();
  const { profileId, signal, onProcessing, ...init } = options;
  const token = profileToken(profileId);
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel);
  if (signal?.aborted) cancel();
  const timer = setTimeout(cancel, path.startsWith("/stark/") ? 45000 : 20000);
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "Accept-Language": locale,
        ...(token ? { "X-Profile-Token": token } : {}),
        ...(init.headers || {}),
      },
      cache: "no-store",
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      const code = body?.error?.code || (response.status === 422 || response.status === 400 ? "invalid_input" : "server_error");
      throw new ApiError(errorMessage(code, locale), code, response.status, body?.error?.fields || []);
    }
    onProcessing?.("response_received");
    if (format === "text") return {ok: true, message: "", data: await response.text() as T};
    const result = await response.json() as ApiResponse<T>;
    if (!result || result.ok !== true || result.data == null) throw new ApiError(errorMessage("server_error", locale), "server_error");
    onProcessing?.("response_ready");
    return result;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const code = signal?.aborted ? "cancelled" : controller.signal.aborted ? "timeout" : error instanceof TypeError ? "unreachable" : "server_error";
    throw new ApiError(errorMessage(code, locale), code);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

export async function fetchMetadata(locale: LocaleCode = "en"): Promise<PlatformMetadata> {
  const res = await request<PlatformMetadata>("/metadata", { method: "GET" }, locale);
  return res.data;
}

export async function createProfile(
  payload: UniversalCitizenProfileInput,
  locale: LocaleCode
): Promise<UniversalCitizenProfileRecord & { owner_token: string }> {
  const res = await request<UniversalCitizenProfileRecord & { owner_token: string }>(
    "/profiles",
    { method: "POST", body: JSON.stringify(payload) },
    locale
  );
  return res.data;
}

const profilePath = (id: string) => `/profiles/${encodeURIComponent(id)}`;

export async function fetchProfile(id: string, locale: LocaleCode): Promise<UniversalCitizenProfileRecord> {
  return (await request<UniversalCitizenProfileRecord>(profilePath(id), { profileId: id }, locale)).data;
}

export async function updateProfile(
  id: string,
  payload: UniversalCitizenProfileInput,
  locale: LocaleCode
): Promise<UniversalCitizenProfileRecord> {
  const options = { method: "PUT", body: JSON.stringify(payload), profileId: id };
  return (await request<UniversalCitizenProfileRecord>(profilePath(id), options, locale)).data;
}

export async function deleteProfile(id: string, locale: LocaleCode): Promise<void> {
  await request(profilePath(id), { method: "DELETE", profileId: id }, locale);
}

export async function sendChat(
  payload: { message: string; history: ChatTurn[]; preferred_language: LocaleCode; interview?: InterviewRequest; profile_id?: string | null },
  signal: AbortSignal,
  onProcessing?: (event: ProcessingEvent) => void
): Promise<ChatReply> {
  const options = { method: "POST", body: JSON.stringify(payload), signal, onProcessing, profileId: payload.profile_id };
  const reply = (await request<ChatReply>("/stark/chat", options, payload.preferred_language)).data;
  if (typeof reply.answer !== "string" || !reply.answer.trim() || !Array.isArray(reply.sources)) {
    throw new ApiError(errorMessage("server_error", payload.preferred_language), "server_error");
  }
  return reply;
}

// The catalog is public and the same in every language, so one copy serves all pages.
let catalog: Promise<SchemeListPayload> | null = null;

export function fetchSchemes(locale: LocaleCode): Promise<SchemeListPayload> {
  catalog ??= request<SchemeListPayload>("/schemes", {}, locale)
    .then((res) => res.data)
    .catch((err) => {
      catalog = null;
      throw err;
    });
  return catalog;
}

export async function evaluateEligibility(
  payload: EligibilityEvaluationRequest,
  locale: LocaleCode = "en"
): Promise<MultiSchemeFinderResponse> {
  const res = await request<MultiSchemeFinderResponse>(
    "/eligibility/evaluate",
    { method: "POST", body: JSON.stringify(payload), profileId: payload.profile_id },
    locale
  );
  return res.data;
}

export async function fetchStarkStatus(locale: LocaleCode = "en"): Promise<StarkStatusInfo> {
  const res = await request<StarkStatusInfo>("/stark/status", { method: "GET" }, locale);
  return res.data;
}

export async function fetchStarkBlueprint(
  payload: StarkBlueprintRequest,
  locale: LocaleCode = "en"
): Promise<StarkBlueprintResponse> {
  const res = await request<StarkBlueprintResponse>(
    "/stark/blueprint",
    { method: "POST", body: JSON.stringify(payload), profileId: payload.profile_id },
    locale
  );
  return res.data;
}

export async function generateStarkAI(
  payload: {
    capability: StarkCapability;
    scheme_id: string;
    profile_id?: string | null;
    profile?: StarkBlueprintRequest["profile"];
    facts?: StarkBlueprintRequest["facts"];
    document_evidence?: StarkBlueprintRequest["document_evidence"];
    target_language: LocaleCode;
    supplemental_answers?: StarkBlueprintRequest["supplemental_answers"];
    user_question?: string | null;
  },
  locale: LocaleCode = "en"
): Promise<StarkAIEnvelope> {
  const res = await request<StarkAIEnvelope>(
    "/stark/generate",
    { method: "POST", body: JSON.stringify(payload), profileId: payload.profile_id },
    locale
  );
  return res.data;
}

export async function validateDocumentUpload(
  payload: {
    document_id: string;
    filename: string;
    content_type: string;
    content_base64: string;
    existing_hashes?: string[];
  },
  locale: LocaleCode = "en"
): Promise<UploadValidationResponse> {
  const res = await request<UploadValidationResponse>(
    "/documents/validate-upload",
    { method: "POST", body: JSON.stringify(payload) },
    locale
  );
  return res.data;
}

export async function fetchReadinessReport(
  payload: ReadinessRequest,
  locale: LocaleCode = "en"
): Promise<ApplicationReadinessReport> {
  const res = await request<ApplicationReadinessReport>(
    "/readiness/report",
    { method: "POST", body: JSON.stringify(payload), profileId: payload.profile_id },
    locale
  );
  return res.data;
}

/** The blueprint as a JSON file, from the same export the checklist uses. */
export async function exportBlueprint(payload: ReadinessRequest, locale: LocaleCode): Promise<string> {
  const options = { method: "POST", body: JSON.stringify(payload), profileId: payload.profile_id };
  return (await request<string>("/readiness/export?format=blueprint", options, locale, "text")).data;
}

export async function fetchDeadlines(locale: LocaleCode = "en"): Promise<DeadlineItem[]> {
  const res = await request<DeadlineItem[]>("/deadlines", { method: "GET" }, locale);
  return res.data;
}

export async function createAssistedSession(
  payload: {
    profile_id: string;
    helper_mode: HelperMode;
    helper_label: string;
    consent_granted: boolean;
    consent_scopes: ConsentScope[];
    expires_in_hours: number;
  },
  locale: LocaleCode = "en"
): Promise<AssistedSessionCreatedResponse> {
  const res = await request<AssistedSessionCreatedResponse>(
    "/assisted/sessions",
    { method: "POST", body: JSON.stringify(payload), profileId: payload.profile_id },
    locale
  );
  return res.data;
}

export async function revokeAssistedSession(
  sessionId: string,
  profileId: string,
  locale: LocaleCode = "en"
): Promise<AssistedSessionPublic> {
  const res = await request<AssistedSessionPublic>(
    `/assisted/sessions/${encodeURIComponent(sessionId)}/revoke`,
    { method: "POST", profileId },
    locale
  );
  return res.data;
}

export async function fetchAssistedReadiness(
  sessionId: string,
  schemeId: string,
  token: string,
  locale: LocaleCode = "en"
): Promise<AssistedReadinessSummary> {
  const res = await request<AssistedReadinessSummary>(
    `/assisted/sessions/${encodeURIComponent(sessionId)}/readiness?scheme_id=${encodeURIComponent(schemeId)}`,
    {
      method: "GET",
      headers: { "X-Assisted-Token": token },
    },
    locale
  );
  return res.data;
}

export async function fetchStarkContext(id: string, locale: LocaleCode) {
  return (await request<import("@/types/interview").CitizenFacts>(profilePath(id) + "/stark-context", { profileId: id }, locale)).data;
}
export async function exportProfile(id: string, locale: LocaleCode) {
  return (await request<UniversalCitizenProfileRecord>(profilePath(id) + "/export", { profileId: id }, locale)).data;
}
