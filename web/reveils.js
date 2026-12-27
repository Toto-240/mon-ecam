"use strict";
/* Réveils de l'école : dans Jarvis (iOS 26+), de vrais réveils (AlarmKit) sont programmés tout seuls
   d'après l'heure du premier cours de chaque jour, pour les 14 prochains jours.
   Règles « cours à … → réveil à … » modifiables. Rien n'est programmé hors de Jarvis. */

const RV_DEFAUT = [["07:45", "06:00"], ["08:00", "06:15"], ["08:30", "06:45"], ["09:00", "07:15"], ["09:30", "07:45"],
  ["10:00", "08:15"], ["10:30", "08:45"], ["11:00", "09:15"]];
const RV_TARD = "09:30", RV_JOURS = 14;
const rvLire = (k, d) => { try { const v = JSON.parse(store.get(k)); return v == null ? d : v; } catch { return d; } };
const rvEcrire = (k, v) => store.set(k, JSON.stringify(v));
const rvRegles = () => rvLire("ecam-reveil-regles", RV_DEFAUT).slice().sort((a, b) => a[0].localeCompare(b[0]));
const rvTard = () => rvLire("ecam-reveil-tard", RV_TARD);
const rvOn = () => store.get("ecam-reveil-on") === "1";
const rvDeux = () => +rvLire("ecam-reveil-2e", 10);
const rvOff = () => rvLire("ecam-reveil-off", []);
const rvPad = (n) => String(n).padStart(2, "0");
const rvJour = (d) => `${d.getFullYear()}-${rvPad(d.getMonth() + 1)}-${rvPad(d.getDate())}`;
const rvH = (hm) => { const [h, m] = hm.split(":"); return `${+h} h${m !== "00" ? " " + m : ""}`; };
const rvHm = (d) => `${rvPad(d.getHours())}:${rvPad(d.getMinutes())}`;
function rvPlugin() {
  try {
    if (!window.DANS_JARVIS || !window.Capacitor?.isNativePlatform?.()) return null;
    return window.Capacitor.Plugins?.Reveil || window.Capacitor.registerPlugin("Reveil");
  } catch { return window.Capacitor?.Plugins?.Reveil || null; }
}
// heure de réveil pour un premier cours à « hh:mm »
function rvPour(debut) {
  for (const [c, r] of rvRegles()) if (debut <= c) return r;
  return rvTard();
}
// premier cours de chaque jour (14 prochains jours) → réveils
function rvCalcul() {
  if (typeof DATA === "undefined" || !DATA) return [];
  const evs = (typeof events === "function" ? events() : []).filter((e) => !e.sansHeure && e.type !== "Événement"
    && !/f[ée]ri[ée]|vacances|cong[ée]/i.test(`${e.titre || ""} ${e.matiere || ""}`));
  const auj = new Date(); auj.setHours(0, 0, 0, 0);
  const off = rvOff(), deux = rvDeux(), res = [];
  for (let i = 0; i < RV_JOURS; i++) {
    const d = new Date(auj); d.setDate(d.getDate() + i);
    const j = rvJour(d);
    const premier = evs.filter((e) => rvJour(e.d0) === j && e.d0.getHours() >= 6).sort((a, b) => a.d0 - b.d0)[0];
    if (!premier) continue;
    const debut = rvHm(premier.d0), reveil = rvPour(debut);
    if (reveil >= debut) continue;
    const quand = new Date(`${j}T${reveil}:00`);
    res.push({ jour: j, debut, reveil, quand, matiere: premier.matiere || premier.titre || "", coupe: off.includes(j) });
  }
  return res;
}
// liste envoyée à Jarvis (réveil + 2e réveil), sans les jours coupés et les heures passées
function rvListe(calc) {
  const out = [], now = Date.now(), deux = rvDeux();
  for (const r of calc) {
    if (r.coupe || r.quand.getTime() <= now) continue;
    const t = `École : cours à ${rvH(r.debut)}`;
    out.push({ date: `${r.jour}T${r.reveil}:00`, titre: t });
    if (deux) { const q = new Date(r.quand.getTime() + deux * 6e4); if (rvHm(q) < r.debut) out.push({ date: `${rvJour(q)}T${rvHm(q)}:00`, titre: `${t} (2e réveil)` }); }
  }
  return out;
}

