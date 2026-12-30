import { Type } from '@openmrs/esm-framework';

export const configSchema = {
  encounterTypeUuid: {
    _type: Type.UUID,
    _default: 'a1f5c3d2-4b6e-4e8a-9f2d-1b3e8e4a2d7f',
    _description: 'Tipo de encuentro con el que se guarda el formulario "Registro de incidencias"',
  },
};

export interface ConfigSchema {
  encounterTypeUuid: string;
}
