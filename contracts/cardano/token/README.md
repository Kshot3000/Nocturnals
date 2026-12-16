# NOCT token contracts (Cardano, Aiken)

Review candidates for the Nocturnals game token. **Preprod only** until audited
and approved by Kyle. See `docs/TOKEN.md` for the design.

- `validators/noct_mint.ak` – one-shot policy: mints the fixed supply exactly once
  (rewards share into the schedule vault, team share vested or unlocked), then
  burn-only.
- `validators/schedule_vault.ak` – releases locked NOCT no faster than the
  schedule in its datum; beneficiary signature required; one vault input per tx.
- `lib/nocturnals/schedule.ak` – piecewise-linear unlock curve, mirrored by
  `token/tokenomics.mjs`.

```
aiken check -D   # 24 unit tests
aiken build      # writes plutus.json
```
Toolchain: Aiken v1.1.24, stdlib v3.0.0, Plutus V3.
