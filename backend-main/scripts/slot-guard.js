// Fails a CI/CD job when someone else holds an active slot on the repository.
//
// Usage:
//   SLOTLOCK_API=http://localhost:3002 \
//   SLOTLOCK_REPO_ID=<repository id> \
//   SLOTLOCK_TOKEN=<JWT of the user deploying, optional> \
//   node scripts/slot-guard.js
//
// Exit codes: 0 = safe to deploy, 1 = repository locked, 2 = check failed.

const api = (process.env.SLOTLOCK_API || "http://localhost:3002").replace(/\/$/, "");
const repoId = process.env.SLOTLOCK_REPO_ID;
const token = process.env.SLOTLOCK_TOKEN;

async function main() {
  if (!repoId) {
    console.error("SLOTLOCK_REPO_ID is required.");
    process.exit(2);
  }

  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(`${api}/repo/${repoId}/slot-status`, { headers });
  if (!res.ok) {
    console.error(`Slot check failed with status ${res.status}.`);
    process.exit(2);
  }

  const status = await res.json();
  if (status.canDeploy) {
    console.log(
      status.heldByYou
        ? `You hold the active slot on ${status.repository}. Deploy allowed.`
        : `${status.repository} is free. Deploy allowed.`
    );
    process.exit(0);
  }

  const slot = status.activeSlot;
  console.error(
    `${status.repository} is locked by ${slot.lockedBy} for "${slot.label}" (${slot.purpose}) until ${new Date(slot.expiresAt).toISOString()}. Deploy blocked.`
  );
  process.exit(1);
}

main().catch((err) => {
  console.error("Slot check failed:", err.message);
  process.exit(2);
});
