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
function quoteEdgeLength(part){
 const vertical=['edge_left','edge_right','edge_bottom'].filter(key=>part[key]).length;
 const horizontal=['edge_front','edge_back'].filter(key=>part[key]).length;
 const top=part.edge_top?Math.max(0,+part[part.edge_top_dimension||'height']||0):0;
 return (vertical*Math.max(0,+part.height||0)+horizontal*Math.max(0,+part.width||0)+top)*Math.max(0,+part.qty||0)/1000;
}
function quotePartKey(element,part){return JSON.stringify([element.id,part.name,part.type])}
function quoteEdgeRows(elements,settings){
 const bands=Array.isArray(settings.edgeBands)?settings.edgeBands:[],assignments=settings.edgeAssignments||{},rows=[],missing=[];
 for(const element of elements){
  for(const part of partsFor(element)){
   const length=quoteEdgeLength(part);
   if(!length)continue;
   const key=quotePartKey(element,part),band=bands.find(item=>item.id===assignments[key]);
   const price=quoteOptionalNumber(band?.price);
   const known=!!band&&!!String(band.name||'').trim()&&price!==null;
   if(!known)missing.push(`Izaberi kant traku sa cenom za „${element.name||element.type} — ${part.name}“.`);
   rows.push({elementId:element.id,elementName:element.name||element.type,partName:part.name,key,length,band,known,amount:known?quoteMoney(length*price):0});
  }
 }
 return{rows,missing};
}
function quoteConsumables(settings){
 const items=Array.isArray(settings.consumables)?settings.consumables:[],missing=[];
 if(!items.length&&settings.noConsumables!==true)missing.push('Unesi potrošni materijal ili potvrdi da ga nema.');
 const rows=items.map(item=>{
  const qty=quoteOptionalNumber(item.qty),price=quoteOptionalNumber(item.price);
  const known=!!String(item.name||'').trim()&&!!String(item.unit||'').trim()&&qty!==null&&price!==null;
  if(!known)missing.push('Dopuni naziv, jedinicu, količinu i cenu svake stavke potrošnog materijala.');
  return{...item,qty,price,known,amount:known?quoteMoney(qty*price):0};
 });
 return{rows,missing};
}
const quoteOriginalElementPartsWithContext=elementPartsWithContext;
elementPartsWithContext=function(element){
 const record=db.projects.find(item=>item.id===element.projectId),settings=record?.quote||{};
 const bands=Array.isArray(settings.edgeBands)?settings.edgeBands:[];
 return quoteOriginalElementPartsWithContext(element).map(part=>{
  const id=settings.edgeAssignments?.[quotePartKey(element,part)],band=bands.find(item=>item.id===id);
  if(band&&String(band.name||'').trim())return{...part,quoteEdgeBandName:band.name};
  return Array.isArray(settings.edgeBands)?{...part,quoteEdgeBandName:'Kant traka nije izabrana'}:part;
 });
};
const quoteOriginalEdgeText=edgeText;
edgeText=function(part){
 if(!part.quoteEdgeBandName)return quoteOriginalEdgeText(part);
 const lines=[],band=esc(part.quoteEdgeBandName);
 for(const [key,label,dimension] of [['edge_left','Leva','height'],['edge_right','Desna','height'],['edge_front','Prednja','width'],['edge_back','Zadnja','width'],['edge_top','Gornja',part.edge_top_dimension||'height'],['edge_bottom','Donja','height']]){
  if(part[key])lines.push(`${label} (${part[dimension]}) = ${band}`);
 }
 return lines.length?lines.join('<br>'):'Bez kantovanja';
};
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
 if(element.type==='Krevet'){
  const bed=element.bed||bedSettingsFromValues({},element);
  if(bed.support==='feet')quoteHardwareLine(lines,bed.frameFootHardwareId,bed.frameFeet.length,'Nogica rama kreveta');
  quoteHardwareLine(lines,bed.centerFootHardwareId,bed.centerFeet.length,'Nogica središnjeg nosača');
  if(bed.baseType==='purchased')quoteHardwareLine(lines,bed.baseHardwareId,1,'Gotova podnica');
  bed.drawers.forEach(drawer=>{
   quoteHardwareLine(lines,drawer.guide==='casters'?drawer.casterHardwareId:drawer.sliderHardwareId,drawer.guide==='casters'?drawer.casterCount:1,
    drawer.guide==='casters'?'Točkić fioke kreveta':'Par klizača fioke',drawer.guide==='casters'?'kom':'par');
   if(drawer.handleHardwareId)quoteHardwareLine(lines,drawer.handleHardwareId,1,'Ručka fioke');
  });
 }else if(element.type==='Trpezarijski sto'){
  const table=element.diningTable||diningTableSettings({},element);
  if(table.legs==='purchased')quoteHardwareLine(lines,table.legHardwareId,4,'Gotova noga stola');
  if(table.extension==='extendable'){
   quoteHardwareLine(lines,table.extensionHardwareId,1,'Mehanizam za razvlačenje');
   if(table.support==='hardware')quoteHardwareLine(lines,table.supportHardwareId,1,'Nosač umetka');
  }
 }else if(element.type==='Radni sto'){
  const desk=element.desk||deskSettingsFromValues({},element),counts=deskCounts(desk);
  quoteHardwareLine(lines,desk.sliderHardwareId,counts.drawers,'Par bočnih klizača','par');
  quoteHardwareLine(lines,desk.handleHardwareId,counts.drawers,'Ručka za fioku');
  quoteHardwareLine(lines,desk.shelfSupportHardwareId,counts.shelves*4,'Nosač police');
 }else if(element.type==='TV komoda'){
  const tv=element.tv||tvSettingsFromValues({},element),counts=tvCounts(element);
  const height=element.height-(tv.support==='feet'?tv.feetHeight:0);
  const faceHeight=height-(tv.frontFit==='inset'?2*(+material(element.corpusMaterialId)?.thickness||0):0)-2*DESK_FRONT_GAP;
  quoteHardwareLine(lines,tv.sliderHardwareId,counts.drawers,'Par bočnih klizača','par');
  quoteHardwareLine(lines,tv.hingeHardwareId,counts.doors*hinges(faceHeight),'Šarka 110°');
  quoteHardwareLine(lines,tv.handleHardwareId,counts.drawers+counts.doors,'Ručka');
  quoteHardwareLine(lines,tv.shelfSupportHardwareId,counts.shelves*4,'Nosač police');
  if(tv.support!=='floor')quoteHardwareLine(lines,'',tv.supportCount,tv.support==='feet'?'Nogica TV komode':'Zidni nosač TV komode','kom',tv.supportPrice);
 }else if(element.type==='Cipelarnik'){
  const shoe=element.shoe||shoeSettingsFromValues({},element),counts=shoeCounts(element);
  quoteHardwareLine(lines,shoe.sliderHardwareId,counts.drawers,'Par bočnih klizača','par');
  quoteHardwareLine(lines,shoe.hingeHardwareId,counts.doors*hinges(shoeDoorHeight(element)),'Šarka 110°');
  quoteHardwareLine(lines,shoe.handleHardwareId,counts.drawers+counts.doors+counts.tilt,'Ručka');
  quoteHardwareLine(lines,shoe.shelfSupportHardwareId,counts.shelves*4,'Nosač police');
  quoteHardwareLine(lines,shoe.tiltHardwareId,counts.tilt,'Kipujući mehanizam za obuću');
 }else if(element.type==='Biblioteka / poličar'){
  const bookcase=element.bookcase||bookcaseSettingsFromValues({},element),counts=bookcaseCounts(element);
  quoteHardwareLine(lines,bookcase.sliderHardwareId,counts.drawers,'Par bočnih klizača','par');
  quoteHardwareLine(lines,bookcase.hingeHardwareId,counts.doors*hinges(bookcaseDoorHeight(element)),'Šarka 110°');
  quoteHardwareLine(lines,bookcase.handleHardwareId,counts.drawers+counts.doors,'Ručka');
  quoteHardwareLine(lines,bookcase.shelfSupportHardwareId,counts.adjustableShelves*4,'Nosač police');
 }else if(element.type==='Noćni ormarić'){
  const bedside=element.bedside||bedsideSettingsFromValues({},element);
  if(bedside.mode==='drawers'){
   quoteHardwareLine(lines,bedside.sliderHardwareId,bedside.drawerCount,'Par bočnih klizača','par');
   quoteHardwareLine(lines,bedside.handleHardwareId,bedside.drawerCount,'Ručka za fioku');
  }else if(bedside.mode==='door'){
   const frontHeight=element.height-2*(+material(element.corpusMaterialId)?.thickness||0)-2*DESK_FRONT_GAP;
   quoteHardwareLine(lines,bedside.hingeHardwareId,hinges(frontHeight),'Šarka 110°');
   quoteHardwareLine(lines,bedside.handleHardwareId,1,'Ručka za vrata');
  }
  if(bedside.mode==='door'||bedside.mode==='open')quoteHardwareLine(lines,bedside.shelfSupportHardwareId,bedside.shelfCount*4,'Nosač police');
 }else if(supportsUnifiedFields(element.type)){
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
 if(element.type==='Radni sto')missing.push(...deskValidation(element).map(error=>`Radni sto „${element.name||''}“: ${error.message}`));
 if(element.type==='Noćni ormarić')missing.push(...bedsideValidation(element).map(error=>`Noćni ormarić „${element.name||''}“: ${error.message}`));
 if(element.type==='TV komoda')missing.push(...tvValidation(element).map(error=>`TV komoda „${element.name||''}“: ${error.message}`));
 if(element.type==='Cipelarnik')missing.push(...shoeValidation(element).map(error=>`Cipelarnik „${element.name||''}“: ${error.message}`));
 if(element.type==='Biblioteka / poličar')missing.push(...bookcaseValidation(element).map(error=>`Biblioteka „${element.name||''}“: ${error.message}`));
 if(element.type==='Trpezarijski sto')missing.push(...diningTableValidation(element).map(error=>`Trpezarijski sto „${element.name||''}“: ${error.message}`));
 if(element.type==='Krevet')missing.push(...bedValidation(element).map(error=>`Krevet „${element.name||''}“: ${error.message}`));
 missing.push(...totalDepthValidation(element).map(error=>`${element.name||element.type}: ${error.message}`));
 for(const part of partsFor(element)){
  if(part.linear){
   const record=material(part.materialId),name=record?.name||'Letvica nije izabrana',key=`linear:${part.materialId}`;
   const price=quoteOptionalNumber(record?.linearPrice);
   const row=materialLines.get(key)||{id:key,name:`${name} — drvene letvice`,unit:'m',area:0,wasteArea:0,chargeableArea:0,unitPrice:price,amount:0,known:price!==null};
   row.area+=part.width*part.qty/1000;
   if(!row.known)missing.push(`Materijal „${name}“ nema cenu letvice po dužnom metru.`);
   materialLines.set(key,row);
   continue;
  }
  const area=quotePartArea(part);
  if(!area)continue;
  const record=quoteMaterialForPart(element,part),name=record?.name||part.material||'Materijal nije izabran',key=record?.id||name;
  const row=materialLines.get(key)||{id:key,name,area:0,wasteArea:0,chargeableArea:0,unitPrice:record?.price??null,amount:0,known:quoteEnteredPrice(record)};
  row.area+=area;
  if(!row.known)missing.push(`Materijal „${name}“ nema unetu cenu po m².`);
  materialLines.set(key,row);
 }
 for(const [key,row] of materialLines){
  row.wasteArea=row.unit==='m'?0:cuttingAllocations?.get(element.id)?.get(key)?.wasteArea||0;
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
function quoteSalePrices(elementCosts,settings,extraMissing=[],consumableTotal=0){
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
 const lines=elementCosts.map(row=>({name:row.element.name||row.element.type,amount:quoteMoney((row.materialTotal+row.hardwareTotal+(row.edgeTotal||0))*multiplier)}));
 if(consumableTotal>0)lines.push({name:'Potrošni materijal',amount:quoteMoney(consumableTotal*multiplier)});
 if(includeLabor&&laborCost>0)lines.push({name:'Izrada / rad',amount:quoteMoney(laborCost*multiplier)});
 const net=quoteMoney(lines.reduce((sum,line)=>sum+line.amount,0)),tax=quoteMoney(net*vat/100);
 return{ready:true,missing:[],laborCost,lines,net,vat:tax,total:quoteMoney(net+tax),markup,vatPercent:vat};
}
function quoteAllocateBoardCosts(elementCosts,cutting){
 for(const board of cutting.materials){
  if(!board.complete||!board.known||!board.purchasedArea)continue;
  const lines=elementCosts.flatMap(element=>element.materials.filter(line=>line.id===board.id));
  const area=lines.reduce((sum,line)=>sum+line.chargeableArea,0);
  if(!lines.length||Math.abs(area-board.purchasedArea)>1e-8*Math.max(1,board.purchasedArea)){
   cutting.missing.push(`Trošak ploča za „${board.name}“ nije moguće raspodeliti po elementima.`);
   continue;
  }
  const totalCents=Math.round(quoteMoney(board.purchasedArea*board.unitPrice)*100);
  let accumulatedArea=0,allocatedCents=0;
  lines.forEach((line,index)=>{
   accumulatedArea+=line.chargeableArea;
   const cumulativeCents=index===lines.length-1?totalCents:Math.round(totalCents*accumulatedArea/area);
   line.amount=(cumulativeCents-allocatedCents)/100;
   allocatedCents=cumulativeCents;
  });
 }
 for(const row of elementCosts){
  row.materialTotal=quoteMoney(row.materials.reduce((sum,line)=>sum+line.amount,0));
 }
}
function quoteBuildModel(record=project()){
 if(!record)return null;
 const settings=record.quote||{},projectElements=db.elements.filter(element=>element.projectId===record.id);
 const cutting=quoteCuttingCostModel(projectElements,record);
 const elements=projectElements.map(element=>quoteElementCosts(element,settings,cutting.byElement));
 const edging=quoteEdgeRows(projectElements,settings),consumables=quoteConsumables(settings);
 for(const row of elements)row.edgeTotal=quoteMoney(edging.rows.filter(item=>item.elementId===row.element.id).reduce((sum,item)=>sum+item.amount,0));
 quoteAllocateBoardCosts(elements,cutting);
 const consumableTotal=quoteMoney(consumables.rows.reduce((sum,row)=>sum+row.amount,0));
 const sale=quoteSalePrices(elements,settings,[...cutting.missing,...edging.missing,...consumables.missing],consumableTotal);
 return{
  record,settings,elements,sale,edging,consumables,consumableTotal,materialWaste:cutting.materials,
  materialTotal:quoteMoney(elements.reduce((sum,row)=>sum+row.materialTotal,0)),
  hardwareTotal:quoteMoney(elements.reduce((sum,row)=>sum+row.hardwareTotal,0)),
  edgeTotal:quoteMoney(elements.reduce((sum,row)=>sum+row.edgeTotal,0)),
  directTotal:quoteMoney(elements.reduce((sum,row)=>sum+row.materialTotal+row.hardwareTotal+row.edgeTotal,0)+consumableTotal)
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
function quoteBandRowMarkup(band){
 return `<tr data-quote-band="${esc(band.id)}"><td><input data-band-name aria-label="Naziv kant trake" value="${quoteInputValue(band.name)}" placeholder="Vrsta, debljina i dekor"></td><td><input data-band-price aria-label="Cena kant trake po metru" type="number" min="0" step="any" value="${quoteInputValue(band.price)}"></td><td><button type="button" data-remove-band>Ukloni</button></td></tr>`;
}
function quoteConsumableRowMarkup(item={}){
 return `<tr data-quote-consumable><td><input data-consumable-name aria-label="Naziv potrošnog materijala" value="${quoteInputValue(item.name)}"></td><td><input data-consumable-qty aria-label="Količina" type="number" min="0" step="any" value="${quoteInputValue(item.qty)}"></td><td><input data-consumable-unit aria-label="Jedinica" value="${quoteInputValue(item.unit)}" placeholder="kom, kg..."></td><td><input data-consumable-price aria-label="Cena po jedinici" type="number" min="0" step="any" value="${quoteInputValue(item.price)}"></td><td><button type="button" data-remove-consumable>Ukloni</button></td></tr>`;
}
function quoteExtrasMarkup(model){
 const settings=model.settings,bands=Array.isArray(settings.edgeBands)?settings.edgeBands:[],items=Array.isArray(settings.consumables)?settings.consumables:[],assignments=settings.edgeAssignments||{};
 const uniqueRows=[...new Map(model.edging.rows.map(row=>[row.key,row])).values()];
 const options=bands.map(band=>`<option value="${esc(band.id)}">${esc(band.name||'Bez naziva')}</option>`).join('');
 return `<h4>Vrste kant trake za projekat</h4><p class="quote-hint">Unesi naziv sa vrstom, debljinom i dekorom i cenu po metru. Obračun ne dodaje otpad.</p>
 <div class="quote-table-wrap"><table class="table"><thead><tr><th>Naziv</th><th>Cena (€ / m)</th><th></th></tr></thead><tbody id="quoteBands">${bands.map(quoteBandRowMarkup).join('')}</tbody></table></div><button type="button" id="quoteAddBand">Dodaj kant traku</button>
 <h4>Izbor trake po delu</h4><p class="quote-hint">Jedna traka važi za sve označene ivice istog dela. Dužina obuhvata količinu delova.</p><div class="quote-table-wrap"><table class="table"><thead><tr><th>Element</th><th>Deo</th><th>Kant traka</th></tr></thead><tbody>${uniqueRows.map(row=>`<tr><td>${esc(row.elementName)}</td><td>${esc(row.partName)}</td><td><select data-edge-assignment="${esc(row.key)}" data-selected-band="${esc(assignments[row.key]||'')}"><option value="">Izaberi traku</option>${options}</select></td></tr>`).join('')||'<tr><td colspan="3">Nema delova za kantovanje.</td></tr>'}</tbody></table></div>
 <h4>Potrošni materijal projekta</h4><p class="quote-hint">Unesi stvarnu količinu i cenu po jedinici. Stavke se posebno prikazuju u ponudi.</p><div class="quote-table-wrap"><table class="table"><thead><tr><th>Naziv</th><th>Količina</th><th>Jedinica</th><th>Cena (€ / jedinica)</th><th></th></tr></thead><tbody id="quoteConsumables">${items.map(quoteConsumableRowMarkup).join('')}</tbody></table></div><button type="button" id="quoteAddConsumable">Dodaj stavku</button>
 <label class="quote-toggle"><input type="checkbox" name="noConsumables" ${settings.noConsumables===true?'checked':''}> Potvrđujem da projekat nema troškova potrošnog materijala</label>`;
}
function quoteUpdateBandOptions(){
 const bands=[...document.querySelectorAll('#quoteBands [data-quote-band]')].map(row=>({id:row.dataset.quoteBand,name:row.querySelector('[data-band-name]').value}));
 document.querySelectorAll('#quoteExtrasFields [data-edge-assignment]').forEach(select=>{
  const selected=select.value||select.dataset.selectedBand||'';
  select.innerHTML='<option value="">Izaberi traku</option>'+bands.map(band=>`<option value="${esc(band.id)}">${esc(band.name||'Bez naziva')}</option>`).join('');
  select.value=bands.some(band=>band.id===selected)?selected:'';
  select.dataset.selectedBand=select.value;
 });
}
function quoteInitExtras(){
 const box=$('#quoteExtrasFields');
 const updateConsumableConfirmation=()=>{
  const checkbox=box.querySelector('[name="noConsumables"]');
  checkbox.disabled=!!box.querySelector('[data-quote-consumable]');
  if(checkbox.disabled)checkbox.checked=false;
 };
 quoteUpdateBandOptions();
 updateConsumableConfirmation();
 box.oninput=event=>{if(event.target.matches('[data-band-name]'))quoteUpdateBandOptions()};
 box.onchange=event=>{if(event.target.matches('[data-edge-assignment]'))event.target.dataset.selectedBand=event.target.value};
 box.onclick=event=>{
  if(event.target.id==='quoteAddBand'){
   $('#quoteBands').insertAdjacentHTML('beforeend',quoteBandRowMarkup({id:uid(),name:'',price:''}));
   quoteUpdateBandOptions();
  }else if(event.target.matches('[data-remove-band]')){
   event.target.closest('tr').remove();quoteUpdateBandOptions();
  }else if(event.target.id==='quoteAddConsumable'){
   $('#quoteConsumables').insertAdjacentHTML('beforeend',quoteConsumableRowMarkup());
   updateConsumableConfirmation();
  }else if(event.target.matches('[data-remove-consumable]')){
   event.target.closest('tr').remove();updateConsumableConfirmation();
  }
 };
}
function quoteReadExtras(form,old){
 const edgeBands=[...form.querySelectorAll('[data-quote-band]')].map(row=>({id:row.dataset.quoteBand,name:row.querySelector('[data-band-name]').value.trim(),price:quoteOptionalNumber(row.querySelector('[data-band-price]').value)}));
 const edgeAssignments={...(old.edgeAssignments||{})};
 form.querySelectorAll('[data-edge-assignment]').forEach(select=>{edgeAssignments[select.dataset.edgeAssignment]=select.value});
 const consumables=[...form.querySelectorAll('[data-quote-consumable]')].map(row=>({name:row.querySelector('[data-consumable-name]').value.trim(),qty:quoteOptionalNumber(row.querySelector('[data-consumable-qty]').value),unit:row.querySelector('[data-consumable-unit]').value.trim(),price:quoteOptionalNumber(row.querySelector('[data-consumable-price]').value)}));
 return{edgeBands,edgeAssignments,consumables,noConsumables:form.elements.noConsumables.checked};
}
function quoteCostingMarkup(model){
 const rows=model.elements.map(row=>{
  const warnings=row.missing.length?`<ul class="quote-warnings">${row.missing.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>`:'';
  return `<tr><td><strong>${esc(row.element.name||row.element.type)}</strong><small>${row.element.width} × ${row.element.height} × ${row.element.depth} mm</small></td><td>${quoteFormatMoney(row.materialTotal)}</td><td>${quoteFormatMoney(row.hardwareTotal)}</td><td>${quoteFormatMoney(row.edgeTotal)}</td><td>${quoteFormatMoney(row.materialTotal+row.hardwareTotal+row.edgeTotal)}</td></tr>${warnings?`<tr><td colspan="5">${warnings}</td></tr>`:''}`;
 }).join('');
 const materialDetails=model.elements.flatMap(row=>row.materials.map(item=>{const unit=item.unit==='m'?'m':'m²';return `<tr><td>${esc(row.element.name||row.element.type)}</td><td>${esc(item.name)}</td><td>${item.area.toFixed(3)} ${unit}</td><td>${item.unit==='m'?'—':`${item.wasteArea.toFixed(3)} m²`}</td><td>${item.chargeableArea.toFixed(3)} ${unit}</td><td>${item.known?`${quoteFormatMoney(item.unitPrice)} / ${unit}`:'Nije uneta'}</td><td>${item.known?quoteFormatMoney(item.amount):'—'}</td></tr>`})).join('');
 const wasteDetails=model.materialWaste.map(item=>`<tr><td>${esc(item.name)}</td><td>${item.sheetCount}</td><td>${item.trimMm} mm</td><td>${item.partArea.toFixed(3)} m²</td><td>${item.complete?`${item.purchasedArea.toFixed(3)} m²`:'Nepotpun plan'}</td><td>${item.complete?`${item.trimArea.toFixed(3)} m²`:'—'}</td><td>${item.complete?`${item.wasteArea.toFixed(3)} m²`:'—'}</td><td>${item.known?`${quoteFormatMoney(item.unitPrice)} / m²`:'Nije uneta'}</td><td>${item.wasteAmount===null?'—':quoteFormatMoney(item.wasteAmount)}</td></tr>`).join('');
 const wasteSummary=model.materialWaste.length
  ?`<details class="quote-details"><summary>Otpad krojenja po materijalu (uključen u cenu celih ploča)</summary><div class="quote-table-wrap"><table class="table"><thead><tr><th>Materijal</th><th>Ploče</th><th>Obrezivanje po ivici</th><th>Površina delova</th><th>Kupljeno</th><th>Obrezano</th><th>Otpad ukupno</th><th>Cena</th><th>Trošak otpada</th></tr></thead><tbody>${wasteDetails}</tbody></table></div><p class="quote-hint">Otpad obuhvata obrezane ivice, širinu reza i preostale komade. Cena otpada je uključena u obračun kupljenih celih ploča.</p></details>`
  :'';
 const hardwareDetails=model.elements.flatMap(row=>row.hardware.map(item=>`<tr><td>${esc(row.element.name||row.element.type)}</td><td>${esc(item.name)}</td><td>${item.qty} ${esc(item.unit)}</td><td>${item.known?`${quoteFormatMoney(item.price)} / ${esc(item.unit)}`:'Nije uneta'}</td><td>${item.known?quoteFormatMoney(item.amount):'—'}</td></tr>`)).join('');
 const edgeDetails=model.edging.rows.map(item=>`<tr><td>${esc(item.elementName)}</td><td>${esc(item.partName)}</td><td>${item.length.toFixed(3)} m</td><td>${item.band?esc(item.band.name):'Nije izabrana'}</td><td>${item.known?quoteFormatMoney(item.amount):'—'}</td></tr>`).join('');
 const consumableDetails=model.consumables.rows.map(item=>`<tr><td>${esc(item.name)}</td><td>${item.qty===null?'—':item.qty} ${esc(item.unit)}</td><td>${item.known?quoteFormatMoney(item.price):'—'}</td><td>${item.known?quoteFormatMoney(item.amount):'—'}</td></tr>`).join('');
 return `<section class="quote-section"><h3>Poznati direktni troškovi po elementu</h3><div class="quote-table-wrap"><table class="table"><thead><tr><th>Element</th><th>Poznati materijali</th><th>Poznati okovi</th><th>Poznate kant trake</th><th>Poznat trošak</th></tr></thead><tbody>${rows||'<tr><td colspan="5">Projekat nema elemenata.</td></tr>'}</tbody><tfoot><tr><th>Elementi ukupno</th><th>${quoteFormatMoney(model.materialTotal)}</th><th>${quoteFormatMoney(model.hardwareTotal)}</th><th>${quoteFormatMoney(model.edgeTotal)}</th><th>${quoteFormatMoney(model.directTotal-model.consumableTotal)}</th></tr><tr><th colspan="4">Potrošni materijal projekta</th><th>${quoteFormatMoney(model.consumableTotal)}</th></tr><tr><th colspan="4">Poznato ukupno</th><th>${quoteFormatMoney(model.directTotal)}</th></tr></tfoot></table></div>
 <details class="quote-details"><summary>Detaljan obračun materijala i okova</summary>
 <h4>Materijali i dodeljeni otpad</h4><div class="quote-table-wrap"><table class="table"><thead><tr><th>Element</th><th>Materijal</th><th>Količina delova</th><th>Dodeljen otpad</th><th>Obračunska količina</th><th>Jedinična cena</th><th>Trošak</th></tr></thead><tbody>${materialDetails||'<tr><td colspan="7">Nema obračunatih delova.</td></tr>'}</tbody></table></div>
 ${model.elements.some(row=>row.materials.some(item=>item.unit==='m'))?'<p class="quote-hint">Drvene letvice se obračunavaju po zbiru krojnih dužina, bez dodatka za rez i otpad. Po potrebi ih unesite u potrošni materijal.</p>':''}
 <h4>Odabrani okovi</h4><div class="quote-table-wrap"><table class="table"><thead><tr><th>Element</th><th>Artikal</th><th>Količina</th><th>Jedinična cena</th><th>Trošak</th></tr></thead><tbody>${hardwareDetails||'<tr><td colspan="5">Nema okova.</td></tr>'}</tbody></table></div>
 <h4>Kant trake po delu</h4><div class="quote-table-wrap"><table class="table"><thead><tr><th>Element</th><th>Deo</th><th>Dužina</th><th>Traka</th><th>Trošak</th></tr></thead><tbody>${edgeDetails||'<tr><td colspan="5">Nema kantovanja.</td></tr>'}</tbody></table></div>
 <h4>Potrošni materijal</h4><div class="quote-table-wrap"><table class="table"><thead><tr><th>Naziv</th><th>Količina</th><th>Cena po jedinici</th><th>Trošak</th></tr></thead><tbody>${consumableDetails||'<tr><td colspan="4">Nema unetih stavki.</td></tr>'}</tbody></table></div></details>
 ${wasteSummary}<p class="quote-hint">Materijal obuhvata cele ploče. Kant traka se obračunava prema dužini označenih ivica bez dodatka za otpad.</p></section>`;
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
 $('#quoteExtrasFields').innerHTML=quoteExtrasMarkup(model);
 quoteInitExtras();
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
  ...record.quote,...quoteReadExtras(form,record.quote||{}),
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
 <p class="fineprint">Materijal je obračunat prema celim pločama potrebnim za optimizovano krojenje; kant traka prema dužini označenih ivica, bez dodatka za otpad.</p><script>window.onload=()=>window.print()<\/script></body></html>`);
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
