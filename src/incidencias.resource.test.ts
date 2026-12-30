import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useConfig, useFhirFetchAll } from '@openmrs/esm-framework';
import {
  agruparPorLugar,
  esPeriodoValido,
  ordenar,
  urlIncidencias,
  useIncidenciasPorLugar,
} from './incidencias.resource';

const TIPO = 'a1f5c3d2-4b6e-4e8a-9f2d-1b3e8e4a2d7f';
const mockUseConfig = vi.mocked(useConfig);
const mockUseFhirFetchAll = vi.mocked(useFhirFetchAll);

function incidencia(uuid?: string, lugar?: string) {
  return {
    resourceType: 'Encounter',
    status: 'unknown',
    location: uuid ? [{ location: { reference: `Location/${uuid}`, display: lugar } }] : undefined,
  } as fhir.Encounter;
}

describe('agruparPorLugar', () => {
  it('cuenta las incidencias y calcula el porcentaje sobre el total', () => {
    const resultado = agruparPorLugar([
      incidencia('patio', 'Patio'),
      incidencia('comedor', 'Comedor'),
      incidencia('comedor', 'Comedor'),
      incidencia('comedor', 'Comedor'),
    ]);
    expect(resultado).toEqual([
      { lugarUuid: 'comedor', lugar: 'Comedor', cantidad: 3, porcentaje: 75 },
      { lugarUuid: 'patio', lugar: 'Patio', cantidad: 1, porcentaje: 25 },
    ]);
  });

  it('los porcentajes suman 100 aunque la división no sea exacta', () => {
    const resultado = agruparPorLugar([incidencia('a', 'A'), incidencia('b', 'B'), incidencia('c', 'C')]);
    expect(resultado.reduce((suma, fila) => suma + fila.porcentaje, 0)).toBeCloseTo(100);
  });

  it('no mezcla lugares de distinta sede que tengan el mismo nombre', () => {
    expect(agruparPorLugar([incidencia('hogar', 'Comedor'), incidencia('residencia', 'Comedor')])).toHaveLength(2);
  });

  it('ordena los empates por nombre, con los números en orden natural', () => {
    const resultado = agruparPorLugar([incidencia('10', 'Habitación 10'), incidencia('2', 'Habitación 2')]);
    expect(resultado.map((fila) => fila.lugar)).toEqual(['Habitación 2', 'Habitación 10']);
  });

  it('cuenta en el total las incidencias sin lugar', () => {
    const resultado = agruparPorLugar([incidencia('patio', 'Patio'), incidencia()]);
    expect(resultado).toContainEqual({ lugarUuid: '', lugar: '', cantidad: 1, porcentaje: 50 });
  });

  it('sin incidencias devuelve una lista vacía', () => {
    expect(agruparPorLugar([])).toEqual([]);
  });
});

describe('ordenar', () => {
  const filas = agruparPorLugar([
    incidencia('b', 'B'),
    incidencia('a', 'A'),
    incidencia('c', 'C'),
    incidencia('c', 'C'),
  ]);
  const nombres = (...args: [Parameters<typeof ordenar>[1], Parameters<typeof ordenar>[2]]) =>
    ordenar(filas, ...args).map((fila) => fila.lugar);

  it('ordena cada columna en los dos sentidos', () => {
    expect(nombres('lugar', 'ASC')).toEqual(['A', 'B', 'C']);
    expect(nombres('lugar', 'DESC')).toEqual(['C', 'B', 'A']);
    expect(nombres('cantidad', 'ASC')).toEqual(['A', 'B', 'C']);
    expect(nombres('cantidad', 'DESC')).toEqual(['C', 'A', 'B']);
    expect(nombres('porcentaje', 'ASC')).toEqual(['A', 'B', 'C']);
    expect(nombres('porcentaje', 'DESC')).toEqual(['C', 'A', 'B']);
  });
});

describe('filtro por fecha', () => {
  const fechas = (periodo: Parameters<typeof urlIncidencias>[1]) =>
    new URLSearchParams(urlIncidencias(TIPO, periodo).split('?')[1]).getAll('date');

  it('incluye completos el primer y el último día', () => {
    expect(fechas({ desde: new Date(2026, 0, 1, 15), hasta: new Date(2026, 0, 31, 9) })).toEqual([
      `ge${new Date(2026, 0, 1).toISOString()}`,
      `lt${new Date(2026, 1, 1).toISOString()}`,
    ]);
  });

  it('acepta un solo extremo o ninguno', () => {
    expect(fechas({ desde: new Date(2026, 0, 1) })).toHaveLength(1);
    expect(fechas({ hasta: new Date(2026, 0, 1) })).toHaveLength(1);
    expect(fechas({})).toHaveLength(0);
  });

  it('acepta un único día y rechaza un período al revés', () => {
    expect(esPeriodoValido({ desde: new Date(2026, 0, 5, 18), hasta: new Date(2026, 0, 5, 8) })).toBe(true);
    expect(esPeriodoValido({ desde: new Date(2026, 0, 6), hasta: new Date(2026, 0, 5) })).toBe(false);
  });
});

describe('useIncidenciasPorLugar', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({ encounterTypeUuid: TIPO });
  });

  function respuesta(valores: object) {
    mockUseFhirFetchAll.mockReturnValue(valores as ReturnType<typeof useFhirFetchAll>);
  }

  it('pide solo los encuentros del tipo "Registro de incidencias"', () => {
    respuesta({ data: [incidencia('patio', 'Patio')], isLoading: false });
    const { result } = renderHook(() => useIncidenciasPorLugar());
    expect(mockUseFhirFetchAll).toHaveBeenCalledWith(urlIncidencias(TIPO));
    expect(urlIncidencias(TIPO)).toContain(`/Encounter?type=${TIPO}&`);
    expect(result.current).toMatchObject({ total: 1, isLoading: false });
  });

  it('un período sin resultados da cero incidencias', () => {
    // Así responde useFhirFetchAll cuando el servidor devuelve un Bundle sin "entry"
    respuesta({ data: [undefined], isLoading: false });
    const { result } = renderHook(() => useIncidenciasPorLugar());
    expect(result.current).toMatchObject({ porLugar: [], total: 0, isLoading: false });
  });

  it('sigue cargando mientras faltan páginas', () => {
    respuesta({ data: undefined, isLoading: false });
    expect(renderHook(() => useIncidenciasPorLugar()).result.current.isLoading).toBe(true);
  });

  it('informa el error sin quedarse cargando', () => {
    const error = new Error('sin conexión');
    respuesta({ data: undefined, error, isLoading: false });
    expect(renderHook(() => useIncidenciasPorLugar()).result.current).toMatchObject({ error, isLoading: false });
  });
});
