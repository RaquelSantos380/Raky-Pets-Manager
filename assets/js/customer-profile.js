import {supabase,isSupabaseConfigured} from "./supabaseClient.js";
const header=document.querySelector(".site-header");
if(header&&isSupabaseConfigured){
 const el=(t,c="",v="")=>{const n=document.createElement(t);if(c)n.className=c;if(v!==undefined)n.textContent=v;return n;};
 let user=null;
 const overlay=el("div","raky-profile-overlay");overlay.hidden=true;
 const panel=el("section","raky-profile-panel");panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");
 const close=el("button","raky-profile-close","×");close.type="button";
 const body=el("div","raky-profile-body");panel.append(close,body);overlay.append(panel);document.body.append(overlay);
 const money=n=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(n||0));
 const avatar=(url,name)=>{const a=el("div","raky-profile-avatar");if(url){const i=el("img");i.src=url;i.alt="Foto do perfil";i.onerror=()=>a.textContent=(name||"R").slice(0,1).toUpperCase();a.append(i);}else a.textContent=(name||"R").slice(0,1).toUpperCase();return a;};
 async function load(){
  body.replaceChildren(el("p","raky-profile-loading","Carregando perfil..."));
  if(!user){body.replaceChildren(el("h2","","Seu perfil Raky Pets"),el("p","","Entre com Google para ver seus pontinhos, pedidos e check-in."));const b=el("button","raky-profile-primary","Entrar com Google");b.onclick=()=>document.querySelector(".account-login-button")?.click();body.append(b);return;}
  const meta=user.user_metadata||{},name=String(meta.full_name||meta.name||user.email?.split("@")[0]||"Cliente");
  const [{data:ledger,error:le},{data:check,error:ce},{data:orders,error:oe}]=await Promise.all([
   supabase.from("customer_points_ledger").select("points,description,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(20),
   supabase.from("customer_checkins").select("last_checkin_date,streak_days").eq("user_id",user.id).maybeSingle(),
   supabase.from("orders").select("id,order_code,status,pet_price,final_total,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(10)
  ]);
  body.replaceChildren();const identity=el("div","raky-profile-identity");identity.append(avatar(meta.raky_avatar_url||meta.avatar_url||meta.picture,name));const idtext=el("div");idtext.append(el("h2","",name),el("p","raky-profile-email",user.email||""));identity.append(idtext);body.append(identity);
  const edit=el("div","raky-profile-edit"),nickLabel=el("label","","Nick do perfil"),nick=el("input");nick.value=meta.raky_nick||"";nick.maxLength=40;nick.placeholder="Seu nick";nickLabel.append(nick);
  const photoLabel=el("label","","Mudar fotinha"),photo=el("input");photo.type="file";photo.accept="image/png,image/jpeg,image/webp";photoLabel.append(photo);
  const save=el("button","raky-profile-secondary","Salvar nick");save.type="button";const hint=el("small","raky-profile-hint","");
  save.onclick=async()=>{save.disabled=true;try{const {error}=await supabase.auth.updateUser({data:{raky_nick:nick.value.trim()}});if(error)throw error;hint.textContent="Nick atualizado.";}catch(e){hint.textContent="Erro: "+e.message;}finally{save.disabled=false;}};
  photo.onchange=async()=>{const f=photo.files?.[0];if(!f)return;if(!["image/png","image/jpeg","image/webp"].includes(f.type)||f.size>2097152){hint.textContent="Use JPG, PNG ou WEBP de até 2 MB.";return;}const ext=f.type==="image/png"?"png":f.type==="image/webp"?"webp":"jpg",path=user.id+"/avatar."+ext;hint.textContent="Salvando foto...";try{const {error}=await supabase.storage.from("customer-avatars").upload(path,f,{upsert:true,contentType:f.type});if(error)throw error;const {data}=supabase.storage.from("customer-avatars").getPublicUrl(path);const {error:ue}=await supabase.auth.updateUser({data:{raky_avatar_url:data.publicUrl}});if(ue)throw ue;hint.textContent="Foto atualizada.";await load();}catch(e){hint.textContent="Não foi possível salvar: "+e.message;}};
  edit.append(nickLabel,photoLabel,save,hint);body.append(edit);
  if(le)body.append(el("p","raky-profile-warning","Pontinhos indisponíveis temporariamente."));
  else{const balance=(ledger||[]).reduce((s,x)=>s+Number(x.points||0),0),card=el("section","raky-points-card");card.append(el("span","raky-profile-kicker","SEUS PONTINHOS"),el("strong","raky-points-number",String(balance)),el("p","","1 ponto = R$ 0,01"));const tier=balance>=500?"Diamante":balance>=200?"Ouro":balance>=50?"Prata":"Broto";card.append(el("strong","","Nível "+tier));const track=el("div","raky-level-track"),fill=el("span");fill.style.width=Math.min(100,balance>=500?100:balance>=200?(balance-200)/3:balance>=50?(balance-50)/3:balance*2)+"%";track.append(fill);card.append(track,el("small","","A cada 10 dias seguidos, você ganha 2 pontos."));body.append(card);}
  const streak=Math.max(0,Math.min(9,Number(check?.streak_days||0))),today=new Date().toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"}),done=check?.last_checkin_date===today,cc=el("section","raky-checkin-card");
  cc.append(el("h3","","Check-in diário 🐾"),el("p","",streak?("Faltam só "+(10-streak)+" dias para ganhar 2 pontinhos."):"Comece hoje sua sequência de 10 dias!"));const paws=el("div","raky-paw-row");for(let i=0;i<10;i++)paws.append(el("span",i<streak?"is-lit":"","🐾"));cc.append(paws);const cb=el("button","raky-profile-primary",done?"Check-in de hoje feito ✓":"Fazer check-in de hoje");cb.type="button";cb.disabled=done||Boolean(ce);cb.onclick=async()=>{cb.disabled=true;cb.textContent="Registrando...";const {error}=await supabase.rpc("customer_checkin");if(error){hint.textContent="Check-in não registrado: "+error.message;cb.disabled=false;cb.textContent="Tentar novamente";return;}await load();};cc.append(cb);if(ce)cc.append(el("small","raky-profile-warning","Check-in indisponível."));body.append(cc);
  const oc=el("section","raky-profile-orders");oc.append(el("h3","","Seus pedidos"));if(oe)oc.append(el("p","","Não foi possível carregar pedidos."));else if(!orders?.length)oc.append(el("p","","Seus pedidos aparecerão aqui."));else for(const o of orders){const row=el("div","raky-profile-order");row.append(el("strong","",o.order_code||o.id.slice(0,8)),el("span","",o.status==="delivered"?"Entregue":o.status==="cancelled"?"Cancelado":o.status==="paid"?"Pago":"Em andamento"),el("b","",money(o.final_total??o.pet_price)));oc.append(row);}body.append(oc);
  const hist=el("section","raky-points-history");hist.append(el("h3","","Extrato de pontinhos"));if(!le&&!ledger?.length)hist.append(el("p","","Suas conquistas aparecerão aqui."));for(const x of ledger||[]){const row=el("div","raky-points-row");row.append(el("span","",x.description),el("strong",x.points>0?"positive":"negative",(x.points>0?"+":"")+x.points));hist.append(row);}body.append(hist);
  body.append(el("p","raky-profile-note","O resgate de pontinhos no checkout ainda não está ativo; nenhum desconto será prometido ou aplicado até essa integração ser publicada."));
 }
 async function open(){overlay.hidden=false;const {data:{session}}=await supabase.auth.getSession();user=session?.user||null;await load();close.focus();}
 close.onclick=()=>overlay.hidden=true;overlay.onclick=e=>{if(e.target===overlay)overlay.hidden=true;};document.addEventListener("keydown",e=>{if(e.key==="Escape")overlay.hidden=true;});
 const menu=document.querySelector(".header-menu-panel");if(menu){const row=el("div","header-menu-row"),label=el("span","header-menu-label","SUA CONTA"),b=el("button","header-menu-action","👤 Perfil");b.type="button";b.onclick=()=>{menu.hidden=true;document.querySelector(".header-menu-trigger")?.setAttribute("aria-expanded","false");open();};row.append(label,b);menu.prepend(row);}
 supabase.auth.onAuthStateChange((_e,s)=>{user=s?.user||null;});
}