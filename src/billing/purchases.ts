import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import Purchases, { type CustomerInfo, type PurchasesOffering, type PurchasesPackage } from 'react-native-purchases';
import { PLUS_ENTITLEMENT } from '../../shared/plan';

const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/**
 * Expo Go can only use RevenueCat's Test Store key (simulated purchases).
 * Dev/production builds use the real App Store key.
 */
function apiKey(): string | undefined {
  if (isExpoGo) return process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY;
  return Platform.OS === 'ios'
    ? (process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY)
    : process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY;
}

let configured = false;

export function isPurchasesConfigured(): boolean {
  return !!apiKey();
}

/** Configure RevenueCat once. Safe to call repeatedly. Returns false if no key is set. */
export function configurePurchases(): boolean {
  if (configured) return true;
  const key = apiKey();
  if (!key) return false;
  Purchases.configure({ apiKey: key });
  configured = true;
  return true;
}

export function hasPlus(info: CustomerInfo | null | undefined): boolean {
  return !!info?.entitlements.active[PLUS_ENTITLEMENT];
}

/** Tie purchases to the Cognito user (sub) so the server (via webhook) knows who is Plus. */
export async function identify(userId: string): Promise<CustomerInfo | null> {
  if (!configurePurchases()) return null;
  const { customerInfo } = await Purchases.logIn(userId);
  return customerInfo;
}

export async function forget(): Promise<void> {
  if (!configured) return;
  if (!(await Purchases.isAnonymous())) await Purchases.logOut();
}

export async function customerInfo(): Promise<CustomerInfo | null> {
  if (!configurePurchases()) return null;
  return Purchases.getCustomerInfo();
}

export async function currentOffering(): Promise<PurchasesOffering | null> {
  if (!configurePurchases()) return null;
  const offerings = await Purchases.getOfferings();
  return offerings.current;
}

export async function buy(pkg: PurchasesPackage): Promise<CustomerInfo | null> {
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    return customerInfo;
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return null;
    throw e;
  }
}

export async function restore(): Promise<CustomerInfo | null> {
  if (!configurePurchases()) return null;
  return Purchases.restorePurchases();
}

export function onCustomerInfo(listener: (info: CustomerInfo) => void): () => void {
  if (!configurePurchases()) return () => {};
  Purchases.addCustomerInfoUpdateListener(listener);
  return () => Purchases.removeCustomerInfoUpdateListener(listener);
}
