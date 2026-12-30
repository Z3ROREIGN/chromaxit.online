// Link do servidor do Discord
const LINK_DISCORD = "https://discord.gg/HJfG6fqeTD";

const $ = id => document.getElementById(id);
$("ano").textContent = new Date().getFullYear();
$("atualizar").onclick = () => location.assign("/");
if (LINK_DISCORD) { $("discord").href = LINK_DISCORD; $("discord").hidden = false; }

