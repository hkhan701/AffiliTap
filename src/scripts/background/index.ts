/* eslint-disable no-console */
import { browser } from "webextension-polyfill-ts"
import { getTrackingIds } from "@/utils/utils"
import { browserStorage } from "@/utils/browserStorage"
import { createDefaultTemplates, defaultPrompts } from "@/utils/template_utils"

browser.runtime.onInstalled.addListener((details): void => {
  console.log("AffiliTap is installed!")
  if (details.reason === "install") {
    Promise.all(
      Object.entries(defaultPrompts).map(async ([type, prompt]) => {
        const key = `prompt-${type}`
        if ((await browserStorage.get<string>(key)) === undefined) {
          await browserStorage.set(key, prompt)
        }
      })
    ).catch((error) => console.error("Failed to initialize default AI prompts:", error))
  }

  getTrackingIds().then((trackingIds) => {
    browserStorage.get("templates").then((templates) => {
      if (!templates) {
        browserStorage.set("templates", createDefaultTemplates(trackingIds[0]?.id || ""))
      }
    })
  })
})

// Listen for product data updates from the content script
browser.runtime.onMessage.addListener(async (message, sender) => {
  if (message.action === "SEND_PRODUCT_DATA") {
    // Notify the side panel of the updated product data
    try {
      await browser.runtime.sendMessage({
        action: "UPDATE_PRODUCT_DATA",
        data: message.data,
        tabId: sender.tab?.id,
      })
    } catch (error) {
      // console.log("Failed to send product data. Side panel not open.");
    }
  }
})

let activeAmazonTabId: number | null = null

// Listen for tab activation (switching between tabs)
browser.tabs.onActivated.addListener((activeInfo) => {
  browser.tabs
    .get(activeInfo.tabId)
    .then((tab) => {
      if (
        tab &&
        tab.url &&
        (tab.url.includes("amazon.ca") ||
          tab.url.includes("amazon.com") ||
          tab.url.includes("amazon.co.uk"))
      ) {
        // Set the new active Amazon tab
        activeAmazonTabId = activeInfo.tabId

        // Request product data immediately for already-loaded tabs
        browser.tabs
          .sendMessage(activeAmazonTabId, { action: "REQUEST_PRODUCT_DATA" })
          .catch(() => console.log("Failed to request data on activation:"))
      } else {
        // Clear activeAmazonTabId if it's not an Amazon page
        activeAmazonTabId = null
      }
    })
    .catch(() => console.log("Error retrieving tab information:"))
})

// Listen for tab updates to detect when a tab finishes loading
browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (
    tabId === activeAmazonTabId && // Only handle updates for the active Amazon tab
    changeInfo.status === "complete" && // Wait for the tab to fully load
    tab &&
    tab.url &&
    (tab.url.includes("amazon.ca") ||
      tab.url.includes("amazon.com") ||
      tab.url.includes("amazon.co.uk"))
  ) {
    // Request product data when the tab finishes loading
    // console.log("Requesting product data on update");
    browser.tabs
      .sendMessage(tabId, { action: "REQUEST_PRODUCT_DATA" })
      .catch(() => console.log("Failed to request data on update:"))
  }
})

// Workaround for sidePanel not working
const { sidePanel } = browser as any
sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.log(error))
