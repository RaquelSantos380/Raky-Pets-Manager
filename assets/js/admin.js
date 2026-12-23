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
const awayToggle=document.querySelector("#away-toggle");
const gameToggle=document.querySelector("#game-toggle");
const maintenanceToggle=document.querySelector("#maintenance-toggle");
const purchasesBlockToggle=document.querySelector("#purchases-block-toggle");
let purchasesBlocked=false;
let sellerAbsent=false,sellerReturnAt=null,sellerInGame=false;
let currentUser=null, pets=[], adminFunctionResult=null, showingOrderHistory=false;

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
 currentUser=user;showDashboard();await loadPets();await loadSellerPresence();updatePreapprovalTab();await updateMuseReviewTab();return true;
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
 const {data,error}=await supabase.from("shop_settings").select("seller_absent,seller_return_at,seller_in_game,catalog_maintenance,purchases_blocked").eq("id",1).maybeSingle();
 if(error){status.textContent="Não foi possível carregar o horário de retorno: "+error.message;return;}
 sellerAbsent=Boolean(data?.seller_absent);
 sellerReturnAt=data?.seller_return_at||null;
 sellerInGame=Boolean(data?.seller_in_game);
 catalogMaintenance=Boolean(data?.catalog_maintenance);
 purchasesBlocked=Boolean(data?.purchases_blocked);
 updateMaintenanceButton();updatePurchasesBlockButton();
 if(sellerAbsent&&sellerReturnAt&&Date.parse(sellerReturnAt)<=Date.now()){
  const {error:resetError}=await supabase.from("shop_settings").update({seller_absent:false,seller_return_at:null,updated_at:new Date().toISOString()}).eq("id",1);
  if(resetError){status.textContent="O horário de retorno chegou, mas não foi possível atualizar o status: "+resetError.message;return;}
  sellerAbsent=false;sellerReturnAt=null;
 }
 updateAwayButton();updateGameButton();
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
 const {data,error}=await supabase.from("pets").select("*").eq("archived",false).eq("approval_pending",false).eq("approval_excluded",false).order("name");
 if(error){status.textContent="Erro ao carregar: "+error.message;return;}
 pets=data||[];renderPets();renderVarieties();updatePreapprovalTab();
 status.textContent=pets.length?pets.length+" item(ns) no inventário.":"Inventário vazio. Adicione seu primeiro item.";
}
function inventoryCategory(item){
 const code=String(item?.variation||"").trim().toUpperCase().replace(/\\s+/g,"");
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
 }else{
  const value=document.querySelector("#varieties-bulk-variation")?.value?.trim().toUpperCase()||"";
  if(value.length>20){status.textContent="A variação deve ter até 20 caracteres.";return;}changes.variation=value;
 }
 if(!confirm("Aplicar "+(kind==="price"?"o novo preço":"a nova variação")+" em "+ids.length+" pet(s)?"))return;
 const buttons=[...document.querySelectorAll("[data-variety-bulk-action]")];buttons.forEach(button=>button.disabled=true);
 try{
  for(let i=0;i<ids.length;i+=100){const {error}=await supabase.from("pets").update(changes).in("id",ids.slice(i,i+100));if(error)throw error;}
  selectedVarietyPetIds.clear();await loadPets();status.textContent=(kind==="price"?"Preço":"Variação")+" atualizado em "+ids.length+" pet(s). Lembre-se de usar Salvar e publicar para refletir na loja.";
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
 const term=(varietiesSearch?.value||"").trim().toLocaleLowerCase("pt-BR");
 const petItems=pets.filter(item=>inventoryCategory(item)==="pet"&&!item.approval_pending&&!item.approval_excluded);
 const rows=petItems.filter(item=>{
  const variety=petVariety(item);
  const matches=filter==="neon"?variety.neon:filter==="mega"?variety.mega:filter==="potion"?variety.potion:true;
  return matches&&String(item.name||"").toLocaleLowerCase("pt-BR").includes(term);
 }).sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),"pt-BR"));
 const neonCount=petItems.filter(item=>petVariety(item).neon).length;
 const megaCount=petItems.filter(item=>petVariety(item).mega).length;
 const potionCount=petItems.filter(item=>petVariety(item).potion).length;
 varietiesSummary.textContent=petItems.length+" pets · "+neonCount+" Neon · "+megaCount+" Mega Neon · "+potionCount+" com poção. Os grupos podem se sobrepor.";
 varietiesGrid.replaceChildren();
 const selectAll=document.querySelector("#varieties-select-all");if(selectAll){selectAll.checked=rows.length>0&&rows.every(item=>selectedVarietyPetIds.has(String(item.id)));selectAll.indeterminate=rows.some(item=>selectedVarietyPetIds.has(String(item.id)))&&!selectAll.checked;}
 const selectedCount=document.querySelector("#varieties-selected-count");if(selectedCount)selectedCount.textContent=selectedVarietyPetIds.size+" selecionado(s)";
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
 const petOptions=document.createElement("datalist");petOptions.id="elvebredd-pet-options";name.setAttribute("list",petOptions.id);details.append(petOptions);
 const nameSuggestions=node("div","elve-search-suggestions","");nameSuggestions.hidden=true;nameSuggestions.style.display="grid";nameSuggestions.style.gap="6px";nameSuggestions.style.marginTop="6px";details.append(nameSuggestions);
 const elveHint=node("small","muted","Carregando lista de pets e valores do Elvebredd...");details.append(elveHint);
 const elveReference=node("small","muted","");elveReference.hidden=true;elveReference.style.display="block";elveReference.style.marginTop="4px";price.parentElement.append(elveReference);
 let elveList=[];
 loadElvebreddPets().then(result=>{elveList=result.list.filter(item=>item&&item.name);petOptions.replaceChildren();for(const item of elveList){const option=document.createElement("option");option.value=item.name;petOptions.append(option);}elveHint.textContent="Lista completa do Elvebredd carregada ("+elveList.length+" itens)"+(result.source==="backup"?" pelo servidor reserva":"")+". Pesquise o nome do pet para preencher o preço automaticamente.";applyElvePrice();}).catch(error=>{elveHint.textContent="Não foi possível carregar os valores automáticos: "+error.message+" Você ainda pode cadastrar manualmente.";});
 function applyElvePrice(){
  const typed=name.value.trim();
  if(category.value!=="pet"){nameSuggestions.hidden=true;elveReference.hidden=true;elveHint.textContent="Elvebredd é usado somente para pets. Informe o preço deste item manualmente.";return;}
  const selected=elveList.find(item=>normalizeElveName(item.name)===normalizeElveName(typed));
  if(selected){
   nameSuggestions.hidden=true;
   if(selected.type!=="pets"){elveReference.hidden=true;elveHint.textContent="Item encontrado na lista do Elvebredd ("+selected.type+"). Informe o preço manualmente.";return;}
   const converted=elvebreddPrice(selected,variation.value);
   if(converted===null){elveReference.hidden=true;elveHint.textContent="Pet encontrado, mas não há valor Elvebredd disponível para esta variação. Preencha manualmente.";return;}
   const reference=elvebreddRawValue(selected,variation.value);
   price.value=converted.toFixed(2).replace(".",",");
   const markup=Math.round(elvebreddMarkup(reference)*100);
   elveReference.hidden=false;elveReference.textContent="Referência Elvebredd: "+brl(reference)+" · acréscimo de "+markup+"%: "+brl(converted);
   elveHint.textContent="Valor automático: "+brl(converted)+" (Elvebredd + "+markup+"%). Confira e edite se desejar.";
   return;
  }
  elveReference.hidden=true;
  const matches=closestElvebreddPets(typed,elveList);
  nameSuggestions.replaceChildren();
  matches.forEach(item=>{
   const option=node("button","button-secondary","");option.type="button";option.textContent=item.name+" · "+(item.type||"item");option.style.width="100%";
   option.addEventListener("click",()=>{name.value=item.name;name.dispatchEvent(new Event("input",{bubbles:true}));applyElvePrice();});
   nameSuggestions.append(option);
  });
  nameSuggestions.hidden=matches.length===0;
 }
 name.addEventListener("input",applyElvePrice);
 variation.addEventListener("input",applyElvePrice);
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
   const result=pet?await supabase.from("pets").update(record).eq("id",pet.id):await supabase.from("pets").insert({...record,created_by:currentUser.id}).select("id").single();
   if(result.error)throw result.error;
   if(!pet&&category.value==="pet"&&result.data?.id){document.dispatchEvent(new CustomEvent("raky-pet-created",{detail:{petId:result.data.id}}));}
   closeEditor();await loadPets();status.textContent="Rascunho salvo! O catálogo público ainda não mudou.";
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
     const {data,error}=await supabase.from("pets").insert({name:nm,variation:variation.value.trim()||"Normal",price:pr,quantity:qt,image_path,image_url,archived:qt===0,created_by:currentUser.id}).select("id").single();
     if(error)throw error;
     savedPetId=data.id;
     cardStatus.textContent="Salvo no estoque!";save.textContent="Salvo ✓";cardStatus.classList.add("success");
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
    const dl=document.createElement("datalist");dl.id=listId;
    for(const petData of available){const option=document.createElement("option");option.value=petData.name;dl.append(option);}
    entry.name.setAttribute("list",listId);entry.card.append(dl);
    const suggestion=node("button","button-secondary","");suggestion.type="button";suggestion.hidden=true;suggestion.style.width="100%";entry.name.parentElement.after(suggestion);
    const autoPrice=()=>{
     if(category.value!=="pets"){suggestion.hidden=true;return;}
     const typed=entry.name.value.trim();
     const selected=available.find(item=>normalizeElveName(item.name)===normalizeElveName(typed));
     if(selected){
      suggestion.hidden=true;
      if(selected.type!=="pets"||category.value!=="pets"){entry.cardStatus.textContent="Item encontrado na lista do Elvebredd ("+selected.type+"). Informe o preço manualmente.";return;}
       const converted=elvebreddPrice(selected,entry.variation.value);
      if(converted===null){entry.cardStatus.textContent="Pet encontrado, mas sem valor para esta variação. Informe manualmente.";return;}
      entry.price.value=converted.toFixed(2).replace(".",",");
      const reference=elvebreddRawValue(selected,entry.variation.value);
      const markup=Math.round(elvebreddMarkup(reference)*100);
      entry.cardStatus.textContent="Preço Elvebredd + "+markup+"%: "+brl(converted)+" · referência: "+brl(reference)+" · confira antes de salvar.";
      return;
     }
     const matches=closestElvebreddPets(typed,available);
     suggestion.replaceChildren();
     matches.forEach(item=>{
      const option=node("button","button-secondary",item.name+" · "+(item.type||"item"));option.type="button";option.style.width="100%";
      option.addEventListener("click",()=>{entry.name.value=item.name;autoPrice();});
      suggestion.append(option);
     });
     suggestion.hidden=matches.length===0;
    };
    entry.name.addEventListener("input",autoPrice);entry.variation.addEventListener("input",autoPrice);
    // Se a lista carregar depois que o nome foi digitado, tenta preencher o valor também.
    if(entry.name.value.trim())autoPrice();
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
 if(button)button.textContent="🟡 Pré-aprovação ("+preapprovalItems.filter(p=>p.approval_pending&&!p.approval_excluded&&!p.archived&&Number(p.quantity)>0).length+")";
}
async function loadPreapproval(){
 if(!preapprovalGrid||!preapprovalStatus)return;
 preapprovalStatus.textContent="Buscando itens aguardando aprovação...";
 const {data,error}=await supabase.from("pets").select("*").eq("approval_pending",true).eq("approval_excluded",false).eq("archived",false).gt("quantity",0).order("created_at",{ascending:true});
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
 const rows=preapprovalItems.filter(p=>!p.approval_excluded&&!p.archived&&Number(p.quantity)>0&&(!term||String(p.name||"").toLocaleLowerCase("pt-BR").includes(term))&&(!category||inventoryCategory(p)===category)&&(!variety||String(p.variation||"Normal").trim().toUpperCase()===(variety==="Normal"?"NORMAL":variety))&&(exactPrice===null||Number(p.price)===exactPrice));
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
 if(approveSelected){approveSelected.disabled=selectedVisible===0;approveSelected.textContent=selectedVisible?"Aprovar selecionados ("+selectedVisible+")":"Aprovar selecionados";}
 const bulkPriceButton=document.querySelector("#preapproval-apply-bulk-price");
 if(bulkPriceButton)bulkPriceButton.disabled=selectedVisible===0;
 for(const id of [...selectedPreapprovalIds])if(!preapprovalItems.some(p=>String(p.id)===id))selectedPreapprovalIds.delete(id);
}
async function updateMuseReviewTab(){const b=document.querySelector("#show-muse-review-button");if(!b)return;const r=await supabase.from("muse_change_suggestions").select("id",{count:"exact",head:true}).eq("status","pending");if(!r.error)b.textContent="📝 Revisar alterações ("+(r.count||0)+")";}
async function approveMuseSuggestion(item){
 const p=item.proposed_data||{},o=item.original_data||{};
 const updateData={name:p.name,variation:p.variation,price:p.price,quantity:p.quantity,approval_pending:false,updated_at:new Date().toISOString(),...(p.image_path?{image_path:p.image_path,image_url:p.image_url}:{})};
 const u=await supabase.from("pets").update(updateData).eq("id",item.pet_id).eq("approval_pending",true).eq("approval_excluded",false).eq("archived",false).gt("quantity",0).select("id").maybeSingle();
 if(u.error)throw u.error;
 if(!u.data)throw new Error("Item "+(o.name||item.pets?.name||"selecionado")+" não está mais na pré-aprovação ou está sem estoque.");
 const pub=await supabase.rpc("publish_changes");
 if(pub.error){
  const rollback={name:o.name,variation:o.variation,price:o.price,quantity:o.quantity,approval_pending:true,updated_at:new Date().toISOString(),image_path:o.image_path||null,image_url:o.image_url||null};
  const rb=await supabase.from("pets").update(rollback).eq("id",item.pet_id).eq("approval_pending",false);
  throw new Error("Falha ao publicar "+(o.name||"item")+": "+pub.error.message+(rb.error?" · Falha ao restaurar: "+rb.error.message:" · Item restaurado à pré-aprovação."));
 }
 const d=await supabase.from("muse_change_suggestions").update({status:"approved",reviewed_at:new Date().toISOString(),reviewed_by:currentUser?.id}).eq("id",item.id).eq("status","pending");
 if(d.error)throw new Error("Item publicado, mas a proposta não foi atualizada: "+d.error.message);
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
async function loadMuseReview(){if(!museReviewGrid)return;museReviewStatus.textContent="Carregando propostas...";const r=await supabase.from("muse_change_suggestions").select("*,pets(name,image_url)").order("created_at",{ascending:false});if(r.error){museReviewStatus.textContent="Erro: "+r.error.message;return;}museReviewGrid.replaceChildren();const list=(r.data||[]).filter(x=>x.status==="pending"),pending=list;const toolbar=document.querySelector("#muse-review-toolbar");if(toolbar)toolbar.hidden=!list.length;const selectAll=document.querySelector("#muse-review-select-all");if(selectAll){selectAll.checked=list.length>0&&list.every(x=>selectedMuseSuggestionIds.has(String(x.id)));selectAll.indeterminate=list.some(x=>selectedMuseSuggestionIds.has(String(x.id)))&&!selectAll.checked;}const selectedCount=list.filter(x=>selectedMuseSuggestionIds.has(String(x.id))).length;const countEl=document.querySelector("#muse-review-selected-count");if(countEl)countEl.textContent=selectedCount+" selecionado(s)";const bulkButton=document.querySelector("#muse-approve-selected");if(bulkButton){bulkButton.disabled=!selectedCount;bulkButton.textContent=selectedCount?"Publicar selecionados ("+selectedCount+")":"Publicar selecionados";}if(!list.length)museReviewGrid.append(node("p","notice","Não há alterações aguardando revisão."));
for(const item of list){const p=item.proposed_data||{},o=item.original_data||{},card=node("article","muse-review-card");const pick=node("label","muse-review-select");const checkbox=document.createElement("input");checkbox.type="checkbox";checkbox.checked=selectedMuseSuggestionIds.has(String(item.id));checkbox.setAttribute("aria-label","Selecionar proposta de "+(item.pets?.name||o.name||"item"));checkbox.addEventListener("change",()=>{if(checkbox.checked)selectedMuseSuggestionIds.add(String(item.id));else selectedMuseSuggestionIds.delete(String(item.id));const total=list.filter(x=>selectedMuseSuggestionIds.has(String(x.id))).length;const c=document.querySelector("#muse-review-selected-count");if(c)c.textContent=total+" selecionado(s)";const b=document.querySelector("#muse-approve-selected");if(b){b.disabled=!total;b.textContent=total?"Publicar selecionados ("+total+")":"Publicar selecionados";}const all=document.querySelector("#muse-review-select-all");if(all){all.checked=list.length>0&&total===list.length;all.indeterminate=total>0&&total<list.length;}});pick.append(checkbox,node("span","","Selecionar"));card.append(pick,node("strong","",item.pets?.name||o.name||"Item"),node("small","muted",new Date(item.created_at).toLocaleString("pt-BR")+" · "+(item.status==="pending"?"Aguardando":item.status==="approved"?"Aprovada":"Rejeitada")));const diff=node("div","muse-comparison");[["Nome",o.name,p.name],["Variação",o.variation,p.variation],["Preço",brl(o.price),brl(p.price)],["Quantidade",o.quantity,p.quantity],["Foto",o.image_url?"Atual":"Sem foto",p.image_url?"Nova foto":"Mantida"]].forEach(([label,before,after])=>{const row=node("div","muse-diff-row");row.append(node("span","",label),node("span","",String(before??"—")),node("strong","",String(after??"—")));diff.append(row);});const photoBox=node("div","muse-photo-comparison");const currentPhoto=o.image_url||item.pets?.image_url||"";const proposedPhoto=p.image_url||currentPhoto;const addReviewPhoto=(label,url,alt)=>{const wrap=node("div","muse-photo-option");wrap.append(node("strong","",label));if(url){const img=node("img","muse-review-image");img.src=url;img.alt=alt;img.loading="lazy";wrap.append(img);}else wrap.append(node("div","muse-no-photo","Sem foto disponível"));photoBox.append(wrap);};addReviewPhoto("Foto atual",currentPhoto,"Foto atual de "+(item.pets?.name||o.name||"item"));addReviewPhoto(p.image_url?"Foto proposta":"Foto mantida",proposedPhoto,"Foto proposta de "+(p.name||o.name||"item"));card.append(photoBox,diff);if(item.status==="pending"){const actions=node("div","muse-review-actions"),yes=node("button","","Aprovar alteração"),no=node("button","button-secondary","Rejeitar");yes.type=no.type="button";yes.addEventListener("click",async()=>{yes.disabled=true;try{await approveMuseSuggestion(item);selectedMuseSuggestionIds.delete(String(item.id));await loadMuseReview();await loadPreapproval();await loadPets();}catch(e){yes.disabled=false;museReviewStatus.textContent=e.message;}});no.addEventListener("click",async()=>{no.disabled=true;const d=await supabase.from("muse_change_suggestions").update({status:"rejected",reviewed_at:new Date().toISOString(),reviewed_by:currentUser?.id}).eq("id",item.id).eq("status","pending");if(d.error){no.disabled=false;museReviewStatus.textContent=d.error.message;}else await loadMuseReview();});actions.append(yes,no);card.append(actions);}museReviewGrid.append(card);}museReviewStatus.textContent=pending.length+" alteração(ões) aguardando sua aprovação. Nada é publicado automaticamente.";await updateMuseReviewTab();}
function showMuseReview(){inventoryView.hidden=true;varietiesView.hidden=true;ordersView.hidden=true;if(preapprovalView)preapprovalView.hidden=true;if(museReviewView)museReviewView.hidden=false;if(bulkPhotosView)bulkPhotosView.hidden=true;const cv=document.querySelector("#collages-view");if(cv)cv.hidden=true;loadMuseReview();}
function renderPreapproval(){
 if(!preapprovalGrid)return;
 const rows=preapprovalVisibleRows();
 preapprovalGrid.replaceChildren();
 preapprovalStatus.textContent=rows.length+" item(ns) encontrados. Selecione vários ou aprove com um clique. Itens vendidos, removidos ou sem estoque não aparecem.";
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
      const saved=await supabase.from("pets").update({image_path:path,image_url:url,updated_at:new Date().toISOString()}).eq("id",pet.id).eq("approval_pending",true).eq("approval_excluded",false).eq("archived",false).gt("quantity",0).select("id").maybeSingle();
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
  const info=node("div","preapproval-info");info.append(node("strong","",pet.name),node("span","muted",(pet.variation||"Normal")+" · "+pet.quantity+" unidade(s)"));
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

  save.addEventListener("click",async()=>{
   const value=Number(price.value);
   if(price.value.trim()===""||!Number.isFinite(value)||value<0){preapprovalStatus.textContent="Informe um preço válido para "+pet.name+".";return;}
   save.disabled=true;
   try{
    const {error}=await supabase.from("pets").update({price:value,updated_at:new Date().toISOString()}).eq("id",pet.id).eq("approval_pending",true).eq("approval_excluded",false).eq("archived",false);
    if(error)throw error;
    pet.price=value;preapprovalStatus.textContent="Preço de "+pet.name+" salvo. O item continua aguardando sua aprovação.";
   }catch(error){preapprovalStatus.textContent="Não foi possível salvar o preço: "+error.message;}
   finally{save.disabled=false;}
  });
  approve.addEventListener("click",async()=>{
   const value=Number(price.value);
   if(price.value.trim()===""||!Number.isFinite(value)||value<0){preapprovalStatus.textContent="Informe um preço válido antes de aprovar.";price.focus();return;}
   approve.disabled=true;save.disabled=true;remove.disabled=true;
   try{
    const {data,error:priceError}=await supabase.from("pets").update({price:value,approval_pending:false,updated_at:new Date().toISOString()}).eq("id",pet.id).eq("approval_pending",true).eq("approval_excluded",false).eq("archived",false).gt("quantity",0).select("id").maybeSingle();
    if(priceError)throw priceError;
    if(!data)throw new Error("Este item não está mais disponível para aprovação. Atualize a lista.");
    const {error:publishError}=await supabase.rpc("publish_changes");
    if(publishError){
     const {error:rollbackError}=await supabase.from("pets").update({approval_pending:true}).eq("id",pet.id).eq("approval_excluded",false);
     throw new Error("Não foi possível publicar. "+publishError.message+(rollbackError?" · Não consegui devolver o item à fila: "+rollbackError.message:" · O item voltou para a pré-aprovação."));
    }
    selectedPreapprovalIds.delete(String(pet.id));preapprovalItems=preapprovalItems.filter(item=>item.id!==pet.id);renderPreapproval();await loadPets();
    preapprovalStatus.textContent=pet.name+" aprovado e publicado! 💚";
   }catch(error){preapprovalStatus.textContent=error.message;approve.disabled=false;save.disabled=false;remove.disabled=false;await loadPreapproval();}
  });
  remove.addEventListener("click",async()=>{
   if(!confirm("Remover "+pet.name+" do estoque? Ele não será publicado nem voltará para a fila."))return;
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
  const {data,error}=await supabase.from("pets").update({price:value,updated_at:new Date().toISOString()}).in("id",ids).eq("approval_pending",true).eq("approval_excluded",false).eq("archived",false).gt("quantity",0).select("id");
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
 preapprovalStatus.textContent="Aprovando "+updates.length+" item(ns)...";
 const changed=[];
 try{
  for(const item of updates){
   const {data,error}=await supabase.from("pets").update({price:item.price,approval_pending:false,updated_at:new Date().toISOString()}).eq("id",item.id).eq("approval_pending",true).eq("approval_excluded",false).eq("archived",false).gt("quantity",0).select("id").maybeSingle();
   if(error)throw error;
   if(!data)throw new Error("Um dos itens selecionados não está mais disponível. A lista será atualizada.");
   changed.push(item.id);
  }
  const {error:publishError}=await supabase.rpc("publish_changes");
  if(publishError)throw publishError;
  const approved=new Set(changed.map(String));
  selectedPreapprovalIds.clear();preapprovalItems=preapprovalItems.filter(p=>!approved.has(String(p.id)));
  await loadPreapproval();await loadPets();
  preapprovalStatus.textContent=changed.length+" item(ns) aprovado(s) e publicado(s)! 💚";
 }catch(error){
  if(changed.length)await supabase.from("pets").update({approval_pending:true}).in("id",changed).eq("approval_excluded",false);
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
 const current=select.value;const values=[...new Set(preapprovalItems.filter(p=>!p.approval_excluded&&!p.archived&&Number(p.quantity)>0).map(p=>String(p.variation||"Normal").trim().toUpperCase()||"NORMAL"))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
 select.replaceChildren(new Option("Todas as variedades",""),...values.map(value=>new Option(value==="NORMAL"?"Normal":value,value)));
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
async function loadOrders(){
 ordersStatus.textContent=showingOrderHistory?"Carregando histórico...":"Carregando pedidos...";ordersList.replaceChildren();
 const {data,error}=await supabase.from("orders").select("*").order("created_at",{ascending:false});
 if(error){ordersStatus.textContent="Não foi possível carregar: "+error.message;return;}
 const completedStatuses=["delivered","cancelled"];
 const visibleOrders=(data||[]).filter(order=>showingOrderHistory?completedStatuses.includes(order.status):!completedStatuses.includes(order.status));
 if(!visibleOrders.length){ordersStatus.textContent=showingOrderHistory?"Seu histórico está vazio por enquanto.":(data?.length?"Nenhum pedido em andamento. Os pedidos finalizados ficam em Histórico.":"Ainda não há pedidos registrados. Quando os clientes fizerem pedidos, eles aparecerão aqui.");return;}
 const orderIds=visibleOrders.map(order=>order.id);
 const {data:itemRows,error:itemError}=await supabase.from("order_items").select("*").in("order_id",orderIds);
 if(itemError){ordersStatus.textContent="Não foi possível carregar os itens: "+itemError.message;return;}
 const itemsByOrder={};
 for(const item of itemRows||[])(itemsByOrder[item.order_id] ||= []).push(item);
 const {data:messageRows,error:messageError}=await supabase.from("order_messages").select("*").in("order_id",orderIds).order("created_at",{ascending:true});
 if(messageError){ordersStatus.textContent="Não foi possível carregar as conversas: "+messageError.message;return;}
 const messagesByOrder={};
 for(const item of messageRows||[])(messagesByOrder[item.order_id] ||= []).push(item);
 const petIds=[...new Set((itemRows||[]).map(item=>item.pet_id).concat(visibleOrders.map(order=>order.pet_id)).filter(Boolean))];
 const petImages={};
 if(petIds.length){
  const {data:petRows}=await supabase.from("pets").select("id,image_url").in("id",petIds);
  for(const pet of petRows||[])petImages[pet.id]=pet.image_url;
 }
 ordersStatus.textContent=visibleOrders.length+(showingOrderHistory?" registro(s) no histórico.":" pedido(s) em andamento.");
 for(const order of visibleOrders){
  const card=node("article","admin-order-card"+(order.status==="delivered"?" order-completed":order.status==="cancelled"?" order-cancelled":"")),top=node("div","order-top");
  top.append(node("strong","",order.order_code),node("span","order-date",new Date(order.created_at).toLocaleString("pt-BR")));
  const buyer=node("p","muted","Cliente: "+(order.customer_name||"Não informado")+" · Roblox: "+(order.roblox_nick||"Não informado")+" · "+(order.customer_email||"Sem e-mail"));
  const items=itemsByOrder[order.id]?.length?itemsByOrder[order.id]:[{
   pet_id:order.pet_id,pet_name:order.pet_name,pet_variation:order.pet_variation,
   unit_price:order.pet_price,quantity:1
  }];
  const itemList=node("div","admin-order-items");
  for(const item of items){
   const petHeading=node("div","admin-order-pet-heading");
   const petImage=node("img","admin-order-pet-image");petImage.alt="";petImage.loading="lazy";petImage.src=petImages[item.pet_id]||"";
   if(!petImages[item.pet_id])petImage.hidden=true;
   petImage.addEventListener("error",()=>{petImage.hidden=true;});
   const quantity=Number(item.quantity||1);
   const title=node("h3","",item.pet_name+" · "+(item.pet_variation||"Normal")+" × "+quantity);
   petHeading.append(petImage,title);
   const lineTotal=Number(item.unit_price)*quantity;
   const details=node("p","", "Unitário: "+brl(item.unit_price)+" · Subtotal: "+brl(lineTotal));
   itemList.append(petHeading,details);
  }
  const totalQuantity=items.reduce((sum,item)=>sum+Number(item.quantity||1),0);
  const total=node("p","admin-order-total","Quantidade: "+totalQuantity+" "+(totalQuantity===1?"item":"itens")+" · Total do pedido: "+brl(order.pet_price));
  const statusLabel=node("label","","Status do pedido");const select=document.createElement("select");
  for(const [value,label] of Object.entries(orderLabels)){const opt=document.createElement("option");opt.value=value;opt.textContent=label;select.append(opt);}
  select.value=order.status;
  select.title="Você pode corrigir o status mesmo depois de marcar como entregue ou cancelado.";
  select.addEventListener("change",async()=>{
   const nextStatus=select.value;
   if(nextStatus===order.status)return;
   select.disabled=true;
   const {error:updateError}=await supabase.rpc("admin_update_order_status",{p_order_id:order.id,p_status:nextStatus});
   if(updateError){ordersStatus.textContent="Erro ao atualizar status: "+updateError.message;select.value=order.status;select.disabled=false;}
   else{
    ordersStatus.textContent=nextStatus==="delivered"?"Pedido marcado como entregue.":nextStatus==="cancelled"?"Pedido cancelado e estoque devolvido.":"Status do pedido "+order.order_code+" corrigido.";
    await loadPets();await loadOrders();
   }
  });
  statusLabel.append(select);
  card.append(top,buyer,itemList,total);
   card.append(buildAdminConversation(order,messagesByOrder[order.id]||[]));
  if(order.customer_message)card.append(node("p","muted","Mensagem: "+order.customer_message));
  card.append(statusLabel);
  {
   const deleteButton=node("button","delete-order-button","Excluir do histórico");deleteButton.type="button";
   deleteButton.addEventListener("click",async()=>{
    if(!confirm("Excluir permanentemente o pedido "+order.order_code+" e todos os seus itens? Essa ação não poderá ser desfeita."))return;
    deleteButton.disabled=true;deleteButton.textContent="Excluindo...";
    const {error:deleteError}=await supabase.rpc("delete_order_history",{p_order_id:order.id});
    if(deleteError){ordersStatus.textContent="Não foi possível excluir o pedido: "+deleteError.message;deleteButton.disabled=false;deleteButton.textContent="Tentar novamente";return;}
    ordersStatus.textContent="Pedido "+order.order_code+" excluído do histórico.";
    await loadOrders();
   });
   card.append(deleteButton);
  }
  ordersList.append(card);
 }
}
// ===== Alteração de preços em massa: prévia, exclusões individuais e rascunho =====
const BULK_PRICE_EXCLUDED_NAMES=[
 "Lulu Da pomerania","Ratinhos","Barco de vento","Caravana",
 "Chocalho de Boneco de neve","Varinha mágica","Dragão antigo",
 "Coruja Pur","Diamante mahi","Three Blind Mice","Carrinho",
 "Para cavalos","Patinete","Doguinho veículo"
];
function bulkPricePlan(items,legendaryNames){
 const excludedNames=new Set(BULK_PRICE_EXCLUDED_NAMES.map(normalizeElveName));
 const plan={common:[],neon:[],ride:[],legendaryKept:[],excludedKept:[],removed:[]};
 for(const item of items||[]){
  const cents=Math.round(Number(item?.price)*100);
  const code=String(item?.variation||"").trim().toUpperCase().replace(/\s+/g,"");
  const isNormal=!code||code==="NORMAL";
  const entry={item,from:cents/100};
  const normalizedName=normalizeElveName(item?.name);
  if(cents===49&&excludedNames.has(normalizedName)){plan.excludedKept.push(entry);continue;}
  if(!isNormal&&code.includes("R")&&(cents===49||cents===99)){
   plan.ride.push({...entry,to:1.79});continue;
  }
  if(code==="N"&&cents===99){
   plan.neon.push({...entry,to:0.24});continue;
  }
  if(cents===49&&(isNormal||["B","G","P","V"].includes(code))){
   if(isNormal&&legendaryNames.has(normalizedName)){plan.legendaryKept.push(entry);continue;}
   plan.common.push({...entry,to:0.09});
  }
 }
 return plan;
}
function bulkPriceLine(entry,{removable=false,onRemove=null,kept=false}={}){
 const row=node("div","bulk-price-row");
 const details=node("div","bulk-price-row-details");
 details.append(node("strong","",entry.item?.name||"(sem nome)"));
 const variation=String(entry.item?.variation||"").trim()||"Normal";
 details.append(node("small","",variation+" · "+brl(entry.from)+" → "+brl(kept?entry.from:entry.to)));
 row.append(details);
 if(removable){
  const remove=node("button","bulk-price-remove","×");
  remove.type="button";remove.title="Não alterar este item";remove.setAttribute("aria-label","Remover "+(entry.item?.name||"item")+" da alteração em massa");
  remove.addEventListener("click",onRemove);
  row.append(remove);
 }
 return row;
}
function bulkPriceSection(title,entries,{removable=false,planKey=null,plan=null}={}){
 const section=node("section","bulk-price-section");
 const heading=node("h3","",title+" ("+entries.length+")");
 section.append(heading);
 const list=node("div","bulk-price-list");
 if(!entries.length)list.append(node("p","muted","Nenhum item."));
 else entries.forEach(entry=>{
  const onRemove=()=>{plan[planKey]=plan[planKey].filter(candidate=>candidate.item.id!==entry.item.id);plan.removed.push(entry);renderBulkPricePreview();};
  list.append(bulkPriceLine(entry,{removable,onRemove,kept:!removable}));
 });
 section.append(list);return section;
}
function openBulkPricePreview(){
 document.querySelector("#bulk-price-editor")?.remove();
 const overlay=node("div","editor-overlay");overlay.id="bulk-price-editor";
 const panel=node("section","editor-panel bulk-price-panel");panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");
 panel.append(node("p","eyebrow","INVENTÁRIO"),node("h2","","Alterar preços em massa"));
 const body=node("div","bulk-price-body");body.append(node("p","muted","Consultando raridades no Elvebredd e preparando a prévia..."));
 const actions=node("div","editor-actions");
 const cancel=node("button","button-secondary","Cancelar");cancel.type="button";cancel.addEventListener("click",()=>overlay.remove());
 const apply=node("button","","Aplicar como rascunho");apply.type="button";apply.disabled=true;
 actions.append(cancel,apply);panel.append(body,actions);overlay.append(panel);
 overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});
 document.body.append(overlay);
 let plan=null;
 function renderBulkPricePreview(){
  const total=plan.common.length+plan.neon.length+plan.ride.length;
  body.replaceChildren(
   node("p","muted","Prévia: nada foi alterado. Use o × para retirar individualmente qualquer item que você não queira reajustar. Os itens retirados permanecerão com o preço atual."),
   bulkPriceSection("Comuns · R$ 0,49 → R$ 0,09",plan.common,{removable:true,planKey:"common",plan}),
   bulkPriceSection("Neons N · R$ 0,99 → R$ 0,24",plan.neon,{removable:true,planKey:"neon",plan}),
   bulkPriceSection("Montáveis · R$ 0,49/R$ 0,99 → R$ 1,79",plan.ride,{removable:true,planKey:"ride",plan}),
   bulkPriceSection("Lendários mantidos · R$ 0,49",plan.legendaryKept),
   bulkPriceSection("Itens que já estavam no site · mantidos em R$ 0,49",plan.excludedKept),
   bulkPriceSection("Retirados por você · não serão alterados",plan.removed)
  );
  apply.disabled=total===0;
  apply.textContent=total?"Aplicar como rascunho ("+total+")":"Nada para alterar";
 }
 apply.addEventListener("click",async()=>{
  if(!plan||!currentUser)return;
  const changes=[...plan.common,...plan.neon,...plan.ride];
  if(!changes.length)return;
  apply.disabled=true;cancel.disabled=true;
  let done=0;const failures=[];
  const byPrice=new Map();
  for(const change of changes){
   if(!byPrice.has(change.to))byPrice.set(change.to,[]);
   byPrice.get(change.to).push(change.item.id);
  }
  for(const [price,ids] of byPrice){
   for(let i=0;i<ids.length;i+=100){
    const chunk=ids.slice(i,i+100);
    const {error}=await supabase.from("pets").update({price,updated_at:new Date().toISOString()}).in("id",chunk);
    if(error)failures.push(error.message);else done+=chunk.length;
   }
  }
  await loadPets();
  const summary="Preços em massa: "+done+" item(ns) alterado(s) como rascunho — "+plan.common.length+" comuns, "+plan.neon.length+" neons e "+plan.ride.length+" montáveis previstos. Lendários mantidos: "+plan.legendaryKept.length+". Itens antigos preservados: "+plan.excludedKept.length+". Retirados por você: "+plan.removed.length+".";
  status.textContent=failures.length?summary+" Houve falhas: "+failures.join("; "):summary+" O catálogo público não foi publicado.";
  body.replaceChildren(node("p","",failures.length?summary+" Falhas: "+failures.join("; "):summary+" Para atualizar a loja pública, use Salvar e publicar."));
  apply.hidden=true;cancel.disabled=false;cancel.textContent="Fechar";
 });
 loadElvebreddPets().then(({list})=>{
  const legendaryNames=new Set((list||[])
   .filter(item=>item&&String(item.rarity||"").trim().toLowerCase()==="legendary"&&(!item.type||item.type==="pets"))
   .map(item=>normalizeElveName(item.name)));
  plan=bulkPricePlan(pets,legendaryNames);
  renderBulkPricePreview();
 }).catch(error=>{
  body.replaceChildren(node("p","muted","Não foi possível consultar o Elvebredd (API e backup indisponíveis). Operação cancelada: nenhum preço foi alterado. "+error.message));
  apply.hidden=true;cancel.textContent="Fechar";
 });
}
document.querySelector("#bulk-price-button")?.addEventListener("click",openBulkPricePreview);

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
document.querySelector("#varieties-select-all")?.addEventListener("change",event=>{const term=(varietiesSearch?.value||"").trim().toLocaleLowerCase("pt-BR"),filter=varietiesFilter?.value||"all";const visible=pets.filter(item=>{if(inventoryCategory(item)!=="pet"||!String(item.name||"").toLocaleLowerCase("pt-BR").includes(term))return false;const v=petVariety(item);return filter==="neon"?v.neon:filter==="mega"?v.mega:filter==="potion"?v.potion:true;});visible.forEach(item=>event.target.checked?selectedVarietyPetIds.add(String(item.id)):selectedVarietyPetIds.delete(String(item.id)));renderVarieties();});
document.querySelector("#varieties-bulk-price-button")?.addEventListener("click",()=>applyBulkVarietyChange("price"));
document.querySelector("#varieties-bulk-variation-button")?.addEventListener("click",()=>applyBulkVarietyChange("variation"));
document.querySelector("#varieties-bulk-delete")?.addEventListener("click",deleteBulkVarietyPets);
varietiesSearch?.addEventListener("input",renderVarieties);
document.querySelector("#refresh-varieties-button")?.addEventListener("click",loadPets);
document.querySelector("#show-varieties-button")?.addEventListener("click",showVarieties);
categoryFilter?.addEventListener("change",renderPets);
priceSort?.addEventListener("change",renderPets);

maintenanceToggle?.addEventListener("click",toggleCatalogMaintenance);
purchasesBlockToggle?.addEventListener("click",togglePurchasesBlocked);
document.querySelector("#show-inventory-button").addEventListener("click",showInventory);
// Fallback de navegação da área Muse: mantém o botão funcional mesmo se o módulo secundário demorar a iniciar.
document.querySelector("#show-muse-review-button")?.addEventListener("click",showMuseReview);document.querySelector("#refresh-muse-review")?.addEventListener("click",loadMuseReview);
document.querySelector("#show-orders-button").addEventListener("click",showOrders);
document.querySelector("#admin-history-button").addEventListener("click",()=>{inventoryView.hidden=true;varietiesView.hidden=true;ordersView.hidden=false;if(preapprovalView)preapprovalView.hidden=true;if(bulkPhotosView)bulkPhotosView.hidden=true;showingOrderHistory=!showingOrderHistory;const b=document.querySelector("#admin-history-button");b.textContent=showingOrderHistory?"◷ Histórico":"📦 Pedidos";b.classList.toggle("active",showingOrderHistory);b.setAttribute("aria-pressed",String(showingOrderHistory));loadOrders();});
document.querySelector("#refresh-orders-button").addEventListener("click",loadOrders);


/* Gerenciador de fotos em massa — painel privado */
const bulkPhotosView=document.querySelector("#bulk-photos-view");
const bulkPhotosGrid=document.querySelector("#bulk-photos-grid");
const bulkPhotosStatus=document.querySelector("#bulk-photos-status");
const bulkPhotoSelection=new Set();
let bulkPhotoItems=[];
function bulkPhotoNorm(value){return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g," ").trim();}
function showBulkPhotos(){
 inventoryView.hidden=true;varietiesView.hidden=true;ordersView.hidden=true;if(preapprovalView)preapprovalView.hidden=true;bulkPhotosView.hidden=false;
 const collageView=document.querySelector("#collages-view");if(collageView)collageView.hidden=true;
 renderBulkPhotos();
}
function updateBulkPhotoCount(){
 const count=document.querySelector("#bulk-photos-selected-count");if(count)count.textContent=bulkPhotoSelection.size+" selecionado(s)";
}
function bulkPhotoCard(pet){
 const card=node("article","bulk-photo-card");card.dataset.petId=String(pet.id);
 const top=node("div","bulk-photo-card-top");
 const check=document.createElement("input");check.type="checkbox";check.checked=bulkPhotoSelection.has(String(pet.id));check.setAttribute("aria-label","Selecionar "+pet.name);
 check.addEventListener("change",()=>{if(check.checked)bulkPhotoSelection.add(String(pet.id));else bulkPhotoSelection.delete(String(pet.id));updateBulkPhotoCount();});
 top.append(check,node("strong","",pet.name),node("small","",pet.variation||"Normal"));card.append(top);
 const img=node("img","bulk-photo-image");img.alt=pet.name;img.src=pet.image_url||"";if(!pet.image_url)img.hidden=true;img.addEventListener("error",()=>img.hidden=true);card.append(img);
 const drop=node("label","bulk-photo-replace","Trocar foto deste pet");const input=document.createElement("input");input.type="file";input.accept="image/*";input.hidden=true;
 input.addEventListener("change",()=>{const file=input.files?.[0];if(file)replaceBulkPetPhoto(pet,file,card);input.value="";});
 drop.append(input);card.append(drop);
 card.addEventListener("dragover",event=>{event.preventDefault();card.classList.add("is-drop-target");});
 card.addEventListener("dragleave",()=>card.classList.remove("is-drop-target"));
 card.addEventListener("drop",event=>{event.preventDefault();card.classList.remove("is-drop-target");const files=[...(event.dataTransfer?.files||[])].filter(file=>file.type.startsWith("image/"));if(files.length)replaceBulkPetPhoto(pet,files[0],card);});
 return card;
}
function renderBulkPhotos(){
 if(!bulkPhotosGrid)return;
 const term=bulkPhotoNorm(document.querySelector("#bulk-photos-search")?.value||"");
 const showDuplicates=document.querySelector("#bulk-photos-show-duplicates")?.checked;
 let rows=bulkPhotoItems.filter(p=>inventoryCategory(p)==="pet"&&!p.approval_pending&&!p.approval_excluded&&(!term||bulkPhotoNorm(p.name).includes(term)));
 if(showDuplicates){
  const groups=new Map();
  rows.forEach(p=>{const key=bulkPhotoNorm(p.name)+"|"+String(p.image_url||"").trim();if(!p.image_url)return;groups.set(key,[...(groups.get(key)||[]),p]);});
  const repeatedIds=new Set([...groups.values()].filter(group=>group.length>1).flat().map(p=>String(p.id)));
  rows=rows.filter(p=>repeatedIds.has(String(p.id)));
 }
 bulkPhotosGrid.replaceChildren();
 const selectAll=document.querySelector("#bulk-photos-select-visible");
 if(selectAll){selectAll.checked=rows.length>0&&rows.every(p=>bulkPhotoSelection.has(String(p.id)));selectAll.indeterminate=rows.some(p=>bulkPhotoSelection.has(String(p.id)))&&!selectAll.checked;}
 updateBulkPhotoCount();
 if(!rows.length){bulkPhotosGrid.append(node("p","notice",showDuplicates?"Não encontrei grupos com mesmo nome e mesma foto.":"Nenhum pet encontrado."));return;}
 rows.forEach(p=>bulkPhotosGrid.append(bulkPhotoCard(p)));
}
async function loadBulkPhotoItems(){
 if(!bulkPhotosStatus)return;
 bulkPhotosStatus.textContent="Atualizando lista de pets...";
 const {data,error}=await supabase.from("pets").select("*").eq("archived",false).order("name");
 if(error){bulkPhotosStatus.textContent="Erro ao carregar pets: "+error.message;return;}
 bulkPhotoItems=data||[];renderBulkPhotos();bulkPhotosStatus.textContent=bulkPhotoItems.filter(p=>inventoryCategory(p)==="pet").length+" pets disponíveis para revisão. As trocas ficam como rascunho até você publicar.";
}
async function replaceBulkPetPhoto(pet,file,card){
 if(!currentUser||!file?.type?.startsWith("image/"))return;
 const button=card.querySelector(".bulk-photo-replace");button.textContent="Enviando foto...";button.classList.add("is-uploading");
 try{
  const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
  const image_path=currentUser.id+"/"+crypto.randomUUID()+"."+ext;
  const {error:uploadError}=await supabase.storage.from("pet-images").upload(image_path,file,{upsert:false,contentType:file.type});
  if(uploadError)throw uploadError;
  const image_url=supabase.storage.from("pet-images").getPublicUrl(image_path).data.publicUrl;
  const {error:updateError}=await supabase.from("pets").update({image_path,image_url}).eq("id",pet.id);
  if(updateError)throw updateError;
  pet.image_path=image_path;pet.image_url=image_url;
  const img=card.querySelector(".bulk-photo-image");img.src=image_url;img.hidden=false;
  bulkPhotosStatus.textContent="Foto atualizada para "+pet.name+". Rascunho salvo; publique quando terminar a revisão.";
 }catch(error){bulkPhotosStatus.textContent="Não consegui trocar a foto de "+pet.name+": "+error.message;}
 finally{button.textContent="Trocar foto deste pet";button.classList.remove("is-uploading");}
}
async function mapBulkPhotoFiles(fileList){
 const files=[...fileList].filter(f=>f.type.startsWith("image/"));
 if(!files.length)return;
 const searchBox=document.querySelector("#bulk-photos-search");if(searchBox)searchBox.value="";const duplicateToggle=document.querySelector("#bulk-photos-show-duplicates");if(duplicateToggle)duplicateToggle.checked=false;renderBulkPhotos();
 const selected=bulkPhotoItems.filter(p=>bulkPhotoSelection.has(String(p.id)));
 if(!selected.length){bulkPhotosStatus.textContent="Marque os pets que deseja atualizar antes de importar várias fotos.";return;}
 const byName=new Map();
 selected.forEach(p=>{const key=bulkPhotoNorm(p.name);byName.set(key,[...(byName.get(key)||[]),p]);});
 const assignments=[],unmatched=[],ambiguous=[];
 files.forEach(file=>{
  const stem=file.name.replace(/\.[^.]+$/,""),key=bulkPhotoNorm(stem),matches=byName.get(key)||[];
  if(matches.length===1)assignments.push({file,pet:matches[0]});
  else if(matches.length>1)ambiguous.push(file.name);
  else unmatched.push(file.name);
 });
 if(!assignments.length){bulkPhotosStatus.textContent="Nenhuma foto pôde ser associada com segurança. Renomeie os arquivos com o nome exato de cada pet; não alterei nenhuma foto.";return;}
 const preview=assignments.map(a=>a.file.name+" → "+a.pet.name);
 const extra=[ambiguous.length?"Arquivos com nome de pet repetido (não aplicados): "+ambiguous.join(", "):"",unmatched.length?"Sem correspondência (não aplicados): "+unmatched.join(", "):""].filter(Boolean).join("\n\n");
 if(!confirm("Confira o encaixe das fotos antes de continuar:\n\n"+preview.join("\n")+(extra?"\n\n"+extra:"")+"\n\nSó as correspondências únicas serão atualizadas. Continuar?"))return;
 let done=0;
 for(const assignment of assignments){
  const card=[...bulkPhotosGrid.querySelectorAll(".bulk-photo-card")].find(el=>el.dataset.petId===String(assignment.pet.id));
  if(card){await replaceBulkPetPhoto(assignment.pet,assignment.file,card);done++;}
 }
 bulkPhotosStatus.textContent=done+" foto(s) processada(s). Confira a grade e use Salvar e publicar quando estiver tudo certo.";
}
document.querySelector("#show-photos-button")?.addEventListener("click",()=>{showBulkPhotos();loadBulkPhotoItems();});
document.querySelector("#bulk-photos-refresh")?.addEventListener("click",loadBulkPhotoItems);
document.querySelector("#bulk-photos-search")?.addEventListener("input",renderBulkPhotos);
document.querySelector("#bulk-photos-show-duplicates")?.addEventListener("change",renderBulkPhotos);
document.querySelector("#bulk-photos-select-visible")?.addEventListener("change",event=>{
 const term=bulkPhotoNorm(document.querySelector("#bulk-photos-search")?.value||"");
 const showDuplicates=document.querySelector("#bulk-photos-show-duplicates")?.checked;
 let rows=bulkPhotoItems.filter(p=>inventoryCategory(p)==="pet"&&!p.approval_pending&&!p.approval_excluded&&(!term||bulkPhotoNorm(p.name).includes(term)));
 if(showDuplicates){const groups=new Map();rows.forEach(p=>{if(!p.image_url)return;const key=bulkPhotoNorm(p.name)+"|"+String(p.image_url).trim();groups.set(key,[...(groups.get(key)||[]),p]);});const ids=new Set([...groups.values()].filter(g=>g.length>1).flat().map(p=>String(p.id)));rows=rows.filter(p=>ids.has(String(p.id)));}
 rows.forEach(p=>event.target.checked?bulkPhotoSelection.add(String(p.id)):bulkPhotoSelection.delete(String(p.id)));renderBulkPhotos();
});
const bulkPhotoDrop=document.querySelector("#bulk-photos-drop");
bulkPhotoDrop?.addEventListener("dragover",event=>{event.preventDefault();bulkPhotoDrop.classList.add("is-drop-target");});
bulkPhotoDrop?.addEventListener("dragleave",()=>bulkPhotoDrop.classList.remove("is-drop-target"));
bulkPhotoDrop?.addEventListener("drop",event=>{event.preventDefault();bulkPhotoDrop.classList.remove("is-drop-target");mapBulkPhotoFiles(event.dataTransfer?.files||[]);});
document.querySelector("#bulk-photos-files")?.addEventListener("change",event=>{mapBulkPhotoFiles(event.target.files||[]);event.target.value="";});
document.querySelector("#show-collages-button")?.addEventListener("click",()=>{if(bulkPhotosView)bulkPhotosView.hidden=true;});
document.querySelector("#show-crop-inventory-button")?.addEventListener("click",()=>{if(bulkPhotosView)bulkPhotosView.hidden=true;});

document.querySelector("#muse-review-select-all")?.addEventListener("change",event=>{
 const check=event.target.checked;
 museReviewGrid?.querySelectorAll(".muse-review-card").forEach(card=>{const box=card.querySelector(".muse-review-select input");if(box){box.checked=check;box.dispatchEvent(new Event("change"));}});
});
document.querySelector("#muse-approve-selected")?.addEventListener("click",approveSelectedMuseSuggestions);
