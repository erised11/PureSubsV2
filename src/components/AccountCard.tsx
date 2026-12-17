import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Text, View } from 'react-native';
import { FREE_TITLES_PER_MONTH } from '../../shared/plan';
import { deleteAccount, getMe, hasBackend } from '../api/backend';
import { cognitoConfig } from '../auth/cognito';
import { usePlusStore } from '../billing/plusStore';
import { isPurchasesConfigured, restore } from '../billing/purchases';
import { useAuthStore } from '../store/authStore';
import { createStyles, fonts, radius, useColors } from '../theme';
import { GhostButton, PrimaryButton } from './ui';

const MANAGE_SUBSCRIPTIONS = 'https://apps.apple.com/account/subscriptions';

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
}

/** Settings card: sign in, plan and usage, manage/restore, sign out, delete account. */
export function AccountCard() {
  const s = useS();
  const colors = useColors();
  const { status, user, signOut } = useAuthStore();
  const storePlus = usePlusStore((s) => s.plus);
  const setInfo = usePlusStore((s) => s.setInfo);
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<null | 'restore' | 'delete'>(null);

  const me = useQuery({ queryKey: ['me', user?.id], queryFn: getMe, enabled: status === 'signedIn' && hasBackend() });
  const plus = storePlus || !!me.data?.plus;

  if (!cognitoConfig()) {
    return (
      <View style={s.card}>
        <Text style={s.title}>Account</Text>
        <Text style={s.body}>
          Accounts aren’t set up in this build. Add the Cognito and API settings to .env (see README) to sign in and
          download subtitles.
        </Text>
      </View>
    );
  }

  if (status !== 'signedIn') {
    return (
      <View style={s.card}>
        <Text style={s.title}>Account</Text>
        <Text style={s.body}>
          Sign in to download subtitles.
          {FREE_TITLES_PER_MONTH === null
            ? ' Downloads are free.'
            : ` Free accounts get ${FREE_TITLES_PER_MONTH} titles a month.`}
        </Text>
        <PrimaryButton label="Sign in" icon="person-circle-outline" onPress={() => router.push('/sign-in')} />
      </View>
    );
  }

  const restorePurchases = async () => {
    setBusy('restore');
    try {
      const info = await restore();
      setInfo(info);
      queryClient.invalidateQueries({ queryKey: ['me'] });
    } catch (e) {
      Alert.alert('Restore failed', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      'Delete account?',
      `This permanently deletes your PureSubs account and download history. ${
        plus
          ? 'Your App Store subscription is not cancelled automatically: cancel it in Settings › Apple ID › Subscriptions.'
          : ''
      }`.trim(),
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setBusy('delete');
            try {
              await deleteAccount();
              await signOut({ revoke: false });
              queryClient.removeQueries({ queryKey: ['me'] });
            } catch (e) {
              Alert.alert('Couldn’t delete account', e instanceof Error ? e.message : 'Please try again.');
            } finally {
              setBusy(null);
            }
          },
        },
      ],
    );
  };

  return (
    <View style={s.card}>
      <View style={s.row}>
        <Text style={s.title}>Account</Text>
        <View style={[s.pill, plus && s.pillPlus]}>
          <Text style={[s.pillText, plus && { color: colors.accentInk }]}>{plus ? 'Plus' : 'Free'}</Text>
        </View>
      </View>
      <Text style={s.body} numberOfLines={1}>
        {user?.email ?? 'Signed in'}
      </Text>

      {!plus && me.data && me.data.freeTitlesLimit !== null && (
        <View style={{ gap: 8 }}>
          <View style={s.meter}>
            <View
              style={[s.meterFill, { width: `${(me.data.freeTitlesUsed / (me.data.freeTitlesLimit || 1)) * 100}%` }]}
            />
          </View>
          <Text style={s.small}>
            {me.data.freeTitlesUsed} of {me.data.freeTitlesLimit} free titles used · resets{' '}
            {formatDate(me.data.resetsAt)}
          </Text>
        </View>
      )}

      {plus ? (
        <GhostButton
          label="Manage subscription"
          icon="card-outline"
          onPress={() => Linking.openURL(MANAGE_SUBSCRIPTIONS)}
        />
      ) : (
        isPurchasesConfigured() && (
          <PrimaryButton label="Get PureSubs Plus" icon="sparkles" onPress={() => router.push('/paywall')} />
        )
      )}
      {isPurchasesConfigured() && (
        <GhostButton
          label={busy === 'restore' ? 'Restoring…' : 'Restore purchases'}
          icon="refresh"
          onPress={restorePurchases}
        />
      )}
      <GhostButton label="Sign out" icon="log-out-outline" onPress={() => signOut()} />
      <Text style={s.delete} onPress={busy ? undefined : confirmDelete} accessibilityRole="button">
        {busy === 'delete' ? 'Deleting…' : 'Delete account'}
      </Text>
    </View>
  );
}

const useS = createStyles((colors) => ({
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 18, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontFamily: fonts.display, fontSize: 18 },
  body: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 21 },
  small: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13 },
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: colors.surfaceRaised },
  pillPlus: { backgroundColor: colors.accent },
  pillText: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 12 },
  meter: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceRaised, overflow: 'hidden' },
  meterFill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
  delete: { color: colors.danger, fontFamily: fonts.bodyMedium, fontSize: 14, textAlign: 'center', paddingVertical: 6 },
}));
