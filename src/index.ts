import { defineConfigSchema, getAsyncLifecycle, getSyncLifecycle } from '@openmrs/esm-framework';
import { configSchema } from './config-schema';
import { moduleName } from './constants';
import { createDashboardLink } from './create-dashboard-link.component';
import { incidenciasDashboardMeta } from './dashboard.meta';

const options = {
  featureName: 'incidencias',
  moduleName,
};

export const importTranslation = require.context('../translations', false, /.json$/, 'lazy');

export function startupApp() {
  defineConfigSchema(moduleName, configSchema);
}

// t('incidencias', 'Incidencias')
/** Link "Incidencias" en el menú lateral de inicio. */
export const incidenciasDashboardLink = getSyncLifecycle(createDashboardLink(incidenciasDashboardMeta), options);

/** Contenido que se muestra en /home/incidencias. */
export const incidenciasDashboard = getAsyncLifecycle(() => import('./incidencias.component'), options);
