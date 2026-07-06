import React, { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
} from "react-native";

import { Button, Card, Field, ScreenTitle } from "../components/ui";
import { colors, font, spacing } from "../theme";
import { getApiUrl, setApiUrl } from "../config";
import { checkApiHealth } from "../api";
import { getProfile, saveProfile } from "../store";
import type { BusinessProfile } from "../types";

export default function SettingsScreen() {
  const [profile, setProfile] = useState<BusinessProfile>({
    name: "",
    email: "",
    phone: "",
    address: "",
    taxNumber: "",
  });
  const [apiUrl, setApiUrlLocal] = useState("");
  const [connOk, setConnOk] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getProfile().then(setProfile);
      getApiUrl().then(setApiUrlLocal);
    }, [])
  );

  async function testConnection() {
    const { ok, url, error } = await checkApiHealth();
    setApiUrlLocal(url);
    setConnOk(ok);
    Alert.alert(
      ok ? "Connected" : "Not connected",
      ok
        ? `Server reachable at ${url}`
        : `Could not reach ${url}.\n\n${error || "Unknown error"}\n\nUse: npx expo start --lan\nOr run npm run expose in the backend folder and paste the https URL here.`
    );
  }

  function set<K extends keyof BusinessProfile>(k: K, v: string) {
    setProfile((p) => ({ ...p, [k]: v }));
  }

  async function save() {
    setSaving(true);
    try {
      await setApiUrl(apiUrl);
      await saveProfile(profile);
      Alert.alert("Saved", "Your settings have been updated.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1 }}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenTitle title="Settings" subtitle="Business profile & connection" />

        <Card style={{ marginBottom: spacing.lg }}>
          <Text style={styles.section}>Business profile</Text>
          <Field label="Business name" value={profile.name} onChangeText={(v) => set("name", v)} />
          <Field
            label="Email"
            value={profile.email}
            onChangeText={(v) => set("email", v)}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <Field
            label="Phone"
            value={profile.phone}
            onChangeText={(v) => set("phone", v)}
            keyboardType="phone-pad"
          />
          <Field label="Address" value={profile.address} onChangeText={(v) => set("address", v)} />
          <Field label="Tax number" value={profile.taxNumber} onChangeText={(v) => set("taxNumber", v)} />
        </Card>

        <Card style={{ marginBottom: spacing.lg }}>
          <Text style={styles.section}>Connection</Text>
          <Field
            label="API URL"
            value={apiUrl}
            onChangeText={setApiUrlLocal}
            autoCapitalize="none"
            keyboardType="url"
            placeholder="http://localhost:3500"
          />
          <Text style={styles.hint}>
            Physical device: same Wi-Fi as your Mac, e.g. http://192.168.2.10:3500.
            If that fails, run npm run expose in the project folder and paste the
            https://…trycloudflare.com URL here, then Save.
          </Text>
          <Button
            title="Test connection"
            variant="outline"
            onPress={testConnection}
            style={{ marginTop: spacing.md }}
          />
          {connOk === true ? (
            <Text style={[styles.hint, { color: colors.green }]}>✓ Connected</Text>
          ) : connOk === false ? (
            <Text style={[styles.hint, { color: colors.red }]}>✗ Not connected</Text>
          ) : null}
        </Card>

        <Button title={saving ? "Saving…" : "Save Settings"} onPress={save} loading={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  section: {
    fontSize: font.h3,
    fontWeight: "800",
    color: colors.navy,
    marginBottom: spacing.md,
  },
  hint: { color: colors.textMuted, fontSize: font.small, marginTop: -spacing.xs },
});
