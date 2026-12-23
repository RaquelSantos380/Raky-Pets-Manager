import { supabase } from "./supabaseClient.js";

const button=document.querySelector("#muse-workspace-button");
const section=document.querySelector("#muse-workspace");
if(!button||!section)return;
const grid=section.querySelector("#muse-items");
const search=section.querySelector("#muse-search");
const status=section.querySelector("#muse-status");
const stageAll=section.querySelector("#muse-save-approved");
const refresh=section.querySelector("#muse-refresh");
const workTab=section.querySelector("#muse-work-tab");
const reviewTab=section.querySelector("#muse-review-tab");
const workView=section.querySelector("#muse-work-view");
const reviewView=section.querySelector("#muse-review-view");
const reviewGrid=section.querySelector("#muse-review-items");
const reviewStatus=section.querySelector("#muse-review-status");
const referenceSearch=section.querySelector("#muse-reference-search");
const referenceGrid=section.querySelector("#muse-reference-items");
const referenceStatus=section.querySelector("#muse-reference-status");
let rows=[];
let referenceRows=[];
const drafts=new Map();
const rejected=new Set();
const categoryCodes={pet:"",clothing:"P",sticker:"G",toy:"B",vehicle:"V",food:"C",stroller:"S"};
const categoryNames={pet:"Pet",clothing:"Roupa",sticker:"Figurinha",toy:"Brinquedo",vehicle:"Veículo",food:"Comida",stroller:"Carrinho"};
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const money=v=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(v||0));
function categoryOf(item){const v=String(item.variation||"").trim().toUpperCase();return ({P:"clothing",G:"sticker",B:"toy",V:"vehicle",C:"food",S:"stroller"})[v]||"pet";}
function draftFor(item){return drafts.get(String(item.id))||{name:item.name||"",variation:item.variation==="Normal"?"":(item.variation||""),price:String(item.price??""),quantity:String(item.quantity??0),category:categoryOf(item),file:null,included:false};}
function inputField(labelText,value,type="text"){const label=el("label","muse-field",labelText);const input=document.createElement("input");input.type=type;input.value=value??"";label.append(input);return {label,input};}
function updateStageButton(){const count=[...drafts.values()].filter(d=>d.included).length;stageAll.textContent="Enviar "+count+" alteração(ões) para revisão";stageAll.disabled=count===0;}
function render(){
 const term=(search.value||"").trim().toLocaleLowerCase("pt-BR");
 const filtered=rows.filter(p=>!rejected.has(String(p.id))&&String(p.name||"").toLocaleLowerCase("pt-BR").includes(term));
 grid.replaceChildren();
 if(!filtered.length){grid.append(el("p","notice","Nenhum item pré-aprovado encontrado."));updateStageButton();return;}
 for(const item of filtered){
  const id=String(item.id),d=draftFor(item),card=el("article","muse-card");card.dataset.petId=id;
  const head=el("div","muse-card-head"),image=el("img","muse-image");image.src=d.file?URL.createObjectURL(d.file):(item.image_url||"");image.alt=item.name||"Item";head.append(image);
  const title=el("div","muse-card-title");title.append(el("strong","",item.name||"Sem nome"),el("small","",categoryNames[categoryOf(item)]+" · "+money(item.price)));head.append(title);
  const reject=el("button","muse-reject","×");reject.type="button";reject.title="Retirar este item da lista de trabalho";reject.setAttribute("aria-label","Retirar "+item.name+" da lista de trabalho");reject.addEventListener("click",()=>{rejected.add(id);drafts.delete(id);render();});head.append(reject);card.append(head);
  const category=inputField("Categoria","");const select=document.createElement("select");Object.entries(categoryNames).forEach(([value,label])=>{const o=document.createElement("option");o.value=value;o.textContent=label;select.append(o);});select.value=d.category;category.label.replaceChildren(document.createTextNode("Categoria"),select);card.append(category.label);
  const name=inputField("Nome",d.name);const variation=inputField("Variação (ex.: NFR, MR, R; vazio = Normal)",d.variation);
  const price=inputField("Preço (R$)",d.price,"number");price.input.step="0.01";price.input.min="0";
  const quantity=inputField("Quantidade",d.quantity,"number");quantity.input.step="1";quantity.input.min="0";
  const photo=el("label","muse-field","Nova foto (opcional)");const file=document.createElement("input");file.type="file";file.accept="image/*";photo.append(file);
  const fields=el("div","muse-fields");[name.label,variation.label,price.label,quantity.label,photo].forEach(n=>fields.append(n));card.append(fields);
  const include=el("label","muse-approve");const check=document.createElement("input");check.type="checkbox";check.checked=Boolean(d.included);include.append(check,el("span","","Incluir esta sugestão na revisão"));card.append(include);
  const update=()=>{const next={name:name.input.value.trim(),variation:select.value==="pet"?variation.input.value.trim():"",price:price.input.value,quantity:quantity.input.value,category:select.value,file:file.files?.[0]||d.file,included:check.checked};drafts.set(id,next);updateStageButton();};
  [name.input,variation.input,price.input,quantity.input,select,check,file].forEach(n=>n.addEventListener("change",update));
  [name.input,variation.input,price.input,quantity.input].forEach(n=>n.addEventListener("input",update));
  select.addEventListener("change",()=>{variation.input.disabled=select.value!=="pet";update();});
  variation.input.disabled=select.value!=="pet";
  file.addEventListener("change",()=>{if(file.files?.[0]){image.src=URL.createObjectURL(file.files[0]);update();}});
  grid.append(card);
 }
 updateStageButton();
}
async function isAdmin(){
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return null;
 const {data:admin,error}=await supabase.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle();
 return error||!admin?null:user;
}
async function load(){
 status.textContent="Iniciando carregamento dos itens pré-aprovados...";
 const user=await isAdmin();
 if(!user){status.textContent="Acesso não autorizado. Entre no painel administrativo.";return;}
 status.textContent="Carregando somente os itens da pré-aprovação...";
 const {data,error}=await supabase.from("pets").select("*").eq("archived",false).eq("approval_pending",true).eq("approval_excluded",false).order("name");
 if(error){status.textContent="Não consegui carregar a pré-aprovação: "+error.message;return;}
 rows=data||[];drafts.clear();rejected.clear();render();
 status.textContent=rows.length+" item(ns) da pré-aprovação disponíveis para a Muse. Itens já publicados ficam fora da edição.";
 await loadReferenceCatalog();
 await loadSuggestionsCount();
}
async function loadReferenceCatalog(){
 if(!referenceGrid)return;
 referenceStatus.textContent="Carregando catálogo publicado para consulta...";
 const {data,error}=await supabase.from("pets").select("id,name,variation,price,quantity,image_url").eq("archived",false).eq("approval_pending",false).eq("approval_excluded",false).order("name");
 if(error){referenceStatus.textContent="Não consegui carregar o catálogo de referência: "+error.message;return;}
 referenceRows=data||[];renderReferenceCatalog();
 referenceStatus.textContent=referenceRows.length+" item(ns) publicados disponíveis somente para consulta. Nenhum deles pode ser editado pela Muse.";
}
function renderReferenceCatalog(){
 if(!referenceGrid)return;
 const term=(referenceSearch?.value||"").trim().toLocaleLowerCase("pt-BR");
 const visible=referenceRows.filter(item=>(String(item.name||"")+" "+String(item.variation||"")).toLocaleLowerCase("pt-BR").includes(term));
 referenceGrid.replaceChildren();
 if(!visible.length){referenceGrid.append(el("p","notice","Nenhum item encontrado no catálogo publicado."));return;}
 visible.forEach(item=>{
  const card=el("article","muse-reference-card");
  if(item.image_url){const img=el("img","muse-reference-image");img.src=item.image_url;img.alt=item.name||"Item publicado";card.append(img);}
  const title=el("strong","",item.name||"Sem nome");
  card.append(title,el("small","",String(item.variation||"Normal")+" · "+money(item.price)+" · Qtd. "+Number(item.quantity||0)));
  referenceGrid.append(card);
 });
}
async function loadSuggestionsCount(){
 const {count,error}=await supabase.from("muse_change_suggestions").select("id",{count:"exact",head:true}).eq("status","pending");
 if(!error&&reviewTab)reviewTab.textContent="O que a Muse alterou ("+(count||0)+")";
}
function showWork(){workView.hidden=false;reviewView.hidden=true;workTab.classList.add("active");reviewTab.classList.remove("active");}
function showReview(){workView.hidden=true;reviewView.hidden=false;workTab.classList.remove("active");reviewTab.classList.add("active");loadSuggestions();}
async function uploadProposedPhoto(file,userId){
 if(!file)return null;
 if(!file.type.startsWith("image/"))throw new Error("Arquivo de foto inválido.");
 const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
 const path=userId+"/"+crypto.randomUUID()+"."+ext;
 const {error}=await supabase.storage.from("pet-images").upload(path,file,{upsert:false,contentType:file.type});
 if(error)throw error;
 return {image_path:path,image_url:supabase.storage.from("pet-images").getPublicUrl(path).data.publicUrl};
}
stageAll.addEventListener("click",async()=>{
 const user=await isAdmin();if(!user)return;
 const pending=rows.filter(p=>drafts.get(String(p.id))?.included&&!rejected.has(String(p.id)));
 if(!pending.length)return;
 stageAll.disabled=true;status.textContent="Preparando sugestões para sua revisão...";let saved=0;const failed=[];
 for(const item of pending){
  const d=drafts.get(String(item.id));
  try{
   const price=Number(String(d.price).replace(",",".")),quantity=Number(d.quantity);
   if(!d.name||!Number.isFinite(price)||price<0||!Number.isInteger(quantity)||quantity<0)throw new Error("Confira nome, preço e quantidade.");
   const photo=await uploadProposedPhoto(d.file,user.id);
   const variation=d.category==="pet"?(d.variation||"Normal"):categoryCodes[d.category];
   const proposed={name:d.name,variation,price,quantity,...(photo||{})};
   const original={name:item.name,variation:item.variation,price:item.price,quantity:item.quantity,image_path:item.image_path||null,image_url:item.image_url||null};
   const {error}=await supabase.from("muse_change_suggestions").insert({pet_id:item.id,proposed_data:proposed,original_data:original,created_by:user.id});
   if(error)throw error;
   drafts.delete(String(item.id));saved++;
  }catch(error){failed.push(item.name+": "+error.message);}
 }
 render();await loadSuggestionsCount();
 status.textContent=saved+" sugestão(ões) enviadas para “O que a Muse alterou”. Nenhum produto foi modificado. "+(failed.length?"Falhas: "+failed.join(" · "):"");
});
async function loadSuggestions(){
 reviewStatus.textContent="Carregando sugestões...";
 const {data,error}=await supabase.from("muse_change_suggestions").select("*,pets(name,variation,price,quantity,image_url)").order("created_at",{ascending:false});
 if(error){reviewStatus.textContent="Erro ao carregar sugestões: "+error.message;return;}
 reviewGrid.replaceChildren();
 const list=data||[];
 const pending=list.filter(s=>s.status==="pending");
 if(!list.length)reviewGrid.append(el("p","notice","A Muse ainda não enviou alterações."));
 for(const suggestion of list){
  const card=el("article","muse-review-card");
  const title=el("div","muse-review-title");title.append(el("strong","",suggestion.pets?.name||"Item removido"),el("small","",new Date(suggestion.created_at).toLocaleString("pt-BR")+" · "+(suggestion.status==="pending"?"Aguardando sua revisão":suggestion.status==="approved"?"Aprovada":"Reprovada")));card.append(title);
  const data=suggestion.proposed_data||{},old=suggestion.original_data||{};
  const comparison=el("div","muse-comparison");
  [["Nome",old.name,data.name],["Categoria/variação",old.variation,data.variation],["Preço",money(old.price),money(data.price)],["Quantidade",old.quantity,data.quantity],["Foto",old.image_url?"Foto atual":"Sem foto",data.image_url?"Nova foto":"Mantida"]].forEach(([label,before,after])=>{const row=el("div","muse-diff-row");row.append(el("span","",label),el("span","",String(before??"—")),el("strong","",String(after??"—")));comparison.append(row);});
  const photoBox=el("div","muse-photo-comparison");
  const currentPhoto=old.image_url||suggestion.pets?.image_url||"";
  const proposedPhoto=data.image_url||currentPhoto;
  const addPhoto=(labelText,url,altText)=>{
   const wrap=el("div","muse-photo-option");wrap.append(el("strong","",labelText));
   if(url){const img=el("img","muse-review-image");img.src=url;img.alt=altText;img.loading="lazy";wrap.append(img);}
   else wrap.append(el("div","muse-no-photo","Sem foto disponível"));
   photoBox.append(wrap);
  };
  addPhoto("Foto atual",currentPhoto,"Foto atual de "+(suggestion.pets?.name||old.name||"item"));
  addPhoto(data.image_url?"Foto proposta":"Foto mantida",proposedPhoto,"Foto proposta de "+(data.name||old.name||"item"));
  card.append(photoBox,comparison);
  if(suggestion.status==="pending"){
   const actions=el("div","muse-review-actions");
   const approve=el("button","","Aprovar alteração");approve.type="button";approve.addEventListener("click",()=>reviewSuggestion(suggestion,true,approve));
   const reject=el("button","button-secondary","Reprovar");reject.type="button";reject.addEventListener("click",()=>reviewSuggestion(suggestion,false,reject));
   const remove=el("button","muse-reject","×");remove.type="button";remove.title="Descartar sugestão";remove.addEventListener("click",()=>reviewSuggestion(suggestion,false,remove));
   actions.append(approve,reject,remove);card.append(actions);
  }
  reviewGrid.append(card);
 }
 reviewStatus.textContent=pending.length+" sugestão(ões) aguardando sua decisão. Aprovar uma sugestão altera somente o item correspondente na pré-aprovação; não publica no site.";
 await loadSuggestionsCount();
}
async function reviewSuggestion(suggestion,approve,buttonEl){
 buttonEl.disabled=true;
 try{
  if(approve){
   const p=suggestion.proposed_data||{};
   const {data:updated,error}=await supabase.from("pets").update({name:p.name,variation:p.variation,price:p.price,quantity:p.quantity,...(p.image_path?{image_path:p.image_path,image_url:p.image_url}:{})}).eq("id",suggestion.pet_id).eq("approval_pending",true).eq("approval_excluded",false).eq("archived",false).select("id").maybeSingle();
   if(error)throw error;
   if(!updated)throw new Error("Este item não está mais na pré-aprovação. A sugestão não foi aplicada.");
  }
  const {error:reviewError}=await supabase.from("muse_change_suggestions").update({status:approve?"approved":"rejected",reviewed_at:new Date().toISOString()}).eq("id",suggestion.id).eq("status","pending");
  if(reviewError)throw reviewError;
  await loadSuggestions();
  status.textContent=approve?"Alteração aprovada e aplicada somente ao item pré-aprovado. Ele continua aguardando sua aprovação para publicação.":"Sugestão reprovada; o item original permaneceu intacto.";
 }catch(error){buttonEl.disabled=false;reviewStatus.textContent="Não consegui concluir: "+error.message;}
}
document.querySelector(".admin-tabs")?.addEventListener("click",event=>{if(event.target!==button&&!button.contains(event.target))section.hidden=true;});
let museLoading=false;async function openMuseWorkspace(){section.hidden=false;const ids=["#inventory-view","#preapproval-view","#varieties-view","#bulk-photos-view","#orders-view","#collages-view"];ids.forEach(id=>{const node=document.querySelector(id);if(node)node.hidden=true;});showWork();section.scrollIntoView({behavior:"smooth",block:"start"});if(museLoading)return;museLoading=true;try{await load();}catch(error){status.textContent="Erro ao carregar a área da Muse: "+(error?.message||String(error));}finally{museLoading=false;}}section.addEventListener("raky-muse-open",openMuseWorkspace);
refresh.addEventListener("click",load);
search.addEventListener("input",render);
referenceSearch?.addEventListener("input",renderReferenceCatalog);
workTab.addEventListener("click",showWork);
reviewTab.addEventListener("click",showReview);
