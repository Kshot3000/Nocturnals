//// NOCT schedule vault: tokens leave only as fast as the schedule in the
//// datum unlocks them. Used for the 80% player-rewards treasury and,
//// if Kyle chooses vesting, for the 20% team allocation.
//// REVIEW CANDIDATE. Preprod only until audited.

use aiken/collection/list
use aiken/interval.{Finite}
use cardano/address.{Address, Script, VerificationKey}
use cardano/assets
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction,
}
use nocturnals/schedule.{Step}
use nocturnals/vault.{Release, VaultAction, VaultDatum}

validator schedule_vault {
  spend(
    datum: Option<VaultDatum>,
    _action: VaultAction,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(d) = datum
    expect Some(own) = list.find(
      self.inputs,
      fn(i: Input) { i.output_reference == own_ref },
    )
    let own_address = own.output.address
    // Time is the transaction's earliest valid moment, so a release can only
    // ever be judged against a time that has already passed.
    expect Finite(now) = self.validity_range.lower_bound.bound_type
    let still_locked = d.total - schedule.unlocked_at(d.schedule, now)
    let expected: Data = d
    and {
      list.has(self.extra_signatories, d.beneficiary),
      // One vault input per transaction, so one continuing output can't
      // satisfy two vaults at once (double satisfaction).
      list.count(
        self.inputs,
        fn(i: Input) {
          i.output.address.payment_credential == own_address.payment_credential
        },
      ) == 1,
      if still_locked <= 0 {
        True
      } else {
        list.any(
          self.outputs,
          fn(o) {
            o.address == own_address && o.datum == InlineDatum(expected) && assets.quantity_of(
              o.value,
              d.policy_id,
              d.asset_name,
            ) >= still_locked
          },
        )
      },
    }
  }

  else(_) {
    fail
  }
}

// ---------- tests ----------

const policy = #"aa000000000000000000000000000000000000000000000000000000"

const name = "NOCT"

const operator = #"bb000000000000000000000000000000000000000000000000000000"

const vault_hash = #"cc000000000000000000000000000000000000000000000000000000"

const year = 31_536_000_000

fn datum() -> VaultDatum {
  VaultDatum {
    policy_id: policy,
    asset_name: name,
    beneficiary: operator,
    total: 1000,
    schedule: [Step(0, 0), Step(year, 600), Step(2 * year, 1000)],
  }
}

fn vault_address() -> Address {
  Address { payment_credential: Script(vault_hash), stake_credential: None }
}

fn ref(i: Int) -> OutputReference {
  OutputReference {
    transaction_id: #"0000000000000000000000000000000000000000000000000000000000000001",
    output_index: i,
  }
}

fn vault_input(i: Int, amount: Int) -> Input {
  Input {
    output_reference: ref(i),
    output: Output {
      address: vault_address(),
      value: assets.from_asset(policy, name, amount),
      datum: InlineDatum(datum()),
      reference_script: None,
    },
  }
}

fn change(amount: Int, d: Data) -> Output {
  Output {
    address: vault_address(),
    value: assets.from_asset(policy, name, amount),
    datum: InlineDatum(d),
    reference_script: None,
  }
}

fn payout(amount: Int) -> Output {
  Output {
    address: Address {
      payment_credential: VerificationKey(operator),
      stake_credential: None,
    },
    value: assets.from_asset(policy, name, amount),
    datum: NoDatum,
    reference_script: None,
  }
}

fn release_tx(now: Int, keep: Int, d: Data, signed: Bool) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: [vault_input(0, 1000)],
    outputs: [payout(1000 - keep), change(keep, d)],
    validity_range: interval.after(now),
    extra_signatories: if signed {
      [operator]
    } else {
      []
    },
  }
}

test release_what_is_unlocked() {
  let d: Data = datum()
  schedule_vault.spend(
    Some(datum()),
    Release,
    ref(0),
    release_tx(year / 2, 700, d, True),
  )
}

test cannot_release_early() fail {
  let d: Data = datum()
  schedule_vault.spend(
    Some(datum()),
    Release,
    ref(0),
    release_tx(year / 2, 699, d, True),
  )
}

test needs_beneficiary_signature() fail {
  let d: Data = datum()
  schedule_vault.spend(
    Some(datum()),
    Release,
    ref(0),
    release_tx(2 * year, 1000, d, False),
  )
}

test datum_cannot_be_rewritten() fail {
  let forged: Data = VaultDatum { ..datum(), total: 1 }
  schedule_vault.spend(
    Some(datum()),
    Release,
    ref(0),
    release_tx(year / 2, 700, forged, True),
  )
}

test fully_unlocked_needs_no_change() {
  let tx = Transaction {
    ..transaction.placeholder,
    inputs: [vault_input(0, 1000)],
    outputs: [payout(1000)],
    validity_range: interval.after(2 * year),
    extra_signatories: [operator],
  }
  schedule_vault.spend(Some(datum()), Release, ref(0), tx)
}

test one_vault_input_per_transaction() fail {
  let d: Data = datum()
  let tx = Transaction {
    ..release_tx(year / 2, 700, d, True),
    inputs: [vault_input(0, 1000), vault_input(1, 1000)],
  }
  schedule_vault.spend(Some(datum()), Release, ref(0), tx)
}

test needs_a_finite_start_time() fail {
  let d: Data = datum()
  let tx = Transaction {
    ..release_tx(2 * year, 0, d, True),
    validity_range: interval.everything,
  }
  schedule_vault.spend(Some(datum()), Release, ref(0), tx)
}
