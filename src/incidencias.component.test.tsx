import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useConfig, useFhirFetchAll } from '@openmrs/esm-framework';
import Incidencias from './incidencias.component';

const mockUseConfig = vi.mocked(useConfig);
const mockUseFhirFetchAll = vi.mocked(useFhirFetchAll);

const incidencia = (uuid: string, lugar: string) => ({
  resourceType: 'Encounter',
  status: 'unknown',
  location: [{ location: { reference: `Location/${uuid}`, display: lugar } }],
});

function responder(valores: object) {
  mockUseFhirFetchAll.mockReturnValue({ isLoading: false, ...valores } as ReturnType<typeof useFhirFetchAll>);
}

/** Texto de cada fila, sin el encabezado y con espacios comunes. */
const filas = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((fila) =>
      within(fila)
        .getAllByRole('cell')
        .map((celda) => celda.textContent?.replace(/\s/g, ' ')),
    );

const ultimaUrl = () => mockUseFhirFetchAll.mock.lastCall?.[0] as string | null;

describe('Incidencias', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({ encounterTypeUuid: 'tipo-incidencia' });
    responder({
      data: [incidencia('p', 'Patio'), incidencia('c', 'Comedor'), incidencia('c', 'Comedor')],
    });
  });

  it('muestra cantidad y porcentaje por lugar, empezando por el de más incidencias', () => {
    render(<Incidencias />);
    expect(screen.getByRole('heading', { name: 'Estadísticas de incidencias' })).toBeInTheDocument();
    expect(filas()).toEqual([
      ['Comedor', '2', '66,7%'],
      ['Patio', '1', '33,3%'],
    ]);
  });

  it.each(['Lugar', 'Cantidad', 'Porcentaje'])('ordena por %s en los dos sentidos', async (columna) => {
    const user = userEvent.setup();
    render(<Incidencias />);
    const encabezado = () => screen.getByRole('columnheader', { name: new RegExp(columna) });
    const boton = () => within(encabezado()).getByRole('button');

    await user.click(boton());
    expect(encabezado()).toHaveAttribute('aria-sort', 'ascending');
    const ascendente = filas();

    await user.click(boton());
    expect(encabezado()).toHaveAttribute('aria-sort', 'descending');
    expect(filas()).toEqual([...ascendente].reverse());
    expect(ascendente[0][0]).toBe(columna === 'Lugar' ? 'Comedor' : 'Patio');
  });

  it('filtra por fecha y permite limpiar el filtro', async () => {
    const user = userEvent.setup();
    render(<Incidencias />);
    expect(ultimaUrl()).not.toContain('date=');

    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-01-31' } });
    expect(ultimaUrl()).toContain('date=ge2026-01-01');
    expect(ultimaUrl()).toContain('date=lt2026-02-01');

    await user.click(screen.getByRole('button', { name: 'Limpiar fechas' }));
    expect(ultimaUrl()).not.toContain('date=');
  });

  it('avisa si el período está al revés y no consulta', () => {
    render(<Incidencias />);
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-02-01' } });
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-01-01' } });
    expect(screen.getByText(/no puede ser anterior/)).toBeInTheDocument();
    expect(ultimaUrl()).toBeNull();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('distingue cuando no hay incidencias de cuando no las hubo en el período', () => {
    responder({ data: [] });
    render(<Incidencias />);
    expect(screen.getByText('Todavía no hay incidencias registradas.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-01-01' } });
    expect(screen.getByText('No hubo incidencias en el período elegido.')).toBeInTheDocument();
  });

  it('muestra el error del servidor', () => {
    responder({ data: undefined, error: new Error('sin permiso') });
    render(<Incidencias />);
    expect(screen.getByText('No se pudieron cargar las incidencias')).toBeInTheDocument();
    expect(screen.getByText('sin permiso')).toBeInTheDocument();
  });
});
