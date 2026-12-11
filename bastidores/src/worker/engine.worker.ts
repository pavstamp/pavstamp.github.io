import * as Comlink from 'comlink';
import { openDb } from '../persistence/db';
import { SaveRepository } from '../persistence/saveRepository';
import { createEngineHost } from './host';

Comlink.expose(createEngineHost({ repo: new SaveRepository(openDb()) }));
