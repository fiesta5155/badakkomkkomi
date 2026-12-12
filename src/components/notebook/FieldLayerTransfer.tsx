import {useEffect,useRef,useState} from 'react';
import {exportFieldPart,planFieldExport,type FieldExportPlan,type FieldImportGroup} from '../../services/fieldLayerArchive';
import {fieldMergeTargets,planFieldMerge,resolveFieldMerge,type FieldMergeChoice,type FieldMergePlan} from '../../services/fieldLayerMerge';
import type {FieldLayer,FieldPoint} from '../../services/fieldLayers';
import type {FieldCommit} from './FieldLayersPanel';

const button='min-h-11 rounded-lg border border-slate-300 bg-white px-2 text-sm font-bold text-[#003360] disabled:opacity-50';
const primary='min-h-11 rounded-lg bg-[#00846c] px-3 text-sm font-bold text-white disabled:opacity-50';
const message=(e:unknown)=>e instanceof Error?e.message:'현장 자료를 처리하지 못했습니다.';

export function FieldLayerExport({layers,initial,onClose}:{layers:FieldLayer[];initial?:string;onClose:()=>void}) {
  const [selected,setSelected]=useState(()=>new Set(initial?[initial]:[])),[plan,setPlan]=useState<FieldExportPlan|null>(null);
  const [part,setPart]=useState(0),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const live=useRef(false), root=useRef<HTMLElement>(null);
  useEffect(()=>{live.current=true;root.current?.scrollIntoView({block:'nearest'});return()=>{live.current=false;};},[]);
  const prepare=async(index:number,source:FieldExportPlan)=>{
    setPart(index);setFile(null);setError('');setBusy(true);
    try{const result=await exportFieldPart(source,index);if(live.current)setFile(result);}
    catch(e){if(live.current)setError(message(e));}
    finally{if(live.current)setBusy(false);}
  };
  const save=()=>{
    if(!file)return;
    const url=URL.createObjectURL(file),link=document.createElement('a');
    link.href=url;link.download=file.name;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10_000);
  };
  const shareData=file?{files:[file],title:'바다꼼꼬미 현장기록'}:undefined;
  const shareable=!!shareData&&typeof navigator.share==='function'&&navigator.canShare?.(shareData);
  return <section ref={root} aria-label="현장 레이어 자료 반출" className="space-y-2 rounded-xl border border-slate-200 bg-white p-2 text-sm">
    <div className="flex items-center justify-between"><h3 className="font-bold">현장 레이어 자료 반출</h3><button type="button" className={button} onClick={onClose}>닫기</button></div>
    {!plan?<><ul className="space-y-1">{layers.map(layer=><li key={layer.id}><label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={selected.has(layer.id)} onChange={event=>{const checked=event.target.checked;setSelected(old=>{const next=new Set(old);if(checked)next.add(layer.id);else next.delete(layer.id);return next;});}}/>
      <span className="min-w-0 break-words">{layer.name} · {layer.points.length}건</span></label></li>)}</ul>
      <button type="button" className={button} disabled={!selected.size} onClick={()=>{
        try{setError('');setPlan(planFieldExport(layers.filter(layer=>selected.has(layer.id))));}
        catch(e){setError(message(e));}
      }}>반출 내용 확인</button></>:<>
      <p role="status">레이어 {selected.size}개 · 지점 {plan.points}건 · 사진 {plan.photos}장 · 예상 {(plan.estimatedBytes/1048576).toFixed(2)} MiB · ZIP {plan.parts.length}개</p>
      <label className="flex min-h-11 flex-wrap items-center gap-2">반출 파일<select className="min-h-11 rounded-lg border border-slate-300 px-2" disabled={busy} value={part}
        onChange={e=>{setPart(Number(e.target.value));setFile(null);}}>{plan.parts.map((_,i)=><option key={i} value={i}>{i+1}/{plan.parts.length}</option>)}</select></label>
      <div className="flex flex-wrap gap-1">
        {!file&&<button className={primary} type="button" disabled={busy} onClick={()=>void prepare(part,plan)}>{busy?'ZIP 준비 중':'ZIP 준비'}</button>}
        {file&&shareable&&<button className={primary} type="button" onClick={async()=>{
          try{await navigator.share(shareData);}catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setError('파일을 공유하지 못했습니다. 파일 저장을 사용해 주세요.');}
        }}>파일 공유</button>}
        {file&&<button className={button} type="button" onClick={save}>파일 저장</button>}
        <button className={button} type="button" disabled={busy} onClick={()=>{setPlan(null);setFile(null);setPart(0);setError('');}}>선택 변경</button>
      </div>
    </>}
    {error&&<p role="alert" className="text-rose-700">{error}</p>}
  </section>;
}

export function FieldPhoto({blob,index}:{blob:Blob;index:number}) {
  const ref=useRef<HTMLImageElement>(null);
  useEffect(()=>{const node=ref.current;if(!node)return;const url=URL.createObjectURL(blob);node.src=url;return()=>URL.revokeObjectURL(url);},[blob]);
  return <img ref={ref} loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-lg bg-slate-50 object-contain" alt={'현장 사진 '+(index+1)}/>;
}

function PointVersion({heading,point}:{heading:string;point:FieldPoint}) {
  const [photosOpen,setPhotosOpen]=useState(false);
  return <div className="min-w-0 break-words rounded-lg border border-slate-200 p-2">
    <strong>{heading}</strong><p>{point.name}</p>
    {point.memo&&<p className="whitespace-pre-wrap">{point.memo}</p>}
    <p>{point.lat.toFixed(5)}, {point.lng.toFixed(5)} · 사진 {point.photos.length}장</p>
    {point.photos.length>0&&<details onToggle={e=>setPhotosOpen(e.currentTarget.open)}><summary className="cursor-pointer py-2">사진 보기</summary>{photosOpen&&<div className="grid grid-cols-2 gap-1">{point.photos.map((blob,index)=><FieldPhoto key={index} blob={blob} index={index}/>)}</div>}</details>}
  </div>;
}

