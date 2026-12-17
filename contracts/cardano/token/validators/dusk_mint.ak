//// DUSK fungible token: one-shot genesis that mints the whole fixed supply
//// exactly once, splitting it between the rewards vault and the team, then
//// burn-only forever. REVIEW CANDIDATE. Preprod only until audited.

use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{ScriptHash, VerificationKeyHash}
use cardano/address.{Script, VerificationKey}
use cardano/assets.{PolicyId}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction,
}
use nocturnals/schedule.{Step}
use nocturnals/vault.{VaultDatum}

pub type MintAction {
  Genesis
  Burn
}

/// Parameters are fixed at compile time, so the policy id commits to the
/// supply, the split and both schedules. team_schedule = [] means the
/// developer share is unlocked and must be paid straight to the developer's
/// key at genesis (Kyle's decision T2, 16 Dec 2026).
validator dusk_mint(
  seed: OutputReference,
  asset_name: ByteArray,
  total: Int,
  vault: ScriptHash,
  rewards_amount: Int,
  rewards_operator: VerificationKeyHash,
  rewards_schedule: List<Step>,
  team_amount: Int,
  team_beneficiary: VerificationKeyHash,
  team_schedule: List<Step>,
) {
  mint(action: MintAction, policy_id: PolicyId, self: Transaction) {
    let minted = dict.to_pairs(assets.tokens(self.mint, policy_id))
    when action is {
      Genesis -> {
        expect [Pair(name, quantity)] = minted
        let rewards = VaultDatum {
          policy_id,
          asset_name,
          beneficiary: rewards_operator,
          total: rewards_amount,
          schedule: rewards_schedule,
        }
        let team = VaultDatum {
          policy_id,
          asset_name,
          beneficiary: team_beneficiary,
          total: team_amount,
          schedule: team_schedule,
        }
        and {
          // One-shot: the seed UTxO can be spent only once, ever.
          list.any(self.inputs, fn(i: Input) { i.output_reference == seed }),
          name == asset_name,
          quantity == total,
          rewards_amount + team_amount == total,
          rewards_amount > 0,
          team_amount >= 0,
          schedule.is_valid(rewards_schedule, rewards_amount),
          pays_vault(self.outputs, vault, rewards, rewards_amount),
          if team_schedule == [] {
            // Unlocked: the developer share goes straight to the developer's wallet.
            pays_key(
              self.outputs,
              team_beneficiary,
              policy_id,
              asset_name,
              team_amount,
            )
          } else {
            schedule.is_valid(team_schedule, team_amount) && pays_vault(
              self.outputs,
              vault,
              team,
              team_amount,
            )
          },
        }
      }
      Burn -> list.all(minted, fn(Pair(_, q)) { q < 0 })
    }
  }

  else(_) {
    fail
  }
}

fn pays_key(
  outputs: List<Output>,
  key: VerificationKeyHash,
  policy_id: PolicyId,
  asset_name: ByteArray,
  amount: Int,
) -> Bool {
  amount == 0 || list.any(
    outputs,
    fn(o) {
      o.address.payment_credential == VerificationKey(key) && assets.quantity_of(
        o.value,
        policy_id,
        asset_name,
      ) >= amount
    },
  )
}

fn pays_vault(
  outputs: List<Output>,
  vault: ScriptHash,
  datum: VaultDatum,
  amount: Int,
) -> Bool {
  let expected: Data = datum
  list.any(
    outputs,
    fn(o) {
      o.address.payment_credential == Script(vault) && o.datum == InlineDatum(
        expected,
      ) && assets.quantity_of(o.value, datum.policy_id, datum.asset_name) >= amount
    },
  )
}

// ---------- tests ----------

const seed_ref =
  OutputReference {
    transaction_id: #"0000000000000000000000000000000000000000000000000000000000000009",
    output_index: 0,
  }

const policy = #"aa000000000000000000000000000000000000000000000000000000"

const vault_hash = #"cc000000000000000000000000000000000000000000000000000000"

