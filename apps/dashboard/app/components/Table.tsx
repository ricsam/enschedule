import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import type { PaperProps } from "@mui/material/Paper";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TablePagination from "@mui/material/TablePagination";
import TableRow from "@mui/material/TableRow";
import TableSortLabel from "@mui/material/TableSortLabel";
import { visuallyHidden } from "@mui/utils";
import type {
  ColumnDef,
  ExpandedState,
  Row,
  RowSelectionState,
  SortingState,
} from "@tanstack/react-table";
import {
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import React from "react";
import { ROWS_PER_PAGE_OPTIONS } from "~/utils/tableParams";
import { EnhancedTableToolbar, TableProvider } from "./EnhancedTableToolbar";
import { useTableParams } from "./useTableParams";

export const checkboxCol = <T,>(): ColumnDef<T> => ({
  id: "select",
  // selects the rows of the visible page, never rows the user can't see
  header: ({ table }) => (
    <Checkbox
      {...{
        checked: table.getIsAllPageRowsSelected(),
        indeterminate: table.getIsSomePageRowsSelected(),
        onChange: table.getToggleAllPageRowsSelectedHandler(),
        inputProps: { "aria-label": "Select all rows on this page" },
      }}
    />
  ),
  cell: ({ row }) => (
    <Checkbox
      {...{
        checked: row.getIsSelected(),
        indeterminate: row.getIsSomeSelected(),
        onChange: row.getToggleSelectedHandler(),
        onClick: (ev: React.MouseEvent) => {
          // the row's own click handler would toggle it back
          ev.stopPropagation();
        },
        inputProps: { "aria-label": "Select row" },
      }}
    />
  ),
});

export const expandCol = <T,>(): ColumnDef<T> => ({
  id: "expand",
  header: ({ table }) => (
    <IconButton
      aria-label="expand all rows"
      size="small"
      onClick={table.getToggleAllRowsExpandedHandler()}
    >
      {table.getIsAllRowsExpanded() ? (
        <KeyboardArrowUpIcon />
      ) : table.getIsSomeRowsExpanded() ? (
        <KeyboardArrowRightIcon />
      ) : (
        <KeyboardArrowDownIcon />
      )}
    </IconButton>
  ),
  cell: ({ row }) => (
    <IconButton
      aria-label="expand row"
      size="small"
      onClick={(ev) => {
        ev.stopPropagation();
        row.toggleExpanded();
      }}
    >
      {row.getIsExpanded() ? (
        <KeyboardArrowUpIcon />
      ) : (
        <KeyboardArrowDownIcon />
      )}
    </IconButton>
  ),
});

const isControlColumn = (columnId: string) =>
  columnId === "select" || columnId === "expand";

/**
 * The ids of the columns that can be sorted on, resolved like
 * @tanstack/react-table resolves column ids: a column sorts when it has an
 * accessor and doesn't disable sorting.
 */
const getSortableColumnIds = <T,>(
  columns: ColumnDef<T, any>[]
): Set<string> => {
  const ids = new Set<string>();
  for (const column of columns) {
    const accessorKey =
      "accessorKey" in column && typeof column.accessorKey === "string"
        ? column.accessorKey
        : undefined;
    const hasAccessor =
      accessorKey !== undefined ||
      ("accessorFn" in column && typeof column.accessorFn === "function");
    const id =
      column.id ??
      accessorKey?.replace(".", "_") ??
      (typeof column.header === "string" ? column.header : undefined);
    if (id && hasAccessor && column.enableSorting !== false) {
      ids.add(id);
    }
  }
  return ids;
};

/**
 * A table whose page, rows per page and sorting live in the URL.
 *
 * Without `count` the table holds all of its rows and paginates and sorts
 * them itself. With `count` (the number of rows on the server) `rows` is the
 * current page only: the route's loader paginates and sorts with the same
 * URL params (see `~/utils/tableParams`).
 */
export function ExpandableTable<T extends { id: string | number }>({
  rows,
  renderRow,
  columns: _columns,
  title,
  defaultSorting,
  msButtons,
  ToolbarWrapper: _ToolbarWrapper,
  count,
  ...paperProps
}: {
  rows: T[];
  title: React.ReactNode;
  defaultSorting?: SortingState;
  renderRow?: (row: Row<T>) => React.ReactNode;
  msButtons?: React.ReactNode;
  columns: ColumnDef<T, any>[];
  ToolbarWrapper?: React.ComponentType<{ children: React.ReactNode }>;
  /**
   * The total number of rows when `rows` is one page of them, paginated and
   * sorted on the server
   */
  count?: number;
} & PaperProps) {
  const columns = React.useMemo((): ColumnDef<T, any>[] => {
    const cols = [..._columns];
    if (renderRow) {
      cols.unshift(expandCol());
    }
    if (msButtons) {
      cols.unshift(checkboxCol());
    }
    return cols;
  }, [msButtons, _columns, renderRow]);

  const sortableColumnIds = React.useMemo(
    () => getSortableColumnIds(_columns),
    [_columns]
  );

  const {
    page,
    rowsPerPage,
    sorting,
    sortingKey,
    setPage,
    setRowsPerPage,
    setSorting,
  } = useTableParams({
    defaultSorting,
    isSortable: (columnId) => sortableColumnIds.has(columnId),
  });

  const serverSide = count !== undefined;
  const rowCount = count ?? rows.length;
  const pageCount = Math.max(1, Math.ceil(rowCount / rowsPerPage));
  const lastPage = pageCount - 1;
  // A page past the end, e.g. after its last rows were deleted or from an
  // old link, shows the last page instead
  const currentPage = Math.min(page, lastPage);
  React.useEffect(() => {
    if (page > lastPage) {
      setPage(lastPage);
    }
  }, [page, lastPage, setPage]);

  const [expanded, setExpanded] = React.useState<ExpandedState>({});
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>(
    {}
  );

  // Selection only covers rows the user sees: it ends when the page, the
  // page size or the order changes, and rows that are gone (deleted, or no
  // longer returned by a live update) drop out of it
  React.useEffect(() => {
    setRowSelection((selection) =>
      Object.keys(selection).length > 0 ? {} : selection
    );
  }, [currentPage, rowsPerPage, sortingKey]);
  React.useEffect(() => {
    setRowSelection((selection) => {
      const rowIds = new Set(rows.map((row) => String(row.id)));
      const selectedIds = Object.keys(selection);
      const keptIds = selectedIds.filter((id) => rowIds.has(id));
      if (keptIds.length === selectedIds.length) {
        return selection;
      }
      return Object.fromEntries(keptIds.map((id) => [id, true]));
    });
  }, [rows]);

  const pagination = React.useMemo(
    () => ({
      pageIndex: currentPage,
      pageSize: rowsPerPage,
    }),
    [currentPage, rowsPerPage]
  );

  const table = useReactTable({
    data: rows,
    columns,
    // rows keep their selection and expansion when the data is reloaded and
    // rows are added, removed or reordered
    getRowId: (row) => String(row.id),
    getCoreRowModel: getCoreRowModel(),
    onSortingChange: setSorting,
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    enableRowSelection: !!msButtons,
    onRowSelectionChange: setRowSelection,
    manualPagination: serverSide,
    manualSorting: serverSide,
    autoResetPageIndex: false,
    // a column toggles between ascending and descending, and the table's
    // default sorting applies until a column is sorted on
    enableSortingRemoval: false,
    enableExpanding: !!renderRow,
    pageCount,
    state: {
      sorting,
      expanded: renderRow ? expanded : undefined,
      pagination,
      rowSelection,
    },
    onExpandedChange: renderRow ? setExpanded : undefined,
    getExpandedRowModel: renderRow ? getExpandedRowModel() : undefined,
  });

  const handleChangePage = (event: unknown, newPage: number) => {
    setPage(newPage);
  };

  const handleChangeRowsPerPage = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setRowsPerPage(Number(event.target.value));
  };

  const selectedRows = table.getSelectedRowModel().flatRows;

  const ToolbarWrapper = _ToolbarWrapper ? _ToolbarWrapper : React.Fragment;

  return (
    <Paper sx={{ width: "100%", mb: 2 }} {...paperProps}>
      <TableProvider
        table={table}
        selectedRows={selectedRows}
        clearSelection={() => setRowSelection({})}
      >
        <ToolbarWrapper>
          <EnhancedTableToolbar
            title={title}
            totalCount={rowCount}
            retrieved={rows.length}
            msButtons={msButtons}
          />
        </ToolbarWrapper>
      </TableProvider>
      <TableContainer>
        <Table sx={{ minWidth: 750 }} size={"small"}>
          <TableHead>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const isControl = isControlColumn(header.column.id);
                  const canSort = !isControl && header.column.getCanSort();
                  const isSorted = canSort ? header.column.getIsSorted() : false;
                  const children = (
                    <>
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                      {isSorted ? (
                        <Box component="span" sx={visuallyHidden}>
                          {isSorted === "desc"
                            ? "sorted descending"
                            : "sorted ascending"}
                        </Box>
                      ) : null}
                    </>
                  );
                  return (
                    <TableCell
                      sx={{
                        whiteSpace: "nowrap",
                      }}
                      key={header.id}
                      align="left"
                      padding={isControl ? "checkbox" : "normal"}
                      sortDirection={isSorted}
                    >
                      {canSort ? (
                        <TableSortLabel
                          active={!!isSorted}
                          direction={isSorted || "asc"}
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {children}
                        </TableSortLabel>
                      ) : (
                        children
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableHead>
          <TableBody>
            {table.getRowModel().rows.map((row, index) => {
              const open = row.getIsExpanded();
              return (
                <React.Fragment key={row.id}>
                  <TableRow
                    className="table-row"
                    data-testid={`table-row-${index + 1}`}
                    sx={
                      open || !renderRow
                        ? undefined
                        : { "&, .MuiTableCell-root": { borderBottom: "unset" } }
                    }
                    hover
                    onClick={() => {
                      if (row.getCanSelect()) {
                        row.toggleSelected();
                      }
                    }}
                    tabIndex={-1}
                    selected={row.getIsSelected() || open}
                  >
                    {row.getVisibleCells().map((cell) => {
                      return (
                        <TableCell
                          sx={{
                            whiteSpace: "nowrap",
                          }}
                          key={cell.id}
                          padding={
                            isControlColumn(cell.column.id)
                              ? "checkbox"
                              : "normal"
                          }
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                  {renderRow ? (
                    <TableRow>
                      <TableCell
                        style={{ paddingBottom: 0, paddingTop: 0 }}
                        colSpan={columns.length}
                      >
                        <Collapse in={open} timeout="auto" unmountOnExit>
                          <Box sx={{ margin: 1 }}>{renderRow(row)}</Box>
                        </Collapse>
                      </TableCell>
                    </TableRow>
                  ) : null}
                </React.Fragment>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination
        data-testid="pagination"
        data-rows-per-page={rowsPerPage}
        component="div"
        rowsPerPageOptions={[...ROWS_PER_PAGE_OPTIONS]}
        count={rowCount}
        rowsPerPage={rowsPerPage}
        page={currentPage}
        onPageChange={handleChangePage}
        onRowsPerPageChange={handleChangeRowsPerPage}
      />
    </Paper>
  );
}
