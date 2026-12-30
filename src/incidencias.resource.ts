import { useMemo } from 'react';
import dayjs from 'dayjs';
import { fhirBaseUrl, useConfig, useFhirFetchAll } from '@openmrs/esm-framework';
import { type ConfigSchema } from './config-schema';

/** Una fila de la tabla: las incidencias ocurridas en un lugar. */
export interface IncidenciasPorLugar {
  lugarUuid: string;
  /** Vacío si la incidencia no tiene lugar registrado. */
  lugar: string;
  cantidad: number;
  /** Sobre el total de incidencias, de 0 a 100 y sin redondear. */
  porcentaje: number;
}

/** Período a consultar. Cada extremo es opcional y los dos días se incluyen completos. */
export interface Periodo {
  desde?: Date | null;
  hasta?: Date | null;
}

export type ColumnaOrden = 'lugar' | 'cantidad' | 'porcentaje';
export type Direccion = 'ASC' | 'DESC';

export function esPeriodoValido({ desde, hasta }: Periodo) {
  return !desde || !hasta || !dayjs(desde).isAfter(hasta, 'day');
}

/**
 * Se usa FHIR porque el REST de OpenMRS solo busca encuentros de un paciente en particular.
 * 100 es el máximo por página que acepta el servidor.
 */
export function urlIncidencias(encounterTypeUuid: string, { desde, hasta }: Periodo = {}) {
  const params = new URLSearchParams({
    type: encounterTypeUuid,
    _sort: '-date',
    _count: '100',
    _summary: 'data',
  });
  if (desde) {
    params.append('date', `ge${dayjs(desde).startOf('day').toISOString()}`);
  }
  if (hasta) {
    // Hasta el comienzo del día siguiente, para incluir todo el día elegido
    params.append('date', `lt${dayjs(hasta).add(1, 'day').startOf('day').toISOString()}`);
  }
  return `${fhirBaseUrl}/Encounter?${params.toString()}`;
}

/** Los empates se resuelven por nombre, siempre de la A a la Z. */
export function ordenar(filas: Array<IncidenciasPorLugar>, columna: ColumnaOrden, direccion: Direccion) {
  const signo = direccion === 'ASC' ? 1 : -1;
  const porNombre = (a: IncidenciasPorLugar, b: IncidenciasPorLugar) =>
    a.lugar.localeCompare(b.lugar, 'es', { numeric: true });

  return [...filas].sort((a, b) =>
    columna === 'lugar' ? signo * porNombre(a, b) : signo * (a[columna] - b[columna]) || porNombre(a, b),
  );
}

/**
 * Agrupa las incidencias por lugar, de mayor a menor cantidad.
 * Los lugares sin incidencias no aparecen.
 */
export function agruparPorLugar(incidencias: Array<fhir.Encounter>): Array<IncidenciasPorLugar> {
  const lugares = new Map<string, { lugar: string; cantidad: number }>();

  for (const incidencia of incidencias) {
    const referencia = incidencia.location?.[0]?.location;
    // La referencia tiene la forma "Location/<uuid>"
    const uuid = referencia?.reference?.split('/').pop() ?? '';
    const acumulado = lugares.get(uuid);
    if (acumulado) {
      acumulado.cantidad += 1;
    } else {
      lugares.set(uuid, { lugar: referencia?.display ?? '', cantidad: 1 });
    }
  }

  const filas = Array.from(lugares, ([lugarUuid, { lugar, cantidad }]) => ({
    lugarUuid,
    lugar,
    cantidad,
    porcentaje: (cantidad / incidencias.length) * 100,
  }));
  return ordenar(filas, 'cantidad', 'DESC');
}

/** Estadísticas de las incidencias del período, de todos los residentes. No consulta si el período no es válido. */
export function useIncidenciasPorLugar(periodo: Periodo = {}) {
  const { encounterTypeUuid } = useConfig<ConfigSchema>();
  const { data, error, isLoading } = useFhirFetchAll<fhir.Encounter>(
    esPeriodoValido(periodo) ? urlIncidencias(encounterTypeUuid, periodo) : null,
  );

  // Sin resultados, useFhirFetchAll devuelve [undefined] en lugar de una lista vacía
  const incidencias = useMemo(() => (data ?? []).filter(Boolean), [data]);
  const porLugar = useMemo(() => agruparPorLugar(incidencias), [incidencias]);

  return {
    porLugar,
    total: incidencias.length,
    error,
    // Con varias páginas, los datos recién están cuando llegaron todas
    isLoading: isLoading || (!data && !error),
  };
}
