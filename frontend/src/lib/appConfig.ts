const defaultAppName = "Power Zenox"

export const APP_NAME = import.meta.env.VITE_APP_NAME?.trim() || defaultAppName
export const APP_TITLE = import.meta.env.VITE_APP_TITLE?.trim() || APP_NAME
