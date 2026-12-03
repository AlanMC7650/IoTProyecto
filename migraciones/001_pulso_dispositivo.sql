-- =====================================================================
-- Tiempo real de 1 segundo: pulso_dispositivo
--
-- El ESP32 guarda una lectura cada 5 s (registrar_lecturas), pero además, en
-- los segundos intermedios, manda un "pulso" por la misma conexión TLS que ya
-- tiene abierta (keep-alive). El pulso NO inserta filas: solo avisa al
-- servidor (pg_notify 'estado_vivo') con el estado instantáneo y devuelve la
-- orden de la válvula. Así:
--   * el dashboard se actualiza cada ~1 s (antes cada 5 s);
--   * una orden del dashboard llega al ESP32 en ~1 s (antes hasta 5-10 s);
--   * la base no crece más: siguen siendo ~17 000 filas por día.
-- Idempotente: se puede correr varias veces (CREATE OR REPLACE).
-- =====================================================================
CREATE OR REPLACE FUNCTION pulso_dispositivo(p_token text, p_vivo jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  d        dispositivo;
  v_estado jsonb;
BEGIN
  SELECT * INTO d FROM dispositivo
   WHERE token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
     AND estado = 'vinculado';
  IF NOT FOUND THEN
    -- El ESP32 busca la palabra "token" para borrar el suyo y volver a anunciarse
    RAISE EXCEPTION 'token invalido';
  END IF;
  IF jsonb_typeof(p_vivo) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'p_vivo debe ser un objeto';
  END IF;

  UPDATE dispositivo SET ultima_conexion = now() WHERE id_dispositivo = d.id_dispositivo;
  v_estado := estado_dispositivo(d.id_dispositivo);

  -- Solo se reenvían campos conocidos y con su tipo (nada de texto libre)
  PERFORM pg_notify('estado_vivo', jsonb_build_object(
    'id_dispositivo', d.id_dispositivo,
    'vivo', jsonb_build_object(
      'caudal_lmin',     round(coalesce((p_vivo->>'caudal_lmin')::numeric, 0), 3),
      'volumen_l',       round(coalesce((p_vivo->>'volumen_l')::numeric, 0), 3),
      'nivel_agua',      (p_vivo->>'nivel_agua')::int,
      'fuga',            coalesce((p_vivo->>'fuga')::boolean, false),
      'valvula_abierta', (p_vivo->>'valvula_abierta')::boolean,
      'led_estado',      left(p_vivo->>'led_estado', 12),
      'led_brillo',      (p_vivo->>'led_brillo')::int,
      'fecha',           now()),
    'estado', v_estado)::text);

  RETURN v_estado;
END;
$$;

REVOKE ALL ON FUNCTION pulso_dispositivo(text, jsonb) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    GRANT EXECUTE ON FUNCTION pulso_dispositivo(text, jsonb) TO anon;
  END IF;
END $$;
