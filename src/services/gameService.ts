import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DETECTIVE_COLORS,
  type ChatChannel,
  type GameRoom,
  type MrXSecretState,
  type PlayerRole,
  type RoomConfig,
  type RoomPlayer,
  type TicketType,
  type TransitStation,
} from '../types/game';
import {
  pickStartingStations,
  STATION_BY_ID,
} from '../utils/transitGraph';

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `BER${suffix}`;
}

export async function upsertUserProfile(user: User, activeRoomId = ''): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    await setDoc(doc(db, 'users', user.uid), {
      uid: user.uid,
      displayName: (user.displayName || 'Berlin Agent').slice(0, 60),
      email: (user.email || '').slice(0, 120),
      photoUrl: (user.photoURL || '').slice(0, 500),
      activeRoomId: activeRoomId.slice(0, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveRoomBookmark(
  uid: string,
  roomId: string,
  roomName: string,
  role: PlayerRole
): Promise<void> {
  const path = `users/${uid}/myRooms/${roomId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'myRooms', roomId), {
      roomId,
      roomName: roomName.slice(0, 60),
      role,
      joinedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createRoom(
  user: User,
  roomName: string,
  config: RoomConfig
): Promise<string> {
  const roomId = generateRoomCode();
  const cleanName = roomName.trim().slice(0, 60) || 'Berlin Night Hunt';
  const roomPath = `rooms/${roomId}`;

  try {
    await setDoc(doc(db, 'rooms', roomId), {
      id: roomId,
      name: cleanName,
      hostUid: user.uid,
      status: 'lobby',
      currentTurn: 0,
      activeSide: 'mrx',
      headStartEndsAtMs: 0,
      mrXUid: '',
      winner: '',
      winReason: '',
      revealedMrX: null,
      lastMrXTicket: '',
      config,
      playerCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'rooms', roomId, 'players', user.uid), {
      uid: user.uid,
      displayName: (user.displayName || 'Host').slice(0, 50),
      role: 'detective',
      color: DETECTIVE_COLORS[0],
      stationId: '',
      stationName: '',
      tickets: { ...config.detectiveTickets, bus: config.detectiveTickets.bus ?? 0, black: 0 },
      movedThisTurn: false,
      gpsConsent: false,
      lat: 0,
      lng: 0,
      gpsUpdatedAtMs: 0,
      isReady: true,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await saveRoomBookmark(user.uid, roomId, cleanName, 'detective');
    await upsertUserProfile(user, roomId);
    return roomId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, roomPath);
  }
}

export async function joinRoom(user: User, rawCode: string): Promise<string> {
  const roomId = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (roomId.length < 4) {
    throw new Error('Enter a valid room code (e.g., BER4K9X).');
  }

  const roomRef = doc(db, 'rooms', roomId);
  let roomSnap;
  try {
    roomSnap = await getDoc(roomRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `rooms/${roomId}`);
  }

  if (!roomSnap.exists()) {
    throw new Error(`Room "${roomId}" was not found. Double-check the room code.`);
  }

  const room = roomSnap.data() as GameRoom;
  const playerRef = doc(db, 'rooms', roomId, 'players', user.uid);
  let existingPlayer;
  try {
    existingPlayer = await getDoc(playerRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `rooms/${roomId}/players/${user.uid}`);
  }

  if (existingPlayer.exists()) {
    // Reconnecting existing player
    const pData = existingPlayer.data() as RoomPlayer;
    await saveRoomBookmark(user.uid, roomId, room.name, pData.role);
    await upsertUserProfile(user, roomId);
    return roomId;
  }

  if (room.status !== 'lobby') {
    throw new Error('This match is already underway. Only existing players can reconnect.');
  }

  const nextColor = DETECTIVE_COLORS[room.playerCount % DETECTIVE_COLORS.length];
  try {
    await setDoc(playerRef, {
      uid: user.uid,
      displayName: (user.displayName || 'Detective').slice(0, 50),
      role: 'detective',
      color: nextColor,
      stationId: '',
      stationName: '',
      tickets: { ...room.config.detectiveTickets, bus: room.config.detectiveTickets.bus ?? 0, black: 0 },
      movedThisTurn: false,
      gpsConsent: false,
      lat: 0,
      lng: 0,
      gpsUpdatedAtMs: 0,
      isReady: false,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await updateDoc(roomRef, {
      playerCount: Math.min(12, (room.playerCount || 1) + 1),
      updatedAt: serverTimestamp(),
    });

    await saveRoomBookmark(user.uid, roomId, room.name, 'detective');
    await upsertUserProfile(user, roomId);
    return roomId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${roomId}/players/${user.uid}`);
  }
}

export async function leaveRoom(user: User, room: GameRoom, playerCount: number): Promise<void> {
  try {
    if (room.status === 'lobby') {
      await deleteDoc(doc(db, 'rooms', room.id, 'players', user.uid));
      if (room.mrXUid === user.uid) {
        await updateDoc(doc(db, 'rooms', room.id), {
          mrXUid: '',
          playerCount: Math.max(1, playerCount - 1),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'rooms', room.id), {
          playerCount: Math.max(1, playerCount - 1),
          updatedAt: serverTimestamp(),
        });
      }
      await deleteDoc(doc(db, 'users', user.uid, 'myRooms', room.id));
    }
    await upsertUserProfile(user, '');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `rooms/${room.id}/players/${user.uid}`);
  }
}

