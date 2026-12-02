// O login real e as operações de inventário serão habilitados após configurar o Supabase.
const login=document.querySelector('#login-view');const dashboard=document.querySelector('#dashboard-view');const form=document.querySelector('#login-form');const message=document.querySelector('#login-message');const status=document.querySelector('#admin-status');
form.addEventListener('submit',e=>{e.preventDefault();message.textContent='A autenticação ainda não está conectada. A próxima etapa configura o Supabase Auth.';});
document.querySelector('#logout-button').addEventListener('click',()=>{dashboard.hidden=true;login.hidden=false;});
document.querySelector('#add-pet-button').addEventListener('click',()=>{status.textContent='O formulário de cadastro será implementado junto com o banco e o armazenamento de imagens.';});
document.querySelector('#publish-button').addEventListener('click',()=>{status.textContent='A publicação será ativada após implementar a separação de rascunhos e dados publicados no banco.';});
