import { Ionicons } from "@expo/vector-icons";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { colors } from "./src/theme";
import { isOnboarded } from "./src/store";
import type { RootStackParamList } from "./src/navigation";

import OnboardingScreen from "./src/screens/OnboardingScreen";
import DashboardScreen from "./src/screens/DashboardScreen";
import InvoicesScreen from "./src/screens/InvoicesScreen";
import ClientsScreen from "./src/screens/ClientsScreen";
import SettingsScreen from "./src/screens/SettingsScreen";
import InvoiceBuilderScreen from "./src/screens/InvoiceBuilderScreen";
import InvoiceDetailScreen from "./src/screens/InvoiceDetailScreen";
import ClientFormScreen from "./src/screens/ClientFormScreen";
import VoiceCaptureScreen from "./src/screens/VoiceCaptureScreen";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator<RootStackParamList>();

const ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  Dashboard: "grid-outline",
  Invoices: "document-text-outline",
  Clients: "people-outline",
  Settings: "settings-outline",
};

function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTitleStyle: { color: colors.navy, fontWeight: "800" },
        tabBarActiveTintColor: colors.sky,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
        },
        tabBarIcon: ({ color, size }) => (
          <Ionicons name={ICONS[route.name]} size={size} color={color} />
        ),
      })}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} />
      <Tab.Screen name="Invoices" component={InvoicesScreen} />
      <Tab.Screen name="Clients" component={ClientsScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [onboarded, setOnboarded] = useState(false);

  useEffect(() => {
    isOnboarded()
      .then(setOnboarded)
      .finally(() => setLoading(false));
  }, []);

  const handleDone = useCallback(() => setOnboarded(true), []);

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.bg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={colors.sky} size="large" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {!onboarded ? (
        <OnboardingScreen onDone={handleDone} />
      ) : (
        <NavigationContainer>
          <Stack.Navigator
            screenOptions={{
              headerStyle: { backgroundColor: colors.bg },
              headerShadowVisible: false,
              headerTintColor: colors.navy,
              headerTitleStyle: { fontWeight: "800" },
              contentStyle: { backgroundColor: colors.bg },
            }}
          >
            <Stack.Screen
              name="Main"
              component={Tabs}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="InvoiceBuilder"
              component={InvoiceBuilderScreen}
              options={{ title: "New Invoice", presentation: "modal" }}
            />
            <Stack.Screen
              name="InvoiceDetail"
              component={InvoiceDetailScreen}
              options={{ title: "Invoice" }}
            />
            <Stack.Screen
              name="ClientForm"
              component={ClientFormScreen}
              options={{ title: "Client", presentation: "modal" }}
            />
            <Stack.Screen
              name="VoiceCapture"
              component={VoiceCaptureScreen}
              options={{ title: "Voice Invoice", presentation: "modal" }}
            />
          </Stack.Navigator>
        </NavigationContainer>
      )}
    </SafeAreaProvider>
  );
}
