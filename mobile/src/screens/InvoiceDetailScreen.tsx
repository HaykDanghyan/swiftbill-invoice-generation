import { Ionicons } from "@expo/vector-icons";
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  RouteProp,
} from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button, Card, StatusBadge } from "../components/ui";
import { colors, font, radius, spacing } from "../theme";
import {
  duplicateInvoice,
  getInvoice,
  markPaid,
  sendInvoice,
} from "../api";
import type { Invoice } from "../types";
import type { RootStackParamList } from "../navigation";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Rt = RouteProp<RootStackParamList, "InvoiceDetail">;

export default function InvoiceDetailScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Rt>();
  const { id } = route.params;

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const inv = await getInvoice(id);
      setInvoice(inv);
      nav.setOptions({ title: inv.number });
    } catch (e: any) {
      Alert.alert("Error", e.message);
    }
  }, [id, nav]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function doSend() {
    setBusy(true);
    try {
      const { link, invoice: updated } = await sendInvoice(id);
      setInvoice(updated);
      const buttons = [{ text: "OK" }];
      if (link) {
        buttons.push({
          text: "Open pay page",
          onPress: () => Linking.openURL(link),
        } as any);
      }
      Alert.alert(
        "Invoice sent",
        `Payment link delivered to ${updated.clientName}.`,
        buttons
      );
    } catch (e: any) {
      Alert.alert("Send failed", e.message);
    } finally {
      setBusy(false);
    }
  }

  function confirmMarkPaid() {
    Alert.alert("Mark as paid", "Record this invoice as paid?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Mark paid",
        onPress: async () => {
          setBusy(true);
          try {
            setInvoice(await markPaid(id, "manual"));
          } catch (e: any) {
            Alert.alert("Error", e.message);
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  async function doDuplicate() {
    setBusy(true);
    try {
      const dup = await duplicateInvoice(id);
      nav.replace("InvoiceDetail", { id: dup.id });
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!invoice) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.sky} size="large" />
      </View>
    );
  }

  const isPaid = invoice.status === "paid";
  const notSent = invoice.status === "draft";

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {/* Header */}
      <Card style={{ marginBottom: spacing.lg }}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.number}>{invoice.number}</Text>
            <Text style={styles.client}>{invoice.clientName}</Text>
          </View>
          <StatusBadge status={invoice.status} />
        </View>
        <Text style={styles.total}>{invoice.totals.total}</Text>
        <Text style={styles.due}>
          Due {new Date(invoice.dueDate).toLocaleDateString()}
        </Text>
      </Card>

      {/* Client contact */}
      <Card style={{ marginBottom: spacing.lg }}>
        <Text style={styles.section}>Bill to</Text>
        <Text style={styles.contact}>{invoice.clientName}</Text>
        {invoice.clientEmail ? (
          <Text style={styles.muted}>{invoice.clientEmail}</Text>
        ) : null}
        {invoice.clientPhone ? (
          <Text style={styles.muted}>{invoice.clientPhone}</Text>
        ) : null}
      </Card>

      {/* Line items */}
      <Card style={{ marginBottom: spacing.lg }}>
        <Text style={styles.section}>Items</Text>
        {invoice.lineItems.map((li, i) => (
          <View key={i} style={styles.itemRow}>
            <Text style={styles.itemDesc}>
              {li.description}{" "}
              <Text style={styles.muted}>× {li.quantity}</Text>
            </Text>
            <Text style={styles.itemAmt}>
              {fmt(li.amountCents ?? 0, invoice.currency)}
            </Text>
          </View>
        ))}
        <View style={styles.divider} />
        <Row label="Subtotal" value={invoice.totals.subtotal} />
        {invoice.discountCents > 0 ? (
          <Row label="Discount" value={`-${invoice.totals.discount}`} />
        ) : null}
        {invoice.taxCents > 0 ? (
          <Row label={`Tax (${invoice.taxRate}%)`} value={invoice.totals.tax} />
        ) : null}
        <Row label="Total" value={invoice.totals.total} bold />
        {invoice.notes ? (
          <Text style={[styles.muted, { marginTop: spacing.md }]}>
            {invoice.notes}
          </Text>
        ) : null}
      </Card>

      {/* Status timeline */}
      <Card style={{ marginBottom: spacing.lg }}>
        <Text style={styles.section}>Activity</Text>
        <Timeline
          done
          label="Created"
          at={invoice.createdAt}
        />
        <Timeline
          done={Boolean(invoice.sentAt)}
          label="Sent"
          at={invoice.sentAt}
        />
        <Timeline
          done={isPaid}
          label={isPaid ? `Paid (${invoice.paymentMethod || "stripe"})` : "Paid"}
          at={invoice.paidAt}
          last
        />
        {invoice.delivery?.length ? (
          <View style={{ marginTop: spacing.sm }}>
            {invoice.delivery.map((d, i) => (
              <Text key={i} style={styles.delivery}>
                {d.ok ? "✓" : "✗"} {d.channel.toUpperCase()}
                {d.skipped ? " (skipped — no key)" : ""}
                {d.error ? ` — ${d.error}` : ""}
              </Text>
            ))}
          </View>
        ) : null}
      </Card>

      {/* Actions */}
      {invoice.hostedInvoiceUrl ? (
        <Button
          title="Open Stripe pay page"
          variant="accent"
          onPress={() => Linking.openURL(invoice.hostedInvoiceUrl!)}
          style={{ marginBottom: spacing.md }}
        />
      ) : null}

      {!isPaid ? (
        <Button
          title={notSent ? "Send Invoice" : "Resend Invoice"}
          onPress={doSend}
          loading={busy}
          style={{ marginBottom: spacing.md }}
        />
      ) : null}

      {!isPaid ? (
        <Button
          title="Mark as Paid"
          variant="success"
          onPress={confirmMarkPaid}
          disabled={busy}
          style={{ marginBottom: spacing.md }}
        />
      ) : null}

      <Button
        title="Duplicate"
        variant="outline"
        onPress={doDuplicate}
        disabled={busy}
      />
    </ScrollView>
  );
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

