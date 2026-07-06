export type InvoicePrefill = {
  description?: string;
  amount?: number;
  currency?: "cad" | "usd";
};

export type RootStackParamList = {
  Main: undefined;
  InvoiceBuilder: ({ clientId?: string } & InvoicePrefill) | undefined;
  InvoiceDetail: { id: string };
  ClientForm: { id?: string; returnTo?: keyof RootStackParamList } | undefined;
  VoiceCapture: undefined;
};
