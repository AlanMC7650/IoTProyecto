import { Router } from "express";
import { SimulacionService, simulacionPermitida } from "../services/simulacion.service";
import { AppError } from "../utils/AppError";

const router = Router();

router.get("/", (_req, res) => {
  res.json(SimulacionService.estado());
});

router.post("/", async (req, res) => {
  if (!simulacionPermitida()) {
    throw new AppError("La simulación está deshabilitada en este servidor", 403);
  }
  if (typeof req.body?.activa !== "boolean") {
    throw new AppError("activa debe ser true o false", 400);
  }
  const estado = req.body.activa
    ? await SimulacionService.activar()
    : await SimulacionService.desactivar();
  res.json(estado);
});

export default router;
