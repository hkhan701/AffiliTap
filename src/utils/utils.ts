import { browser } from "webextension-polyfill-ts"
import { getPage } from "@/utils/urls"
import { browserStorage } from "./browserStorage"
import {
  isAuthErrorMessage,
  saveLinkServiceStatus,
  type LinkType,
} from "./linkServices"

export type { LinkType }

/**
 * Converts a JPEG image URL to a PNG data URL.
 *
 * @param {string} jpgUrl URL of the JPEG image to be converted.
 * @returns {Promise<string>} Promise that resolves with the PNG data URL.
 */
export const convertJpgToPng = (jpgUrl: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = function () {
      try {
        const canvas = document.createElement("canvas")
        canvas.width = img.width
        canvas.height = img.height
        const ctx = canvas.getContext("2d")
        if (!ctx) {
          reject(new Error("Failed to get 2D canvas context"))
          return
        }
        ctx.drawImage(img, 0, 0)
        const pngDataUrl = canvas.toDataURL("image/png")
        resolve(pngDataUrl)
      } catch (error) {
        reject(error)
      }
    }
    img.onerror = () => reject(new Error(`Failed to load image: ${jpgUrl}`))
    img.src = jpgUrl
  })
}

/**
 * Modifies an Amazon image link to have a larger size.
 * Given a link like https://m.media-amazon.com/images/I/41oV5VxVpFL._AC_SY1000_.jpg,
 * this function returns https://m.media-amazon.com/images/I/41oV5VxVpFL._AC_SL1500_.jpg.
 * If the link does not have two decimal points, it is returned unchanged.
 * @param {string} link
 * @return {string}
 */
export const getHighResImageLink = (link: string): string => {
  // Find the positions of the last two decimal points
  const lastDotIndex = link.lastIndexOf(".")
  const secondLastDotIndex = link.substring(0, lastDotIndex).lastIndexOf(".")

  if (lastDotIndex !== -1 && secondLastDotIndex !== -1) {
    // Extract the base URL, replace portion, and extension
    const baseUrl = link.substring(0, secondLastDotIndex)
    const extension = link.substring(lastDotIndex)

    // Append _AC_SL1500_ before the extension
    const newLink = `${baseUrl}._AC_SL1500_${extension}`
    return newLink
  }
  // Return the original link if two decimal points are not found
  return link
}

/**
 * Returns the SHA-256 hash of the given message as a hexadecimal string.
 * @param message The message to hash.
 * @returns A promise that resolves with the SHA-256 hash of the message as a hexadecimal string.
 */
async function sha256Hash(message: string): Promise<string> {
  const msgUint8 = new TextEncoder().encode(message)
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgUint8)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("")
}

const AMAZON_SHORT_LINK_CACHE_KEY = "amazonShortLinkCache"
const AMAZON_SHORT_LINK_CACHE_LIMIT = 500

/** SiteStripe marketplace ids used by Amazon Associates. */
const AMAZON_MARKETPLACES = [
  { suffix: "amazon.com", origin: "https://www.amazon.com", marketplaceId: "1" },
  { suffix: "amazon.ca", origin: "https://www.amazon.ca", marketplaceId: "7" },
  { suffix: "amazon.co.uk", origin: "https://www.amazon.co.uk", marketplaceId: "3" },
] as const

const getAmazonMarketplace = (url: string) => {
  try {
    const hostname = new URL(url).hostname.toLowerCase()
    return AMAZON_MARKETPLACES.find(
      ({ suffix }) => hostname === suffix || hostname.endsWith(`.${suffix}`)
    ) ?? null
  } catch {
    return null
  }
}

/**
 * Gets a short URL for the given URL using the given tracking ID.
 * The short link is created on the same Amazon marketplace as the product URL.
 * @param {string} trackingId - Tracking ID to use for the short URL.
 * @param {string} [sourceUrl] - URL to shorten. Defaults to the active tab URL.
 * @returns {Promise<string>} The short URL.
 */
