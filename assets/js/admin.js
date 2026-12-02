import { supabase, isSupabaseConfigured } from "./supabaseClient.js";

const loginView=document.querySelector("#login-view"), dashboardView=document.querySelector("#dashboard-view");
const form=document.querySelector("#login-form"), message=document.querySelector("#login-message");
const status=document.querySelector("#admin-status"), logoutButton=document.querySelector("#logout-button");
const grid=document.querySelector("#admin-pet-grid"), search=document.querySelector("#admin-search");
const addButton=document.querySelector("#add-pet-button"), publishButton=document.querySelector("#publish-button");
let currentUser=null, pets=[];

function showLogin(text=""){dashboardView.hidden=true;loginView.hidden=false;message.textContent=text;}
function showDashboard(){loginView.hidden=true;dashboardView.hidden=false;status.textContent="Conectado. Alterações salvas como rascunho só aparecem no catálogo depois da publicação.";}
async function verifyAdmin(user){
 const {data,error}=await supabase.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle();
 if(error)throw error;return Boolean(data);
}
async function enterIfAdmin(user){
 if(!await verifyAdmin(user)){await supabase.auth.signOut();showLogin("Sua conta não está autorizada como administradora.");return false;}
 currentUser=user;showDashboard();await loadPets();return true;
}
function node(tag,cls="",value=""){const n=document.createElement(tag);if(cls)n.className=cls;if(value)n.textContent=value;return n;}
function brl(v){return new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(v||0));}
async function loadPets(){
 status.textContent="Carregando inventário...";
 const {data,error}=await supabase.from("pets").select("*").eq("archived",false).order("name");
 if(error){status.textContent="Erro ao carregar: "+error.message;return;}
 pets=data||[];renderPets();
 status.textContent=pets.length?pets.length+" pet(s) no inventário.":"Inventário vazio. Adicione seu primeiro pet.";
}
function renderPets(){
 const term=search.value.trim().toLocaleLowerCase("pt-BR");
 const rows=pets.filter(p=>(p.name+" "+p.variation).toLocaleLowerCase("pt-BR").includes(term));
 grid.replaceChildren();
 if(!rows.length){grid.append(node("div","notice",pets.length?"Nenhum pet encontrado.":"Seu inventário está vazio. Toque em Adicionar pet para começar."));return;}
 for(const pet of rows){
  const card=node("article","admin-pet-card"), info=node("div","admin-pet-info");
  const img=node("img","admin-pet-image");img.alt=pet.name;img.src=pet.image_url||"";if(!pet.image_url)img.hidden=true;
  img.addEventListener("error",()=>img.hidden=true);
  info.append(node("h2","",pet.name),node("p","muted",pet.variation||"Normal"),node("p","admin-pet-details",brl(pet.price)+" · Estoque: "+pet.quantity),node("span",Number(pet.quantity)>0?"stock-ok":"stock-empty",Number(pet.quantity)>0?"Disponível":"Esgotado"));
  const edit=node("button","button-secondary","Editar");edit.type="button";edit.addEventListener("click",()=>openEditor(pet));info.append(edit);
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
function openEditor(pet=null){
 closeEditor();
 const overlay=node("div","editor-overlay");overlay.id="pet-editor";
 const panel=node("section","editor-panel");panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");
 panel.append(node("p","eyebrow","INVENTÁRIO"),node("h2","",pet?"Editar pet":"Adicionar pet"));
 const editor=document.createElement("form");editor.className="pet-editor-form";
 const name=addField(editor,"Nome do pet","name",pet?.name||"");
 const variation=addField(editor,"Variação (Normal, N, NR, NF, NFR, MFR...)","variation",pet?.variation||"Normal");
 const price=addField(editor,"Preço em reais (ex.: 38,99)","price",pet?String(pet.price).replace(".",","):"");
 const quantity=addField(editor,"Quantidade em estoque","quantity",pet?String(pet.quantity):"1","number");
 const imageLabel=node("label","","Foto do pet"),file=document.createElement("input");file.type="file";file.accept="image/*";imageLabel.append(file);editor.append(imageLabel);
 if(pet?.image_url){const preview=node("img","editor-preview");preview.src=pet.image_url;preview.alt="Foto atual";editor.append(preview);}
 const hint=node("p","muted",pet?"A foto atual será mantida se você não escolher outra.":"Escolha uma foto para o pet.");
 const actions=node("div","editor-actions"),cancel=node("button","button-secondary","Cancelar"),save=node("button","","Salvar rascunho");
 cancel.type="button";save.type="submit";cancel.addEventListener("click",closeEditor);actions.append(cancel,save);editor.append(hint,actions);
 editor.addEventListener("submit",async e=>{
  e.preventDefault();
  const nm=name.value.trim(),vr=variation.value.trim()||"Normal";
  const pr=Number(price.value.trim().replace(/\s/g,"").replace(",","."));
  const qt=Number(quantity.value);
  if(!nm||!Number.isFinite(pr)||pr<0||!Number.isInteger(qt)||qt<0){hint.textContent="Confira nome, preço e quantidade. Use preço válido e quantidade inteira a partir de zero.";return;}
  save.disabled=true;cancel.disabled=true;hint.textContent="Salvando rascunho...";
  try{
   let image_path=pet?.image_path||null,image_url=pet?.image_url||null;
   if(file.files[0]){
    const f=file.files[0];if(!f.type.startsWith("image/"))throw new Error("Selecione um arquivo de imagem.");
    const ext=(f.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
    image_path=currentUser.id+"/"+crypto.randomUUID()+"."+ext;
    const {error:upErr}=await supabase.storage.from("pet-images").upload(image_path,f,{upsert:false,contentType:f.type});
    if(upErr)throw upErr;
    image_url=supabase.storage.from("pet-images").getPublicUrl(image_path).data.publicUrl;
   }
   const record={name:nm,variation:vr,price:pr,quantity:qt,image_path,image_url,archived:false};
   const result=pet?await supabase.from("pets").update(record).eq("id",pet.id):await supabase.from("pets").insert({...record,created_by:currentUser.id});
   if(result.error)throw result.error;
   closeEditor();await loadPets();status.textContent="Rascunho salvo! O catálogo público ainda não mudou.";
  }catch(err){hint.textContent="Erro ao salvar: "+err.message;save.disabled=false;cancel.disabled=false;}
 });
 panel.append(editor);overlay.append(panel);overlay.addEventListener("click",e=>{if(e.target===overlay)closeEditor();});
 document.body.append(overlay);name.focus();
}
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
addButton.addEventListener("click",()=>openEditor());
publishButton.addEventListener("click",publish);
search.addEventListener("input",renderPets);
