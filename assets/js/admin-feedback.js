import { supabase, isSupabaseConfigured } from "./supabaseClient.js";

const nav=document.querySelector(".admin-tabs"),dashboard=document.querySelector("#dashboard-view");
if(nav&&dashboard&&isSupabaseConfigured){
 const tab=document.createElement("button");tab.type="button";tab.className="button-secondary";tab.textContent="💬 Feedback";
 const view=document.createElement("section");view.id="customer-feedback-admin-view";view.hidden=true;
 view.innerHTML='<div class="orders-heading"><div><p class="eyebrow">RELACIONAMENTO</p><h2>💬 Feedback dos clientes</h2></div><button type="button" class="button-secondary feedback-refresh">Atualizar</button></div><div class="notice feedback-admin-status">Carregando feedbacks...</div><section class="admin-orders-list feedback-admin-list"></section>';
 dashboard.append(view);nav.append(tab);
 const status=view.querySelector(".feedback-admin-status"),list=view.querySelector(".feedback-admin-list");
 let active=false;
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const labels={private:"Privado",public:"Avaliação pública",approved:"Publicado",pending:"Aguardando aprovação"};
 function show(){active=true;document.querySelector("#inventory-view").hidden=true;document.querySelector("#orders-view").hidden=true;const other=document.querySelector("#seller-pet-offers-view");if(other)other.hidden=true;const req=document.querySelector("#pet-requests-view");if(req)req.hidden=true;view.hidden=false;load();}
 async function load(){
  if(!active)return;status.textContent="Carregando feedbacks...";list.replaceChildren();
  const {data,error}=await supabase.from("customer_feedback").select("*").order("created_at",{ascending:false});
  if(error){status.textContent="Não foi possível carregar: "+error.message;return;}
  if(!data?.length){status.textContent="Nenhum feedback recebido ainda.";return;}
  status.textContent=data.length+" feedback(s) recebido(s).";
  for(const row of data){
   const card=el("article","admin-order-card feedback-admin-card");
   const top=el("div","order-top");top.append(el("strong","",row.visibility==="private"?"Feedback privado":"Avaliação pública"),el("span","order-date",new Date(row.created_at).toLocaleString("pt-BR")));
   card.append(top);
   card.append(el("p","muted","Cliente: "+(row.anonymous?"Anônimo":row.customer_name)+" · "+(row.visibility==="private"?"Privado":(row.approved?"Publicado":"Aguardando aprovação"))+" · "+(row.rating+"/5 estrelas")));
   if(row.order_id)card.append(el("p","muted","Pedido verificado: "+row.order_id.slice(0,8)));
   card.append(el("p","feedback-admin-message",row.message));
   if(row.proof_path){const {data:file}=await supabase.storage.from("raky-feedback-images").createSignedUrl(row.proof_path,3600);if(file?.signedUrl){const img=el("img","feedback-admin-proof");img.src=file.signedUrl;img.alt="Imagem anexada pelo cliente";card.append(img);}}
   const actions=el("div","feedback-admin-actions");
   if(row.visibility==="public"&&!row.approved){const approve=el("button","","Aprovar e publicar");approve.type="button";approve.addEventListener("click",()=>change(row,{approved:true},approve));actions.append(approve);}
   if(row.visibility==="public"&&row.approved){const hide=el("button","button-secondary","Ocultar avaliação");hide.type="button";hide.addEventListener("click",()=>change(row,{visibility:"private",approved:false},hide));actions.append(hide);}
   const remove=el("button","feedback-delete-button","Excluir feedback");remove.type="button";remove.addEventListener("click",async()=>{if(!confirm("Excluir permanentemente este feedback e sua imagem?"))return;remove.disabled=true; if(row.proof_path){const {error:imgError}=await supabase.storage.from("raky-feedback-images").remove([row.proof_path]);if(imgError){status.textContent="Não foi possível apagar a imagem: "+imgError.message;remove.disabled=false;return;}}const {error:delError}=await supabase.from("customer_feedback").delete().eq("id",row.id);if(delError){status.textContent="Não foi possível excluir: "+delError.message;remove.disabled=false;return;}await load();});
   actions.append(remove);card.append(actions);list.append(card);
  }
 }
 async function change(row,patch,button){button.disabled=true;const {error}=await supabase.from("customer_feedback").update(patch).eq("id",row.id);if(error){status.textContent="Não foi possível atualizar: "+error.message;button.disabled=false;return;}await load();}
 tab.addEventListener("click",show);view.querySelector(".feedback-refresh").addEventListener("click",load);\n for(const selector of ["#show-inventory-button","#show-orders-button","#admin-history-button","#show-crop-inventory-button"]){document.querySelector(selector)?.addEventListener("click",()=>{active=false;view.hidden=true;});}
 supabase.auth.getSession().then(({data})=>{if(data.session?.user)load();});
}
