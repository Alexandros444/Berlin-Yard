import rawTransit from '../data/berlinTransit.json';
import type { TicketSet, TicketType, TransitEdge, TransitMode, TransitStation } from '../types/game';

interface RawTransitFile {
  stations: TransitStation[];
  edges: TransitEdge[];
}

const transitData = rawTransit as RawTransitFile;

export const ALL_STATIONS: TransitStation[] = transitData.stations;
export const ALL_EDGES: TransitEdge[] = transitData.edges;

export const STATION_BY_ID: Record<string, TransitStation> = {};
export const STATION_ABBR_BY_ID: Record<string, string> = {};

const KNOWN_ABBR: Record<string, string> = {
  'Berlin Hauptbahnhof': 'HBF',
  'Hauptbahnhof': 'HBF',
  'Alexanderplatz': 'ALEX',
  'Zoologischer Garten': 'ZOO',
  'Potsdamer Platz': 'POTS',
  'Brandenburger Tor': 'B.TOR',
  'Friedrichstr.': 'FRIED',
  'Kottbusser Tor': 'KOTTI',
  'Hermannplatz': 'HERM',
  'Kurfürstendamm': 'KUDAM',
  'Gesundbrunnen': 'GESU',
  'Jannowitzbrücke': 'JANNO',
  'Schlesisches Tor': 'S.TOR',
  'Hallesches Tor': 'H.TOR',
  'Oranienburger Tor': 'O.TOR',
  'Oranienburger Str.': 'O.STR',
  'Warschauer Str.': 'WARSC',
  'Schönhauser Allee': 'SCHÖN',
  'Ostkreuz': 'OSTK',
  'Westkreuz': 'WESTK',
  'Südkreuz': 'SÜDK',
  'Bundesplatz': 'BUND',
  'Nollendorfplatz': 'NOLL',
  'Wittenbergplatz': 'WITT',
  'Mehringdamm': 'MEHR',
  'Frankfurter Allee': 'F.ALL',
  'Frankfurter Tor': 'F.TOR',
  'Leopoldplatz': 'LEOP',
  'Osloer Str.': 'OSLO',
  'Tempelhof': 'TEMP',
  'Neukölln': 'NEUK',
  'Spandau': 'SPAN',
  'Lichtenberg': 'LICH',
  'Rathaus Steglitz': 'R.STG',
  'Rathaus Spandau': 'R.SPA',
  'Rathaus Neukölln': 'R.NEU',
  'Rotes Rathaus': 'R.RAT',
  'Unter den Linden': 'UDL',
  'Stadtmitte': 'MITTE',
  'Hackescher Markt': 'HACK',
  'Rosenthaler Platz': 'ROSE',
  'Spittelmarkt': 'SPITT',
  'Ernst-Reuter-Platz': 'ERP',
  'Adenauerplatz': 'ADEN',
  'Bismarckstr.': 'BISM',
  'Gleisdreieck': 'GLEIS',
  'Möckernbrücke': 'MÖCK',
  'Görlitzer Bahnhof': 'GÖRL',
  'Museumsinsel': 'MUSI',
  'Bundestag': 'B.TAG',
  'Jungfernheide': 'JUNG',
  'Wedding': 'WEDD',
  'Nordbahnhof': 'NORD',
  'Hermannstr.': 'H.STR',
  'Bernauer Str.': 'BERN',
  'Naturkundemuseum': 'NATUR',
  'Schöneweide': 'SCHW',
  'Karlshorst': 'KARLS',
  'Adlershof': 'ADLER',
  'Marzahn': 'MARZ',
  'Hellersdorf': 'HELL',
  'Hönow': 'HÖNOW',
  'Rudow': 'RUDOW',
  'Alt-Mariendorf': 'A.MAR',
  'Krumme Lanke': 'K.LAN',
  'Wittenau': 'WITTN',
  'Ruhleben': 'RUHL',
  'Olympia-Stadion': 'OLYM',
  'Großer Stern': 'G.STR',
};

