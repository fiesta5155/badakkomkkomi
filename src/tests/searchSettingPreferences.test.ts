import test from 'node:test';
import assert from 'node:assert/strict';
import {createSearchAreaController} from '../services/searchAreaState.ts';
import {DEFAULT_SEARCH_SETTINGS,loadSearchSettings,saveSearchSettings,stepSearchSetting,loadSearchVessel,saveSearchVessel} from '../services/searchSettingPreferences.ts';
test('steps are decimal-safe, permit spacing above 1 NM and wrap to the next regular bearing',()=>{
 let spacing='0.1';for(const expected of ['0.2','0.3','0.4']){spacing=stepSearchSetting('spacingNm',spacing,1);assert.equal(spacing,expected);}
 assert.equal(stepSearchSetting('spacingNm','1',1),'1.1');assert.equal(stepSearchSetting('speedKn','5',1),'6');
 for(const [raw,up,down] of [['0','45','315'],['30','45','0'],['350','0','315'],['315','0','270'],['90.123','135','90']]){assert.equal(stepSearchSetting('directionDeg',raw,1),up);assert.equal(stepSearchSetting('directionDeg',raw,-1),down);}
});
test('vessel choices survive reload, remain account-specific and defer to linked GPS records',()=>{
 const rows=new Map<string,string>(),storage={getItem:(key:string)=>rows.get(key)??null,setItem:(key:string,value:string)=>{rows.set(key,value);}};
 assert.equal(loadSearchVessel('A',undefined,storage),'');saveSearchVessel('A','101',storage);saveSearchVessel('B','103',storage);
 assert.equal(loadSearchVessel('A',undefined,storage),'101');assert.equal(loadSearchVessel('B',undefined,storage),'103');assert.equal(loadSearchVessel(null,undefined,storage),'');
 assert.equal(loadSearchVessel('A','103',storage),'103');assert.equal(loadSearchVessel('B','invalid',storage),'103');saveSearchVessel('A','',storage);assert.equal(loadSearchVessel('A',undefined,storage),'');
 assert.equal(loadSearchVessel('C',undefined,{getItem:()=>'{invalid}'}),'');assert.equal(loadSearchVessel('A',undefined,{getItem:()=>{throw Error('denied');}}),'');
});
test('only valid confirmed settings persist per UID; cancel, restore, and account changes cannot overwrite them',()=>{
 const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};let uid='A';
 const create=()=>createSearchAreaController({getIdentity:()=>uid,getDefaults:()=>loadSearchSettings(uid,storage),onConfirmSettings:value=>saveSearchSettings(uid,value,storage)});
 const c=create();assert.deepEqual(c.getInputs(),DEFAULT_SEARCH_SETTINGS);
 c.start('parallel');c.select(34.82,128.55);c.updateInputs({spacingNm:'0.2',directionDeg:'90',speedKn:'6'});c.confirm();const track=c.getTrack();assert.equal(track.status,'ready');
 assert.deepEqual(create().getInputs(),{spacingNm:'0.2',directionDeg:'90',speedKn:'6'});
 c.start('parallel');c.select(34.82,128.55);c.updateInputs({speedKn:'9'});c.cancel();assert.equal(loadSearchSettings(uid,storage).speedKn,'6');
 c.start('parallel');c.select(34.82,128.55);c.updateInputs({spacingNm:'0'});c.confirm();assert.equal(loadSearchSettings(uid,storage).spacingNm,'0.2');
 uid='B';c.start('parallel');assert.deepEqual(c.getInputs(),DEFAULT_SEARCH_SETTINGS);c.select(34.82,128.55);c.updateInputs({speedKn:'8'});uid='A';c.confirm();assert.equal(loadSearchSettings('A',storage).speedKn,'6');assert.deepEqual(loadSearchSettings('B',storage),DEFAULT_SEARCH_SETTINGS);
 uid='B';if(track.status==='ready'){assert.ok(c.restore(track.plan));assert.equal(c.getInputs().speedKn,'6');assert.deepEqual(loadSearchSettings('B',storage),DEFAULT_SEARCH_SETTINGS);}
 c.start('parallel');assert.deepEqual(c.getInputs(),DEFAULT_SEARCH_SETTINGS);
 assert.deepEqual(loadSearchSettings('bad',{getItem:()=>'{broken'}),DEFAULT_SEARCH_SETTINGS);assert.deepEqual(loadSearchSettings('bad',{getItem:()=>'{"spacingNm":"0"}'}),DEFAULT_SEARCH_SETTINGS);
 saveSearchSettings('B',{...DEFAULT_SEARCH_SETTINGS,directionDeg:'360'},storage);assert.deepEqual(loadSearchSettings('B',storage),DEFAULT_SEARCH_SETTINGS);
});
