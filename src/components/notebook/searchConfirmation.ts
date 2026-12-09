// App-owned confirmation keeps the native modal boundary and focus behavior.
// Cancelling an unconfirmed action never cancels or retries an already sent request.
let pending:((choice:string|null,restoreFocus?:boolean)=>void)|null=null;
export function cancelSearchConfirmation(){pending?.(null,false);}
export async function confirmSearchAction(message:string,confirmLabel='확인',cancelLabel='취소'):Promise<boolean>{return await chooseSearchAction(message,[{value:'accept',label:confirmLabel}],cancelLabel)==='accept';}
export function chooseSearchAction(message:string,choices:readonly {value:string;label:string}[],cancelLabel='취소'):Promise<string|null>{
 if(pending||typeof document==='undefined')return Promise.resolve(null);
 return new Promise(resolve=>{
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null,dialog=document.createElement('dialog');
  dialog.dataset.searchConfirmation='';dialog.setAttribute('aria-label','수색 작업 확인');dialog.className='bada-modal-dialog';
  dialog.style.cssText='position:fixed;inset:0;margin:0;width:100%;max-width:none;height:100dvh;max-height:none;border:0;padding:16px;display:flex;align-items:center;justify-content:center;background:transparent;color:#003360';
  const panel=document.createElement('section');panel.className='w-full max-w-xl rounded-2xl border border-sky-200 bg-white p-4 shadow-lg';
  const title=document.createElement('h2');title.className='text-sm font-bold';title.textContent=message;
  const actions=document.createElement('div');actions.className='mt-3 flex flex-wrap gap-3';
  const cancel=document.createElement('button'),buttons=choices.map(()=>document.createElement('button'));
  for(const button of [cancel,...buttons]){button.type='button';button.className='min-h-12 rounded-xl border border-sky-200 bg-white px-3 text-xs font-bold';}
  cancel.textContent=cancelLabel;
  cancel.dataset.searchConfirmCancel='';if(buttons[0])buttons[0].dataset.searchConfirmAccept='';
  const complete=(choice:string|null,restoreFocus=true)=>{if(pending!==complete)return;pending=null;dialog.close();dialog.remove();if(restoreFocus&&previous?.isConnected)previous.focus({preventScroll:true});resolve(choice);};
  pending=complete;cancel.onclick=()=>complete(null);buttons.forEach((button,index)=>{button.textContent=choices[index].label;button.dataset.searchChoice=choices[index].value;button.onclick=()=>complete(choices[index].value);});dialog.oncancel=event=>{event.preventDefault();complete(null);};
  dialog.onclick=event=>{if(event.target===dialog)complete(null);};actions.append(cancel,...buttons);panel.append(title,actions);dialog.append(panel);document.body.append(dialog);
  try{dialog.showModal();cancel.focus({preventScroll:true});}catch{complete(null);}
 });
}
