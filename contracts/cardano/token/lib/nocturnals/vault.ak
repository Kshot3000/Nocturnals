//// Shared types for the DUSK schedule vault.

use aiken/crypto.{VerificationKeyHash}
use cardano/assets.{AssetName, PolicyId}
use nocturnals/schedule.{Step}

/// Locks `total` units of (policy_id, asset_name). `beneficiary` must sign
/// every release, and can only take what `schedule` has unlocked so far.
pub type VaultDatum {
  policy_id: PolicyId,
  asset_name: AssetName,
  beneficiary: VerificationKeyHash,
  total: Int,
  schedule: List<Step>,
}

pub type VaultAction {
  Release
}
