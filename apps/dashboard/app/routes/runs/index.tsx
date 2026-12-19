import type { PublicJobRun } from "@enschedule/types";
import type { LoaderFunctionArgs, TypedResponse } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import { RootLayout } from "~/components/Layout";
import RunsTable from "~/components/RunsTable";
import { getRunsListOptions } from "~/components/runsTableParams";
import { getWorker } from "~/createWorker.server";
import { getAuthHeader } from "~/sessions";
import type { Breadcrumb } from "~/types";

export type LoaderData = {
  rows: PublicJobRun[];
  count: number;
};

export { action } from "~/components/RunsTable";

export const loader = async ({
  request,
  context,
}: LoaderFunctionArgs): Promise<TypedResponse<LoaderData>> => {
  const authHeader = await getAuthHeader(request);
  const runs: { rows: PublicJobRun[]; count: number } = await (
    await getWorker(context.worker)
  ).getRuns({ authHeader, ...getRunsListOptions(request) });
  return json(runs);
};

export function useData() {
  return useLoaderData<LoaderData>();
}

export const useBreadcrumbs = (): Breadcrumb[] => {
  return [{ title: "Runs", href: "/runs" }];
};

export default function Runs() {
  const { rows, count } = useData();

  return (
    <RootLayout
      navbar={{
        title: "All Runs",
        subTitle: `Listing all runs in the system.`,
      }}
      breadcrumbs={useBreadcrumbs()}
    >
      <RunsTable runs={rows} count={count} />
    </RootLayout>
  );
}
