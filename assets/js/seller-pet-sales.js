import { supabase, isSupabaseConfigured } from "./supabaseClient.js";
import { EMAILJS_SERVICE_ID, EMAILJS_ORDER_TEMPLATE_ID } from "./config.js";
import { getPortugueseItemName, normalizeSearchText } from "./catalog.js";

const requestButton=document.querySelector(".request-pet-button");
if(requestButton&&isSupabaseConfigured){
 const trigger=document.createElement("button");
 trigger.type="button";trigger.className="sell-pet-entry";trigger.textContent="💚 Quer vender seu pet? Confira sua oferta";
 const intro=document.querySelector(".intro");
 if(intro)intro.insertAdjacentElement("afterend",trigger);else requestButton.insertAdjacentElement("afterend",trigger);
 const money=v=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(v)||0);
 const node=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
 const ELVEBREDD_API="https://elvebredd-value-api.vercel.app";
 const ELVEBREDD_BACKUP="https://raw.githubusercontent.com/Ricky-Koe-1776/elvebredd-value-api/main/data/values.json";
 const IMAGE_REFERENCES="data/adoptme-pet-image-references.json";
 const VARIATIONS=[
  {value:"Normal",label:"Normal (sem poção)"},{value:"R",label:"Ride (R)"},{value:"F",label:"Fly (F)"},{value:"FR",label:"Fly Ride (FR)"},
  {value:"N",label:"Neon"},{value:"NR",label:"Neon Ride (NR)"},{value:"NF",label:"Neon Fly (NF)"},{value:"NFR",label:"Neon Fly Ride (NFR)"},
  {value:"M",label:"Mega Neon"},{value:"MR",label:"Mega Ride (MR)"},{value:"MF",label:"Mega Fly (MF)"},{value:"MFR",label:"Mega Fly Ride (MFR)"}
 ];
 const EXTRA_ALIASES={"camel":["camelo","animal do deserto"],"arctic fox":["raposa do artico"],"fennec fox":["raposa do deserto"],"red fox":["raposa vermelha"]};
 const EXTRA_TRANSLATIONS={"camel":"Camelo"};
 let user=null,petList=[],imageMap=new Map(),valueSource="unavailable",activeItems=[],manualOnly=false;
 const normalize=value=>normalizeSearchText(value).replace(/[^a-z0-9]+/g," ").trim();
 const compact=value=>normalize(value).replace(/\s+/g,"");
 function variationParts(variation){
  const code=String(variation||"").trim().toUpperCase().replace(/\s+/g,"");let age="default",potion="nopotion";
  if(!code||code==="NORMAL")return {age,potion};
  if(code==="M"||code.startsWith("M"))age="mega";else if(code==="N"||code.startsWith("N"))age="neon";
  if(code.includes("FR"))potion="fly_ride";else if(code.endsWith("R"))potion="ride";else if(code.endsWith("F"))potion="fly";
  return {age,potion};
 }
 function elveValue(pet,variation){
  if(valueSource!=="api"&&valueSource!=="backup")return null;
  const parts=variationParts(variation),values=pet?.values||{};
  const raw=values?.[parts.age]?.[parts.potion]??(parts.potion==="nopotion"?(values?.[parts.age]?.base??pet?.value):null);
  if(raw===null||raw===undefined||raw==="")return null;
  const number=Number(raw);return Number.isFinite(number)&&number>0?Math.round(number*100)/100:null;
 }
 function portugueseName(pet){
  const official=String(pet?.name||"");
  return getPortugueseItemName(official)||EXTRA_TRANSLATIONS[normalize(official)]||(normalize(official).includes("fox")?"Raposa":"");
 }
 function aliasesFor(pet){
  const name=normalize(pet?.name||""),aliases=[...(EXTRA_ALIASES[name]||[])];
  if(name.includes("fox")&&!aliases.includes("raposa"))aliases.push("raposa");
  return aliases.map(normalize);
 }
 function editDistance(a,b){
  const left=compact(a),right=compact(b);
  let prev=Array.from({length:right.length+1},(_,i)=>i);
  for(let i=1;i<=left.length;i++){
   const next=[i];
   for(let j=1;j<=right.length;j++)next[j]=Math.min(next[j-1]+1,prev[j]+1,prev[j-1]+(left[i-1]===right[j-1]?0:1));
   prev=next;
  }
  return prev[right.length];
 }
 function searchScore(query,text){
  if(!text)return 0;
  const q=normalize(query),qc=compact(q),t=normalize(text),tc=compact(t);
  if(!qc||!tc)return 0;
  if(qc===tc)return 1200;
  if(tc.startsWith(qc))return 1050;
  if(tc.includes(qc))return 950+qc.length;
  const distance=editDistance(qc,tc),ratio=1-distance/Math.max(qc.length,tc.length);
  const allowed=Math.max(1,Math.floor(Math.min(qc.length,tc.length)*0.22));
  if(distance<=allowed&&ratio>=0.78)return Math.round(700+ratio*200);
  const qt=q.split(" ").filter(Boolean),tt=t.split(" ").filter(Boolean);
  const scores=qt.map(token=>{
   let best=0;
   for(const candidate of tt){
    const d=editDistance(token,candidate),r=1-d/Math.max(token.length,candidate.length);
    if(d<=Math.max(1,Math.floor(Math.min(token.length,candidate.length)*0.22))&&r>=0.78)best=Math.max(best,Math.round(700+r*200));
   }
   return best;
  });
  return scores.length&&scores.every(score=>score>0)?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length):0;
 }
 function findPets(query){
  const q=normalize(query);if(q.length<2)return [];
  const variationWords=new Set(["neon","mega","fly","ride","normal"]);
  const nameQuery=q.split(" ").filter(word=>!variationWords.has(word)).join(" ");
  const effective=nameQuery||q;
  const singular=effective.endsWith("s")?effective.slice(0,-1):effective;
  const ranked=petList.map(pet=>{
   const names=[normalize(pet.name),normalize(portugueseName(pet)),...aliasesFor(pet)];
   return {pet,score:Math.max(0,...names.flatMap(name=>[searchScore(effective,name),searchScore(singular,name)]))};
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||String(a.pet.name).localeCompare(String(b.pet.name),"en"));
  const bestScore=ranked[0]?.score||0;
  return ranked.filter(x=>x.score===bestScore).slice(0,20).map(x=>x.pet);
 }
 async function loadPetSources(){
  const [valuesResult,imagesResult]=await Promise.allSettled([
   fetch(ELVEBREDD_API+"/api/pets",{cache:"no-store"}).then(async response=>{if(!response.ok)throw new Error("API de valores HTTP "+response.status);return response.json();}),
   fetch(IMAGE_REFERENCES,{cache:"force-cache"}).then(async response=>{if(!response.ok)throw new Error("Catálogo de imagens HTTP "+response.status);return response.json();})
  ]);
  if(imagesResult.status==="fulfilled"){
   const refs=Array.isArray(imagesResult.value?.items)?imagesResult.value.items:[];
   imageMap=new Map(refs.map(item=>[normalize(item.name),item.url]));
  }
  if(valuesResult.status==="fulfilled"){
   const data=valuesResult.value,list=Array.isArray(data)?data:data.items;
   if(Array.isArray(list)&&list.length){petList=list.filter(item=>item&&typeof item.name==="string"&&(!item.type||item.type==="pets"));valueSource="api";return;}
  }
  try{
   const response=await fetch(ELVEBREDD_BACKUP,{cache:"no-store"});
   if(!response.ok)throw new Error("Backup de valores HTTP "+response.status);
   const data=await response.json();if(!Array.isArray(data.items))throw new Error("Formato do backup inválido.");
   petList=data.items.filter(item=>item&&typeof item.name==="string"&&item.type==="pets");valueSource="backup";
  }catch(error){petList=[];valueSource="unavailable";throw new Error("Não foi possível carregar a lista de pets: "+error.message);}
 }
 function variationSelect(selected,onChange){
  const select=document.createElement("select");select.className="seller-eval-variation";
  for(const item of VARIATIONS){const option=document.createElement("option");option.value=item.value;option.textContent=item.label;select.append(option);}
  select.value=selected||"Normal";select.addEventListener("change",()=>onChange(select.value));return select;
 }
 function petImage(name,alt){
  const img=node("img","seller-eval-pet-image");img.alt=alt||name;
  const src=imageMap.get(normalize(name));if(src)img.src=src;else img.hidden=true;
  img.addEventListener("error",()=>{img.hidden=true;});return img;
 }
 function itemSummary(item){
  const translation=item.translation?" ("+item.translation+")":"";
  const price=item.elve_unit_value===null?"valor sob avaliação":money(item.elve_unit_value)+" por unidade";
  const subtotal=item.elve_unit_value===null?"sem oferta automática":money(item.elve_unit_value*item.quantity);
  return item.pet_name+translation+" · "+item.variation+" · "+item.quantity+"x · Valor da loja: "+price+" · Subtotal: "+subtotal;
 }
 async function notifySeller(row){
  if(!window.emailjs)return Promise.resolve();
  return window.emailjs.send(EMAILJS_SERVICE_ID,EMAILJS_ORDER_TEMPLATE_ID,{
   to_email:"raquelgata780@gmail.com",order_code:"Avaliação de pet "+row.id.slice(0,8),order_id:row.id,
   customer_name:row.customer_name,customer_email:row.customer_email,roblox_nick:row.roblox_nick,
   pet_name:row.pet_name,pet_variation:"Inventário",pet_price:row.offer_total?money(row.offer_total):"Valor sob avaliação",
   order_total:row.offer_total?money(row.offer_total):"Aguardando avaliação",order_date:new Date().toLocaleString("pt-BR"),
   order_items:row.description||"Inventário enviado para avaliação.",
   message:"Nova avaliação de inventário recebida. Confira a foto, a lista e os valores no painel administrativo."
  });
 }
 async function loadMine(target){
  if(!user){target.replaceChildren(node("p","sell-pet-muted","Entre com Google para acompanhar suas avaliações enviadas."));return;}
  const {data,error}=await supabase.from("seller_pet_offers").select("*").eq("user_id",user.id).order("created_at",{ascending:false});
  target.replaceChildren();
  if(error){target.append(node("p","sell-pet-muted","Não foi possível carregar suas avaliações: "+error.message));return;}
  if(!data?.length){target.append(node("p","sell-pet-muted","Você ainda não enviou pets para avaliação."));return;}
  const labels={pending:"Aguardando conferência da loja",offer_made:"Você recebeu uma proposta da loja",countered:"Sua contraproposta foi enviada",accepted:"Proposta aceita! Vamos combinar a entrega",declined:"Avaliação encerrada",completed:"Pet recebido pela loja · Obrigada!"};
  for(const row of data){
   const card=node("article","sell-pet-card");card.append(node("strong",""," "+(row.pet_name||"Inventário")),node("p","sell-pet-status",labels[row.status]||row.status));
   if(Number(row.offer_total)>0)card.append(node("p","sell-pet-offer","Oferta estimada da loja: "+money(row.offer_total)));
   if(row.manual_review)card.append(node("p","sell-pet-muted","Um ou mais itens estão sob avaliação manual. A loja conferirá a foto antes de decidir."));
   if(Array.isArray(row.pet_items)&&row.pet_items.length){const details=node("ul","seller-eval-history-items");for(const item of row.pet_items)details.append(node("li","",itemSummary(item)));card.append(details);}
   if(row.status==="offer_made"){
    card.append(node("p","sell-pet-offer","A Raky Pets oferece "+money(row.seller_offer)+(row.seller_message?" · "+row.seller_message:"")));
    const actions=node("div","sell-pet-actions"),accept=node("button","","Aceitar proposta"),counter=node("button","secondary-action","Fazer contraproposta"),decline=node("button","secondary-action","Recusar");
    accept.type=counter.type=decline.type="button";accept.addEventListener("click",()=>respond(row.id,"accept",null,accept));decline.addEventListener("click",()=>respond(row.id,"reject",null,decline));
    counter.addEventListener("click",()=>{const value=prompt("Qual valor você gostaria de receber? (R$)");if(value===null)return;const amount=Number(value.replace(",","."));if(!Number.isFinite(amount)||amount<=0){alert("Informe um valor válido.");return;}respond(row.id,"counter",amount,counter);});
    actions.append(accept,counter,decline);card.append(actions);
   }
   if(row.status==="countered")card.append(node("p","sell-pet-muted","Sua contraproposta: "+money(row.customer_counter)+". A loja vai avaliar."));
   if(row.status==="accepted")card.append(node("p","sell-pet-muted","Sua proposta foi aceita. Entre em contato pelo WhatsApp para combinar a entrega."));
   target.append(card);
  }
 }
 async function respond(id,response,amount,button){
  button.disabled=true;const {error}=await supabase.rpc("respond_to_seller_pet_offer",{p_offer_id:id,p_response:response,p_counter_price:amount});
  if(error){alert("Não foi possível registrar sua resposta: "+error.message);button.disabled=false;return;}openPanel();
 }
 async function openPanel(){
  document.querySelector("#sell-pet-overlay")?.remove();activeItems=[];manualOnly=false;
  const overlay=node("div","purchase-overlay");overlay.id="sell-pet-overlay";
  const panel=node("section","purchase-panel sell-pet-panel");panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");
  const close=node("button","purchase-close","✕");close.type="button";close.addEventListener("click",()=>overlay.remove());
  panel.append(close,node("h2","seller-eval-heading","Saiba o valor do seu pet instantaneamente"),node("p","sell-pet-intro","Digite seu nick do Roblox, escolha seus pets e descubra sua oferta na hora."));
  panel.append(node("p","seller-eval-disclaimer","Você vê uma estimativa da oferta da loja. A equipe confere as informações e pode aceitar, recusar ou fazer uma contraproposta. Não há pagamento automático ou prazo garantido."));
    const form=document.createElement("form");form.className="purchase-form seller-eval-form";
  const field=(labelText,name,type="text",required=true)=>{const label=node("label","",labelText),input=document.createElement("input");input.name=name;input.type=type;input.required=required;label.append(input);form.append(label);return input;};
  const nick=field("Seu nick do Roblox","roblox_nick");nick.value=String(user?.user_metadata?.roblox_nick||"");nick.maxLength=40;nick.placeholder="Digite seu nick para começar";
  const builder=node("section","seller-eval-builder"),searchLabel=node("label","seller-eval-search-label","Buscar pet");
  const searchInput=document.createElement("input");searchInput.type="search";searchInput.placeholder="Ex.: camelo, raposa, Camel, Red Fox...";searchInput.autocomplete="off";searchLabel.append(searchInput);
  const variationLabel=node("label","seller-eval-search-variation","Variação para adicionar"),searchVariation=variationSelect("Normal",()=>{});
  variationLabel.append(searchVariation);
  const sourceStatus=node("p","seller-eval-source-status","Preparando os valores da loja..."),suggestions=node("div","seller-eval-suggestions");
  const itemsTitle=node("h3","seller-eval-section-title","Pets adicionados"),itemsList=node("div","seller-eval-items");
  const manualButton=node("button","seller-eval-manual-button","Não sei o nome");manualButton.type="button";
  const backButton=node("button","secondary-action seller-eval-back-button","Voltar à lista");backButton.type="button";backButton.hidden=true;
  builder.append(searchLabel,variationLabel,sourceStatus,suggestions,manualButton,backButton,itemsTitle,itemsList);
  const photoLabel=node("label","seller-eval-photo-label","Foto do inventário (opcional para pets identificados)"),photo=document.createElement("input");
  photo.type="file";photo.accept="image/jpeg,image/png,image/webp";photoLabel.append(photo);
  const photoHint=node("p","sell-pet-muted","Se quiser, anexe uma foto para ajudar na conferência. Para “Não sei o nome”, a foto é necessária.");
  const notesLabel=node("label","seller-eval-notes-label","Observações (opcional)"),notes=document.createElement("textarea");notes.rows=2;notes.maxLength=500;notes.placeholder="Algum detalhe que a loja precisa saber?";notesLabel.append(notes);
  const summary=node("aside","seller-eval-summary"),summaryTitle=node("strong","","Total estimado da oferta"),total=node("span","seller-eval-total","—");
  const summaryNote=node("small","seller-eval-summary-note","Itens sem valor confiável ficam sob avaliação manual e não entram na soma automática.");
  summary.append(summaryTitle,total,summaryNote);
  const send=node("button","seller-eval-submit","Enviar para avaliação");send.type="submit";
  const loginHint=node("p","sell-pet-muted","Para enviar sua oferta, entre com Google. Você pode montar sua lista antes.");
  const loginButton=node("button","secondary-action","Entrar com Google");loginButton.type="button";loginButton.addEventListener("click",()=>{const login=document.querySelector(".account-login-button")||document.querySelector(".account-button");login?.click();});
  const notice=node("p","purchase-notice");form.append(nick.closest("label"),builder,summary,photoLabel,photoHint,notesLabel,loginHint,loginButton,send,notice);
  panel.append(form,node("h3","sell-pet-section-title","Minhas avaliações"));const mine=node("div","sell-pet-list");panel.append(mine);
  function recalc(){
   const known=activeItems.filter(item=>item.elve_unit_value!==null),sumCents=known.reduce((acc,item)=>acc+Math.round(item.elve_unit_value*100)*item.quantity,0),sum=sumCents/100;
   total.textContent=known.length?money(sum):"Sob avaliação";
   const hasManual=manualOnly||activeItems.some(item=>item.elve_unit_value===null);
   summaryNote.textContent=hasManual?"A soma considera somente itens com valor disponível. Os demais serão conferidos manualmente pela loja.":"A oferta é uma estimativa inicial; a loja ainda fará a conferência antes de decidir.";
   photo.required=manualOnly;loginHint.hidden=Boolean(user);loginButton.hidden=Boolean(user);send.disabled=!(nick.value.trim().length>=2&&(manualOnly?photo.files?.length:activeItems.length>0)&&Boolean(user));
  }
  function renderItems(){
   itemsList.replaceChildren();
   if(manualOnly){itemsList.append(node("p","sell-pet-muted","Avaliação manual: a loja identificará os pets pela foto do inventário."));recalc();return;}
   if(!activeItems.length){itemsList.append(node("p","sell-pet-muted","Nenhum pet adicionado ainda."));recalc();return;}
   activeItems.forEach((item,index)=>{
    const card=node("article","seller-eval-item"),top=node("div","seller-eval-item-top");top.append(petImage(item.pet_name,item.pet_name));
    const title=node("strong","",item.pet_name+(item.translation?" · "+item.translation:"")),remove=node("button","seller-eval-remove","Remover");
    remove.type="button";remove.addEventListener("click",()=>{activeItems.splice(index,1);renderItems();});
    const nameWrap=node("div","seller-eval-item-name");nameWrap.append(title,node("small","",item.elve_unit_value===null?"Valor sob avaliação":"Valor da loja: "+money(item.elve_unit_value)+" por unidade"));
    top.append(nameWrap,remove);card.append(top);
    const controls=node("div","seller-eval-item-controls");
    const variation=variationSelect(item.variation,next=>{item.variation=next;item.elve_unit_value=elveValue(item.source_pet,next);renderItems();});
    const qtyLabel=node("label","","Quantidade"),qty=document.createElement("input");qty.type="number";qty.min="1";qty.max="999";qty.step="1";qty.value=String(item.quantity);
    qtyLabel.append(qty);
    const subtotal=node("strong","seller-eval-item-subtotal",item.elve_unit_value===null?"Sob avaliação":money(Math.round(item.elve_unit_value*100)*item.quantity/100));
    qty.addEventListener("input",()=>{const raw=Number(qty.value);if(Number.isInteger(raw)&&raw>=1&&raw<=999){item.quantity=raw;subtotal.textContent=item.elve_unit_value===null?"Sob avaliação":money(Math.round(item.elve_unit_value*100)*raw/100);recalc();}});
    qty.addEventListener("change",()=>{const n=Math.floor(Number(qty.value));item.quantity=Number.isFinite(n)?Math.max(1,Math.min(999,n)):1;qty.value=String(item.quantity);subtotal.textContent=item.elve_unit_value===null?"Sob avaliação":money(Math.round(item.elve_unit_value*100)*item.quantity/100);recalc();});
    controls.append(variation,qtyLabel,subtotal);card.append(controls);itemsList.append(card);
   });
   recalc();
  }
  function renderSuggestions(){
   suggestions.replaceChildren();
   const queryWords=normalize(searchInput.value).split(" ").filter(Boolean);
   const wantsMega=queryWords.includes("mega"),wantsNeon=queryWords.includes("neon");
   const wantsFly=queryWords.includes("fly"),wantsRide=queryWords.includes("ride");
   const requestedVariation=wantsMega?(wantsFly&&wantsRide?"MFR":wantsFly?"MF":wantsRide?"MR":"M"):
    wantsNeon?(wantsFly&&wantsRide?"NFR":wantsFly?"NF":wantsRide?"NR":"N"):
    wantsFly&&wantsRide?"FR":wantsFly?"F":wantsRide?"R":queryWords.includes("normal")?"Normal":null;
   if(requestedVariation)searchVariation.value=requestedVariation;
   const matches=findPets(searchInput.value);
   if(!searchInput.value.trim()){suggestions.append(node("p","sell-pet-muted","Comece digitando o nome em português ou inglês."));return;}
   if(!matches.length){suggestions.append(node("p","sell-pet-muted","Nenhum pet encontrado. Você pode usar “Não sei o nome” e enviar a foto para avaliação manual."));return;}
   for(const pet of matches){
    const translation=portugueseName(pet),value=elveValue(pet,searchVariation.value),card=node("article","seller-eval-suggestion");
    card.append(petImage(pet.name,pet.name));const info=node("div","seller-eval-suggestion-info");info.append(node("strong","",pet.name));
    if(translation)info.append(node("small","",translation));
    info.append(node("span","seller-eval-suggestion-value",value===null?"Valor sob avaliação":"Oferta da loja: "+money(value)));
    const add=node("button","seller-eval-add","Adicionar");add.type="button";
    add.addEventListener("click",()=>{
     if(activeItems.length>=100){notice.textContent="Você pode adicionar até 100 itens diferentes por avaliação.";return;}
     activeItems.push({id:crypto.randomUUID(),pet_name:pet.name,translation,variation:searchVariation.value,quantity:1,elve_unit_value:value,source_pet:pet});
     searchInput.value="";suggestions.replaceChildren();renderItems();
    });
    info.append(add);card.append(info);suggestions.append(card);
   }
  }
  function setManualMode(){
   manualOnly=true;activeItems=[];searchLabel.hidden=true;variationLabel.hidden=true;sourceStatus.hidden=true;suggestions.hidden=true;itemsTitle.hidden=true;
   itemsList.replaceChildren();manualButton.hidden=true;backButton.hidden=false;
   itemsList.append(node("p","sell-pet-muted","Você enviará somente a foto do inventário para a loja identificar os pets manualmente."));recalc();
  }
  function leaveManualMode(){
   manualOnly=false;searchLabel.hidden=false;variationLabel.hidden=false;sourceStatus.hidden=false;suggestions.hidden=false;itemsTitle.hidden=false;
   manualButton.hidden=false;backButton.hidden=true;renderItems();renderSuggestions();
  }
  manualButton.addEventListener("click",setManualMode);backButton.addEventListener("click",leaveManualMode);
  searchInput.addEventListener("input",renderSuggestions);searchVariation.addEventListener("change",renderSuggestions);photo.addEventListener("change",recalc);nick.addEventListener("input",recalc);
  supabase.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;nick.value=String(user?.user_metadata?.roblox_nick||nick.value||"");loginHint.hidden=Boolean(user);loginButton.hidden=Boolean(user);recalc();});
  supabase.auth.getSession().then(({data})=>{user=data.session?.user||null;nick.value=String(user?.user_metadata?.roblox_nick||nick.value||"");loginHint.hidden=Boolean(user);loginButton.hidden=Boolean(user);recalc();});
  
  form.addEventListener("submit",async event=>{
   event.preventDefault();const file=photo.files?.[0];
   if(manualOnly&&!file){notice.textContent="Anexe uma foto do inventário para a avaliação manual.";return;}
   if(file&&(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024)){notice.textContent="Use JPG, PNG ou WEBP de até 5 MB.";return;}
   if(!user){notice.textContent="Entre com Google para enviar sua oferta.";return;}
   if(nick.value.trim().length<2){notice.textContent="Digite seu nick do Roblox.";nick.focus();return;}
   if(!manualOnly&&!activeItems.length){notice.textContent="Adicione pelo menos um pet ou escolha “Não sei o nome” para avaliação manual.";return;}
   send.disabled=true;send.textContent="Enviando...";
   const path=file?user.id+"/"+crypto.randomUUID()+"."+({"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[file.type]):null;
   try{
    if(file){const {error:uploadError}=await supabase.storage.from("order-request-images").upload(path,file,{contentType:file.type,upsert:false});if(uploadError)throw uploadError;}
    const items=manualOnly?[]:activeItems.map(item=>({
     pet_name:item.pet_name,translation:item.translation||null,variation:item.variation,quantity:item.quantity,
     elve_unit_value:item.elve_unit_value,offer_unit_value:item.elve_unit_value,
     subtotal:item.elve_unit_value===null?null:Math.round(item.elve_unit_value*100)*item.quantity/100,
     valuation_status:item.elve_unit_value===null?"manual":"elve"
    }));
    const known=items.filter(item=>item.offer_unit_value!==null),totalCents=known.reduce((sum,item)=>sum+Math.round(item.offer_unit_value*100)*item.quantity,0);
    const offerTotal=known.length?totalCents/100:null;
    const manualReview=manualOnly||items.some(item=>item.valuation_status==="manual")||valueSource==="unavailable";
    const detailLines=manualOnly?["Avaliação manual: cliente não soube identificar os pets."]:items.map(itemSummary);
    detailLines.unshift("Oferta estimada da loja: "+(offerTotal===null?"sob avaliação":money(offerTotal)));
    if(manualReview)detailLines.push("Atenção: há itens sem valor confiável; conferir manualmente.");
    if(notes.value.trim())detailLines.push("Observações: "+notes.value.trim());
    const description=detailLines.join("\n").slice(0,12000);
    const row={
     user_id:user.id,customer_name:String(user.user_metadata?.full_name||user.user_metadata?.name||nick.value.trim()).slice(0,100),customer_email:user.email,roblox_nick:nick.value.trim(),
     pet_name:manualOnly?"Inventário para avaliação manual":"Inventário com "+items.length+" pets",
     pet_variation:null,description,image_path:path,asking_price:null,pet_items:items,
     elve_total:offerTotal,offer_total:offerTotal,manual_review:manualReview,
     elve_source:valueSource==="api"?"elvebredd-value-api":valueSource==="backup"?"github-backup-values":"unavailable",
     valuation_checked_at:valueSource==="api"||valueSource==="backup"?new Date().toISOString():null
    };
    const {data,error}=await supabase.from("seller_pet_offers").insert(row).select("*").single();
    if(error){if(path)await supabase.storage.from("order-request-images").remove([path]);throw error;}
    try{await notifySeller(data);}catch(mailError){console.warn("Aviso por e-mail não enviado:",mailError);}
    form.reset();activeItems=[];nick.value=String(user.user_metadata?.roblox_nick||"");if(manualOnly)leaveManualMode();else renderItems();
    notice.textContent="Inventário enviado para avaliação! A loja vai conferir a foto e a estimativa.";
    send.textContent="Enviar para avaliação";await loadMine(mine);recalc();
   }catch(error){console.error(error);notice.textContent="Não foi possível enviar: "+error.message;send.disabled=false;send.textContent="Tentar novamente";}
  });
  overlay.append(panel);overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});document.body.append(overlay);
  renderItems();renderSuggestions();recalc();
  try{
   await loadPetSources();
   sourceStatus.textContent=valueSource==="api"||valueSource==="backup"?"Valores da loja carregados.":"Os valores não estão disponíveis agora; você ainda pode enviar para avaliação manual.";
   renderSuggestions();renderItems();
  }catch(error){sourceStatus.textContent="Não foi possível atualizar os valores agora. Você ainda pode enviar para avaliação manual.";sourceStatus.classList.add("is-warning");}
  await loadMine(mine);
 }
 const mine=node("div","sell-pet-list");
 trigger.addEventListener("click",openPanel);
 supabase.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;document.querySelector("#sell-pet-overlay .seller-eval-submit")?.closest("form")?.dispatchEvent(new Event("input"));});
 supabase.auth.getSession().then(({data})=>{user=data.session?.user||null;});
}
