import {useEffect,useRef,useState} from 'react';
import {FIELD_SYMBOLS,fieldCoordinates,fieldSymbolSvg,newFieldLayer,type FieldLayer,type FieldPoint,type FieldSymbol} from '../../services/fieldLayers';
import {exportFieldLayer} from '../../services/fieldLayerArchive';
import {downloadLayerArchive} from '../../services/spatialWorkerClient';
import {compressSitePhoto,PHOTO_INPUT_ACCEPT} from '../../services/photoImage';
import {confirmSearchAction} from './searchConfirmation';

const button='min-h-11 rounded-lg border border-slate-300 bg-white px-2 text-sm font-bold text-[#003360] disabled:opacity-50';
const primary='min-h-11 rounded-lg bg-[#00846c] px-3 text-sm font-bold text-white disabled:opacity-50';
const input='block min-h-11 w-full min-w-0 rounded-lg border border-slate-300 px-2 text-base';
export type FieldCommit = (update:(layers:FieldLayer[])=>FieldLayer[])=>Promise<void>;
export type FieldEditorTarget = {layerId:string; point?:FieldPoint; inspect?:boolean};
const message=(error:unknown)=>error instanceof Error?error.message:'현장기록을 처리하지 못했습니다.';

function FieldLayerStyle({layer,onSave,onCancel}:{layer:FieldLayer;onSave:(layer:FieldLayer)=>Promise<void>;onCancel:()=>void}) {
  const [draft,setDraft]=useState(layer),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const update=(patch:Partial<FieldLayer>)=>setDraft(old=>({...old,...patch}));
  return <form className="space-y-2 border-t border-slate-200 pt-2" onSubmit={async event=>{
    event.preventDefault(); if(busy||!draft.name.trim())return;
    setBusy(true);setError('');try{await onSave({...draft,name:draft.name.trim(),description:draft.description.trim()});}
    catch(error){setError(message(error));}finally{setBusy(false);}
  }}>
    <label className="block">레이어 이름<input autoFocus className={input} value={draft.name} required maxLength={120} onChange={e=>update({name:e.target.value})}/></label>
    <label className="block">설명<textarea className={input} value={draft.description} maxLength={1000} onChange={e=>update({description:e.target.value})}/></label>
    <label className="flex items-center gap-2">색상<input type="color" className="h-11 w-12" value={draft.color} onChange={e=>update({color:e.target.value})}/></label>
    <fieldset><legend>표식</legend><div className="flex flex-wrap gap-1">
      {(Object.keys(FIELD_SYMBOLS) as FieldSymbol[]).map(symbol=><button type="button" key={symbol} className={button+(symbol===draft.symbol?' border-[#003360] bg-slate-100':'')}
        aria-pressed={symbol===draft.symbol} aria-label={FIELD_SYMBOLS[symbol][0]} title={FIELD_SYMBOLS[symbol][0]} onClick={()=>update({symbol})}>
        <span aria-hidden="true" dangerouslySetInnerHTML={{__html:fieldSymbolSvg(symbol,draft.color)}}/>
      </button>)}
    </div></fieldset>
    <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={draft.showLabels} onChange={e=>update({showLabels:e.target.checked})}/>지점 이름 라벨 표시</label>
    {error&&<p role="alert">{error}</p>}
    <div className="flex justify-end gap-2"><button className={button} type="button" onClick={onCancel} disabled={busy}>취소</button><button className={primary} disabled={busy}>저장</button></div>
  </form>;
}

