import { logger } from "./logger";

export interface GeoResult {
  country: string;
  countryCode: string;
  city: string;
  latitude: number;
  longitude: number;
}

const LOCATION_DATABASE: Record<string, GeoResult> = {
  "1.": { country: "Australia", countryCode: "AU", city: "Sydney", latitude: -33.8688, longitude: 151.2093 },
  "2.": { country: "France", countryCode: "FR", city: "Paris", latitude: 48.8566, longitude: 2.3522 },
  "5.": { country: "United States", countryCode: "US", city: "New York", latitude: 40.7128, longitude: -74.006 },
  "8.": { country: "China", countryCode: "CN", city: "Beijing", latitude: 39.9042, longitude: 116.4074 },
  "10.": { country: "Russia", countryCode: "RU", city: "Moscow", latitude: 55.7558, longitude: 37.6173 },
  "14.": { country: "Brazil", countryCode: "BR", city: "São Paulo", latitude: -23.5505, longitude: -46.6333 },
  "20.": { country: "India", countryCode: "IN", city: "Mumbai", latitude: 19.076, longitude: 72.8777 },
  "31.": { country: "Germany", countryCode: "DE", city: "Berlin", latitude: 52.52, longitude: 13.405 },
  "45.": { country: "Japan", countryCode: "JP", city: "Tokyo", latitude: 35.6762, longitude: 139.6503 },
  "52.": { country: "United Kingdom", countryCode: "GB", city: "London", latitude: 51.5074, longitude: -0.1278 },
  "62.": { country: "Nigeria", countryCode: "NG", city: "Lagos", latitude: 6.5244, longitude: 3.3792 },
  "76.": { country: "Mexico", countryCode: "MX", city: "Mexico City", latitude: 19.4326, longitude: -99.1332 },
  "91.": { country: "South Korea", countryCode: "KR", city: "Seoul", latitude: 37.5665, longitude: 126.978 },
  "103.": { country: "Singapore", countryCode: "SG", city: "Singapore", latitude: 1.3521, longitude: 103.8198 },
  "185.": { country: "Ukraine", countryCode: "UA", city: "Kyiv", latitude: 50.4501, longitude: 30.5234 },
  "192.": { country: "United States", countryCode: "US", city: "San Francisco", latitude: 37.7749, longitude: -122.4194 },
  "212.": { country: "Netherlands", countryCode: "NL", city: "Amsterdam", latitude: 52.3676, longitude: 4.9041 },
  "127.": { country: "Local", countryCode: "LO", city: "Localhost", latitude: 37.7749, longitude: -122.4194 },
};

const COUNTRIES = [
  { country: "United States", countryCode: "US", cities: [{ city: "New York", lat: 40.7128, lng: -74.006 }, { city: "Los Angeles", lat: 34.0522, lng: -118.2437 }, { city: "Chicago", lat: 41.8781, lng: -87.6298 }] },
  { country: "United Kingdom", countryCode: "GB", cities: [{ city: "London", lat: 51.5074, lng: -0.1278 }, { city: "Manchester", lat: 53.4808, lng: -2.2426 }] },
  { country: "Germany", countryCode: "DE", cities: [{ city: "Berlin", lat: 52.52, lng: 13.405 }, { city: "Munich", lat: 48.1351, lng: 11.582 }] },
  { country: "France", countryCode: "FR", cities: [{ city: "Paris", lat: 48.8566, lng: 2.3522 }, { city: "Lyon", lat: 45.764, lng: 4.8357 }] },
  { country: "China", countryCode: "CN", cities: [{ city: "Beijing", lat: 39.9042, lng: 116.4074 }, { city: "Shanghai", lat: 31.2304, lng: 121.4737 }] },
  { country: "Russia", countryCode: "RU", cities: [{ city: "Moscow", lat: 55.7558, lng: 37.6173 }, { city: "Saint Petersburg", lat: 59.9343, lng: 30.3351 }] },
  { country: "India", countryCode: "IN", cities: [{ city: "Mumbai", lat: 19.076, lng: 72.8777 }, { city: "Delhi", lat: 28.7041, lng: 77.1025 }] },
  { country: "Brazil", countryCode: "BR", cities: [{ city: "São Paulo", lat: -23.5505, lng: -46.6333 }, { city: "Rio de Janeiro", lat: -22.9068, lng: -43.1729 }] },
  { country: "Nigeria", countryCode: "NG", cities: [{ city: "Lagos", lat: 6.5244, lng: 3.3792 }] },
  { country: "Japan", countryCode: "JP", cities: [{ city: "Tokyo", lat: 35.6762, lng: 139.6503 }, { city: "Osaka", lat: 34.6937, lng: 135.5023 }] },
];

export async function getGeoInfo(ip: string): Promise<GeoResult> {
  try {
    const prefix = ip.split(".").slice(0, 2).join(".") + ".";
    const fromDb = LOCATION_DATABASE[prefix] ?? LOCATION_DATABASE[ip.split(".")[0] + "."];
    if (fromDb) return fromDb;

    const firstOctet = parseInt(ip.split(".")[0], 10);
    const idx = firstOctet % COUNTRIES.length;
    const country = COUNTRIES[idx];
    const city = country.cities[firstOctet % country.cities.length];
    return {
      country: country.country,
      countryCode: country.countryCode,
      city: city.city,
      latitude: city.lat + (Math.random() - 0.5) * 2,
      longitude: city.lng + (Math.random() - 0.5) * 2,
    };
  } catch (err) {
    logger.warn({ err, ip }, "Failed to resolve geolocation");
    return { country: "Unknown", countryCode: "XX", city: "Unknown", latitude: 0, longitude: 0 };
  }
}

export function randomGeoLocation(highRisk = false): GeoResult {
  const pool = highRisk
    ? COUNTRIES.filter((c) => ["Russia", "China", "Nigeria"].includes(c.country))
    : COUNTRIES;
  const country = pool[Math.floor(Math.random() * pool.length)];
  const city = country.cities[Math.floor(Math.random() * country.cities.length)];
  return {
    country: country.country,
    countryCode: country.countryCode,
    city: city.city,
    latitude: city.lat + (Math.random() - 0.5) * 1,
    longitude: city.lng + (Math.random() - 0.5) * 1,
  };
}
