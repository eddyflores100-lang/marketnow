// GENERATED from the verified ATC ledger and signed preview CRL.
// mn-revoc-003 is a preview-only rotation, not a production trust-anchor transition.
export const CRL = {
  "format": "MNR-CRL-1.0",
  "issuer": "MarketNow Revocation Registry",
  "registry_key": {
    "key_id": "mn-revoc-003",
    "algorithm": "Ed25519 (RFC 8032)",
    "public_key_spki_base64": "MCowBQYDK2VwAyEAyE4wRS953AbphGOgq8NkjJfKk+4nOB4HCnFbpx2hI/8=",
    "rotation_status": "preview-only",
    "previous_key_id": "mn-revoc-002"
  },
  "ca_key_status": [
    {
      "key_id": "ca-key-001",
      "status": "retired",
      "active_since": "2026-07-16T00:00:00Z",
      "retired_at": "2026-08-12T00:00:00Z"
    },
    {
      "key_id": "mn-ca-002",
      "status": "retired-compromised",
      "active_since": "2026-08-12T00:00:00Z",
      "retired_at": "2026-09-08T00:00:00Z"
    },
    {
      "key_id": "mn-ca-003",
      "status": "active",
      "active_since": "2026-09-08T00:00:00Z",
      "retired_at": null
    }
  ],
  "this_update": "2026-12-28T19:01:47.425Z",
  "next_update": "2027-01-04T19:01:47.425Z",
  "entries": [
    {
      "entry_type": "atc",
      "subject": "ATC-2026-5837752",
      "agent_id": "agent.alicelabs.marketnow",
      "agent_name": "MarketNow Discovery Agent",
      "status": "REVOKED",
      "substatus": "SUPERSEDED",
      "revoked_at": "2026-07-18T03:38:45.419Z",
      "reason": "Replaced with new ATC linked to Sentinel certificate (score 10)"
    },
    {
      "entry_type": "atc",
      "subject": "ATC-2026-5936297",
      "agent_id": "agent.alicelabs.marketnow",
      "agent_name": "MarketNow Discovery Agent",
      "status": "REVOKED",
      "substatus": "REVOKED",
      "revoked_at": "2026-07-22T03:11:09.094Z",
      "reason": "Signed with buggy canonicalization — re-issuing with fixed recursive sort"
    },
    {
      "entry_type": "atc",
      "subject": "ATC-2026-9880252",
      "agent_id": "agent.alicelabs.marketnow",
      "agent_name": "MarketNow Discovery Agent",
      "status": "REVOKED",
      "substatus": "REVOKED",
      "revoked_at": "2026-07-23T03:36:06.758Z",
      "reason": "Re-signing with RFC 8785 canonical JSON"
    },
    {
      "entry_type": "ca_key",
      "subject": "mn-ca-002",
      "public_key_spki_base64": "MCowBQYDK2VwAyEATlD16v6Fy/+GM4je2SxwCz7yFEeo9d8LwqZf0yN8oFY=",
      "status": "REVOKED",
      "substatus": "KEY_COMPROMISE",
      "revoked_at": "2026-09-08T00:00:00Z",
      "reason": "Private key material was found committed to a public repository. Any signature that only verifies under this key must be treated as untrusted."
    },
    {
      "entry_type": "atc",
      "subject": "ATC-2026-1509360",
      "agent_id": "skill.mn-sub-51326",
      "agent_name": "awesome-mcp-servers",
      "status": "REVOKED",
      "substatus": "REVOKED",
      "revoked_at": "2026-08-09T19:38:14.746Z",
      "reason": "test",
      "propagation_note": "Revocation recorded in the repo ledger (_data) on 2026-08-09 but never propagated to the public CRL; fixed 2026-09-17."
    }
  ],
  "stats": {
    "total_entries": 5,
    "atc_entries": 4,
    "ca_key_entries": 1
  },
  "signature": {
    "algorithm": "Ed25519 (RFC 8032)",
    "domain": "MNR-CRL-1.0",
    "canonicalization": "RFC 8785 JCS",
    "signed_payload_hash": "9bc4eadfaf717b6a84f558668e78b06bfd34d83e67a7ba12a8ca5ffef4c7fe41",
    "value": "773c6b63c5ae2202ec6da235e6790707a3e9daf7e7a4cc63becda70b6b3704bd0f40a33c92c41169e69b93a63d30c5624b40b30a91131e78e87d795121c20f03",
    "signed_at": "2026-12-28T19:01:47.425Z",
    "verify_with": "GET /uta/revocations/registry-key.json — Ed25519 verify over \"MNR-CRL-1.0:\" + JCS(payload-without-signature)"
  }
};
export const REGISTRY_KEY = {
  "key_id": "mn-revoc-003",
  "purpose": "Signs the MarketNow Revocation Registry (MNR-CRL-1.0). Delegated key — the ATC CA key never signs revocations directly.",
  "algorithm": "Ed25519 (RFC 8032)",
  "public_key_spki_base64": "MCowBQYDK2VwAyEAyE4wRS953AbphGOgq8NkjJfKk+4nOB4HCnFbpx2hI/8=",
  "canonicalization": "RFC 8785 JCS",
  "rotation_history": [
    {
      "key_id": "mn-revoc-001",
      "status": "retired",
      "rotated_at": "2026-09-16T21:22:08Z",
      "note": "Routine rotation 2026-09-17 during scheduled CRL renewal (previous CRL expired at next_update 2026-09-16T17:01:46Z)."
    },
    {
      "key_id": "mn-revoc-002",
      "status": "retired-in-preview",
      "active_since": "2026-09-16T21:22:08Z",
      "note": "Historical anchor retained. Original private key unavailable; no continuity signature.",
      "rotated_at": "2026-12-28T19:01:47.425Z",
      "public_key_spki_base64": "MCowBQYDK2VwAyEAFYU1lGkafN7JVn7aYq07yyOF/csLLDiLVjJbalAGix8="
    },
    {
      "key_id": "mn-revoc-003",
      "status": "candidate",
      "active_since": "2026-12-28T19:01:47.425Z",
      "note": "Owner-approved preview candidate only. Not cross-signed by mn-revoc-002."
    }
  ],
  "verify_steps": [
    "1. Take crl.json and remove the \"signature\" object → payload.",
    "2. canonical = \"MNR-CRL-1.0:\" + JCS(payload).",
    "3. sha256(utf8(canonical)) must equal signature.signed_payload_hash.",
    "4. Ed25519-verify canonical bytes against this public key with signature.value (64-byte hex)."
  ],
  "authoritative_crl": "/uta/revocations/crl.json",
  "endpoints": {
    "ocsp": "/api/ocsp?card_id=… (or ?kid=…)",
    "crl": "/api/crl"
  },
  "rotation_status": "preview-only",
  "previous_key_id": "mn-revoc-002",
  "rotation_authorization": "Owner approved test-branch preparation; production activation not authorized.",
  "historical_crl": "/uta/revocations/history/mn-revoc-002/crl.json",
  "historical_anchor": "/uta/revocations/history/mn-revoc-002/registry-key.json"
};
