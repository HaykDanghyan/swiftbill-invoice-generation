import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import InvoiceRow from "../components/InvoiceRow";
import { Card, Empty, ScreenTitle } from "../components/ui";
import { colors, font, radius, shadow, spacing } from "../theme";
import { getDashboard } from "../api";
import type { DashboardResponse } from "../types";
import type { RootStackParamList } from "../navigation";

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function DashboardScreen() {
  const nav = useNavigation<Nav>();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await getDashboard());
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const s = data?.summary;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
      >
        <ScreenTitle title="Dashboard" subtitle="Your cash flow at a glance" />

        {error ? (
          <Card style={{ borderColor: colors.red }}>
            <Text style={{ color: colors.red, fontWeight: "700" }}>
              Connection error
            </Text>
            <Text style={{ color: colors.textMuted, marginTop: 4 }}>
              {error}
            </Text>
          </Card>
        ) : null}

        <View style={styles.statRow}>
          <Stat
            label="Outstanding"
            value={s?.outstanding ?? "—"}
            color={colors.amber}
          />
          <Stat
            label="Paid this month"
            value={s?.paidThisMonth ?? "—"}
            color={colors.green}
          />
        </View>
        <View style={styles.statRow}>
          <Stat
            label="Overdue"
            value={String(s?.overdueCount ?? 0)}
            color={colors.red}
          />
          <Stat
            label="Total invoices"
            value={String(s?.totalInvoices ?? 0)}
            color={colors.sky}
          />
        </View>

        <Text style={styles.sectionTitle}>Recent invoices</Text>
        {data && data.recent.length === 0 ? (
          <Empty text="No invoices yet. Tap + to create one." />
        ) : (
          data?.recent.map((inv) => (
            <InvoiceRow
              key={inv.id}
              invoice={inv}
              onPress={() => nav.navigate("InvoiceDetail", { id: inv.id })}
            />
          ))
        )}
      </ScrollView>

      <Pressable
        style={styles.fabVoice}
        onPress={() => nav.navigate("VoiceCapture")}
      >
        <Ionicons name="mic" size={26} color={colors.textOnDark} />
      </Pressable>

      <Pressable
        style={styles.fab}
        onPress={() => nav.navigate("InvoiceBuilder")}
      >
        <Ionicons name="add" size={28} color={colors.textOnDark} />
      </Pressable>
    </View>
  );
}

function Stat({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <View style={[styles.stat, { borderLeftColor: color }]}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: 100 },
  statRow: { flexDirection: "row", gap: spacing.md, marginBottom: spacing.md },
  stat: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    padding: spacing.lg,
    ...shadow,
  },
  statValue: { fontSize: font.h2, fontWeight: "900", color: colors.navy },
  statLabel: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  sectionTitle: {
    fontSize: font.h3,
    fontWeight: "800",
    color: colors.navy,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  fab: {
    position: "absolute",
    right: spacing.lg,
    bottom: spacing.xl,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.sky,
    alignItems: "center",
    justifyContent: "center",
    ...shadow,
    shadowOpacity: 0.25,
  },
  fabVoice: {
    position: "absolute",
    right: spacing.lg,
    bottom: spacing.xl + 72,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.navy,
    alignItems: "center",
    justifyContent: "center",
    ...shadow,
    shadowOpacity: 0.25,
  },
});
