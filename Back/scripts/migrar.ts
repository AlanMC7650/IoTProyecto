// Aplica en la base de datos (la de Back/.env) los archivos de ../migraciones,
// en orden. Todos son idempotentes (CREATE OR REPLACE), se pueden repetir.
//   npm run migrar
import "dotenv/config";
import fs from "fs";
import path from "path";
import { Client } from "pg";
import { opcionesConexion } from "../src/config/data-source";

async function main() {
  const carpeta = path.join(__dirname, "..", "..", "migraciones");
  const archivos = fs.readdirSync(carpeta).filter((a) => a.endsWith(".sql")).sort();
  const cliente = new Client(opcionesConexion());
  await cliente.connect();
  try {
    for (const archivo of archivos) {
      await cliente.query(fs.readFileSync(path.join(carpeta, archivo), "utf8"));
      console.log("Aplicada:", archivo);
    }
  } finally {
    await cliente.end();
  }
}

main().catch((error) => {
  console.error("Error en la migración:", error.message);
  process.exit(1);
});
