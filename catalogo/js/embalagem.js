/* Pedidos de Designer: cadastro grátis, login, novo pedido (embalagem, vídeo, anúncio…) e acompanhamento. */
(async () => {
  const { $, $$, esc, toast } = U;

  let me = null;
  try { me = await DB.current(); } catch { me = null; }
  if (!(window.CATALOGO_CONFIG && CATALOGO_CONFIG.pedidosDesigner) && !(me && me.role === "admin")) {
    document.body.innerHTML = `<main class="state-page"><div><h1>Pedidos de Designer</h1><p>Esta área está temporariamente fechada. Volte em breve!</p><a class="btn primary" href="index.html">Ir para o catálogo</a></div></main>`;
    return;
  }
  if (me && me.role === "embalagem" && DB.accessStatus(me) === "ativo") return startApp(me);
  if (me && me.role === "admin") { location.replace("admin.html#embalagens"); return; }
  showLogin(me ? "Esta conta é do catálogo. Para pedidos de designer, entre com outra conta ou crie uma grátis." : "");

  /* ---------- entrar / criar conta grátis ---------- */
  function showLogin(msg) {
    $("#emb-login").hidden = false;
    U.passToggles();
    const show = (sel, t, cls = "alert") => { const m = $(sel); m.className = cls; m.textContent = t; m.hidden = !t; };
    if (msg) show("#emb-msg", msg);
    const modo = (m) => {
      $$("[data-modo]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.modo === m)));
      $("#emb-form").hidden = m !== "entrar"; $("#emb-signup").hidden = m !== "criar";
      history.replaceState(null, "", m === "criar" ? "#criar" : location.pathname);
      setTimeout(() => (m === "criar" ? $("#su-name") : $("#emb-email")).focus(), 30);
    };
    $$("[data-modo]").forEach((b) => b.addEventListener("click", () => modo(b.dataset.modo)));
    $$("[data-ir]").forEach((b) => b.addEventListener("click", () => modo(b.dataset.ir)));
    if (location.hash === "#criar") modo("criar");
    $("#su-wa").addEventListener("input", (e) => { e.target.value = U.maskPhone(e.target.value); });

    $("#emb-forgot").onclick = async () => {
      const email = await U.ask({ title: "Esqueci minha senha", text: "Digite o e-mail do seu login. Vamos enviar um link para criar uma senha nova.", ok: "Enviar link", input: { type: "email", value: $("#emb-email").value.trim(), placeholder: "seu@email.com", inputmode: "email" } });
      if (!email) return;
      if (DB.mode !== "firebase") return show("#emb-msg", "No modo de teste não há envio de e-mail.", "alert info");
      try { await DB.sendReset(email.trim()); } catch { /* não revela se o e-mail existe */ }
      show("#emb-msg", `Se ${email.trim()} tiver cadastro, o link chega em alguns minutos. Confira o spam.`, "alert info");
    };
    const shake = (f) => { f.classList.remove("shake"); void f.offsetWidth; f.classList.add("shake"); };
    $("#emb-form").onsubmit = async (e) => {
      e.preventDefault();
      const btn = $("#emb-submit"), email = $("#emb-email").value, pass = $("#emb-pass").value;
      if (!email || !pass) return show("#emb-msg", "Preencha e-mail e senha.");
      btn.disabled = true; btn.textContent = "Entrando…";
      try {
        const u = await DB.login(email, pass);
        if (u.role === "admin") { location.replace("admin.html#embalagens"); return; }
        if (u.role !== "embalagem") { await DB.logout(); throw new Error("Esta conta é do catálogo, não de Pedidos de Designer. Entre pela página inicial ou crie uma conta grátis aqui."); }
        btn.textContent = "Tudo certo! ✓";
        await U.leaveTo("embalagem.html", { title: `Bem-vindo, ${String(u.name || "").split(" ")[0]}!`, sub: "Abrindo os seus pedidos…", icon: "in", from: btn });
      } catch (err) { show("#emb-msg", err.message); btn.disabled = false; btn.textContent = "Entrar"; shake($("#emb-form")); }
    };
    $("#emb-signup").onsubmit = async (e) => {
      e.preventDefault();
      const d = { name: $("#su-name").value.trim(), empresa: $("#su-emp").value.trim(), whatsapp: U.maskPhone($("#su-wa").value), email: $("#su-email").value.trim(), password: $("#su-pass").value };
      if (d.name.length < 2) { $("#su-name").focus(); return show("#su-msg", "Informe o seu nome."); }
      if (!U.validPhone(d.whatsapp)) { $("#su-wa").focus(); return show("#su-msg", "Informe o WhatsApp com DDD."); }
      if (!/^\S+@\S+\.\S+$/.test(d.email)) { $("#su-email").focus(); return show("#su-msg", "Informe um e-mail válido."); }
      if (d.password.length < 6) { $("#su-pass").focus(); return show("#su-msg", "A senha precisa ter pelo menos 6 caracteres."); }
      const btn = $("#su-submit"); btn.disabled = true; btn.textContent = "Criando a conta…";
      try {
        await DB.signupDesign(d);
        btn.textContent = "Conta criada! ✓";
        await U.leaveTo("embalagem.html", { title: `Bem-vindo, ${d.name.split(" ")[0]}!`, sub: "Sua conta está pronta. Faça o seu primeiro pedido.", icon: "in", from: btn });
      } catch (err) { show("#su-msg", err.message); btn.disabled = false; btn.textContent = "Criar minha conta"; shake($("#emb-signup")); }
    };
  }

  /* ---------- área do cliente ---------- */
  async function startApp(user) {
    me = user;
    $("#emb-app").hidden = false;
    $("#emb-me").textContent = me.email;
    $("#emb-hello").textContent = `Olá, ${String(me.name || "").split(" ")[0]}!`;
    $("#emb-logout").onclick = (e) => U.logout(e.currentTarget, "embalagem.html?saiu=1");
    let projetos = [], filtro = "andamento";
    const aguardando = (p) => p.status === "aprovacao";
    const andamento = (p) => !["concluido", "cancelado"].includes(p.status);
    async function load() {
      try { projetos = (await DB.listEmbProjetos(me)).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt)); }
      catch (e) { $("#emb-list").innerHTML = `<p class="hint">Não foi possível carregar os pedidos. ${esc(e.message)}</p>`; return; }
      if (filtro === "andamento" && !projetos.some(andamento) && projetos.length) filtro = "";
      render();
    }
    function fileRow(a, expired) {
      return `<li><span class="emb-ic" aria-hidden="true">${a.link ? "🔗" : "📄"}</span><div><b>${esc(a.nome)}</b><small>${a.link ? "Link externo" : U.fmtBytes(a.tamanho)} · ${U.date(a.at)}</small></div>
        ${a.link ? `<a class="btn sm" href="${esc(a.link)}" target="_blank" rel="noopener">Abrir</a>` : expired || a.expirado ? `<span class="muted">expirado</span>` : `<button type="button" class="btn sm" data-dl="${esc(a.id)}">Baixar</button>`}</li>`;
    }
    function render() {
      const nAnd = projetos.filter(andamento).length, nAg = projetos.filter(aguardando).length, nConc = projetos.filter((p) => p.status === "concluido").length;
      $("#emb-sum").hidden = $("#emb-filtro").hidden = !projetos.length;
      $("#emb-sum").innerHTML = `
        <div><small>Em andamento</small><b>${nAnd}</b></div>
        <div class="${nAg ? "attn" : ""}"><small>Aguardando você</small><b>${nAg}</b>${nAg ? `<span>tem arte para aprovar</span>` : ""}</div>
        <div class="ok"><small>Concluídos</small><b>${nConc}</b></div>`;
      $("#emb-filtro").innerHTML = [["andamento", "Em andamento", nAnd], ["aprovacao", "Aguardando você", nAg], ["concluido", "Concluídos", nConc], ["", "Todos", projetos.length]]
        .map(([k, l, n]) => `<button type="button" data-f="${k}" aria-pressed="${filtro === k}">${l} <b>${n}</b></button>`).join("");
      if (!projetos.length) {
        $("#emb-list").innerHTML = `<section class="card emb-empty"><div class="emb-empty-ic" aria-hidden="true">🎨</div><h2>Faça o seu primeiro pedido</h2>
          <p>Embalagem, vídeo, anúncio, posts, logo ou catálogo. Conte o que você precisa e envie os arquivos. Você acompanha cada etapa por aqui.</p>
          <div class="tipo-mini">${U.DESIGN_TIPOS.slice(0, 6).map(([k, l, ic]) => `<button type="button" data-novo="${k}"><span aria-hidden="true">${ic}</span>${esc(l)}</button>`).join("")}</div></section>`;
        return;
      }
      const list = projetos.filter((p) => (filtro === "andamento" ? andamento(p) : filtro ? p.status === filtro : true));
      $("#emb-list").innerHTML = list.length ? list.map((p) => {
        const [, tipoNome, tipoIc] = U.designTipo(p.tipo);
        const idx = U.embStIndex(p.status), cancel = p.status === "cancelado", ate = U.embDisponivelAte(p), expired = DB.embExpirado(p);
        const pct = cancel ? 0 : Math.round((idx / (U.EMB_ST.length - 1)) * 100);
        const meus = (p.arquivos || []).filter((a) => a.por === "cliente"), deles = (p.arquivos || []).filter((a) => a.por !== "cliente");
        const conversa = [...(p.etapas || []).filter((x) => x.nota).map((x) => ({ de: "admin", t: x.nota, at: x.at, st: x.s })), ...(p.mensagens || [])].sort((a, b) => a.at - b.at);
        const ultimo = [...(p.etapas || [])].reverse()[0];
        const aberto = andamento(p);
        return `<article class="card emb-card" data-id="${esc(p.id)}">
          <header class="emb-head">
            <div><span class="tipo-chip"><span aria-hidden="true">${tipoIc}</span>${esc(tipoNome)}</span><h2>${esc(p.titulo)}</h2>
              <small>Pedido em ${U.date(p.createdAt)}${p.quantidade ? ` · ${esc(p.quantidade)}` : ""}${p.prazo ? ` · para ${U.date(new Date(p.prazo + "T12:00").getTime())}` : ""}</small></div>
            <span class="emb-st ${cancel ? "cancel" : p.status === "concluido" ? "done" : aguardando(p) ? "attn" : ""}">${esc(U.embStLabel(p.status))}</span>
          </header>
          ${cancel ? "" : `<div class="emb-prog" aria-label="Andamento ${pct}%"><div class="emb-prog-top"><b>Andamento do pedido</b><span>Etapa ${idx + 1} de ${U.EMB_ST.length} · ${pct}%</span></div><div class="emb-prog-bar"><i style="width:${Math.max(4, pct)}%"></i></div>
            ${ultimo ? `<small>Atualizado em ${U.dateTime(ultimo.at)}</small>` : ""}</div>
          <ol class="emb-steps" aria-label="Etapas">${U.EMB_ST.map(([k, l], i) => `<li class="${i < idx ? "done" : i === idx ? "now" : ""}"><i></i><span>${esc(l)}</span></li>`).join("")}</ol>`}
          ${aguardando(p) ? `<p class="alert info emb-attn">👀 Está pronto para você conferir. Baixe os arquivos abaixo e responda na conversa se aprova ou se quer ajustes.</p>` : ""}
          ${ate ? `<p class="alert ${expired ? "" : "info"}">${expired ? "Os arquivos deste pedido não estão mais disponíveis (ficam 30 dias após a conclusão)." : `✅ Pedido concluído. Os arquivos ficam disponíveis para baixar até <b>${U.date(ate)}</b>.`}</p>` : ""}
          <details class="emb-more" ${aguardando(p) || p === list[0] ? "open" : ""}><summary>Detalhes, arquivos e conversa</summary>
          <div class="emb-cols">
            <section><h3>Sua observação</h3><p class="emb-obs">${esc(p.obs || "—")}</p></section>
            <section><h3>Arquivos</h3>
              ${deles.length ? `<small class="emb-sub">Da MV Designer</small><ul class="emb-files">${deles.map((a) => fileRow(a, expired)).join("")}</ul>` : ""}
              <small class="emb-sub">Enviados por você</small>
              <ul class="emb-files">${meus.length ? meus.map((a) => fileRow(a, expired)).join("") : `<li class="muted">Nenhum arquivo enviado.</li>`}</ul>
              ${aberto ? `<label class="btn sm" style="margin-top:8px">+ Enviar mais arquivos<input type="file" multiple hidden data-more></label><p class="hint" data-prog hidden></p>` : ""}
            </section>
          </div>
          <section class="emb-chat"><h3>Conversa</h3>
            <ul>${conversa.length ? conversa.map((m) => `<li class="${m.de === "admin" ? "them" : "me"}"><b>${m.de === "admin" ? "MV Designer" : "Você"}</b>${m.st ? ` <small>· ${esc(U.embStLabel(m.st))}</small>` : ""}<p>${esc(m.t)}</p><small>${U.dateTime(m.at)}</small></li>`).join("") : `<li class="muted">Quando houver novidades, elas aparecem aqui.</li>`}</ul>
            ${aberto ? `<form class="emb-say" data-say><input maxlength="600" placeholder="Escreva uma mensagem (ex.: aprovo / quero trocar a cor)" aria-label="Mensagem"><button class="btn sm primary">Enviar</button></form>` : ""}
          </section>
          </details>
        </article>`;
      }).join("") : `<p class="hint">Nenhum pedido neste filtro.</p>`;
    }
    $("#emb-filtro").addEventListener("click", (e) => { const b = e.target.closest("[data-f]"); if (b) { filtro = b.dataset.f; render(); } });
    $("#emb-list").addEventListener("click", async (e) => {
      const nv = e.target.closest("[data-novo]"); if (nv) return openNovo(nv.dataset.novo);
      const dl = e.target.closest("[data-dl]");
      if (dl) {
        const p = projetos.find((x) => x.id === dl.closest("[data-id]").dataset.id);
        const a = p && (p.arquivos || []).find((x) => x.id === dl.dataset.dl);
        if (!a) return;
        dl.disabled = true; dl.textContent = "Baixando…";
        try { await U.embDownload(a); } catch (err) { toast(err.message, "err"); }
        dl.disabled = false; dl.textContent = "Baixar";
      }
    });
    $("#emb-list").addEventListener("change", async (e) => {
      const inp = e.target.closest("[data-more]"); if (!inp || !inp.files.length) return;
      const card = inp.closest("[data-id]"), p = projetos.find((x) => x.id === card.dataset.id), prog = card.querySelector("[data-prog]");
      prog.hidden = false;
      try {
        const novos = await enviarArquivos(p, [...inp.files], (t) => { prog.textContent = t; });
        await DB.updateEmbProjeto(p.id, { arquivos: [...(p.arquivos || []), ...novos] });
        toast(`${novos.length} ${novos.length === 1 ? "arquivo enviado" : "arquivos enviados"}.`);
        await load();
      } catch (err) { toast(err.message, "err"); prog.hidden = true; }
    });
    $("#emb-list").addEventListener("submit", async (e) => {
      const f = e.target.closest("[data-say]"); if (!f) return;
      e.preventDefault();
      const t = f.querySelector("input").value.trim(); if (!t) return;
      const p = projetos.find((x) => x.id === f.closest("[data-id]").dataset.id);
      try { await DB.updateEmbProjeto(p.id, { mensagens: [...(p.mensagens || []), { de: "cliente", t, at: Date.now() }].slice(-100) }); toast("Mensagem enviada."); await load(); }
      catch (err) { toast(err.message, "err"); }
    });
    async function enviarArquivos(p, files, onText) {
      const out = [];
      for (const [i, f] of files.entries()) {
        onText(`Enviando ${i + 1} de ${files.length}: ${f.name}…`);
        out.push(await DB.uploadEmbArquivo(p, f, "cliente", (r) => onText(`Enviando ${i + 1} de ${files.length}: ${f.name} (${Math.round(r * 100)}%)`)));
      }
      return out;
    }

    /* ---------- novo pedido ---------- */
    const dlg = $("#dlg-emb");
    let escolhidos = [], tipo = "embalagem";
    $("#emb-tipo").innerHTML = U.DESIGN_TIPOS.map(([k, l, ic]) => `<button type="button" data-tipo="${k}" aria-pressed="false"><span aria-hidden="true">${ic}</span>${esc(l)}</button>`).join("");
    function setTipo(k) {
      tipo = k; const [, nome, , label, ex] = U.designTipo(k);
      $$("#emb-tipo [data-tipo]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tipo === k)));
      $("#emb-q-label").textContent = `${label} (opcional)`; $("#emb-q").placeholder = ex;
      $("#emb-t").placeholder = { embalagem: "Ex.: Caixa da garrafa térmica 1L", video: "Ex.: Vídeo de lançamento da coleção", anuncio: "Ex.: Anúncio da promoção de Natal", redes: "Ex.: Posts de dezembro", logo: "Ex.: Logo da Doce Mel", catalogo: "Ex.: Catálogo 2027" }[k] || `Ex.: ${nome}`;
    }
    $("#emb-tipo").addEventListener("click", (e) => { const b = e.target.closest("[data-tipo]"); if (b) setTipo(b.dataset.tipo); });
    const paintFiles = () => {
      $("#emb-files-list").innerHTML = escolhidos.map((f, i) => `<li><span class="emb-ic" aria-hidden="true">📄</span><div><b>${esc(f.name)}</b><small>${U.fmtBytes(f.size)}${f.size > DB.EMB_MAX ? " · grande demais (use o link)" : ""}</small></div><button type="button" class="btn sm ghost" data-rm="${i}" aria-label="Remover ${esc(f.name)}">✕</button></li>`).join("");
    };
    const addFiles = (list) => { escolhidos = [...escolhidos, ...list]; paintFiles(); };
    function openNovo(t) {
      $("#emb-new-form").reset(); escolhidos = []; paintFiles(); $("#emb-prog").hidden = true; $("#emb-send").disabled = false;
      setTipo(typeof t === "string" ? t : "embalagem");
      dlg.showModal(); setTimeout(() => $("#emb-t").focus(), 50);
    }
    $("#emb-novo").onclick = () => openNovo();
    $("#emb-new-close").onclick = $("#emb-new-cancel").onclick = () => dlg.close();
    $("#emb-files").onchange = (e) => { addFiles([...e.target.files]); e.target.value = ""; };
    $("#emb-files-list").onclick = (e) => { const b = e.target.closest("[data-rm]"); if (b) { escolhidos.splice(Number(b.dataset.rm), 1); paintFiles(); } };
    const drop = $("#emb-drop");
    ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
    drop.addEventListener("drop", (e) => addFiles([...(e.dataTransfer.files || [])]));
    $("#emb-new-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const titulo = $("#emb-t").value.trim(), obs = $("#emb-o").value.trim(), link = $("#emb-l").value.trim();
      if (titulo.length < 2) { $("#emb-t").focus(); return toast("Dê um nome ao pedido.", "err"); }
      if (obs.length < 3) { $("#emb-o").focus(); return toast("Escreva o que você quer na observação.", "err"); }
      if (link && !/^https?:\/\//i.test(link)) return toast("O link precisa começar com https://", "err");
      const big = escolhidos.find((f) => f.size > DB.EMB_MAX);
      if (big) return toast(`"${big.name}" tem mais de 20 MB. Remova e envie pelo link.`, "err");
      const btn = $("#emb-send"); btn.disabled = true;
      const prog = $("#emb-prog"); prog.hidden = false; prog.textContent = "Criando o pedido…";
      try {
        const id = await DB.createEmbProjeto(me, { tipo, titulo, quantidade: $("#emb-q").value.trim(), prazo: $("#emb-prazo").value || "", obs, link });
        const arquivos = await enviarArquivos({ id, clienteUid: me.uid }, escolhidos, (t) => { prog.textContent = t; });
        if (link) arquivos.push({ id: `l${Date.now().toString(36)}`, nome: "Link de arquivos", link, por: "cliente", at: Date.now() });
        if (arquivos.length) await DB.updateEmbProjeto(id, { arquivos });
        dlg.close(); filtro = "andamento";
        toast("Pedido enviado! Acompanhe o andamento por aqui.");
        await load();
      } catch (err) { toast(err.message, "err"); btn.disabled = false; prog.hidden = true; }
    });

    load();
  }
})();
