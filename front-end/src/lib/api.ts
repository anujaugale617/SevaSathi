import type {
  ApiResponse,
  LocaleCode,
  ModuleStatusItem,
  PlatformMetadata,
  ProfileReadinessSummary,
  UniversalCitizenProfileInput,
  UniversalCitizenProfileRecord,
} from "@/types/profile";
import type {
  EligibilityEvaluationRequest,
  MultiSchemeFinderResponse,
  SchemeDetail,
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

async function request<T>(
  path: string,
  options: RequestInit = {},
  locale: LocaleCode = "en"
): Promise<ApiResponse<T>> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "Accept-Language": locale,
      ...(options.headers || {}),
    },
    cache: "no-store",
  });

  let json: unknown = null;
  try {
    json = await response.json();
  } catch {
    throw new Error(`Server returned unexpected response (${response.status}).`);
  }

  if (!response.ok) {
    const errObj = json as { detail?: string | Array<{ msg?: string; loc?: string[] }>; message?: string };
    if (Array.isArray(errObj?.detail)) {
      const first = errObj.detail[0];
      const field = first?.loc?.slice(1).join(".") || "field";
      throw new Error(`${field}: ${first?.msg || "Invalid value."}`);
    }
    throw new Error(errObj?.detail || errObj?.message || `Request failed (${response.status}).`);
  }

  return json as ApiResponse<T>;
}

export async function fetchMetadata(locale: LocaleCode = "en"): Promise<PlatformMetadata> {
  const res = await request<PlatformMetadata>("/metadata", { method: "GET" }, locale);
  return res.data;
}

export async function fetchModuleStatuses(locale: LocaleCode = "en"): Promise<ModuleStatusItem[]> {
  const res = await request<ModuleStatusItem[]>("/modules/status", { method: "GET" }, locale);
  return res.data;
}

export async function validateProfile(
  payload: UniversalCitizenProfileInput,
  locale: LocaleCode
): Promise<ApiResponse<ProfileReadinessSummary>> {
  return request<ProfileReadinessSummary>(
    "/profiles/validate",
    { method: "POST", body: JSON.stringify(payload) },
    locale
  );
}

export async function createProfile(
  payload: UniversalCitizenProfileInput,
  locale: LocaleCode
): Promise<ApiResponse<UniversalCitizenProfileRecord>> {
  return request<UniversalCitizenProfileRecord>(
    "/profiles",
    { method: "POST", body: JSON.stringify(payload) },
    locale
  );
}

export async function listProfiles(
  locale: LocaleCode = "en"
): Promise<UniversalCitizenProfileRecord[]> {
  const res = await request<UniversalCitizenProfileRecord[]>(
    "/profiles",
    { method: "GET" },
    locale
  );
  return res.data;
}

export async function deleteProfile(
  profileId: string,
  locale: LocaleCode = "en"
): Promise<void> {
  await request<{ profile_id: string; status: string }>(
    `/profiles/${encodeURIComponent(profileId)}`,
    { method: "DELETE" },
    locale
  );
}

export async function fetchSchemes(
  params: { q?: string; category?: string; occupation?: string } = {},
  locale: LocaleCode = "en"
): Promise<SchemeListPayload> {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.category) qs.set("category", params.category);
  if (params.occupation) qs.set("occupation", params.occupation);
  const queryStr = qs.toString() ? `?${qs.toString()}` : "";
  const res = await request<SchemeListPayload>(
    `/schemes${queryStr}`,
    { method: "GET" },
    locale
  );
  return res.data;
}

export async function fetchSchemeDetail(
  schemeId: string,
  locale: LocaleCode = "en"
): Promise<SchemeDetail> {
  const res = await request<SchemeDetail>(
    `/schemes/${encodeURIComponent(schemeId)}`,
    { method: "GET" },
    locale
  );
  return res.data;
}

export async function evaluateEligibility(
  payload: EligibilityEvaluationRequest,
  locale: LocaleCode = "en"
): Promise<MultiSchemeFinderResponse> {
  const res = await request<MultiSchemeFinderResponse>(
    "/eligibility/evaluate",
    { method: "POST", body: JSON.stringify(payload) },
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
    { method: "POST", body: JSON.stringify(payload) },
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
    document_evidence?: StarkBlueprintRequest["document_evidence"];
    target_language: LocaleCode;
    user_question?: string | null;
  },
  locale: LocaleCode = "en"
): Promise<StarkAIEnvelope> {
  const res = await request<StarkAIEnvelope>(
    "/stark/generate",
    { method: "POST", body: JSON.stringify(payload) },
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
    { method: "POST", body: JSON.stringify(payload) },
    locale
  );
  return res.data;
}

export async function downloadReadinessExport(
  payload: ReadinessRequest,
  format: "markdown" | "json",
  locale: LocaleCode = "en"
): Promise<string> {
  const response = await fetch(`${API_BASE}/readiness/export?format=${format}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept-Language": locale,
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Export failed (${response.status}).`);
  }
  return response.text();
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
    { method: "POST", body: JSON.stringify(payload) },
    locale
  );
  return res.data;
}

export async function revokeAssistedSession(
  sessionId: string,
  locale: LocaleCode = "en"
): Promise<AssistedSessionPublic> {
  const res = await request<AssistedSessionPublic>(
    `/assisted/sessions/${encodeURIComponent(sessionId)}/revoke`,
    { method: "POST" },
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
