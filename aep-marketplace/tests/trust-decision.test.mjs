import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import {enforceTrustDecision,registryFresh} from '../lib/trust-decision.mjs';
import {CRL,REGISTRY_KEY} from '../lib/revocations-data.mjs';
import {handleTrust} from '../api/trust.js';

const now=Date.parse('2026-12-28T18:00:00Z');
function jcs(v){if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(jcs).join(',')+']';return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+jcs(v[k])).join(',')+'}'}
const key=generateKeyPairSync('ed25519');
const registryKey={key_id:'test-registry',public_key_spki_base64:key.publicKey.export({type:'spki',format:'der'}).toString('base64')};
function crl(overrides={}) {
 const data={format:'MNR-CRL-1.0',registry_key:registryKey,this_update:new Date(now-1000).toISOString(),next_update:new Date(now+60000).toISOString(),entries:[],ca_key_status:[{key_id:'test-ca',status:'active'}],...overrides};
 const bytes=Buffer.from('MNR-CRL-1.0:'+jcs(data));
 return {...data,signature:{domain:'MNR-CRL-1.0',value:sign(null,bytes,key.privateKey).toString('hex'),signed_payload_hash:createHash('sha256').update(bytes).digest('hex')}};
}
const payload={credential_id:'test-card',issuer:{ca_key_id:'test-ca'},signatures:[{key_id:'test-ca'}],lifecycle:{expires_at:new Date(now+60000).toISOString()}};
const result={valid:true,format:'atc-v3',verified_by:{trust_anchor:'test-ca'},issues:[],warnings:[]};
const lookup=async q=>({protocol:'MNR-OCSP-1.0',subject:q.card_id?{type:'atc',id:q.card_id}:{type:'ca_key',id:q.kid},nonce:q.nonce,produced_at:new Date(now).toISOString(),status:'VALID',recommendation:'PERMIT',fail_closed:true});
const options={crl:crl(),registryKey,now,lookup};

test('only fresh signed registry and matching live evidence permit',async()=>{
 assert.equal((await enforceTrustDecision(result,payload,options)).valid,true);
 const cases=[
  [result,payload,{...options,crl:crl({next_update:new Date(now-1).toISOString()})}],
  [result,payload,{...options,crl:{...crl(),entries:[{entry_type:'atc',subject:'test-card'}]}}],
  [result,payload,{...options,crl:crl({entries:[{entry_type:'atc',subject:'test-card'}]})}],
  [result,payload,{...options,crl:crl({ca_key_status:[{key_id:'test-ca',status:'retired'}]})}],
  [result,payload,{...options,lookup:async()=>{throw Error('offline')}}],
  [result,payload,{...options,lookup:async q=>({...await lookup(q),nonce:'wrong'})}],
  [result,payload,{...options,lookup:async q=>({...await lookup(q),status:'UNKNOWN'})}],
  [result,payload,{...options,lookup:async q=>({...await lookup(q),subject:{type:'atc',id:'wrong'}})}],
  [result,payload,{...options,lookup:async q=>({...await lookup(q),produced_at:new Date(now-70000).toISOString()})}],
  [result,payload,{...options,lookup:async q=>({...await lookup(q),recommendation:'DENY'})}],
  [{...result,verified_by:{trust_anchor:'caller-supplied'}},payload,options],
  [result,{...payload,lifecycle:{expires_at:'invalid'}},options],
  [result,{...payload,signatures:[{key_id:'wrong'}]},options],
  [{...result,valid:false},payload,options],
 ];
 for(const args of cases)assert.equal((await enforceTrustDecision(...args)).valid,false);
 assert.equal(registryFresh(CRL,REGISTRY_KEY,Date.parse(CRL.next_update)+1000),false);
});

const request = async (action, body) => {
 let returned,code;
 const res={status(n){code=n;return this},json(v){returned=v;return this},setHeader(){},end(){}};
 await handleTrust({method:'POST',query:{action},body},res);
 return {returned,code};
};