export const getShortUrl = async (trackingId: string, sourceUrl?: string): Promise<string> => {
  try {
    const activeTabUrl = sourceUrl
      ? sourceUrl
      : (await browser.tabs.query({
        active: true,
        lastFocusedWindow: true,
      }))[0]?.url || ""
    const longUrl = removeTagFromUrl(activeTabUrl)
    const marketplace = getAmazonMarketplace(longUrl)
    if (!longUrl || !trackingId || !marketplace) return ""

    const cacheKey = await sha256Hash(
      JSON.stringify([longUrl, trackingId, marketplace.marketplaceId, "sl2-ga"])
    )
    try {
      const cache = await browserStorage.get<Record<string, string>>(AMAZON_SHORT_LINK_CACHE_KEY)
      const cachedLink = cache?.[cacheKey]
      if (typeof cachedLink === "string" && cachedLink) return cachedLink
    } catch (error) {
      console.warn("Unable to read Amazon short-link cache:", error)
    }

    const obj = {
      p_parameter: "SS v2",
      test_name: "SiteStripe V3.0",
      toolCreation: "SS",
      adUnitType: "TEXT",
      adUnitDescription: "Product links Text only link",
      destinationType: "ASIN",
      marketplaceId: marketplace.marketplaceId,
      store: trackingId,
      tag: trackingId,
      adUnitSubType: "ShortLinks",
      linkCode: "sl2",
      createTime: new Date().getTime(),
    }

    const linkId = await sha256Hash(JSON.stringify(obj))
    const destination = new URL(longUrl)
    destination.searchParams.set("linkCode", "sl2")
    destination.searchParams.set("tag", trackingId)
    destination.searchParams.set("linkId", linkId)
    destination.searchParams.set("gaOptInStatus", "true")
    destination.searchParams.set("ref_", "as_li_ss_tl")

    const endpoint = new URL("/associates/sitestripe/getShortUrl", marketplace.origin)
    endpoint.searchParams.set("longUrl", destination.toString())
    endpoint.searchParams.set("marketplaceId", marketplace.marketplaceId)
    endpoint.searchParams.set("storeId", trackingId)

    const res = await fetch(endpoint.toString(), {
      method: "GET",
      credentials: "include",
      headers: {
        Accept: "application/json, text/javascript, */*; q=0.01",
        "X-Requested-With": "XMLHttpRequest",
      },
    })
    if (!res.ok) return ""

    const links: { shortUrl?: unknown } = await res.json()
    const shortUrl = typeof links.shortUrl === "string" ? links.shortUrl : ""
    if (!shortUrl) return ""

    try {
      const cache = await browserStorage.get<Record<string, string>>(AMAZON_SHORT_LINK_CACHE_KEY) || {}
      const entries = Object.entries(cache).filter(
        ([, cachedLink]) => typeof cachedLink === "string" && cachedLink
      )
      const nextEntries = entries.filter(([key]) => key !== cacheKey)
      nextEntries.push([cacheKey, shortUrl])
      const nextCache = nextEntries
        .slice(-AMAZON_SHORT_LINK_CACHE_LIMIT)
        .reduce<Record<string, string>>((result, [key, cachedLink]) => {
          result[key] = cachedLink
          return result
        }, {})
      await browserStorage.set(AMAZON_SHORT_LINK_CACHE_KEY, nextCache)
    } catch (error) {
      console.warn("Unable to save Amazon short-link cache:", error)
    }

    return shortUrl
  } catch (error) {
    console.log("Unexpected error fetching short URL: ", error)
    return ""
  }
}

/**
 * Get an array of tracking IDs from Amazon Associates.
 * @returns an array of tracking IDs.
 */
