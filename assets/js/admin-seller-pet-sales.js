import { supabase, isSupabaseConfigured } from "./supabaseClient.js";
import { EMAILJS_SERVICE_ID, EMAILJS_ORDER_TEMPLATE_ID } from "./config.js";

const nav=document.querySelector(".admin-tabs");
const dashboard=document.querySelector("#dashboard-view");
const ordersView=document.querySelector("#orders-view");
const inventory=document.querySelector("#inventory-view");
if(nav&&dashboard&&ordersView&&inventory&&isSupabaseConfigured){
 const tab=document.createElement("button");tab.type="button";tab.className="button-secondary";tab.id="show-seller-pet-offers-button";tab.textContent="🤝 Compra de pets";
 const view=document.createElement("section");view.id="seller-pet-offers-view";view.hidden=true;
 view.innerHTML='<div class="orders-heading"><div><p class="eyebrow">ESTOQUE DA LOJA</p><h2>🤝 Pets oferecidos para compra</h2></div><button type="button" class="button-secondary seller-offers-refresh">Atualizar</button></div><div class="notice seller-offers-status">Carregando ofertas...</div><section class="admin-orders-list seller-offers-list"></section>';
 dashboard.append(view);nav.append(tab);
 const status=view.querySelector(".seller-offers-status"),list=view.querySelector(".seller-offers-list");
 let active=false;
 const node=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
 const money=v=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(v)||0);
 function show(){active=true;inventory.hidden=true;ordersView.hidden=true;const requestView=document.querySelector("#pet-requests-view");if(requestView)requestView.hidden=true;view.hidden=false;load();}
 async function load(){
  if(!active)return;status.textContent="Carregando ofertas...";list.replaceChildren();
  const {data,error}=await supabase.from("seller_pet_offers").select("*").order("created_at",{ascending:false});
  if(error){status.textContent="Não foi possível carregar: "+error.message;return;}
  if(!data?.length){status.textContent="Nenhum pet oferecido para compra ainda.";return;}
  status.textContent=data.length+" oferta(s) recebida(s).";
  for(const row of data){
   const card=node("article","admin-order-card seller-offer-card"+(row.status==="completed"?" order-completed":""));
   const top=node("div","order-top");top.append(node("strong","","Pet oferecido · "+row.pet_name),node("span","order-date",new Date(row.created_at).toLocaleString("pt-BR")));
   const remove=node("button","pet-request-delete-button","×");remove.type="button";remove.title="Apagar do histórico";remove.setAttribute("aria-label","Apagar oferta do histórico");
   remove.addEventListener("click",async()=>{
    if(!confirm("Apagar esta oferta de pet do histórico? Esta ação não poderá ser desfeita."))return;
    remove.disabled=true;
    const {error:imageError}=await supabase.storage.from("order-request-images").remove([row.image_path]);
    if(imageError){status.textContent="Não foi possível remover a imagem: "+imageError.message;remove.disabled=false;return;}
    const {error}=await supabase.from("seller_pet_offers").delete().eq("id",row.id);
    if(error){status.textContent="Não foi possível apagar a oferta: "+error.message;remove.disabled=false;return;}
    await load();
   });
   top.append(remove);card.append(top);
   card.append(node("p","muted","Cliente: "+row.customer_name+" · Roblox: "+row.roblox_nick+" · "+row.customer_email));
   if(row.pet_variation)card.append(node("p","muted","Variação: "+row.pet_variation));
   if(row.description)card.append(node("p","muted",row.description));
   if(Number(row.offer_total)>0)card.append(node("p","pet-request-offer","Estimativa Elvebredd 1:1: "+money(row.offer_total)));
   if(row.manual_review)card.append(node("p","muted","Há itens sem valor Elve confiável ou inventário sem identificação; conferir manualmente."));
   if(Array.isArray(row.pet_items)&&row.pet_items.length){
    const items=node("div","seller-offer-items");items.append(node("strong","muted","Itens da avaliação:"));
    for(const item of row.pet_items){
     const translation=item.translation?" ("+item.translation+")":"";
     const unit=item.elve_unit_value===null?"valor sob avaliação":money(item.elve_unit_value)+" por unidade";
     const subtotal=item.subtotal===null?"sem oferta automática":money(item.subtotal);
     items.append(node("p","muted",item.pet_name+translation+" · "+item.variation+" · "+item.quantity+"x · Elve: "+unit+" · subtotal: "+subtotal));
    }
    card.append(items);
   }
   const {data:imageData}=await supabase.storage.from("order-request-images").createSignedUrl(row.image_path,3600);
   if(imageData?.signedUrl){const img=node("img","pet-request-admin-image");img.src=imageData.signedUrl;img.alt="Pet oferecido para compra";card.append(img);}
   card.append(node("p","pet-request-status","Status: "+({pending:"Aguardando avaliação",offer_made:"Proposta da loja enviada",countered:"Cliente enviou contraproposta",accepted:"Negociação aceita",declined:"Recusada",completed:"Pet recebido"}[row.status]||row.status)));
   if(row.asking_price)card.append(node("p","pet-request-offer","Cliente deseja: "+money(row.asking_price)));
   if(row.seller_offer)card.append(node("p","pet-request-offer","Sua proposta: "+money(row.seller_offer)));
   if(row.customer_counter)card.append(node("p","pet-request-counter","Contraproposta do cliente: "+money(row.customer_counter)));
   if(row.seller_message)card.append(node("p","muted",row.seller_message));
   if(row.status==="pending"){
    const actions=node("div","pet-request-admin-actions");
    const offer=node("button","","Fazer proposta");offer.type="button";offer.addEventListener("click",()=>offerDialog(row));
    if(row.asking_price){const accept=node("button","button-secondary","Aceitar valor pedido");accept.type="button";accept.addEventListener("click",()=>update(row,{status:"accepted",seller_offer:row.asking_price,responded_at:new Date().toISOString()},accept));actions.append(accept);}
    const decline=node("button","button-secondary","Recusar");decline.type="button";decline.addEventListener("click",async()=>{if(!confirm("Recusar esta oferta?"))return;await update(row,{status:"declined",responded_at:new Date().toISOString()},decline);});
    actions.append(offer,decline);card.append(actions);
   }
   if(row.status==="countered"){
    const actions=node("div","pet-request-admin-actions");
    const accept=node("button","","Aceitar contraproposta");accept.type="button";accept.addEventListener("click",()=>update(row,{status:"accepted",seller_offer:row.customer_counter,responded_at:new Date().toISOString()},accept));
    const counter=node("button","button-secondary","Enviar outra proposta");counter.type="button";counter.addEventListener("click",()=>offerDialog(row));
    actions.append(accept,counter);card.append(actions);
   }
   if(row.status==="accepted"){
    const done=node("button","pet-request-complete-button","✓ Marcar pet como recebido");done.type="button";done.addEventListener("click",async()=>{if(!confirm("Confirmar que você já recebeu o pet no Roblox?"))return;await update(row,{status:"completed",responded_at:new Date().toISOString()},done);});
    card.append(done);
   }
   list.append(card);
  }
 }
 async function update(row,values,button){
  button.disabled=true;const {error}=await supabase.from("seller_pet_offers").update({...values,updated_at:new Date().toISOString()}).eq("id",row.id);
  if(error){status.textContent="Não foi possível atualizar: "+error.message;button.disabled=false;return;}
  await emailBuyer(row,values.status==="accepted"?"Sua proposta para comprar o pet foi aceita! Entre no site para combinar a entrega.":"Há uma atualização sobre o pet que você ofereceu.");await load();
 }
 function offerDialog(row){
  const overlay=node("div","editor-overlay"),panel=node("section","editor-panel");panel.append(node("p","eyebrow","PROPOSTA DE COMPRA"),node("h2","","Quanto você oferece pelo pet?"));
  const form=document.createElement("form");form.className="pet-editor-form";
  const label=node("label","","Valor da proposta (R$)"),price=document.createElement("input");price.type="number";price.min="0.01";price.step="0.01";price.required=true;price.value=String(row.offer_total||row.customer_counter||row.asking_price||"");label.append(price);form.append(label);
  const msgLabel=node("label","","Mensagem (opcional)"),msg=document.createElement("textarea");msg.rows=3;msg.maxLength=500;msg.placeholder="Escreva uma mensagem...";msg.value=row.seller_message||"";msgLabel.append(msg);form.append(msgLabel);
  const actions=node("div","editor-actions"),cancel=node("button","button-secondary","Cancelar"),send=node("button","","Enviar proposta");cancel.type="button";send.type="submit";actions.append(cancel,send);form.append(actions);
  const note=node("p","muted","A pessoa poderá aceitar, recusar ou enviar uma contraproposta.");cancel.addEventListener("click",()=>overlay.remove());
  form.addEventListener("submit",async e=>{e.preventDefault();const amount=Number(price.value);if(!Number.isFinite(amount)||amount<=0)return;send.disabled=true;
   const {error}=await supabase.from("seller_pet_offers").update({status:"offer_made",seller_offer:amount,seller_message:msg.value.trim()||null,updated_at:new Date().toISOString(),responded_at:new Date().toISOString()}).eq("id",row.id);
   if(error){note.textContent="Não foi possível enviar: "+error.message;send.disabled=false;return;}
   overlay.remove();await emailBuyer(row,"A Raky Pets enviou uma proposta de "+money(amount)+" pelo seu pet. Entre no site para responder.");await load();
  });
  panel.append(form,note);overlay.append(panel);overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});document.body.append(overlay);
 }
 async function emailBuyer(row,message){
  if(!row.customer_email||!window.emailjs)return;
  try{await window.emailjs.send(EMAILJS_SERVICE_ID,EMAILJS_ORDER_TEMPLATE_ID,{to_email:row.customer_email,order_code:"Oferta de pet "+row.id.slice(0,8),order_id:row.id,customer_name:row.customer_name,customer_email:row.customer_email,roblox_nick:row.roblox_nick,pet_name:row.pet_name,pet_variation:row.pet_variation||"",pet_price:money(row.seller_offer||row.customer_counter||row.asking_price||0),order_total:"",order_date:new Date().toLocaleString("pt-BR"),order_items:"Acesse o site Raky Pets para responder à proposta.",message});}catch(e){console.warn("Aviso por e-mail não enviado:",e);}
 }
 tab.addEventListener("click",show);
 document.querySelector("#show-inventory-button")?.addEventListener("click",()=>{active=false;view.hidden=true;});
 document.querySelector("#show-orders-button")?.addEventListener("click",()=>{active=false;view.hidden=true;});
 document.querySelector("#admin-history-button")?.addEventListener("click",()=>{active=false;view.hidden=true;});
 const requestTab=[...nav.querySelectorAll("button")].find(button=>button!==tab&&button.textContent.includes("Encomendas"));
 requestTab?.addEventListener("click",()=>{active=false;view.hidden=true;});
 document.querySelector("#pet-requests-view")?.querySelector(".pet-requests-refresh")?.addEventListener("click",()=>{active=false;view.hidden=true;});
 view.querySelector(".seller-offers-refresh").addEventListener("click",load);
 supabase.auth.onAuthStateChange(async(_event,session)=>{if(!session?.user){tab.hidden=true;active=false;view.hidden=true;return;}const {data}=await supabase.rpc("is_raky_admin");tab.hidden=!data;});
 window.setInterval(()=>{if(active)load();},20000);
}
