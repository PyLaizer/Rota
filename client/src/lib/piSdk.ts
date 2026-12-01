import type { PiAuthResult, PiScope } from '../types/pi';

const REQUIRED_SCOPES: PiScope[] = ['username', 'payments', 'wallet_address'];

let isInitialized = false;

export function isPiBrowserAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.Pi !== 'undefined';
}

export function initPiSdk(): boolean {
  if (!isPiBrowserAvailable() || !window.Pi) {
    return false;
  }
  if (!isInitialized) {
    const sandbox = import.meta.env.VITE_PI_SANDBOX === 'true';
    window.Pi.init({ version: '2.0', sandbox });
    isInitialized = true;
  }
  return true;
}

export async function authenticateWithPi(
  onIncompletePaymentFound: (payment: unknown) => void = () => {}
): Promise<PiAuthResult> {
  if (!initPiSdk() || !window.Pi) {
    throw new Error('Pi SDK is unavailable. Please open Rota inside the Pi Browser.');
  }
  return window.Pi.authenticate(REQUIRED_SCOPES, onIncompletePaymentFound);
}
