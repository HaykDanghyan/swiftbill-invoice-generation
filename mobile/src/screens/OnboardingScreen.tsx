import React, { useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Field } from "../components/ui";
import { colors, font, spacing } from "../theme";
import { getApiUrl, resolveApiUrl, setApiUrl } from "../config";
import { saveProfile } from "../store";

export default function OnboardingScreen({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [apiUrl, setApiUrlLocal] = useState("");
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    getApiUrl().then(setApiUrlLocal);
    // Suggest LAN IP on physical devices instead of localhost.
    AsyncStorage.getItem("swiftbill.apiUrl").then((stored) => {
      if (!stored) setApiUrlLocal(resolveApiUrl(null));
    });
  }, []);

  async function finish() {
    setSaving(true);
    try {
      if (apiUrl) await setApiUrl(apiUrl);
      await saveProfile({ name, email, phone, address: "", taxNumber: "" });
      onDone();
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.brand}>
            <Text style={styles.logo}>SwiftBill</Text>
            <Text style={styles.tag}>Invoice. Send. Get paid.</Text>
          </View>

          {step === 0 ? (
            <View>
              <Text style={styles.h2}>Welcome</Text>
              <Text style={styles.p}>
                Create professional invoices and collect payment by SMS or email
                — right from your phone.
              </Text>
              <Button title="Get Started" onPress={() => setStep(1)} />
            </View>
          ) : step === 1 ? (
            <View>
              <Text style={styles.h2}>Your business</Text>
              <Text style={styles.p}>This appears on your invoices.</Text>
              <Field
                label="Business name"
                value={name}
                onChangeText={setName}
                placeholder="Alex's Landscaping"
              />
              <Field
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder="alex@example.com"
                autoCapitalize="none"
                keyboardType="email-address"
              />
              <Field
                label="Phone"
                value={phone}
                onChangeText={setPhone}
                placeholder="416 555 1234"
                keyboardType="phone-pad"
              />
              <Button
                title="Continue"
                onPress={() => name.trim() && setStep(2)}
                disabled={!name.trim()}
              />
            </View>
          ) : (
            <View>
              <Text style={styles.h2}>Connect your backend</Text>
              <Text style={styles.p}>
                Enter the SwiftBill API URL. On a real device use your computer's
                LAN IP (e.g. http://192.168.1.42:3500).
              </Text>
              <Field
                label="API URL"
                value={apiUrl}
                onChangeText={setApiUrlLocal}
                placeholder="http://localhost:3500"
                autoCapitalize="none"
                keyboardType="url"
              />
              <Button
                title={saving ? "Saving…" : "Finish Setup"}
                onPress={finish}
                loading={saving}
                variant="success"
              />
            </View>
          )}

          <Text style={styles.steps}>Step {step + 1} of 3</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.navy },
  content: { padding: spacing.xl, flexGrow: 1, justifyContent: "center" },
  brand: { alignItems: "center", marginBottom: spacing.xxl },
  logo: { fontSize: 40, fontWeight: "900", color: colors.textOnDark },
  tag: { color: "#AECBE0", fontSize: font.body, marginTop: spacing.xs },
  h2: {
    fontSize: font.h2,
    fontWeight: "800",
    color: colors.textOnDark,
    marginBottom: spacing.sm,
  },
  p: { color: "#C9D8E6", fontSize: font.body, marginBottom: spacing.lg },
  steps: {
    textAlign: "center",
    color: "#7E9BB5",
    marginTop: spacing.xl,
    fontSize: font.small,
  },
});
