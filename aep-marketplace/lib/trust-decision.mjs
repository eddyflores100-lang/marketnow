/** Trust policy: structural parsing and signature math are not authorization. */
import { createHash, createPublicKey, randomUUID, verify } from 'node:crypto';

function jcs(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(jcs).join(',') + ']';
  return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + jcs(value[k])).join(',') + '}';
}

export function registryFresh(crl, registryKey, now = Date.now(), { allowPreview = false } = {}) {
  try {
    const { signature, ...payload } = crl;
    const start = Date.parse(payload.this_update), end = Date.parse(payload.next_update);
    const keyStage = registryKey.rotation_status, signedStage = payload.registry_key?.rotation_status;
    // A new self-signed anchor is not a trusted transition. Even if a caller
    // strips the external preview marker, the signed payload retains it.
    if (keyStage !== signedStage || (keyStage && keyStage !== 'preview-only')) return false;
    if (keyStage === 'preview-only' && !allowPreview) return false;
    if (payload.format !== 'MNR-CRL-1.0' || !Number.isFinite(start) || !Number.isFinite(end)
        || start > now || end <= now || start >= end
        || payload.registry_key?.key_id !== registryKey.key_id
        || payload.registry_key?.public_key_spki_base64 !== registryKey.public_key_spki_base64
        || signature?.domain !== 'MNR-CRL-1.0' || !/^[a-f0-9]{128}$/i.test(signature.value)) return false;
    const bytes = Buffer.from('MNR-CRL-1.0:' + jcs(payload));
    if (createHash('sha256').update(bytes).digest('hex') !== signature.signed_payload_hash) return false;
    return verify(null, bytes, createPublicKey({ key: Buffer.from(registryKey.public_key_spki_base64, 'base64'), format: 'der', type: 'spki' }), Buffer.from(signature.value, 'hex'));
  } catch { return false; }
}

export async function enforceTrustDecision(result, payload, {crl, registryKey, lookup, now = Date.now()} = {}) {
  const candidate = { ...result, issues: [...(result.issues || [])], warnings: [...(result.warnings || [])],
    structural_valid: result.valid === true, valid: false, trust_decision: 'DENY' };
  const deny = message => ({ ...candidate, issues: [...candidate.issues, message] });
  if (!candidate.structural_valid) return candidate;
  if (!['atc-v2', 'atc-v3'].includes(candidate.format) || !candidate.verified_by?.trust_anchor)
    return deny('No cryptographic trust verification is implemented for this format; structural assessment only.');
  const v3 = candidate.format === 'atc-v3';
  const cardId = v3 ? payload?.credential_id : payload?.card_id;
  const signedCardId = v3 ? payload?.credential_id : payload?.payload?.card_id;
  const keyId = v3 ? payload?.issuer?.ca_key_id : payload?.signature?.ca_key_id;
  const sigKey = v3 ? payload?.signatures?.[0]?.key_id : keyId;
  const expires = Date.parse(v3 ? payload?.lifecycle?.expires_at : payload?.payload?.metadata?.expires_at);
  if (typeof cardId !== 'string' || !cardId || cardId !== signedCardId || !keyId || keyId !== sigKey
      || candidate.verified_by.trust_anchor !== keyId)
    return deny('Trust anchor or signed credential identity is not bound to the MarketNow registry; external authority evidence not available.');
  if (!Number.isFinite(expires) || expires <= now) return deny('Missing, invalid, or expired lifecycle evidence.');
  if (!registryFresh(crl, registryKey, now)) return deny('Signed revocation registry is invalid or stale; cannot establish current trust.');
  try {
    if (crl.entries.some(x => (x.entry_type === 'atc' && x.subject === cardId) || (x.entry_type === 'ca_key' && x.subject === keyId))
        || !crl.ca_key_status.some(x => x.key_id === keyId && x.status === 'active'))
      return deny('Credential or CA is revoked, superseded, or not active.');
    for (const [type, id, query] of [['atc', cardId, {card_id: cardId}], ['ca_key', keyId, {kid: keyId}]]) {
      const nonce = randomUUID();
      const response = await lookup({...query, nonce});
      const produced = Date.parse(response?.produced_at);
      if (response?.protocol !== 'MNR-OCSP-1.0' || response?.subject?.type !== type || response?.subject?.id !== id
          || response?.nonce !== nonce || !Number.isFinite(produced) || Math.abs(produced - now) > 60000
          || response?.status !== 'VALID' || response?.recommendation !== 'PERMIT' || response?.fail_closed !== true)
        return deny('Revocation response missing, stale, mismatched, or not permitting this credential.');
    }
  } catch { return deny('Revocation verification unavailable; fail closed.'); }
  return {...candidate, valid: true, trust_decision:'PERMIT'};
}
