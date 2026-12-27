import { supabase, isSupabaseConfigured } from "./supabaseClient.js";
import { EMAILJS_SERVICE_ID, EMAILJS_ORDER_TEMPLATE_ID } from "./config.js";

const nav=document.querySelector(".admin-tabs");
const dashboard=document.querySelector("#dashboard-view");
const ordersView=document.querySelector("#orders-view");
const inventory=document.querySelector("#inventory-view");
if(nav&&dashboard&&ordersView&&inventory&&isSupabaseConfigured){
 const tab=document.createElement("button");tab.type="button";tab.className="button-secondary";tab.id="show-pet-requests-button";tab.textContent="✧ Encomendas";
 const view=document.createElement("section");view.id="pet-requests-view";view.hidden=true;
 view.innerHTML='<div class="orders-heading"><div><p class="eyebrow">PEDIDOS PERSONALIZADOS</p><h2>✧ Propostas de encomenda</h2></div><button type="button" class="button-secondary pet-requests-refresh">Atualizar</button></div><div class="notice pet-requests-status">Carregando propostas...</div><section class="admin-orders-list pet-requests-list"></section>';
 dashboard.append(view);nav.append(tab);
 const status=view.querySelector(".pet-requests-status"),list=view.querySelector(".pet-requests-list");
 const combined=document.createElement("section");combined.className="pet-requests-combined";
 combined.innerHTML='<div class="orders-heading"><div><p class="eyebrow">PEDIDOS PERSONALIZADOS</p><h2>✧ Encomendas incluídas nos pedidos</h2></div><button type="button" class="button-secondary pet-requests-combined-refresh">Atualizar</button></div><div class="notice pet-requests-combined-status">Carregando...</div><section class="admin-orders-list pet-requests-combined-list"></section>';
 ordersView.append(combined);
 const combinedStatus=combined.querySelector(".pet-requests-combined-status"),combinedList=combined.querySelector(".pet-requests-combined-list");
 let active=false;
 const labels={pending:"Aguardando sua avaliação",countered:"Contraproposta enviada · aguardando cliente",accepted:"Proposta aceita por você",declined:"Proposta recusada",counter_accepted:"Cliente aceitou a contraproposta",counter_rejected:"Cliente recusou a contraproposta",completed:"Encomenda concluída",cancelled:"Encomenda cancelada"};
 const node=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
 const money=v=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(v)||0);
 function showRequests(){active=true;inventory.hidden=true;ordersView.hidden=true;view.hidden=false;load();}
 async function load(){
  if(!active)return;
  status.textContent="Carregando encomendas...";list.replaceChildren();
  const {data,error}=await supabase.from("pet_requests").select("*").order("created_at",{ascending:false});
  if(error){status.textContent="Não foi possível carregar: "+error.message;return;}
  if(!data?.length){status.textContent="Nenhuma proposta de encomenda recebida ainda.";return;}
  status.textContent=data.length+" encomenda(s) registrada(s).";
  const ids=data.map(r=>r.id);
  const {data:messages,error:msgError}=await supabase.from("pet_request_messages").select("*").in("request_id",ids).order("created_at",{ascending:true});
  if(msgError){status.textContent="Não foi possível carregar as conversas: "+msgError.message;return;}
  const grouped={};for(const m of messages||[])(grouped[m.request_id]||=[]).push(m);
  for(const req of data){
   const card=node("article","admin-order-card pet-request-admin-card"+(req.status==="completed"?" order-completed":""));
   const top=node("div","order-top");top.append(node("strong","","Encomenda · "+req.id.slice(0,8)),node("span","order-date",new Date(req.created_at).toLocaleString("pt-BR")));const remove=node("button","pet-request-delete-button","×");remove.type="button";remove.title="Excluir encomenda";remove.setAttribute("aria-label","Excluir encomenda");remove.addEventListener("click",async()=>{if(!confirm("Excluir esta encomenda de teste? Esta ação apagará também as mensagens e não poderá ser desfeita."))return;remove.disabled=true;const {error:imageError}=await supabase.storage.from("order-request-images").remove([req.image_path]);if(imageError){status.textContent="Não foi possível remover a imagem: "+imageError.message;remove.disabled=false;return;}const {error}=await supabase.from("pet_requests").delete().eq("id",req.id);if(error){status.textContent="Não foi possível excluir: "+error.message;remove.disabled=false;return;}await load();});top.append(remove);card.append(top);
   card.append(node("p","muted","Cliente: "+req.customer_name+" · Roblox: "+req.roblox_nick+" · "+req.customer_email));
   const {data:imageData}=await supabase.storage.from("order-request-images").createSignedUrl(req.image_path,3600);
   if(imageData?.signedUrl){const img=node("img","pet-request-admin-image");img.src=imageData.signedUrl;img.alt="Pet solicitado pelo cliente";card.append(img);}
   card.append(node("p","pet-request-offer","Oferta do cliente: "+money(req.offered_price)));
   if(req.counter_price)card.append(node("p","pet-request-counter","Contraproposta: "+money(req.counter_price)+(req.seller_message?" · "+req.seller_message:"")));
   card.append(node("p","pet-request-status","Status: "+(labels[req.status]||req.status)));
   const mergeLabel=node("label","pet-request-merge-toggle"),merge=document.createElement("input");merge.type="checkbox";merge.checked=!!req.show_in_orders;
   mergeLabel.append(merge,document.createTextNode(" Mostrar também na área de Pedidos"));
   mergeLabel.addEventListener("change",async()=>{merge.disabled=true;const {error}=await supabase.from("pet_requests").update({show_in_orders:merge.checked,updated_at:new Date().toISOString()}).eq("id",req.id);if(error){status.textContent="Não foi possível alterar a exibição: "+error.message;merge.checked=!merge.checked;}merge.disabled=false;await renderCombined();});
   card.append(mergeLabel);
   if(req.cancel_reason)card.append(node("p","pet-request-cancel-reason","Motivo do cancelamento: "+req.cancel_reason));
   if(!["completed","cancelled"].includes(req.status)){
    const cancelRequest=node("button","button-secondary pet-request-cancel-button","Cancelar encomenda");cancelRequest.type="button";
    cancelRequest.addEventListener("click",async()=>{const reason=prompt("Informe obrigatoriamente o motivo do cancelamento. O comprador poderá visualizar essa justificativa.");if(reason===null)return;if(reason.trim().length<3){status.textContent="Escreva um motivo com pelo menos 3 caracteres para cancelar.";return;}cancelRequest.disabled=true;const {error}=await supabase.rpc("cancel_pet_request",{p_request_id:req.id,p_reason:reason.trim()});if(error){status.textContent="Não foi possível cancelar: "+error.message;cancelRequest.disabled=false;return;}await emailBuyer(req,"Sua encomenda foi cancelada. Motivo: "+reason.trim());await load();});
    card.append(cancelRequest);
   }
   if(req.status==="pending"){
    const actions=node("div","pet-request-admin-actions");
    const accept=node("button","","Aceitar proposta");accept.type="button";
    const counter=node("button","button-secondary","Fazer contraproposta");counter.type="button";
    const decline=node("button","button-secondary","Recusar");decline.type="button";
    accept.addEventListener("click",()=>updateRequest(req,{status:"accepted",responded_at:new Date().toISOString()},accept,"Sua proposta foi aceita! Acesse suas encomendas no site."));
    decline.addEventListener("click",()=>{if(confirm("Recusar esta proposta?"))updateRequest(req,{status:"declined",responded_at:new Date().toISOString()},decline,"Sua proposta foi recusada.");});
    counter.addEventListener("click",()=>counterDialog(req));
    actions.append(accept,counter,decline);card.append(actions);
   }
   if(req.status==="countered")card.append(node("p","pet-request-counter","Aguardando a resposta da cliente à sua contraproposta."));
   if(req.status==="counter_accepted")card.append(node("p","pet-request-counter","A cliente aceitou sua contraproposta. Combine a entrega pelo chat."));
   if(["accepted","counter_accepted","completed"].includes(req.status)){
    const wrap=node("div","order-chat-wrap pet-request-chat-wrap");
    const toggle=node("button","order-chat-toggle","💬");toggle.type="button";toggle.setAttribute("aria-expanded","false");toggle.setAttribute("aria-label","Abrir conversa da encomenda");toggle.title="Conversar com a cliente";
    const section=node("section","order-conversation");section.hidden=true;
    const heading=node("div","order-chat-heading");heading.append(node("strong","","Conversa com "+req.customer_name));
    const close=node("button","order-chat-close","Fechar");close.type="button";close.addEventListener("click",()=>{section.hidden=true;toggle.setAttribute("aria-expanded","false");});heading.append(close);section.append(heading);
    const msgList=node("div","order-message-list");
    for(const m of grouped[req.id]||[]){const bubble=node("article","order-message "+(m.sender_role==="seller"?"from-seller":"from-customer"));bubble.append(node("span","order-message-author",m.sender_role==="seller"?"Você":"Cliente"),node("p","",m.message),node("time","order-message-date",new Date(m.created_at).toLocaleString("pt-BR")));msgList.append(bubble);}
    if(!(grouped[req.id]||[]).length)msgList.append(node("p","order-conversation-empty","Ainda não há mensagens. Você pode iniciar a conversa."));
    section.append(msgList);
    if(req.status!=="completed"){
     const form=document.createElement("form");form.className="order-message-form admin-message-form";
     const input=document.createElement("textarea");input.rows=2;input.maxLength=2000;input.placeholder="Escreva uma mensagem para a cliente...";
     const send=node("button","","Enviar");send.type="submit";form.append(input,send);
     form.addEventListener("submit",async e=>{e.preventDefault();const body=input.value.trim();if(!body)return;send.disabled=true;const {data:{user}}=await supabase.auth.getUser();const {error}=await supabase.from("pet_request_messages").insert({request_id:req.id,sender_id:user.id,sender_role:"seller",message:body});if(error){status.textContent="Não foi possível enviar: "+error.message;send.disabled=false;return;}await emailBuyer(req,"Você recebeu uma mensagem sobre sua encomenda. Entre no site Raky Pets para responder.");await load();});
     section.append(form);
    }
    toggle.addEventListener("click",()=>{section.hidden=!section.hidden;toggle.setAttribute("aria-expanded",String(!section.hidden));});
    wrap.append(toggle,section);card.append(wrap);
    if(req.status!=="completed"){
     const done=node("button","pet-request-complete-button","✓ Encomenda concluída");done.type="button";
     done.addEventListener("click",async()=>{if(!confirm("Confirmar que o pet foi entregue à cliente?"))return;done.disabled=true;const {error}=await supabase.from("pet_requests").update({status:"completed",completed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",req.id);if(error){status.textContent="Não foi possível concluir: "+error.message;done.disabled=false;return;}await emailBuyer(req,"Sua encomenda foi concluída! Obrigada por comprar na Raky Pets. 💚");await load();});
     card.append(done);
    }
   }
   list.append(card);
  }
 }
 async function renderCombined(){
  combinedStatus.textContent="Carregando encomendas incluídas...";combinedList.replaceChildren();
  const {data,error}=await supabase.from("pet_requests").select("*").eq("show_in_orders",true).order("created_at",{ascending:false});
  if(error){combinedStatus.textContent="Não foi possível carregar: "+error.message;return;}
  if(!data?.length){combinedStatus.textContent="Nenhuma encomenda foi incluída junto com os pedidos.";return;}
  combinedStatus.textContent=data.length+" encomenda(s) incluída(s) nesta área.";
  for(const req of data){const card=node("article","admin-order-card pet-request-admin-card");card.append(node("strong","","Encomenda · "+req.id.slice(0,8)),node("p","muted","Cliente: "+req.customer_name+" · Roblox: "+req.roblox_nick));const {data:imageData}=await supabase.storage.from("order-request-images").createSignedUrl(req.image_path,3600);if(imageData?.signedUrl){const img=node("img","pet-request-admin-image");img.src=imageData.signedUrl;img.alt="Pet solicitado";card.append(img);}card.append(node("p","pet-request-offer","Oferta atual: "+money(req.offered_price)),node("p","pet-request-status","Status: "+(labels[req.status]||req.status)));if(req.cancel_reason)card.append(node("p","pet-request-cancel-reason","Motivo do cancelamento: "+req.cancel_reason));const move=node("button","button-secondary","Tirar da área de Pedidos");move.type="button";move.addEventListener("click",async()=>{move.disabled=true;const {error}=await supabase.from("pet_requests").update({show_in_orders:false,updated_at:new Date().toISOString()}).eq("id",req.id);if(error){combinedStatus.textContent="Não foi possível alterar: "+error.message;move.disabled=false;return;}await renderCombined();});card.append(move);combinedList.append(card);}
 }
 async function emailBuyer(req,message){
  if(!req.customer_email||!window.emailjs)return;
  try{await window.emailjs.send(EMAILJS_SERVICE_ID,EMAILJS_ORDER_TEMPLATE_ID,{to_email:req.customer_email,order_code:"Encomenda "+req.id.slice(0,8),order_id:req.id,customer_name:req.customer_name,customer_email:req.customer_email,roblox_nick:req.roblox_nick,pet_name:"Sua encomenda personalizada",pet_variation:"",pet_price:money(req.counter_price||req.offered_price),order_total:money(req.counter_price||req.offered_price),order_date:new Date().toLocaleString("pt-BR"),order_items:"Acesse o site Raky Pets para acompanhar sua encomenda.",message});}catch(e){console.warn("Aviso por e-mail não enviado:",e);}
 }
 async function updateRequest(req,values,button,message){
  button.disabled=true;const {error}=await supabase.from("pet_requests").update({...values,updated_at:new Date().toISOString()}).eq("id",req.id);
  if(error){status.textContent="Não foi possível atualizar: "+error.message;button.disabled=false;return;}
  await emailBuyer(req,message);await load();
 }
 function counterDialog(req){
  const overlay=node("div","editor-overlay"),panel=node("section","editor-panel");panel.append(node("p","eyebrow","CONTRAPROPOSTA"),node("h2","","Enviar outro valor"));
  const form=document.createElement("form");form.className="pet-editor-form";
  const label=node("label","","Sua contraproposta (R$)"),price=document.createElement("input");price.type="number";price.min="0.01";price.step="0.01";price.required=true;price.value=String(req.offered_price);label.append(price);form.append(label);
  const msgLabel=node("label","","Mensagem (opcional)"),msg=document.createElement("textarea");msg.rows=3;msg.maxLength=500;msg.placeholder="Explique sua proposta...";msgLabel.append(msg);form.append(msgLabel);
  const actions=node("div","editor-actions"),cancel=node("button","button-secondary","Cancelar"),send=node("button","","Enviar contraproposta");cancel.type="button";send.type="submit";actions.append(cancel,send);form.append(actions);
  const note=node("p","muted","A cliente poderá aceitar ou recusar pelo site.");cancel.addEventListener("click",()=>overlay.remove());
  form.addEventListener("submit",async e=>{e.preventDefault();const value=Number(price.value);if(!Number.isFinite(value)||value<=0)return;send.disabled=true;const {error}=await supabase.from("pet_requests").update({status:"countered",counter_price:value,seller_message:msg.value.trim()||null,updated_at:new Date().toISOString(),responded_at:new Date().toISOString()}).eq("id",req.id);if(error){note.textContent="Não foi possível enviar: "+error.message;send.disabled=false;return;}overlay.remove();await emailBuyer(req,"Você recebeu uma contraproposta de "+money(value)+". Entre no site para responder.");await load();});
  panel.append(form,note);overlay.append(panel);overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});document.body.append(overlay);
 }
 tab.addEventListener("click",showRequests);
 document.querySelector("#show-orders-button")?.addEventListener("click",()=>{combined.hidden=false;renderCombined();});
 combined.querySelector(".pet-requests-combined-refresh").addEventListener("click",renderCombined);
 document.querySelector("#show-inventory-button")?.addEventListener("click",()=>{active=false;view.hidden=true;});
 document.querySelector("#show-orders-button")?.addEventListener("click",()=>{active=false;view.hidden=true;});
 document.querySelector("#admin-history-button")?.addEventListener("click",()=>{active=false;view.hidden=true;combined.hidden=true;});
 view.querySelector(".pet-requests-refresh").addEventListener("click",load);
 supabase.auth.onAuthStateChange(async(_event,session)=>{if(!session?.user){tab.hidden=true;active=false;view.hidden=true;return;}const {data}=await supabase.rpc("is_raky_admin");tab.hidden=!data;});
 window.setInterval(()=>{if(active)load();if(!ordersView.hidden)renderCombined();},15000);
}
