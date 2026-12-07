# Levantar AquaControl en tu PC para la demo

Esta guía levanta el Back en tu PC, conectado a la base de Supabase del equipo, y lo publica en Internet con ngrok. Así la web y la app de la tablet o el celular funcionan desde cualquier red. Se tarda unos 15 minutos la primera vez.

> **Importante:** solo una persona a la vez puede tener levantado el túnel con el mismo dominio de ngrok. Antes de empezar, confirmá con el equipo que nadie más lo tenga levantado.

## 1. Lo que necesitás instalar

| Programa | Versión | Para qué |
|---|---|---|
| [Git](https://git-scm.com/downloads) | cualquiera | bajar el código |
| [Node.js](https://nodejs.org) | 22 LTS | correr el Back y compilar la web |
| [ngrok](https://ngrok.com/download) | 3.x | publicar el Back en Internet |

Para comprobar la instalación, en una terminal:

```bash
git --version
node --version   # debe decir v22.x
ngrok version
```

## 2. Bajar el código en la rama correcta

```bash
git clone https://github.com/AlanMC7650/IoTProyecto.git
cd IoTProyecto
git checkout feature/movil-rediseno-simulacion
```

> Usá esta rama, no `main`. En `main` todavía no existe el modo simulación y la app falla al consultarlo.

## 3. Pedir los dos archivos secretos

Estos archivos **no están en Git** porque tienen contraseñas. Pedíselos a Alan **por mensaje privado**, nunca por un grupo ni por un commit:

| Archivo | Dónde va | Qué tiene |
|---|---|---|
| `.env` | `Back/.env` | conexión a Supabase y clave JWT |
| `ngrok.yml` | `Back/ngrok.yml` | token de ngrok y dominio fijo |

Si preferís armar el `.env` vos, copiá `Back/.env.example` a `Back/.env` y completá los valores que te pase Alan.

## 4. Instalar dependencias y compilar la web

```bash
cd Back
npm install
npm --prefix ../Front install
npm run front
```

`npm run front` compila la web y la copia a `Back/public`. Así el Back sirve la versión nueva, con el rediseño oscuro y la simulación.

## 5. Levantar el Back

En la carpeta `Back`:

```bash
npm run dev
```

Funciona si ves esto:

```
Servidor corriendo en puerto 3000
Escuchando tiempo real (LISTEN nueva_lectura, estado_vivo)
```

Dejá esa terminal abierta.

## 6. Levantar el túnel de ngrok

Abrí **otra terminal**, también en la carpeta `Back`:

```bash
npm run tunnel
```

Funciona cuando ngrok muestra `Session Status: online` y la dirección:

```
https://undercook-overdrawn-exclusive.ngrok-free.dev -> http://localhost:3000
```

Dejá esta terminal abierta también.

## 7. Activar la simulación

La simulación crea un "Simulador ESP32" con datos en vivo para cada usuario que entre. Sirve para mostrar la app sin el dispositivo real. Para activarla:

- Abrí la web o la app y prendé el switch **"Modo simulación"** en la pantalla de login.

> La simulación vive en memoria. **Cada vez que reinicies el Back se apaga** y hay que volver a activarla.

> Cada usuario que entra con la simulación activa recibe un dispositivo simulado con 7 días de lecturas falsas en Supabase.

## 8. Probar

| Qué | Cómo |
|---|---|
| Web | Abrí `https://undercook-overdrawn-exclusive.ngrok-free.dev` en el navegador. La primera vez ngrok muestra un aviso: tocá **Visit Site**. |
| App Android | Instalá el APK. En el login, abajo, tocá **"Servidor"** y verificá que diga `https://undercook-overdrawn-exclusive.ngrok-free.dev`. |
| Cuenta | Usá una cuenta que exista en Supabase, o creá una desde "Crear una cuenta nueva". |

Si todo está bien, al entrar aparece **"Simulador ESP32"** con la gráfica moviéndose cada segundo.

## 9. Apagar

En cada una de las dos terminales, presioná `Ctrl + C`.

## Problemas comunes

| Síntoma | Causa probable | Solución |
|---|---|---|
| ngrok dice `ERR_NGROK_334` o "already online" | Otra persona tiene levantado el mismo dominio | Pedile que apague su túnel y volvé a correr `npm run tunnel` |
| ngrok dice `ERR_NGROK_3200` / "endpoint offline" en la web o la app | El túnel no está corriendo | Revisá la terminal del paso 6 |
| ngrok dice `ERR_NGROK_502` / "failed to complete tunnel connection" | El Back no está corriendo | Revisá la terminal del paso 5 |
| El Back muestra un error de conexión a la base (`ECONNREFUSED`, `password authentication failed`) | El `Back/.env` está mal o incompleto | Comparalo con el que te pasó Alan |
| `EADDRINUSE: port 3000` | Otro programa usa el puerto 3000 (por ejemplo, Docker del proyecto) | Cerralo, o corré `docker compose down` en la raíz del repo |
| La app muestra un error al iniciar sesión | La dirección de "Servidor" está mal | Corregila en el login, como en el paso 8 |
| No aparece "Simulador ESP32" | La simulación está apagada | Activala, como en el paso 7, y deslizá hacia abajo para recargar |
| La web se ve con el diseño viejo | No se recompiló la web | Corré `npm run front` y recargá la página |

## Sin el `ngrok.yml` de Alan

Si no podés usar el token de Alan, usá tu propia cuenta de ngrok:

1. Creá una cuenta gratis en [ngrok.com](https://ngrok.com) y reclamá tu dominio fijo gratuito en **Domains**.
2. Creá `Back/ngrok.yml` con tu token y tu dominio:

   ```yaml
   version: "2"
   authtoken: TU_TOKEN
   tunnels:
     backend:
       proto: http
       addr: 3000
       hostname: tu-dominio.ngrok-free.dev
   ```

3. En la app, cambiá **"Servidor"** a `https://tu-dominio.ngrok-free.dev`. La web no necesita cambios: usá tu dominio en el navegador.
