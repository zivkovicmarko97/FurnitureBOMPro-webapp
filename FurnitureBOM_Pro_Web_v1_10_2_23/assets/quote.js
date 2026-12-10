'use strict';

function quoteMoney(value){return Math.round((value+Number.EPSILON)*100)/100}
function quoteFormatMoney(value){return `${quoteMoney(value).toFixed(2)} €`}
function quoteEnteredPrice(record){
 const price=Number(record?.price);
 return !!record&&Number.isFinite(price)&&price>=0&&(record.priceSet===true||(record.priceSet!==false&&price>0));
}
function quoteOptionalPriceInput(html){
 const pattern=/(<div class="field"><label>Cena(?:\/m²)?<\/label>)<input name="price"[^>]*>/;
 return html.replace(pattern,(_,label)=>`${label}<input name="price" type="number" min="0" step="any" value="">`);
}
function quotePriceValue(record){return quoteEnteredPrice(record)?Number(record.price):''}
const quoteOriginalMaterialForm=materialForm;
materialForm=function(record={}){return quoteOptionalPriceInput(quoteOriginalMaterialForm(record)).replace(/name="price" type="number" min="0" step="any" value=""/,`name="price" type="number" min="0" step="any" value="${esc(quotePriceValue(record))}"`)};
const quoteOriginalMaterialFromForm=materialFromForm;
materialFromForm=function(data,old={}){const result=quoteOriginalMaterialFromForm(data,old),raw=String(data.price??'').trim();result.priceSet=raw!==''&&Number.isFinite(Number(raw))&&Number(raw)>=0;if(!result.priceSet)result.price=0;return result};
const quoteOriginalHardwareForm=hardwareForm;
hardwareForm=function(record={}){return quoteOptionalPriceInput(quoteOriginalHardwareForm(record)).replace(/name="price" type="number" min="0" step="any" value=""/,`name="price" type="number" min="0" step="any" value="${esc(quotePriceValue(record))}"`)};
const quoteOriginalHardwareFromData=hardwareFromData;
hardwareFromData=function(data,old={}){const result=quoteOriginalHardwareFromData(data,old),raw=String(data.price??'').trim();result.priceSet=raw!==''&&Number.isFinite(Number(raw))&&Number(raw)>=0;if(!result.priceSet)result.price=0;return result};

