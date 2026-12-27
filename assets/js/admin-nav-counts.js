import {supabase} from "./supabaseClient.js";
const nav=document.querySelector(".admin-tabs");
if(nav){
 const targets=[
  {id:"show-orders-button",table:"orders",label:"Pedidos",filter:q=>q.not("status","in","(delivered,cancelled)")},
  {id:"show-seller-pet-offers-button",table:"seller_pet_offers",label:"Compra de pets",filter:q=>q.not("status","in","(completed,declined)")},
  {id:"show-pet-requests-button",table:"pet_requests",label:"Encomendas",filter:q=>q.not("status","in","(completed,cancelled,declined)")},
  {id:"show-customer-feedback-button",table:"customer_feedback",label:"Feedback",filter:q=>q}
 ];
 function paint(id,count){
  const button=document.getElementById(id);if(!button)return;
  let badge=button.querySelector(".nav-count");
  if(!badge){badge=document.createElement("span");badge.className="nav-count";badge.setAttribute("aria-label","Quantidade pendente");button.append(badge);}
  badge.textContent=String(count);badge.classList.toggle("is-zero",count===0);
 }
 async function refresh(){
  for(const target of targets){
   const button=document.getElementById(target.id);if(!button)continue;
   let query=supabase.from(target.table).select("id",{count:"exact",head:true});
   query=target.filter(query);
   const {count,error}=await query;
   if(!error&&Number.isFinite(count))paint(target.id,count);
  }
 }
 supabase.auth.getSession().then(({data})=>{if(data.session?.user)refresh();});
 supabase.auth.onAuthStateChange((event,session)=>{if(session?.user)refresh();});
 for(const target of targets){
  supabase.channel("raky-nav-count-"+target.table).on("postgres_changes",{event:"*",schema:"public",table:target.table},refresh).subscribe();
 }
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
 window.setInterval(refresh,60000);
}
