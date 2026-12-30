// Link do servidor do Discord
const LINK_DISCORD = "https://discord.gg/HJfG6fqeTD";
const TEMPO_CARREGAMENTO = 3500; // em milissegundos

const $ = id => document.getElementById(id);
const barra = document.querySelector(".barra");
let inicio;
function carregar(agora) {
  inicio ??= agora;
  const p = Math.min((agora - inicio) / TEMPO_CARREGAMENTO, 1);
  const n = Math.round(p * 100);
  $("fill").style.width = n + "%";
  $("pct").textContent = n + "%";
  barra.setAttribute("aria-valuenow", n);
  if (p < 1) return requestAnimationFrame(carregar);
  setTimeout(() => {
    $("loader").classList.add("fim");
    document.body.classList.remove("carregando");
  }, 400);
}
requestAnimationFrame(carregar);

$("ano").textContent = new Date().getFullYear();
$("atualizar").onclick = () => location.reload();
if (LINK_DISCORD) { $("discord").href = LINK_DISCORD; $("discord").hidden = false; }

// Faíscas subindo no fundo
const c = $("faiscas"), x = c.getContext("2d");
const ajustar = () => { c.width = innerWidth; c.height = innerHeight; };
addEventListener("resize", ajustar); ajustar();
const pontos = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), v: .0005 + Math.random() * .0015, r: 1 + Math.random() * 2.5 }));
(function desenhar() {
  x.clearRect(0, 0, c.width, c.height);
  x.fillStyle = "#ffd619";
  for (const p of pontos) {
    p.y = p.y < 0 ? 1 : p.y - p.v;
    x.fillRect(p.x * c.width, p.y * c.height, p.r, p.r * 3);
  }
  requestAnimationFrame(desenhar);
})();
