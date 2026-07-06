export type InvoiceStatus =
  | "draft"
  | "sent"
  | "viewed"
  | "paid"
  | "overdue";

export interface Client {
  id: string;
  name: string;
  email: string;
  phone: string;
  address?: string;
  taxNumber?: string;
  stripeCustomerId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LineItem {
  description: string;
  quantity: number;
  unitAmount: number;
  amountCents?: number;
}

export interface Discount {
  type: "percent" | "amount";
  value: number;
}

export interface InvoiceTotals {
  subtotal: string;
  discount: string;
  tax: string;
  total: string;
}

export interface DeliveryRecord {
  channel: "sms" | "email";
  ok: boolean;
  skipped?: boolean;
  error?: string;
  to?: string;
  at: string;
}

export interface Invoice {
  id: string;
  number: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  currency: string;
  lineItems: LineItem[];
  taxRate: number;
  discount: Discount | null;
  notes: string;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  status: InvoiceStatus;
  stripeInvoiceId: string | null;
  hostedInvoiceUrl: string | null;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
  sentAt: string | null;
  paidAt: string | null;
  paymentMethod?: string;
  delivery: DeliveryRecord[];
  totals: InvoiceTotals;
}

export interface DashboardSummary {
  outstanding: string;
  outstandingCents: number;
  paidThisMonth: string;
  paidThisMonthCents: number;
  overdueCount: number;
  totalInvoices: number;
  counts: Record<InvoiceStatus, number>;
}

export interface DashboardResponse {
  summary: DashboardSummary;
  recent: Invoice[];
}

export interface BusinessProfile {
  name: string;
  email: string;
  phone: string;
  address: string;
  taxNumber: string;
}
