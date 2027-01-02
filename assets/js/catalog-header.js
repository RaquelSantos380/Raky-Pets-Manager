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