export function FieldLayerImportReview({layers,groups,commit,onFinish,onCancel}:{layers:FieldLayer[];groups:FieldImportGroup[];commit:FieldCommit;onFinish:(count:number)=>void;onCancel:()=>void}) {
  const [selection,setSelection]=useState<Record<string,string>>({}),[preview,setPreview]=useState<{base:FieldLayer[];plan:FieldMergePlan}|null>(null);
  const [replace,setReplace]=useState<Set<string>>(new Set()),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const active=useRef(true);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  const rows=groups.map(group=>{
    const matches=fieldMergeTargets(layers,group), prior=matches.find(layer=>layer.transfers?.includes(group.key));
    return {group,matches,prior,value:prior?'merge:'+prior.id:selection[group.key]??(matches.length?'':'new')};
  });
  const ready=rows.every(row=>row.value)&&rows.some(row=>row.value!=='skip');
  const compare=async()=>{
    setBusy(true);setError('');
    try{
      const choices=new Map<string,FieldMergeChoice>(rows.map(({group,value})=>[group.key,
        value.startsWith('merge:')?{kind:'merge',layerId:value.slice(6)}:{kind:value as 'copy'|'new'|'skip'}]));
      const plan=await planFieldMerge(layers,groups,choices);
      if(active.current){setPreview({base:layers,plan});setReplace(new Set());}
    }catch(e){if(active.current)setError(message(e));}finally{if(active.current)setBusy(false);}
  };
  const apply=async()=>{
    if(!preview||busy)return;
    setBusy(true);setError('');
    try{
      const result=resolveFieldMerge(preview.plan,replace);
      await commit(old=>{
        if(old!==preview.base)throw Error('레이어가 변경됐습니다. 다시 비교해 주세요.');
        return result;
      });
      if(active.current)onFinish(preview.plan.counts.added+preview.plan.counts.changed+replace.size);
    }catch(e){if(active.current)setError(message(e));}finally{if(active.current)setBusy(false);}
  };
  return <section aria-label="현장 ZIP 병합 검토" className="space-y-2 rounded-xl border border-slate-200 bg-white p-2 text-sm">
    <h3 className="font-bold">현장 ZIP 병합 검토</h3>
    {!preview?<>{rows.map(({group,matches,prior,value})=><label className="block break-words" key={group.key}>
      {group.layer.name} · 지점 {group.layer.points.length}건
      <select className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-2 text-base" value={value} disabled={busy||!!prior}
        aria-label={group.layer.name+' 반입 방식'} onChange={event=>{const next=event.target.value;setSelection(old=>({...old,[group.key]:next}));}}>
        {matches.length===0?<option value="new">새 레이어로 추가</option>:<>
          <option value="">반입 방식 선택</option>
          {matches.map(layer=><option key={layer.id} value={'merge:'+layer.id}>기존 레이어에 합치기 · {layer.name}</option>)}
          <option value="copy">새 레이어로 추가</option>
        </>}
        <option value="skip">취소</option>
      </select>
    </label>)}</>:<>
      <p role="status">신규 {preview.plan.counts.added} · 동일·이전 {preview.plan.counts.same} · 변경 {preview.plan.counts.changed} · 충돌 {preview.plan.counts.conflicts}</p>
      {preview.plan.changes.map(row=><details key={row.local.id} className="border-t border-slate-200 py-1"><summary className="cursor-pointer">변경 · {row.local.name}</summary>
        <div className="grid grid-cols-2 gap-1"><PointVersion heading="기기 기록" point={row.local}/><PointVersion heading="받은 기록" point={row.incoming}/></div>
      </details>)}
      {preview.plan.conflicts.map(row=><fieldset key={row.key} className="space-y-1 border-t border-slate-200 pt-1">
        <legend className="font-bold">충돌 · {row.local.name}</legend>
        <div className="grid grid-cols-2 gap-1"><PointVersion heading="기기 기록" point={row.local}/><PointVersion heading="받은 기록" point={row.incoming}/></div>
        {[false,true].map(useReceived=><label className="flex min-h-11 items-center gap-2" key={String(useReceived)}>
          <input type="radio" name={'conflict-'+row.key} checked={replace.has(row.key)===useReceived} disabled={busy} onChange={()=>setReplace(old=>{
            const next=new Set(old);if(useReceived)next.add(row.key);else next.delete(row.key);return next;
          })}/>
          {useReceived?(row.preservesOnlyLocalPhotos?'받은 내용 적용 · 기기 사진 유지(합계 4장 초과)':'받은 내용 적용 · 사진 합치기'):'기기 기록 유지'}
        </label>)}
      </fieldset>)}
    </>}
    {error&&<p role="alert" className="text-rose-700">{error}</p>}
    <div className="flex flex-wrap justify-end gap-1">
      <button className={button} type="button" disabled={busy} onClick={onCancel}>반입 취소</button>
      {preview&&<button className={button} type="button" disabled={busy} onClick={()=>{setPreview(null);setError('');}}>다시 비교</button>}
      <button className={primary} type="button" disabled={busy||(!preview&&!ready)} onClick={()=>void(preview?apply():compare())}>{preview?'검토한 내용 저장':'비교하기'}</button>
    </div>
  </section>;
}
