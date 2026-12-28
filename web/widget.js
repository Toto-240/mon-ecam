"use strict";
/* Widget de l'écran d'accueil (Jarvis) : quand Mon ECAM est ouvert dans Jarvis, on envoie au widget
   le pense-bête pas fait et les devoirs pas rendus. Seulement les titres et les dates : aucun secret. */
window.planWidget = async function () {
  try {
    if (!window.DANS_JARVIS || !window.Capacitor?.isNativePlatform?.()) return;
    const W = window.Capacitor.Plugins?.Widget;
    if (!W || typeof DATA === "undefined" || !DATA) return;
    const auj = startOfDay(NOW), dem = addDays(auj, 1);
    const quand = (d) => { const j = startOfDay(d);
      if (j < auj) return "en retard"; if (+j === +auj) return "aujourd'hui"; if (+j === +dem) return "demain";
      return d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }); };
    const items = [];
    // devoirs à rendre, pas faits (Moodle + ajoutés à la main), du plus proche au plus lointain
    const mine = (window.persoDevoirs?.() || []).map((d) => ({ titre: d.titre, cours: d.matiere || "", echeance: d.echeance, url: `perso:${d.id}` }));
    const devs = [...(DATA.devoirs || []), ...mine].map((d) => ({ ...d, due: new Date(d.echeance) }))
      .filter((d) => !isNaN(d.due) && d.due > addDays(auj, -14) && !window.isFait?.(d)
        && !window.depotDone?.((String(d.url).match(/mod\/assign\/view\.php\?id=(\d+)/) || [])[1]))
      .sort((a, b) => a.due - b.due);
    for (const d of devs) items.push({ t: d.titre, sous: [cleanCourse(d.cours || ""), `à rendre ${quand(d.due)}`].filter(Boolean).join(" · "), retard: d.due < NOW, devoir: true, k: +d.due });
    // pense-bête pas fait (les notes datées d'abord)
    for (const m of (window.persoMemos?.() || []).filter((m) => !m.fait)) {
      const d = m.date ? new Date(`${m.date}T${m.heure || "23:59"}`) : null;
      items.push({ t: m.texte, sous: d ? quand(d) + (m.heure ? ` à ${m.heure.replace(":", "h")}` : "") : "", retard: !!d && d < NOW, devoir: false, k: d ? +d : 9e15 });
    }
    items.sort((a, b) => a.k - b.k);
    const liste = items.slice(0, 20).map(({ k, ...x }) => x);
    const h = JSON.stringify(liste);
    if (h === window.__widgetHash) return;
    window.__widgetHash = h;
    await W.ecam({ items: liste });
  } catch (e) { /* le widget n'est pas indispensable */ }
};
// on met aussi le widget à jour quand on coche une note du pense-bête ou un devoir
if (typeof window.renderMemos === "function") { const r0 = window.renderMemos; window.renderMemos = function () { const v = r0.apply(this, arguments); window.planWidget(); return v; }; }
if (typeof renderDevoirs === "function") { const r1 = renderDevoirs; renderDevoirs = function () { const v = r1.apply(this, arguments); window.planWidget(); return v; }; }
