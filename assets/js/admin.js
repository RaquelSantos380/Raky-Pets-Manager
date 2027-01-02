import { supabase, isSupabaseConfigured } from "./supabaseClient.js";
import { EMAILJS_SERVICE_ID, EMAILJS_ORDER_TEMPLATE_ID } from "./config.js";
let cropperInstance=null;
let catalogMaintenance=false;

const loginView=document.querySelector("#login-view"), dashboardView=document.querySelector("#dashboard-view");
const form=document.querySelector("#login-form"), message=document.querySelector("#login-message");
const status=document.querySelector("#admin-status"), logoutButton=document.querySelector("#logout-button");
const grid=document.querySelector("#admin-pet-grid"), search=document.querySelector("#admin-search");
const addButton=document.querySelector("#add-pet-button"), publishButton=document.querySelector("#publish-button");
const categoryFilter=document.querySelector("#admin-category-filter");
const priceSort=document.querySelector("#admin-price-sort");
const inventoryView=document.querySelector("#inventory-view"), ordersView=document.querySelector("#orders-view"), varietiesView=document.querySelector("#varieties-view"), preapprovalView=document.querySelector("#preapproval-view"), museReviewView=document.querySelector("#muse-review-view");
const preapprovalGrid=document.querySelector("#preapproval-grid"), preapprovalStatus=document.querySelector("#preapproval-status");
const museReviewGrid=document.querySelector("#muse-review-items"), museReviewStatus=document.querySelector("#muse-review-status");
let preapprovalItems=[];
const selectedMuseSuggestionIds=new Set();
const varietiesGrid=document.querySelector("#admin-varieties-grid"), varietiesFilter=document.querySelector("#varieties-filter"), varietiesSearch=document.querySelector("#varieties-search"), varietiesSummary=document.querySelector("#varieties-summary");
const selectedVarietyPetIds=new Set();
const ordersList=document.querySelector("#admin-orders-list"), ordersStatus=document.querySelector("#orders-status");
const broadcastAvailabilityButton=document.querySelector("#broadcast-availability-button");
const awayToggle=document.querySelector("#away-toggle");
const gameToggle=document.querySelector("#game-toggle");
const maintenanceToggle=document.querySelector("#maintenance-toggle");
const purchasesBlockToggle=document.querySelector("#purchases-block-toggle");
let purchasesBlocked=false;
let museMode=true;
const museModeToggle=document.querySelector("#muse-mode-toggle");
let sellerAbsent=false,sellerReturnAt=null,sellerInGame=false;
let currentUser=null, pets=[], adminFunctionResult=null, showingOrderHistory=false, historyPage=1;
const HISTORY_PAGE_SIZE=20;
const historySearch=document.querySelector("#history-search"), historySearchWrap=document.querySelector("#history-search-wrap");

function showLogin(text=""){dashboardView.hidden=true;loginView.hidden=false;message.textContent=text;}
function showDashboard(){loginView.hidden=true;dashboardView.hidden=false;status.textContent="Conectado. Verificação da função de administrador: "+(adminFunctionResult===null?"não disponível":String(adminFunctionResult))+". Alterações salvas como rascunho só aparecem no catálogo depois da publicação.";}
async function verifyAdmin(user){
 const {data,error}=await supabase.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle();
 if(error)throw error;
 const {data:fnResult,error:fnError}=await supabase.rpc("is_raky_admin");
 adminFunctionResult=fnError?"erro: "+fnError.message:Boolean(fnResult);
 return Boolean(data);
}
async function enterIfAdmin(user){
 if(!await verifyAdmin(user)){await supabase.auth.signOut();showLogin("Sua conta não está autorizada como administradora.");return false;}
 currentUser=user;showDashboard();await loadPets();await loadSellerPresence();await loadPreapproval();await updateMuseReviewTab();return true;
}
function node(tag,cls="",value=""){const n=document.createElement(tag);if(cls)n.className=cls;if(value)n.textContent=value;return n;}
function brl(v){return new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(v||0));}
const ELVEBREDD_API="https://elvebredd-value-api.vercel.app";
const ELVEBREDD_BACKUP="https://raw.githubusercontent.com/Ricky-Koe-1776/elvebredd-value-api/main/data/values.json";
let elvebreddPetsPromise=null;
async function loadElvebreddPets(){
 if(!elvebreddPetsPromise)elvebreddPetsPromise=(async()=>{
  let apiError=null;
  try{
   const response=await fetch(ELVEBREDD_API+"/api/pets");
   if(!response.ok)throw new Error("API Elvebredd HTTP "+response.status);
   const data=await response.json();
   const list=Array.isArray(data)?data:data.items;
   if(!Array.isArray(list))throw new Error("A API retornou um formato inesperado.");
   return {list,source:"api"};
  }catch(error){apiError=error;}
  try{
   const response=await fetch(ELVEBREDD_BACKUP,{cache:"no-store"});
   if(!response.ok)throw new Error("Backup GitHub HTTP "+response.status);
   const data=await response.json();
   if(!Array.isArray(data.items))throw new Error("O backup retornou um formato inesperado.");
   return {list:data.items,source:"backup"};
  }catch(error){
   elvebreddPetsPromise=null;
   throw new Error("API principal e backup indisponíveis. "+(apiError?.message||"Falha na API")+"; "+error.message);
  }
 })();
 return elvebreddPetsPromise;
}
function elvebreddVariant(variation){
 const code=String(variation||"").trim().toUpperCase().replace(/\s+/g,"");
 if(!code||code==="NORMAL")return {age:"default",potion:"nopotion"};
 let age="default",potion="nopotion";
 if(code==="M"||code.startsWith("M"))age="mega";
 else if(code==="N"||code.startsWith("N"))age="neon";
 if(code.includes("FR"))potion="fly_ride";
 else if(code.endsWith("R"))potion="ride";
 else if(code.endsWith("F"))potion="fly";
 return {age,potion};
}
function normalizeElveName(value){
 return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
}
function elvebreddRawValue(pet,variation){
 const {age,potion}=elvebreddVariant(variation);
 const values=pet?.values||{};
 const raw=values?.[age]?.[potion] ?? (potion==="nopotion" ? (values?.[age]?.base ?? pet?.value) : null);
 if(raw===null||raw===undefined||raw==="")return null;
 const value=Number(raw);
 return Number.isFinite(value)&&value>0?value:null;
}
function elvebreddMarkup(value){
 if(value<40)return 0.60;
 if(value<100)return 0.45;
 if(value<200)return 0.35;
 if(value<400)return 0.30;
 if(value<600)return 0.25;
 if(value<1000)return 0.20;
 return 0.15;
}
function elvebreddPrice(pet,variation){
 const value=elvebreddRawValue(pet,variation);
 if(value===null)return null;
 return Math.round(value*(1+elvebreddMarkup(value))*100)/100;
}
function closestElvebreddPets(query,list){
 const q=String(query||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 if(q.length<2||!list?.length)return [];
 const distance=(a,b)=>{
  const row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
   let prev=row[0];row[0]=i;
   for(let j=1;j<=b.length;j++){const old=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=old;}
  }
  return row[b.length];
 };
 return list.map(item=>{
  const name=String(item.name||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  if(!name)return null;
  let score=0;
  if(name===q)score=1;
  else if(name.startsWith(q))score=.96;
  else if(name.includes(q))score=.9;
  else{
   const d=distance(q,name);
   score=1-d/Math.max(q.length,name.length);
   if(name.split(" ").some(part=>part.startsWith(q)))score=Math.max(score,.82);
  }
  return {item,score};
 }).filter(x=>x&&x.score>=.48).sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.item);
}

async function loadSellerPresence(){
 const {data,error}=await supabase.from("shop_settings").select("seller_absent,seller_return_at,seller_in_game,catalog_maintenance,purchases_blocked,muse_mode").eq("id",1).maybeSingle();
 if(error){status.textContent="Não foi possível carregar o horário de retorno: "+error.message;return;}
 sellerAbsent=Boolean(data?.seller_absent);
 sellerReturnAt=data?.seller_return_at||null;
 sellerInGame=Boolean(data?.seller_in_game);
 catalogMaintenance=Boolean(data?.catalog_maintenance);
 purchasesBlocked=Boolean(data?.purchases_blocked);
 museMode=data?.muse_mode!==false;
 updateMaintenanceButton();updatePurchasesBlockButton();updateMuseModeButton();
 if(sellerAbsent&&sellerReturnAt&&Date.parse(sellerReturnAt)<=Date.now()){
  const {error:resetError}=await supabase.from("shop_settings").update({seller_absent:false,seller_return_at:null,updated_at:new Date().toISOString()}).eq("id",1);
  if(resetError){status.textContent="O horário de retorno chegou, mas não foi possível atualizar o status: "+resetError.message;return;}
  sellerAbsent=false;sellerReturnAt=null;
 }
 updateAwayButton();updateGameButton();
}

function updateMuseModeButton(){
 if(!museModeToggle)return;
 museModeToggle.textContent=museMode?"🧠 Modo Muse: LIGADO · enviar para aprovação":"🧠 Modo Muse: DESLIGADO · cadastro direto";
 museModeToggle.setAttribute("aria-pressed",String(museMode));
 museModeToggle.classList.toggle("is-active",museMode);
 museModeToggle.title=museMode?"Novos itens cadastrados pela Muse vão para aprovação e não aparecem na loja.":"Novos itens são salvos diretamente no inventário e podem ser publicados normalmente.";
}
async function toggleMuseMode(){
 if(!currentUser||!museModeToggle)return;
 const next=!museMode;
 museModeToggle.disabled=true;
 try{
  const {error}=await supabase.from("shop_settings").upsert({id:1,muse_mode:next,updated_at:new Date().toISOString()},{onConflict:"id"});
  if(error)throw error;
  museMode=next;updateMuseModeButton();
  status.textContent=next?"Modo Muse ligado: novos cadastros vão para Pets aguardando aprovação.":"Modo Muse desligado: novos cadastros entram diretamente no inventário.";
 }catch(error){status.textContent="Não foi possível alterar o Modo Muse: "+error.message;}
 finally{museModeToggle.disabled=false;}
}
function updateMaintenanceButton(){
 if(!maintenanceToggle)return;
 maintenanceToggle.textContent=catalogMaintenance?"🛠️ Aviso de manutenção: ligado":"🛠️ Aviso de manutenção: desligado";
 maintenanceToggle.setAttribute("aria-pressed",String(catalogMaintenance));
 maintenanceToggle.classList.toggle("is-active",catalogMaintenance);
}
function updatePurchasesBlockButton(){
 if(!purchasesBlockToggle)return;
 purchasesBlockToggle.textContent=purchasesBlocked?"🔒 Bloqueio de compras: ATIVADO":"🔒 Bloqueio de compras: desligado";
 purchasesBlockToggle.setAttribute("aria-pressed",String(purchasesBlocked));
 purchasesBlockToggle.classList.toggle("is-active",purchasesBlocked);
}
async function togglePurchasesBlocked(){
 if(!currentUser||!purchasesBlockToggle)return;
 const next=!purchasesBlocked;
 if(next&&!confirm("Bloquear todas as novas compras da loja? As clientes verão um aviso de atualização e não conseguirão finalizar pedidos."))return;
 purchasesBlockToggle.disabled=true;
 try{
  const {error}=await supabase.from("shop_settings").upsert({id:1,purchases_blocked:next,updated_at:new Date().toISOString()},{onConflict:"id"});
  if(error)throw error;
  purchasesBlocked=next;updatePurchasesBlockButton();
  status.textContent=next?"Bloqueio ativado: nenhuma nova compra poderá ser registrada até você liberar novamente.":"Bloqueio desativado: as compras foram liberadas novamente.";
 }catch(error){status.textContent="Não foi possível alterar o bloqueio de compras: "+error.message;}
 finally{purchasesBlockToggle.disabled=false;}
}

async function toggleCatalogMaintenance(){
 if(!currentUser||!maintenanceToggle)return;
 const next=!catalogMaintenance;
 maintenanceToggle.disabled=true;
 try{
  const {error}=await supabase.from("shop_settings").upsert({id:1,catalog_maintenance:next,updated_at:new Date().toISOString()},{onConflict:"id"});
  if(error)throw error;
  catalogMaintenance=next;updateMaintenanceButton();
  status.textContent=next?"Aviso de manutenção ativado no catálogo público.":"Aviso de manutenção desativado; o catálogo voltou ao aviso normal.";
 }catch(error){status.textContent="Não foi possível alterar o aviso de manutenção: "+error.message;}
 finally{maintenanceToggle.disabled=false;}
}