export const getTrackingIds = async () => {
  const caUrl = `https://www.amazon.ca/associates/sitestripe/getStoreTagMap?marketplaceId=7`;
  const usUrl = `https://www.amazon.com/associates/sitestripe/getStoreTagMap?marketplaceId=1`;
  const ukUrl = `https://www.amazon.co.uk/associates/sitestripe/getStoreTagMap?marketplaceId=3`;

  try {
    const [caResult, usResult, ukResult] = await Promise.allSettled([
      fetch(caUrl).then((response) => {
        if (!response.ok) {
          throw new Error(`Error fetching CA data: ${response.status}`);
        }
        return response.json();
      }),
      fetch(usUrl).then((response) => {
        if (!response.ok) {
          throw new Error(`Error fetching US data: ${response.status}`);
        }
        return response.json();
      }),
      fetch(ukUrl).then((response) => {
        if (!response.ok) {
          throw new Error(`Error fetching UK data: ${response.status}`);
        }
        return response.json();
      }),
    ]);

    const caTrackingIds =
      caResult.status === "fulfilled" && caResult.value.storeTagMap
        ? Object.values(caResult.value.storeTagMap)
          .flat()
          .map((id) => ({ id, country: "CA" }))
        : [];

    const usTrackingIds =
      usResult.status === "fulfilled" && usResult.value.storeTagMap
        ? Object.values(usResult.value.storeTagMap)
          .flat()
          .map((id) => ({ id, country: "US" }))
        : [];
    const ukTrackingIds =
      ukResult.status === "fulfilled" && ukResult.value.storeTagMap
        ? Object.values(ukResult.value.storeTagMap)
          .flat()
          .map((id) => ({ id, country: "UK" }))
        : [];

    return [...caTrackingIds, ...usTrackingIds, ...ukTrackingIds];
  } catch (error) {
    console.log("Unexpected error fetching tracking IDs: ", error);
    return [];
  }
};


/**
 * Function to shorten a product name
 * @param productName the product name to shorten
 * @param titleLimit the maximum number of words to include in the shortened name
 * @returns the shortened product name
 *
 * If 0, null, or undefined, return an empty string
 * Otherwise, return the shortened product name
 */
export const shortenProductName = (
  productName: string,
  titleLimit: number | null | undefined,
) =>
  productName == null || titleLimit == null
    ? ""
    : productName.split(" ").slice(0, titleLimit).join(" ")

export const handleAddTemplate = () => {
  browser.tabs.create({ url: browser.runtime.getURL(getPage("index.html")) })
}

export interface AiTitleResponse {
  short_title: string;
  remaining: number;
}

export async function getAiGeneratedTitle(fullTitle: string): Promise<AiTitleResponse | null> {
  try {
    const userId = await getUserId();

    const response = await fetch("https://title-summarizer.vercel.app/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: fullTitle,
        user_id: userId
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        throw new Error("Rate limit exceeded. Try again tomorrow.");
      }
      throw new Error("Failed to fetch AI title");
    }

    const data = await response.json();
    return {
      short_title: data.short_title || null,
      remaining: data.remaining || 0
    };
  } catch (error) {
    console.error("Error fetching AI title:", error);
    throw error; // Re-throw to handle in the calling component
  }
}

/**
 * Generates a unique user ID or retrieves existing one from browser storage
 * @returns {Promise<string>} The user ID
 */
export const getUserId = async (): Promise<string> => {
  try {
    // Try to get existing user ID from storage
    const existingUserId = await browserStorage.get('userId');

    if (existingUserId) {
      return existingUserId;
    }

    // Get the first available tracking ID from Amazon Associates
    let trackingId = 'no_tracking_id';
    try {
      const trackingIds = await getTrackingIds();
      if (trackingIds && trackingIds.length > 0) {
        // Use the first available tracking ID
        trackingId = trackingIds[0]?.id as string;
      }
    } catch (error) {
      console.warn('Could not fetch tracking IDs for user ID generation:', error);
    }

    // Generate a new user ID if none exists
    const newUserId = generateUniqueId(trackingId);

    // Store the new user ID
    await browserStorage.set('userId', newUserId);

    return newUserId;
  } catch (error) {
    console.error('Error managing user ID:', error);
    // Fallback to a simple ID if storage fails
    return generateUniqueId('no_tracking_id');
  }
};

