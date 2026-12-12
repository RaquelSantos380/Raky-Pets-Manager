const style=document.createElement("style");
style.textContent=`
.sell-pet-header-link{display:flex;width:max-content;max-width:calc(100% - 32px);margin:9px auto 0;padding:9px 16px;border:1px solid #dce9d6;border-radius:999px;background:#f5f9f1;color:#426c43;font-weight:700;font-size:.9rem;box-shadow:0 3px 12px #294b2510}
.quick-tour-shade{position:fixed;inset:0;z-index:1500;background:#142016a8}
.quick-tour-focus{position:fixed;z-index:1501;border:3px solid #a5d48f;border-radius:16px;box-shadow:0 0 0 9999px #142016a8,0 0 0 5px #a5d48f55;pointer-events:none;transition:all .22s ease}
.quick-tour-card{position:fixed;z-index:1502;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(390px,calc(100vw - 28px));padding:17px;border-radius:20px;background:white;color:#263329;box-shadow:0 14px 44px #0004}
.quick-tour-card:before{content:"";position:absolute;top:-9px;left:var(--arrow-x,50%);width:17px;height:17px;background:white;transform:translateX(-50%) rotate(45deg)}
.quick-tour-count{font-size:.75rem;font-weight:800;letter-spacing:.08em;color:#5b8654}
.quick-tour-card h2{font-size:1.15rem;margin:5px 0}.quick-tour-card p{font-size:.9rem;line-height:1.45;color:#647064;margin:0 0 14px}
.quick-tour-actions{display:flex;gap:8px}.quick-tour-actions button{min-height:42px;border:0;border-radius:12px;padding:9px 14px;font-weight:800;cursor:pointer}
.quick-tour-next{flex:1;background:#477b4c;color:white}.quick-tour-skip{background:#f0f3ed;color:#5c675b}
.quick-tour-focus:after{content:"";position:absolute;left:50%;top:-19px;border:9px solid transparent;border-bottom-color:#a5d48f;transform:translateX(-50%)}
`;
document.head.append(style);
function startTour(){
 if(document.querySelector(".quick-tour-card"))return;
 const steps=[
  {selector:"#pet-grid",title:"Escolha seus pets 🐾",body:"Toque em um pet do catálogo para ver e adicionar ao carrinho."},
  {selector:".request-pet-button",title:"Não encontrou o que procura?",body:"Use “Encomendar pet” para pedir um pet que não está no catálogo."},
  {selector:".sell-pet-header-link",title:"Tem um pet para vender?",body:"Aqui você pode oferecer seu pet para a Raky Pets avaliar."},
  {selector:".cart-bar",title:"Sua seleção fica aqui 🛒",body:"Os pets escolhidos aparecem no carrinho para você conferir e finalizar."}
 ];
 let index=0;
 const shade=document.createElement("div");shade.className="quick-tour-shade";
 const focus=document.createElement("div");focus.className="quick-tour-focus";
 const card=document.createElement("section");card.className="quick-tour-card";card.setAttribute("role","dialog");card.setAttribute("aria-modal","true");
 card.innerHTML='<div class="quick-tour-count"></div><h2></h2><p></p><div class="quick-tour-actions"><button class="quick-tour-skip" type="button">Pular</button><button class="quick-tour-next" type="button">Próximo</button></div>';
 document.body.append(shade,focus,card);
 const title=card.querySelector("h2"),body=card.querySelector("p"),count=card.querySelector(".quick-tour-count"),next=card.querySelector(".quick-tour-next");
 const close=()=>{shade.remove();focus.remove();card.remove();};
 function render(){
  let step=steps[index],target=document.querySelector(step.selector);
  if(!target){index++;if(index>=steps.length){close();return;}render();return;}
  target.scrollIntoView({behavior:"smooth",block:"center"});
  count.textContent="DICA "+(index+1)+" DE "+steps.length;title.textContent=step.title;body.textContent=step.body;
  next.textContent=index===steps.length-1?"Começar a explorar":"Próximo";
  requestAnimationFrame(()=>{const r=target.getBoundingClientRect(),pad=6;focus.style.left=(r.left-pad)+"px";focus.style.top=(r.top-pad)+"px";focus.style.width=(r.width+pad*2)+"px";focus.style.height=(r.height+pad*2)+"px";});
 }
 card.querySelector(".quick-tour-skip").addEventListener("click",close);
 next.addEventListener("click",()=>{index++;if(index>=steps.length){close();return;}render();});
 shade.addEventListener("click",close);render();
}
(async()=>{
 try{
  const key="raky_interactive_tour_seen_v1";
  if(localStorage.getItem(key)==="1")return;
  localStorage.setItem(key,"1");
  window.setTimeout(startTour,1300);
 }catch(error){console.warn("Tour indisponível:",error);}
})();
