(() => {
// Faíscas subindo no fundo
const c = document.getElementById("faiscas"), x = c.getContext("2d");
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

})();
