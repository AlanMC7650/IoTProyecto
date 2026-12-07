import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { mensajeError } from "../services/errors";
import { AuthCardHead, AuthLayout, BotonOjo, Icono } from "../components/AuthLayout";

function fuerzaPassword(p: string) {
  let puntos = 0;
  if (p.length >= 6) puntos++;
  if (p.length >= 10) puntos++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) puntos++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) puntos++;
  return puntos;
}

const NIVELES = ["Muy débil", "Débil", "Aceptable", "Buena", "Excelente"];

export function RegisterPage() {
  const { registrar } = useAuth();
  const navigate = useNavigate();
  const [nombre, setNombre] = useState("");
  const [identificador, setIdentificador] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [verPassword, setVerPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const fuerza = fuerzaPassword(password);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await registrar({ nombre, identificador, email, password });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(mensajeError(err, "No se pudo completar el registro"));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <AuthLayout
      titulo={<>Empezá a cuidar<br />el agua de tu casa.</>}
      descripcion="Creá tu cuenta, vinculá tu ESP32 con un código de 6 caracteres y en minutos vas a ver el consumo de tu vivienda en tiempo real."
    >
      <form className="lg-card" onSubmit={onSubmit}>
        <AuthCardHead titulo="Crear cuenta" subtitulo="Registrate para usar AquaControl" />

        <div className="lg-fila">
          <label className="lg-field">
            <span>Nombre</span>
            <div className="lg-input">
              {Icono.persona}
              <input value={nombre} onChange={(e) => setNombre(e.target.value)}
                required autoFocus autoComplete="name" placeholder="Tu nombre" disabled={enviando} />
            </div>
          </label>

          <label className="lg-field">
            <span>Identificador</span>
            <div className="lg-input">
              {Icono.tarjeta}
              <input value={identificador} onChange={(e) => setIdentificador(e.target.value)}
                required placeholder="Legajo o cédula" disabled={enviando} />
            </div>
          </label>
        </div>

        <label className="lg-field">
          <span>Email</span>
          <div className="lg-input">
            {Icono.email}
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              required autoComplete="email" placeholder="tu@email.com" disabled={enviando} />
          </div>
        </label>

        <label className="lg-field">
          <span>Contraseña</span>
          <div className="lg-input">
            {Icono.candado}
            <input type={verPassword ? "text" : "password"} value={password}
              onChange={(e) => setPassword(e.target.value)}
              required minLength={6} autoComplete="new-password" placeholder="Mínimo 6 caracteres" disabled={enviando} />
            <BotonOjo visible={verPassword} onClick={() => setVerPassword((v) => !v)} disabled={enviando} />
          </div>
          {password && (
            <div className={`lg-fuerza nivel-${fuerza}`}>
              <div className="lg-fuerza-barras"><i /><i /><i /><i /></div>
              <small>{NIVELES[fuerza]}</small>
            </div>
          )}
        </label>

        {error && <p className="lg-error" role="alert">{error}</p>}

        <button type="submit" className="lg-submit" disabled={enviando}>
          {enviando ? <><span className="lg-spinner" /> Creando cuenta...</> : <>Crear mi cuenta <span aria-hidden="true">→</span></>}
        </button>

        <div className="lg-divider"><span>¿Ya tenés cuenta?</span></div>
        <Link to="/login" className="lg-register">Iniciar sesión</Link>

        <p className="lg-foot">{Icono.escudo} Tu contraseña se guarda cifrada con bcrypt</p>
      </form>
    </AuthLayout>
  );
}
