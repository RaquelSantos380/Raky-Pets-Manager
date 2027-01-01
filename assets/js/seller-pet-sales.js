import { supabase, isSupabaseConfigured } from "./supabaseClient.js";
import { EMAILJS_SERVICE_ID, EMAILJS_ORDER_TEMPLATE_ID } from "./config.js";

const requestButton=document.querySelector(".request-pet-button");
if(requestButton&&isSupabaseConfigured){
 const trigger=document.createElement("button");
 trigger.type="button";trigger.className="sell-pet-entry";
 trigger.textContent="💚 Quer vender seu pet? Envie para avaliação";
 const intro=document.querySelector(".intro");
 if(intro)intro.insertAdjacentElement("afterend",trigger);
 else requestButton.insertAdjacentElement("afterend",trigger);
 const money=v=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(v)||0);
 const node=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
 let user=null;
 function notifySeller(row){
  if(!window.emailjs)return Promise.resolve();
  return window.emailjs.send(EMAILJS_SERVICE_ID,EMAILJS_ORDER_TEMPLATE_ID,{
   to_email:"raquelgata780@gmail.com",order_code:"Oferta de pet "+row.id.slice(0,8),order_id:row.id,
   customer_name:row.customer_name,customer_email:row.customer_email,roblox_nick:row.roblox_nick,
   pet_name:row.pet_name,pet_variation:row.pet_variation||"",pet_price:row.asking_price?money(row.asking_price):"A definir pela loja",
   order_total:row.asking_price?money(row.asking_price):"A definir",order_date:new Date().toLocaleString("pt-BR"),
   order_items:"Novo pet oferecido para compra. Veja a foto e os detalhes no painel administrativo.",
   message:"Nova oferta de pet recebida na área 'Está vendendo um pet?'."
  });
 }
 async function loadMine(target){
  const {data,error}=await supabase.from("seller_pet_offers").select("*").eq("user_id",user.id).order("created_at",{ascending:false});
  target.replaceChildren();
  if(error){target.append(node("p","sell-pet-muted","Não foi possível carregar suas ofertas: "+error.message));return;}
  if(!data?.length){target.append(node("p","sell-pet-muted","Você ainda não ofereceu pets para a loja."));return;}
  const labels={pending:"Aguardando avaliação da loja",offer_made:"Você recebeu uma proposta da loja",countered:"Sua contraproposta foi enviada",accepted:"Proposta aceita! Vamos combinar a entrega",declined:"Negociação encerrada",completed:"Pet recebido pela loja · Obrigada!"};
  for(const row of data){
   const card=node("article","sell-pet-card");
   card.append(node("strong",""," "+row.pet_name+(row.pet_variation?" · "+row.pet_variation:"")),node("p","sell-pet-status",labels[row.status]||row.status));
   if(row.asking_price)card.append(node("p","sell-pet-muted","Seu valor desejado: "+money(row.asking_price)));
   if(row.status==="offer_made"){
    card.append(node("p","sell-pet-offer","A Raky Pets oferece "+money(row.seller_offer)+(row.seller_message?" · "+row.seller_message:"")));
    const actions=node("div","sell-pet-actions");
    const accept=node("button","","Aceitar proposta");accept.type="button";
    const counter=node("button","secondary-action","Fazer contraproposta");counter.type="button";
    const decline=node("button","secondary-action","Recusar");decline.type="button";
    accept.addEventListener("click",()=>respond(row.id,"accept",null,accept));
    decline.addEventListener("click",()=>respond(row.id,"reject",null,decline));
    counter.addEventListener("click",()=>{
     const value=prompt("Qual valor você gostaria de receber? (R$)");
     if(value===null)return;
     const amount=Number(value.replace(",","."));
     if(!Number.isFinite(amount)||amount<=0){alert("Informe um valor válido.");return;}
     respond(row.id,"counter",amount,counter);
    });
    actions.append(accept,counter,decline);card.append(actions);
   }
   if(row.status==="countered")card.append(node("p","sell-pet-muted","Sua contraproposta: "+money(row.customer_counter)+". A loja vai avaliar."));
   if(row.status==="accepted")card.append(node("p","sell-pet-muted","Sua proposta foi aceita. Entre em contato pelo WhatsApp para combinar a entrega."));
   target.append(card);
  }
 }
 async function respond(id,response,amount,button){
  button.disabled=true;
  const {error}=await supabase.rpc("respond_to_seller_pet_offer",{p_offer_id:id,p_response:response,p_counter_price:amount});
  if(error){alert("Não foi possível registrar sua resposta: "+error.message);button.disabled=false;return;}
  openPanel();
 }
 async function openPanel(){
  document.querySelector("#sell-pet-overlay")?.remove();
  const overlay=node("div","purchase-overlay");overlay.id="sell-pet-overlay";
  const panel=node("section","purchase-panel sell-pet-panel");panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");
  const close=node("button","purchase-close","✕");close.type="button";close.addEventListener("click",()=>overlay.remove());
  panel.append(close,node("h2","","Venda seu pet para a Raky Pets"),node("p","sell-pet-intro","Envie seu pet ou inventário para avaliação. A loja pode aceitar, recusar ou fazer uma contraproposta."));
  if(!user){
   panel.append(node("p","sell-pet-muted","Entre com Google para enviar e acompanhar sua oferta."));
   const login=document.querySelector(".account-login-button")||document.querySelector(".account-button");
   const enter=node("button","","Entrar com Google");enter.type="button";enter.addEventListener("click",()=>{overlay.remove();login?.click();});
   panel.append(enter);overlay.append(panel);document.body.append(overlay);return;
  }
  const form=document.createElement("form");form.className="purchase-form";
  const field=(labelText,name,type="text",required=true)=>{
   const label=node("label","",labelText),input=document.createElement("input");input.name=name;input.type=type;input.required=required;label.append(input);form.append(label);return input;
  };
  const customer=field("Seu nome","customer_name");customer.value=String(user.user_metadata?.full_name||user.user_metadata?.name||"").slice(0,100);
  const nick=field("Nick do Roblox","roblox_nick");nick.value=String(user.user_metadata?.roblox_nick||"");nick.maxLength=40;
  field("Nome do pet","pet_name");
  field("Variação (opcional)","pet_variation","text",false);
  const price=field("Quanto gostaria de receber? (opcional)","asking_price","number",false);price.min="0.01";price.step="0.01";price.placeholder="Pode deixar em branco";
  const photoLabel=node("label","","Foto do pet");const photo=document.createElement("input");photo.type="file";photo.accept="image/jpeg,image/png,image/webp";photo.required=true;photoLabel.append(photo);form.append(photoLabel);
  const description=node("label","","Observações (opcional)");const notes=document.createElement("textarea");notes.rows=3;notes.maxLength=500;notes.placeholder="Ex.: idade, poção, detalhes...";description.append(notes);form.append(description);
  const hint=node("p","sell-pet-muted","A foto deve ter até 5 MB. A loja analisará sua oferta e poderá propor um valor diferente.");form.append(hint);
  const send=node("button","","Enviar pet para avaliação");send.type="submit";form.append(send);
  const notice=node("p","purchase-notice");form.append(notice);
  form.addEventListener("submit",async e=>{
   e.preventDefault();const file=photo.files?.[0];if(!file)return;
   if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){notice.textContent="Use JPG, PNG ou WEBP de até 5 MB.";return;}
   const desired=price.value.trim()?Number(String(price.value).replace(",", ".")):null;
   if(price.value.trim()&&(!Number.isFinite(desired)||desired<=0)){notice.textContent="Informe um valor válido ou deixe em branco.";return;}
   send.disabled=true;send.textContent="Enviando...";
   const path=user.id+"/"+crypto.randomUUID()+"."+({ "image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[file.type]);
   try{
    const {error:uploadError}=await supabase.storage.from("order-request-images").upload(path,file,{contentType:file.type,upsert:false});
    if(uploadError)throw uploadError;
    const row={user_id:user.id,customer_name:customer.value.trim(),customer_email:user.email,roblox_nick:nick.value.trim(),pet_name:form.elements.pet_name.value.trim(),pet_variation:form.elements.pet_variation.value.trim()||null,description:notes.value.trim()||null,image_path:path,asking_price:desired};
    const {data,error}=await supabase.from("seller_pet_offers").insert(row).select("*").single();
    if(error){await supabase.storage.from("order-request-images").remove([path]);throw error;}
    try{await notifySeller(data);}catch(mailError){console.warn("Aviso por e-mail não enviado:",mailError);}
    form.reset();notice.textContent="Pet enviado! Você poderá acompanhar a avaliação nesta janela.";
    await loadMine(mine);
   }catch(error){console.error(error);notice.textContent="Não foi possível enviar: "+error.message;send.disabled=false;send.textContent="Tentar novamente";}
  });
  panel.append(form,node("h3","sell-pet-section-title","Minhas ofertas"),mine);
  overlay.append(panel);overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});document.body.append(overlay);
  await loadMine(mine);
 }
 const mine=node("div","sell-pet-list");
 trigger.addEventListener("click",openPanel);
 supabase.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;});
 supabase.auth.getSession().then(({data})=>{user=data.session?.user||null;});
}
