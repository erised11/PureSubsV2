/** Terms and privacy links (required on the paywall and sign-in for App Store review). */
export function legalUrls(): { terms: string; privacy: string } {
  return {
    // Apple's standard EULA applies unless you publish your own terms.
    terms: process.env.EXPO_PUBLIC_TERMS_URL || 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/',
    privacy: process.env.EXPO_PUBLIC_PRIVACY_URL || 'https://puresubs.app/privacy',
  };
}
