import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DataTableSkeleton,
  InlineNotification,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tile,
} from '@carbon/react';
import { OpenmrsDatePicker } from '@openmrs/esm-framework';
import {
  type ColumnaOrden,
  type Direccion,
  esPeriodoValido,
  ordenar,
  type Periodo,
  useIncidenciasPorLugar,
} from './incidencias.resource';
import styles from './incidencias.scss';

const formatoPorcentaje = new Intl.NumberFormat('es-AR', { style: 'percent', maximumFractionDigits: 1 });

const Incidencias: React.FC = () => {
  const { t } = useTranslation();
  const [periodo, setPeriodo] = useState<Periodo>({});
  const [orden, setOrden] = useState<{ columna: ColumnaOrden; direccion: Direccion }>({
    columna: 'cantidad',
    direccion: 'DESC',
  });
  const { porLugar, total, error, isLoading } = useIncidenciasPorLugar(periodo);

  const periodoValido = esPeriodoValido(periodo);
  const hayFiltro = Boolean(periodo.desde || periodo.hasta);
  const filas = useMemo(() => ordenar(porLugar, orden.columna, orden.direccion), [porLugar, orden]);

  const columnas: Array<{ key: ColumnaOrden; titulo: string }> = [
    { key: 'lugar', titulo: t('lugar', 'Lugar') },
    { key: 'cantidad', titulo: t('cantidad', 'Cantidad') },
    { key: 'porcentaje', titulo: t('porcentaje', 'Porcentaje') },
  ];

  // El primer clic en una columna ordena de menor a mayor; los siguientes alternan el sentido
  const ordenarPor = (columna: ColumnaOrden) =>
    setOrden((actual) => ({
      columna,
      direccion: actual.columna === columna && actual.direccion === 'ASC' ? 'DESC' : 'ASC',
    }));

  const contenido = () => {
    if (!periodoValido) {
      return null;
    }
    if (error) {
      return (
        <InlineNotification
          kind="error"
          lowContrast
          hideCloseButton
          title={t('errorCargando', 'No se pudieron cargar las incidencias')}
          subtitle={error.message}
        />
      );
    }
    if (isLoading) {
      return (
        <DataTableSkeleton role="progressbar" columnCount={3} rowCount={5} showHeader={false} showToolbar={false} />
      );
    }
    if (total === 0) {
      return (
        <Tile className={styles.vacio}>
          {hayFiltro
            ? t('sinIncidenciasPeriodo', 'No hubo incidencias en el período elegido.')
            : t('sinIncidencias', 'Todavía no hay incidencias registradas.')}
        </Tile>
      );
    }
    return (
      <>
        <p className={styles.total}>
          {t('totalIncidencias', 'Total de incidencias')}: <strong>{total}</strong>
        </p>
        <TableContainer>
          <Table useZebraStyles aria-label={t('incidenciasHeading', 'Estadísticas de incidencias')}>
            <TableHead>
              <TableRow>
                {columnas.map(({ key, titulo }) => (
                  <TableHeader
                    key={key}
                    isSortable
                    isSortHeader={orden.columna === key}
                    sortDirection={orden.columna === key ? orden.direccion : 'NONE'}
                    onClick={() => ordenarPor(key)}
                  >
                    {titulo}
                  </TableHeader>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {filas.map((fila) => (
                <TableRow key={fila.lugarUuid}>
                  <TableCell>{fila.lugar || t('sinLugar', 'Sin lugar registrado')}</TableCell>
                  <TableCell>{fila.cantidad}</TableCell>
                  <TableCell>{formatoPorcentaje.format(fila.porcentaje / 100)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </>
    );
  };

  return (
    <div className={styles.container}>
      <h1 className={styles.heading}>{t('incidenciasHeading', 'Estadísticas de incidencias')}</h1>
      <p className={styles.content}>
        {t('incidenciasDescription', 'Cantidad y porcentaje de incidencias según el lugar donde ocurrieron.')}
      </p>

      <div className={styles.filtros}>
        <OpenmrsDatePicker
          id="incidencias-desde"
          labelText={t('desde', 'Desde')}
          value={periodo.desde ?? null}
          maxDate={new Date()}
          onChange={(desde) => setPeriodo((actual) => ({ ...actual, desde }))}
        />
        <OpenmrsDatePicker
          id="incidencias-hasta"
          labelText={t('hasta', 'Hasta')}
          value={periodo.hasta ?? null}
          maxDate={new Date()}
          onChange={(hasta) => setPeriodo((actual) => ({ ...actual, hasta }))}
          isInvalid={!periodoValido}
          invalidText={t('periodoInvalido', 'La fecha "Hasta" no puede ser anterior a "Desde".')}
        />
        <Button kind="ghost" size="md" disabled={!hayFiltro} onClick={() => setPeriodo({})}>
          {t('limpiarFechas', 'Limpiar fechas')}
        </Button>
      </div>

      {contenido()}
    </div>
  );
};

export default Incidencias;
