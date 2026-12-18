import { create } from 'zustand';

/** Whether the launch intro has finished, so screens that present over everything (onboarding) wait for it. */
export const useIntroStore = create<{ done: boolean; finish: () => void }>((set) => ({
  done: false,
  finish: () => set({ done: true }),
}));
