import { supabase } from "./supabaseClient.js";

const tab=document.createElement("button");
tab.type="button";tab.id="show-batch-button";tab.className="button-secondary";tab.textContent="📥 Importar inventário";
const nav=document.querySelector(".admin-tabs");
const inventory=document.querySelector("#inventory-view");
const orders=document.querySelector("#orders-view");
const dashboard=document.querySelector("#dashboard-view");
const section=document.createElement("section");
section.id="batch-view";section.hidden=true;
section.innerHTML=`
 <div class="orders-heading"><div><p class="eyebrow">IMPORTAÇÃO EM LOTE</p><h2>📥 Importar inventário</h2></div></div>
 <p class="muted">Envie uma captura, ajuste a seleção sobre a grade e informe quantas colunas e linhas existem. O site vai recortar os quadradinhos, comparar os nomes que você preencher com o estoque atual e preparar uma importação em lote.</p>
 <div class="batch-controls">
  <label>Imagem do inventário<input id="batch-file" type="file" accept="image/*"></label>
  <label>Colunas<input id="batch-cols" type="number" min="1" max="10" value="4"></label>
  <label>Linhas<input id="batch-rows" type="number" min="1" max="10" value="3"></label>
 </div>
 <p class="muted">Ajuste a área para cobrir somente os quadradinhos dos pets. Espaços vazios podem ser ignorados depois.</p>
 <div id="batch-crop-wrap" hidden><img id="batch-source" alt="Captura do inventário" class="batch-source"><button id="batch-split" type="button">Separar quadradinhos</button></div>
 <p id="batch-status" class="notice" role="status">Nenhuma imagem selecionada.</p>
 <div id="batch-results" class="batch-results"></div>
 <div id="batch-import-actions" hidden><p class="muted" id="batch-summary"></p><button id="batch-import" type="button">Importar pets selecionados</button></div>
`;
dashboard.append(section);nav.append(tab);
const $=s=>section.querySelector(s);
const cropWrap=$("#batch-crop-wrap"),source=$("#batch-source"),results=$("#batch-results"),message=$("#batch-status");
let cropper=null,tiles=[],existingPets=[],currentUser=null;
function showBatch(){inventory.hidden=true;orders.hidden=true;section.hidden=false;tab.classList.remove("button-secondary");document.querySelector("#show-inventory-button").classList.add("button-secondary");document.querySelector("#show-orders-button").classList.add("button-secondary");}
tab.addEventListener("click",async()=>{showBatch();await loadExistingPets();});
document.querySelector("#show-inventory-button").addEventListener("click",()=>{section.hidden=true;tab.classList.add("button-secondary");});
document.querySelector("#show-orders-button").addEventListener("click",()=>{section.hidden=true;tab.classList.add("button-secondary");});
async function loadExistingPets(){
 const {data:{user}}=await supabase.auth.getUser();if(!user){message.textContent="Entre novamente no painel para importar.";return;}
 currentUser=user;
 const {data,error}=await supabase.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle();
 if(error||!data){message.textContent="Não foi possível confirmar sua permissão de administradora.";return;}
 const {data:pets,error:petError}=await supabase.from("pets").select("id,name,variation,quantity,price").eq("archived",false);
 if(petError){message.textContent="Não foi possível consultar o estoque atual: "+petError.message;return;}
 existingPets=pets||[];
}
const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase().replace(/\s+/g," ");
function updateMatch(tile){
 const name=tile.name.value.trim(),variation=tile.variation.value.trim()||"Normal";
 const match=existingPets.find(p=>norm(p.name)===norm(name)&&norm(p.variation||"Normal")===norm(variation));
 if(match){tile.target.value=match.id;tile.hint.textContent="Já existe no estoque: "+match.name+" ("+match.variation+") — atual "+match.quantity+". A importação vai somar a nova quantidade.";}
 else{tile.target.value="new";tile.hint.textContent=name.length>1?"Não encontrei correspondência exata. Será cadastrado como novo pet.":"Preencha o nome para comparar com o estoque.";}
}
$("#batch-file").addEventListener("change",()=>{
 const file=$("#batch-file").files?.[0];if(!file)return;
 if(!file.type.startsWith("image/")){message.textContent="Escolha uma imagem válida.";return;}
 if(cropper){cropper.destroy();cropper=null;}
 results.replaceChildren();tiles=[];$("#batch-import-actions").hidden=true;
 source.src=URL.createObjectURL(file);cropWrap.hidden=false;
 source.onload=()=>{cropper=new window.Cropper(source,{viewMode:1,dragMode:"crop",aspectRatio:Number($("#batch-cols").value)/Number($("#batch-rows").value),autoCropArea:.8,responsive:true,background:false,zoomable:true,rotatable:false,scalable:false});};
 message.textContent="Ajuste a seleção para cobrir a grade de pets.";
});
$("#batch-split").addEventListener("click",()=>{
 if(!cropper)return;
 const cols=Math.max(1,Math.min(10,Number($("#batch-cols").value)||4)),rows=Math.max(1,Math.min(10,Number($("#batch-rows").value)||3));
 const canvas=cropper.getCroppedCanvas({width:cols*300,height:rows*300,imageSmoothingQuality:"high"});
 if(!canvas){message.textContent="Não foi possível processar a imagem.";return;}
 results.replaceChildren();tiles=[];$("#batch-import-actions").hidden=false;
 let index=0;
 for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
  index++;const tileEl=document.createElement("article");tileEl.className="batch-tile";
  const preview=document.createElement("img");preview.alt="Recorte "+index;
  const tileCanvas=document.createElement("canvas");tileCanvas.width=300;tileCanvas.height=300;
  tileCanvas.getContext("2d").drawImage(canvas,col*300,row*300,300,300,0,0,300,300);
  preview.src=tileCanvas.toDataURL("image/jpeg",.9);
  const blobPromise=new Promise(resolve=>tileCanvas.toBlob(resolve,"image/jpeg",.9));
  const number=document.createElement("strong");number.textContent="Pet "+String(index).padStart(2,"0");
  const name=document.createElement("input");name.placeholder="Nome do pet";name.maxLength=100;
  const variation=document.createElement("input");variation.placeholder="Variação (ex.: NFR)";variation.value="Normal";variation.maxLength=30;
  const price=document.createElement("input");price.type="number";price.min="0";price.step=".01";price.placeholder="Preço (somente pet novo)";
  const quantity=document.createElement("input");quantity.type="number";quantity.min="1";quantity.step="1";quantity.value="1";quantity.title="Quantidade que está entrando no estoque";
  const target=document.createElement("select");target.innerHTML='<option value="new">Cadastrar como novo pet</option>';
  const skip=document.createElement("button");skip.type="button";skip.className="button-secondary";skip.textContent="Ignorar quadradinho";
  const hint=document.createElement("p");hint.className="muted";hint.textContent="Informe o nome para comparar com seu estoque.";
  const record={index,blobPromise,name,variation,price,quantity,target,skip,hint,skiped:false,el:tileEl};
  tiles.push(record);
  name.addEventListener("input",()=>updateMatch(record));variation.addEventListener("input",()=>updateMatch(record));
  target.addEventListener("change",()=>{const selected=existingPets.find(p=>p.id===target.value);if(selected){name.value=selected.name;variation.value=selected.variation||"Normal";hint.textContent="Será somado ao estoque atual ("+selected.quantity+").";}});
  skip.addEventListener("click",()=>{record.skiped=!record.skiped;tileEl.classList.toggle("batch-skipped",record.skiped);skip.textContent=record.skiped?"Desfazer":"Ignorar quadradinho";});
  tileEl.append(number,preview,name,variation,target,quantity,price,skip,hint);results.append(tileEl);
 }
 for(const tile of tiles){
  for(const pet of existingPets){const option=document.createElement("option");option.value=pet.id;option.textContent=pet.name+" · "+(pet.variation||"Normal")+" · estoque "+pet.quantity;tile.target.append(option);}
 }
 $("#batch-summary").textContent=tiles.length+" recortes preparados. Informe o nome e a quantidade; correspondências exatas com o estoque serão sugeridas automaticamente. Recortes vazios podem ser ignorados.";
 message.textContent="Revise os recortes. Nada será alterado até você tocar em Importar.";
});
$("#batch-import").addEventListener("click",importBatch);
async function importBatch(){
 const button=$("#batch-import");button.disabled=true;button.textContent="Importando...";
 let added=0,updated=0,skipped=0;
 try{
  if(!currentUser)await loadExistingPets();
  if(!currentUser)throw new Error("Não foi possível validar sua sessão.");
  const {data:{user}}=await supabase.auth.getUser();
  if(!user||user.id!==currentUser.id)throw new Error("Sua sessão expirou. Entre novamente.");
  const {data:admin,error:adminError}=await supabase.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle();
  if(adminError||!admin)throw new Error("Conta sem permissão de administradora.");
  const createdInBatch=new Map();
  for(const tile of tiles){
   if(tile.skiped){skipped++;continue;}
   const name=tile.name.value.trim(),variation=tile.variation.value.trim()||"Normal",qty=Number(tile.quantity.value);
   if(name.length<2||!Number.isInteger(qty)||qty<1)throw new Error("Confira o nome e a quantidade do recorte "+tile.index+".");
   if(tile.target.value!=="new"){
    const selected=existingPets.find(p=>p.id===tile.target.value);if(!selected)throw new Error("Um pet selecionado não está mais no estoque. Atualize a tela.");
    const {data:latest,error:readError}=await supabase.from("pets").select("quantity").eq("id",selected.id).single();
    if(readError)throw readError;
    const {error}=await supabase.from("pets").update({quantity:Number(latest.quantity||0)+qty,archived:false}).eq("id",selected.id);
    if(error)throw error;updated++;
   }else{
    const batchKey=norm(name)+"|"+norm(variation);
    const created=createdInBatch.get(batchKey);
    if(created){
     const {data:latest,error:readError}=await supabase.from("pets").select("quantity").eq("id",created.id).single();
     if(readError)throw readError;
     const {error}=await supabase.from("pets").update({quantity:Number(latest.quantity||0)+qty}).eq("id",created.id);
     if(error)throw error;updated++;
    }else{
     const price=Number(tile.price.value);if(!Number.isFinite(price)||price<0)throw new Error("Informe um preço válido para o pet novo do recorte "+tile.index+".");
     const blob=await tile.blobPromise;if(!blob)throw new Error("Não foi possível gerar a imagem do recorte "+tile.index+".");
     const path=user.id+"/"+crypto.randomUUID()+".jpg";
     const {error:uploadError}=await supabase.storage.from("pet-images").upload(path,blob,{upsert:false,contentType:"image/jpeg"});
     if(uploadError)throw uploadError;
     const image_url=supabase.storage.from("pet-images").getPublicUrl(path).data.publicUrl;
     const {data:inserted,error}=await supabase.from("pets").insert({name,variation,price,quantity:qty,image_path:path,image_url,archived:false}).select("id").single();
     if(error){await supabase.storage.from("pet-images").remove([path]);throw error;}
     createdInBatch.set(batchKey,{id:inserted.id});added++;
    }
   }
  }
  message.textContent="Importação concluída: "+added+" pets novos, "+updated+" estoques atualizados e "+skipped+" recortes ignorados. Confira o inventário e toque em Salvar e publicar quando estiver tudo certo.";
  button.textContent="Importação concluída ✓";
  for(const tile of tiles){tile.name.disabled=tile.variation.disabled=tile.price.disabled=tile.quantity.disabled=tile.target.disabled=tile.skip.disabled=true;}
 }catch(error){message.textContent="A importação parou: "+error.message+" Os itens anteriores desta operação podem já ter sido salvos; confira o inventário antes de tentar novamente.";button.disabled=false;button.textContent="Tentar novamente";}
}
