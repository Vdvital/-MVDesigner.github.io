(async () => {
  const { $, $$, esc, toast } = U;
  const real = await U.requireLogin();
  if (real) U.showAviso(document.getElementById("aviso-banner"), real);
  if (!real) return;
  if (real.role === "admin") { location.replace("admin.html"); return; }
  U.modeBanner();

  /* ---------- representante: vários fornecedores, um catálogo para cada ---------- */
  const isRep = real.conta === "representante";
  let fornecedores = [], atual = null;
  if (isRep) {
    try { fornecedores = await DB.listFornecedores(real.slug); } catch { fornecedores = []; }
    const FK = `cat_rep_f_${real.uid}`;
    let want = new URLSearchParams(location.search).get("f");
    try { want = want || localStorage.getItem(FK); } catch { /* ignore */ }
    atual = fornecedores.find((f) => f.slug === want) || fornecedores[0] || null;
    try { if (atual) localStorage.setItem(FK, atual.slug); } catch { /* ignore */ }
    paintRepBar();
    if (!atual) { repEmpty(); return; }
  }
  // dentro do painel, "me" é a conta + o catálogo que está aberto (para o representante, o fornecedor escolhido)
  const me = isRep ? { ...real, slug: atual.slug } : real;

  function paintRepBar() {
    const bar = document.getElementById("rep-bar");
    bar.hidden = false;
    const hub = `${new URL("representante.html", location.href).href}?r=${encodeURIComponent(real.slug)}`;
    $("#rep-chips").innerHTML = fornecedores.map((f) => `<a class="rep-chip ${atual && f.slug === atual.slug ? "on" : ""}" href="painel.html?f=${encodeURIComponent(f.slug)}${location.hash}">
      ${f.store && f.store.logo ? `<img src="${esc(f.store.logo)}" alt="">` : `<span class="rep-ini" aria-hidden="true">${esc(((f.store && f.store.name) || "?").charAt(0).toUpperCase())}</span>`}
      <span>${esc((f.store && f.store.name) || f.slug)}</span><small>${(f.products || []).length}</small></a>`).join("");
    $("#rep-count").textContent = `${fornecedores.length} ${fornecedores.length === 1 ? "fornecedor" : "fornecedores"}`;
    $("#rep-hub").href = hub;
    $("#rep-hub-copy").onclick = async () => { try { await navigator.clipboard.writeText(hub); toast("Link da sua vitrine copiado."); } catch { prompt("Copie o link da vitrine:", hub); } };
    $("#rep-new").onclick = () => abrirImportador(null);
    $("#rep-edit").hidden = !atual;
    $("#rep-edit").onclick = () => abrirImportador(atual);
    $("#rep-hub-edit").onclick = editarVitrine;
    $("#rep-model").onclick = modeloVarios;
    $("#rep-xls").onchange = planilhaVarios;
  }
  let hubLogo = "";
  async function editarVitrine() {
    const dlg = $("#dlg-hub");
    let hub = null;
    try { hub = await DB.getMyCatalog(real); } catch { hub = null; }
    if (!hub) return toast("Não encontrei a sua vitrine. Fale com o administrador.", "err");
    const s = hub.store || {};
    hubLogo = s.logo || "";
    $("#hub-name").value = s.name || real.name || ""; $("#hub-about").value = s.about || "";
    $("#hub-wa").value = s.whatsapp || real.whatsapp || ""; $("#hub-ig").value = s.instagram || ""; $("#hub-accent").value = s.accent || "#ff6a36";
    const paint = () => { $("#hub-logo-img").hidden = !hubLogo; if (hubLogo) $("#hub-logo-img").src = hubLogo; $("#hub-logo-txt").hidden = !!hubLogo; $("#hub-logo-del").hidden = !hubLogo; };
    paint();
    $("#hub-logo").onclick = () => $("#hub-logo-file").click();
    $("#hub-logo-file").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { hubLogo = await U.squareIcon(f, 256); paint(); } catch (err) { toast(err.message, "err"); } e.target.value = ""; };
    $("#hub-logo-del").onclick = () => { hubLogo = ""; paint(); };
    dlg.onclose = async () => {
      if (dlg.returnValue !== "save") return;
      const store2 = { ...s, name: $("#hub-name").value.trim() || real.name, about: $("#hub-about").value.trim(), whatsapp: $("#hub-wa").value.replace(/\D/g, ""),
        instagram: $("#hub-ig").value.trim().replace(/^@/, ""), accent: $("#hub-accent").value, logo: hubLogo };
      try { await DB.saveMyCatalog(real, { store: store2, products: [] }); toast("Vitrine salva!"); } catch (err) { toast(err.message, "err"); }
    };
    dlg.showModal();
  }
  /* ---------- importador (fornecedor que o representante representa): nome, logo, cor e desconto máximo ---------- */
  var fornLogo = ""; // var: estas funções também rodam na tela vazia (antes do resto do painel carregar)
  async function abrirImportador(f) {
    const dlg = $("#dlg-forn"), editing = !!f;
    let aj = null, c = null;
    if (editing) {
      try { c = await DB.getMyCatalog({ ...real, slug: f.slug }); aj = await DB.getAjustes(f.slug); } catch { /* segue */ }
    }
    const st = (c && c.store) || {};
    fornLogo = st.logo || "";
    $("#forn-title").textContent = editing ? "Editar importador" : "Novo importador";
    $("#forn-sub").hidden = editing;
    $("#forn-name").value = editing ? st.name || "" : "";
    $("#forn-desc").value = aj && aj.descontoMax ? String(aj.descontoMax) : "";
    $("#forn-cor").value = st.accent || "#ff6a36";
    const paint = () => { $("#forn-logo-img").hidden = !fornLogo; if (fornLogo) $("#forn-logo-img").src = fornLogo; $("#forn-logo-txt").hidden = !!fornLogo; $("#forn-logo-del").hidden = !fornLogo; };
    paint();
    $("#forn-logo").onclick = () => $("#forn-logo-file").click();
    $("#forn-logo-file").onchange = async (e) => { const fl = e.target.files[0]; if (!fl) return; try { fornLogo = await U.squareIcon(fl, 256); paint(); } catch (err) { toast(err.message, "err"); } e.target.value = ""; };
    $("#forn-logo-del").onclick = () => { fornLogo = ""; paint(); };
    $("#forn-form").onsubmit = async (e) => {
      if (e.submitter && e.submitter.value !== "save") return;
      e.preventDefault();
      const nome = $("#forn-name").value.trim();
      const desc = Math.min(100, Math.max(0, Number(String($("#forn-desc").value).replace(",", ".")) || 0));
      if (nome.length < 2) { $("#forn-name").focus(); return toast("Informe o nome do importador.", "err"); }
      const btn = $("#forn-save"); btn.disabled = true;
      try {
        const slug = editing ? f.slug : (await DB.createFornecedor(real, { name: nome })).slug;
        const prof = { ...real, slug };
        const cur = editing ? c : await DB.getMyCatalog(prof);
        const curStore = (cur && cur.store) || {};
        await DB.saveMyCatalog(prof, { store: { ...curStore, name: nome, logo: fornLogo, accent: $("#forn-cor").value, whatsapp: curStore.whatsapp || await repWhatsapp() }, products: (cur && cur.products) || [] });
        await DB.saveAjustes({ fator: 1, arred: "centavo", ...(aj || {}), descontoMax: desc }, slug);
        dlg.close();
        toast(editing ? "Importador atualizado!" : `Importador ${nome} cadastrado!`);
        location.href = `painel.html?f=${encodeURIComponent(slug)}${editing ? location.hash : "#produtos"}`;
      } catch (err) { toast(err.message, "err"); }
      btn.disabled = false;
    };
    dlg.showModal(); setTimeout(() => $("#forn-name").focus(), 50);
  }
  /** WhatsApp que recebe os pedidos dos clientes nos catálogos do representante: o da vitrine (ou o do cadastro). */
  async function repWhatsapp() {
    try { const hub = await DB.getMyCatalog(real); return String((hub && hub.store && hub.store.whatsapp) || real.whatsapp || "").replace(/\D/g, ""); }
    catch { return String(real.whatsapp || "").replace(/\D/g, ""); }
  }

  /* ---------- planilha com vários importadores (coluna "Fornecedor") ---------- */
  function normName(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); }
  function modeloVarios() { U.exportProductsToExcel([], "modelo-varios-importadores.xlsx", { fornecedor: true }).catch((e) => toast(e.message, "err")); }
  var riGroups = [];
  async function planilhaVarios(e) {
    const file = e.target.files[0]; e.target.value = "";
    if (!file) return;
    let rows;
    try { rows = await U.readProductsFromExcel(file); } catch (err) { return toast(err.message, "err"); }
    if (!rows.some((r) => r.fornecedor)) return toast("A planilha precisa da coluna \"Fornecedor\" (ou \"Importador\"). Baixe o modelo.", "err");
    const semForn = rows.filter((r) => !r.fornecedor).length;
    const map = new Map();
    rows.filter((r) => r.fornecedor).forEach((r) => {
      const k = normName(r.fornecedor);
      if (!map.has(k)) map.set(k, { name: r.fornecedor, items: [] });
      const { fornecedor, ...p } = r; map.get(k).items.push(p);
    });
    riGroups = [...map.values()].map((g) => ({ ...g, existing: fornecedores.find((f) => normName(f.store && f.store.name) === normName(g.name)) || null }));
    $("#ri-info").textContent = `${rows.length - semForn} produtos de ${riGroups.length} ${riGroups.length === 1 ? "importador" : "importadores"} em "${file.name}".${semForn ? ` ${semForn} linhas sem fornecedor serão ignoradas.` : ""}`;
    $("#ri-list").innerHTML = riGroups.map((g) => `<li><b>${esc(g.name)}</b><span>${g.items.length} ${g.items.length === 1 ? "produto" : "produtos"}</span><small class="${g.existing ? "" : "novo"}">${g.existing ? "atualiza o catálogo" : "novo importador"}</small></li>`).join("");
    $("#ri-progress").hidden = true; $("#ri-go").disabled = false; $("#ri-go").onclick = riImport;
    $("#dlg-repimp").showModal();
  }
  async function riImport() {
    const mode = $("#dlg-repimp").querySelector("input[name=ri-mode]:checked").value;
    const go = $("#ri-go"); go.disabled = true; $("#ri-cancel").disabled = true;
    const prog = $("#ri-progress"); prog.hidden = false;
    const wa = await repWhatsapp();
    let firstSlug = null, ok = 0;
    for (const [i, g] of riGroups.entries()) {
      prog.textContent = `Importando ${i + 1} de ${riGroups.length}: ${g.name}…`;
      try {
        const slug = g.existing ? g.existing.slug : (await DB.createFornecedor(real, { name: g.name })).slug;
        const prof = { ...real, slug };
        const c = await DB.getMyCatalog(prof);
        const st = { ...((c && c.store) || {}), name: (c && c.store && c.store.name) || g.name, whatsapp: (c && c.store && c.store.whatsapp) || wa };
        const old = new Map(((c && c.products) || []).map((p) => [String(p.code), p]));
        const incoming = g.items.map((p) => ({ ...p, images: old.get(String(p.code))?.images || [] }));
        let list;
        if (mode === "replace") list = incoming;
        else { const byCode = new Map(old); incoming.forEach((p) => byCode.set(String(p.code), { ...byCode.get(String(p.code)), ...p })); list = [...byCode.values()]; }
        if (st.driveFolderId && CATALOGO_CONFIG.googleApiKey) { try { list = U.matchImages(list, await U.driveList(st.driveFolderId)).products; } catch { /* sem fotos */ } }
        await DB.saveMyCatalog(prof, { store: st, products: list });
        firstSlug = firstSlug || slug; ok++;
      } catch (err) { toast(`${g.name}: ${err.message}`, "err"); }
    }
    prog.textContent = `Pronto! ${ok} de ${riGroups.length} importadores atualizados.`;
    toast(`Planilha importada: ${ok} ${ok === 1 ? "importador" : "importadores"}.`);
    $("#ri-cancel").disabled = false;
    setTimeout(() => { location.href = `painel.html?f=${encodeURIComponent((atual && atual.slug) || firstSlug)}#produtos`; }, 700);
  };

  function repEmpty() {
    document.querySelectorAll(".tabs-nav, .tab-panel, #onboarding, .head-actions").forEach((el) => { el.hidden = true; el.style.display = "none"; });
    $("#hello").textContent = `Olá, ${real.name.split(" ")[0]}!`;
    $("#hello-sub").textContent = "Sua conta de representante está pronta.";
    $("#me-email").textContent = real.email;
    $("#open-catalog").hidden = true;
    $("#logout").onclick = (e) => U.logout(e.currentTarget);
    $("#rep-empty").hidden = false;
    $("#rep-empty-btn").onclick = () => abrirImportador(null);
    $("#rep-empty-model").onclick = modeloVarios;
  }

  let cat = await DB.getMyCatalog(me);
  if (!cat) { toast("Catálogo não encontrado. Fale com o administrador.", "err"); return; }
  let store = { ...cat.store }, products = cat.products || [];
  var ajustes = null; // fator de preço (var: usado por funções que podem rodar antes desta linha)
  try { ajustes = await DB.getAjustes(me.slug); } catch { ajustes = null; }

  const link = `${new URL("loja.html", location.href).href}?loja=${encodeURIComponent(me.slug)}`;
  $("#me-email").textContent = me.email;
  $("#hello").textContent = `Olá, ${me.name.split(" ")[0]}!`;
  if (isRep) {
    $("#hello-sub").textContent = `Importador: ${store.name || atual.slug}${ajustes && ajustes.descontoMax ? ` · você pode dar até ${String(ajustes.descontoMax).replace(".", ",")}% de desconto` : ""}`;
    document.querySelectorAll('[data-tab="equipe"], .tab-panel[data-panel="equipe"]').forEach((el) => { el.hidden = true; el.style.display = "none"; });
    $("#rep-del-card").hidden = false;
    $("#rep-del").onclick = async () => {
      if (!(await U.ask({ title: `Excluir o fornecedor ${store.name || atual.slug}?`, text: "O catálogo, os produtos e os preços deste fornecedor serão apagados. Isso não pode ser desfeito.", ok: "Excluir fornecedor", danger: true }))) return;
      try { await DB.deleteFornecedor(real, me.slug); try { localStorage.removeItem(`cat_rep_f_${real.uid}`); } catch { /* ignore */ } toast("Fornecedor excluído."); location.href = "painel.html"; }
      catch (e) { toast(e.message, "err"); }
    };
  }
  $("#open-catalog").href = link;
  $("#cat-link").value = link;
  $("#logout").onclick = (e) => U.logout(e.currentTarget);
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(link); } catch { $("#cat-link").select(); document.execCommand("copy"); }
    toast("Link do catálogo copiado (sem preços).");
    markShared();
  };
  $("#copy-link").onclick = copyLink;
  $("#head-copy").onclick = copyLink;
  $("#head-open").href = link;
  $("#share-wa").addEventListener("click", () => markShared());

  /* ---------- abas ---------- */
  /** Celular: espelha as abas visíveis num seletor (com as contagens, ex.: "Produtos (130)"). */
  function fillTabSelect() {
    const sel = $("#tab-select"); if (!sel) return;
    const nav = $(".tabs-nav");
    sel.parentElement.hidden = nav.hidden || nav.style.display === "none";
    sel.innerHTML = $$(".tabs-nav [data-tab]").filter((b) => !b.hidden && b.style.display !== "none").map((b) => {
      const name = [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
      const n = b.querySelector(".count")?.textContent;
      return `<option value="${b.dataset.tab}"${b.getAttribute("aria-selected") === "true" ? " selected" : ""}>${esc(name)}${n ? ` (${esc(n)})` : ""}</option>`;
    }).join("");
  }
  const TABS = ["produtos", "loja", "fotos", "equipe", "procura", "orcamentos", "clientes", "compartilhar"];
  function showTab(name, focus) {
    if (!TABS.includes(name)) name = "produtos";
    $$(".tabs-nav [data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === name)));
    fillTabSelect();
    $$(".tab-panel").forEach((p) => { p.hidden = p.dataset.panel !== name; });
    if (location.hash !== "#" + name) history.replaceState(null, "", "#" + name);
    if (name === "orcamentos") loadQuotes();
    if (name === "clientes") loadQuotes().then(() => renderClients());
    if (name === "procura") loadDash();
    if (focus) { const t = $(`.tab-panel[data-panel="${name}"] input:not([type=file]):not([readonly]), .tab-panel[data-panel="${name}"] button`); t && t.focus({ preventScroll: true }); }
  }
  $(".tabs-nav").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) showTab(b.dataset.tab); });
  window.addEventListener("hashchange", () => showTab(location.hash.slice(1)));
  $("#tab-select").addEventListener("change", (e) => showTab(e.target.value));
  $("#tab-select").addEventListener("focus", fillTabSelect); // atualiza as contagens antes de abrir
  showTab(location.hash.slice(1));

  /* ---------- primeiros passos ---------- */
  const OB_KEY = "cat_ob_" + me.uid;
  const obState = () => { try { return JSON.parse(localStorage.getItem(OB_KEY)) || {}; } catch { return {}; } };
  const obSet = (k, v) => { const s = obState(); s[k] = v; try { localStorage.setItem(OB_KEY, JSON.stringify(s)); } catch { /* ignore */ } };
  function markShared() { obSet("shared", true); renderOnboarding(); }
  function renderOnboarding() {
    if (typeof products === "undefined") return;
    const st = obState();
    const withPhoto = products.filter((p) => p.images?.length || p.imageUrl).length;
    const steps = [
      { done: products.length > 0, tab: "produtos", t: "Importe seus produtos", d: "Envie a planilha do Excel ou cadastre um a um." },
      { done: products.length > 0 && withPhoto >= Math.ceil(products.length / 2), tab: "fotos", t: "Ligue as fotos do Drive", d: "As fotos entram sozinhas pelo código." },
      { done: !!(store.whatsapp && (store.cover || store.about)), tab: "loja", t: "Personalize a loja", d: "Capa, frase e WhatsApp de contato." },
      ...(isRep ? [] : [{ done: members.length > 0, tab: "equipe", t: "Crie a equipe", d: "Vendedores e representantes veem os preços." }]),
      { done: !!st.shared, tab: "compartilhar", t: "Compartilhe o link", d: "Envie o catálogo aos clientes." }
    ];
    const n = steps.filter((s) => s.done).length;
    const box = $("#onboarding");
    box.hidden = !!st.hidden || n === steps.length;
    $("#ob-progress").textContent = `${n} de ${steps.length} concluídos`;
    $("#ob-bar").style.width = `${(n / steps.length) * 100}%`;
    $("#ob-list").innerHTML = steps.map((s, i) => `<li class="${s.done ? "done" : ""}"><button data-tab="${s.tab}">
      <span class="ck" aria-hidden="true">${s.done ? "✓" : i + 1}</span><span><b>${s.t}</b><small>${s.d}</small></span>
      <span class="sr-only">${s.done ? "(concluído)" : "(pendente)"}</span></button></li>`).join("");
  }
  $("#ob-list").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { showTab(b.dataset.tab, true); ($(".tabs-nav").offsetParent ? $(".tabs-nav") : $(".tab-select")).scrollIntoView({ behavior: "smooth" }); } });
  $("#ob-hide").onclick = () => { obSet("hidden", true); renderOnboarding(); };

  /* ---------- acesso ---------- */
  function renderAccess() {
    const d = U.daysLeft(me.expiresAt);
    $("#acc-days").textContent = d == null ? "Sem limite" : `${d} dia${d === 1 ? "" : "s"}`;
    const soon = d != null && d <= 7;
    $("#acc-pill").innerHTML = `<span class="pill ${soon ? "expirando" : "ativo"}">${me.expiresAt ? "até " + U.date(me.expiresAt) : "Ativo"}</span>`;
    // aviso de renovação em destaque no topo do painel
    const st = U.renewState(me);
    if (st) {
      $("#renew-banner").hidden = false;
      $("#renew-banner").classList.toggle("urgent", d <= 2);
      $("#rb-title").textContent = d <= 0 ? "Seu plano venceu" : d === 1 ? "Seu plano vence amanhã" : `Seu plano vence em ${d} dias`;
      $("#rb-sub").textContent = `Renove até ${U.date(me.expiresAt)} para não perder tempo: seu catálogo e sua equipe saem do ar quando o plano vence. Fale com a gente no ${U.renewPhoneLabel()}.`;
      $("#rb-btn").href = U.renewLink(me);
    }
  }
  renderAccess();

  /* ---------- equipe: vendedores e representantes ---------- */
  let tmRole = "seller", members = [];
  $$("#tm-role [data-role]").forEach((b) => b.onclick = () => {
    tmRole = b.dataset.role;
    $$("#tm-role [data-role]").forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-checked", String(on)); });
  });
  $("#tm-gen").onclick = () => {
    const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    $("#tm-pass").value = Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => chars[n % chars.length]).join("");
  };
  async function loadTeam() {
    try { members = await DB.listMembers(me); } catch (e) { toast(e.message, "err"); members = []; }
    members.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    $("#tab-count-team").textContent = members.length || "";
    syncTeamContacts();
    renderOnboarding();
    $("#team-list").innerHTML = members.length ? members.map((m) => `
      <li data-uid="${esc(m.uid)}">
        <div><b>${esc(m.name)}</b> <span class="pill ${m.active === false ? "bloqueado" : "ativo"}">${DB.ROLE_LABEL[m.role]}${m.active === false ? " · bloqueado" : ""}</span>
          <div class="hint" style="margin:2px 0 0">${esc(m.email)} · ${m.whatsapp ? "WhatsApp " + esc(m.whatsapp) : "<span style='color:var(--warn)'>sem WhatsApp</span>"} · último login: ${U.dateTime(m.lastLogin)}</div></div>
        <div class="team-actions">
          <button class="btn sm" data-act="toggle">${m.active === false ? "Desbloquear" : "Bloquear"}</button>
          <button class="btn sm" data-act="wa">WhatsApp</button>
          <button class="btn sm" data-act="pass">Senha</button>
          <button class="btn sm danger" data-act="del" aria-label="Excluir ${esc(m.name)}">Excluir</button>
        </div>
      </li>`).join("") : `<li class="hint" style="justify-content:center">Nenhuma conta criada ainda.</li>`;
  }
  $("#team-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("#tm-name").value.trim(), email = $("#tm-email").value.trim(), password = $("#tm-pass").value;
    const whatsapp = $("#tm-wa").value.replace(/\D/g, "");
    if (whatsapp && whatsapp.length < 10) return toast("WhatsApp incompleto: use DDD + número.", "err");
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) return toast("Preencha nome e um e-mail válido.", "err");
    if (password.length < 6) return toast("A senha precisa ter pelo menos 6 caracteres.", "err");
    const btn = $("#tm-submit"); btn.disabled = true;
    try {
      await DB.createMember(me, { name, email, password, role: tmRole, whatsapp });
      toast(`${DB.ROLE_LABEL[tmRole]} criado. Envie o login: ${email.toLowerCase()}`);
      $("#tm-name").value = ""; $("#tm-email").value = ""; $("#tm-pass").value = ""; $("#tm-wa").value = "";
      await loadTeam();
    } catch (err) { toast(err.message, "err"); }
    btn.disabled = false;
  });
  $("#team-list").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const m = members.find((x) => x.uid === b.closest("li").dataset.uid); if (!m) return;
    try {
      if (b.dataset.act === "toggle") {
        await DB.updateMember(me, m.uid, { active: m.active === false });
        toast(m.active === false ? "Acesso liberado." : "Acesso bloqueado.");
      } else if (b.dataset.act === "del") {
        if (!(await U.ask({ title: `Excluir ${m.name}?`, text: "A pessoa perde o acesso ao catálogo e aos preços. Isso não pode ser desfeito.", ok: "Excluir conta", danger: true }))) return;
        await DB.deleteMember(me, m.uid); toast("Conta excluída.");
      } else if (b.dataset.act === "wa") {
        const v = await U.ask({ title: `WhatsApp de ${m.name}`, text: "Os orçamentos montados por essa pessoa chegam neste número.", ok: "Salvar", input: { value: m.whatsapp || "", placeholder: "11 99999-9999", inputmode: "tel" } });
        if (v === null) return;
        const n = v.replace(/\D/g, "");
        if (n && n.length < 10) return toast("WhatsApp incompleto: use DDD + número.", "err");
        await DB.updateMember(me, m.uid, { whatsapp: n });
        toast("WhatsApp atualizado.");
      } else if (b.dataset.act === "pass") {
        if (DB.mode === "firebase") {
          if (!(await U.ask({ title: "Redefinir senha", text: `Vamos enviar um e-mail para ${m.email} com o link para criar uma nova senha.`, ok: "Enviar e-mail" }))) return;
          await DB.sendReset(m.email); toast("E-mail de redefinição enviado."); return;
        }
        const p = await U.ask({ title: `Nova senha para ${m.name}`, text: "Mínimo de 6 caracteres.", ok: "Salvar senha", input: { type: "text" } });
        if (!p) return;
        await DB.updateMember(me, m.uid, { password: p }); toast("Senha alterada.");
        return;
      }
      await loadTeam();
    } catch (err) { toast(err.message, "err"); }
  });
  loadTeam();

  /* Equipe com WhatsApp aparece como opção no carrinho dos clientes */
  function syncTeamContacts() {
    const team = members.filter((m) => m.active !== false && m.whatsapp).map((m) => ({ name: m.name.split(" ")[0], whatsapp: m.whatsapp }));
    if (JSON.stringify(team) === JSON.stringify(store.team || [])) return;
    store.team = team;
    save();
  }

  async function save(msg) {
    try {
      cat = await DB.saveMyCatalog(me, { store, products });
      if (msg) toast(msg);
      renderOnboarding();
      return true;
    } catch (err) {
      toast(err.message, "err");
      if (/acesso/.test(err.message)) setTimeout(() => location.replace("index.html?expirado=1"), 2000);
      return false;
    }
  }
  // Catálogos antigos guardavam preços na parte pública: move para a área protegida.
  if (cat.legacy) save();

  /* ---------- loja e capa ---------- */
  const fill = () => {
    $("#s-name").value = store.name || "";
    $("#s-about").value = store.about || "";
    $("#s-wa").value = store.whatsapp || "";
    $("#s-ig").value = store.instagram || "";
    $("#s-accent").value = store.accent || "#ff6a36";
    $("#sellers").innerHTML = "";
    (store.sellers || []).forEach(addSellerRow);
    $("#drive-link").value = store.driveFolderId ? `https://drive.google.com/drive/folders/${store.driveFolderId}` : "";
    showCover();
    const wa = `Confira nosso catálogo: ${link}`;
    $("#share-wa").href = `https://wa.me/?text=${encodeURIComponent(wa)}`;
  };
  function addSellerRow(v = {}) {
    const row = document.createElement("div");
    row.className = "seller";
    row.innerHTML = `<input class="sl-name" maxlength="40" placeholder="Nome (ex.: Ana)" aria-label="Nome do vendedor">
      <input class="sl-wa" inputmode="tel" placeholder="11 99999-9999" aria-label="WhatsApp do vendedor">
      <button type="button" class="btn sm ghost danger" aria-label="Tirar vendedor">×</button>`;
    row.querySelector(".sl-name").value = v.name || "";
    row.querySelector(".sl-wa").value = v.whatsapp || "";
    row.querySelector("button").onclick = () => row.parentNode.removeChild(row);
    $("#sellers").appendChild(row);
  }
  $("#add-seller").onclick = () => { addSellerRow(); $("#sellers .seller:last-child .sl-name").focus(); };

  function showCover() {
    const img = $("#cover-img");
    img.hidden = !store.cover; $("#cover-text").hidden = !!store.cover; $("#cover-remove").hidden = !store.cover;
    if (store.cover) img.src = store.cover;
  }
  fill();

  const drop = $("#cover-drop"), file = $("#cover-file");
  drop.onclick = () => file.click();
  drop.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } };
  ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("drag"); }));
  ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("drag"); }));
  drop.addEventListener("drop", (e) => e.dataTransfer.files[0] && setCover(e.dataTransfer.files[0]));
  file.onchange = () => file.files[0] && setCover(file.files[0]);
  async function setCover(f) {
    try {
      const prev = store.cover;
      store.cover = await U.compressImage(f, 1600, 0.78);
      showCover();
      if (!(await save("Capa atualizada!"))) { store.cover = prev; showCover(); }
    } catch (err) { toast(err.message, "err"); }
    file.value = "";
  }
  $("#cover-remove").onclick = async () => { store.cover = ""; showCover(); await save("Capa removida."); };

  /* ---------- logo / ícone da aba ---------- */
  function showLogo() {
    const has = !!store.logo;
    $("#logo-img").hidden = !has; $("#logo-text").hidden = has; $("#logo-remove").hidden = !has;
    if (has) $("#logo-img").src = store.logo;
    $("#tp-icon").style.backgroundImage = has ? `url("${store.logo}")` : "";
    $("#tp-icon").classList.toggle("empty", !has);
    $("#tp-title").textContent = $("#s-name").value.trim() || store.name || "Catálogo";
    U.setFavicon(store.logo); // o painel também mostra o ícone, para a loja ver como fica
  }
  showLogo();
  $("#s-name").addEventListener("input", showLogo);
  const logoFile = $("#logo-file");
  $("#logo-drop").onclick = () => logoFile.click();
  ["dragenter", "dragover"].forEach((ev) => $("#logo-drop").addEventListener(ev, (e) => { e.preventDefault(); $("#logo-drop").classList.add("drag"); }));
  ["dragleave", "drop"].forEach((ev) => $("#logo-drop").addEventListener(ev, (e) => { e.preventDefault(); $("#logo-drop").classList.remove("drag"); }));
  $("#logo-drop").addEventListener("drop", (e) => e.dataTransfer.files[0] && setLogo(e.dataTransfer.files[0]));
  logoFile.onchange = () => logoFile.files[0] && setLogo(logoFile.files[0]);
  async function setLogo(f) {
    const prev = store.logo;
    try {
      store.logo = await U.squareIcon(f, 192);
      showLogo();
      if (!(await save("Logo atualizado! Ele já aparece na aba do catálogo."))) { store.logo = prev; showLogo(); }
    } catch (err) { toast(err.message, "err"); }
    logoFile.value = "";
  }
  $("#logo-remove").onclick = async () => {
    store.logo = ""; showLogo();
    const l = document.querySelector('link[rel="icon"]'); if (l) l.href = "data:,";
    await save("Logo removido.");
  };

  $("#store-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    store.name = $("#s-name").value.trim();
    store.about = $("#s-about").value.trim();
    store.whatsapp = $("#s-wa").value.replace(/\D/g, "");
    store.instagram = $("#s-ig").value.trim().replace(/^@/, "");
    store.accent = $("#s-accent").value;
    if (store.whatsapp && store.whatsapp.length < 10) return toast("WhatsApp da loja incompleto: use DDD + número.", "err");
    if (await save("Dados da loja salvos!")) $("#store-dirty").hidden = true;
  });
  $("#store-form").addEventListener("input", (e) => { if (e.target.type !== "file") $("#store-dirty").hidden = false; });
  window.addEventListener("beforeunload", (e) => { if (!$("#store-dirty").hidden || !$("#min-dirty").hidden) { e.preventDefault(); e.returnValue = ""; } });

  $("#contacts-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const bad = U.$$("#sellers .sl-wa").some((i) => i.value.trim() && i.value.replace(/\D/g, "").length < 10);
    if (bad) return toast("Algum WhatsApp está incompleto: use DDD + número.", "err");
    store.sellers = U.$$("#sellers .seller").map((r) => ({
      name: r.querySelector(".sl-name").value.trim(),
      whatsapp: r.querySelector(".sl-wa").value.replace(/\D/g, "")
    })).filter((x) => x.whatsapp.length >= 10);
    await save("Contatos salvos!");
  });

  /* ---------- Google Drive ---------- */
  $("#drive-sync").onclick = async () => {
    const id = U.driveFolderId($("#drive-link").value);
    const status = $("#drive-status"), btn = $("#drive-sync");
    if (!id) return toast("Cole o link da pasta do Google Drive.", "err");
    if (!products.length) return toast("Importe os produtos antes de buscar as fotos.", "err");
    btn.disabled = true; status.textContent = "Lendo a pasta do Drive…";
    try {
      const files = await U.driveList(id);
      const r = U.matchImages(products, files);
      products = r.products; store.driveFolderId = id;
      status.textContent = `${files.length} fotos encontradas · ${r.matched} de ${products.length} produtos com foto.`;
      await save("Fotos ligadas aos produtos!");
      renderProducts();
    } catch (err) { status.textContent = ""; toast(err.message, "err"); }
    btn.disabled = false;
  };

  /* ---------- produtos ---------- */
  function renderProducts() {
    const q = $("#p-search").value.trim().toLowerCase(), f = $("#p-filter").value;
    const list = products.map((p, i) => ({ p, i })).filter(({ p }) => {
      if (f === "promo" && !U.discount(p) && !p.tagPromo) return false;
      if (f === "new" && !p.isNew) return false;
      if (f === "nophoto" && (p.images?.length || p.imageUrl)) return false;
      return !q || String(p.code).toLowerCase().includes(q) || String(p.name).toLowerCase().includes(q);
    });
    const withPhoto = products.filter((p) => p.images?.length || p.imageUrl).length;
    $("#prod-count").textContent = products.length ? `· ${products.length} itens · ${withPhoto} com foto` : "";
    $("#tab-count-prod").textContent = products.length || "";
    const empty = !products.length
      ? `<div class="empty-state"><h3>Seu catálogo ainda está vazio</h3>
          <p>Comece pela planilha: baixe o modelo, preencha no Excel e importe aqui.</p>
          <div class="actions"><button class="btn" data-empty="model">1. Baixar modelo</button><label class="btn primary" for="xls-file" tabindex="0" role="button" style="margin:0;color:#111">2. Importar planilha</label></div></div>`
      : `<div class="empty-state"><h3>Nenhum produto encontrado</h3><p>Tente outro código ou nome.</p>
          <div class="actions"><button class="btn" data-empty="clear">Limpar busca</button></div></div>`;
    $("#products").innerHTML = list.length ? list.slice(0, 400).map(({ p, i }) => {
      const off = U.discount(p);
      return `<button class="p-mini" data-i="${i}" style="text-align:left;cursor:pointer;padding:0" aria-label="Editar ${esc(p.name || p.code)}">
        ${U.imgTag(p, 300, "thumb")}
        <span class="flags">${off ? `<span class="flag">-${off}%</span>` : p.tagPromo ? `<span class="flag">PROMO</span>` : ""}${p.isNew ? `<span class="flag new">NOVO</span>` : ""}</span>
        ${!(p.images?.length || p.imageUrl) ? `<span class="nophoto">sem foto</span>` : ""}
        <div class="info"><span class="code-row"><span class="code">${esc(p.code)}</span>${U.boxBadge(p, "sm")}</span><b>${esc(p.name || "Sem nome")}</b>${U.colorDots(p, 6, "sm")}
        <span>${off ? `<s class="code">${U.money(U.aplicaFator(p.price, ajustes))}</s> ${U.money(U.aplicaFator(p.promoPrice, ajustes))}` : U.money(U.aplicaFator(p.price, ajustes)) || "<span class='code'>sem preço</span>"}${U.fatorAtivo(ajustes) && p.price != null ? `<small class="fator-base">cadastrado ${U.money(off ? p.promoPrice : p.price)} · ${U.fatorTxt(ajustes.fator)}</small>` : ""}</span></div>
        <span class="edit" aria-hidden="true">Editar ✎</span>
      </button>`;
    }).join("") + (list.length > 400 ? `<p class="hint">Mostrando 400 de ${list.length}. Use a busca.</p>` : "") : empty;
    renderOnboarding();
    $("#cats").innerHTML = [...new Set(products.map((p) => p.category).filter(Boolean))].map((c) => `<option value="${esc(c)}">`).join("");
  }
  // espera a pessoa parar de digitar (antes refazia até 400 cards a cada letra)
  let pSearchTimer;
  $("#p-search").addEventListener("input", () => { clearTimeout(pSearchTimer); pSearchTimer = setTimeout(renderProducts, 180); });
  // Grade ou Lista compacta (fica guardado neste navegador)
  const setProdView = (v) => {
    $("#products").classList.toggle("as-list", v === "list");
    $$(".view-toggle [data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
    try { localStorage.setItem("cat_prod_view", v); } catch { /* sem armazenamento */ }
  };
  $(".view-toggle").addEventListener("click", (e) => { const b = e.target.closest("[data-view]"); if (b) setProdView(b.dataset.view); });
  try { setProdView(localStorage.getItem("cat_prod_view") === "list" ? "list" : "grid"); } catch { setProdView("grid"); }
  $("#p-filter").addEventListener("change", renderProducts);
  renderProducts();

  /* Excel */
  let pending = null;
  const dlgImport = $("#dlg-import");
  $("#xls-file").onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try {
      pending = await U.readProductsFromExcel(f);
      if (!pending.length) throw new Error("Nenhuma linha com código encontrada.");
      $("#imp-info").textContent = `${pending.length} produtos encontrados em "${f.name}".`;
      if (!products.length) { applyImport("replace"); return; }
      dlgImport.showModal();
    } catch (err) { toast(err.message, "err"); }
  };
  dlgImport.addEventListener("close", () => {
    if (dlgImport.returnValue === "ok") applyImport(dlgImport.querySelector("input[name=imp-mode]:checked").value);
  });
  async function applyImport(mode) {
    const old = new Map(products.map((p) => [String(p.code), p]));
    const incoming = pending.map(({ fornecedor, ...p }) => ({ ...p, images: old.get(String(p.code))?.images || [] }));
    if (mode === "replace") products = incoming;
    else {
      const byCode = new Map(products.map((p) => [String(p.code), p]));
      incoming.forEach((p) => byCode.set(String(p.code), { ...byCode.get(String(p.code)), ...p }));
      products = [...byCode.values()];
    }
    pending = null;
    if (store.driveFolderId && CATALOGO_CONFIG.googleApiKey) {
      try { products = U.matchImages(products, await U.driveList(store.driveFolderId)).products; } catch { /* segue sem fotos */ }
    }
    renderProducts();
    await save(`Planilha importada: ${products.length} produtos.`);
  }
  $("#xls-export").onclick = () => {
    if (!products.length) return toast("Nenhum produto para exportar.", "err");
    U.exportProductsToExcel(products, `produtos-${me.slug}.xlsx`).catch((e) => toast(e.message, "err"));
  };
  $("#xls-model").onclick = () => U.exportProductsToExcel([], "modelo-produtos.xlsx").catch((e) => toast(e.message, "err"));

  /* editar produto */
  const dlgProd = $("#dlg-prod");
  let editIndex = -1;
  const openProduct = (i) => {
    editIndex = i;
    const p = i >= 0 ? products[i] : { code: "", name: "", description: "", category: "", price: null, promoPrice: null, imageUrl: "", images: [] };
    $("#pe-title").textContent = i >= 0 ? "Editar produto" : "Novo produto";
    $("#pe-code").value = p.code; $("#pe-name").value = p.name; $("#pe-desc").value = p.description;
    $("#pe-cat").value = p.category;
    $("#pe-price").value = p.price != null ? String(p.price).replace(".", ",") : "";
    $("#pe-promo").value = p.promoPrice != null ? String(p.promoPrice).replace(".", ",") : "";
    fatorHints();
    $("#pe-img").value = p.imageUrl || "";
    $("#pe-box").value = p.boxQty || "";
    $("#pe-new").checked = !!p.isNew;
    $("#pe-tagpromo").checked = !!p.tagPromo;
    $("#pe-colors").value = (p.colors || []).join(", ");
    paintColors();
    $("#pe-drive").textContent = p.images?.length ? `${p.images.length} foto(s) do Drive ligada(s) a este código.` : "";
    $("#pe-delete").hidden = i < 0;
    dlgProd.showModal();
  };
  $("#products").addEventListener("click", (e) => {
    const em = e.target.closest("[data-empty]");
    if (em && em.dataset.empty === "model") return $("#xls-model").click();
    if (em && em.dataset.empty === "clear") { $("#p-search").value = ""; $("#p-filter").value = ""; return renderProducts(); }
    const b = e.target.closest("[data-i]"); if (b) openProduct(Number(b.dataset.i));
  });
  // valida antes de fechar a janela, para não perder o que foi digitado
  $("#prod-form").addEventListener("submit", (e) => {
    if (!e.submitter || e.submitter.value !== "save") return;
    const code = $("#pe-code").value.trim();
    let msg = "";
    if (!code) msg = "O código é obrigatório.";
    else if (products.some((p, i) => i !== editIndex && String(p.code) === code)) msg = "Já existe um produto com esse código.";
    else if ($("#pe-price").value.trim() && U.parseMoney($("#pe-price").value) == null) msg = "Preço inválido. Use, por exemplo, 89,90.";
    else if ($("#pe-promo").value.trim() && U.parseMoney($("#pe-promo").value) == null) msg = "Preço promocional inválido.";
    else if ($("#pe-box").value.trim() && U.parseBox($("#pe-box").value) == null) msg = "Quantidade por caixa inválida. Use só números, por exemplo 12.";
    if (msg) { e.preventDefault(); toast(msg, "err"); }
  });
  $("#add-product").onclick = () => openProduct(-1);
  dlgProd.addEventListener("close", async () => {
    const v = dlgProd.returnValue;
    if (v === "delete" && editIndex >= 0) {
      // exclui na hora e oferece "Desfazer" por alguns segundos
      const idx = editIndex, removed = products[idx];
      products.splice(idx, 1);
      renderProducts();
      if (!(await save())) return;
      U.toastAction(`"${removed.name || removed.code}" excluído.`, "Desfazer", async () => {
        if (products.some((p) => String(p.code) === String(removed.code))) return toast("Já existe outro produto com esse código.", "err");
        products.splice(Math.min(idx, products.length), 0, removed);
        renderProducts();
        await save("Produto restaurado.");
      });
      return;
    } else if (v === "save") {
      const code = $("#pe-code").value.trim();
      const p = {
        ...(editIndex >= 0 ? products[editIndex] : { images: [] }),
        ...(editIndex >= 0 && String(products[editIndex].code) !== code ? { images: [] } : {}),
        code, name: $("#pe-name").value.trim(), description: $("#pe-desc").value.trim(), category: $("#pe-cat").value.trim(),
        price: U.parseMoney($("#pe-price").value), promoPrice: U.parseMoney($("#pe-promo").value), imageUrl: $("#pe-img").value.trim(),
        boxQty: U.parseBox($("#pe-box").value),
        isNew: $("#pe-new").checked, tagPromo: $("#pe-tagpromo").checked,
        colors: U.parseColors($("#pe-colors").value)
      };
      if (editIndex >= 0) products[editIndex] = p; else products.unshift(p);
    } else return;
    renderProducts();
    await save("Produtos salvos!");
  });

  /* ---------- PEDIDOS: situação de cada orçamento/pedido ---------- */
  var quotes = null; // var: a aba pode ser aberta pelo endereço (#orcamentos) antes desta linha
  var qStatus = "";
  var fornNames = null; // representante: slug → nome do importador
  const ST = [
    ["novo", "Novo", "st-novo"], ["negociacao", "Em negociação", "st-neg"], ["fechado", "Venda fechada", "st-fech"],
    ["separacao", "Em separação", "st-sep"], ["faturado", "Faturado", "st-fat"], ["entregue", "Entregue", "st-ent"], ["perdido", "Perdido / cancelado", "st-perd"]
  ];
  const VENDIDO = ["fechado", "separacao", "faturado", "entregue"];
  const ABERTO = ["novo", "negociacao"];
  const stOf = (q) => (ST.some((x) => x[0] === q.status) ? q.status : "novo");
  const stLabel = (k) => (ST.find((x) => x[0] === k) || ST[0])[1];
  function qTotal(q) { const t = (q.items || []).reduce((s, it) => s + (it.unit != null ? it.unit * it.qty : 0), 0); return t * (1 - (Number(q.desconto) || 0) / 100); }
  async function loadQuotes(force) {
    if (quotes && !force) { renderQuotes(); return; }
    try { quotes = await DB.listQuotes(real); }
    catch (e) { quotes = []; $("#qh-list").innerHTML = `<tr><td colspan="6" class="empty">Não foi possível carregar os pedidos. ${DB.mode === "firebase" ? "Confira se as regras novas do Firestore foram publicadas." : ""}</td></tr>`; return; }
    quotes.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (isRep && !fornNames) fornNames = Object.fromEntries(fornecedores.map((f) => [f.slug, (f.store && f.store.name) || f.slug]));
    const novos = quotes.filter((q) => stOf(q) === "novo").length;
    $("#tab-count-quotes").textContent = novos || "";
    $("#tab-count-cli").textContent = clientsOf(quotes).length || "";
    const sellers = [...new Set(quotes.map((q) => (q.seller && q.seller.name) || q.sellerName).filter(Boolean))].sort();
    $("#qh-seller").innerHTML = `<option value="">Todos os vendedores</option>` + sellers.map((n) => `<option>${esc(n)}</option>`).join("");
    if (isRep) {
      $("#qh-forn").hidden = false;
      $("#qh-forn").innerHTML = `<option value="">Todos os importadores</option>` + Object.entries(fornNames).map(([k, n]) => `<option value="${esc(k)}" ${k === me.slug ? "" : ""}>${esc(n)}</option>`).join("");
    }
    renderQuotes();
  }
  function quoteFilter(ignoreStatus) {
    const term = $("#qh-search").value.trim().toLowerCase(), seller = $("#qh-seller").value, days = Number($("#qh-period").value), forn = isRep ? $("#qh-forn").value : "";
    const since = days ? Date.now() - days * 86400000 : 0;
    return (quotes || []).filter((q) => {
      const sname = (q.seller && q.seller.name) || q.sellerName || "";
      if (seller && sname !== seller) return false;
      if (forn && q.slug !== forn) return false;
      if (since && (q.createdAt || 0) < since) return false;
      if (!ignoreStatus && qStatus && stOf(q) !== qStatus) return false;
      return !term || [q.number, q.client, q.clientDoc, String(q.clientDoc || "").replace(/\D/g, ""), q.clientPhone, sname].some((v) => String(v || "").toLowerCase().includes(term));
    });
  }
  function renderQuotes() {
    const all = quoteFilter(true), list = quoteFilter(false);
    const vend = all.filter((q) => VENDIDO.includes(stOf(q))), aberto = all.filter((q) => ABERTO.includes(stOf(q)));
    const vSum = vend.reduce((t, q) => t + qTotal(q), 0), aSum = aberto.reduce((t, q) => t + qTotal(q), 0);
    const decididos = all.filter((q) => !ABERTO.includes(stOf(q))).length;
    $("#qh-stats").innerHTML = `
      <div><small>Em aberto</small><b>${aberto.length}</b><span>${U.money(aSum) || "R$ 0,00"} em negociação</span></div>
      <div class="ok"><small>Vendido</small><b>${U.money(vSum) || "R$ 0,00"}</b><span>${vend.length} ${vend.length === 1 ? "pedido" : "pedidos"}</span></div>
      <div><small>Conversão</small><b>${decididos ? Math.round((vend.length / decididos) * 100) + "%" : "—"}</b><span>dos pedidos já decididos</span></div>
      <div><small>Ticket médio</small><b>${vend.length ? U.money(vSum / vend.length) : "—"}</b><span>das vendas fechadas</span></div>`;
    const count = (k) => all.filter((q) => stOf(q) === k).length;
    $("#qh-status").innerHTML = `<button type="button" data-st="" aria-pressed="${!qStatus}">Todos <b>${all.length}</b></button>` +
      ST.map(([k, l, c]) => `<button type="button" data-st="${k}" class="${c}" aria-pressed="${qStatus === k}">${l} <b>${count(k)}</b></button>`).join("");
    const base = new URL("orcamento.html", location.href).href;
    $("#qh-list").innerHTML = list.length ? list.map((q) => {
      const link = `${base}?id=${encodeURIComponent(q.id)}`;
      const phone = String(q.clientPhone || "").replace(/\D/g, "");
      const wa = phone ? `https://wa.me/55${phone}?text=${encodeURIComponent(`Olá! Segue o ${q.tipo === "consulta" ? "pedido" : "orçamento"} ${q.number} — ${(q.store && q.store.name) || store.name || ""}:\n${link}`)}` : "";
      const st = stOf(q), units = (q.items || []).reduce((t, it) => t + it.qty, 0);
      return `<tr data-id="${esc(q.id)}">
        <td><b>${esc(q.number)}</b>${q.tipo === "consulta" ? ` <span class="pill expirando" title="Enviado pelo cliente no Consultar preço">Do cliente</span>` : ""}<div class="muted">${U.dateTime(q.createdAt)}</div>${isRep && fornNames[q.slug] ? `<div class="muted forn-tag">${esc(fornNames[q.slug])}</div>` : ""}</td>
        <td><b>${esc(q.client || "—")}</b><div class="muted">${esc([q.clientDoc, q.clientPhone].filter(Boolean).join(" · "))}</div>${q.nota ? `<div class="q-nota">📝 ${esc(q.nota)}</div>` : ""}</td>
        <td>${esc((q.seller && q.seller.name) || q.sellerName || "—")}<div class="muted">${(q.items || []).length} itens · ${units} un</div></td>
        <td data-label="Total"><b>${q.tipo === "consulta" && !qTotal(q) ? "A consultar" : U.money(qTotal(q)) || "—"}</b>${q.desconto ? `<div class="muted">desc. ${String(q.desconto).replace(".", ",")}%</div>` : ""}</td>
        <td data-label="Situação"><select class="st-sel ${(ST.find((x) => x[0] === st) || ST[0])[2]}" data-st-sel aria-label="Situação do pedido ${esc(q.number)}">${ST.map(([k, l]) => `<option value="${k}" ${k === st ? "selected" : ""}>${l}</option>`).join("")}</select>
          ${q.statusAt ? `<div class="muted">desde ${U.date(q.statusAt)}</div>` : ""}</td>
        <td class="actions">
          <a class="btn sm" href="${esc(link)}" target="_blank" rel="noopener">PDF</a>
          ${wa ? `<a class="btn sm wa" href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
          <details class="more"><summary class="btn sm" aria-label="Mais ações">⋯</summary><div class="more-menu" role="menu">
            <button type="button" role="menuitem" data-act="nota">📝 ${q.nota ? "Editar anotação" : "Anotar"}</button>
            <a role="menuitem" href="loja.html?loja=${encodeURIComponent(q.slug)}&repetir=${encodeURIComponent(q.id)}" target="_blank" rel="noopener">🔁 Repetir este pedido</a>
            <button type="button" role="menuitem" data-act="hist">🕘 Histórico da situação</button>
            <button type="button" role="menuitem" data-copy="${esc(link)}">🔗 Copiar link</button>
          </div></details>
        </td></tr>`;
    }).join("") : `<tr><td colspan="6" class="empty">${quotes && quotes.length ? "Nenhum pedido com esses filtros." : "Nenhum pedido ainda. Os orçamentos da equipe e os pedidos dos clientes aparecem aqui."}</td></tr>`;
  }
  ["#qh-search", "#qh-seller", "#qh-period", "#qh-forn"].forEach((s) => $(s).addEventListener("input", renderQuotes));
  $("#qh-status").addEventListener("click", (e) => { const b = e.target.closest("[data-st]"); if (!b) return; qStatus = b.dataset.st; renderQuotes(); });
  async function setQuote(q, patch, msg) {
    try { await DB.updateQuote(q.id, patch); Object.assign(q, patch); if (msg) toast(msg); }
    catch (err) { toast(err.message, "err"); }
    renderQuotes(); $("#tab-count-quotes").textContent = quotes.filter((x) => stOf(x) === "novo").length || "";
  }
  $("#qh-list").addEventListener("change", async (e) => {
    const sel = e.target.closest("[data-st-sel]"); if (!sel) return;
    const q = quotes.find((x) => x.id === sel.closest("tr").dataset.id); if (!q) return;
    const st = sel.value, now = Date.now();
    const historico = [...(q.historico || []), { s: st, at: now, by: real.name || real.email }].slice(-30);
    await setQuote(q, { status: st, statusAt: now, historico }, `Pedido ${q.number}: ${stLabel(st)}.`);
  });
  $("#qh-list").addEventListener("click", async (e) => {
    const cp = e.target.closest("[data-copy]");
    if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copy); toast("Link copiado."); } catch { prompt("Copie o link:", cp.dataset.copy); } return; }
    const b = e.target.closest("[data-act]"); if (!b) return;
    const q = quotes.find((x) => x.id === b.closest("tr").dataset.id); if (!q) return;
    b.closest("details") && (b.closest("details").open = false);
    if (b.dataset.act === "nota") {
      const t = await U.ask({ title: `Anotação do pedido ${q.number}`, text: "Ex.: cliente pediu entrega na sexta; aguardando aprovação do comprador.", input: { value: q.nota || "", placeholder: "Escreva uma anotação" }, ok: "Salvar" });
      if (t === null) return;
      await setQuote(q, { nota: t.trim().slice(0, 300) }, "Anotação salva.");
    }
    if (b.dataset.act === "hist") {
      const h = (q.historico || []).slice().reverse();
      await U.ask({ title: `Histórico do pedido ${q.number}`, text: h.length ? h.map((x) => `${U.dateTime(x.at)} — ${stLabel(x.s)}${x.by ? ` (${x.by})` : ""}`).join("\n") : `Criado em ${U.dateTime(q.createdAt)}. A situação ainda não foi alterada.`, ok: "Fechar", cancel: "Voltar" });
    }
  });
  document.addEventListener("click", (e) => { document.querySelectorAll("#qh-list details.more[open], #cl-list details.more[open]").forEach((d) => { if (!d.contains(e.target)) d.open = false; }); });

  /* ---------- CLIENTES: montado a partir dos pedidos ---------- */
  const digits = (v) => String(v || "").replace(/\D/g, "");
  function clientsOf(list) {
    const map = new Map();
    (list || []).forEach((q) => {
      const key = digits(q.clientDoc) || digits(q.clientPhone) || String(q.client || "").trim().toLowerCase();
      if (!key) return;
      if (!map.has(key)) map.set(key, { key, name: q.client, doc: q.clientDoc, phone: q.clientPhone, pedidos: [], vendidos: 0, total: 0, last: 0, lastVenda: 0, lastQ: null });
      const c = map.get(key);
      c.pedidos.push(q);
      if ((q.createdAt || 0) > c.last) { c.last = q.createdAt || 0; c.lastQ = q; c.name = q.client || c.name; c.phone = q.clientPhone || c.phone; c.doc = q.clientDoc || c.doc; }
      if (VENDIDO.includes(stOf(q))) { c.vendidos++; c.total += qTotal(q); c.lastVenda = Math.max(c.lastVenda, q.createdAt || 0); }
    });
    return [...map.values()];
  }
  const diasDesde = (t) => (t ? Math.floor((Date.now() - t) / 86400000) : null);
  function cliSit(c) {
    if (!c.vendidos) return ["nunca", "Só orçou", "st-neg"];
    const d = diasDesde(c.lastVenda);
    return d <= 30 ? ["ativo", "Ativo", "st-ent"] : d <= 60 ? ["esfriando", "Esfriando", "st-neg"] : ["parado", "Parado", "st-perd"];
  }
  function renderClients() {
    const all = clientsOf(quotes || []);
    const term = $("#cl-search").value.trim().toLowerCase(), f = $("#cl-filter").value, sort = $("#cl-sort").value;
    let list = all.filter((c) => (!f || cliSit(c)[0] === f) && (!term || [c.name, c.doc, digits(c.doc), c.phone, digits(c.phone)].some((v) => String(v || "").toLowerCase().includes(term))));
    const by = { recente: (a, b) => b.last - a.last, valor: (a, b) => b.total - a.total, pedidos: (a, b) => b.pedidos.length - a.pedidos.length, parado: (a, b) => (a.lastVenda || a.last) - (b.lastVenda || b.last) };
    list.sort(by[sort] || by.recente);
    const ativos = all.filter((c) => cliSit(c)[0] === "ativo").length, parados = all.filter((c) => cliSit(c)[0] === "parado").length;
    const top = all.slice().sort((a, b) => b.total - a.total)[0];
    $("#cl-stats").innerHTML = `
      <div><small>Clientes</small><b>${all.length}</b><span>${all.filter((c) => c.vendidos).length} já compraram</span></div>
      <div class="ok"><small>Ativos</small><b>${ativos}</b><span>compraram nos últimos 30 dias</span></div>
      <div class="bad"><small>Parados</small><b>${parados}</b><span>sem comprar há mais de 60 dias</span></div>
      <div><small>Melhor cliente</small><b class="ell">${top && top.total ? esc(top.name || "—") : "—"}</b><span>${top && top.total ? U.money(top.total) : "ainda sem vendas"}</span></div>`;
    $("#cl-list").innerHTML = list.length ? list.map((c) => {
      const [, label, cls] = cliSit(c), phone = digits(c.phone), d = diasDesde(c.lastVenda || c.last);
      const first = String(c.name || "").trim();
      const msg = cliSit(c)[0] === "parado" || cliSit(c)[0] === "esfriando"
        ? `Olá, ${first}! Faz um tempinho que não fazemos negócio 😊 Chegaram novidades no catálogo da ${store.name || "loja"}. Posso te mandar o link?`
        : `Olá, ${first}! Tudo bem? Aqui é da ${store.name || "loja"}.`;
      const wa = phone ? `https://wa.me/55${phone}?text=${encodeURIComponent(msg)}` : "";
      const lq = c.lastQ;
      return `<tr data-key="${esc(c.key)}">
        <td><b>${esc(c.name || "—")}</b> <span class="st-pill ${cls}">${label}</span><div class="muted">${esc([c.doc, c.phone].filter(Boolean).join(" · "))}</div></td>
        <td data-label="Pedidos"><b>${c.pedidos.length}</b><div class="muted">${c.vendidos} ${c.vendidos === 1 ? "venda" : "vendas"}</div></td>
        <td data-label="Total comprado"><b>${U.money(c.total) || "R$ 0,00"}</b>${c.vendidos ? `<div class="muted">média ${U.money(c.total / c.vendidos)}</div>` : ""}</td>
        <td data-label="Último pedido">${U.date(c.last)}<div class="muted">${d === 0 ? "hoje" : d === 1 ? "ontem" : `há ${d} dias`}</div></td>
        <td class="actions">
          ${wa ? `<a class="btn sm wa" href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
          ${lq ? `<a class="btn sm" href="loja.html?loja=${encodeURIComponent(lq.slug)}&repetir=${encodeURIComponent(lq.id)}" target="_blank" rel="noopener">🔁 Repetir último</a>` : ""}
          <button type="button" class="btn sm ghost" data-cli-ver="${esc(digits(c.doc) || c.phone || c.name || "")}">Ver pedidos</button>
        </td></tr>`;
    }).join("") : `<tr><td colspan="5" class="empty">${all.length ? "Nenhum cliente com esses filtros." : "Nenhum cliente ainda. Eles aparecem aqui sozinhos quando chegam pedidos ou orçamentos."}</td></tr>`;
  }
  ["#cl-search", "#cl-filter", "#cl-sort"].forEach((s) => $(s).addEventListener("input", renderClients));
  $("#cl-list").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cli-ver]"); if (!b) return;
    $("#qh-search").value = b.dataset.cliVer; $("#qh-period").value = ""; qStatus = "";
    showTab("orcamentos");
  });
  $("#cl-export").onclick = async () => {
    const list = clientsOf(quotes || []);
    if (!list.length) return toast("Nenhum cliente para exportar.", "err");
    try {
      const XLSX = await U.loadXLSX();
      const ws = XLSX.utils.json_to_sheet(list.map((c) => ({ "Cliente": c.name, "CNPJ/CPF": c.doc || "", "WhatsApp": c.phone || "", "Pedidos": c.pedidos.length, "Vendas": c.vendidos,
        "Total comprado": Math.round(c.total * 100) / 100, "Último pedido": U.date(c.last), "Situação": cliSit(c)[1] })));
      ws["!cols"] = [{ wch: 32 }, { wch: 20 }, { wch: 17 }, { wch: 9 }, { wch: 8 }, { wch: 15 }, { wch: 14 }, { wch: 12 }];
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Clientes"); XLSX.writeFile(wb, `clientes-${real.slug}.xlsx`);
    } catch (err) { toast(err.message, "err"); }
  };

  /* ---------- revista do catálogo (editor com prévia ao vivo) ---------- */
  const rvLink = `${new URL("revista.html", location.href).href}?loja=${encodeURIComponent(me.slug)}`;
  const RV_DEF = () => ({
    tema: "moderno", cor: store.accent || "#ff6a36", cor2: "#111827", fundo: "#ffffff", fonteTitulo: "montserrat", fonteTexto: "montserrat",
    titulo1: "CATÁLOGO", titulo2: "GERAL", ano: String(new Date().getFullYear()), frase: "Soluções que transformam sua *vida*, todos os dias.", slogan: "",
    beneficios: [["escudo", "Qualidade comprovada"], ["diamante", "Design moderno"], ["ciclo", "Praticidade que facilita"], ["caminhao", "Entrega para todo o Brasil"]],
    mostrarBeneficios: true, indice: true, porPagina: 6, etiqueta: "pilula", ordem: "categoria",
    campos: { codigo: true, preco: true, caixa: true, descricao: true, cores: true, selos: true },
    contracapa: true, ccTitulo: "Faça seu pedido", ccTexto: "Fale com a gente e receba as condições especiais para a sua loja.",
    capaLayout: "auto", capaPos: "auto", capaAlinha: "auto", capaEscurecer: 55, capaFoco: "center", tituloTam: 100, corTitulo: "", corDestaque: "",
    beneficiosEstilo: "auto", logoPos: "auto", logoTam: 100, mostrarNome: true, logo: "",
    ixTitulo: "Índice", ixTexto: "Navegue pelas categorias e encontre tudo o que *você precisa*.", ixLayout: "auto", ixAlinha: "auto",
    ixIcones: true, ixNumeros: true, ixBotao: true, ixImagem: "auto", ixFoto: ""
  });
  const PALETAS = [["#ff6a36", "#111827", "#ffffff"], ["#2563eb", "#0b1220", "#ffffff"], ["#16a34a", "#0f2417", "#f7f6f1"], ["#e11d48", "#1c1917", "#fffaf5"],
    ["#7c3aed", "#1e1b4b", "#ffffff"], ["#0891b2", "#082f49", "#f4f8fb"], ["#ca8a04", "#1c1917", "#faf7f0"], ["#f97316", "#ffffff", "#111318"]];
  let rvCfg = null, rvReady = false, rvTimer = 0;
  $("#rv-open").href = rvLink;
  $("#rv-pdf").href = `${rvLink}&imprimir=1`;
  $("#rv-share").href = `https://wa.me/?text=${encodeURIComponent(`Confira o nosso catálogo${store.name ? " *" + store.name + "*" : ""}: ${rvLink}`)}`;
  $("#rv-copy").onclick = async () => { try { await navigator.clipboard.writeText(rvLink); toast("Link da revista copiado."); } catch { prompt("Copie o link da revista:", rvLink); } };
  function rvPriceHint() {
    $("#rv-price-hint").textContent = store.mostrarPrecos
      ? "Os preços aparecem para todos (\"Mostrar preços para os clientes\" está em Sim)."
      : "Para você e a sua equipe a revista sai com os preços. Para o cliente sai sem preços, a não ser que você ligue \"Mostrar preços para os clientes\".";
  }
  rvPriceHint();
  const dlgRv = $("#dlg-rv");
  const segSet = (sel, v) => $$(`${sel} [data-v]`).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === String(v))));
  function rvFill(c) {
    segSet("#rve-tema", c.tema); segSet("#rve-per", c.porPagina); segSet("#rve-tag", c.etiqueta); segSet("#rve-ordem", c.ordem);
    $("#rve-cor").value = c.cor; $("#rve-cor2").value = c.cor2; $("#rve-fundo").value = c.fundo;
    $("#rve-ft").value = c.fonteTitulo; $("#rve-fx").value = c.fonteTexto;
    $("#rv-t1").value = c.titulo1 || ""; $("#rv-t2").value = c.titulo2 || ""; $("#rv-ano").value = c.ano || "";
    $("#rv-frase").value = c.frase || ""; $("#rv-slogan").value = c.slogan || "";
    $("#rve-ben").checked = c.mostrarBeneficios !== false;
    for (let i = 0; i < 4; i++) { const bn = (c.beneficios || [])[i] || ["estrela", ""]; $(`#rv-fi${i}`).value = bn[0]; $(`#rv-ft${i}`).value = bn[1]; }
    $$("[data-campo]").forEach((x) => { x.checked = c.campos[x.dataset.campo] !== false; });
    $("#rve-indice").checked = c.indice !== false;
    segSet("#rve-cl", c.capaLayout || "auto"); segSet("#rve-cpos", c.capaPos || "auto"); segSet("#rve-cal", c.capaAlinha || "auto");
    segSet("#rve-focus", c.capaFoco || "center"); segSet("#rve-ben-st", c.beneficiosEstilo || "auto");
    $("#rve-tsize").value = c.tituloTam || 100; $("#rve-dark").value = c.capaEscurecer ?? 55; $("#rve-lsize").value = c.logoTam || 100;
    $("#rve-tcolors").checked = !!(c.corTitulo || c.corDestaque);
    $("#rve-c-t1").value = c.corTitulo || "#ffffff"; $("#rve-c-t2").value = c.corDestaque || c.cor || "#ff6a36";
    $("#rve-lpos").value = c.logoPos || "auto"; $("#rve-lname").checked = c.mostrarNome !== false;
    $("#rve-ixt").value = c.ixTitulo ?? "Índice"; $("#rve-ixx").value = c.ixTexto ?? "";
    segSet("#rve-ixl", c.ixLayout || "auto"); segSet("#rve-ixal", c.ixAlinha || "auto"); segSet("#rve-ixim", c.ixImagem || "auto");
    $("#rve-ixic").checked = c.ixIcones !== false; $("#rve-ixnum").checked = c.ixNumeros !== false; $("#rve-ixbtn").checked = c.ixBotao !== false;
    $("#rve-cc").checked = c.contracapa !== false; $("#rve-cct").value = c.ccTitulo || ""; $("#rve-ccx").value = c.ccTexto || "";
    rvPhoto();
  }
  function rvRead() {
    const pick = (sel) => ($(`${sel} [aria-pressed="true"]`) || {}).dataset?.v;
    return {
      ...rvCfg,
      tema: pick("#rve-tema") || "moderno", porPagina: Number(pick("#rve-per") || 6), etiqueta: pick("#rve-tag") || "pilula", ordem: pick("#rve-ordem") || "categoria",
      cor: $("#rve-cor").value, cor2: $("#rve-cor2").value, fundo: $("#rve-fundo").value, fonteTitulo: $("#rve-ft").value, fonteTexto: $("#rve-fx").value,
      titulo1: $("#rv-t1").value.trim(), titulo2: $("#rv-t2").value.trim(), ano: $("#rv-ano").value.trim(), frase: $("#rv-frase").value.trim(), slogan: $("#rv-slogan").value.trim(),
      mostrarBeneficios: $("#rve-ben").checked,
      beneficios: [0, 1, 2, 3].map((i) => [$(`#rv-fi${i}`).value, $(`#rv-ft${i}`).value.trim()]).filter((x) => x[1]),
      campos: Object.fromEntries($$("[data-campo]").map((x) => [x.dataset.campo, x.checked])),
      indice: $("#rve-indice").checked, contracapa: $("#rve-cc").checked, ccTitulo: $("#rve-cct").value.trim(), ccTexto: $("#rve-ccx").value.trim(),
      capaLayout: pick("#rve-cl") || "auto", capaPos: pick("#rve-cpos") || "auto", capaAlinha: pick("#rve-cal") || "auto", capaFoco: pick("#rve-focus") || "center",
      beneficiosEstilo: pick("#rve-ben-st") || "auto", tituloTam: Number($("#rve-tsize").value), capaEscurecer: Number($("#rve-dark").value),
      corTitulo: $("#rve-tcolors").checked ? $("#rve-c-t1").value : "", corDestaque: $("#rve-tcolors").checked ? $("#rve-c-t2").value : "",
      logoPos: $("#rve-lpos").value, logoTam: Number($("#rve-lsize").value), mostrarNome: $("#rve-lname").checked,
      ixTitulo: $("#rve-ixt").value.trim(), ixTexto: $("#rve-ixx").value.trim(), ixLayout: pick("#rve-ixl") || "auto", ixAlinha: pick("#rve-ixal") || "auto",
      ixIcones: $("#rve-ixic").checked, ixNumeros: $("#rve-ixnum").checked, ixBotao: $("#rve-ixbtn").checked, ixImagem: pick("#rve-ixim") || "auto"
    };
  }
  function rvPhoto() {
    const src = rvCfg.capa || store.cover || "";
    $("#rv-photo-img").hidden = !src; if (src) $("#rv-photo-img").src = src;
    $("#rv-photo-txt").hidden = !!src;
    $("#rv-photo-del").hidden = !rvCfg.capa;
    $("#rve-ben-box").hidden = !$("#rve-ben").checked;
    $("#rv-logo-img").hidden = !(rvCfg.logo || store.logo); if (rvCfg.logo || store.logo) $("#rv-logo-img").src = rvCfg.logo || store.logo;
    $("#rv-logo-txt").hidden = !!(rvCfg.logo || store.logo); $("#rv-logo-del").hidden = !rvCfg.logo;
    $("#rv-ixfoto-img").hidden = !rvCfg.ixFoto; if (rvCfg.ixFoto) $("#rv-ixfoto-img").src = rvCfg.ixFoto; $("#rv-ixfoto-txt").hidden = !!rvCfg.ixFoto;
    $("#rve-ixfoto-box").hidden = (($("#rve-ixim [aria-pressed=true]") || {}).dataset || {}).v !== "foto";
    $("#rve-ix-box").hidden = !$("#rve-indice").checked;
    $("#rve-tcolors-box").hidden = !$("#rve-tcolors").checked;
    $("#rve-tsize-o").textContent = `${$("#rve-tsize").value}%`; $("#rve-dark-o").textContent = `${$("#rve-dark").value}%`; $("#rve-lsize-o").textContent = `${$("#rve-lsize").value}%`;
  }
  function rvPush() {
    clearTimeout(rvTimer);
    rvTimer = setTimeout(() => {
      rvCfg = rvRead(); rvPhoto();
      if (rvReady) $("#rve-frame").contentWindow.postMessage({ type: "rv-preview", rv: rvCfg }, location.origin);
    }, 120);
  }
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== "rv-ready") return;
    rvReady = true; rvPush();
  });
  $("#rv-edit").onclick = () => {
    rvCfg = { ...RV_DEF(), ...(store.revista || {}) };
    rvCfg.campos = { ...RV_DEF().campos, ...((store.revista && store.revista.campos) || {}) };
    rvFill(rvCfg);
    rvReady = false; $("#rve-frame").src = `${rvLink}&editor=1&t=${Date.now()}`;
    $("#rve-prev").classList.remove("show");
    dlgRv.showModal();
  };
  $("#rve-pal").innerHTML = PALETAS.map((p, i) => `<button type="button" data-pal="${i}" title="Combinação ${i + 1}" style="--a:${p[0]};--b:${p[1]};--c:${p[2]}"><i></i><i></i><i></i></button>`).join("");
  $("#rve-pal").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pal]"); if (!b) return;
    const [a, c2, f] = PALETAS[b.dataset.pal]; $("#rve-cor").value = a; $("#rve-cor2").value = c2; $("#rve-fundo").value = f; rvPush();
  });
  ["#rve-cl", "#rve-cpos", "#rve-cal", "#rve-focus", "#rve-ben-st", "#rve-ixl", "#rve-ixal", "#rve-ixim", "#rve-tema", "#rve-per", "#rve-tag", "#rve-ordem"].forEach((sel) => $(sel).addEventListener("click", (e) => {
    const b = e.target.closest("[data-v]"); if (!b) return; segSet(sel, b.dataset.v); rvPush();
  }));
  $("#rve-form").addEventListener("input", rvPush);
  $("#rve-form").addEventListener("change", rvPush);
  $("#rve-form").addEventListener("submit", (e) => e.preventDefault());
  $("#rv-photo").onclick = () => $("#rv-photo-file").click();
  $("#rv-photo-file").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { rvCfg.capa = await U.compressImage(f, 1300, 0.74); rvPush(); } catch (err) { toast(err.message, "err"); }
    e.target.value = "";
  });
  $("#rv-photo-del").onclick = () => { delete rvCfg.capa; rvPush(); };
  $("#rv-logo").onclick = () => $("#rv-logo-file").click();
  $("#rv-logo-file").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { rvCfg.logo = await U.logoImage(f, 640, 260); rvPush(); } catch (err) { toast(err.message, "err"); }
    e.target.value = "";
  });
  $("#rv-logo-del").onclick = () => { rvCfg.logo = ""; rvPush(); };
  $("#rv-ixfoto").onclick = () => $("#rv-ixfoto-file").click();
  $("#rv-ixfoto-file").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { rvCfg.ixFoto = await U.compressImage(f, 900, 0.78); segSet("#rve-ixim", "foto"); rvPush(); } catch (err) { toast(err.message, "err"); }
    e.target.value = "";
  });
  $("#rve-reset").onclick = async () => {
    if (!(await U.ask({ title: "Restaurar o padrão?", text: "Volta o estilo, as cores e os textos da revista para o padrão. A foto da capa é mantida.", ok: "Restaurar" }))) return;
    const { capa, logo, ixFoto } = rvCfg; rvCfg = { ...RV_DEF(), ...(capa ? { capa } : {}), logo: logo || "", ixFoto: ixFoto || "" }; rvFill(rvCfg); rvPush();
  };
  $("#rve-toggle").onclick = () => { const on = $("#rve-prev").classList.toggle("show"); $("#rve-toggle").textContent = on ? "Editar" : "Ver prévia"; };
  $("#rve-close").onclick = async () => {
    const changed = JSON.stringify(rvRead()) !== JSON.stringify({ ...RV_DEF(), ...(store.revista || {}), campos: { ...RV_DEF().campos, ...((store.revista && store.revista.campos) || {}) } });
    if (changed && !(await U.ask({ title: "Sair sem salvar?", text: "As mudanças na revista serão perdidas.", ok: "Sair sem salvar", danger: true }))) return;
    dlgRv.close();
  };
  dlgRv.addEventListener("cancel", (e) => { e.preventDefault(); $("#rve-close").click(); });
  $("#rve-save").onclick = async () => {
    const prev = store.revista;
    store.revista = rvRead();
    const btn = $("#rve-save"); btn.disabled = true;
    if (await save("Revista salva!")) dlgRv.close(); else store.revista = prev;
    btn.disabled = false;
  };

  /* ---------- mostrar preços para os clientes (Sim/Não) ---------- */
  function paintShowPrices() {
    const on = !!store.mostrarPrecos;
    $$("#sp-seg [data-v]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.v === "sim") === on)));
    $("#sp-sub").innerHTML = on
      ? `<b class="ok-txt">Sim:</b> qualquer pessoa que abrir o catálogo vê os preços${U.fatorAtivo(ajustes) ? ` (com o fator ${U.fatorTxt(ajustes.fator)})` : ""} e o pedido vai com os valores e o total.`
      : `<b>Não:</b> só você e a sua equipe veem os preços. O cliente vê "Preço sob consulta".`;
  }
  $$("#sp-seg [data-v]").forEach((b) => b.addEventListener("click", async () => {
    const on = b.dataset.v === "sim";
    if (on === !!store.mostrarPrecos) return;
    if (on && !(await U.ask({ title: "Mostrar preços para todos?", text: "Qualquer pessoa com o link do catálogo vai ver os preços. Você pode voltar para \"Não\" quando quiser.", ok: "Sim, mostrar preços" }))) return;
    store.mostrarPrecos = on;
    if (!(await save(on ? "Pronto! Os clientes agora veem os preços." : "Preços escondidos: o cliente vê \"Preço sob consulta\"."))) store.mostrarPrecos = !on;
    paintShowPrices(); rvPriceHint();
  }));
  paintShowPrices();

  /* ---------- pedido mínimo ---------- */
  let minTipo = (store.minimo && store.minimo.tipo) || "valor";
  const minNum = () => { const v = $("#min-valor").value; return minTipo === "valor" ? U.parseMoney(v) : Math.floor(Number(String(v).replace(",", "."))) || null; };
  let retTipo = (store.minimo && store.minimo.retirada && store.minimo.retirada.tipo) || "valor";
  const retNum = () => { const v = $("#min-ret-valor").value.trim(); if (v === "") return null; return retTipo === "valor" ? U.parseMoney(v) : Math.floor(Number(v.replace(",", "."))); };
  const minState = () => ({ ativo: $("#min-on").checked, tipo: minTipo, valor: minNum() || 0, msg: $("#min-msg").value.trim(), topo: $("#min-topo").checked, equipe: $("#min-equipe").checked,
    retirada: { ativo: $("#min-ret").checked, tipo: retTipo, valor: retNum() ?? 0, info: $("#min-ret-info").value.trim() } });
  function minPaint() {
    const m = minState();
    $$("#min-tipo [data-t]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.t === minTipo)));
    $("#min-fields").disabled = !m.ativo;
    $("#min-fields").classList.toggle("off", !m.ativo);
    $("#min-valor-label").textContent = { valor: "Valor mínimo (R$)", caixas: "Mínimo de caixas", pecas: "Mínimo de peças", itens: "Mínimo de produtos diferentes" }[minTipo];
    $("#min-valor").placeholder = minTipo === "valor" ? "500,00" : "10";
    $("#min-valor").inputMode = minTipo === "valor" ? "decimal" : "numeric";
    $("#min-ret-box").hidden = $("#min-ret-hint").hidden = $("#min-ret-tipo-box").hidden = !$("#min-ret").checked;
    $$("#min-ret-tipo [data-t]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.t === retTipo)));
    $("#min-ret-label").textContent = { valor: "Valor mínimo para retirada (R$)", caixas: "Mínimo de caixas para retirada", pecas: "Mínimo de peças para retirada", itens: "Mínimo de produtos para retirada" }[retTipo];
    $("#min-ret-valor").placeholder = retTipo === "valor" ? "200,00" : "3";
    $("#min-ret-valor").inputMode = retTipo === "valor" ? "decimal" : "numeric";
    $("#min-msg").placeholder = `Ex.: ${U.minimoTxt({ ...m, msg: "", valor: m.valor || (minTipo === "valor" ? 500 : 10) })}`;
    $("#min-note").textContent = minTipo === "valor"
      ? "Como o cliente não vê preços, o valor aparece como aviso para ele; quem é bloqueado pelo valor é a equipe ao montar o orçamento (se marcado abaixo)."
      : minTipo === "caixas" ? "Produtos sem quantidade por caixa contam 1 caixa por unidade do carrinho." : "";
    const demo = { ...m, valor: m.valor || (minTipo === "valor" ? 500 : 10) };
    const atual = minTipo === "valor" ? demo.valor * 0.6 : Math.max(1, Math.round(demo.valor * 0.6));
    const c = U.minimoCheck(demo, { valor: atual, valorOk: true, caixas: atual, pecas: atual, itens: atual });
    $("#min-prev").innerHTML = `<div class="mb"><div class="mb-top"><b>${esc(U.minimoTxt(demo))}</b><span>${U.minimoQtd(demo, atual)} de ${U.minimoQtd(demo, demo.valor)}</span></div>
      <div class="mb-bar"><i style="width:${c.pct}%"></i></div><small>Faltam <b>${U.minimoQtd(demo, c.falta)}</b> para enviar o pedido.</small></div>`;
  }
  function minLoad() {
    const m = store.minimo || {};
    $("#min-on").checked = !!m.ativo;
    $("#min-valor").value = m.valor ? (m.tipo === "valor" ? String(m.valor).replace(".", ",") : String(m.valor)) : "";
    $("#min-msg").value = m.msg || "";
    $("#min-topo").checked = m.topo !== false;
    $("#min-equipe").checked = !!m.equipe;
    const r = m.retirada || {};
    $("#min-ret").checked = !!r.ativo;
    retTipo = r.tipo || (r.ativo ? m.tipo : "valor") || "valor";
    $("#min-ret-valor").value = r.ativo || r.valor ? (retTipo === "valor" ? String(r.valor ?? "").replace(".", ",") : String(r.valor ?? "")) : "";
    $("#min-ret-info").value = r.info || "";
    minPaint();
  }
  $$("#min-tipo [data-t]").forEach((b) => b.addEventListener("click", () => { minTipo = b.dataset.t; $("#min-valor").value = ""; minPaint(); $("#min-dirty").hidden = false; $("#min-valor").focus(); }));
  $$("#min-ret-tipo [data-t]").forEach((b) => b.addEventListener("click", () => { retTipo = b.dataset.t; $("#min-ret-valor").value = ""; minPaint(); $("#min-dirty").hidden = false; $("#min-ret-valor").focus(); }));
  $("#min-form").addEventListener("input", () => { minPaint(); $("#min-dirty").hidden = false; });
  $("#min-on").addEventListener("change", () => { minPaint(); $("#min-dirty").hidden = false; if ($("#min-on").checked) $("#min-valor").focus(); });
  $("#min-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const m = minState();
    if (m.ativo && !(m.valor > 0)) { $("#min-valor").focus(); return toast(minTipo === "valor" ? "Informe o valor mínimo. Ex.: 500,00" : "Informe a quantidade mínima.", "err"); }
    if (m.ativo && m.retirada.ativo && retNum() == null) { $("#min-ret-valor").focus(); return toast(retTipo === "valor" ? "Informe o valor mínimo para retirada. Ex.: 200,00 (ou 0 para sem mínimo)" : "Informe o mínimo para retirada em mãos (pode ser 0).", "err"); }
    store.minimo = m;
    if (await save(m.ativo ? `Pedido mínimo salvo: ${U.minimoQtd(m, m.valor)}.` : "Pedido mínimo desligado.")) $("#min-dirty").hidden = true;
  });
  minLoad();

  /* ---------- fator de preço ---------- */
  function fatorHints() {
    [["#pe-price", "#pe-price-f"], ["#pe-promo", "#pe-promo-f"]].forEach(([inp, out]) => {
      const v = U.parseMoney($(inp).value);
      const on = U.fatorAtivo(ajustes) && v != null;
      $(out).hidden = !on;
      if (on) $(out).textContent = `No catálogo: ${U.money(U.aplicaFator(v, ajustes))} (${U.fatorTxt(ajustes.fator)})`;
    });
  }
  ["#pe-price", "#pe-promo"].forEach((s) => $(s).addEventListener("input", fatorHints));
  function paintFatorBtn() {
    const b = $("#fator-open");
    b.textContent = U.fatorAtivo(ajustes) ? `× Fator ${U.fatorTxt(ajustes.fator)} ligado` : "× Fator de preço";
    b.classList.toggle("on", U.fatorAtivo(ajustes));
  }
  paintFatorBtn();
  const dlgFator = $("#dlg-fator");
  let fatArred = "centavo";
  const fatValor = () => { const n = Number(String($("#fat-valor").value).replace(",", ".")); return n > 0 ? n : null; };
  function fatPreview() {
    const f = fatValor(), aj = { fator: f || 1, arred: fatArred };
    $$("#fat-quick [data-f]").forEach((b) => b.classList.toggle("on", Number(b.dataset.f) === f));
    $$("#fat-arred [data-a]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.a === fatArred)));
    $("#fat-pct").textContent = !f ? "Digite um número maior que zero. Ex.: 2 ou 2,5." : f === 1 ? "1× = sem fator: o catálogo mostra o preço cadastrado."
      : f > 1 ? `O preço no catálogo fica ${Math.round((f - 1) * 100)}% acima do cadastrado.` : `O preço no catálogo fica ${Math.round((1 - f) * 100)}% abaixo do cadastrado.`;
    const sample = products.filter((p) => p.price != null).slice(0, 4);
    $("#fat-prev").innerHTML = sample.length ? `<table><thead><tr><th>Produto</th><th class="num">Cadastrado</th><th class="num">No catálogo</th></tr></thead><tbody>${sample.map((p) => {
      const base = U.discount(p) ? p.promoPrice : p.price;
      return `<tr><td>${esc(p.name || p.code)}</td><td class="num">${U.money(base)}</td><td class="num"><b>${U.money(U.aplicaFator(base, aj))}</b></td></tr>`;
    }).join("")}</tbody></table>`
      : `<p class="hint">Exemplo: um produto de ${U.money(10)} fica ${U.money(U.aplicaFator(10, aj))}.</p>`;
    $("#fat-save").disabled = !f;
  }
  $("#fator-open").onclick = () => {
    $("#fat-valor").value = U.fatorAtivo(ajustes) ? String(ajustes.fator).replace(".", ",") : "";
    fatArred = (ajustes && ajustes.arred) || "centavo";
    $("#fat-off").hidden = !U.fatorAtivo(ajustes);
    fatPreview(); dlgFator.showModal(); setTimeout(() => $("#fat-valor").focus(), 50);
  };
  $("#fat-valor").addEventListener("input", fatPreview);
  $$("#fat-quick [data-f]").forEach((b) => b.addEventListener("click", () => { $("#fat-valor").value = b.dataset.f.replace(".", ","); fatPreview(); }));
  $$("#fat-arred [data-a]").forEach((b) => b.addEventListener("click", () => { fatArred = b.dataset.a; fatPreview(); }));
  $("#fat-cancel").onclick = () => dlgFator.close();
  async function saveFator(aj, msg) {
    aj = { ...(ajustes || {}), ...aj };
    try {
      await DB.saveAjustes(aj, me.slug); ajustes = aj;
      if (store.mostrarPrecos) await save(); // refaz os preços que os clientes veem
      dlgFator.close(); paintFatorBtn(); renderProducts(); paintShowPrices(); toast(msg);
    } catch (e) { toast(e.message, "err"); }
  }
  $("#fator-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = fatValor(); if (!f) return;
    if (f > 20 && !confirm(`Multiplicar os preços por ${U.fatorTxt(f)}? Confira se é isso mesmo.`)) return;
    saveFator({ fator: f, arred: fatArred }, f === 1 ? "Fator desligado: o catálogo mostra o preço cadastrado." : `Pronto! O catálogo agora mostra os preços ${U.fatorTxt(f)}.`);
  });
  $("#fat-off").onclick = () => saveFator({ fator: 1, arred: "centavo" }, "Fator desligado: o catálogo mostra o preço cadastrado.");

  /* ---------- painel "Mais procurados" ---------- */
  var dashDays = 30, dashData = null, dashLimit = 10; // var: a aba pode abrir pelo endereço antes desta linha
  async function loadDash() {
    $("#dash-kpis").innerHTML = `<p class="hint">Carregando…</p>`;
    try { dashData = await DB.getStats(me.slug, dashDays || 30); }
    catch (e) {
      $("#dash-kpis").innerHTML = `<p class="hint">Não foi possível carregar. ${DB.mode === "firebase" ? "Confira se as regras novas do Firestore foram publicadas." : ""}</p>`;
      return;
    }
    renderDash();
  }
  function sumMap(days, key) {
    const out = {};
    days.forEach((d) => Object.entries(d[key] || {}).forEach(([k, n]) => { out[k] = (out[k] || 0) + n; }));
    return out;
  }
  const fmtN = (n) => Number(n || 0).toLocaleString("pt-BR");
  const label = (k) => k.replace(/_/g, " ");
  function renderDash() {
    const days = dashData || [];
    const v = sumMap(days, "v"), c = sumMap(days, "c"), o = sumMap(days, "o");
    const visits = days.reduce((t, d) => t + (d.visits || 0), 0);
    const tot = (m) => Object.values(m).reduce((a, b) => a + b, 0);
    // metade anterior x metade recente, para indicar tendência
    const half = Math.floor(days.length / 2);
    const prev = days.slice(0, half).reduce((t, d) => t + (d.visits || 0), 0), recent = days.slice(half).reduce((t, d) => t + (d.visits || 0), 0);
    const trend = prev ? Math.round(((recent - prev) / prev) * 100) : null;
    $("#dash-kpis").innerHTML = [
      ["Visitas", visits, trend == null ? "" : `<span class="trend ${trend >= 0 ? "up" : "down"}">${trend >= 0 ? "▲" : "▼"} ${Math.abs(trend)}% <small>vs. início do período</small></span>`],
      ["Produtos vistos", tot(v), ""],
      ["Adições ao carrinho", tot(c), ""],
      ["Itens em pedidos", tot(o), ""]
    ].map(([t, n, extra]) => `<div class="kpi"><small>${t}</small><b>${fmtN(n)}</b>${extra}</div>`).join("");

    // gráfico de colunas: visitas por dia (uma série, sem legenda; o título diz o que é)
    const max = Math.max(1, ...days.map((d) => d.visits || 0));
    const W = Math.max(300, Math.round($("#dash-chart").clientWidth || 720)), H = W < 500 ? 160 : 190, padL = 34, padB = 22, padT = 10;
    const bw = (W - padL) / days.length, barW = Math.min(24, Math.max(3, bw - 2));
    const nice = (m) => { const p = Math.pow(10, Math.floor(Math.log10(m))); return Math.ceil(m / p) * p; };
    const top = nice(max), y = (n) => padT + (H - padT - padB) * (1 - n / top);
    const ticks = [0, top / 2, top];
    const fmtDay = (k) => { const [yy, mm, dd] = k.split("-"); return `${dd}/${mm}`; };
    const every = Math.max(1, Math.ceil(days.length / Math.max(3, Math.floor((W - padL) / 64))));
    // rótulo do último dia só se não encostar no anterior
    const lastLabeled = Math.floor((days.length - 1) / every) * every;
    const showLabel = (i) => i % every === 0 || (i === days.length - 1 && days.length - 1 - lastLabeled >= Math.ceil(every * 0.75));
    $("#dash-chart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Visitas por dia nos últimos ${days.length} dias. Total ${visits}.">
      ${ticks.map((t) => `<line x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${padL - 6}" y="${y(t) + 4}" class="tick" text-anchor="end">${fmtN(t)}</text>`).join("")}
      ${days.map((d, i) => {
        const n = d.visits || 0, x = padL + i * bw + (bw - barW) / 2, h = (H - padT - padB) * (n / top);
        const r = Math.min(4, h / 2, barW / 2);
        const path = h > 0 ? `M${x},${y(0)} V${y(n) + r} Q${x},${y(n)} ${x + r},${y(n)} H${x + barW - r} Q${x + barW},${y(n)} ${x + barW},${y(n) + r} V${y(0)} Z` : "";
        return `<g class="col" tabindex="0" data-tip="${fmtDay(d.day)}: ${fmtN(n)} ${n === 1 ? "visita" : "visitas"}">
          <rect x="${padL + i * bw}" y="${padT}" width="${bw}" height="${H - padT - padB}" class="hit"/>
          ${path ? `<path d="${path}" class="bar"/>` : ""}
          ${showLabel(i) ? `<text x="${x + barW / 2}" y="${H - 6}" class="tick" text-anchor="middle">${fmtDay(d.day)}</text>` : ""}
        </g>`;
      }).join("")}
    </svg><div class="tip" id="dash-tip" hidden></div>`;
    $("#dash-chart-table").innerHTML = `<table><thead><tr><th>Dia</th><th class="num">Visitas</th></tr></thead><tbody>${days.map((d) => `<tr><td>${fmtDay(d.day)}</td><td class="num">${fmtN(d.visits)}</td></tr>`).join("")}</tbody></table>`;

    // ranking de produtos
    const byKey = new Map(products.map((p) => [String(p.code).replace(/[.\/\[\]*`~#$]/g, "_").slice(0, 60), p]));
    const keys = [...new Set([...Object.keys(v), ...Object.keys(c), ...Object.keys(o)])];
    const sort = $("#dash-sort").value;
    const score = (k) => (v[k] || 0) + 2 * (c[k] || 0) + 3 * (o[k] || 0);
    const val = (k) => (sort === "score" ? score(k) : ({ v, c, o }[sort][k] || 0));
    const rows = keys.map((k) => ({ k, p: byKey.get(k), s: val(k) })).filter((r) => r.s > 0).sort((a, b) => b.s - a.s);
    const best = rows.length ? rows[0].s : 1;
    $("#dash-products").innerHTML = rows.length ? rows.slice(0, dashLimit).map((r, i) => {
      const p = r.p || { code: r.k, name: "(produto removido)", images: [] };
      return `<tr>
        <td class="pos">${i + 1}</td>
        <td><div class="prod">${U.imgTag(p, 120, "th")}<div><b>${esc(p.name || "Produto")}</b><small>Cód. ${esc(p.code)}${U.tagText(p) ? " · " + esc(U.tagText(p)) : ""}</small></div></div></td>
        <td class="num" data-label="Vistos">${fmtN(v[r.k])}</td><td class="num" data-label="No carrinho">${fmtN(c[r.k])}</td><td class="num" data-label="Pedidos">${fmtN(o[r.k])}</td>
        <td><div class="meter" title="${fmtN(r.s)}"><i style="width:${Math.max(4, (r.s / best) * 100)}%"></i></div></td>
      </tr>`;
    }).join("") : `<tr><td colspan="6" class="empty">Ainda não há dados neste período. Compartilhe o link do catálogo e os números aparecem aqui.</td></tr>`;
    $("#dash-more").hidden = rows.length <= dashLimit;

    const mini = (m, el, empty) => {
      const list = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 10);
      const top1 = list.length ? list[0][1] : 1;
      $(el).innerHTML = list.length ? list.map(([k, n]) => `<li><span>${esc(label(k))}</span><div class="meter"><i style="width:${Math.max(6, (n / top1) * 100)}%"></i></div><b>${fmtN(n)}</b></li>`).join("") : `<li class="none">${empty}</li>`;
    };
    mini(sumMap(days, "s"), "#dash-search", "Nenhuma busca ainda.");
    mini(sumMap(days, "sz"), "#dash-miss", "Ótimo: tudo que buscaram foi encontrado.");
    // categorias: mostra o nome original
    const catNames = new Map(products.map((p) => p.category).filter(Boolean).map((c) => [c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/[^a-z0-9-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40), c]));
    const cats = {}; Object.entries(sumMap(days, "cat")).forEach(([k, n]) => { cats[catNames.get(k) || k] = n; });
    mini(cats, "#dash-cats", "Nenhuma categoria aberta ainda.");
  }
  // tooltip das colunas (mouse e teclado)
  $("#dash-chart").addEventListener("pointerover", (e) => showTip(e.target.closest(".col")));
  $("#dash-chart").addEventListener("focusin", (e) => showTip(e.target.closest(".col")));
  $("#dash-chart").addEventListener("pointerleave", () => { const t = $("#dash-tip"); if (t) t.hidden = true; });
  function showTip(g) {
    const t = $("#dash-tip"); if (!t || !g) return;
    const box = $("#dash-chart").getBoundingClientRect(), r = g.querySelector(".hit").getBoundingClientRect();
    t.textContent = g.dataset.tip; t.hidden = false;
    t.style.left = `${Math.min(box.width - 140, Math.max(0, r.left - box.left + r.width / 2 - 70))}px`;
  }
  $$("#dash-period [data-days]").forEach((b) => b.addEventListener("click", () => {
    dashDays = Number(b.dataset.days);
    $$("#dash-period [data-days]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    loadDash();
  }));
  $("#dash-sort").addEventListener("change", () => { dashLimit = 10; renderDash(); });
  let dashResize;
  addEventListener("resize", () => { clearTimeout(dashResize); dashResize = setTimeout(() => { if (dashData && !$('[data-panel="procura"]').hidden) renderDash(); }, 200); });
  $("#dash-more").addEventListener("click", () => { dashLimit += 20; renderDash(); });

  /* ---------- renovação do plano por Pix ---------- */
  const dlgPix = $("#dlg-pix");
  let pixTx = null;
  let renewPlan = null;
  async function showRenewPay(plano) {
    renewPlan = plano;
    pixTx = Pix.newTxid("RN");
    const novo = Math.max(Date.now(), me.expiresAt || 0) + plano.dias * DB.DAY;
    $("#pix-sub").textContent = `Plano ${plano.nome} · ${Pix.money(plano.valor)} · +${plano.dias} dias (acesso até ${U.date(novo)} depois da liberação).`;
    const code = await Pix.mountPay($("#pix-area"), { valor: plano.valor, txid: pixTx, descricao: `Renovacao ${real.slug}` });
    $("#pix-paid").hidden = !code;
    $("#pix-paid").textContent = "✓ Já paguei";
  }
  U.$$("[data-renew-pix]").forEach((b) => b.addEventListener("click", () => {
    dlgPix.showModal();
    Pix.planPicker($("#pix-plans"), showRenewPay);
  }));
  // confirma antes de registrar, para ninguém avisar sem ter pago
  dlgPix.querySelector("form").addEventListener("submit", async (e) => {
    if (!e.submitter || e.submitter.value !== "paid") return;
    e.preventDefault();
    const plano = renewPlan || Pix.cfg().plano;
    const ok = await U.ask({ title: "Você já concluiu o Pix?", text: `Confirme que o pagamento de ${Pix.money(plano.valor)} foi concluído no app do seu banco.`, ok: "Sim, já paguei", cancel: "Ainda não" });
    if (ok) dlgPix.close("paid");
  });
  dlgPix.addEventListener("close", async () => {
    if (dlgPix.returnValue !== "paid" || !pixTx) return;
    const plano = renewPlan || Pix.cfg().plano;
    try {
      const id = await DB.createPedido({ tipo: "renovacao", loja: isRep ? real.name : store.name || me.name, slug: real.slug, responsavel: me.responsavel || me.name,
        email: me.email, whatsapp: store.whatsapp || me.whatsapp || "", cnpj: me.cnpj || "", plano: plano.nome, valor: plano.valor, dias: plano.dias, txid: pixTx });
      await DB.pedidoPago(id);
      const text = [`Olá! Paguei a renovação do *Catálogo Online* por Pix. Segue o comprovante.`, "",
        `Loja: ${store.name || me.name}`, `E-mail: ${me.email}`, `Valor: ${Pix.money(plano.valor)}`, `Pedido: ${pixTx}`].join("\n");
      const go = await U.ask({ title: "Pagamento informado!", text: "Assim que confirmarmos o Pix, seu acesso é renovado. Envie o comprovante pelo WhatsApp para agilizar.", ok: "Enviar comprovante", cancel: "Depois" });
      if (go) window.open(`https://wa.me/${U.renewPhone()}?text=${encodeURIComponent(text)}`, "_blank");
    } catch (err) { toast("Não foi possível registrar agora. Envie o comprovante pelo WhatsApp.", "err"); }
    pixTx = null;
  });

  /* ---------- cores do produto no editor ---------- */
  function paintColors() {
    const cs = U.parseColors($("#pe-colors").value);
    const keys = cs.map((c) => c.toLowerCase());
    $("#pe-colors-preview").innerHTML = cs.length ? cs.map((c) => `<span class="cp-item">${U.swatch(c)}${esc(c)}${U.colorHex(c) ? "" : ` <small title="Cor não reconhecida: aparece com listras">?</small>`}</span>`).join("") : "";
    $("#pe-colors-quick").innerHTML = U.COMMON_COLORS.map((c) => `<button type="button" data-color="${esc(c)}" aria-pressed="${keys.includes(c.toLowerCase())}">${U.swatch(c)}${esc(c)}</button>`).join("");
  }
  $("#pe-colors").addEventListener("input", paintColors);
  $("#pe-colors-quick").addEventListener("click", (e) => {
    const b = e.target.closest("[data-color]"); if (!b) return;
    const cs = U.parseColors($("#pe-colors").value), c = b.dataset.color;
    const i = cs.findIndex((x) => x.toLowerCase() === c.toLowerCase());
    if (i >= 0) cs.splice(i, 1); else cs.push(c);
    $("#pe-colors").value = cs.join(", ");
    paintColors();
  });
})();
