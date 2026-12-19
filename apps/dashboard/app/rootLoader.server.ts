import { type LoaderFunction } from "@remix-run/node";
import type { Theme } from "~/utils/theme-provider";
import { getThemeSession } from "~/utils/theme.server";
import {
  ACCESS_TOKEN_REFRESH_SECONDS_LEFT,
  getAccessTokenSecondsLeft,
  getCookies,
  hasRefreshToken,
  refreshToken,
} from "./sessions";
import type { User } from "./types";
import { authenticate } from "./utils/user.server";
export type LoaderData = {
  theme?: Theme;
  user?: User;
};
export const loader: LoaderFunction = async ({ request }) => {
  const themeSession = await getThemeSession(request);
  const requestUrl = new URL(request.url);

  if (requestUrl.pathname === "/refresh") {
    return {
      theme: themeSession.getTheme(),
    };
  }

  try {
    const session = await authenticate(request);
    const data: LoaderData = {
      theme: themeSession.getTheme(),
      user: session?.user,
    };

    try {
      // Refresh the access token before it expires: the root loader runs
      // again every few seconds while a page is open (see `useLiveData`), so
      // the page's loaders and actions always get a valid token
      const expiresSoon =
        !session ||
        getAccessTokenSecondsLeft((await getCookies(request)).access.session) <
          ACCESS_TOKEN_REFRESH_SECONDS_LEFT;
      if (expiresSoon && (await hasRefreshToken(request))) {
        return refreshToken(request);
      }
    } catch (err) {
      // ignore
    }

    return data;
  } catch (err) {
    if (await hasRefreshToken(request)) {
      return refreshToken(request);
    }
  }
  return {
    theme: themeSession.getTheme(),
  };
};
