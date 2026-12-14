const tab=document.querySelector("#show-crop-inventory-button");
const dashboard=document.querySelector("#dashboard-view");
const inventory=document.querySelector("#inventory-view");
const orders=document.querySelector("#orders-view");
const section=document.createElement("section");
section.id="crop-inventory-view";
section.hidden=true;
section.innerHTML=`
 <div class="orders-heading"><div><p class="eyebrow">RECORTE DE INVENTÁRIO</p><h2>✂️ Recortar imagens</h2></div></div>
 <p class="muted">Selecione uma ou várias capturas do inventário. Escolha uma imagem, ajuste a área para cobrir a grade e recorte todos os quadradinhos de uma vez. Depois, use cada imagem recortada no cadastro e preencha os dados manualmente.</p>
 <label>Fotos do inventário<input id="crop-grid-files-input" type="file" accept="image/*" multiple></label>
 <div id="crop-grid-file-list" class="crop-grid-files"></div>
 <div class="crop-grid-controls">
  <label>Colunas<input id="crop-grid-cols" type="number" min="1" max="12" value="4"></label>
  <label>Linhas<input id="crop-grid-rows" type="number" min="1" max="12" value="3"></label>
 </div>
 <div id="crop-grid-editor" hidden><img id="crop-grid-source" class="crop-grid-source" alt="Captura do inventário"><button id="crop-grid-split" type="button">Recortar todos os quadradinhos</button></div>
 <p id="crop-grid-status" class="notice" role="status">Escolha as fotos para começar.</p>
 <div id="crop-grid-results" class="crop-grid-preview"></div>
`;
dashboard.append(section);
const $=selector=>section.querySelector(selector);
let cropper=null,files=[],activeIndex=-1;
function show(){inventory.hidden=true;orders.hidden=true;section.hidden=false;tab.classList.remove("button-secondary");document.querySelector("#show-inventory-button").classList.add("button-secondary");document.querySelector("#show-orders-button").classList.add("button-secondary");document.querySelector("#admin-history-button").classList.add("button-secondary");}
tab.addEventListener("click",show);
document.querySelector("#show-inventory-button").addEventListener("click",()=>{section.hidden=true;tab.classList.add("button-secondary");});
document.querySelector("#show-orders-button").addEventListener("click",()=>{section.hidden=true;tab.classList.add("button-secondary");});
document.querySelector("#admin-history-button").addEventListener("click",()=>{section.hidden=true;tab.classList.add("button-secondary");});
function loadFile(index){
 if(cropper){cropper.destroy();cropper=null;}
 activeIndex=index;
 const file=files[index];const image=$("#crop-grid-source");
 image.src=URL.createObjectURL(file);
 $("#crop-grid-editor").hidden=false;
 image.onload=()=>{
  const cols=Math.max(1,Number($("#crop-grid-cols").value)||4),rows=Math.max(1,Number($("#crop-grid-rows").value)||3);
  cropper=new window.Cropper(image,{viewMode:1,dragMode:"crop",aspectRatio:cols/rows,autoCropArea:.85,responsive:true,background:false,zoomable:true,rotatable:false,scalable:false});
 };
 $("#crop-grid-status").textContent="Ajuste o retângulo para cobrir os quadradinhos desta imagem.";
}
function renderFileButtons(){
 const list=$("#crop-grid-file-list");list.replaceChildren();
 files.forEach((file,index)=>{
  const button=document.createElement("button");button.type="button";button.className=index===activeIndex?"":"button-secondary";
  button.textContent="Foto "+(index+1)+(file.name?" · "+file.name:"");
  button.addEventListener("click",()=>loadFile(index));list.append(button);
 });
}
$("#crop-grid-files-input").addEventListener("change",event=>{
 files=Array.from(event.target.files||[]).filter(file=>file.type.startsWith("image/"));
 $("#crop-grid-results").replaceChildren();activeIndex=-1;
 if(!files.length){$("#crop-grid-status").textContent="Nenhuma imagem válida selecionada.";return;}
 renderFileButtons();loadFile(0);
});
$("#crop-grid-cols").addEventListener("change",()=>{if(activeIndex>=0)loadFile(activeIndex);});
$("#crop-grid-rows").addEventListener("change",()=>{if(activeIndex>=0)loadFile(activeIndex);});
$("#crop-grid-split").addEventListener("click",()=>{
 if(!cropper||activeIndex<0)return;
 const cols=Math.max(1,Math.min(12,Number($("#crop-grid-cols").value)||4));
 const rows=Math.max(1,Math.min(12,Number($("#crop-grid-rows").value)||3));
 const canvas=cropper.getCroppedCanvas({width:cols*300,height:rows*300,imageSmoothingQuality:"high"});
 if(!canvas){$("#crop-grid-status").textContent="Não foi possível recortar esta imagem.";return;}
 const results=$("#crop-grid-results");
 for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
  const tile=document.createElement("article");tile.className="crop-grid-card";
  const preview=document.createElement("img");preview.alt="Pet recortado";
  const tileCanvas=document.createElement("canvas");tileCanvas.width=300;tileCanvas.height=300;
  tileCanvas.getContext("2d").drawImage(canvas,col*300,row*300,300,300,0,0,300,300);
  tileCanvas.toBlob(blob=>{
   if(!blob)return;
   const file=new File([blob],"pet-recortado.jpg",{type:"image/jpeg"});
   preview.src=URL.createObjectURL(blob);
   const button=document.createElement("button");button.type="button";button.textContent="Usar imagem";
   button.addEventListener("click",()=>{
    document.dispatchEvent(new CustomEvent("raky-open-cropped-pet",{detail:{file}}));
   });
   tile.append(preview,button);
  },"image/jpeg",.92);
  results.append(tile);
 }
 $("#crop-grid-status").textContent="Quadradinhos recortados! Toque em Usar imagem em cada quadradinho para preencher nome, variação e demais dados. Nada é adicionado ao estoque até você salvar.";
});
