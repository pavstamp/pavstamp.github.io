import * as Comlink from 'comlink';
import type { EngineHostApi } from './host';

let remote: Comlink.Remote<EngineHostApi> | null = null;

/** Conexão única com o motor no Web Worker. */
export function engine(): Comlink.Remote<EngineHostApi> {
  if (!remote) {
    const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module', name: 'bastidores-engine' });
    remote = Comlink.wrap<EngineHostApi>(worker);
  }
  return remote;
}
