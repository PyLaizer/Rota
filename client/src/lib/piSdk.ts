import type { PiAuthResult, PiScope } from '../types/pi';
import { approveSetupFee, completeSetupFee } from './api';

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

export interface SetupFeePaymentResult {
  paymentId: string;
  circleId: string;
  txHash: string;
  circleStatus: string;
}

/**
 * Initiates a Pi U2A payment for a circle's setup fee and runs the full
 * server-side /approve -> Pi Wallet -> /complete handshake.
 */
export function payCircleSetupFee(params: {
  token: string;
  circleId: string;
  circleName: string;
  amountPi: number;
}): Promise<SetupFeePaymentResult> {
  return new Promise((resolve, reject) => {
    if (!initPiSdk() || !window.Pi) {
      reject(new Error('Pi SDK is unavailable. Please open Rota inside the Pi Browser.'));
      return;
    }

    let settled = false;
    const finishResolve = (val: SetupFeePaymentResult) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };
    const finishReject = (err: Error) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    };

    const safeName =
      params.circleName.length > 40 ? `${params.circleName.slice(0, 37)}...` : params.circleName;

    window.Pi.createPayment(
      {
        amount: params.amountPi,
        memo: `Rota setup fee: ${safeName}`,
        metadata: {
          type: 'CIRCLE_SETUP_FEE',
          circleId: params.circleId,
        },
      },
      {
        onReadyForServerApproval: (paymentId: string) => {
          approveSetupFee(params.token, paymentId).catch((err) => {
            finishReject(err instanceof Error ? err : new Error('Server approval failed'));
          });
        },
        onReadyForServerCompletion: (paymentId: string, txid: string) => {
          completeSetupFee(params.token, paymentId, txid)
            .then(finishResolve)
            .catch((err) => {
              finishReject(err instanceof Error ? err : new Error('Server completion failed'));
            });
        },
        onCancel: () => {
          finishReject(new Error('Payment was cancelled'));
        },
        onError: (error: Error) => {
          finishReject(error ?? new Error('Pi payment failed'));
        },
      }
    );
  });
}
