import "server-only";
import { airports } from "@/lib/airports/server";
import catalog from "@/data/destination-photos.json";
import { UNSPLASH_QUERY, type DataPhoto } from "./photo-types";

/**
 * Every destination card gets a real photo, in this order:
 * 1. a photo of that city (local files below, or the curated Unsplash catalog in src/data/destination-photos.json),
 * 2. a photo of its US state / Canadian province / Australian state,
 * 3. a photo of its country,
 * 4. one global "above the clouds" photo.
 * All photos are under the Unsplash License (free commercial use; photographers credited on the card).
 * Local files: curated 2026-12-01, Las Vegas left out (casino signage). Catalog: curated 2026-12-03, reviewed by eye.
 */
const LOCAL: Record<string, { photographer: string; page: string }> = {
  LAX: { photographer: "Cedric Letsch", page: "https://unsplash.com/photos/UZVlSjrIJ3o" },
  SFO: { photographer: "Maarten van den Heuvel", page: "https://unsplash.com/photos/gZXx8lKAb7Y" },
  MIA: { photographer: "Antonio Cuellar", page: "https://unsplash.com/photos/KDS5lCrj_ew" },
  MCO: { photographer: "Mick Haupt", page: "https://unsplash.com/photos/Tyn3-Cljx-A" },
  SJU: { photographer: "Nils Huenerfuerst", page: "https://unsplash.com/photos/vAh6pGq07h0" },
  AUA: { photographer: "Sebastian Schuster", page: "https://unsplash.com/photos/h1kDlm1YviY" },
  CUN: { photographer: "Joe Cooke", page: "https://unsplash.com/photos/MPFiYu__1bA" },
  PUJ: { photographer: "Victor Rosario", page: "https://unsplash.com/photos/TT3GQUe6sjY" },
  MBJ: { photographer: "Lakeisha Bennett", page: "https://unsplash.com/photos/WAP2_qkTe18" },
  NAS: { photographer: "Ricky Beron", page: "https://unsplash.com/photos/Z9v8nwS2q7s" },
  BOS: { photographer: "jacob Licht", page: "https://unsplash.com/photos/8nA_iHrxHIo" },
  ORD: { photographer: "Pedro Lastra", page: "https://unsplash.com/photos/Nyvq2juw4_o" },
  DEN: { photographer: "Bill Griepenstroh", page: "https://unsplash.com/photos/Q9X_p5dDq_8" },
  SEA: { photographer: "Thom Milkovic", page: "https://unsplash.com/photos/skUTVJi8-jc" },
  HNL: { photographer: "Blake Wisz", page: "https://unsplash.com/photos/ZHl2BhtEYX0" },
  LHR: { photographer: "Marcin Nowak", page: "https://unsplash.com/photos/iXqTqC-f6jI" },
  CDG: { photographer: "Bastien Nvs", page: "https://unsplash.com/photos/SkgPTTk_eXE" },
  FCO: { photographer: "David Köhler", page: "https://unsplash.com/photos/VFRTXGw1VjU" },
  BCN: { photographer: "Logan Armstrong", page: "https://unsplash.com/photos/hVhfqhDYciU" },
  MAD: { photographer: "Arthur Hutterer", page: "https://unsplash.com/photos/_cQPd2DH5uY" },
  LIS: { photographer: "João Reguengos", page: "https://unsplash.com/photos/IJq0V8tcbqc" },
  AMS: { photographer: "Adrien Olichon", page: "https://unsplash.com/photos/QRtym77B6xk" },
  DUB: { photographer: "Alessandro Santoro", page: "https://unsplash.com/photos/MqJosbD2PEw" },
  KEF: { photographer: "Einar H. Reynis", page: "https://unsplash.com/photos/geYUKmAKZp0" },
  ATH: { photographer: "Constantinos Kollias", page: "https://unsplash.com/photos/yqBvJJ8jGBQ" },
  IST: { photographer: "Engin Yapici", page: "https://unsplash.com/photos/WA1u0scVLZU" },
  DXB: { photographer: "David Rodrigo", page: "https://unsplash.com/photos/Fr6zexbmjmc" },
  NRT: { photographer: "Jaison Lin", page: "https://unsplash.com/photos/2WHTac8jVA8" },
  BKK: { photographer: "Anantachai Saothong", page: "https://unsplash.com/photos/0DKDTSFBXc8" },
  SIN: { photographer: "Hu Chen", page: "https://unsplash.com/photos/__cBlRzLSTg" },
  MEX: { photographer: "Carlos Aguilar", page: "https://unsplash.com/photos/oGRrpBX2ER4" },
  BOG: { photographer: "Random Institute", page: "https://unsplash.com/photos/GkacI-_mGlg" },
  LIM: { photographer: "Willian Justen de Vasconcellos", page: "https://unsplash.com/photos/mZKEIRBStv4" },
  GRU: { photographer: "Raphael Nogueira", page: "https://unsplash.com/photos/0phxYpfFHpg" },
  EZE: { photographer: "Ricardo Díaz", page: "https://unsplash.com/photos/6zXclZKqI_8" },
  SYD: { photographer: "Dan Freeman", page: "https://unsplash.com/photos/7Zb7kUyQg1E" },
  CPT: { photographer: "Jaman Asad", page: "https://unsplash.com/photos/FQ03xcur9As" },
};

// Other airports serving the same city share its local photo.
const ALIASES: Record<string, string> = { HND: "NRT", ORY: "CDG", LGW: "LHR", STN: "LHR", LCY: "LHR", LTN: "LHR", MDW: "ORD", FLL: "MIA", CIA: "FCO", SAW: "IST", DMK: "BKK", AEP: "EZE", CGH: "GRU", DWC: "DXB" };

/** [image URL without query, photographer, Unsplash photo id] */
type Entry = [string, string, string];
const CAT = catalog as unknown as { city: Record<string, Entry>; region: Record<string, Entry>; country: Record<string, Entry>; global: Entry };

export type DestinationPhoto = DataPhoto;

const remote = ([raw, photographer, id]: Entry, scope: DataPhoto["scope"]): DestinationPhoto => ({
  // Served through next/image (remotePatterns in next.config.ts), which resizes and caches it on our server.
  src: `${raw}${UNSPLASH_QUERY}`,
  photographer,
  page: `https://unsplash.com/photos/${id}`,
  scope,
});

function cityPhoto(code: string): DestinationPhoto | null {
  const local = LOCAL[code] ? code : ALIASES[code];
  if (local) return { src: `/destinations/${local}.jpg`, ...LOCAL[local], scope: "city" };
  return CAT.city[code] ? remote(CAT.city[code], "city") : null;
}

export function photoFor(airport: string): DestinationPhoto {
  const code = airport.toUpperCase();
  const place = airports.get(code);
  // The airport, then its metro, then any airport of the same metro (Beauvais → Paris CDG, Toronto City → YYZ).
  const city = cityPhoto(code) ?? (place?.metro ? (cityPhoto(place.metro) ?? airports.area(place.metro).map(cityPhoto).find(Boolean)) : null);
  if (city) return city;
  if (place?.region && CAT.region[`${place.country}:${place.region}`]) return remote(CAT.region[`${place.country}:${place.region}`], "region");
  if (place?.country && CAT.country[place.country]) return remote(CAT.country[place.country], "country");
  return remote(CAT.global, "global");
}

/** Attach photos on the server, so the browser never downloads the photo catalog. */
export const withPhotos = <T extends { destination: string }>(leads: T[]): (T & { photo: DestinationPhoto })[] => leads.map((l) => ({ ...l, photo: photoFor(l.destination) }));
