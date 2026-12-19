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
      .select("id,name,variation,price,quantity,image_url,archived")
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
category.addEventListener("change", renderItems);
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
    ctx.fillStyle = "#eaf2e7"; roundedRect(ctx, x, y, size, size, 22); ctx.fill();
    ctx.font = "64px system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#557d5c"; ctx.fillText("🐾", x + size/2, y + size/2 + 22);
    return;
  }
  const scale = Math.min(size / image.width, size / image.height);
  const w = image.width * scale, h = image.height * scale;
  ctx.save(); roundedRect(ctx, x, y, size, size, 22); ctx.clip();
  ctx.fillStyle = "#f4f7f2"; ctx.fillRect(x, y, size, size);
  ctx.drawImage(image, x + (size-w)/2, y + (size-h)/2, w, h); ctx.restore();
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
    ctx.fillStyle = "#3e6346"; ctx.font = "800 58px system-ui, sans-serif"; ctx.textAlign = "center";
    const title = ($("#collage-title").value.trim() || "Raky Pets").slice(0,55);
    ctx.fillText(title,540,105);
    ctx.fillStyle = "#6e8d70"; ctx.font = "600 25px system-ui, sans-serif";
    ctx.fillText(category.value === "all" ? "SELEÇÃO ESPECIAL • RAKY PETS" : categoryLabel(category.value).toUpperCase() + " • RAKY PETS",540,151);
    const cols = $("#collage-layout").value === "compact" ? 4 : 3;
    const gap = 12, outer = 24, top = 175;
    const cardW = (1080 - outer*2 - gap*(cols-1))/cols;
    const cardH = cols === 4 ? 300 : ($("#collage-layout").value === "showcase" ? 440 : 390);
    const rows = Math.ceil(chosen.length / cols);
    canvas.height = top + rows * (cardH + gap) + 24;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = "#3e6346";
    ctx.font = "800 58px system-ui, sans-serif"; ctx.textAlign = "center";
    const title = ($("#collage-title").value.trim() || "Raky Pets").slice(0,55);
    ctx.fillText(title,540,105);
    ctx.fillStyle = "#6e8d70"; ctx.font = "600 25px system-ui, sans-serif";
    ctx.fillText(category.value === "all" ? "SELEÇÃO ESPECIAL • RAKY PETS" : categoryLabel(category.value).toUpperCase() + " • RAKY PETS",540,151);
    const loaded = await Promise.all(chosen.map(item => loadCanvasImage(item.image_url)));
    for (let i=0;i<chosen.length;i++) {
      const item = chosen[i], col = i%cols, row = Math.floor(i/cols);
      const x = outer + col*(cardW+gap), y = top + row*(cardH+gap);
      ctx.fillStyle = "#ffffff"; roundedRect(ctx,x,y,cardW,cardH,26); ctx.fill();
      ctx.strokeStyle = "#b8d6b2"; ctx.lineWidth = 4; roundedRect(ctx,x,y,cardW,cardH,26); ctx.stroke();
      const imageSize = Math.min(cardW-34, cardH-132);
      drawCover(ctx,loaded[i],x+(cardW-imageSize)/2,y+15,imageSize);
      ctx.fillStyle = "#26352b"; ctx.textAlign = "center";
      ctx.font = "800 27px system-ui, sans-serif";
      let name = String(item.name || "Item");
      while(ctx.measureText(name).width>cardW-28 && name.length>8) name=name.slice(0,-2)+"…";
      ctx.fillText(name,x+cardW/2,y+imageSize+52);
      ctx.fillStyle = "#557d5c"; ctx.font = "700 25px system-ui, sans-serif";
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
    $("#collage-preview").src = url;
    $("#collage-download").href = url;
    $("#collage-download").download = "raky-pets-colagem.jpg";
    $("#collage-preview-wrap").hidden = false;
    setStatus("Colagem JPG pronta, com fundo branco e sem rodapé. Toque para salvar no celular.");
  } catch(error) {
    setStatus("Não consegui gerar a imagem. Verifique se as fotos do estoque permitem uso na colagem. " + error.message, true);
  } finally {
    button.disabled = false; button.textContent = "✨ Gerar imagem";
  }
}
$("#collage-generate").addEventListener("click", generateCollage);

async function initialize() {
  if (!supabase) return;
  await ensureAuthorized();
}
initialize();
