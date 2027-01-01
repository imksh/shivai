import * as LocalAuthentication from "expo-local-authentication";

export interface BiometricAuthOptions {
  promptMessage?: string;
  fallbackLabel?: string;
  cancelLabel?: string;
}

/**
 * Checks whether the device has biometric hardware and enrolled biometrics,
 * or an enrolled device passcode/PIN fallback.
 */
export async function isBiometricSupported(): Promise<boolean> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    if (hasHardware && isEnrolled) {
      return true;
    }

    const level = await LocalAuthentication.getEnrolledLevelAsync();
    return level !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

export async function authenticateAsync({
  promptMessage = "Authenticate to continue",
  fallbackLabel = "Use Passcode",
  cancelLabel = "Cancel",
}: BiometricAuthOptions = {}): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel,
      disableDeviceFallback: false,
      cancelLabel,
    });
    return result.success;
  } catch {
    return false;
  }
}
