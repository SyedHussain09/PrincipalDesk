import { useDeferredValue, useMemo, useState } from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState
} from "@tanstack/react-table";
import { ArrowDownAZ, ChevronRight, Inbox, Search } from "lucide-react";
import { Button, StatusBadge } from "@nizamhq/ui";
import type { OperationsRecord, RecordTone } from "@nizamhq/data";

const toneMap: Record<RecordTone, "positive" | "warning" | "danger" | "info" | "neutral"> = {
  positive: "positive",
  warning: "warning",
  danger: "danger",
  info: "info",
  neutral: "neutral"
};

const columnHelper = createColumnHelper<OperationsRecord>();

export function OperationsTable({
  records,
  selectedId,
  onSelect,
  emptyState
}: {
  records: OperationsRecord[];
  selectedId: string | null;
  onSelect: (record: OperationsRecord) => void;
  emptyState?: {
    title: string;
    description: string;
    actionLabel?: string;
    onAction?: () => void;
  };
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState("");
  const deferredFilter = useDeferredValue(globalFilter);
  const columns = useMemo(
    () => [
      columnHelper.accessor("title", {
        header: "Record",
        cell: (context) => (
          <span className="record-cell">
            <strong>{context.row.original.title}</strong>
            <small>{context.row.original.description}</small>
          </span>
        )
      }),
      columnHelper.accessor("status", {
        header: "Status",
        cell: (context) => (
          <StatusBadge tone={toneMap[context.row.original.tone]}>
            {context.getValue().replaceAll("_", " ")}
          </StatusBadge>
        )
      }),
      columnHelper.display({
        id: "evidence",
        header: "Evidence",
        cell: (context) => (
          <span className="record-evidence">
            <small>{context.row.original.metadata[0]?.label}</small>
            <strong>{context.row.original.metadata[0]?.value}</strong>
          </span>
        )
      }),
      columnHelper.display({
        id: "open",
        cell: () => <ChevronRight size={17} aria-hidden="true" />
      })
    ],
    []
  );
  // TanStack Table intentionally owns its non-memoizable table instance.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: records,
    columns,
    state: { sorting, globalFilter: deferredFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel()
  });

  return (
    <section className="operations-list" aria-labelledby="records-title">
      <div className="operations-list__toolbar">
        <div>
          <span className="eyebrow">Operational records</span>
          <h2 id="records-title">{records.length} visible</h2>
        </div>
        <label className="operations-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Search records</span>
          <input
            onChange={(event) => setGlobalFilter(event.target.value)}
            placeholder="Search records"
            type="search"
            value={globalFilter}
          />
        </label>
      </div>
      <div className="operations-table-wrap">
        <table className="operations-table">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th key={header.id}>
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <button onClick={header.column.getToggleSortingHandler()} type="button">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        <ArrowDownAZ size={14} aria-hidden="true" />
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                aria-selected={selectedId === row.original.id}
                key={row.id}
                onClick={() => onSelect(row.original)}
              >
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.getRowModel().rows.length === 0 ? (
        <div className="operations-empty">
          {globalFilter ? (
            <Search size={20} aria-hidden="true" />
          ) : (
            <Inbox size={20} aria-hidden="true" />
          )}
          <strong>
            {globalFilter ? "No matching records" : (emptyState?.title ?? "No records yet")}
          </strong>
          <p>
            {globalFilter
              ? "Try a different search or clear the field to see every record."
              : (emptyState?.description ??
                "Records will appear here when daily operations begin.")}
          </p>
          {!globalFilter && emptyState?.actionLabel && emptyState.onAction ? (
            <Button onClick={emptyState.onAction} size="compact">
              {emptyState.actionLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
