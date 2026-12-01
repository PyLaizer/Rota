/**
 * Stage 0 live verification script:
 * Confirms that Rota's backend can query Pi's public Horizon API
 * and inspect native Pi payment records (from, to, amount, created_at, tx_hash).
 *
 * Usage: npm run verify:horizon
 */

const HORIZON_URL = process.env.PI_HORIZON_URL ?? 'https://api.testnet.minepi.com';

interface HorizonPaymentRecord {
  id: string;
  type: string;
  transaction_hash: string;
  created_at: string;
  from?: string;
  to?: string;
  amount?: string;
  asset_type?: string;
}

interface HorizonResponse<T> {
  _embedded?: {
    records: T[];
  };
}

async function verifyHorizon(): Promise<void> {
  console.log(`Querying Pi Horizon API: ${HORIZON_URL}`);

  const rootRes = await fetch(HORIZON_URL);
  if (!rootRes.ok) {
    throw new Error(`Horizon root check failed: ${rootRes.status} ${rootRes.statusText}`);
  }
  const rootData = (await rootRes.json()) as {
    horizon_version?: string;
    network_passphrase?: string;
    history_latest_ledger?: number;
  };

  console.log('Horizon root OK:', {
    horizon_version: rootData.horizon_version,
    network_passphrase: rootData.network_passphrase,
    history_latest_ledger: rootData.history_latest_ledger,
  });

  const paymentsUrl = `${HORIZON_URL}/payments?order=desc&limit=5`;
  const payRes = await fetch(paymentsUrl);
  if (!payRes.ok) {
    throw new Error(`Payments query failed: ${payRes.status} ${payRes.statusText}`);
  }

  const payData = (await payRes.json()) as HorizonResponse<HorizonPaymentRecord>;
  const records = payData._embedded?.records ?? [];
  const nativePayments = records.filter(
    (r) => r.type === 'payment' && r.asset_type === 'native'
  );

  console.log(`Fetched ${records.length} recent operations (${nativePayments.length} native Pi payments):`);
  for (const p of nativePayments.slice(0, 3)) {
    console.log({
      tx_hash: p.transaction_hash,
      from: p.from,
      to: p.to,
      amount: p.amount,
      created_at: p.created_at,
    });
  }
}

verifyHorizon().catch((err) => {
  console.error('Horizon verification failed:', err);
  process.exit(1);
});
