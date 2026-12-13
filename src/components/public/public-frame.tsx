import copy from "@/data/public-copy.json";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { guayaquilDate, selectScheduledSeason } from "@/lib/seasons";
import { readPublicSeasonSettings } from "@/server/catalog/season-settings";

import { ExpressProvider } from "./express-cart";
import "./express.css";
import { PublicFooter } from "./public-footer";
import { PublicHeader } from "./public-header";
import { SeasonSurface } from "./season-surface";

export function PublicFrame({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="public-editorial"><PublicFrameContents>{children}</PublicFrameContents></div>}>
    <ConfiguredFrame>{children}</ConfiguredFrame>
  </Suspense>;
}

async function ConfiguredFrame({ children }: { children: ReactNode }) {
  await connection();
  const settings = await readPublicSeasonSettings();
  const scheduled = settings.automatic ? selectScheduledSeason(settings.schedules, guayaquilDate(new Date())) : null;
  return <SeasonSurface season={settings.enabled ? scheduled ?? settings.manual : "classic"}
    visitors={settings.enabled && settings.visitors} decorations={settings.decorations} animations={settings.animations}>
    <PublicFrameContents>{children}</PublicFrameContents>
  </SeasonSurface>;
}

function PublicFrameContents({ children }: { children: ReactNode }) {
  return (
    <ExpressProvider>
      <a
        className="fixed left-4 top-4 z-50 -translate-y-20 rounded-control bg-surface px-4 py-3 text-sm font-semibold text-foreground shadow-card focus:translate-y-0 focus-visible:outline-2 focus-visible:outline-focus"
        href="#main-content"
      >
        Saltar al contenido
      </a>
      <PublicHeader />
      <main id="main-content">
        {children}
      </main>
      <PublicFooter />
      <p className="public-demo-note px-4 py-2 text-center text-xs">{copy.notice}</p>
    </ExpressProvider>
  );
}
