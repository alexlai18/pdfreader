import { config } from '../../config';
import { cloudApi } from './cloudApi';
import { localApi } from './localApi';
import type { LibraryApi } from './types';

export const api: LibraryApi = config.backend === 'local' ? localApi : cloudApi;
export { NotFoundError } from './types';
export type { LibraryApi } from './types';
