import type {
  AskLibraryAvailability,
  AskLibraryRequest,
  AskLibraryResult,
} from '../../shared/askLibrary';
import { invoke } from '../ipc';

export const askLibraryApi = {
  status: (): Promise<AskLibraryAvailability> => invoke('askLibrary:status'),
  // Una frase -> un filtro. Solo viajan la frase y los nombres de género.
  interpret: (request: AskLibraryRequest): Promise<AskLibraryResult> =>
    invoke('askLibrary:interpret', request),
};
