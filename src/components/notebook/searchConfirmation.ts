// App-owned confirmation keeps the native modal boundary and focus behavior.
// Cancelling an unconfirmed action never cancels or retries an already sent request.
let pending:((accepted:boolean,restoreFocus?:boolean)=>void)|null=null;
export function cancelSearchConfirmation(){pending?.(false,false);}
export function confirmSearchAction(message:string,confirmLabel='확인 후 실행',cancelLabel='취소'):Promise<boolean>{
 if(pending||typeof document==='undefined')return Promise.resolve(false);
 return new Promise(resolve=>{
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null,dialog=document.createElement('dialog');
  dialog.dataset.searchConfirmation='';dialog.setAttribute('aria-label','수색 작업 확인');dialog.className='bada-modal-dialog';
  dialog.style.cssText='position:fixed;inset:0;margin:0;width:100%;max-width:none;height:100dvh;max-height:none;border:0;padding:16px;display:flex;align-items:center;justify-content:center;background:transparent;color:#003360';
  const panel=document.createElement('section');panel.className='w-full max-w-xl rounded-2xl border border-sky-200 bg-white p-4 shadow-lg';
  const title=document.createElement('h2');title.className='text-sm font-bold';title.textContent=message;
  const hint=document.createElement('p');hint.className='mt-2 text-xs text-slate-600';hint.textContent='확인 전에는 실행하지 않습니다.';
  const actions=document.createElement('div');actions.className='mt-3 flex flex-wrap gap-3';
  const cancel=document.createElement('button'),accept=document.createElement('button');
  for(const button of [cancel,accept]){button.type='button';button.className='min-h-12 rounded-xl border border-sky-200 bg-white px-3 text-xs font-bold';}
  cancel.textContent=cancelLabel;accept.textContent=confirmLabel;
  cancel.dataset.searchConfirmCancel='';accept.dataset.searchConfirmAccept='';
  const complete=(accepted:boolean,restoreFocus=true)=>{if(pending!==complete)return;pending=null;dialog.close();dialog.remove();if(restoreFocus&&previous?.isConnected)previous.focus({preventScroll:true});resolve(accepted);};
  pending=complete;cancel.onclick=()=>complete(false);accept.onclick=()=>complete(true);dialog.oncancel=event=>{event.preventDefault();complete(false);};
  dialog.onclick=event=>{if(event.target===dialog)complete(false);};actions.append(cancel,accept);panel.append(title,hint,actions);dialog.append(panel);document.body.append(dialog);
  try{dialog.showModal();cancel.focus({preventScroll:true});}catch{complete(false);}
 });
}
