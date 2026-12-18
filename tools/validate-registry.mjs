// Offline dual-chain asset registry validator. No network calls, no signing, no minting.
// Schema documented in docs/REGISTRY.md. Issue #17 (Hermes, 2026-12-15): chain-agnostic
// foundation for the marketplace — cards and NFTs of all kinds on Cardano and Midnight.
// Policy: test-network tags only (preprod/preview/testnet) while Kyle's testnet-only gate
// (issue #13) is in force; mainnet-tagged assets are rejected at registration time.
// Read-side defense in depth: ownership/wallets.mjs never matches mainnet-tagged assets
// even if an unvalidated registry reaches it.

export const REGISTRY_VERSION = 2;
export const CHAINS = ['cardano', 'midnight'];
// Test-network tags allowed while the testnet-only gate is in force. 'testnet' is the
// generic CIP-30 class used when a wallet cannot name Preprod vs Preview (CIP-142).
export const NETWORKS = ['preprod', 'preview', 'testnet'];
// Per-chain tags the read side (ownership/wallets.mjs) can actually match:
// 'testnet' is a Cardano-only CIP-30 class; Midnight sessions are preview/preprod,
// so a Midnight 'testnet' asset could never be read back.
export const CHAIN_NETWORKS = {cardano: NETWORKS, midnight: ['preview', 'preprod']};
// Lowercase only: readInventory() looks balances up by exact key and wallet/CBOR
// hex keys are lowercase, so an uppercase identity would validate yet never match.
const HEX = /^[0-9a-f]+$/;
const SERIAL = /^\d{6}$/;

// Chain-identity keys readInventory() matches against wallet balances:
//   cardano: policyId + assetNameHex (CIP-30 balance keys)
//   midnight: color, keyed by shielded/unshielded balance
export function validateRegistry(registry) {
  const errors = [];
  const err = (m) => { if (errors.length < 200) errors.push(m); };
  if (!registry || typeof registry !== 'object' || Array.isArray(registry)) {
    return ['Registry must be a JSON object'];
  }
  if (registry.version !== REGISTRY_VERSION) {
    err('Unsupported registry version: ' + JSON.stringify(registry.version) + ' (expected ' + REGISTRY_VERSION + ')');
  }
  if (!Array.isArray(registry.assets)) return errors.length ? errors : ['Registry must contain an assets array'];

  const ids = new Set(), serials = new Set(), cardanoIds = new Set(), midnightColors = new Set();
  registry.assets.forEach((a, i) => {
    const at = (m) => err('assets[' + i + ']: ' + m);
    if (!a || typeof a !== 'object' || Array.isArray(a)) return at('must be an object');
    // Chain-agnostic fields (marketplace: cards and NFTs of all kinds)
    if (typeof a.id !== 'string' || !a.id.trim()) return at('id is required (non-empty string)');
    if (ids.has(a.id)) return at('duplicate id "' + a.id + '"');
    ids.add(a.id);
    if (typeof a.kind !== 'string' || !a.kind.trim()) return at('kind is required (non-empty string; vocabulary is open — card, art, pack, …)');
    // Optional catalog linkage. The marketplace preview (app.js) matches registry
    // assets against catalog cards via `a.cardId === card.id`. Card-type assets set
    // this; NFTs of all kinds may omit it. Kept a general non-empty string — card-id
    // prefixes vary per set (FN-, AW-, …) — with no offline referential-integrity check.
    if (a.cardId !== undefined && (typeof a.cardId !== 'string' || !a.cardId.trim())) return at('cardId must be a non-empty string when present');
    if (!CHAINS.includes(a.chain)) return at('chain must be one of ' + CHAINS.join('|') + ', got ' + JSON.stringify(a.chain));
    if (!CHAIN_NETWORKS[a.chain].includes(a.network)) {
      return at('network must be one of ' + CHAIN_NETWORKS[a.chain].join('|') + ' for ' + a.chain + ' (test-network only while the gate is in force), got ' + JSON.stringify(a.network));
    }
    if (a.serial !== undefined) {
      if (typeof a.serial !== 'string' || !SERIAL.test(a.serial)) return at('serial must be a 6-digit string (registry convention, see docs/REGISTRY.md)');
      if (a.serial === '000000') return at('serial 000000 is reserved');
      // One serial belongs to one chain: no mirrored duplicates, no bridge promise.
      if (serials.has(a.serial)) return at('duplicate serial "' + a.serial + '" — one serial belongs to one chain');
      serials.add(a.serial);
    }
    if (a.name !== undefined && (typeof a.name !== 'string' || !a.name.trim())) return at('name must be a non-empty string when present');
    if (a.art !== undefined) {
      if (!a.art || typeof a.art !== 'object' || typeof a.art.uri !== 'string' || !a.art.uri.trim()) {
        return at('art must have a non-empty uri string when present');
      }
    }
    // Chain-specific identity
    if (a.chain === 'cardano') {
      if (typeof a.policyId !== 'string' || !HEX.test(a.policyId) || a.policyId.length !== 56) {
        return at('cardano policyId must be 56 lowercase hex characters');
      }
      if (typeof a.assetNameHex !== 'string' || !HEX.test(a.assetNameHex) || a.assetNameHex.length === 0 || a.assetNameHex.length > 64 || a.assetNameHex.length % 2) {
        return at('cardano assetNameHex must be 2–64 lowercase hex characters (CIP-67 asset name ≤ 32 bytes), even length');
      }
      const key = a.policyId.toLowerCase() + a.assetNameHex.toLowerCase();
      if (cardanoIds.has(key)) return at('duplicate cardano identity policyId+assetNameHex "' + key + '" — one copy per asset');
      cardanoIds.add(key);
    } else {
      if (typeof a.color !== 'string' || !HEX.test(a.color) || a.color.length === 0 || a.color.length > 64 || a.color.length % 2) {
        return at('midnight color must be 2–64 lowercase hex characters, even length');
      }
      if (typeof a.shielded !== 'boolean') return at('midnight shielded flag must be a boolean');
      const key = a.color.toLowerCase();
      if (midnightColors.has(key)) return at('duplicate midnight color "' + key + '" — one unique token color per copy');
      midnightColors.add(key);
    }
  });
  return errors;
}

// CLI: node tools/validate-registry.mjs [registry.json]
if (process.argv[1] && process.argv[1].endsWith('validate-registry.mjs')) {
  const fs = await import('node:fs');
  const {fileURLToPath} = await import('node:url');
  const path = process.argv[2] || fileURLToPath(new URL('../ownership/registry.json', import.meta.url));
  let registry;
  try {
    registry = JSON.parse(fs.readFileSync(path, 'utf8'));
  } catch (e) {
    console.error('FAIL: cannot read/parse ' + path + ': ' + e.message);
    process.exit(1);
  }
  const errors = validateRegistry(registry);
  if (errors.length) {
    console.error('FAIL ' + path + ' — ' + errors.length + ' problem(s):');
    for (const m of errors) console.error('  - ' + m);
    process.exit(1);
  }
  console.log('PASS ' + path + ' — registry version ' + registry.version + ', ' + registry.assets.length + ' asset(s), test-network tags only');
}