/** IDs are stable so a stored schedule cannot change meaning when a label changes. */
export const seasonNames = {
  classic: "Cobre & Rosa clásico", christmas: "Navidad", newYear: "Fin de año",
  halloween: "Halloween", valentine: "San Valentín", carnival: "Carnaval",
  holyWeek: "Semana Santa", mothersDay: "Día de la Madre", fathersDay: "Día del Padre",
  ibarraFestivities: "Fiestas de Ibarra", ecuadorFestivities: "Fiestas patrias de Ecuador",
  dayOfTheDead: "Día de Difuntos", epiphany: "Día de Reyes", innocentsDance: "Baile de los Inocentes",
  womensDay: "Día de la Mujer", easter: "Pascua", returnFestivities: "Fiestas del Retorno de Ibarra",
  pichincha: "Batalla de Pichincha", childrensDay: "Día del Niño", intiRaymi: "Inti Raymi",
  graduation: "Graduaciones", chocolateDay: "Día del Chocolate", iceCreamFestival: "Festival del Helado",
  vacation: "Temporada de vacaciones", backToSchool: "Regreso a clases", yamor: "Fiesta del Yamor",
  coffeeDay: "Día Internacional del Café", blackFriday: "Black Friday", cyberMonday: "Cyber Monday",
  anniversary: "Aniversario de Rosinelda",
} as const;

export type SeasonId = keyof typeof seasonNames;
export type SeasonSchedule = { id: string; season: SeasonId; start: string; end: string; priority: number };

export function isSeasonId(value: string): value is SeasonId {
  return Object.hasOwn(seasonNames, value);
}

/** Calendar dates are supplied explicitly by an administrator; there are no invented holidays. */
export function selectScheduledSeason(schedules: readonly SeasonSchedule[], date: string): SeasonId | null {
  return schedules.filter(s => s.start <= date && date <= s.end && s.start <= s.end && isSeasonId(s.season))
    .sort((a, b) => b.priority - a.priority || b.start.localeCompare(a.start) || a.id.localeCompare(b.id))[0]?.season ?? null;
}

export function guayaquilDate(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const value = (type: string) => parts.find(part => part.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}
