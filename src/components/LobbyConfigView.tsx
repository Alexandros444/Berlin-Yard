import React, { useState } from 'react';
import {
  Bus,
  Check,
  Copy,
  EyeOff,
  KeyRound,
  Play,
  Plus,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  TrainFront,
  UserCheck,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  DEFAULT_ROOM_CONFIG,
  RULE_PRESETS,
  type GameRoom,
  type PlayerRole,
  type RoomConfig,
  type RoomPlayer,
  type TransitMode,
  type UserRoomBookmark,
} from '../types/game';
import { MODE_META } from '../utils/transitGraph';
import { BrassGear, OilLampIcon } from './BrassGear';

interface HomeHubProps {
  user: User | null;
  bookmarks: UserRoomBookmark[];
  onCallsignSignIn: (callsign: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onCreateRoom: (name: string, config: RoomConfig) => Promise<void>;
  onJoinRoom: (code: string) => Promise<void>;
  authError: string | null;
}

export const HomeHub: React.FC<HomeHubProps> = ({
  user,
  bookmarks,
  onCallsignSignIn,
  onGoogleSignIn,
  onCreateRoom,
  onJoinRoom,
  authError,
}) => {
  const [callsign, setCallsign] = useState('');
  const [roomName, setRoomName] = useState('Berlin Steam & Lamp Hunt');
  const [joinCode, setJoinCode] = useState('');
  const [presetKey, setPresetKey] = useState<string>('classic');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCallsignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onCallsignSignIn(callsign);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to enter dispatch.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const cfg = RULE_PRESETS[presetKey]?.config || DEFAULT_ROOM_CONFIG;
      await onCreateRoom(roomName, cfg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onJoinRoom(joinCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join room.');
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-[calc(100dvh-64px)] parchment-surface flex items-center justify-center p-4 sm:p-8 relative overflow-hidden">
        {/* Background Clockwork Gears */}
        <div className="pointer-events-none absolute -top-16 -right-16 opacity-15">
          <BrassGear className="w-64 h-64 text-[#785B2D]" teeth={16} spin />
        </div>
        <div className="pointer-events-none absolute -bottom-20 -left-14 opacity-15">
          <BrassGear className="w-56 h-56 text-[#785B2D]" teeth={12} spin />
        </div>

        <div className="max-w-5xl w-full grid lg:grid-cols-12 gap-6 items-stretch relative z-10">
          <div className="lg:col-span-7 oil-lamp-card rounded-xl p-6 sm:p-10 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2.5 text-xs font-medium text-[#6B5434] mb-3">
                <OilLampIcon className="w-5 h-5" />
                <span>Berlin Cartography · Anno 1860 Dispatch · Mobile & Desktop</span>
              </div>
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#231B14] text-balance leading-[1.1]">
                The Pursuit Across Illustrated Berlin.
              </h1>
              <p className="mt-4 text-base text-[#4A3724] leading-relaxed max-w-xl">
                By oil lamp and brass telegraph, track Mr. X across an engraved 1860 map of
                Berlin’s U-Bahn, S-Bahn, and Tram lines with configurable rules and live crew
                coordinates.
              </p>

              <div className="mt-8 grid sm:grid-cols-3 gap-4 pt-6 border-t border-[#D6C297]">
                <div>
                  <p className="text-sm font-bold font-display text-[#231B14]">Hand-Drawn Chart</p>
                  <p className="text-xs text-[#6B5434] mt-1">
                    Illustrated Spree, Landmarks, and 677 Berlin transit stops.
                  </p>
                </div>
                <div>
                  <p className="text-sm font-bold font-display text-[#231B14]">Secret Ledger</p>
                  <p className="text-xs text-[#6B5434] mt-1">
                    Mr. X head-start timer, hidden log, and Black Tickets.
                  </p>
                </div>
                <div>
                  <p className="text-sm font-bold font-display text-[#231B14]">Zero-Friction Entry</p>
                  <p className="text-xs text-[#6B5434] mt-1">
                    Sign in with just a callsign and reconnect automatically.
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={handleCallsignSubmit} className="mt-8 pt-6 border-t border-[#D6C297] space-y-3">
              {(error || authError) && (
                <div className="p-3 rounded-lg bg-red-900/10 border border-red-800/30 text-xs text-red-900">
                  {error || authError}
                </div>
              )}

              <label className="block text-xs font-semibold text-[#4A3724]">
                Enter Your Inspector or Agent Callsign (No Google account required)
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={callsign}
                  onChange={(e) => setCallsign(e.target.value)}
                  placeholder="e.g. Inspector Kleist"
                  className="flex-1 min-h-[48px] px-4 py-2.5 rounded-lg bg-[#FFF9EB] border border-[#B69659] text-sm text-[#231B14] placeholder:text-[#8C734B] focus:outline-none focus:border-[#231B14]"
                />
                <button
                  type="submit"
                  disabled={busy || !callsign.trim()}
                  className="min-h-[48px] px-6 py-3 rounded-lg bg-[#231B14] text-[#FDE68A] text-sm font-semibold hover:bg-[#35291E] disabled:opacity-50 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{busy ? 'Entering...' : 'Enter Dispatch'}</span>
                </button>
              </div>

              <div className="pt-1 flex items-center justify-between text-xs text-[#6B5434]">
                <span>Session saved automatically on this device.</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onGoogleSignIn}
                  className="font-semibold text-[#231B14] underline hover:text-[#92400E]"
                >
                  Or sign in with Google
                </button>
              </div>
            </form>
          </div>

          <div className="lg:col-span-5 bg-[#231B14] text-[#F6ECD4] brass-frame rounded-xl p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden">
            <div className="pointer-events-none absolute -bottom-10 -right-10 opacity-15">
              <BrassGear className="w-40 h-40 text-amber-300" teeth={10} spin />
            </div>

            <div className="relative z-10">
              <p className="text-xs font-medium text-amber-400 mb-2">Transit Voucher Ledger</p>
              <h2 className="text-2xl font-bold font-display tracking-tight text-[#FAF3E1]">
                Every journey leaves a brass punch-card.
              </h2>
              <div className="mt-6 space-y-3">
                {[
                  { label: 'U-Bahn', desc: 'Subterranean Prussian blue line network', color: '#1B4982' },
                  { label: 'S-Bahn', desc: 'Elevated viridian iron ring & corridors', color: '#1D5E3C' },
                  { label: 'Tram', desc: 'Street-level vermilion rail lines', color: '#A32A22' },
                  { label: 'Bus', desc: 'City omnibus & MetroBus corridors', color: '#B87A14' },
                  { label: 'Black Ticket', desc: 'Mr. X shrouded passage concealing transit mode', color: '#3E2F20' },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center gap-3 p-3 rounded-lg bg-[#2E241B] border border-[#5C4936]"
                  >
                    <span
                      className="w-8 h-8 rounded flex items-center justify-center text-xs font-bold text-[#FAF3E1] shrink-0 border border-amber-200/20"
                      style={{ backgroundColor: item.color }}
                    >
                      {item.label[0]}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#FAF3E1]">{item.label}</p>
                      <p className="text-xs text-[#D6C297] truncate">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-xs text-[#BFA97E] mt-6 relative z-10">
              Location sharing requires explicit player consent and can be toggled off anytime.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100dvh-64px)] parchment-surface p-4 sm:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {(error || authError) && (
          <div className="p-4 rounded-xl bg-red-900/10 border border-red-800/30 text-sm text-red-900">
            {error || authError}
          </div>
        )}

        {bookmarks.length > 0 && (
          <section className="oil-lamp-card rounded-xl p-5 sm:p-6">
            <h2 className="text-base font-bold font-display text-[#231B14] mb-3">
              Reconnect to Recent Matches
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {bookmarks.map((bm) => (
                <button
                  key={bm.roomId}
                  type="button"
                  disabled={busy}
                  onClick={() => onJoinRoom(bm.roomId)}
                  className="text-left p-4 rounded-lg bg-[#FFF9EB] border border-[#C9B282] hover:border-[#231B14] transition-colors flex items-center justify-between gap-3 min-h-[56px]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#231B14] truncate">{bm.roomName}</p>
                    <p className="text-xs text-[#6B5434] mt-0.5 font-mono-nums">
                      {bm.roomId} · {bm.role === 'mrx' ? 'Mr. X' : 'Detective'}
                    </p>
                  </div>
                  <RotateCcw className="w-4 h-4 text-[#785B2D] shrink-0" />
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="grid md:grid-cols-2 gap-6 items-stretch">
          <form
            onSubmit={handleCreate}
            className="oil-lamp-card rounded-xl p-6 flex flex-col justify-between"
          >
            <div>
              <h2 className="text-xl font-bold font-display text-[#231B14]">Create New Berlin Ledger</h2>
              <p className="text-xs text-[#6B5434] mt-1">
                Open a room, calibrate gears and rules, and share the dispatch code.
              </p>

              <div className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4A3724] mb-1.5">
                    Match Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-[#FFF9EB] border border-[#B69659] text-sm text-[#231B14] focus:outline-none focus:border-[#231B14]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4A3724] mb-1.5">
                    Rule Preset (Configurable in Lobby)
                  </label>
                  <div className="space-y-2">
                    {Object.entries(RULE_PRESETS).map(([key, preset]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setPresetKey(key)}
                        className={`w-full text-left p-3 rounded-lg border transition-colors min-h-[44px] ${
                          presetKey === key
                            ? 'border-[#231B14] bg-[#F2E3BE]'
                            : 'border-[#D6C297] bg-[#FFF9EB] hover:bg-[#F5E9CB]'
                        }`}
                      >
                        <p className="text-sm font-semibold text-[#231B14]">{preset.label}</p>
                        <p className="text-xs text-[#6B5434] mt-0.5">{preset.summary}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="mt-6 w-full min-h-[48px] px-5 py-3 rounded-lg bg-[#231B14] text-[#FDE68A] text-sm font-semibold hover:bg-[#35291E] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Create Room</span>
            </button>
          </form>

          <form
            onSubmit={handleJoin}
            className="oil-lamp-card rounded-xl p-6 flex flex-col justify-between"
          >
            <div>
              <h2 className="text-xl font-bold font-display text-[#231B14]">Join Existing Match</h2>
              <p className="text-xs text-[#6B5434] mt-1">
                Enter the dispatch code from your host or reconnect after losing signal.
              </p>

              <div className="mt-5">
                <label className="block text-xs font-semibold text-[#4A3724] mb-1.5">
                  Dispatch Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={12}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="BER4K9X"
                  className="w-full min-h-[48px] px-4 py-3 rounded-lg bg-[#FFF9EB] border border-[#B69659] text-base font-mono-nums tracking-widest uppercase text-[#231B14] focus:outline-none focus:border-[#231B14]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || joinCode.trim().length < 4}
              className="mt-6 w-full min-h-[48px] px-5 py-3 rounded-lg bg-[#B45309] text-[#FFFBEB] text-sm font-bold hover:bg-[#92400E] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
            >
              <Users className="w-4 h-4" />
              <span>Join Room</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

interface LobbyViewProps {
  room: GameRoom;
  players: RoomPlayer[];
  currentUserUid: string;
  onSelectRole: (role: PlayerRole) => Promise<void>;
  onToggleReady: (ready: boolean) => Promise<void>;
  onUpdateConfig: (name: string, config: RoomConfig) => Promise<void>;
  onStartGame: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  room,
  players,
  currentUserUid,
  onSelectRole,
  onToggleReady,
  onUpdateConfig,
  onStartGame,
  onLeaveRoom,
}) => {
  const isHost = room.hostUid === currentUserUid;
  const myPlayer = players.find((p) => p.uid === currentUserUid);
  const [draftConfig, setDraftConfig] = useState<RoomConfig>(() => ({
    ...room.config,
    mrXTickets: { ...room.config.mrXTickets, bus: room.config.mrXTickets.bus ?? 0 },
    detectiveTickets: { ...room.config.detectiveTickets, bus: room.config.detectiveTickets.bus ?? 0 },
  }));
  const [draftName, setDraftName] = useState(room.name);
  const [copied, setCopied] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeConfig = isHost
    ? draftConfig
    : {
        ...room.config,
        mrXTickets: { ...room.config.mrXTickets, bus: room.config.mrXTickets.bus ?? 0 },
        detectiveTickets: { ...room.config.detectiveTickets, bus: room.config.detectiveTickets.bus ?? 0 },
      };
  const mrXTakenByOther = Boolean(room.mrXUid && room.mrXUid !== currentUserUid);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const applyPreset = (key: string) => {
    const preset = RULE_PRESETS[key];
    if (preset) setDraftConfig(preset.config);
  };

  const toggleRevealTurn = (turn: number) => {
    setDraftConfig((prev) => {
      const exists = prev.revealTurns.includes(turn);
      const next = exists
        ? prev.revealTurns.filter((t) => t !== turn)
        : [...prev.revealTurns, turn].sort((a, b) => a - b);
      return { ...prev, revealTurns: next.slice(0, 20) };
    });
  };

  const toggleEnabledMode = (mode: TransitMode) => {
    setDraftConfig((prev) => {
      const exists = prev.enabledModes.includes(mode);
      if (exists && prev.enabledModes.length <= 1) return prev;
      const next = exists
        ? prev.enabledModes.filter((m) => m !== mode)
        : [...prev.enabledModes, mode];
      return { ...prev, enabledModes: next };
    });
  };

  const handleSaveRules = async () => {
    setError(null);
    setSavingConfig(true);
    try {
      const clampedReveals = draftConfig.revealTurns.filter(
        (t) => t >= 1 && t <= draftConfig.totalTurns
      );
      await onUpdateConfig(draftName, { ...draftConfig, revealTurns: clampedReveals });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save rules.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleStart = async () => {
    setError(null);
    setStarting(true);
    try {
      if (isHost) {
        await handleSaveRules();
      }
      await onStartGame();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start game.');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="min-h-[calc(100dvh-64px)] parchment-surface p-4 sm:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Room Banner */}
        <div className="oil-lamp-card rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrassGear className="w-10 h-10 text-[#8C6D32] shrink-0" teeth={10} spin />
            <div>
              <p className="text-xs font-medium text-[#6B5434]">
                Dispatch Lobby · {players.length} {players.length === 1 ? 'Player' : 'Players'} Present
              </p>
              <h1 className="text-2xl font-bold font-display text-[#231B14] mt-0.5">{room.name}</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={copyCode}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#EFE1BF] hover:bg-[#E4D0A2] border border-[#B69659] text-[#231B14] text-sm font-mono-nums font-semibold flex items-center gap-2 transition-colors"
            >
              <span>Code: {room.id}</span>
              {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4 text-[#6B5434]" />}
            </button>

            <button
              type="button"
              onClick={onLeaveRoom}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-[#B69659] text-[#4A3724] hover:bg-[#EFE1BF] text-sm font-medium transition-colors"
            >
              Leave
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-900/10 border border-red-800/30 text-sm text-red-900">
            {error}
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left Column: Role Selection & Player Roster */}
          <div className="lg:col-span-5 space-y-6">
            <section className="oil-lamp-card rounded-xl p-5 sm:p-6">
              <h2 className="text-base font-bold font-display text-[#231B14] mb-1">
                Choose Your Role
              </h2>
              <p className="text-xs text-[#6B5434] mb-4">
                One player commands Mr. X with a secret travel log. All others pursue as Detectives.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={mrXTakenByOther}
                  onClick={() => onSelectRole('mrx')}
                  className={`p-4 rounded-lg border text-left transition-colors min-h-[84px] ${
                    myPlayer?.role === 'mrx'
                      ? 'bg-[#231B14] text-[#FAF3E1] border-[#231B14]'
                      : 'bg-[#FFF9EB] text-[#231B14] border-[#C9B282] hover:border-[#231B14] disabled:opacity-45'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <EyeOff className={`w-5 h-5 ${myPlayer?.role === 'mrx' ? 'text-amber-400' : 'text-[#6B5434]'}`} />
                    <span className="text-xs font-mono-nums opacity-75">1 Slot</span>
                  </div>
                  <p className="text-sm font-bold mt-2">Mr. X</p>
                  <p className={`text-xs mt-0.5 ${myPlayer?.role === 'mrx' ? 'text-[#D6C297]' : 'text-[#6B5434]'}`}>
                    {mrXTakenByOther ? 'Taken' : 'Secret route + Black Tickets'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectRole('detective')}
                  className={`p-4 rounded-lg border text-left transition-colors min-h-[84px] ${
                    myPlayer?.role === 'detective'
                      ? 'bg-[#B45309] text-[#FFFBEB] border-[#92400E]'
                      : 'bg-[#FFF9EB] text-[#231B14] border-[#C9B282] hover:border-[#231B14]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Radio className="w-5 h-5" />
                    <span className="text-xs font-mono-nums opacity-75">Team</span>
                  </div>
                  <p className="text-sm font-bold mt-2">Detective</p>
                  <p className={`text-xs mt-0.5 ${myPlayer?.role === 'detective' ? 'text-amber-100' : 'text-[#6B5434]'}`}>
                    Live team coordinates & radio
                  </p>
                </button>
              </div>

              {myPlayer && (
                <button
                  type="button"
                  onClick={() => onToggleReady(!myPlayer.isReady)}
                  className={`mt-4 w-full min-h-[44px] px-4 py-2.5 rounded-lg border text-sm font-semibold transition-colors flex items-center justify-center gap-2 ${
                    myPlayer.isReady
                      ? 'bg-emerald-900/10 border-emerald-800/40 text-emerald-900'
                      : 'bg-[#FFF9EB] border-[#C9B282] text-[#4A3724] hover:bg-[#F2E3BE]'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  <span>{myPlayer.isReady ? 'Ready for Dispatch' : 'Mark as Ready'}</span>
                </button>
              )}
            </section>

            <section className="oil-lamp-card rounded-xl p-5 sm:p-6">
              <h2 className="text-base font-bold font-display text-[#231B14] mb-3">
                Agents in Room
              </h2>
              <div className="divide-y divide-[#DFCFA9]">
                {players.map((p) => (
                  <div key={p.uid} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0 border border-[#231B14]/30"
                        style={{ backgroundColor: p.role === 'mrx' ? '#231B14' : p.color }}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#231B14] truncate">
                          {p.displayName} {p.uid === room.hostUid ? '· Host' : ''}
                        </p>
                        <p className="text-xs text-[#6B5434]">
                          {p.role === 'mrx' ? 'Mr. X' : p.role === 'detective' ? 'Detective' : 'Choosing'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        p.isReady ? 'text-emerald-800' : 'text-[#8C734B]'
                      }`}
                    >
                      {p.isReady ? 'Ready' : 'Waiting'}
                    </span>
                  </div>
                ))}
              </div>

              {isHost && (
                <button
                  type="button"
                  disabled={starting || !room.mrXUid}
                  onClick={handleStart}
                  className="mt-5 w-full min-h-[48px] px-5 py-3 rounded-lg bg-[#231B14] text-[#FDE68A] text-sm font-semibold hover:bg-[#35291E] disabled:opacity-45 transition-colors flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4 text-amber-400" />
                  <span>
                    {!room.mrXUid
                      ? 'Assign 1 Mr. X to Start'
                      : starting
                      ? 'Preparing Berlin Chart...'
                      : 'Start Game'}
                  </span>
                </button>
              )}
              {!isHost && (
                <p className="mt-4 text-xs text-[#6B5434] text-center">
                  Awaiting host signal to start the chase.
                </p>
              )}
            </section>
          </div>

          {/* Right Column: Configurable Rules Clockwork Panel */}
          <div className="lg:col-span-7 oil-lamp-card rounded-xl p-5 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#785B2D]" />
                <h2 className="text-base font-bold font-display text-[#231B14]">
                  Configurable Match Rules
                </h2>
              </div>
              {isHost && (
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={handleSaveRules}
                  className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[#EFE1BF] hover:bg-[#E4D0A2] border border-[#B69659] text-[#231B14] text-xs font-semibold transition-colors"
                >
                  {savingConfig ? 'Saving...' : 'Save Rules'}
                </button>
              )}
            </div>

            {isHost && (
              <div className="grid sm:grid-cols-3 gap-2">
                {Object.entries(RULE_PRESETS).map(([key, preset]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyPreset(key)}
                    className="p-2.5 rounded-lg bg-[#FFF9EB] border border-[#C9B282] hover:border-[#231B14] text-left transition-colors min-h-[44px]"
                  >
                    <p className="text-xs font-semibold text-[#231B14]">{preset.label}</p>
                  </button>
                ))}
              </div>
            )}

            {isHost && (
              <div>
                <label className="block text-xs font-semibold text-[#4A3724] mb-1.5">
                  Match Title
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFF9EB] border border-[#B69659] text-sm text-[#231B14] focus:outline-none focus:border-[#231B14]"
                />
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <NumberField
                label="Total Turns"
                value={activeConfig.totalTurns}
                min={6}
                max={36}
                disabled={!isHost}
                onChange={(val) => setDraftConfig((p) => ({ ...p, totalTurns: val }))}
              />
              <NumberField
                label="Mr. X Head-Start Moves"
                value={activeConfig.headStartMoves}
                min={0}
                max={5}
                disabled={!isHost}
                onChange={(val) => setDraftConfig((p) => ({ ...p, headStartMoves: val }))}
              />
              <NumberField
                label="Head-Start Timer (sec)"
                value={activeConfig.headStartSeconds}
                min={0}
                max={600}
                step={15}
                disabled={!isHost}
                onChange={(val) => setDraftConfig((p) => ({ ...p, headStartSeconds: val }))}
              />
              <NumberField
                label="GPS Capture Radius (m)"
                value={activeConfig.captureRadiusMeters}
                min={0}
                max={500}
                step={25}
                disabled={!isHost}
                onChange={(val) => setDraftConfig((p) => ({ ...p, captureRadiusMeters: val }))}
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-[#4A3724] mb-2">
                Active Berlin Transit Lines
              </p>
              <div className="flex flex-wrap gap-2">
                {(['ubahn', 'sbahn', 'tram', 'bus'] as TransitMode[]).map((mode) => {
                  const active = activeConfig.enabledModes.includes(mode);
                  const bg =
                    mode === 'ubahn'
                      ? '#1B4982'
                      : mode === 'sbahn'
                      ? '#1D5E3C'
                      : mode === 'tram'
                      ? '#A32A22'
                      : '#B87A14';
                  const Icon = mode === 'bus' ? Bus : TrainFront;
                  return (
                    <button
                      key={mode}
                      type="button"
                      disabled={!isHost}
                      onClick={() => toggleEnabledMode(mode)}
                      className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold border transition-colors flex items-center gap-2 ${
                        active
                          ? 'text-white border-transparent'
                          : 'bg-[#FFF9EB] text-[#6B5434] border-[#C9B282]'
                      }`}
                      style={active ? { backgroundColor: bg } : undefined}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{MODE_META[mode].label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-[#4A3724]">
                  Mr. X Reveal Turns ({activeConfig.revealTurns.length} selected)
                </p>
                <span className="text-xs text-[#6B5434] font-mono-nums">
                  {activeConfig.revealTurns.join(', ') || 'None'}
                </span>
              </div>
              <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5">
                {Array.from({ length: activeConfig.totalTurns }, (_, idx) => idx + 1).map((turn) => {
                  const selected = activeConfig.revealTurns.includes(turn);
                  return (
                    <button
                      key={turn}
                      type="button"
                      disabled={!isHost}
                      onClick={() => toggleRevealTurn(turn)}
                      className={`min-h-[38px] rounded text-xs font-mono-nums font-semibold transition-colors border ${
                        selected
                          ? 'bg-[#231B14] text-[#FDE68A] border-[#231B14]'
                          : 'bg-[#FFF9EB] text-[#5C4936] border-[#D6C297] hover:bg-[#EFE1BF]'
                      } disabled:cursor-default`}
                    >
                      T{turn}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-5 pt-2 border-t border-[#D6C297]">
              <div className="space-y-3">
                <p className="text-xs font-bold text-[#231B14]">Mr. X Starting Vouchers</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <NumberField
                    label="U-Bahn"
                    value={activeConfig.mrXTickets.ubahn}
                    min={0}
                    max={30}
                    disabled={!isHost}
                    onChange={(v) =>
                      setDraftConfig((p) => ({
                        ...p,
                        mrXTickets: { ...p.mrXTickets, ubahn: v },
                      }))
                    }
                  />
                  <NumberField
                    label="S-Bahn"
                    value={activeConfig.mrXTickets.sbahn}
                    min={0}
                    max={30}
                    disabled={!isHost}
                    onChange={(v) =>
                      setDraftConfig((p) => ({
                        ...p,
                        mrXTickets: { ...p.mrXTickets, sbahn: v },
                      }))
                    }
                  />
                  <NumberField
                    label="Tram"
                    value={activeConfig.mrXTickets.tram}
                    min={0}
                    max={30}
                    disabled={!isHost}
                    onChange={(v) =>
                      setDraftConfig((p) => ({
                        ...p,
                        mrXTickets: { ...p.mrXTickets, tram: v },
                      }))
                    }
                  />
                  <NumberField
                    label="Bus"
                    value={activeConfig.mrXTickets.bus}
                    min={0}
                    max={30}
                    disabled={!isHost}
                    onChange={(v) =>
                      setDraftConfig((p) => ({
                        ...p,
                        mrXTickets: { ...p.mrXTickets, bus: v },
                      }))
                    }
                  />
                  <NumberField
                    label="Black Ticket"
                    value={activeConfig.mrXTickets.black}
                    min={0}
                    max={15}
                    disabled={!isHost}
                    onChange={(v) =>
                      setDraftConfig((p) => ({
                        ...p,
                        mrXTickets: { ...p.mrXTickets, black: v },
                      }))
                    }
                  />
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-bold text-[#231B14]">Detective Starting Vouchers</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <NumberField
                    label="U-Bahn"
                    value={activeConfig.detectiveTickets.ubahn}
                    min={0}
                    max={30}
                    disabled={!isHost}
                    onChange={(v) =>
                      setDraftConfig((p) => ({
                        ...p,
                        detectiveTickets: { ...p.detectiveTickets, ubahn: v },
                      }))
                    }
                  />
                  <NumberField
                    label="S-Bahn"
                    value={activeConfig.detectiveTickets.sbahn}
                    min={0}
                    max={30}
                    disabled={!isHost}
                    onChange={(v) =>
                      setDraftConfig((p) => ({
                        ...p,
                        detectiveTickets: { ...p.detectiveTickets, sbahn: v },
                      }))
                    }
                  />
                  <NumberField
                    label="Tram"
                    value={activeConfig.detectiveTickets.tram}
                    min={0}
                    max={30}
                    disabled={!isHost}
                    onChange={(v) =>
                      setDraftConfig((p) => ({
                        ...p,
                        detectiveTickets: { ...p.detectiveTickets, tram: v },
                      }))
                    }
                  />
                  <NumberField
                    label="Bus"
                    value={activeConfig.detectiveTickets.bus}
                    min={0}
                    max={30}
                    disabled={!isHost}
                    onChange={(v) =>
                      setDraftConfig((p) => ({
                        ...p,
                        detectiveTickets: { ...p.detectiveTickets, bus: v },
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled: boolean;
  onChange: (val: number) => void;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-[#5C4936] mb-1">{label}</label>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={value}
        onChange={(e) => {
          const parsed = Number.parseInt(e.target.value, 10);
          if (!Number.isNaN(parsed)) {
            onChange(Math.max(min, Math.min(max, parsed)));
          }
        }}
        className="w-full min-h-[42px] px-3 py-1.5 rounded-lg bg-[#FFF9EB] border border-[#B69659] text-sm font-mono-nums text-[#231B14] disabled:bg-[#EFE3C6] focus:outline-none focus:border-[#231B14]"
      />
    </div>
  );
}
