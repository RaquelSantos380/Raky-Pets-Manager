const MANIFEST_URL = new URL("../../data/adoptme-pet-image-references.json", import.meta.url);
const DB_NAME = "raky-pet-visual-reference-v1";
const STORE = "descriptors";

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "name" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function dbGet(db, name) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).get(name);
    request.onsuccess = () => resolve(request.result?.descriptor || null);
    request.onerror = () => reject(request.error);
  });
}
async function dbPut(db, name, descriptor) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).put({ name, descriptor });
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function describe(blob) {
  const bitmap = await createImageBitmap(blob);
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;
  const canvas = new OffscreenCanvas(9, 8);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, 9, 8);
  bitmap.close();
  const pixels = ctx.getImageData(0, 0, 9, 8).data;
  const gray = [];
  const hist = new Array(12).fill(0);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 9; x++) {
      const p = (y * 9 + x) * 4;
      const r = pixels[p], g = pixels[p + 1], b = pixels[p + 2];
      gray.push(0.299 * r + 0.587 * g + 0.114 * b);
      if (x < 8) {
        hist[Math.min(3, Math.floor(r / 64))]++;
        hist[4 + Math.min(3, Math.floor(g / 64))]++;
        hist[8 + Math.min(3, Math.floor(b / 64))]++;
      }
    }
  }
  let hash = "";
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      hash += gray[y * 9 + x] > gray[y * 9 + x + 1] ? "1" : "0";
    }
  }
  const total = 64;
  let avgR = 0, avgG = 0, avgB = 0;
  for (let p = 0; p < pixels.length; p += 4) {
    avgR += pixels[p]; avgG += pixels[p + 1]; avgB += pixels[p + 2];
  }
  const count = pixels.length / 4;
  avgR /= count; avgG /= count; avgB /= count;
  const max = Math.max(avgR, avgG, avgB), min = Math.min(avgR, avgG, avgB);
  const brightness = (avgR + avgG + avgB) / 3;
  let color = "colorido";
  if (brightness > 205 && max - min < 38) color = "branco";
  else if (brightness < 65 && max - min < 45) color = "preto";
  else if (max - min < 28) color = "cinza";
  else if (avgR > avgG * 1.22 && avgR > avgB * 1.18) color = "vermelho/laranja";
  else if (avgG > avgR * 1.18 && avgG > avgB * 1.08) color = "verde";
  else if (avgB > avgR * 1.15 && avgB > avgG * 1.08) color = "azul";
  else if (avgR > 145 && avgB > 125 && avgG < 155) color = "rosa/roxo";
  else if (avgR > 155 && avgG > 135 && avgB < 115) color = "amarelo";
  else if (avgR > 110 && avgG > 70 && avgG < avgR * 0.9 && avgB < 100) color = "marrom";
  return { hash, hist: hist.map(v => v / total), color };
}

function similarity(a, b) {
  let same = 0;
  for (let i = 0; i < 64; i++) if (a.hash[i] === b.hash[i]) same++;
  let intersection = 0;
  for (let i = 0; i < 12; i++) intersection += Math.min(a.hist[i], b.hist[i]);
  return 0.72 * (same / 64) + 0.28 * intersection;
}

async function detectVisualVariation(blob) {
  const bitmap = await createImageBitmap(blob);
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2, sy = (bitmap.height - side) / 2;
  const canvas = new OffscreenCanvas(48, 48);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, 48, 48);
  bitmap.close();
  const data = ctx.getImageData(0, 0, 48, 48).data;
  let vivid = 0, green = 0;
  const hues = new Set();
  for (let p = 0; p < data.length; p += 4) {
    const r=data[p]/255,g=data[p+1]/255,b=data[p+2]/255;
    const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
    if(max>0.78&&d>0.28){
      vivid++;
      let hue=0;
      if(d){if(max===r)hue=((g-b)/d)%6;else if(max===g)hue=(b-r)/d+2;else hue=(r-g)/d+4;}
      hues.add(Math.floor((((hue*60)+360)%360)/45));
    }
    if(g>0.68&&g>r*1.28&&g>b*1.12)green++;
  }
  const vividRatio=vivid/2304, greenRatio=green/2304;
  if(vividRatio>0.19&&hues.size>=5)return {code:"M",confidence:0.89};
  if(greenRatio>0.16&&vividRatio>0.12)return {code:"N",confidence:0.88};
  return null;
}

async function getReferences(onProgress) {
  const response = await fetch(MANIFEST_URL);
  if (!response.ok) throw new Error("Não foi possível abrir o catálogo de imagens.");
  const manifest = await response.json();
  const db = await openDb();
  const references = [];
  let cached = 0;
  for (let i = 0; i < manifest.items.length; i++) {
    const item = manifest.items[i];
    try {
      let descriptor = await dbGet(db, item.name);
      if (descriptor) cached++;
      else {
        const imageResponse = await fetch(item.url, { mode: "cors", cache: "force-cache" });
        if (!imageResponse.ok) throw new Error("Imagem indisponível");
        descriptor = await describe(await imageResponse.blob());
        await dbPut(db, item.name, descriptor);
      }
      references.push({ name: item.name, descriptor });
    } catch (error) {
      // Uma referência indisponível não impede as demais.
    }
    if ((i + 1) % 20 === 0 || i === manifest.items.length - 1) {
      onProgress(i + 1, manifest.items.length, cached);
    }
  }
  db.close();
  if (!references.length) throw new Error("Não consegui carregar nenhuma imagem de referência. Confira a conexão.");
  return references;
}

self.onmessage = async (event) => {
  const { files, requestId } = event.data || {};
  if (!Array.isArray(files) || !files.length) return;
  try {
    self.postMessage({ type: "status", requestId, message: "Preparando as imagens de referência dos pets..." });
    const references = await getReferences((done, total, cached) => {
      self.postMessage({
        type: "progress",
        requestId,
        progress: Math.round(done / total * 100),
        message: "Preparando referências: " + done + "/" + total + (cached ? " · " + cached + " já estavam salvas neste aparelho" : "")
      });
    });
    const results = [];
    for (let i = 0; i < files.length; i++) {
      self.postMessage({ type: "status", requestId, message: "Comparando o item " + (i + 1) + " de " + files.length + "..." });
      try {
        const target = await describe(files[i]);
        const variationSuggestion = await detectVisualVariation(files[i]);
        const suggestions = references
          .map(ref => ({ name: ref.name, score: similarity(target, ref.descriptor) }))
          .sort((a, b) => b.score - a.score)
          .slice(0, 3)
          .map(match => ({ name: match.name, score: match.score }));
        results.push({
          index:i, category:"pets",
          appearance:"Pet predominantemente "+(target.color||"colorido"),
          suggestions, variationSuggestion,
          variationNote:variationSuggestion
            ? "Possível efeito Neon detectado ("+variationSuggestion.code+"); confira antes de salvar."
            : "Não houve certeza de Neon/Mega. Fly e Ride não são adivinhados sem reconhecer os ícones com segurança; variação mantida em branco."
        });
      } catch (error) {
        results.push({ index: i, error: error?.message || "Não foi possível comparar este pet." });
      }
    }
    self.postMessage({ type: "done", requestId, results, referenceCount: references.length });
  } catch (error) {
    self.postMessage({ type: "error", requestId, message: error?.message || "Não foi possível iniciar a comparação visual." });
  }
};
