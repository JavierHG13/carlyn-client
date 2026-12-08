import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { localService, type Local } from "../../services/localService";
import { colors } from "../../styles/colors";

type NearbyLocal = Local & {
  distanceKm: number;
  latitude: number;
  longitude: number;
};

const toCoordinate = (value: Local["latitud"] | Local["longitud"]) => {
  if (value == null || String(value).trim() === "") return null;
  const coordinate = Number(value);
  return Number.isFinite(coordinate) ? coordinate : null;
};

const sucursales = [
  { nombre: "Barbería Carlyn — Sucursal Aviación Civil", encargado: "Jael", cita: "Sin cita previa", direccion: "Adolfo López Mateos 33, Aviación Civil, 43000 Huejutla de Reyes, Hgo.", horario: "Lunes a sábado: 9:00 AM - 8:00 PM" },
  { nombre: "Barbería Carlyn — Sucursal Ex-Glorieta", encargado: "Johan y Chucky Barber", cita: "Sin cita previa", direccion: "Carretera Nacional México-Tampico Km 215 4, Santa Irene, 43000 Huejutla de Reyes, Hgo.", horario: "Lunes a domingo: 9:00 AM - 9:00 PM" },
  { nombre: "Barber Studio Carlyn — Jacarandas", encargado: "Carlyn", cita: "Con cita previa", direccion: "Jacarandas, Huejutla de Reyes, Hgo.", horario: "Con cita previa / según agenda" },
];

const distanceBetween = (
  originLatitude: number,
  originLongitude: number,
  destinationLatitude: number,
  destinationLongitude: number,
) => {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const latitudeDifference = toRadians(destinationLatitude - originLatitude);
  const longitudeDifference = toRadians(destinationLongitude - originLongitude);
  const calculation =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(toRadians(originLatitude)) *
      Math.cos(toRadians(destinationLatitude)) *
      Math.sin(longitudeDifference / 2) ** 2;

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(calculation), Math.sqrt(1 - calculation));
};

const directionsUrl = (local: NearbyLocal) =>
  `https://www.google.com/maps/dir/?api=1&destination=${local.latitude},${local.longitude}`;