export function FieldLayersPanel({layers,commit,onOpen,onView,disabled,error:loadError}:{layers:FieldLayer[];commit:FieldCommit;onOpen:(target:FieldEditorTarget)=>void;onView:(point:FieldPoint)=>void;disabled?:boolean;error?:string}) {
  const [style,setStyle]=useState<FieldLayer|null>(null),[manage,setManage]=useState<string|null>(null);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const run=async(action:()=>Promise<unknown>)=>{if(busy)return;setBusy(true);setError('');try{await action();}catch(e){setError(message(e));}finally{setBusy(false);}};
  return <>
    <button className={button} type="button" disabled={disabled||busy} onClick={()=>setStyle(newFieldLayer())}>+ 레이어 만들기</button>
    {style&&!layers.some(l=>l.id===style.id)&&<div className="rounded-xl border border-slate-200 p-2 text-sm">
      <FieldLayerStyle key={style.id} layer={style} onCancel={()=>setStyle(null)} onSave={async next=>{await commit(old=>[...old,next]);setStyle(null);}}/>
    </div>}
    {(loadError||error)&&<p role="alert" className="text-sm text-rose-700">{loadError||error}</p>}
    {layers.map(layer=><section key={layer.id} data-layer-id={'field:'+layer.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-2 text-sm">
      <div className="flex items-center gap-2">
        <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2">
          <input type="checkbox" checked={layer.visible} disabled={busy} onChange={e=>{const visible=e.target.checked;void run(()=>commit(old=>old.map(row=>row.id===layer.id?{...row,visible}:row)));}} aria-label={layer.name+' 표시'}/>
          <span aria-hidden="true" className="shrink-0" dangerouslySetInnerHTML={{__html:fieldSymbolSvg(layer.symbol,layer.color)}}/>
          <strong className="min-w-0 break-all">{layer.name}</strong>
        </label>
        <span className="shrink-0 text-xs">현장기록 · {layer.points.length}건</span>
      </div>
      {layer.description&&<p className="break-words text-xs">{layer.description}</p>}
      <div className="flex flex-wrap gap-1">
        <button type="button" className={button} onClick={()=>onOpen({layerId:layer.id})}>지점 등록</button>
        <button type="button" className={button} aria-expanded={manage===layer.id} onClick={()=>setManage(manage===layer.id?null:layer.id)}>등록 지점 관리</button>
        <button type="button" className={button} aria-expanded={style?.id===layer.id} onClick={()=>setStyle(style?.id===layer.id?null:layer)}>스타일·라벨</button>
        <button type="button" className={button} disabled={!layer.points.length} onClick={()=>onView(layer.points[0])}>지도에서 보기</button>
        <button type="button" className={button} disabled={busy} onClick={()=>void run(async()=>downloadLayerArchive(await exportFieldLayer(layer)))}>자료 반출</button>
        <button type="button" className={button} disabled={busy} onClick={async()=>{if(await confirmSearchAction('레이어와 소속 지점·사진을 삭제할까요?','레이어 삭제'))void run(()=>commit(old=>old.filter(row=>row.id!==layer.id)));}}>레이어 삭제</button>
      </div>
      {style?.id===layer.id&&<FieldLayerStyle key={style.id} layer={style} onCancel={()=>setStyle(null)} onSave={async next=>{
        await commit(old=>old.map(row=>row.id===layer.id?{...next,points:row.points,visible:row.visible}:row));setStyle(null);
      }}/>}
      {manage===layer.id&&<ul className="divide-y divide-slate-200 border-t border-slate-200">
        {!layer.points.length&&<li className="py-2">등록된 지점 없음</li>}
        {layer.points.map(point=><li key={point.id} className="flex flex-wrap items-center gap-1 py-1">
          <span className="min-w-0 flex-1 break-words">{point.name}{point.photos.length>0&&<small className="ml-2">사진 {point.photos.length}장</small>}</span>
          <button className={button} type="button" onClick={()=>onOpen({layerId:layer.id,point,inspect:true})}>상세</button>
          <button className={button} type="button" onClick={()=>onView(point)}>지도에서 보기</button>
        </li>)}
      </ul>}
    </section>)}
  </>;
}

function FieldPhoto({blob,index}:{blob:Blob;index:number}) {
  const ref=useRef<HTMLImageElement>(null);
  useEffect(()=>{const node=ref.current;if(!node)return;const url=URL.createObjectURL(blob);node.src=url;return()=>URL.revokeObjectURL(url);},[blob]);
  return <img ref={ref} className="aspect-[4/3] w-full rounded-lg bg-slate-50 object-contain" alt={'현장 사진 '+(index+1)}/>;
}
const formatDate=(value:string)=>new Date(value).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});

