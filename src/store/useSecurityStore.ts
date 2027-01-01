import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const LOCK_DURATION_VALUES = [0, 1, 5, 15, 30] as const;
export type LockDurationValue = (typeof LOCK_DURATION_VALUES)[number];

interface SecurityState {
  isBiometricEnabled: boolean;
  lockDuration: number; // minutes (0 = Immediately with 10s grace period)
  isAppLocked: boolean;
  hasHydrated: boolean;
  setIsAppLocked: (locked: boolean) => void;
  setBiometricEnabled: (enabled: boolean) => void;
  setLockDuration: (duration: number) => void;
  clearSecurityConfig: () => void;
}

export const useSecurityStore = create<SecurityState>()(
  persist(
    (set) => ({
      isBiometricEnabled: false,
      lockDuration: 0,
      isAppLocked: false,
      hasHydrated: false,
      setIsAppLocked: (isAppLocked) => set({ isAppLocked }),
      setBiometricEnabled: (isBiometricEnabled) =>
        set((state) => ({
          isBiometricEnabled,
          isAppLocked: isBiometricEnabled ? state.isAppLocked : false,
        })),
      setLockDuration: (lockDuration) => set({ lockDuration }),
      clearSecurityConfig: () =>
        set({
          isBiometricEnabled: false,
          lockDuration: 0,
          isAppLocked: false,
        }),
    }),
    {
      name: "security-storage",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        isBiometricEnabled: state.isBiometricEnabled,
        lockDuration: state.lockDuration,
      }),
      onRehydrateStorage: () => (state) => {
        useSecurityStore.setState({
          hasHydrated: true,
          isAppLocked: Boolean(state?.isBiometricEnabled),
        });
      },
    },
  ),
);
