/* Revista: o catálogo em páginas A4 (capa, índice e páginas de produtos), para apresentar e baixar em PDF. */
(async () => {
  const { $, esc } = U;
  const qs = new URLSearchParams(location.search);
  const slug = qs.get("loja") || "";
  const fail = (msg) => { $("#loading").hidden = true; $("#unavailable").hidden = false; if (msg) $("#unavailable-msg").textContent = msg; };
  if (!slug) return fail("Endereço incompleto. Confira o link recebido.");

  let cat;
  try { cat = await DB.getCatalogBySlug(slug); } catch { return fail("Não foi possível carregar o catálogo. Tente novamente."); }
  if (!cat) return fail("Catálogo não encontrado.");
  if (DB.accessStatus(cat) !== "ativo") return fail("Este catálogo está temporariamente fora do ar.");
  const store = cat.store || {};
  const rv = { titulo1: "CATÁLOGO", titulo2: "GERAL", ano: String(new Date().getFullYear()), frase: "Soluções que transformam sua *vida*, todos os dias.",
    slogan: "", beneficios: [["escudo", "Qualidade comprovada"], ["diamante", "Design moderno"], ["ciclo", "Praticidade que facilita"], ["caminhao", "Entrega para todo o Brasil"]],
    ...(store.revista || {}) };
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
  const showPrices = !!prices || !!pub;
  const priceOf = (p) => (!showPrices ? null : U.discount(p) ? p.promoPrice : p.price ?? p.promoPrice ?? null);

  /* ---------- cores da loja ---------- */
  const accent = /^#[0-9a-f]{6}$/i.test(store.accent || "") ? store.accent : "#ff6a36";
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const c = [n >> 16, n >> 8 & 255, n & 255].map((v) => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)); return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`; };
  const root = document.documentElement.style;
  root.setProperty("--ac", accent); root.setProperty("--ac2", shade(accent, 0.28)); root.setProperty("--ac-d", shade(accent, -0.25));
  document.title = `${rv.titulo1} ${rv.titulo2} ${rv.ano} — ${store.name || "Catálogo"}`.trim();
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
    guardachuva: '<path d="M3 12a9 9 0 0 1 18 0H3ZM12 12v7a2 2 0 0 1-4 0M12 3v0"/>',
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
    caixa: '<path d="M4 8 12 4l8 4v9l-8 4-8-4V8Z"/><path d="m4 8 8 4 8-4M12 12v9"/>'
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
  const svg = (key, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${I[key] || I.caixa}</svg>`;

  /* ---------- marca da loja ---------- */
  const initial = (store.name || "?").trim().charAt(0).toUpperCase();
  const mark = (cls = "") => (store.logo ? `<img class="mark ${cls}" src="${esc(store.logo)}" alt="">` : `<span class="mark letter ${cls}" aria-hidden="true">${esc(initial)}</span>`);
  const brand = (dark) => `<div class="brand ${dark ? "on-dark" : ""}">${mark()}<div><b>${esc(store.name || "Catálogo")}</b>${rv.slogan ? `<small>${esc(rv.slogan)}</small>` : ""}</div></div>`;
  /** "texto com *destaque*" → destaque na cor da loja */
  const hl = (t) => esc(t).replace(/\*([^*]+)\*/g, "<em>$1</em>");

  /* ---------- enfeites (ondas) ---------- */
  const waveTop = `<svg class="wave wave-top" viewBox="0 0 600 160" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0h600v70c-90 40-170 10-260 32S120 170 0 120Z" fill="var(--navy)"/><path d="M0 120c120 50 230-10 330-26s170 10 270-28v14c-100 40-170 16-268 32S110 186 0 140Z" fill="var(--ac)"/><path d="M0 140c110 46 220 0 330-14s180 6 270-24v8c-92 32-170 20-268 32S118 196 0 152Z" fill="var(--ac2)" opacity=".7"/></svg>`;
  const waveBottom = `<svg class="wave wave-bottom" viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40c120-40 220 30 330 20S520 0 600 20v100H0Z" fill="var(--ac)"/><path d="M0 62c120-34 230 26 330 18s190-40 270-22v62H0Z" fill="#fff" opacity=".92"/></svg>`;
  const swoosh = `<svg class="swoosh" viewBox="0 0 300 120" aria-hidden="true"><path d="M0 0h150C110 20 60 50 0 110Z" fill="var(--ac)"/><path d="M0 110C60 52 120 24 300 8" fill="none" stroke="var(--ac2)" stroke-width="3" opacity=".8"/></svg>`;

  /* ---------- agrupar por categoria (novidades e promoções primeiro) ---------- */
  const groups = [];
  const byCat = new Map();
  products.forEach((p) => { const c = (p.category || "Outros").trim() || "Outros"; if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(p); });
  const news = products.filter((p) => p.isNew);
  if (news.length) groups.push({ name: "Novidades", icon: "novidade", items: news });
  [...byCat.entries()].sort((a, b) => a[0].localeCompare(b[0], "pt-BR")).forEach(([name, items]) => groups.push({ name, icon: iconFor(name), items }));
  const PER = 6;

  /* ---------- páginas ---------- */
  const pages = [];
  // CAPA
  const coverImg = store.revista && store.revista.capa ? store.revista.capa : store.cover || "";
  const feats = (rv.beneficios || []).filter((b) => b && b[1]).slice(0, 4);
  pages.push(`<section class="page cover" aria-label="Capa">
    <div class="cv-photo" ${coverImg ? `style="background-image:url('${esc(coverImg)}')"` : ""}></div>
    <div class="cv-shade"></div>
    ${waveTop.replace("wave-top", "wave-top cv-wave")}
    <div class="cv-title">
      <h1><span class="t1">${esc(rv.titulo1)}</span>${rv.titulo2 ? `<span class="t2">${esc(rv.titulo2)}</span>` : ""}</h1>
      ${rv.ano ? `<div class="cv-year"><i></i><b>${esc(String(rv.ano).split("").join(" "))}</b><i></i></div>` : ""}
      ${rv.frase ? `<p class="cv-frase">${hl(rv.frase)}</p>` : ""}
    </div>
    ${feats.length ? `<ul class="cv-feats">${feats.map(([ic, t]) => `<li><span class="cv-ic">${svg(ic)}</span><b>${esc(t)}</b></li>`).join("")}</ul>` : ""}
    ${waveBottom}
    <footer class="cv-foot">${brand(false)}</footer>
  </section>`);

  // ÍNDICE (o número de página de cada categoria é calculado depois)
  const firstPage = {}; let pn = 3; // 1 = capa, 2 = índice
  groups.forEach((g, gi) => { firstPage[gi] = pn; pn += Math.ceil(g.items.length / PER); });
  const big = groups.length > 14;
  const heroP = products.find((p) => p.images && p.images.length) || products.find((p) => p.imageUrl);
  pages.push(`<section class="page index" aria-label="Índice">
    ${waveTop}
    <header class="ix-head"><h2>ÍNDICE</h2><p>Navegue por categorias e encontre<br>tudo o que <em>você precisa.</em></p></header>
    ${heroP ? `<div class="ix-hero">${U.imgTag(heroP, 900, "")}</div>` : ""}
    <ol class="ix-list ${big ? "dense" : ""}">
      ${groups.map((g, gi) => `<li><span class="ix-ic">${svg(g.icon)}</span><a href="#cat-${gi}" class="ix-name">${esc(g.name)}</a><i class="ix-dots"></i><span class="ix-pg">${firstPage[gi]}</span><a href="#cat-${gi}" class="ix-more">Veja mais</a></li>`).join("")}
    </ol>
    <footer class="pg-foot">${brand(false)}</footer>
  </section>`);

  // PRODUTOS
  const detailLines = (p) => {
    const out = [];
    if (p.boxQty) out.push(`CAIXA: ${p.boxQty}.`);
    String(p.description || "").split(/\n|;|\|/).map((s) => s.trim()).filter(Boolean).slice(0, 3).forEach((s) => out.push(s.toUpperCase()));
    return out;
  };
  const item = (p) => {
    const v = priceOf(p), off = showPrices && U.discount(p);
    const cores = (p.colors || []).length ? `<div class="pd-colors">${U.colorDots(p, 8, "sm")}<span>${p.colors.length} ${p.colors.length === 1 ? "cor" : "cores"}</span></div>` : "";
    return `<article class="pd">
      <div class="pd-img">${U.imgTag(p, 600, "")}${p.isNew ? `<span class="pd-flag new">NOVO</span>` : ""}${off ? `<span class="pd-flag off">-${off}%</span>` : p.promo || p.tagPromo ? `<span class="pd-flag off">PROMO</span>` : ""}</div>
      <h3 class="pd-name">${esc(p.name || "Produto")}</h3>
      <div class="pd-tag"><span class="pd-code">${esc(p.code)}</span>${v != null ? `<span class="pd-price">${off ? `<s>${U.money(p.price)}</s>` : ""}${U.money(v)}</span>` : `<span class="pd-price ask">Consulte</span>`}${mark("pd-mark")}</div>
      <div class="pd-info">${detailLines(p).map((l) => `<span>${esc(l)}</span>`).join("")}${cores}</div>
    </article>`;
  };
  let pageNo = 3;
  groups.forEach((g, gi) => {
    for (let i = 0; i < g.items.length; i += PER) {
      const chunk = g.items.slice(i, i + PER);
      pages.push(`<section class="page prods" ${i === 0 ? `id="cat-${gi}"` : ""} aria-label="${esc(g.name)}">
        ${swoosh}
        <header class="pg-head"><span class="pg-ic">${svg(g.icon)}</span><h2>${esc(g.name)}</h2>${i ? `<small>continuação</small>` : ""}</header>
        <div class="pd-grid">${chunk.map(item).join("")}</div>
        <footer class="pg-foot"><span class="pg-n">${pageNo}</span>${brand(false)}</footer>
      </section>`);
      pageNo++;
    }
  });
  if (!products.length) pages.push(`<section class="page prods"><header class="pg-head"><h2>Em breve</h2></header><p class="pg-empty">Os produtos aparecem aqui assim que forem cadastrados.</p></section>`);

  $("#rv-pages").innerHTML = pages.join("");
  $("#loading").hidden = true; $("#rv-pages").hidden = false; $("#rv-bar").hidden = false;

  /* ---------- barra: voltar, contador, WhatsApp e PDF ---------- */
  const total = pages.length;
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
    btn.disabled = false; btn.textContent = "Baixar PDF";
    $("#rv-tip").hidden = false; setTimeout(() => { $("#rv-tip").hidden = true; }, 8000);
    window.print();
  }
  $("#rv-print").onclick = printNow;
  if (qs.get("imprimir") === "1") setTimeout(printNow, 600);
})();
