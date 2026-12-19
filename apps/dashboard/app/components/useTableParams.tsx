import { useSearchParams } from "@remix-run/react";
import type { OnChangeFn, SortingState } from "@tanstack/react-table";
import React from "react";
import type { TableParams } from "~/utils/tableParams";
import {
  parseTableParams,
  stringifySort,
  updateTableParams,
} from "~/utils/tableParams";

/**
 * The page, rows per page and sorting of a table, kept in the URL's search
 * params (see `~/utils/tableParams`).
 *
 * @param defaultSorting applies when the URL doesn't sort the table
 * @param isSortable tells which column ids the table can sort on; sorts on
 * other columns (from an outdated or edited URL) are ignored
 */
export const useTableParams = ({
  defaultSorting,
  isSortable,
}: {
  defaultSorting?: SortingState;
  isSortable: (columnId: string) => boolean;
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const params = parseTableParams(searchParams);

  const urlSorting = params.sorting?.filter((sort) => isSortable(sort.id));
  const effectiveSorting =
    urlSorting && urlSorting.length > 0 ? urlSorting : defaultSorting ?? [];
  const sortingKey = effectiveSorting.map(stringifySort).join("&");
  // a stable reference as long as the sorting doesn't change, so that the
  // table doesn't sort its rows again on every render
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sorting = React.useMemo(() => effectiveSorting, [sortingKey]);

  const update = React.useCallback(
    (changes: Partial<TableParams>) => {
      setSearchParams(updateTableParams(searchParams, changes), {
        replace: true,
        preventScrollReset: true,
      });
    },
    [searchParams, setSearchParams]
  );

  const setPage = React.useCallback(
    (page: number) => {
      update({ page });
    },
    [update]
  );

  const setRowsPerPage = React.useCallback(
    (rowsPerPage: number) => {
      // the rows of the current page are spread over other pages now
      update({ rowsPerPage, page: 0 });
    },
    [update]
  );

  const setSorting: OnChangeFn<SortingState> = React.useCallback(
    (updater) => {
      const nextSorting =
        typeof updater === "function" ? updater(sorting) : updater;
      // a new order starts on its first page
      update({ sorting: nextSorting, page: 0 });
    },
    [sorting, update]
  );

  return {
    page: params.page,
    rowsPerPage: params.rowsPerPage,
    sorting,
    sortingKey,
    setPage,
    setRowsPerPage,
    setSorting,
  };
};