export function FieldPointEditor({target,layers,visible,picked,onPick,onGps,onClose,onSave,onDelete,onView}:{
  target:FieldEditorTarget;layers:FieldLayer[];visible:boolean;picked?:{lat:number;lng:number}|null;
  onPick:()=>void;onGps:()=>Promise<{lat:number;lng:number}>;onClose:()=>void;
  onSave:(layerId:string,point:FieldPoint)=>Promise<void>;onDelete:(id:string)=>Promise<void>;onView:(point:FieldPoint)=>void;
}) {
  const [view,setView]=useState(!!target.inspect),[layerId,setLayerId]=useState(target.layerId);
  const [name,setName]=useState(target.point?.name??''),[memo,setMemo]=useState(target.point?.memo??'');
  const [position,setPosition]=useState<{lat:number;lng:number}|null>(target.point?{lat:target.point.lat,lng:target.point.lng}:null);
  const [photos,setPhotos]=useState(target.point?.photos??[]),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const dialog=useRef<HTMLDialogElement>(null),lock=useRef(false);
  useEffect(()=>{const node=dialog.current;if(visible)node?.showModal();else node?.close();return()=>node?.close();},[visible]);
  useEffect(()=>{if(picked)setPosition(picked);},[picked]);
  const run=async(action:()=>Promise<void>)=>{
    if(lock.current)return;lock.current=true;setBusy(true);setError('');
    try{await action();}catch(error){setError(message(error));}finally{lock.current=false;setBusy(false);}
  };
  const photoAction=(file:File|undefined,index:number)=>{if(file)void run(async()=>{
    const {blob}=await compressSitePhoto(file);
    setPhotos(old=>index===old.length?[...old,blob]:old.map((p,i)=>i===index?blob:p));
  });};
  const close=()=>{if(!lock.current)onClose();};
  const save=async()=>{
    if(!name.trim()||!position||!fieldCoordinates(position.lat,position.lng))throw Error('지점 이름과 등록 위치를 확인해 주세요.');
    const now=new Date().toISOString();
    await onSave(layerId,{id:target.point?.id??crypto.randomUUID(),name:name.trim(),memo:memo.trim(),...position,
      createdAt:target.point?.createdAt??now,updatedAt:now,photos});
  };
  return <dialog ref={dialog} aria-label={view?'현장 지점 상세':'현장 지점 등록·수정'} className="bada-modal-dialog fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-1rem)] max-w-xl overflow-auto rounded-xl border border-slate-200 bg-white text-[#003360]" onCancel={e=>{e.preventDefault();close();}}>
    <form className="space-y-2 p-3 text-sm" onSubmit={e=>{e.preventDefault();void run(save);}}>
      <header className="flex items-center justify-between gap-2"><h2 className="font-bold">{view?'현장 지점 상세':target.point?'현장 지점 수정':'현장 지점 등록'}</h2><button type="button" className={button} disabled={busy} onClick={close}>닫기</button></header>
      {view?<><h3 className="break-words text-base font-bold">{name}</h3><p className="break-words">{layers.find(l=>l.id===layerId)?.name}</p>{memo&&<p className="whitespace-pre-wrap break-words">{memo}</p>}</>:
        <fieldset disabled={busy} className="space-y-2">
          <label className="block">저장할 레이어<select className={input} value={layerId} onChange={e=>setLayerId(e.target.value)}>{layers.map(layer=><option value={layer.id} key={layer.id}>{layer.name}</option>)}</select></label>
          <label className="block">지점 이름<input className={input} value={name} maxLength={120} required onChange={e=>setName(e.target.value)}/></label>
          <label className="block">현장 메모<textarea className={input} value={memo} maxLength={4000} onChange={e=>setMemo(e.target.value)}/></label>
          <div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={()=>void run(async()=>setPosition(await onGps()))}>현재 GPS 위치</button>
            <button type="button" className={button} onClick={onPick}>지도에서 위치 선택</button></div>
        </fieldset>}
      <p>위도·경도 {position?position.lat.toFixed(5)+', '+position.lng.toFixed(5):'미선택'}</p>
      {target.point&&<p className="text-xs">최초 등록 {formatDate(target.point.createdAt)} · 최종 수정 {formatDate(target.point.updatedAt)}</p>}
      <div className="grid grid-cols-2 gap-2">
        {photos.map((photo,index)=><div key={index} className="min-w-0"><FieldPhoto blob={photo} index={index}/>
          {!view&&<div className="flex flex-wrap gap-1"><label className={button+' relative inline-flex items-center'}>교체<input aria-label={'사진 '+(index+1)+' 교체'} type="file" accept={PHOTO_INPUT_ACCEPT} disabled={busy}
            className="absolute inset-0 w-full opacity-0" onChange={e=>{photoAction(e.target.files?.[0],index);e.target.value='';}}/></label>
            <button className={button} disabled={busy} aria-label={'사진 '+(index+1)+' 삭제'} type="button" onClick={()=>setPhotos(old=>old.filter((_,i)=>i!==index))}>삭제</button></div>}
        </div>)}
      </div>
      {!view&&photos.length<4&&<div className="flex flex-wrap gap-2">
        {[false,true].map(camera=><label className={button+' relative inline-flex items-center'} key={String(camera)}>
          {camera?'카메라':'사진첩'}<input aria-label={camera?'카메라 촬영':'사진첩 선택'} type="file" accept={PHOTO_INPUT_ACCEPT} capture={camera?'environment':undefined} disabled={busy}
          className="absolute inset-0 w-full opacity-0" onChange={e=>{photoAction(e.target.files?.[0],photos.length);e.target.value='';}}/>
        </label>)}
      </div>}
      {error&&<p role="alert" className="text-rose-700">{error}</p>}
      <footer className="flex flex-wrap justify-end gap-2">
        {view&&target.point?<><button type="button" className={button} disabled={busy} onClick={()=>onView(target.point!)}>지도에서 보기</button>
          <button type="button" className={button} disabled={busy} onClick={()=>setView(false)}>수정</button>
          <button type="button" className={button} disabled={busy} onClick={async()=>{if(await confirmSearchAction('지점과 첨부 사진을 삭제할까요?','지점 삭제'))void run(()=>onDelete(target.point!.id));}}>삭제</button></>:
          <button type="submit" className={primary} disabled={busy}>지점 저장</button>}
      </footer>
    </form>
  </dialog>;
}
