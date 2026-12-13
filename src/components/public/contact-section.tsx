import { Mail, MapPin, Phone } from "lucide-react";
import type { ReactNode } from "react";

import type { CatalogContact } from "@/lib/catalog/schema";
import { RosineldaLogo } from "@/components/brand/rosinelda-logo";

const directions = "https://www.google.com/maps/dir/?api=1&destination=0.3428375%2C-78.120921875";
const streets = "M100 -100V600 M215 -100V600 M340 -100V600 M480 -100V600 M595 -100V600 M-100 70H800 M-100 180H800 M-100 310H800 M-100 420H800";

interface PublicContactSectionProps {
  contact: CatalogContact;
}

interface ContactEntry {
  icon: ReactNode;
  label: string;
  value: string;
  href?: string;
}

export function PublicContactSection({
  contact,
}: PublicContactSectionProps) {
  const entries: ContactEntry[] = [
    { icon: <MapPin aria-hidden="true" size={19} />, label: "Dirección publicada", value: "Bartolomé García 345 y Av. Teodoro Gómez · Ibarra" },
    { icon: <Phone aria-hidden="true" size={19} />, label: "Teléfono fijo publicado", value: "+593 6 264 0108", href: "tel:+59362640108" },
    { icon: <Phone aria-hidden="true" size={19} />, label: "Celular publicado", value: "099 257 9079", href: "tel:+593992579079" },
    { icon: <MapPin aria-hidden="true" size={19} />, label: "Instagram", value: "@rosinelda_ec", href: "https://www.instagram.com/rosinelda_ec/" },
    { icon: <MapPin aria-hidden="true" size={19} />, label: "Facebook", value: "La Rosinelda", href: "https://www.facebook.com/rosineldaec" },
  ];
  const authorized = contact.publicationAuthorized === true;

  if (
    authorized &&
    contact.location.address &&
    contact.location.operationalStatus === "confirmada"
  ) {
    entries.push({
      icon: <MapPin aria-hidden="true" size={19} />,
      label: "Ubicación",
      value: contact.location.address,
    });
  }

  if (authorized) {
    for (const channel of contact.channels) {
      if (
        !channel.value ||
        channel.operationalValidity !== "confirmada"
      ) {
        continue;
      }

      const isPhone = channel.type.startsWith("telefono");
      const isEmail = channel.type === "correo";

      entries.push({
        icon: isPhone ? (
          <Phone aria-hidden="true" size={19} />
        ) : isEmail ? (
          <Mail aria-hidden="true" size={19} />
        ) : (
          <MapPin aria-hidden="true" size={19} />
        ),
        label: channel.type.replaceAll("_", " "),
        value: channel.value,
        href: isPhone
          ? `tel:${channel.value}`
          : isEmail
            ? `mailto:${channel.value}`
            : undefined,
      });
    }
  }

  return (
    <section
      aria-labelledby="public-contact-title"
      className="evo-contact scroll-mt-28"
      id="contacto"
    >
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[0.8fr_1.2fr] lg:px-8 lg:py-24">
        <div>
          <p className="cinema-kicker">Visítanos · Ibarra, Ecuador</p>
          <h2
            className="mt-2 text-4xl font-semibold tracking-tight sm:text-6xl"
            id="public-contact-title"
          >
            Un rincón dulce en Ibarra.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-6">
            Consulta el <a className="underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus"
              href="https://visitibarra.ec/servicios_detalle.php?id=148">directorio turístico de Ibarra</a> antes de tu visita.
            Consulta el horario de atención antes de tu visita.
          </p>
          <ul className="mt-5 divide-y divide-[#875c38]/55">
              {entries.map((entry) => (
                <li
                  className="flex items-start gap-4 py-4 first:pt-2 last:pb-2"
                  key={entry.label}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#D9C090]">
                    {entry.icon}
                  </span>
                  <span>
                    <span className="block text-xs font-medium uppercase tracking-wide text-[#D9C090]">
                      {entry.label}
                    </span>
                    {entry.href ? (
                      <a
                        className="mt-1 block w-fit text-sm font-medium underline underline-offset-4 hover:text-[#FBD356] focus-visible:outline-2 focus-visible:outline-focus"
                        href={entry.href}
                        rel={entry.label === "Mapa" ? "noreferrer" : undefined}
                        target={entry.label === "Mapa" ? "_blank" : undefined}
                      >
                        {entry.value}
                      </a>
                    ) : (
                      <span className="mt-1 block text-sm font-medium">
                        {entry.value}
                      </span>
                    )}
                  </span>
                </li>
              ))}
          </ul>
          <a className="cinema-cta" href={directions} target="_blank" rel="noopener noreferrer">Cómo llegar ↗</a>
        </div>
        <figure className="evo-map self-center overflow-hidden rounded-2xl border border-[#875C38]">
          <div className="flex items-center justify-between gap-3 p-4">
            <span className="flex items-center gap-3 font-bold"><RosineldaLogo alt="" className="size-14 object-contain" /> La Rosinelda</span>
            <a className="text-sm underline underline-offset-4" href={directions} target="_blank" rel="noopener noreferrer">Google Maps ↗</a>
          </div>
          <svg className="block w-full bg-[#251710]" role="img" aria-label="Plano orientativo de Yacucalle" viewBox="0 0 680 460">
            <g transform="rotate(-10 340 230)" fill="none">
              <path d={streets} stroke="#493025" strokeWidth="35" />
              <path d={streets} stroke="#875C38" strokeWidth="8" />
              <path d="M-100 310H800" stroke="#D9C090" strokeWidth="14" />
              <circle cx="340" cy="270" r="35" fill="#E81F76" opacity=".3" />
              <circle cx="340" cy="270" r="13" fill="#E81F76" stroke="#FFFFFF" strokeWidth="2" />
              <g fill="#D9C090" fontSize="13" fontWeight="600">
                <text transform="rotate(90 351 88)" x="351" y="88">Bartolomé García</text>
                <text x="239" y="172">Luis Toro Moreno</text>
                <text x="80" y="300">Av. Teodoro Gómez de la Torre</text>
              </g>
            </g>
          </svg>
          <figcaption className="p-4 text-xs text-[#D9C090]">Plano orientativo · no a escala</figcaption>
        </figure>
      </div>
    </section>
  );
}