function Row({
  label,
  value,
  bold,
}: {
  label: string;
  value: string;
  bold?: boolean;
}) {
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.summaryLabel, bold && styles.bold]}>{label}</Text>
      <Text style={[styles.summaryValue, bold && styles.bold]}>{value}</Text>
    </View>
  );
}

function Timeline({
  done,
  label,
  at,
  last,
}: {
  done: boolean;
  label: string;
  at?: string | null;
  last?: boolean;
}) {
  return (
    <View style={styles.tlRow}>
      <View style={styles.tlIconCol}>
        <Ionicons
          name={done ? "checkmark-circle" : "ellipse-outline"}
          size={22}
          color={done ? colors.green : colors.border}
        />
        {!last ? <View style={styles.tlLine} /> : null}
      </View>
      <View style={{ flex: 1, paddingBottom: last ? 0 : spacing.md }}>
        <Text style={[styles.tlLabel, !done && { color: colors.textMuted }]}>
          {label}
        </Text>
        {at ? (
          <Text style={styles.tlDate}>
            {new Date(at).toLocaleString()}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  number: { fontSize: font.h2, fontWeight: "900", color: colors.navy },
  client: { fontSize: font.body, color: colors.textMuted, marginTop: 2 },
  total: {
    fontSize: 34,
    fontWeight: "900",
    color: colors.navy,
    marginTop: spacing.md,
  },
  due: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  section: {
    fontSize: font.h3,
    fontWeight: "800",
    color: colors.navy,
    marginBottom: spacing.md,
  },
  contact: { fontSize: font.body, fontWeight: "700", color: colors.navy },
  muted: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
  },
  itemDesc: { flex: 1, fontSize: font.body, color: colors.text },
  itemAmt: { fontSize: font.body, color: colors.navy, fontWeight: "600" },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.sm,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: spacing.xs,
  },
  summaryLabel: { fontSize: font.body, color: colors.textMuted },
  summaryValue: { fontSize: font.body, color: colors.navy, fontWeight: "600" },
  bold: { fontWeight: "900", fontSize: font.h3, color: colors.navy },
  tlRow: { flexDirection: "row" },
  tlIconCol: { alignItems: "center", marginRight: spacing.md, width: 22 },
  tlLine: { width: 2, flex: 1, backgroundColor: colors.border, marginTop: 2 },
  tlLabel: { fontSize: font.body, fontWeight: "700", color: colors.navy },
  tlDate: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  delivery: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
});
