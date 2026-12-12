import { supabase } from "./supabaseClient.js";

const STYLE_ID="raky-quick-tutorial-style";
const style=document.createElement("style");
style.id=STYLE_ID;
style.textContent=`
.quick-help-button{display:inline-flex;align-items:center;justify-content:center;gap:7px;margin:12px auto 0;padding:10px 16px;border:1px solid #d8e5d2;border-radius:999px;background:#fff;color:#365b3b;font-weight:700;cursor:pointer}
.quick-help-prompt{position:fixed;z-index:1200;right:16px;bottom:18px;width:min(340px,calc(100vw - 32px));padding:15px;border:1px solid #dce8d7;border-radius:18px;background:#fff;box-shadow:0 12px 40px #17281726;color:#263329}
.quick-help-prompt strong{display:block;margin-bottom:5px}.quick-help-prompt p{margin:0 0 12px;color:#657166;font-size:.9rem;line-height:1.45}
.quick-help-actions{display:flex;gap:8px}.quick-help-actions button{flex:1;min-height:40px;border:0;border-radius:11px;padding:8px 10px;font-weight:700;cursor:pointer}
.quick-help-open{background:#477b4c;color:white}.quick-help-dismiss{background:#f1f4ef;color:#526052}
.quick-help-overlay{position:fixed;inset:0;z-index:1300;display:grid;place-items:center;padding:16px;background:#17221799}
.quick-help-panel{width:min(470px,100%);max-height:min(82vh,720px);overflow:auto;padding:22px;border-radius:22px;background:#fff;color:#29352a;box-shadow:0 20px 60px #0003}
.quick-help-panel h2{margin:0 0 5px;font-size:1.35rem}.quick-help-subtitle{margin:0 0 17px;color:#69766a;font-size:.9rem}
.quick-help-step{display:grid;grid-template-columns:34px 1fr;gap:10px;align-items:start;margin:13px 0}
.quick-help-number{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:#edf5e9;color:#477b4c;font-weight:800}
.quick-help-step strong{display:block;margin-bottom:2px}.quick-help-step p{margin:0;color:#687469;font-size:.9rem;line-height:1.4}
.quick-help-close{width:100%;min-height:44px;margin-top:12px;border:0;border-radius:12px;background:#477b4c;color:white;font-weight:800;cursor:pointer}
`;
document.head.append(style);

const helpButton=document.createElement("button");
helpButton.type="button";helpButton.className="quick-help-button";helpButton.textContent="❔ Como comprar?";
helpButton.setAttribute("aria-haspopup","dialog");
document.querySelector(".site-footer")?.append(helpButton);

function openTutorial(){
 const overlay=document.createElement("div");overlay.className="quick-help-overlay";
 const panel=document.createElement("section");panel.className="quick-help-panel";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-labelledby","quick-help-title");
 panel.innerHTML='<h2 id="quick-help-title">🐾 Como comprar no Raky Pets</h2><p class="quick-help-subtitle">É rapidinho! Siga estes passos para fazer seu pedido.</p><div class="quick-help-step"><span class="quick-help-number">1</span><div><strong>Escolha seus pets</strong><p>Pesquise no catálogo, use os filtros e adicione os pets desejados.</p></div></div><div class="quick-help-step"><span class="quick-help-number">2</span><div><strong>Confira sua encomenda</strong><p>Revise os itens e as quantidades antes de continuar.</p></div></div><div class="quick-help-step"><span class="quick-help-number">3</span><div><strong>Informe seu Roblox</strong><p>Confira se o nick está correto para facilitar a entrega.</p></div></div><div class="quick-help-step"><span class="quick-help-number">4</span><div><strong>Siga as instruções de pagamento</strong><p>Use os dados e orientações exibidos no seu pedido.</p></div></div><div class="quick-help-step"><span class="quick-help-number">5</span><div><strong>Acompanhe o pedido</strong><p>Entre com Google em “Suas encomendas” para acompanhar o status e conversar com a vendedora.</p></div></div><button type="button" class="quick-help-close">Entendi!</button>';
 overlay.append(panel);document.body.append(overlay);
 const close=()=>overlay.remove();panel.querySelector(".quick-help-close").addEventListener("click",close);
 overlay.addEventListener("click",event=>{if(event.target===overlay)close();});
}
helpButton.addEventListener("click",openTutorial);

function showReminder(){
 const prompt=document.createElement("aside");prompt.className="quick-help-prompt";
 prompt.innerHTML='<strong>Primeira vez por aqui? 🐾</strong><p>Se quiser, veja um guia bem rapidinho de como fazer seu pedido. É opcional!</p><div class="quick-help-actions"><button type="button" class="quick-help-open">Ver tutorial</button><button type="button" class="quick-help-dismiss">Agora não</button></div>';
 document.body.append(prompt);
 prompt.querySelector(".quick-help-open").addEventListener("click",()=>{prompt.remove();openTutorial();});
 prompt.querySelector(".quick-help-dismiss").addEventListener("click",()=>prompt.remove());
}

(async()=>{
 try{
  const {data:{session}}=await supabase.auth.getSession();
  if(session?.user)return;
  const key="raky_guest_visit_count_v1";
  let visits=Number(localStorage.getItem(key)||"0");
  visits=Number.isFinite(visits)&&visits>=0?visits:0;
  visits++;
  localStorage.setItem(key,String(visits));
  if(visits===1||visits===3)window.setTimeout(showReminder,900);
 }catch(error){console.warn("Não foi possível verificar o lembrete do tutorial:",error);}
})();
