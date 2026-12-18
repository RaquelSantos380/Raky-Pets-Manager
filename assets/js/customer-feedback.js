import { supabase, isSupabaseConfigured } from "./supabaseClient.js";

const footer=document.querySelector(".site-footer");
if(footer&&isSupabaseConfigured){
 const area=document.createElement("section");
 area.className="raky-feedback-area";
 area.innerHTML='<div class="raky-feedback-heading"><div><p class="raky-feedback-kicker">AVALIAÇÕES</p><h2>O que os clientes dizem</h2><p>Experiências reais de quem já recebeu seu pet. 💚</p></div></div><div class="raky-feedback-public-list" aria-live="polite"><p class="raky-feedback-empty">Carregando avaliações...</p></div>';
 const contact=document.createElement("section");
 contact.className="raky-feedback-contact-area";
 contact.innerHTML='<div class="raky-feedback-contact-copy"><span class="raky-feedback-contact-icon" aria-hidden="true">💬</span><div><p class="raky-feedback-kicker">FALE COM A RAKY PETS</p><h2>Tem uma sugestão ou feedback?</h2><p>Envie uma mensagem privada para ajudar a melhorar a loja. Esta área é separada das avaliações públicas.</p></div></div><button type="button" class="raky-feedback-open">Enviar feedback privado</button>';
 footer.before(area,contact);
 const list=area.querySelector(".raky-feedback-public-list");
 const openButton=contact.querySelector(".raky-feedback-open");
 let currentUser=null;
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const stars=n=>"★".repeat(Number(n)||0)+"☆".repeat(5-(Number(n)||0));
 async function loadPublic(){
  const {data,error}=await supabase.from("customer_feedback").select("id,customer_name,anonymous,rating,message,proof_path,created_at").eq("visibility","public").eq("approved",true).order("created_at",{ascending:false}).limit(12);
  list.replaceChildren();
  if(error){list.append(el("p","raky-feedback-empty","As avaliações estarão disponíveis em breve."));console.warn("Feedback público:",error.message);return;}
  if(!data?.length){list.append(el("p","raky-feedback-empty","Ainda não há avaliações publicadas. Seja a primeira pessoa a compartilhar sua experiência!"));return;}
  for(const item of data){
   const card=el("article","raky-feedback-card");
   const top=el("div","raky-feedback-card-top");
   top.append(el("strong","",item.anonymous?"Cliente anônimo":(item.customer_name||"Cliente Raky Pets")),el("span","raky-feedback-stars",stars(item.rating)));
   card.append(top,el("p","raky-feedback-message",item.message),el("small","raky-feedback-verified","✓ Compra verificada"));
   if(item.proof_path){
    const {data:file}=await supabase.storage.from("raky-feedback-images").createSignedUrl(item.proof_path,3600);
    if(file?.signedUrl){const img=el("img","raky-feedback-proof");img.src=file.signedUrl;img.alt="Foto da avaliação — toque para ampliar";img.loading="lazy";
     const photoButton=el("button","raky-feedback-photo-button");photoButton.type="button";photoButton.setAttribute("aria-label","Ampliar foto da avaliação");
     photoButton.append(img);photoButton.addEventListener("click",()=>showPhoto(file.signedUrl));card.append(photoButton);}
   }
   list.append(card);
  }
 }
 function showPhoto(src){
  document.querySelector("#raky-feedback-photo-modal")?.remove();
  const overlay=el("div","raky-feedback-photo-overlay");overlay.id="raky-feedback-photo-modal";
  const dialog=el("div","raky-feedback-photo-dialog");dialog.setAttribute("role","dialog");dialog.setAttribute("aria-modal","true");dialog.setAttribute("aria-label","Foto da avaliação");
  const close=el("button","raky-feedback-photo-close","✕");close.type="button";close.setAttribute("aria-label","Fechar foto");
  const image=el("img","raky-feedback-photo-full");image.src=src;image.alt="Foto enviada na avaliação";
  close.addEventListener("click",()=>overlay.remove());
  overlay.addEventListener("click",event=>{if(event.target===overlay)overlay.remove();});
  dialog.append(close,image);overlay.append(dialog);document.body.append(overlay);
  close.focus();
  overlay.addEventListener("keydown",event=>{if(event.key==="Escape")overlay.remove();});
 }
 function showForm(){
  if(!currentUser){alert("Entre com Google para enviar seu feedback. Assim podemos manter as avaliações vinculadas à sua conta.");document.querySelector(".account-login-button")?.click();return;}
  document.querySelector("#raky-feedback-modal")?.remove();
  const overlay=el("div","purchase-overlay");overlay.id="raky-feedback-modal";
  const panel=el("section","purchase-panel raky-feedback-panel");panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");
  const close=el("button","purchase-close","✕");close.type="button";close.addEventListener("click",()=>overlay.remove());
  const title=el("h2","","Compartilhe sua experiência");
  const intro=el("p","raky-feedback-form-intro","Você pode enviar uma sugestão privada ou compartilhar uma avaliação da sua compra. Avaliações públicas e fotos passam por aprovação antes de aparecer na loja.");
  const form=document.createElement("form");form.className="purchase-form";
  const typeLabel=el("label","","Tipo de feedback");
  const type=document.createElement("select");type.name="visibility";
  type.add(new Option("Sugestão ou crítica privada","private"));
  type.add(new Option("Avaliação pública (após aprovação)","public"));
  typeLabel.append(type);form.append(typeLabel);
  const orderLabel=el("label","","Pedido entregue");
  const order=document.createElement("select");order.name="order_id";order.add(new Option("Selecione seu pedido entregue",""));
  orderLabel.append(order);form.append(orderLabel);
  const orderHint=el("small","raky-feedback-hint","Para publicar uma avaliação verificada, selecione um pedido marcado como Pet entregue.");
  form.append(orderHint);
  const ratingLabel=el("label","","Sua avaliação");
  const rating=document.createElement("select");for(let i=5;i>=1;i--)rating.add(new Option(stars(i)+" ("+i+"/5)",String(i)));
  ratingLabel.append(rating);form.append(ratingLabel);
  const messageLabel=el("label","","Conte como foi sua experiência");
  const message=document.createElement("textarea");message.rows=4;message.maxLength=1000;message.minLength=5;message.required=true;message.placeholder="Escreva sua opinião, sugestão ou experiência...";
  messageLabel.append(message);form.append(messageLabel);
  const anonymousLabel=el("label","raky-feedback-check","");const anonymous=document.createElement("input");anonymous.type="checkbox";anonymous.checked=false;anonymousLabel.append(anonymous,document.createTextNode(" Mostrar como cliente anônimo na avaliação pública"));form.append(anonymousLabel);
  const imageLabel=el("label","","Foto opcional (JPG, PNG ou WEBP · até 5 MB)");
  const image=document.createElement("input");image.type="file";image.accept="image/jpeg,image/png,image/webp";imageLabel.append(image);form.append(imageLabel);
  const imageHint=el("small","raky-feedback-hint","A foto é opcional. Se enviar, ela aparecerá pequena na avaliação e poderá ser ampliada ao tocar.");form.append(imageHint);
  const notice=el("p","purchase-notice");const send=el("button","","Enviar feedback");send.type="submit";form.append(send,notice);
  const sync=()=>{const pub=type.value==="public";orderLabel.hidden=!pub;orderHint.hidden=!pub;anonymousLabel.hidden=!pub;order.required=pub;};
  type.addEventListener("change",sync);sync();
  (async()=>{
   const {data,error}=await supabase.from("orders").select("id,order_code,status").eq("user_id",currentUser.id).eq("status","delivered").order("created_at",{ascending:false});
   if(error){orderHint.textContent="Não foi possível carregar seus pedidos entregues: "+error.message;return;}
   for(const row of data||[])order.add(new Option(row.order_code||("Pedido "+row.id.slice(0,8)),row.id));
   if(!data?.length)orderHint.textContent="Ainda não encontramos pedidos entregues vinculados à sua conta. Você pode enviar feedback privado normalmente.";
  })();
  form.addEventListener("submit",async e=>{
   e.preventDefault();const isPublic=type.value==="public";
   if(isPublic&&!order.value){notice.textContent="Selecione um pedido entregue para publicar uma avaliação verificada.";return;}
   const file=image.files?.[0];
   if(file&&(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024)){notice.textContent="Escolha uma imagem JPG, PNG ou WEBP de até 5 MB.";return;}
   send.disabled=true;send.textContent="Enviando...";
   let path=null;
   try{
    if(file){const ext=({ "image/jpeg":"jpg","image/png":"png","image/webp":"webp"})[file.type];path=currentUser.id+"/reviews/"+crypto.randomUUID()+"."+ext;const {error}=await supabase.storage.from("raky-feedback-images").upload(path,file,{contentType:file.type,upsert:false});if(error)throw error;}
    const displayName=String(currentUser.user_metadata?.full_name||currentUser.user_metadata?.name||currentUser.email?.split("@")[0]||"Cliente Raky Pets").slice(0,100);
    const {error}=await supabase.from("customer_feedback").insert({user_id:currentUser.id,order_id:isPublic?order.value:null,customer_name:displayName,anonymous:isPublic&&anonymous.checked,visibility:isPublic?"public":"private",rating:Number(rating.value),message:message.value.trim(),proof_path:path,approved:false});
    if(error)throw error;
    notice.textContent=isPublic?"Avaliação enviada! Ela ficará aguardando aprovação antes de aparecer na loja. 💚":"Feedback enviado em privado! Só a vendedora poderá ler. Obrigada por ajudar a melhorar a loja. 💚";
    form.reset();send.textContent="Enviado!";
    window.setTimeout(()=>overlay.remove(),1800);
   }catch(error){if(path)await supabase.storage.from("raky-feedback-images").remove([path]);notice.textContent="Não foi possível enviar: "+error.message;send.disabled=false;send.textContent="Tentar novamente";}
  });
  panel.append(close,title,intro,form);overlay.append(panel);overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});document.body.append(overlay);
 }
 openButton.addEventListener("click",showForm);
 supabase.auth.getSession().then(({data})=>{currentUser=data.session?.user||null;});
 supabase.auth.onAuthStateChange((_event,session)=>{currentUser=session?.user||null;});
 loadPublic();
}
