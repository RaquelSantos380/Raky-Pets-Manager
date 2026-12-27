import { supabase } from "./supabaseClient.js";

const $ = (selector) => document.querySelector(selector);
const view = $("#collages-view");
const tab = $("#show-collages-button");
const inventory = $("#inventory-view");
const orders = $("#orders-view");
const category = $("#collage-category");
const search = $("#collage-search");
const sort = $("#collage-sort");
const itemsBox = $("#collage-items");
const countLabel = $("#collage-count");
const status = $("#collage-status");
const selectedIds = new Set();
let stock = [];
let authorized = false;
let lastCollageBlob = null;

function brl(value) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value || 0));
}
function categoryOf(item) {
  const code = String(item.variation || "").trim().toUpperCase();
  if (code === "V") return "vehicle";
  if (code === "B") return "toy";
  if (code === "P") return "clothing";
  if (code === "G") return "sticker";
  if (code === "C") return "food";
  if (code === "S") return "stroller";
  return "pet";
}
function categoryLabel(value) {
  return ({pet:"Pets",vehicle:"Veículos",toy:"Brinquedos",clothing:"Roupas",sticker:"Figurinhas",food:"Comidas",stroller:"Carrinhos"})[value] || "Itens";
}
function setStatus(message, error = false) {
  status.textContent = message;
  status.style.color = error ? "#a34b43" : "";
}
function updateCount() {
  countLabel.textContent = selectedIds.size + (selectedIds.size === 1 ? " item selecionado" : " itens selecionados");
}
function filteredStock() {
  const term = search.value.trim().toLocaleLowerCase("pt-BR");
  return stock.filter(item => {
    return (category.value === "all" || categoryOf(item) === category.value) &&
      (!term || String(item.name || "").toLocaleLowerCase("pt-BR").includes(term));
  }).sort((a,b) => {
    if (sort.value === "price-desc") return Number(b.price) - Number(a.price);
    if (sort.value === "price-asc") return Number(a.price) - Number(b.price);
    return String(a.name || "").localeCompare(String(b.name || ""), "pt-BR");
  });
}
function renderItems() {
  const rows = filteredStock();
  itemsBox.replaceChildren();
  if (!rows.length) {
    const empty = document.createElement("p");
    empty.className = "notice";
    empty.textContent = stock.length ? "Nenhum item encontrado nessa categoria." : "Não há itens disponíveis no estoque.";
    itemsBox.append(empty);
  }
  for (const item of rows) {
    const card = document.createElement("label");
    card.className = "collage-item" + (selectedIds.has(item.id) ? " is-selected" : "");
    const image = document.createElement("img");
    image.loading = "lazy";
    image.alt = item.name || "Item";
    image.src = item.image_url || "";
    image.addEventListener("error", () => { image.style.visibility = "hidden"; });
    const info = document.createElement("span");
    const name = document.createElement("strong");
    name.textContent = item.name || "Item sem nome";
    const price = document.createElement("small");
    price.textContent = brl(item.price);
    info.append(name, price);
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = selectedIds.has(item.id);
    checkbox.setAttribute("aria-label", "Selecionar " + (item.name || "item"));
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) selectedIds.add(item.id);
      else selectedIds.delete(item.id);
      card.classList.toggle("is-selected", checkbox.checked);
      updateCount();
    });
    card.append(image, info, checkbox);
    itemsBox.append(card);
  }
  updateCount();
}
async function loadStock() {
  if (!authorized) return;
  setStatus("Atualizando os itens disponíveis...");
  $("#collage-refresh").disabled = true;
  try {
    const { data, error } = await supabase.from("pets")
      .select("id,name,variation,price,quantity,image_url,archived,approval_pending,approval_excluded")
      .eq("archived", false)
      .gt("quantity", 0)
      .order("name");
    if (error) throw error;
    stock = data || [];
    const available = new Set(stock.map(item => item.id));
    for (const id of selectedIds) if (!available.has(id)) selectedIds.delete(id);
    renderItems();
    setStatus(stock.length + " itens com estoque disponível. Selecione os que deseja divulgar.");
  } catch (error) {
    setStatus("Não foi possível carregar o estoque: " + error.message, true);
  } finally {
    $("#collage-refresh").disabled = false;
  }
}
async function ensureAuthorized() {
  if (authorized) return true;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return false;
  const { data, error } = await supabase.from("admin_users").select("user_id").eq("user_id", session.user.id).maybeSingle();
  authorized = !error && Boolean(data);
  return authorized;
}
async function showCollages() {
  if (!await ensureAuthorized()) {
    setStatus("Entre na sua conta administradora para usar o criador de colagens.", true);
    return;
  }
  inventory.hidden = true;
  orders.hidden = true;
  document.querySelector("#preapproval-view")?.setAttribute("hidden", "");
  document.querySelector("#varieties-view")?.setAttribute("hidden", "");
  view.hidden = false;
  document.querySelector("#admin-history-button")?.classList.remove("active");
  document.querySelector("#admin-history-button")?.setAttribute("aria-pressed", "false");
  tab.classList.remove("button-secondary");
  loadStock();
}
tab?.addEventListener("click", showCollages);
$("#show-inventory-button")?.addEventListener("click", () => { view.hidden = true; tab.classList.add("button-secondary"); });
$("#show-orders-button")?.addEventListener("click", () => { view.hidden = true; tab.classList.add("button-secondary"); });
$("#admin-history-button")?.addEventListener("click", () => { view.hidden = true; tab.classList.add("button-secondary"); });
$("#show-crop-inventory-button")?.addEventListener("click", () => { view.hidden = true; tab.classList.add("button-secondary"); });
category.addEventListener("change", () => { renderItems(); $("#collage-generate-all").hidden = category.value === "all"; });
$("#collage-generate-all").hidden = category.value === "all";
search.addEventListener("input", renderItems);
sort.addEventListener("change", renderItems);
$("#collage-refresh").addEventListener("click", loadStock);
$("#collage-select-visible").addEventListener("click", () => {
  for (const item of filteredStock()) selectedIds.add(item.id);
  renderItems();
});
$("#collage-clear").addEventListener("click", () => { selectedIds.clear(); renderItems(); });
function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}
function loadCanvasImage(url) {
  return new Promise(resolve => {
    if (!url) return resolve(null);
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}
function drawCover(ctx, image, x, y, size) {
  if (!image) {
    ctx.fillStyle = "#f4f4f4"; roundedRect(ctx, x, y, size, size, 22); ctx.fill();
    ctx.font = "64px system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#557d5c"; ctx.fillText("🐾", x + size/2, y + size/2 + 22);
    return;
  }
  const scale = Math.min(size / image.width, size / image.height);
  const w = image.width * scale, h = image.height * scale;
  ctx.save(); roundedRect(ctx, x, y, size, size, 22); ctx.clip();
  ctx.fillStyle = "#f4f7f2"; ctx.fillRect(x, y, size, size);
  ctx.drawImage(image, x + (size-w)/2, y + (size-h)/2, w, h); ctx.restore();
}
async function buildCollageBlob(chosen) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  const ctx = canvas.getContext("2d");
  const cols = $("#collage-layout").value === "compact" ? 4 : 3;
  const gap = 12, outer = 24, top = (["clothing","sticker"].includes(category.value) && chosen.length > 1) ? 315 : 175;
  const cardW = (1080 - outer*2 - gap*(cols-1))/cols;
  const cardH = cols === 4 ? 300 : ($("#collage-layout").value === "showcase" ? 440 : 390);
  const rows = Math.ceil(chosen.length / cols);
  canvas.height = top + rows * (cardH + gap) + 24;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = "#365B40";
  ctx.font = "800 58px system-ui, sans-serif"; ctx.textAlign = "center";
  const title = ($("#collage-title").value.trim() || "Disponíveis").slice(0,55);
  ctx.fillText(title,540,105);
  ctx.fillStyle = "#778278"; ctx.font = "600 25px system-ui, sans-serif";
  ctx.fillText(category.value === "all" ? "SELEÇÃO ESPECIAL • RAKY PETS" : categoryLabel(category.value).toUpperCase() + " • RAKY PETS",540,151);
  const comboTotal = chosen.reduce((sum,item) => sum + Math.max(0, Number(item.price) || 0), 0);
  const promoRaw = Number($("#collage-promo-price")?.value || 0);
  const hasPromo = isFinite(promoRaw) && promoRaw > 0 && promoRaw < comboTotal;
  const comboPromo = hasPromo ? promoRaw : null;
  const isComboCategory = ["clothing","sticker"].includes(category.value) && chosen.length > 1;
  if (isComboCategory) {
    ctx.fillStyle = "#477653"; ctx.font = "800 28px system-ui, sans-serif";
    ctx.fillText("COMBINHO",540,195);
    if (hasPromo) {
      ctx.fillStyle = "#D96B36"; ctx.font = "800 25px system-ui, sans-serif";
      ctx.fillText("PROMOÇÃO",540,229);
      ctx.fillStyle = "#778278"; ctx.font = "600 22px system-ui, sans-serif";
      ctx.fillText("De " + brl(comboTotal),540,258);
      ctx.strokeStyle = "#778278"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(420,250); ctx.lineTo(660,250); ctx.stroke();
      ctx.fillStyle = "#D96B36"; ctx.font = "900 34px system-ui, sans-serif";
      ctx.fillText("Por " + brl(comboPromo),540,294);
    } else {
      ctx.fillStyle = "#477653"; ctx.font = "800 30px system-ui, sans-serif";
      ctx.fillText(brl(comboTotal),540,235);
    }
  }
  const loaded = await Promise.all(chosen.map(item => loadCanvasImage(item.image_url)));
  for (let i=0;i<chosen.length;i++) {
    const item = chosen[i], col = i%cols, row = Math.floor(i/cols);
    const x = outer + col*(cardW+gap), y = top + row*(cardH+gap);
    ctx.fillStyle = "#ffffff"; roundedRect(ctx,x,y,cardW,cardH,26); ctx.fill();
    ctx.strokeStyle = "#E3EAE1"; ctx.lineWidth = 4; roundedRect(ctx,x,y,cardW,cardH,26); ctx.stroke();
    const imageSize = Math.min(cardW-34, cardH-132);
    drawCover(ctx,loaded[i],x+(cardW-imageSize)/2,y+15,imageSize);
    ctx.fillStyle = "#26352b"; ctx.textAlign = "center";
    ctx.font = "800 27px system-ui, sans-serif";
    let name = String(item.name || "Item");
    while(ctx.measureText(name).width>cardW-28 && name.length>8) name=name.slice(0,-2)+"…";
    ctx.fillText(name,x+cardW/2,y+imageSize+52);
    ctx.fillStyle = "#477653"; ctx.font = "700 25px system-ui, sans-serif";
    ctx.fillText(brl(item.price),x+cardW/2,y+imageSize+91);
    const variation = String(item.variation || "").trim();
    if(variation && variation.toLowerCase()!=="normal"){
      ctx.fillStyle="#819681";ctx.font="600 18px system-ui, sans-serif";
      ctx.fillText(variation,x+cardW/2,y+imageSize+119);
    }
  }
  return await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",0.94));
}
async function generateAllCollages() {
  const button = $("#collage-generate-all");
  const chosenCategory = category.value;
  const candidates = stock.filter(item => chosenCategory === "all" || categoryOf(item) === chosenCategory);
  if (!candidates.length) { setStatus("Não há itens disponíveis nessa categoria.", true); return; }
  button.disabled = true;
  $("#collage-generate").disabled = true;
  button.textContent = "Montando colagens...";
  const gallery = $("#collage-batch-results");
  gallery.replaceChildren();
  gallery.hidden = false;
  try {
    const shuffled = [...candidates];
    for (let i=shuffled.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1));
      [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
    }
    const total = Math.ceil(shuffled.length/12);
    for (let i=0;i<total;i++) {
      setStatus("Criando colagem " + (i+1) + " de " + total + "...");
      const group = shuffled.slice(i*12,(i+1)*12);
      const blob = await buildCollageBlob(group);
      if (!blob) throw new Error("Não foi possível criar a colagem " + (i+1) + ".");
      const url = URL.createObjectURL(blob);
      const card = document.createElement("article");
      card.className = "collage-batch-card";
      const heading = document.createElement("h3");
      heading.textContent = "Colagem " + (i+1) + " de " + total;
      const image = document.createElement("img");
      image.src = url;
      image.alt = "Prévia da colagem " + (i+1);
      const save = document.createElement("a");
      save.className = "collage-download";
      save.href = url;
      save.download = "Raky-Pets-" + categoryLabel(chosenCategory) + "-" + String(i+1).padStart(2,"0") + ".jpg";
      save.textContent = "⬇️ Salvar esta imagem";
      card.append(heading,image,save);
      gallery.append(card);
    }
    setStatus("Prontinho! " + shuffled.length + " itens de " + categoryLabel(chosenCategory) + " foram organizados em " + total + " imagens JPG separadas. Salve cada uma pelo botão abaixo dela.");
  } catch(error) {
    setStatus("Não consegui montar todas as colagens: " + error.message, true);
  } finally {
    button.disabled = false;
    button.textContent = "🎁 Gerar todas as colagens desta categoria";
    $("#collage-generate").disabled = false;
  }
}
async function generateCollage() {
  const chosen = stock.filter(item => selectedIds.has(item.id));
  if (!chosen.length) { setStatus("Selecione pelo menos um item antes de gerar a imagem.", true); return; }
  if (chosen.length > 12) { setStatus("Para a imagem ficar legível, selecione no máximo 12 itens.", true); return; }
  const button = $("#collage-generate");
  button.disabled = true; button.textContent = "Montando sua colagem...";
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    const ctx = canvas.getContext("2d");
    const cols = $("#collage-layout").value === "compact" ? 4 : 3;
    const gap = 12, outer = 24, top = 175;
    const cardW = (1080 - outer*2 - gap*(cols-1))/cols;
    const cardH = cols === 4 ? 300 : ($("#collage-layout").value === "showcase" ? 440 : 390);
    const rows = Math.ceil(chosen.length / cols);
    canvas.height = top + rows * (cardH + gap) + 24;
    // Fundo verde-menta muito suave; os cards continuam brancos para destacar os pets.
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = "#365B40";
    ctx.font = "800 58px system-ui, sans-serif"; ctx.textAlign = "center";
    const title = ($("#collage-title").value.trim() || "Disponíveis").slice(0,55);
    ctx.fillText(title,540,105);
    ctx.fillStyle = "#778278"; ctx.font = "600 25px system-ui, sans-serif";
    ctx.fillText(category.value === "all" ? "SELEÇÃO ESPECIAL • RAKY PETS" : categoryLabel(category.value).toUpperCase() + " • RAKY PETS",540,151);
    const loaded = await Promise.all(chosen.map(item => loadCanvasImage(item.image_url)));
    for (let i=0;i<chosen.length;i++) {
      const item = chosen[i], col = i%cols, row = Math.floor(i/cols);
      const x = outer + col*(cardW+gap), y = top + row*(cardH+gap);
      ctx.fillStyle = "#ffffff"; roundedRect(ctx,x,y,cardW,cardH,26); ctx.fill();
      ctx.strokeStyle = "#E3EAE1"; ctx.lineWidth = 4; roundedRect(ctx,x,y,cardW,cardH,26); ctx.stroke();
      const imageSize = Math.min(cardW-34, cardH-132);
      drawCover(ctx,loaded[i],x+(cardW-imageSize)/2,y+15,imageSize);
      ctx.fillStyle = "#26352b"; ctx.textAlign = "center";
      ctx.font = "800 27px system-ui, sans-serif";
      let name = String(item.name || "Item");
      while(ctx.measureText(name).width>cardW-28 && name.length>8) name=name.slice(0,-2)+"…";
      ctx.fillText(name,x+cardW/2,y+imageSize+52);
      ctx.fillStyle = "#477653"; ctx.font = "700 25px system-ui, sans-serif";
      ctx.fillText(brl(item.price),x+cardW/2,y+imageSize+91);
      const variation = String(item.variation || "").trim();
      if(variation && variation.toLowerCase()!=="normal"){
        ctx.fillStyle="#819681";ctx.font="600 18px system-ui, sans-serif";
        ctx.fillText(variation,x+cardW/2,y+imageSize+119);
      }
    }
    const blob = await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",0.94));
    if (!blob) throw new Error("Não foi possível montar o arquivo da imagem.");
    const url = URL.createObjectURL(blob);
    lastCollageBlob = blob;
    $("#collage-publish-channel").hidden = false;
    $("#collage-preview").src = url;
    $("#collage-download").href = url;
    $("#collage-download").download = "raky-pets-colagem.jpg";
    $("#collage-preview-wrap").hidden = false;
    setStatus("Colagem JPG pronta, com fundo branco, cards brancos e sem rodapé. Toque para salvar no celular.");
  } catch(error) {
    setStatus("Não consegui gerar a imagem. Verifique se as fotos do estoque permitem uso na colagem. " + error.message, true);
  } finally {
    button.disabled = false; button.textContent = "✨ Gerar imagem";
  }
}
$("#collage-generate").addEventListener("click", generateCollage);
$("#collage-generate-all").addEventListener("click", generateAllCollages);

