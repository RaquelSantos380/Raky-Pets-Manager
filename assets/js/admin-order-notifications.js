import { supabase } from "./supabaseClient.js";

const button=document.querySelector("#enable-order-notifications");
const status=document.querySelector("#order-notification-status");
let polling=null;
let lastSeenAt=null;
let channel=null;

function setStatus(message){if(status)status.textContent=message;}
function notifyOrder(order){
 if(!("Notification" in window)||Notification.permission!=="granted")return;
 const title="🐾 Novo pedido na Raky Pets!";
 const body=(order.customer_name||"Uma cliente")+" fez o pedido "+(order.order_code||("#"+String(order.id).slice(0,8)))+" · R$ "+Number(order.pet_price||0).toFixed(2).replace(".",",");
 try{
  const notification=new Notification(title,{body,icon:"../favicon.svg",tag:"raky-order-"+order.id,renotify:false});
  notification.onclick=()=>{window.focus();document.querySelector("#show-orders-button")?.click();notification.close();};
 }catch(error){console.warn("Não foi possível mostrar a notificação:",error);}
}
async function checkNewOrders(){
 if(!lastSeenAt)return;
 const {data,error}=await supabase.from("orders").select("id,order_code,customer_name,pet_price,created_at").gt("created_at",lastSeenAt).order("created_at",{ascending:true}).limit(20);
 if(error){console.warn("Falha ao verificar novos pedidos:",error.message);return;}
 for(const order of data||[]){notifyOrder(order);if(order.created_at>lastSeenAt)lastSeenAt=order.created_at;}
}
async function startNotifications(){
 if(!supabase||!button)return;
 if(!("Notification" in window)){setStatus("Este navegador não oferece notificações.");button.disabled=true;return;}
 if(Notification.permission==="denied"){setStatus("Notificações bloqueadas no navegador. Libere nas configurações do site.");button.textContent="Notificações bloqueadas";button.disabled=true;return;}
 button.addEventListener("click",async()=>{
  button.disabled=true;
  try{
   const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();
   if(permission!=="granted"){setStatus("Permissão não concedida. Você pode ativar nas configurações do navegador.");button.disabled=false;return;}
   const {data:{session}}=await supabase.auth.getSession();
   if(!session?.user){setStatus("Entre no painel para ativar os alertas.");button.disabled=false;return;}
   const {data:admin,error}=await supabase.from("admin_users").select("user_id").eq("user_id",session.user.id).maybeSingle();
   if(error||!admin){setStatus("Não foi possível validar a conta administradora.");button.disabled=false;return;}
   lastSeenAt=new Date().toISOString();
   if(polling)clearInterval(polling);
   polling=setInterval(checkNewOrders,15000);
   if(channel)supabase.removeChannel(channel);
   channel=supabase.channel("raky-admin-new-orders").on("postgres_changes",{event:"INSERT",schema:"public",table:"orders"},payload=>{
    const order=payload.new;
    if(!order?.id)return;
    if(order.created_at&&lastSeenAt&&order.created_at>lastSeenAt)lastSeenAt=order.created_at;
    notifyOrder(order);
   }).subscribe();
   button.textContent="🔔 Alertas ativados";
   setStatus("Pronto! Você receberá um aviso quando um novo pedido chegar enquanto o painel estiver aberto.");
  }catch(error){setStatus("Não foi possível ativar: "+error.message);button.disabled=false;}
 });
 if(Notification.permission==="granted"){button.textContent="🔔 Ativar alertas de pedidos";setStatus("Permissão do navegador já concedida. Toque para começar a monitorar.");}
}
startNotifications();
