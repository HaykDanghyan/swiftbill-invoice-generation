import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button, Card } from "../../components/ui";
import { colors, font, spacing } from "../../theme";
import { resetApiUrlCache } from "../../config";
import {
  checkApiHealth,
  parseVoiceText,
  type VoiceParseResult,
} from "../../api";
import type { RootStackParamList } from "../../navigation";
import VoiceConnectionCard from "./VoiceConnectionCard";

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function VoiceCaptureWithSpeech() {
  const nav = useNavigation<Nav>();
  const transcriptTallyRef = useRef("");

  const [apiUrl, setApiUrl] = useState("");
  const [connected, setConnected] = useState<boolean | null>(null);
  const [connError, setConnError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [parsedResult, setParsedResult] = useState<VoiceParseResult | null>(
    null
  );

  const testConnection = useCallback(async () => {
    setChecking(true);
    resetApiUrlCache();
    const { ok, url, error } = await checkApiHealth();
    setApiUrl(url);
    setConnected(ok);
    setConnError(error || null);
    setChecking(false);
    return ok;
  }, []);

  useFocusEffect(
    useCallback(() => {
      testConnection();
    }, [testConnection])
  );

  useSpeechRecognitionEvent("start", () => setListening(true));
  useSpeechRecognitionEvent("end", () => setListening(false));
  useSpeechRecognitionEvent("result", (event) => {
    const chunk = event.results[0]?.transcript || "";
    if (!chunk) return;

    if (event.isFinal) {
      transcriptTallyRef.current = `${transcriptTallyRef.current} ${chunk}`.trim();
      setTranscript(transcriptTallyRef.current);
    } else {
      setTranscript(`${transcriptTallyRef.current} ${chunk}`.trim());
    }
  });
  useSpeechRecognitionEvent("error", (event) => {
    if (event.error === "aborted" || event.error === "no-speech") return;
    setListening(false);
    Alert.alert(
      "Speech recognition error",
      event.message || event.error || "Could not recognize speech."
    );
  });

  async function startListening() {
    const ok = connected ?? (await testConnection());
    if (!ok) {
      Alert.alert(
        "Cannot reach server",
        `SwiftBill could not connect to ${apiUrl || "the API"}. Fix the connection above first.`,
        [
          {
            text: "Go to Settings",
            onPress: () => nav.navigate("Main", { screen: "Settings" } as any),
          },
          { text: "Retry", onPress: testConnection },
          { text: "Cancel", style: "cancel" },
        ]
      );
      return;
    }

    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        "Microphone needed",
        "Enable microphone and speech recognition for SwiftBill in Settings."
      );
      return;
    }

    transcriptTallyRef.current = "";
    setTranscript("");
    setParsedResult(null);

    ExpoSpeechRecognitionModule.start({
      lang: "en-US",
      interimResults: true,
      continuous: true,
      iosVoiceProcessingEnabled: true,
    });
  }

  async function stopAndProcess() {
    setProcessing(true);
    try {
      ExpoSpeechRecognitionModule.stop();
      // Allow the OS to flush the last partial/final result.
      await new Promise((r) => setTimeout(r, 400));

      const text = (transcriptTallyRef.current || transcript).trim();
      if (!text) {
        Alert.alert(
          "No speech detected",
          "We didn't catch any words. Try speaking closer to the microphone."
        );
        return;
      }

      setTranscript(text);
      const result = await parseVoiceText(text);
      setTranscript(result.transcript);
      setParsedResult(result);
    } catch (e: any) {
      Alert.alert("Couldn't read that invoice", e.message, [
        { text: "Retry connection", onPress: testConnection },
        { text: "OK" },
      ]);
    } finally {
      setProcessing(false);
    }
  }

  function continueToInvoice() {
    if (!parsedResult) return;
    nav.replace("InvoiceBuilder", {
      clientId: parsedResult.client.id,
      amount: parsedResult.parsed.amount,
      description: parsedResult.parsed.description,
      currency: parsedResult.parsed.currency,
    });
  }

  function reset() {
    transcriptTallyRef.current = "";
    setTranscript("");
    setParsedResult(null);
  }

  const hasResult = Boolean(parsedResult);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <VoiceConnectionCard
        checking={checking}
        connected={connected}
        apiUrl={apiUrl}
        connError={connError}
        onRetry={testConnection}
      />

      <Card style={{ marginBottom: spacing.lg }}>
        <Text style={styles.title}>Dictate an invoice</Text>
        <Text style={styles.hint}>
          Tap the mic and speak. Your words appear live below as you talk.
        </Text>
        <Text style={styles.example}>
          e.g. "Invoice John Doe, phone 416 555 1234, fifteen hundred dollars"
        </Text>
      </Card>

      <Card style={styles.transcriptCard}>
        <Text style={styles.transcriptLabel}>
          {listening
            ? "Listening…"
            : processing
            ? "Extracting details…"
            : hasResult
            ? "What we heard"
            : "Live transcript"}
        </Text>
        <ScrollView style={styles.transcriptScroll} nestedScrollEnabled>
          <Text
            style={[
              styles.transcriptText,
              !transcript && !listening && styles.placeholder,
            ]}
          >
            {listening && !transcript
              ? "Speak now — your words will appear here."
              : transcript ||
                "Your transcript will appear here while you speak."}
          </Text>
        </ScrollView>

        {hasResult && parsedResult ? (
          <View style={styles.parsedBox}>
            <Text style={styles.parsedLine}>
              Client: {parsedResult.parsed.name}
            </Text>
            <Text style={styles.parsedLine}>
              Phone: {parsedResult.parsed.phone}
            </Text>
            <Text style={styles.parsedLine}>
              Amount: ${parsedResult.parsed.amount}{" "}
              {parsedResult.parsed.currency.toUpperCase()}
            </Text>
            {parsedResult.parsed.email ? (
              <Text style={styles.parsedLine}>
                Email: {parsedResult.parsed.email}
              </Text>
            ) : null}
          </View>
        ) : null}
      </Card>

      <View style={styles.micWrap}>
        {processing ? (
          <View style={styles.processing}>
            <ActivityIndicator size="large" color={colors.sky} />
          </View>
        ) : hasResult ? (
          <View style={styles.actionRow}>
            <Button title="Try again" variant="outline" onPress={reset} />
            <View style={{ width: spacing.md }} />
            <Button title="Continue" onPress={continueToInvoice} />
          </View>
        ) : (
          <Pressable
            onPress={listening ? stopAndProcess : startListening}
            style={[styles.mic, listening && styles.micActive]}
            disabled={checking}
          >
            <Ionicons
              name={listening ? "stop" : "mic"}
              size={56}
              color={colors.textOnDark}
            />
          </Pressable>
        )}
        {!hasResult && !processing ? (
          <Text style={styles.status}>
            {checking
              ? "Checking connection…"
              : listening
              ? "Tap to finish"
              : connected
              ? "Tap to start speaking"
              : "Fix connection above first"}
          </Text>
        ) : null}
      </View>

      <Button
        title="Cancel"
        variant="outline"
        onPress={() => nav.goBack()}
        disabled={processing}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, paddingBottom: spacing.xxl },
  title: { fontSize: font.h2, fontWeight: "900", color: colors.navy },
  hint: {
    fontSize: font.body,
    color: colors.textMuted,
    marginTop: spacing.sm,
    lineHeight: 22,
  },
  example: {
    fontSize: font.small,
    color: colors.textMuted,
    fontStyle: "italic",
    marginTop: spacing.md,
    lineHeight: 20,
  },
  transcriptCard: { marginBottom: spacing.xl, minHeight: 160 },
  transcriptLabel: {
    fontSize: font.small,
    fontWeight: "800",
    color: colors.sky,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
  },
  transcriptScroll: { maxHeight: 160 },
  transcriptText: {
    fontSize: font.h3,
    color: colors.navy,
    lineHeight: 28,
    fontWeight: "600",
  },
  placeholder: {
    color: colors.textMuted,
    fontWeight: "400",
    fontSize: font.body,
  },
  parsedBox: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  parsedLine: {
    fontSize: font.body,
    color: colors.navy,
    marginBottom: spacing.xs,
  },
  micWrap: { alignItems: "center", marginBottom: spacing.lg },
  mic: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.sky,
    alignItems: "center",
    justifyContent: "center",
  },
  micActive: { backgroundColor: colors.red },
  status: {
    marginTop: spacing.lg,
    fontSize: font.body,
    fontWeight: "700",
    color: colors.navy,
    textAlign: "center",
  },
  processing: {
    alignItems: "center",
    height: 140,
    justifyContent: "center",
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
});
