const tab=document.querySelector("#show-crop-inventory-button");
const dashboard=document.querySelector("#dashboard-view");
const inventory=document.querySelector("#inventory-view");
const orders=document.querySelector("#orders-view");
const section=document.createElement("section");
section.id="crop-inventory-view";
section.hidden=true;
section.innerHTML=`
 <div class="orders-heading"><div><p class="eyebrow">RECORTE DE INVENTÁRIO</p><h2>✂️ Recortar imagens</h2></div></div>
 <p class="muted">Selecione todas as capturas do inventário. Como elas seguem o mesmo padrão, ajuste a grade uma única vez na primeira foto e o mesmo recorte será aplicado a todas. Cada captura gera 12 quadradinhos iguais (4 colunas × 3 linhas).</p>
 <label>Fotos do inventário<input id="crop-grid-files-input" type="file" accept="image/*" multiple></label>
 <div id="crop-grid-file-list" class="crop-grid-files"></div>
 <div class="crop-grid-controls">
  <label>Colunas<input id="crop-grid-cols" type="number" min="1" max="12" value="4"></label>
  <label>Linhas<input id="crop-grid-rows" type="number" min="1" max="12" value="3"></label>
 </div>
 <div id="crop-grid-editor" hidden><img id="crop-grid-source" class="crop-grid-source" alt="Primeira captura do inventário"><button id="crop-grid-split" type="button">Recortar todas as fotos</button></div>
 <p id="crop-grid-status" class="notice" role="status">Escolha as fotos para começar.</p>
 <div id="crop-grid-results" class="crop-grid-preview"></div>
`;
dashboard.append(section);
const $=selector=>section.querySelector(selector);
let cropper=null,files=[];
function show(){inventory.hidden=true;orders.hidden=true;section.hidden=false;tab.classList.remove("button-secondary");document.querySelector("#show-inventory-button").classList.add("button-secondary");document.querySelector("#show-orders-button").classList.add("button-secondary");document.querySelector("#admin-history-button").classList.add("button-secondary");}
tab.addEventListener("click",show);
document.querySelector("#show-inventory-button").addEventListener("click",()=>{section.hidden=true;tab.classList.add("button-secondary");});
document.querySelector("#show-orders-button").addEventListener("click",()=>{section.hidden=true;tab.classList.add("button-secondary");});
document.querySelector("#admin-history-button").addEventListener("click",()=>{section.hidden=true;tab.classList.add("button-secondary");});
function loadFirstFile(){
 if(cropper){cropper.destroy();cropper=null;}
 const image=$("#crop-grid-source");
 image.src=URL.createObjectURL(files[0]);
 $("#crop-grid-editor").hidden=false;
 image.onload=()=>{
  const cols=Math.max(1,Number($("#crop-grid-cols").value)||4),rows=Math.max(1,Number($("#crop-grid-rows").value)||3);
  cropper=new window.Cropper(image,{viewMode:1,dragMode:"crop",aspectRatio:cols/rows,autoCropArea:.85,responsive:true,background:false,zoomable:true,rotatable:false,scalable:false});
 };
}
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
 if(!files.length){$("#crop-grid-editor").hidden=true;$("#crop-grid-status").textContent="Nenhuma imagem válida selecionada.";return;}
 showFileNames();loadFirstFile();
 $("#crop-grid-status").textContent=files.length+" foto(s) selecionada(s). Ajuste a grade na primeira foto; ela será usada em todas.";
});
$("#crop-grid-cols").addEventListener("change",()=>{if(files.length)loadFirstFile();});
$("#crop-grid-rows").addEventListener("change",()=>{if(files.length)loadFirstFile();});
$("#crop-grid-split").addEventListener("click",async()=>{
 if(!cropper||!files.length)return;
 const cols=Math.max(1,Math.min(12,Number($("#crop-grid-cols").value)||4));
 const rows=Math.max(1,Math.min(12,Number($("#crop-grid-rows").value)||3));
 const crop=cropper.getData(true);
 const source=$("#crop-grid-source");
 const normalized={x:crop.x/source.naturalWidth,y:crop.y/source.naturalHeight,width:crop.width/source.naturalWidth,height:crop.height/source.naturalHeight};
 const results=$("#crop-grid-results");
 results.replaceChildren();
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
    const petNumber=total+1;
    const file=new File([blob],"foto-"+(photoIndex+1)+"-pet-"+String(row*cols+col+1).padStart(2,"0")+".jpg",{type:"image/jpeg"});
    const tile=document.createElement("article");tile.className="crop-grid-card";
    const preview=document.createElement("img");preview.alt="Pet recortado";preview.src=URL.createObjectURL(blob);
    const caption=document.createElement("small");caption.textContent="Foto "+(photoIndex+1)+" · Pet "+(row*cols+col+1);
    const button=document.createElement("button");button.type="button";button.textContent="Usar imagem";
    button.addEventListener("click",()=>document.dispatchEvent(new CustomEvent("raky-open-cropped-pet",{detail:{file}})));
    tile.append(preview,caption,button);results.append(tile);total++;
   }
  }
  $("#crop-grid-status").textContent="Pronto! "+total+" quadradinhos recortados ("+cols+" × "+rows+" em cada uma das "+files.length+" fotos). Todos têm o mesmo tamanho. Use cada imagem para preencher os dados do pet; nada entra no estoque até você salvar.";
 }catch(error){
  console.error(error);
  $("#crop-grid-status").textContent="Não foi possível recortar todas as fotos. Confira se os arquivos são imagens válidas e tente novamente.";
 }finally{$("#crop-grid-split").disabled=false;}
});
