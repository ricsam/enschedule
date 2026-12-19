import type { ListRunsOptions } from "@enschedule/types";
import type { TableSort } from "~/utils/tableParams";
import { parseTableParams } from "~/utils/tableParams";

/**
 * The runs table paginates and sorts on the server. Its loaders read the
 * table's URL params with `getRunsListOptions`, and `RunsTable` marks the
 * same columns sortable, so the table and the loaders agree on the order.
 */
export const RUNS_TABLE_DEFAULT_SORTING: TableSort[] = [
  { id: "startedAt", desc: true },
];

/**
 * The runs table's columns that the worker can sort runs on
 */
export const RUNS_TABLE_SORTABLE_COLUMNS: ReadonlySet<string> = new Set([
  "id",
  "startedAt",
  "duration",
  "finishedAt",
  "worker",
  "scheduledToRunAt",
  "exitSignal",
  "schedule",
]);

export const getRunsListOptions = (
  request: Request
): Required<Pick<ListRunsOptions, "limit" | "offset" | "order">> => {
  const { page, rowsPerPage, sorting } = parseTableParams(
    new URL(request.url).searchParams
  );
  const sortable = sorting?.filter((sort) =>
    RUNS_TABLE_SORTABLE_COLUMNS.has(sort.id)
  );
  const order =
    sortable && sortable.length > 0 ? sortable : RUNS_TABLE_DEFAULT_SORTING;
  return {
    limit: rowsPerPage,
    offset: page * rowsPerPage,
    order: order.map(({ id, desc }) => [id, desc ? "DESC" : "ASC"]),
  };
};
