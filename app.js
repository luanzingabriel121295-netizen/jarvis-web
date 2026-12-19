"use strict";
const $ = id => document.getElementById(id);
const key = "jarvis.local.account.v1";
const lights = ["Sala","Quarto","Cozinha"].map(name => ({name,on:false,color:"#249dff",brightness:100}));
const hex = bytes => Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
const unhex = s => new Uint8Array(s.match(/../g).map(v=>parseInt(v,16)));
async function derive(password,salt) {
  const material = await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
  return hex(new Uint8Array(await crypto.subtle.deriveBits(
    {name:"PBKDF2",salt,iterations:210000,hash:"SHA-256"},material,256)));
}
function account() {
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
}
function setupLogin() {
  const protectedContext = window.isSecureContext && !!window.crypto?.subtle;
  $("auth").hidden = !protectedContext;
  $("demoAccess").hidden = protectedContext;
  if (!protectedContext) {
    $("heading").textContent = "Acesso de teste";
    return;
  }
  const exists = !!account();
  $("heading").textContent = exists ? "Acesso ao sistema" : "Crie sua conta";
  $("authButton").textContent = exists ? "Entrar" : "Criar conta";
  $("password").autocomplete = exists ? "current-password" : "new-password";
}
let unlocked = false;
let bridge = null;
async function bridgeRequest(path, body) {
  if (!bridge || !unlocked) throw new Error("Conecte ao MARK primeiro.");
  const response = await fetch(bridge.url + path, {
    method: body ? "POST" : "GET",
    headers: {"Authorization":"Bearer " + bridge.token, "Content-Type":"application/json"},
    body: body ? JSON.stringify(body) : undefined,
    cache:"no-store", redirect:"error", signal:AbortSignal.timeout(10000)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Falha na conexão.");
  return data;
}
function disconnectBridge() {
  bridge = null;
  $("pairToken").value = "";
  $("disconnect").hidden = true;
  $("pairForm").hidden = false;
  $("connectionStatus").textContent = "Desconectado.";
}
$("pairForm").onsubmit = async e => {
  e.preventDefault();
  try {
    const url = new URL($("endpoint").value);
    if (url.protocol !== "https:" || !url.hostname.endsWith(".ts.net") || url.port ||
        url.username || url.password || url.search || url.hash ||
        url.pathname !== "/") throw new Error("Informe a origem HTTPS privada .ts.net da ponte.");
    bridge = {url:url.origin, token:$("pairToken").value.trim()};
    const data = await bridgeRequest("/v1/status");
    syncLights(data.lights);
    $("pairToken").value = "";
    $("pairForm").hidden = true;
    $("disconnect").hidden = false;
    $("connectionStatus").textContent = "Conectado ao MARK.";
  } catch (err) {
    bridge = null;
    $("connectionStatus").textContent = "Falha ao conectar. Confira o endereço, o código e a rede privada.";
  }
};
$("disconnect").onclick = disconnectBridge;
$("systemCheck").onclick = async () => {
  try {
    const data = await bridgeRequest("/v1/system");
    $("connectionStatus").textContent = `MARK conectado · CPU ${data.cpu}% · RAM ${data.ram}%`;
  } catch (err) { $("connectionStatus").textContent = err.message || "Falha na consulta."; }
};
function syncLights(values) {
  if (!values) return;
  lights.forEach(l => {
    const v = values[normalize(l.name)];
    if (v) { l.on=v.on; l.color=colors[v.color] || l.color; l.brightness=v.brightness; }
  });
  render();
}
function enterDashboard() {
  unlocked = true;
  $("password").value = ""; $("authError").textContent = "";
  $("login").hidden = true; $("dashboard").hidden = false; $("logout").hidden = false;
  render();
}
$("demoButton").onclick = () => {
  if (window.isSecureContext && window.crypto?.subtle) return;
  enterDashboard();
  $("status").textContent = "Modo de teste ativo. Nenhuma senha foi salva.";
};
$("auth").addEventListener("submit",async e=>{
  e.preventDefault();
  const user = $("user").value.trim(), password = $("password").value;
  if (!user || password.length < 8) { $("authError").textContent="Use um nome e senha de 8 caracteres ou mais."; return; }
  $("authButton").disabled=true;
  try {
    if (!crypto.subtle) throw new Error("Abra o app por HTTPS para proteger a senha.");
    const record=account();
    if (!record) {
      const salt=crypto.getRandomValues(new Uint8Array(16));
      localStorage.setItem(key,JSON.stringify({user,salt:hex(salt),hash:await derive(password,salt)}));
    } else if (record.user!==user || await derive(password,unhex(record.salt))!==record.hash) {
      $("authError").textContent="Usuário ou senha incorretos."; return;
    }
    enterDashboard();
  } catch(err) { $("authError").textContent=err.message || "Não foi possível entrar."; }
  finally { $("authButton").disabled=false; }
});
let recognition;
function stopVoice() { if (recognition) { recognition.abort(); recognition=null; } }
$("logout").onclick=()=>{
  unlocked=false; stopVoice(); disconnectBridge();
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  $("login").hidden=false; $("dashboard").hidden=true; $("logout").hidden=true;
  $("command").value=""; setupLogin();
};
const colors = {azul:"#249dff",verde:"#27d875",vermelha:"#ff3535",roxa:"#a35cff",amarela:"#ffcf36",branca:"#ffffff"};
function render() {
  $("lights").replaceChildren();
  lights.forEach(light=>{
    const card=document.createElement("section"); card.className="light";
    card.innerHTML='<div class="light-head"><strong></strong><input type="checkbox" aria-label="Ligar luz"></div><div class="controls"><label>Cor<select></select></label><label>Brilho<input type="range" min="0" max="100"></label></div>';
    card.querySelector("strong").textContent=light.name;
    const toggle=card.querySelector("input[type=checkbox]"), select=card.querySelector("select"), range=card.querySelector("input[type=range]");
    toggle.checked=light.on;
    Object.entries(colors).forEach(([name,value])=>select.add(new Option(name,value)));
    select.value=light.color; range.value=light.brightness;
    toggle.onchange=()=>{light.on=toggle.checked; if (bridge) sendLight(light);};
    select.onchange=()=>{light.color=select.value; if (bridge) sendLight(light);};
    range.onchange=()=>{light.brightness=Number(range.value); if (bridge) sendLight(light);};
    $("lights").append(card);
  });
}
async function sendLight(light) {
  const name = normalize(light.name);
  const color = Object.entries(colors).find(([,value])=>value===light.color)?.[0] || "azul";
  const text = light.on ? `Jarvis, coloque a luz de ${name} ${color} em ${light.brightness}%` :
    `Jarvis, apague a luz de ${name}`;
  try {
    const data = await bridgeRequest("/v1/command",{text});
    syncLights(data.lights);
    $("status").textContent = data.result;
  } catch { $("status").textContent = "Falha ao atualizar o MARK."; }
}
const scenes = {
  relax: {color:"#ffcf36", brightness:45, on:true, label:"Relaxar"},
  focus: {color:"#ffffff", brightness:90, on:true, label:"Estudar"},
  night: {color:"#a35cff", brightness:15, on:true, label:"Noturno"},
  off: {color:"#249dff", brightness:0, on:false, label:"Apagar tudo"}
};
document.querySelectorAll("[data-scene]").forEach(button => {
  button.onclick = () => {
    if (!unlocked) return;
    const scene = scenes[button.dataset.scene];
    if (!scene) return;
    lights.forEach(light => {
      light.on = scene.on;
      if (scene.on) { light.color = scene.color; light.brightness = scene.brightness; }
    });
    render();
    $("status").textContent = "Cena aplicada · " + scene.label;
  };
});
function normalize(s) { return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim(); }
function normalizeCommand(input) {
  return normalize(input).replace(/^\s*(jarvis|jarvi|jarviz|jarves|jervis|javis)\b/, "jarvis");
}
async function command(input) {
  if (!unlocked) return;
  const text = normalizeCommand(input);
  if (!/^jarvis\b/.test(text)) {
    $("status").textContent = "Comece com Jarvis. Exemplo: Jarvis, deixe a sala verde.";
    return;
  }
  if (bridge) {
    try {
      const data = await bridgeRequest("/v1/command", {text});
      syncLights(data.lights);
      $("status").textContent = data.result || "Comando enviado.";
    } catch (err) { $("status").textContent = err.message || "Falha ao enviar."; }
    return;
  }
  const s=text;
  if (!s.startsWith("jarvis")) { $("status").textContent="Comece com Jarvis."; return; }
  const targets=lights.filter(l=>s.includes(normalize(l.name)) || s.includes("todas"));
  const color=Object.entries(colors).find(([name])=>s.includes(name) || (name.endsWith("a") && s.includes(name.slice(0,-1))));
  const off=/apagu|deslig/.test(s), on=/acend|\blig/.test(s), percent=s.match(/(\d{1,3})\s*(?:%|por cento)/);
  if (!targets.length || !(off || on || color || percent)) { $("status").textContent="Diga a divisão e a ação desejada."; return; }
  targets.forEach(l=>{
    l.on=!off;
    if (!off && color) l.color=color[1];
    if (!off && percent) l.brightness=Math.min(100,Number(percent[1]));
  });
  render();
  const reply=off?"Luzes apagadas.":"Comando aplicado às luzes simuladas.";
  $("status").textContent=reply;
  if ("speechSynthesis" in window) {
    const speech=new SpeechSynthesisUtterance(reply); speech.lang="pt-BR";
    speechSynthesis.cancel(); speechSynthesis.speak(speech);
  }
}
$("commandForm").onsubmit=e=>{e.preventDefault();command($("command").value);$("command").value="";};
$("mic").onclick=()=>{
  const Speech=window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) { $("status").textContent="Este navegador não oferece reconhecimento de voz. Use o campo de texto."; return; }
  if (recognition) { stopVoice(); $("mic").textContent="Falar com JARVIS"; return; }
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  recognition=new Speech(); recognition.lang="pt-BR"; recognition.interimResults=false;
  recognition.maxAlternatives=5;
  recognition.onresult=e=>{
    const result=e.results[e.resultIndex || 0];
    const alternatives=Array.from(result, item=>item.transcript);
    const transcript=alternatives.find(t=>/^jarvis\b/.test(normalizeCommand(t))) || alternatives[0];
    $("command").value=transcript;
    $("status").textContent="Ouvi: " + transcript;
    command(transcript);
  };
  recognition.onerror=e=>{
    $("status").textContent="Voz indisponível (" + e.error + "). Use o microfone do teclado no campo de comando.";
    $("command").focus();
  };
  recognition.onend=()=>{recognition=null;$("mic").textContent="Falar com JARVIS";};
  try { recognition.start(); $("mic").textContent="Parar microfone"; $("status").textContent="Ouvindo…"; }
  catch { recognition=null; $("status").textContent="Microfone indisponível."; }
};
setupLogin();
if ("serviceWorker" in navigator && location.protocol==="https:") navigator.serviceWorker.register("./sw.js").catch(()=>{});
