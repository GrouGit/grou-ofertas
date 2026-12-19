// JS Progressivo da Vitrine Grou — Atribuição (?src=), Filtros URLSearchParams, FAQ WAI-ARIA e Telemetria sendBeacon

(function () {
  "use strict";

  // 1. Ativa estado visual em links do menu pela URL atual
  const linksNav = document.querySelectorAll(".header-menu a, .footer-nav a");
  for (const a of linksNav) {
    if (a.href && location.href.split("#")[0] === a.href.split("#")[0] && !a.hash) {
      a.classList.add("ativo");
    }
  }

  // 2. Animação leve de entrada (translate3d)
  const animarElementos = () => {
    const items = document.querySelectorAll("[data-anime]");
    items.forEach((el, idx) => {
      const delay = Math.min(Number(el.getAttribute("data-anime")) || 0, 400);
      setTimeout(() => el.classList.add("ativo"), delay + idx * 35);
    });
  };

  // 3. FAQ Acordeão Acessível (<dl>/<dt>/<dd>)
  const faqBtns = document.querySelectorAll(".perguntas dt button");
  faqBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const expanded = btn.getAttribute("aria-expanded") === "true";
      const targetId = btn.getAttribute("aria-controls");
      const dd = targetId ? document.getElementById(targetId) : null;
      btn.setAttribute("aria-expanded", String(!expanded));
      if (dd) dd.hidden = expanded;
    });
  });

  // Foto que não carrega vira um aviso no lugar do ícone quebrado (o erro de <img> só chega na captura)
  document.addEventListener("error", (ev) => {
    const img = ev.target;
    const moldura = img?.tagName === "IMG" ? img.closest(".stage-wrap") : null;
    if (!moldura) return;
    moldura.classList.add("sem-foto");
    moldura.setAttribute("role", "img");
    moldura.setAttribute("aria-label", "Foto indisponível: " + img.alt);
  }, true);

  // Se não for a página da vitrine de ofertas, apenas anima entrada e encerra
  const topRoot = document.getElementById("vitrine-top");
  if (!topRoot) {
    animarElementos();
    return;
  }

  const CANAIS_VALIDOS = new Set(["wa", "yt", "ig", "tt", "bio"]);
  const ALIAS_CATEGORIAS = {
    setup: "tecnologia-setup-home-office",
    tech: "tecnologia-setup-home-office",
    casa: "casa-inteligente-automacao",
    utilidades: "utilidades-alta-eficiencia",
    utilitarios: "utilidades-alta-eficiencia",
    saude: "saude-treino-bem-estar",
    treino: "saude-treino-bem-estar",
  };
  const LABELS_CATEGORIA = {
    "tecnologia-setup-home-office": "Setup & Tech",
    "casa-inteligente-automacao": "Casa Inteligente",
    "utilidades-alta-eficiencia": "Utilidades",
    "saude-treino-bem-estar": "Saúde & Treino",
  };

  const qs = new URLSearchParams(window.location.search);
  const paramSrc = (qs.get("src") || "").toLowerCase().trim();
  const canalSrc = CANAIS_VALIDOS.has(paramSrc) ? paramSrc : "bio";
  const paramCatRaw = (qs.get("categoria") || "").toLowerCase().trim();
  const catInicial = ALIAS_CATEGORIAS[paramCatRaw] || (paramCatRaw in LABELS_CATEGORIA ? paramCatRaw : "todas");
  const destaqueSlug = (qs.get("destaque") || "").toLowerCase().trim();

  let todasOfertas = [];
  let categoriaAtiva = catInicial;
  const ORDENS_VALIDAS = new Set(["recentes", "menor-preco", "melhor-nota"]);
  const paramOrdem = qs.get("ordem") || "";
  let ordenacaoAtiva = ORDENS_VALIDAS.has(paramOrdem) ? paramOrdem : "recentes";
  const buscaInicial = qs.get("q") || "";
  let trackingEndpointConfigurado = null;

  // Filtro, busca e ordem ficam no endereço: voltar, recarregar e compartilhar mostram a mesma lista
  const CHAVE_POSICAO = "grou_vitrine_posicao";
  const nomeCurto = (cat) => Object.keys(ALIAS_CATEGORIAS).find((k) => ALIAS_CATEGORIAS[k] === cat) || cat;

  function gravarEstadoNoEndereco() {
    const url = new URL(location.href);
    const busca = (document.getElementById("busca")?.value || "").trim();
    const campos = {
      categoria: categoriaAtiva === "todas" ? "" : nomeCurto(categoriaAtiva),
      q: busca,
      ordem: ordenacaoAtiva === "recentes" ? "" : ordenacaoAtiva,
    };
    for (const [chave, valor] of Object.entries(campos)) {
      if (valor) url.searchParams.set(chave, valor);
      else url.searchParams.delete(chave);
    }
    history.replaceState(history.state, "", url.href);
  }

  window.addEventListener("pagehide", () => {
    try { sessionStorage.setItem(CHAVE_POSICAO, JSON.stringify({ url: location.href, y: window.scrollY })); } catch {}
  });

  // Os cards chegam depois do carregamento, então o navegador não consegue repor a rolagem sozinho
  function reporPosicao() {
    if (performance.getEntriesByType("navigation")[0]?.type !== "back_forward") return;
    try {
      const salvo = JSON.parse(sessionStorage.getItem(CHAVE_POSICAO) || "null");
      if (salvo?.url === location.href) window.scrollTo({ top: salvo.y, behavior: "instant" });
    } catch {}
  }

  function esc(str) {
    const d = document.createElement("div");
    d.textContent = str || "";
    return d.innerHTML;
  }

  function detectarDispositivo() {
    const ua = navigator.userAgent || "";
    if (/tablet|ipad/i.test(ua)) return "tablet";
    if (/mobi|android|iphone/i.test(ua)) return "mobile";
    return "desktop";
  }

  function obterTrackingEndpoint() {
    if (window.TRACKING_ENDPOINT) return String(window.TRACKING_ENDPOINT).trim();
    if (trackingEndpointConfigurado) return trackingEndpointConfigurado;
    if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
      return "http://127.0.0.1:3333/api/telemetria/clique";
    }
    return "";
  }

  function registrarCliqueOferta(slug, src) {
    const endpoint = obterTrackingEndpoint();
    if (!endpoint || !slug) return;
    const corpo = JSON.stringify({
      slug,
      canal_src: src || canalSrc,
      dispositivo: detectarDispositivo(),
    });
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(endpoint, new Blob([corpo], { type: "application/json" }));
        return;
      }
    } catch { /* fallback */ }
    try {
      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: corpo,
        keepalive: true,
      }).catch(() => {});
    } catch { /* ignore */ }
  }

  function extrairNumeroPreco(o) {
    if (typeof o.preco_num === "number" && Number.isFinite(o.preco_num) && o.preco_num > 0) return o.preco_num;
    const limpo = String(o.preco || "").replace(/R\$\s*/gi, "").replace(/\./g, "").replace(",", ".").trim();
    const n = Number(limpo);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function formatarValorSemSimbolo(o) {
    const raw = String(o.preco || "").replace(/R\$\s*/gi, "").trim();
    if (raw) return raw;
    const num = extrairNumeroPreco(o);
    if (num === null) return "Conferir";
    return num.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatarData(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR");
  }

  function atualizarContadores(lista) {
    const counts = {
      todas: lista.length,
      "tecnologia-setup-home-office": 0,
      "casa-inteligente-automacao": 0,
      "utilidades-alta-eficiencia": 0,
      "saude-treino-bem-estar": 0,
    };
    for (const o of lista) {
      if (o.categoria && o.categoria in counts) counts[o.categoria] += 1;
    }
    for (const [k, v] of Object.entries(counts)) {
      const el = document.getElementById("cnt-" + k);
      if (el) el.textContent = String(v);
    }
  }

  function cardHtml(o) {
    const hrefFinal = (o.links_canal && o.links_canal[canalSrc]) || o.link_afiliado;
    const catLabel = LABELS_CATEGORIA[o.categoria] || o.categoria_label || "Curadoria";
    const badgeRight = o.full === true ? "⚡ FULL" : "";
    const notaTxt = o.nota ? "★ " + Number(o.nota).toFixed(1).replace(".", ",") : "";
    const repTexto = o.selo_reputacao
      ? o.selo_reputacao
      : o.reputacao
        ? `Reputação ${o.reputacao}%`
        : "";

    const precoAtualNum = extrairNumeroPreco(o);
    const precoAntNum = extrairNumeroPreco({ preco: o.preco_anterior, preco_num: o.prev_num });
    const descCalc = precoAntNum && precoAtualNum && precoAntNum > precoAtualNum
      ? Math.round(((precoAntNum - precoAtualNum) / precoAntNum) * 100)
      : 0;
    const descPct = descCalc >= 5 ? (Number(o.desconto_pct) >= 5 ? Number(o.desconto_pct) : descCalc) : 0;
    const temDesconto = Boolean(o.preco_anterior && precoAntNum && precoAtualNum && precoAntNum > precoAtualNum && descPct >= 5);
    const economiaTxt = temDesconto
      ? (precoAntNum - precoAtualNum).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : "";
    const valStr = formatarValorSemSimbolo(o);
    const ehNumero = valStr !== "Conferir";
    const mpLabel = o.marketplace_label || "Mercado Livre";
    const tem3d = Boolean(o.interativo_3d);

    return `
      <article class="offer-card" data-anime="150">
        <div class="card-badges-top">
          <span class="badge-cat-top">${esc(catLabel)}</span>
          ${badgeRight ? `<span class="badge-status-top">${esc(badgeRight)}</span>` : ""}
        </div>
        <div class="stage-wrap">
          <img src="${esc(o.imagem)}" alt="${esc(o.titulo)}" width="400" height="300" loading="lazy" />
          ${tem3d ? `<span class="badge-3d">3D Interativo</span><button type="button" class="btn-ver-3d" data-ver3d="${esc(o.slug)}" aria-label="Ver ${esc(o.titulo)} em 3D">Ver em 3D</button>` : ""}
        </div>
        <div class="card-body">
          <h3 class="offer-title font-1-m-b" title="${esc(o.titulo)}">
            <span class="offer-title-text">${esc(o.titulo)}</span>
          </h3>
          <dl class="oferta-specs font-2-xs cor-4 tabular-nums">
            <div class="oferta-specs-group">
              ${notaTxt ? `<dt class="rating-pill">${esc(notaTxt)}</dt>` : ""}
              ${repTexto ? `<dd class="rep-pill font-1-xs">${esc(repTexto)}</dd>` : ""}
            </div>
          </dl>
          <div class="price-block">
            ${temDesconto ? `
              <div class="price-anchor tabular-nums">
                <del class="font-2-xs cor-4">${esc(o.preco_anterior)}</del>
                ${descPct > 0 ? `<span class="discount-tag">-${descPct}% OFF</span>` : ""}
              </div>
            ` : ""}
            <div class="price-main tabular-nums">
              ${ehNumero ? '<span class="price-currency">R$</span>' : ""}
              <span class="font-1-xl">${esc(valStr)}</span>
            </div>
            ${temDesconto ? `<div class="font-2-xs cor-4">Economia de R$ ${esc(economiaTxt)}</div>` : ""}
          </div>
          <a class="botao seta offer-cta" data-slug="${esc(o.slug)}" data-src="${esc(canalSrc)}" href="${esc(hrefFinal)}" target="_blank" rel="noopener noreferrer">
            <span>Ver oferta no ${esc(mpLabel)} &#8599;</span>
          </a>
          <a class="link-analise-tecnica" href="./produto/${esc(o.slug)}.html?src=${esc(canalSrc)}">Ver análise técnica</a>
        </div>
      </article>
    `;
  }

  function renderizar(lista) {
    const rest = document.getElementById("vitrine-rest");
    if (!lista.length) {
      topRoot.innerHTML = '<div class="empty-state">Nenhuma oferta encontrada para essa busca ou filtro.</div>';
      if (rest) rest.innerHTML = "";
      return;
    }
    const corte = window.innerWidth >= 1024 ? 3 : window.innerWidth >= 640 ? 2 : 1;
    topRoot.innerHTML = lista.slice(0, corte).map(cardHtml).join("");
    if (rest) rest.innerHTML = lista.slice(corte).map(cardHtml).join("");
    animarElementos();
  }

  function aplicarFiltros() {
    const buscaEl = document.getElementById("busca");
    const q = buscaEl ? buscaEl.value.trim().toLowerCase() : "";
    const clearBtn = document.getElementById("btn-limpar-busca");
    if (clearBtn) clearBtn.classList.toggle("visivel", q.length > 0);

    let filtradas = todasOfertas.filter((o) => {
      const okBusca = !q || (o.titulo || "").toLowerCase().includes(q) || (LABELS_CATEGORIA[o.categoria] || "").toLowerCase().includes(q);
      const okCat = categoriaAtiva === "todas" || (o.categoria || "") === categoriaAtiva;
      return okBusca && okCat;
    });

    if (ordenacaoAtiva === "menor-preco") {
      filtradas = [...filtradas].sort((a, b) => (extrairNumeroPreco(a) ?? 999999) - (extrairNumeroPreco(b) ?? 999999));
    } else if (ordenacaoAtiva === "melhor-nota") {
      filtradas = [...filtradas].sort((a, b) => (Number(b.nota) || 0) - (Number(a.nota) || 0));
    } else {
      filtradas = [...filtradas].sort((a, b) => new Date(b.data || 0).getTime() - new Date(a.data || 0).getTime());
    }

    if (destaqueSlug) {
      filtradas = [...filtradas].sort((a, b) => Number(b.slug === destaqueSlug) - Number(a.slug === destaqueSlug));
    }

    renderizar(filtradas);
  }

  for (const cid of ["vitrine-top", "vitrine-rest"]) {
    const el = document.getElementById(cid);
    if (!el) continue;
    el.addEventListener("click", (e) => {
      const link = e.target.closest("a.offer-cta");
      if (!link) return;
      registrarCliqueOferta(link.getAttribute("data-slug"), link.getAttribute("data-src"));
    });
  }

  const mudouFiltro = () => {
    gravarEstadoNoEndereco();
    aplicarFiltros();
  };

  // Os controles seguem o endereço, e não o que o navegador lembrou do formulário
  document.querySelectorAll('input[name="categoria"]').forEach((radio) => {
    radio.checked = radio.value === categoriaAtiva;
    radio.addEventListener("change", () => {
      categoriaAtiva = radio.value || "todas";
      mudouFiltro();
    });
  });

  const buscaInput = document.getElementById("busca");
  if (buscaInput) {
    buscaInput.value = buscaInicial;
    buscaInput.addEventListener("input", mudouFiltro);
  }

  const btnLimpar = document.getElementById("btn-limpar-busca");
  if (btnLimpar && buscaInput) {
    btnLimpar.addEventListener("click", () => {
      buscaInput.value = "";
      buscaInput.focus();
      mudouFiltro();
    });
  }

  const ordemSel = document.getElementById("ordem");
  if (ordemSel) {
    ordemSel.value = ordenacaoAtiva;
    ordemSel.addEventListener("change", (e) => {
      ordenacaoAtiva = e.target.value || "recentes";
      mudouFiltro();
    });
  }

  let ultimoCorte = window.innerWidth >= 1024 ? 3 : window.innerWidth >= 640 ? 2 : 1;
  window.addEventListener("resize", () => {
    const novoCorte = window.innerWidth >= 1024 ? 3 : window.innerWidth >= 640 ? 2 : 1;
    if (novoCorte !== ultimoCorte) {
      ultimoCorte = novoCorte;
      aplicarFiltros();
    }
  });

  // ===== Modal de Inspeção 3D ("Ver em 3D"): modelo .glb (Three.js local) ou pacote multi-ângulo arrastável =====
  let modal3d = null;
  let viewerAtivo = null;
  let focoAnterior = null;

  function fechar3d() {
    if (!modal3d) return;
    if (viewerAtivo && viewerAtivo.destruir) viewerAtivo.destruir();
    viewerAtivo = null;
    modal3d.remove();
    modal3d = null;
    document.removeEventListener("keydown", teclaModal3d);
    if (focoAnterior && focoAnterior.focus) focoAnterior.focus();
  }

  function teclaModal3d(ev) {
    if (ev.key === "Escape") fechar3d();
  }

  async function abrir3d(slug) {
    const o = todasOfertas.find((x) => x.slug === slug);
    if (!o) return;
    fechar3d();
    focoAnterior = document.activeElement;
    const hrefFinal = (o.links_canal && o.links_canal[canalSrc]) || o.link_afiliado;
    const mpLabel = o.marketplace_label || "Mercado Livre";
    modal3d = document.createElement("div");
    modal3d.className = "modal-3d";
    modal3d.setAttribute("role", "dialog");
    modal3d.setAttribute("aria-modal", "true");
    modal3d.setAttribute("aria-label", "Inspeção 3D: " + o.titulo);
    modal3d.innerHTML = `
      <div class="modal-3d-box">
        <button type="button" class="modal-3d-fechar" aria-label="Fechar">&times;</button>
        <div class="modal-3d-titulo">${esc(o.titulo)}</div>
        <div class="modal-3d-palco" id="palco-3d" aria-live="polite"><span class="modal-3d-loading">Carregando mostruário…</span></div>
        <div class="modal-3d-dica" id="dica-3d">Arraste para girar • use os botões para dar zoom</div>
        <div class="modal-3d-acoes">
          <button type="button" class="botao secundario" id="zoom-menos" aria-label="Diminuir zoom">−</button>
          <button type="button" class="botao secundario" id="zoom-mais" aria-label="Aumentar zoom">+</button>
          <a class="botao seta offer-cta" data-slug="${esc(o.slug)}" data-src="${esc(canalSrc)}" href="${esc(hrefFinal)}" target="_blank" rel="noopener noreferrer"><span>Ver oferta no ${esc(mpLabel)}</span></a>
        </div>
      </div>`;
    document.body.appendChild(modal3d);
    document.addEventListener("keydown", teclaModal3d);
    modal3d.addEventListener("click", (ev) => { if (ev.target === modal3d) fechar3d(); });
    modal3d.querySelector(".modal-3d-fechar").addEventListener("click", fechar3d);
    modal3d.querySelector(".modal-3d-fechar").focus();
    const palco = modal3d.querySelector("#palco-3d");

    if (o.modelo_3d && o.modelo_3d_aprovado) {
      try {
        const mod = await import("./viewer3d.js");
        palco.innerHTML = "";
        viewerAtivo = await mod.montarModelViewerAr(palco, o.modelo_3d, {
          titulo: o.titulo,
          onErro: () => { palco.innerHTML = '<span class="modal-3d-loading">Não foi possível carregar o modelo 3D.</span>'; },
        });
        modal3d.querySelector("#zoom-mais").addEventListener("click", () => viewerAtivo?.zoom?.(0.85));
        modal3d.querySelector("#zoom-menos").addEventListener("click", () => viewerAtivo?.zoom?.(1.18));
        return;
      } catch {
        palco.innerHTML = "";
      }
    }

    // Fallback: pacote multi-ângulo (giro por arraste, zoom por botões/roda)
    const imgs = Array.isArray(o.angulos) && o.angulos.length ? o.angulos : [o.imagem];
    let idx = 0;
    let zoom = 1;
    palco.innerHTML = `<img class="modal-3d-img" alt="${esc(o.titulo)}" src="${esc(imgs[0])}" draggable="false" />`;
    const img = palco.querySelector("img");
    const aplicarZoom = () => { img.style.transform = `scale(${zoom})`; };
    modal3d.querySelector("#zoom-mais").addEventListener("click", () => { zoom = Math.min(3, zoom + 0.25); aplicarZoom(); });
    modal3d.querySelector("#zoom-menos").addEventListener("click", () => { zoom = Math.max(1, zoom - 0.25); aplicarZoom(); });
    palco.addEventListener("wheel", (ev) => { ev.preventDefault(); zoom = Math.min(3, Math.max(1, zoom + (ev.deltaY < 0 ? 0.15 : -0.15))); aplicarZoom(); }, { passive: false });
    let xIni = null;
    let idxIni = 0;
    palco.addEventListener("pointerdown", (ev) => { xIni = ev.clientX; idxIni = idx; palco.setPointerCapture(ev.pointerId); });
    palco.addEventListener("pointermove", (ev) => {
      if (xIni === null) return;
      const passos = Math.round((ev.clientX - xIni) / 70);
      const novo = (((idxIni - passos) % imgs.length) + imgs.length) % imgs.length;
      if (novo !== idx) { idx = novo; img.src = imgs[idx]; }
    });
    const soltar = () => { xIni = null; };
    palco.addEventListener("pointerup", soltar);
    palco.addEventListener("pointercancel", soltar);
  }

  document.addEventListener("click", (ev) => {
    const btn = ev.target.closest && ev.target.closest("[data-ver3d]");
    if (btn) abrir3d(btn.getAttribute("data-ver3d"));
  });

  async function iniciar() {
    try {
      const resp = await fetch("ofertas.json", { cache: "no-store" });
      const dados = await resp.json();
      trackingEndpointConfigurado = dados.tracking_endpoint || null;

      const vipCta = document.getElementById("vip-cta");
      const heroVip = document.getElementById("hero-vip-btn");
      const headerVip = document.getElementById("header-vip-link");
      if (dados.whatsapp_convite_url) {
        if (vipCta) {
          vipCta.innerHTML = `<a class="botao secundario seta" href="${esc(dados.whatsapp_convite_url)}" target="_blank" rel="noopener noreferrer"><span>Entrar no Grupo VIP</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg></a>`;
        }
        for (const el of [heroVip, headerVip]) {
          if (el) {
            el.href = dados.whatsapp_convite_url;
            el.target = "_blank";
            el.rel = "noopener noreferrer";
          }
        }
      } else if (vipCta) {
        vipCta.innerHTML = '<span class="font-2-xs cor-4">Convite VIP em atualização.</span>';
      }

      todasOfertas = Array.isArray(dados.ofertas) ? dados.ofertas : [];
      atualizarContadores(todasOfertas);
      aplicarFiltros();
      reporPosicao();
    } catch {
      topRoot.innerHTML = '<div class="empty-state">Não foi possível carregar as ofertas no momento.</div>';
    }
  }

  iniciar();
})();