export const SucursalCercana = () => {
  const [locales, setLocales] = useState<Local[]>([]);
  const [nearbyLocales, setNearbyLocales] = useState<NearbyLocal[]>([]);
  const [loadingLocales, setLoadingLocales] = useState(true);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const loadLocales = async () => {
      try {
        setLocales(await localService.getActivos());
      } catch {
        setMessage("No pudimos cargar las sucursales. Intenta de nuevo cuando tengas conexión.");
      } finally {
        setLoadingLocales(false);
      }
    };

    loadLocales();
  }, []);

  const availableLocations = useMemo(
    () => locales.filter((local) => toCoordinate(local.latitud) !== null && toCoordinate(local.longitud) !== null),
    [locales],
  );

  const locateNearest = () => {
    if (!navigator.geolocation) {
      setMessage("Tu navegador no permite usar la ubicación GPS.");
      return;
    }

    if (availableLocations.length === 0) {
      setMessage("Aún no hay sucursales con coordenadas configuradas.");
      return;
    }

    setLocating(true);
    setMessage("");

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const sortedLocales = availableLocations
          .map((local) => {
            const latitude = toCoordinate(local.latitud)!;
            const longitude = toCoordinate(local.longitud)!;
            return {
              ...local,
              latitude,
              longitude,
              distanceKm: distanceBetween(coords.latitude, coords.longitude, latitude, longitude),
            };
          })
          .sort((first, second) => first.distanceKm - second.distanceKm);

        setNearbyLocales(sortedLocales);
        setLocating(false);
      },
      (error) => {
        const errorMessage = error.code === error.PERMISSION_DENIED
          ? "Necesitamos tu permiso para calcular la sucursal más cercana."
          : "No pudimos obtener tu ubicación. Revisa que el GPS esté activado e inténtalo de nuevo.";
        setMessage(errorMessage);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const nearestLocal = nearbyLocales[0];

  return (
    <section style={pageStyle}>
      <div style={containerStyle}>
        <p style={eyebrowStyle}>LOCALIZADOR INTELIGENTE</p>
        <h1 style={titleStyle}>Encuentra tu sucursal más cercana</h1>
        <p style={introStyle}>
          Usa tu ubicación para conocer la distancia a cada sucursal y obtener indicaciones en segundos.
        </p>

        <section style={branchesSectionStyle} aria-labelledby="sucursales-title">
          <h2 id="sucursales-title" style={listTitleStyle}>Nuestras sucursales</h2>
          <div style={branchesGridStyle}>
            {sucursales.map((sucursal) => (
              <article key={sucursal.nombre} style={branchCardStyle}>
                <span aria-hidden="true" style={branchIconStyle}>⌖</span>
                <h3 style={branchTitleStyle}>{sucursal.nombre}</h3>
                <p style={branchTextStyle}>Atendido por: <strong>{sucursal.encargado}</strong></p>
                <p style={branchTextStyle}>{sucursal.cita}</p>
                <p style={branchTextStyle}>{sucursal.direccion}</p>
                <p style={branchTextStyle}>{sucursal.horario}</p>
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(sucursal.nombre + " " + sucursal.direccion)}`} target="_blank" rel="noopener noreferrer" style={branchLinkStyle}>Cómo llegar <span aria-hidden="true">→</span></a>
              </article>
            ))}
          </div>
        </section>

        <div style={ctaCardStyle}>
          <h2 style={ctaTitleStyle}>¿Dónde estás ahora?</h2>
          <p style={ctaTextStyle}>Tu ubicación se usa únicamente en este momento para calcular distancias; no la guardamos.</p>
          <button type="button" style={primaryButtonStyle} onClick={locateNearest} disabled={loadingLocales || locating}>
            {locating ? "Buscando ubicación..." : "Usar mi ubicación"}
          </button>
        </div>

        {message && <p role="status" style={messageStyle}>{message}</p>}

        {nearestLocal && (
          <section style={resultCardStyle} aria-live="polite">
            <p style={badgeStyle}>MÁS CERCANA</p>
            <h2 style={resultTitleStyle}>{nearestLocal.nombre}</h2>
            <p style={distanceStyle}>{nearestLocal.distanceKm.toFixed(1)} km de tu ubicación</p>
            <p style={addressStyle}>{nearestLocal.direccion}{nearestLocal.ciudad ? `, ${nearestLocal.ciudad}` : ""}</p>
            <div style={actionsStyle}>
              <a href={directionsUrl(nearestLocal)} target="_blank" rel="noreferrer" style={primaryLinkStyle}>
                Cómo llegar
              </a>
              <Link to="/servicios" style={secondaryLinkStyle}>Ver servicios</Link>
            </div>
          </section>
        )}

        {nearbyLocales.length > 1 && (
          <section style={listSectionStyle}>
            <h2 style={listTitleStyle}>Otras sucursales</h2>
            <div style={listStyle}>
              {nearbyLocales.slice(1).map((local) => (
                <article key={local.id} style={localCardStyle}>
                  <div>
                    <h3 style={localNameStyle}>{local.nombre}</h3>
                    <p style={localTextStyle}>{local.direccion}</p>
                  </div>
                  <strong style={localDistanceStyle}>{local.distanceKm.toFixed(1)} km</strong>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </section>
  );
};

const pageStyle = { background: "#F8F6F1", minHeight: "70vh", padding: "64px 24px" };
const containerStyle = { margin: "0 auto", maxWidth: "920px" };
const eyebrowStyle = { color: colors.doradoClasico, fontSize: "13px", fontWeight: 700, letterSpacing: "0.12em", margin: "0 0 12px" };
const titleStyle = { color: colors.grafito, fontSize: "clamp(32px, 5vw, 46px)", lineHeight: 1.15, margin: "0 0 16px" };
const introStyle = { color: colors.azulAcero, fontSize: "18px", lineHeight: 1.7, margin: "0 0 28px", maxWidth: "720px" };
const ctaCardStyle = { background: colors.grafito, borderRadius: "18px", color: "#FFFFFF", padding: "clamp(24px, 5vw, 42px)" };
const ctaTitleStyle = { fontSize: "26px", margin: "0 0 10px" };
const ctaTextStyle = { color: "#E5E7EB", lineHeight: 1.6, margin: "0 0 22px", maxWidth: "620px" };
const primaryButtonStyle = { background: colors.doradoClasico, border: "none", borderRadius: "8px", color: "#FFFFFF", cursor: "pointer", fontSize: "15px", fontWeight: 700, padding: "13px 20px" };
const messageStyle = { background: "#FEF3C7", borderRadius: "10px", color: "#92400E", margin: "22px 0", padding: "14px 16px" };
const resultCardStyle = { background: "#FFFFFF", border: `1px solid ${colors.doradoClasico}55`, borderRadius: "18px", boxShadow: "0 12px 32px rgba(10, 31, 68, 0.10)", marginTop: "28px", padding: "clamp(24px, 5vw, 38px)" };
const badgeStyle = { color: colors.doradoClasico, fontSize: "12px", fontWeight: 800, letterSpacing: "0.1em", margin: "0 0 8px" };
const resultTitleStyle = { color: colors.grafito, fontSize: "28px", margin: "0 0 8px" };
const distanceStyle = { color: colors.doradoClasico, fontSize: "22px", fontWeight: 700, margin: "0 0 10px" };
const addressStyle = { color: "#475467", lineHeight: 1.6, margin: "0 0 24px" };
const actionsStyle = { display: "flex", flexWrap: "wrap" as const, gap: "12px" };
const primaryLinkStyle = { background: colors.doradoClasico, borderRadius: "8px", color: "#FFFFFF", fontWeight: 700, padding: "12px 18px", textDecoration: "none" };
const secondaryLinkStyle = { border: `1px solid ${colors.azulAcero}`, borderRadius: "8px", color: colors.azulAcero, fontWeight: 700, padding: "11px 18px", textDecoration: "none" };
const listSectionStyle = { marginTop: "32px" };
const listTitleStyle = { color: colors.grafito, fontSize: "24px", margin: "0 0 14px" };
const listStyle = { display: "grid", gap: "12px" };
const localCardStyle = { alignItems: "center", background: "#FFFFFF", borderRadius: "12px", display: "flex", gap: "16px", justifyContent: "space-between", padding: "18px 20px" };
const localNameStyle = { color: colors.grafito, fontSize: "17px", margin: "0 0 5px" };
const localTextStyle = { color: "#667085", margin: 0 };
const localDistanceStyle = { color: colors.doradoClasico, whiteSpace: "nowrap" as const };
const branchesSectionStyle = { marginBottom: "32px" };
const branchesGridStyle = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: "16px" };
const branchCardStyle = { background: "#FFFFFF", border: `1px solid ${colors.doradoClasico}55`, display: "flex", flexDirection: "column" as const, padding: "24px", boxShadow: "0 8px 24px rgba(0, 0, 0, 0.05)" };
const branchIconStyle = { color: colors.doradoClasico, fontSize: "30px", lineHeight: 1 };
const branchTitleStyle = { color: colors.grafito, fontSize: "20px", lineHeight: 1.3, margin: "14px 0 18px" };
const branchTextStyle = { color: colors.azulAcero, lineHeight: 1.6, margin: "0 0 12px" };
const branchLinkStyle = { border: `1px solid ${colors.doradoClasico}`, color: colors.grafito, fontWeight: 700, marginTop: "auto", padding: "12px", textAlign: "center" as const, textDecoration: "none" };
