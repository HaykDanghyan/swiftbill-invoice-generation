import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from "react-native";

import { Button, Card, Field } from "../components/ui";
import { spacing } from "../theme";
import { createClient, getClient, updateClient } from "../api";
import type { RootStackParamList } from "../navigation";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Rt = RouteProp<RootStackParamList, "ClientForm">;

export default function ClientFormScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Rt>();
  const id = route.params?.id;
  const returnTo = route.params?.returnTo;

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [taxNumber, setTaxNumber] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    nav.setOptions({ title: id ? "Edit Client" : "New Client" });
    if (id) {
      getClient(id)
        .then((c) => {
          setName(c.name);
          setEmail(c.email);
          setPhone(c.phone);
          setAddress(c.address || "");
          setTaxNumber(c.taxNumber || "");
        })
        .catch((e) => Alert.alert("Error", e.message));
    }
  }, [id, nav]);

  async function save() {
    if (!name.trim()) {
      Alert.alert("Missing name", "Please enter a client name.");
      return;
    }
    // Backend requires at least one contact method, and invoices need it to
    // actually reach the client.
    if (!email.trim() && !phone.trim()) {
      Alert.alert(
        "Add a contact method",
        "Enter an email or phone number so the client can receive the invoice."
      );
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        address: address.trim(),
        taxNumber: taxNumber.trim(),
      };
      if (id) {
        await updateClient(id, payload);
        nav.goBack();
      } else {
        const created = await createClient(payload);
        // If we came from the invoice builder, return to that exact screen
        // (preserving its line items) with the new client preselected.
        if (returnTo === "InvoiceBuilder") {
          nav.popTo("InvoiceBuilder", { clientId: created.id });
        } else {
          nav.goBack();
        }
      }
    } catch (e: any) {
      Alert.alert("Could not save client", e.message);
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
        <Card>
          <Field label="Name *" value={name} onChangeText={setName} placeholder="John Doe" />
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="john@example.com"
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
          <Field label="Address" value={address} onChangeText={setAddress} />
          <Field label="Tax number" value={taxNumber} onChangeText={setTaxNumber} />
        </Card>

        <Button
          title={saving ? "Saving…" : id ? "Save Changes" : "Add Client"}
          onPress={save}
          loading={saving}
          style={{ marginTop: spacing.lg }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
});
