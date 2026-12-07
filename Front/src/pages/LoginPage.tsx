import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { mensajeError } from "../services/errors";
import { AuthCardHead, AuthLayout, BotonOjo, Icono } from "../components/AuthLayout";
import { SimulacionSwitch } from "../components/SimulacionSwitch";
import { BotonInstalarApp } from "../components/InstalarApp";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [verPassword, setVerPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await login({ email, password });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(mensajeError(err, "No se pudo iniciar sesión"));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <AuthLayout
      titulo={<>Cada gota cuenta.<br />Controlala desde cualquier lugar.</>}
      descripcion="Medí el consumo de agua de tu vivienda segundo a segundo, recibí alertas de consumo anormal y abrí o cerrá la electroválvula con un clic."
    >
      <form className="lg-card" onSubmit={onSubmit}>
        <SimulacionSwitch />
        <AuthCardHead titulo="Bienvenido de nuevo" subtitulo="Iniciá sesión para ver el consumo de tu hogar" />

        <label className="lg-field">
          <span>Email</span>
          <div className="lg-input">
            {Icono.email}
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              required autoFocus autoComplete="email" placeholder="tu@email.com" disabled={enviando} />
          </div>
        </label>

        <label className="lg-field">
          <span>Contraseña</span>
          <div className="lg-input">
            {Icono.candado}
            <input type={verPassword ? "text" : "password"} value={password}
              onChange={(e) => setPassword(e.target.value)}
              required minLength={6} autoComplete="current-password" placeholder="••••••••" disabled={enviando} />
            <BotonOjo visible={verPassword} onClick={() => setVerPassword((v) => !v)} disabled={enviando} />
          </div>
        </label>

        {error && <p className="lg-error" role="alert">{error}</p>}

        <button type="submit" className="lg-submit" disabled={enviando}>
          {enviando ? <><span className="lg-spinner" /> Ingresando...</> : <>Ingresar al dashboard <span aria-hidden="true">→</span></>}
        </button>

        <div className="lg-divider"><span>¿Primera vez aquí?</span></div>
        <Link to="/registro" className="lg-register">Crear una cuenta nueva</Link>

        <BotonInstalarApp />

        <p className="lg-foot">{Icono.escudo} Conexión segura · contraseñas cifradas con bcrypt</p>
      </form>
    </AuthLayout>
  );
}
