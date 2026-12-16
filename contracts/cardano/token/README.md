# DUSK token contracts (Cardano, Aiken)

Review candidates for the Nocturnals game token. **Preprod only** until audited
and approved by Kyle. See `docs/TOKEN.md` for the design.

- `validators/dusk_mint.ak` – one-shot policy: mints the fixed supply exactly once
  (rewards share into the schedule vault, developer share vested, or paid straight to the developer key), then
  burn-only.
- `validators/schedule_vault.ak` – releases locked DUSK no faster than the
  schedule in its datum; beneficiary signature required; one vault input per tx.
- `lib/nocturnals/schedule.ak` – piecewise-linear unlock curve, mirrored by
  `token/tokenomics.mjs`.

```
aiken check -D   # 27 unit tests
aiken build      # writes plutus.json
```
Toolchain: Aiken v1.1.24, stdlib v3.0.0, Plutus V3.
