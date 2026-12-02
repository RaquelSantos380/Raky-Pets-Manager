import { supabase, isSupabaseConfigured } from "./supabaseClient.js";
import { EMAILJS_PUBLIC_KEY, EMAILJS_SERVICE_ID, EMAILJS_ORDER_TEMPLATE_ID } from "./config.js";
const PIX_KEY="62992900737"; const WHATSAPP="5562992900737";

const grid = document.querySelector("#pet-grid");
const count = document.querySelector("#results-count");
const search = document.querySelector("#search-input");
const variation = document.querySelector("#variation-filter");
const sort = document.querySelector("#sort-filter");
let pets = [];

function render() {
  const term = search.value.trim().toLocaleLowerCase("pt-BR");
  let rows = pets.filter((pet) => {
    const text = `${pet.name} ${pet.variation || ""}`.toLocaleLowerCase("pt-BR");
    const matchesVariation = !variation.value ||
      (variation.value === "normal" ? !pet.variation || pet.variation === "Normal" : pet.variation === variation.value);
    return text.includes(term) && matchesVariation && Number(pet.quantity) > 0;
  });

  if (sort.value === "price-asc") rows.sort((a, b) => Number(a.price) - Number(b.price));
  else if (sort.value === "price-desc") rows.sort((a, b) => Number(b.price) - Number(a.price));
  else rows.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  count.textContent = `${rows.length} pet(s) disponível(is)`;
  grid.replaceChildren();

  if (!rows.length) {
    const empty = document.createElement("div");
    empty.className = "state-card";
    empty.textContent = pets.length ? "Nenhum pet encontrado com esses filtros." : "Ainda não há pets publicados.";
    grid.append(empty);
    return;
  }

  for (const pet of rows) {
    const card = document.createElement("article");
    card.className = "pet-card";
    card.tabIndex=0;card.setAttribute("role","button");card.setAttribute("aria-label","Comprar "+pet.name);
    card.addEventListener("click",()=>openPetPurchase(pet));
    card.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openPetPurchase(pet);}});
    const imageWrap = document.createElement("div");
    imageWrap.className = "pet-image-wrap";
    const img = document.createElement("img");
    img.className = "pet-image";
    img.src = pet.image_url || "";
    img.alt = pet.name;
    img.loading = "lazy";
    img.addEventListener("error", () => { img.hidden = true; });
    imageWrap.append(img);

    const info = document.createElement("div");
    info.className = "pet-info";
    const name = document.createElement("h2");
    name.className = "pet-name";
    name.textContent = pet.name;
    const variationText = document.createElement("p");
    variationText.className = "pet-variation";
    variationText.textContent = pet.variation || "Normal";
    const bottom = document.createElement("div");
    bottom.className = "pet-bottom";
    const price = document.createElement("strong");
    price.className = "pet-price";
    price.textContent = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(pet.price));
    const stock = document.createElement("span");
    stock.className = "stock-label";
    stock.textContent = Number(pet.quantity) === 1 ? "1 disponível" : `${pet.quantity} disponíveis`;
    bottom.append(price, stock);
    info.append(name, variationText, bottom);
    card.append(imageWrap, info);
    grid.append(card);
  }
}