function updateAwayButton(){
 if(!awayToggle)return;
 awayToggle.classList.toggle("is-away",sellerAbsent);
 awayToggle.setAttribute("aria-pressed",String(sellerAbsent));
 awayToggle.title=sellerAbsent?"Encerrar indisponibilidade":"Definir horário de retorno da loja";
 awayToggle.setAttribute("aria-label",awayToggle.title);
 awayToggle.textContent="🌙";
}
function updateGameButton(){
 if(!gameToggle)return;
 gameToggle.classList.toggle("is-active",sellerInGame);
 gameToggle.setAttribute("aria-pressed",String(sellerInGame));
 gameToggle.title=sellerInGame?"Desativar aviso de que estou disponível no jogo":"Avisar que estou disponível dentro do jogo";
 gameToggle.setAttribute("aria-label",gameToggle.title);
 gameToggle.textContent="🎮";
}
async function toggleGamePresence(){
 if(!currentUser||!gameToggle)return;
 gameToggle.disabled=true;
 try{
  const next=!sellerInGame;
  const values={id:1,seller_in_game:next,updated_at:new Date().toISOString()};
  if(next){values.seller_absent=false;values.seller_return_at=null;}
  const {error}=await supabase.from("shop_settings").upsert(values,{onConflict:"id"});
  if(error)throw error;
  if(next){sellerAbsent=false;sellerReturnAt=null;}
  sellerInGame=next;updateAwayButton();updateGameButton();
  status.textContent=next?"Aviso ativado: as clientes verão que você está disponível dentro do jogo!":"Aviso de disponibilidade no jogo desativado.";
 }catch(error){status.textContent="Não foi possível alterar o aviso do jogo: "+error.message;}
 finally{gameToggle.disabled=false;}
}
function localTimeValue(date){
 const d=new Date(date);
 return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");
}
function openAwaySchedule(){
 const overlay=node("div","away-schedule-overlay");
 const panel=node("section","away-schedule-panel");
 panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");
 panel.append(node("p","eyebrow","DISPONIBILIDADE DA LOJA"),node("h2","","Definir horário de retorno"));
 const description=node("p","muted","Escolha quando a loja voltará a funcionar normalmente. Até lá, os clientes poderão realizar pedidos.");
 const formEl=document.createElement("form");formEl.className="away-schedule-form";
 const label=node("label","","A loja volta a funcionar às");
 const time=document.createElement("input");time.type="time";time.required=true;
 const suggested=new Date(Date.now()+60*60*1000);time.value=localTimeValue(suggested);
 label.append(time);
 const note=node("p","muted","Se o horário escolhido já tiver passado hoje, o retorno será programado para amanhã.");
 const actions=node("div","editor-actions");
 const cancel=node("button","button-secondary","Cancelar");cancel.type="button";
 const activate=node("button","","Ativar aviso");activate.type="submit";
 actions.append(cancel,activate);formEl.append(label,note,actions);
 cancel.addEventListener("click",()=>overlay.remove());
 formEl.addEventListener("submit",async e=>{
  e.preventDefault();if(!time.value)return;
  const [hours,minutes]=time.value.split(":").map(Number);
  const returnDate=new Date();returnDate.setHours(hours,minutes,0,0);
  if(returnDate.getTime()<=Date.now())returnDate.setDate(returnDate.getDate()+1);
  activate.disabled=true;activate.textContent="Salvando...";
  try{
   const {error}=await supabase.from("shop_settings").upsert({id:1,seller_absent:true,seller_return_at:returnDate.toISOString(),seller_in_game:false,updated_at:new Date().toISOString()},{onConflict:"id"});
   if(error)throw error;
   sellerAbsent=true;sellerReturnAt=returnDate.toISOString();sellerInGame=false;updateAwayButton();updateGameButton();overlay.remove();
   status.textContent="Aviso ativado. A loja voltará a funcionar às "+time.value+". Os clientes continuam podendo fazer pedidos.";
  }catch(error){note.textContent="Não foi possível ativar o aviso: "+error.message;activate.disabled=false;activate.textContent="Tentar novamente";}
 });
 panel.append(description,formEl);overlay.append(panel);
 overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});
 document.body.append(overlay);time.focus();
}
async function toggleSellerPresence(){
 if(!currentUser||!awayToggle)return;
 awayToggle.disabled=true;
 try{
  if(sellerAbsent){
   const {error}=await supabase.from("shop_settings").upsert({id:1,seller_absent:false,seller_return_at:null,updated_at:new Date().toISOString()},{onConflict:"id"});
   if(error)throw error;
   sellerAbsent=false;sellerReturnAt=null;updateAwayButton();
   status.textContent="Loja disponível novamente. O aviso foi retirado do catálogo.";
  }else{
   openAwaySchedule();
  }
 }catch(error){status.textContent="Não foi possível alterar a disponibilidade: "+error.message;}
 finally{awayToggle.disabled=false;}
}
async function loadPets(){
 status.textContent="Carregando inventário...";
 const {data,error}=await supabase.from("pets").select("*").eq("archived",false).order("name");
 if(error){status.textContent="Erro ao carregar: "+error.message;return;}
 pets=data||[];renderPets();renderVarieties();updatePreapprovalTab();
 status.textContent=pets.length?pets.length+" item(ns) no inventário.":"Inventário vazio. Adicione seu primeiro item.";
}
function inventoryCategory(item){
 const code=String(item?.variation||"").trim().toUpperCase().replace(/\s+/g,"");
 const categories={P:"clothing",G:"sticker",B:"toy",V:"vehicle",C:"food",S:"stroller"};
 if(categories[code])return categories[code];
 // Códigos de variação de pets: M, MR, NR, NFR, N, FR, R e F.
 if(new Set(["M","MR","NR","NFR","N","FR","R","F"]).has(code))return "pet";
 // Qualquer outra variação não reservada continua sendo um pet.
 return "pet";
}
function petVariety(item){
 const code=String(item?.variation||"").trim().toUpperCase().replace(/\s+/g,"");
 return {neon:code.startsWith("N"),mega:code.startsWith("M"),potion:/[FR]/.test(code)};
}
async function applyBulkVarietyChange(kind){
 const ids=[...selectedVarietyPetIds];if(!ids.length){status.textContent="Marque pelo menos um pet.";return;}
 let changes={};
 if(kind==="price"){
  const raw=document.querySelector("#varieties-bulk-price")?.value?.trim().replace(",",".");
  const value=Number(raw);if(!raw||!Number.isFinite(value)||value<0){status.textContent="Informe um preço válido.";return;}changes.price=value;
 }else if(kind==="category"){
  const value=document.querySelector("#varieties-bulk-category")?.value||"";
  const codes={pet:"",toy:"B",clothing:"P",vehicle:"V",sticker:"G",food:"C",stroller:"S"};
  if(!value){status.textContent="Escolha a nova categoria.";return;}changes.variation=codes[value];
 }else{
  const value=document.querySelector("#varieties-bulk-variation")?.value?.trim().toUpperCase()||"";
  if(value.length>20){status.textContent="A variação deve ter até 20 caracteres.";return;}changes.variation=value;
 }
 const actionName=kind==="price"?"o novo preço":kind==="category"?"a nova categoria (sem alterar preços)":"a nova variação";
 if(!confirm("Aplicar "+actionName+" em "+ids.length+" item(ns)?"))return;
 const buttons=[...document.querySelectorAll("[data-variety-bulk-action]")];buttons.forEach(button=>button.disabled=true);
 try{
  for(let i=0;i<ids.length;i+=100){const {error}=await supabase.from("pets").update(changes).in("id",ids.slice(i,i+100));if(error)throw error;}
  selectedVarietyPetIds.clear();await loadPets();status.textContent=(kind==="price"?"Preço":kind==="category"?"Categoria":"Variação")+" atualizado em "+ids.length+" item(ns). "+(kind==="price"?"":"Os preços foram preservados. ")+"Lembre-se de usar Salvar e publicar para refletir na loja.";
 }catch(error){status.textContent="Não foi possível concluir toda a alteração: "+error.message+" Confira os itens antes de tentar novamente.";}
 finally{buttons.forEach(button=>button.disabled=false);renderVarieties();}
}
async function deleteBulkVarietyPets(){
 const ids=[...selectedVarietyPetIds];if(!ids.length){status.textContent="Marque pelo menos um pet.";return;}
 if(!confirm("Arquivar "+ids.length+" pet(s) selecionado(s)? Eles sairão do estoque e da loja quando você publicar. Esta ação não apaga o histórico de pedidos."))return;
 const button=document.querySelector("#varieties-bulk-delete");if(button)button.disabled=true;
 try{
  for(let i=0;i<ids.length;i+=100){const {error}=await supabase.from("pets").update({archived:true,quantity:0}).in("id",ids.slice(i,i+100));if(error)throw error;}
  selectedVarietyPetIds.clear();await loadPets();status.textContent=ids.length+" pet(s) arquivado(s). Use Salvar e publicar para atualizar a loja pública.";
 }catch(error){status.textContent="Não foi possível concluir toda a exclusão: "+error.message+" Confira o inventário antes de repetir.";}
 finally{if(button)button.disabled=false;renderVarieties();}
}
function renderVarieties(){
 if(!varietiesGrid)return;
 const filter=varietiesFilter?.value||"all";
 const category= document.querySelector("#varieties-category-filter")?.value||"all";
 const term=(varietiesSearch?.value||"").trim().toLocaleLowerCase("pt-BR");
 const categoryItems=pets.filter(item=>category==="all"||inventoryCategory(item)===category);
 const rows=categoryItems.filter(item=>{
  const itemCategory=inventoryCategory(item),variety=petVariety(item);
  const matches=filter==="all"||(itemCategory==="pet"&&(filter==="neon"?variety.neon:filter==="mega"?variety.mega:filter==="potion"?variety.potion:true));
  return matches&&String(item.name||"").toLocaleLowerCase("pt-BR").includes(term);
 }).sort((a,b)=>{const sort=document.querySelector("#varieties-price-sort")?.value||"price-desc";const delta=Number(a.price||0)-Number(b.price||0);if(sort==="price-asc"&&delta!==0)return delta;if(sort==="price-desc"&&delta!==0)return -delta;return String(a.name||"").localeCompare(String(b.name||""),"pt-BR");});
 const counts={pet:0,toy:0,clothing:0,vehicle:0,sticker:0,food:0,stroller:0};
 pets.forEach(item=>counts[inventoryCategory(item)]++);
 const labels={pet:"Pets",toy:"Brinquedos",clothing:"Roupas",vehicle:"Veículos",sticker:"Figurinhas",food:"Comidas",stroller:"Carrinhos"};
 const selectedLabel=category==="all"?"Todos os itens":labels[category];
 varietiesSummary.textContent=selectedLabel+": "+rows.length+" item(ns) exibido(s). Estoque total — "+Object.keys(counts).map(key=>labels[key]+": "+counts[key]).join(" · ")+".";
 varietiesGrid.replaceChildren();
 const selectAll=document.querySelector("#varieties-select-all");if(selectAll){selectAll.checked=rows.length>0&&rows.every(item=>selectedVarietyPetIds.has(String(item.id)));selectAll.indeterminate=rows.some(item=>selectedVarietyPetIds.has(String(item.id)))&&!selectAll.checked;}
 const selectedCount=document.querySelector("#varieties-selected-count");if(selectedCount)selectedCount.textContent=selectedVarietyPetIds.size+" selecionado(s)";const bulkPanel=document.querySelector("#varieties-bulk-panel");if(bulkPanel){bulkPanel.hidden=selectedVarietyPetIds.size===0;if(!selectedVarietyPetIds.size)bulkPanel.open=false;}
 if(!rows.length){varietiesGrid.append(node("div","notice","Nenhum pet encontrado nesta variedade."));return;}
 for(const pet of rows){
  const card=node("article","admin-pet-card"),info=node("div","admin-pet-info");
  const selectLabel=node("label","variety-select-label"),selectBox=document.createElement("input");selectBox.type="checkbox";selectBox.checked=selectedVarietyPetIds.has(String(pet.id));selectBox.setAttribute("aria-label","Selecionar "+pet.name);selectBox.addEventListener("change",()=>{if(selectBox.checked)selectedVarietyPetIds.add(String(pet.id));else selectedVarietyPetIds.delete(String(pet.id));renderVarieties();});selectLabel.append(selectBox,node("span","","Selecionar"));info.append(selectLabel);
  const img=node("img","admin-pet-image");img.alt=pet.name;img.src=pet.image_url||"";if(!pet.image_url)img.hidden=true;img.addEventListener("error",()=>img.hidden=true);
  const code=String(pet.variation||"").trim().toUpperCase();
  const labels=[];if(petVariety(pet).neon)labels.push("Neon");if(petVariety(pet).mega)labels.push("Mega Neon");
  if(code.includes("FR"))labels.push("Fly + Ride");else if(code.endsWith("F"))labels.push("Fly");else if(code.endsWith("R"))labels.push("Ride");
  info.append(node("h2","",pet.name),node("p","muted",pet.variation||"Normal"),node("p","admin-pet-details",labels.length?labels.join(" · "):"Sem poção"),node("p","admin-pet-details",brl(pet.price)+" · Estoque: "+pet.quantity));
  const actions=node("div","admin-pet-actions"),edit=node("button","button-secondary","Editar");edit.type="button";edit.addEventListener("click",()=>openEditor(pet));actions.append(edit);info.append(actions);
  card.append(img,info);varietiesGrid.append(card);
 }
}
async function publishInventoryItem(item,button){
 if(!currentUser||!item?.id)return;
 if(!item.image_url){status.textContent="Adicione uma foto antes de publicar no canal.";return;}
 button.disabled=true;const old=button.textContent;button.textContent="Enviando...";
 try{
  const {data,error}=await supabase.auth.getSession();if(error)throw error;
  const token=data.session?.access_token;if(!token)throw new Error("Sua sessão expirou. Entre novamente.");
  const response=await fetch("https://raky-bot-divulgacoess.onrender.com/api/channel/publish",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({petId:item.id})});
  const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||"Não foi possível publicar.");
  status.textContent=result.message||"Item publicado no canal! 💚";
 }catch(error){status.textContent="Falha ao publicar: "+error.message;}
 finally{button.disabled=false;button.textContent=old;}
}
function renderPets(){
 const term=search.value.trim().toLocaleLowerCase("pt-BR");
 const selectedCategory=categoryFilter?.value||"";
 const sort=priceSort?.value||"price-desc";
 const rows=pets.filter(p=>{
  const category=inventoryCategory(p);
  return (!selectedCategory||category===selectedCategory)&&String(p.name||"").toLocaleLowerCase("pt-BR").includes(term);
 });
 rows.sort((a,b)=>{
  const difference=Number(a.price||0)-Number(b.price||0);
  if(sort==="price-asc"&&difference!==0)return difference;
  if(sort==="price-desc"&&difference!==0)return -difference;
  return String(a.name||"").localeCompare(String(b.name||""),"pt-BR");
 });
 grid.replaceChildren();
 if(!rows.length){grid.append(node("div","notice",pets.length?"Nenhum pet encontrado.":"Seu inventário está vazio. Toque em Adicionar pet para começar."));return;}
 for(const pet of rows){
  const card=node("article","admin-pet-card"), info=node("div","admin-pet-info");card.dataset.petId=pet.id;card.dataset.petVariation=pet.variation||"";
  const img=node("img","admin-pet-image");img.alt=pet.name;img.src=pet.image_url||"";if(!pet.image_url)img.hidden=true;
  img.addEventListener("error",()=>img.hidden=true);
  info.append(node("h2","",pet.name),node("p","muted",pet.variation||"Normal"),node("p","admin-pet-details",brl(pet.price)+" · Estoque: "+pet.quantity),node("span",Number(pet.quantity)>0?"stock-ok":"stock-empty",Number(pet.quantity)>0?"Disponível":"Esgotado"));
  const actions=node("div","admin-pet-actions");
  const edit=node("button","button-secondary","Editar");edit.type="button";edit.addEventListener("click",()=>openEditor(pet));
  const itemCategory=inventoryCategory(pet);
  if(["pet","toy","vehicle"].includes(itemCategory)){
   const post=node("button","button-secondary","📣 Postar no canal");post.type="button";post.disabled=Number(pet.quantity||0)<=0;
   post.title=post.disabled?"Item sem estoque":"Publicar este item no canal do WhatsApp";
   post.addEventListener("click",()=>publishInventoryItem(pet,post));actions.append(post);
  }
  const remove=node("button","delete-pet-button","×");remove.type="button";remove.title="Excluir pet vendido";remove.setAttribute("aria-label","Excluir "+pet.name);
  remove.addEventListener("click",async()=>{
   if(!confirm("Excluir "+pet.name+" do inventário? Ele deixará de aparecer no catálogo."))return;
   remove.disabled=true;remove.textContent="…";
   const {error}=await supabase.from("pets").update({archived:true,quantity:0}).eq("id",pet.id);
   if(error){status.textContent="Não foi possível remover: "+error.message;remove.disabled=false;remove.textContent="×";return;}
   pets=pets.filter(item=>item.id!==pet.id);renderPets();
   status.textContent=pet.name+" removido do estoque. Publicando catálogo...";
   const {error:publishError}=await supabase.rpc("publish_changes");
   if(publishError){status.textContent=pet.name+" foi removido do estoque, mas não consegui atualizar a loja pública: "+publishError.message+" Use Salvar e publicar para tentar novamente.";return;}
   status.textContent=pet.name+" removido do estoque e da loja pública. 💚";
   remove.disabled=false;
  });
  actions.append(edit,remove);info.append(actions);
  card.append(img,info);grid.append(card);
 }
}
function closeEditor(){document.querySelector("#pet-editor")?.remove();}
function addField(formEl,labelText,name,value,type="text"){
 const label=node("label","",labelText),input=document.createElement("input");
 input.name=name;input.type=type;input.value=value;input.required=!["variation"].includes(name);
 if(name==="name")input.maxLength=100;
 if(name==="variation")input.maxLength=20;
 if(name==="price")input.inputMode="decimal";
 if(name==="quantity"){input.min="0";input.step="1";}
 label.append(input);formEl.append(label);return input;
}
function openEditor(pet=null, initialFile=null, preCropped=false){
 closeEditor();
 const overlay=node("div","editor-overlay");overlay.id="pet-editor";
 const panel=node("section","editor-panel");panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");
 panel.append(node("p","eyebrow","INVENTÁRIO"),node("h2","",pet?"Editar item":"Adicionar item"));
 const editor=document.createElement("form");editor.className="pet-editor-form";
 const imageLabel=node("label","","Foto do item"),file=document.createElement("input");file.type="file";file.accept="image/*";imageLabel.append(file);editor.append(imageLabel);
 const preview=node("img","editor-preview");preview.alt="Prévia da foto";preview.hidden=true;
 if(pet?.image_url){preview.src=pet.image_url;preview.hidden=false;}editor.append(preview);
 let croppedBlob=preCropped?initialFile:null,selectedFile=initialFile;
 const details=node("div","pet-editor-details");
 const categoryLabel=node("label","","Categoria do item");
 const category=document.createElement("select");
 const categoryOptions=[
  {value:"pet",label:"Pet",code:"",price:""},
  {value:"clothing",label:"Roupa",code:"P",price:"0.09"},
  {value:"sticker",label:"Figurinha",code:"G",price:"0.03"},
  {value:"toy",label:"Brinquedo",code:"B",price:"0.49"},
  {value:"vehicle",label:"Veículo",code:"V",price:"0.49"},
  {value:"food",label:"Comida",code:"C",price:""},
  {value:"stroller",label:"Carrinho",code:"S",price:""}
 ];
 const currentVariation=pet?.variation==="Normal"?"":(pet?.variation||"");
 const currentCategory=({P:"clothing",G:"sticker",B:"toy",V:"vehicle",C:"food",S:"stroller"})[currentVariation]||"pet";
 categoryOptions.forEach(item=>{const option=document.createElement("option");option.value=item.value;option.textContent=item.label;category.append(option);});
 category.value=currentCategory;categoryLabel.append(category);details.append(categoryLabel);
 const name=addField(details,"Nome do item","name",pet?.name||"");
 const variation=addField(details,"Variação","variation",currentCategory==="pet"?currentVariation:currentVariation);
 const price=addField(details,"Preço em reais (ex.: 38,99)","price",pet?String(pet.price).replace(".",","):(categoryOptions.find(item=>item.value===currentCategory)?.price||""));
 function applySingleCategory(){
  const selected=categoryOptions.find(item=>item.value===category.value)||categoryOptions[0];
  const isPet=selected.value==="pet";
  variation.disabled=!isPet;
  variation.value=isPet?(currentCategory==="pet"?currentVariation:""):selected.code;
  variation.placeholder=isPet?"Ex.: M, MR, FR, R, F, NFR (opcional)":"Código definido pela categoria";
  if(!pet||category.value!==currentCategory){if(selected.price)price.value=selected.price;}
 }

 category.addEventListener("change",()=>{applySingleCategory();applyElvePrice();});
 applySingleCategory();
 const petOptions=document.createElement("datalist");petOptions.id="elvebredd-pet-options";
 const nameSuggestions=node("div","elve-search-suggestions","");nameSuggestions.hidden=true;nameSuggestions.style.display="grid";nameSuggestions.style.gap="6px";nameSuggestions.style.marginTop="6px";details.append(nameSuggestions);
 const elveHint=node("small","muted","Carregando lista de pets e valores do Elvebredd...");details.append(elveHint);
 const elveReference=node("small","muted","");elveReference.hidden=true;elveReference.style.display="block";elveReference.style.marginTop="4px";price.parentElement.append(elveReference);
 let elveList=[],chosenElvePet=null;
 loadElvebreddPets().then(result=>{elveList=result.list.filter(item=>item&&item.name);elveHint.textContent="Lista do Elvebredd carregada ("+elveList.length+" itens). Clique em uma sugestão para selecionar o pet e consultar o preço.";}).catch(error=>{elveHint.textContent="Não foi possível carregar os valores automáticos: "+error.message+" Você ainda pode cadastrar manualmente.";});
 function applyElvePrice(){
  if(category.value!=="pet"){chosenElvePet=null;nameSuggestions.hidden=true;elveReference.hidden=true;elveHint.textContent="Elvebredd é usado somente para pets. Informe o preço deste item manualmente.";return;}
  if(!chosenElvePet||normalizeElveName(chosenElvePet.name)!==normalizeElveName(name.value)){
   chosenElvePet=null;elveReference.hidden=true;
   const matches=closestElvebreddPets(name.value.trim(),elveList);
   nameSuggestions.replaceChildren();
   matches.forEach(item=>{
    const option=node("button","button-secondary",item.name+" · "+(item.type||"item"));option.type="button";option.style.width="100%";
    option.addEventListener("click",()=>{
     chosenElvePet=item;name.value=item.name;nameSuggestions.hidden=true;
     if(item.type!=="pets"){elveReference.hidden=true;elveHint.textContent="Opção selecionada ("+item.type+"). Informe o preço manualmente.";return;}
     const converted=elvebreddPrice(item,variation.value);
     if(converted===null){elveReference.hidden=true;elveHint.textContent="Pet selecionado, mas sem valor Elvebredd para esta variação. Preencha manualmente.";return;}
     const reference=elvebreddRawValue(item,variation.value),markup=Math.round(elvebreddMarkup(reference)*100);
     price.value=converted.toFixed(2).replace(".",",");
     elveReference.hidden=false;elveReference.textContent="Referência Elvebredd: "+brl(reference)+" · acréscimo de "+markup+"%: "+brl(converted);
     elveHint.textContent="Preço aplicado após o clique: "+brl(converted)+".";
    });
    nameSuggestions.append(option);
   });
   nameSuggestions.hidden=matches.length===0;
   elveHint.textContent=matches.length?"Clique na opção correta do Elvebredd para aplicar o preço. Digitar não altera o valor.":"Nenhuma opção selecionada. O preço atual foi preservado.";
   return;
  }
  if(chosenElvePet.type!=="pets")return;
  const converted=elvebreddPrice(chosenElvePet,variation.value);
  if(converted===null){elveReference.hidden=true;elveHint.textContent="Sem valor Elvebredd para esta variação. O preço atual foi preservado.";return;}
  const reference=elvebreddRawValue(chosenElvePet,variation.value),markup=Math.round(elvebreddMarkup(reference)*100);
  price.value=converted.toFixed(2).replace(".",",");
  elveReference.hidden=false;elveReference.textContent="Referência Elvebredd: "+brl(reference)+" · acréscimo de "+markup+"%: "+brl(converted);
 }
 name.addEventListener("input",()=>{chosenElvePet=null;applyElvePrice();});
 variation.addEventListener("input",()=>{if(chosenElvePet)applyElvePrice();});
 const quantity=addField(details,"Quantidade em estoque","quantity",pet?String(pet.quantity):"1","number");
  const quantityHint=node("small","muted","Com uma foto que mostre o selo xN, tento identificar a quantidade automaticamente.");
  quantity.parentElement.append(quantityHint);
  quantity.addEventListener("input",()=>{quantity.dataset.userEdited="true";});
  async function recognizeSingleQuantity(imageFile){
   if(!imageFile||!window.Tesseract?.createWorker||quantity.dataset.userEdited)return;
   quantityHint.textContent="Identificando quantidade na foto...";
   let worker;
   try{
    worker=await window.Tesseract.createWorker("eng",1);
    await worker.setParameters({tessedit_char_whitelist:"xX×0123456789",tessedit_pageseg_mode:"11"});
    const bitmap=await createImageBitmap(imageFile);
    const canvas=document.createElement("canvas");canvas.width=600;canvas.height=600;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.imageSmoothingEnabled=false;
    ctx.drawImage(bitmap,0,0,bitmap.width,bitmap.height,0,0,600,600);bitmap.close?.();
    const pixels=ctx.getImageData(0,0,600,600);
    for(let p=0;p<pixels.data.length;p+=4){
     const gray=.299*pixels.data[p]+.587*pixels.data[p+1]+.114*pixels.data[p+2];
     const value=gray>155?255:0;pixels.data[p]=pixels.data[p+1]=pixels.data[p+2]=value;
    }
    ctx.putImageData(pixels,0,0);
    const result=await worker.recognize(canvas);
    const recognized=(result.data?.text||"").replace(/\\s+/g,"");
    const match=recognized.match(/[x×](\\d)/i);
    if(match&&Number(match[1])>=1&&Number(match[1])<=9&&!quantity.dataset.userEdited){
     quantity.value=match[1];
     quantityHint.textContent="Quantidade identificada: "+match[1]+" (somente o primeiro dígito). Confira antes de salvar.";
    }else quantityHint.textContent="Não encontrei um selo xN legível. Quantidade mantida em "+quantity.value+".";
   }catch(error){quantityHint.textContent="Não consegui ler a quantidade nesta foto. Você pode informar manualmente.";}
   finally{if(worker)await worker.terminate();}
  }
  if(initialFile)recognizeSingleQuantity(initialFile);
 details.hidden=false;
 const cropButton=node("button","button-secondary","Cortar foto");cropButton.type="button";cropButton.disabled=true;if(!preCropped)editor.append(cropButton);
 const hint=node("p","muted",pet?"A foto atual será mantida se você não escolher outra.":"Foto opcional. Cadastre pets, roupas, figurinhas, brinquedos, veículos e outros itens do Adopt Me.");
 file.addEventListener("change",()=>{
  cropButton.disabled=true;croppedBlob=null;
  const selected=file.files?.[0];if(!selected)return;selectedFile=selected;
   quantity.dataset.userEdited="";recognizeSingleQuantity(selected);
  if(!selected.type.startsWith("image/")){hint.textContent="Escolha um arquivo de imagem.";file.value="";return;}
  const reader=new FileReader();
  reader.onload=()=>{preview.src=reader.result;preview.hidden=false;cropButton.disabled=false;hint.textContent="Foto carregada. Se quiser, você pode cortar antes de salvar."};
  reader.readAsDataURL(selected);
 });
 cropButton.addEventListener("click",()=>{
  if(!preview.src)return;
  document.querySelector("#crop-editor")?.remove();
  const cropOverlay=node("div","editor-overlay");cropOverlay.id="crop-editor";
  const cropPanel=node("section","editor-panel crop-panel");cropPanel.append(node("h2","","Cortar foto do pet"));
  const cropImage=node("img","crop-image");cropImage.src=preview.src;cropPanel.append(cropImage);
  const cropActions=node("div","editor-actions"),cancelCrop=node("button","button-secondary","Cancelar"),okCrop=node("button","","OK · Usar foto");
  cancelCrop.type="button";okCrop.type="button";cropActions.append(cancelCrop,okCrop);cropPanel.append(cropActions);cropOverlay.append(cropPanel);document.body.append(cropOverlay);
  const clean=()=>{if(cropperInstance){cropperInstance.destroy();cropperInstance=null;}cropOverlay.remove();};
  cancelCrop.addEventListener("click",clean);
  cropperInstance=new window.Cropper(cropImage,{viewMode:1,dragMode:"move",aspectRatio:1,autoCropArea:.9,responsive:true,background:false});
  okCrop.addEventListener("click",()=>{okCrop.disabled=true;cropperInstance.getCroppedCanvas({width:700,height:700,imageSmoothingQuality:"high"}).toBlob(blob=>{if(!blob){hint.textContent="Não foi possível cortar a foto.";okCrop.disabled=false;return;}croppedBlob=blob;preview.src=URL.createObjectURL(blob);hint.textContent="Corte confirmado! Agora preencha os dados do pet.";details.hidden=false;clean();},"image/jpeg",.9);});
 });
 if(initialFile){const reader=new FileReader();reader.onload=()=>{preview.src=reader.result;preview.hidden=false;cropButton.disabled=false;hint.textContent=preCropped?"Imagem recortada pronta! Preencha os dados do pet.":"Foto selecionada. Se quiser, toque em Cortar foto antes de salvar.";details.hidden=false;};reader.readAsDataURL(initialFile);}
 const actions=node("div","editor-actions"),cancel=node("button","button-secondary","Cancelar"),save=node("button","","Salvar rascunho");
 cancel.type="button";save.type="submit";cancel.addEventListener("click",closeEditor);actions.append(cancel,save);editor.append(details,hint,actions);
 editor.addEventListener("submit",async e=>{
  e.preventDefault();
  const nm=name.value.trim(),vr=variation.value.trim()||"Normal";
  const pr=Number(price.value.trim().replace(/\s/g,"").replace(",","."));
  const qt=Number(quantity.value);
  if(!nm||!Number.isFinite(pr)||pr<0||!Number.isInteger(qt)||qt<0){hint.textContent="Confira nome, preço e quantidade. Use preço válido e quantidade inteira a partir de zero.";return;}
  save.disabled=true;cancel.disabled=true;hint.textContent="Salvando rascunho...";
  try{
   let image_path=pet?.image_path||null,image_url=pet?.image_url||null;
   if(selectedFile){
    
    const f=croppedBlob?new File([croppedBlob],"pet-cortado.jpg",{type:"image/jpeg"}):selectedFile;if(!f.type.startsWith("image/"))throw new Error("Selecione um arquivo de imagem.");
    const ext=(f.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
    image_path=currentUser.id+"/"+crypto.randomUUID()+"."+ext;
    const {error:upErr}=await supabase.storage.from("pet-images").upload(image_path,f,{upsert:false,contentType:f.type});
    if(upErr)throw upErr;
    image_url=supabase.storage.from("pet-images").getPublicUrl(image_path).data.publicUrl;
   }
   const record={name:nm,variation:vr||"Normal",price:pr,quantity:qt,image_path,image_url,archived:false};
   if(pet&&museMode){
    const original={name:pet.name,variation:pet.variation,price:pet.price,quantity:pet.quantity,image_path:pet.image_path||null,image_url:pet.image_url||null};
    const proposed={name:nm,variation:vr||"Normal",price:pr,quantity:qt,...(selectedFile?{image_path,image_url}:{})};
    const {error}=await supabase.from("muse_change_suggestions").insert({pet_id:pet.id,proposed_data:proposed,original_data:original,created_by:currentUser.id});
    if(error)throw error;
    closeEditor();await loadPets();await loadMuseReview();
    status.textContent="Alteração enviada para aprovação da Raky. O item original continua intacto na loja.";
   }else{
    const result=pet?await supabase.from("pets").update(record).eq("id",pet.id):await supabase.from("pets").insert({...record,created_by:currentUser.id,approval_pending:museMode,approval_excluded:false}).select("id").single();
    if(result.error)throw result.error;
    if(!pet&&category.value==="pet"&&result.data?.id){document.dispatchEvent(new CustomEvent("raky-pet-created",{detail:{petId:result.data.id}}));}
    closeEditor();await loadPets();if(!pet&&museMode)await loadPreapproval();
    status.textContent=pet?"Item atualizado! Use Salvar e publicar para refletir na loja.":(museMode?"Item salvo na fila Pets aguardando aprovação. Ainda não aparece na loja.":"Item salvo diretamente no inventário! Use Salvar e publicar para atualizar a loja. 💚");
   }
  }catch(err){hint.textContent="Erro ao salvar: "+err.message;save.disabled=false;cancel.disabled=false;}
 });
 panel.append(editor);overlay.append(panel);overlay.addEventListener("click",e=>{if(e.target===overlay)closeEditor();});
 document.body.append(overlay);name.focus();
}

document.addEventListener("raky-open-cropped-grid",event=>{
 const files=event.detail?.files||[];
 if(!files.length)return;
 closeEditor();
 const overlay=node("div","editor-overlay");overlay.id="pet-grid-editor";
 const panel=node("section","editor-panel");
 const readyUpload=event.detail?.source==="ready-upload";
 panel.append(node("p","eyebrow","CADASTRO DE INVENTÁRIO"),node("h2","",readyUpload?"Adicionar vários pets":"Preencha os dados dos itens"));
 panel.append(node("p","muted",readyUpload?"As imagens já estão prontas: cada arquivo vira um cadastro separado. Não precisa recortar; você pode editar os dados de cada um antes de salvar.":"Escolha a categoria dos recortes. Cada imagem tem seu próprio cadastro e botão Salvar."));
 const categoryWrap=document.createElement("label");categoryWrap.className="crop-category-select";
 categoryWrap.append(document.createTextNode("Categoria dos itens "));
 const category=document.createElement("select");
 const categories=[
  {value:"pets",label:"Pets",variation:"",price:""},
  {value:"clothing",label:"Roupas",variation:"P",price:"0.09"},
  {value:"toys",label:"Brinquedos",variation:"B",price:"0.49"},
  {value:"vehicles",label:"Veículos",variation:"V",price:"0.49"},
  {value:"stickers",label:"Figurinhas",variation:"G",price:"0.03"},
  {value:"food",label:"Comidas",variation:"C",price:""},
  {value:"strollers",label:"Carrinhos",variation:"S",price:""}
 ];
 categories.forEach(item=>{const option=document.createElement("option");option.value=item.value;option.textContent=item.label;category.append(option);});
 categoryWrap.append(category);panel.append(categoryWrap);
 const batchPriceWrap=document.createElement("label");batchPriceWrap.className="crop-batch-price";
 batchPriceWrap.append(document.createTextNode("Valor em lote · aplicar a todos os recortes (R$) "));
 const batchPrice=document.createElement("input");batchPrice.type="text";batchPrice.inputMode="decimal";batchPrice.placeholder="Ex.: 0,09";batchPrice.autocomplete="off";
 batchPriceWrap.append(batchPrice);
 const applyBatchPriceButton=node("button","button-secondary","Aplicar valor a todos");applyBatchPriceButton.type="button";
 const batchPriceHint=node("small","muted","Digite o valor e toque em Aplicar valor a todos. Você pode ajustar cada item individualmente depois.");
 panel.append(batchPriceWrap,applyBatchPriceButton,batchPriceHint);
 const grid=node("div","crop-grid-entry-list");
 const hint=node("p","notice",readyUpload?"Cada imagem será cadastrada separadamente. Em Pets, informe a variação e o preço; o nome pode sugerir o valor Elvebredd.":"Em Pets, a variação fica livre para M, MR, FR, R, F, NFR etc. e o preço deve ser preenchido. Nas outras categorias, a variação e o preço inicial são automáticos; o preço continua editável.");
 const entries=[];
 function applyCategory(entry,value){
  const item=categories.find(c=>c.value===value)||categories[0];
  entry.variation.value=item.variation;
  entry.variation.disabled=Boolean(item.variation);
  entry.variation.placeholder=item.variation?"Variação definida pela categoria":"Ex.: M, MR, FR, R, F, NFR (opcional)";
  entry.price.value=item.price;
 }
 files.forEach((file,index)=>{
  const card=node("article","crop-grid-entry");
  const preview=node("img","crop-grid-entry-image");preview.src=URL.createObjectURL(file);preview.alt="Item "+(index+1);
  const heading=node("strong","","Item "+(index+1));
  const name=addField(card,"Nome","name","","text");
  const variation=addField(card,"Variação","variation","","text");
  const price=addField(card,"Valor (R$)","price","","text");
  const quantity=addField(card,"Quantidade","quantity","1","number");
  const save=node("button","","Salvar");save.type="button";
  const edit=node("button","button-secondary","Editar");edit.type="button";edit.hidden=true;
  const cardStatus=node("small","muted","");
  card.prepend(heading,preview);card.append(save,edit,cardStatus);grid.append(card);
  const entry={card,file,name,variation,price,quantity,save,cardStatus};entries.push(entry);
  let savedPetId=null;
  applyCategory(entry,category.value);

  edit.addEventListener("click",()=>{
   [name,variation,price,quantity].forEach(field=>field.disabled=false);
   save.disabled=false;save.textContent="Salvar alterações";edit.hidden=true;
   cardStatus.textContent="Edite os dados deste item e salve novamente.";
  });
  save.addEventListener("click",async()=>{
   const nm=name.value.trim();
   const pr=Number(price.value.trim().replace(/\\s/g,"").replace(",", "."));
   const qt=Number(quantity.value);
   if(!nm||price.value.trim()===""||!Number.isFinite(pr)||pr<0||!Number.isInteger(qt)||qt<0){cardStatus.textContent="Confira nome, valor e quantidade.";return;}
   save.disabled=true;cardStatus.textContent=savedPetId?"Salvando alterações...":"Salvando...";
   try{
    if(savedPetId){
     const {error}=await supabase.from("pets").update({name:nm,variation:variation.value.trim()||"Normal",price:pr,quantity:qt,archived:qt===0,updated_at:new Date().toISOString()}).eq("id",savedPetId);
     if(error)throw error;
     cardStatus.textContent="Alterações salvas no estoque!";save.textContent="Salvo ✓";cardStatus.classList.add("success");
    }else{
     const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
     const image_path=currentUser.id+"/"+crypto.randomUUID()+"."+ext;
     const {error:upErr}=await supabase.storage.from("pet-images").upload(image_path,file,{upsert:false,contentType:file.type});
     if(upErr)throw upErr;
     const image_url=supabase.storage.from("pet-images").getPublicUrl(image_path).data.publicUrl;
     const {data,error}=await supabase.from("pets").insert({name:nm,variation:variation.value.trim()||"Normal",price:pr,quantity:qt,image_path,image_url,archived:qt===0,created_by:currentUser.id,approval_pending:museMode,approval_excluded:false}).select("id").single();
     if(error)throw error;
     savedPetId=data.id;
     cardStatus.textContent=museMode?"Salvo na fila de aprovação.":"Salvo no estoque!";save.textContent="Salvo ✓";cardStatus.classList.add("success");
    }
    [name,variation,price,quantity].forEach(field=>field.disabled=true);
    edit.hidden=false;save.disabled=true;
    await loadPets();status.textContent=nm+" atualizado no estoque.";
   }catch(error){cardStatus.textContent="Erro ao salvar: "+error.message;save.disabled=false;}
  });
 });
 // Lista Elvebredd também disponível no cadastro em lote de pets.
 {
  loadElvebreddPets().then(result=>{
   const available=result.list.filter(item=>item&&item.name);
   entries.forEach((entry,index)=>{
    const listId="elvebredd-bulk-items-"+index;
    
    const suggestion=node("button","button-secondary","");suggestion.type="button";suggestion.hidden=true;suggestion.style.width="100%";entry.name.parentElement.after(suggestion);
    let chosen=null;
    const showOptions=()=>{
     if(category.value!=="pets"){suggestion.hidden=true;chosen=null;return;}
     chosen=null;
     const matches=closestElvebreddPets(entry.name.value.trim(),available);
     suggestion.replaceChildren();
     matches.forEach(item=>{
      const option=node("button","button-secondary",item.name+" · "+(item.type||"item"));option.type="button";option.style.width="100%";
      option.addEventListener("click",()=>{
       chosen=item;entry.name.value=item.name;suggestion.hidden=true;
       if(item.type!=="pets"){entry.cardStatus.textContent="Opção selecionada ("+item.type+"). Informe o preço manualmente.";return;}
       const converted=elvebreddPrice(item,entry.variation.value);
       if(converted===null){entry.cardStatus.textContent="Pet selecionado, mas sem valor para esta variação. Preencha manualmente.";return;}
       entry.price.value=converted.toFixed(2).replace(".",",");
       const reference=elvebreddRawValue(item,entry.variation.value),markup=Math.round(elvebreddMarkup(reference)*100);
       entry.cardStatus.textContent="Preço aplicado após o clique: "+brl(converted)+" · Elvebredd: "+brl(reference)+" · acréscimo: "+markup+"%.";
      });
      suggestion.append(option);
     });
     suggestion.hidden=matches.length===0;
     entry.cardStatus.textContent=matches.length?"Clique na opção correta do Elvebredd para aplicar o preço. Digitar não altera o valor.":"Nenhuma opção selecionada; preço atual preservado.";
    };
    entry.name.addEventListener("input",showOptions);
    entry.variation.addEventListener("input",()=>{if(chosen?.type==="pets"){const converted=elvebreddPrice(chosen,entry.variation.value);if(converted!==null)entry.price.value=converted.toFixed(2).replace(".",",");}});
    // Não aplicar preço automaticamente ao carregar a lista ou ao digitar o nome.
   });
   // Sem correspondência, mantém o nome digitado e permite cadastro manual.
  }).catch(error=>{entries.forEach(entry=>{if(!entry.save.disabled)entry.cardStatus.textContent="Lista Elvebredd indisponível; preencha nome e preço manualmente. "+error.message;});});
 }
 // Reconhecimento gratuito: só analisa cada quadradinho depois do recorte.
 // A imagem é processada no navegador; não é enviada a uma API.
 entries.forEach(entry=>{
  entry.quantity.addEventListener("input",()=>{entry.quantity.dataset.userEdited="true";});
 });
 (async()=>{
  if(!window.Tesseract?.createWorker){
   entries.forEach(entry=>{if(!entry.save.disabled)entry.cardStatus.textContent="OCR indisponível. Quantidade padrão: 1.";});
   return;
  }
  let worker;
  try{
   entries.forEach(entry=>{if(!entry.save.disabled)entry.cardStatus.textContent="Lendo quantidade da imagem...";});
   worker=await window.Tesseract.createWorker("eng",1);
   await worker.setParameters({tessedit_char_whitelist:"xX×0123456789",tessedit_pageseg_mode:"11"});
   for(const entry of entries){
    if(entry.save.disabled)continue;
    try{
     const bitmap=await createImageBitmap(entry.file);
     // Lê o quadradinho inteiro, pois o selo de quantidade pode aparecer em qualquer canto.
     const badge=document.createElement("canvas");
     badge.width=600;badge.height=600;
     const ctx=badge.getContext("2d",{willReadFrequently:true});
     ctx.imageSmoothingEnabled=false;
     ctx.drawImage(bitmap,0,0,bitmap.width,bitmap.height,0,0,badge.width,badge.height);
     bitmap.close?.();
     const pixels=ctx.getImageData(0,0,badge.width,badge.height);
     for(let p=0;p<pixels.data.length;p+=4){
      const gray=.299*pixels.data[p]+.587*pixels.data[p+1]+.114*pixels.data[p+2];
      const value=gray>155?255:0;
      pixels.data[p]=pixels.data[p+1]=pixels.data[p+2]=value;
     }
     ctx.putImageData(pixels,0,0);
     const result=await worker.recognize(badge);
     const text=(result.data?.text||"").toLowerCase().replace(/\s+/g,"");
     // Usa somente o primeiro dígito: x12, por exemplo, vira quantidade 1.
     const match=text.match(/[x×](\d)/i);
     if(match&&Number(match[1])>=1&&Number(match[1])<=9){
      if(!entry.quantity.dataset.userEdited)entry.quantity.value=match[1];
      entry.cardStatus.textContent="Quantidade reconhecida: "+match[1]+(entry.quantity.dataset.userEdited?" · você já editou":" · confira antes de salvar");
     }else{
      entry.cardStatus.textContent="Número não identificado · quantidade mantida em "+entry.quantity.value;
     }
    }catch(ocrError){
     entry.cardStatus.textContent="Não foi possível ler este número · confira a quantidade manualmente.";
    }
   }
  }catch(ocrError){
   entries.forEach(entry=>{if(!entry.save.disabled)entry.cardStatus.textContent="Falha ao iniciar OCR. Quantidade mantida manualmente.";});
  }finally{if(worker)await worker.terminate();}
 })();
 applyBatchPriceButton.addEventListener("click",()=>{
  const raw=batchPrice.value.trim();
  const value=raw.replace(/\s/g,"").replace(",",".");
  if(!/^\d+(\.\d*)?$/.test(value)){
   batchPriceHint.textContent="Digite um valor válido, por exemplo 0,09 ou 1,50.";
   return;
  }
  let applied=0;
  entries.forEach(entry=>{if(!entry.save.disabled){entry.price.value=value;applied++;}});
  batchPriceHint.textContent="Valor R$ "+value.replace(".",",")+" aplicado a "+applied+" item(ns) ainda não salvos.";
 });
 category.addEventListener("change",()=>entries.forEach(entry=>{if(!entry.save.disabled){applyCategory(entry,category.value);entry.name.dispatchEvent(new Event("input",{bubbles:true}));}}));
 const actions=node("div","editor-actions");
 const close=node("button","button-secondary","Fechar");close.type="button";close.addEventListener("click",()=>overlay.remove());
 actions.append(close);panel.append(grid,hint,actions);overlay.append(panel);
 overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});
 document.body.append(overlay);
});

