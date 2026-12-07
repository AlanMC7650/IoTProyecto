import { api } from "./api";

export interface EstadoSimulacion {
  activa: boolean;
  permitida: boolean;
  dispositivos: number;
}

export const SimulacionApi = {
  async estado(): Promise<EstadoSimulacion> {
    const { data } = await api.get<EstadoSimulacion>("/simulacion");
    return data;
  },

  async cambiar(activa: boolean): Promise<EstadoSimulacion> {
    const { data } = await api.post<EstadoSimulacion>("/simulacion", { activa });
    return data;
  },
};
