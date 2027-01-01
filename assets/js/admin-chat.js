import { supabase, isSupabaseConfigured } from "./supabaseClient.js";
const nav=document.querySelector(".admin-tabs"),dashboard=document.querySelector("#dashboard-view");
if(nav&&dashboard&&isSupabaseConfigured){
 const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
 const tab=node("button","button-secondary","💬 Chat");tab.type="button";tab.id="show-customer-chat-button";
 const badge=node("span","chat-admin-badge","0");badge.hidden=true;tab.append(badge);nav.append(tab);
 const view=node("section","admin-chat-view");view.hidden=true;
 const heading=node("div","orders-heading"),headingText=node("div","");headingText.append(node("p","eyebrow","ATENDIMENTO"),node("h2","","💬 Conversas com clientes"));const refreshBtn=node("button","button-secondary","Atualizar");refreshBtn.type="button";heading.append(headingText,refreshBtn);
 const settings=node("section","chat-owner-settings"),settingsTitle=node("strong","","Perfil da loja no chat");
 const nameInput=document.createElement("input");nameInput.maxLength=80;nameInput.value="Raky Pets";nameInput.setAttribute("aria-label","Nome exibido no chat");
 const avatarInput=document.createElement("input");avatarInput.type="file";avatarInput.accept="image/jpeg,image/png,image/webp";
 const saveSettings=node("button","button-secondary","Salvar nome");saveSettings.type="button";const settingsStatus=node("small","muted","Até enviar uma foto, o avatar será a inicial R.");
 settings.append(settingsTitle,nameInput,saveSettings,avatarInput,settingsStatus);
 const layout=node("div","admin-chat-layout"),list=node("div","admin-chat-list"),conversationView=node("section","admin-chat-conversation");
 const back=node("button","button-secondary","← Voltar para conversas");back.type="button";back.className="chat-back";
 const conversationTitle=node("div","admin-chat-conversation-title","Selecione uma conversa");const messages=node("div","admin-chat-messages");
 const form=document.createElement("form");form.className="admin-chat-form";const input=document.createElement("textarea");input.rows=2;input.maxLength=2000;input.placeholder="Responder à cliente...";input.required=true;const send=node("button","","Enviar resposta");send.type="submit";form.append(input,send);
 conversationView.append(back,conversationTitle,messages,form);layout.append(list,conversationView);view.append(heading,settings,layout);dashboard.append(view);
 let active=false,currentId=null,owner={name:"Raky Pets",avatar:null},channel=null;
 function avatar(parent,url,initial){parent.replaceChildren();if(url){const img=node("img","","");img.src=url;img.alt="";img.onerror=()=>{parent.textContent=(initial||"R").slice(0,1).toUpperCase();};parent.append(img);}else parent.textContent=(initial||"R").slice(0,1).toUpperCase();}
 async function loadOwner(){const {data}=await supabase.from("shop_settings").select("chat_owner_name,chat_owner_avatar_url").eq("id",1).maybeSingle();if(data){owner={name:data.chat_owner_name||"Raky Pets",avatar:data.chat_owner_avatar_url||null};nameInput.value=owner.name;settingsStatus.textContent=owner.avatar?"Foto da loja configurada.":"Avatar usando a inicial R.";}}
 async function loadMessages(id){
  const {data,error}=await supabase.from("customer_chat_messages").select("*").eq("customer_id",id).order("created_at",{ascending:true});
  if(error){messages.replaceChildren(node("p","muted",error.message));return;}
  messages.replaceChildren();
  for(const m of data||[]){
   const seller=m.sender_role==="seller",bubble=node("article","admin-chat-bubble "+(seller?"from-store":"from-customer"));
   if(seller){const author=node("div","raky-chat-author"),av=node("span","raky-chat-mini-avatar");avatar(av,owner.avatar,"R");author.append(av,node("strong","",owner.name),node("span","raky-chat-reply-mark","↗ Você respondeu"));bubble.append(author);}
   else bubble.append(node("strong","", "Cliente"));
   bubble.append(node("p","",m.message),node("time","",new Date(m.created_at).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"})));messages.append(bubble);
  }
  messages.scrollTop=messages.scrollHeight;
  const ids=(data||[]).filter(m=>m.sender_role==="customer"&&!m.read_at).map(m=>m.id);
  if(ids.length)await supabase.from("customer_chat_messages").update({read_at:new Date().toISOString()}).in("id",ids);
  await paintList();
 }
 async function paintList(){
  const {data,error}=await supabase.from("customer_chat_conversations").select("*").order("updated_at",{ascending:false});
  if(error){list.replaceChildren(node("p","muted",error.message));return;}
  list.replaceChildren();let total=0;
  for(const c of data||[]){
   const [last,unreadRes]=await Promise.all([
    supabase.from("customer_chat_messages").select("sender_role,message,created_at").eq("customer_id",c.customer_id).order("created_at",{ascending:false}).limit(1).maybeSingle(),
    supabase.from("customer_chat_messages").select("id",{count:"exact",head:true}).eq("customer_id",c.customer_id).eq("sender_role","customer").is("read_at",null)
   ]);
   const count=unreadRes.count||0;total+=count;
   const item=node("button","admin-chat-thread"+(currentId===c.customer_id?" active":"" ));
   const av=node("span","raky-chat-avatar");avatar(av,c.customer_avatar_url,c.customer_name?.slice(0,1)||"C");
   const info=node("span","admin-chat-thread-info");info.append(node("strong","",c.customer_name||"Cliente"),node("small","",last.data?.message||"Inicie a conversa"));
   if(last.data?.sender_role==="seller")info.append(node("small","chat-you-replied","↗ Você respondeu"));
   const countBadge=node("span","admin-chat-unread",String(count));countBadge.hidden=count===0;item.append(av,info,countBadge);
   item.addEventListener("click",async()=>{currentId=c.customer_id;conversationTitle.replaceChildren();const titleAvatar=node("span","raky-chat-avatar");avatar(titleAvatar,c.customer_avatar_url,c.customer_name?.slice(0,1)||"C");conversationTitle.append(titleAvatar,node("strong","",c.customer_name||"Cliente"));conversationView.classList.add("is-open");await loadMessages(currentId);});
   list.append(item);
  }
  badge.textContent=String(total);badge.hidden=total===0;
 }
 async function open(){
  const {data:{session}}=await supabase.auth.getSession();if(!session?.user){tab.hidden=true;return;}
  const {data:admin}=await supabase.rpc("is_raky_admin");if(!admin){tab.hidden=true;return;}
  tab.hidden=false;active=true;view.hidden=false;
  document.querySelectorAll("#dashboard-view>section").forEach(s=>{if(s!==view)s.hidden=true;});
  await loadOwner();await paintList();
 }
 tab.addEventListener("click",open);nav.addEventListener("click",event=>{if(event.target.closest("button")!==tab){active=false;view.hidden=true;}});refreshBtn.addEventListener("click",()=>{paintList();if(currentId)loadMessages(currentId);});
 back.addEventListener("click",()=>{currentId=null;conversationView.classList.remove("is-open");conversationTitle.textContent="Selecione uma conversa";});
 form.addEventListener("submit",async e=>{
  e.preventDefault();const message=input.value.trim();if(!message||!currentId)return;send.disabled=true;
  const {data:{session}}=await supabase.auth.getSession();if(!session?.user){send.disabled=false;return;}
  const {error}=await supabase.from("customer_chat_messages").insert({customer_id:currentId,sender_id:session.user.id,sender_role:"seller",message});
  if(error){messages.append(node("p","muted",error.message));send.disabled=false;return;}
  await supabase.from("customer_chat_conversations").update({updated_at:new Date().toISOString(),last_message_sender_role:"seller"}).eq("customer_id",currentId);
  input.value="";send.disabled=false;await loadMessages(currentId);
 });
 saveSettings.addEventListener("click",async()=>{
  const {error}=await supabase.from("shop_settings").update({chat_owner_name:nameInput.value.trim()||"Raky Pets"}).eq("id",1);
  settingsStatus.textContent=error?"Não foi possível salvar: "+error.message:"Nome atualizado.";if(!error)await loadOwner();
 });
 avatarInput.addEventListener("change",async()=>{
  const file=avatarInput.files?.[0];if(!file)return;
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){settingsStatus.textContent="Use JPG, PNG ou WEBP de até 5 MB.";return;}
  const path="owner/"+crypto.randomUUID()+"."+({"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[file.type]);
  settingsStatus.textContent="Enviando foto...";
  const {error:uploadError}=await supabase.storage.from("shop-chat-avatars").upload(path,file,{contentType:file.type,upsert:false});
  if(uploadError){settingsStatus.textContent="Falha no upload: "+uploadError.message;return;}
  const {data}=supabase.storage.from("shop-chat-avatars").getPublicUrl(path);
  const {error}=await supabase.from("shop_settings").update({chat_owner_avatar_url:data.publicUrl}).eq("id",1);
  settingsStatus.textContent=error?"Foto enviada, mas não foi possível salvar o perfil: "+error.message:"Foto profissional atualizada.";
  if(!error)await loadOwner();
 });
 async function initializeAdminChat(){const {data:{session}}=await supabase.auth.getSession();if(!session?.user){tab.hidden=true;return;}const {data:allowed}=await supabase.rpc("is_raky_admin");if(!allowed){tab.hidden=true;return;}tab.hidden=false;await paintList();}
 initializeAdminChat();
 supabase.auth.onAuthStateChange(async(_event,session)=>{if(!session?.user){tab.hidden=true;active=false;view.hidden=true;return;}const {data:allowed}=await supabase.rpc("is_raky_admin");tab.hidden=!allowed;if(allowed)await paintList();});
 supabase.channel("raky-customer-chat-admin").on("postgres_changes",{event:"*",schema:"public",table:"customer_chat_messages"},()=>{if(!tab.hidden){paintList();if(active&&currentId)loadMessages(currentId);}}).on("postgres_changes",{event:"*",schema:"public",table:"customer_chat_conversations"},()=>{if(!tab.hidden)paintList();}).subscribe();
 window.setInterval(()=>{if(!tab.hidden){paintList();if(active&&currentId)loadMessages(currentId);}},12000);
}
