import { supabase, isSupabaseConfigured } from "./supabaseClient.js";

const loginView = document.querySelector("#login-view");
const dashboardView = document.querySelector("#dashboard-view");
const form = document.querySelector("#login-form");
const message = document.querySelector("#login-message");
const status = document.querySelector("#admin-status");
const logoutButton = document.querySelector("#logout-button");

function showLogin(text = "") {
  dashboardView.hidden = true;
  loginView.hidden = false;
  message.textContent = text;
}

function showDashboard() {
  loginView.hidden = true;
  dashboardView.hidden = false;
  status.textContent = "Login confirmado. O acesso ao inventário será conectado na próxima etapa.";
}

async function verifyAdmin(user) {
  const { data, error } = await supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) throw error;
  return Boolean(data);
}

async function enterIfAdmin(user) {
  const allowed = await verifyAdmin(user);
  if (!allowed) {
    await supabase.auth.signOut();
    showLogin("Sua conta ainda não está autorizada como administradora. Confira a tabela admin_users.");
    return false;
  }
  showDashboard();
  return true;
}

if (!isSupabaseConfigured) {
  showLogin("O Supabase ainda não está configurado. Confira assets/js/config.js.");
  form.querySelector('button[type="submit"]').disabled = true;
} else {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.querySelector("#email").value.trim();
    const password = document.querySelector("#password").value;
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    message.textContent = "Entrando...";

    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const entered = await enterIfAdmin(data.user);
      if (!entered) return;
    } catch (error) {
      message.textContent = error.message || "Não foi possível entrar. Confira seu e-mail e senha.";
    } finally {
      submitButton.disabled = false;
    }
  });

  logoutButton.addEventListener("click", async () => {
    await supabase.auth.signOut();
    showLogin("Você saiu do painel.");
  });

  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) {
    showLogin("Não foi possível verificar sua sessão. Faça login novamente.");
  } else if (session?.user) {
    try {
      await enterIfAdmin(session.user);
    } catch {
      await supabase.auth.signOut();
      showLogin("Não foi possível validar sua permissão. Tente entrar novamente.");
    }
  } else {
    showLogin();
  }
}

document.querySelector("#add-pet-button").addEventListener("click", () => {
  status.textContent = "O cadastro de pets será implementado na próxima etapa.";
});

document.querySelector("#publish-button").addEventListener("click", () => {
  status.textContent = "A publicação será ativada depois que o cadastro e a edição do inventário estiverem prontos.";
});
