/**
 * The state of a table (page, rows per page and sorting) lives in the URL's
 * search params, so that a page of a table can be linked to and survives a
 * reload. Both the tables (in the browser) and the loaders that paginate on
 * the server read it with `parseTableParams`, so they always agree on it.
 *
 * - `page`: 1-indexed page number, `page=2` is the second page
 * - `rowsPerPage`: one of `ROWS_PER_PAGE_OPTIONS`
 * - `sorting`: `<columnId>.<asc|desc>`, repeated for a multi-column sort
 */

export const ROWS_PER_PAGE_OPTIONS = [10, 25, 50, 100] as const;
export const DEFAULT_ROWS_PER_PAGE = 25;

export interface TableSort {
  id: string;
  desc: boolean;
}

export interface TableParams {
  /**
   * 0-indexed page
   */
  page: number;
  rowsPerPage: number;
  /**
   * undefined when the URL doesn't sort, and the table's default sorting
   * applies
   */
  sorting: TableSort[] | undefined;
}

const parsePage = (value: string | null): number => {
  const page = Number(value);
  if (value === null || !Number.isSafeInteger(page) || page < 1) {
    return 0;
  }
  return page - 1;
};

const parseRowsPerPage = (value: string | null): number => {
  const rowsPerPage = Number(value);
  return (ROWS_PER_PAGE_OPTIONS as readonly number[]).includes(rowsPerPage)
    ? rowsPerPage
    : DEFAULT_ROWS_PER_PAGE;
};

const parseSort = (value: string): TableSort | undefined => {
  const separator = value.lastIndexOf(".");
  const id = value.slice(0, separator);
  const direction = value.slice(separator + 1);
  if (separator <= 0 || (direction !== "asc" && direction !== "desc")) {
    return undefined;
  }
  return { id, desc: direction === "desc" };
};

export const parseTableParams = (
  searchParams: URLSearchParams
): TableParams => {
  const sorting: TableSort[] = [];
  for (const value of searchParams.getAll("sorting")) {
    const sort = parseSort(value);
    if (sort && !sorting.some(({ id }) => id === sort.id)) {
      sorting.push(sort);
    }
  }
  return {
    page: parsePage(searchParams.get("page")),
    rowsPerPage: parseRowsPerPage(searchParams.get("rowsPerPage")),
    sorting: sorting.length > 0 ? sorting : undefined,
  };
};

export const stringifySort = ({ id, desc }: TableSort) =>
  `${id}.${desc ? "desc" : "asc"}`;

/**
 * Returns a copy of `searchParams` with the given table state changes applied;
 * other search params are kept.
 */
export const updateTableParams = (
  searchParams: URLSearchParams,
  changes: Partial<TableParams>
): URLSearchParams => {
  const next = new URLSearchParams(searchParams);
  if (changes.sorting !== undefined) {
    next.delete("sorting");
    changes.sorting.forEach((sort) => {
      next.append("sorting", stringifySort(sort));
    });
  }
  if (changes.rowsPerPage !== undefined) {
    if (changes.rowsPerPage === DEFAULT_ROWS_PER_PAGE) {
      next.delete("rowsPerPage");
    } else {
      next.set("rowsPerPage", String(changes.rowsPerPage));
    }
  }
  if (changes.page !== undefined) {
    if (changes.page <= 0) {
      next.delete("page");
    } else {
      // 1-indexed in the URL
      next.set("page", String(changes.page + 1));
    }
  }
  return next;
};
