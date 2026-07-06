import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBadge } from "./ui";
import { colors, font, radius, spacing } from "../theme";
import type { Invoice } from "../types";

export default function InvoiceRow({
  invoice,
  onPress,
}: {
  invoice: Invoice;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      <View style={{ flex: 1 }}>
        <Text style={styles.number}>{invoice.number}</Text>
        <Text style={styles.client} numberOfLines={1}>
          {invoice.clientName}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={styles.amount}>{invoice.totals.total}</Text>
        <View style={{ marginTop: 4 }}>
          <StatusBadge status={invoice.status} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.sm,
  },
  number: { fontSize: font.body, fontWeight: "800", color: colors.navy },
  client: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  amount: { fontSize: font.body, fontWeight: "800", color: colors.navy },
});
