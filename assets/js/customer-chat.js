import { supabase, isSupabaseConfigured } from "./supabaseClient.js";
const header=document.querySelector(".site-header");
if(header&&isSupabaseConfigured){
 const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
 const moneyless=()=>{};
 let user=null,conversation=null,owner={name:"Raky Pets",avatar:null},unread=0,channel=null;
 const existingLaunchers=[...header.querySelectorAll(".raky-chat-launcher")];
 const launcher=existingLaunchers.shift()||node("button","raky-chat-launcher","💬 Enviar mensagem");
 existingLaunchers.forEach(button=>button.remove());
 launcher.type="button";launcher.className="raky-chat-launcher";launcher.textContent="💬 Enviar mensagem";
 const badge=node("span","raky-chat-badge","0");badge.hidden=true;launcher.append(badge);
 if(!launcher.isConnected)header.append(launcher);
 const panel=node("section","raky-chat-panel");panel.hidden=true;panel.setAttribute("aria-label","Conversa com a loja");
 const top=node("div","raky-chat-top"),ownerAvatar=node("div","raky-chat-avatar","R"),ownerTitle=node("div","raky-chat-owner");
 const title=node("strong","","Raky Pets"),subtitle=node("small","","Atendimento da loja");ownerTitle.append(title,subtitle);
 const close=node("button","raky-chat-close","×");close.type="button";close.setAttribute("aria-label","Fechar conversa");top.append(ownerAvatar,ownerTitle,close);
 const messages=node("div","raky-chat-messages");messages.setAttribute("aria-live","polite");
 const login=node("div","raky-chat-login");login.append(node("p","","Entre com sua conta para conversar com segurança."));const loginBtn=node("button","","Entrar com Google");loginBtn.type="button";loginBtn.addEventListener("click",()=>document.querySelector(".account-login-button")?.click());login.append(loginBtn);
 const form=document.createElement("form");form.className="raky-chat-form";const input=document.createElement("textarea");input.rows=1;input.maxLength=2000;input.placeholder="Escreva sua mensagem...";input.required=true;const send=node("button","","Enviar");send.type="submit";form.append(input,send);
 panel.append(top,messages,login,form);document.body.append(panel);
 function avatar(parent,url,initial){parent.replaceChildren();if(url){const img=node("img","","");img.src=url;img.alt="";img.onerror=()=>{parent.textContent=(initial||"R").slice(0,1).toUpperCase();};parent.append(img);}else parent.textContent=(initial||"R").slice(0,1).toUpperCase();}
 function setOwner(){title.textContent=owner.name||"Raky Pets";subtitle.textContent="Atendimento da loja";avatar(ownerAvatar,owner.avatar,"R");}
 async function loadOwner(){const {data}=await supabase.from("shop_settings").select("chat_owner_name,chat_owner_avatar_url").eq("id",1).maybeSingle();if(data){owner={name:data.chat_owner_name||"Raky Pets",avatar:data.chat_owner_avatar_url||null};setOwner();}}
 async function ensureConversation(){
  const meta=user.user_metadata||{},name=String(meta.full_name||meta.name||user.email?.split("@")[0]||"Cliente").slice(0,100),avatarUrl=meta.avatar_url||meta.picture||null;
  const {data,error}=await supabase.from("customer_chat_conversations").upsert({customer_id:user.id,customer_name:name,customer_avatar_url:avatarUrl},{onConflict:"customer_id"}).select("*").single();
  if(error)throw error;conversation=data;
 }
 function paintMessages(rows){
  messages.replaceChildren();
  for(const row of rows){
   const seller=row.sender_role==="seller",bubble=node("article","raky-chat-bubble "+(seller?"from-store":"from-customer"));
   if(seller){const author=node("div","raky-chat-author"),av=node("span","raky-chat-mini-avatar");avatar(av,owner.avatar,"R");author.append(av,node("strong","",owner.name||"Raky Pets"),node("span","raky-chat-reply-mark","↗ Resposta da loja"));bubble.append(author);}
   bubble.append(node("p","",row.message),node("time","",new Date(row.created_at).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})));messages.append(bubble);
  }
  messages.scrollTop=messages.scrollHeight;
 }
 async function refresh(){
  if(!user)return;
  if(panel.hidden&&!conversation){const {count}=await supabase.from("customer_chat_messages").select("id",{count:"exact",head:true}).eq("customer_id",user.id).eq("sender_role","seller").is("read_at",null);unread=count||0;badge.textContent=String(unread);badge.hidden=unread===0;return;}
  if(!conversation)await ensureConversation();
  const {data,error}=await supabase.from("customer_chat_messages").select("*").eq("customer_id",user.id).order("created_at",{ascending:true});
  if(error)return;
  unread=(data||[]).filter(m=>m.sender_role==="seller"&&!m.read_at).length;
  badge.textContent=String(unread);badge.hidden=unread===0;
  if(panel.hidden)return;
  paintMessages(data||[]);
  const ids=(data||[]).filter(m=>m.sender_role==="seller"&&!m.read_at).map(m=>m.id);
  if(ids.length)await supabase.from("customer_chat_messages").update({read_at:new Date().toISOString()}).in("id",ids);
  unread=0;badge.hidden=true;badge.textContent="0";
 }
 launcher.addEventListener("click",async()=>{
  panel.hidden=!panel.hidden;if(panel.hidden)return;
  login.hidden=Boolean(user);form.hidden=!user;
  if(user){try{await refresh();input.focus();}catch(e){messages.replaceChildren(node("p","raky-chat-error","Não foi possível abrir a conversa. Tente novamente."));}}
 });
 close.addEventListener("click",()=>{panel.hidden=true;});
 form.addEventListener("submit",async e=>{
  e.preventDefault();const message=input.value.trim();if(!message||!user||!conversation)return;
  send.disabled=true;
  const {error}=await supabase.from("customer_chat_messages").insert({customer_id:user.id,sender_id:user.id,sender_role:"customer",message});
  if(error){messages.append(node("p","raky-chat-error",error.message));send.disabled=false;return;}
  await supabase.from("customer_chat_conversations").update({updated_at:new Date().toISOString(),last_message_sender_role:"customer"}).eq("customer_id",user.id);
  input.value="";send.disabled=false;await refresh();
 });
 async function onSession(session){
  user=session?.user||null;login.hidden=Boolean(user);form.hidden=!user;
  if(channel){await supabase.removeChannel(channel);channel=null;}
  if(user){channel=supabase.channel("raky-customer-chat-"+user.id).on("postgres_changes",{event:"*",schema:"public",table:"customer_chat_messages",filter:"customer_id=eq."+user.id},()=>refresh()).subscribe();try{await refresh();}catch{}}
  else{conversation=null;messages.replaceChildren();}
 }
 await loadOwner();
 const {data:{session}}=await supabase.auth.getSession();await onSession(session);
 supabase.auth.onAuthStateChange((_event,session)=>{onSession(session);});
 window.setInterval(()=>{if(user)refresh();},10000);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden&&user)refresh();});
}
