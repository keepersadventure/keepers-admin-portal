/**
 * Repair already-deleted accounts: anonymize leftover PII, unpublish listings,
 * cancel upcoming registrations, clean personal storage, revoke leftover Auth users.
 *
 * Does not apply schema migrations. Run only after 034 is approved for the target environment.
 * Never prints emails, tokens, or personal contact details.
 *
 * Usage: node scripts/backfill-deleted-accounts.js
 */
require('dotenv').config();
const { backfillDeletedAccounts } = require('../src/services/accountDeletionService');

async function main() {
  const summary = await backfillDeletedAccounts(null);
  const failed = summary.results.filter((r) => !r.ok).length;
  console.log(
    JSON.stringify({
      processed: summary.processed,
      failed,
      storagePending: summary.results.filter((r) => r.storageCleanupPending).length,
    }),
  );
  if (failed) process.exitCode = 1;
}

main().catch((err) => {
  console.error('[backfill] failed:', err.code || err.message || 'unknown');
  process.exit(1);
});
