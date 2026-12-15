import { pipeline, RawImage } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2";

let classifierPromise;
let catalogPromise;
const MODEL_ID = "Xenova/clip-vit-base-patch32";

async function getClassifier(onProgress) {
  if (!classifierPromise) {
    classifierPromise = pipeline("zero-shot-image-classification", MODEL_ID, {
      dtype: "q8",
      progress_callback: (p) => {
        if (p?.status) self.postMessage({ type: "progress", message: p.status, file: p.file, progress: p.progress });
      }
    });
  }
  return classifierPromise;
}

async function getCatalog() {
  if (!catalogPromise) {
    catalogPromise = fetch(new URL("../data/adoptme-recognition-catalog.json", import.meta.url))
      .then(r => { if (!r.ok) throw new Error("Não foi possível carregar a lista de itens."); return r.json(); });
  }
  return catalogPromise;
}

const categoryLabels = [
  { key: "pets", label: "pet" },
  { key: "toys", label: "brinquedo" },
  { key: "stickers", label: "figurinha" },
  { key: "food", label: "comida ou poção" },
  { key: "vehicles", label: "veículo" },
  { key: "clothing", label: "roupa ou acessório de pet" },
  { key: "strollers", label: "carrinho de bebê" }
];

self.onmessage = async (event) => {
  const { files, requestId } = event.data || {};
  if (!Array.isArray(files) || !files.length) return;
  try {
    self.postMessage({ type: "status", requestId, message: "Carregando o reconhecedor visual gratuito..." });
    const [classifier, catalog] = await Promise.all([getClassifier(), getCatalog()]);
    const categories = categoryLabels.map(x => x.label);
    const results = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      self.postMessage({ type: "status", requestId, index: i, message: "Analisando item " + (i + 1) + " de " + files.length + "..." });
      try {
        const image = await RawImage.fromBlob(file);
        const categoryScores = await classifier(image, categories, { topk: 3 });
        const topCategory = categoryLabels.find(x => x.label === categoryScores?.[0]?.label) || categoryLabels[0];
        const names = catalog.categories?.[topCategory.key] || [];
        const labels = names.map(name => name + ", item icon from the Roblox game Adopt Me");
        const matches = labels.length ? await classifier(image, labels, { topk: 3 }) : [];
        let variationSuggestion = null;
        if (topCategory.key === "pets") {
          const variants = await classifier(image, [
            "a normal pet icon from Adopt Me",
            "a neon pet icon from Adopt Me with a green N badge",
            "a mega neon pet icon from Adopt Me with rainbow glowing colors"
          ], { topk: 3 });
          if (variants?.[0]?.label?.includes("mega neon") && Number(variants[0].score) >= 0.35) variationSuggestion = "mega";
        }
        results.push({
          index: i,
          category: topCategory.key,
          categoryLabel: topCategory.label,
          categoryScore: Number(categoryScores?.[0]?.score || 0),
          variationSuggestion,
          alternatives: categoryScores.slice(1).map(x => ({ label: x.label, score: Number(x.score || 0) })),
          suggestions: matches.map(x => ({
            name: names[labels.indexOf(x.label)] || x.label.replace(/, item icon from the Roblox game Adopt Me$/i, ""),
            score: Number(x.score || 0)
          }))
        });
      } catch (error) {
        results.push({ index: i, error: error?.message || "Falha ao analisar esta imagem." });
      }
    }
    self.postMessage({ type: "done", requestId, results });
  } catch (error) {
    self.postMessage({ type: "error", requestId, message: error?.message || "Não foi possível iniciar o reconhecimento." });
  }
};
