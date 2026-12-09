import type { Timestamp } from 'firebase/firestore';

export type TransitMode = 'ubahn' | 'sbahn' | 'tram' | 'bus';
export type TicketType = TransitMode | 'black';
export type LogTicketType = TicketType | 'start';
export type PlayerRole = 'unassigned' | 'mrx' | 'detective';
export type RoomStatus = 'lobby' | 'headstart' | 'playing' | 'finished';
export type ActiveSide = 'mrx' | 'detectives';
export type ChatChannel = 'all' | 'detectives';

export interface TicketSet {
  ubahn: number;
  sbahn: number;
  tram: number;
  bus: number;
  black: number;
}

export interface DetectiveTicketConfig {
  ubahn: number;
  sbahn: number;
  tram: number;
  bus: number;
}

export interface RoomConfig {
  totalTurns: number;
  headStartMoves: number;
  headStartSeconds: number;
  revealTurns: number[];
  enabledModes: TransitMode[];
  mrXTickets: TicketSet;
  detectiveTickets: DetectiveTicketConfig;
  gpsSharingEnabled: boolean;
  captureRadiusMeters: number;
}

export interface RevealedMrX {
  turn: number;
  stationId: string;
  stationName: string;
  lat: number;
  lng: number;
  ticketType: LogTicketType;
}

export interface GameRoom {
  id: string;
  name: string;
  hostUid: string;
  status: RoomStatus;
  currentTurn: number;
  activeSide: ActiveSide;
  headStartEndsAtMs: number;
  mrXUid: string;
  winner: '' | 'mrx' | 'detectives';
  winReason: string;
  revealedMrX: RevealedMrX | null;
  lastMrXTicket: '' | TicketType;
  config: RoomConfig;
  playerCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RoomPlayer {
  uid: string;
  displayName: string;
  role: PlayerRole;
  color: string;
  stationId: string;
  stationName: string;
  tickets: TicketSet;
  movedThisTurn: boolean;
  gpsConsent: boolean;
  lat: number;
  lng: number;
  gpsUpdatedAtMs: number;
  isReady: boolean;
  joinedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MrXSecretState {
  uid: string;
  stationId: string;
  stationName: string;
  lat: number;
  lng: number;
  gpsLat: number;
  gpsLng: number;
  gpsConsent: boolean;
  updatedAt?: Timestamp;
}

export interface MrXSecretLogEntry {
  id: string;
  turn: number;
  fromStationId: string;
  fromStationName: string;
  toStationId: string;
  toStationName: string;
  ticketType: LogTicketType;
  lineName: string;
  revealed: boolean;
  createdAt?: Timestamp;
}

export interface PublicLogEntry {
  id: string;
  turn: number;
  actorUid: string;
  actorName: string;
  actorRole: 'mrx' | 'detective';
  ticketType: LogTicketType;
  stationId: string;
  stationName: string;
  lat: number;
  lng: number;
  isReveal: boolean;
  createdAt?: Timestamp;
}

export interface ChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderRole: PlayerRole;
  channel: ChatChannel;
  text: string;
  createdAt?: Timestamp;
}

export interface UserRoomBookmark {
  roomId: string;
  roomName: string;
  role: PlayerRole;
  joinedAt?: Timestamp;
}

export interface TransitStation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  modes: TransitMode[];
  lines: string[];
}

export interface TransitEdge {
  from: string;
  to: string;
  mode: TransitMode;
  lines: string[];
}

export const DETECTIVE_COLORS = [
  '#DC2626', // Crimson
  '#0284C7', // Cobalt
  '#7C3AED', // Violet
  '#D97706', // Amber
  '#059669', // Emerald
  '#DB2777', // Magenta
];

export const DEFAULT_ROOM_CONFIG: RoomConfig = {
  totalTurns: 24,
  headStartMoves: 1,
  headStartSeconds: 90,
  revealTurns: [3, 8, 13, 18, 24],
  enabledModes: ['ubahn', 'sbahn', 'tram', 'bus'],
  mrXTickets: { ubahn: 4, sbahn: 3, tram: 4, bus: 5, black: 5 },
  detectiveTickets: { ubahn: 8, sbahn: 6, tram: 10, bus: 12 },
  gpsSharingEnabled: true,
  captureRadiusMeters: 100,
};

export const RULE_PRESETS: Record<string, { label: string; summary: string; config: RoomConfig }> = {
  classic: {
    label: 'Classic Berlin',
    summary: '24 turns · U, S, Tram & Bus · Reveals T3, 8, 13, 18, 24',
    config: DEFAULT_ROOM_CONFIG,
  },
  rapid: {
    label: 'Rapid Express',
    summary: '12 turns · 30s + 1 move head start · Reveals T2, 5, 8, 11',
    config: {
      totalTurns: 12,
      headStartMoves: 1,
      headStartSeconds: 30,
      revealTurns: [2, 5, 8, 11],
      enabledModes: ['ubahn', 'sbahn', 'tram', 'bus'],
      mrXTickets: { ubahn: 3, sbahn: 3, tram: 3, bus: 4, black: 3 },
      detectiveTickets: { ubahn: 5, sbahn: 5, tram: 6, bus: 8 },
      gpsSharingEnabled: true,
      captureRadiusMeters: 120,
    },
  },
  underground: {
    label: 'U+S Rapid Ring',
    summary: '18 turns · U-Bahn & S-Bahn only · Reveals T3, 7, 11, 15, 18',
    config: {
      totalTurns: 18,
      headStartMoves: 2,
      headStartSeconds: 60,
      revealTurns: [3, 7, 11, 15, 18],
      enabledModes: ['ubahn', 'sbahn'],
      mrXTickets: { ubahn: 5, sbahn: 4, tram: 0, bus: 0, black: 4 },
      detectiveTickets: { ubahn: 8, sbahn: 7, tram: 0, bus: 0 },
      gpsSharingEnabled: true,
      captureRadiusMeters: 100,
    },
  },
};
