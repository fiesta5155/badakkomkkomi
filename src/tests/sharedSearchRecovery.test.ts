import test from 'node:test';import assert from 'node:assert/strict';
import {Bytes,GeoPoint,Timestamp,VectorValue} from 'firebase/firestore';
import {canonicalSharedDocument,isolateSharedSearchDocuments,sharedDocumentFingerprint} from '../services/sharedSearchHistoryService.ts';
import {prepareSharedSearch,sharedSearchId} from '../services/sharedSearchHistoryModel.ts';import {plan} from './sharedSearchFixtures.mjs';
function valid(){const p=prepareSharedSearch(plan(),[],null,'101');return{id:sharedSearchId('owner',p),value:{...p,authorUid:'owner',updatedByUid:'owner',revision:1,recordStatus:'published',lastOperationId:crypto.randomUUID(),createdAt:Timestamp.now(),updatedAt:Timestamp.now()}};}
test('isolates only individual invalid records and never mutates any raw document',()=>{
 const good=Array.from({length:10},valid),bad={id:'broken',value:{vertices:[]}},input=[...good,bad],before=structuredClone(bad);
 const result=isolateSharedSearchDocuments(input);assert.equal(result.records.length,10);assert.equal(result.invalid.length,1);assert.equal(result.invalid[0].id,'broken');assert.deepEqual(bad,before);
 const shifted=valid();shifted.value.vertices=shifted.value.vertices.map(p=>({...p,lat:p.lat+.001}));assert.match(isolateSharedSearchDocuments([shifted]).invalid[0].reason,/중심/);
 const extra=valid();Object.assign(extra.value,{samples:[{lat:34,lng:128}]});assert.equal(isolateSharedSearchDocuments([extra]).invalid.length,1);
});
test('fingerprints are canonical, typed and sensitive to changes in all raw fields',async()=>{
 assert.equal(await sharedDocumentFingerprint({b:2,a:1}),await sharedDocumentFingerprint({a:1,b:2}));
 assert.notEqual(await sharedDocumentFingerprint({a:1}),await sharedDocumentFingerprint({a:'1'}));assert.notEqual(await sharedDocumentFingerprint([1,2]),await sharedDocumentFingerprint({0:1,1:2}));
 assert.notEqual(await sharedDocumentFingerprint({a:1}),await sharedDocumentFingerprint({a:1,hidden:'changed'}));
 assert.notEqual(canonicalSharedDocument(-0),canonicalSharedDocument(0));assert.notEqual(canonicalSharedDocument(NaN),canonicalSharedDocument('NaN'));
 const sdk={stamp:new Timestamp(100,2),point:new GeoPoint(34,128),bytes:Bytes.fromUint8Array(new Uint8Array([0,1,255])),vector:new VectorValue([1,2,3])};assert.match(await sharedDocumentFingerprint(sdk),/^[a-f0-9]{64}$/);
 assert.notEqual(await sharedDocumentFingerprint(sdk),await sharedDocumentFingerprint({...sdk,stamp:new Timestamp(100,3)}));
});
test('unsafe integer precision and unsupported values fail closed instead of allowing unsafe deletion',()=>{
 assert.throws(()=>canonicalSharedDocument({revision:Number.MAX_SAFE_INTEGER+1}),/정밀도/);assert.throws(()=>canonicalSharedDocument({fn:()=>{}}),/안전/);
});
