import test from 'node:test';import assert from 'node:assert/strict';
import {createSearchAreaController} from '../services/searchAreaState.ts';
import {plan} from './sharedSearchFixtures.mjs';
import {rebuildSearchPlan} from '../services/searchAreaGeometry.ts';
test('ordinary modal preserves raw draft inputs and coordinates without committing or fitting',()=>{
 const c=createSearchAreaController();c.restore(plan().plan);const confirmed=c.getSnapshot().confirmed;c.edit();c.updateInputs({spacingNm:'',speedKn:'7.'});c.setCoordinateInputOpen(true);const before=c.getSnapshot(),draft=before.draft;
 c.suspendForModal();assert.notEqual(c.getSnapshot(),before);assert.equal(c.getSnapshot().confirmed,confirmed);assert.equal(c.getSnapshot().draft,draft);assert.equal(c.getSnapshot().editing,true);assert.equal(c.getSnapshot().coordinateInputOpen,true);assert.equal(c.getSnapshot().focusRevision,before.focusRevision);assert.equal(c.getInputs().spacingNm,'');assert.equal(c.getInputs().speedKn,'7.');
 c.suspendForMob();c.resolveMobDraft(true);assert.equal(c.getSnapshot().draft,draft);assert.equal(c.getSnapshot().coordinateInputOpen,true);assert.equal(c.getInputs().speedKn,'7.');
});
test('ordinary modal invalidates delayed start intent but preserves the calculated track',()=>{
 const c=createSearchAreaController();c.restore(plan().plan);const before=c.getSnapshot(),track=c.getTrack();c.suspendForModal();assert.notEqual(c.getSnapshot(),before);assert.equal(c.getTrack(),track);assert.equal(c.getSnapshot().focusRevision,before.focusRevision);
});
test('explicit leave still cancels a draft after an ordinary modal',()=>{
 const c=createSearchAreaController();c.restore(plan().plan);c.edit();c.updateInputs({speedKn:''});c.setCoordinateInputOpen(true);c.suspendForModal();c.leave();assert.equal(c.getSnapshot().editing,false);assert.equal(c.getSnapshot().coordinateInputOpen,false);assert.equal(c.getInputs().speedKn,'6');
});
test('MOB holds draft geometry, raw track inputs and coordinate intent until explicit restoration',()=>{
 const c=createSearchAreaController();c.restore(plan().plan);const original=c.getSnapshot().confirmed;c.edit();c.updateInputs({spacingNm:'',directionDeg:'72.345',speedKn:'7'});c.setCoordinateInputOpen(true);
 const draft=c.getSnapshot().draft;c.suspendForMob();assert.equal(c.getSnapshot().editing,false);assert.equal(c.getSnapshot().mobDraftPending,true);assert.equal(c.getSnapshot().confirmed,original);assert.equal(c.getSnapshot().coordinateInputOpen,false);
 c.leave();c.start('parallel');assert.equal(c.getSnapshot().mobDraftPending,true);c.resolveMobDraft(true);assert.equal(c.getSnapshot().draft,draft);assert.equal(c.getSnapshot().confirmed,original);assert.equal(c.getSnapshot().editing,true);assert.equal(c.getSnapshot().coordinateInputOpen,true);assert.deepEqual(c.getInputs(),{spacingNm:'',directionDeg:'72.345',speedKn:'7'});
});
test('MOB discard never confirms a preview or overwrites the saved plan',()=>{
 const c=createSearchAreaController();c.restore(plan().plan);const original=c.getSnapshot().confirmed;c.edit();c.updateInputs({speedKn:'9'});const draft=c.getSnapshot().draft!,preview=rebuildSearchPlan(draft,{lat:34.821,lng:128.551},draft.widthM,draft.heightM,20);c.preview(preview);assert.equal(c.isPreviewing(),true);c.suspendForMob();c.suspendForMob();c.resolveMobDraft(false);assert.equal(c.getSnapshot().mobDraftPending,false);assert.equal(c.getSnapshot().editing,false);assert.equal(c.getSnapshot().confirmed,original);assert.equal(c.getInputs().speedKn,'6');
});
test('MOB invalidates delayed GPS start snapshots even when no area edit needs restoration',()=>{
 const c=createSearchAreaController();c.restore(plan().plan);const before=c.getSnapshot();c.suspendForMob();assert.notEqual(c.getSnapshot(),before);assert.equal(c.getSnapshot().confirmed,before.confirmed);assert.equal(c.getSnapshot().mobDraftPending,false);
});
test('raw coordinate entry on a confirmed area also waits for an explicit choice',()=>{
 const c=createSearchAreaController();c.restore(plan().plan);const original=c.getSnapshot().confirmed;c.setCoordinateInputOpen(true);c.suspendForMob();assert.equal(c.getSnapshot().mobDraftPending,true);c.resolveMobDraft(true);assert.equal(c.getSnapshot().editing,false);assert.equal(c.getSnapshot().coordinateInputOpen,true);assert.equal(c.getSnapshot().confirmed,original);
});
test('an in-progress drag preview is restored only as a draft with its original committed area unchanged',()=>{
 const c=createSearchAreaController();c.restore(plan().plan);const confirmed=c.getSnapshot().confirmed!;c.edit();const preview=rebuildSearchPlan(c.getSnapshot().draft!,{lat:34.821,lng:128.551},confirmed.widthM,confirmed.heightM,35);c.preview(preview,'rotate');c.suspendForMob();assert.equal(c.isPreviewing(),false);assert.equal(c.getSnapshot().confirmed,confirmed);c.resolveMobDraft(true);assert.deepEqual(c.getSnapshot().draft,preview);assert.equal(c.getSnapshot().draft!.confirmed,false);assert.equal(c.getSnapshot().confirmed,confirmed);
});
