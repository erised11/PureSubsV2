import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FREE_TITLES_PER_MONTH } from '../../shared/plan';
import { legalUrls } from '../billing/legal';
import { usePlusStore } from '../billing/plusStore';
import { buy, currentOffering, hasPlus, isPurchasesConfigured, restore } from '../billing/purchases';
import { EmptyState, GhostButton, IconButton, PrimaryButton, Skeleton } from '../components/ui';
import { useAuthStore } from '../store/authStore';
import { createStyles, fonts, radius, useColors } from '../theme';

const HEADLINES: Record<string, string> = {
  quota: `You’ve used your ${FREE_TITLES_PER_MONTH} free titles this month`,
  sync: 'Auto-sync for your own files is a Plus feature',
};

const BENEFITS: { icon: 'infinite' | 'mic' | 'heart'; text: string }[] = [
  // Downloads are only a Plus benefit while free accounts have a monthly limit.
  ...(FREE_TITLES_PER_MONTH === null
    ? []
    : [{ icon: 'infinite' as const, text: 'Unlimited subtitle downloads, any movie or episode' }]),
  { icon: 'mic', text: 'Auto-sync on everything, including files you import' },
  { icon: 'heart', text: 'Support an independent app with no ads' },
];

/** "per month" price for the annual plan, to show the saving. */
function periodLabel(pkg: PurchasesPackage): string {
  switch (pkg.packageType) {
    case 'ANNUAL':
      return 'Yearly';
    case 'MONTHLY':
      return 'Monthly';
    default:
      return pkg.product.title;
  }
}

function savings(pkgs: PurchasesPackage[]): number | null {
  const m = pkgs.find((p) => p.packageType === 'MONTHLY')?.product.price;
  const y = pkgs.find((p) => p.packageType === 'ANNUAL')?.product.price;
  if (!m || !y) return null;
  const pct = Math.round((1 - y / (m * 12)) * 100);
  return pct > 0 ? pct : null;
}

export default function PaywallScreen() {
  const s = useS();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  const setInfo = usePlusStore((s) => s.setInfo);
  const queryClient = useQueryClient();
  const configured = isPurchasesConfigured();

  const offering = useQuery({ queryKey: ['offering'], queryFn: currentOffering, enabled: configured });
  const pkgs = offering.data?.availablePackages ?? [];
  const [choice, setChoice] = useState<string | null>(null);
  const selected = pkgs.find((p) => p.identifier === choice) ?? pkgs.find((p) => p.packageType === 'ANNUAL') ?? pkgs[0];
  const [busy, setBusy] = useState<null | 'buy' | 'restore'>(null);
  const save = savings(pkgs);
  const legal = legalUrls();

  const finish = (info: Awaited<ReturnType<typeof buy>>) => {
    setInfo(info);
    queryClient.invalidateQueries({ queryKey: ['me'] });
    if (hasPlus(info)) router.back();
  };

  const purchase = async () => {
    if (!selected) return;
    if (!signedIn) {
      router.push({ pathname: '/sign-in', params: { reason: 'purchase' } });
      return;
    }
    setBusy('buy');
    try {
      const info = await buy(selected);
      if (info) finish(info);
    } catch (e) {
      Alert.alert('Purchase failed', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const restorePurchases = async () => {
    setBusy('restore');
    try {
      const info = await restore();
      if (!hasPlus(info)) Alert.alert('Nothing to restore', 'No active PureSubs Plus subscription was found.');
      finish(info);
    } catch (e) {
      Alert.alert('Restore failed', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={[s.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
          <IconButton icon="close" label="Close" onPress={() => router.back()} />
        </View>

        <View style={{ gap: 10 }}>
          <Text style={s.kicker}>PURESUBS PLUS</Text>
          <Text style={s.h1} accessibilityRole="header">
            {HEADLINES[reason ?? ''] ?? 'Subtitles for everything you watch'}
          </Text>
          {FREE_TITLES_PER_MONTH !== null && (
            <Text style={s.body}>
              Free accounts get {FREE_TITLES_PER_MONTH} titles a month. Plus removes the limit.
            </Text>
          )}
        </View>

        <View style={{ gap: 14 }}>
          {BENEFITS.map((b) => (
            <View key={b.text} style={s.benefit}>
              <View style={s.benefitIcon}>
                <Ionicons name={b.icon} size={18} color={colors.accent} />
              </View>
              <Text style={s.benefitText}>{b.text}</Text>
            </View>
          ))}
        </View>

        {!configured ? (
          <EmptyState
            icon="card-outline"
            title="Purchases aren’t set up"
            body="Set EXPO_PUBLIC_REVENUECAT_TEST_KEY (Expo Go) or EXPO_PUBLIC_REVENUECAT_IOS_KEY (dev build) in .env."
          />
        ) : offering.isLoading ? (
          [0, 1].map((i) => <Skeleton key={i} style={{ height: 72, borderRadius: radius.lg }} />)
        ) : pkgs.length === 0 ? (
          <EmptyState
            icon="cloud-offline-outline"
            title="Plans unavailable"
            body="Couldn’t load prices from the App Store. Check your connection and try again."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {pkgs.map((p) => {
              const on = p.identifier === selected?.identifier;
              return (
                <Pressable
                  key={p.identifier}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => setChoice(p.identifier)}
                  style={[s.plan, on && s.planOn]}
                >
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={s.planName}>{periodLabel(p)}</Text>
                      {p.packageType === 'ANNUAL' && save ? (
                        <View style={s.badge}>
                          <Text style={s.badgeText}>Save {save}%</Text>
                        </View>
                      ) : null}
                    </View>
                    {p.packageType === 'ANNUAL' && p.product.pricePerMonthString ? (
                      <Text style={s.planMeta}>{p.product.pricePerMonthString} / month, billed yearly</Text>
                    ) : null}
                  </View>
                  <Text style={s.price}>{p.product.priceString}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {configured && pkgs.length > 0 && (
          <View style={{ gap: 10 }}>
            <PrimaryButton
              label={signedIn ? 'Continue' : 'Sign in to continue'}
              onPress={purchase}
              loading={busy === 'buy'}
              disabled={!selected || !!busy}
            />
            <Text style={s.fine}>
              Renews automatically until cancelled. Cancel anytime in Settings › Apple ID › Subscriptions.
            </Text>
          </View>
        )}

        <View style={s.footer}>
          {configured && <GhostButton label="Restore purchases" onPress={restorePurchases} />}
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 20 }}>
            <Text style={s.link} onPress={() => Linking.openURL(legal.terms)}>
              Terms of Use
            </Text>
            <Text style={s.link} onPress={() => Linking.openURL(legal.privacy)}>
              Privacy Policy
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const useS = createStyles((colors) => ({
  content: { paddingHorizontal: 20, gap: 24 },
  kicker: { color: colors.accent, fontFamily: fonts.bodySemi, fontSize: 12, letterSpacing: 1.5 },
  h1: { color: colors.text, fontFamily: fonts.display, fontSize: 30, lineHeight: 34, letterSpacing: -0.6 },
  body: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  benefitIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accentTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitText: { flex: 1, color: colors.textDim, fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21 },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  planOn: { borderColor: colors.accent, backgroundColor: colors.accentTint },
  planName: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16 },
  planMeta: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13 },
  price: { color: colors.text, fontFamily: fonts.display, fontSize: 18 },
  badge: { backgroundColor: colors.accent, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { color: colors.accentInk, fontFamily: fonts.bodyBold, fontSize: 11 },
  fine: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  footer: { gap: 14, alignItems: 'stretch' },
  link: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13, textDecorationLine: 'underline' },
}));