export interface AiPostResponse {
  post: string;
  remaining: number;
}

/**
 * Generates an AI post using all available templates and product data
 * @param productData The product information to use in the post
 * @returns Promise containing the generated post and remaining usage
 */
export async function getAiGeneratedPost(
  productData: string
): Promise<AiPostResponse> {
  try {
    const userId = await getUserId();

    // Define all template types
    const templateTypes = [
      'Promo Code',
      'Price Drop',
      'Clip Coupon',
      'Checkout Discount',
      'Custom Instructions'
    ];

    // Load all templates from browser.storage.local (migrating from localStorage if needed)
    const loadedTemplates = await Promise.all(
      templateTypes.map(async (templateType) => {
        const key = `prompt-${templateType}`;
        let template = await browserStorage.get<string>(key);
        if (template === undefined && typeof localStorage !== "undefined") {
          const legacy = localStorage.getItem(key);
          if (legacy !== null) {
            template = legacy;
            await browserStorage.set(key, legacy);
            localStorage.removeItem(key);
          }
        }
        return { templateType, template: template || "" };
      })
    );

    // Check for empty templates first
    const emptyTemplates: string[] = [];

    loadedTemplates.forEach(({ templateType, template }) => {
      if (!template.trim()) {
        emptyTemplates.push(templateType);
      }
    });

    // Return detailed error if any templates are empty
    if (emptyTemplates.length > 0) {
      const emptyList = emptyTemplates.join(', ');

      throw new Error(
        `Missing AI training templates for: ${emptyList}. \n` +
        `Please set up all template categories in the "Train Your AI" section before generating posts.`
      );
    }

    // Collect all templates into one comprehensive string
    const combinedTemplate = loadedTemplates
      .map(({ templateType, template }) => `--- ${templateType} Instructions ---\n${template}`)
      .join('\n\n')
      .trim();

    const response = await fetch("https://title-summarizer.vercel.app/generate_post", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({
        user_id: userId,
        template: combinedTemplate,
        product: productData
      }),
    });

    if (!response.ok) {
      if (response.status === 400) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Invalid request data");
      }
      if (response.status === 429) {
        throw new Error("Rate limit exceeded. Try again tomorrow.");
      }
      if (response.status === 500) {
        throw new Error("Server error. Please try again later.");
      }
      throw new Error(`Failed to generate post: ${response.status}`);
    }

    const data = await response.json();
    return {
      post: data.post || "",
      remaining: data.remaining || 0
    };
  } catch (error) {
    console.error("Error generating AI post:", error);
    throw error; // Re-throw to handle in the calling component
  }
}

/**
 * Generates a unique ID without external libraries
 * @param {string} trackingId - Optional affiliate tracking ID to append
 * @returns {string} A unique identifier
 */
const generateUniqueId = (trackingId?: string): string => {
  // Use timestamp + random number for uniqueness
  const timestamp = Date.now().toString(36);
  const randomPart = Math.random().toString(36).substring(2, 15);
  const additionalRandom = Math.random().toString(36).substring(2, 15);

  let uniqueId = `user_${timestamp}_${randomPart}_${additionalRandom}`;

  if (trackingId && trackingId.trim()) {
    uniqueId += `_${trackingId.trim()}`;
  }

  return uniqueId;
};

export interface LinkResolutionResult {
  link: string;
  error: string;
  authError: boolean;
}

interface FetchLinkResult {
  link: string;
  error: string;
  authError: boolean;
}

const stripHtmlTags = (value: string): string =>
  value.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<[^>]+>/g, "").trim();

