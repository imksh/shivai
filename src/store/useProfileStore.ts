import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type LocationMode = "auto" | "manual";

export interface CachedUserLocation {
  label: string;
  area?: string;
  city?: string;
  region?: string;
  country?: string;
  countryCode?: string;
  latitude?: number;
  longitude?: number;
  source: LocationMode;
  queryKey?: string;
  updatedAt: number;
}

export interface UserProfile {
  name: string;
  imageUri: string | null;
  useWebSearch: boolean;
  notificationsEnabled: boolean;
  locationEnabled: boolean;
  locationMode: LocationMode;
  manualLocation: string;
  cachedLocation: CachedUserLocation | null;
  aiName: string;
}

const DEFAULT_PROFILE: UserProfile = {
  name: "Local User",
  imageUri: null,
  useWebSearch: false,
  notificationsEnabled: true,
  locationEnabled: false,
  locationMode: "auto",
  manualLocation: "",
  cachedLocation: null,
  aiName: "ShivAi",
};

interface ProfileState {
  profile: UserProfile;
  updateProfile: (updates: Partial<UserProfile>) => void;
}

export const useProfileStore = create<ProfileState>()(
  persist(
    (set) => ({
      profile: DEFAULT_PROFILE,
      updateProfile: (updates) =>
        set((state) => ({
          profile: { ...state.profile, ...updates },
        })),
    }),
    {
      name: "profile-storage",
      storage: createJSONStorage(() => AsyncStorage),
      merge: (persistedState: any, currentState: ProfileState) => ({
        ...currentState,
        ...(persistedState || {}),
        profile: {
          ...DEFAULT_PROFILE,
          ...(persistedState?.profile || {}),
        },
      }),
    },
  ),
);
