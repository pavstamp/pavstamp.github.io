import { useRef, useState, type ReactNode } from 'react';
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_text,
  tableFeatures,
  useTable,
  type CellData,
  type ColumnDef,
  type RowData,
  type SortingState,
  type TableFeatures,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import styles from './DataTable.module.css';

declare module '@tanstack/table-core' {
  interface ColumnMeta<in out TFeatures extends TableFeatures, in out TData extends RowData, TValue extends CellData = CellData> {
    /** Largura CSS da coluna (ex.: '64px' ou 'minmax(160px, 1fr)'). */
    width?: string;
    align?: 'start' | 'end' | 'center';
  }
}

const ROW_H = 36;

/** Recursos da tabela (fora do componente, para não recriar a cada render). */
export const tableFeats = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic, text: sortFn_text },
});
export type TableFeats = typeof tableFeats;
export const columnHelper = <T,>() => createColumnHelper<TableFeats, T & RowData>();
export type Columns<T> = ColumnDef<TableFeats, T & RowData, any>[];

export interface DataTableProps<T> {
  readonly data: readonly T[];
  readonly columns: Columns<T>;
  readonly label: string;
  readonly getRowId: (row: T) => string;
  readonly onRowClick?: (row: T) => void;
  readonly selectedId?: string | null;
  readonly initialSorting?: SortingState;
  /** Altura máxima da área rolável; sem valor, a tabela cresce. */
  readonly maxHeight?: number;
  readonly empty?: ReactNode;
  readonly rowClassName?: (row: T) => string | undefined;
}

/**
 * Tabela densa (linhas de 36 px, GDD 10.3) com ordenação por coluna e
 * virtualização: só as linhas visíveis vão para o DOM.
 */
export function DataTable<T>({ data, columns, label, getRowId, onRowClick, selectedId, initialSorting = [], maxHeight, empty, rowClassName }: DataTableProps<T>) {
  const { t } = useTranslation();
  const [initial] = useState<SortingState>(initialSorting);
  const table = useTable({
    features: tableFeats,
    data: data as (T & RowData)[],
    columns,
    initialState: { sorting: initial },
    getRowId: (row: T & RowData) => getRowId(row),
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const rows = table.getRowModel().rows;
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_H,
    overscan: 12,
    initialRect: { width: 1000, height: maxHeight ?? rows.length * ROW_H },
  });
  const items = virtualizer.getVirtualItems();
  const template = table
    .getAllLeafColumns()
    .map((c) => c.columnDef.meta?.width ?? 'minmax(0, 1fr)')
    .join(' ');
  const padTop = items[0]?.start ?? 0;
  const padBottom = virtualizer.getTotalSize() - (items[items.length - 1]?.end ?? 0);

  return (
    <div ref={scrollRef} className={styles.scroll} style={maxHeight ? { maxHeight } : undefined}>
      <table className={styles.table} aria-label={label} aria-rowcount={rows.length + 1}>
        <thead className={styles.head}>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id} className={styles.row} style={{ gridTemplateColumns: template }}>
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                const align = header.column.columnDef.meta?.align ?? 'start';
                const content = <table.FlexRender header={header} />;
                return (
                  <th
                    key={header.id}
                    className={`${styles.th} ${styles[align]}`}
                    aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}
                    scope="col"
                  >
                    {header.column.getCanSort() ? (
                      <button type="button" className={styles.sort} onClick={header.column.getToggleSortingHandler()} title={t('common.sortBy')}>
                        {content}
                        {sorted === 'asc' && <ArrowUp size={12} strokeWidth={1.5} aria-hidden="true" />}
                        {sorted === 'desc' && <ArrowDown size={12} strokeWidth={1.5} aria-hidden="true" />}
                      </button>
                    ) : (
                      content
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {padTop > 0 && <tr aria-hidden="true" style={{ height: padTop, display: 'block' }} />}
          {items.map((item) => {
            const row = rows[item.index];
            if (!row) return null;
            const selected = selectedId === row.id;
            const extra = rowClassName?.(row.original);
            return (
              <tr
                key={row.id}
                className={[styles.row, styles.bodyRow, onRowClick && styles.clickable, selected && styles.selected, extra].filter(Boolean).join(' ')}
                style={{ gridTemplateColumns: template }}
                aria-rowindex={item.index + 2}
                aria-selected={onRowClick ? selected : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          onRowClick(row.original);
                        }
                      }
                    : undefined
                }
              >
                {row.getAllCells().map((cell) => (
                  <td key={cell.id} className={`${styles.td} ${styles[cell.column.columnDef.meta?.align ?? 'start']}`}>
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </tr>
            );
          })}
          {padBottom > 0 && <tr aria-hidden="true" style={{ height: padBottom, display: 'block' }} />}
        </tbody>
      </table>
      {rows.length === 0 && empty}
    </div>
  );
}
