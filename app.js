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
  $("lightMode").textContent = "Modo simulado";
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
    $("lightMode").textContent = data.lighting_mode === "real" ? "Home Assistant · Luzes reais" : "Modo simulado";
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
    if (v) { l.on=v.on; l.color=colors[v.color] || l.color; l.brightness=v.brightness; l.available=v.available !== false; }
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
function stopVoice() { closeRecording(); }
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
    toggle.disabled=light.available === false;
    select.disabled=range.disabled=light.available === false;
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
  button.onclick = async () => {
    if (!unlocked) return;
    const scene = scenes[button.dataset.scene];
    if (!scene) return;
    if (bridge) {
      button.disabled=true;
      try {
        for (const light of lights) {
          if (light.available === false) continue;
          light.on=scene.on;
          if (scene.on) { light.color=scene.color; light.brightness=scene.brightness; }
          await sendLight(light);
        }
        render();
      } finally { button.disabled=false; }
      return;
    }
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
  return normalize(input).replace(/^\s*(jarvis|jarvi|jarviz|jarves|jervis|javis)\b[\s,.:!-]*/, "");
}
async function command(input) {
  if (!unlocked) return;
  const text = normalizeCommand(input);
  if (!text) { $("status").textContent = "Diga uma ação, como sala verde."; return; }
  if (bridge) {
    try {
      const data = await bridgeRequest("/v1/command", {text});
      syncLights(data.lights);
      $("status").textContent = data.result || "Comando enviado.";
    } catch (err) { $("status").textContent = err.message || "Falha ao enviar."; }
    return;
  }
  const s=text;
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
let recording = null;
function closeRecording() {
  if (!recording) return null;
  const r=recording; recording=null;
  clearTimeout(r.timer);
  r.processor.disconnect(); r.source.disconnect();
  r.stream.getTracks().forEach(t=>t.stop());
  r.context.close().catch(()=>{});
  $("mic").textContent="Falar com JARVIS";
  return r;
}
function pcm16(chunks, rate) {
  const length=chunks.reduce((n,c)=>n+c.length,0);
  const samples=new Float32Array(length);
  let offset=0;
  for (const chunk of chunks) { samples.set(chunk,offset); offset+=chunk.length; }
  const out=new Int16Array(Math.floor(length*16000/rate));
  for (let i=0;i<out.length;i++) {
    const a=Math.floor(i*rate/16000), b=Math.max(a+1,Math.floor((i+1)*rate/16000));
    let sum=0; for (let j=a;j<b && j<length;j++) sum+=samples[j];
    out[i]=Math.max(-32768,Math.min(32767,Math.round(sum/(b-a)*32767)));
  }
  return out.buffer;
}
async function finishRecording() {
  const r=closeRecording(); if (!r) return;
  const audio=pcm16(r.chunks,r.context.sampleRate);
  $("status").textContent="Reconhecendo no computador…";
  try {
    const response=await fetch(bridge.url+"/v1/transcribe",{
      method:"POST",headers:{"Authorization":"Bearer "+bridge.token,"Content-Type":"application/octet-stream"},
      body:audio,cache:"no-store",redirect:"error"
    });
    const data=await response.json();
    if (!response.ok || !data.text) throw new Error(data.error || "Não entendi a fala.");
    $("command").value=data.text;
    await command(data.text);
  } catch(err) { $("status").textContent=err.message || "Falha no reconhecimento."; }
}
$("mic").onclick=async ()=>{
  if (recording) { await finishRecording(); return; }
  if (!bridge) { $("status").textContent="Conecte ao MARK para usar a voz local."; return; }
  let stream,context;
  try {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true},video:false});
    const AudioContextClass=window.AudioContext || window.webkitAudioContext;
    context=new AudioContextClass(); await context.resume();
    const source=context.createMediaStreamSource(stream);
    const processor=context.createScriptProcessor(4096,1,1);
    const chunks=[];
    processor.onaudioprocess=e=>chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    source.connect(processor); processor.connect(context.destination);
    recording={stream,context,source,processor,chunks,timer:setTimeout(finishRecording,10000)};
    $("mic").textContent="Concluir fala";
    $("status").textContent="Ouvindo. Toque em Concluir fala quando terminar.";
  } catch {
    if (stream) stream.getTracks().forEach(t=>t.stop());
    if (context) context.close().catch(()=>{});
    $("status").textContent="Permita o microfone nos ajustes do Safari.";
  }
};
window.addEventListener("pagehide",closeRecording);
setupLogin();
if ("serviceWorker" in navigator && location.protocol==="https:") navigator.serviceWorker.register("./sw.js").catch(()=>{});
