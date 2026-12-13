import { RosineldaLogo } from "@/components/brand/rosinelda-logo";
import type { CatalogContact } from "@/lib/catalog/schema";
import "./approved-contact.css";

const directions = "https://www.google.com/maps/dir/?api=1&destination=0.3428375%2C-78.120921875";
const maps = "https://www.google.com/maps/search/?api=1&query=Rosinelda%208VVH%2B4JP%20Ibarra%20Ecuador";

export function PublicContactSection({ contact }: { contact: CatalogContact }) {
  const confirmedLocation = contact.publicationAuthorized && contact.location.operationalStatus === "confirmada";
  const channels = contact.publicationAuthorized
    ? contact.channels.filter(channel => channel.value && channel.operationalValidity === "confirmada")
    : [];

  return (
    <section id="contacto" aria-labelledby="public-contact-title" className="evo-contact scroll-mt-28">
      <div className="visit-refined">
        <div className="visit-content">
          <span className="visit-eyebrow">Visítanos · Ibarra, Ecuador</span>
          <h2 id="public-contact-title">Un rincón dulce <em>en Ibarra.</em></h2>
          <p className="visit-intro">Haz una pausa, comparte una copa y disfruta de los sabores de La Rosinelda.</p>
          <dl className="visit-details">
            <div className="visit-line">
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.6" /></svg>
              <div><dt>Dirección</dt><dd>{confirmedLocation && contact.location.address ? contact.location.address : <>Bartolomé García 345 y Av. Teodoro Gómez.<br />Sector Yacucalle, Ibarra.</>}</dd></div>
            </div>
            <div className="visit-line">
              <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
              <div><dt>Horario</dt><dd>{confirmedLocation && contact.location.hours ? contact.location.hours : "Consulta el horario de atención antes de tu visita."}</dd></div>
            </div>
            <div className="visit-line">
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a13 13 0 0 1-7-7l2-2-2-5Z" /></svg>
              <div>
                <dt>Contacto</dt>
                <dd><a href="tel:+59362640108">(06) 264 0108</a> · <a href="tel:+593992579079">099 257 9079</a></dd>
                {channels.map(channel => (
                  <dd key={channel.id}>
                    {channel.type.startsWith("telefono") || channel.type === "correo"
                      ? <a href={`${channel.type === "correo" ? "mailto" : "tel"}:${channel.value}`}>{channel.value}</a>
                      : channel.value}
                  </dd>
                ))}
              </div>
            </div>
          </dl>
          <div className="visit-buttons">
            <a className="cinema-cta" href={directions} rel="noopener noreferrer" target="_blank">Cómo llegar ↗</a>
            <a className="cinema-cta cinema-cta-outline" href="tel:+59362640108">Llamar al local</a>
          </div>
          <div className="social-row">
            <a href="https://www.instagram.com/rosinelda_ec/" rel="noopener noreferrer" target="_blank">Instagram ↗</a>
            <a href="https://www.facebook.com/rosineldaec" rel="noopener noreferrer" target="_blank">Facebook ↗</a>
            <a href="https://visitibarra.ec/servicios_detalle.php?id=148" rel="noopener noreferrer" target="_blank">Visit Ibarra ↗</a>
          </div>
        </div>

        <figure className="map-boutique">
          <div className="map-boutique-head">
            <div className="map-brand">
              <RosineldaLogo alt="" />
              <div><small>Encuéntranos</small><strong>La Rosinelda</strong></div>
            </div>
            <a className="map-head-link" href={maps} rel="noopener noreferrer" target="_blank">Google Maps ↗</a>
          </div>
          <div className="map-stage static-plan">
            <svg aria-label="Plano orientativo del sector Yacucalle, no a escala" className="visit-plan" role="img" viewBox="0 0 680 460" xmlns="http://www.w3.org/2000/svg">
            <defs><pattern height="34" id="blocktexture" patternUnits="userSpaceOnUse" width="34"><path d="M2 2H30V30H2Z" fill="var(--season-map-block, #493025)" fillOpacity=".35" stroke="var(--season-map-street, #875C38)" strokeOpacity=".12"></path></pattern><radialGradient id="mapglow"><stop stopColor="var(--season-map-block, #493024)"></stop><stop offset="1" stopColor="var(--season-map-depth, #20150F)"></stop></radialGradient></defs>
            <rect fill="url(#mapglow)" height="460" width="680"></rect>
            <g transform="rotate(-10 340 230)">
            <rect fill="url(#blocktexture)" height="700" width="900" x="-100" y="-100"></rect>
            <g fill="none" stroke="var(--season-map-depth, #20150F)" strokeWidth="18">
            <path d="M100 -100V600 M215 -100V600 M340 -100V600 M480 -100V600 M595 -100V600 M-100 70H800 M-100 180H800 M-100 310H800 M-100 420H800"></path>
            </g><g fill="none" stroke="var(--season-map-street, #875C38)" strokeWidth="8">
            <path d="M100 -100V600 M215 -100V600 M340 -100V600 M480 -100V600 M595 -100V600 M-100 70H800 M-100 180H800 M-100 420H800"></path>
            </g><path d="M-100 310H800" fill="none" stroke="var(--season-map-label, #D9C090)" strokeWidth="14"></path>
            <path d="M-100 310H800" stroke="var(--season-map-dash, #61340E)" strokeDasharray="9 8" strokeWidth="1"></path>
            <g fill="var(--season-map-label, #D9C090)" fontSize="13" fontWeight="600">
            <text transform="rotate(90 351 88)" x="351" y="88">Bartolomé García</text>
            <text transform="rotate(90 491 87)" x="491" y="87">Calixto Suárez</text>
            <text transform="rotate(-90 111 250)" x="111" y="250">Sector Yacucalle</text>
            <text x="239" y="172">Luis Toro Moreno</text>
            <text fontSize="14" x="80" y="300">Av. Teodoro Gómez de la Torre</text>
            </g>
            <circle cx="340" cy="270" fill="var(--season-action, #E81F76)" opacity=".13" r="35"></circle><circle cx="340" cy="270" fill="var(--season-action, #E81F76)" r="13" stroke="var(--season-map-pin-ring, #FFFFFF)" strokeWidth="2"></circle>
            </g>
            <g fill="none" stroke="var(--season-map-label, #D9C090)" strokeWidth="1.5" transform="translate(615 37)"><circle cx="0" cy="0" r="21"></circle><path d="M0 -13L-6 7L0 3L6 7Z" fill="var(--season-map-label, #D9C090)"></path><text fill="var(--season-map-label, #D9C090)" fontSize="10" stroke="none" textAnchor="middle" x="0" y="-27">N</text></g>
            <text fill="var(--season-map-label, #D9C090)" fontSize="11" x="20" y="434">IBARRA · IMBABURA</text>
            </svg>

            <a className="static-marker" href={maps} aria-label="Abrir ubicación de La Rosinelda en Google Maps" rel="noopener noreferrer" target="_blank">
              <span className="static-marker-label">La Rosinelda</span>
              <span className="static-logo"><RosineldaLogo alt="" /></span>
            </a>
            <span className="map-disclosure">Plano orientativo · no a escala</span>
          </div>
          <figcaption>
            <span>8VVH+4JP · Ibarra, Imbabura</span>
            <a href={directions} rel="noopener noreferrer" target="_blank">Planificar mi visita ↗</a>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