let rvEtat = { dispo: null, autorise: false, msg: "" };
// appelé après chaque affichage des données : ne reprogramme que si la liste a changé
window.planReveils = async function (force) {
  const P = rvPlugin();
  if (!P) return;
  try {
    const d = await P.disponible();
    rvEtat.dispo = !!d.ok; rvEtat.autorise = !!d.autorise;
    if (!d.ok) { rvEtat.msg = "Il faut iOS 26 ou plus pour les réveils."; return; }
    if (!rvOn()) {
      if (store.get("ecam-reveil-hash")) { await P.toutAnnuler(); store.del("ecam-reveil-hash"); }
      return;
    }
    const liste = rvListe(rvCalcul());
    const h = JSON.stringify(liste);
    if (!force && h === store.get("ecam-reveil-hash")) return;
    const r = await P.programmer({ reveils: liste });
    store.set("ecam-reveil-hash", h);
    rvEtat.autorise = true;
    rvEtat.msg = r.erreurs ? `${r.erreurs} réveil(s) n'ont pas pu être programmés.` : "";
  } catch (e) {
    rvEtat.msg = /REFUSE|autoris/i.test(String(e?.code || e?.message || e))
      ? "Réveils non autorisés : Réglages de l'iPhone › Jarvis › Alarmes." : `Réveils : ${e?.message || e}`;
    store.del("ecam-reveil-hash");
  }
  if (!$("#reveil-sheet").hidden) rvRendu();
};

