import Button from "@mui/material/Button";
import { useFetcher } from "@remix-run/react";
import React from "react";
import { createContext } from "~/utils/createContext";
import { useTable } from "./EnhancedTableToolbar";

export const createMsButtons = ({
  Buttons,
  /**
   * Form action, like `/runs?index`
   */
  formAction,
}: {
  Buttons?: React.ComponentType<{
    submit: (
      /**
       * action like `run | delete`
       */
      action: string
    ) => void;
    children?: React.ReactNode;
  }>;
  formAction: string;
}) => {
  const [useMsActions, MsActionsProvider] = createContext(
    (props: {
      onSubmit: (
        /**
         * action like `run | delete`
         */
        action: string
      ) => void;
    }) => props.onSubmit,
    "MsActions"
  );

  function ToolbarWrapper({ children }: { children: React.ReactNode }) {
    const { selectedRows, clearSelection } = useTable();
    const fetcher = useFetcher<{ deletedIds: number[] }>();

    const onSubmit = (action: string) => {
      const formData = new FormData();
      selectedRows.forEach(({ original: { id } }) => {
        formData.append("id", String(id));
      });
      formData.set("action", action);
      // The action applies to every selected row. When rows are deleted and
      // the page ends up past the last page, the table moves to the last one.
      clearSelection();
      fetcher.submit(formData, { method: "post", action: formAction });
    };

    return (
      <MsActionsProvider onSubmit={onSubmit}>{children}</MsActionsProvider>
    );
  }

  function MsButtons() {
    const onSubmit = useMsActions();
    return (
      <>
        {Buttons ? <Buttons submit={onSubmit} /> : null}
        <Button
          variant="text"
          color="inherit"
          data-testid="ms-delete"
          onClick={() => {
            onSubmit("delete");
          }}
        >
          Delete
        </Button>
      </>
    );
  }
  return {
    ToolbarWrapper,
    MsButtons,
  };
};
