import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Eye,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  Ticket,
  Users,
  WifiOff,
} from 'lucide-react';
import { BerlinParchmentMap } from './components/BerlinParchmentMap';
import { BrassGear, OilLampIcon } from './components/BrassGear';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GamePanel, type SidebarTab } from './components/GamePanel';
import { HomeHub, LobbyView } from './components/LobbyConfigView';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithCallsign,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './firebase';
import {
  createRoom,
  finalizeMrXCapture,
  initializeMrXSecretStart,
  joinRoom,
  leaveRoom,
  releaseDetectivesFromHeadStart,
  resetRoomToLobby,
  selectRole,
  sendChatMessage,
  startGame,
  submitDetectiveMove,
  submitMrXMove,
  toggleReady,
  updateLiveGps,
  updateRoomConfig,
  upsertUserProfile,
} from './services/gameService';
import type {
  ChatChannel,
  ChatMessage,
  GameRoom,
  MrXSecretLogEntry,
  MrXSecretState,
  PlayerRole,
  PublicLogEntry,
  RoomConfig,
  RoomPlayer,
  TicketType,
  UserRoomBookmark,
} from './types/game';
import { getReachableMoves, haversineMeters, STATION_BY_ID } from './utils/transitGraph';

const ACTIVE_ROOM_STORAGE_KEY = 'berlin_yard_active_room';

function BerlinYardApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [, setProfileSeq] = useState(0);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [activeRoomId, setActiveRoomId] = useState<string>(
    () => localStorage.getItem(ACTIVE_ROOM_STORAGE_KEY) || ''
  );
  const [bookmarks, setBookmarks] = useState<UserRoomBookmark[]>([]);
  const [room, setRoom] = useState<GameRoom | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [mrXSecret, setMrXSecret] = useState<MrXSecretState | null>(null);
  const [mrXLog, setMrXLog] = useState<MrXSecretLogEntry[]>([]);
  const [publicLog, setPublicLog] = useState<PublicLogEntry[]>([]);
  const [allMessages, setAllMessages] = useState<ChatMessage[]>([]);
  const [detectiveMessages, setDetectiveMessages] = useState<ChatMessage[]>([]);

  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq: number;
  } | null>(null);

  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('move');
  const [mobileScreen, setMobileScreen] = useState<'map' | SidebarTab>('map');

  // Explicit, revocable GPS location sharing state
  const [gpsEnabled, setGpsEnabled] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [liveCoords, setLiveCoords] = useState<{ lat: number; lng: number } | null>(null);
  const lastGpsSentRef = useRef<{ lat: number; lng: number; time: number }>({
    lat: 0,
    lng: 0,
    time: 0,
  });

  // Listen for browser network connectivity
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Test Firestore connection and observe auth state
  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const savedLocal = localStorage.getItem(ACTIVE_ROOM_STORAGE_KEY) || '';
          if (!savedLocal) {
            const profSnap = await getDoc(doc(db, 'users', nextUser.uid));
            if (profSnap.exists()) {
              const profRoom = (profSnap.data() as { activeRoomId?: string }).activeRoomId || '';
              if (profRoom) {
                setActiveRoomId(profRoom);
                localStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, profRoom);
              }
            }
          }
          await upsertUserProfile(nextUser, savedLocal);
        } catch (err) {
          console.warn('Profile sync warning:', err);
        }
      } else {
        setRoom(null);
        setPlayers([]);
      }
    });
    return unsub;
  }, []);

  // Subscribe to user's saved room bookmarks for instant reconnection
  useEffect(() => {
    if (!authReady || !user) {
      setBookmarks([]);
      return;
    }
    const path = `users/${user.uid}/myRooms`;
    const q = query(collection(db, 'users', user.uid, 'myRooms'), limit(12));
    return onSnapshot(
      q,
      (snap) => {
        setBookmarks(snap.docs.map((d) => d.data() as UserRoomBookmark));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
  }, [authReady, user]);

  // Subscribe to active Room, Players, and Public Log
  useEffect(() => {
    if (!authReady || !user || !activeRoomId) {
      setRoom(null);
      setPlayers([]);
      setPublicLog([]);
      return;
    }

    const roomPath = `rooms/${activeRoomId}`;
    const unsubRoom = onSnapshot(
      doc(db, 'rooms', activeRoomId),
      (snap) => {
        if (!snap.exists()) {
          setRoom(null);
          setActiveRoomId('');
          localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
          return;
        }
        setRoom(snap.data() as GameRoom);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, roomPath);
      }
    );

    const playersPath = `rooms/${activeRoomId}/players`;
    const unsubPlayers = onSnapshot(
      query(collection(db, 'rooms', activeRoomId, 'players'), limit(20)),
      (snap) => {
        setPlayers(snap.docs.map((d) => d.data() as RoomPlayer));
      },
      (err) => {
        console.warn('Players listener notice:', err);
      }
    );

    const logPath = `rooms/${activeRoomId}/publicLog`;
    const unsubLog = onSnapshot(
      query(
        collection(db, 'rooms', activeRoomId, 'publicLog'),
        orderBy('createdAt', 'desc'),
        limit(120)
      ),
      (snap) => {
        setPublicLog(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PublicLogEntry, 'id'>) }))
        );
      },
      (err) => {
        console.warn('Public log listener notice:', err);
      }
    );

    return () => {
      unsubRoom();
      unsubPlayers();
      unsubLog();
    };
  }, [authReady, user, activeRoomId]);

  const myPlayer = useMemo(
    () => players.find((p) => p.uid === user?.uid),
    [players, user?.uid]
  );

  // Subscribe to Mr. X private secret & secret travel log ONLY when user is Mr. X
  const isMrXUser = Boolean(user && room && room.mrXUid === user.uid);
  useEffect(() => {
    if (!authReady || !user || !activeRoomId || !isMrXUser) {
      setMrXSecret(null);
      setMrXLog([]);
      return;
    }

    const unsubSecret = onSnapshot(
      doc(db, 'rooms', activeRoomId, 'secrets', 'mrx'),
      (snap) => {
        setMrXSecret(snap.exists() ? (snap.data() as MrXSecretState) : null);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `rooms/${activeRoomId}/secrets/mrx`);
      }
    );

    const unsubSecretLog = onSnapshot(
      query(
        collection(db, 'rooms', activeRoomId, 'secrets', 'mrx', 'log'),
        orderBy('createdAt', 'desc'),
        limit(80)
      ),
      (snap) => {
        setMrXLog(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MrXSecretLogEntry, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `rooms/${activeRoomId}/secrets/mrx/log`);
      }
    );

    return () => {
      unsubSecret();
      unsubSecretLog();
    };
  }, [authReady, user, activeRoomId, isMrXUser]);

  // Subscribe to chat messages (Public + Detective-only encrypted radio)
  const myRole = myPlayer?.role;
  useEffect(() => {
    if (!authReady || !user || !activeRoomId || !myPlayer) {
      setAllMessages([]);
      setDetectiveMessages([]);
      return;
    }

    const unsubAll = onSnapshot(
      query(
        collection(db, 'rooms', activeRoomId, 'messages'),
        where('channel', '==', 'all'),
        limit(120)
      ),
      (snap) => {
        setAllMessages(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
        );
      },
      (err) => {
        console.warn('All chat listener notice:', err);
      }
    );

    let unsubDet = () => {};
    if (myRole === 'detective') {
      unsubDet = onSnapshot(
        query(
          collection(db, 'rooms', activeRoomId, 'messages'),
          where('channel', '==', 'detectives'),
          limit(120)
        ),
        (snap) => {
          setDetectiveMessages(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
          );
        },
        (err) => {
          console.warn('Detectives chat listener notice:', err);
        }
      );
    } else {
      setDetectiveMessages([]);
    }

    return () => {
      unsubAll();
      unsubDet();
    };
  }, [authReady, user, activeRoomId, myPlayer, myRole]);

  const combinedMessages = useMemo(() => {
    return [...allMessages, ...detectiveMessages].sort((a, b) => {
      const ta = a.createdAt?.toMillis?.() ?? 0;
      const tb = b.createdAt?.toMillis?.() ?? 0;
      return ta - tb;
    });
  }, [allMessages, detectiveMessages]);

  // Auto-initialize Mr. X secret starting station when game starts
  const initTriggeredRef = useRef<string>('');
  useEffect(() => {
    if (!room || !user || !isMrXUser) return;
    if (room.status === 'lobby' || room.status === 'finished') {
      initTriggeredRef.current = '';
      return;
    }
    if (mrXSecret) return;
    const key = `${room.id}:${room.status}:${room.currentTurn}`;
    if (initTriggeredRef.current === key) return;
    initTriggeredRef.current = key;
    const detectives = players.filter((p) => p.role === 'detective');
    void initializeMrXSecretStart(room, user.uid, detectives);
  }, [room, user, isMrXUser, mrXSecret, players]);

  // Automatic head-start timer completion & capture check (Mr. X authoritative)
  useEffect(() => {
    if (!room || !user) return;
    if (room.status === 'headstart' && room.headStartEndsAtMs > 0) {
      const remaining = room.headStartEndsAtMs - Date.now();
      if (remaining <= 0 && (user.uid === room.hostUid || isMrXUser)) {
        void releaseDetectivesFromHeadStart(room);
      } else if (remaining > 0 && (user.uid === room.hostUid || isMrXUser)) {
        const timer = setTimeout(() => {
          void releaseDetectivesFromHeadStart(room);
        }, remaining + 250);
        return () => clearTimeout(timer);
      }
    }
  }, [room, user, isMrXUser]);

  useEffect(() => {
    if (!room || !isMrXUser || !mrXSecret || room.status === 'lobby' || room.status === 'finished') {
      return;
    }
    const detectives = players.filter((p) => p.role === 'detective');
    for (const det of detectives) {
      if (det.stationId && det.stationId === mrXSecret.stationId) {
        void finalizeMrXCapture(
          room,
          mrXSecret,
          `${det.displayName} reached ${mrXSecret.stationName} and caught Mr. X!`
        );
        break;
      }
      if (
        room.config.captureRadiusMeters > 0 &&
        det.gpsConsent &&
        det.lat !== 0 &&
        mrXSecret.gpsConsent &&
        mrXSecret.gpsLat !== 0
      ) {
        const dist = haversineMeters(det.lat, det.lng, mrXSecret.gpsLat, mrXSecret.gpsLng);
        if (dist <= room.config.captureRadiusMeters) {
          void finalizeMrXCapture(
            room,
            mrXSecret,
            `${det.displayName} intercepted Mr. X within ${Math.round(dist)}m!`
          );
          break;
        }
      }
    }
  }, [room, isMrXUser, mrXSecret, players]);

  // Explicit, revocable GPS watchPosition
  useEffect(() => {
    if (!gpsEnabled || !room || !myPlayer || !room.config.gpsSharingEnabled) {
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported by this browser.');
      setGpsEnabled(false);
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsError(null);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLiveCoords({ lat, lng });

        const now = Date.now();
        const prev = lastGpsSentRef.current;
        const movedMeters =
          prev.lat !== 0 ? haversineMeters(prev.lat, prev.lng, lat, lng) : Infinity;

        if (now - prev.time >= 5000 && movedMeters >= 15) {
          lastGpsSentRef.current = { lat, lng, time: now };
          void updateLiveGps(room.id, myPlayer, true, lat, lng);
        }
      },
      (err) => {
        setGpsError(err.message || 'Location permission denied.');
        setGpsEnabled(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [gpsEnabled, room, myPlayer]);

  const handleToggleGps = useCallback(() => {
    if (!room || !myPlayer) return;
    if (gpsEnabled) {
      setGpsEnabled(false);
      setLiveCoords(null);
      lastGpsSentRef.current = { lat: 0, lng: 0, time: 0 };
      void updateLiveGps(room.id, myPlayer, false, 0, 0);
    } else {
      setGpsError(null);
      setGpsEnabled(true);
    }
  }, [gpsEnabled, room, myPlayer]);

  const handleCallsignSignIn = async (callsign: string) => {
    setAuthError(null);
    try {
      const signedUser = await signInWithCallsign(callsign);
      const savedLocal = localStorage.getItem(ACTIVE_ROOM_STORAGE_KEY) || '';
      await upsertUserProfile(signedUser, savedLocal);
      setUser(signedUser);
      setProfileSeq((n) => n + 1);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
      throw err;
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  };

  const handleSignOut = async () => {
    setGpsEnabled(false);
    setActiveRoomId('');
    localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
    await signOutUser();
  };

  const handleCreateRoom = async (name: string, config: RoomConfig) => {
    const activeUser = auth.currentUser || user;
    if (!activeUser) return;
    const code = await createRoom(activeUser, name, config);
    localStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, code);
    setActiveRoomId(code);
  };

  const handleJoinRoom = async (code: string) => {
    const activeUser = auth.currentUser || user;
    if (!activeUser) return;
    const joinedId = await joinRoom(activeUser, code);
    localStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, joinedId);
    setActiveRoomId(joinedId);
  };

  const handleLeaveRoom = async () => {
    if (!user || !room) return;
    setGpsEnabled(false);
    await leaveRoom(user, room, players.length);
    localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
    setActiveRoomId('');
    setRoom(null);
  };

  const reachableMoves = useMemo(() => {
    if (!room || !myPlayer || room.status === 'lobby' || room.status === 'finished') return {};
    const myStationId = isMrXUser ? mrXSecret?.stationId : myPlayer.stationId;
    if (!myStationId) return {};
    const blocked = isMrXUser
      ? []
      : players
          .filter((p) => p.role === 'detective' && p.uid !== myPlayer.uid && p.stationId)
          .map((p) => p.stationId);
    return getReachableMoves(
      myStationId,
      room.config.enabledModes,
      myPlayer.tickets,
      isMrXUser,
      blocked
    );
  }, [room, myPlayer, isMrXUser, mrXSecret?.stationId, players]);

  const handleFocusCoords = useCallback((lat: number, lng: number, zoom?: number) => {
    setFocusTarget({ lat, lng, zoom, seq: Date.now() });
    setMobileScreen('map');
  }, []);

  const handleSelectStation = useCallback(
    (stationId: string | null) => {
      setSelectedStationId(stationId);
      if (stationId && reachableMoves[stationId]) {
        setSidebarTab('move');
      }
    },
    [reachableMoves]
  );

  const detectives = useMemo(
    () => players.filter((p) => p.role === 'detective'),
    [players]
  );

  const handleMrXMove = async (stationId: string, ticket: TicketType, lineName: string) => {
    if (!room || !myPlayer || !mrXSecret) return;
    const st = STATION_BY_ID[stationId];
    if (!st) return;
    await submitMrXMove(room, myPlayer, mrXSecret, st, ticket, lineName, detectives);
  };

  const handleDetectiveMove = async (stationId: string | null, ticket: TicketType | null) => {
    if (!room || !myPlayer) return;
    const st = stationId ? STATION_BY_ID[stationId] || null : null;
    await submitDetectiveMove(room, myPlayer, detectives, st, ticket);
  };

  const showActiveGame = Boolean(user && room && myPlayer && room.status !== 'lobby');

  return (
    <div className="min-h-dvh flex flex-col parchment-surface text-[#231B14]">
      {!isOnline && (
        <div className="bg-[#231B14] text-[#FDE68A] px-4 py-2 text-xs text-center flex items-center justify-center gap-2 z-50 border-b border-[#8C6D32]">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Offline — dispatches sync automatically when signal returns.</span>
        </div>
      )}

      {/* Top Navigation / Compact 1860 Brass HUD */}
      {!showActiveGame ? (
        <header className="h-16 px-4 sm:px-8 bg-[#FAF3E1] border-b-2 border-[#B69659] flex items-center justify-between gap-6 shrink-0 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveRoomId('')}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#231B14] whitespace-nowrap shrink-0 font-display"
          >
            <BrassGear className="w-7 h-7 text-[#8C6D32] shrink-0" teeth={10} spin />
            <span>Berlin Yard</span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold uppercase tracking-wider text-[#6B5434]">
            <span className="whitespace-nowrap shrink-0">U-Bahn</span>
            <span className="whitespace-nowrap shrink-0">S-Bahn</span>
            <span className="whitespace-nowrap shrink-0">Tram</span>
            <span className="whitespace-nowrap shrink-0">Bus</span>
            <span className="whitespace-nowrap shrink-0">Live GPS</span>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <div className="flex items-center gap-3">
                <span className="hidden sm:inline text-xs font-semibold text-[#4A3724] whitespace-nowrap">
                  {auth.currentUser?.displayName || user.displayName || 'Agent'}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#EFE1BF] border border-[#B69659] text-xs font-semibold text-[#231B14] hover:bg-[#E4D0A2] transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-semibold text-[#6B5434] whitespace-nowrap shrink-0">
                <OilLampIcon className="w-4 h-4 shrink-0" />
                <span>Berlin Dispatch · 1860</span>
              </div>
            )}
          </div>
        </header>
      ) : (
        <header className="h-13 px-3 sm:px-5 bg-[#FAF3E1] border-b-2 border-[#B69659] flex items-center justify-between gap-4 shrink-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrassGear className="w-5 h-5 text-[#8C6D32] shrink-0" teeth={8} spin />
            <span className="text-sm sm:text-base font-bold text-[#231B14] font-display whitespace-nowrap shrink-0">
              Berlin Yard
            </span>
            <span className="text-xs text-[#6B5434] font-mono-nums truncate">
              {room!.id} · Turn {room!.currentTurn}/{room!.config.totalTurns}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`text-xs font-bold whitespace-nowrap ${
                isMrXUser ? 'text-[#231B14]' : 'text-[#92400E]'
              }`}
            >
              {isMrXUser ? 'Mr. X' : 'Detective'}
            </span>
          </div>
        </header>
      )}

      {/* Main Content */}
      {!authReady ? (
        <div className="flex-1 flex items-center justify-center p-6 text-sm text-[#6B5434]">
          Restoring dispatch session...
        </div>
      ) : !user || !room || !myPlayer ? (
        <HomeHub
          user={user}
          bookmarks={bookmarks}
          onCallsignSignIn={handleCallsignSignIn}
          onGoogleSignIn={handleGoogleSignIn}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          authError={authError}
        />
      ) : room.status === 'lobby' ? (
        <LobbyView
          room={room}
          players={players}
          currentUserUid={user.uid}
          onSelectRole={(role: PlayerRole) => selectRole(room, myPlayer, role, players)}
          onToggleReady={(ready: boolean) => toggleReady(room.id, myPlayer.uid, ready)}
          onUpdateConfig={(name: string, cfg: RoomConfig) => updateRoomConfig(room.id, name, cfg)}
          onStartGame={() => startGame(room, players)}
          onLeaveRoom={handleLeaveRoom}
        />
      ) : (
        /* Active Game Viewport (Full-height Illustrated Parchment Map + Brass Ledger Controls) */
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 relative">
          {/* Illustrated Berlin Map Area */}
          <div
            className={`flex-1 min-h-0 relative ${
              mobileScreen === 'map' ? 'block' : 'hidden lg:block'
            }`}
          >
            <BerlinParchmentMap
              room={room}
              players={players}
              currentUserUid={user.uid}
              myPlayer={myPlayer}
              mrXSecret={mrXSecret}
              reachableMoves={reachableMoves}
              selectedStationId={selectedStationId}
              onSelectStation={handleSelectStation}
              focusTarget={focusTarget}
            />
          </div>

          {/* Desktop Sidebar / Mobile Tab Panel */}
          <aside
            className={`w-full lg:w-[410px] xl:w-[440px] lg:border-l-2 border-[#B69659] bg-[#FAF3E1] flex-1 lg:flex-none min-h-0 overflow-hidden ${
              mobileScreen !== 'map' ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'
            }`}
          >
            <GamePanel
              room={room}
              players={players}
              myPlayer={myPlayer}
              mrXSecret={mrXSecret}
              mrXLog={mrXLog}
              publicLog={publicLog}
              messages={combinedMessages}
              reachableMoves={reachableMoves}
              selectedStationId={selectedStationId}
              onSelectStation={handleSelectStation}
              onFocusCoords={handleFocusCoords}
              onMrXMove={handleMrXMove}
              onDetectiveMove={handleDetectiveMove}
              onReleaseHeadStart={() => releaseDetectivesFromHeadStart(room)}
              onSurrenderMrX={() =>
                mrXSecret
                  ? finalizeMrXCapture(
                      room,
                      mrXSecret,
                      `Mr. X surrendered at ${mrXSecret.stationName}!`
                    )
                  : Promise.resolve()
              }
              onSendMessage={(ch: ChatChannel, text: string) =>
                sendChatMessage(room.id, myPlayer, ch, text)
              }
              onToggleGps={handleToggleGps}
              gpsEnabled={gpsEnabled}
              gpsError={gpsError}
              liveCoords={liveCoords}
              onResetToLobby={() => resetRoomToLobby(room.id, players)}
              onLeaveRoom={handleLeaveRoom}
              activeTab={sidebarTab}
              onTabChange={(t) => {
                setSidebarTab(t);
                setMobileScreen(t);
              }}
            />
          </aside>

          {/* Mobile Thumb-Zone Bottom Navigation (compact 56px + safe area) */}
          <nav className="lg:hidden grid grid-cols-5 h-14 pb-safe bg-[#FAF3E1] border-t-2 border-[#B69659] shrink-0 z-30">
            {(
              [
                { id: 'map', label: 'Map', icon: MapIcon },
                { id: 'move', label: 'Move', icon: Ticket },
                { id: 'log', label: 'Ledger', icon: Eye },
                { id: 'comms', label: 'Telegraph', icon: MessageSquare },
                { id: 'players', label: 'Team', icon: Users },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = mobileScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMobileScreen(item.id);
                    if (item.id !== 'map') {
                      setSidebarTab(item.id);
                    }
                  }}
                  className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-[#231B14] bg-[#EFE1BF]' : 'text-[#6B5434]'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${active ? 'text-[#B45309]' : ''}`} />
                  <span className="mt-0.5">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BerlinYardApp />
    </ErrorBoundary>
  );
}
