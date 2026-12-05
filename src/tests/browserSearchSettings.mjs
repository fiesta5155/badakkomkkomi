// Legacy functional suites explicitly exercise the expanded controls. The
// dedicated settings suite tests the default collapsed UI and real toggles.
export async function installExpandedSearchSettings(page){
 await page.addInitScript(()=>{
  const expanded=new WeakSet();
  const reveal=()=>document.querySelectorAll('[data-search-settings-panel],[data-search-settings-section]').forEach(element=>{if(!expanded.has(element)){expanded.add(element);element.open=true;}});
  new MutationObserver(reveal).observe(document,{subtree:true,childList:true});reveal();
 });
}

export async function openSearchRecordManagement(page){
 await page.getByRole('button',{name:/^(레이어|공간 레이어)$/}).click();
 await page.getByRole('button',{name:/^상세 관리/}).click();
 await page.getByRole('button',{name:'수색이력',exact:true}).click();
 await page.getByRole('button',{name:'수색기록함 닫기',exact:true}).waitFor();
}
