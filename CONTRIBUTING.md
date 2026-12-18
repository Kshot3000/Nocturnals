# Contributing

Thanks for helping build Nocturnal Monsters. Issues and pull requests are welcome.

## How to help

1. **Open an issue first** for anything substantial, so two people don't build the same thing and so design questions get settled before code.
2. **Fork the repo and branch from `main`**, one task per pull request.
3. **Run the checks** before you push: `python3 tools/validate_cards.py` must pass. If you touch the site, open `index.html` and confirm the page and battle table still work.
4. **Open the PR against `main`** describing what changed, what you tested, and the observed result. Claims should not exceed evidence.

When changing a versioned stylesheet or script in the offline page, update its exact URL in `sw.js` and bump the cache name. Run `node --test tests/offline-shell.test.mjs` to check the offline boot files and the shared package staging step.

## Rules

- **Original IP only.** No third-party franchise assets, names, characters, or artwork. Every monster, name, and piece of art here is created for this project.
- **Testnet / Preview first.** All on-chain work starts on Midnight test networks. No mainnet deployment, token sale, or real funds in a PR.
- **No secrets or wallet material** — no seeds, private keys, tokens, or credentials in files, commits, or PR text. Anything needing funds, signing, or accounts is the maintainer's step.
- **No personal information** about any contributor in files, commits, or PR text. Automated/bot PRs get the same personal-info scan as human ones before merge.
- **Prices, fees, and economics are the maintainer's call.** Propose them in an issue; don't change them in a PR without that decision.
- **Design and graphics** changes should be agreed in an issue first rather than landed by eye.

## License

This project is licensed under the [Apache License, Version 2.0](LICENSE). By contributing, you agree your contribution is licensed under the same terms.