function openPetPurchase(pet){
 document.querySelector("#purchase-modal")?.remove();
 const overlay=document.createElement("div");overlay.id="purchase-modal";overlay.className="purchase-overlay";
 const panel=document.createElement("section");panel.className="purchase-panel";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");
 const close=document.createElement("button");close.type="button";close.className="purchase-close";close.textContent="✕";close.onclick=()=>overlay.remove();
 const title=document.createElement("h2");title.textContent="🐾 "+pet.name+" · "+(pet.variation||"Normal");
 const price=document.createElement("p");price.className="purchase-price";price.textContent=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(pet.price));
 const intro=document.createElement("p");intro.textContent="Preencha seus dados para solicitar este pet. O pedido só será confirmado após conferirmos o pagamento.";
 const pix=document.createElement("div");pix.className="pix-box";pix.textContent="Chave Pix (celular): "+PIX_KEY;
 const copy=document.createElement("button");copy.type="button";copy.className="secondary-action";copy.textContent="Copiar chave Pix";copy.onclick=async()=>{try{await navigator.clipboard.writeText(PIX_KEY);copy.textContent="Chave copiada!";}catch{copy.textContent="Copie: "+PIX_KEY;}};
 const wa=document.createElement("a");wa.className="whatsapp-action";wa.target="_blank";wa.rel="noopener";wa.href="https://wa.me/"+WHATSAPP+"?text="+encodeURIComponent("Olá! 🌷 Tenho interesse em comprar o pet "+pet.name+" ("+(pet.variation||"Normal")+") do catálogo da Raky Pets. 🐾");wa.textContent="Conversar pelo WhatsApp";
 const form=document.createElement("form");form.className="purchase-form";
 const field=(labelText,name,type)=>{const l=document.createElement("label");l.textContent=labelText;const i=document.createElement("input");i.name=name;i.type=type||"text";i.required=true;l.append(i);form.append(l);return i;};
 const customer=field("Seu nome","customer_name"),email=field("Seu e-mail","customer_email","email"),nick=field("Nick do Roblox","roblox_nick");
 const ml=document.createElement("label");ml.textContent="Mensagem (opcional)";const msg=document.createElement("textarea");msg.name="message";msg.rows=3;ml.append(msg);form.append(ml);
 const send=document.createElement("button");send.type="submit";send.textContent="Enviar pedido";form.append(send);
 const notice=document.createElement("p");notice.className="purchase-notice";
 form.addEventListener("submit",async e=>{e.preventDefault();send.disabled=true;notice.textContent="Enviando...";
 try{const {data,error}=await supabase.rpc("create_public_order",{p_pet_id:pet.id,p_customer_name:customer.value.trim(),p_customer_email:email.value.trim(),p_roblox_nick:nick.value.trim(),p_customer_message:msg.value.trim()});if(error)throw error;const order=Array.isArray(data)?data[0]:data;
 try{if(window.emailjs)await window.emailjs.send(EMAILJS_SERVICE_ID,EMAILJS_ORDER_TEMPLATE_ID,{pet_name:pet.name,pet_variation:pet.variation||"Normal",pet_price:price.textContent,customer_name:customer.value.trim(),customer_email:email.value.trim(),roblox_nick:nick.value.trim(),message:msg.value.trim(),order_id:order.order_code||order.id});}catch(mailErr){console.warn("Notificação por e-mail falhou",mailErr);}
 notice.textContent="Pedido "+(order.order_code||"recebido")+" registrado! Aguarde nosso contato. O Pix será conferido manualmente antes da entrega.";form.reset();send.textContent="Pedido enviado";
 }catch(err){notice.textContent="Erro ao enviar: "+err.message;send.disabled=false;}});
 panel.append(close,title,price,intro,pix,copy,wa,form,notice);overlay.append(panel);overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});document.body.append(overlay);
}

async function loadCatalog() {
  if (!isSupabaseConfigured) {
    count.textContent = "Configuração pendente";
    grid.innerHTML = '<div class="state-card">O catálogo está pronto para conexão. Configure a URL e a chave pública do Supabase em assets/js/config.js.</div>';
    return;
  }

  count.textContent = "Carregando catálogo...";
  try {
    const response = await fetch("https://tbwqkfdfzldozdrjdylo.supabase.co/functions/v1/smart-worker", {
      method: "GET",
      cache: "no-store",
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`HTTP ${response.status}: ${detail || response.statusText}`);
    }
    const data = await response.json();
    pets = Array.isArray(data?.pets) ? data.pets : [];
    render();
  } catch (error) {
    count.textContent = "Não foi possível carregar";
    grid.replaceChildren();
    const errorCard = document.createElement("div");
    errorCard.className = "state-card";
    errorCard.textContent = "Falha técnica: " + (error.message || "Não foi possível acessar o catálogo");
    grid.append(errorCard);
    console.error("Falha ao carregar catálogo:", error);
  }
}

[search, variation, sort].forEach((control) => {
  control.addEventListener("input", render);
  control.addEventListener("change", render);
});

loadCatalog();
