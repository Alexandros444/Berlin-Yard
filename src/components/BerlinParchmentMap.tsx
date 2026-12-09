import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bus,
  Crosshair,
  Eye,
  EyeOff,
  LocateFixed,
  Minus,
  Plus,
  RotateCcw,
  Search,
  TrainFront,
  X,
} from 'lucide-react';
import type {
  GameRoom,
  MrXSecretState,
  RoomPlayer,
  TransitMode,
  TransitStation,
} from '../types/game';
import {
  ALL_EDGES,
  ALL_STATIONS,
  MODE_META,
  type ReachableMoveOption,
  STATION_ABBR_BY_ID,
  STATION_BY_ID,
} from '../utils/transitGraph';
import { BrassGear } from './BrassGear';

interface BerlinParchmentMapProps {
  room: GameRoom;
  players: RoomPlayer[];
  currentUserUid: string;
  myPlayer: RoomPlayer | undefined;
  mrXSecret: MrXSecretState | null;
  reachableMoves: Record<string, ReachableMoveOption>;
  selectedStationId: string | null;
  onSelectStation: (stationId: string | null) => void;
  focusTarget: { lat: number; lng: number; zoom?: number; seq: number } | null;
}

// Berlin Cartographic Projection (2400 x 1720 canvas)
const MAP_W = 2400;
const MAP_H = 1720;
const MIN_LAT = 52.35;
const MAX_LAT = 52.66;
const MIN_LNG = 13.11;
const MAX_LNG = 13.73;

function project(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng - MIN_LNG) / (MAX_LNG - MIN_LNG)) * MAP_W;
  const y = ((MAX_LAT - lat) / (MAX_LAT - MIN_LAT)) * MAP_H;
  return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
}

function buildPath(coords: [number, number][]): string {
  return coords
    .map(([lat, lng], idx) => {
      const { x, y } = project(lat, lng);
      return `${idx === 0 ? 'M' : 'L'} ${x} ${y}`;
    })
    .join(' ');
}

// Geographic River & Park polylines/polygons for 1860 Berlin illustration
const SPREE_COORDS: [number, number][] = [
  [52.442, 13.645],
  [52.456, 13.575],
  [52.465, 13.520],
  [52.482, 13.488],
  [52.497, 13.455],
  [52.502, 13.445], // Oberbaumbrücke
  [52.511, 13.425],
  [52.515, 13.406],
  [52.521, 13.397], // Museumsinsel
  [52.522, 13.385],
  [52.521, 13.372], // Hauptbahnhof
  [52.517, 13.356],
  [52.524, 13.338],
  [52.522, 13.310], // Charlottenburg
  [52.531, 13.268],
  [52.537, 13.210], // Spandau
];

const LANDWEHR_COORDS: [number, number][] = [
  [52.498, 13.447],
  [52.495, 13.422],
  [52.498, 13.395],
  [52.504, 13.368],
  [52.508, 13.344],
  [52.516, 13.320],
];

const HAVEL_COORDS: [number, number][] = [
  [52.615, 13.245],
  [52.580, 13.225],
  [52.540, 13.208],
  [52.505, 13.200],
  [52.465, 13.185],
  [52.425, 13.155],
];

const PARKS: { name: string; coords: [number, number][] }[] = [
  {
    name: 'Tiergarten',
    coords: [
      [52.518, 13.336],
      [52.519, 13.376],
      [52.511, 13.375],
      [52.509, 13.340],
    ],
  },
  {
    name: 'Tempelhofer Feld',
    coords: [
      [52.481, 13.386],
      [52.481, 13.418],
      [52.466, 13.418],
      [52.466, 13.386],
    ],
  },
  {
    name: 'Grunewald',
    coords: [
      [52.500, 13.210],
      [52.496, 13.265],
      [52.455, 13.255],
      [52.452, 13.195],
    ],
  },
  {
    name: 'Treptower Park',
    coords: [
      [52.493, 13.458],
      [52.486, 13.482],
      [52.481, 13.475],
      [52.487, 13.455],
    ],
  },
];

type LandmarkKind =
  | 'gate'
  | 'dome'
  | 'tower'
  | 'bridge'
  | 'palace'
  | 'church'
  | 'station'
  | 'fortress'
  | 'arena'
  | 'monument';

