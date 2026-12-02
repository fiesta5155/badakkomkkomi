// Real Chrome IndexedDB, private QA database, no Firebase or production data.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE,headless:true});
try{
 const context=await browser.newContext(),page=await context.newPage(),origin=process.env.QA_ORIGIN??'http://127.0.0.1:5186';
 await page.route('**/src/main.tsx*',r=>r.fulfill({contentType:'application/javascript',body:''}));await page.goto(origin);
 const result=await page.evaluate(async()=>{
  const {createSearchPlanRepository}=await import('/src/services/searchPlanRepository.ts'),{makeSearchRecord}=await import('/src/services/searchPlanRecord.ts'),{createSearchPlan}=await import('/src/services/searchAreaGeometry.ts'),{generateSearchTrack}=await import('/src/services/searchTracks.ts');
  const check=(yes,message)=>{if(!yes)throw Error(message);},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),checks=[];
  const at='2026-12-01T01:00:00.000Z',id=crypto.randomUUID(),id2=crypto.randomUUID(),name='qa-search-'+crypto.randomUUID(),repo=createSearchPlanRepository({dbName:name,now:()=>at});
  const area={...createSearchPlan('expanding-square',{lat:34.82,lng:128.55},null,id,at),confirmed:true},track=generateSearchTrack(area,{spacingNm:'.1',directionDeg:'20',speedKn:'6'}).plan;
  const record=makeSearchRecord(track,'테스트 계획',id,at),copy=makeSearchRecord(track,'복제 계획',id2,at);
  const failure=async(fn,code)=>{try{await fn();throw Error('Unexpected success');}catch(e){check(e.code===code,'Wrong error '+e.code+' expected '+code);}};
  const raw=async(action)=>{const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(name);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});try{return await new Promise((resolve,reject)=>{const tx=db.transaction(['plans','summaries','meta'],'readwrite');action(tx);tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});}finally{db.close();}};
  await repo.create(record);await repo.create(copy,false);check((await repo.list()).activeId===id,'duplicate must not change active');check(eq((await repo.get(id)).plan.waypoints,record.plan.waypoints),'round trip');checks.push('save, list, exact geography, active pointer');
  await failure(()=>repo.create(record),'duplicate');check((await repo.list()).entries.length===2,'duplicate preserves rows');
  const renamed=await repo.rename(id,'바뀐 이름',1);check(renamed.revision===2,'revision');await failure(()=>repo.rename(id,'stale',1),'conflict');await failure(()=>repo.remove(id,1),'conflict');
  const updated=await repo.update(renamed.plan,'갱신 계획',2);check(updated.revision===3,'update');check(updated.createdAt===record.createdAt,'created time preserved');checks.push('rename, update, revision conflicts');
  const original=IDBObjectStore.prototype.add;IDBObjectStore.prototype.add=function(...args){if(this.name==='summaries')throw new DOMException('QA quota','QuotaExceededError');return original.apply(this,args);};
  const third=makeSearchRecord(track,'실패 계획',crypto.randomUUID(),at);try{await failure(()=>repo.create(third),'quota');}finally{IDBObjectStore.prototype.add=original;}
  await failure(()=>repo.get(third.id),'not-found');check((await repo.list()).activeId===id,'atomic rollback active');checks.push('quota after first write aborts all stores');
  await raw(tx=>{const bad=structuredClone(record);bad.plan.waypoints=[];tx.objectStore('plans').put(bad);});await failure(()=>repo.get(id),'corrupt');await failure(()=>repo.activate(id),'corrupt');
  check((await repo.list()).activeId===id,'invalid load never overwrites active');await repo.remove(id,3);check((await repo.list()).activeId===null,'delete clears active');checks.push('damaged body rejected, explicit revision-checked deletion');
  await raw(tx=>tx.objectStore('plans').put({...copy,id:crypto.randomUUID()}));check((await repo.list()).unreadable===1,'orphan reported');checks.push('orphan preserved and reported');
  await repo.activate(id2);await repo.close();const reopened=createSearchPlanRepository({dbName:name});check((await reopened.list()).activeId===id2,'reopen active');check((await reopened.get(id2)).name==='복제 계획','reopen record');await reopened.remove(id2,1);check((await reopened.list()).entries.length===0,'delete');await reopened.close();checks.push('connection close/reopen, delete');
  const denied=createSearchPlanRepository({factory:{open(){throw new DOMException('QA denied','SecurityError');}}});await failure(()=>denied.list(),'unavailable');checks.push('storage unavailable is not an empty list');
  await new Promise((resolve,reject)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=resolve;r.onerror=()=>reject(r.error);});return checks;
 });
 assert.equal(result.length,7);console.log(JSON.stringify({status:'passed',engine:'real Chrome IndexedDB',checks:result},null,2));await context.close();
}finally{await browser.close();}
