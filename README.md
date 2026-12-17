# PureSubs

Learn a language with anything you watch. PureSubs shows two subtitle lines on your phone, the language you're learning on top and your own language underneath, in sync with whatever is playing on the TV or in the cinema.

- **Dual subtitles**: one library item holds both tracks. They come from different uploads, so the translation gets its own time mapping (`src/subtitles/trackAlign.ts`), worked out automatically from the timing patterns and adjustable in the viewer (文A button).
- **Learning tools**: hide the translation and tap to peek, Recent lines (the last 30, since you can't rewind the TV from your phone), save lines or words to **Library → Phrases**, export them as CSV for Anki.
- **Word translation** (tap a word) and **auto-sync** run on-device and need the development build; Expo Go shows everything else.

## Run it on your iPhone

1. Install **Expo Go** from the App Store.
2. Create `.env` from `.env.example`. Only `EXPO_PUBLIC_TMDB_TOKEN` is needed to browse; downloads and accounts
   need the API, Cognito and RevenueCat values (see **Accounts and Plus** below).
3. `npm install`, then `npx expo start`
4. Scan the QR code with the iPhone Camera app. Your phone and Mac must be on the same Wi-Fi network; if they aren't, use `npx expo start --tunnel`.

No API set up yet? Open **Library → Try the demo** (Spanish with English) to try the viewer, or import any `.srt`/`.vtt` file from the Files app.

### Auto-sync (development build)

Listening to audio uses native modules (microphone + on-device Whisper), which Expo Go can't load. Until that's set up, **Sync to audio** explains this and offers **tap-to-sync**. To build the dev client:

- Free Apple ID: install Xcode, then `npx expo run:ios --device`. The app must be reinstalled every 7 days.
- Paid Apple Developer account: `npx eas-cli@latest build --profile development --platform ios`

Then run `npx expo start --dev-client`.

## Accounts and Plus

Same setup as full-jeopardy: **Cognito** for users, **DynamoDB** for data, an **Express API on Vercel**, all
defined in **Terraform**. Payments go through the App Store via **RevenueCat** (Apple requires in-app purchase for
iPhone subscriptions), and RevenueCat tells the API about them by webhook.

| Piece | Where |
|---|---|
| Sign-in: email code, Google, Apple | Cognito user pool (`terraform/modules/cognito`), app code in `src/auth/` |
| Subtitle search + download, free quota, `/me`, account deletion, RevenueCat webhook | `backend/` |
| Plan rules (free monthly limit, currently none), webhook mapping, OpenSubtitles client | `shared/` (used by app and API) |
| Purchases, paywall | `src/billing/`, `src/app/paywall.tsx` |

Setup order:

1. **AWS**: follow `terraform/README.md` (you run all `terraform` commands). Note the Cognito outputs.
2. **API**: `cd backend && cp .env.example .env`, fill it in, `npm install`, `npm run dev`. Deploy by creating a
   Vercel project with root directory `backend` and the same env vars.
3. **RevenueCat**: create an entitlement `plus` with monthly and yearly products in an offering marked current.
   Add a webhook to `<API>/webhooks/revenuecat` with an Authorization header equal to `REVENUECAT_WEBHOOK_AUTH`.
4. **App**: fill the `EXPO_PUBLIC_*` values in `.env` and restart `npx expo start`.

Email sign-in works in Expo Go. Google and Apple sign-in redirect to `puresubs://auth`, so they need a development
build (Expo Go uses an `exp://` address that Cognito won't accept).

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Start the dev server |
| `npm test` | Run the Jest test suite |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |

## How it fits together

```
src/app/                 screens (expo-router): tabs, title detail, viewer
src/api/                 TMDB client and PureSubs API client
src/auth/                Cognito email codes, Google/Apple OAuth (PKCE)
src/billing/             RevenueCat purchases, Plus state, legal links
shared/                  plan rules, RevenueCat webhook mapping, OpenSubtitles client (app + backend)
backend/                 Express API (Vercel): subtitles, quota, /me, webhook
terraform/               Cognito, DynamoDB, IAM (operator runs terraform)
src/subtitles/           SRT/VTT parser, cue lookup, words/lines layout, fonts, on-device storage
src/playback/clock.ts    pure playback clock (play/pause/seek/offset/resync)
src/sync/align.ts        matches a speech transcript to subtitle cues → current movie position
src/sync/useAutoSync.ts  record → transcribe → align → apply
src/store/               persisted style, library, prefs and auth state
```

**Auto-sync algorithm.** Record ~12 s of audio and note the wall-clock time recording started. Transcribe the audio on-device, then normalize both the transcript and the subtitles. For each transcribed phrase, vote on where its distinctive words appear in the subtitles, then confirm each candidate with a longest-common-subsequence match. Each match estimates "movie time at recording start". Matching estimates are clustered, and the winner must clearly beat the runner-up, otherwise the app asks you to try again rather than jump to the wrong place. Because the result is anchored to when recording started, transcription time doesn't add drift.