const LANDMARKS: {
  id: string;
  name: string;
  lat: number;
  lng: number;
  kind: LandmarkKind;
  detailZoom?: number;
}[] = [
  { id: 'gate', name: 'Brandenburger Tor', lat: 52.5163, lng: 13.3777, kind: 'gate' },
  { id: 'reichstag', name: 'Reichstag', lat: 52.5196, lng: 13.3728, kind: 'dome', detailZoom: 1.25 },
  { id: 'dom', name: 'Berliner Dom', lat: 52.5190, lng: 13.4011, kind: 'dome' },
  { id: 'rathaus', name: 'Rotes Rathaus', lat: 52.5186, lng: 13.4105, kind: 'tower', detailZoom: 1.3 },
  { id: 'sieg', name: 'Siegessäule', lat: 52.5145, lng: 13.3501, kind: 'monument' },
  { id: 'bellevue', name: 'Schloss Bellevue', lat: 52.5186, lng: 13.3526, kind: 'palace', detailZoom: 1.35 },
  { id: 'charlottenburg', name: 'Schloss Charlottenburg', lat: 52.5212, lng: 13.2957, kind: 'palace' },
  { id: 'zoo', name: 'Gedächtniskirche', lat: 52.5048, lng: 13.3351, kind: 'church' },
  { id: 'funkturm', name: 'Funkturm', lat: 52.5051, lng: 13.2781, kind: 'tower' },
  { id: 'olympia', name: 'Olympiastadion', lat: 52.5147, lng: 13.2395, kind: 'arena' },
  { id: 'zitadelle', name: 'Zitadelle Spandau', lat: 52.5413, lng: 13.2122, kind: 'fortress' },
  { id: 'oberbaum', name: 'Oberbaumbrücke', lat: 52.5018, lng: 13.4455, kind: 'bridge' },
  { id: 'eastside', name: 'East Side Gallery', lat: 52.5052, lng: 13.4394, kind: 'monument', detailZoom: 1.35 },
  { id: 'hbf', name: 'Hauptbahnhof', lat: 52.5251, lng: 13.3694, kind: 'station' },
  { id: 'alex', name: 'Alexanderplatz', lat: 52.5226, lng: 13.4152, kind: 'tower' },
  { id: 'potsdam', name: 'Potsdamer Platz', lat: 52.5096, lng: 13.3759, kind: 'station' },
  { id: 'gendarm', name: 'Gendarmenmarkt', lat: 52.5138, lng: 13.3926, kind: 'dome', detailZoom: 1.35 },
  { id: 'checkpoint', name: 'Checkpoint Charlie', lat: 52.5074, lng: 13.3904, kind: 'gate', detailZoom: 1.35 },
  { id: 'viktoria', name: 'Viktoriapark', lat: 52.4877, lng: 13.3814, kind: 'monument' },
  { id: 'tempelhof', name: 'Tempelhof', lat: 52.4730, lng: 13.4039, kind: 'palace' },
  { id: 'botanisch', name: 'Botanischer Garten', lat: 52.4547, lng: 13.3084, kind: 'dome' },
  { id: 'mauerpark', name: 'Mauerpark', lat: 52.5418, lng: 13.4025, kind: 'monument', detailZoom: 1.25 },
  { id: 'treptow', name: 'Treptow Ehrenmal', lat: 52.4862, lng: 13.4718, kind: 'monument' },
  { id: 'koepenick', name: 'Schloss Köpenick', lat: 52.4439, lng: 13.5729, kind: 'palace' },
  { id: 'gaerten', name: 'Gärten der Welt', lat: 52.5364, lng: 13.5763, kind: 'palace' },
];

const DISTRICTS: { name: string; lat: number; lng: number }[] = [
  { name: 'CHARLOTTENBURG', lat: 52.513, lng: 13.295 },
  { name: 'MITTE', lat: 52.526, lng: 13.395 },
  { name: 'TIERGARTEN', lat: 52.515, lng: 13.360 },
  { name: 'PRENZLAUER BERG', lat: 52.541, lng: 13.428 },
  { name: 'FRIEDRICHSHAIN', lat: 52.514, lng: 13.462 },
  { name: 'KREUZBERG', lat: 52.495, lng: 13.405 },
  { name: 'SCHÖNEBERG', lat: 52.482, lng: 13.352 },
  { name: 'NEUKÖLLN', lat: 52.473, lng: 13.445 },
  { name: 'WEDDING', lat: 52.551, lng: 13.362 },
  { name: 'SPANDAU', lat: 52.536, lng: 13.205 },
  { name: 'STEGLITZ', lat: 52.456, lng: 13.320 },
  { name: 'KÖPENICK', lat: 52.448, lng: 13.575 },
];

const PARCHMENT_LINE_COLORS: Record<TransitMode, string> = {
  ubahn: '#1B4982', // Prussian Blue Ink
  sbahn: '#1D5E3C', // Viridian Ink
  tram: '#A32A22',  // Vermilion Ink
  bus: '#B87A14',   // Brass / Omnibus Ochre Ink
};

