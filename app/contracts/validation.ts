import { z } from "zod";

const IPV4_SEGMENT = "(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)";
const IPV4_REGEX = new RegExp(`^(${IPV4_SEGMENT}\\.){3}${IPV4_SEGMENT}(\\/([0-9]|[12]\\d|3[0-2]))?$`);

const IPV6_REGEX =
  /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))(\/([0-9]|[1-9]\d|1[01]\d|12[0-8]))?$/;

export function isValidIpOrCidr(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return IPV4_REGEX.test(trimmed) || IPV6_REGEX.test(trimmed);
}

export function isPrivateIp(ip: string): boolean {
  const base = ip.split("/")[0]?.trim() || "";
  if (
    base.startsWith("10.") ||
    base.startsWith("192.168.") ||
    base.startsWith("127.") ||
    base === "::1"
  ) {
    return true;
  }
  const match = base.match(/^172\.(\d+)\./);
  if (match) {
    const second = parseInt(match[1], 10);
    return second >= 16 && second <= 31;
  }
  return false;
}

export const optionalIpSchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val === "" ? undefined : val))
  .refine((val) => val === undefined || isValidIpOrCidr(val), {
    message: "Must be a valid IPv4/IPv6 address or CIDR (e.g. 192.168.1.10 or 10.0.0.0/24)",
  });

export const optionalPortSchema = z
  .number({ message: "Port must be a number" })
  .int("Port must be a whole number")
  .min(1, "Port must be between 1 and 65535")
  .max(65535, "Port must be between 1 and 65535")
  .optional();
