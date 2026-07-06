import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Card } from "../../components/ui";
import { colors, font, spacing } from "../../theme";

type Props = {
  checking: boolean;
  connected: boolean | null;
  apiUrl: string;
  connError: string | null;
  onRetry: () => void;
};

export default function VoiceConnectionCard({
  checking,
  connected,
  apiUrl,
  connError,
  onRetry,
}: Props) {
  return (
    <Card
      style={{
        ...styles.connCard,
        ...(connected === true ? styles.connOk : {}),
        ...(connected === false ? styles.connBad : {}),
      }}
    >
      <View style={styles.connRow}>
        <Ionicons
          name={
            checking
              ? "ellipse-outline"
              : connected
              ? "checkmark-circle"
              : "close-circle"
          }
          size={22}
          color={
            checking ? colors.textMuted : connected ? colors.green : colors.red
          }
        />
        <View style={{ flex: 1, marginLeft: spacing.sm }}>
          <Text style={styles.connTitle}>
            {checking
              ? "Checking server…"
              : connected
              ? "Connected to backend"
              : "Not connected to backend"}
          </Text>
          {apiUrl ? (
            <Text style={styles.connUrl} selectable>
              {apiUrl}
            </Text>
          ) : null}
        </View>
        {!checking ? (
          <Pressable onPress={onRetry} hitSlop={8}>
            <Ionicons name="refresh" size={20} color={colors.sky} />
          </Pressable>
        ) : null}
      </View>
      {connected === false ? (
        <View>
          {connError ? (
            <Text style={styles.connHint}>Error: {connError}</Text>
          ) : null}
          <Text style={[styles.connHint, { marginTop: spacing.sm }]}>
            Try this:{"\n"}
            1. Start Expo with LAN (not tunnel): npx expo start --lan{"\n"}
            2. Same Wi-Fi on phone + Mac{"\n"}
            3. iPhone: Settings → Expo Go → Local Network ON{"\n"}
            4. Still stuck? In the project folder run: npm run expose{"\n"}
            Then paste the https://… URL in Settings → API URL
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  connCard: {
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  connOk: { borderColor: colors.green },
  connBad: { borderColor: colors.red },
  connRow: { flexDirection: "row", alignItems: "center" },
  connTitle: { fontSize: font.body, fontWeight: "700", color: colors.navy },
  connUrl: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  connHint: {
    fontSize: font.small,
    color: colors.red,
    marginTop: spacing.sm,
    lineHeight: 18,
  },
});
