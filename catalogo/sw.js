/* MV Catálogo — service worker do aplicativo instalado.
   Não guarda nada em cache: o sistema sempre carrega a versão mais nova do site.
   Só mostra uma tela amigável quando o computador está sem internet. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
const OFFLINE = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sem internet | MV Catálogo</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#111112;color:#f4f4ee;font-family:Arial,sans-serif;text-align:center;padding:24px">
<div><div style="font-size:44px;font-weight:800">mv<span style="color:#ff6a36">.</span></div>
<h1 style="font-size:20px">Sem conexão com a internet</h1>
<p style="color:#a3a2a7;max-width:340px">O MV Catálogo precisa de internet para entrar e mostrar os seus dados. Verifique a conexão e tente de novo.</p>
<button onclick="location.reload()" style="background:#ff6a36;border:0;border-radius:10px;padding:12px 20px;font-weight:700;cursor:pointer">Tentar de novo</button></div>`;
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8" } })));
});
