import AsyncStorage from "@react-native-async-storage/async-storage";
import type { BusinessProfile } from "./types";

const PROFILE_KEY = "swiftbill.profile";

const EMPTY: BusinessProfile = {
  name: "",
  email: "",
  phone: "",
  address: "",
  taxNumber: "",
};

export async function getProfile(): Promise<BusinessProfile> {
  const raw = await AsyncStorage.getItem(PROFILE_KEY);
  if (!raw) return EMPTY;
  try {
    return { ...EMPTY, ...JSON.parse(raw) };
  } catch {
    return EMPTY;
  }
}

export async function saveProfile(profile: BusinessProfile): Promise<void> {
  await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

export async function isOnboarded(): Promise<boolean> {
  const p = await getProfile();
  return Boolean(p.name);
}
