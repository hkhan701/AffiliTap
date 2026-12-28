import { browserStorage } from "./browserStorage";

export type LinkType = "amazon" | "posttap" | "joylink" | "geniuslink" | "linktwin";

export type LinkAuthState = "checking" | "connected" | "logged_out" | "unverified";

export interface LinkAuthStatus {
  state: LinkAuthState;
  message?: string;
  checkedAt?: number;
}

export interface LinkServiceInfo {
  id: LinkType;
  label: string;
  shortLabel: string;
  loginUrl: string;
  canAutoCheck: boolean;
}

export const LINK_SERVICES: LinkServiceInfo[] = [
  {
    id: "amazon",
    label: "Amazon Short Link",
    shortLabel: "Amazon",
    loginUrl: "https://affiliate-program.amazon.com/",
    canAutoCheck: true,
  },
  {
    id: "posttap",
    label: "PostTap",
    shortLabel: "PostTap",
    loginUrl: "https://creators.posttap.com",
    canAutoCheck: true,
  },
  {
    id: "joylink",
    label: "JoyLink",
    shortLabel: "JoyLink",
    loginUrl: "https://joylink.io",
    canAutoCheck: true,
  },
  {
    id: "geniuslink",
    label: "GeniusLink",
    shortLabel: "GeniusLink",
    loginUrl: "https://my.geniuslink.com",
    canAutoCheck: false,
  },
  {
    id: "linktwin",
    label: "LinkTwin",
    shortLabel: "LinkTwin",
    loginUrl: "https://linktw.in",
    canAutoCheck: false,
  },
];

export const LINK_SERVICE_MAP: Record<LinkType, LinkServiceInfo> = LINK_SERVICES.reduce(
  (acc, service) => {
    acc[service.id] = service;
    return acc;
  },
  {} as Record<LinkType, LinkServiceInfo>
);

export const INITIAL_LINK_AUTH_STATUSES: Record<LinkType, LinkAuthStatus> = {
  amazon: { state: "checking" },
  posttap: { state: "checking" },
  joylink: { state: "checking" },
  geniuslink: { state: "unverified" },
  linktwin: { state: "unverified" },
};

const STORAGE_KEY = "linkServiceStatuses";
const TEST_AMAZON_URL = "https://www.amazon.com/dp/B07QGKXW9S";

export const getSavedLinkServiceStatuses = async (): Promise<
  Partial<Record<LinkType, LinkAuthStatus>>
> => {
  try {
    const saved = await browserStorage.get<Partial<Record<LinkType, LinkAuthStatus>>>(STORAGE_KEY);
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
};

export const saveLinkServiceStatus = async (
  linkType: LinkType,
  status: Omit<LinkAuthStatus, "checkedAt">
): Promise<void> => {
  try {
    const current = await getSavedLinkServiceStatuses();
    await browserStorage.set(STORAGE_KEY, {
      ...current,
      [linkType]: {
        ...status,
        checkedAt: Date.now(),
      },
    });
  } catch {
    // Non-critical cache write
  }
};

export const isAuthErrorMessage = (message: string): boolean =>
  /unauthenticated|unauthorized|not logged in|log\s?in|sign\s?in|create a free account|redirected|session expired/i.test(
    message
  );

async function checkPostTapAuth(
  trackingId?: { id: string; country: string }
): Promise<LinkAuthStatus> {
  if (!trackingId?.id) {
    return {
      state: "unverified",
      message: "An Amazon Associates tracking ID is needed to verify PostTap.",
      checkedAt: Date.now(),
    };
  }

  try {
    const taggedTestUrl = new URL(TEST_AMAZON_URL);
    taggedTestUrl.hostname =
      trackingId.country === "CA"
        ? "www.amazon.ca"
        : trackingId.country === "UK"
          ? "www.amazon.co.uk"
          : "www.amazon.com";
    taggedTestUrl.searchParams.set("tag", trackingId.id);

    const response = await fetch("https://creators.posttap.com/api/validate-url", {
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url: taggedTestUrl.toString() }),
    });

    if (
      response.status === 401 ||
      response.status === 403 ||
      (response.redirected && /login|signin/i.test(response.url))
    ) {
      return {
        state: "logged_out",
        message: "Sign in to PostTap to generate links.",
        checkedAt: Date.now(),
      };
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return {
        state: "unverified",
        message: "Could not verify your PostTap session.",
        checkedAt: Date.now(),
      };
    }

    const data = await response.json();
    const errorMessage = data?.error?.message || "";
    if (isAuthErrorMessage(errorMessage)) {
      return {
        state: "logged_out",
        message: "Sign in to PostTap to generate links.",
        checkedAt: Date.now(),
      };
    }

    if (response.ok) {
      return {
        state: "connected",
        message:
          data?.meta?.status === "ok"
            ? "Signed in and ready to create PostTap links."
            : `Signed in to PostTap, but URL validation failed: ${
                errorMessage || "the status-check URL was rejected."
              }`,
        checkedAt: Date.now(),
      };
    }

    return {
      state: "unverified",
      message: errorMessage || "PostTap could not validate the status-check URL.",
      checkedAt: Date.now(),
    };
  } catch {
    return {
      state: "unverified",
      message: "Could not reach PostTap to check login status.",
      checkedAt: Date.now(),
    };
  }
}

