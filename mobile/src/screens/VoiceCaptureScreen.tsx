import Constants from "expo-constants";
import React from "react";

import VoiceCaptureAudioOnly from "./voice/VoiceCaptureAudioOnly";

/** Dev / custom builds get live on-device speech recognition. */
function loadSpeechScreen():
  | React.ComponentType
  | null {
  if (Constants.appOwnership === "expo") return null;
  try {
    return require("./voice/VoiceCaptureWithSpeech").default;
  } catch {
    return null;
  }
}

const SpeechScreen = loadSpeechScreen();

export default function VoiceCaptureScreen() {
  if (SpeechScreen) {
    return <SpeechScreen />;
  }
  return <VoiceCaptureAudioOnly />;
}
