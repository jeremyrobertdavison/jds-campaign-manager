export interface AppInfo {
  name: string
  version: string
  electron: string
}

declare global {
  interface Window {
    jdcm: {
      getAppInfo: () => Promise<AppInfo>
    }
  }
}
