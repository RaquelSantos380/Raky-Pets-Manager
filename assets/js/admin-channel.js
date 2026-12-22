import { supabase } from "./supabaseClient.js";

const PUBLISH_URL = "https://raky-bot-divulgacoess.onrender.com/api/channel/publish";
const AUTO_PUBLISH_NEW_PETS = false; // Ativar depois do primeiro teste manual confirmado.
const RESERVED = new Set(["P", "G", "B", "V", "C", "S"]);
const status = document.querySelector("#admin-status");

function isPet(item) {
  return !RESERVED.has(String(item.variation || "").trim().toUpperCase());
}
function money(value) {
  return Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function caption(item) {
  const variation = String(item.variation || "").trim();
  const title = variation && variation.toLowerCase() !== "normal" ? item.name + " " + variation : item.name;
  return { title: "🐾 " + title, text: "💰 Valor: " + money(item.price) + "\n🐾 Pet: " + item.name + (variation && variation.toLowerCase() !== "normal" ? "\n✨ Variação: " + variation : "") };
}
async function getPet(id) {
  const { data, error } = await supabase.from("pets").select("id,name,variation,price,image_url,archived").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data || data.archived) throw new Error("Pet não encontrado no inventário.");
  if (!isPet(data)) throw new Error("Essa ação é exclusiva para pets.");
  if (!data.image_url) throw new Error("Adicione uma foto antes de publicar.");
  return data;
}
async function publish(id) {
  const { data: sessionData, error } = await supabase.auth.getSession();
  if (error) throw error;
  const token = sessionData.session?.access_token;
  if (!token) throw new Error("Sua sessão expirou. Entre novamente no painel.");
  const response = await fetch(PUBLISH_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ petId: id })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Falha ao publicar no canal.");
  return result;
}
function openPreview(item) {
  const overlay = document.createElement("div");
  overlay.className = "editor-overlay";
  const panel = document.createElement("section");
  panel.className = "editor-panel channel-preview";
  const { title, text } = caption(item);
  const heading = document.createElement("h2");
  heading.textContent = "Prévia da publicação";
  const image = document.createElement("img");
  image.src = item.image_url;
  image.alt = item.name;
  image.className = "editor-preview";
  image.style.width = "100%";
  image.style.height = "auto";
  image.style.maxHeight = "280px";
  image.style.objectFit = "contain";
  const titleLine = document.createElement("strong");
  titleLine.textContent = title;
  const body = document.createElement("p");
  body.style.whiteSpace = "pre-line";
  body.textContent = text;
  const note = document.createElement("p");
  note.className = "muted";
  note.textContent = "A foto e esta legenda serão enviadas ao canal do WhatsApp.";
  const actions = document.createElement("div");
  actions.className = "editor-actions";
  const cancel = document.createElement("button");
  cancel.className = "button-secondary";
  cancel.type = "button";
  cancel.textContent = "Cancelar";
  const send = document.createElement("button");
  send.type = "button";
  send.textContent = "Publicar no canal";
  cancel.addEventListener("click", () => overlay.remove());
  send.addEventListener("click", async () => {
    send.disabled = true;
    send.textContent = "Publicando...";
    try {
      const result = await publish(item.id);
      if (status) status.textContent = result.message || "Pet publicado no canal! 💚";
      overlay.remove();
    } catch (err) {
      note.textContent = err.message;
      send.disabled = false;
      send.textContent = "Tentar novamente";
    }
  });
  actions.append(cancel, send);
  panel.append(heading, image, titleLine, body, note, actions);
  overlay.append(panel);
  overlay.addEventListener("click", event => { if (event.target === overlay) overlay.remove(); });
  document.body.append(overlay);
}
async function manualPublish(id) {
  try {
    const item = await getPet(id);
    openPreview(item);
  } catch (error) {
    if (status) status.textContent = error.message;
  }
}
function addButtons() {
  document.querySelectorAll(".admin-pet-card[data-pet-id]").forEach(card => {
    if (card.querySelector(".channel-publish-button")) return;
    const id = card.dataset.petId;
    if (RESERVED.has(String(card.dataset.petVariation || "").trim().toUpperCase())) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button-secondary channel-publish-button";
    button.textContent = "Postar no canal";
    button.addEventListener("click", () => manualPublish(id));
    const actions = card.querySelector(".admin-pet-actions");
    if (actions) actions.append(button);
  });
}
const grid = document.querySelector("#admin-pet-grid");
if (grid) {
  new MutationObserver(addButtons).observe(grid, { childList: true, subtree: true });
  addButtons();
}
document.addEventListener("raky-pet-created", async event => {
  if (!AUTO_PUBLISH_NEW_PETS) return;
  const id = event.detail?.petId;
  if (!id) return;
  if (status) status.textContent = "Pet salvo. Publicando no canal do WhatsApp...";
  try {
    const result = await publish(id);
    if (status) status.textContent = result.message || "Pet publicado no canal! 💚";
  } catch (error) {
    if (status) status.textContent = "Pet salvo no estoque, mas não foi publicado no canal: " + error.message + ". Você pode usar “Postar no canal” no cartão do pet.";
  }
});
