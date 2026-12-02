import { supabase, isSupabaseConfigured } from "./supabaseClient.js";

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
