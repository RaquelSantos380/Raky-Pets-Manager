import { supabase } from "./supabaseClient.js";

const tab=document.createElement("button");
tab.type="button";tab.id="show-batch-button";tab.className="button-secondary";tab.textContent="✂️ Cortar inventário";
const nav=document.querySelector(".admin-tabs");
const inventory=document.querySelector("#inventory-view");
const orders=document.querySelector("#orders-view");
const status=document.querySelector("#admin-status");
const dashboard=document.querySelector("#dashboard-view");
const section=document.createElement("section");
section.id="batch-view";section.hidden=true;
section.innerHTML='<div class="orders-heading"><div><p class="eyebrow">FERRAMENTA EXPERIMENTAL</p><h2>✂️ Separar pets da captura</h2></div></div><p class="muted">Envie uma captura do inventário, marque a área que contém os quadradinhos e o site separa cada pet em imagens numeradas. Para a grade da sua captura, comece com 4 colunas e 3 linhas.</p><div class="batch-controls"><label>Imagem do inventário<input id="batch-file" type="file" accept="image/*"></label><label>Colunas<input id="batch-cols" type="number" min="1" max="8" value="4"></label><label>Linhas<input id="batch-rows" type="number" min="1" max="8" value="3"></label></div><p class="muted">Depois de escolher a imagem, arraste a área de seleção para cobrir somente os quadrados dos pets. Evite incluir os botões laterais e a barra de pesquisa.</p><div id="batch-crop-wrap" hidden><img id="batch-source" alt="Captura do inventário" class="batch-source"><button id="batch-split" type="button">Separar e numerar pets</button></div><p id="batch-status" class="notice" role="status">Nenhuma imagem selecionada.</p><div id="batch-results" class="batch-results"></div>';
dashboard.append(section);
nav.append(tab);
const $=s=>section.querySelector(s);
const cropWrap=$("#batch-crop-wrap"),source=$("#batch-source"),results=$("#batch-results"),message=$("#batch-status");
let cropper=null,tiles=[];
function showBatch(){inventory.hidden=true;orders.hidden=true;section.hidden=false;tab.classList.remove("button-secondary");document.querySelector("#show-inventory-button").classList.add("button-secondary");document.querySelector("#show-orders-button").classList.add("button-secondary");}
tab.addEventListener("click",showBatch);
document.querySelector("#show-inventory-button").addEventListener("click",()=>{section.hidden=true;tab.classList.add("button-secondary");});
document.querySelector("#show-orders-button").addEventListener("click",()=>{section.hidden=true;tab.classList.add("button-secondary");});
$("#batch-file").addEventListener("change",()=>{
 const file=$("#batch-file").files?.[0];if(!file)return;
 if(!file.type.startsWith("image/")){message.textContent="Escolha uma imagem válida.";return;}
 if(cropper){cropper.destroy();cropper=null;}
 results.replaceChildren();tiles=[];source.src=URL.createObjectURL(file);cropWrap.hidden=false;
 source.onload=()=>{cropper=new window.Cropper(source,{viewMode:1,dragMode:"crop",aspectRatio:Number($("#batch-cols").value)/Number($("#batch-rows").value),autoCropArea:.8,responsive:true,background:false,zoomable:true,rotatable:false,scalable:false});};
 message.textContent="Ajuste a seleção para cobrir exatamente a grade de pets.";
});
$("#batch-split").addEventListener("click",()=>{
 if(!cropper)return;
 const cols=Math.max(1,Math.min(8,Number($("#batch-cols").value)||4));
 const rows=Math.max(1,Math.min(8,Number($("#batch-rows").value)||3));
 const canvas=cropper.getCroppedCanvas({width:cols*350,height:rows*350,imageSmoothingQuality:"high"});
 if(!canvas){message.textContent="Não foi possível processar a imagem.";return;}
 results.replaceChildren();tiles=[];
 let index=0;
 for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
  index++;const tile=document.createElement("article");tile.className="batch-tile";
  const preview=document.createElement("img");preview.alt="Pet "+index;
  const tileCanvas=document.createElement("canvas");tileCanvas.width=350;tileCanvas.height=350;
  tileCanvas.getContext("2d").drawImage(canvas,col*350,row*350,350,350,0,0,350,350);preview.src=tileCanvas.toDataURL("image/jpeg",.92);
  const blobPromise=new Promise(resolve=>tileCanvas.toBlob(resolve,"image/jpeg",.92));
  const number=document.createElement("strong");number.textContent=String(index).padStart(2,"0");
  const name=document.createElement("input");name.placeholder="Nome do pet";name.maxLength=100;name.required=true;
  const variation=document.createElement("input");variation.placeholder="Variação (ex.: NFR)";variation.value="Normal";variation.maxLength=20;
  const price=document.createElement("input");price.type="number";price.min="0";price.step="0.01";price.placeholder="Preço em R$";
  const quantity=document.createElement("input");quantity.type="number";quantity.min="0";quantity.step="1";quantity.value="1";
  const save=document.createElement("button");save.type="button";save.textContent="Salvar este pet";
  const hint=document.createElement("p");hint.className="muted";hint.textContent="Aguardando dados.";
  const record={index,blobPromise,name,variation,price,quantity,save,hint};tiles.push(record);
  save.addEventListener("click",()=>saveTile(record));
  tile.append(number,preview,name,variation,price,quantity,save,hint);results.append(tile);
 }
 message.textContent=tiles.length+" recortes criados. Confira cada imagem e preencha os dados. Espaços vazios podem ser ignorados.";
});
async function saveTile(t){
 const nm=t.name.value.trim(),pr=Number(t.price.value),qt=Number(t.quantity.value),vr=t.variation.value.trim()||"Normal";
 if(nm.length<2||!Number.isFinite(pr)||pr<0||!Number.isInteger(qt)||qt<0){t.hint.textContent="Preencha nome, preço e quantidade válidos.";return;}
 t.save.disabled=true;t.save.textContent="Salvando...";
 try{
  const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Sua sessão expirou. Entre novamente no painel.");
  const {data:admin,error:adminError}=await supabase.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle();
  if(adminError)throw adminError;if(!admin)throw new Error("Conta sem permissão de administradora.");
  const blob=await t.blobPromise;if(!blob)throw new Error("Não foi possível gerar a imagem.");
  const path=user.id+"/"+crypto.randomUUID()+".jpg";
  const {error:uploadError}=await supabase.storage.from("pet-images").upload(path,blob,{upsert:false,contentType:"image/jpeg"});
  if(uploadError)throw uploadError;
  const image_url=supabase.storage.from("pet-images").getPublicUrl(path).data.publicUrl;
  const {error}=await supabase.from("pets").insert({name:nm,variation:vr,price:pr,quantity:qt,image_path:path,image_url,archived:false});
  if(error){await supabase.storage.from("pet-images").remove([path]);throw error;}
  t.save.textContent="Salvo ✓";t.hint.textContent="Pet adicionado ao rascunho do inventário.";
  t.name.disabled=t.variation.disabled=t.price.disabled=t.quantity.disabled=true;
 }catch(error){t.hint.textContent="Erro: "+error.message;t.save.disabled=false;t.save.textContent="Tentar novamente";}
}
