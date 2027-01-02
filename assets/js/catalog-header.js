const header=document.querySelector(".site-header");
if(header){
  const actions=[
    {selector:".account-button",label:"Conta e login"},
    {selector:".orders-shortcut",label:"Meus pedidos"},
    {selector:".request-pet-button",label:"Encomendar pet"},
    {selector:".raky-chat-launcher",label:"Enviar mensagem"}
  ];
  const found=actions.map(item=>({ ...item,button:header.querySelector(item.selector)})).filter(item=>item.button);
  if(found.length){
    const shell=document.createElement("div");
    shell.className="header-menu-shell";
    const trigger=document.createElement("button");
    trigger.type="button";
    trigger.className="header-menu-trigger";
    trigger.setAttribute("aria-label","Abrir menu da loja");
    trigger.setAttribute("aria-expanded","false");
    trigger.setAttribute("aria-controls","header-actions-menu");
    trigger.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="8" r="3.2"></circle><path d="M5.5 20c.5-3.4 2.8-5.2 6.5-5.2s6 1.8 6.5 5.2"></path></svg><span>Menu</span>';
    const panel=document.createElement("div");
    panel.className="header-menu-panel";
    panel.id="header-actions-menu";
    panel.hidden=true;
    panel.setAttribute("aria-label","Ações da loja");
    found.forEach(item=>{
      const row=document.createElement("div");
      row.className="header-menu-row";
      const label=document.createElement("span");
      label.className="header-menu-label";
      label.textContent=item.label;
      row.append(label,item.button);
      panel.append(row);
      item.button.classList.add("header-menu-action");
      item.button.setAttribute("aria-label",item.label);
      item.button.addEventListener("click",()=>setOpen(false));
    });
    shell.append(trigger,panel);
    header.append(shell);
    function setOpen(open){
      panel.hidden=!open;
      trigger.setAttribute("aria-expanded",String(open));
      trigger.setAttribute("aria-label",open?"Fechar menu da loja":"Abrir menu da loja");
      trigger.classList.toggle("is-open",open);
    }
    trigger.addEventListener("click",()=>setOpen(panel.hidden));
    document.addEventListener("click",event=>{if(!shell.contains(event.target))setOpen(false);});
    document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!panel.hidden){setOpen(false);trigger.focus();}});
  }
}

/* Navegação inferior compacta: atalhos para ações reais da loja. */
const bottomNav=document.createElement("nav");
bottomNav.className="raky-bottom-nav";
bottomNav.setAttribute("aria-label","Navegação da loja");
const navButton=(label,icon,action)=>{const b=document.createElement("button");b.type="button";b.className="raky-bottom-nav-item";b.innerHTML='<span aria-hidden="true">'+icon+'</span><small>'+label+'</small>';b.addEventListener("click",()=>{bottomNav.querySelectorAll(".raky-bottom-nav-item").forEach(item=>item.classList.remove("is-active"));b.classList.add("is-active");action();});bottomNav.append(b);return b;};
const buyNav=navButton("Comprar","🐾",()=>{document.querySelector(".catalog-controls")?.scrollIntoView({behavior:"smooth",block:"start"});document.querySelector("#search-input")?.focus({preventScroll:true});});buyNav.classList.add("is-active");
navButton("Vender","♡",()=>{const sell=document.querySelector(".sell-pet-entry");if(sell)sell.click();else document.querySelector(".request-pet-button")?.click();});
const cartNav=navButton("Carrinho","🛒",()=>{const cart=document.querySelector(".cart-bar");if(cart&&!cart.hidden)cart.click();else{document.querySelector(".catalog-controls")?.scrollIntoView({behavior:"smooth",block:"center"});document.querySelector("#search-input")?.focus({preventScroll:true});}});
const cartBar=document.querySelector(".cart-bar");
if(cartBar){const syncCart=()=>{const hasItems=!cartBar.hidden;cartNav.classList.toggle("has-items",hasItems);cartNav.setAttribute("aria-label",hasItems?cartBar.textContent:"Carrinho vazio. Adicione um pet para começar.");};syncCart();new MutationObserver(syncCart).observe(cartBar,{attributes:true,attributeFilter:["hidden"],childList:true,characterData:true,subtree:true});}
document.body.append(bottomNav);
