const tab=document.querySelector("#show-crop-inventory-button");
const dashboard=document.querySelector("#dashboard-view");
const inventory=document.querySelector("#inventory-view");
const orders=document.querySelector("#orders-view");
const section=document.createElement("section");
section.id="crop-inventory-view";
section.hidden=true;
section.innerHTML=`
 <div class="orders-heading"><div><p class="eyebrow">RECORTE DE INVENTÁRIO</p><h2>✂️ Recortar imagens</h2></div></div>
 <p class="muted">Selecione uma ou várias capturas do inventário. O sistema já conhece a posição da grade: ao tocar em Recortar automaticamente, separa os 12 quadradinhos de cada foto, sem precisar alinhar nada.</p>
 <label>Fotos do inventário<input id="crop-grid-files-input" type="file" accept="image/*" multiple></label>
 <div id="crop-grid-file-list" class="crop-grid-files"></div>
 <button id="crop-grid-split" type="button" disabled>Recortar automaticamente</button>
 <p id="crop-grid-status" class="notice" role="status">Escolha as fotos para começar.</p>
 <div id="crop-grid-results" class="crop-grid-preview"></div>
`;
dashboard.append(section);
const $=selector=>section.querySelector(selector);
let files=[];
function show(){inventory.hidden=true;orders.hidden=true;section.hidden=false;tab.classList.remove("button-secondary");document.querySelector("#show-inventory-button").classList.add("button-secondary");document.querySelector("#show-orders-button").classList.add("button-secondary");document.querySelector("#admin-history-button").classList.add("button-secondary");}
tab.addEventListener("click",show);
document.querySelector("#show-inventory-button").addEventListener("click",()=>{section.hidden=true;tab.classList.add("button-secondary");});
document.querySelector("#show-orders-button").addEventListener("click",()=>{section.hidden=true;tab.classList.add("button-secondary");});
document.querySelector("#admin-history-button").addEventListener("click",()=>{section.hidden=true;tab.classList.add("button-secondary");});
function showFileNames(){
 const list=$("#crop-grid-file-list");list.replaceChildren();
 files.forEach((file,index)=>{
  const item=document.createElement("span");
  item.className="crop-grid-file-name";
  item.textContent="Foto "+(index+1)+" · "+file.name;
  list.append(item);
 });
}
$("#crop-grid-files-input").addEventListener("change",event=>{
 files=Array.from(event.target.files||[]).filter(file=>file.type.startsWith("image/"));
 $("#crop-grid-results").replaceChildren();
 $("#crop-grid-split").disabled=!files.length;
 if(!files.length){$("#crop-grid-status").textContent="Nenhuma imagem válida selecionada.";return;}
 showFileNames();
 $("#crop-grid-status").textContent=files.length+" foto(s) selecionada(s). O recorte fixo de 4 × 3 já está pronto.";
});
$("#crop-grid-split").addEventListener("click",async()=>{
 if(!files.length)return;
 const cols=4,rows=3;
 // Área fixa da grade, normalizada a partir da captura de referência enviada pela usuária.
 const normalized={x:0.378,y:0.256,width:0.380,height:0.568};
 const results=$("#crop-grid-results");
 results.replaceChildren();
 const croppedFiles=[];
 $("#crop-grid-split").disabled=true;
 try{
  let total=0;
  for(let photoIndex=0;photoIndex<files.length;photoIndex++){
   const bitmap=await createImageBitmap(files[photoIndex]);
   const sx=normalized.x*bitmap.width,sy=normalized.y*bitmap.height;
   const sw=normalized.width*bitmap.width,sh=normalized.height*bitmap.height;
   const gridCanvas=document.createElement("canvas");
   gridCanvas.width=cols*300;gridCanvas.height=rows*300;
   const gridContext=gridCanvas.getContext("2d");
   gridContext.imageSmoothingEnabled=true;gridContext.imageSmoothingQuality="high";
   gridContext.drawImage(bitmap,sx,sy,sw,sh,0,0,gridCanvas.width,gridCanvas.height);
   bitmap.close?.();
   for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const tileCanvas=document.createElement("canvas");tileCanvas.width=300;tileCanvas.height=300;
    tileCanvas.getContext("2d").drawImage(gridCanvas,col*300,row*300,300,300,0,0,300,300);
    const blob=await new Promise(resolve=>tileCanvas.toBlob(resolve,"image/jpeg",.92));
    if(!blob)continue;
    const file=new File([blob],"foto-"+(photoIndex+1)+"-pet-"+String(row*cols+col+1).padStart(2,"0")+".jpg",{type:"image/jpeg"});
    croppedFiles.push(file);
    const tile=document.createElement("article");tile.className="crop-grid-card";
    const preview=document.createElement("img");preview.alt="Pet recortado";preview.src=URL.createObjectURL(blob);
    const caption=document.createElement("small");caption.textContent="Foto "+(photoIndex+1)+" · Pet "+(row*cols+col+1);
    tile.append(preview,caption);results.append(tile);total++;
   }
  }
  $("#crop-grid-status").textContent="Pronto! "+total+" quadradinhos recortados automaticamente (12 por foto). Preencha e salve individualmente os pets que deseja adicionar.";
  document.dispatchEvent(new CustomEvent("raky-open-cropped-grid",{detail:{files:croppedFiles}}));
 }catch(error){
  console.error(error);
  $("#crop-grid-status").textContent="Não foi possível recortar todas as fotos. Confira se os arquivos são imagens válidas e tente novamente.";
 }finally{$("#crop-grid-split").disabled=false;}
});