const orderLabels={received:"Em verificação",awaiting_payment:"Pagamento em verificação",paid:"Pagamento confirmado",preparing:"Troca no jogo em preparação",delivered:"Pet entregue",cancelled:"Pedido cancelado"};

/* Fila de pré-aprovação: itens novos só entram no catálogo após aprovação individual. */
function updatePreapprovalTab(){
 const varietySelect=document.querySelector("#preapproval-variety");if(varietySelect)varietySelect.dataset.loaded="";
 const button=document.querySelector("#show-preapproval-button");
 if(button)button.textContent="🟡 Pré-aprovação ("+preapprovalItems.filter(p=>p.approval_pending&&!p.archived&&Number(p.quantity)>0).length+")";
}
async function loadPreapproval(){
 if(!preapprovalGrid||!preapprovalStatus)return;
 preapprovalStatus.textContent="Buscando itens aguardando aprovação...";
 const {data,error}=await supabase.from("pets").select("*").eq("approval_pending",true).eq("archived",false).gt("quantity",0).order("created_at",{ascending:true});
 if(error){preapprovalStatus.textContent="Não foi possível carregar a pré-aprovação: "+error.message;return;}
 preapprovalItems=data||[];updatePreapprovalTab();renderPreapproval();
}
const selectedPreapprovalIds=new Set();
function preapprovalVisibleRows(){
 const term=(document.querySelector("#preapproval-search")?.value||"").trim().toLocaleLowerCase("pt-BR");
 const category=document.querySelector("#preapproval-category")?.value||"";
 const variety=document.querySelector("#preapproval-variety")?.value||"";
 const priceRaw=document.querySelector("#preapproval-price-filter")?.value?.trim()||"";
 const exactPrice=priceRaw===""?null:Number(priceRaw);
 const sort=document.querySelector("#preapproval-sort")?.value||"oldest";
 const rows=preapprovalItems.filter(p=>p.approval_pending&&!p.archived&&Number(p.quantity)>0&&(!term||String(p.name||"").toLocaleLowerCase("pt-BR").includes(term))&&(!category||inventoryCategory(p)===category)&&(!variety||String(p.variation||"Normal").trim().toUpperCase()===(variety==="Normal"?"NORMAL":variety))&&(exactPrice===null||Number(p.price)===exactPrice));
 rows.sort((a,b)=>sort==="price-asc"?Number(a.price||0)-Number(b.price||0):sort==="price-desc"?Number(b.price||0)-Number(a.price||0):sort==="name"?String(a.name||"").localeCompare(String(b.name||""),"pt-BR"):new Date(a.created_at||0)-new Date(b.created_at||0));
 return rows;
}
function updatePreapprovalSelection(rows){
 const visibleIds=new Set(rows.map(p=>String(p.id)));
 const selectedVisible=rows.filter(p=>selectedPreapprovalIds.has(String(p.id))).length;
 const count=document.querySelector("#preapproval-selected-count");
 const selectAll=document.querySelector("#preapproval-select-all");
 const approveSelected=document.querySelector("#preapproval-approve-selected");
 if(count)count.textContent=selectedVisible+" selecionado(s)";
 if(selectAll){selectAll.checked=rows.length>0&&selectedVisible===rows.length;selectAll.indeterminate=selectedVisible>0&&selectedVisible<rows.length;}
 if(approveSelected){approveSelected.disabled=selectedVisible===0;approveSelected.textContent=selectedVisible?"Aprovar selecionados e publicar ("+selectedVisible+")":"Aprovar selecionados e publicar";}
 const bulkPriceButton=document.querySelector("#preapproval-apply-bulk-price");
 if(bulkPriceButton)bulkPriceButton.disabled=selectedVisible===0;
 for(const id of [...selectedPreapprovalIds])if(!preapprovalItems.some(p=>String(p.id)===id))selectedPreapprovalIds.delete(id);
}
async function updateMuseReviewTab(){const b=document.querySelector("#show-muse-review-button");if(!b)return;const r=await supabase.from("muse_change_suggestions").select("id",{count:"exact",head:true}).eq("status","pending");if(!r.error)b.textContent="📝 O que a Muse alterou ("+(r.count||0)+")";}
async function approveMuseSuggestion(item){
 const p=item.proposed_data||{};
 const current=await supabase.from("pets").select("*").eq("id",item.pet_id).maybeSingle();
 if(current.error)throw current.error;
 if(!current.data)throw new Error("O pet original não foi encontrado. A proposta continua pendente.");
 const pet=current.data;
 if(pet.archived||Number(pet.quantity)<=0)throw new Error("Este pet está arquivado ou sem estoque. A proposta continua pendente.");
 const updateData={name:p.name,variation:p.variation,price:p.price,quantity:p.quantity,approval_pending:!!pet.approval_pending,updated_at:new Date().toISOString(),...(p.image_path?{image_path:p.image_path,image_url:p.image_url}:{})};
 const u=await supabase.from("pets").update(updateData).eq("id",item.pet_id).select("id").maybeSingle();
 if(u.error)throw u.error;
 if(!u.data)throw new Error("Não foi possível aplicar a proposta. Ela continua pendente.");
 if(!pet.approval_pending){
  const pub=await supabase.rpc("publish_changes");
  if(pub.error){
   const rollback={name:pet.name,variation:pet.variation,price:pet.price,quantity:pet.quantity,approval_pending:!!pet.approval_pending,updated_at:new Date().toISOString(),image_path:pet.image_path||null,image_url:pet.image_url||null};
   const rb=await supabase.from("pets").update(rollback).eq("id",item.pet_id);
   throw new Error("Falha ao atualizar a loja: "+pub.error.message+(rb.error?" · Falha ao restaurar: "+rb.error.message:" · Dados originais restaurados."));
  }
 }
 const d=await supabase.from("muse_change_suggestions").update({status:"approved",reviewed_at:new Date().toISOString(),reviewed_by:currentUser?.id}).eq("id",item.id).eq("status","pending");
 if(d.error)throw new Error("Alteração aplicada, mas a proposta não foi atualizada: "+d.error.message);
 return true;
}
async function approveSelectedMuseSuggestions(){
 const ids=[...selectedMuseSuggestionIds];
 if(!ids.length)return;
 const button=document.querySelector("#muse-approve-selected");if(button)button.disabled=true;
 const selectAll=document.querySelector("#muse-review-select-all");if(selectAll)selectAll.disabled=true;
 let approved=0,failed=[];
 try{
  const r=await supabase.from("muse_change_suggestions").select("*,pets(name,image_url)").in("id",ids).eq("status","pending");
  if(r.error)throw r.error;
  for(const item of r.data||[]){
   try{await approveMuseSuggestion(item);approved++;selectedMuseSuggestionIds.delete(String(item.id));}
   catch(error){failed.push((item.pets?.name||item.original_data?.name||"Item")+": "+error.message);}
  }
  await loadMuseReview();await loadPreapproval();await loadPets();
  museReviewStatus.textContent=approved+" alteração(ões) aprovada(s) e publicada(s)."+(failed.length?" Falhas: "+failed.join(" | "):"");
 }catch(error){museReviewStatus.textContent="Não foi possível concluir a aprovação em lote: "+error.message;}
 finally{if(button)button.disabled=false;if(selectAll)selectAll.disabled=false;}
}
function normalizeMuseCreateText(value){
 return String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
}
function preapprovalPhotoKey(name,variation=""){
 return normalizeMuseCreateText(name)+"|"+String(variation||"").trim().toUpperCase().replace(/\\s+/g,"");
}
async function savePreapprovalPhoto(item,path,url){
 const result=await supabase.from("pets").update({image_path:path,image_url:url,updated_at:new Date().toISOString()})
  .eq("id",item.id).eq("approval_pending",true).eq("approval_excluded",false).eq("archived",false).gt("quantity",0).select("id").maybeSingle();
 if(result.error)throw result.error;
 if(!result.data)throw new Error("Item "+item.name+" não está mais na pré-aprovação.");
 item.image_path=path;item.image_url=url;
}
async function autoMatchPreapprovalPhotos(){
 const button=document.querySelector("#preapproval-auto-match-photos"),note=document.querySelector("#preapproval-photo-import-status");
 if(!button||!note)return;
 button.disabled=true;note.textContent="Procurando fotos existentes com nome e variação correspondentes...";
 try{
  const result=await supabase.from("pets").select("name,variation,image_path,image_url").eq("archived",false).not("image_url","is",null);
  if(result.error)throw result.error;
  const byKey=new Map();
  for(const row of result.data||[]){
   if(!row.image_url)continue;
   const key=preapprovalPhotoKey(row.name,row.variation);
   if(!byKey.has(key))byKey.set(key,new Set());
   byKey.get(key).add(JSON.stringify({path:row.image_path||null,url:row.image_url}));
  }
  let matched=0,ambiguous=0;
  for(const item of preapprovalItems.filter(p=>p.approval_pending&&!p.approval_excluded&&!p.archived&&Number(p.quantity)>0&&!p.image_url)){
   const choices=byKey.get(preapprovalPhotoKey(item.name,item.variation));
   if(!choices?.size)continue;
   if(choices.size!==1){ambiguous++;continue;}
   const photo=JSON.parse([...choices][0]);
   await savePreapprovalPhoto(item,photo.path,photo.url);matched++;
  }
  renderPreapproval();
  note.textContent=matched+" foto(s) associada(s) automaticamente. "+ambiguous+" correspondência(s) ambígua(s) ficaram sem alteração. Nenhum item foi aprovado ou publicado.";
 }catch(error){note.textContent="Falha ao procurar fotos: "+error.message;}
 finally{button.disabled=false;}
}
async function importPreapprovalPhotoUrls(){
 const input=document.querySelector("#preapproval-photo-json"),button=document.querySelector("#preapproval-import-photo-urls"),note=document.querySelector("#preapproval-photo-import-status");
 if(!input||!button||!note)return;
 button.disabled=true;
 try{
  const parsed=JSON.parse(input.value||"[]"),rows=Array.isArray(parsed)?parsed:[parsed];
  if(!rows.length)throw new Error("Cole uma lista JSON com fotos.");
  if(rows.length>500)throw new Error("O limite é 500 fotos por lote.");
  const byKey=new Map(preapprovalItems.filter(p=>p.approval_pending&&!p.approval_excluded&&!p.archived&&Number(p.quantity)>0).map(p=>[preapprovalPhotoKey(p.name,p.variation),p]));
  const seen=new Set();let saved=0;const skipped=[];
  for(let i=0;i<rows.length;i++){
   const row=rows[i]||{},name=String(row.name||"").trim(),variation=String(row.variation||"").trim();
   const url=String(row.image_url||row.photo_url||"").trim();
   if(!name||!url)throw new Error("Linha "+(i+1)+": informe name e image_url (ou photo_url).");
   if(!url.toLowerCase().startsWith("https://"))throw new Error("Linha "+(i+1)+": a foto precisa ter URL HTTPS pública.");
   const key=preapprovalPhotoKey(name,variation);
   if(seen.has(key))throw new Error("Nome/variação repetido no JSON: "+name);
   seen.add(key);
   const item=byKey.get(key);
   if(!item){skipped.push(name+" ("+(variation||"Normal")+"): não encontrado");continue;}
   await savePreapprovalPhoto(item,null,url);saved++;
  }
  await loadPreapproval();note.textContent=saved+" foto(s) vinculada(s). "+skipped.length+" item(ns) não encontrados. Itens continuam na pré-aprovação.";
 }catch(error){note.textContent="Importação de fotos não concluída: "+error.message;}
 finally{button.disabled=false;}
}
async function uploadPreapprovalPhotoFiles(){
 const input=document.querySelector("#preapproval-photo-files"),button=document.querySelector("#preapproval-upload-photo-files"),note=document.querySelector("#preapproval-photo-import-status");
 if(!input||!button||!note)return;
 const files=[...(input.files||[])];if(!files.length){note.textContent="Selecione as imagens primeiro.";return;}
 button.disabled=true;
 try{
  const pending=preapprovalItems.filter(p=>p.approval_pending&&!p.approval_excluded&&!p.archived&&Number(p.quantity)>0);
  const byName=new Map();
  for(const item of pending){const key=normalizeMuseCreateText(item.name);if(!byName.has(key))byName.set(key,[]);byName.get(key).push(item);}
  let saved=0;const skipped=[];
  for(const file of files){
   if(!file.type.startsWith("image/")){skipped.push(file.name+": arquivo não é imagem");continue;}
   const stem=file.name.replace(/\.[^.]+$/,""),matches=byName.get(normalizeMuseCreateText(stem))||[];
   if(matches.length!==1){skipped.push(file.name+": "+(matches.length?"nome duplicado; use JSON com variação":"nome não encontrado"));continue;}
   const item=matches[0],ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
   const path=currentUser.id+"/"+crypto.randomUUID()+"."+ext;
   const uploaded=await supabase.storage.from("pet-images").upload(path,file,{upsert:false,contentType:file.type});
   if(uploaded.error)throw new Error(file.name+": "+uploaded.error.message);
   const url=supabase.storage.from("pet-images").getPublicUrl(path).data.publicUrl;
   await savePreapprovalPhoto(item,path,url);saved++;
  }
  await loadPreapproval();
  note.textContent=saved+" foto(s) enviada(s) e vinculada(s). "+skipped.length+" arquivo(s) ignorado(s). Nenhum item foi aprovado ou publicado."+(skipped.length?" Detalhes: "+skipped.slice(0,8).join(" · "):"");
 }catch(error){note.textContent="Envio de fotos interrompido: "+error.message;}
 finally{button.disabled=false;input.value="";}
}
async function uploadPreapprovalPhotoZip(){
 const input=document.querySelector("#preapproval-photo-zip"),button=document.querySelector("#preapproval-upload-photo-zip"),note=document.querySelector("#preapproval-photo-import-status");
 if(!input||!button||!note)return;
 const archive=input.files?.[0];if(!archive){note.textContent="Selecione um arquivo ZIP primeiro.";return;}
 if(!window.JSZip){note.textContent="O leitor ZIP não carregou. Atualize a página e tente novamente.";return;}
 button.disabled=true;note.textContent="Lendo o ZIP e preparando as imagens...";
 try{
  const zip=await window.JSZip.loadAsync(archive),files=[];
  for(const [zipPath,entry] of Object.entries(zip.files)){
   if(entry.dir||zipPath.split("/").some(part=>part.startsWith("__MACOSX"))||zipPath.split("/").pop().startsWith("."))continue;
   const filename=zipPath.split("/").pop();
   if(!/\.(jpe?g|png|webp|gif|avif)$/i.test(filename))continue;
   const blob=await entry.async("blob");
   const type=blob.type||({jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",gif:"image/gif",avif:"image/avif"}[filename.split(".").pop().toLowerCase()]||"application/octet-stream");
   files.push(new File([blob],filename,{type}));
  }
  if(!files.length)throw new Error("Não encontrei imagens JPG, PNG, WEBP, GIF ou AVIF dentro do ZIP.");
  const pending=preapprovalItems.filter(p=>p.approval_pending&&!p.approval_excluded&&!p.archived&&Number(p.quantity)>0);
  const byName=new Map();
  for(const item of pending){const key=normalizeMuseCreateText(item.name);if(!byName.has(key))byName.set(key,[]);byName.get(key).push(item);}
  let saved=0;const skipped=[];
  for(const file of files){
   const stem=file.name.replace(/\.[^.]+$/,""),matches=byName.get(normalizeMuseCreateText(stem))||[];
   if(matches.length!==1){skipped.push(file.name+": "+(matches.length?"nome repetido na pré-aprovação":"item não encontrado"));continue;}
   const item=matches[0],ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
   const path=currentUser.id+"/"+crypto.randomUUID()+"."+ext;
   const uploaded=await supabase.storage.from("pet-images").upload(path,file,{upsert:false,contentType:file.type||"image/jpeg"});
   if(uploaded.error)throw new Error(file.name+": "+uploaded.error.message);
   const url=supabase.storage.from("pet-images").getPublicUrl(path).data.publicUrl;
   await savePreapprovalPhoto(item,path,url);saved++;
   note.textContent="Processando ZIP: "+saved+"/"+files.length+" foto(s) vinculada(s)...";
  }
  await loadPreapproval();
  note.textContent=saved+" foto(s) do ZIP vinculada(s). "+skipped.length+" arquivo(s) ignorado(s). Nenhum item foi aprovado ou publicado."+(skipped.length?" Detalhes: "+skipped.slice(0,10).join(" · "):"");
 }catch(error){note.textContent="Não foi possível importar o ZIP: "+error.message;}
 finally{button.disabled=false;input.value="";}
}
function parseMuseBulkCreateInput(raw){
 const source=String(raw||"").trim();if(!source)throw new Error("Cole o JSON primeiro.");
 let rows;try{const parsed=JSON.parse(source);rows=Array.isArray(parsed)?parsed:[parsed];}catch(error){throw new Error("JSON inválido: "+error.message);}
 if(!rows.length)throw new Error("O JSON não contém itens.");
 if(rows.length>500)throw new Error("O limite é 500 itens por lote.");
 const categoryAliases={pet:"pet",pets:"pet",clothing:"clothing",roupa:"clothing",roupas:"clothing",toy:"toy",toys:"toy",brinquedo:"toy",brinquedos:"toy",vehicle:"vehicle",vehicles:"vehicle",veiculo:"vehicle",veiculos:"vehicle",sticker:"sticker",stickers:"sticker",figurinha:"sticker",figurinhas:"sticker",food:"food",comida:"food",comidas:"food",stroller:"stroller",strollers:"stroller",carrinho:"stroller",carrinhos:"stroller"};
 const codes={clothing:"P",sticker:"G",toy:"B",vehicle:"V",food:"C",stroller:"S"};
 return rows.map((row,index)=>{
  const line=index+1;if(!row||typeof row!=="object"||Array.isArray(row))throw new Error("Item "+line+": objeto inválido.");
  const name=String(row.name??"").trim();if(!name)throw new Error("Item "+line+": informe name.");
  const rawCategory=normalizeMuseCreateText(row.category).replace(/ /g,"");
  const category=categoryAliases[rawCategory];if(!category)throw new Error("Item "+line+": category inválida. Use pet, toy, vehicle, clothing, sticker, food ou stroller.");
  const suppliedVariation=String(row.variation??"").trim();
  // Normalize case and whitespace before checking the one-letter internal code.
  const suppliedCode=suppliedVariation.toUpperCase().replace(/\s+/g,"");
  let variation=category==="pet"?(suppliedVariation||"Normal"):codes[category];
  if(category!=="pet"&&suppliedCode&&suppliedCode!==codes[category])
   throw new Error("Item "+line+": para a categoria "+category+", variation deve ser "+codes[category]+" (código interno).");
  if(variation.length>20)throw new Error("Item "+line+": variation pode ter no máximo 20 caracteres.");
  const quantity=Number(row.quantity);if(row.quantity===undefined||row.quantity===""||!Number.isInteger(quantity)||quantity<0)throw new Error("Item "+line+": quantity deve ser um inteiro maior ou igual a zero.");
  const priceRaw=String(row.price??"").trim().replace(/,/g,".");const price=Number(priceRaw);
  if(!priceRaw||!Number.isFinite(price)||price<0)throw new Error("Item "+line+": price deve ser um número maior ou igual a zero.");
  return {name,variation,category,quantity,price};
 });
}
async function importMuseBulkCreate(){
 const input=document.querySelector("#muse-bulk-create-data"),button=document.querySelector("#muse-bulk-create-button"),note=document.querySelector("#muse-bulk-create-status");
 if(!note){console.error("Importador Muse: elemento de status não encontrado.");return;}
 // Limpa sempre o resultado anterior, inclusive quando a validação inicial falhar.
 note.textContent="";
 if(button)button.disabled=true;
 try{
  if(!input)throw new Error("Campo de dados do importador não foi encontrado. Recarregue o painel.");
  if(!button)throw new Error("Botão do importador não foi encontrado. Recarregue o painel.");
  if(!museMode)throw new Error("Ative o Modo Muse antes de cadastrar em lote.");
  if(!currentUser)throw new Error("Entre na conta administradora antes de importar.");
  note.textContent="Validando os itens e procurando duplicados no inventário e na pré-aprovação...";
  const rows=parseMuseBulkCreateInput(input.value);
  const existingKeys=new Set();let start=0,pageSize=1000;
  while(true){
   const result=await supabase.from("pets").select("name,variation").range(start,start+pageSize-1);
   if(result.error)throw result.error;
   const batch=result.data||[];
   for(const pet of batch)existingKeys.add(normalizeMuseCreateText(pet.name)+"|"+String(pet.variation||"Normal").trim().toUpperCase());
   if(batch.length<pageSize)break;
   start+=pageSize;
  }
  const accepted=[],skipped=[];
  for(const row of rows){
   const key=normalizeMuseCreateText(row.name)+"|"+row.variation.trim().toUpperCase();
   if(existingKeys.has(key)){skipped.push(row.name+" ("+row.variation+"): duplicado");continue;}
   existingKeys.add(key);
   accepted.push({name:row.name,variation:row.variation,price:row.price,quantity:row.quantity,image_path:null,image_url:null,archived:false,created_by:currentUser.id,approval_pending:true,approval_excluded:false});
  }
  if(!accepted.length){
   note.textContent="Nenhum cadastro criado: os "+skipped.length+" item(ns) enviados já existem. "+skipped.slice(0,6).join(" · ");
   return;
  }
  note.textContent="Enviando "+accepted.length+" item(ns) para a pré-aprovação...";
  const inserted=await supabase.from("pets").insert(accepted).select("id");
  if(inserted.error)throw new Error("O banco recusou o lote. Nenhum item foi cadastrado: "+inserted.error.message);
  const insertedRows=inserted.data||[];
  if(insertedRows.length!==accepted.length)throw new Error("O banco não confirmou todos os itens enviados. Confira a pré-aprovação antes de repetir o lote.");
  await Promise.all([loadPets(),loadPreapproval()]);
  note.textContent=insertedRows.length+" item(ns) novo(s) enviados à pré-aprovação. "+skipped.length+" duplicado(s) ignorado(s). Nenhum item foi publicado."+(skipped.length?" Duplicados: "+skipped.slice(0,8).join(" · "):"");
 }catch(error){
  const message=error&&error.message?error.message:String(error);
  note.textContent="Importação não concluída: "+message;
  console.error("Falha no cadastro em lote da Muse:",error);
 }finally{
  if(button)button.disabled=false;
 }
}
function parseMuseBulkInput(raw){
 const source=String(raw||"").trim();if(!source)throw new Error("Cole os dados primeiro.");
 let rows;
 if(source.startsWith("[")||source.startsWith("{")){
  const parsed=JSON.parse(source);rows=Array.isArray(parsed)?parsed:[parsed];
 }else{
  const lines=source.split(/\r?\n/).filter(x=>x.trim());if(lines.length<2)throw new Error("CSV precisa de cabeçalho e pelo menos uma linha.");
  const delimiter=lines[0].includes(";")?";":lines[0].includes("\t")?"\t":",";
  const split=line=>line.split(delimiter).map(x=>x.trim().replace(/^["']|["']$/g,""));
  const headers=split(lines[0]).map(x=>x.toLowerCase());
  rows=lines.slice(1).map(line=>{const cells=split(line),obj={};headers.forEach((h,i)=>obj[h]=cells[i]??"");return obj;});
 }
 if(!rows.length)throw new Error("Nenhuma linha encontrada.");
 if(rows.length>500)throw new Error("Envie no máximo 500 itens por lote.");
 return rows.map((row,i)=>{
  if(!row||typeof row!=="object"||Array.isArray(row))throw new Error("Linha "+(i+1)+" inválida.");
  const id=String(row.id??row.pet_id??"").trim();if(!id)throw new Error("Linha "+(i+1)+": informe id.");
  if(Object.prototype.hasOwnProperty.call(row,"price")||Object.prototype.hasOwnProperty.call(row,"preço"))throw new Error("Linha "+(i+1)+": remova a coluna price/preço. Preços não são importados.");
  const hasName=row.name!==undefined&&String(row.name).trim()!=="";
  const hasQty=row.quantity!==undefined&&String(row.quantity).trim()!=="";
  if(!hasName&&!hasQty)throw new Error("Linha "+(i+1)+": informe name e/ou quantity.");
  let quantity;
  if(hasQty){quantity=Number(row.quantity);if(!Number.isInteger(quantity)||quantity<0)throw new Error("Linha "+(i+1)+": quantity deve ser inteiro maior ou igual a zero.");}
  return {id,name:hasName?String(row.name).trim():null,quantity:hasQty?quantity:null};
 });
}
async function importMuseBulkSuggestions(){
 const input=document.querySelector("#muse-bulk-import-data"),button=document.querySelector("#muse-bulk-import-button"),note=document.querySelector("#muse-bulk-import-status");
 if(!input||!button||!note)return;
 if(!museMode){note.textContent="Ative o Modo Muse antes de importar.";return;}
 button.disabled=true;note.textContent="Validando itens e propostas existentes...";
 try{
  const rows=parseMuseBulkInput(input.value),byId=new Map();
  for(const row of rows){if(byId.has(row.id))throw new Error("ID repetido no arquivo: "+row.id);byId.set(row.id,row);}
  const ids=[...byId.keys()];
  const found=await supabase.from("pets").select("id,name,variation,price,quantity,image_path,image_url,approval_pending,approval_excluded,archived").in("id",ids);
  if(found.error)throw found.error;
  const petsById=new Map((found.data||[]).map(p=>[String(p.id),p]));
  const existing=await supabase.from("muse_change_suggestions").select("pet_id").in("pet_id",ids).eq("status","pending");
  if(existing.error)throw existing.error;
  const pendingIds=new Set((existing.data||[]).map(x=>String(x.pet_id)));
  const proposals=[],skipped=[];
  for(const row of rows){
   const pet=petsById.get(row.id);
   if(!pet){skipped.push(row.id+": ID não encontrado");continue;}
   if(pet.archived||pet.approval_excluded){skipped.push(row.id+": item arquivado/excluído");continue;}
   if(pendingIds.has(row.id)){skipped.push(row.id+": já tem proposta pendente");continue;}
   const proposed={name:row.name??pet.name,variation:pet.variation,price:pet.price,quantity:row.quantity??pet.quantity,image_path:pet.image_path||null,image_url:pet.image_url||null};
   if(proposed.name===pet.name&&Number(proposed.quantity)===Number(pet.quantity)){skipped.push(row.id+": sem mudança");continue;}
   proposals.push({pet_id:pet.id,proposed_data:proposed,original_data:{name:pet.name,variation:pet.variation,price:pet.price,quantity:pet.quantity,image_path:pet.image_path||null,image_url:pet.image_url||null},created_by:currentUser.id});
  }
  let saved=0;
  for(let i=0;i<proposals.length;i+=40){
   const batch=proposals.slice(i,i+40),result=await supabase.from("muse_change_suggestions").insert(batch);
   if(result.error)throw new Error("Lote salvo parcialmente ("+saved+" propostas). Falha no próximo bloco: "+result.error.message);
   saved+=batch.length;
  }
  await updateMuseReviewTab();await loadMuseReview();
  note.textContent=saved+" proposta(s) criada(s), sem alterar originais ou preços. "+skipped.length+" ignorado(s)."+(skipped.length?" Detalhes: "+skipped.slice(0,8).join(" · "):"");
 }catch(error){note.textContent="Importação não concluída: "+error.message;}
 finally{button.disabled=false;}
}
function museSuggestionCategory(item){
 const p=item.proposed_data||{},code=String(p.variation||"").trim().toUpperCase();
 if(code==="P")return "clothing";if(code==="G")return "sticker";if(code==="B")return "toy";if(code==="V")return "vehicle";if(code==="C")return "food";if(code==="S")return "stroller";return "pet";
}
function museSuggestionVariationMatches(item,filter){
 const code=String(item.proposed_data?.variation||"Normal").trim().toUpperCase();
 if(filter==="normal")return !code||code==="NORMAL";
 if(filter==="neon")return code.startsWith("N")&&!code.startsWith("NR");
 if(filter==="mega")return code.startsWith("M");
 if(filter==="flyride")return code.includes("F")||code.includes("R");
 if(filter==="other")return code!=="NORMAL"&&!code.startsWith("N")&&!code.startsWith("M")&&!code.includes("F")&&!code.includes("R");
 return true;
}
async function loadMuseReview(){
 if(!museReviewGrid)return;
 museReviewStatus.textContent="Carregando propostas...";
 const r=await supabase.from("muse_change_suggestions").select("*,pets(name,image_url)").order("created_at",{ascending:false});
 if(r.error){museReviewStatus.textContent="Erro: "+r.error.message;return;}
 const all=(r.data||[]).filter(x=>x.status==="pending");
 const term=(document.querySelector("#muse-review-search")?.value||"").trim().toLocaleLowerCase("pt-BR");
 const category=document.querySelector("#muse-review-category")?.value||"all";
 const variation=document.querySelector("#muse-review-variation")?.value||"all";
 const sort=document.querySelector("#muse-review-price-sort")?.value||"price-desc";
 const list=all.filter(item=>{
  const p=item.proposed_data||{},name=String(p.name||item.pets?.name||item.original_data?.name||"").toLocaleLowerCase("pt-BR");
  return (!term||name.includes(term))&&(category==="all"||museSuggestionCategory(item)===category)&&museSuggestionVariationMatches(item,variation);
 }).sort((a,b)=>{
  const delta=Number(a.proposed_data?.price||0)-Number(b.proposed_data?.price||0);
  if(sort==="price-asc"&&delta!==0)return delta;
  if(sort==="price-desc"&&delta!==0)return -delta;
  return String(a.proposed_data?.name||"").localeCompare(String(b.proposed_data?.name||""),"pt-BR");
 });
 for(const id of [...selectedMuseSuggestionIds])if(!all.some(x=>String(x.id)===id))selectedMuseSuggestionIds.delete(id);
 museReviewGrid.replaceChildren();
 const toolbar=document.querySelector("#muse-review-toolbar");if(toolbar)toolbar.hidden=!all.length;
 const selectAll=document.querySelector("#muse-review-select-all");
 if(selectAll){selectAll.checked=list.length>0&&list.every(x=>selectedMuseSuggestionIds.has(String(x.id)));selectAll.indeterminate=list.some(x=>selectedMuseSuggestionIds.has(String(x.id)))&&!selectAll.checked;}
 const selectedCount=list.filter(x=>selectedMuseSuggestionIds.has(String(x.id))).length;
 const countEl=document.querySelector("#muse-review-selected-count");if(countEl)countEl.textContent=selectedCount+" selecionado(s)";
 const bulkButton=document.querySelector("#muse-approve-selected");if(bulkButton){bulkButton.disabled=!selectedCount;bulkButton.textContent=selectedCount?"Publicar selecionados ("+selectedCount+")":"Publicar selecionados";}
 const bulkPanel=document.querySelector("#muse-review-bulk-panel");if(bulkPanel){bulkPanel.hidden=!selectedCount;if(!selectedCount)bulkPanel.open=false;}
 if(!list.length)museReviewGrid.append(node("p","notice",all.length?"Nenhuma proposta corresponde aos filtros.":"Não há alterações aguardando revisão."));
 for(const item of list){
  const p=item.proposed_data||{},o=item.original_data||{},card=node("article","muse-review-card");card.dataset.suggestionId=item.id;
  const pick=node("label","muse-review-select"),checkbox=document.createElement("input");checkbox.type="checkbox";checkbox.checked=selectedMuseSuggestionIds.has(String(item.id));checkbox.setAttribute("aria-label","Selecionar proposta de "+(item.pets?.name||o.name||"item"));
  checkbox.addEventListener("change",()=>{if(checkbox.checked)selectedMuseSuggestionIds.add(String(item.id));else selectedMuseSuggestionIds.delete(String(item.id));loadMuseReviewSelectionState(list);});
  pick.append(checkbox,node("span","","Selecionar"));card.append(pick,node("strong","",item.pets?.name||o.name||"Item"),node("small","muted",new Date(item.created_at).toLocaleString("pt-BR")+" · Aguardando"));
  const diff=node("div","muse-comparison");
  [["Nome",o.name,p.name],["Categoria",museSuggestionCategory({proposed_data:{variation:o.variation}}),museSuggestionCategory(item)],["Variação",o.variation,p.variation],["Preço",brl(o.price),brl(p.price)],["Quantidade",o.quantity,p.quantity],["Foto",o.image_url?"Atual":"Sem foto",p.image_url?"Nova foto":"Mantida"]].forEach(([label,before,after])=>{const row=node("div","muse-diff-row");row.append(node("span","",label),node("span","",String(before??"—")),node("strong","",String(after??"—")));diff.append(row);});
  const photoBox=node("div","muse-photo-comparison"),currentPhoto=o.image_url||item.pets?.image_url||"",proposedPhoto=p.image_url||currentPhoto;
  const addReviewPhoto=(label,url,alt)=>{const wrap=node("div","muse-photo-option");wrap.append(node("strong","",label));if(url){const img=node("img","muse-review-image");img.src=url;img.alt=alt;img.loading="lazy";wrap.append(img);}else wrap.append(node("div","muse-no-photo","Sem foto disponível"));photoBox.append(wrap);};
  addReviewPhoto("Foto atual",currentPhoto,"Foto atual de "+(item.pets?.name||o.name||"item"));addReviewPhoto(p.image_url?"Foto proposta":"Foto mantida",proposedPhoto,"Foto proposta de "+(p.name||o.name||"item"));card.append(photoBox,diff);
  const actions=node("div","muse-review-actions"),yes=node("button","","Aprovar alteração"),no=node("button","button-secondary","Rejeitar");yes.type=no.type="button";
  yes.addEventListener("click",async()=>{yes.disabled=true;try{await approveMuseSuggestion(item);selectedMuseSuggestionIds.delete(String(item.id));await loadMuseReview();await loadPreapproval();await loadPets();}catch(e){yes.disabled=false;museReviewStatus.textContent=e.message;}});
  no.addEventListener("click",async()=>{no.disabled=true;const d=await supabase.from("muse_change_suggestions").update({status:"rejected",reviewed_at:new Date().toISOString(),reviewed_by:currentUser?.id}).eq("id",item.id).eq("status","pending");if(d.error){no.disabled=false;museReviewStatus.textContent=d.error.message;}else{selectedMuseSuggestionIds.delete(String(item.id));await loadMuseReview();}});
  actions.append(yes,no);card.append(actions);museReviewGrid.append(card);
 }
 museReviewStatus.textContent=list.length+" proposta(s) exibida(s) de "+all.length+" aguardando revisão. Edições em lote alteram somente as propostas; nada é aplicado ao inventário até a aprovação.";
 await updateMuseReviewTab();
}
function loadMuseReviewSelectionState(list){
 const visible=list||[];
 const total=visible.filter(x=>selectedMuseSuggestionIds.has(String(x.id))).length;
 const count=document.querySelector("#muse-review-selected-count");if(count)count.textContent=total+" selecionado(s)";
 const button=document.querySelector("#muse-approve-selected");if(button){button.disabled=!total;button.textContent=total?"Publicar selecionados ("+total+")":"Publicar selecionados";}
 const all=document.querySelector("#muse-review-select-all");if(all){all.checked=visible.length>0&&total===visible.length;all.indeterminate=total>0&&total<visible.length;}
 const panel=document.querySelector("#muse-review-bulk-panel");if(panel){panel.hidden=!total;if(!total)panel.open=false;}
}
async function applyMuseReviewBulkChange(field){
 const selected=[...selectedMuseSuggestionIds];
 if(!selected.length){museReviewStatus.textContent="Selecione propostas primeiro.";return;}
 let patch={};
 if(field==="price"){
  const raw=(document.querySelector("#muse-review-bulk-price")?.value||"").trim().replace(",",".");const value=Number(raw);
  if(!raw||!Number.isFinite(value)||value<0){museReviewStatus.textContent="Informe um preço válido.";return;}patch.price=value;
 }else if(field==="variation"){
  const value=(document.querySelector("#muse-review-bulk-variation")?.value||"").trim();patch.variation=value||"Normal";
 }else if(field==="category"){
  const value=document.querySelector("#muse-review-bulk-category")?.value;
  const codes={pet:"Normal",toy:"B",clothing:"P",vehicle:"V",sticker:"G",food:"C",stroller:"S"};
  if(!value){museReviewStatus.textContent="Escolha uma categoria.";return;}patch.variation=codes[value];
 }
 const buttons=["price","variation","category"].map(k=>document.querySelector("#muse-review-bulk-"+k+"-button"));
 buttons.forEach(b=>{if(b)b.disabled=true;});
 try{
  const {data,error}=await supabase.from("muse_change_suggestions").select("id,proposed_data").in("id",selected).eq("status","pending");
  if(error)throw error;
  let changed=0,failed=[];
  for(const item of data||[]){
   const proposed={...(item.proposed_data||{}),...patch};
   const result=await supabase.from("muse_change_suggestions").update({proposed_data:proposed}).eq("id",item.id).eq("status","pending").select("id").maybeSingle();
   if(result.error||!result.data)failed.push(item.id);else changed++;
  }
  await loadMuseReview();
  museReviewStatus.textContent=changed+" proposta(s) atualizada(s)"+(failed.length?"; "+failed.length+" falha(s).":"; ainda aguardam sua aprovação. Nenhum item foi aplicado ou publicado.");
 }catch(error){museReviewStatus.textContent="Não foi possível editar as propostas: "+error.message;}
 finally{buttons.forEach(b=>{if(b)b.disabled=false;});}
}
function showMuseReview(){inventoryView.hidden=true;varietiesView.hidden=true;ordersView.hidden=true;if(preapprovalView)preapprovalView.hidden=true;if(museReviewView)museReviewView.hidden=false;if(bulkPhotosView)bulkPhotosView.hidden=true;const cv=document.querySelector("#collages-view");if(cv)cv.hidden=true;loadMuseReview();}
function renderPreapproval(){
 if(!preapprovalGrid)return;
 const rows=preapprovalVisibleRows();
 preapprovalGrid.replaceChildren();
 const excludedCount=rows.filter(p=>p.approval_excluded).length;
 preapprovalStatus.textContent=rows.length+" item(ns) elegíveis encontrados · "+excludedCount+" com selo Excluído. Marque “Selecionar todos” para liberar a fila inteira e publicar.";
 updatePreapprovalSelection(rows);
 if(!rows.length){preapprovalGrid.append(node("div","notice","Nenhum item encontrado com esses filtros. 💚"));return;}
 for(const pet of rows){
  const card=node("article","preapproval-card");card.dataset.petId=pet.id;
  const selectLabel=node("label","preapproval-card-select");
  const select=document.createElement("input");select.type="checkbox";select.checked=selectedPreapprovalIds.has(String(pet.id));select.setAttribute("aria-label","Selecionar "+pet.name);
  select.addEventListener("change",()=>{if(select.checked)selectedPreapprovalIds.add(String(pet.id));else selectedPreapprovalIds.delete(String(pet.id));updatePreapprovalSelection(preapprovalVisibleRows());});
  selectLabel.append(select,node("span","","Selecionar"));
  const img=node("img","preapproval-image");img.alt=pet.name;img.src=pet.image_url||"";if(!pet.image_url)img.hidden=true;img.addEventListener("error",()=>img.hidden=true);
  const photoActions=node("div","preapproval-photo-actions");
  const photoButton=node("button","button-secondary","✂️ Alterar / cortar foto");photoButton.type="button";
  const photoInput=document.createElement("input");photoInput.type="file";photoInput.accept="image/*";photoInput.hidden=true;photoInput.setAttribute("aria-label","Escolher nova foto para "+pet.name);
  photoButton.addEventListener("click",()=>photoInput.click());
  photoInput.addEventListener("change",()=>{
   const file=photoInput.files?.[0];if(!file)return;
   if(!file.type.startsWith("image/")){preapprovalStatus.textContent="Escolha um arquivo de imagem.";photoInput.value="";return;}
   document.querySelector("#preapproval-crop-editor")?.remove();
   const overlay=node("div","editor-overlay");overlay.id="preapproval-crop-editor";
   const panel=node("section","editor-panel crop-panel");panel.append(node("h2","","Cortar foto de "+pet.name),node("p","muted","Ajuste o enquadramento e confirme para salvar a nova foto."));
   const cropImage=node("img","crop-image");cropImage.alt="Prévia para recorte";panel.append(cropImage);
   const actions=node("div","editor-actions"),cancel=node("button","button-secondary","Cancelar"),confirmCrop=node("button","","Cortar e salvar foto");cancel.type=confirmCrop.type="button";actions.append(cancel,confirmCrop);panel.append(actions);overlay.append(panel);document.body.append(overlay);
   const reader=new FileReader();
   let cropper=null;
   const cleanup=()=>{if(cropper){cropper.destroy();cropper=null;}overlay.remove();photoInput.value="";};
   cancel.addEventListener("click",cleanup);
   reader.onload=()=>{cropImage.src=reader.result;cropper=new window.Cropper(cropImage,{viewMode:1,dragMode:"move",aspectRatio:1,autoCropArea:.9,responsive:true,background:false});};
   reader.onerror=()=>{preapprovalStatus.textContent="Não consegui abrir essa imagem.";cleanup();};
   reader.readAsDataURL(file);
   confirmCrop.addEventListener("click",()=>{
    if(!cropper)return;confirmCrop.disabled=true;cancel.disabled=true;
    cropper.getCroppedCanvas({width:700,height:700,imageSmoothingQuality:"high"}).toBlob(async blob=>{
     if(!blob){preapprovalStatus.textContent="Não foi possível cortar a foto.";confirmCrop.disabled=false;cancel.disabled=false;return;}
     photoButton.disabled=true;photoButton.textContent="Salvando foto...";
     try{
      const user=currentUser||(await supabase.auth.getUser()).data.user;if(!user)throw new Error("Entre novamente no painel.");
      const path=user.id+"/"+crypto.randomUUID()+".jpg";
      const up=await supabase.storage.from("pet-images").upload(path,blob,{upsert:false,contentType:"image/jpeg"});if(up.error)throw up.error;
      const url=supabase.storage.from("pet-images").getPublicUrl(path).data.publicUrl;
      const saved=await supabase.from("pets").update({image_path:path,image_url:url,updated_at:new Date().toISOString()}).eq("id",pet.id).eq("approval_pending",true).eq("approval_excluded",Boolean(pet.approval_excluded)).eq("archived",false).gt("quantity",0).select("id").maybeSingle();
      if(saved.error)throw saved.error;if(!saved.data)throw new Error("Este item não está mais disponível na pré-aprovação.");
      pet.image_path=path;pet.image_url=url;img.src=url;img.hidden=false;
      preapprovalStatus.textContent="Foto de "+pet.name+" atualizada e salva. O item continua aguardando aprovação.";
      cleanup();
     }catch(error){preapprovalStatus.textContent="Não consegui salvar a foto: "+error.message;confirmCrop.disabled=false;cancel.disabled=false;}
     finally{photoButton.disabled=false;photoButton.textContent="✂️ Alterar / cortar foto";}
    },"image/jpeg",.9);
   });
  });
  photoActions.append(photoButton,photoInput);
  const info=node("div","preapproval-info");info.append(node("strong","",pet.name),node("span","muted",(pet.variation||"Normal")+" · "+pet.quantity+" unidade(s)"));if(pet.approval_excluded){const excludedBadge=node("span","preapproval-excluded-badge","Excluído");excludedBadge.title="Este item estava excluído da fila normal; será incluído somente após aprovação explícita.";info.append(excludedBadge); }
  const priceLabel=node("label","preapproval-price-label","Preço de venda (R$)");
  const price=document.createElement("input");price.type="number";price.min="0";price.step="0.01";price.inputMode="decimal";price.value=Number(pet.price||0).toFixed(2);priceLabel.append(price);
  const actions=node("div","preapproval-actions");
  const save=node("button","button-secondary","Salvar preço");save.type="button";
  const approve=node("button","","Aprovar e publicar");approve.type="button";
  const remove=node("button","preapproval-remove","×");remove.type="button";remove.title="Remover do estoque e da fila";remove.setAttribute("aria-label","Remover "+pet.name);
  const proposal=node("details","preapproval-proposal"),summary=node("summary","","✏️ Editar e enviar para revisão"),wrap=node("div","preapproval-proposal-fields");
  const field=(t,v,type="text")=>{const l=node("label","",t),i=document.createElement("input");i.type=type;i.value=v??"";l.append(i);wrap.append(l);return i;};
  const catLabel=node("label","","Categoria"),cat=document.createElement("select");Object.entries({pet:"Pet",clothing:"Roupa",sticker:"Figurinha",toy:"Brinquedo",vehicle:"Veículo",food:"Comida",stroller:"Carrinho"}).forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;cat.append(o);});cat.value=inventoryCategory(pet);catLabel.append(cat);wrap.append(catLabel);
  const nm=field("Nome",pet.name),vr=field("Variação (vazio = Normal)",pet.variation==="Normal"?"":pet.variation),pr=field("Preço (R$)",pet.price,"number"),qt=field("Quantidade",pet.quantity,"number");
  const photoLabel=node("label","","Nova foto (opcional)"),photo=document.createElement("input");photo.type="file";photo.accept="image/*";photoLabel.append(photo);wrap.append(photoLabel);
  const send=node("button","","Enviar para revisão");send.type="button";const note=node("small","muted","Nada muda até sua aprovação.");proposal.append(summary,wrap,send,note);
  send.addEventListener("click",async()=>{send.disabled=true;try{
   const user=currentUser||(await supabase.auth.getUser()).data.user;if(!user)throw new Error("Entre novamente no painel.");
   const name=nm.value.trim(),price=Number(pr.value.replace(",",".")),quantity=Number(qt.value);if(!name||!Number.isFinite(price)||price<0||!Number.isInteger(quantity)||quantity<0)throw new Error("Confira nome, preço e quantidade.");
   let imageData={};const file=photo.files?.[0];if(file){if(!file.type.startsWith("image/"))throw new Error("Arquivo de imagem inválido.");const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";const path=user.id+"/"+crypto.randomUUID()+"."+ext;const up=await supabase.storage.from("pet-images").upload(path,file,{upsert:false,contentType:file.type});if(up.error)throw up.error;imageData={image_path:path,image_url:supabase.storage.from("pet-images").getPublicUrl(path).data.publicUrl};}
   const codes={clothing:"P",sticker:"G",toy:"B",vehicle:"V",food:"C",stroller:"S"},proposed={name,variation:cat.value==="pet"?(vr.value.trim()||"Normal"):(codes[cat.value]||""),price,quantity,...imageData},original={name:pet.name,variation:pet.variation,price:pet.price,quantity:pet.quantity,image_path:pet.image_path||null,image_url:pet.image_url||null};
   const result=await supabase.from("muse_change_suggestions").insert({pet_id:pet.id,proposed_data:proposed,original_data:original,created_by:user.id});if(result.error)throw result.error;note.textContent="Enviado para revisão. O item original continua intacto.";proposal.open=false;await updateMuseReviewTab();
  }catch(e){note.textContent="Falha ao enviar: "+e.message;}finally{send.disabled=false;}});

  let priceSaveQueue=Promise.resolve();
  const persistPreapprovalPrice=()=>{
   priceSaveQueue=priceSaveQueue.then(async()=>{
    const raw=price.value.trim(),value=Number(raw);
    if(raw===""||!Number.isFinite(value)||value<0){preapprovalStatus.textContent="Informe um preço válido para "+pet.name+".";return;}
    save.disabled=true;
    try{
     const {data,error}=await supabase.from("pets").update({price:value,updated_at:new Date().toISOString()}).eq("id",pet.id).eq("approval_pending",true).eq("approval_excluded",false).eq("archived",false).gt("quantity",0).select("id").maybeSingle();
     if(error)throw error;
     if(!data)throw new Error("Este item não está mais disponível na pré-aprovação.");
     pet.price=value;preapprovalStatus.textContent="Preço de "+pet.name+" salvo automaticamente. O item continua aguardando aprovação.";
    }catch(error){preapprovalStatus.textContent="Não foi possível salvar o preço de "+pet.name+": "+error.message;}
    finally{save.disabled=false;}
   });
   return priceSaveQueue;
  };
  price.addEventListener("change",persistPreapprovalPrice);
  save.addEventListener("click",persistPreapprovalPrice);
  approve.addEventListener("click",async()=>{
   const value=Number(price.value);
   if(price.value.trim()===""||!Number.isFinite(value)||value<0){preapprovalStatus.textContent="Informe um preço válido antes de aprovar.";price.focus();return;}
   approve.disabled=true;save.disabled=true;remove.disabled=true;
   try{
    const {data,error:priceError}=await supabase.from("pets").update({price:value,approval_pending:false,approval_excluded:false,updated_at:new Date().toISOString()}).eq("id",pet.id).eq("approval_pending",true).eq("approval_excluded",Boolean(pet.approval_excluded)).eq("archived",false).gt("quantity",0).select("id").maybeSingle();
    if(priceError)throw priceError;
    if(!data)throw new Error("Este item não está mais disponível para aprovação. Atualize a lista.");
    const {error:publishError}=await supabase.rpc("publish_changes");
    if(publishError){
     const {error:rollbackError}=await supabase.from("pets").update({approval_pending:true,approval_excluded:Boolean(pet.approval_excluded)}).eq("id",pet.id);
     throw new Error("Não foi possível publicar. "+publishError.message+(rollbackError?" · Não consegui devolver o item à fila: "+rollbackError.message:" · O item voltou para a pré-aprovação."));
    }
    selectedPreapprovalIds.delete(String(pet.id));preapprovalItems=preapprovalItems.filter(item=>item.id!==pet.id);renderPreapproval();await loadPets();
    preapprovalStatus.textContent=pet.name+" aprovado e publicado! 💚";
   }catch(error){preapprovalStatus.textContent=error.message;approve.disabled=false;save.disabled=false;remove.disabled=false;await loadPreapproval();}
  });
  remove.addEventListener("click",async()=>{
   remove.disabled=true;
   try{
    const {error}=await supabase.from("pets").update({archived:true,quantity:0,approval_pending:true,updated_at:new Date().toISOString()}).eq("id",pet.id);
    if(error)throw error;
    const {error:publishError}=await supabase.rpc("publish_changes");if(publishError)throw publishError;
    selectedPreapprovalIds.delete(String(pet.id));preapprovalItems=preapprovalItems.filter(item=>item.id!==pet.id);renderPreapproval();await loadPets();
    preapprovalStatus.textContent=pet.name+" removido do estoque e da pré-aprovação.";
   }catch(error){preapprovalStatus.textContent="Não consegui remover/publicar a alteração: "+error.message;remove.disabled=false;}
  });
  actions.append(save,approve,remove);card.append(selectLabel,img,photoActions,info,priceLabel,actions,proposal);preapprovalGrid.append(card);
 }
}
async function applyPreapprovalBulkPrice(){
 const rows=preapprovalVisibleRows().filter(p=>selectedPreapprovalIds.has(String(p.id)));
 if(!rows.length){preapprovalStatus.textContent="Selecione pelo menos um item para alterar o preço em lote.";return;}
 const input=document.querySelector("#preapproval-bulk-price");
 const raw=String(input?.value||"").trim().replace(",",".");
 const value=Number(raw);
 if(!raw||!Number.isFinite(value)||value<0){preapprovalStatus.textContent="Informe um valor válido para aplicar aos itens selecionados.";input?.focus();return;}
 const ids=rows.map(p=>p.id);
 const button=document.querySelector("#preapproval-apply-bulk-price");
 if(button)button.disabled=true;
 try{
  const {data,error}=await supabase.from("pets").update({price:value,updated_at:new Date().toISOString()}).in("id",ids).eq("approval_pending",true).eq("archived",false).gt("quantity",0).select("id");
  if(error)throw error;
  const updated=new Set((data||[]).map(item=>String(item.id)));
  if(updated.size!==ids.length){
   await loadPreapproval();
   throw new Error("Nem todos os itens selecionados continuam disponíveis. Atualizei a lista; confira a seleção antes de tentar novamente.");
  }
  rows.forEach(p=>{p.price=value;const card=preapprovalGrid.querySelector('[data-pet-id="'+String(p.id).replace(/"/g,'\\"')+'"]');const priceInput=card?.querySelector(".preapproval-price-label input");if(priceInput)priceInput.value=value.toFixed(2);});
  preapprovalStatus.textContent="Valor de "+brl(value)+" aplicado e salvo em "+rows.length+" item(ns). Eles continuam na pré-aprovação; agora você pode aprovar os selecionados.";
 }catch(error){preapprovalStatus.textContent="Não foi possível alterar os preços em lote: "+error.message;}
 finally{if(button)button.disabled=false;updatePreapprovalSelection(preapprovalVisibleRows());}
}
async function approveSelectedPreapproval(){
 const rows=preapprovalVisibleRows().filter(p=>selectedPreapprovalIds.has(String(p.id)));
 if(!rows.length)return;
 const entries=rows.map(p=>({pet:p,card:preapprovalGrid.querySelector('[data-pet-id="'+String(p.id).replace(/"/g,'\\"')+'"]'),}));
 const updates=[];
 for(const entry of entries){
  const priceInput=entry.card?.querySelector(".preapproval-price-label input");
  const value=Number(priceInput?.value);
  if(!priceInput||priceInput.value.trim()===""||!Number.isFinite(value)||value<0){preapprovalStatus.textContent="Confira o preço de "+entry.pet.name+" antes de aprovar.";priceInput?.focus();return;}
  updates.push({id:entry.pet.id,price:value});
 }
 const button=document.querySelector("#preapproval-approve-selected");
 const selectAll=document.querySelector("#preapproval-select-all");
 if(button)button.disabled=true;if(selectAll)selectAll.disabled=true;
 preapprovalStatus.textContent="Aprovando "+updates.length+" item(ns), inclusive os marcados como excluídos, e publicando...";
 const changed=[];
 try{
  const {data:sessionData}=await supabase.auth.getUser();if(!sessionData?.user||!currentUser||sessionData.user.id!==currentUser.id)throw new Error("Sessão de administradora inválida. Entre novamente no painel.");
  for(const item of updates){
   const pet=rows.find(row=>String(row.id)===String(item.id));
   const {data,error}=await supabase.from("pets").update({price:item.price,approval_pending:false,approval_excluded:false,updated_at:new Date().toISOString()}).eq("id",item.id).eq("approval_pending",true).eq("approval_excluded",Boolean(pet?.approval_excluded)).eq("archived",false).gt("quantity",0).select("id").maybeSingle();
   if(error)throw error;
   if(!data)throw new Error("Um dos itens selecionados não está mais disponível. A lista será atualizada.");
   changed.push(item.id);
  }
  const {error:publishError}=await supabase.rpc("publish_changes");
  if(publishError)throw publishError;
  const approved=new Set(changed.map(String));
  selectedPreapprovalIds.clear();preapprovalItems=preapprovalItems.filter(p=>!approved.has(String(p.id)));
  await loadPreapproval();await loadPets();
  preapprovalStatus.textContent=changed.length+" item(ns) aprovado(s) e publicado(s)! Os itens excluídos foram liberados. 💚";
 }catch(error){
  if(changed.length){for(const id of changed){const original=rows.find(row=>String(row.id)===String(id));await supabase.from("pets").update({approval_pending:true,approval_excluded:Boolean(original?.approval_excluded)}).eq("id",id);}}
  preapprovalStatus.textContent="Não consegui concluir a aprovação em lote: "+error.message+" Os itens foram mantidos na fila sempre que possível.";
  await loadPreapproval();
 }finally{if(selectAll)selectAll.disabled=false;updatePreapprovalSelection(preapprovalVisibleRows());}
}
function showPreapproval(){if(museReviewView)museReviewView.hidden=true;
 inventoryView.hidden=true;varietiesView.hidden=true;ordersView.hidden=true;if(bulkPhotosView)bulkPhotosView.hidden=true;
 const cv=document.querySelector("#collages-view");if(cv)cv.hidden=true;
 if(preapprovalView)preapprovalView.hidden=false;
 loadPreapproval();
}
document.querySelector("#show-preapproval-button")?.addEventListener("click",showPreapproval);
document.querySelector("#refresh-preapproval-button")?.addEventListener("click",loadPreapproval);
document.querySelector("#preapproval-auto-match-photos")?.addEventListener("click",autoMatchPreapprovalPhotos);
document.querySelector("#preapproval-import-photo-urls")?.addEventListener("click",importPreapprovalPhotoUrls);
document.querySelector("#preapproval-upload-photo-files")?.addEventListener("click",uploadPreapprovalPhotoFiles);
document.querySelector("#preapproval-upload-photo-zip")?.addEventListener("click",uploadPreapprovalPhotoZip);
["#preapproval-search","#preapproval-category","#preapproval-variety","#preapproval-price-filter","#preapproval-sort"].forEach(selector=>document.querySelector(selector)?.addEventListener(selector==="#preapproval-search"||selector==="#preapproval-price-filter"?"input":"change",renderPreapproval));
document.querySelector("#preapproval-select-all")?.addEventListener("change",event=>{
 const rows=preapprovalVisibleRows();
 rows.forEach(p=>{if(event.target.checked)selectedPreapprovalIds.add(String(p.id));else selectedPreapprovalIds.delete(String(p.id));});
 renderPreapproval();
});
document.querySelector("#preapproval-apply-bulk-price")?.addEventListener("click",applyPreapprovalBulkPrice);
document.querySelector("#preapproval-approve-selected")?.addEventListener("click",approveSelectedPreapproval);
document.querySelector("#preapproval-variety")?.addEventListener("focus",()=>{
 const select=document.querySelector("#preapproval-variety");if(!select||select.dataset.loaded==="true")return;
 // Este filtro mostra apenas variações de pets. V, P, G, B etc. ficam no filtro Categoria.
 const petVarietyOptions=["M","MR","NR","NFR","N","FR","R","F"];
 const current=petVarietyOptions.includes(select.value)?select.value:"";
 select.replaceChildren(new Option("Todas as variedades",""),...petVarietyOptions.map(value=>new Option(value,value)));
 select.value=current;select.dataset.loaded="true";
});

function showInventory(){if(museReviewView)museReviewView.hidden=true;inventoryView.hidden=false;varietiesView.hidden=true;ordersView.hidden=true;if(preapprovalView)preapprovalView.hidden=true;if(bulkPhotosView)bulkPhotosView.hidden=true;const cv=document.querySelector("#collages-view");if(cv)cv.hidden=true}
function showVarieties(){if(museReviewView)museReviewView.hidden=true;inventoryView.hidden=true;varietiesView.hidden=false;ordersView.hidden=true;if(preapprovalView)preapprovalView.hidden=true;if(bulkPhotosView)bulkPhotosView.hidden=true;const cv=document.querySelector("#collages-view");if(cv)cv.hidden=true;renderVarieties();}
async function showOrders(){if(museReviewView)museReviewView.hidden=true;inventoryView.hidden=true;varietiesView.hidden=true;ordersView.hidden=false;if(preapprovalView)preapprovalView.hidden=true;if(bulkPhotosView)bulkPhotosView.hidden=true;const cv=document.querySelector("#collages-view");if(cv)cv.hidden=true;showingOrderHistory=false;const b=document.querySelector('#admin-history-button');b.classList.remove('active');b.setAttribute('aria-pressed','false');await loadOrders();}
async function notifyBuyerByEmail(order,messageText){
 if(!order?.customer_email||!window.emailjs)return;
 try{await window.emailjs.send(EMAILJS_SERVICE_ID,EMAILJS_ORDER_TEMPLATE_ID,{
  to_email:order.customer_email,order_code:order.order_code||order.id,order_id:order.id,
  customer_name:order.customer_name||"Compradora",customer_email:order.customer_email,
  roblox_nick:order.roblox_nick||"",order_items:"Acesse o site Raky Pets para ver os detalhes da sua encomenda.",
  pet_name:order.pet_name||"Sua encomenda",pet_variation:order.pet_variation||"",
  pet_price:brl(order.pet_price),order_total:brl(order.pet_price),
  order_date:new Date().toLocaleString("pt-BR"),message:messageText
 });}catch(error){console.warn("Aviso por e-mail à compradora não enviado:",error);}
}
function localDateTimeValue(date){const d=new Date(date);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")+"T"+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");}
function buildAdminConversation(order,messages){
 const wrap=node("div","order-chat-wrap admin-order-chat-wrap");
 const toggle=node("button","order-chat-toggle","💬");toggle.type="button";toggle.title="Abrir conversa com a compradora";toggle.setAttribute("aria-label","Abrir conversa com a compradora");
 const section=node("section","order-conversation admin-order-conversation");section.hidden=true;
 const heading=node("div","order-chat-heading");heading.append(node("strong","","Conversa com a compradora"));
 const close=node("button","order-chat-close","Fechar");close.type="button";close.addEventListener("click",()=>{section.hidden=true;toggle.setAttribute("aria-expanded","false");});heading.append(close);section.append(heading);
 const list=node("div","order-message-list");
 for(const item of messages||[]){const bubble=node("article","order-message "+(item.sender_role==="seller"?"from-seller":"from-customer"));bubble.append(node("span","order-message-author",item.sender_role==="seller"?"Você · Vendedora":"Compradora"),node("p","",item.message));if(item.delivery_start&&item.delivery_end)bubble.append(node("small","order-message-window","🕒 "+new Date(item.delivery_start).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})+" – "+new Date(item.delivery_end).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})));bubble.append(node("time","order-message-date",new Date(item.created_at).toLocaleString("pt-BR")));list.append(bubble);}
 if(!(messages||[]).length)list.append(node("p","order-conversation-empty","Nenhuma mensagem ainda. Você pode iniciar a conversa."));section.append(list);
 if(order.status!=="delivered"&&order.status!=="cancelled"){
  const formEl=document.createElement("form");formEl.className="order-message-form admin-message-form";
  const availability=node("div","chat-availability");availability.append(node("span","chat-mini-label","Avisar que estará disponível:"));
  const choices=[["Agora",0,1],["Manhã",9,12],["Tarde",12,18],["Noite",18,22],["Amanhã",9,12]];
  for(const [label,hour,endHour] of choices){const chip=node("button","chat-chip chat-time-chip",label);chip.type="button";chip.addEventListener("click",async()=>{
   const from=new Date();if(label!=="Agora"){if(label==="Amanhã")from.setDate(from.getDate()+1);else if(from.getHours()>=endHour)from.setDate(from.getDate()+1);from.setHours(hour,0,0,0);}
   const to=new Date(from);to.setHours(label==="Agora"?to.getHours()+1:endHour,label==="Agora"?to.getMinutes():0,0,0);
   const body=label==="Agora"?"Estou disponível agora para realizar a entrega do seu pedido! O Join está aberto. 💚":"Estarei disponível para realizar a entrega no período da "+(label==="Manhã"?"manhã":label==="Tarde"?"tarde":label==="Noite"?"noite":"manhã de amanhã")+". 💚";
   chip.disabled=true;const {error}=await supabase.from("order_messages").insert({order_id:order.id,sender_role:"seller",sender_id:currentUser.id,message:body,delivery_start:from.toISOString(),delivery_end:to.toISOString()});
   if(error){ordersStatus.textContent="Não foi possível enviar: "+error.message;chip.disabled=false;return;}await notifyBuyerByEmail(order,"A vendedora enviou uma mensagem sobre sua encomenda. Entre no site Raky Pets para ler e responder.");await loadOrders();
  });availability.append(chip);}
  const message=document.createElement("textarea");message.rows=2;message.maxLength=2000;message.placeholder="Escreva uma mensagem...";
  const send=node("button","","Enviar");send.type="submit";formEl.append(availability,message,send);
  formEl.addEventListener("submit",async e=>{e.preventDefault();const body=message.value.trim();if(!body)return;send.disabled=true;send.textContent="Enviando...";const {error}=await supabase.from("order_messages").insert({order_id:order.id,sender_role:"seller",sender_id:currentUser.id,message:body});if(error){ordersStatus.textContent="Não foi possível enviar: "+error.message;send.disabled=false;send.textContent="Enviar";return;}await notifyBuyerByEmail(order,"A vendedora enviou uma mensagem sobre sua encomenda: "+body+" Entre no site Raky Pets para responder.");await loadOrders();});
  section.append(formEl);
 }
 toggle.addEventListener("click",()=>{section.hidden=!section.hidden;toggle.setAttribute("aria-expanded",String(!section.hidden));});wrap.append(toggle,section);return wrap;
}
async function selectInBatches(table, columns, field, values, configure){
 const unique=[...new Set((values||[]).filter(Boolean))];
 const rows=[];
 for(let offset=0;offset<unique.length;offset+=40){
  let query=supabase.from(table).select(columns).in(field,unique.slice(offset,offset+40));
  if(configure)query=configure(query);
  const result=await query;
  if(result.error)throw result.error;
  rows.push(...(result.data||[]));
 }
 return rows;
}
async function loadOrders(){
 ordersStatus.textContent=showingOrderHistory?"Carregando histórico...":"Carregando pedidos...";ordersList.replaceChildren();
 const orderColumns="id,status,created_at,order_code,customer_name,customer_email,roblox_nick,customer_message,pet_id,pet_name,pet_variation,pet_price,subtotal,points_used,points_discount,final_total,payment_method";
 const ordersQuery=supabase.from("orders").select(orderColumns).order("created_at",{ascending:false});
 const pageEnd=showingOrderHistory?historyPage*HISTORY_PAGE_SIZE:HISTORY_PAGE_SIZE*5;
 const {data,error}=await (showingOrderHistory
  ?ordersQuery.in("status",["delivered","cancelled"]).range(0,pageEnd)
  :ordersQuery.not("status","in","(delivered,cancelled)").limit(pageEnd));
 if(error){ordersStatus.textContent="Não foi possível carregar: "+error.message;return;}
 const completedStatuses=["delivered","cancelled"];
 const hasMoreHistory=showingOrderHistory&&(data||[]).length>pageEnd;
 const pageOrders=showingOrderHistory?(data||[]).slice(0,pageEnd):(data||[]);
 const searchTerm=showingOrderHistory?String(historySearch?.value||"").trim().toLocaleLowerCase("pt-BR"):"";
 const candidates=pageOrders.filter(order=>{
  if(showingOrderHistory?!completedStatuses.includes(order.status):completedStatuses.includes(order.status))return false;
  if(!searchTerm)return true;
  const searchable=[order.order_code,order.id,order.customer_name,order.customer_email,order.roblox_nick,order.customer_message].map(value=>String(value||"").toLocaleLowerCase("pt-BR"));
  return searchable.some(value=>value.includes(searchTerm));
 });
 if(!candidates.length){ordersStatus.textContent=showingOrderHistory?(searchTerm?"Nenhuma compra encontrada com essa pesquisa. Tente outro ID, nome ou Gmail.":"Seu histórico está vazio por enquanto."):(data?.length?"Nenhum pedido em andamento. Os pedidos finalizados ficam em Histórico.":"Ainda não há pedidos registrados. Quando os clientes fizerem pedidos, eles aparecerão aqui.");return;}
 const candidateIds=candidates.map(order=>order.id);
 let allItemRows=[];let itemError=null;try{allItemRows=await selectInBatches("order_items","id,order_id,pet_id,pet_name,pet_variation,unit_price,quantity,delivered_units","order_id",candidateIds);}catch(error){itemError=error;}
 if(itemError){ordersStatus.textContent="Não foi possível carregar os itens: "+itemError.message;return;}
 const petIds=[...new Set((allItemRows||[]).map(item=>item.pet_id).concat(candidates.map(order=>order.pet_id)).filter(Boolean))];
 const petImages={},petCategories={};
 if(petIds.length){
  let petRows=[];let petError=null;try{petRows=await selectInBatches("pets","id,image_url,variation","id",petIds);}catch(error){petError=error;}
  if(petError){ordersStatus.textContent="Não foi possível identificar as categorias dos pedidos: "+petError.message;return;}
  for(const pet of petRows||[]){petImages[pet.id]=pet.image_url;petCategories[pet.id]=inventoryCategory(pet);}
 }
 const itemsForOrder=order=>allItemRows?.filter(item=>item.order_id===order.id)?.length?allItemRows.filter(item=>item.order_id===order.id):[{order_id:order.id,pet_id:order.pet_id,pet_name:order.pet_name,pet_variation:order.pet_variation,unit_price:order.pet_price,quantity:1,delivered_units:[]}];
 const categoryForItem=item=>item.pet_id&&petCategories[item.pet_id]?petCategories[item.pet_id]:inventoryCategory({variation:item.pet_variation||""});
 const visibleOrders=candidates;
 const orderIds=visibleOrders.map(order=>order.id);
 let messageRows=[],messageError=null;if(!showingOrderHistory){const result=await selectInBatches("order_messages","id,order_id,sender_role,sender_id,message,created_at,delivery_start,delivery_end","order_id",orderIds,q=>q.order("created_at",{ascending:true})).then(data=>({data})).catch(error=>({error}));messageRows=result.data||[];messageError=result.error||null;}
 if(messageError){ordersStatus.textContent="Não foi possível carregar as conversas: "+messageError.message;return;}
 const messagesByOrder={};
 for(const item of messageRows)(messagesByOrder[item.order_id] ||= []).push(item);
 const itemsByOrder={};for(const item of allItemRows||[])if(orderIds.includes(item.order_id))(itemsByOrder[item.order_id] ||= []).push(item);
 ordersStatus.textContent=visibleOrders.length+(showingOrderHistory?" registro(s) no histórico.":" pedido(s) em andamento.");
 for(const order of visibleOrders){
  const card=node("article","admin-order-card"+(order.status==="delivered"?" order-completed":order.status==="cancelled"?" order-cancelled":"" )),top=node("div","order-top");
  top.append(node("strong","",order.order_code),node("span","order-date",new Date(order.created_at).toLocaleString("pt-BR")));
  const buyer=node("p","muted","Cliente: "+(order.customer_name||"Não informado")+" · Roblox: "+(order.roblox_nick||"Não informado")+" · "+(order.customer_email||"Sem e-mail"));
  const financial=node("p","order-financial-summary","Subtotal: "+brl(order.subtotal??order.pet_price)+" · Pontinhos usados: "+Number(order.points_used||0)+" · Desconto: "+brl(order.points_discount)+" · Total final: "+brl(order.final_total??order.pet_price)+" · Pagamento: "+(order.payment_method==="points"?"Pontinhos (integral)":order.points_used>0?"Pontinhos + Pix":"Pix manual"));
  const items=itemsForOrder(order);
  const orderCategories=[...new Set(items.map(categoryForItem))];
  const categoryChips=node("div","order-category-chips");
  const itemList=node("div","admin-order-items");
  let selectedCategoryForOrder="";
  const categoryLabels={pet:"Pets",toy:"Brinquedos",vehicle:"Veículos",clothing:"Roupas",sticker:"Figurinhas",food:"Comidas",stroller:"Carrinhos"};
  const itemBlocks=[];
  const updateOrderItemVisibility=()=>{
   itemBlocks.forEach(block=>{block.hidden=!!selectedCategoryForOrder&&block.dataset.category!==selectedCategoryForOrder;});
   categoryChips.querySelectorAll("button").forEach(button=>{const active=button.dataset.category===selectedCategoryForOrder;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});
  };
  const addCategoryChip=(category,label)=>{
   const chip=node("button","order-category-chip",label);chip.type="button";chip.dataset.category=category;chip.title="Filtrar somente os itens deste pedido.";
   chip.addEventListener("click",()=>{selectedCategoryForOrder=selectedCategoryForOrder===category?"":category;updateOrderItemVisibility();});
   categoryChips.append(chip);
  };
  addCategoryChip("","Todos");
  for(const category of orderCategories)addCategoryChip(category,categoryLabels[category]||"Item");
  for(const item of items){
   const category=categoryForItem(item);
   const block=node("div","admin-order-item");
   block.dataset.category=category;
   const petHeading=node("div","admin-order-pet-heading");
   const petImage=node("img","admin-order-pet-image");petImage.alt="";petImage.loading="lazy";petImage.src=petImages[item.pet_id]||"";
   if(!petImages[item.pet_id])petImage.hidden=true;
   petImage.addEventListener("error",()=>{petImage.hidden=true;});
   const categoryLabel=categoryLabels[category]||"Item";
   const title=node("h3","",item.pet_name+" · "+(item.pet_variation||"Normal")+" × "+Number(item.quantity||1)+" · "+categoryLabel);
   petHeading.append(petImage,title);
   const quantity=Math.max(1,Number(item.quantity||1)),lineTotal=Number(item.unit_price)*quantity;
   let deliveredUnits=new Set((Array.isArray(item.delivered_units)?item.delivered_units:[]).map(Number).filter(index=>Number.isInteger(index)&&index>=0&&index<quantity));
   block.append(petHeading,node("p","","Unitário: "+brl(item.unit_price)+" · Subtotal: "+brl(lineTotal)));
   if(!showingOrderHistory&&item.id){
    const delivery=node("div","order-item-delivery");
    const dots=node("div","order-item-delivery-dots");
    for(let unitIndex=0;unitIndex<quantity;unitIndex++){
     const isDelivered=deliveredUnits.has(unitIndex);
     const dot=node("button","order-delivery-dot"+(isDelivered?" is-delivered":""));
     dot.type="button";
     dot.title=isDelivered?"Desmarcar unidade "+(unitIndex+1):"Marcar unidade "+(unitIndex+1)+" como entregue";
     dot.setAttribute("aria-label",dot.title);
     dot.setAttribute("aria-pressed",String(isDelivered));
     dot.addEventListener("click",async()=>{
      const nextDeliveredUnits=new Set(deliveredUnits);
      if(nextDeliveredUnits.has(unitIndex))nextDeliveredUnits.delete(unitIndex);else nextDeliveredUnits.add(unitIndex);
      const nextDeliveredArray=[...nextDeliveredUnits].sort((a,b)=>a-b);
      dots.querySelectorAll("button").forEach(button=>button.disabled=true);
      const {error:updateError}=await supabase.from("order_items").update({delivered_units:nextDeliveredArray}).eq("id",item.id);
      if(updateError){
       ordersStatus.textContent="Não foi possível salvar a entrega de "+item.pet_name+": "+updateError.message;
       dots.querySelectorAll("button").forEach(button=>button.disabled=false);
       return;
      }
      item.delivered_units=nextDeliveredArray;
      deliveredUnits=new Set(nextDeliveredArray);
      dots.querySelectorAll("button").forEach((button,index)=>{
       const checked=deliveredUnits.has(index);
       button.classList.toggle("is-delivered",checked);
       button.title=checked?"Desmarcar unidade "+(index+1):"Marcar unidade "+(index+1)+" como entregue";
       button.setAttribute("aria-label",button.title);
       button.setAttribute("aria-pressed",String(checked));
       button.disabled=false;
      });
      const updatedDelivered=items.reduce((sum,row)=>{
       const rowQty=Math.max(1,Number(row.quantity||1));
       return sum+new Set((Array.isArray(row.delivered_units)?row.delivered_units:[]).map(Number).filter(index=>Number.isInteger(index)&&index>=0&&index<rowQty)).size;
      },0);
      const updatedPending=Math.max(0,totalQuantity-updatedDelivered);
      total.textContent="Quantidade: "+totalQuantity+" "+(totalQuantity===1?"item":"itens")+" · Entregues: "+updatedDelivered+"/"+totalQuantity+" · Faltam: "+updatedPending+" · Total do pedido: "+brl(order.pet_price);
      progressFill.style.width=(totalQuantity?Math.round(updatedDelivered/totalQuantity*100):0)+"%";
      ordersStatus.textContent="Entrega atualizada e salva.";
     });
     dots.append(dot);
    }
    delivery.append(dots);
    petHeading.append(delivery);
   }
   itemList.append(block);itemBlocks.push(block);
  }
  updateOrderItemVisibility();
  const totalQuantity=items.reduce((sum,item)=>sum+Number(item.quantity||1),0);
  const deliveredCount=items.reduce((sum,item)=>{const quantity=Math.max(1,Number(item.quantity||1));const delivered=new Set((Array.isArray(item.delivered_units)?item.delivered_units:[]).map(Number).filter(index=>Number.isInteger(index)&&index>=0&&index<quantity));return sum+delivered.size;},0);
  const pendingCount=Math.max(0,totalQuantity-deliveredCount);
  const total=node("p","admin-order-total","Quantidade: "+totalQuantity+" "+(totalQuantity===1?"item":"itens")+" · Entregues: "+deliveredCount+"/"+totalQuantity+" · Faltam: "+pendingCount+" · Total do pedido: "+brl(order.pet_price));
  const deliveryProgress=node("div","order-delivery-progress");
  const progressFill=node("span","");
  progressFill.style.width=(totalQuantity?Math.round(deliveredCount/totalQuantity*100):0)+"%";
  deliveryProgress.append(progressFill);
  const statusLabel=node("label","","Status do pedido");const select=document.createElement("select");
  for(const [value,label] of Object.entries(orderLabels)){const opt=document.createElement("option");opt.value=value;opt.textContent=label;select.append(opt);}
  select.value=order.status;select.title="Você pode corrigir o status mesmo depois de marcar como entregue ou cancelado.";
  select.addEventListener("change",async()=>{
   const nextStatus=select.value;if(nextStatus===order.status)return;select.disabled=true;
   const {error:updateError}=await supabase.rpc("admin_update_order_status",{p_order_id:order.id,p_status:nextStatus});
   if(updateError){ordersStatus.textContent="Erro ao atualizar status: "+updateError.message;select.value=order.status;select.disabled=false;}
   else{ordersStatus.textContent=nextStatus==="delivered"?"Pedido marcado como entregue.":nextStatus==="cancelled"?"Pedido cancelado e estoque devolvido.":"Status do pedido "+order.order_code+" corrigido.";await loadPets();await loadOrders();}
  });
  statusLabel.append(select);if(!showingOrderHistory)card.append(categoryChips);
  card.append(top,buyer,financial,itemList,total);if(!showingOrderHistory){card.append(deliveryProgress);card.append(buildAdminConversation(order,messagesByOrder[order.id]||[]));}
  if(order.customer_message)card.append(node("p","muted","Mensagem: "+order.customer_message));
  card.append(statusLabel);
  const deleteButton=node("button","delete-order-button","Excluir do histórico");deleteButton.type="button";
  deleteButton.addEventListener("click",async()=>{
   if(!confirm("Excluir permanentemente o pedido "+order.order_code+" e todos os seus itens? Essa ação não poderá ser desfeita."))return;
   deleteButton.disabled=true;deleteButton.textContent="Excluindo...";
   const {error:deleteError}=await supabase.rpc("delete_order_history",{p_order_id:order.id});
   if(deleteError){ordersStatus.textContent="Não foi possível excluir o pedido: "+deleteError.message;deleteButton.disabled=false;deleteButton.textContent="Tentar novamente";return;}
   ordersStatus.textContent="Pedido "+order.order_code+" excluído do histórico.";await loadOrders();
  });
  if(showingOrderHistory){
   card.classList.add("compact-history-card");
   card.querySelector(".admin-order-items")?.classList.add("compact-history-items");
   if(statusLabel)statusLabel.hidden=true;
   deleteButton.textContent="Excluir";
  }
  card.append(deleteButton);ordersList.append(card);
 }
 if(hasMoreHistory){
  const more=node("button","history-load-more","Carregar mais 20 registros");more.type="button";
  more.addEventListener("click",()=>{historyPage++;loadOrders();});ordersList.append(more);
 }
}
async function broadcastAvailabilityToCustomers(){
 if(!currentUser||showingOrderHistory)return;
 const message="Estou disponível agora para realizar a entrega do seu pedido! O Join está aberto. 💚";
 if(!confirm("Enviar a mesma mensagem padrão “Estou disponível agora” para todos os pedidos em andamento?"))return;
 broadcastAvailabilityButton.disabled=true;broadcastAvailabilityButton.textContent="Enviando...";
 try{
  const {data:orders,error}=await supabase.from("orders").select("*").not("status","in","(delivered,cancelled)");
  if(error)throw error;
  if(!orders?.length){ordersStatus.textContent="Não há pedidos em andamento para avisar.";return;}
  const deliveryStart=new Date(),deliveryEnd=new Date(deliveryStart.getTime()+60*60*1000);
  let sent=0,failed=0,emailSent=0;
  for(const order of orders){
   const {error:sendError}=await supabase.from("order_messages").insert({order_id:order.id,sender_role:"seller",sender_id:currentUser.id,message,delivery_start:deliveryStart.toISOString(),delivery_end:deliveryEnd.toISOString()});
   if(sendError){failed++;continue;}
   sent++;
   if(order.customer_email&&window.emailjs){await notifyBuyerByEmail(order,"A vendedora enviou uma mensagem sobre sua encomenda: "+message+" Entre no site Raky Pets para abrir a conversa.");emailSent++;}
  }
  ordersStatus.textContent="Mensagem padrão enviada pelo chat para "+sent+" pedido(s)."+(failed?" "+failed+" pedido(s) não receberam a mensagem.":"")+(emailSent?" Aviso por e-mail solicitado para "+emailSent+" cliente(s).":"");
  await loadOrders();
 }catch(error){ordersStatus.textContent="Não foi possível enviar o aviso em massa: "+error.message;}
 finally{broadcastAvailabilityButton.disabled=false;broadcastAvailabilityButton.textContent="📣 Avisar clientes que estou disponível";}
}

// ===== Alteração de preços em massa: prévia, exclusões individuais e rascunho =====
const BULK_PRICE_EXCLUDED_NAMES=[
 "Lulu Da pomerania","Ratinhos","Barco de vento","Caravana",
 "Chocalho de Boneco de neve","Varinha mágica","Dragão antigo",
 "Coruja Pur","Diamante mahi","Three Blind Mice","Carrinho",
 "Para cavalos","Patinete","Doguinho veículo"
];


async function publish(){
 publishButton.disabled=true;status.textContent="Publicando catálogo...";
 try{const {data,error}=await supabase.rpc("publish_changes");if(error)throw error;status.textContent="Catálogo publicado! Publicação: "+data;}
 catch(err){status.textContent="Falha ao publicar: "+err.message;}
 finally{publishButton.disabled=false;}
}
if(!isSupabaseConfigured){showLogin("Configure o Supabase em assets/js/config.js.");form.querySelector('button[type="submit"]').disabled=true;}
else{
 form.addEventListener("submit",async e=>{
  e.preventDefault();const email=document.querySelector("#email").value.trim(),password=document.querySelector("#password").value;
  const btn=form.querySelector('button[type="submit"]');btn.disabled=true;message.textContent="Entrando...";
  try{const {data,error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;await enterIfAdmin(data.user);}
  catch(err){message.textContent=err.message||"Não foi possível entrar.";}finally{btn.disabled=false;}
 });
 logoutButton.addEventListener("click",async()=>{await supabase.auth.signOut();currentUser=null;showLogin("Você saiu do painel.");});
 const {data:{session},error}=await supabase.auth.getSession();
 if(error)showLogin("Não foi possível verificar sua sessão.");
 else if(session?.user){try{await enterIfAdmin(session.user);}catch{await supabase.auth.signOut();showLogin("Não foi possível validar sua permissão.");}}
 else showLogin();
}
addButton.addEventListener("click",()=>{
 const picker=document.createElement("input");picker.type="file";picker.accept="image/*";picker.hidden=true;document.body.append(picker);
 picker.addEventListener("change",()=>{const selected=picker.files?.[0];picker.remove();if(selected)openEditor(null,selected);});
 picker.addEventListener("cancel",()=>picker.remove());
 picker.click();
});
document.querySelector("#add-many-pets-button")?.addEventListener("click",()=>{
 const picker=document.createElement("input");
 picker.type="file";picker.accept="image/*";picker.multiple=true;picker.hidden=true;
 document.body.append(picker);
 picker.addEventListener("change",()=>{
  const files=Array.from(picker.files||[]).filter(file=>file.type.startsWith("image/"));
  picker.remove();
  if(!files.length)return;
  document.dispatchEvent(new CustomEvent("raky-open-cropped-grid",{detail:{files,source:"ready-upload"}}));
 });
 picker.addEventListener("cancel",()=>picker.remove());
 picker.click();
});
publishButton.addEventListener("click",publish);
awayToggle?.addEventListener("click",toggleSellerPresence);
gameToggle?.addEventListener("click",toggleGamePresence);
window.setInterval(()=>{if(currentUser)loadSellerPresence();},30000);
search.addEventListener("input",renderPets);
varietiesFilter?.addEventListener("change",renderVarieties);
document.querySelector("#varieties-select-all")?.addEventListener("change",event=>{const term=(varietiesSearch?.value||"").trim().toLocaleLowerCase("pt-BR"),filter=varietiesFilter?.value||"all",category=document.querySelector("#varieties-category-filter")?.value||"all";const visible=pets.filter(item=>{if((category!=="all"&&inventoryCategory(item)!==category)||!String(item.name||"").toLocaleLowerCase("pt-BR").includes(term))return false;const v=petVariety(item);return filter==="all"||(inventoryCategory(item)==="pet"&&(filter==="neon"?v.neon:filter==="mega"?v.mega:filter==="potion"?v.potion:true));});visible.forEach(item=>event.target.checked?selectedVarietyPetIds.add(String(item.id)):selectedVarietyPetIds.delete(String(item.id)));renderVarieties();});
document.querySelector("#varieties-bulk-price-button")?.addEventListener("click",()=>applyBulkVarietyChange("price"));
document.querySelector("#varieties-bulk-variation-button")?.addEventListener("click",()=>applyBulkVarietyChange("variation"));
document.querySelector("#varieties-bulk-category-button")?.addEventListener("click",()=>applyBulkVarietyChange("category"));
document.querySelector("#varieties-category-filter")?.addEventListener("change",renderVarieties);
document.querySelector("#varieties-price-sort")?.addEventListener("change",renderVarieties);
document.querySelector("#varieties-bulk-delete")?.addEventListener("click",deleteBulkVarietyPets);
varietiesSearch?.addEventListener("input",renderVarieties);
document.querySelector("#refresh-varieties-button")?.addEventListener("click",loadPets);
document.querySelector("#show-varieties-button")?.addEventListener("click",showVarieties);
categoryFilter?.addEventListener("change",renderPets);
priceSort?.addEventListener("change",renderPets);

museModeToggle?.addEventListener("click",toggleMuseMode);
 maintenanceToggle?.addEventListener("click",toggleCatalogMaintenance);
purchasesBlockToggle?.addEventListener("click",togglePurchasesBlocked);
document.querySelector("#show-inventory-button").addEventListener("click",showInventory);
// Fallback de navegação da área Muse: mantém o botão funcional mesmo se o módulo secundário demorar a iniciar.
document.querySelector("#muse-bulk-import-button")?.addEventListener("click",importMuseBulkSuggestions);document.querySelector("#muse-bulk-create-button")?.addEventListener("click",importMuseBulkCreate);document.querySelector("#show-muse-review-button")?.addEventListener("click",showMuseReview);document.querySelector("#refresh-muse-review")?.addEventListener("click",loadMuseReview);
document.querySelector("#show-orders-button").addEventListener("click",showOrders);
document.querySelector("#admin-history-button").addEventListener("click",()=>{inventoryView.hidden=true;varietiesView.hidden=true;ordersView.hidden=false;if(preapprovalView)preapprovalView.hidden=true;if(bulkPhotosView)bulkPhotosView.hidden=true;showingOrderHistory=!showingOrderHistory;historyPage=1;const b=document.querySelector("#admin-history-button");b.textContent=showingOrderHistory?"◷ Histórico":"📦 Pedidos";b.classList.toggle("active",showingOrderHistory);b.setAttribute("aria-pressed",String(showingOrderHistory));if(historySearchWrap)historySearchWrap.hidden=!showingOrderHistory;loadOrders();});
document.querySelector("#refresh-orders-button").addEventListener("click",loadOrders);

broadcastAvailabilityButton?.addEventListener("click",broadcastAvailabilityToCustomers);
historySearch?.addEventListener("input",()=>{historyPage=1;loadOrders();});


/* Detector de pets repetidos no inventário */
const bulkPhotosView=document.querySelector("#bulk-photos-view");
const bulkPhotosGrid=document.querySelector("#bulk-photos-grid");
const bulkPhotosStatus=document.querySelector("#bulk-photos-status");
let bulkPhotoItems=[];
function duplicateNorm(value){return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g," ").trim();}
function duplicateImageKey(pet){
 const raw=String(pet.image_path||pet.image_url||"").trim();
 if(!raw)return "";
 try{const url=new URL(raw);return (url.pathname||"").toLowerCase();}catch{return raw.split("?")[0].split("#")[0].toLowerCase();}
}
function showBulkPhotos(){
 inventoryView.hidden=true;varietiesView.hidden=true;ordersView.hidden=true;if(preapprovalView)preapprovalView.hidden=true;bulkPhotosView.hidden=false;
 const collageView=document.querySelector("#collages-view");if(collageView)collageView.hidden=true;
}
function renderBulkPhotos(){
 if(!bulkPhotosGrid)return;
 const byName=new Map(),byImage=new Map();
 bulkPhotoItems.forEach(p=>{
  const name=duplicateNorm(p.name),image=duplicateImageKey(p);
  if(name)byName.set(name,[...(byName.get(name)||[]),p]);
  if(image)byImage.set(image,[...(byImage.get(image)||[]),p]);
 });
 const groups=new Map();
 const addGroup=(key,reason,items)=>{
  if(items.length<2)return;
  const ids=items.map(p=>String(p.id)).sort();
  const signature=ids.join("|");
  if(!groups.has(signature))groups.set(signature,{items,reason:new Set()});
  groups.get(signature).reason.add(reason);
 };
 byName.forEach(items=>addGroup("name","Mesmo nome",items));
 byImage.forEach(items=>addGroup("image","Mesma imagem",items));
 const rows=[...groups.values()].sort((a,b)=>a.items[0].name.localeCompare(b.items[0].name,"pt-BR"));
 bulkPhotosGrid.replaceChildren();
 if(!rows.length){bulkPhotosGrid.append(node("p","notice","Nenhum pet repetido encontrado no inventário ativo."));return 0;}
 rows.forEach(group=>{
  const card=node("article","duplicate-pet-group");
  const heading=node("div","duplicate-pet-heading");
  heading.append(node("strong","",group.items[0].name||"Itens sem nome"),node("span","",Array.from(group.reason).join(" · ")));
  card.append(heading);
  const items=node("div","duplicate-pet-items");
  group.items.forEach(p=>{
   const item=node("div","duplicate-pet-item");
   const img=node("img","duplicate-pet-image");img.alt=p.name||"Pet";img.src=p.image_url||"";if(!p.image_url)img.hidden=true;img.addEventListener("error",()=>img.hidden=true);
   const info=node("div","duplicate-pet-info");info.append(node("strong","",p.name||"Sem nome"),node("small","",(p.variation||"Normal")+" · "+(p.category||"Pet")+" · ID "+p.id));
   item.append(img,info);items.append(item);
  });
  card.append(items);bulkPhotosGrid.append(card);
 });
 return rows.length;
}
async function loadBulkPhotoItems(){
 if(!bulkPhotosStatus)return;
 bulkPhotosStatus.textContent="Verificando todos os itens ativos do inventário...";
 const {data,error}=await supabase.from("pets").select("*").eq("archived",false).gt("quantity",0).order("name");
 if(error){bulkPhotosStatus.textContent="Erro ao verificar inventário: "+error.message;return;}
 bulkPhotoItems=data||[];
 const groups=renderBulkPhotos();
 bulkPhotosStatus.textContent=bulkPhotoItems.length+" item(ns) ativos verificados · "+groups+" grupo(s) com repetição. A verificação considera nome igual ou imagem igual.";
}
document.querySelector("#show-photos-button")?.addEventListener("click",()=>{showBulkPhotos();loadBulkPhotoItems();});
document.querySelector("#bulk-photos-refresh")?.addEventListener("click",loadBulkPhotoItems);
document.querySelector("#show-crop-inventory-button")?.addEventListener("click",()=>{if(bulkPhotosView)bulkPhotosView.hidden=true;});

document.querySelector("#muse-review-select-all")?.addEventListener("change",event=>{
 const check=event.target.checked;
 museReviewGrid?.querySelectorAll(".muse-review-card").forEach(card=>{const box=card.querySelector(".muse-review-select input");if(box){box.checked=check;box.dispatchEvent(new Event("change"));}});
});
document.querySelector("#muse-approve-selected")?.addEventListener("click",approveSelectedMuseSuggestions);
document.querySelector("#muse-review-select-all")?.addEventListener("change",event=>{const selected=event.target.checked;museReviewGrid?.querySelectorAll(".muse-review-card").forEach(card=>{const box=card.querySelector(".muse-review-select input");if(box){box.checked=selected;const id=String(card.dataset.suggestionId);if(selected)selectedMuseSuggestionIds.add(id);else selectedMuseSuggestionIds.delete(id);}});loadMuseReview();});
["search","category","variation","price-sort"].forEach(key=>{const el=document.querySelector("#muse-review-"+key);el?.addEventListener(key==="search"?"input":"change",()=>loadMuseReview());});
document.querySelector("#muse-review-bulk-price-button")?.addEventListener("click",()=>applyMuseReviewBulkChange("price"));
document.querySelector("#muse-review-bulk-variation-button")?.addEventListener("click",()=>applyMuseReviewBulkChange("variation"));
document.querySelector("#muse-review-bulk-category-button")?.addEventListener("click",()=>applyMuseReviewBulkChange("category"));
