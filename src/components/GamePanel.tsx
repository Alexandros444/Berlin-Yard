import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Eye,
  EyeOff,
  Flag,
  Lock,
  MapPin,
  MessageSquare,
  Navigation,
  RotateCcw,
  Send,
  ShieldAlert,
  Ticket,
  Users,
} from 'lucide-react';
import type {
  ChatChannel,
  ChatMessage,
  GameRoom,
  MrXSecretLogEntry,
  MrXSecretState,
  PublicLogEntry,
  RoomPlayer,
  TicketType,
} from '../types/game';
import {
  findNearestStation,
  MODE_META,
  type ReachableMoveOption,
  STATION_BY_ID,
} from '../utils/transitGraph';

export type SidebarTab = 'move' | 'log' | 'comms' | 'players';

const VOUCHER_META: Record<TicketType, { label: string; short: string; color: string }> = {
  ubahn: { label: 'U-Bahn', short: 'U', color: '#1B4982' },
  sbahn: { label: 'S-Bahn', short: 'S', color: '#1D5E3C' },
  tram: { label: 'Tram', short: 'T', color: '#A32A22' },
  bus: { label: 'Bus', short: 'B', color: '#B87A14' },
  black: { label: 'Black Ticket', short: 'X', color: '#231B14' },
};

interface GamePanelProps {
  room: GameRoom;
  players: RoomPlayer[];
  myPlayer: RoomPlayer;
  mrXSecret: MrXSecretState | null;
  mrXLog: MrXSecretLogEntry[];
  publicLog: PublicLogEntry[];
  messages: ChatMessage[];
  reachableMoves: Record<string, ReachableMoveOption>;
  selectedStationId: string | null;
  onSelectStation: (stationId: string | null) => void;
  onFocusCoords: (lat: number, lng: number, zoom?: number) => void;
  onMrXMove: (stationId: string, ticket: TicketType, lineName: string) => Promise<void>;
  onDetectiveMove: (stationId: string | null, ticket: TicketType | null) => Promise<void>;
  onReleaseHeadStart: () => Promise<void>;
  onSurrenderMrX: () => Promise<void>;
  onSendMessage: (channel: ChatChannel, text: string) => Promise<void>;
  onToggleGps: () => void;
  gpsEnabled: boolean;
  gpsError: string | null;
  liveCoords: { lat: number; lng: number } | null;
  onResetToLobby: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
}

