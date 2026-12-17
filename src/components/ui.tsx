import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { createStyles, fonts, radius, useColors } from '../theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function PrimaryButton({
  label,
  icon,
  onPress,
  loading,
  disabled,
  style,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const s = useS();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [s.primary, (pressed || disabled) && { opacity: disabled ? 0.5 : 0.85 }, style]}
    >
      {loading ? (
        <ActivityIndicator color={colors.accentInk} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={20} color={colors.accentInk} />}
          <Text style={s.primaryLabel}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function GhostButton({
  label,
  icon,
  onPress,
  style,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const s = useS();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.ghost, pressed && { backgroundColor: colors.surfaceRaised }, style]}
    >
      {icon && <Ionicons name={icon} size={18} color={colors.textDim} />}
      <Text style={s.ghostLabel}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  size = 44,
  style,
  color,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  style?: StyleProp<ViewStyle>;
  color?: string;
}) {
  const s = useS();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceRaised },
        s.center,
        pressed && { opacity: 0.7 },
        style,
      ]}
    >
      <Ionicons name={icon} size={Math.round(size * 0.45)} color={color ?? colors.text} />
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  style,
  textStyle,
  badge,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  textStyle?: object;
  /** Small tag after the label, e.g. "Original". */
  badge?: string;
}) {
  const s = useS();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge}` : undefined}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[s.chip, selected && s.chipOn, badge ? s.chipWithBadge : null, style]}
    >
      <Text style={[s.chipLabel, selected && { color: colors.text }, textStyle]}>{label}</Text>
      {badge ? <Text style={s.chipBadge}>{badge}</Text> : null}
    </Pressable>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  const s = useS();
  return (
    <View style={s.sectionHeader}>
      <Text style={s.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {action}
    </View>
  );
}

export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  return <View style={[{ backgroundColor: colors.surfaceRaised, borderRadius: radius.md }, style]} />;
}

export function EmptyState({
  icon,
  title,
  body,
  children,
}: {
  icon: IconName;
  title: string;
  body?: string;
  children?: ReactNode;
}) {
  const s = useS();
  const colors = useColors();
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}>
        <Ionicons name={icon} size={28} color={colors.accent} />
      </View>
      <Text style={s.emptyTitle}>{title}</Text>
      {body ? <Text style={s.emptyBody}>{body}</Text> : null}
      {children}
    </View>
  );
}

const useS = createStyles((colors) => ({
  center: { alignItems: 'center', justifyContent: 'center' },
  primary: {
    height: 54,
    borderRadius: radius.lg,
    backgroundColor: colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  primaryLabel: { color: colors.accentInk, fontFamily: fonts.bodyBold, fontSize: 16 },
  ghost: {
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  ghostLabel: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 15 },
  chip: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.accentTint, borderColor: colors.accent },
  chipWithBadge: { flexDirection: 'row', gap: 6 },
  chipBadge: {
    color: colors.success,
    fontFamily: fonts.bodyBold,
    fontSize: 10,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  chipLabel: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 14 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingHorizontal: 20,
  },
  sectionTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 20, letterSpacing: -0.3 },
  empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 32, gap: 10 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.accentTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 20, textAlign: 'center' },
  emptyBody: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 21, textAlign: 'center' },
}));
