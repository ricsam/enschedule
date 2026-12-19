import { Cloud, ViewList } from "@mui/icons-material";
import Box from "@mui/material/Box";
import { alpha } from "@mui/material/styles";
import Toolbar from "@mui/material/Toolbar";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { Row, Table } from "@tanstack/react-table";
import type { ReactNode } from "react";
import { createContext } from "~/utils/createContext";

export const [useTable, TableProvider] = createContext(
  (props: {
    table: Table<any>;
    /**
     * The selected rows that the table shows (or holds, when it paginates
     * itself)
     */
    selectedRows: Row<any>[];
    clearSelection: () => void;
  }) => props,
  "Table"
);

const formatCount = (count: number) =>
  new Intl.NumberFormat("en-GB").format(count);

export function EnhancedTableToolbar({
  title,
  totalCount,
  retrieved,
  msButtons,
}: {
  title: ReactNode;
  totalCount: number;
  retrieved: number;
  msButtons?: ReactNode;
}) {
  const { selectedRows } = useTable();
  const numSelected = selectedRows.length;
  const isSelected = numSelected > 0;

  return (
    <Toolbar
      variant="dense"
      sx={{
        pl: { sm: 2 },
        pr: { xs: 1, sm: 1 },
        ...(isSelected && {
          bgcolor: (theme) =>
            alpha(
              theme.palette.primary.main,
              theme.palette.action.activatedOpacity
            ),
        }),
      }}
    >
      {isSelected ? (
        <Typography
          sx={{ flex: "1 1 100%" }}
          color="inherit"
          variant="subtitle1"
          component="div"
          data-testid="num-selected"
        >
          {numSelected} selected
        </Typography>
      ) : (
        <Typography
          sx={{ flex: "1 1 100%" }}
          variant="h6"
          id="tableTitle"
          component="div"
        >
          {title}
        </Typography>
      )}
      {isSelected ? (
        <Box display="flex" gap={2} whiteSpace="nowrap">
          {msButtons}
        </Box>
      ) : null}
      {!isSelected && (
        <Box display="flex" gap={2} alignItems="center" pr={1}>
          <Tooltip title="Rows loaded" disableInteractive>
            <Box display="flex" gap={1} alignItems="center">
              <ViewList color="action" fontSize="small" />
              <Typography
                color="text.primary"
                variant="body2"
                data-testid="rows-loaded"
              >
                {formatCount(retrieved)}
              </Typography>
            </Box>
          </Tooltip>
          <Tooltip title="Rows in total" disableInteractive>
            <Box display="flex" gap={1} alignItems="center">
              <Cloud color="action" fontSize="small" />
              <Typography
                color="text.primary"
                variant="body2"
                data-puppeteer-id="rows-in-db"
              >
                {formatCount(totalCount)}
              </Typography>
            </Box>
          </Tooltip>
        </Box>
      )}
    </Toolbar>
  );
}