const operator = #"bb000000000000000000000000000000000000000000000000000000"

const team_key = #"dd000000000000000000000000000000000000000000000000000000"

const year = 31_536_000_000

const rewards_schedule = [Step(0, 0), Step(year, 500), Step(2 * year, 800)]

const team_schedule =
  [Step(0, 0), Step(year - 1, 0), Step(year, 50), Step(4 * year, 200)]

fn vault_out(beneficiary: ByteArray, amount: Int, sched: List<Step>) -> Output {
  let d: Data = VaultDatum {
    policy_id: policy,
    asset_name: "DUSK",
    beneficiary,
    total: amount,
    schedule: sched,
  }
  Output {
    address: address.from_script(vault_hash),
    value: assets.from_asset(policy, "DUSK", amount),
    datum: InlineDatum(d),
    reference_script: None,
  }
}

fn genesis_tx(
  minted: Int,
  outputs: List<Output>,
  spend_seed: Bool,
) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: if spend_seed {
      [
        Input {
          output_reference: seed_ref,
          output: Output {
            address: address.from_verification_key(team_key),
            value: assets.from_lovelace(5_000_000),
            datum: NoDatum,
            reference_script: None,
          },
        },
      ]
    } else {
      []
    },
    outputs,
    mint: assets.from_asset(policy, "DUSK", minted),
  }
}

fn run(tx: Transaction, sched: List<Step>, action: MintAction) -> Bool {
  dusk_mint.mint(
    seed_ref,
    "DUSK",
    1000,
    vault_hash,
    800,
    operator,
    rewards_schedule,
    200,
    team_key,
    sched,
    action,
    policy,
    tx,
  )
}

test genesis_with_vested_team() {
  run(
    genesis_tx(
      1000,
      [
        vault_out(operator, 800, rewards_schedule),
        vault_out(team_key, 200, team_schedule),
      ],
      True,
    ),
    team_schedule,
    Genesis,
  )
}

fn developer_out(key: ByteArray, amount: Int) -> Output {
  Output {
    address: address.from_verification_key(key),
    value: assets.from_asset(policy, "DUSK", amount),
    datum: NoDatum,
    reference_script: None,
  }
}

fn unlocked_genesis(
  minted: Int,
  rewards: Int,
  dev_key: ByteArray,
  dev: Int,
  seed: Bool,
) -> Transaction {
  genesis_tx(
    minted,
    [
      vault_out(operator, rewards, rewards_schedule),
      developer_out(dev_key, dev),
    ],
    seed,
  )
}

test genesis_pays_developer_wallet_directly() {
  run(unlocked_genesis(1000, 800, team_key, 200, True), [], Genesis)
}

test unlocked_share_must_reach_the_developer() fail {
  run(unlocked_genesis(1000, 800, operator, 200, True), [], Genesis)
}

test unlocked_share_cannot_be_short() fail {
  run(unlocked_genesis(1000, 800, team_key, 199, True), [], Genesis)
}

test genesis_is_one_shot() fail {
  run(unlocked_genesis(1000, 800, team_key, 200, False), [], Genesis)
}

test cannot_mint_more_than_supply() fail {
  run(unlocked_genesis(1001, 800, team_key, 201, True), [], Genesis)
}

test rewards_must_go_to_the_vault() fail {
  run(unlocked_genesis(1000, 799, team_key, 200, True), [], Genesis)
}

test rewards_schedule_cannot_be_swapped() fail {
  run(
    genesis_tx(
      1000,
      [vault_out(operator, 800, [Step(0, 800)]), developer_out(team_key, 200)],
      True,
    ),
    [],
    Genesis,
  )
}

test vested_team_must_be_locked() fail {
  run(
    genesis_tx(1000, [vault_out(operator, 800, rewards_schedule)], True),
    team_schedule,
    Genesis,
  )
}

test burn_only_after_genesis() {
  run(genesis_tx(-5, [], False), [], Burn)
}

test burn_cannot_mint() fail {
  run(genesis_tx(5, [], False), [], Burn)
}
