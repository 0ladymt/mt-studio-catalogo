/* MT Studio account screens. Authentication tokens remain in HttpOnly BFF cookies. */
(() => {
  const localApi = window.MT_API_BASE || `${location.protocol}//${location.hostname}:8787`;
  const apiBase = ["127.0.0.1", "localhost"].includes(location.hostname) ? localApi : "";
  const authPages = new Set(["cadastro", "confirmar-email", "login", "conta", "recuperar-senha", "redefinir-senha"]);
  let csrfProof = "";
  let currentSession = null;
  let sessionRequest = null;
  let pendingAccountNotice = null;

  const forms = {
    signup: document.getElementById("signupForm"),
    confirmation: document.getElementById("confirmationForm"),
    login: document.getElementById("loginForm"),
    recovery: document.getElementById("recoveryForm"),
    passwordReset: document.getElementById("passwordResetForm"),
    googleLink: document.getElementById("googleLinkForm"),
    passwordSetup: document.getElementById("passwordSetupForm"),
    profileName: document.getElementById("profileNameForm"),
  };

  function installPasswordToggles() {
    const eye = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.4-5 9.5-5 9.5 5 9.5 5-3.4 5-9.5 5-9.5-5-9.5-5Z"/><circle cx="12" cy="12" r="2.4"/></svg>';
    const eyeOff = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 4 16 16M9.9 7.3A10.7 10.7 0 0 1 12 7c6.1 0 9.5 5 9.5 5a16 16 0 0 1-3.1 3.2M6.2 8.3C3.8 9.6 2.5 12 2.5 12s3.4 5 9.5 5c1 0 1.9-.1 2.7-.4"/><path d="M9.7 9.7a3.2 3.2 0 0 0 4.6 4.6"/></svg>';
    document.querySelectorAll('input[type="password"]').forEach((input) => {
      if (!input.id || input.dataset.toggleReady) return;
      const wrapper = document.createElement("div");
      wrapper.className = "mt-password-field";
      input.parentNode.insertBefore(wrapper, input);
      wrapper.append(input);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "mt-password-toggle";
      button.setAttribute("aria-controls", input.id);
      button.setAttribute("aria-label", "Mostrar senha");
      button.setAttribute("aria-pressed", "false");
      button.innerHTML = eye;
      button.addEventListener("click", () => {
        const visible = input.type === "text";
        input.type = visible ? "password" : "text";
        button.setAttribute("aria-label", visible ? "Mostrar senha" : "Ocultar senha");
        button.setAttribute("aria-pressed", String(!visible));
        button.innerHTML = visible ? eye : eyeOff;
        input.focus();
      });
      wrapper.append(button);
      input.dataset.toggleReady = "true";
    });
  }

  installPasswordToggles();
  const statuses = {
    signup: document.getElementById("signupStatus"),
    confirmation: document.getElementById("confirmationStatus"),
    login: document.getElementById("loginStatus"),
    account: document.getElementById("accountStatus"),
    recovery: document.getElementById("recoveryStatus"),
    passwordReset: document.getElementById("passwordResetStatus"),
    passwordSetup: document.getElementById("passwordSetupStatus"),
  };

  function showStatus(target, message = "", tone = "") {
    target.textContent = message;
    target.dataset.tone = tone;
  }

  const passwordRules = [
    { key: "length", label: "12 caracteres ou mais", test: (value) => value.length >= 12 },
    { key: "uppercase", label: "Uma letra maiúscula", test: (value) => /[A-Z]/.test(value) },
    { key: "lowercase", label: "Uma letra minúscula", test: (value) => /[a-z]/.test(value) },
    { key: "number", label: "Um número", test: (value) => /[0-9]/.test(value) },
    { key: "symbol", label: "Um símbolo", test: (value) => /[^A-Za-z0-9]/.test(value) },
    { key: "match", label: "As senhas coincidem", test: (value, confirmation) => Boolean(confirmation) && value === confirmation },
  ];
  const passwordChecklists = new Map();

  function updatePasswordChecklist(checklist, announce = false) {
    const password = checklist.passwordInput.value;
    const confirmation = checklist.confirmationInput.value;
    const started = Boolean(password || confirmation);
    const unmet = [];

    for (const rule of passwordRules) {
      const met = rule.test(password, confirmation);
      const item = checklist.items.get(rule.key);
      const state = !started ? "neutral" : met ? "met" : "pending";
      item.dataset.state = state;
      item.querySelector(".mt-password-requirement__state").textContent = state === "met" ? "Atendido" : state === "pending" ? "Pendente" : "Neutro";
      item.setAttribute("aria-label", `${rule.label}: ${state === "met" ? "atendido" : state === "pending" ? "pendente" : "não avaliado"}`);
      if (!met) unmet.push(rule);
    }

    if (announce) {
      checklist.summary.textContent = unmet.length
        ? `A senha ainda precisa atender: ${unmet.map((rule) => rule.label.toLowerCase()).join(", ")}.`
        : "Todos os requisitos da senha foram atendidos.";
    } else if (!started) {
      checklist.summary.textContent = "";
    }
    return { valid: unmet.length === 0, unmet };
  }

  function createPasswordChecklist(container) {
    const passwordInput = document.getElementById(container.dataset.passwordField);
    const confirmationInput = document.getElementById(container.dataset.confirmationField);
    if (!passwordInput || !confirmationInput) return;

    const title = document.createElement("p");
    title.className = "mt-password-checklist__title";
    title.textContent = "Sua senha precisa ter:";
    const list = document.createElement("ul");
    list.className = "mt-password-checklist__list";
    const summary = document.createElement("p");
    summary.className = "sr-only";
    summary.setAttribute("role", "status");
    summary.setAttribute("aria-live", "polite");
    summary.setAttribute("aria-atomic", "true");
    const items = new Map();

    for (const rule of passwordRules) {
      const item = document.createElement("li");
      item.dataset.rule = rule.key;
      item.dataset.state = "neutral";
      item.innerHTML = `<span class="mt-password-requirement__marker" aria-hidden="true"></span><span class="mt-password-requirement__label">${rule.label}</span><span class="mt-password-requirement__state">Neutro</span>`;
      list.append(item);
      items.set(rule.key, item);
    }

    container.append(title, list, summary);
    const checklist = { container, passwordInput, confirmationInput, items, summary };
    passwordChecklists.set(passwordInput.form?.id, checklist);
    const update = () => updatePasswordChecklist(checklist);
    passwordInput.addEventListener("input", update);
    confirmationInput.addEventListener("input", update);
    passwordInput.form?.addEventListener("reset", () => queueMicrotask(update));
    update();
  }

  function validatePasswordChecklist(form, status) {
    const checklist = passwordChecklists.get(form.id);
    if (!checklist) return true;
    const result = updatePasswordChecklist(checklist, true);
    if (result.valid) return true;
    showStatus(status, checklist.summary.textContent, "error");
    const onlyMismatch = result.unmet.length === 1 && result.unmet[0].key === "match";
    (onlyMismatch ? checklist.confirmationInput : checklist.passwordInput).focus();
    return false;
  }

  document.querySelectorAll("[data-password-checklist]").forEach(createPasswordChecklist);

  function setBusy(form, busy) {
    form.setAttribute("aria-busy", String(busy));
    for (const control of form.elements) control.disabled = busy;
  }

  async function getCsrf(force = false) {
    if (csrfProof && !force) return csrfProof;
    const response = await fetch(`${apiBase}/api/auth/csrf`, { credentials: "include" });
    if (!response.ok) throw new Error("csrf_unavailable");
    const body = await response.json();
    csrfProof = body.csrfToken;
    return csrfProof;
  }

  async function api(path, { method = "GET", data, retryCsrf = true } = {}) {
    const headers = { Accept: "application/json" };
    if (data !== undefined) {
      headers["Content-Type"] = "application/json";
      headers["X-CSRF-Token"] = await getCsrf();
    }
    const response = await fetch(`${apiBase}${path}`, {
      method,
      credentials: "include",
      headers,
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    let body = {};
    try { body = await response.json(); } catch (_) { /* Empty service response. */ }
    if (response.status === 403 && body.error === "csrf_validation_failed" && data !== undefined && retryCsrf) {
      await getCsrf(true);
      return api(path, { method, data, retryCsrf: false });
    }
    return { response, body };
  }

  async function readSession(force = false) {
    if (sessionRequest && !force) return sessionRequest;
    sessionRequest = api("/api/auth/session").then(({ response, body }) => {
      currentSession = response.ok && body.authenticated ? body : null;
      updateAccountNavigation();
      return currentSession;
    }).catch(() => {
      currentSession = null;
      updateAccountNavigation();
      return null;
    }).finally(() => { sessionRequest = null; });
    return sessionRequest;
  }

  function updateAccountNavigation() {
    const navigation = document.getElementById("accountNav");
    if (!navigation) return;
    navigation.dataset.page = currentSession ? "conta" : "login";
    navigation.textContent = currentSession ? "Minha conta" : "Entrar";
  }

  function errorMessage(error, context) {
    const messages = {
      invalid_signup_data: "Revise os dados e os requisitos da senha.",
      invalid_confirmation_data: "Informe o e-mail e o código de seis dígitos.",
      confirmation_invalid_or_expired: "Código incorreto, expirado ou já utilizado.",
      invalid_login_data: "Informe um e-mail válido e sua senha.",
      invalid_credentials: "E-mail ou senha incorretos.",
      email_not_confirmed: "Confirme seu e-mail antes de entrar.",
      already_authenticated: "Você já está autenticado.",
      too_many_requests: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
      verification_temporarily_unavailable: "Não foi possível reenviar o código agora.",
      signup_temporarily_unavailable: "Não foi possível criar a conta agora.",
      confirmation_temporarily_unavailable: "Não foi possível confirmar o e-mail agora.",
      login_temporarily_unavailable: "O acesso está temporariamente indisponível.",
      invalid_password_reset_data: "Revise o e-mail, o código e os requisitos da nova senha.",
      password_reset_invalid_or_expired: "Código incorreto, expirado ou já utilizado.",
      recovery_temporarily_unavailable: "Não foi possível solicitar a recuperação agora.",
      password_reset_temporarily_unavailable: "Não foi possível redefinir a senha agora.",
      google_oauth_temporarily_unavailable: "Não foi possível iniciar o acesso com Google agora.",
      invalid_password_confirmation: "Informe sua senha atual.",
      recent_reauthentication_required: "Confirme sua senha novamente para continuar.",
      google_link_not_eligible: "Esta conta não está elegível para vinculação neste momento.",
      google_already_linked: "O Google já está vinculado a esta conta.",
      google_link_temporarily_unavailable: "Não foi possível iniciar a vinculação agora.",
      password_setup_not_eligible: "Esta conta não está elegível para definir senha.",
      password_already_configured: "Esta conta já possui uma senha configurada.",
      password_setup_session_invalid: "Sua sessão expirou. Entre novamente para continuar.",
      invalid_password_setup_data: "Revise o código e os requisitos da nova senha.",
      password_setup_invalid_or_expired: "Código incorreto, expirado ou já utilizado.",
      password_setup_temporarily_unavailable: "Não foi possível definir a senha agora.",
      invalid_profile_data: "Use um nome válido entre 2 e 80 caracteres.",
      profile_not_found: "Não foi possível localizar seu perfil.",
      profile_update_unavailable: "Não foi possível atualizar seu nome agora.",
    };
    return messages[error] ?? `Não foi possível concluir ${context}. Tente novamente.`;
  }

  forms.signup?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get("password") ?? "");
    if (!form.reportValidity()) return;
    if (!validatePasswordChecklist(form, statuses.signup)) return;
    setBusy(form, true);
    showStatus(statuses.signup, "Criando sua conta…", "loading");
    try {
      const payload = { displayName: String(data.get("displayName")), email: String(data.get("email")), password };
      const { response, body } = await api("/api/auth/signup", { method: "POST", data: payload });
      if (!response.ok) throw new Error(body.error ?? "signup_failed");
      sessionStorage.setItem("mt_pending_email", payload.email.trim().toLowerCase());
      form.reset();
      window.mtOpenPage("confirmar-email");
      fillPendingEmail();
      showStatus(statuses.confirmation, "Conta criada. Digite o código enviado ao seu e-mail.", "success");
    } catch (error) {
      showStatus(statuses.signup, errorMessage(error.message, "o cadastro"), "error");
    } finally {
      setBusy(form, false);
    }
  });

  forms.confirmation?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    setBusy(form, true);
    showStatus(statuses.confirmation, "Confirmando seu e-mail…", "loading");
    try {
      const payload = { email: String(data.get("email")), token: String(data.get("token")).replace(/\D/g, "") };
      const { response, body } = await api("/api/auth/confirm-email", { method: "POST", data: payload });
      if (!response.ok) throw new Error(body.error ?? "confirmation_failed");
      sessionStorage.removeItem("mt_pending_email");
      form.reset();
      if (body.authenticated) {
        await readSession(true);
        window.mtOpenPage("conta");
        showStatus(statuses.account, "E-mail confirmado. Sua conta está autenticada.", "success");
      } else {
        forms.login.elements.email.value = payload.email.trim().toLowerCase();
        window.mtOpenPage("login");
        showStatus(statuses.login, "E-mail confirmado. Agora você já pode entrar.", "success");
      }
    } catch (error) {
      showStatus(statuses.confirmation, errorMessage(error.message, "a confirmação"), "error");
    } finally { setBusy(form, false); }
  });

  document.getElementById("resendVerification")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const email = forms.confirmation.elements.email.value;
    if (!forms.confirmation.elements.email.reportValidity()) return;
    button.disabled = true;
    showStatus(statuses.confirmation, "Solicitando um novo código…", "loading");
    try {
      const { response, body } = await api("/api/auth/resend-verification", { method: "POST", data: { email } });
      if (!response.ok) throw new Error(body.error ?? "resend_failed");
      showStatus(statuses.confirmation, "Se a conta estiver elegível, um novo código foi enviado.", "success");
    } catch (error) {
      showStatus(statuses.confirmation, errorMessage(error.message, "o reenvio"), "error");
    } finally { button.disabled = false; }
  });

  forms.login?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    setBusy(form, true);
    showStatus(statuses.login, "Validando seu acesso…", "loading");
    try {
      const { response, body } = await api("/api/auth/login", {
        method: "POST",
        data: { email: String(data.get("email")), password: String(data.get("password")) },
      });
      form.elements.password.value = "";
      if (!response.ok) throw new Error(body.error ?? "login_failed");
      currentSession = body;
      updateAccountNavigation();
      await loadAccount();
      window.mtOpenPage("conta");
    } catch (error) {
      form.elements.password.value = "";
      showStatus(statuses.login, errorMessage(error.message, "o login"), "error");
    } finally { setBusy(form, false); }
  });

  document.querySelectorAll("[data-google-auth]").forEach((button) => {
    button.addEventListener("click", async () => {
      const form = button.closest("form");
      const status = form === forms.signup ? statuses.signup : statuses.login;
      setBusy(form, true);
      showStatus(status, "Abrindo o acesso seguro do Google…", "loading");
      try {
        const { response, body } = await api("/api/auth/google/start", { method: "POST", data: {} });
        if (!response.ok || !body.authorizationUrl) throw new Error(body.error ?? "google_oauth_failed");
        location.assign(body.authorizationUrl);
      } catch (error) {
        showStatus(status, errorMessage(error.message, "o acesso com Google"), "error");
        setBusy(form, false);
      }
    });
  });

  forms.recovery?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const email = String(new FormData(form).get("email")).trim().toLowerCase();
    setBusy(form, true);
    showStatus(statuses.recovery, "Solicitando seu código…", "loading");
    try {
      const { response, body } = await api("/api/auth/request-password-reset", { method: "POST", data: { email } });
      if (!response.ok) throw new Error(body.error ?? "recovery_failed");
      sessionStorage.setItem("mt_recovery_email", email);
      window.mtOpenPage("redefinir-senha");
      fillRecoveryEmail();
      showStatus(statuses.passwordReset, "Se a conta estiver elegível, o código foi enviado.", "success");
    } catch (error) {
      showStatus(statuses.recovery, errorMessage(error.message, "a recuperação"), "error");
    } finally { setBusy(form, false); }
  });

  forms.passwordReset?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const password = String(data.get("password") ?? "");
    if (!validatePasswordChecklist(form, statuses.passwordReset)) return;
    setBusy(form, true);
    showStatus(statuses.passwordReset, "Redefinindo sua senha…", "loading");
    try {
      const payload = {
        email: String(data.get("email")),
        token: String(data.get("token")).replace(/\D/g, ""),
        password,
      };
      const { response, body } = await api("/api/auth/reset-password", { method: "POST", data: payload });
      form.elements.password.value = "";
      form.elements.passwordConfirm.value = "";
      if (!response.ok) throw new Error(body.error ?? "password_reset_failed");
      sessionStorage.removeItem("mt_recovery_email");
      currentSession = null;
      updateAccountNavigation();
      forms.login.elements.email.value = payload.email.trim().toLowerCase();
      form.reset();
      window.mtOpenPage("login");
      showStatus(statuses.login, "Senha redefinida. Entre novamente com sua nova senha.", "success");
    } catch (error) {
      form.elements.password.value = "";
      form.elements.passwordConfirm.value = "";
      showStatus(statuses.passwordReset, errorMessage(error.message, "a redefinição"), "error");
    } finally { setBusy(form, false); }
  });

  document.getElementById("resendRecovery")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const email = forms.passwordReset.elements.email.value;
    if (!forms.passwordReset.elements.email.reportValidity()) return;
    button.disabled = true;
    showStatus(statuses.passwordReset, "Solicitando um novo código…", "loading");
    try {
      const { response, body } = await api("/api/auth/request-password-reset", { method: "POST", data: { email } });
      if (!response.ok) throw new Error(body.error ?? "recovery_failed");
      showStatus(statuses.passwordReset, "Se a conta estiver elegível, um novo código foi enviado.", "success");
    } catch (error) {
      showStatus(statuses.passwordReset, errorMessage(error.message, "o reenvio"), "error");
    } finally { button.disabled = false; }
  });

  document.getElementById("logoutButton")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    showStatus(statuses.account, "Encerrando sua sessão…", "loading");
    try {
      const { response, body } = await api("/api/auth/logout", { method: "POST", data: {} });
      if (!response.ok) throw new Error(body.error ?? "logout_failed");
      currentSession = null;
      csrfProof = "";
      updateAccountNavigation();
      window.mtOpenPage("login");
      showStatus(statuses.login, "Sessão encerrada com segurança.", "success");
    } catch (_) {
      showStatus(statuses.account, "Não foi possível sair agora. Tente novamente.", "error");
    } finally { button.disabled = false; }
  });

  document.getElementById("showGoogleLinkForm")?.addEventListener("click", () => {
    forms.googleLink.hidden = false;
    forms.googleLink.elements.password.focus();
  });

  document.getElementById("cancelGoogleLink")?.addEventListener("click", () => {
    forms.googleLink.reset();
    forms.googleLink.hidden = true;
    document.getElementById("showGoogleLinkForm").focus();
  });

  forms.googleLink?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const password = String(new FormData(form).get("password") ?? "");
    setBusy(form, true);
    showStatus(statuses.account, "Confirmando sua identidade…", "loading");
    try {
      const reauthentication = await api("/api/auth/reauthenticate-password", { method: "POST", data: { password } });
      form.elements.password.value = "";
      if (!reauthentication.response.ok) throw new Error(reauthentication.body.error ?? "reauthentication_failed");
      const linking = await api("/api/auth/google/link/start", { method: "POST", data: {} });
      if (!linking.response.ok || !linking.body.authorizationUrl) throw new Error(linking.body.error ?? "google_link_failed");
      location.assign(linking.body.authorizationUrl);
    } catch (error) {
      form.elements.password.value = "";
      showStatus(statuses.account, errorMessage(error.message, "a vinculação"), "error");
      setBusy(form, false);
    }
  });

  document.getElementById("showPasswordSetupForm")?.addEventListener("click", () => {
    forms.passwordSetup.hidden = false;
    document.getElementById("requestPasswordSetupCode").focus();
  });

  document.getElementById("cancelPasswordSetup")?.addEventListener("click", () => {
    forms.passwordSetup.reset();
    forms.passwordSetup.hidden = true;
    document.getElementById("passwordSetupFields").hidden = true;
    showStatus(statuses.passwordSetup);
    document.getElementById("showPasswordSetupForm").focus();
  });

  async function requestPasswordSetupCode(button) {
    button.disabled = true;
    showStatus(statuses.passwordSetup, "Enviando seu código de segurança…", "loading");
    try {
      const { response, body } = await api("/api/auth/password/setup/request", { method: "POST", data: {} });
      if (!response.ok) throw new Error(body.error ?? "password_setup_failed");
      document.getElementById("passwordSetupFields").hidden = false;
      forms.passwordSetup.elements.token.focus();
      showStatus(statuses.passwordSetup, "Código enviado ao e-mail confirmado da sua conta.", "success");
    } catch (error) {
      showStatus(statuses.passwordSetup, errorMessage(error.message, "o envio do código"), "error");
    } finally { button.disabled = false; }
  }

  document.getElementById("requestPasswordSetupCode")?.addEventListener("click", (event) => requestPasswordSetupCode(event.currentTarget));
  document.getElementById("resendPasswordSetupCode")?.addEventListener("click", (event) => requestPasswordSetupCode(event.currentTarget));

  forms.passwordSetup?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const password = String(data.get("password") ?? "");
    if (!validatePasswordChecklist(form, statuses.passwordSetup)) return;
    const token = String(data.get("token") ?? "").trim();
    setBusy(form, true);
    showStatus(statuses.passwordSetup, "Configurando seu novo método de acesso…", "loading");
    try {
      const { response, body } = await api("/api/auth/password/setup/confirm", {
        method: "POST",
        data: { token, password },
      });
      if (!response.ok) throw new Error(body.error ?? "password_setup_failed");
      form.reset();
      currentSession = null;
      csrfProof = "";
      updateAccountNavigation();
      window.mtOpenPage("login");
      showStatus(statuses.login, "Senha configurada. Entre novamente com Google ou e-mail e senha.", "success");
    } catch (error) {
      form.elements.token.value = "";
      showStatus(statuses.passwordSetup, errorMessage(error.message, "a definição da senha"), "error");
      setBusy(form, false);
      form.elements.token.focus();
    }
  });

  function fillPendingEmail() {
    const pendingEmail = sessionStorage.getItem("mt_pending_email");
    if (pendingEmail && forms.confirmation) forms.confirmation.elements.email.value = pendingEmail;
  }

  function fillRecoveryEmail() {
    const recoveryEmail = sessionStorage.getItem("mt_recovery_email");
    if (recoveryEmail && forms.passwordReset) forms.passwordReset.elements.email.value = recoveryEmail;
  }

  let currentDisplayName = "Cliente";

  const orderStatusLabels = { pending_payment: "Pagamento pendente", paid: "Pago", expired: "Expirado", failed: "Falhou", refunded: "Reembolsado" };
  const formatMoney = (cents) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
  const formatBytes = (bytes) => new Intl.NumberFormat("pt-BR", { style: "unit", unit: bytes >= 1048576 ? "megabyte" : "kilobyte", maximumFractionDigits: 1 }).format(bytes / (bytes >= 1048576 ? 1048576 : 1024));

  async function requestOrderDownload(orderId, entitlementId, button) {
    button.disabled = true;
    const status = document.getElementById("orderHistoryStatus");
    showStatus(status, "Gerando um acesso privado temporário…", "loading");
    try {
      const { response, body } = await api(`/api/orders/${orderId}/downloads/${entitlementId}`, { method: "POST", data: { requestId: crypto.randomUUID() } });
      if (!response.ok) throw new Error(body.error ?? "download_failed");
      showStatus(status, "Link privado criado. O download será iniciado.", "success");
      window.location.assign(body.download.url);
    } catch (error) {
      showStatus(status, error.message === "download_not_eligible" ? "Este pedido não está elegível para download." : "Não foi possível gerar o download agora.", "error");
    } finally { button.disabled = false; }
  }

  function renderOrderHistory(orders) {
    const list = document.getElementById("orderHistoryList");
    const status = document.getElementById("orderHistoryStatus");
    list.replaceChildren();
    if (!orders.length) { showStatus(status, "Você ainda não possui pedidos."); return; }
    showStatus(status, `${orders.length} ${orders.length === 1 ? "pedido encontrado" : "pedidos encontrados"}.`);
    for (const order of orders) {
      const card = document.createElement("article"); card.className = "mt-order-history__order";
      const head = document.createElement("div"); head.className = "mt-order-history__order-head";
      const title = document.createElement("strong"); title.textContent = `Pedido ${order.id.slice(0, 8).toUpperCase()}`;
      const state = document.createElement("span"); state.textContent = orderStatusLabels[order.status] || order.status;
      const total = document.createElement("span"); total.textContent = formatMoney(order.totalCents);
      head.append(title, state, total); card.append(head);
      if (order.status === "pending_payment") {
        const paymentBox = document.createElement("div");
        paymentBox.className = "mt-order-history__payment";
        const payButton = document.createElement("button");
        payButton.type = "button";
        payButton.className = "mt-button";
        payButton.textContent = "Pagar com Pix";
        const paymentStatus = document.createElement("p");
        paymentStatus.className = "mt-auth-status";
        paymentStatus.setAttribute("role", "status");
        paymentStatus.setAttribute("aria-live", "polite");
        paymentBox.append(payButton, paymentStatus);
        card.append(paymentBox);
        payButton.addEventListener("click", async () => {
          payButton.disabled = true;
          paymentStatus.textContent = "Consultando cobrança Pix…";
          try {
            let paymentResponse = await api(`/api/orders/${order.id}/payment`);
            let payment = paymentResponse.response.ok ? paymentResponse.body.payment : null;
            if (!payment || ["expired", "failed", "cancelled"].includes(payment.status) || (payment.status === "creating" && !payment.providerPaymentId && !payment.provider_payment_id)) {
              paymentStatus.textContent = "Gerando uma nova cobrança Pix…";
              const created = await api(`/api/orders/${order.id}/pix`, { method: "POST", data: { requestId: crypto.randomUUID() } });
              if (!created.response.ok) throw new Error(created.body.error || "pix_failed");
              payment = created.body.payment;
            }
            if (!payment) throw new Error("payment_unavailable");
            paymentBox.querySelector(".mt-order-history__pix")?.remove();
            const pix = document.createElement("div");
            pix.className = "mt-order-history__pix";
            const label = document.createElement("strong"); label.textContent = "PAGUE COM PIX";
            if (location.hostname === "127.0.0.1" || location.hostname === "localhost") { const mock = document.createElement("small"); mock.textContent = "Pagamento simulado — ambiente de testes."; mock.className = "mt-commerce__mock-note"; pix.append(mock); }
            const code = document.createElement("textarea"); code.readOnly = true; code.rows = 3; code.value = payment.qrCode || ""; code.setAttribute("aria-label", "Pix copia e cola");
            const copy = document.createElement("button"); copy.type = "button"; copy.className = "mt-button mt-button--outline"; copy.textContent = "Copiar código Pix"; copy.disabled = !code.value;
            copy.addEventListener("click", async () => { if (!code.value) return; await navigator.clipboard.writeText(code.value); copy.textContent = "Código copiado"; setTimeout(() => { copy.textContent = "Copiar código Pix"; }, 1800); });
            const expiry = document.createElement("small"); expiry.textContent = payment.expiresAt ? `Válido até ${new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(payment.expiresAt))}.` : "";
            pix.append(label, code, copy, expiry);
            if (payment.qrCodeBase64) { const qr = document.createElement("img"); qr.alt = "QR Code Pix do pedido"; qr.src = `data:image/png;base64,${payment.qrCodeBase64}`; pix.prepend(qr); }
            paymentBox.append(pix);
            paymentStatus.textContent = "Pix disponível. O pedido permanece pendente até a confirmação do pagamento.";
          } catch (error) {
            paymentStatus.textContent = error.message === "payment_not_found" ? "Não foi possível gerar o Pix agora." : "Não foi possível carregar o Pix deste pedido.";
          } finally { payButton.disabled = false; }
        });
      }
      for (const item of order.items || []) {
        const itemBox = document.createElement("div"); itemBox.className = "mt-order-history__item";
        const copy = document.createElement("div"); const name = document.createElement("strong"); name.textContent = item.name;
        const version = document.createElement("span"); version.textContent = `Versão ${item.versionLabel}`; copy.append(name, version); itemBox.append(copy);
        const files = document.createElement("div"); files.className = "mt-order-history__files";
        for (const file of item.downloads || []) {
          const row = document.createElement("div"); row.className = "mt-order-history__file";
          const label = document.createElement("span"); label.textContent = `${file.displayName} · ${formatBytes(file.sizeBytes)}`;
          const button = document.createElement("button"); button.type = "button"; button.className = "mt-button mt-button--outline"; button.textContent = file.status === "active" && order.downloadEligible ? "Baixar arquivo" : "Download indisponível"; button.disabled = file.status !== "active" || !order.downloadEligible;
          button.addEventListener("click", () => requestOrderDownload(order.id, file.entitlementId, button)); row.append(label, button); files.append(row);
        }
        if (!(item.downloads || []).length) { const unavailable = document.createElement("span"); unavailable.textContent = order.status === "paid" ? "Entrega em preparação." : "Downloads liberados somente após pagamento confirmado."; files.append(unavailable); }
        itemBox.append(files); card.append(itemBox);
      }
      list.append(card);
    }
  }

  async function loadOrderHistory() {
    const { response, body } = await api("/api/orders");
    if (!response.ok) { showStatus(document.getElementById("orderHistoryStatus"), "Não foi possível consultar seus pedidos.", "error"); return; }
    renderOrderHistory(body.orders || []);
  }

  function renderAccountName(name) {
    currentDisplayName = name || "Cliente";
    document.getElementById("accountName").textContent = `${currentDisplayName}.`;
    document.getElementById("accountDisplayName").textContent = currentDisplayName;
    if (forms.profileName) forms.profileName.elements.displayName.value = currentDisplayName;
  }

  document.getElementById("showProfileNameForm")?.addEventListener("click", () => {
    forms.profileName.hidden = false;
    forms.profileName.elements.displayName.value = currentDisplayName;
    forms.profileName.elements.displayName.focus();
  });

  document.getElementById("cancelProfileName")?.addEventListener("click", () => {
    forms.profileName.elements.displayName.value = currentDisplayName;
    forms.profileName.hidden = true;
    showStatus(statuses.account);
    document.getElementById("showProfileNameForm").focus();
  });

  forms.profileName?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const displayName = String(new FormData(form).get("displayName") ?? "");
    setBusy(form, true);
    showStatus(statuses.account, "Salvando seu nome…", "loading");
    try {
      const { response, body } = await api("/api/profile", { method: "PATCH", data: { displayName } });
      if (!response.ok) throw new Error(body.error ?? "profile_update_failed");
      renderAccountName(body.profile?.display_name || "Cliente");
      form.hidden = true;
      showStatus(statuses.account, "Nome atualizado com segurança.", "success");
      document.getElementById("showProfileNameForm").focus();
    } catch (error) {
      showStatus(statuses.account, errorMessage(error.message, "a atualização do perfil"), "error");
    } finally {
      setBusy(form, false);
    }
  });

  async function loadAccount() {
    const session = currentSession ?? await readSession(true);
    if (!session) return false;
    const { response, body } = await api("/api/profile");
    if (!response.ok) return false;
    const name = body.profile?.display_name || "Cliente";
    renderAccountName(name);
    document.getElementById("accountEmail").textContent = session.user?.email || "E-mail confirmado";
    const methodsResponse = await api("/api/auth/access-methods");
    if (methodsResponse.response.ok) updateAccessMethods(methodsResponse.body);
    await loadOrderHistory();
    if (pendingAccountNotice) {
      showStatus(statuses.account, pendingAccountNotice.message, pendingAccountNotice.tone);
      pendingAccountNotice = null;
    } else {
      showStatus(statuses.account);
    }
    return true;
  }

  function updateAccessMethods(access) {
    const hasPassword = Boolean(access.methods?.password);
    const hasGoogle = Boolean(access.methods?.google);
    document.getElementById("passwordMethodState").textContent = hasPassword ? "Ativo e confirmado" : "Não configurado";
    document.getElementById("passwordMethodBadge").hidden = !hasPassword;
    document.getElementById("googleMethodState").textContent = hasGoogle ? "Acesso disponível" : "Ainda não vinculado";
    document.getElementById("googleLinkedBadge").hidden = !hasGoogle;
    document.getElementById("showGoogleLinkForm").hidden = hasGoogle || !hasPassword || !access.emailConfirmed;
    document.getElementById("showPasswordSetupForm").hidden = !access.actions?.canSetupPassword;
    if (hasGoogle) forms.googleLink.hidden = true;
    if (!access.actions?.canSetupPassword) forms.passwordSetup.hidden = true;
  }

  window.addEventListener("mt:page", async (event) => {
    const page = event.detail;
    if (!authPages.has(page)) return;
    if (page === "confirmar-email") fillPendingEmail();
    if (page === "redefinir-senha") fillRecoveryEmail();
    const session = await readSession();
    if (page === "conta" && !session) {
      window.mtOpenPage("login");
      showStatus(statuses.login, "Entre para acessar sua conta.", "info");
      return;
    }
    if (["login", "cadastro", "recuperar-senha", "redefinir-senha"].includes(page) && session) {
      await loadAccount();
      window.mtOpenPage("conta");
      return;
    }
    if (page === "conta") await loadAccount();
  });

  document.addEventListener("DOMContentLoaded", () => {
    fillPendingEmail();
    fillRecoveryEmail();
    const linkResult = new URLSearchParams(location.search).get("link");
    if (linkResult) {
      const messages = {
        "google-linked": ["Google vinculado com segurança à sua conta.", "success"],
        cancelled: ["A vinculação com Google foi cancelada. Sua conta não foi alterada.", "info"],
        failed: ["Não foi possível concluir a vinculação com Google.", "error"],
      };
      const [message, tone] = messages[linkResult] ?? messages.failed;
      pendingAccountNotice = { message, tone };
      history.replaceState(null, "", `${location.pathname}#conta`);
    }
    readSession().then((session) => {
      if (location.hash === "#conta" && !session) window.mtOpenPage("login");
      if (location.hash === "#conta" && session) loadAccount();
    });
    const oauthResult = new URLSearchParams(location.search).get("oauth");
    if (oauthResult === "cancelled") {
      showStatus(statuses.login, "O acesso com Google foi cancelado. Nenhuma sessão foi criada.", "info");
      history.replaceState(null, "", `${location.pathname}${location.hash || "#login"}`);
    }
  });
})();
