import * as Location from "expo-location";
import axios from "axios";
import {
  type CachedUserLocation,
  useProfileStore,
} from "../store/useProfileStore";
import { appLog } from "../store/useLogStore";

const LOCATION_CACHE_TTL_MS = 20 * 60 * 1000;

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return "";
  if (meters < 1000) {
    return `${Math.round(meters / 10) * 10} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export async function getLocationPermissionGranted(): Promise<boolean> {
  try {
    const res = await Location.getForegroundPermissionsAsync();
    return res.status === "granted";
  } catch {
    return false;
  }
}

export async function requestLocationPermission(): Promise<boolean> {
  try {
    const existing = await Location.getForegroundPermissionsAsync();
    if (existing.status === "granted") return true;
    const requested = await Location.requestForegroundPermissionsAsync();
    return requested.status === "granted";
  } catch (error: any) {
    appLog.warn(
      "Location",
      `Permission request failed: ${error?.message || "Unknown"}`,
    );
    return false;
  }
}

async function resolveManualLocationCoords(
  query: string,
): Promise<CachedUserLocation> {
  const trimmed = query.trim();
  const base: CachedUserLocation = {
    label: trimmed,
    city: trimmed.split(",")[0]?.trim() || trimmed,
    source: "manual",
    queryKey: trimmed.toLowerCase(),
    updatedAt: Date.now(),
  };

  try {
    const response = await axios.get(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&q=${encodeURIComponent(trimmed)}`,
      {
        headers: {
          "User-Agent": "ShivAi-Mobile-Assistant/1.0",
        },
        timeout: 4500,
      },
    );
    const first = Array.isArray(response.data) ? response.data[0] : null;
    if (first?.lat && first?.lon) {
      const addr = first.address || {};
      const area =
        addr.suburb || addr.neighbourhood || addr.quarter || undefined;
      const city =
        addr.city ||
        addr.town ||
        addr.village ||
        addr.state_district ||
        base.city;
      const country = addr.country || undefined;
      const countryCode = addr.country_code
        ? String(addr.country_code).toUpperCase()
        : undefined;
      return {
        label: trimmed,
        area,
        city,
        region: addr.state || undefined,
        country,
        countryCode,
        latitude: parseFloat(first.lat),
        longitude: parseFloat(first.lon),
        source: "manual",
        queryKey: trimmed.toLowerCase(),
        updatedAt: Date.now(),
      };
    }
  } catch {
    // Offline or geocoder unavailable; keep raw manual label cleanly
  }

  return base;
}

async function resolveIpApproximateLocation(): Promise<CachedUserLocation | null> {
  try {
    const response = await axios.get("https://ipwho.is/", {
      headers: {
        Accept: "application/json",
      },
      timeout: 4500,
    });
    const d = response.data as any;
    if (
      d?.success &&
      typeof d.latitude === "number" &&
      typeof d.longitude === "number"
    ) {
      const label = [d.city, d.region, d.country]
        .filter((p, idx, arr) => Boolean(p) && arr.indexOf(p) === idx)
        .slice(0, 3)
        .join(", ");
      return {
        label: label || `${d.latitude.toFixed(2)}, ${d.longitude.toFixed(2)}`,
        city: d.city || undefined,
        region: d.region || undefined,
        country: d.country || undefined,
        countryCode: d.country_code
          ? String(d.country_code).toUpperCase()
          : undefined,
        latitude: d.latitude,
        longitude: d.longitude,
        source: "auto",
        updatedAt: Date.now(),
      };
    }
  } catch {
    // Ignore IP lookup failure
  }
  return null;
}

export async function getEffectiveLocation(options?: {
  forceRefresh?: boolean;
  requestPermission?: boolean;
}): Promise<CachedUserLocation | null> {
  const { profile, updateProfile } = useProfileStore.getState();
  if (!profile.locationEnabled) {
    return null;
  }

  const manualText = profile.manualLocation.trim();
  if (profile.locationMode === "manual") {
    if (!manualText) return null;
    const cached = profile.cachedLocation;
    if (
      !options?.forceRefresh &&
      cached &&
      cached.source === "manual" &&
      cached.queryKey === manualText.toLowerCase() &&
      Date.now() - cached.updatedAt < LOCATION_CACHE_TTL_MS
    ) {
      return cached;
    }
    const resolved = await resolveManualLocationCoords(manualText);
    updateProfile({ cachedLocation: resolved });
    appLog.info("Location", "Resolved manual location", {
      label: resolved.label,
      hasCoords: Boolean(resolved.latitude && resolved.longitude),
    });
    return resolved;
  }

  // Auto mode (approximate / coarse device location)
  const cached = profile.cachedLocation;
  if (
    !options?.forceRefresh &&
    cached &&
    cached.source === "auto" &&
    Date.now() - cached.updatedAt < LOCATION_CACHE_TTL_MS
  ) {
    return cached;
  }

  try {
    const granted = options?.requestPermission
      ? await requestLocationPermission()
      : await getLocationPermissionGranted();

    if (!granted) {
      if (manualText) {
        return resolveManualLocationCoords(manualText);
      }
      const ipLoc = await resolveIpApproximateLocation();
      if (ipLoc) {
        updateProfile({ cachedLocation: ipLoc });
        return ipLoc;
      }
      return null;
    }

    let pos = await Location.getLastKnownPositionAsync({
      maxAge: LOCATION_CACHE_TTL_MS,
      requiredAccuracy: 5000,
    });

    if (!pos || options?.forceRefresh) {
      pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Low,
      });
    }

    if (!pos?.coords) {
      if (manualText) {
        return resolveManualLocationCoords(manualText);
      }
      const ipLoc = await resolveIpApproximateLocation();
      if (ipLoc) {
        updateProfile({ cachedLocation: ipLoc });
        return ipLoc;
      }
      return cached;
    }

    const { latitude, longitude } = pos.coords;
    let area: string | undefined;
    let city: string | undefined;
    let region: string | undefined;
    let country: string | undefined;
    let countryCode: string | undefined;

    try {
      const places = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });
      const place = places?.[0];
      if (place) {
        area = place.district || place.subregion || place.name || undefined;
        city = place.city || place.subregion || place.region || undefined;
        region = place.region || undefined;
        country = place.country || undefined;
        countryCode = place.isoCountryCode || undefined;
      }
    } catch {
      // Fallback to Nominatim reverse if Android geocoder fails offline/unavailable
    }

    const labelParts = [area, city, region || country].filter(
      (part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx,
    );
    const label =
      labelParts.length > 0
        ? labelParts.slice(0, 3).join(", ")
        : `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`;

    const nextLocation: CachedUserLocation = {
      label,
      area,
      city,
      region,
      country,
      countryCode,
      latitude,
      longitude,
      source: "auto",
      updatedAt: Date.now(),
    };

    updateProfile({ cachedLocation: nextLocation });
    appLog.info("Location", "Resolved approximate device location", {
      label: nextLocation.label,
      countryCode: nextLocation.countryCode,
    });
    return nextLocation;
  } catch (error: any) {
    appLog.warn(
      "Location",
      `Failed to read device location: ${error?.message || "Unknown"}`,
    );
    if (manualText) {
      return resolveManualLocationCoords(manualText);
    }
    const ipLoc = await resolveIpApproximateLocation();
    if (ipLoc) {
      updateProfile({ cachedLocation: ipLoc });
      return ipLoc;
    }
    return cached ?? null;
  }
}
