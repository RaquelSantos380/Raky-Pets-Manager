import { supabase, isSupabaseConfigured } from "./supabaseClient.js";
import { EMAILJS_SERVICE_ID, EMAILJS_ORDER_TEMPLATE_ID } from "./config.js";

const header=document.querySelector(".site-header");
const accountArea=document.querySelector("#customer-orders-area");
if(!header||!accountArea||!isSupabaseConfigured) console.warn("Área de encomendas indisponível.");
else {
 const existingRequestButtons=[...header.querySelectorAll(".request-pet-button")];
 const requestButton=existingRequestButtons.shift()||document.createElement("button");
 existingRequestButtons.forEach(button=>button.remove());
 requestButton.type="button";requestButton.className="request-pet-button";requestButton.textContent="✧ Encomendar pet";
 if(!requestButton.isConnected)header.append(requestButton);
 const requestArea=document.createElement("section");
 requestArea.className="pet-request-area";
 requestArea.innerHTML='<div class="pet-request-heading"><div><strong>Encomendas personalizadas</strong><p>Peça um pet que não encontrou no catálogo.</p></div><button type="button" class="pet-request-close" aria-label="Fechar">✕</button></div><div class="pet-request-list" aria-live="polite"></div>';
 accountArea.append(requestArea);
 const list=requestArea.querySelector(".pet-request-list");
 requestArea.querySelector(".pet-request-close").addEventListener("click",()=>requestArea.hidden=true);
 let currentUser=null;
 const money=v=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(v)||0);
 const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
 function openForm(){
  if(!currentUser){alert("Entre com Google para enviar uma encomenda. Assim podemos avisar você por e-mail.");const login=document.querySelector(".account-login-button")||document.querySelector(".account-button");login?.click();return;}
  document.querySelector("#pet-request-modal")?.remove();
  const overlay=el("div","purchase-overlay");overlay.id="pet-request-modal";
  const panel=el("section","purchase-panel pet-request-form-panel");panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");
  const close=el("button","purchase-close","✕");close.type="button";close.addEventListener("click",()=>overlay.remove());
  const title=el("h2","","Encomendar um pet");
  const intro=el("p","pet-request-intro","Envie uma foto do pet que deseja, informe sua oferta e aguarde nossa avaliação.");
  const form=document.createElement("form");form.className="purchase-form";
  const field=(labelText,name,type="text")=>{const l=el("label","",labelText);const i=document.createElement("input");i.name=name;i.type=type;i.required=true;l.append(i);form.append(l);return i;};
  const name=field("Seu nome","customer_name");name.value=String(currentUser.user_metadata?.full_name||currentUser.user_metadata?.name||"").slice(0,100);
  const nick=field("Nick do Roblox","roblox_nick");nick.value=String(currentUser.user_metadata?.roblox_nick||"");
  nick.maxLength=40;
  const photoLabel=el("label","","Foto do pet desejado (pode ser uma foto do seu inventário)");
  const file=document.createElement("input");file.type="file";file.accept="image/jpeg,image/png,image/webp";file.required=true;photoLabel.append(file);form.append(photoLabel);
  const preview=el("img","pet-request-preview");preview.alt="Prévia da imagem";preview.hidden=true;form.append(preview);
  const cropButton=el("button","secondary-action","Cortar foto");cropButton.type="button";cropButton.disabled=true;form.append(cropButton);
  const photoHint=el("p","pet-request-photo-hint","Selecione a foto do pet. Recortar é opcional — você pode enviar a imagem original.");
  form.append(photoHint);
  let cropper=null,croppedBlob=null,sourceUrl=null;
  file.addEventListener("change",()=>{
   croppedBlob=null;cropButton.disabled=true;
   const chosen=file.files?.[0];if(!chosen)return;
   if(!["image/jpeg","image/png","image/webp"].includes(chosen.type)||chosen.size>5*1024*1024){photoHint.textContent="Use JPG, PNG ou WEBP de até 5 MB.";file.value="";return;}
   if(sourceUrl)URL.revokeObjectURL(sourceUrl);sourceUrl=URL.createObjectURL(chosen);preview.src=sourceUrl;preview.hidden=false;cropButton.disabled=false;photoHint.textContent="Foto selecionada! Você pode enviar assim mesmo ou cortar se quiser.";
  });
  cropButton.addEventListener("click",()=>{
   if(!preview.src||!window.Cropper)return;
   document.querySelector("#request-crop-modal")?.remove();
   const cropOverlay=el("div","editor-overlay");cropOverlay.id="request-crop-modal";
   const cropPanel=el("section","editor-panel crop-panel");cropPanel.append(el("h2","","Ajustar foto do pet"));
   const cropImage=el("img","crop-image");cropImage.src=preview.src;cropPanel.append(cropImage);
   const actions=el("div","editor-actions"),cancel=el("button","button-secondary","Cancelar"),ok=el("button","","Usar foto");cancel.type=ok.type="button";actions.append(cancel,ok);cropPanel.append(actions);cropOverlay.append(cropPanel);document.body.append(cropOverlay);
   const cleanup=()=>{if(cropper){cropper.destroy();cropper=null;}cropOverlay.remove();};
   cancel.addEventListener("click",cleanup);
   cropper=new window.Cropper(cropImage,{viewMode:1,dragMode:"move",aspectRatio:1,autoCropArea:.9,responsive:true,background:false});
   ok.addEventListener("click",()=>{ok.disabled=true;cropper.getCroppedCanvas({width:700,height:700,imageSmoothingQuality:"high"}).toBlob(blob=>{if(!blob){photoHint.textContent="Não foi possível recortar a foto.";ok.disabled=false;return;}croppedBlob=blob;preview.src=URL.createObjectURL(blob);photoHint.textContent="Foto recortada e pronta para enviar.";cleanup();},"image/jpeg",.88);});
  });
  const price=field("Quanto você gostaria de pagar? (R$)","offered_price","number");price.min="0.01";price.step="0.01";price.placeholder="Ex.: 35,00";price.inputMode="decimal";
  const hint=el("p","pet-request-deadline","⏳ As encomendas normalmente levam de 1 a 3 dias. O prazo pode ser maior dependendo da dificuldade de encontrar o pet.");
  const send=el("button","","Enviar proposta");send.type="submit";form.append(hint,send);
  const notice=el("p","purchase-notice");form.append(notice);
  form.addEventListener("submit",async event=>{
   event.preventDefault();
   const chosen=file.files?.[0];
   if(!chosen){notice.textContent="Selecione uma foto do pet antes de enviar.";return;}
   const amount=Number(String(price.value).replace(",","."));
   if(!Number.isFinite(amount)||amount<=0){notice.textContent="Informe um valor válido.";return;}
   send.disabled=true;send.textContent="Enviando...";
   const imageBlob=croppedBlob||chosen;
   const imageType=croppedBlob?"image/jpeg":chosen.type;
   const imageExt=croppedBlob?"jpg":({"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[chosen.type]||"jpg");
   const path=currentUser.id+"/"+crypto.randomUUID()+"."+imageExt;
   try{
    const {error:uploadError}=await supabase.storage.from("order-request-images").upload(path,imageBlob,{contentType:imageType,upsert:false});
    if(uploadError)throw uploadError;
    const {data,error}=await supabase.from("pet_requests").insert({
     user_id:currentUser.id,customer_name:name.value.trim(),customer_email:currentUser.email,
     roblox_nick:nick.value.trim(),image_path:path,offered_price:amount
    }).select("id,created_at").single();
    if(error)throw error;
    try{if(window.emailjs)await window.emailjs.send(EMAILJS_SERVICE_ID,EMAILJS_ORDER_TEMPLATE_ID,{
     to_email:"raquelgata780@gmail.com",order_code:"Encomenda "+data.id.slice(0,8),order_id:data.id,
     customer_name:name.value.trim(),customer_email:currentUser.email,roblox_nick:nick.value.trim(),
     pet_name:"Nova proposta de encomenda",pet_variation:"",pet_price:money(amount),order_total:money(amount),
     order_items:"Imagem do pet anexada no painel administrativo.",order_date:new Date().toLocaleString("pt-BR"),
     message:"Nova proposta de encomenda recebida. Acesse o painel Raky Pets para avaliar."
    });}catch(mailError){console.warn("Aviso de nova proposta por e-mail não enviado:",mailError);}
    form.reset();preview.hidden=true;croppedBlob=null;cropButton.disabled=true;
    const success=el("section","pet-request-success");
    success.setAttribute("role","status");success.setAttribute("aria-live","assertive");
    success.append(el("div","pet-request-success-icon","✓"));
    success.append(el("p","pet-request-success-kicker","ENVIO CONFIRMADO"));
    success.append(el("h2","","Sua proposta foi enviada com sucesso!"));
    success.append(el("p","","Recebemos sua encomenda. Ela já está registrada e aguardando avaliação da vendedora."));
    success.append(el("p","pet-request-success-note","Você poderá acompanhar o andamento e ver a resposta em “Meus pedidos”."));
    const goOrders=el("button","pet-request-success-button","Ver meus pedidos");
    goOrders.type="button";goOrders.addEventListener("click",()=>{overlay.remove();accountArea.hidden=false;requestArea.hidden=false;accountArea.scrollIntoView({behavior:"smooth",block:"start"});loadRequests();});
    success.append(goOrders);panel.replaceChildren(close,success);
    await loadRequests();
   }catch(error){console.error(error);notice.textContent="Não foi possível enviar a proposta: "+error.message;send.disabled=false;send.textContent="Tentar novamente";}
  });
  panel.append(close,title,intro,form);overlay.append(panel);overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});document.body.append(overlay);
 }
 requestButton.addEventListener("click",()=>{
  if(!currentUser){openForm();return;}
  requestArea.hidden=false;requestArea.scrollIntoView({behavior:"smooth",block:"start"});loadRequests();
  openForm();
 });
 async function loadRequests(){
  if(!currentUser){list.replaceChildren(el("p","account-empty","Entre com Google para acompanhar suas propostas."));return;}
  const {data,error}=await supabase.from("pet_requests").select("*").eq("user_id",currentUser.id).order("created_at",{ascending:false});
  if(error){list.replaceChildren(el("p","account-empty","Não foi possível carregar suas propostas: "+error.message));return;}
  list.replaceChildren();
  if(!data?.length){list.append(el("p","account-empty","Você ainda não enviou propostas de encomenda."));return;}
  const labels={pending:"Aguardando avaliação",countered:"Você recebeu uma contraproposta",accepted:"Proposta aceita pela vendedora",declined:"Proposta recusada",counter_accepted:"Contraproposta aceita",counter_rejected:"Contraproposta recusada",completed:"Encomenda concluída 🎉",cancelled:"Encomenda cancelada"};
  const chatRequests=data.filter(r=>["accepted","counter_accepted","completed"].includes(r.status));
  const ids=chatRequests.map(r=>r.id);let grouped={};
  const {data:messages}=ids.length?await supabase.from("pet_request_messages").select("*").in("request_id",ids).order("created_at",{ascending:true}):{data:[]};
  for(const m of messages||[])(grouped[m.request_id]||=[]).push(m);
  for(const req of data){
   const card=el("article","pet-request-card"),top=el("div","pet-request-card-top");
   top.append(el("strong","","Proposta de "+money(req.offered_price)),el("time","",new Date(req.created_at).toLocaleString("pt-BR")));card.append(top);
   const {data:imageData}=await supabase.storage.from("order-request-images").createSignedUrl(req.image_path,3600);
   if(imageData?.signedUrl){const img=el("img","pet-request-card-image");img.src=imageData.signedUrl;img.alt="Pet solicitado";card.append(img);}
   card.append(el("p","pet-request-status",labels[req.status]||req.status));
   if(req.cancel_reason)card.append(el("p","pet-request-cancel-reason","Motivo do cancelamento: "+req.cancel_reason));
   if(!["completed","cancelled","declined","counter_rejected"].includes(req.status)){
    const raise=el("button","secondary-action","⚡ Aumentar valor para tentar agilizar");
    raise.type="button";
    raise.addEventListener("click",async()=>{
     const raw=prompt("Digite o novo valor da sua oferta. Ele precisa ser maior que "+money(req.offered_price)+". Você não poderá diminuir o valor.");
     if(raw===null)return;
     const value=Number(String(raw).replace(",","."));
     if(!Number.isFinite(value)||value<=Number(req.offered_price)){alert("O novo valor precisa ser maior que "+money(req.offered_price)+".");return;}
     raise.disabled=true;
     const {error}=await supabase.rpc("raise_pet_request_offer",{p_request_id:req.id,p_new_price:value});
     if(error){alert("Não foi possível aumentar a oferta: "+error.message);raise.disabled=false;return;}
     await loadRequests();
    });
    card.append(raise);
   }
   if(req.status==="countered"){
    card.append(el("p","pet-request-counter","A vendedora propôs: "+money(req.counter_price)+(req.seller_message?" · "+req.seller_message:"")));
    const actions=el("div","pet-request-actions"),yes=el("button","","Aceitar contraproposta"),no=el("button","secondary-action","Não aceitar");yes.type=no.type="button";
    yes.addEventListener("click",()=>respond(req.id,"accept",yes,no));no.addEventListener("click",()=>respond(req.id,"reject",no,yes));actions.append(yes,no);card.append(actions);
   }
   if(["accepted","counter_accepted","completed"].includes(req.status)){
    const wrap=el("div","order-chat-wrap pet-request-chat-wrap");
    const toggle=el("button","order-chat-toggle","💬");toggle.type="button";toggle.title="Conversar com a vendedora";toggle.setAttribute("aria-expanded","false");
    const section=el("section","order-conversation");section.hidden=true;
    const heading=el("div","order-chat-heading");heading.append(el("strong","","Conversa com a vendedora"));
    const close=el("button","order-chat-close","Fechar");close.type="button";close.addEventListener("click",()=>{section.hidden=true;toggle.setAttribute("aria-expanded","false");});heading.append(close);section.append(heading);
    const msgList=el("div","order-message-list");
    for(const m of grouped[req.id]||[]){const bubble=el("article","order-message "+(m.sender_role==="seller"?"from-seller":"from-customer"));bubble.append(el("span","order-message-author",m.sender_role==="seller"?"Vendedora":"Você"),el("p","",m.message),el("time","order-message-date",new Date(m.created_at).toLocaleString("pt-BR")));msgList.append(bubble);}
    if(!(grouped[req.id]||[]).length)msgList.append(el("p","order-conversation-empty","Ainda não há mensagens. Envie uma mensagem para combinar a entrega."));
    section.append(msgList);
    if(req.status!=="completed"){
     const form=document.createElement("form");form.className="order-message-form";
     const input=document.createElement("textarea");input.rows=2;input.maxLength=2000;input.placeholder="Escreva uma mensagem...";
     const send=el("button","","Enviar");send.type="submit";form.append(input,send);
     form.addEventListener("submit",async e=>{e.preventDefault();const body=input.value.trim();if(!body)return;send.disabled=true;const {error}=await supabase.from("pet_request_messages").insert({request_id:req.id,sender_id:currentUser.id,sender_role:"customer",message:body});if(error){alert("Não foi possível enviar: "+error.message);send.disabled=false;return;}await loadRequests();});
     section.append(form);
    }else{section.append(el("p","order-conversation-empty","Esta encomenda foi concluída. A conversa está encerrada."));}
    toggle.addEventListener("click",()=>{section.hidden=!section.hidden;toggle.setAttribute("aria-expanded",String(!section.hidden));});
    wrap.append(toggle,section);card.append(wrap);
   }
   list.append(card);
  }
 }
 async function respond(id,response,button,other){
  button.disabled=true;if(other)other.disabled=true;
  const {error}=await supabase.rpc("respond_to_pet_request",{p_request_id:id,p_response:response});
  if(error){alert("Não foi possível registrar sua resposta: "+error.message);button.disabled=false;if(other)other.disabled=false;return;}
  await loadRequests();
 }
 supabase.auth.onAuthStateChange((_event,session)=>{currentUser=session?.user||null;requestButton.textContent=currentUser?"✧ Encomendar pet":"✧ Encomendar pet";if(currentUser)loadRequests();});
 supabase.auth.getSession().then(({data})=>{currentUser=data.session?.user||null;if(currentUser)loadRequests();});
 const originalOpen=window.setInterval(()=>{if(!accountArea.hidden&&currentUser)loadRequests();},30000);
}
