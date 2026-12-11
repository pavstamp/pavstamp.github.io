import { useEffect, useState } from 'react';
import type { QueryParams, QueryResult, QueryType } from '../../engine';
import { engine } from '../../worker/client';
import { useSession } from '../stores/session';

/**
 * Lê uma consulta do motor e recarrega sempre que um comando muda o mundo.
 * Devolve undefined enquanto carrega; o resultado anterior fica na tela até
 * o novo chegar, sem piscar.
 */
export function useEngineQuery<K extends QueryType>(type: K, params: QueryParams<K>, enabled = true): QueryResult<K> | undefined {
  const revision = useSession((s) => s.revision);
  const [state, setState] = useState<{ key: string; value: QueryResult<K> } | undefined>(undefined);
  const key = `${type}:${JSON.stringify(params)}`;

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void engine()
      .query(type, params)
      .then((result) => {
        if (alive && result.ok) setState({ key, value: result.value as QueryResult<K> });
      });
    return () => {
      alive = false;
    };
    // params entra pela chave serializada.
  }, [key, revision, enabled]);

  return state?.key === key ? state.value : undefined;
}