export const GamePanel: React.FC<GamePanelProps> = ({
  room,
  players,
  myPlayer,
  mrXSecret,
  mrXLog,
  publicLog,
  messages,
  reachableMoves,
  selectedStationId,
  onSelectStation,
  onFocusCoords,
  onMrXMove,
  onDetectiveMove,
  onReleaseHeadStart,
  onSurrenderMrX,
  onSendMessage,
  onToggleGps,
  gpsEnabled,
  gpsError,
  liveCoords,
  onResetToLobby,
  onLeaveRoom,
  activeTab,
  onTabChange,
}) => {
  const isMrX = myPlayer.role === 'mrx';
  const isHost = room.hostUid === myPlayer.uid;
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [chatChannel, setChatChannel] = useState<ChatChannel>('all');
  const [chatInput, setChatInput] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (room.status !== 'headstart' || room.headStartEndsAtMs <= 0) {
      setSecondsLeft(0);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((room.headStartEndsAtMs - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [room.status, room.headStartEndsAtMs]);

  const headStartTimerActive = room.status === 'headstart' && secondsLeft > 0;
  const canMrXMove =
    room.status !== 'finished' && isMrX && room.activeSide === 'mrx' && Boolean(mrXSecret);
  const canDetectiveMove =
    room.status === 'playing' &&
    !isMrX &&
    myPlayer.role === 'detective' &&
    room.activeSide === 'detectives' &&
    !myPlayer.movedThisTurn;

  const myStationId = isMrX ? mrXSecret?.stationId || '' : myPlayer.stationId;
  const myStation = myStationId ? STATION_BY_ID[myStationId] : null;
  const reachableList = useMemo(() => Object.values(reachableMoves), [reachableMoves]);

  const orderedReachable = useMemo(() => {
    if (!selectedStationId || !reachableMoves[selectedStationId]) return reachableList;
    return [
      reachableMoves[selectedStationId],
      ...reachableList.filter((r) => r.station.id !== selectedStationId),
    ];
  }, [reachableList, reachableMoves, selectedStationId]);

  const nearestRealStation = useMemo(() => {
    if (!liveCoords) return null;
    return findNearestStation(liveCoords.lat, liveCoords.lng, room.config.enabledModes);
  }, [liveCoords, room.config.enabledModes]);

  const mrXPlayer = players.find((p) => p.role === 'mrx');
  const detectives = players.filter((p) => p.role === 'detective');

  const filteredMessages = useMemo(
    () =>
      messages.filter((m) =>
        chatChannel === 'all' ? m.channel === 'all' : m.channel === 'detectives'
      ),
    [messages, chatChannel]
  );

  const nextRevealTurn = useMemo(
    () => room.config.revealTurns.find((t) => t >= room.currentTurn) ?? null,
    [room.config.revealTurns, room.currentTurn]
  );

  const handleMoveClick = async (
    stationId: string,
    ticket: TicketType,
    lineName: string
  ) => {
    setActionError(null);
    setBusy(true);
    try {
      if (isMrX) {
        await onMrXMove(stationId, ticket, lineName);
      } else {
        await onDetectiveMove(stationId, ticket);
      }
      const st = STATION_BY_ID[stationId];
      if (st) onFocusCoords(st.lat, st.lng);
      onSelectStation(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Move failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSkipTurn = async () => {
    setActionError(null);
    setBusy(true);
    try {
      await onDetectiveMove(null, null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to pass turn.');
    } finally {
      setBusy(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const text = chatInput;
    setChatInput('');
    try {
      await onSendMessage(isMrX ? 'all' : chatChannel, text);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Message failed.');
    }
  };

  return (
    <div className="flex flex-col h-full parchment-surface">
      {/* Desktop Segmented Navigation */}
      <div className="hidden lg:grid grid-cols-4 gap-1 p-1.5 bg-[#E6D4AA] border-b border-[#B69659] shrink-0">
        {(
          [
            { id: 'move', label: 'Move', icon: Ticket },
            { id: 'log', label: 'Vouchers', icon: Eye },
            { id: 'comms', label: 'Comms', icon: MessageSquare },
            { id: 'players', label: 'Team', icon: Users },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`min-h-[40px] px-2 py-1.5 rounded text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                active
                  ? 'bg-[#231B14] text-[#FDE68A] shadow-xs'
                  : 'text-[#4A3724] hover:bg-[#EFE1BF]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Match Outcome Banner */}
      {room.status === 'finished' && (
        <div className="p-4 bg-[#231B14] text-[#FAF3E1] border-b border-[#B69659] shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-amber-400">
                Match Complete · {room.winner === 'mrx' ? 'Mr. X Escaped' : 'Detectives Won'}
              </p>
              <p className="text-sm font-medium mt-0.5">{room.winReason}</p>
            </div>
            {isHost && (
              <button
                type="button"
                onClick={onResetToLobby}
                className="min-h-[40px] px-3 py-1.5 rounded bg-[#D97706] text-[#231B14] text-xs font-bold hover:bg-amber-500 shrink-0"
              >
                Play Again
              </button>
            )}
          </div>
        </div>
      )}

      {/* Head Start Banner */}
      {room.status === 'headstart' && (
        <div className="px-4 py-3 bg-[#F6E2AC] border-b border-[#C99B3B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Clock className="w-4 h-4 text-[#92400E] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#231B14]">
                Mr. X Head Start · Turn {room.currentTurn}/{room.config.headStartMoves || 1}
              </p>
              <p className="text-xs text-[#6B4414] font-mono-nums">
                {headStartTimerActive
                  ? `Detectives unlock in ${Math.floor(secondsLeft / 60)}:${String(
                      secondsLeft % 60
                    ).padStart(2, '0')}`
                  : 'Awaiting Mr. X opening move'}
              </p>
            </div>
          </div>
          {(isHost || isMrX) && (
            <button
              type="button"
              onClick={onReleaseHeadStart}
              className="min-h-[36px] px-3 py-1 rounded bg-[#231B14] text-[#FDE68A] text-xs font-semibold hover:bg-[#35291E] shrink-0"
            >
              Unlock Now
            </button>
          )}
        </div>
      )}

      {actionError && (
        <div className="mx-4 mt-3 p-3 rounded-lg bg-red-900/10 border border-red-800/30 text-xs text-red-900 shrink-0">
          {actionError}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {activeTab === 'move' && (
          <>
            {/* Current Station & Turn Card */}
            <div className="oil-lamp-card rounded-xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-[#6B5434] font-mono-nums">
                    Turn {room.currentTurn} of {room.config.totalTurns}
                    {nextRevealTurn ? ` · Reveal T${nextRevealTurn}` : ''}
                  </p>
                  <h3 className="text-lg font-bold font-display text-[#231B14] mt-0.5">
                    {myStation ? myStation.name : 'Assigning position...'}
                  </h3>
                </div>
                <span className="text-xs font-semibold text-[#92400E]">
                  {isMrX ? 'Mr. X (Secret)' : 'Detective'}
                </span>
              </div>

              <div className="pt-2 border-t border-[#DFCFA9] text-xs font-medium text-[#4A3724]">
                {room.status === 'finished'
                  ? 'Game over'
                  : room.activeSide === 'mrx'
                  ? isMrX
                    ? 'Your turn — choose a connected station'
                    : 'Mr. X is making a move...'
                  : isMrX
                  ? 'Detectives are moving...'
                  : myPlayer.movedThisTurn
                  ? 'Move recorded — awaiting teammates'
                  : room.status === 'headstart'
                  ? 'Head start active — standby'
                  : 'Your turn — choose a connected station'}
              </div>

              {room.lastMrXTicket && (
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#FFF9EB] border border-[#C9B282] text-xs">
                  <span className="text-[#6B5434]">Latest Mr. X Voucher:</span>
                  <span
                    className="font-bold text-white px-2 py-0.5 rounded"
                    style={{ backgroundColor: VOUCHER_META[room.lastMrXTicket].color }}
                  >
                    {VOUCHER_META[room.lastMrXTicket].label}
                  </span>
                </div>
              )}
            </div>

            {/* My Vouchers */}
            <div>
              <p className="text-xs font-semibold text-[#5C4936] mb-2">Your Travel Vouchers</p>
              <div className={`grid gap-2 ${isMrX ? 'grid-cols-3 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-4'}`}>
                {(['ubahn', 'sbahn', 'tram', 'bus', ...(isMrX ? ['black'] : [])] as TicketType[]).map(
                  (t) => (
                    <div
                      key={t}
                      className="p-2.5 rounded-lg border border-[#C9B282] bg-[#FFF9EB] text-center"
                    >
                      <p
                        className="text-[11px] font-bold"
                        style={{ color: VOUCHER_META[t].color }}
                      >
                        {VOUCHER_META[t].label}
                      </p>
                      <p className="text-lg font-bold font-mono-nums text-[#231B14] mt-0.5">
                        {myPlayer.tickets[t] ?? 0}
                      </p>
                    </div>
                  )
                )}
              </div>
            </div>

            {/* Live GPS Location Sharing */}
            {room.config.gpsSharingEnabled && (
              <div className="p-3.5 rounded-xl border border-[#C9B282] bg-[#FFF9EB] space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#231B14] flex items-center gap-1.5">
                      <Navigation className="w-3.5 h-3.5 text-[#92400E]" />
                      <span>Live GPS Location Sharing</span>
                    </p>
                    <p className="text-[11px] text-[#6B5434] mt-0.5">
                      {isMrX
                        ? 'Private to you only. Used for proximity checks.'
                        : 'Visible to crew on the Berlin chart.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleGps}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 ${
                      gpsEnabled
                        ? 'bg-[#1D5E3C] text-white hover:bg-[#174B30]'
                        : 'bg-[#231B14] text-[#FDE68A] hover:bg-[#35291E]'
                    }`}
                  >
                    {gpsEnabled ? 'Sharing On' : 'Share GPS'}
                  </button>
                </div>

                {gpsError && <p className="text-xs text-red-800">{gpsError}</p>}

                {gpsEnabled && nearestRealStation && (
                  <p className="text-xs text-[#5C4936] font-mono-nums pt-1 border-t border-[#E6D4AA]">
                    Nearest stop: {nearestRealStation.station.name} ({nearestRealStation.distanceMeters}m)
                  </p>
                )}
              </div>
            )}

            {/* Reachable Stations */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-[#5C4936]">
                  Connected Stations ({orderedReachable.length})
                </p>
                {canDetectiveMove && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSkipTurn}
                    className="text-xs font-semibold text-[#4A3724] hover:text-[#231B14] underline"
                  >
                    Hold Position
                  </button>
                )}
              </div>

              {orderedReachable.length === 0 ? (
                <div className="p-4 rounded-lg border border-[#C9B282] bg-[#FFF9EB] text-xs text-[#6B5434]">
                  No reachable stations with remaining vouchers.
                </div>
              ) : (
                <div className="space-y-2">
                  {orderedReachable.map((opt) => {
                    const isSelected = selectedStationId === opt.station.id;
                    const canMoveHere = canMrXMove || canDetectiveMove;
                    return (
                      <div
                        key={opt.station.id}
                        className={`p-3 rounded-lg border transition-colors ${
                          isSelected
                            ? 'border-[#B45309] bg-[#F9ECC8]'
                            : 'border-[#C9B282] bg-[#FFF9EB]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectStation(opt.station.id);
                              onFocusCoords(opt.station.lat, opt.station.lng, 14);
                            }}
                            className="text-left min-w-0 flex-1"
                          >
                            <p className="text-sm font-semibold text-[#231B14] truncate">
                              {opt.station.name}
                            </p>
                            <p className="text-xs text-[#6B5434] truncate">
                              {opt.via.map((v) => v.lines.join(', ')).join(' · ')}
                            </p>
                          </button>
                          <MapPin className="w-4 h-4 text-[#8C734B] shrink-0" />
                        </div>

                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {opt.via.map((v, idx) => (
                            <button
                              key={`${v.ticketType}-${v.mode}-${idx}`}
                              type="button"
                              disabled={busy || !canMoveHere}
                              onClick={() =>
                                handleMoveClick(
                                  opt.station.id,
                                  v.ticketType,
                                  v.lines.join('/')
                                )
                              }
                              className="min-h-[40px] px-3 py-1.5 rounded text-white text-xs font-semibold disabled:opacity-40 transition-opacity flex items-center gap-1.5"
                              style={{ backgroundColor: VOUCHER_META[v.ticketType].color }}
                            >
                              <span>
                                {v.ticketType === 'black'
                                  ? `Black (${MODE_META[v.mode].short})`
                                  : VOUCHER_META[v.ticketType].label}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {isMrX && room.status !== 'finished' && (
              <button
                type="button"
                disabled={busy}
                onClick={onSurrenderMrX}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-red-800/40 text-red-900 hover:bg-red-900/10 text-xs font-semibold flex items-center justify-center gap-2"
              >
                <Flag className="w-4 h-4" />
                <span>Report Mr. X Caught</span>
              </button>
            )}
          </>
        )}

        {activeTab === 'log' && (
          <div className="space-y-5">
            {isMrX && (
              <section className="p-4 rounded-xl bg-[#231B14] text-[#FAF3E1] brass-frame space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <EyeOff className="w-4 h-4 text-amber-400" />
                    <h3 className="text-sm font-bold font-display">Mr. X Secret Ledger</h3>
                  </div>
                  <span className="text-xs text-[#BFA97E]">Private</span>
                </div>

                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {mrXLog.length === 0 ? (
                    <p className="text-xs text-[#BFA97E]">No moves recorded yet.</p>
                  ) : (
                    mrXLog.map((entry) => (
                      <div
                        key={entry.id}
                        className="p-2.5 rounded-lg bg-[#2E241B] border border-[#5C4936] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#FAF3E1] truncate">
                            T{entry.turn} · {entry.toStationName}
                          </p>
                          <p className="text-[#C9B282] truncate">
                            {entry.fromStationName
                              ? `From ${entry.fromStationName} (${entry.lineName})`
                              : 'Opening position'}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-semibold text-amber-400">
                            {entry.ticketType === 'start'
                              ? 'Start'
                              : VOUCHER_META[entry.ticketType].label}
                          </span>
                          {entry.revealed && (
                            <p className="text-[10px] text-emerald-400">Revealed</p>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            )}

            <section>
              <h3 className="text-sm font-bold font-display text-[#231B14] mb-2">
                Mr. X Used Vouchers (Public)
              </h3>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                {Array.from({ length: room.config.totalTurns }, (_, i) => i + 1).map((turn) => {
                  const mrXMove = publicLog.find(
                    (e) => e.actorRole === 'mrx' && e.turn === turn
                  );
                  const isRevealTurn = room.config.revealTurns.includes(turn);
                  return (
                    <button
                      key={turn}
                      type="button"
                      onClick={() => {
                        if (mrXMove?.isReveal && mrXMove.lat !== 0) {
                          onFocusCoords(mrXMove.lat, mrXMove.lng, 14);
                        }
                      }}
                      className={`p-2 rounded-lg border text-center min-h-[54px] flex flex-col items-center justify-center ${
                        mrXMove
                          ? 'text-white border-transparent'
                          : isRevealTurn
                          ? 'border-[#B45309] bg-[#F8E4AE] text-[#78350F]'
                          : 'border-[#C9B282] bg-[#FFF9EB] text-[#8C734B]'
                      }`}
                      style={
                        mrXMove && mrXMove.ticketType !== 'start'
                          ? { backgroundColor: VOUCHER_META[mrXMove.ticketType].color }
                          : undefined
                      }
                    >
                      <span className="text-[10px] font-mono-nums opacity-85">
                        T{turn}{isRevealTurn ? '*' : ''}
                      </span>
                      <span className="text-xs font-bold mt-0.5">
                        {mrXMove && mrXMove.ticketType !== 'start'
                          ? VOUCHER_META[mrXMove.ticketType].short
                          : '—'}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#6B5434] mt-1.5">
                * Asterisk turns reveal Mr. X’s station on the chart.
              </p>
            </section>

            <section>
              <h3 className="text-sm font-bold font-display text-[#231B14] mb-2">
                Public Transit Feed
              </h3>
              <div className="divide-y divide-[#DFCFA9] border border-[#C9B282] rounded-lg bg-[#FFF9EB]">
                {publicLog.length === 0 ? (
                  <p className="p-4 text-xs text-[#6B5434]">No moves logged yet.</p>
                ) : (
                  publicLog.map((entry) => (
                    <div key={entry.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#231B14] truncate">
                          T{entry.turn} · {entry.actorName}
                        </p>
                        <p className="text-[#6B5434] truncate">
                          {entry.isReveal && entry.stationName
                            ? `Station: ${entry.stationName}`
                            : 'Station hidden'}
                        </p>
                      </div>
                      <span
                        className="px-2 py-0.5 rounded text-white font-semibold shrink-0"
                        style={{
                          backgroundColor:
                            entry.ticketType === 'start'
                              ? '#6B5434'
                              : VOUCHER_META[entry.ticketType].color,
                        }}
                      >
                        {entry.ticketType === 'start'
                          ? 'Start'
                          : VOUCHER_META[entry.ticketType].label}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'comms' && (
          <div className="flex flex-col h-full min-h-[380px]">
            {!isMrX && (
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#E6D4AA] border border-[#B69659] rounded-lg mb-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setChatChannel('all')}
                  className={`min-h-[38px] rounded text-xs font-semibold transition-colors ${
                    chatChannel === 'all'
                      ? 'bg-[#231B14] text-[#FDE68A]'
                      : 'text-[#4A3724]'
                  }`}
                >
                  All Players
                </button>
                <button
                  type="button"
                  onClick={() => setChatChannel('detectives')}
                  className={`min-h-[38px] rounded text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                    chatChannel === 'detectives'
                      ? 'bg-[#231B14] text-[#FDE68A]'
                      : 'text-[#4A3724]'
                  }`}
                >
                  <Lock className="w-3 h-3 text-amber-500" />
                  <span>Detectives Telegraph</span>
                </button>
              </div>
            )}

            {isMrX && (
              <div className="px-3 py-2 rounded-lg bg-[#EFE1BF] border border-[#C9B282] text-xs text-[#5C4936] mb-3 shrink-0">
                All Players Dispatch (Detectives’ private line is sealed).
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 mb-3">
              {filteredMessages.length === 0 ? (
                <p className="text-xs text-[#8C734B] text-center py-8">
                  No dispatches yet. Coordinate moves here.
                </p>
              ) : (
                filteredMessages.map((msg) => {
                  const mine = msg.senderUid === myPlayer.uid;
                  return (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-lg text-xs border ${
                        mine
                          ? 'bg-[#231B14] text-[#FAF3E1] border-[#231B14] ml-6'
                          : 'bg-[#FFF9EB] text-[#231B14] border-[#C9B282] mr-6'
                      }`}
                    >
                      <p className={`font-semibold mb-0.5 ${mine ? 'text-amber-400' : 'text-[#6B5434]'}`}>
                        {msg.senderName} · {msg.senderRole === 'mrx' ? 'Mr. X' : 'Detective'}
                      </p>
                      <p className="leading-relaxed break-words">{msg.text}</p>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handleSend} className="flex items-center gap-2 shrink-0 pt-2 border-t border-[#D6C297]">
              <input
                type="text"
                maxLength={500}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={
                  !isMrX && chatChannel === 'detectives'
                    ? 'Telegraph Detectives only...'
                    : 'Dispatch to all players...'
                }
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-lg bg-[#FFF9EB] border border-[#B69659] text-sm text-[#231B14] focus:outline-none focus:border-[#231B14]"
              />
              <button
                type="submit"
                disabled={!chatInput.trim()}
                aria-label="Send dispatch"
                className="min-h-[44px] min-w-[44px] px-4 rounded-lg bg-[#231B14] text-[#FDE68A] hover:bg-[#35291E] disabled:opacity-45 flex items-center justify-center"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

        {activeTab === 'players' && (
          <div className="space-y-5">
            {mrXPlayer && (
              <div className="p-4 rounded-xl bg-[#231B14] text-[#FAF3E1] brass-frame space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold font-display">{mrXPlayer.displayName} · Mr. X</p>
                  <span className="text-xs text-amber-400 font-mono-nums">
                    {room.revealedMrX ? `Last seen T${room.revealedMrX.turn}` : 'Unrevealed'}
                  </span>
                </div>
                <p className="text-xs text-[#D6C297] font-mono-nums">
                  U: {mrXPlayer.tickets.ubahn} · S: {mrXPlayer.tickets.sbahn} · T:{' '}
                  {mrXPlayer.tickets.tram} · B: {mrXPlayer.tickets.bus ?? 0} · Black:{' '}
                  {mrXPlayer.tickets.black}
                </p>
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#5C4936]">
                Detectives ({detectives.length})
              </h3>
              {detectives.map((det) => (
                <div
                  key={det.uid}
                  className="p-3.5 rounded-lg border border-[#C9B282] bg-[#FFF9EB] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: det.color }}
                      />
                      <span className="text-sm font-semibold text-[#231B14] truncate">
                        {det.displayName}
                      </span>
                    </div>
                    <span className="text-xs font-medium text-[#6B5434]">
                      {det.movedThisTurn ? 'Moved' : 'Ready'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#5C4936]">
                    <button
                      type="button"
                      onClick={() => {
                        const st = det.stationId ? STATION_BY_ID[det.stationId] : null;
                        if (st) onFocusCoords(st.lat, st.lng, 14);
                      }}
                      className="text-left hover:underline truncate"
                    >
                      {det.stationName || 'Starting...'}
                    </button>
                    <span className="font-mono-nums shrink-0">
                      U:{det.tickets.ubahn} S:{det.tickets.sbahn} T:{det.tickets.tram} B:{det.tickets.bus ?? 0}
                    </span>
                  </div>
                  {det.gpsConsent && det.lat !== 0 && (
                    <p className="text-[11px] text-[#1D5E3C] font-medium">Live GPS active</p>
                  )}
                </div>
              ))}
            </div>

            <div className="p-4 rounded-lg bg-[#EFE1BF] border border-[#C9B282] text-xs text-[#4A3724] space-y-1">
              <p className="font-bold font-display text-[#231B14]">Active Match Rules</p>
              <p>
                Turns: {room.config.totalTurns} · Head start: {room.config.headStartMoves} moves /{' '}
                {room.config.headStartSeconds}s
              </p>
              <p>Reveal turns: {room.config.revealTurns.join(', ') || 'None'}</p>
              <p>Capture radius: {room.config.captureRadiusMeters}m</p>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              {isHost && (
                <button
                  type="button"
                  onClick={onResetToLobby}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-[#B69659] bg-[#FFF9EB] text-[#231B14] hover:bg-[#EFE1BF] text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset Match to Lobby</span>
                </button>
              )}
              <button
                type="button"
                onClick={onLeaveRoom}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-[#C9B282] text-[#6B5434] hover:bg-[#EFE1BF] text-xs font-medium flex items-center justify-center gap-2"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Leave Room</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
