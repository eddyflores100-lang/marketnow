import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/mcp.js';
import ocsp from '../api/ocsp.js';
import {CRL} from '../lib/revocations-data.mjs';

async function call(method,params) {
 let output;const res={status(){return this},json(v){output=v;return this},setHeader(){},end(){}};
 await handler({method:'POST',body:{jsonrpc:'2.0',id:1,method,params}},res);
 return output;
}
test('all invalid tool arguments are rejected before network or writes',async()=>{
 const oldFetch=globalThis.fetch; let requests=0;
 globalThis.fetch=async()=>{requests++;throw Error('test forbids network')};
 try{
  const cases=[
   ['marketnow_verify_trust',{}],['marketnow_verify_trust',{credential:{}}],
   ['marketnow_translate_credential',{from:'jwt'}],['marketnow_list_formats',{fake:true}],
   ['marketnow_get_pipeline',null],['marketnow_check_domain',{domain:8}],
   ['marketnow_search_skills',{limit:51}],['marketnow_search_skills',{auth:'unrecognized'}],
   ['marketnow_search_skills',{query:[]}],['marketnow_check_revocation',{}],
   ['marketnow_check_revocation',{card_id:'x',kid:'y'}],
   ['marketnow_fingerprint_tool',{tools:[1]}],['marketnow_submit_skill',{skill:{},dry_run:'false'}],
   ['marketnow_submit_skill',{skill:[]}],
  ];
  for(const [name,args] of cases){
   const r=await call('tools/call',{name,arguments:args});
   assert.equal(r.result.isError,true,name);
   assert.equal(JSON.parse(r.result.content[0].text).error,'INVALID_ARGUMENT',name);
  }
  assert.equal(requests,0);
 }finally{globalThis.fetch=oldFetch}
});
test('published schema declares existing optional inputs and nine tools',async()=>{
 const r=await call('tools/list',{});const tools=r.result.tools;
 assert.equal(tools.length,9);
 const search=tools.find(t=>t.name==='marketnow_search_skills');
 assert.equal(search.inputSchema.properties.limit.maximum,50);
 assert.ok(search.inputSchema.properties.auth.enum.includes('open'));
 assert.equal(tools.find(t=>t.name==='marketnow_verify_trust').inputSchema.properties.ca_public_key.type,'string');
});
test('expired registry cannot give a positive OCSP verdict',async(t)=>{
 t.mock.method(Date,'now',()=>Date.parse(CRL.next_update)+1000);
 let output;const res={status(){return this},json(v){output=v;return this},setHeader(){},end(){}};
 await ocsp({method:'GET',query:{kid:'mn-ca-003',nonce:'test'}},res);
 assert.equal(output.status,'UNKNOWN');assert.equal(output.recommendation,'DENY');
});
