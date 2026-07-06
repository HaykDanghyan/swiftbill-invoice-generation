import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import React, { useCallback, useState } from "react";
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
  parseVoiceInvoice,
  type VoiceParseResult,
} from "../../api";
import type { RootStackParamList } from "../../navigation";
import VoiceConnectionCard from "./VoiceConnectionCard";

type Nav = NativeStackNavigationProp<RootStackParamList>;

async function waitForRecordingUri(
  getUri: () => string | null,
  attempts = 12
): Promise<string | null> {
  for (let i = 0; i < attempts; i++) {
    const uri = getUri();
    if (uri) return uri;
    await new Promise((r) => setTimeout(r, 200));
  }
  return getUri();
}

export default function VoiceCaptureAudioOnly() {
  const nav = useNavigation<Nav>();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);

  const [apiUrl, setApiUrl] = useState("");
  const [connected, setConnected] = useState<boolean | null>(null);
  const [connError, setConnError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [permission, setPermission] = useState<boolean | null>(null);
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
      (async () => {
        const status = await AudioModule.requestRecordingPermissionsAsync();
        setPermission(status.granted);
        if (status.granted) {
          await setAudioModeAsync({
            playsInSilentMode: true,
            allowsRecording: true,
          });
        }
      })();
    }, [testConnection])
  );

  async function startRecording() {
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

    if (!permission) {
      Alert.alert(
        "Microphone needed",
        "Enable microphone access for SwiftBill in your device settings."
      );
      return;
    }

    setTranscript("");
    setParsedResult(null);
    try {
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch (e: any) {
      Alert.alert("Could not start recording", e.message);
    }
  }

  async function stopAndTranscribe() {
    try {
      await recorder.stop();
    } catch (e: any) {
      Alert.alert("Recording error", e.message);
      return;
    }

    const uri = await waitForRecordingUri(() => recorder.uri);
    if (!uri) {
      Alert.alert("No audio", "Nothing was recorded. Please try again.");
      return;
    }

    setProcessing(true);
    setTranscript("Uploading and transcribing…");
    try {
      const result = await parseVoiceInvoice(uri);
      setTranscript(result.transcript);
      setParsedResult(result);
    } catch (e: any) {
      setTranscript("");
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
    setTranscript("");
    setParsedResult(null);
  }

  const isRecording = recorderState.isRecording;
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
          Tap the mic and say the client's name, phone number, and amount. The
          transcript appears after you stop.
        </Text>
        <Text style={styles.expoGoNote}>
          Live captions need a development build. From the mobile folder run:
          npx expo run:ios
        </Text>
        <Text style={styles.example}>
          e.g. "Invoice John Doe, phone 416 555 1234, fifteen hundred dollars"
        </Text>
      </Card>

      <Card style={styles.transcriptCard}>
        <Text style={styles.transcriptLabel}>
          {isRecording
            ? "Recording…"
            : processing
            ? "Transcribing…"
            : hasResult
            ? "What we heard"
            : "Transcript"}
        </Text>
        <ScrollView style={styles.transcriptScroll} nestedScrollEnabled>
          <Text
            style={[
              styles.transcriptText,
              !transcript && !isRecording && styles.placeholder,
            ]}
          >
            {isRecording
              ? "Speak now — tap the red button when you're done."
              : transcript ||
                "Your transcript will appear here after you finish recording."}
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
            onPress={isRecording ? stopAndTranscribe : startRecording}
            style={[styles.mic, isRecording && styles.micActive]}
            disabled={checking}
          >
            <Ionicons
              name={isRecording ? "stop" : "mic"}
              size={56}
              color={colors.textOnDark}
            />
          </Pressable>
        )}
        {!hasResult && !processing ? (
          <Text style={styles.status}>
            {checking
              ? "Checking connection…"
              : isRecording
              ? "Tap to finish"
              : connected
              ? "Tap to start recording"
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
  expoGoNote: {
    fontSize: font.small,
    color: colors.sky,
    marginTop: spacing.md,
    lineHeight: 20,
    fontWeight: "600",
  },
  example: {
    fontSize: font.small,
    color: colors.textMuted,
    fontStyle: "italic",
    marginTop: spacing.sm,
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
  transcriptScroll: { maxHeight: 120 },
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
