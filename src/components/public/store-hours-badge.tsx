"use client";

import { useSyncExternalStore } from "react";

const localClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Guayaquil",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// Regular hours for Bartolomé García 345, Ibarra, as published in:
// https://es.restaurantguru.com/Rosinelda-Ibarra
// https://www.soyecuatoriano.com/rosinelda-F1207C90F12D0
const openingMinute = 9 * 60 + 30;
const closingMinute = 19 * 60 + 30;

function isStoreOpen(now: Date) {
  const [hour, minute] = localClock.format(now).split(":").map(Number);
  const currentMinute = hour * 60 + minute;
  return currentMinute >= openingMinute && currentMinute < closingMinute;
}

function getSnapshot() {
  return isStoreOpen(new Date());
}

function subscribe(onClockChange: () => void) {
  const timer = window.setInterval(onClockChange, 1000);
  document.addEventListener("visibilitychange", onClockChange);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onClockChange);
  };
}

export function StoreHoursBadge({ renderedAt }: { renderedAt: string }) {
  const isOpen = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => isStoreOpen(new Date(renderedAt)),
  );

  return (
    <p className="mb-3 mt-2 inline-flex items-center gap-2 rounded-full border border-[#f5ddb2]/35 bg-[#291a13] px-3 py-1.5 text-sm font-semibold text-[#fff5e8]">
      <span aria-hidden="true" className={isOpen ? "size-2 rounded-full bg-green-400" : "size-2 rounded-full bg-red-400"} />
      {isOpen ? "Abierto" : "Cerrado"}
    </p>
  );
}