async function publishCollageToChannel() {
  if (!lastCollageBlob) { setStatus("Gere uma colagem antes de publicar.", true); return; }
  const button = $("#collage-publish-channel");
  button.disabled = true; button.textContent = "Enviando para o canal...";
  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    const token = sessionData.session?.access_token;
    if (!token) throw new Error("Sua sessão expirou. Entre novamente no painel.");
    const base64 = await new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = () => reject(new Error("Não consegui preparar a imagem."));
      reader.readAsDataURL(lastCollageBlob);
    });
    const title = ($("#collage-title").value.trim() || "Disponíveis");
    const chosen = stock.filter(item => selectedIds.has(item.id));
    const total = chosen.reduce((sum,item) => sum + Math.max(0,Number(item.price)||0),0);
    const combo = ["clothing","sticker"].includes(category.value) && chosen.length > 1;
    const promo = Number($("#collage-promo-price")?.value || 0);
    const hasPromo = combo && promo > 0 && promo < total;
    const kind = categoryLabel(category.value);
    const caption = "🐾 " + title + " • " + kind + " • Raky Pets" + (combo ? (hasPromo ? "\\n🔥 PROMOÇÃO! De " + brl(total) + " por " + brl(promo) : "\\n💚 Combinho: " + brl(total)) : "");
    const response = await fetch("https://raky-bot-divulgacoess.onrender.com/api/channel/publish-collage", {
      method:"POST",
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
      body:JSON.stringify({imageBase64:base64,caption})
    });
    const result = await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(result.error || "Não foi possível publicar no canal.");
    setStatus(result.message || "Colagem publicada no canal da Raky Pets! 💚");
  } catch(error) {
    setStatus("Falha ao publicar: " + error.message,true);
  } finally {
    button.disabled = false; button.textContent = "📣 Postar no canal";
  }
}
$("#collage-publish-channel")?.addEventListener("click",publishCollageToChannel);

async function initialize() {
  if (!supabase) return;
  await ensureAuthorized();
}
initialize();
