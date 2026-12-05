/* Área de embalagem: login do cliente, novo pedido com anexos e acompanhamento da produção. */
(async () => {
  const { $, $$, esc, toast } = U;
  const wa = U.renewPhone();
  $("#emb-contato").href = `https://wa.me/${wa}?text=${encodeURIComponent("Olá! Quero fazer um pedido de embalagem e preciso de acesso à Área de Embalagem.")}`;

  let me = null;
  try { me = await DB.current(); } catch { me = null; }
  if (me && me.role === "embalagem" && DB.accessStatus(me) === "ativo") return startApp(me);
  if (me && me.role === "admin") { location.replace("admin.html#embalagens"); return; }
  showLogin(me ? "Esta conta não é de embalagem. Use o login do catálogo." : "");

  /* ---------- login ---------- */
  function showLogin(msg) {
    $("#emb-login").hidden = false;
    U.passToggles();
    const show = (t, cls = "alert") => { const m = $("#emb-msg"); m.className = cls; m.textContent = t; m.hidden = !t; };
    if (msg) show(msg);
    $("#emb-forgot").onclick = async () => {
      const email = await U.ask({ title: "Esqueci minha senha", text: "Digite o e-mail do seu login. Vamos enviar um link para criar uma senha nova.", ok: "Enviar link", input: { type: "email", value: $("#emb-email").value.trim(), placeholder: "seu@email.com", inputmode: "email" } });
      if (!email) return;
      if (DB.mode !== "firebase") return show("No modo de teste não há envio de e-mail.", "alert info");
      try { await DB.sendReset(email.trim()); } catch { /* não revela se o e-mail existe */ }
      show(`Se ${email.trim()} tiver acesso, o link chega em alguns minutos. Confira o spam.`, "alert info");
    };
    $("#emb-form").onsubmit = async (e) => {
      e.preventDefault();
      const btn = $("#emb-submit"), email = $("#emb-email").value, pass = $("#emb-pass").value;
      if (!email || !pass) return show("Preencha e-mail e senha.");
      btn.disabled = true; btn.textContent = "Entrando…";
      try {
        const u = await DB.login(email, pass);
        if (u.role === "admin") { location.replace("admin.html#embalagens"); return; }
        if (u.role !== "embalagem") { await DB.logout(); throw new Error("Esta conta é do catálogo, não da área de embalagem. Entre pela página inicial."); }
        btn.textContent = "Tudo certo! ✓";
        await U.leaveTo("embalagem.html", { title: `Bem-vindo, ${String(u.name || "").split(" ")[0]}!`, sub: "Abrindo os seus projetos…", icon: "in", from: btn });
      } catch (err) {
        show(err.message); btn.disabled = false; btn.textContent = "Entrar";
        const f = $("#emb-form"); f.classList.remove("shake"); void f.offsetWidth; f.classList.add("shake");
      }
    };
  }

  /* ---------- área do cliente ---------- */
  async function startApp(user) {
    me = user;
    $("#emb-app").hidden = false;
    $("#emb-me").textContent = me.email;
    $("#emb-hello").textContent = `Olá, ${String(me.name || "").split(" ")[0]}!`;
    $("#emb-logout").onclick = (e) => U.logout(e.currentTarget, "embalagem.html?saiu=1");
    U.presence && U.presence(me);
    let projetos = [];
    async function load() {
      try { projetos = (await DB.listEmbProjetos(me)).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt)); }
      catch (e) { $("#emb-list").innerHTML = `<p class="hint">Não foi possível carregar os projetos. ${esc(e.message)}</p>`; return; }
      render();
    }
    function fileRow(p, a, expired) {
      return `<li><span class="emb-ic" aria-hidden="true">${a.link ? "🔗" : "📄"}</span><div><b>${esc(a.nome)}</b><small>${a.link ? "Link externo" : U.fmtBytes(a.tamanho)} · ${U.date(a.at)}</small></div>
        ${a.link ? `<a class="btn sm" href="${esc(a.link)}" target="_blank" rel="noopener">Abrir</a>` : expired ? `<span class="muted">expirado</span>` : `<button type="button" class="btn sm" data-dl="${esc(a.id)}">Baixar</button>`}</li>`;
    }
    function render() {
      if (!projetos.length) {
        $("#emb-list").innerHTML = `<section class="card emb-empty"><div class="emb-empty-ic" aria-hidden="true">📦</div><h2>Nenhum projeto ainda</h2><p>Faça o seu primeiro pedido: conte o que precisa e envie os arquivos da embalagem.</p><button type="button" class="btn primary" data-novo>+ Novo pedido de embalagem</button></section>`;
        return;
      }
      $("#emb-list").innerHTML = projetos.map((p) => {
        const idx = U.embStIndex(p.status), cancel = p.status === "cancelado", ate = U.embDisponivelAte(p), expired = DB.embExpirado(p);
        const meus = (p.arquivos || []).filter((a) => a.por === "cliente"), deles = (p.arquivos || []).filter((a) => a.por !== "cliente");
        const conversa = [
          ...(p.etapas || []).filter((x) => x.nota).map((x) => ({ de: "admin", t: x.nota, at: x.at, st: x.s })),
          ...(p.mensagens || []).map((x) => ({ ...x }))
        ].sort((a, b) => a.at - b.at);
        const aberto = p.status !== "concluido" && !cancel;
        return `<article class="card emb-card" data-id="${esc(p.id)}">
          <header class="emb-head">
            <div><h2>${esc(p.titulo)}</h2><small>Pedido em ${U.date(p.createdAt)}${p.quantidade ? ` · ${esc(p.quantidade)}` : ""}</small></div>
            <span class="emb-st ${cancel ? "cancel" : p.status === "concluido" ? "done" : p.status === "aprovacao" ? "attn" : ""}">${esc(U.embStLabel(p.status))}</span>
          </header>
          ${cancel ? "" : `<ol class="emb-steps" aria-label="Etapas da produção">${U.EMB_ST.map(([k, l], i) => `<li class="${i < idx ? "done" : i === idx ? "now" : ""}"><i></i><span>${esc(l)}</span></li>`).join("")}</ol>`}
          ${p.status === "aprovacao" ? `<p class="alert info emb-attn">👀 A arte está pronta para você conferir. Baixe os arquivos abaixo e responda na conversa se aprova ou se quer ajustes.</p>` : ""}
          ${ate ? `<p class="alert ${expired ? "" : "info"}">${expired ? "Os arquivos deste projeto não estão mais disponíveis (ficam 30 dias após a conclusão)." : `✅ Projeto concluído. Os arquivos ficam disponíveis para baixar até <b>${U.date(ate)}</b>.`}</p>` : ""}
          <div class="emb-cols">
            <section><h3>Sua observação</h3><p class="emb-obs">${esc(p.obs || "—")}</p>
              ${p.link ? `<p><a href="${esc(p.link)}" target="_blank" rel="noopener">🔗 Link enviado</a></p>` : ""}</section>
            <section><h3>Arquivos</h3>
              ${deles.length ? `<small class="emb-sub">Da MV Designer</small><ul class="emb-files">${deles.map((a) => fileRow(p, a, expired)).join("")}</ul>` : ""}
              <small class="emb-sub">Enviados por você</small>
              <ul class="emb-files">${meus.length ? meus.map((a) => fileRow(p, a, expired)).join("") : `<li class="muted">Nenhum arquivo enviado.</li>`}</ul>
              ${aberto ? `<label class="btn sm" style="margin-top:8px">+ Enviar mais arquivos<input type="file" multiple hidden data-more></label><p class="hint" data-prog hidden></p>` : ""}
            </section>
          </div>
          <section class="emb-chat"><h3>Conversa</h3>
            <ul>${conversa.length ? conversa.map((m) => `<li class="${m.de === "admin" ? "them" : "me"}"><b>${m.de === "admin" ? "MV Designer" : "Você"}</b>${m.st ? ` <small>· ${esc(U.embStLabel(m.st))}</small>` : ""}<p>${esc(m.t)}</p><small>${U.dateTime(m.at)}</small></li>`).join("") : `<li class="muted">Quando houver novidades da produção, elas aparecem aqui.</li>`}</ul>
            ${aberto ? `<form class="emb-say" data-say><input maxlength="600" placeholder="Escreva uma mensagem (ex.: aprovo a arte / quero trocar a cor)" aria-label="Mensagem"><button class="btn sm primary">Enviar</button></form>` : ""}
          </section>
        </article>`;
      }).join("");
    }
    $("#emb-list").addEventListener("click", async (e) => {
      if (e.target.closest("[data-novo]")) return openNovo();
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

    /** Envia vários arquivos, um por vez, mostrando o progresso. */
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
    let escolhidos = [];
    const paintFiles = () => {
      $("#emb-files-list").innerHTML = escolhidos.map((f, i) => `<li><span class="emb-ic" aria-hidden="true">📄</span><div><b>${esc(f.name)}</b><small>${U.fmtBytes(f.size)}${f.size > DB.EMB_MAX ? " · grande demais (use o link)" : ""}</small></div><button type="button" class="btn sm ghost" data-rm="${i}" aria-label="Remover ${esc(f.name)}">✕</button></li>`).join("");
    };
    const addFiles = (list) => { escolhidos = [...escolhidos, ...list]; paintFiles(); };
    function openNovo() {
      $("#emb-new-form").reset(); escolhidos = []; paintFiles(); $("#emb-prog").hidden = true; $("#emb-send").disabled = false;
      dlg.showModal(); setTimeout(() => $("#emb-t").focus(), 50);
    }
    $("#emb-novo").onclick = openNovo;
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
      if (titulo.length < 2) { $("#emb-t").focus(); return toast("Dê um nome ao projeto.", "err"); }
      if (obs.length < 3) { $("#emb-o").focus(); return toast("Escreva o que você quer na observação.", "err"); }
      if (link && !/^https?:\/\//i.test(link)) return toast("O link precisa começar com https://", "err");
      const big = escolhidos.find((f) => f.size > DB.EMB_MAX);
      if (big) return toast(`"${big.name}" tem mais de 20 MB. Remova e envie pelo link.`, "err");
      const btn = $("#emb-send"); btn.disabled = true;
      const prog = $("#emb-prog"); prog.hidden = false; prog.textContent = "Criando o pedido…";
      try {
        const id = await DB.createEmbProjeto(me, { titulo, quantidade: $("#emb-q").value.trim(), obs, link });
        const p = { id, clienteUid: me.uid };
        const arquivos = await enviarArquivos(p, escolhidos, (t) => { prog.textContent = t; });
        if (link) arquivos.push({ id: `l${Date.now().toString(36)}`, nome: "Link de arquivos", link, por: "cliente", at: Date.now() });
        if (arquivos.length) await DB.updateEmbProjeto(id, { arquivos });
        dlg.close();
        toast("Pedido enviado! A gente já recebeu e vai te responder.");
        await load();
      } catch (err) { toast(err.message, "err"); btn.disabled = false; prog.hidden = true; }
    });

    load();
  }
})();