export function abbreviateStationName(name: string): string {
  const cleaned = name
    .replace(/^Berlin,\s*/i, '')
    .replace(/^(S\+U|S|U)\s+/i, '')
    .replace(/\s*\([^)]*\)/g, '')
    .trim();

  if (KNOWN_ABBR[cleaned]) return KNOWN_ABBR[cleaned];

  if (cleaned.includes('/')) {
    const parts = cleaned
      .split('/')
      .map((p) => p.replace(/[^A-Za-zÄÖÜäöüß0-9]/g, '').slice(0, 2).toUpperCase())
      .filter(Boolean);
    if (parts.length >= 2) return `${parts[0]}/${parts[1]}`;
  }

  const words = cleaned
    .replace(/[-.]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w && !['am', 'an', 'der', 'die', 'das', 'im', 'in', 'zu', 'den'].includes(w.toLowerCase()));

  if (words.length >= 2) {
    const a = words[0].slice(0, 2).toUpperCase();
    const b = words[1].slice(0, 2).toUpperCase();
    return words.length >= 3 ? `${a}${b}${words[2][0].toUpperCase()}` : `${a}.${b}`;
  }

  const single = (words[0] || cleaned).replace(/[^A-Za-zÄÖÜäöüß0-9]/g, '');
  return single.slice(0, 5).toUpperCase();
}

for (const station of ALL_STATIONS) {
  STATION_BY_ID[station.id] = station;
  STATION_ABBR_BY_ID[station.id] = abbreviateStationName(station.name);
}

export interface NeighborLink {
  stationId: string;
  mode: TransitMode;
  lines: string[];
}

export const ADJACENCY_BY_ID: Record<string, NeighborLink[]> = {};
for (const station of ALL_STATIONS) {
  ADJACENCY_BY_ID[station.id] = [];
}
for (const edge of ALL_EDGES) {
  if (!ADJACENCY_BY_ID[edge.from]) ADJACENCY_BY_ID[edge.from] = [];
  if (!ADJACENCY_BY_ID[edge.to]) ADJACENCY_BY_ID[edge.to] = [];
  ADJACENCY_BY_ID[edge.from].push({
    stationId: edge.to,
    mode: edge.mode,
    lines: edge.lines,
  });
  ADJACENCY_BY_ID[edge.to].push({
    stationId: edge.from,
    mode: edge.mode,
    lines: edge.lines,
  });
}

export interface ReachableMoveOption {
  station: TransitStation;
  via: {
    ticketType: TicketType;
    mode: TransitMode;
    lines: string[];
  }[];
}

