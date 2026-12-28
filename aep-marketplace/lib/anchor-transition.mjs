/** Offline verification of a preview-only transition statement. Never grants trust. */
import {createHash, createPublicKey, verify} from 'node:crypto';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const jcs = v => v === null || typeof v !== 'object' ? JSON.stringify(v)
  : Array.isArray(v) ? '['+v.map(jcs).join(',')+']'
  : '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+jcs(v[k])).join(',')+'}';
const domain='MNR-ANCHOR-TRANSITION-PREVIEW-1.0';

export function verifyPreviewTransition(document, {releaseKey, previousKey, nextKey, previousCRLBytes, previousKeyBytes, currentCRL, now=Date.now()}={}) {
  try {
    const {statement:s,signature:sig}=document;
    const p=createPublicKey(releaseKey.public_key_pem);
    const issue=Date.parse(s.issued_at),expire=Date.parse(s.expires_at);
    const bytes=Buffer.from(domain+':'+jcs(s));
    if (s.format!==domain || s.scope!=='preview-only' || s.production_authorized!==false
        || s.old_key_continuity_signature!==false || !Number.isFinite(issue)||!Number.isFinite(expire)
        || issue>now || expire<=now || issue>=expire || s.expires_at!==currentCRL.next_update
        || sig.domain!==domain || sig.algorithm!=='Ed25519' || sig.key_id!==releaseKey.key_id
        || !/^[a-f0-9]{128}$/i.test(sig.value) || hash(bytes)!==sig.canonical_sha256
        || s.release_authority?.key_id!==releaseKey.key_id || s.release_authority?.spki_sha256!==hash(p.export({type:'spki',format:'der'}))
        || s.old_anchor?.key_id!==previousKey.key_id || s.old_anchor?.spki_sha256!==hash(Buffer.from(previousKey.public_key_spki_base64,'base64'))
        || s.new_anchor?.key_id!==nextKey.key_id || s.new_anchor?.spki_sha256!==hash(Buffer.from(nextKey.public_key_spki_base64,'base64'))
        || nextKey.rotation_status!=='preview-only'||currentCRL.registry_key?.rotation_status!=='preview-only'
        || s.old_crl_sha256!==hash(previousCRLBytes)||s.historical_anchor_sha256!==hash(previousKeyBytes)
        || s.new_crl_signed_payload_sha256!==currentCRL.signature?.signed_payload_hash) return false;
    return verify(null,bytes,p,Buffer.from(sig.value,'hex'));
  } catch {return false;}
}
