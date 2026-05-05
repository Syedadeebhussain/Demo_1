import { UAParser } from "ua-parser-js";

export interface DeviceInfo {
  device: string;
  browser: string;
}

export function parseDevice(userAgent: string): DeviceInfo {
  const parser = new UAParser(userAgent);
  const result = parser.getResult();

  const deviceType = result.device.type ?? "Desktop";
  const deviceVendor = result.device.vendor ?? "";
  const device = deviceVendor
    ? `${deviceVendor} ${deviceType}`
    : deviceType.charAt(0).toUpperCase() + deviceType.slice(1);

  const browserName = result.browser.name ?? "Unknown Browser";
  const browserVersion = result.browser.major ?? "";
  const browser = browserVersion ? `${browserName} ${browserVersion}` : browserName;

  return { device, browser };
}

export function getClientIp(req: { ip?: string; headers: Record<string, string | string[] | undefined> }): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) {
    const first = Array.isArray(forwarded) ? forwarded[0] : forwarded.split(",")[0];
    return first.trim();
  }
  return req.ip ?? "127.0.0.1";
}