export function getReachableMoves(
  fromStationId: string,
  enabledModes: TransitMode[],
  tickets: TicketSet,
  isMrX: boolean,
  blockedStationIds: string[] = []
): Record<string, ReachableMoveOption> {
  const result: Record<string, ReachableMoveOption> = {};
  const links = ADJACENCY_BY_ID[fromStationId] || [];
  const enabledSet = new Set(enabledModes);
  const blockedSet = new Set(blockedStationIds);

  for (const link of links) {
    if (!enabledSet.has(link.mode)) continue;
    if (!isMrX && blockedSet.has(link.stationId)) continue;
    const targetStation = STATION_BY_ID[link.stationId];
    if (!targetStation) continue;

    const optionsForLink: { ticketType: TicketType; mode: TransitMode; lines: string[] }[] = [];
    if (tickets[link.mode] > 0) {
      optionsForLink.push({
        ticketType: link.mode,
        mode: link.mode,
        lines: link.lines,
      });
    }
    if (isMrX && tickets.black > 0) {
      optionsForLink.push({
        ticketType: 'black',
        mode: link.mode,
        lines: link.lines,
      });
    }

    if (optionsForLink.length === 0) continue;

    if (!result[link.stationId]) {
      result[link.stationId] = {
        station: targetStation,
        via: [],
      };
    }
    result[link.stationId].via.push(...optionsForLink);
  }

  return result;
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearestStation(
  lat: number,
  lng: number,
  enabledModes: TransitMode[]
): { station: TransitStation; distanceMeters: number } | null {
  const enabledSet = new Set(enabledModes);
  let best: TransitStation | null = null;
  let bestDist = Infinity;

  for (const s of ALL_STATIONS) {
    if (!s.modes.some((m) => enabledSet.has(m))) continue;
    const d = haversineMeters(lat, lng, s.lat, s.lng);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }

  return best ? { station: best, distanceMeters: Math.round(bestDist) } : null;
}

export function pickStartingStations(
  enabledModes: TransitMode[],
  count: number
): TransitStation[] {
  const enabledSet = new Set(enabledModes);
  // Central Berlin hubs with at least 2 enabled connections
  const centralCandidates = ALL_STATIONS.filter((s) => {
    const inCore = s.lat >= 52.475 && s.lat <= 52.555 && s.lng >= 13.305 && s.lng <= 13.485;
    if (!inCore) return false;
    const validLinks = (ADJACENCY_BY_ID[s.id] || []).filter((l) => enabledSet.has(l.mode));
    return validLinks.length >= 2;
  });

  const pool =
    centralCandidates.length >= count
      ? [...centralCandidates]
      : ALL_STATIONS.filter((s) =>
          (ADJACENCY_BY_ID[s.id] || []).some((l) => enabledSet.has(l.mode))
        );

  const chosen: TransitStation[] = [];
  const shuffled = [...pool].sort(() => Math.random() - 0.5);

  for (const candidate of shuffled) {
    if (chosen.length >= count) break;
    // Keep at least 1.1km spacing between starting stations when possible
    const tooClose = chosen.some(
      (other) => haversineMeters(other.lat, other.lng, candidate.lat, candidate.lng) < 1100
    );
    if (!tooClose) {
      chosen.push(candidate);
    }
  }

  // Fallback if tight pool
  for (const candidate of shuffled) {
    if (chosen.length >= count) break;
    if (!chosen.some((c) => c.id === candidate.id)) {
      chosen.push(candidate);
    }
  }

  return chosen;
}

export const MODE_META: Record<
  TransitMode,
  { label: string; short: string; color: string; bgClass: string; textClass: string; borderClass: string }
> = {
  ubahn: {
    label: 'U-Bahn',
    short: 'U',
    color: '#0066CC',
    bgClass: 'bg-[#0066CC]',
    textClass: 'text-[#0066CC]',
    borderClass: 'border-[#0066CC]',
  },
  sbahn: {
    label: 'S-Bahn',
    short: 'S',
    color: '#007A3E',
    bgClass: 'bg-[#007A3E]',
    textClass: 'text-[#007A3E]',
    borderClass: 'border-[#007A3E]',
  },
  tram: {
    label: 'Tram',
    short: 'T',
    color: '#E2231A',
    bgClass: 'bg-[#E2231A]',
    textClass: 'text-[#E2231A]',
    borderClass: 'border-[#E2231A]',
  },
  bus: {
    label: 'Bus',
    short: 'B',
    color: '#B87A14',
    bgClass: 'bg-[#B87A14]',
    textClass: 'text-[#B87A14]',
    borderClass: 'border-[#B87A14]',
  },
};

export const TICKET_META: Record<
  TicketType,
  { label: string; short: string; color: string; bgClass: string; textClass: string }
> = {
  ubahn: {
    label: 'U-Bahn',
    short: 'U',
    color: '#0066CC',
    bgClass: 'bg-[#0066CC]',
    textClass: 'text-[#0066CC]',
  },
  sbahn: {
    label: 'S-Bahn',
    short: 'S',
    color: '#007A3E',
    bgClass: 'bg-[#007A3E]',
    textClass: 'text-[#007A3E]',
  },
  tram: {
    label: 'Tram',
    short: 'T',
    color: '#E2231A',
    bgClass: 'bg-[#E2231A]',
    textClass: 'text-[#E2231A]',
  },
  bus: {
    label: 'Bus',
    short: 'B',
    color: '#B87A14',
    bgClass: 'bg-[#B87A14]',
    textClass: 'text-[#B87A14]',
  },
  black: {
    label: 'Black Ticket',
    short: 'X',
    color: '#0F172A',
    bgClass: 'bg-slate-900',
    textClass: 'text-slate-900',
  },
};
