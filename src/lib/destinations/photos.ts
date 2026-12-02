/**
 * Destination photos in public/destinations, all under the Unsplash License (free commercial use,
 * credit given anyway). Curated 2026-12-01; Las Vegas left out (casino signage).
 */
const PHOTOS: Record<string, { photographer: string; page: string }> = {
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

// Other airports serving the same city share its photo.
const ALIASES: Record<string, string> = { HND: "NRT", ORY: "CDG", BVA: "CDG", LGW: "LHR", STN: "LHR", LCY: "LHR", LTN: "LHR", MDW: "ORD", FLL: "MIA", CIA: "FCO", SAW: "IST", DMK: "BKK", AEP: "EZE", VCP: "GRU", CGH: "GRU", DWC: "DXB" };

export interface DestinationPhoto { src: string; photographer: string; page: string }

export function photoFor(airport: string): DestinationPhoto | null {
  const code = PHOTOS[airport] ? airport : ALIASES[airport];
  const p = code ? PHOTOS[code] : undefined;
  return p ? { src: `/destinations/${code}.jpg`, ...p } : null;
}
