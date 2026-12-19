import type { ActionFunctionArgs, LoaderFunction } from "@remix-run/node";
import { redirect } from "@remix-run/node";
import { getWorker } from "~/createWorker.server";
import { getCookies, setAccessToken } from "~/sessions";
import type { DashboardWorker } from "~/types";

type Tokens = { accessToken: string; refreshToken: string };

/**
 * The refreshes in progress or just done, by the refresh token they used.
 * The worker replaces the refresh token on every refresh, so the requests of
 * a browser that refresh with the same token at about the same time (loaders
 * running in parallel, several tabs) share one refresh: a second refresh with
 * the replaced token would fail and log the user out.
 */
const refreshes = new Map<string, Promise<Tokens | undefined>>();
/**
 * How long a refresh's tokens are handed out to requests that were sent with
 * the old refresh token before the browser had received the new one
 */
const REUSE_REFRESH_MS = 10_000;

const refreshTokens = (
  worker: DashboardWorker,
  refreshToken: string
): Promise<Tokens | undefined> => {
  let tokens = refreshes.get(refreshToken);
  if (!tokens) {
    // a refresh that fails logs the user out
    tokens = worker.refreshToken(refreshToken).catch(() => undefined);
    refreshes.set(refreshToken, tokens);
    void tokens.then((result) => {
      if (result) {
        setTimeout(() => {
          refreshes.delete(refreshToken);
        }, REUSE_REFRESH_MS);
      } else {
        refreshes.delete(refreshToken);
      }
    });
  }
  return tokens;
};

export const loader: LoaderFunction = async ({ request, context }) => {
  const url = new URL(request.url);

  let targetRedirect = url.searchParams.get("referrer") ?? "/login";
  if (targetRedirect.startsWith("/refresh")) {
    targetRedirect = "/login";
  }

  const cookies = await getCookies(request);

  const refreshToken = cookies.refresh.session.get("token");

  const errorRedirect = async () => {
    cookies.access.session.unset("token");
    cookies.refresh.session.unset("token");
    cookies.hasRefresh.session.unset("hasRefreshToken");

    return redirect(targetRedirect, {
      headers: [
        ["Set-Cookie", await cookies.access.commit()],
        ["Set-Cookie", await cookies.refresh.commit()],
        ["Set-Cookie", await cookies.hasRefresh.commit()],
      ],
    });
  };

  if (!refreshToken) {
    return errorRedirect();
  }

  const worker = await getWorker(context.worker);
  const tokens = await refreshTokens(worker, refreshToken);

  if (!tokens) {
    return errorRedirect();
  }

  setAccessToken(cookies.access.session, tokens.accessToken);
  cookies.refresh.session.set("token", tokens.refreshToken);
  cookies.hasRefresh.session.set("hasRefreshToken", true);

  return redirect(targetRedirect, {
    headers: [
      ["Set-Cookie", await cookies.access.commit()],
      ["Set-Cookie", await cookies.refresh.commit()],
      ["Set-Cookie", await cookies.hasRefresh.commit()],
    ],
  });
};

export async function action({ request, context }: ActionFunctionArgs) {
  // logout
  const fd = await request.formData();
  let submitType: "logout" | "logout-all-devices" | undefined;
  if (fd.has("logout")) {
    submitType = "logout";
  } else if (fd.has("logout-all-devices")) {
    submitType = "logout-all-devices";
  } else {
    return redirect("/profile");
  }

  const cookies = await getCookies(request);

  const token = cookies.refresh.session.get("token");
  if (token) {
    await (
      await getWorker(context.worker)
    ).logout(token, submitType === "logout-all-devices");
  }

  cookies.access.session.unset("token");
  cookies.refresh.session.unset("token");
  cookies.hasRefresh.session.unset("hasRefreshToken");

  // Login succeeded, send them to the home page.
  return redirect("/", {
    headers: [
      ["Set-Cookie", await cookies.access.commit()],
      ["Set-Cookie", await cookies.refresh.commit()],
      ["Set-Cookie", await cookies.hasRefresh.commit()],
    ],
  });
}
