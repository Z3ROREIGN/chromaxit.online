(() => {
  const TEMPO_CARREGAMENTO = 3500; // em milissegundos
  const $ = id => document.getElementById(id);
  const loader = $("loader"), barra = loader.querySelector(".barra");
  let inicio, acabou = false;
  function terminar() {
    acabou = true;
    loader.classList.add("fim");
    document.body.classList.remove("carregando");
  }
  function carregar(agora) {
    if (acabou) return;
    inicio ??= agora;
    const p = Math.min((agora - inicio) / TEMPO_CARREGAMENTO, 1);
    const n = Math.round(p * 100);
    $("fill").style.width = n + "%";
    $("pct").textContent = n + "%";
    barra.setAttribute("aria-valuenow", n);
    if (p < 1) return requestAnimationFrame(carregar);
    setTimeout(terminar, 400);
  }
  $("pular").onclick = terminar;
  requestAnimationFrame(carregar);
})();
