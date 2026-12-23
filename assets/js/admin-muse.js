import { supabase } from "./supabaseClient.js";

const button=document.querySelector("#muse-workspace-button");
const section=document.querySelector("#muse-workspace");
if(!button||!section)return;
const grid=section.querySelector("#muse-items");
const search=section.querySelector("#muse-search");
const status=section.querySelector("#muse-status");
const saveAll=section.querySelector("#muse-save-approved");
const refresh=section.querySelector("#muse-refresh");
let rows=[];
const drafts=new Map();
const rejected=new Set();
const categoryCodes={pet:"",clothing:"P",sticker:"G",toy:"B",vehicle:"V",food:"C",stroller:"S"};
const categoryNames={pet:"Pet",clothing:"Roupa",sticker:"Figurinha",toy:"Brinquedo",vehicle:"Veículo",food:"Comida",stroller:"Carrinho"};
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const money=v=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(v||0));
function categoryOf(item){const v=String(item.variation||"").trim().toUpperCase();return ({P:"clothing",G:"sticker",B:"toy",V:"vehicle",C:"food",S:"stroller"})[v]||"pet";}
function draftFor(item){return drafts.get(String(item.id))||{name:item.name||"",variation:item.variation==="Normal"?"":(item.variation||""),price:String(item.price??""),quantity:String(item.quantity??0),category:categoryOf(item),file:null,approved:false};}
function inputField(labelText,value,type="text"){const label=el("label","muse-field",labelText);const input=document.createElement("input");input.type=type;input.value=value??"";label.append(input);return {label,input};}
function render(){
 const term=(search.value||"").trim().toLocaleLowerCase("pt-BR");
 const filtered=rows.filter(p=>!rejected.has(String(p.id))&&String(p.name||"").toLocaleLowerCase("pt-BR").includes(term));
 grid.replaceChildren();
 if(!filtered.length){grid.append(el("p","notice","Nenhum item encontrado."));return;}
 for(const item of filtered){
  const id=String(item.id),d=draftFor(item),card=el("article","muse-card");card.dataset.petId=id;
  const head=el("div","muse-card-head"),image=el("img","muse-image");image.src=d.file?URL.createObjectURL(d.file):(item.image_url||"");image.alt=item.name||"Item";head.append(image);
  const title=el("div","muse-card-title");title.append(el("strong","",item.name||"Sem nome"),el("small","",categoryNames[categoryOf(item)]+" · "+money(item.price)));head.append(title);
  const reject=el("button","muse-reject","×");reject.type="button";reject.title="Descartar esta sugestão";reject.setAttribute("aria-label","Descartar "+item.name);reject.addEventListener("click",()=>{rejected.add(id);drafts.delete(id);render();});
  head.append(reject);card.append(head);
  const category=inputField("Categoria","");const select=document.createElement("select");Object.entries(categoryNames).forEach(([value,label])=>{const o=document.createElement("option");o.value=value;o.textContent=label;select.append(o);});select.value=d.category;category.label.replaceChildren(document.createTextNode("Categoria"),select);card.append(category.label);
  const name=inputField("Nome",d.name);const variation=inputField("Variação (ex.: NFR, MR, R; vazio = Normal)",d.variation);
  const price=inputField("Preço (R$)",d.price,"number");price.input.step="0.01";price.input.min="0";
  const quantity=inputField("Quantidade",d.quantity,"number");quantity.input.step="1";quantity.input.min="0";
  const photo=el("label","muse-field","Nova foto (opcional)");const file=document.createElement("input");file.type="file";file.accept="image/*";photo.append(file);
  const fields=el("div","muse-fields");[name.label,variation.label,price.label,quantity.label,photo].forEach(n=>fields.append(n));card.append(fields);
  const approve=el("label","muse-approve");const check=document.createElement("input");check.type="checkbox";check.checked=Boolean(d.approved);approve.append(check,el("span","","Aprovar esta alteração"));card.append(approve);
  const update=()=>{const next={name:name.input.value.trim(),variation:select.value==="pet"?variation.input.value.trim():"",price:price.input.value,quantity:quantity.input.value,category:select.value,file:file.files?.[0]||d.file,approved:check.checked};if(next.category!=="pet")next.variation=categoryCodes[next.category];drafts.set(id,next);};
  [name.input,variation.input,price.input,quantity.input,select,check,file].forEach(n=>n.addEventListener("change",update));
  [name.input,variation.input,price.input,quantity.input].forEach(n=>n.addEventListener("input",update));
  select.addEventListener("change",()=>{variation.input.disabled=select.value!=="pet";update();});
  variation.input.disabled=select.value!=="pet";
  file.addEventListener("change",()=>{if(file.files?.[0]){image.src=URL.createObjectURL(file.files[0]);update();}});
  grid.append(card);
 }
 const approved=[...drafts.values()].filter(d=>d.approved).length;
 saveAll.textContent="Salvar "+approved+" alteração(ões) aprovadas";
 saveAll.disabled=approved===0;
}
async function load(){
 status.textContent="Verificando acesso administrativo...";
 const {data:{user}}=await supabase.auth.getUser();
 if(!user){status.textContent="Entre no painel administrativo primeiro.";return;}
 const {data:admin,error:adminError}=await supabase.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle();
 if(adminError||!admin){status.textContent="Acesso não autorizado.";return;}
 status.textContent="Carregando itens do estoque...";
 const {data,error}=await supabase.from("pets").select("*").eq("archived",false).eq("approval_excluded",false).order("name");
 if(error){status.textContent="Não consegui carregar os itens: "+error.message;return;}
 rows=data||[];drafts.clear();rejected.clear();render();status.textContent=rows.length+" item(ns) disponíveis para revisão. Nada foi alterado ainda.";
}
button.addEventListener("click",async()=>{section.hidden=false;document.querySelector("#inventory-view").hidden=true;document.querySelector("#preapproval-view").hidden=true;document.querySelector("#varieties-view").hidden=true;document.querySelector("#bulk-photos-view").hidden=true;document.querySelector("#orders-view").hidden=true;document.querySelector("#collages-view").hidden=true;await load();section.scrollIntoView({behavior:"smooth",block:"start"});});
refresh.addEventListener("click",load);
search.addEventListener("input",render);
saveAll.addEventListener("click",async()=>{
 const pending=rows.filter(p=>{const d=drafts.get(String(p.id));return d?.approved&&!rejected.has(String(p.id));});
 if(!pending.length)return;
 saveAll.disabled=true;status.textContent="Salvando alterações aprovadas...";
 let saved=0,failed=[];
 for(const item of pending){
  const d=drafts.get(String(item.id));
  try{
   const price=Number(String(d.price).replace(",","."));
   const quantity=Number(d.quantity);
   if(!d.name||!Number.isFinite(price)||price<0||!Number.isInteger(quantity)||quantity<0)throw new Error("Confira nome, preço e quantidade.");
   let image_path=item.image_path||null,image_url=item.image_url||null;
   if(d.file){
    if(!d.file.type.startsWith("image/"))throw new Error("Arquivo de foto inválido.");
    const ext=(d.file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
    image_path=(await supabase.auth.getUser()).data.user.id+"/"+crypto.randomUUID()+"."+ext;
    const {error:uploadError}=await supabase.storage.from("pet-images").upload(image_path,d.file,{upsert:false,contentType:d.file.type});
    if(uploadError)throw uploadError;
    image_url=supabase.storage.from("pet-images").getPublicUrl(image_path).data.publicUrl;
   }
   const variation=d.category==="pet"?(d.variation||"Normal"):categoryCodes[d.category];
   const {error}=await supabase.from("pets").update({name:d.name,variation,price,quantity,image_path,image_url}).eq("id",item.id);
   if(error)throw error;
   saved++;drafts.delete(String(item.id));
  }catch(error){failed.push(item.name+": "+error.message);}
 }
 for(const item of pending){
  if(!drafts.has(String(item.id)))continue;
  const d=drafts.get(String(item.id));
  if(!failed.some(message=>message.startsWith((item.name||"")+":"))){
   item.name=d.name;item.variation=d.category==="pet"?(d.variation||"Normal"):categoryCodes[d.category];item.price=Number(String(d.price).replace(",", "."));item.quantity=Number(d.quantity);
   if(d.file){const {data:{user}}=await supabase.auth.getUser();const ext=(d.file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";item.image_path=user.id+"/"+item.id+"-"+Date.now()+"."+ext;item.image_url=supabase.storage.from("pet-images").getPublicUrl(item.image_path).data.publicUrl;}
   drafts.delete(String(item.id));
  }
 }
 render();
 status.textContent=saved+" alteração(ões) salva(s) como rascunho. "+(failed.length?"Confira e tente novamente: "+failed.join(" · "):"Use “Salvar e publicar” no inventário quando quiser atualizar a loja pública.");
});
