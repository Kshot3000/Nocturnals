//// Release schedules for locked DUSK. A schedule is a list of breakpoints
//// (time in POSIX milliseconds, cumulative amount unlocked by then), sorted by
//// time. Between breakpoints the unlocked amount grows linearly; before the
//// first it is the first amount; after the last it is the last amount.
//// The same function is mirrored in token/tokenomics.mjs (unlockedAt).

use aiken/collection/list

pub type Step {
  at: Int,
  unlocked: Int,
}

pub fn unlocked_at(schedule: List<Step>, now: Int) -> Int {
  when schedule is {
    [] -> 0
    [first, ..] ->
      if now <= first.at {
        first.unlocked
      } else {
        walk(schedule, now)
      }
  }
}

fn walk(schedule: List<Step>, now: Int) -> Int {
  when schedule is {
    [] -> 0
    [only] -> only.unlocked
    [a, b, ..rest] ->
      if now >= b.at {
        walk([b, ..rest], now)
      } else {
        a.unlocked + ( b.unlocked - a.unlocked ) * ( now - a.at ) / (
          b.at - a.at
        )
      }
  }
}

/// Times strictly increase and unlocked amounts never decrease, start at or
/// above zero and end exactly at `total`.
pub fn is_valid(schedule: List<Step>, total: Int) -> Bool {
  when schedule is {
    [] -> False
    [first, ..] -> first.unlocked >= 0 && monotone(schedule, total)
  }
}

fn monotone(schedule: List<Step>, total: Int) -> Bool {
  when schedule is {
    [] -> False
    [last] -> last.unlocked == total
    [a, b, ..rest] ->
      a.at < b.at && a.unlocked <= b.unlocked && monotone([b, ..rest], total)
  }
}

const year = 31_536_000_000

const sample = [Step(0, 0), Step(year, 600), Step(2 * year, 1000)]

test unlocked_before_start() {
  unlocked_at(sample, -5) == 0
}

test unlocked_mid_first_year() {
  unlocked_at(sample, year / 2) == 300
}

test unlocked_at_breakpoint() {
  unlocked_at(sample, year) == 600
}

test unlocked_mid_second_year() {
  unlocked_at(sample, year + year / 4) == 700
}

test unlocked_after_end() {
  unlocked_at(sample, 50 * year) == 1000
}

test cliff_is_a_step() {
  let cliff = [
    Step(0, 0),
    Step(year - 1, 0),
    Step(year, 250),
    Step(4 * year, 1000),
  ]
  and {
    unlocked_at(cliff, year - 2) == 0,
    unlocked_at(cliff, year) == 250,
    unlocked_at(cliff, 4 * year) == 1000,
  }
}

test validity() {
  and {
    is_valid(sample, 1000),
    !is_valid(sample, 999),
    !is_valid([Step(5, 0), Step(5, 10)], 10),
    !is_valid([Step(0, 10), Step(1, 5), Step(2, 10)], 10),
    !is_valid([], 0),
  }
}

test never_exceeds_total_and_never_decreases() {
  let times = [
    -1,
    0,
    1,
    7,
    year / 3,
    year - 1,
    year,
    year + 1,
    2 * year - 1,
    2 * year,
    9 * year,
  ]
  let values = list.map(times, fn(t) { unlocked_at(sample, t) })
  list.all(values, fn(v) { v >= 0 && v <= 1000 }) && sorted(values)
}

fn sorted(xs: List<Int>) -> Bool {
  when xs is {
    [a, b, ..rest] -> a <= b && sorted([b, ..rest])
    _ -> True
  }
}