function quoteOptionalNumber(value){
 if(value===null||value===undefined||String(value).trim()==='')return null;
 const number=Number(value);
 return Number.isFinite(number)&&number>=0?number:null;
}
function quoteMaterialForPart(element,part){
 if(part.materialId){const explicit=material(part.materialId);if(explicit)return explicit}
 const id=part.type==='front'||part.type==='front-visible'?element.frontMaterialId:part.type==='back'?element.backMaterialId:element.corpusMaterialId;
 return material(id)||db.materials.find(candidate=>candidate.name===part.material)||null;
}
function quotePartArea(part){
 return Math.max(0,+part.width||0)*Math.max(0,+part.height||0)*Math.max(0,+part.qty||0)/1e6;
}
function quoteHardwareLine(map,hardwareId,qty,fallbackName,fallbackUnit='kom',manualPrice=null){
 if(!(qty>0))return;
 const item=hardwareId?hardwareById(hardwareId):null;
 if(item){
  const row=map.get(item.id)||{id:item.id,name:item.name,sku:item.sku||'',unit:item.unit||'kom',price:item.price,priceSet:item.priceSet,qty:0};
  row.qty+=qty;
  map.set(item.id,row);
  return;
 }
 const key=`fallback:${fallbackName}`;
 const price=quoteOptionalNumber(manualPrice);
 const row=map.get(key)||{id:key,name:fallbackName,sku:'',unit:fallbackUnit,price,priceSet:price!==null,qty:0};
 row.qty+=qty;
 map.set(key,row);
}
function quoteHardwareLinesForElement(element,settings={}){
 const lines=new Map();
 if(supportsUnifiedFields(element.type)){
  const thickness=+(material(element.corpusMaterialId)?.thickness||18);
  for(const field of unifiedFieldConfigs(element,thickness)){
   const mode=frontMode(field.frontMode),doorHeight=Math.max(150,element.height-(mode.externalDrawers?field.drawerZoneHeight:0));
   if(mode.hasDoor){
    quoteHardwareLine(lines,field.hingeHardwareId,hinges(doorHeight),'Šarka 110°');
    quoteHardwareLine(lines,field.handleHardwareId,1,'Ručka za vrata');
   }
   if(field.shelves)quoteHardwareLine(lines,field.shelfSupportHardwareId,field.shelves*4,'Nosač police');
   if(field.rod){
    const rod=hardwareById(field.rodHardwareId);
    quoteHardwareLine(lines,field.rodHardwareId,rod?Math.max(0,field.width-(rod.endClearance||10)):1,'Garderoberska šipka',rod?'mm':'kom');
    quoteHardwareLine(lines,'',2,'Nosač šipke','kom',settings.rodSupportPrice);
   }
   if(field.drawers){
    quoteHardwareLine(lines,field.sliderHardwareId,field.drawers,`${sliderPreset(field.sliderType).label} ${field.sliderLength} mm`);
    quoteHardwareLine(lines,field.handleHardwareId,field.drawers,'Ručka za fioku');
   }
   if(mode.liftUp)quoteHardwareLine(lines,field.liftHardwareId,+field.liftQty||1,'Amortizer za podizna vrata');
  }
 }else{
  quoteHardwareLine(lines,'',element.doors||0,'Ručka za vrata');
  quoteHardwareLine(lines,'',element.drawers||0,'Ručka za fioku');
 }
 if(element.type==='Donji kuhinjski')quoteHardwareLine(lines,'',lowerKitchenFeetCount(element),'Podesiva stopica','kom',settings.lowerKitchenFootPrice);
 return [...lines.values()];
}
function quoteElementCosts(element,settings={},cuttingAllocations=null){
 const materialLines=new Map(),missing=[];
 for(const part of partsFor(element)){
  const area=quotePartArea(part);
  if(!area)continue;
  const record=quoteMaterialForPart(element,part),name=record?.name||part.material||'Materijal nije izabran',key=record?.id||name;
  const row=materialLines.get(key)||{name,area:0,wasteArea:0,chargeableArea:0,unitPrice:record?.price??null,amount:0,known:quoteEnteredPrice(record)};
  row.area+=area;
  if(!row.known)missing.push(`Materijal „${name}“ nema unetu cenu po m².`);
  materialLines.set(key,row);
 }
 for(const [key,row] of materialLines){
  row.wasteArea=cuttingAllocations?.get(element.id)?.get(key)?.wasteArea||0;
  row.chargeableArea=row.area+row.wasteArea;
  if(row.known)row.amount=row.chargeableArea*Number(row.unitPrice);
 }
 const hardwareLines=quoteHardwareLinesForElement(element,settings);
 for(const row of hardwareLines){
  row.known=quoteEnteredPrice(row);
  row.amount=row.known?row.qty*Number(row.price):0;
  if(!row.known)missing.push(`Okov „${row.name}“ nema izabran artikal sa unetom cenom.`);
 }
 const materials=[...materialLines.values()].map(row=>({...row,amount:quoteMoney(row.amount)}));
 const hardware=hardwareLines.map(row=>({...row,amount:quoteMoney(row.amount)}));
 return{
  element,materials,hardware,missing:[...new Set(missing)],
  materialTotal:quoteMoney(materials.reduce((sum,row)=>sum+row.amount,0)),
  hardwareTotal:quoteMoney(hardware.reduce((sum,row)=>sum+row.amount,0))
 };
}
function quoteCuttingCostModel(elements,record){
 const {groups,unassigned}=cuttingGroupsFor(elements);
 const settings=cuttingSettingsFor(record),byElement=new Map(),materials=[],missing=[];
 if(unassigned.length)missing.push(`Materijal nije prepoznat za ${unassigned.length} delova krojne liste.`);
 for(const group of groups){
  const plan=renderCuttingGroup(group,settings);
  const partArea=plan.partArea/1e6;
  const complete=plan.unplacedCount===0;
  const wasteArea=complete?plan.wasteArea/1e6:null;
  const trimArea=complete?plan.trimArea/1e6:null;
  const unitPrice=quoteEnteredPrice(group.material)?Number(group.material.price):null;
  const wasteAmount=complete&&unitPrice!==null?quoteMoney(wasteArea*unitPrice):null;
  if(!complete)missing.push(`Krojni plan za „${group.material.name}“ nije potpun; ${plan.unplacedCount} delova ne staje na izabrani format.`);
  if(complete&&partArea>0){
   const areaByElement=new Map();
   for(const part of group.parts){
    const area=quotePartArea(part);
    areaByElement.set(part.elementId,(areaByElement.get(part.elementId)||0)+area);
   }
   for(const [elementId,elementArea] of areaByElement){
    const allocation=byElement.get(elementId)||new Map();
    allocation.set(group.id,{wasteArea:wasteArea*elementArea/partArea});
    byElement.set(elementId,allocation);
   }
  }
  materials.push({
   id:group.id,name:group.material.name,sheetCount:plan.sheetCount,partArea,
   purchasedArea:complete?plan.sheetArea/1e6:null,wasteArea,trimArea,trimMm:plan.trimMm,
   unitPrice,wasteAmount,known:unitPrice!==null,complete,unplacedCount:plan.unplacedCount
  });
 }
 return{byElement,materials,missing};
}
function quoteSalePrices(elementCosts,settings,extraMissing=[]){
 const markup=quoteOptionalNumber(settings.markupPercent),vat=quoteOptionalNumber(settings.vatPercent);
 const includeLabor=settings.includeLabor!==false;
 const hours=includeLabor?quoteOptionalNumber(settings.hours):0;
 const hourlyRate=includeLabor?quoteOptionalNumber(settings.hourlyRate):0;
 const laborCost=includeLabor&&hours!==null&&hourlyRate!==null?quoteMoney(hours*hourlyRate):0;
 const missing=[...extraMissing,...elementCosts.flatMap(row=>row.missing)];
 if(!elementCosts.length)missing.push('Dodaj najmanje jedan element projektu.');
 if(includeLabor&&(hours===null||hourlyRate===null))missing.push('Unesi broj sati i satnicu ili isključi obračun rada.');
 if(markup===null)missing.push('Unesi procenat uvećanja troška / marže.');
 if(vat===null)missing.push('Unesi PDV stopu; bez nje se ponuda ne može zaključiti.');
 if(vat!==null&&vat>100)missing.push('PDV stopa mora biti između 0% i 100%.');
 if(missing.length)return{ready:false,missing:[...new Set(missing)],laborCost,lines:[],net:0,vat:0,total:0};
 const multiplier=1+markup/100;
 const lines=elementCosts.map(row=>({name:row.element.name||row.element.type,amount:quoteMoney((row.materialTotal+row.hardwareTotal)*multiplier)}));
 if(includeLabor&&laborCost>0)lines.push({name:'Izrada / rad',amount:quoteMoney(laborCost*multiplier)});
 const net=quoteMoney(lines.reduce((sum,line)=>sum+line.amount,0)),tax=quoteMoney(net*vat/100);
 return{ready:true,missing:[],laborCost,lines,net,vat:tax,total:quoteMoney(net+tax),markup,vatPercent:vat};
}
function quoteBuildModel(record=project()){
 if(!record)return null;
 const settings=record.quote||{},projectElements=db.elements.filter(element=>element.projectId===record.id);
 const cutting=quoteCuttingCostModel(projectElements,record);
 const elements=projectElements.map(element=>quoteElementCosts(element,settings,cutting.byElement));
 const sale=quoteSalePrices(elements,settings,cutting.missing);
 return{
  record,settings,elements,sale,materialWaste:cutting.materials,
  materialTotal:quoteMoney(elements.reduce((sum,row)=>sum+row.materialTotal,0)),
  hardwareTotal:quoteMoney(elements.reduce((sum,row)=>sum+row.hardwareTotal,0)),
  directTotal:quoteMoney(elements.reduce((sum,row)=>sum+row.materialTotal+row.hardwareTotal,0))
 };
}
function quoteInputValue(value){return value===null||value===undefined?'':esc(value)}
function quoteSettingsMarkup(settings){
 return `<div class="quote-grid">
  <label>Kupac<input name="customerName" type="text" value="${quoteInputValue(settings.customerName)}"></label>
  <label>Firma<input name="companyName" type="text" value="${quoteInputValue(settings.companyName)}"></label>
  <label>Telefon<input name="phone" type="text" value="${quoteInputValue(settings.phone)}"></label>
  <label>E-pošta<input name="email" type="email" value="${quoteInputValue(settings.email)}"></label>
  <label>Adresa<input name="address" type="text" value="${quoteInputValue(settings.address)}"></label>
  <label>Važi do<input name="validUntil" type="date" value="${quoteInputValue(settings.validUntil)}"></label>
 </div>
 <label class="quote-notes-label">Napomena za ponudu<textarea name="notes" rows="3">${quoteInputValue(settings.notes)}</textarea></label>`;
}
function quoteCalculationMarkup(settings){
 const includeLabor=settings.includeLabor!==false;
 return `<div class="quote-options">
  <label class="quote-toggle"><input name="includeLabor" type="checkbox" ${includeLabor?'checked':''}> Uključi rad (broj sati × satnica)</label>
  <label>Broj sati<input name="hours" type="number" min="0" step="any" value="${quoteInputValue(settings.hours)}" ${includeLabor?'':'disabled'}></label>
  <label>Satnica (€ / sat)<input name="hourlyRate" type="number" min="0" step="any" value="${quoteInputValue(settings.hourlyRate)}" ${includeLabor?'':'disabled'}></label>
  <label>Uvećanje troška / marža (%)<input name="markupPercent" type="number" min="0" step="any" value="${quoteInputValue(settings.markupPercent)}"></label>
  <label>PDV stopa (%)<input name="vatPercent" type="number" min="0" max="100" step="any" value="${quoteInputValue(settings.vatPercent)}"></label>
  <label>Nosač šipke (€ / kom)<input name="rodSupportPrice" type="number" min="0" step="any" value="${quoteInputValue(settings.rodSupportPrice)}"></label>
  <label>Stopica donje kuhinje (€ / kom)<input name="lowerKitchenFootPrice" type="number" min="0" step="any" value="${quoteInputValue(settings.lowerKitchenFootPrice)}"></label>
 </div>`;
}
function quoteCostingMarkup(model){
 const rows=model.elements.map(row=>{
  const warnings=row.missing.length?`<ul class="quote-warnings">${row.missing.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>`:'';
  return `<tr><td><strong>${esc(row.element.name||row.element.type)}</strong><small>${row.element.width} × ${row.element.height} × ${row.element.depth} mm</small></td><td>${quoteFormatMoney(row.materialTotal)}</td><td>${quoteFormatMoney(row.hardwareTotal)}</td><td>${quoteFormatMoney(row.materialTotal+row.hardwareTotal)}</td></tr>${warnings?`<tr><td colspan="4">${warnings}</td></tr>`:''}`;
 }).join('');
 const materialDetails=model.elements.flatMap(row=>row.materials.map(item=>`<tr><td>${esc(row.element.name||row.element.type)}</td><td>${esc(item.name)}</td><td>${item.area.toFixed(3)} m²</td><td>${item.wasteArea.toFixed(3)} m²</td><td>${item.chargeableArea.toFixed(3)} m²</td><td>${item.known?`${quoteFormatMoney(item.unitPrice)} / m²`:'Nije uneta'}</td><td>${item.known?quoteFormatMoney(item.amount):'—'}</td></tr>`)).join('');
 const wasteDetails=model.materialWaste.map(item=>`<tr><td>${esc(item.name)}</td><td>${item.sheetCount}</td><td>${item.trimMm} mm</td><td>${item.partArea.toFixed(3)} m²</td><td>${item.complete?`${item.purchasedArea.toFixed(3)} m²`:'Nepotpun plan'}</td><td>${item.complete?`${item.trimArea.toFixed(3)} m²`:'—'}</td><td>${item.complete?`${item.wasteArea.toFixed(3)} m²`:'—'}</td><td>${item.known?`${quoteFormatMoney(item.unitPrice)} / m²`:'Nije uneta'}</td><td>${item.wasteAmount===null?'—':quoteFormatMoney(item.wasteAmount)}</td></tr>`).join('');
 const wasteSummary=model.materialWaste.length
  ?`<details class="quote-details"><summary>Otpad krojenja po materijalu (uključen u cenu celih ploča)</summary><div class="quote-table-wrap"><table class="table"><thead><tr><th>Materijal</th><th>Ploče</th><th>Obrezivanje po ivici</th><th>Površina delova</th><th>Kupljeno</th><th>Obrezano</th><th>Otpad ukupno</th><th>Cena</th><th>Trošak otpada</th></tr></thead><tbody>${wasteDetails}</tbody></table></div><p class="quote-hint">Otpad obuhvata obrezane ivice, širinu reza i preostale komade. Cena otpada je uključena u obračun kupljenih celih ploča.</p></details>`
  :'';
 const hardwareDetails=model.elements.flatMap(row=>row.hardware.map(item=>`<tr><td>${esc(row.element.name||row.element.type)}</td><td>${esc(item.name)}</td><td>${item.qty} ${esc(item.unit)}</td><td>${item.known?`${quoteFormatMoney(item.price)} / ${esc(item.unit)}`:'Nije uneta'}</td><td>${item.known?quoteFormatMoney(item.amount):'—'}</td></tr>`)).join('');
 return `<section class="quote-section"><h3>Poznati direktni troškovi po elementu</h3><div class="quote-table-wrap"><table class="table"><thead><tr><th>Element</th><th>Poznati materijali</th><th>Poznati okovi</th><th>Poznat trošak</th></tr></thead><tbody>${rows||'<tr><td colspan="4">Projekat nema elemenata.</td></tr>'}</tbody><tfoot><tr><th>Poznato ukupno</th><th>${quoteFormatMoney(model.materialTotal)}</th><th>${quoteFormatMoney(model.hardwareTotal)}</th><th>${quoteFormatMoney(model.directTotal)}</th></tr></tfoot></table></div>
 <details class="quote-details"><summary>Detaljan obračun materijala i okova</summary>
 <h4>Materijali po površini delova i dodeljenom otpadu</h4><div class="quote-table-wrap"><table class="table"><thead><tr><th>Element</th><th>Materijal</th><th>Površina delova</th><th>Dodeljen otpad</th><th>Obračunska površina</th><th>Jedinična cena</th><th>Trošak</th></tr></thead><tbody>${materialDetails||'<tr><td colspan="7">Nema obračunatih delova.</td></tr>'}</tbody></table></div>
 <h4>Odabrani okovi</h4><div class="quote-table-wrap"><table class="table"><thead><tr><th>Element</th><th>Artikal</th><th>Količina</th><th>Jedinična cena</th><th>Trošak</th></tr></thead><tbody>${hardwareDetails||'<tr><td colspan="5">Nema okova.</td></tr>'}</tbody></table></div></details>
 ${wasteSummary}<p class="quote-hint">Trošak materijala obuhvata cele ploče potrebne za optimizovano krojenje. Kant traka i potrošni materijal nisu obračunati.</p></section>`;
}
function quoteReadinessMarkup(model){
 if(model.sale.ready)return `<section class="quote-section quote-total"><h3>Prodajna cena (za ponudu)</h3><table class="table"><tbody>${model.sale.lines.map(line=>`<tr><td>${esc(line.name)}</td><td>${quoteFormatMoney(line.amount)}</td></tr>`).join('')}<tr><th>Iznos bez PDV-a</th><th>${quoteFormatMoney(model.sale.net)}</th></tr><tr><td>PDV (${model.sale.vatPercent}%)</td><td>${quoteFormatMoney(model.sale.vat)}</td></tr><tr class="quote-grand-total"><th>Ukupno za kupca</th><th>${quoteFormatMoney(model.sale.total)}</th></tr></tbody></table><p>PDF ponuda prikazuje prodajne cene; interni troškovi i marža se ne prikazuju.</p></section>`;
 return `<section class="quote-section quote-incomplete"><h3>Ponuda nije spremna</h3><p>Za pouzdan konačan iznos dopuni sledeće podatke:</p><ul>${model.sale.missing.map(item=>`<li>${esc(item)}</li>`).join('')}</ul><p>Unete vrednosti se čuvaju uz projekat. Materijale i okove možeš dopuniti u njihovim bibliotekama.</p></section>`;
}
function renderQuotePanel(){
 const empty=$('#quoteEmpty'),workspace=$('#quoteWorkspace'),button=$('#printQuote');
 if(!project()){
  empty.hidden=false;workspace.hidden=true;button.disabled=true;return;
 }
 const model=quoteBuildModel();
 empty.hidden=true;workspace.hidden=false;
 $('#quoteSettingsFields').innerHTML=quoteSettingsMarkup(model.settings);
 $('#quoteCalculationFields').innerHTML=quoteCalculationMarkup(model.settings);
 const form=$('#quoteSettingsForm');
 form.elements.includeLabor.onchange=()=>{
  form.elements.hours.disabled=!form.elements.includeLabor.checked;
  form.elements.hourlyRate.disabled=!form.elements.includeLabor.checked;
 };
 $('#quoteSettingsStatus').textContent='';
 $('#quoteCosting').innerHTML=quoteCostingMarkup(model);
 $('#quoteReadiness').innerHTML=quoteReadinessMarkup(model);
 button.disabled=!model.sale.ready;
}
function saveQuoteSettings(){
 const record=project();
 if(!record)return;
 const form=$('#quoteSettingsForm'),data=Object.fromEntries(new FormData(form));
 if(!form.reportValidity())return;
 record.quote={
  customerName:String(data.customerName||'').trim(),companyName:String(data.companyName||'').trim(),
  phone:String(data.phone||'').trim(),email:String(data.email||'').trim(),address:String(data.address||'').trim(),
  validUntil:String(data.validUntil||''),notes:String(data.notes||'').trim(),includeLabor:form.elements.includeLabor.checked,
  hours:quoteOptionalNumber(form.elements.hours.value),hourlyRate:quoteOptionalNumber(form.elements.hourlyRate.value),
  markupPercent:quoteOptionalNumber(data.markupPercent),vatPercent:quoteOptionalNumber(data.vatPercent),
  rodSupportPrice:quoteOptionalNumber(data.rodSupportPrice),lowerKitchenFootPrice:quoteOptionalNumber(data.lowerKitchenFootPrice)
 };
 save();
 $('#quoteSettingsStatus').textContent='Podešavanja sačuvana.';
}
function quoteDate(value){
 if(!value)return'';
 const parts=value.split('-');
 return parts.length===3?`${parts[2]}.${parts[1]}.${parts[0]}`:value;
}
function printQuote(){
 const model=quoteBuildModel();
 if(!model||!model.sale.ready)return;
 const record=model.record,settings=model.settings,win=window.open('','_blank');
 if(!win){$('#quoteReadiness').insertAdjacentHTML('afterbegin','<p class="quote-error">Pregledač je blokirao prozor za štampu. Dozvoli iskačuće prozore pa pokušaj ponovo.</p>');return}
 const customer=[settings.customerName,settings.companyName].filter(Boolean).map(esc).join(' · ');
 const customerDetails=[settings.address,settings.phone,settings.email].filter(Boolean).map(esc).join(' · ');
 const notes=settings.notes?`<section class="notes"><strong>Napomena</strong><p>${esc(settings.notes)}</p></section>`:'';
 const validity=settings.validUntil?`<p><strong>Ponuda važi do:</strong> ${esc(quoteDate(settings.validUntil))}</p>`:'';
 const laborDisabled=settings.includeLabor===false?'<p>Rad nije uključen u obračun.</p>':'';
 win.document.write(`<!doctype html><html lang="sr"><head><meta charset="utf-8"><title>Ponuda — ${esc(record.name)}</title><style>
 body{font:12px Arial,sans-serif;color:#182230;margin:28px}h1{font-size:22px;border-bottom:2px solid #245b83;padding-bottom:10px}h2{font-size:16px;margin:22px 0 8px}
 .meta{display:flex;justify-content:space-between;gap:24px}.meta p{margin:4px 0}.table{width:100%;border-collapse:collapse;margin:15px 0}.table th,.table td{border:1px solid #cbd5df;padding:9px;text-align:left}.table th{background:#edf3f8}.table td:last-child,.table th:last-child{text-align:right}.total{font-weight:bold;font-size:15px;background:#eef7ee}.notes{margin-top:20px;white-space:pre-line}.fineprint{margin-top:22px;color:#526579;font-size:10px;line-height:1.5}@media print{body{margin:14mm}.table tr{break-inside:avoid}}
 </style></head><body><h1>PONUDA</h1><div class="meta"><div><p><strong>Projekat:</strong> ${esc(record.name)}</p><p><strong>Datum:</strong> ${new Date().toLocaleDateString('sr-RS')}</p></div><div><p><strong>Kupac:</strong> ${customer||'—'}</p><p>${customerDetails||''}</p></div></div>${validity}
 <table class="table"><thead><tr><th>Opis</th><th>Prodajna cena</th></tr></thead><tbody>${model.sale.lines.map(line=>`<tr><td>${esc(line.name)}</td><td>${quoteFormatMoney(line.amount)}</td></tr>`).join('')}<tr><th>Iznos bez PDV-a</th><th>${quoteFormatMoney(model.sale.net)}</th></tr><tr><td>PDV (${model.sale.vatPercent}%)</td><td>${quoteFormatMoney(model.sale.vat)}</td></tr><tr class="total"><th>Ukupno za uplatu</th><th>${quoteFormatMoney(model.sale.total)}</th></tr></tbody></table>${laborDisabled}${notes}
 <p class="fineprint">Materijal je obračunat prema celim pločama potrebnim za optimizovano krojenje; kant traka i potrošni materijal nisu uključeni.</p><script>window.onload=()=>window.print()<\/script></body></html>`);
 win.document.close();
}
function activateQuoteTab(){
 $$('.tab,.panel').forEach(item=>item.classList.remove('active'));
 $('[data-tab="quote"]').classList.add('active');
 $('#quote').classList.add('active');
 renderQuotePanel();
}
const quoteOriginalRender=render;
render=function(){quoteOriginalRender();renderQuotePanel()};
$('[data-tab="quote"]').onclick=activateQuoteTab;
$('#saveQuoteSettings').onclick=saveQuoteSettings;
$('#printQuote').onclick=printQuote;
renderQuotePanel();
