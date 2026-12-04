(async () => {
  const { $, $$, esc } = U;
  const slug = new URLSearchParams(location.search).get("loja") || "";
  const PAGE = 40;

  const fail = (msg) => {
    $("#loading").hidden = true; $("#unavailable").hidden = false;
    if (msg) $("#unavailable-msg").textContent = msg;
  };
  if (!slug) return fail("Endereço do catálogo incompleto. Confira o link recebido.");

  let cat;
  try { cat = await DB.getCatalogBySlug(slug); } catch { return fail("Não foi possível carregar o catálogo. Tente novamente."); }
  if (!cat) return fail("Catálogo não encontrado. Confira o link recebido.");
  if (DB.accessStatus(cat) !== "ativo") return fail("Este catálogo está temporariamente fora do ar.");

  if (cat.hub) { location.replace(`representante.html?r=${encodeURIComponent(slug)}`); return; } // vitrine do representante
  const store = cat.store || {};
  let products = (cat.products || []).filter((p) => p.code);

  /* ---------- quem está vendo: preços só para loja, vendedores e representantes ---------- */
  let viewer = null;
  try { viewer = await DB.current(); } catch { viewer = null; }
  const viewerLabel = () => (viewer && viewer.conta === "representante" ? "Representante" : (viewer && DB.ROLE_LABEL[viewer.role]) || "");
  const isStaff = !!viewer && (viewer.role === "admin" || (viewer.slug === slug && ["user", ...DB.TEAM].includes(viewer.role)) || (viewer.role === "user" && cat.uid === viewer.uid));
  if (viewer) U.presence(viewer);
  // Modo apresentação: a equipe mostra os produtos ao cliente sem nenhum preço na tela
  const presentation = new URLSearchParams(location.search).get("apresentacao") === "1";
  const pageUrl = (extra) => `${location.origin}${location.pathname}?loja=${encodeURIComponent(slug)}${extra || ""}`;
  let prices = null;
  if (isStaff && !presentation) { try { prices = await DB.getPrices(slug); } catch { prices = null; } }
  let descMax = 0;
  if (prices) { try { const aj = await DB.getAjustes(slug); descMax = Math.min(100, Math.max(0, Number(aj && aj.descontoMax) || 0)); } catch { descMax = 0; } }
  const canSee = !!prices; // equipe logada (orçamento, preços completos)
  // a loja pode escolher mostrar os preços para todos os clientes (nunca no modo apresentação)
  const pubPrices = !canSee && !presentation && store.mostrarPrecos && store.precosPublicos ? store.precosPublicos : null;
  const showPrices = canSee || !!pubPrices;
  if (canSee) products = products.map((p) => ({ ...p, ...(prices[String(p.code)] || {}) }));
  else if (pubPrices) products = products.map((p) => { const x = pubPrices[String(p.code)]; return x ? { ...p, price: x.p ?? null, promoPrice: x.q ?? null } : p; });
  document.body.classList.toggle("staff", canSee);
  if (isStaff) {
    $("#staff-bar").hidden = false;
    if (!presentation && viewer.role !== "admin") U.showAviso($("#aviso-banner"), viewer);
    $("#staff-who").textContent = `${viewerLabel() || ""}: ${viewer.name}`;
    $("#staff-msg").textContent = presentation ? "Modo apresentação: é assim que o cliente vê (sem preços)."
      : !canSee ? "Não foi possível carregar os preços."
      : store.mostrarPrecos ? "Os preços estão visíveis para todos os clientes." : "Só você vê os preços. O link enviado ao cliente abre sem preços.";
    const mode = $("#staff-mode");
    mode.hidden = false;
    mode.textContent = presentation ? "Mostrar preços" : "Ver como o cliente";
    mode.href = presentation ? pageUrl() : pageUrl("&apresentacao=1");
    $("#staff-copy").hidden = false;
    $("#staff-rv").hidden = false; $("#staff-rv").href = `revista.html?loja=${encodeURIComponent(slug)}${presentation ? "&apresentacao=1" : ""}`;
    if (store.mostrarPrecos) $("#staff-copy").textContent = "Copiar link do catálogo";
    $("#staff-copy").onclick = async () => {
      const link = pageUrl();
      try { await navigator.clipboard.writeText(link); U.toast(store.mostrarPrecos ? "Link copiado. Os clientes veem os preços." : "Link copiado. O cliente abre o catálogo SEM preços. Você vê os preços porque está logado(a)."); }
      catch { prompt("Copie o link para clientes (sem preços):", link); }
    };
    // envia o link pelo WhatsApp: quem abre não está logado, então não vê preço
    const wa = $("#staff-wa"); wa.hidden = false;
    wa.href = `https://wa.me/?text=${encodeURIComponent(`Olá! Confira nosso catálogo${store.name ? " *" + store.name + "*" : ""}: ${pageUrl()}`)}`;
    wa.title = "O cliente abre o catálogo sem preços";
    $("#staff-logout").onclick = (e) => U.logout(e.currentTarget, "reload");
    if (viewer.role === "user" || viewer.role === "admin") {
      $("#staff-panel").hidden = false;
      $("#staff-panel").href = viewer.role === "admin" ? "admin.html" : viewer.slug !== slug ? `painel.html?f=${encodeURIComponent(slug)}` : "painel.html";
    }
  } else {
    $("#staff-login").hidden = false;
  }
  const byCode = new Map(products.map((p) => [String(p.code), p]));

  /* ---------- estatísticas de procura (para o painel "Mais procurados" da loja) ----------
     Junta os eventos na memória e grava de uma vez (a cada 15 s e ao sair), para gastar pouco do banco.
     A equipe logada não conta como visitante; só os pedidos/orçamentos dela entram. */
  const statKey = (v) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
  const codeKey = (c) => String(c).replace(/[.\/\[\]*`~#$]/g, "_").slice(0, 60);
  let stat = { visits: 0, v: {}, c: {}, o: {}, s: {}, sz: {}, cat: {} }, statDirty = false;
  function track(kind, key, n = 1, always = false) {
    if (isStaff && !always) return;
    if (kind === "visits") stat.visits += n;
    else { if (!key) return; stat[kind][key] = (stat[kind][key] || 0) + n; }
    statDirty = true;
  }
  async function flushStats() {
    if (!statDirty) return;
    const delta = stat; stat = { visits: 0, v: {}, c: {}, o: {}, s: {}, sz: {}, cat: {} }; statDirty = false;
    try { await DB.track(slug, delta); } catch { /* estatística nunca atrapalha a venda */ }
  }
  setInterval(flushStats, 15000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushStats(); });
  addEventListener("pagehide", flushStats);
  // uma visita por pessoa por dia
  try {
    const vk = `cat_visit_${slug}_${new Date().toDateString()}`;
    if (!localStorage.getItem(vk)) { localStorage.setItem(vk, "1"); track("visits"); }
  } catch { track("visits"); }

  /* pedido por caixa: o carrinho guarda unidades; produtos com CX andam de caixa em caixa */
  const boxOf = (code) => (byCode.get(String(code)) || {}).boxQty || 0;
  const stepOf = (code) => boxOf(code) || 1;
  const boxesTxt = (code, n) => {
    const b = boxOf(code); if (!b) return "";
    const cx = Math.floor(n / b), rest = n % b;
    return rest ? `${cx ? cx + " cx + " : ""}${rest} un` : `${cx} cx`;
  };
  /** "24 un (2 cx)" para produto com caixa; "3x" para os outros. */
  const qtyTxt = (code, n) => (boxOf(code) ? `${boxesTxt(code, n)} (${n} un)` : `${n} cx`);
  /** Quantas caixas mostrar no campo de quantidade. */
  const boxesOf = (code, n) => (boxOf(code) ? Math.max(1, Math.round(n / boxOf(code))) : n);
  document.title = store.name || "Catálogo";
  if (store.accent) document.documentElement.style.setProperty("--accent", store.accent);
  // logo da loja: ícone da aba do navegador e selo no topo do catálogo
  if (store.logo) {
    U.setFavicon(store.logo);
    const lg = $("#store-logo"); lg.src = store.logo; lg.alt = `Logo ${store.name || ""}`; lg.hidden = false;
  }

  /* ---------- capa ---------- */
  const hero = $("#hero");
  if (store.cover) hero.style.backgroundImage = `url("${store.cover}")`; else hero.classList.add("no-cover");
  // barra do navegador no celular com a cor do topo da página (capa escura ou cor da loja)
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", store.cover ? "#151515" : getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#ffffff");
  $("#store-name").textContent = store.name || "Catálogo";
  $("#foot-name").textContent = store.name || "";
  $("#store-about").textContent = store.about || "";
  const minimo = U.minimoAtivo(store.minimo) ? store.minimo : null;
  if (minimo && minimo.topo !== false) {
    $("#min-chip").hidden = false;
    $("#min-chip").textContent = "🧾 " + U.minimoTxt(minimo) + (U.retiradaAtiva(minimo) ? ` · Retirada em mãos: ${U.retiradaMin(minimo).valor > 0 ? U.minimoQtd(U.retiradaMin(minimo), U.retiradaMin(minimo).valor) : "sem mínimo"}` : "");
  }
  // forma de recebimento (entrega ou retirada em mãos) — muda o pedido mínimo
  var receb = "entrega";
  try { if (localStorage.getItem("cat_receb_" + slug) === "retirada") receb = "retirada"; } catch { /* ignore */ }
  const minAtual = () => (minimo ? U.minimoPara(minimo, receb) : null);
  const recebTxt = () => (U.retiradaAtiva(minimo) ? (receb === "retirada" ? "🏪 Retirada em mãos" : "🚚 Entrega") : "");
  /** Observação que vai na mensagem e no PDF: forma de recebimento + o que o cliente escreveu. */
  /** Linhas para a mensagem do WhatsApp: recebimento em destaque e a observação do cliente. */
  const msgObs = () => [recebTxt() && `*Recebimento:* ${recebTxt()}`, $("#c-obs").value.trim() && `Obs.: ${$("#c-obs").value.trim()}`].filter(Boolean).join("\n");
  const obsFull = () => [recebTxt() && `Recebimento: ${recebTxt().replace(/^\S+\s/, "")}`, $("#c-obs").value.trim()].filter(Boolean).join("\n");
  const intl = (n) => { n = String(n || "").replace(/\D/g, ""); return n ? (n.length <= 11 ? "55" + n : n) : ""; };
  const sellers = [...(store.team || []), ...(store.sellers || [])].map((s) => ({ name: s.name || "Vendedor", wa: intl(s.whatsapp) })).filter((s) => s.wa);
  const wa = intl(store.whatsapp) || (sellers[0] && sellers[0].wa) || "";
  // WhatsApp de quem monta o orçamento: o do próprio vendedor/representante (ou o da loja, para o dono)
  let myWa = !canSee ? "" : intl(viewer.whatsapp) || (viewer.role === "user" ? intl(store.whatsapp) : "");
  const fmtPhone = (n) => n.replace(/^55/, "").replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");
  const waLink = (text, num = wa) => `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
  $("#hero-links").innerHTML =
    (wa ? `<a href="${waLink("Olá! Vi o catálogo e gostaria de fazer um pedido.")}" target="_blank" rel="noopener">WhatsApp</a>` : "") +
    (store.instagram ? `<a href="https://instagram.com/${encodeURIComponent(store.instagram)}" target="_blank" rel="noopener">@${esc(store.instagram)}</a>` : "") +
    `<a href="revista.html?loja=${encodeURIComponent(slug)}${presentation ? "&apresentacao=1" : ""}">📖 Catálogo em revista</a>`;
  if (wa) { const f = $("#wa-float"); f.hidden = false; f.href = waLink("Olá! Vi o catálogo e tenho uma dúvida."); }

  /* ---------- preço ---------- */
  const unitPrice = (p) => (!showPrices ? null : U.discount(p) ? p.promoPrice : p.price ?? p.promoPrice ?? null);
  const isPromo = (p) => (showPrices ? U.discount(p) > 0 || !!p.tagPromo : !!p.promo);
  const isNew = (p) => !!p.isNew;
  const priceHtml = (p, id = "") => {
    const off = U.discount(p), attr = id ? ` id="${id}"` : "";
    if (!showPrices) return `<div class="price"${attr}><span class="ask">Preço sob consulta</span></div>`;
    const v = unitPrice(p), bq = Number(p.boxQty) || 0;
    const un = bq ? `<span class="per">/un</span>` : "";
    const cx = bq && v != null ? `<span class="boxprice">Caixa c/ ${bq} un: <b>${U.money(v * bq)}</b></span>` : "";
    if (off) return `<div class="price"${attr}><span class="old">${U.money(p.price)}</span><span class="now promo">${U.money(p.promoPrice)}${un}</span>${cx}</div>`;
    return `<div class="price"${attr}>${v != null ? `<span class="now">${U.money(v)}${un}</span>${cx}` : `<span class="code">Consulte</span>`}</div>`;
  };
  const tag = (p) => {
    if (!isPromo(p)) return "";
    const off = U.discount(p);
    return off ? `<span class="promo-tag"><small>PROMO</small>-${off}%</span>` : `<span class="promo-tag only">PROMO</span>`;
  };

  /* ---------- card ---------- */
  const card = (p) => `
    <article class="item${isPromo(p) ? " is-promo" : ""}${isNew(p) ? " is-new" : ""}">
      ${tag(p)}${isNew(p) ? `<span class="new-tag" aria-label="Novidade">NOVO</span>` : ""}
      <button class="open" data-code="${esc(p.code)}" aria-label="Ver detalhes de ${esc(p.name || p.code)}">
        ${U.imgTag(p, 500, "ph")}
        <div class="body"><span class="code-row"><span class="code">Cód. ${esc(p.code)}</span>${U.boxBadge(p)}</span><span class="name">${esc(p.name || "Produto")}</span>${U.colorDots(p, 6)}${priceHtml(p)}</div>
      </button>
      <div class="buy" data-buy="${esc(p.code)}">${buyInner(String(p.code))}</div>
    </article>`;
  /** Botão do cartão: "+ Adicionar" ou o seletor − qtd + quando o item já está no carrinho. */
  function buyInner(code) {
    const n = cart && cart[code];
    return n
      ? `<div class="stepper" role="group" aria-label="Quantidade no carrinho"><button type="button" data-dec="${esc(code)}" aria-label="${boxOf(code) ? "Tirar uma caixa" : "Tirar um"}">−</button><span>${boxOf(code) ? `<b>${boxesTxt(code, n)}</b> · ${n} un` : `<b>${n} cx</b> no carrinho`}</span><button type="button" data-inc="${esc(code)}" aria-label="${boxOf(code) ? "Colocar mais uma caixa" : "Colocar mais um"}">+</button></div>`
      : `<button class="add" data-add="${esc(code)}">${boxOf(code) ? `+ Adicionar caixa` : "+ Adicionar"}</button>`;
  }
  const refreshBuy = () => $$("[data-buy]").forEach((el) => { el.innerHTML = buyInner(el.dataset.buy); });

  /* Selos PROMO e NOVO animam poucas vezes, só quando o produto aparece na tela
     (antes pulsavam sem parar em todos os cards, pesando no celular). */
  const seenIO = "IntersectionObserver" in window
    ? new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("seen"); seenIO.unobserve(e.target); }
    }), { threshold: 0.4 })
    : null;
  const watchCards = (els) => els.forEach((el) => {
    if (el.matches(".item.is-promo, .item.is-new")) seenIO ? seenIO.observe(el) : el.classList.add("seen");
  });
  const fillCards = (root, list) => {
    if (seenIO) root.querySelectorAll(".item").forEach((el) => seenIO.unobserve(el));
    root.innerHTML = list.map(card).join("");
    watchCards([...root.children]);
  };
  /** Acrescenta cards no fim, sem redesenhar os que já estão na tela (as fotos não piscam). Devolve os novos. */
  const appendCards = (root, list) => {
    const t = document.createElement("template");
    t.innerHTML = list.map(card).join("");
    const added = [...t.content.children];
    root.append(t.content);
    watchCards(added);
    return added;
  };

  /* ---------- promoções ---------- */
  const promos = products.filter(isPromo);
  const news = products.filter(isNew);
  if (promos.length) { $("#promo-section").hidden = false; fillCards($("#promo-row"), promos); }
  if (news.length) { $("#new-section").hidden = false; fillCards($("#new-row"), news); }

  /* ---------- categorias ---------- */
  const cats = [...new Set(products.map((p) => p.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  let activeCat = "", shown = PAGE;
  const chips = $("#chips");
  chips.innerHTML = ["", ...cats].map((c) => `<button aria-pressed="${c === "" ? "true" : "false"}" data-cat="${esc(c)}">${c ? esc(c) : "Todos"}</button>`).join("");
  if (!cats.length) { chips.hidden = true; $("#tab-categorias").hidden = true; }

  $("#cat-grid").innerHTML = cats.map((c) => {
    const items = products.filter((p) => p.category === c);
    const withImg = items.find((p) => p.images?.length || p.imageUrl) || items[0];
    const promo = items.filter(isPromo).length;
    return `<button class="cat-card" data-cat="${esc(c)}">
      ${U.imgTag(withImg, 400, "cat-img")}
      <span class="cat-info"><b>${esc(c)}</b><small>${items.length} ${items.length === 1 ? "produto" : "produtos"}${promo ? ` · <em>${promo} em promoção</em>` : ""}</small></span>
    </button>`;
  }).join("");

  function setCategory(c) {
    if (c) track("cat", statKey(c));
    activeCat = c; shown = PAGE;
    $$("#chips button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.cat === c)));
    $("#all-label").textContent = c || "Produtos";
    render();
  }
  chips.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setCategory(b.dataset.cat); });
  $("#cat-grid").addEventListener("click", (e) => {
    const b = e.target.closest(".cat-card"); if (!b) return;
    setCategory(b.dataset.cat); showView("produtos");
    $("#all-title").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  /* ---------- abas ---------- */
  function showView(v) {
    $$(".tabs [role=tab]").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.view === v)));
    $("#view-produtos").hidden = v !== "produtos";
    $("#view-categorias").hidden = v !== "categorias";
    $(".chips-wrap").hidden = v !== "produtos";
    if (v !== "produtos") { panel.hidden = true; toggle.setAttribute("aria-expanded", "false"); }
  }
  $(".tabs").addEventListener("click", (e) => { const t = e.target.closest("[role=tab]"); if (t) showView(t.dataset.view); });

  /* ---------- busca e lista ---------- */
  const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  let searchTimer;
  $("#q").addEventListener("input", () => {
    shown = PAGE; showView("produtos"); render();
    // registra a busca quando a pessoa para de digitar (e se não achou nada)
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const term = statKey($("#q").value);
      if (term.length < 3) return;
      track("s", term);
      if (!$("#empty").hidden) track("sz", term);
    }, 1400);
  });

  /* ---------- filtro de preço ---------- */
  const priced = products.map(unitPrice).filter((v) => v != null);
  const pf = { min: null, max: null, sort: "", promo: false, news: false };
  const panel = $("#price-panel"), toggle = $("#filter-toggle");
  toggle.onclick = () => {
    const open = panel.hidden;
    panel.hidden = !open; toggle.setAttribute("aria-expanded", String(open));
  };
  if (!promos.length) $(".pp-check").hidden = true;

  // Faixas automáticas a partir dos preços do catálogo
  const STEPS = [10, 20, 30, 50, 100, 150, 200, 300, 500, 1000, 2000, 5000, 10000];
  let ranges = [];
  if (priced.length > 1) {
    const lo = Math.min(...priced), hi = Math.max(...priced);
    const inside = STEPS.filter((s) => s > lo && s < hi);
    const pick = inside.length <= 3 ? inside : [0.25, 0.5, 0.75].map((f) => inside[Math.round(f * (inside.length - 1))]);
    const bounds = [...new Set(pick)];
    ranges = bounds.map((b, i) => [i ? bounds[i - 1] : null, b]).concat(bounds.length ? [[bounds[bounds.length - 1], null]] : []);
    ranges = ranges.filter(([a, b]) => priced.some((v) => (a == null || v >= a) && (b == null || v <= b)));
  }
  const rangeLabel = ([a, b]) => (a == null ? `Até ${U.money(b)}` : b == null ? `Acima de ${U.money(a)}` : `${U.money(a)} a ${U.money(b)}`);
  $("#pp-ranges").innerHTML = ranges.map((r, i) => `<button type="button" aria-pressed="false" data-range="${i}">${rangeLabel(r).replace(/,00/g, "")}</button>`).join("");
  if (!ranges.length) $("#pp-ranges").hidden = true;
  if (!priced.length) {
    // Sem preços visíveis: o filtro fica só com promoções e ordem por nome
    $("#pp-price-group").hidden = true;
    $$("#pp-sort option[data-price]").forEach((o) => { o.disabled = true; o.hidden = true; });
  }

  const fmtInput = (v) => (v == null ? "" : String(v).replace(".", ","));
  function syncRangeButtons() {
    $$("#pp-ranges [data-range]").forEach((b) => {
      const [a, c] = ranges[b.dataset.range];
      b.setAttribute("aria-pressed", String(a === pf.min && c === pf.max));
    });
  }
  function applyFilters() {
    const n = (pf.min != null || pf.max != null ? 1 : 0) + (pf.sort ? 1 : 0) + (pf.promo ? 1 : 0) + (pf.news ? 1 : 0);
    $("#filter-count").textContent = n; $("#filter-count").hidden = !n;
    toggle.classList.toggle("on", !!n);
    syncRangeButtons(); shown = PAGE; render();
  }
  $("#pp-ranges").addEventListener("click", (e) => {
    const b = e.target.closest("[data-range]"); if (!b) return;
    const [a, c] = ranges[b.dataset.range];
    const same = a === pf.min && c === pf.max;
    pf.min = same ? null : a; pf.max = same ? null : c;
    $("#pp-min").value = fmtInput(pf.min); $("#pp-max").value = fmtInput(pf.max);
    applyFilters();
  });
  ["#pp-min", "#pp-max"].forEach((s) => $(s).addEventListener("input", () => {
    pf.min = U.parseMoney($("#pp-min").value); pf.max = U.parseMoney($("#pp-max").value);
    applyFilters();
  }));
  $("#pp-sort").onchange = (e) => { pf.sort = e.target.value; applyFilters(); };
  $("#pp-promo").onchange = (e) => { pf.promo = e.target.checked; applyFilters(); };
  $("#pp-new").onchange = (e) => { pf.news = e.target.checked; applyFilters(); };
  if (!news.length) $("#pp-new-label").hidden = true;
  $("#pp-clear").onclick = () => {
    Object.assign(pf, { min: null, max: null, sort: "", promo: false, news: false });
    $("#pp-min").value = ""; $("#pp-max").value = ""; $("#pp-sort").value = ""; $("#pp-promo").checked = false; $("#pp-new").checked = false;
    applyFilters();
  };

  function render() {
    const q = norm($("#q").value.trim());
    const lo = pf.min, hi = pf.max;
    const list = products.filter((p) => {
      if (activeCat && p.category !== activeCat) return false;
      if (q && !(norm(p.code).includes(q) || norm(p.name).includes(q) || norm(p.description).includes(q))) return false;
      if (pf.promo && !isPromo(p)) return false;
      if (pf.news && !isNew(p)) return false;
      if (lo != null || hi != null) {
        const v = unitPrice(p);
        if (v == null || (lo != null && v < lo) || (hi != null && v > hi)) return false;
      }
      return true;
    });
    const price = (p) => unitPrice(p) ?? Infinity;
    if (pf.sort === "asc") list.sort((a, b) => price(a) - price(b));
    if (pf.sort === "desc") list.sort((a, b) => (unitPrice(b) ?? -1) - (unitPrice(a) ?? -1));
    if (pf.sort === "off") list.sort((a, b) => U.discount(b) - U.discount(a));
    if (pf.sort === "name") list.sort((a, b) => String(a.name).localeCompare(String(b.name), "pt-BR"));
    const filtering = lo != null || hi != null || pf.promo || pf.news;
    $("#promo-section").hidden = !promos.length || !!activeCat || filtering || !!q;
    $("#new-section").hidden = !news.length || !!activeCat || filtering || !!q;
    lastList = list;
    fillCards($("#grid"), list.slice(0, shown));
    $("#count").textContent = `${list.length} ${list.length === 1 ? "item" : "itens"}`;
    $("#empty").hidden = list.length > 0;
    $("#empty-clear").hidden = !(q || activeCat || pf.min != null || pf.max != null || pf.promo || pf.news);
    $("#more").hidden = list.length <= shown;
  }
  /* "Ver mais": acrescenta a próxima página sem redesenhar a grade inteira */
  let lastList = [];
  function loadMore() {
    const from = shown;
    shown += PAGE;
    const added = appendCards($("#grid"), lastList.slice(from, shown));
    $("#more").hidden = lastList.length <= shown;
    return added;
  }
  $("#more").onclick = () => {
    const added = loadMore();
    added[0]?.querySelector(".open")?.focus(); // teclado/leitor de tela: segue para o primeiro produto novo
  };
  // carrega sozinho quando a pessoa chega perto do fim da lista (o botão continua lá como reserva)
  if ("IntersectionObserver" in window) {
    const nearEnd = () => { const m = $("#more"); return !m.hidden && m.getBoundingClientRect().top < innerHeight + 600; };
    // tela alta: enquanto o fim continuar à vista, carrega mais (o observador só avisa quando algo muda)
    const fill = () => { if (nearEnd()) { loadMore(); requestAnimationFrame(fill); } };
    new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) fill(); }, { rootMargin: "0px 0px 600px 0px" }).observe($("#more"));
  }
  $("#empty-clear").onclick = () => { $("#q").value = ""; $("#pp-clear").click(); setCategory(""); };
  render();

  /* ---------- carrinho ---------- */
  const KEY = "cat_cart_" + slug;
  var cart = {}; // var: os cartões já desenhados consultam o carrinho antes desta linha
  try { cart = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { cart = {}; }
  Object.keys(cart).forEach((c) => { if (!byCode.has(c)) delete cart[c]; }); // remove itens que saíram do catálogo
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch { /* navegador sem armazenamento */ } };

  function addToCart(code, qty = 1, silent) {
    track("c", codeKey(code));
    cart[code] = Math.min(9999, (cart[code] || 0) + qty);
    persist(); updateCart();
    if (!silent) U.toast(`${boxOf(code) ? boxesTxt(code, cart[code]) + " (" + cart[code] + " un)" : cart[code]} no carrinho · ${byCode.get(code)?.name || ""}`);
    ["#cart-open", "#cb-badge"].forEach((s) => { const el = $(s); el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); });
  }

  function updateCart() {
    // tira o foco do campo de quantidade antes de redesenhar (evita redesenhar duas vezes ao mesmo tempo)
    const fa = document.activeElement; if (fa && fa.tagName === "INPUT" && fa.closest("#cart-list")) fa.blur();
    const codes = Object.keys(cart);
    refreshBuy();
    if ($("#pdf-ready")) $("#pdf-ready").hidden = true; // carrinho mudou: gerar de novo
    const count = codes.reduce((n, c) => n + cart[c], 0);
    $("#cart-count").textContent = count; $("#cart-count").hidden = !count;
    // barra fixa de finalizar pedido (celular)
    const items = codes.length;
    $("#checkout-bar").hidden = !items;
    document.body.classList.toggle("has-checkout", !!items);
    $("#cb-badge").textContent = items;
    $("#cb-count").textContent = `${items} ${items === 1 ? "produto" : "produtos"} · ${count} ${count === 1 ? "unidade" : "unidades"}`;
    let total = 0, noPrice = false;
    $("#cart-list").innerHTML = codes.map((c) => {
      const p = byCode.get(c), unit = unitPrice(p);
      if (unit == null) noPrice = true; else total += unit * cart[c];
      return `<li data-code="${esc(c)}">
        ${U.imgTag(p, 160, "c-img")}
        <div class="c-info"><span class="code-row"><small>Cód. ${esc(c)}</small>${U.boxBadge(p, "sm")}</span><b>${esc(p.name || "Produto")}</b>${U.colorDots(p, 8, "sm")}
          <span>${unit != null ? (boxOf(c) ? `${U.money(unit)} un. × ${boxOf(c)} = <b class="c-cx">${U.money(unit * boxOf(c))} a caixa</b>` : U.money(unit) + " un.") : showPrices ? "Preço sob consulta" : ""}</span>
          ${boxOf(c) ? `<span class="c-box">${boxesTxt(c, cart[c])} = ${cart[c]} unidades</span>` : ""}
          <div class="qty sm"><button type="button" data-step="-1" aria-label="${boxOf(c) ? "Tirar uma caixa" : "Diminuir"}">−</button><input type="number" min="1" step="1" value="${boxesOf(c, cart[c])}" aria-label="Caixas de ${esc(p.name || c)}"><button type="button" data-step="1" aria-label="Colocar mais uma caixa">+</button><span class="qty-unit">cx</span></div>
        </div>
        <div class="c-side"><strong>${unit != null ? U.money(unit * cart[c]) : ""}</strong><button type="button" class="link" data-remove aria-label="Remover ${esc(p.name || c)}">Remover</button></div>
      </li>`;
    }).join("");
    $("#cart-empty").hidden = codes.length > 0;
    $("#cart-form").hidden = !codes.length;
    $("#cart-total-row").hidden = !showPrices;
    const dPct = descPct(), dVal = total * dPct / 100;
    $("#desc-box").hidden = !(canSee && descMax > 0);
    $("#desc-line").hidden = !dPct;
    if (dPct) $("#desc-line").innerHTML = `<span>Subtotal <s>${U.money(total)}</s></span><span>Desconto ${String(dPct).replace(".", ",")}%: <b>− ${U.money(dVal)}</b></span>`;
    $("#cart-total").textContent = U.money(total - dVal) + (noPrice ? " +" : "");
    if (canSee) {
      // equipe: monta o orçamento com preços e escolhe o contato no WhatsApp
      $("#cart-send").disabled = false;
      $("#cart-send").textContent = "Enviar orçamento ao meu WhatsApp";
    } else {
      $("#cart-send").disabled = !wa;
      $("#cart-send").textContent = !wa ? "Loja sem WhatsApp cadastrado" : pubPrices ? "Enviar pedido pelo WhatsApp" : "Consultar preço pelo WhatsApp";
    }
    paintMinimo(codes, total, noPrice);
  }

  /* ---------- desconto do representante (até o máximo do importador) ---------- */
  function descPct() {
    if (!canSee || !descMax) return 0;
    const v = Number(String($("#c-desc").value).replace(",", "."));
    return v > 0 ? Math.min(descMax, Math.round(v * 100) / 100) : 0;
  }
  if (canSee && descMax > 0) {
    $("#desc-max").textContent = `até ${String(descMax).replace(".", ",")}%`;
    $("#c-desc").max = String(descMax);
    $("#c-desc").addEventListener("input", () => {
      const v = Number(String($("#c-desc").value).replace(",", "."));
      if (v > descMax) { $("#c-desc").value = String(descMax); U.toast(`O desconto máximo deste importador é ${String(descMax).replace(".", ",")}%.`, "err"); }
      if (v < 0) $("#c-desc").value = "";
      updateCart();
    });
    $$("#desc-quick [data-d]").forEach((b) => { if (Number(b.dataset.d) > descMax) b.hidden = true; b.addEventListener("click", () => { $("#c-desc").value = b.dataset.d === "max" ? String(descMax) : b.dataset.d; updateCart(); }); });
  }

  /* ---------- pedido mínimo ---------- */
  var minCheck = { ativo: false, ok: true };
  function cartTotals(codes, total, noPrice) {
    return {
      valor: total, valorOk: showPrices && !noPrice,
      caixas: codes.reduce((n, c) => n + (boxOf(c) ? cart[c] / boxOf(c) : cart[c]), 0),
      pecas: codes.reduce((n, c) => n + cart[c], 0),
      itens: codes.length
    };
  }
  // a equipe só é barrada se a loja marcou "equipe também respeita o mínimo"
  const minBloqueia = () => !!minimo && (!canSee || !!minimo.equipe);
  function paintMinimo(codes, total, noPrice) {
    const box = $("#min-box");
    const rb = $("#receb-box");
    rb.hidden = !codes.length || !U.retiradaAtiva(minimo);
    if (!rb.hidden) {
      $("#receb-ent-min").textContent = `Mínimo: ${U.minimoQtd(minimo, minimo.valor)}`;
      { const r = U.retiradaMin(minimo); $("#receb-ret-min").textContent = r.valor > 0 ? `Mínimo: ${U.minimoQtd(r, r.valor)}` : "Sem mínimo"; }
      $$('#receb-box input[name="receb"]').forEach((r) => { r.checked = r.value === receb; });
      const info = receb === "retirada" && minimo.retirada.info;
      $("#receb-info").hidden = !info; if (info) $("#receb-info").textContent = "📍 " + info;
    }
    const minimoEf = minAtual();
    if (!minimoEf || !codes.length) { box.hidden = true; minCheck = { ativo: false, ok: true }; $("#cb-label").textContent = "Finalizar pedido"; return; }
    { const minimo = minimoEf; // daqui para baixo vale o mínimo da forma de recebimento escolhida
    if (!(Number(minimo.valor) > 0)) { box.hidden = true; minCheck = { ativo: false, ok: true }; $("#cb-label").textContent = "Finalizar pedido"; return; }
    minCheck = U.minimoCheck(minimo, cartTotals(codes, total, noPrice));
    box.hidden = false;
    box.classList.toggle("ok", minCheck.ok && !minCheck.semPreco);
    if (minCheck.semPreco) {
      box.innerHTML = `<div class="mb-top"><b>🧾 ${esc(U.minimoTxt(minimo))}</b></div><small>O vendedor confirma o valor do pedido pelo WhatsApp.</small>`;
    } else if (minCheck.ok) {
      box.innerHTML = `<div class="mb-top"><b>✓ Pedido mínimo atingido</b><span>${U.minimoQtd(minimo, minCheck.atual)}</span></div><div class="mb-bar"><i style="width:100%"></i></div>`;
    } else {
      box.innerHTML = `<div class="mb-top"><b>${esc(U.minimoTxt(minimo))}</b><span>${U.minimoQtd(minimo, minCheck.atual)} de ${U.minimoQtd(minimo, minCheck.alvo)}</span></div>
        <div class="mb-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(minCheck.pct)}"><i style="width:${minCheck.pct}%"></i></div>
        <small>${U.faltaPal(minimo, minCheck.falta)} <b>${U.minimoQtd(minimo, minCheck.falta)}</b> para ${canSee ? "fechar o pedido mínimo" : "enviar o pedido"}.</small>`;
    }
    const falta = !minCheck.ok && !minCheck.semPreco;
    $("#cb-label").textContent = falta ? `${U.faltaPal(minimo, minCheck.falta)} ${U.minimoQtd(minimo, minCheck.falta)}` : "Finalizar pedido";
    if (falta && minBloqueia()) {
      $("#cart-send").disabled = true;
      $("#cart-send").textContent = `Pedido mínimo: ${U.faltaPal(minimo, minCheck.falta).toLowerCase()} ${U.minimoQtd(minimo, minCheck.falta)}`;
    }
    }
  }
  $("#receb-box").addEventListener("change", (e) => {
    if (e.target.name !== "receb") return;
    receb = e.target.value;
    try { localStorage.setItem("cat_receb_" + slug, receb); } catch { /* ignore */ }
    updateCart();
  });
  if (canSee) {
    $("#cart-hint").textContent = myWa
      ? `O orçamento vai para o seu WhatsApp: ${fmtPhone(myWa)}.`
      : "Cadastre seu WhatsApp para receber o orçamento.";
    $("#my-wa-box").hidden = !!myWa;
    $("#client-legend").textContent = "Dados do cliente";
    $("#c-name-label").textContent = "Nome ou razão social do cliente";
    $("#c-doc-label").textContent = "CNPJ do cliente";
    $("#c-phone-label").textContent = "WhatsApp do cliente";
    $("#cart-title").textContent = "Orçamento";
  }

  /* vendedores: o cliente escolhe com quem falar */
  let sellerIdx = 0;
  if (sellers.length > 1 && !canSee) {
    $("#seller-box").hidden = false;
    $("#seller-list").innerHTML = sellers.map((s, i) =>
      `<button type="button" role="radio" aria-checked="${i === 0}" data-seller="${i}">${esc(s.name)}</button>`).join("");
    $("#seller-list").addEventListener("click", (e) => {
      const b = e.target.closest("[data-seller]"); if (!b) return;
      sellerIdx = Number(b.dataset.seller);
      $$("#seller-list [data-seller]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    });
  }
  const sellerWa = () => (sellers.length ? sellers[sellerIdx].wa : wa);
  const sellerName = () => (sellers.length ? sellers[sellerIdx].name : "");

  $("#cart-list").addEventListener("click", (e) => {
    const li = e.target.closest("li"); if (!li) return;
    const c = li.dataset.code;
    if (e.target.closest("[data-remove]")) delete cart[c];
    else if (e.target.closest("[data-step]")) {
      cart[c] += Number(e.target.closest("[data-step]").dataset.step) * stepOf(c);
      if (cart[c] < 1) delete cart[c];
    } else return;
    persist(); updateCart();
  });
  $("#cart-list").addEventListener("change", (e) => {
    if (e.target.tagName !== "INPUT") return;
    const c = e.target.closest("li").dataset.code, n = Math.floor(Number(e.target.value));
    // o campo é em caixas: converte para unidades quando o produto tem Qtd. por caixa
    if (n >= 1) cart[c] = Math.min(99999, n * stepOf(c)); else delete cart[c];
    persist(); updateCart();
  });

  const drawer = $("#cart");
  const openCart = () => { updateCart(); drawer.showModal(); };
  $("#cart-open").onclick = openCart;
  $("#checkout-go").onclick = openCart;
  $("#cb-label").textContent = canSee ? "Montar orçamento" : "Finalizar pedido";
  // voltar ao topo em catálogos longos
  const toTop = $("#to-top");
  addEventListener("scroll", () => { toTop.hidden = scrollY < 1200; }, { passive: true });

  /* Celular: a barra de busca/categorias some ao rolar para baixo (libera a tela
     para os produtos) e volta assim que a pessoa rola um pouco para cima. */
  const bar = $(".filters"), mobile = matchMedia("(max-width: 700px)"); // `hero` já foi declarado acima
  let lastY = scrollY, holdUntil = 0;
  const showBar = () => bar.classList.remove("hide");
  bar.addEventListener("pointerdown", () => { holdUntil = Date.now() + 900; }); // tocar num filtro não esconde a barra
  bar.addEventListener("focusin", showBar);
  mobile.addEventListener?.("change", showBar);
  addEventListener("scroll", () => {
    const y = scrollY, dy = y - lastY;
    if (Math.abs(dy) < 8) return;
    lastY = y;
    const typing = /^(INPUT|SELECT)$/.test(document.activeElement?.tagName || "") && bar.contains(document.activeElement);
    if (!mobile.matches || Date.now() < holdUntil || !panel.hidden || typing || bar.querySelector(":focus-visible")) return showBar();
    const pastHero = y > hero.offsetTop + hero.offsetHeight + 120;
    bar.classList.toggle("hide", dy > 0 && pastHero);
  }, { passive: true });
  toTop.onclick = () => scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  $("#cart-close").onclick = () => drawer.close();
  drawer.addEventListener("click", (e) => { if (e.target === drawer) drawer.close(); });
  /* ---------- dados do cliente: nome, CNPJ e contato ---------- */
  if (pubPrices) $("#cart-hint").textContent = "Envie o pedido e o vendedor confirma pelo WhatsApp.";
  if (!canSee) {
    // o comprador não precisa digitar de novo na próxima compra
    try {
      const raw = localStorage.getItem("cat_cliente") || "";
      const c = raw.startsWith("{") ? JSON.parse(raw) : { name: raw };
      $("#c-name").value = c.name || ""; $("#c-doc").value = c.doc || ""; $("#c-phone").value = c.phone || "";
    } catch { /* ignore */ }
  }
  const clearInvalid = (el) => el.setAttribute("aria-invalid", "false");
  $("#c-doc").addEventListener("input", (e) => { e.target.value = U.maskDoc(e.target.value); clearInvalid(e.target); });
  $("#c-phone").addEventListener("input", (e) => { e.target.value = U.maskPhone(e.target.value); clearInvalid(e.target); });
  $("#c-name").addEventListener("input", (e) => clearInvalid(e.target));
  /** Lê e confere os dados do cliente. Mostra o erro no próprio campo. */
  function readCustomer() {
    const c = { name: $("#c-name").value.trim(), doc: U.maskDoc($("#c-doc").value), phone: U.maskPhone($("#c-phone").value) };
    let bad = null, msg = "";
    if (c.name.length < 2) { bad = "#c-name"; msg = canSee ? "Informe o nome ou a razão social do cliente." : "Informe seu nome ou a razão social."; }
    else if (!U.validDoc(c.doc)) { bad = "#c-doc"; msg = c.doc ? "CNPJ inválido. Confira os números." : "Informe o CNPJ."; }
    else if (!U.validPhone(c.phone)) { bad = "#c-phone"; msg = "Informe o WhatsApp com DDD, por exemplo (11) 99999-9999."; }
    $$("#cart-form .client-box input").forEach(clearInvalid);
    $("#c-err").hidden = !bad; $("#c-err").textContent = msg;
    if (bad) { $(bad).setAttribute("aria-invalid", "true"); $(bad).focus(); U.toast(msg, "err"); return null; }
    return c;
  }
  const customerLines = (c) => [`Cliente: ${c.name}`, `${U.docLabel(c.doc)}: ${c.doc}`, `Contato: ${c.phone}`];
  $("#cart-clear").onclick = () => { if (confirm("Esvaziar o carrinho?")) { cart = {}; persist(); updateCart(); } };

  /* ---------- orçamento em PDF (equipe) ---------- */
  let pdf = null; // { file, url, summary }
  function quoteSummary(cust, number) {
    let total = 0;
    const rows = Object.keys(cart).map((c) => {
      const p = byCode.get(c), unit = unitPrice(p), q = cart[c];
      if (unit != null) total += unit * q;
      return `• ${qtyTxt(c, q)} — Cód. ${c} — ${p.name || ""}${(p.colors || []).length ? ` (cores: ${p.colors.join(", ")})` : ""}${unit != null ? ` — ${U.money(unit)} un.${boxOf(c) ? ` (cx ${U.money(unit * boxOf(c))})` : ""} — *${U.money(unit * q)}*` : " (sem preço)"}`;
    });
    const obs = obsFull();
    return [
      `*Orçamento ${number} — ${store.name || "Catálogo"}*`, ...customerLines(cust), "",
      ...rows, "",
      ...(descPct() ? [`Subtotal: ${U.money(total)}`, `Desconto (${String(descPct()).replace(".", ",")}%): − ${U.money(total * descPct() / 100)}`] : []),
      `*Total: ${U.money(total - total * descPct() / 100)}*`,
      msgObs() || null,
      "", `${viewerLabel() || ""}: ${viewer.name}`
    ].filter((l) => l !== null).join("\n").trim();
  }
  const quoteItems = () => Object.keys(cart).map((c) => ({ p: byCode.get(c), qty: cart[c], unit: unitPrice(byCode.get(c)) }));
  const sellerInfo = () => ({ name: viewer.name, role: viewerLabel() || "Vendedor", whatsapp: myWa });

  /** Guarda o orçamento e abre o WhatsApp do vendedor com a mensagem e o link do PDF. */
  async function sendQuote(cust, win) {
    const btn = $("#cart-send");
    btn.disabled = true; btn.textContent = "Enviando…";
    const number = Orcamento.newNumber();
    try {
      const items = quoteItems().map(({ p, qty, unit }) => ({
        code: String(p.code), name: p.name || "", category: p.category || "", images: (p.images || []).slice(0, 1), imageUrl: p.imageUrl || "", boxQty: p.boxQty || null, isNew: !!p.isNew, colors: p.colors || [],
        price: p.price ?? null, promoPrice: p.promoPrice ?? null, qty, unit
      }));
      Object.keys(cart).forEach((c) => track("o", codeKey(c), 1, true)); flushStats();
      const id = await DB.saveQuote({
        slug, ownerUid: cat.uid, sellerName: viewer.name, number, client: cust.name, clientDoc: cust.doc, clientPhone: cust.phone, obs: obsFull(), items,
        store: { name: store.name || "", whatsapp: store.whatsapp || "", instagram: store.instagram || "", accent: store.accent || "#ff6a36", logo: store.logo || "" },
        seller: sellerInfo(), ...(descPct() ? { desconto: descPct() } : {})
      });
      const link = new URL(`orcamento.html?id=${encodeURIComponent(id)}`, location.href).href;
      const msg = `${quoteSummary(cust, number)}\n\n📄 *PDF do orçamento:*\n${link}`;
      const url = `https://wa.me/${myWa}?text=${encodeURIComponent(msg)}`;
      if (win && !win.closed) win.location.href = url; else location.href = url;
      U.toast("Orçamento enviado para o seu WhatsApp.");
    } catch (err) {
      if (win && !win.closed) win.close();
      U.toast("Não foi possível salvar o orçamento: " + err.message, "err");
    }
    btn.disabled = false; btn.textContent = "Enviar orçamento ao meu WhatsApp";
    makePdf(cust, number); // também deixa o PDF pronto para baixar/compartilhar daqui
  }

  async function makePdf(cust, number) {
    try {
      const items = quoteItems();
      const out = await Orcamento.build({ store, client: cust.name, clientDoc: cust.doc, clientPhone: cust.phone, obs: obsFull(), items, number, seller: sellerInfo(), desconto: descPct() });
      if (pdf && pdf.url) URL.revokeObjectURL(pdf.url);
      const file = new File([out.blob], out.filename, { type: "application/pdf" });
      pdf = { file, url: URL.createObjectURL(out.blob), summary: quoteSummary(cust, number) };
      const canShareFile = !!(navigator.canShare && navigator.canShare({ files: [file] }));
      $("#pdf-share").hidden = !canShareFile;
      $("#pdf-download").href = pdf.url; $("#pdf-download").download = out.filename;
      $("#pdf-name").textContent = out.filename;
      $("#pdf-tip").textContent = canShareFile
        ? "O link do PDF já foi para o seu WhatsApp. Se quiser mandar o arquivo direto, toque em \"Enviar PDF\"."
        : "O link do PDF já foi para o seu WhatsApp. Se quiser, baixe o arquivo aqui.";
      $("#pdf-ready").hidden = false;
      $("#pdf-ready").scrollIntoView({ block: "nearest" });
    } catch (err) { U.toast(err.message, "err"); }
  }
  $("#pdf-share").onclick = async () => {
    if (!pdf) return;
    try { await navigator.share({ files: [pdf.file], title: pdf.file.name, text: pdf.summary.split("\n")[0].replace(/\*/g, "") }); }
    catch (e) { if (e.name !== "AbortError") U.toast("Não foi possível compartilhar. Use \"Baixar PDF\".", "err"); }
  };

  $("#cart-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (minimo && !minCheck.ok && !minCheck.semPreco) {
      if (minBloqueia()) return U.toast(`Pedido mínimo: ${U.faltaPal(minimo, minCheck.falta).toLowerCase()} ${U.minimoQtd(minimo, minCheck.falta)}.`, "err");
      // equipe liberada: avisa antes de mandar abaixo do mínimo
      if (!confirm(`Este pedido está abaixo do mínimo da loja (${U.minimoTxt(minAtual())}). Enviar mesmo assim?`)) return;
    }
    const cust = readCustomer();
    if (!cust) return;
    if (canSee) {
      const typed = $("#my-wa").value.replace(/\D/g, "");
      if (!myWa && typed.length < 10) { $("#my-wa").focus(); return U.toast("Informe seu WhatsApp com DDD.", "err"); }
      // abre a aba do WhatsApp já no clique (navegadores bloqueiam abrir depois de esperar)
      const win = window.open("", "_blank");
      if (!myWa) {
        const n = typed;
        myWa = intl(n);
        if (DB.TEAM.includes(viewer.role)) { try { await DB.setMyWhatsapp(n); } catch { /* segue mesmo sem salvar */ } }
        $("#my-wa-box").hidden = true;
        $("#cart-hint").textContent = `O orçamento vai para o seu WhatsApp: ${fmtPhone(myWa)}.`;
      }
      await sendQuote(cust, win);
      return;
    }
    try { localStorage.setItem("cat_cliente", JSON.stringify(cust)); } catch { /* ignore */ }
    const boxTxt = (c) => (byCode.get(c).boxQty ? ` (cx ${byCode.get(c).boxQty})` : "");
    let total = 0, semPreco = false;
    const lines = Object.keys(cart).map((c) => {
      const p = byCode.get(c), unit = unitPrice(p);
      if (unit != null) total += unit * cart[c]; else semPreco = true;
      const val = pubPrices ? (unit != null ? ` — ${U.money(unit)} un.${boxOf(c) ? ` (cx ${U.money(unit * boxOf(c))})` : ""} — *${U.money(unit * cart[c])}*` : " (preço a consultar)") : "";
      return `• ${qtyTxt(c, cart[c])} — Cód. ${c} — ${p.name || ""}${(p.colors || []).length ? ` (cores: ${p.colors.join(", ")})` : ""}${val}`;
    });
    const obs = obsFull();
    const hi = sellerName() ? `Olá, ${sellerName()}!` : "Olá!";
    const msg = [
      pubPrices ? `${hi} Gostaria de fazer este *pedido* no catálogo *${store.name || ""}*:` : `${hi} Gostaria de *consultar o preço* destes produtos do catálogo *${store.name || ""}*:`, "",
      ...lines, "",
      pubPrices ? `*Total: ${U.money(total)}${semPreco ? " + itens a consultar" : ""}*` : "",
      ...customerLines(cust),
      msgObs(),
      location.href.split("#")[0]
    ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n").trim();
    Object.keys(cart).forEach((c) => track("o", codeKey(c), 1, true)); flushStats();
    // abre a aba já no clique (o navegador bloqueia abrir depois de esperar) e salva o pedido para gerar o PDF
    const win = window.open("", "_blank");
    const btn = $("#cart-send"); const label = btn.textContent;
    btn.disabled = true; btn.textContent = "Preparando o pedido…";
    const number = Orcamento.newNumber();
    let link = "";
    try {
      const id = await DB.savePedidoCliente({
        slug, ownerUid: cat.uid, number, client: cust.name, clientDoc: cust.doc, clientPhone: cust.phone, obs,
        items: Object.keys(cart).map((c) => { const p = byCode.get(c); return {
          code: String(p.code), name: p.name || "", category: p.category || "", images: (p.images || []).slice(0, 1), imageUrl: p.imageUrl || "",
          boxQty: p.boxQty || null, isNew: !!p.isNew, colors: p.colors || [], qty: cart[c], unit: pubPrices ? unitPrice(p) ?? null : null }; }),
        store: { name: store.name || "", whatsapp: store.whatsapp || "", instagram: store.instagram || "", accent: store.accent || "#ff6a36", logo: store.logo || "" },
        seller: { name: sellerName() || store.name || "Atendimento", role: "Atendimento", whatsapp: sellerWa() || "" }
      });
      link = new URL(`orcamento.html?id=${encodeURIComponent(id)}`, location.href).href;
    } catch { link = ""; } // sem o PDF, a lista segue no texto da mensagem
    const full = link ? msg.replace(location.href.split("#")[0], `📄 *PDF do pedido ${number}:*\n${link}`) : msg;
    const url = waLink(full, sellerWa());
    if (win && !win.closed) win.location.href = url; else location.href = url;
    btn.disabled = false; btn.textContent = label;
    if (link) offerClientPdf(cust, number);
  });

  /** No celular: deixa o PDF do pedido pronto para mandar como arquivo também. */
  async function offerClientPdf(cust, number) {
    try {
      const out = await Orcamento.build({
        store, client: cust.name, clientDoc: cust.doc, clientPhone: cust.phone, obs: obsFull(), number, tipo: "consulta",
        items: Object.keys(cart).map((c) => ({ p: byCode.get(c), qty: cart[c], unit: pubPrices ? unitPrice(byCode.get(c)) ?? null : null })),
        seller: { name: sellerName() || store.name || "Atendimento", role: "Atendimento", whatsapp: sellerWa() || "" }
      });
      if (pdf && pdf.url) URL.revokeObjectURL(pdf.url);
      const file = new File([out.blob], out.filename, { type: "application/pdf" });
      pdf = { file, url: URL.createObjectURL(out.blob), summary: `Pedido ${number} — ${store.name || ""}` };
      const canShareFile = !!(navigator.canShare && navigator.canShare({ files: [file] }));
      $("#pdf-share").hidden = !canShareFile;
      $("#pdf-download").href = pdf.url; $("#pdf-download").download = out.filename;
      $("#pdf-name").textContent = out.filename;
      $("#pdf-tip").textContent = canShareFile
        ? "O link do PDF já foi na mensagem. Se quiser mandar o arquivo também, toque em \"Enviar PDF\"."
        : "O link do PDF já foi na mensagem. Se quiser, baixe uma cópia aqui.";
      $("#pdf-ready").hidden = false;
    } catch { /* o link já foi na mensagem */ }
  }
  updateCart();

  /* ---------- repetir um pedido (link "Repetir pedido" do painel) ---------- */
  const repetir = new URLSearchParams(location.search).get("repetir");
  if (repetir) {
    try {
      const q = await DB.getQuote(repetir);
      if (q && q.slug === slug) {
        cart = {}; let faltou = 0;
        (q.items || []).forEach((it) => { if (byCode.has(String(it.code))) cart[String(it.code)] = it.qty; else faltou++; });
        persist(); updateCart();
        if (q.client) $("#c-name").value = q.client;
        if (q.clientDoc) $("#c-doc").value = U.maskDoc(q.clientDoc);
        if (q.clientPhone) $("#c-phone").value = U.maskPhone(q.clientPhone);
        $("#cart-open").click();
        U.toast(`Pedido ${q.number} carregado no carrinho${faltou ? ` (${faltou} ${faltou === 1 ? "produto saiu" : "produtos saíram"} do catálogo)` : ""}. Confira e envie.`);
      }
    } catch { /* segue sem repetir */ }
    history.replaceState(null, "", location.pathname + location.search.replace(/[?&]repetir=[^&]*/, "").replace(/^&/, "?"));
  }

  /* ---------- detalhe ---------- */
  const dlg = $("#detail");
  let current = null;
  /* Um único aviso para leitor de tela quando o carrinho muda pelos botões dos cards
     (antes cada card tinha o seu próprio aviso falado). */
  const cartLive = $("#cart-live");
  const announce = (code) => {
    const n = cart[code] || 0, name = byCode.get(code)?.name || `Cód. ${code}`;
    cartLive.textContent = "";
    setTimeout(() => { cartLive.textContent = n ? `${name}: ${boxOf(code) ? `${boxesTxt(code, n)}, ${n} unidades` : n} no carrinho.` : `${name} saiu do carrinho.`; }, 50);
  };
  /** O botão clicado é redesenhado; devolve o foco ao controle equivalente do mesmo card. */
  const refocus = (card, code) => {
    if (!card || !card.isConnected) return;
    const el = card.querySelector(`[data-inc="${CSS.escape(code)}"]`) || card.querySelector(`[data-add="${CSS.escape(code)}"]`);
    el?.focus({ preventScroll: true });
  };
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-add], [data-inc], [data-dec]");
    if (!btn) { const b = e.target.closest(".open[data-code]"); if (b) open(byCode.get(b.dataset.code)); return; }
    const card = btn.closest("[data-buy]");
    const code = btn.dataset.add || btn.dataset.inc || btn.dataset.dec;
    if (btn.dataset.dec) {
      const st = stepOf(code);
      if (cart[code] > st) cart[code] -= st; else cart = Object.fromEntries(Object.entries(cart).filter(([k]) => k !== code));
      persist(); updateCart();
    } else {
      addToCart(code, stepOf(code), true);
    }
    announce(code);
    refocus(card, code);
  });
  function open(p) {
    if (!p) return;
    track("v", codeKey(p.code));
    current = p;
    const imgs = p.images && p.images.length ? p.images : [];
    const showImg = (i) => {
      $("#d-main").innerHTML = tag(p) + (isNew(p) ? `<span class="new-tag">NOVO</span>` : "") + (imgs.length
        ? `<img src="${U.driveImg(imgs[i], 1200)}" data-fallback="${U.driveImgFallback(imgs[i], 1200)}" alt="${esc(p.name)}" referrerpolicy="no-referrer">`
        : U.imgTag(p, 1200, ""));
      $$("#d-thumbs button").forEach((t, j) => t.setAttribute("aria-current", String(i === j)));
    };
    $("#d-thumbs").innerHTML = imgs.length > 1 ? imgs.map((id, i) =>
      `<button data-i="${i}" aria-label="Foto ${i + 1}"><img src="${U.driveImg(id, 160)}" data-fallback="${U.driveImgFallback(id, 160)}" alt="" referrerpolicy="no-referrer"></button>`).join("") : "";
    $("#d-thumbs").onclick = (e) => { const t = e.target.closest("button"); if (t) showImg(Number(t.dataset.i)); };
    showImg(0);
    $("#d-code").innerHTML = `<span>Cód. ${esc(p.code)}${p.category ? " · " + esc(p.category) : ""}</span>${U.boxBadge(p, "lg")}`;
    $("#d-name").textContent = p.name || "Produto";
    $("#d-price").outerHTML = priceHtml(p, "d-price");
    $("#d-desc").textContent = p.description || "";
    $("#d-colors").innerHTML = U.colorList(p);
    $("#d-qty").value = 1;
    $("#d-unit").textContent = "cx";
    $("#d-boxhint").hidden = !p.boxQty;
    if (p.boxQty) $("#d-boxhint").textContent = `Pedido por caixa: 1 cx = ${p.boxQty} unidades.`;
    const waBtn = $("#d-wa");
    waBtn.hidden = !wa;
    if (wa) waBtn.href = waLink(`Olá! Tenho uma dúvida sobre o produto:\nCód. ${p.code} — ${p.name || ""}\n${location.href.split("#")[0]}`);
    dlg.showModal();
    dlg.scrollTop = 0;
  }
  $$(".d-buy [data-q]").forEach((b) => b.onclick = () => {
    const i = $("#d-qty"); i.value = Math.max(1, (Number(i.value) || 1) + Number(b.dataset.q));
  });
  $("#d-add").onclick = () => {
    if (!current) return;
    const n = Math.max(1, Math.floor(Number($("#d-qty").value) || 1));
    addToCart(String(current.code), n * stepOf(current.code)); // em caixas quando o produto tem CX
    closeDetail();
  };

  /* Celular: a ficha é uma folha que sobe de baixo; desce ao fechar e fecha ao ser arrastada para baixo. */
  const sheetMq = matchMedia("(max-width: 700px)");
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  function closeDetail() {
    if (!dlg.open) return;
    if (!sheetMq.matches || calm()) return dlg.close();
    dlg.style.transition = "transform .2s ease-in";
    dlg.style.transform = "translateY(100%)";
    setTimeout(() => dlg.close(), 200);
  }
  dlg.addEventListener("close", () => { dlg.style.transition = ""; dlg.style.transform = ""; });
  $("#d-close").onclick = closeDetail;
  dlg.addEventListener("click", (e) => { if (e.target === dlg) closeDetail(); });

  let dragY0 = null, dragDy = 0, dragT0 = 0;
  dlg.addEventListener("touchstart", (e) => {
    // só arrasta com a ficha no topo; fotos, campos e botões de quantidade continuam normais
    if (!sheetMq.matches || dlg.scrollTop > 0 || e.touches.length > 1 || e.target.closest(".d-thumbs, input, textarea, .qty")) { dragY0 = null; return; }
    dragY0 = e.touches[0].clientY; dragDy = 0; dragT0 = Date.now();
  }, { passive: true });
  dlg.addEventListener("touchmove", (e) => {
    if (dragY0 == null) return;
    dragDy = e.touches[0].clientY - dragY0;
    if (dragDy <= 0) { dlg.style.transform = ""; dragY0 = null; return; } // subindo: rola o conteúdo normalmente
    e.preventDefault();
    dlg.style.transition = "none";
    dlg.style.transform = `translateY(${dragDy}px)`;
  }, { passive: false });
  const dragEnd = () => {
    if (dragY0 == null) return;
    dragY0 = null;
    const flick = dragDy > 60 && Date.now() - dragT0 < 250;
    if (dragDy > 120 || flick) return closeDetail();
    dlg.style.transition = "transform .2s ease-out";
    dlg.style.transform = "";
  };
  dlg.addEventListener("touchend", dragEnd);
  dlg.addEventListener("touchcancel", dragEnd);

  $("#loading").hidden = true; $("#app").hidden = false;
})();