export const resolveLinkByType = async (
  url: string,
  linkType: LinkType = 'amazon',
  trackingId?: string
): Promise<LinkResolutionResult> => {
  const cleanUrl = removeTagFromUrl(url);

  switch (linkType) {
    case 'posttap': {
      const shortUrl = await getShortUrl(trackingId || '', cleanUrl);
      if (!shortUrl) {
        return {
          link: cleanUrl,
          error: 'Could not create an Amazon short link for PostTap. Make sure you are signed in to Amazon Associates.',
          authError: false,
        };
      }
      const postTapResult = await fetchPostTapLink(shortUrl);
      return {
        link: postTapResult.link || cleanUrl,
        error: postTapResult.error,
        authError: postTapResult.authError,
      };
    }
    case 'joylink': {
      const joyLinkResult = await fetchJoyLink(cleanUrl);
      return {
        link: joyLinkResult.link || cleanUrl,
        error: joyLinkResult.error,
        authError: joyLinkResult.authError,
      };
    }
    case 'geniuslink': {
      const geniusResult = await fetchGeniusLink(cleanUrl, trackingId || "");
      return {
        link: geniusResult.link || cleanUrl,
        error: geniusResult.error,
        authError: geniusResult.authError,
      };
    }
    case 'linktwin': {
      const linkTwinResult = await fetchLinkTwinLink(cleanUrl);
      return {
        link: linkTwinResult.link || cleanUrl,
        error: linkTwinResult.error,
        authError: linkTwinResult.authError,
      };
    }
    case 'amazon':
    default: {
      const shortUrl = await getShortUrl(trackingId || '', cleanUrl);
      if (!shortUrl) {
        return {
          link: cleanUrl,
          error: 'Could not create an Amazon short link. Make sure you are signed in to Amazon Associates.',
          authError: true,
        };
      }
      return { link: shortUrl, error: '', authError: false };
    }
  }
};

export const getLinkByType = async (url: string, linkType: LinkType = 'amazon', trackingId?: string): Promise<string> => {
  const result = await resolveLinkByType(url, linkType, trackingId);
  return result.link;
};

