import type { CustomerInfo } from 'react-native-purchases';
import { create } from 'zustand';
import { customerInfo, hasPlus, isPurchasesConfigured, onCustomerInfo } from './purchases';

interface PlusStore {
  /** Plus according to the App Store (via RevenueCat). The server keeps its own copy via webhook. */
  plus: boolean;
  setInfo: (info: CustomerInfo | null) => void;
  /** Start listening for purchase changes. Returns an unsubscribe function. */
  start: () => () => void;
}

export const usePlusStore = create<PlusStore>()((set, get) => ({
  plus: false,
  setInfo: (info) => set({ plus: hasPlus(info) }),
  start: () => {
    if (!isPurchasesConfigured()) return () => {};
    customerInfo()
      .then((info) => get().setInfo(info))
      .catch(() => {});
    return onCustomerInfo((info) => get().setInfo(info));
  },
}));

/** Whether paywalls can be shown at all (RevenueCat key present in this build). */
export const paywallAvailable = isPurchasesConfigured;
