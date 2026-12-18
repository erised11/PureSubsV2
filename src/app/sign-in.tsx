import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  cognitoConfig,
  providerEnabled,
  SOCIAL_PROVIDERS,
  socialSignInAvailable,
  startEmailSignIn,
  verifyEmailCode,
  type EmailStep,
  type SocialProvider,
} from '../auth/cognito';
import { EmptyState, GhostButton, IconButton, PrimaryButton } from '../components/ui';
import { legalUrls } from '../billing/legal';
import { getLastEmail, useAuthStore } from '../store/authStore';
import { createStyles, fonts, radius, useColors } from '../theme';

const REASONS: Record<string, string> = {
  download: 'Sign in to download subtitles. It’s free.',
  purchase: 'Sign in first so PureSubs Plus is tied to your account and works on all your devices.',
};

export default function SignInScreen() {
  const s = useS();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const signInWithTokens = useAuthStore((s) => s.signInWithTokens);
  const signInWithProvider = useAuthStore((s) => s.signInWithProvider);

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<EmailStep | null>(null);
  const [busy, setBusy] = useState<null | 'email' | 'code' | SocialProvider>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /**
   * Social providers to show. Shown straight away when the build has a sign-in domain, then hidden if
   * the background check finds one switched off in Cognito (so the screen never starts email-only).
   */
  const [providers, setProviders] = useState<SocialProvider[]>(() =>
    socialSignInAvailable() ? [...SOCIAL_PROVIDERS] : [],
  );

  useEffect(() => {
    // Coming back? Start with the email used last time.
    getLastEmail().then((e) => e && setEmail((cur) => cur || e));
    if (!socialSignInAvailable()) return;
    Promise.all(SOCIAL_PROVIDERS.map(providerEnabled)).then((ok) =>
      setProviders(SOCIAL_PROVIDERS.filter((_, i) => ok[i])),
    );
  }, []);

  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const run = async (kind: NonNullable<typeof busy>, fn: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const sendCode = () =>
    run('email', async () => {
      setStep(await startEmailSignIn(email));
      setCode('');
      setNotice(null);
    });

  const submitCode = (value = code) =>
    run('code', async () => {
      if (!step) return;
      const result = await verifyEmailCode(step, value);
      if ('accessToken' in result) {
        await signInWithTokens(result);
        done();
      } else {
        setStep(result);
        setCode('');
        setNotice('Account confirmed. We just sent one more code to sign you in.');
      }
    });

  const social = (p: SocialProvider) =>
    run(p, async () => {
      if (await signInWithProvider(p)) done();
    });

  if (!cognitoConfig()) {
    return (
      <View style={[s.screen, { paddingTop: insets.top + 12 }]}>
        <Header />
        <EmptyState
          icon="person-circle-outline"
          title="Accounts aren’t set up"
          body="Set EXPO_PUBLIC_COGNITO_CLIENT_ID (and EXPO_PUBLIC_COGNITO_DOMAIN for Google/Apple) in .env, then restart the dev server."
        />
      </View>
    );
  }

  const legal = legalUrls();

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={[s.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Header />
        <View style={{ gap: 8 }}>
          <Text style={s.h1} accessibilityRole="header">
            {step ? 'Check your email' : 'Sign in to PureSubs'}
          </Text>
          <Text style={s.body}>
            {step
              ? `Enter the code we sent to ${step.email}.`
              : (REASONS[reason ?? ''] ?? 'Keep your plan and downloads with your account.')}
          </Text>
        </View>

        {!step && providers.length > 0 && (
          <View style={{ gap: 12 }}>
            {providers.includes('SignInWithApple') && (
              <SocialButton
                label="Continue with Apple"
                icon="logo-apple"
                variant="apple"
                loading={busy === 'SignInWithApple'}
                disabled={!!busy}
                onPress={() => social('SignInWithApple')}
              />
            )}
            {providers.includes('Google') && (
              <SocialButton
                label="Continue with Google"
                icon="logo-google"
                variant="google"
                loading={busy === 'Google'}
                disabled={!!busy}
                onPress={() => social('Google')}
              />
            )}
            <View style={s.dividerRow}>
              <View style={s.divider} />
              <Text style={s.dividerText}>or</Text>
              <View style={s.divider} />
            </View>
          </View>
        )}

        {!step ? (
          <View style={{ gap: 12 }}>
            <TextInput
              accessibilityLabel="Email address"
              placeholder="you@example.com"
              placeholderTextColor={colors.textFaint}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
              returnKeyType="send"
              onSubmitEditing={sendCode}
              style={s.input}
            />
            <PrimaryButton
              label="Email me a code"
              icon="mail-outline"
              onPress={sendCode}
              loading={busy === 'email'}
              disabled={!!busy || !/^\S+@\S+\.\S+$/.test(email.trim())}
            />
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {notice && <Text style={s.notice}>{notice}</Text>}
            <TextInput
              accessibilityLabel="Code from email"
              placeholder="Code"
              placeholderTextColor={colors.textFaint}
              value={code}
              onChangeText={(t) => {
                const digits = t.replace(/\D/g, '');
                setCode(digits);
                // Pasted or autofilled from Mail: sign straight in.
                if (digits.length === 6 && !busy) submitCode(digits);
              }}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={8}
              autoFocus
              onSubmitEditing={() => submitCode()}
              style={[s.input, s.codeInput]}
            />
            <PrimaryButton
              label="Sign in"
              onPress={() => submitCode()}
              loading={busy === 'code'}
              disabled={!!busy || code.length < 6}
            />
            <GhostButton label="Use a different email" onPress={() => setStep(null)} />
            <GhostButton label="Send a new code" onPress={sendCode} />
          </View>
        )}

        {error && (
          <Text style={s.error} accessibilityRole="alert">
            {error}
          </Text>
        )}

        <Text style={s.legal}>
          By continuing you agree to the{' '}
          <Text style={s.link} onPress={() => Linking.openURL(legal.terms)}>
            Terms
          </Text>{' '}
          and{' '}
          <Text style={s.link} onPress={() => Linking.openURL(legal.privacy)}>
            Privacy Policy
          </Text>
          .
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Header() {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
      <IconButton
        icon="close"
        label="Close"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
    </View>
  );
}

function SocialButton(p: {
  label: string;
  icon: 'logo-apple' | 'logo-google';
  variant: 'apple' | 'google';
  loading: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const s = useS();
  const colors = useColors();
  const apple = p.variant === 'apple';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={p.label}
      accessibilityState={{ disabled: p.disabled, busy: p.loading }}
      disabled={p.disabled}
      onPress={p.onPress}
      style={({ pressed }) => [s.social, apple ? s.apple : s.google, (pressed || p.disabled) && { opacity: 0.7 }]}
    >
      <Ionicons name={p.icon} size={20} color={apple ? '#000' : colors.text} />
      <Text style={[s.socialText, { color: apple ? '#000' : colors.text }]}>{p.loading ? 'Opening…' : p.label}</Text>
    </Pressable>
  );
}

const useS = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20, gap: 24 },
  content: { paddingHorizontal: 20, gap: 24 },
  h1: { color: colors.text, fontFamily: fonts.display, fontSize: 30, letterSpacing: -0.6 },
  body: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  input: {
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 14,
    color: colors.text,
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
  },
  codeInput: { fontSize: 24, letterSpacing: 6, textAlign: 'center', fontFamily: fonts.bodySemi },
  social: {
    height: 52,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  apple: { backgroundColor: '#FFFFFF' },
  google: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.borderStrong },
  socialText: { fontFamily: fonts.bodySemi, fontSize: 16 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  divider: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong },
  dividerText: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 13 },
  notice: { color: colors.success, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20 },
  legal: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  link: { color: colors.textDim, textDecorationLine: 'underline' },
}));
