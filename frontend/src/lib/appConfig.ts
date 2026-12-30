const defaultAppName = "DZKOM"

export const APP_NAME = import.meta.env.VITE_APP_NAME?.trim() || defaultAppName
export const APP_TITLE = import.meta.env.VITE_APP_TITLE?.trim() || APP_NAME

/**
 * Public download/listing page for the DZKOM WordPress/WooCommerce Plugin.
 * Update this when the final plugin package or WordPress.org listing URL is ready.
 */
export const WORDPRESS_Plugin_URL =
  "https://wordpress.org/plugins/product-and-order-sync-for-dzkom"
