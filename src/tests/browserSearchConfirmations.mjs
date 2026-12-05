// Adapt legacy confirmation acceptance/cancellation assertions to the app-owned modal.
export async function installSearchConfirmations(page,accept=()=>true,onMessage=()=>{}){
 await page.exposeBinding('__qaSearchConfirmation',(_,message)=>{onMessage(message);return accept();});
 await page.addInitScript(()=>{
  const seen=new WeakSet();const scan=()=>{for(const dialog of document.querySelectorAll('dialog[data-search-confirmation][open]')){if(seen.has(dialog))continue;seen.add(dialog);void window.__qaSearchConfirmation(dialog.querySelector('h2')?.textContent??'').then(accepted=>{if(dialog.isConnected&&dialog.open)dialog.querySelector(accepted?'[data-search-confirm-accept]':'[data-search-confirm-cancel]')?.click();});}};
  new MutationObserver(scan).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
 });
}
