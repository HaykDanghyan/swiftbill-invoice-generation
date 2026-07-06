import { getApiUrl } from "./config";
import type {
  Client,
  DashboardResponse,
  Discount,
  Invoice,
  LineItem,
} from "./types";

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const base = await getApiUrl();
  const url = `${base}${path}`;

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
  } catch (err: any) {
    throw new Error(
      `Cannot reach API at ${base}. Check the URL in Settings and that the server is running. (${err.message})`
    );
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : {};

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

// ── Dashboard ──
export function getDashboard() {
  return request<DashboardResponse>("/dashboard");
}

// ── Clients ──
export function listClients(search?: string) {
  const q = search ? `?search=${encodeURIComponent(search)}` : "";
  return request<{ clients: Client[] }>(`/clients${q}`).then((r) => r.clients);
}

export function getClient(id: string) {
  return request<{ client: Client }>(`/clients/${id}`).then((r) => r.client);
}

export function createClient(input: Partial<Client>) {
  return request<{ client: Client }>("/clients", {
    method: "POST",
    body: JSON.stringify(input),
  }).then((r) => r.client);
}

export function updateClient(id: string, input: Partial<Client>) {
  return request<{ client: Client }>(`/clients/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  }).then((r) => r.client);
}

// ── Invoices ──
export interface InvoiceFilter {
  status?: string;
  clientId?: string;
  search?: string;
}

export function listInvoices(filter: InvoiceFilter = {}) {
  const params = new URLSearchParams();
  if (filter.status) params.set("status", filter.status);
  if (filter.clientId) params.set("clientId", filter.clientId);
  if (filter.search) params.set("search", filter.search);
  const q = params.toString() ? `?${params.toString()}` : "";
  return request<{ invoices: Invoice[] }>(`/invoices${q}`).then(
    (r) => r.invoices
  );
}

export function getInvoice(id: string) {
  return request<{ invoice: Invoice }>(`/invoices/${id}`).then(
    (r) => r.invoice
  );
}

export interface CreateInvoiceInput {
  clientId?: string;
  client?: { name: string; email?: string; phone?: string };
  lineItems: LineItem[];
  taxRate?: number;
  discount?: Discount | null;
  notes?: string;
  dueInDays?: number;
  currency?: string;
}

export function createInvoice(input: CreateInvoiceInput) {
  return request<{ invoice: Invoice }>("/invoices", {
    method: "POST",
    body: JSON.stringify(input),
  }).then((r) => r.invoice);
}

export function sendInvoice(id: string, channels?: ("sms" | "email")[]) {
  return request<{ invoice: Invoice; link: string }>(`/invoices/${id}/send`, {
    method: "POST",
    body: JSON.stringify({ channels }),
  });
}

export function markPaid(id: string, method = "manual") {
  return request<{ invoice: Invoice }>(`/invoices/${id}/mark-paid`, {
    method: "POST",
    body: JSON.stringify({ method }),
  }).then((r) => r.invoice);
}

export function duplicateInvoice(id: string) {
  return request<{ invoice: Invoice }>(`/invoices/${id}/duplicate`, {
    method: "POST",
  }).then((r) => r.invoice);
}

// ── Voice ──
export interface VoiceParseResult {
  transcript: string;
  client: Client;
  parsed: {
    name: string;
    phone: string;
    email: string;
    amount: number;
    currency: "cad" | "usd";
    description: string;
  };
}

export async function checkApiHealth(): Promise<{
  ok: boolean;
  url: string;
  error?: string;
}> {
  const base = await getApiUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${base}/health`, {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timer);
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { ok: false, url: base, error: `HTTP ${res.status}${text ? `: ${text}` : ""}` };
    }
    return { ok: true, url: base };
  } catch (err: any) {
    clearTimeout(timer);
    const msg =
      err.name === "AbortError"
        ? "Timed out — phone cannot reach your computer on the network."
        : err.message || "Network request failed";
    return { ok: false, url: base, error: msg };
  }
}

function normalizeFileUri(uri: string) {
  if (uri.startsWith("file://") || uri.startsWith("content://")) {
    return uri;
  }
  return `file://${uri}`;
}

function audioFilePayload(uri: string) {
  const normalized = normalizeFileUri(uri);
  const lower = normalized.toLowerCase();
  const type = lower.endsWith(".caf")
    ? "audio/x-caf"
    : lower.endsWith(".wav")
    ? "audio/wav"
    : lower.endsWith(".mp4")
    ? "audio/mp4"
    : "audio/m4a";
  const name = lower.endsWith(".caf")
    ? "invoice.caf"
    : lower.endsWith(".wav")
    ? "invoice.wav"
    : "invoice.m4a";
  return { uri: normalized, name, type };
}

export async function parseVoiceInvoice(
  audioUri: string
): Promise<VoiceParseResult> {
  const base = await getApiUrl();
  const form = new FormData();
  form.append("audio", audioFilePayload(audioUri) as any);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000);

  let res: Response;
  try {
    res = await fetch(`${base}/voice/parse`, {
      method: "POST",
      body: form,
      signal: controller.signal,
    });
  } catch (err: any) {
    if (err.name === "AbortError") {
      throw new Error(
        `Voice upload timed out. Check API URL (${base}) and Wi-Fi connection.`
      );
    }
    throw new Error(
      `Cannot reach API at ${base}. Open Settings and set your computer's LAN IP (e.g. http://192.168.x.x:3500). Server running? (${err.message})`
    );
  } finally {
    clearTimeout(timeout);
  }

  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Invalid response from server (${res.status}).`);
  }

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as VoiceParseResult;
}

/** Parse transcript text only — lighter than audio upload (used with live speech). */
export async function parseVoiceText(
  transcript: string
): Promise<VoiceParseResult> {
  const base = await getApiUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  let res: Response;
  try {
    res = await fetch(`${base}/voice/parse-text`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ transcript }),
      signal: controller.signal,
    });
  } catch (err: any) {
    clearTimeout(timer);
    if (err.name === "AbortError") {
      throw new Error(
        `Request timed out. Check API URL (${base}) and your connection.`
      );
    }
    throw new Error(
      `Cannot reach API at ${base}. Open Settings and verify the server URL. (${err.message})`
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Invalid response from server (${res.status}).`);
  }

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as VoiceParseResult;
}