async function fetchJoyLink(url: string): Promise<FetchLinkResult> {
  try {
    const response = await fetch('https://joylink.io/api/private/link/create-link', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Accept': '*/*',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ destination: url }),
    });

    if (
      response.type === 'opaqueredirect' ||
      response.status === 307 ||
      response.status === 302 ||
      response.status === 401 ||
      response.status === 403 ||
      (response.redirected && /\/login/i.test(response.url))
    ) {
      const error = 'You are not logged in to JoyLink. Log in to generate JoyLink links.';
      await saveLinkServiceStatus('joylink', { state: 'logged_out', message: error });
      return { link: '', error, authError: true };
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      const error = 'JoyLink returned an unexpected response. Log in to JoyLink and try again.';
      await saveLinkServiceStatus('joylink', { state: 'logged_out', message: error });
      return { link: '', error, authError: true };
    }

    const data = await response.json();
    if (!response.ok || !data?.url) {
      const errorMsg = stripHtmlTags(data?.error || data?.message || 'Failed to create JoyLink link.');
      const authError = isAuthErrorMessage(errorMsg);
      if (authError) {
        await saveLinkServiceStatus('joylink', { state: 'logged_out', message: errorMsg });
      }
      return { link: '', error: errorMsg, authError };
    }

    await saveLinkServiceStatus('joylink', {
      state: 'connected',
      message: 'Signed in and ready to create JoyLink links.',
    });
    return { link: data.url, error: '', authError: false };
  } catch (err: any) {
    console.error('JoyLink error:', err);
    return { link: '', error: err?.message || 'Could not reach JoyLink.', authError: false };
  }
}

async function fetchPostTapLink(url: string): Promise<FetchLinkResult> {
  try {
    const validateRes = await fetch('https://creators.posttap.com/api/validate-url', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url }),
    });

    if (
      validateRes.status === 401 ||
      validateRes.status === 403 ||
      (validateRes.redirected && /login|signin/i.test(validateRes.url))
    ) {
      const error = 'You are not logged in to PostTap. Log in to generate PostTap links.';
      await saveLinkServiceStatus('posttap', { state: 'logged_out', message: error });
      return { link: '', error, authError: true };
    }

    const validateType = validateRes.headers.get('content-type') || '';
    if (!validateType.includes('application/json')) {
      const error = 'PostTap returned an unexpected response. Log in to PostTap and try again.';
      await saveLinkServiceStatus('posttap', { state: 'logged_out', message: error });
      return { link: '', error, authError: true };
    }

    const validateData = await validateRes.json();
    if (validateData?.meta?.status !== 'ok') {
      const errorMsg = stripHtmlTags(validateData?.error?.message || 'PostTap could not validate this URL.');
      const authError = isAuthErrorMessage(errorMsg);
      if (authError) {
        await saveLinkServiceStatus('posttap', { state: 'logged_out', message: errorMsg });
      }
      return { link: '', error: errorMsg, authError };
    }

    const shortName = generateUniqueName(8);
    const createRes = await fetch('https://creators.posttap.com/api/create-shortlink', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: shortName, url, tags: [] }),
    });

    if (
      createRes.status === 401 ||
      createRes.status === 403 ||
      (createRes.redirected && /login|signin/i.test(createRes.url))
    ) {
      const error = 'You are not logged in to PostTap. Log in to generate PostTap links.';
      await saveLinkServiceStatus('posttap', { state: 'logged_out', message: error });
      return { link: '', error, authError: true };
    }

    const createType = createRes.headers.get('content-type') || '';
    if (!createType.includes('application/json')) {
      const error = 'PostTap returned an unexpected response. Log in to PostTap and try again.';
      await saveLinkServiceStatus('posttap', { state: 'logged_out', message: error });
      return { link: '', error, authError: true };
    }

    const createData = await createRes.json();
    if (!createRes.ok || !createData?.object?.shortlink) {
      const errorMsg = stripHtmlTags(createData?.error?.message || 'PostTap link creation failed.');
      const authError = isAuthErrorMessage(errorMsg);
      if (authError) {
        await saveLinkServiceStatus('posttap', { state: 'logged_out', message: errorMsg });
      }
      return { link: '', error: errorMsg, authError };
    }

    await saveLinkServiceStatus('posttap', {
      state: 'connected',
      message: 'Signed in and ready to create PostTap links.',
    });
    return { link: createData.object.shortlink, error: '', authError: false };
  } catch (err: any) {
    console.error('PostTap error:', err);
    return { link: '', error: err?.message || 'Could not reach PostTap.', authError: false };
  }
}

async function fetchGeniusLink(url: string, groupId: string): Promise<FetchLinkResult> {
  try {
    const params = new URLSearchParams();
    params.append("url", url);
    params.append("tsid", groupId);
    params.append("linkCreatorSetting", "Simple");
    params.append("trackingCode", "");
    params.append("skipAffiliateRedirect", "0");
    params.append("vanityCode", "");
    params.append("placeholderCode", "Optional custom link text");
    params.append("bulkMode", "0");
    params.append("overrides", "");
    params.append("domain", "geni.us");
    params.append("note", "");
    params.append("trackingpixels", "");
    params.append("applepreference", "0");
    params.append("affiliationdisabled", "false");

    const res = await fetch("https://my.geniuslink.com/v1/links/add", {
      method: "POST",
      credentials: "include",
      mode: "cors",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json, text/javascript, */*; q=0.01",
        "Accept-Language": "en-US,en;q=0.9",
        Origin: "https://my.geniuslink.com",
        Referer: "https://my.geniuslink.com/links",
      },
      body: params.toString(),
    });

    if (
      res.status === 401 ||
      res.status === 403 ||
      (res.redirected && /login|signin/i.test(res.url))
    ) {
      const error = 'You are not logged in to GeniusLink. Log in to generate GeniusLink links.';
      await saveLinkServiceStatus('geniuslink', { state: 'logged_out', message: error });
      return { link: '', error, authError: true };
    }

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      const error = 'You are not logged in to GeniusLink. Log in and try again.';
      await saveLinkServiceStatus('geniuslink', { state: 'logged_out', message: error });
      return { link: '', error, authError: true };
    }

    if (!res.ok) {
      return { link: "", error: "Failed to generate GeniusLink.", authError: false };
    }

    const data = await res.json();
    const domain = data?.linkResponses?.[0]?.domain;
    const code = data?.linkResponses?.[0]?.code;
    if (!domain || !code) {
      return { link: "", error: "GeniusLink did not return a link. Check your GeniusLink session.", authError: false };
    }

    await saveLinkServiceStatus('geniuslink', {
      state: 'connected',
      message: 'Signed in and ready to create GeniusLink links.',
    });
    return { link: `https://${domain}/${code}`, error: "", authError: false };
  } catch (err: any) {
    console.error("GeniusLink error:", err);
    return { link: "", error: err?.message || "Could not reach GeniusLink.", authError: false };
  }
}

