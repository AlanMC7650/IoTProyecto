import { useEffect, useState } from "react";
import { SimulacionApi } from "../services/simulacion.service";
import { mensajeError } from "../services/errors";

export function SimulacionSwitch() {
  const [activa, setActiva] = useState<boolean | null>(null);
  const [permitida, setPermitida] = useState(true);
  const [cambiando, setCambiando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    SimulacionApi.estado()
      .then((estado) => {
        setActiva(estado.activa);
        setPermitida(estado.permitida);
      })
      .catch(() => setError("No se pudo consultar el servidor"));
  }, []);

  async function alternar() {
    if (activa === null || cambiando) return;
    setCambiando(true);
    setError(null);
    try {
      const estado = await SimulacionApi.cambiar(!activa);
      setActiva(estado.activa);
    } catch (err) {
      setError(mensajeError(err, "No se pudo cambiar la simulación"));
    } finally {
      setCambiando(false);
    }
  }

  if (!permitida) return null;

  const estado = activa === null ? "cargando" : activa ? "on" : "off";

  return (
    <div className={`sim sim-${estado}`}>
      <div className="sim-texto">
        <strong>Modo simulación</strong>
        <small>
          {activa === null
            ? "Consultando..."
            : activa
              ? "Activa: al entrar verás un ESP32 virtual enviando datos"
              : "Apagada: solo se ven los dispositivos reales"}
        </small>
        {error && <small className="sim-error">{error}</small>}
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={!!activa}
        aria-label="Activar o desactivar el modo simulación"
        className="sim-switch"
        onClick={alternar}
        disabled={activa === null || cambiando}
      >
        <span className="sim-etiqueta sim-si">SÍ</span>
        <span className="sim-etiqueta sim-no">NO</span>
        <span className="sim-perilla">{cambiando && <span className="sim-girando" />}</span>
      </button>
    </div>
  );
}