async function checkJoyLinkAuth(): Promise<LinkAuthStatus> {
  try {
    const response = await fetch("https://joylink.io/api/private/link/create-link", {
      method: "GET",
      credentials: "include",
    });

    if (
      response.type === "opaqueredirect" ||
      response.status === 401 ||
      response.status === 403 ||
      (response.redirected && /\/login/i.test(response.url))
    ) {
      return {
        state: "logged_out",
        message: "Sign in to JoyLink to generate links.",
        checkedAt: Date.now(),
      };
    }

    if (response.status >= 500) {
      return {
        state: "unverified",
        message: `JoyLink returned HTTP ${response.status} while checking login status.`,
        checkedAt: Date.now(),
      };
    }

    return {
      state: "connected",
      message: "Signed in and ready to create JoyLink links.",
      checkedAt: Date.now(),
    };
  } catch {
    return {
      state: "unverified",
      message: "Could not reach JoyLink to check login status.",
      checkedAt: Date.now(),
    };
  }
}

export async function checkLinkServiceAuth(
  linkType: LinkType,
  options?: {
    trackingIdsCount?: number;
    trackingId?: { id: string; country: string };
  }
): Promise<LinkAuthStatus> {
  if (linkType === "amazon") {
    const count = options?.trackingIdsCount ?? 0;
    const status: LinkAuthStatus =
      count > 0
        ? {
          state: "connected",
          message: `${count} tracking ID${count === 1 ? "" : "s"} found from Amazon Associates.`,
          checkedAt: Date.now(),
        }
        : {
          state: "logged_out",
          message: "No Amazon Associates tracking IDs found. Sign in to load them.",
          checkedAt: Date.now(),
        };
    await saveLinkServiceStatus("amazon", status);
    return status;
  }

  if (linkType === "posttap") {
    const status = await checkPostTapAuth(options?.trackingId);
    await saveLinkServiceStatus("posttap", status);
    return status;
  }

  if (linkType === "joylink") {
    const status = await checkJoyLinkAuth();
    await saveLinkServiceStatus("joylink", status);
    return status;
  }

  // GeniusLink and LinkTwin have no safe read-only auth check, so use the last
  // observed status from real link-generation requests.
  const saved = await getSavedLinkServiceStatuses();
  const cached = saved[linkType];
  if (cached && (cached.state === "connected" || cached.state === "logged_out")) {
    return cached;
  }

  return {
    state: "unverified",
    message: `Session can't be checked automatically for ${LINK_SERVICE_MAP[linkType].shortLabel}. Status updates after you generate a link.`,
  };
}

export async function checkAllLinkServicesAuth(
  trackingIdsCount: number,
  trackingId?: { id: string; country: string }
): Promise<Record<LinkType, LinkAuthStatus>> {
  const entries = await Promise.all(
    LINK_SERVICES.map(async (service) => {
      const status = await checkLinkServiceAuth(service.id, { trackingIdsCount, trackingId });
      return [service.id, status] as const;
    })
  );

  return entries.reduce(
    (acc, [id, status]) => {
      acc[id] = status;
      return acc;
    },
    {} as Record<LinkType, LinkAuthStatus>
  );
}
