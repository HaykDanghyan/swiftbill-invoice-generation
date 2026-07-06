import { Ionicons } from "@expo/vector-icons";
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  RouteProp,
} from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useMemo, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { Button, Card, Field } from "../components/ui";
import { colors, font, radius, spacing } from "../theme";
import { createInvoice, listClients, sendInvoice } from "../api";
import type { Client, LineItem } from "../types";
import type { RootStackParamList } from "../navigation";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Rt = RouteProp<RootStackParamList, "InvoiceBuilder">;

interface DraftLine {
  description: string;
  quantity: string;
  unitAmount: string;
}

function fmt(cents: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-CA", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(2)}`;
  }
}

export default function InvoiceBuilderScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Rt>();

  const prefill = route.params;

  const [clients, setClients] = useState<Client[]>([]);
  const [clientId, setClientId] = useState<string | null>(
    prefill?.clientId ?? null
  );

  const [lines, setLines] = useState<DraftLine[]>([
    {
      description: prefill?.description ?? "",
      quantity: "1",
      unitAmount: prefill?.amount != null ? String(prefill.amount) : "",
    },
  ]);
  const [taxRate, setTaxRate] = useState("13");
  const [discountType, setDiscountType] = useState<"percent" | "amount">(
    "percent"
  );
  const [discountValue, setDiscountValue] = useState("");
  const [notes, setNotes] = useState("");
  const [currency, setCurrency] = useState<"cad" | "usd">(
    prefill?.currency ?? "cad"
  );
  const [dueInDays, setDueInDays] = useState("7");
  const [saving, setSaving] = useState(false);

  // Reload clients every time the screen regains focus (e.g. after returning
  // from the New Client page). Once the list is loaded, select the client id
  // passed back from the New Client page so the new client is preselected.
  const pendingClientId = route.params?.clientId;
  useFocusEffect(
    useCallback(() => {
      let active = true;
      listClients()
        .then((cs) => {
          if (!active) return;
          setClients(cs);
          if (pendingClientId && cs.some((c) => c.id === pendingClientId)) {
            setClientId(pendingClientId);
          }
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [pendingClientId])
  );

  const totals = useMemo(() => {
    const subtotal = lines.reduce((sum, l) => {
      const q = Number(l.quantity) || 0;
      const u = Number(l.unitAmount) || 0;
      return sum + Math.round(q * u * 100);
    }, 0);
    const dv = Number(discountValue) || 0;
    let discount =
      discountType === "percent"
        ? Math.round((subtotal * dv) / 100)
        : Math.round(dv * 100);
    discount = Math.max(0, Math.min(discount, subtotal));
    const taxable = subtotal - discount;
    const tax = Math.round((taxable * (Number(taxRate) || 0)) / 100);
    return { subtotal, discount, tax, total: taxable + tax };
  }, [lines, discountValue, discountType, taxRate]);

  function updateLine(i: number, patch: Partial<DraftLine>) {
    setLines((prev) =>
      prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l))
    );
  }
  function addLine() {
    setLines((p) => [...p, { description: "", quantity: "1", unitAmount: "" }]);
  }
  function removeLine(i: number) {
    setLines((p) => (p.length === 1 ? p : p.filter((_, idx) => idx !== i)));
  }

  async function save() {
    const lineItems: LineItem[] = lines
      .filter((l) => l.description.trim() && Number(l.unitAmount) > 0)
      .map((l) => ({
        description: l.description.trim(),
        quantity: Number(l.quantity) || 1,
        unitAmount: Number(l.unitAmount),
      }));

    if (lineItems.length === 0) {
      Alert.alert("Add a line item", "Enter at least one item with a price.");
      return;
    }

    if (!clientId) {
      Alert.alert("Select a client", "Choose a client or add a new one.");
      return;
    }
    const clientPayload = { clientId };

    setSaving(true);
    try {
      const invoice = await createInvoice({
        ...clientPayload,
        lineItems,
        taxRate: Number(taxRate) || 0,
        discount: Number(discountValue)
          ? { type: discountType, value: Number(discountValue) }
          : null,
        notes,
        currency,
        dueInDays: Number(dueInDays) || 7,
      });

      // Immediately send so the client actually receives the invoice
      // (email via Stripe / Resend, and SMS if Twilio is configured).
      try {
        const { invoice: sent } = await sendInvoice(invoice.id);
        const sentTo = [sent.clientEmail, sent.clientPhone]
          .filter(Boolean)
          .join(" and ");
        nav.replace("InvoiceDetail", { id: invoice.id });
        Alert.alert(
          "Invoice sent",
          sentTo
            ? `${sent.number} was sent to ${sentTo}.`
            : `${sent.number} was created and sent.`
        );
      } catch (sendErr: any) {
        // Draft was created but delivery failed — take them to the detail
        // screen where they can review and retry "Send".
        nav.replace("InvoiceDetail", { id: invoice.id });
        Alert.alert(
          "Invoice created, but not delivered",
          `${sendErr.message}\n\nOpen the invoice and tap "Send" to retry.`
        );
      }
    } catch (e: any) {
      Alert.alert("Could not create invoice", e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1 }}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator
      >
        {/* Client */}
        <Card style={{ marginBottom: spacing.lg }}>
          <Text style={styles.section}>Client</Text>
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
          >
            <Pressable
              onPress={() =>
                nav.navigate("ClientForm", { returnTo: "InvoiceBuilder" })
              }
              style={[styles.chip, styles.chipNew]}
            >
              <Ionicons name="add" size={14} color={colors.navy} />
              <Text style={styles.chipText}>New</Text>
            </Pressable>
            {clients.map((c) => {
              const active = clientId === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setClientId(c.id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Card>

        {/* Line items */}
        <Card style={{ marginBottom: spacing.lg }}>
          <Text style={styles.section}>Items</Text>
          {lines.map((l, i) => (
            <View key={i} style={styles.lineItem}>
              <TextInput
                style={[styles.input, { marginBottom: spacing.sm }]}
                placeholder="Description"
                placeholderTextColor={colors.textMuted}
                value={l.description}
                onChangeText={(v) => updateLine(i, { description: v })}
              />
              <View style={styles.lineRow}>
                <TextInput
                  style={[styles.input, styles.qty]}
                  placeholder="Qty"
                  placeholderTextColor={colors.textMuted}
                  value={l.quantity}
                  onChangeText={(v) => updateLine(i, { quantity: v })}
                  keyboardType="decimal-pad"
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Unit price"
                  placeholderTextColor={colors.textMuted}
                  value={l.unitAmount}
                  onChangeText={(v) => updateLine(i, { unitAmount: v })}
                  keyboardType="decimal-pad"
                />
                <Pressable onPress={() => removeLine(i)} style={styles.trash}>
                  <Ionicons name="trash-outline" size={20} color={colors.red} />
                </Pressable>
              </View>
            </View>
          ))}
          <Pressable onPress={addLine} style={styles.addLine}>
            <Ionicons name="add-circle-outline" size={20} color={colors.sky} />
            <Text style={styles.addLineText}>Add item</Text>
          </Pressable>
        </Card>

        {/* Adjustments */}
        <Card style={{ marginBottom: spacing.lg }}>
          <Text style={styles.section}>Tax & discount</Text>
          <Field
            label="Tax rate (%)"
            value={taxRate}
            onChangeText={setTaxRate}
            keyboardType="decimal-pad"
          />
          <Text style={styles.label}>Discount</Text>
          <View style={styles.lineRow}>
            <View style={styles.segment}>
              {(["percent", "amount"] as const).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setDiscountType(t)}
                  style={[
                    styles.segmentBtn,
                    discountType === t && styles.segmentActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      discountType === t && styles.segmentTextActive,
                    ]}
                  >
                    {t === "percent" ? "%" : "$"}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              value={discountValue}
              onChangeText={setDiscountValue}
              keyboardType="decimal-pad"
            />
          </View>
        </Card>

        {/* Options */}
        <Card style={{ marginBottom: spacing.lg }}>
          <Text style={styles.section}>Options</Text>
          <Text style={styles.label}>Currency</Text>
          <View style={[styles.segment, { marginBottom: spacing.md }]}>
            {(["cad", "usd"] as const).map((c) => (
              <Pressable
                key={c}
                onPress={() => setCurrency(c)}
                style={[styles.segmentBtn, currency === c && styles.segmentActive]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    currency === c && styles.segmentTextActive,
                  ]}
                >
                  {c.toUpperCase()}
                </Text>
              </Pressable>
            ))}
          </View>
          <Field
            label="Due in (days)"
            value={dueInDays}
            onChangeText={setDueInDays}
            keyboardType="number-pad"
          />
          <Field
            label="Notes"
            value={notes}
            onChangeText={setNotes}
            placeholder="Thanks for your business!"
            multiline
          />
        </Card>

        {/* Totals */}
        <Card style={{ marginBottom: spacing.lg }}>
          <TotalRow label="Subtotal" value={fmt(totals.subtotal, currency)} />
          {totals.discount > 0 ? (
            <TotalRow
              label="Discount"
              value={`-${fmt(totals.discount, currency)}`}
            />
          ) : null}
          {totals.tax > 0 ? (
            <TotalRow label={`Tax (${taxRate}%)`} value={fmt(totals.tax, currency)} />
          ) : null}
          <View style={styles.divider} />
          <TotalRow label="Total" value={fmt(totals.total, currency)} bold />
        </Card>

        <Button
          title={saving ? "Sending…" : "Create & Send Invoice"}
          onPress={save}
          loading={saving}
          variant="success"
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function TotalRow({
  label,
  value,
  bold,
}: {
  label: string;
  value: string;
  bold?: boolean;
}) {
  return (
    <View style={styles.totalRow}>
      <Text style={[styles.totalLabel, bold && styles.totalBold]}>{label}</Text>
      <Text style={[styles.totalValue, bold && styles.totalBold]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: 120, flexGrow: 1 },
  section: {
    fontSize: font.h3,
    fontWeight: "800",
    color: colors.navy,
    marginBottom: spacing.md,
  },
  label: {
    fontSize: font.small,
    fontWeight: "600",
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  input: {
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: font.body,
    color: colors.text,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: spacing.sm,
  },
  chipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipNew: { borderStyle: "dashed", borderColor: colors.navy },
  chipText: { fontSize: font.small, fontWeight: "700", color: colors.navy },
  chipTextActive: { color: colors.textOnDark },
  lineItem: {
    marginBottom: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  lineRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  qty: { width: 70, textAlign: "center" },
  trash: { padding: spacing.sm },
  addLine: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  addLineText: { color: colors.sky, fontWeight: "700", fontSize: font.body },
  segment: {
    flexDirection: "row",
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  segmentBtn: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  segmentActive: { backgroundColor: colors.navy },
  segmentText: { fontWeight: "800", color: colors.navy },
  segmentTextActive: { color: colors.textOnDark },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
  },
  totalLabel: { fontSize: font.body, color: colors.textMuted },
  totalValue: { fontSize: font.body, color: colors.navy, fontWeight: "600" },
  totalBold: { fontWeight: "900", fontSize: font.h3, color: colors.navy },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.sm,
  },
});
