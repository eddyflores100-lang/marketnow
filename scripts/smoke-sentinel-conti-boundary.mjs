import { MALWARE_FAMILIES } from '../aep-marketplace/lib/sentinel-l18.mjs';
import assert from 'node:assert/strict';
const rule=MALWARE_FAMILIES.find(rule=>rule.id==='MLF-CONTI-001');
assert.ok(rule);
for (let round=0;round<3;round++) {
  for (const word of ['continue','Continue','continuation','continuous','continuously','discontinued','CONTINUE']) assert.equal(rule.pattern.test(word),false,word);
  for (const word of ['Conti','conti_ransom','ContiLocker','Conti ransomware','detected ContiLocker.']) assert.equal(rule.pattern.test(word),true,word);
}
console.log('36 Conti boundary regression checks passed');
