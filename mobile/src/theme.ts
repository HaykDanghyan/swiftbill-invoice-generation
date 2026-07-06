// SwiftBill design system — colors and tokens straight from the PRD (§8.2).
export const colors = {
  navy: "#1E3A5F", // primary
  sky: "#2E86AB", // accent
  green: "#27AE60", // paid / success
  amber: "#E67E22", // pending
  red: "#E74C3C", // overdue / error

  bg: "#F4F6F9",
  card: "#FFFFFF",
  border: "#E3E8EF",
  text: "#1E3A5F",
  textMuted: "#64748B",
  textOnDark: "#FFFFFF",
  inputBg: "#FFFFFF",
};

export const statusColor: Record<string, string> = {
  draft: colors.textMuted,
  sent: colors.sky,
  viewed: colors.sky,
  paid: colors.green,
  overdue: colors.red,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
};

export const font = {
  h1: 28,
  h2: 22,
  h3: 18,
  body: 15,
  small: 13,
  tiny: 11,
};

export const shadow = {
  shadowColor: "#0F172A",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.06,
  shadowRadius: 8,
  elevation: 2,
};