test('structural-only JWT and MCP card cannot permit or bridge', async()=>{
 const jwt=Buffer.from(JSON.stringify({alg:'EdDSA'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({iss:'test',sub:'test-agent',exp:4102444800})).toString('base64url')+'.fake';
 for(const input of [jwt,{protocolVersion:'2025-03-26',serverInfo:{name:'test'},tools:[]}]){
  const v=await request('verify',{payload:input});
  assert.equal(v.returned.valid,false); assert.equal(v.returned.decision,'DENY');
 }
 const bridge=await request('bridge',{verifyIn:'jwt',issueAs:'atc-v3',payload:jwt});
 assert.equal(bridge.returned.verified,false);assert.equal(bridge.returned.issued,null);
});

test('public issuance creates unsigned preview only',async()=>{
 const x=await request('issue',{subject:{id:'sample',name:'Sample'},identity:{},trust:{score:10,expires_at:'2030-01-01T00:00:00Z'},formats:['atc-v3']});
 assert.equal(x.returned.issuance_mode,'UNSIGNED_PREVIEW');
 assert.deepEqual(x.returned.credentials['atc-v3'].signatures,[]);
});

test('real candidate has valid signature but cannot authorize a production trust decision',async()=>{
 const {readFileSync}=await import('node:fs');
 const root=new URL('../public/uta/revocations/',import.meta.url);
 const read=(file)=>JSON.parse(readFileSync(new URL(file,root),'utf8'));
 const a=read('crl.json'), k=read('registry-key.json');
 const old=read('history/mn-revoc-002/crl.json'), oldKey=read('history/mn-revoc-002/registry-key.json');
 const t=Date.parse(a.this_update)+1000, hist=Date.parse(old.this_update)+1000;
 assert.deepEqual(CRL,a);assert.deepEqual(REGISTRY_KEY,k);
 assert.equal(registryFresh(old,oldKey,hist),true);
 assert.equal(registryFresh(old,oldKey,t),false);
 assert.deepEqual(a.entries,old.entries);
 assert.deepEqual(a.ca_key_status,old.ca_key_status);
 assert.equal(registryFresh(a,k,t,{allowPreview:true}),true);
 assert.equal(registryFresh(a,k,t),false);
 assert.equal(registryFresh(a,oldKey,t,{allowPreview:true}),false);
 assert.equal(registryFresh(a,{...k,rotation_status:undefined},t,{allowPreview:true}),false);
 assert.equal(registryFresh({...a,registry_key:{...a.registry_key,rotation_status:undefined}},k,t,{allowPreview:true}),false);
 assert.equal(registryFresh({...a,entries:a.entries.slice(1)},k,t,{allowPreview:true}),false);
 assert.equal(registryFresh(a,k,Date.parse(a.next_update)+1,{allowPreview:true}),false);
 assert.equal((await enforceTrustDecision(result,payload,{crl:a,registryKey:k,now:t,lookup})).valid,false);
});

test('independent release key verifies only the immutable preview transition',async()=>{
 const {readFileSync}=await import('node:fs');
 const {verifyPreviewTransition}=await import('../lib/anchor-transition.mjs');
 const root=new URL('../public/uta/revocations/',import.meta.url);
 const b=file=>readFileSync(new URL(file,root));
 const parse=file=>JSON.parse(b(file));
 const doc=parse('transition-preview.json');
 const opts={releaseKey:JSON.parse(readFileSync(new URL('../../_data/releases/release-public-key.json',import.meta.url))),previousKey:parse('history/mn-revoc-002/registry-key.json'),nextKey:REGISTRY_KEY,previousCRLBytes:b('history/mn-revoc-002/crl.json'),previousKeyBytes:b('history/mn-revoc-002/registry-key.json'),currentCRL:CRL,now:Date.parse(doc.statement.issued_at)+1000};
 assert.equal(verifyPreviewTransition(doc,opts),true);
 for(const changes of [{production_authorized:true},{scope:'production'},{old_key_continuity_signature:true},{old_anchor:{key_id:'wrong'}},{new_anchor:{key_id:'wrong'}},{new_crl_signed_payload_sha256:'0'.repeat(64)},{expires_at:'2030-01-01T00:00:00Z'}]){
  assert.equal(verifyPreviewTransition({...doc,statement:{...doc.statement,...changes}},opts),false);
 }
 assert.equal(verifyPreviewTransition({...doc,signature:{...doc.signature,value:'00'.repeat(64)}},opts),false);
 assert.equal(verifyPreviewTransition(doc,{...opts,now:Date.parse(doc.statement.expires_at)+1}),false);
 assert.equal(verifyPreviewTransition(doc,{...opts,previousCRLBytes:Buffer.from('altered')}),false);
 assert.equal(verifyPreviewTransition(doc,{...opts,previousKeyBytes:Buffer.from('altered')}),false);
 assert.equal(verifyPreviewTransition(doc,{...opts,nextKey:{...opts.nextKey,rotation_status:undefined}}),false);
 assert.equal(verifyPreviewTransition(doc,{...opts,releaseKey:{...opts.releaseKey,public_key_pem:'invalid'}}),false);
 assert.equal(registryFresh(CRL,REGISTRY_KEY,opts.now),false);
});
