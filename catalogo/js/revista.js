/* Revista: o catálogo em páginas A4 (capa, índice, produtos e contracapa), 100% personalizável pela loja. */
(async () => {
  const { $, esc } = U;
  const qs = new URLSearchParams(location.search);
  const slug = qs.get("loja") || "";
  const editor = qs.get("editor") === "1";
  const fail = (msg) => { $("#loading").hidden = true; $("#unavailable").hidden = false; if (msg) $("#unavailable-msg").textContent = msg; };
  if (!slug) return fail("Endereço incompleto. Confira o link recebido.");

  let cat;
  try { cat = await DB.getCatalogBySlug(slug); } catch { return fail("Não foi possível carregar o catálogo. Tente novamente."); }
  if (!cat) return fail("Catálogo não encontrado.");
  if (DB.accessStatus(cat) !== "ativo") return fail("Este catálogo está temporariamente fora do ar.");
  const store = cat.store || {};
  let products = (cat.products || []).filter((p) => p.code);

  /* ---------- preços: mesma regra do catálogo ---------- */
  let viewer = null; try { viewer = await DB.current(); } catch { viewer = null; }
  const isStaff = !!viewer && (viewer.role === "admin" || (viewer.slug === slug && ["user", ...DB.TEAM].includes(viewer.role)));
  const semPrecos = qs.get("precos") === "0" || qs.get("apresentacao") === "1";
  let prices = null;
  if (isStaff && !semPrecos) { try { prices = await DB.getPrices(slug); } catch { prices = null; } }
  const pub = !prices && !semPrecos && store.mostrarPrecos && store.precosPublicos ? store.precosPublicos : null;
  if (prices) products = products.map((p) => ({ ...p, ...(prices[String(p.code)] || {}) }));
  else if (pub) products = products.map((p) => { const x = pub[String(p.code)]; return x ? { ...p, price: x.p ?? null, promoPrice: x.q ?? null } : p; });
  const havePrices = !!prices || !!pub;
  if (store.logo) U.setFavicon(store.logo);

  /* ---------- ícones (traço) ---------- */
  const I = {
    escudo: '<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
    diamante: '<path d="M6 4h12l3 5-9 11L3 9l3-5Z"/><path d="M3 9h18M12 20 8 9l4-5 4 5-4 11"/>',
    ciclo: '<path d="M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9"/><path d="M18.5 3v4.2h-4.2M5.5 21v-4.2h4.2"/>',
    termometro: '<path d="M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0Z"/><path d="M12 9v7"/>',
    caminhao: '<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    estrela: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z"/>',
    preco: '<path d="M3 12V4h8l10 10-8 8L3 12Z"/><circle cx="7.5" cy="8" r="1.4"/>',
    suporte: '<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><path d="M4 13h3v6H5a1 1 0 0 1-1-1v-5ZM20 13h-3v6h2a1 1 0 0 0 1-1v-5Z"/>',
    folha: '<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19 13 11"/>',
    raio: '<path d="M13 2 5 13h6l-1 9 8-11h-6l1-9Z"/>',
    relogio: '<circle cx="12" cy="12" r="5.5"/><path d="M12 9.5V12l1.6 1.2M9 6.8 9.6 3h4.8l.6 3.8M9 17.2l.6 3.8h4.8l.6-3.8"/>',
    novidade: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
    cozinha: '<path d="M7 3v7a2 2 0 0 0 4 0V3M9 3v18M16 3c-1.7 0-3 2.2-3 5s1.3 4 3 4v9"/>',
    mochila: '<path d="M7 8a5 5 0 0 1 10 0v12H7V8Z"/><path d="M10 5V3.5h4V5M7 13h10M10 13v2h4v-2"/>',
    bola: '<circle cx="12" cy="12" r="8.5"/><path d="m12 7.5 3.2 2.3-1.2 3.8h-4l-1.2-3.8L12 7.5ZM12 3.5v4M20 10l-4.8-.2M17.5 19l-3.5-5.4M6.5 19l3.5-5.4M4 10l4.8-.2"/>',
    mala: '<rect x="6" y="7" width="12" height="13" rx="2"/><path d="M9.5 7V4h5v3M10 11v5M14 11v5M8 20v1.5M16 20v1.5"/>',
    ferramenta: '<path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5L15 12l-3-3 2.5-2.5Z"/>',
    eletrico: '<path d="M13 2 5 13h6l-1 9 8-11h-6l1-9Z"/>',
    carro: '<path d="M4 16v-4l2.2-5h11.6L20 12v4H4Z"/><path d="M4 12h16"/><circle cx="7.5" cy="16.5" r="1.7"/><circle cx="16.5" cy="16.5" r="1.7"/>',
    fogareiro: '<path d="M4 10h16a8 8 0 0 1-16 0Z"/><path d="M8 18l-2 3M16 18l2 3M9 6c0-1.2 1-1.5 1-3M14 6c0-1.2 1-1.5 1-3"/>',
    limpeza: '<path d="M9 9h6l1 12H8L9 9ZM10 9V6h4v3M14 6l3-2M14 4h-4"/>',
    lavanderia: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="13" r="4.5"/><path d="M7 6.5h2"/>',
    guardachuva: '<path d="M3 12a9 9 0 0 1 18 0H3ZM12 12v7a2 2 0 0 1-4 0"/>',
    garrafa: '<path d="M10 2h4v3l1.5 2.5V21h-7V7.5L10 5V2Z"/><path d="M8.5 11h7"/>',
    decoracao: '<path d="M9 21h6M10 21c-3-2-4-5-3-8h10c1 3 0 6-3 8"/><path d="M12 13c0-4 2-6 4-8M12 13c0-3-1.5-5-3.5-6"/>',
    infantil: '<path d="M4 6h3l2.5 8h8.5l2-6H8"/><circle cx="10" cy="18.5" r="1.6"/><circle cx="17" cy="18.5" r="1.6"/>',
    variedade: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    eletronico: '<path d="M9 2v5M15 2v5M7 7h10v4a5 5 0 0 1-10 0V7ZM12 16v6"/>',
    sacola: '<path d="M5 8h14l-1 13H6L5 8Z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>',
    copo: '<path d="M7 3h10l-1.5 18h-7L7 3ZM7.5 8h9"/>',
    casa: '<path d="M4 11 12 4l8 7v9H4v-9Z"/><path d="M10 20v-5h4v5"/>',
    pet: '<circle cx="7" cy="9" r="1.8"/><circle cx="17" cy="9" r="1.8"/><circle cx="10" cy="5.5" r="1.6"/><circle cx="14" cy="5.5" r="1.6"/><path d="M12 12c-3 0-5 4-5 6s2 2 5 1.5c3 .5 5 .5 5-1.5s-2-6-5-6Z"/>',
    beleza: '<path d="M10 3h4v5h-4zM8 8h8v13H8z"/>',
    caixa: '<path d="M4 8 12 4l8 4v9l-8 4-8-4V8Z"/><path d="m4 8 8 4 8-4M12 12v9"/>',
    whatsapp: '<path d="M4 20l1.3-4A8 8 0 1 1 8.5 19L4 20Z"/><path d="M9 9c0 3 2.5 6 6 6l1-1.5-2-1-1 1c-1-.4-2-1.4-2.5-2.5l1-1-1-2L9 9Z"/>',
    instagram: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.8" cy="7.2" r=".6"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'
  };
  const ICON_RULES = [
    [/rel[oó]gi/, "relogio"], [/novidad|lan[cç]ament/, "novidade"], [/promo|oferta|liquida/, "preco"],
    [/cozinh|utens[ií]li|panela|talher/, "cozinha"], [/mochil/, "mochila"], [/bola|esport|fitness/, "bola"], [/mala|viagem/, "mala"],
    [/ferrament/, "ferramenta"], [/el[eé]tric|ilumina|l[aâ]mpad/, "eletrico"], [/autom[oó]v|carro|automotiv/, "carro"],
    [/fogareir|churras|camping/, "fogareiro"], [/limpez|higien/, "limpeza"], [/lavander/, "lavanderia"], [/guarda.?chuv|sombrinh/, "guardachuva"],
    [/garraf|gardaf|t[eé]rmic|squeez/, "garrafa"], [/decora|vaso|flor/, "decoracao"], [/infant|beb[eê]|crian[cç]|brinqued/, "infantil"],
    [/variedad|diverso|utilidad/, "variedade"], [/eletr[oô]nic|celular|carregador|fone/, "eletronico"], [/sacol|bolsa|embalag/, "sacola"],
    [/copo|ta[cç]a|caneca|x[ií]cara/, "copo"], [/casa|organiza|banheir/, "casa"], [/pet|animal|cachorr|gato/, "pet"], [/beleza|cosm[eé]t|perfum/, "beleza"]
  ];
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const iconFor = (name) => { const n = norm(name); const r = ICON_RULES.find(([re]) => re.test(n)); return r ? r[1] : "caixa"; };
  const svg = (key) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${I[key] || I.caixa}</svg>`;

  /* ---------- fontes ---------- */
  const FONTS = {
    montserrat: ["Montserrat", "Montserrat:wght@500;600;700;800;900"],
    poppins: ["Poppins", "Poppins:wght@500;600;700;800;900"],
    playfair: ["Playfair Display", "Playfair+Display:wght@600;700;800;900"],
    bebas: ["Bebas Neue", "Bebas+Neue"],
    dmsans: ["DM Sans", "DM+Sans:opsz,wght@9..40,500;9..40,700;9..40,800;9..40,900"],
    sora: ["Sora", "Sora:wght@500;600;700;800"]
  };
  const loadedFonts = new Set();
  function useFont(key, varName) {
    const f = FONTS[key] || FONTS.montserrat;
    if (!loadedFonts.has(key)) {
      loadedFonts.add(key);
      const l = document.createElement("link"); l.rel = "stylesheet";
      l.href = `https://fonts.googleapis.com/css2?family=${f[1]}&display=swap`; document.head.appendChild(l);
    }
    document.documentElement.style.setProperty(varName, `"${f[0]}"`);
  }

  /* ---------- configuração (o que a loja escolheu) ---------- */
  const DEF = {
    tema: "moderno", cor: store.accent || "#ff6a36", cor2: "#111827", fundo: "#ffffff", fonteTitulo: "montserrat", fonteTexto: "montserrat",
    titulo1: "CATÁLOGO", titulo2: "GERAL", ano: String(new Date().getFullYear()), frase: "Soluções que transformam sua *vida*, todos os dias.", slogan: "",
    beneficios: [["escudo", "Qualidade comprovada"], ["diamante", "Design moderno"], ["ciclo", "Praticidade que facilita"], ["caminhao", "Entrega para todo o Brasil"]],
    mostrarBeneficios: true, indice: true, porPagina: 6, etiqueta: "pilula", ordem: "categoria",
    campos: { codigo: true, preco: true, caixa: true, descricao: true, cores: true, selos: true },
    contracapa: true, ccTitulo: "Faça seu pedido", ccTexto: "Fale com a gente e receba as condições especiais para a sua loja."
  };
  const mixCfg = (r) => ({ ...DEF, ...(r || {}), campos: { ...DEF.campos, ...((r && r.campos) || {}) } });

  const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v || "") ? v : d);
  const shade = (h, f) => { const n = parseInt(h.slice(1), 16); const c = [n >> 16, n >> 8 & 255, n & 255].map((v) => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)); return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`; };
  const lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };

  /* ---------- montar as páginas ---------- */
  function render(rv) {
    const root = document.documentElement.style;
    const ac = hex(rv.cor, "#ff6a36"), c2 = hex(rv.cor2, "#111827"), bg = hex(rv.fundo, "#ffffff");
    root.setProperty("--ac", ac); root.setProperty("--ac2", shade(ac, 0.3)); root.setProperty("--ac-d", shade(ac, -0.25));
    root.setProperty("--c2", c2); root.setProperty("--paper", bg);
    root.setProperty("--ink", lum(bg) < 0.45 ? "#f5f6f8" : "#141a24"); root.setProperty("--muted", lum(bg) < 0.45 ? "#aab0bb" : "#5b6475");
    root.setProperty("--on-ac", lum(ac) > 0.62 ? "#111" : "#fff"); root.setProperty("--on-c2", lum(c2) > 0.62 ? "#111" : "#fff");
    useFont(rv.fonteTitulo, "--f-title"); useFont(rv.fonteTexto, "--f-text");
    document.body.className = `t-${["moderno", "minimal", "bloco", "ondas"].includes(rv.tema) ? rv.tema : "moderno"}${editor ? " in-editor" : ""}`;
    document.title = `${rv.titulo1 || ""} ${rv.titulo2 || ""} ${rv.ano || ""} — ${store.name || "Catálogo"}`.replace(/\s+/g, " ").trim();
    const F = rv.campos;
    const showPrices = havePrices && F.preco;
    const priceOf = (p) => (!showPrices ? null : U.discount(p) ? p.promoPrice : p.price ?? p.promoPrice ?? null);

    const initial = (store.name || "?").trim().charAt(0).toUpperCase();
    const mark = (cls = "") => (store.logo ? `<img class="mark ${cls}" src="${esc(store.logo)}" alt="">` : `<span class="mark letter ${cls}" aria-hidden="true">${esc(initial)}</span>`);
    const brand = () => `<div class="brand">${mark()}<div><b>${esc(store.name || "Catálogo")}</b>${rv.slogan ? `<small>${esc(rv.slogan)}</small>` : ""}</div></div>`;
    const hl = (t) => esc(t).replace(/\*([^*]+)\*/g, "<em>$1</em>");
    const deco = {
      top: `<svg class="deco deco-top" viewBox="0 0 600 160" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0h600v70c-90 40-170 10-260 32S120 170 0 120Z" fill="var(--c2)"/><path d="M0 120c120 50 230-10 330-26s170 10 270-28v14c-100 40-170 16-268 32S110 186 0 140Z" fill="var(--ac)"/></svg>`,
      bottom: `<svg class="deco deco-bottom" viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40c120-40 220 30 330 20S520 0 600 20v100H0Z" fill="var(--ac)"/><path d="M0 62c120-34 230 26 330 18s190-40 270-22v62H0Z" fill="var(--paper)" opacity=".94"/></svg>`
    };

    /* grupos */
    const groups = [];
    if (rv.ordem === "nome") {
      groups.push({ name: "Produtos", icon: "caixa", items: [...products].sort((a, b) => String(a.name).localeCompare(String(b.name), "pt-BR")) });
    } else {
      const byCat = new Map();
      products.forEach((p) => { const c = (p.category || "Outros").trim() || "Outros"; if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(p); });
      const news = products.filter((p) => p.isNew);
      if (news.length) groups.push({ name: "Novidades", icon: "novidade", items: news });
      [...byCat.entries()].sort((a, b) => a[0].localeCompare(b[0], "pt-BR")).forEach(([name, items]) => groups.push({ name, icon: iconFor(name), items }));
    }
    const PER = [4, 6, 9].includes(Number(rv.porPagina)) ? Number(rv.porPagina) : 6;
    const maxPages = editor ? 2 : Infinity; // na prévia do editor, só as primeiras páginas de produtos

    const pages = [];
    /* CAPA */
    const coverImg = rv.capa || store.cover || "";
    const feats = rv.mostrarBeneficios ? (rv.beneficios || []).filter((b) => b && b[1]).slice(0, 4) : [];
    pages.push(`<section class="page cover ${coverImg ? "" : "no-photo"}" aria-label="Capa">
      <div class="cv-photo" ${coverImg ? `style="background-image:url('${esc(coverImg)}')"` : ""}></div>
      <div class="cv-shade"></div>
      ${rv.tema === "ondas" ? deco.top.replace("deco-top", "deco-top cv-deco") : ""}
      <div class="cv-title">
        ${rv.tema === "minimal" || rv.tema === "bloco" ? `<div class="cv-kicker">${esc(store.name || "")}</div>` : ""}
        <h1><span class="t1">${esc(rv.titulo1 || "")}</span>${rv.titulo2 ? `<span class="t2">${esc(rv.titulo2)}</span>` : ""}</h1>
        ${rv.ano ? `<div class="cv-year"><i></i><b>${esc(String(rv.ano))}</b><i></i></div>` : ""}
        ${rv.frase ? `<p class="cv-frase">${hl(rv.frase)}</p>` : ""}
      </div>
      ${feats.length ? `<ul class="cv-feats">${feats.map(([ic, t]) => `<li><span class="cv-ic">${svg(ic)}</span><b>${esc(t)}</b></li>`).join("")}</ul>` : ""}
      ${rv.tema === "ondas" ? deco.bottom : ""}
      <footer class="cv-foot">${brand()}</footer>
    </section>`);

    /* ÍNDICE */
    const firstPage = {}; let pn = rv.indice && groups.length > 1 ? 3 : 2;
    groups.forEach((g, gi) => { firstPage[gi] = pn; pn += Math.ceil(g.items.length / PER); });
    if (rv.indice && groups.length > 1) {
      const dense = groups.length > 14;
      const heroP = products.find((p) => p.images && p.images.length) || products.find((p) => p.imageUrl);
      pages.push(`<section class="page index" aria-label="Índice">
        ${rv.tema === "ondas" ? deco.top : ""}
        <header class="ix-head"><small>${esc(store.name || "")}</small><h2>Índice</h2><p>Navegue pelas categorias e encontre tudo o que <em>você precisa</em>.</p></header>
        ${heroP && rv.tema !== "minimal" ? `<div class="ix-hero">${U.imgTag(heroP, 900, "")}</div>` : ""}
        <ol class="ix-list ${dense ? "dense" : ""}">
          ${groups.map((g, gi) => `<li><span class="ix-ic">${svg(g.icon)}</span><a href="#cat-${gi}" class="ix-name">${esc(g.name)}</a><i class="ix-dots"></i><span class="ix-pg">${String(firstPage[gi]).padStart(2, "0")}</span><a href="#cat-${gi}" class="ix-more">Ver</a></li>`).join("")}
        </ol>
        <footer class="pg-foot">${brand()}</footer>
      </section>`);
    }

    /* PRODUTOS */
    const detailLines = (p) => {
      const out = [];
      if (F.caixa && p.boxQty) out.push(`Caixa: ${p.boxQty} un.`);
      if (F.descricao) String(p.description || "").split(/\n|;|\|/).map((s) => s.trim()).filter(Boolean).slice(0, 3).forEach((s) => out.push(s));
      return out;
    };
    const tagHtml = (p) => {
      const v = priceOf(p), off = showPrices && U.discount(p);
      const price = !showPrices ? "" : v != null ? `<span class="pd-price">${off ? `<s>${U.money(p.price)}</s>` : ""}${U.money(v)}</span>` : `<span class="pd-price ask">Consulte</span>`;
      const code = F.codigo ? `<span class="pd-code">${esc(p.code)}</span>` : "";
      if (!price && !code) return "";
      return `<div class="pd-tag tag-${esc(rv.etiqueta)}">${code}${price}</div>`;
    };
    const item = (p) => {
      const off = showPrices && U.discount(p);
      const flags = F.selos ? `${p.isNew ? `<span class="pd-flag new">Novo</span>` : ""}${off ? `<span class="pd-flag off">-${off}%</span>` : p.promo || p.tagPromo ? `<span class="pd-flag off">Promo</span>` : ""}` : "";
      const cores = F.cores && (p.colors || []).length ? `<div class="pd-colors">${U.colorDots(p, 8, "sm")}<span>${p.colors.length} ${p.colors.length === 1 ? "cor" : "cores"}</span></div>` : "";
      return `<article class="pd">
        <div class="pd-img">${U.imgTag(p, PER === 9 ? 420 : 600, "")}${flags}</div>
        <h3 class="pd-name">${esc(p.name || "Produto")}</h3>
        ${tagHtml(p)}
        <div class="pd-info">${detailLines(p).map((l) => `<span>${esc(l)}</span>`).join("")}${cores}</div>
      </article>`;
    };
    let pageNo = pages.length + 1, shown = 0;
    groups.forEach((g, gi) => {
      for (let i = 0; i < g.items.length; i += PER) {
        if (shown >= maxPages) { pageNo++; continue; }
        const chunk = g.items.slice(i, i + PER);
        pages.push(`<section class="page prods per-${PER}" ${i === 0 ? `id="cat-${gi}"` : ""} aria-label="${esc(g.name)}">
          <header class="pg-head"><span class="pg-ic">${svg(g.icon)}</span><h2>${esc(g.name)}</h2><small>${i ? "continuação" : `${g.items.length} ${g.items.length === 1 ? "produto" : "produtos"}`}</small></header>
          <div class="pd-grid">${chunk.map(item).join("")}</div>
          <footer class="pg-foot"><span class="pg-n">${String(pageNo).padStart(2, "0")}</span>${brand()}</footer>
        </section>`);
        pageNo++; shown++;
      }
    });
    if (!products.length) pages.push(`<section class="page prods"><header class="pg-head"><h2>Em breve</h2></header><p class="pg-empty">Os produtos aparecem aqui assim que forem cadastrados.</p></section>`);

    /* CONTRACAPA */
    if (rv.contracapa) {
      const wa = String(store.whatsapp || "").replace(/\D/g, "");
      const fmtWa = wa.length >= 10 ? `(${wa.slice(-11, -9) || wa.slice(0, 2)}) ${wa.slice(-9, -4)}-${wa.slice(-4)}` : "";
      const site = `${location.origin}${location.pathname.replace(/revista\.html$/, "loja.html")}?loja=${encodeURIComponent(slug)}`;
      pages.push(`<section class="page back" aria-label="Contracapa">
        <div class="bk-inner">
          ${mark("bk-mark")}
          <h2>${esc(rv.ccTitulo || "Faça seu pedido")}</h2>
          ${rv.ccTexto ? `<p>${hl(rv.ccTexto)}</p>` : ""}
          <ul class="bk-contacts">
            ${fmtWa ? `<li><span class="bk-ic">${svg("whatsapp")}</span><b>${fmtWa}</b><small>WhatsApp</small></li>` : ""}
            ${store.instagram ? `<li><span class="bk-ic">${svg("instagram")}</span><b>@${esc(store.instagram)}</b><small>Instagram</small></li>` : ""}
            <li><span class="bk-ic">${svg("link")}</span><b>Catálogo online</b><small>${esc(site.replace(/^https?:\/\//, ""))}</small></li>
          </ul>
        </div>
        <footer class="bk-foot">${brand()}</footer>
      </section>`);
    }

    $("#rv-pages").innerHTML = pages.join("");
    return pages.length;
  }

  let rv = mixCfg(store.revista);
  const total = render(rv);
  $("#loading").hidden = true; $("#rv-pages").hidden = false;

  /* ---------- prévia ao vivo dentro do editor do painel ---------- */
  if (editor) {
    document.body.classList.add("in-editor");
    addEventListener("message", (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== "rv-preview") return;
      rv = mixCfg(e.data.rv); render(rv);
    });
    parent.postMessage({ type: "rv-ready" }, location.origin);
    return;
  }

  /* ---------- barra: voltar, contador, WhatsApp e PDF ---------- */
  $("#rv-bar").hidden = false;
  $("#rv-back").href = `loja.html?loja=${encodeURIComponent(slug)}`;
  const link = `${location.origin}${location.pathname}?loja=${encodeURIComponent(slug)}`;
  $("#rv-wa").href = `https://wa.me/?text=${encodeURIComponent(`Confira o nosso catálogo${store.name ? " *" + store.name + "*" : ""}: ${link}`)}`;
  const io = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) $("#rv-count").textContent = `Página ${[...document.querySelectorAll(".page")].indexOf(e.target) + 1} de ${total}`; }), { threshold: 0.5 });
  document.querySelectorAll(".page").forEach((p) => io.observe(p));
  $("#rv-count").textContent = `Página 1 de ${total}`;

  /** Antes de imprimir, carrega todas as fotos (na tela elas carregam aos poucos). */
  async function printNow() {
    const btn = $("#rv-print"); btn.disabled = true; btn.textContent = "Preparando…";
    const imgs = [...document.querySelectorAll(".page img")];
    imgs.forEach((img) => { img.loading = "eager"; });
    await Promise.race([
      Promise.all(imgs.map((img) => (img.complete ? null : new Promise((ok) => { img.addEventListener("load", ok, { once: true }); img.addEventListener("error", ok, { once: true }); })))),
      new Promise((ok) => setTimeout(ok, 15000))
    ]);
    try { await document.fonts.ready; } catch { /* segue */ }
    btn.disabled = false; btn.textContent = "Baixar PDF";
    $("#rv-tip").hidden = false; setTimeout(() => { $("#rv-tip").hidden = true; }, 8000);
    window.print();
  }
  $("#rv-print").onclick = printNow;
  if (qs.get("imprimir") === "1") setTimeout(printNow, 600);
})();