export async function selectRole(
  room: GameRoom,
  player: RoomPlayer,
  newRole: PlayerRole,
  allPlayers: RoomPlayer[]
): Promise<void> {
  if (room.status !== 'lobby') return;
  if (newRole === 'mrx' && room.mrXUid && room.mrXUid !== player.uid) {
    throw new Error('Another player is already Mr. X. Ask them to switch roles first.');
  }

  const batch = writeBatch(db);
  const playerRef = doc(db, 'rooms', room.id, 'players', player.uid);
  const roomRef = doc(db, 'rooms', room.id);

  const tickets =
    newRole === 'mrx'
      ? { ...room.config.mrXTickets, bus: room.config.mrXTickets.bus ?? 0 }
      : { ...room.config.detectiveTickets, bus: room.config.detectiveTickets.bus ?? 0, black: 0 };

  const detectiveIndex = allPlayers.filter((p) => p.uid !== player.uid && p.role === 'detective').length;
  const color = newRole === 'mrx' ? '#0F172A' : DETECTIVE_COLORS[detectiveIndex % DETECTIVE_COLORS.length];

  batch.update(playerRef, {
    role: newRole,
    color,
    tickets,
    stationId: '',
    stationName: '',
    lat: 0,
    lng: 0,
    updatedAt: serverTimestamp(),
  });

  if (newRole === 'mrx') {
    batch.update(roomRef, {
      mrXUid: player.uid,
      updatedAt: serverTimestamp(),
    });
  } else if (room.mrXUid === player.uid) {
    batch.update(roomRef, {
      mrXUid: '',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    await saveRoomBookmark(player.uid, room.id, room.name, newRole);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${room.id}`);
  }
}

export async function toggleReady(roomId: string, uid: string, isReady: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'players', uid), {
      isReady,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}/players/${uid}`);
  }
}

export async function updateRoomConfig(
  roomId: string,
  name: string,
  config: RoomConfig
): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      name: name.trim().slice(0, 60) || 'Berlin Night Hunt',
      config,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function startGame(room: GameRoom, players: RoomPlayer[]): Promise<void> {
  const mrX = players.find((p) => p.role === 'mrx');
  if (!mrX) {
    throw new Error('Assign one player as Mr. X before starting the match.');
  }
  const detectives = players.filter((p) => p.role === 'detective');
  const startStations = pickStartingStations(room.config.enabledModes, Math.max(1, detectives.length));

  const batch = writeBatch(db);
  const nowMs = Date.now();
  const hasHeadStart = room.config.headStartSeconds > 0 || room.config.headStartMoves > 0;
  const headStartEndsAtMs =
    room.config.headStartSeconds > 0 ? nowMs + room.config.headStartSeconds * 1000 : 0;

  batch.update(doc(db, 'rooms', room.id), {
    status: hasHeadStart ? 'headstart' : 'playing',
    currentTurn: 1,
    activeSide: 'mrx',
    headStartEndsAtMs,
    mrXUid: mrX.uid,
    winner: '',
    winReason: '',
    revealedMrX: null,
    lastMrXTicket: '',
    updatedAt: serverTimestamp(),
  });

  // Reset Mr. X public record (location always redacted)
  batch.update(doc(db, 'rooms', room.id, 'players', mrX.uid), {
    tickets: { ...room.config.mrXTickets, bus: room.config.mrXTickets.bus ?? 0 },
    stationId: '',
    stationName: '',
    lat: 0,
    lng: 0,
    movedThisTurn: false,
    updatedAt: serverTimestamp(),
  });

  // Initialize Detectives' public starting stations
  detectives.forEach((det, idx) => {
    const st = startStations[idx % startStations.length];
    const color = DETECTIVE_COLORS[idx % DETECTIVE_COLORS.length];
    batch.update(doc(db, 'rooms', room.id, 'players', det.uid), {
      color,
      stationId: st.id,
      stationName: st.name,
      tickets: { ...room.config.detectiveTickets, bus: room.config.detectiveTickets.bus ?? 0, black: 0 },
      movedThisTurn: false,
      updatedAt: serverTimestamp(),
    });

    const logRef = doc(collection(db, 'rooms', room.id, 'publicLog'));
    batch.set(logRef, {
      turn: 0,
      actorUid: det.uid,
      actorName: det.displayName,
      actorRole: 'detective',
      ticketType: 'start',
      stationId: st.id,
      stationName: st.name,
      lat: st.lat,
      lng: st.lng,
      isReveal: true,
      createdAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${room.id}`);
  }
}

export async function initializeMrXSecretStart(
  room: GameRoom,
  mrXUid: string,
  detectives: RoomPlayer[]
): Promise<void> {
  const blockedIds = new Set(detectives.map((d) => d.stationId).filter(Boolean));
  const candidates = pickStartingStations(room.config.enabledModes, detectives.length + 4);
  const chosen = candidates.find((c) => !blockedIds.has(c.id)) || candidates[0];
  if (!chosen) return;

  const batch = writeBatch(db);
  batch.set(doc(db, 'rooms', room.id, 'secrets', 'mrx'), {
    uid: mrXUid,
    stationId: chosen.id,
    stationName: chosen.name,
    lat: chosen.lat,
    lng: chosen.lng,
    gpsLat: 0,
    gpsLng: 0,
    gpsConsent: false,
    updatedAt: serverTimestamp(),
  });

  const secretLogRef = doc(collection(db, 'rooms', room.id, 'secrets', 'mrx', 'log'));
  batch.set(secretLogRef, {
    turn: 0,
    fromStationId: '',
    fromStationName: '',
    toStationId: chosen.id,
    toStationName: chosen.name,
    ticketType: 'start',
    lineName: 'Start',
    revealed: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${room.id}/secrets/mrx`);
  }
}

export async function releaseDetectivesFromHeadStart(room: GameRoom): Promise<void> {
  if (room.status !== 'headstart') return;
  try {
    await updateDoc(doc(db, 'rooms', room.id), {
      status: 'playing',
      headStartEndsAtMs: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${room.id}`);
  }
}

export async function submitMrXMove(
  room: GameRoom,
  mrXPlayer: RoomPlayer,
  mrXSecret: MrXSecretState,
  targetStation: TransitStation,
  ticketType: TicketType,
  lineName: string,
  detectives: RoomPlayer[]
): Promise<void> {
  const currentCount = mrXPlayer.tickets[ticketType] ?? 0;
  if (currentCount <= 0) {
    throw new Error(`No ${ticketType} vouchers remaining.`);
  }

  const nextTickets = {
    ...mrXPlayer.tickets,
    bus: mrXPlayer.tickets.bus ?? 0,
    [ticketType]: currentCount - 1,
  };
  const isReveal = room.config.revealTurns.includes(room.currentTurn);
  const caughtDetective = detectives.find((d) => d.stationId === targetStation.id);

  const batch = writeBatch(db);

  // 1. Update Mr. X public ticket count (location stays redacted)
  batch.update(doc(db, 'rooms', room.id, 'players', mrXPlayer.uid), {
    tickets: nextTickets,
    stationId: '',
    stationName: '',
    lat: 0,
    lng: 0,
    movedThisTurn: true,
    updatedAt: serverTimestamp(),
  });

  // 2. Update Mr. X secret position & secret travel log
  batch.update(doc(db, 'rooms', room.id, 'secrets', 'mrx'), {
    stationId: targetStation.id,
    stationName: targetStation.name,
    lat: targetStation.lat,
    lng: targetStation.lng,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(collection(db, 'rooms', room.id, 'secrets', 'mrx', 'log')), {
    turn: room.currentTurn,
    fromStationId: mrXSecret.stationId,
    fromStationName: mrXSecret.stationName,
    toStationId: targetStation.id,
    toStationName: targetStation.name,
    ticketType,
    lineName: lineName.slice(0, 30),
    revealed: isReveal || Boolean(caughtDetective),
    createdAt: serverTimestamp(),
  });

  // 3. Public voucher log (reveals station ONLY on reveal turns or capture)
  const shouldExpose = isReveal || Boolean(caughtDetective);
  batch.set(doc(collection(db, 'rooms', room.id, 'publicLog')), {
    turn: room.currentTurn,
    actorUid: mrXPlayer.uid,
    actorName: mrXPlayer.displayName,
    actorRole: 'mrx',
    ticketType,
    stationId: shouldExpose ? targetStation.id : '',
    stationName: shouldExpose ? targetStation.name : '',
    lat: shouldExpose ? targetStation.lat : 0,
    lng: shouldExpose ? targetStation.lng : 0,
    isReveal: shouldExpose,
    createdAt: serverTimestamp(),
  });

  // 4. Reset Detectives' movedThisTurn flags for the upcoming Detective phase
  for (const det of detectives) {
    batch.update(doc(db, 'rooms', room.id, 'players', det.uid), {
      movedThisTurn: false,
      updatedAt: serverTimestamp(),
    });
  }

  // 5. Advance room turn/phase
  const revealedMrX = shouldExpose
    ? {
        turn: room.currentTurn,
        stationId: targetStation.id,
        stationName: targetStation.name,
        lat: targetStation.lat,
        lng: targetStation.lng,
        ticketType,
      }
    : room.revealedMrX;

  if (caughtDetective) {
    batch.update(doc(db, 'rooms', room.id), {
      status: 'finished',
      winner: 'detectives',
      winReason: `${caughtDetective.displayName} intercepted Mr. X at ${targetStation.name}!`.slice(
        0,
        160
      ),
      revealedMrX,
      lastMrXTicket: ticketType,
      updatedAt: serverTimestamp(),
    });
  } else {
    const stillInHeadStartMoves =
      room.status === 'headstart' && room.currentTurn < room.config.headStartMoves;
    const soloMode = detectives.length === 0;

    if (stillInHeadStartMoves) {
      batch.update(doc(db, 'rooms', room.id), {
        currentTurn: room.currentTurn + 1,
        activeSide: 'mrx',
        revealedMrX,
        lastMrXTicket: ticketType,
        updatedAt: serverTimestamp(),
      });
    } else if (soloMode) {
      const finished = room.currentTurn >= room.config.totalTurns;
      batch.update(doc(db, 'rooms', room.id), {
        status: finished ? 'finished' : 'playing',
        winner: finished ? 'mrx' : '',
        winReason: finished ? 'Mr. X evaded capture through all turns!' : '',
        currentTurn: finished ? room.currentTurn : room.currentTurn + 1,
        activeSide: 'mrx',
        revealedMrX,
        lastMrXTicket: ticketType,
        updatedAt: serverTimestamp(),
      });
    } else {
      const timerDone = room.headStartEndsAtMs === 0 || Date.now() >= room.headStartEndsAtMs;
      batch.update(doc(db, 'rooms', room.id), {
        status: room.status === 'headstart' && timerDone ? 'playing' : room.status,
        activeSide: 'detectives',
        revealedMrX,
        lastMrXTicket: ticketType,
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${room.id}`);
  }
}

export async function submitDetectiveMove(
  room: GameRoom,
  detective: RoomPlayer,
  allDetectives: RoomPlayer[],
  targetStation: TransitStation | null,
  ticketType: TicketType | null
): Promise<void> {
  const batch = writeBatch(db);
  const nextTickets = { ...detective.tickets, bus: detective.tickets.bus ?? 0 };

  if (targetStation && ticketType) {
    if ((nextTickets[ticketType] ?? 0) <= 0) {
      throw new Error(`No ${ticketType} vouchers remaining.`);
    }
    nextTickets[ticketType] = nextTickets[ticketType] - 1;

    batch.update(doc(db, 'rooms', room.id, 'players', detective.uid), {
      stationId: targetStation.id,
      stationName: targetStation.name,
      tickets: nextTickets,
      movedThisTurn: true,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(collection(db, 'rooms', room.id, 'publicLog')), {
      turn: room.currentTurn,
      actorUid: detective.uid,
      actorName: detective.displayName,
      actorRole: 'detective',
      ticketType,
      stationId: targetStation.id,
      stationName: targetStation.name,
      lat: targetStation.lat,
      lng: targetStation.lng,
      isReveal: true,
      createdAt: serverTimestamp(),
    });
  } else {
    // Detective skips/holds position when out of tickets or passing
    batch.update(doc(db, 'rooms', room.id, 'players', detective.uid), {
      movedThisTurn: true,
      updatedAt: serverTimestamp(),
    });
  }

  const allMoved = allDetectives.every(
    (d) => d.uid === detective.uid || d.movedThisTurn
  );

  if (allMoved) {
    if (room.currentTurn >= room.config.totalTurns) {
      batch.update(doc(db, 'rooms', room.id), {
        status: 'finished',
        winner: 'mrx',
        winReason: `Mr. X survived all ${room.config.totalTurns} turns across Berlin!`,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'rooms', room.id), {
        currentTurn: room.currentTurn + 1,
        activeSide: 'mrx',
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${room.id}`);
  }
}

export async function finalizeMrXCapture(
  room: GameRoom,
  mrXSecret: MrXSecretState,
  reason: string
): Promise<void> {
  if (room.status === 'finished') return;
  const st = STATION_BY_ID[mrXSecret.stationId];
  const lat = st ? st.lat : mrXSecret.lat;
  const lng = st ? st.lng : mrXSecret.lng;

  try {
    await updateDoc(doc(db, 'rooms', room.id), {
      status: 'finished',
      winner: 'detectives',
      winReason: reason.slice(0, 160),
      revealedMrX: {
        turn: room.currentTurn,
        stationId: mrXSecret.stationId,
        stationName: mrXSecret.stationName,
        lat,
        lng,
        ticketType: room.lastMrXTicket || 'start',
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${room.id}`);
  }
}

export async function resetRoomToLobby(roomId: string, players: RoomPlayer[]): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'rooms', roomId), {
    status: 'lobby',
    currentTurn: 0,
    activeSide: 'mrx',
    headStartEndsAtMs: 0,
    winner: '',
    winReason: '',
    revealedMrX: null,
    lastMrXTicket: '',
    updatedAt: serverTimestamp(),
  });

  for (const p of players) {
    batch.update(doc(db, 'rooms', roomId, 'players', p.uid), {
      stationId: '',
      stationName: '',
      movedThisTurn: false,
      isReady: false,
      updatedAt: serverTimestamp(),
    });
  }

  batch.delete(doc(db, 'rooms', roomId, 'secrets', 'mrx'));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${roomId}`);
  }
}

export async function updateLiveGps(
  roomId: string,
  player: RoomPlayer,
  gpsConsent: boolean,
  lat: number,
  lng: number
): Promise<void> {
  try {
    if (player.role === 'mrx') {
      await updateDoc(doc(db, 'rooms', roomId, 'secrets', 'mrx'), {
        gpsConsent,
        gpsLat: gpsConsent ? lat : 0,
        gpsLng: gpsConsent ? lng : 0,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'rooms', roomId, 'players', player.uid), {
        gpsConsent,
        lat: gpsConsent ? lat : 0,
        lng: gpsConsent ? lng : 0,
        gpsUpdatedAtMs: gpsConsent ? Date.now() : 0,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    // Non-fatal if secret doc not yet created during lobby
    console.warn('GPS sync warning:', error);
  }
}

export async function sendChatMessage(
  roomId: string,
  player: RoomPlayer,
  channel: ChatChannel,
  text: string
): Promise<void> {
  const clean = text.trim().slice(0, 500);
  if (!clean) return;
  try {
    await addDoc(collection(db, 'rooms', roomId, 'messages'), {
      senderUid: player.uid,
      senderName: player.displayName,
      senderRole: player.role,
      channel,
      text: clean,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}/messages`);
  }
}
