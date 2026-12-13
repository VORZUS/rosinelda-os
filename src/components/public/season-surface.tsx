"use client";

import { createContext, useContext, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { isSeasonId, seasonNames, type SeasonId } from "@/lib/seasons";
import { seasonDesigns, seasonHeadlines } from "@/lib/season-designs";
import { approvedSeasonPatterns } from "@/lib/approved-season-patterns";

const Season = createContext<SeasonId>("classic");
const preferenceKey = "rosinelda-season-preference";

function actionText(hex: string) {
  const channels = [1, 3, 5].map(offset => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance > 0.179 ? "#000" : "#fff";
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}
function readPreference() {
  try { return localStorage.getItem(preferenceKey) ?? ""; } catch { return ""; }
}

export function SeasonSurface({ children, season, visitors, decorations, animations }: {
  children: ReactNode; season: SeasonId; visitors: boolean; decorations: boolean; animations: boolean;
}) {
  const preference = useSyncExternalStore(subscribe, readPreference, () => "");
  const active = visitors && isSeasonId(preference) ? preference : season;
  const design = seasonDesigns[active];
  const action = "action" in design ? design.action : design.highlight;
  const tile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 76"><text x="10" y="30" fill="${design.highlight}" font-size="21">${design.motif}</text><text x="50" y="66" fill="${design.highlight}" font-size="13">${design.motif}</text></svg>`;
  const pattern = approvedSeasonPatterns[active] ?? `url("data:image/svg+xml,${encodeURIComponent(tile)}")`;
  const style = {
    "--season-bg": design.background,
    "--season-highlight": design.highlight,
    "--season-glow": design.glow,
    "--season-action": active === "classic" ? undefined : action,
    "--season-action-ink": actionText(action),
    "--season-nav-approved": "navigation" in design ? design.navigation : undefined,
    "--season-pattern": decorations ? pattern : "none",
  } as CSSProperties;
  return (
    <div className="public-editorial" data-season={active} data-season-motion={animations} style={style}>
      {active !== "classic" && <aside className="season-ribbon" aria-label="Temporada">
        {decorations && <span aria-hidden="true">{design.motif}</span>} {seasonNames[active]}
        {decorations && <span aria-hidden="true">{design.motif}</span>}
      </aside>}
      <Season.Provider value={active}>{children}</Season.Provider>
      {visitors && <label className="season-preference">Tema de esta visita
        <select value={preference} onChange={event => {
          try {
            localStorage.setItem(preferenceKey, event.target.value);
            window.dispatchEvent(new Event("storage"));
          } catch { /* The business theme stays selected when storage is unavailable. */ }
        }}>
          <option value="">Tema del negocio</option>
          {Object.entries(seasonNames).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
        </select>
      </label>}
    </div>
  );
}

export function SeasonHeadline() {
  const [lead, accent] = seasonHeadlines[useContext(Season)];
  return <h1>{lead} <em>{accent}</em></h1>;
}
