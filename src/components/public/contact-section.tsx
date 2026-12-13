import { Mail, MapPin, Phone } from "lucide-react";
import type { ReactNode } from "react";

import type { CatalogContact } from "@/lib/catalog/schema";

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
      className="scroll-mt-24 bg-surface"
      id="contacto"
    >
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[0.8fr_1.2fr] lg:px-8 lg:py-24">
        <div>
          <p className="text-sm font-medium text-primary">Visítanos</p>
          <h2
            className="mt-2 text-3xl font-semibold tracking-tight text-foreground"
            id="public-contact-title"
          >
            Ubicación y contacto
          </h2>
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">
            Consulta el <a className="underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus"
              href="https://visitibarra.ec/servicios_detalle.php?id=148">directorio turístico de Ibarra</a> antes de tu visita.
            Los horarios de atención no se publican en esta demostración.
          </p>
        </div>

        <div className="rounded-card border border-border bg-background p-3 sm:p-5">
          <ul className="divide-y divide-border">
              {entries.map((entry) => (
                <li
                  className="flex items-start gap-4 py-4 first:pt-2 last:pb-2"
                  key={entry.label}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                    {entry.icon}
                  </span>
                  <span>
                    <span className="block text-xs font-medium uppercase tracking-wide text-muted">
                      {entry.label}
                    </span>
                    {entry.href ? (
                      <a
                        className="mt-1 block w-fit text-sm font-medium text-foreground underline decoration-border underline-offset-4 hover:text-primary focus-visible:outline-2 focus-visible:outline-focus"
                        href={entry.href}
                        rel={entry.label === "Mapa" ? "noreferrer" : undefined}
                        target={entry.label === "Mapa" ? "_blank" : undefined}
                      >
                        {entry.value}
                      </a>
                    ) : (
                      <span className="mt-1 block text-sm font-medium text-foreground">
                        {entry.value}
                      </span>
                    )}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