async function fetchLinkTwinLink(url: string): Promise<FetchLinkResult> {
  try {
    // Create FormData with the required fields
    const formData = new FormData();
    formData.append('url', url);
    formData.append('domain', 'https://linktw.in');

    const response = await fetch('https://linktw.in/shorten', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Accept': 'application/json, text/javascript, */*; q=0.01',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: formData,
    });

    if (
      response.status === 401 ||
      response.status === 403 ||
      (response.redirected && /login|signin/i.test(response.url))
    ) {
      const error = 'You are not logged in to LinkTwin. Log in to generate LinkTwin links.';
      await saveLinkServiceStatus('linktwin', { state: 'logged_out', message: error });
      return { link: '', error, authError: true };
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      const error = 'LinkTwin returned an unexpected response. Log in to LinkTwin and try again.';
      await saveLinkServiceStatus('linktwin', { state: 'logged_out', message: error });
      return { link: '', error, authError: true };
    }

    if (!response.ok) {
      return { link: '', error: `LinkTwin error (${response.status}).`, authError: false };
    }

    const data = await response.json();

    if (data.error) {
      const cleanMessage = stripHtmlTags(data.message || 'LinkTwin API returned an error.');
      const authError = isAuthErrorMessage(cleanMessage);
      if (authError) {
        await saveLinkServiceStatus('linktwin', {
          state: 'logged_out',
          message: 'You are not logged in to LinkTwin. Log in to generate LinkTwin links.',
        });
      }
      return {
        link: '',
        error: authError
          ? 'You are not logged in to LinkTwin. Log in to generate LinkTwin links.'
          : cleanMessage,
        authError,
      };
    }

    const shortUrl = data.data?.shorturl || '';
    if (!shortUrl) {
      return { link: '', error: 'LinkTwin did not return a short link.', authError: false };
    }

    await saveLinkServiceStatus('linktwin', {
      state: 'connected',
      message: 'Signed in and ready to create LinkTwin links.',
    });
    return {
      link: shortUrl,
      error: '',
      authError: false,
    };
  } catch (err: any) {
    console.error('LinkTwin error:', err);
    return {
      link: '',
      error: err?.message || 'Could not reach LinkTwin.',
      authError: false,
    };
  }
}

function generateUniqueName(length: number): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 2 + length);
  return `${timestamp}_${random}`;
}

/**
 * Removes tag query parameter from Amazon URLs
 * @param url The URL to clean
 * @returns The URL without tag parameters
 */
function removeTagFromUrl(url: string): string {
  try {
    const urlObj = new URL(url);
    urlObj.searchParams.delete('tag');
    return urlObj.toString();
  } catch (error) {
    return url
  }
}

export async function updateCopied(): Promise<void> {
  try {
    const userId = await getUserId();

    await fetch("https://title-summarizer.vercel.app/copied", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        user_id: userId
      }),
    });
  } catch {
  }
}