import { localApi } from './localApi';
import type { LibraryApi } from './types';

export const api: LibraryApi = localApi;
export { NotFoundError } from './types';
export type { LibraryApi } from './types';