export const BerlinParchmentMap: React.FC<BerlinParchmentMapProps> = ({
  room,
  players,
  currentUserUid,
  myPlayer,
  mrXSecret,
  reachableMoves,
  selectedStationId,
  onSelectStation,
  focusTarget,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 960, h: 640 });

  // Center around Mitte/Tiergarten
  const initialCenter = useMemo(() => project(52.515, 13.395), []);
  const [zoom, setZoom] = useState(1.35);
  const [pan, setPan] = useState<{ x: number; y: number }>(() => ({
    x: 480 - initialCenter.x * 1.35,
    y: 320 - initialCenter.y * 1.35,
  }));
  const hasCenteredRef = useRef(false);

  const [visibleModes, setVisibleModes] = useState<TransitMode[]>(() =>
    room.config.enabledModes.length > 0 ? room.config.enabledModes : ['ubahn', 'sbahn', 'tram', 'bus']
  );
  const [showStationNames, setShowStationNames] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0, moved: false });

  // Observe container dimensions
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ w: rect.width, h: rect.height });
        if (!hasCenteredRef.current) {
          hasCenteredRef.current = true;
          const z = rect.width < 640 ? 1.15 : 1.45;
          setZoom(z);
          setPan({
            x: rect.width / 2 - initialCenter.x * z,
            y: rect.height / 2 - initialCenter.y * z,
          });
        }
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [initialCenter]);

  const panToGeo = useCallback(
    (lat: number, lng: number, targetZoom?: number) => {
      const pt = project(lat, lng);
      const nextZ = targetZoom ? Math.max(0.6, Math.min(4.8, targetZoom)) : zoom;
      setZoom(nextZ);
      setPan({
        x: size.w / 2 - pt.x * nextZ,
        y: size.h / 2 - pt.y * nextZ,
      });
    },
    [size.w, size.h, zoom]
  );

  // External focusTarget handler
  const lastFocusSeqRef = useRef<number>(0);
  useEffect(() => {
    if (!focusTarget || focusTarget.seq === lastFocusSeqRef.current) return;
    lastFocusSeqRef.current = focusTarget.seq;
    const z = focusTarget.zoom ? Math.min(4.2, Math.max(1.5, focusTarget.zoom / 6)) : undefined;
    panToGeo(focusTarget.lat, focusTarget.lng, z);
  }, [focusTarget, panToGeo]);

  const zoomAtCenter = useCallback(
    (factor: number) => {
      const nextZ = Math.max(0.55, Math.min(4.8, zoom * factor));
      const cx = size.w / 2;
      const cy = size.h / 2;
      const worldX = (cx - pan.x) / zoom;
      const worldY = (cy - pan.y) / zoom;
      setZoom(nextZ);
      setPan({
        x: cx - worldX * nextZ,
        y: cy - worldY * nextZ,
      });
    },
    [zoom, pan.x, pan.y, size.w, size.h]
  );

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.14 : 0.88;
    const rect = containerRef.current?.getBoundingClientRect();
    const mx = rect ? e.clientX - rect.left : size.w / 2;
    const my = rect ? e.clientY - rect.top : size.h / 2;
    const nextZ = Math.max(0.55, Math.min(4.8, zoom * factor));
    const worldX = (mx - pan.x) / zoom;
    const worldY = (my - pan.y) / zoom;
    setZoom(nextZ);
    setPan({
      x: mx - worldX * nextZ,
      y: my - worldY * nextZ,
    });
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, input, [data-station-node="true"]')) {
      return;
    }
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
      moved: false,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    setPan({
      x: dragRef.current.origPanX + dx,
      y: dragRef.current.origPanY + dy,
    });
  };

  const handlePointerUp = () => {
    if (dragRef.current.active && !dragRef.current.moved) {
      setSearchOpen(false);
    }
    dragRef.current.active = false;
  };

  const toggleMode = (mode: TransitMode) => {
    setVisibleModes((prev) =>
      prev.includes(mode)
        ? prev.length > 1
          ? prev.filter((m) => m !== mode)
          : prev
        : [...prev, mode]
    );
  };

  const isMrX = myPlayer?.role === 'mrx';
  const myStationId = isMrX ? mrXSecret?.stationId || null : myPlayer?.stationId || null;
  const reachableIds = useMemo(() => new Set(Object.keys(reachableMoves)), [reachableMoves]);

  // Pre-project static map geometry once
  const projectedStations = useMemo(() => {
    const out: Record<string, { x: number; y: number; station: TransitStation }> = {};
    for (const s of ALL_STATIONS) {
      const pt = project(s.lat, s.lng);
      out[s.id] = { x: pt.x, y: pt.y, station: s };
    }
    return out;
  }, []);

  const visibleEdges = useMemo(() => {
    const modeSet = new Set(visibleModes);
    return ALL_EDGES.filter((e) => modeSet.has(e.mode));
  }, [visibleModes]);

  // Viewport bounds in world SVG coords for culling dense stops
  const visibleStations = useMemo(() => {
    const modeSet = new Set(visibleModes);
    const minWX = -pan.x / zoom - 80;
    const maxWX = (size.w - pan.x) / zoom + 80;
    const minWY = -pan.y / zoom - 80;
    const maxWY = (size.h - pan.y) / zoom + 80;

    return ALL_STATIONS.filter((s) => {
      const important =
        s.id === myStationId ||
        s.id === selectedStationId ||
        reachableIds.has(s.id) ||
        room.revealedMrX?.stationId === s.id ||
        players.some((p) => p.role === 'detective' && p.stationId === s.id);
      if (important) return true;
      if (!s.modes.some((m) => modeSet.has(m))) return false;

      const pt = projectedStations[s.id];
      if (!pt || pt.x < minWX || pt.x > maxWX || pt.y < minWY || pt.y > maxWY) {
        return false;
      }

      if (zoom < 1.3) {
        return s.modes.includes('ubahn') || s.modes.includes('sbahn');
      }
      return true;
    });
  }, [
    visibleModes,
    pan.x,
    pan.y,
    zoom,
    size.w,
    size.h,
    myStationId,
    selectedStationId,
    reachableIds,
    room.revealedMrX,
    players,
    projectedStations,
  ]);

  // Collision-culled set of station IDs that should render an abbreviated map badge
  const labeledStationIds = useMemo(() => {
    const out = new Set<string>();
    if (selectedStationId) {
      out.add(selectedStationId);
    }
    if (!showStationNames) {
      return out;
    }

    // Priority order: selected > mine > reachable > U/S hubs > Tram/Bus
    const sorted = [...visibleStations].sort((a, b) => {
      const score = (st: TransitStation) => {
        if (st.id === selectedStationId) return 100;
        if (st.id === myStationId) return 90;
        if (reachableIds.has(st.id)) return 80;
        if (st.modes.includes('ubahn') && st.modes.includes('sbahn')) return 60;
        if (st.modes.includes('ubahn') || st.modes.includes('sbahn')) return 45;
        return 20;
      };
      return score(b) - score(a);
    });

    const placedScreenPts: { sx: number; sy: number }[] = [];
    if (selectedStationId && projectedStations[selectedStationId]) {
      const selPt = projectedStations[selectedStationId];
      placedScreenPts.push({
        sx: selPt.x * zoom + pan.x,
        sy: selPt.y * zoom + pan.y,
      });
    }

    const minDistX = 48;
    const minDistY = 22;

    for (const st of sorted) {
      if (out.has(st.id)) continue;
      const pt = projectedStations[st.id];
      if (!pt) continue;
      const sx = pt.x * zoom + pan.x;
      const sy = pt.y * zoom + pan.y;

      // Keep map crisp: skip minor bus/tram labels unless zoomed closer
      if (
        zoom < 1.75 &&
        !st.modes.includes('ubahn') &&
        !st.modes.includes('sbahn') &&
        !reachableIds.has(st.id) &&
        st.id !== myStationId
      ) {
        continue;
      }

      const collides = placedScreenPts.some(
        (p) => Math.abs(p.sx - sx) < minDistX && Math.abs(p.sy - sy) < minDistY
      );
      if (!collides) {
        out.add(st.id);
        placedScreenPts.push({ sx, sy });
      }
    }
    return out;
  }, [
    showStationNames,
    selectedStationId,
    myStationId,
    reachableIds,
    visibleStations,
    projectedStations,
    zoom,
    pan.x,
    pan.y,
  ]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const modeSet = new Set(visibleModes);
    return ALL_STATIONS.filter(
      (s) =>
        s.modes.some((m) => modeSet.has(m)) &&
        (s.name.toLowerCase().includes(q) ||
          (STATION_ABBR_BY_ID[s.id] || '').toLowerCase().includes(q) ||
          s.lines.some((l) => l.toLowerCase() === q))
    ).slice(0, 12);
  }, [searchQuery, visibleModes]);

  const selectedStation = selectedStationId ? STATION_BY_ID[selectedStationId] : null;
  const detectives = useMemo(() => players.filter((p) => p.role === 'detective'), [players]);

  const spreePath = useMemo(() => buildPath(SPREE_COORDS), []);
  const landwehrPath = useMemo(() => buildPath(LANDWEHR_COORDS), []);
  const havelPath = useMemo(() => buildPath(HAVEL_COORDS), []);

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="relative w-full h-full overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing"
      style={{
        backgroundColor: '#EBDAB6',
        backgroundImage:
          'radial-gradient(circle at 50% 42%, #FAF0D7 0%, #EFE1BE 58%, #DCC697 100%)',
      }}
    >
      {/* Decorative Brass Frame & Corner Clockwork Gears */}
      <div className="pointer-events-none absolute inset-2 border border-[#A5844A]/55 rounded-lg z-10" />
      <div className="pointer-events-none absolute -top-5 -left-5 opacity-25 z-10 hidden sm:block">
        <BrassGear className="w-20 h-20 text-[#7A5B26]" teeth={12} spin />
      </div>
      <div className="pointer-events-none absolute -bottom-6 -right-6 opacity-25 z-10 hidden sm:block">
        <BrassGear className="w-24 h-24 text-[#7A5B26]" teeth={14} spin />
      </div>

      {/* Interactive SVG Engraved Berlin Map */}
      <svg
        width={size.w}
        height={size.h}
        className="block w-full h-full"
      >
        <defs>
          <filter id="paper-grain" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" result="noise" />
            <feColorMatrix type="saturate" values="0" in="noise" result="mono" />
            <feComponentTransfer in="mono" result="faint">
              <feFuncA type="linear" slope="0.045" />
            </feComponentTransfer>
            <feBlend in="SourceGraphic" in2="faint" mode="multiply" />
          </filter>
        </defs>

        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Cartographic Coordinate Grid */}
          {Array.from({ length: 13 }, (_, i) => i * 200).map((gx) => (
            <line
              key={`gx-${gx}`}
              x1={gx}
              y1={0}
              x2={gx}
              y2={MAP_H}
              stroke="#9D8354"
              strokeOpacity="0.18"
              strokeWidth={1 / zoom}
              strokeDasharray={`${4 / zoom} ${4 / zoom}`}
            />
          ))}
          {Array.from({ length: 10 }, (_, i) => i * 200).map((gy) => (
            <line
              key={`gy-${gy}`}
              x1={0}
              y1={gy}
              x2={MAP_W}
              y2={gy}
              stroke="#9D8354"
              strokeOpacity="0.18"
              strokeWidth={1 / zoom}
              strokeDasharray={`${4 / zoom} ${4 / zoom}`}
            />
          ))}

          {/* Parks & Grounds (Engraved Sepia-Sage Wash) */}
          {PARKS.map((park) => {
            const pts = park.coords
              .map(([lat, lng]) => {
                const p = project(lat, lng);
                return `${p.x},${p.y}`;
              })
              .join(' ');
            const centerPt = project(
              park.coords.reduce((s, c) => s + c[0], 0) / park.coords.length,
              park.coords.reduce((s, c) => s + c[1], 0) / park.coords.length
            );
            return (
              <g key={park.name}>
                <polygon
                  points={pts}
                  fill="#B9C49D"
                  fillOpacity="0.34"
                  stroke="#7D8C61"
                  strokeOpacity="0.45"
                  strokeWidth={1.2 / zoom}
                />
                <text
                  x={centerPt.x}
                  y={centerPt.y}
                  textAnchor="middle"
                  fontSize={11 / Math.sqrt(zoom)}
                  fontStyle="italic"
                  fill="#5A6343"
                  style={{ fontFamily: 'Playfair Display, serif' }}
                >
                  {park.name}
                </text>
              </g>
            );
          })}

          {/* Havel, River Spree & Landwehrkanal */}
          <path
            d={havelPath}
            fill="none"
            stroke="#8FA9AD"
            strokeOpacity="0.55"
            strokeWidth={26}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={spreePath}
            fill="none"
            stroke="#8CA6AA"
            strokeOpacity="0.72"
            strokeWidth={13}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={spreePath}
            fill="none"
            stroke="#59757A"
            strokeOpacity="0.45"
            strokeWidth={1.2 / zoom}
          />
          <path
            d={landwehrPath}
            fill="none"
            stroke="#8CA6AA"
            strokeOpacity="0.65"
            strokeWidth={6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Engraved District Names */}
          {DISTRICTS.map((d) => {
            const pt = project(d.lat, d.lng);
            return (
              <text
                key={d.name}
                x={pt.x}
                y={pt.y}
                textAnchor="middle"
                fontSize={15 / Math.sqrt(zoom)}
                letterSpacing={3 / Math.sqrt(zoom)}
                fill="#7D6342"
                fillOpacity="0.55"
                style={{ fontFamily: 'Playfair Display, serif', fontWeight: 700 }}
              >
                {d.name}
              </text>
            );
          })}

          {/* Transit Lines (U-Bahn, S-Bahn, Tram, Bus) */}
          {visibleEdges.map((edge, idx) => {
            const a = projectedStations[edge.from];
            const b = projectedStations[edge.to];
            if (!a || !b) return null;
            const isTram = edge.mode === 'tram';
            const isBus = edge.mode === 'bus';
            return (
              <line
                key={`${edge.from}-${edge.to}-${edge.mode}-${idx}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={PARCHMENT_LINE_COLORS[edge.mode]}
                strokeOpacity={isBus ? 0.34 : isTram ? 0.32 : 0.74}
                strokeWidth={(isBus ? 1.4 : isTram ? 1.5 : 2.8) / Math.pow(zoom, 0.45)}
                strokeDasharray={isBus ? `${5 / zoom} ${4 / zoom}` : undefined}
                strokeLinecap="round"
              />
            );
          })}

          {/* Reachable Next-Move Highlights (Oil-Lamp Gold Brass Links) */}
          {myStationId &&
            projectedStations[myStationId] &&
            Array.from(reachableIds).map((tid) => {
              const fromPt = projectedStations[myStationId];
              const toPt = projectedStations[tid];
              if (!toPt) return null;
              return (
                <line
                  key={`reach-${tid}`}
                  x1={fromPt.x}
                  y1={fromPt.y}
                  x2={toPt.x}
                  y2={toPt.y}
                  stroke="#D97706"
                  strokeWidth={5 / Math.pow(zoom, 0.45)}
                  strokeOpacity="0.92"
                  strokeDasharray={`${6 / zoom} ${4 / zoom}`}
                  strokeLinecap="round"
                />
              );
            })}

          {/* Engraved 1860 Berlin Landmarks */}
          {LANDMARKS.map((lm) => {
            if (lm.detailZoom && zoom < lm.detailZoom) return null;
            const pt = project(lm.lat, lm.lng);
            const inv = 1 / Math.pow(zoom, 0.55);
            return (
              <g
                key={lm.id}
                transform={`translate(${pt.x}, ${pt.y}) scale(${inv})`}
                className="pointer-events-none"
              >
                <LandmarkGlyph kind={lm.kind} />
                <text
                  x={0}
                  y={16}
                  textAnchor="middle"
                  fontSize={9}
                  fill="#4A3724"
                  fillOpacity="0.88"
                  style={{ fontFamily: 'Playfair Display, serif', fontStyle: 'italic' }}
                >
                  {lm.name}
                </text>
              </g>
            );
          })}

          {/* Transit Station Nodes */}
          {visibleStations.map((st) => {
            const pt = projectedStations[st.id];
            if (!pt) return null;
            const isReachable = reachableIds.has(st.id);
            const isSelected = selectedStationId === st.id;
            const primaryMode: TransitMode = st.modes.includes('ubahn')
              ? 'ubahn'
              : st.modes.includes('sbahn')
              ? 'sbahn'
              : st.modes.includes('tram')
              ? 'tram'
              : 'bus';
            const color = PARCHMENT_LINE_COLORS[primaryMode];
            const inv = 1 / Math.pow(zoom, 0.65);
            const showLabel = labeledStationIds.has(st.id);
            const abbr = STATION_ABBR_BY_ID[st.id] || st.name.slice(0, 5).toUpperCase();

            return (
              <g
                key={st.id}
                data-station-node="true"
                transform={`translate(${pt.x}, ${pt.y}) scale(${inv})`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectStation(st.id);
                }}
                className="cursor-pointer"
              >
                {/* Generous invisible hit circle for easy mobile touch */}
                <circle r={13} fill="transparent" />

                {isReachable && (
                  <circle
                    r={9.5}
                    fill="#FEF3C7"
                    stroke="#D97706"
                    strokeWidth={2.2}
                  />
                )}
                <circle
                  r={isSelected ? 6.5 : isReachable ? 5.2 : 3.8}
                  fill={isSelected ? '#231B14' : '#FAF3E1'}
                  stroke={isSelected ? '#F59E0B' : color}
                  strokeWidth={2}
                />
                {showLabel && (
                  <g transform="translate(0, -11)">
                    <rect
                      x={-(abbr.length * 3.1 + 5)}
                      y={-10}
                      width={abbr.length * 6.2 + 10}
                      height={14}
                      rx={3}
                      fill={isSelected ? '#231B14' : isReachable ? '#FEF3C7' : '#FAF3E1'}
                      fillOpacity={0.94}
                      stroke={isReachable ? '#D97706' : '#B69659'}
                      strokeWidth={0.8}
                    />
                    <text
                      x={0}
                      y={0}
                      textAnchor="middle"
                      fontSize={8.5}
                      fontWeight={700}
                      fill={isSelected ? '#FDE68A' : '#231B14'}
                    >
                      {abbr}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Detectives' Pawns & Live GPS Pings */}
          {detectives.map((det) => {
            const st = det.stationId ? projectedStations[det.stationId] : null;
            const hasGps = det.gpsConsent && det.lat !== 0 && det.lng !== 0;
            const gpsPt = hasGps ? project(det.lat, det.lng) : null;
            const inv = 1 / Math.pow(zoom, 0.65);
            const initials = det.displayName
              .split(' ')
              .map((w) => w[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();
            const isMe = det.uid === currentUserUid;

            return (
              <React.Fragment key={det.uid}>
                {st && (
                  <g
                    transform={`translate(${st.x}, ${st.y}) scale(${inv})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectStation(det.stationId);
                    }}
                    className="cursor-pointer"
                  >
                    <circle r={12} fill={det.color} stroke="#FAF3E1" strokeWidth={2.5} />
                    <text
                      x={0}
                      y={3.5}
                      textAnchor="middle"
                      fontSize={9}
                      fontWeight={700}
                      fill="#FFFFFF"
                    >
                      {initials || 'D'}
                    </text>
                    <text
                      x={0}
                      y={21}
                      textAnchor="middle"
                      fontSize={8.5}
                      fontWeight={700}
                      fill="#231B14"
                    >
                      {isMe ? 'You' : det.displayName.split(' ')[0]}
                    </text>
                  </g>
                )}

                {gpsPt && (
                  <g transform={`translate(${gpsPt.x}, ${gpsPt.y}) scale(${inv})`}>
                    <circle
                      r={10}
                      fill={det.color}
                      fillOpacity={0.22}
                      stroke={det.color}
                      strokeWidth={1.2}
                    />
                    <circle r={4.5} fill={det.color} stroke="#FFFFFF" strokeWidth={1.5} />
                  </g>
                )}
              </React.Fragment>
            );
          })}

          {/* Mr. X Secret Token (ONLY rendered for Mr. X) */}
          {isMrX && mrXSecret && projectedStations[mrXSecret.stationId] && (
            <g
              transform={`translate(${projectedStations[mrXSecret.stationId].x}, ${
                projectedStations[mrXSecret.stationId].y
              }) scale(${1 / Math.pow(zoom, 0.65)})`}
            >
              <circle r={14} fill="#1E1812" stroke="#F59E0B" strokeWidth={2.6} />
              <text
                x={0}
                y={4}
                textAnchor="middle"
                fontSize={12}
                fontWeight={700}
                fill="#FDE68A"
                style={{ fontFamily: 'Playfair Display, serif' }}
              >
                X
              </text>
              <text
                x={0}
                y={24}
                textAnchor="middle"
                fontSize={8.5}
                fontWeight={700}
                fill="#1E1812"
              >
                Secret
              </text>
            </g>
          )}

          {/* Mr. X Live GPS (ONLY visible to Mr. X) */}
          {isMrX && mrXSecret && mrXSecret.gpsConsent && mrXSecret.gpsLat !== 0 && (
            <g
              transform={`translate(${project(mrXSecret.gpsLat, mrXSecret.gpsLng).x}, ${
                project(mrXSecret.gpsLat, mrXSecret.gpsLng).y
              }) scale(${1 / Math.pow(zoom, 0.65)})`}
            >
              <circle r={5} fill="#D97706" stroke="#FFFFFF" strokeWidth={1.6} />
            </g>
          )}

          {/* Mr. X Public Revealed Location */}
          {room.revealedMrX && (
            <g
              transform={`translate(${project(room.revealedMrX.lat, room.revealedMrX.lng).x}, ${
                project(room.revealedMrX.lat, room.revealedMrX.lng).y
              }) scale(${1 / Math.pow(zoom, 0.65)})`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectStation(room.revealedMrX!.stationId);
              }}
              className="cursor-pointer"
            >
              <circle
                r={18}
                fill="none"
                stroke="#B45309"
                strokeWidth={2}
                strokeDasharray="4 3"
              />
              <circle r={12} fill="#231B14" stroke="#F59E0B" strokeWidth={2} />
              <text
                x={0}
                y={4}
                textAnchor="middle"
                fontSize={10}
                fontWeight={700}
                fill="#FDE68A"
              >
                T{room.revealedMrX.turn}
              </text>
            </g>
          )}
        </g>
      </svg>

      {/* Top-Left Search & Transit Line Toggles */}
      <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center gap-2 pointer-events-none">
        <div className="relative pointer-events-auto w-full sm:w-64">
          <div className="flex items-center bg-[#FAF3E1]/95 backdrop-blur-sm border border-[#B69659] rounded-lg shadow-sm px-3 min-h-[42px]">
            <Search className="w-4 h-4 text-[#785B2D] shrink-0 mr-2" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Locate station..."
              className="w-full text-sm text-[#231B14] placeholder:text-[#7D6644] bg-transparent focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(false);
                }}
                aria-label="Clear station search"
                className="p-1 text-[#7D6644] hover:text-[#231B14]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {searchOpen && searchResults.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-1.5 bg-[#FAF3E1] border border-[#B69659] rounded-lg shadow-lg max-h-60 overflow-y-auto divide-y divide-[#DFCFA9]">
              {searchResults.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    onSelectStation(st.id);
                    panToGeo(st.lat, st.lng, 2.4);
                    setSearchOpen(false);
                  }}
                  className="w-full text-left px-3 py-2.5 hover:bg-[#F2E5C4] flex items-center justify-between gap-2 min-h-[44px]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#231B14] truncate">{st.name}</p>
                    <p className="text-xs text-[#6B5434] truncate">
                      {st.lines.slice(0, 6).join(' · ')}
                    </p>
                  </div>
                  <span className="text-xs font-mono-nums text-[#6B5434] shrink-0">
                    {st.modes.map((m) => MODE_META[m].short).join('/')}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1 bg-[#FAF3E1]/95 backdrop-blur-sm border border-[#B69659] rounded-lg p-1 shadow-sm">
          {(['ubahn', 'sbahn', 'tram', 'bus'] as TransitMode[]).map((mode) => {
            const active = visibleModes.includes(mode);
            const enabledInGame = room.config.enabledModes.includes(mode);
            const Icon = mode === 'bus' ? Bus : TrainFront;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => toggleMode(mode)}
                className={`min-h-[34px] px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  active ? 'text-white' : 'text-[#5C4936] hover:bg-[#EDE0BE]'
                } ${!enabledInGame ? 'opacity-50' : ''}`}
                style={active ? { backgroundColor: PARCHMENT_LINE_COLORS[mode] } : undefined}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{MODE_META[mode].label}</span>
              </button>
            );
          })}

          <div className="w-px h-5 bg-[#C9B282] mx-0.5 hidden sm:block" />

          <button
            type="button"
            onClick={() => setShowStationNames((v) => !v)}
            className={`min-h-[34px] px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              showStationNames
                ? 'bg-[#231B14] text-[#FDE68A]'
                : 'text-[#5C4936] hover:bg-[#EDE0BE]'
            }`}
            title="Toggle abbreviated station names on the map"
          >
            {showStationNames ? (
              <Eye className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span>{showStationNames ? 'Names: Abbr' : 'Names: Off'}</span>
          </button>
        </div>
      </div>

      {/* Bottom-Left Compass Cartouche & Selected Station Inspector */}
      <div className="absolute bottom-3 left-3 z-20 flex flex-col gap-2 max-w-[270px]">
        {selectedStation && (
          <div className="oil-lamp-card rounded-lg p-3 text-xs space-y-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-display font-bold text-sm text-[#231B14] leading-tight">
                  {selectedStation.name}
                </p>
                <p className="text-[11px] font-mono-nums text-[#8C6D32]">
                  Map Code: {STATION_ABBR_BY_ID[selectedStation.id] || ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectStation(null)}
                aria-label="Close station card"
                className="text-[#6B5434] hover:text-[#231B14]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[#6B5434]">
              {selectedStation.modes.map((m) => MODE_META[m].label).join(' · ')}
            </p>
            <p className="font-mono-nums text-[#3E2F20]">
              {selectedStation.lines.slice(0, 8).join(', ')}
            </p>
          </div>
        )}

        <div className="hidden sm:flex items-center gap-2.5 px-3 py-2 rounded-lg bg-[#FAF3E1]/90 border border-[#B69659] pointer-events-none">
          <CompassRoseSvg className="w-8 h-8 text-[#6E5225] shrink-0" />
          <div>
            <p className="font-display text-xs font-bold text-[#231B14]">Plan von Berlin</p>
            <p className="text-[10px] text-[#6B5434]">Anno 1860 Transit Chart</p>
          </div>
        </div>
      </div>

      {/* Bottom-Right Brass Zoom & Focus Controls */}
      <div className="absolute bottom-3 right-3 z-20 flex flex-col items-end gap-2">
        {myStationId && STATION_BY_ID[myStationId] && (
          <button
            type="button"
            onClick={() => {
              const st = STATION_BY_ID[myStationId];
              if (st) panToGeo(st.lat, st.lng, 2.3);
            }}
            className="min-h-[42px] px-3 py-2 rounded-lg bg-[#FAF3E1]/95 border border-[#B69659] shadow-sm text-xs font-semibold text-[#231B14] hover:bg-[#EFE1BF] flex items-center gap-1.5 whitespace-nowrap"
          >
            <LocateFixed className="w-4 h-4 text-[#B45309]" />
            <span>My Station</span>
          </button>
        )}

        {room.revealedMrX && (
          <button
            type="button"
            onClick={() => panToGeo(room.revealedMrX!.lat, room.revealedMrX!.lng, 2.3)}
            className="min-h-[42px] px-3 py-2 rounded-lg bg-[#231B14] text-[#FDE68A] border border-[#B69659] shadow-sm text-xs font-semibold hover:bg-[#35291E] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Crosshair className="w-4 h-4 text-amber-400" />
            <span>Sighting (T{room.revealedMrX.turn})</span>
          </button>
        )}

        <div className="flex items-center bg-[#FAF3E1]/95 border border-[#B69659] rounded-lg shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => zoomAtCenter(1.25)}
            aria-label="Zoom in"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center text-[#231B14] hover:bg-[#EFE1BF] border-r border-[#D6C297]"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => zoomAtCenter(0.8)}
            aria-label="Zoom out"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center text-[#231B14] hover:bg-[#EFE1BF] border-r border-[#D6C297]"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => panToGeo(52.515, 13.395, size.w < 640 ? 1.15 : 1.45)}
            aria-label="Reset map view"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center text-[#231B14] hover:bg-[#EFE1BF]"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

function LandmarkGlyph({ kind }: { kind: LandmarkKind }) {
  switch (kind) {
    case 'gate':
      return (
        <g stroke="#4A3724" strokeWidth="1.2" fill="#E6D2A5">
          <rect x="-9" y="-6" width="18" height="10" />
          <line x1="-5" y1="-6" x2="-5" y2="4" />
          <line x1="0" y1="-6" x2="0" y2="4" />
          <line x1="5" y1="-6" x2="5" y2="4" />
          <path d="M-4,-6 L0,-10 L4,-6" fill="none" />
        </g>
      );
    case 'dome':
      return (
        <g stroke="#4A3724" strokeWidth="1.2" fill="#E6D2A5">
          <rect x="-8" y="-2" width="16" height="6" />
          <path d="M-5,-2 C-5,-9 5,-9 5,-2 Z" />
          <line x1="0" y1="-9" x2="0" y2="-12" />
        </g>
      );
    case 'bridge':
      return (
        <g stroke="#4A3724" strokeWidth="1.2" fill="none">
          <path d="M-10,3 Q-5,-4 0,3 Q5,-4 10,3" />
          <rect x="-4" y="-8" width="3" height="8" fill="#E6D2A5" />
          <rect x="2" y="-8" width="3" height="8" fill="#E6D2A5" />
        </g>
      );
    case 'palace':
      return (
        <g stroke="#4A3724" strokeWidth="1.2" fill="#E6D2A5">
          <rect x="-10" y="-4" width="20" height="8" />
          <path d="M-4,-4 L0,-9 L4,-4 Z" />
        </g>
      );
    case 'church':
      return (
        <g stroke="#4A3724" strokeWidth="1.2" fill="#E6D2A5">
          <rect x="-5" y="-2" width="10" height="6" />
          <polygon points="-3,-2 0,-12 3,-2" />
        </g>
      );
    case 'station':
      return (
        <g stroke="#4A3724" strokeWidth="1.2" fill="#E6D2A5">
          <path d="M-9,4 L-9,-2 C-9,-7 9,-7 9,-2 L9,4 Z" />
          <line x1="-9" y1="0" x2="9" y2="0" />
        </g>
      );
    case 'fortress':
      return (
        <g stroke="#4A3724" strokeWidth="1.2" fill="#E6D2A5">
          <polygon points="-8,-6 8,-6 10,4 -10,4" />
          <line x1="-5" y1="-6" x2="-5" y2="-9" />
          <line x1="0" y1="-6" x2="0" y2="-9" />
          <line x1="5" y1="-6" x2="5" y2="-9" />
        </g>
      );
    case 'arena':
      return (
        <g stroke="#4A3724" strokeWidth="1.2" fill="#E6D2A5">
          <ellipse cx="0" cy="-1" rx="10" ry="5" />
          <ellipse cx="0" cy="-1" rx="6" ry="2.5" fill="#FAF0D7" />
        </g>
      );
    case 'monument':
      return (
        <g stroke="#4A3724" strokeWidth="1.2" fill="#E6D2A5">
          <rect x="-5" y="1" width="10" height="4" />
          <rect x="-2" y="-10" width="4" height="11" />
          <circle cx="0" cy="-12" r="2" fill="#D97706" />
        </g>
      );
    default:
      return (
        <g stroke="#4A3724" strokeWidth="1.2" fill="#E6D2A5">
          <rect x="-3" y="-9" width="6" height="13" />
          <polygon points="-4,-9 0,-14 4,-9" />
        </g>
      );
  }
}

function CompassRoseSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="26" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="21" stroke="currentColor" strokeWidth="0.8" strokeDasharray="2 2" />
      <polygon points="32,6 37,27 32,32 27,27" fill="currentColor" />
      <polygon points="32,58 37,37 32,32 27,37" stroke="currentColor" strokeWidth="1.2" fill="none" />
      <polygon points="6,32 27,27 32,32 27,37" stroke="currentColor" strokeWidth="1.2" fill="none" />
      <polygon points="58,32 37,27 32,32 37,37" stroke="currentColor" strokeWidth="1.2" fill="none" />
      <circle cx="32" cy="32" r="3" fill="#B45309" />
    </svg>
  );
}