function rvRendu() {
  const P = rvPlugin(), on = rvOn(), calc = rvCalcul(), deux = rvDeux();
  const jourTxt = (j) => { const d = new Date(`${j}T12:00`), t = rvJour(new Date()), dm = rvJour(new Date(Date.now() + 864e5));
    return j === t ? "Aujourd'hui" : j === dm ? "Demain" : fmtDayLong(d); };
  $("#reveil-corps").innerHTML = !P ? `<p class="empty-state">Les réveils marchent dans Mon ECAM ouvert depuis <b>Jarvis</b> sur l'iPhone (iOS 26 ou plus).</p>` : `
    <label class="rv-on"><span><b>Réveils automatiques</b><small>Réglés d'après ton premier cours de chaque jour</small></span>
      <input type="checkbox" id="rv-on" ${on ? "checked" : ""}></label>
    ${rvEtat.msg ? `<p class="rv-msg">${esc(rvEtat.msg)}</p>` : ""}
    <h3 class="memo-h">Prochains réveils</h3>
    ${calc.length ? `<ul class="list rv-liste">${calc.map((r) => `<li class="rv-j${r.coupe || !on ? " coupe" : ""}">
        <div><b>${esc(jourTxt(r.jour))}</b><small>cours à ${esc(rvH(r.debut))}${r.matiere ? ` · ${esc(r.matiere)}` : ""}</small></div>
        <span class="rv-h">⏰ ${esc(rvH(r.reveil))}</span>
        <button type="button" class="btn small" data-rv-coupe="${r.jour}">${r.coupe ? "Remettre" : "Couper"}</button></li>`).join("")}</ul>`
      : `<p class="empty-state">Pas de cours dans les ${RV_JOURS} prochains jours : aucun réveil.</p>`}
    <h3 class="memo-h">Tes règles</h3><p class="small muted">Heure de début du premier cours → heure du réveil.</p>
    <div class="rv-regles">${rvRegles().map(([c, r], i) => `<div class="rv-r"><span>Cours ≤</span><input type="time" class="field" data-rv-c="${i}" value="${c}">
      <span>→ ⏰</span><input type="time" class="field" data-rv-r="${i}" value="${r}"><button type="button" class="memo-del" data-rv-del="${i}" aria-label="Enlever">×</button></div>`).join("")}
      <div class="rv-r"><span class="rv-tard">Plus tard</span><span>→ ⏰</span><input type="time" class="field" id="rv-tard" value="${rvTard()}"><span></span></div></div>
    <div class="row"><button type="button" class="btn small" id="rv-add">+ Ajouter une règle</button><button type="button" class="btn small" id="rv-defaut">Règles par défaut</button></div>
    <label class="rv-on"><span><b>2e réveil</b><small>Au cas où tu te rendors</small></span>
      <select class="field" id="rv-2e">${[0, 5, 10, 15].map((m) => `<option value="${m}" ${deux === m ? "selected" : ""}>${m ? `${m} min après` : "Non"}</option>`).join("")}</select></label>
    <p class="small muted">Les réveils sonnent comme ceux de l'Horloge, même en silencieux. Ils sont mis à jour à chaque ouverture de Mon ECAM dans Jarvis : si un cours change, ouvre-le pour recaler ton réveil.</p>`;
  if (!P) return;
  const maj = () => { window.planReveils(true); rvRendu(); };
  $("#rv-on").onchange = async () => { store.set("ecam-reveil-on", $("#rv-on").checked ? "1" : "0"); await window.planReveils(true); rvRendu();
};
  document.querySelectorAll("[data-rv-coupe]").forEach((b) => b.onclick = () => {
    const j = b.dataset.rvCoupe, o = rvOff().filter((x) => x >= rvJour(new Date()));
    rvEcrire("ecam-reveil-off", o.includes(j) ? o.filter((x) => x !== j) : [...o, j]); maj();
  });
  const regles = rvRegles();
  document.querySelectorAll("[data-rv-c],[data-rv-r]").forEach((c) => c.onchange = () => {
    const i = +(c.dataset.rvC ?? c.dataset.rvR); if (!c.value) return;
    regles[i][c.dataset.rvC != null ? 0 : 1] = c.value; rvEcrire("ecam-reveil-regles", regles); maj();
  });
  document.querySelectorAll("[data-rv-del]").forEach((b) => b.onclick = () => { regles.splice(+b.dataset.rvDel, 1); rvEcrire("ecam-reveil-regles", regles); maj(); });
  $("#rv-tard").onchange = () => { if ($("#rv-tard").value) { rvEcrire("ecam-reveil-tard", $("#rv-tard").value); maj(); } };
  $("#rv-add").onclick = () => { const der = regles[regles.length - 1] || ["08:00", "06:15"];
    const plus = (hm, m) => { const [h, mi] = hm.split(":").map(Number), t = Math.min(23 * 60 + 59, h * 60 + mi + m); return `${rvPad(Math.floor(t / 60))}:${rvPad(t % 60)}`; };
    regles.push([plus(der[0], 30), plus(der[1], 30)]); rvEcrire("ecam-reveil-regles", regles); maj(); };
  $("#rv-defaut").onclick = () => { store.del("ecam-reveil-regles"); store.del("ecam-reveil-tard"); maj(); };
  $("#rv-2e").onchange = () => { rvEcrire("ecam-reveil-2e", +$("#rv-2e").value); maj(); };
}

function rvOuvrir() { rvRendu(); $("#reveil-sheet").hidden = false; document.body.style.overflow = "hidden"; window.planReveils(); }
function rvFermer() { $("#reveil-sheet").hidden = true; document.body.style.overflow = ""; }
$("#reveil-btn").onclick = rvOuvrir;
$("#reveil-close").onclick = rvFermer;
$("#reveil-sheet").addEventListener("click", (ev) => { if (ev.target.id === "reveil-sheet") rvFermer(); });
if (window.DANS_JARVIS) document.querySelector('[data-click="#reveil-btn"]')?.removeAttribute("hidden");
