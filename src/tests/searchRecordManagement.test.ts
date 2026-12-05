import test from 'node:test';import assert from 'node:assert/strict';
import {searchRecordManagementTarget as target} from '../services/searchRecordManagement.ts';
const planId='00000000-0000-4000-8000-000000000001',sessionId='00000000-0000-4000-8000-000000000002';
test('shared source IDs never authorize local selection, including colliding IDs',()=>{assert.equal(target({source:'shared',planId,sessionId}),null);});
test('local plan and merged local/shared round retain exact source IDs',()=>{assert.deepEqual(target({source:'local',planId,sessionId:null}),{planId,sessionId:null});assert.deepEqual(target({source:'local-shared',planId,sessionId}),{planId,sessionId});});
test('missing or malformed source links fall back instead of guessing records',()=>{assert.equal(target(),null);assert.equal(target({source:'local',planId:'missing',sessionId}),null);assert.equal(target({source:'local',planId,sessionId:'wrong'}),null);});
test('unrecognized provenance never becomes a local link',()=>{assert.equal(target({source:'legacy' as 'local',planId,sessionId}),null);});
