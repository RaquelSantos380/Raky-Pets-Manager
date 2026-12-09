import { supabase, isSupabaseConfigured } from "./supabaseClient.js";
import { EMAILJS_SERVICE_ID, EMAILJS_ORDER_TEMPLATE_ID } from "./config.js";

const nav=document.querySelector(".admin-tabs");
const dashboard=document.querySelector("#dashboard-view");
const ordersView=document.querySelector("#orders-view");
if(nav&&dashboard&&ordersView&&isSupabaseConfigured){
 const tab=document.createElement("button");tab.type="button";tab.className="button-secondary";tab.textContent="✧ Encomendas";
 const view=document.createElement("section");view.id="pet-requests-view";view.hidden=true;
 view.innerHTML='<div class="orders-heading"><div><p class="eyebrow">PEDIDOS PERSONALIZADOS</p><h2>✧ Propostas de encomenda</h2></div><button type="button" class="button-secondary pet-requests-refresh">Atualizar</button></div><div class="notice pet-requests-status">Carregando propostas...</div><section class="admin-orders-list pet-requests-list"></section>';
 dashboard.append(view);nav.append(tab);
 const inventory=document.querySelector("#inventory-view");
 const status=view.querySelector(".pet-requests-status"),list=view.querySelector(".pet-requests-list");
 let active=false;
 const labels={pending:"Aguardando sua avaliação",countered:"Contraproposta enviada · aguardando cliente",accepted:"Proposta aceita por você",declined:"Proposta recusada",counter_accepted:"Cliente aceitou a contraproposta",counter_rejected:"Cliente recusou a contraproposta"};
 const node=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
 const money=v=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(v)||0);
 function showRequests(){active=true;inventory.hidden=true;ordersView.hidden=true;view.hidden=false;tab.classList.remove("button-secondary");load();}
 async function load(){
  if(!active)return;
  status.textContent="Carregando propostas...";list.replaceChildren();
  const {data,error}=await supabase.from("pet_requests").select("*").order("created_at",{ascending:false});
  if(error){status.textContent="Não foi possível carregar: "+error.message;return;}
  if(!data?.length){status.textContent="Nenhuma proposta de encomenda recebida ainda.";return;}
  status.textContent=data.length+" proposta(s) recebida(s).";
  for(const req of data){
   const card=node("article","admin-order-card pet-request-admin-card");
   const top=node("div","order-top");top.append(node("strong","", "Encomenda · "+req.id.slice(0,8)),node("span","order-date",new Date(req.created_at).toLocaleString("pt-BR")));card.append(top);
   card.append(node("p","muted","Cliente: "+req.customer_name+" · Roblox: "+req.roblox_nick+" · "+req.customer_email));
   const {data:imageData}=await supabase.storage.from("order-request-images").createSignedUrl(req.image_path,3600);
   if(imageData?.signedUrl){const img=node("img","pet-request-admin-image");img.src=imageData.signedUrl;img.alt="Pet solicitado pelo cliente";card.append(img);}
   card.append(node("p","pet-request-offer","Oferta do cliente: "+money(req.offered_price)));
   card.append(node("p","pet-request-status",labels[req.status]||req.status));
   if(req.status==="pending"){
    const actions=node("div","pet-request-admin-actions");
    const accept=node("button","","Aceitar proposta");accept.type="button";
    const counter=node("button","button-secondary","Fazer contraproposta");counter.type="button";
    const decline=node("button","button-secondary","Recusar");decline.type="button";
    accept.addEventListener("click",()=>update(req.id,{status:"accepted",responded_at:new Date().toISOString()},accept,"Proposta aceita."));
    decline.addEventListener("click",()=>{if(confirm("Recusar esta proposta?"))update(req.id,{status:"declined",responded_at:new Date().toISOString()},decline,"Proposta recusada.");});
    counter.addEventListener("click",()=>counterDialog(req));
    actions.append(accept,counter,decline);card.append(actions);
   }
   if(req.status==="countered")card.append(node("p","pet-request-counter","Sua contraproposta: "+money(req.counter_price)+(req.seller_message?" · "+req.seller_message:"")));
   if(req.status==="counter_accepted")card.append(node("p","pet-request-counter","O cliente aceitou sua contraproposta de "+money(req.counter_price)+"."));
   list.append(card);
  }
 }
 async function update(id,values,button,success){
  button.disabled=true;const {error}=await supabase.from("pet_requests").update({...values,updated_at:new Date().toISOString()}).eq("id",id);
  if(error){status.textContent="Não foi possível atualizar: "+error.message;button.disabled=false;return;}
  status.textContent=success;await load();
  const {data:req}=await supabase.from("pet_requests").select("*").eq("id",id).single();
  if(req?.customer_email&&window.emailjs){
   try{await window.emailjs.send(EMAILJS_SERVICE_ID,EMAILJS_ORDER_TEMPLATE_ID,{
    to_email:req.customer_email,order_code:"Encomenda "+id.slice(0,8),order_id:id,
    customer_name:req.customer_name,customer_email:req.customer_email,roblox_nick:req.roblox_nick,
    pet_name:"Sua encomenda personalizada",pet_variation:"",pet_price:money(req.counter_price||req.offered_price),
    order_total:money(req.counter_price||req.offered_price),order_date:new Date().toLocaleString("pt-BR"),
    order_items:"Acesse o site Raky Pets para acompanhar sua proposta.",
    message:success+" Acesse Suas encomendas no site para ver os detalhes."
   });}catch(mailError){console.warn("E-mail de atualização não enviado:",mailError);}
  }
 }
 function counterDialog(req){
  const overlay=node("div","editor-overlay");const panel=node("section","editor-panel");
  panel.append(node("p","eyebrow","CONTRAPROPOSTA"),node("h2","","Enviar outro valor"));
  const form=document.createElement("form");form.className="pet-editor-form";
  const label=node("label","","Sua contraproposta (R$)");const price=document.createElement("input");price.type="number";price.min="0.01";price.step="0.01";price.required=true;price.value=String(req.offered_price);label.append(price);form.append(label);
  const msgLabel=node("label","","Mensagem (opcional)");const msg=document.createElement("textarea");msg.rows=3;msg.maxLength=500;msg.placeholder="Explique sua proposta...";msgLabel.append(msg);form.append(msgLabel);
  const actions=node("div","editor-actions"),cancel=node("button","button-secondary","Cancelar"),send=node("button","","Enviar contraproposta");cancel.type="button";send.type="submit";actions.append(cancel,send);form.append(actions);
  const note=node("p","muted","O cliente receberá um aviso no Gmail informado na conta e poderá aceitar ou recusar no site.");
  cancel.addEventListener("click",()=>overlay.remove());
  form.addEventListener("submit",async e=>{e.preventDefault();const value=Number(price.value);if(!Number.isFinite(value)||value<=0)return;send.disabled=true;send.textContent="Enviando...";
   const {error}=await supabase.from("pet_requests").update({status:"countered",counter_price:value,seller_message:msg.value.trim()||null,updated_at:new Date().toISOString(),responded_at:new Date().toISOString()}).eq("id",req.id);
   if(error){note.textContent="Não foi possível enviar: "+error.message;send.disabled=false;send.textContent="Tentar novamente";return;}
   overlay.remove();await load();
   try{if(window.emailjs)await window.emailjs.send(EMAILJS_SERVICE_ID,EMAILJS_ORDER_TEMPLATE_ID,{
    to_email:req.customer_email,order_code:"Encomenda "+req.id.slice(0,8),order_id:req.id,
    customer_name:req.customer_name,customer_email:req.customer_email,roblox_nick:req.roblox_nick,
    pet_name:"Sua encomenda personalizada",pet_variation:"",pet_price:money(value),order_total:money(value),
    order_date:new Date().toLocaleString("pt-BR"),order_items:"Entre no site Raky Pets para aceitar ou recusar a contraproposta.",
    message:"Você recebeu uma contraproposta de "+money(value)+"."+ (msg.value.trim()?" "+msg.value.trim():"")
   });}catch(mailError){console.warn("E-mail de contraproposta não enviado:",mailError);}
  });
  panel.append(form,note);overlay.append(panel);overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});document.body.append(overlay);
 }
 tab.addEventListener("click",showRequests);
 document.querySelector("#show-inventory-button")?.addEventListener("click",()=>{active=false;view.hidden=true;});
 document.querySelector("#show-orders-button")?.addEventListener("click",()=>{active=false;view.hidden=true;});
 document.querySelector("#admin-history-button")?.addEventListener("click",()=>{active=false;view.hidden=true;});
 view.querySelector(".pet-requests-refresh").addEventListener("click",load);
 supabase.auth.onAuthStateChange(async(_event,session)=>{
  if(!session?.user){tab.hidden=true;active=false;view.hidden=true;return;}
  const {data}=await supabase.rpc("is_raky_admin");
  tab.hidden=!data;
 });
 window.setInterval(()=>{if(active)load();},20000);
}
