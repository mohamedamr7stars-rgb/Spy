import crypto from 'crypto';
import {
  ChatMessage,
  DEFAULT_SETTINGS,
  EliminationAnnouncement,
  GamePhase,
  GameSettings,
  GameStatistics,
  LeaderboardEntry,
  MINI_GAMES,
  MiniGameId,
  MorningOutcome,
  PoliceInvestigationRecord,
  PrivatePlayerState,
  PublicPlayer,
  PublicRoomState,
  Role,
  RoundStatsEntry,
  SpyVoteView,
  VoteResultSummary,
} from '../src/shared/types.js';

export interface ServerPlayer {
  id: string;
  name: string;
  tokenHash: string;
  connected: boolean;
  isHost: boolean;
  isBot: boolean;
  alive: boolean;
  role: Role | null;
  roleAcknowledged: boolean;
  totalScore: number;
  lastRoundScore: number;
  miniGameDone: boolean;
  hasNightActionSubmitted: boolean;
  spyTargetId: string | null;
  doctorTargetId: string | null;
  policeTargetId: string | null;
  policeHistory: PoliceInvestigationRecord[];
  voteTargetId: string | null; // playerId or 'skip'
  joinedAt: number;
}

export interface ServerRoom {
  code: string;
  testMode: boolean;
  createdAt: number;
  hostTokenHash: string;
  hostIsPlayer: boolean;
  hostPlayerId: string | null;
  phase: GamePhase;
  round: number;
  paused: boolean;
  phaseEndsAt: number | null;
  pausedRemainingMs: number | null;
  settings: GameSettings;
  players: Map<string, ServerPlayer>;
  currentMiniGame: MiniGameId;
  miniGameSeed: number;
  previousMiniGame: MiniGameId | null;
  leaderboard: LeaderboardEntry[];
  morningOutcome: MorningOutcome | null;
  pendingNightDeathId: string | null;
  pendingDoctorSave: boolean;
  pendingPoliceCorrectIds: number;
  currentRoundStats: {
    doctorSaves: number;
    spyKills: number;
    policeCorrectIds: number;
    policeInvestigations: number;
    voteEliminations: number;
  };
  pendingWinnerAfterMorning: 'citizens' | 'spies' | null;
  runoffCandidateIds: string[];
  voteResults: VoteResultSummary | null;
  eliminationAnnouncement: EliminationAnnouncement | null;
  pendingWinnerAfterElimination: 'citizens' | 'spies' | null;
  winner: 'citizens' | 'spies' | null;
  statistics: GameStatistics;
  deathsCount: number;
  chatMessages: ChatMessage[];
  spyChatMessages: ChatMessage[];
  botTypingName: string | null;
  roundSnapshot: {
    aliveIds: string[];
    deathsCount: number;
    statistics: GameStatistics;
    scoresBeforeRound: Record<string, number>;
  } | null;
  lastActivityAt: number;
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function generateRoomCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += ROOM_ALPHABET[crypto.randomInt(0, ROOM_ALPHABET.length)];
    }
    if (!existing.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
}

export function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 22);
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 240);
}

function emptyStats(): GameStatistics {
  return {
    totalRounds: 0,
    totalEliminations: 0,
    nightDeaths: 0,
    voteEliminations: 0,
    doctorSaves: 0,
    policeInvestigations: 0,
    policeCorrectIds: 0,
    highestSingleScore: 0,
    highestSingleScorePlayer: '—',
    skippedVotes: 0,
    roundHistory: [],
  };
}

function emptyRoundStats() {
  return {
    doctorSaves: 0,
    spyKills: 0,
    policeCorrectIds: 0,
    policeInvestigations: 0,
    voteEliminations: 0,
  };
}

function cloneStats(stats: GameStatistics): GameStatistics {
  return {
    ...stats,
    roundHistory: stats.roundHistory.map((r) => ({ ...r })),
  };
}

function finalizeRoundSummary(room: ServerRoom, outcomeSummary: string) {
  const entry: RoundStatsEntry = {
    round: room.round,
    doctorSaves: room.currentRoundStats.doctorSaves,
    spyKills: room.currentRoundStats.spyKills,
    policeCorrectIds: room.currentRoundStats.policeCorrectIds,
    policeInvestigations: room.currentRoundStats.policeInvestigations,
    voteEliminations: room.currentRoundStats.voteEliminations,
    outcomeSummary,
  };
  const existingIdx = room.statistics.roundHistory.findIndex((r) => r.round === room.round);
  if (existingIdx >= 0) {
    room.statistics.roundHistory[existingIdx] = entry;
  } else {
    room.statistics.roundHistory.push(entry);
  }
  room.statistics.totalRounds = Math.max(room.statistics.totalRounds, room.round);
  buildLeaderboard(room);
}

function cryptoShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function validateRoleSettings(
  playerCount: number,
  spyCount: number,
  doctorCount: number,
  policeCount: number
): { valid: boolean; error?: string } {
  if (playerCount < 4) {
    return { valid: false, error: 'At least 4 players are required to start.' };
  }
  if (playerCount > 20) {
    return { valid: false, error: 'Maximum 20 players per room.' };
  }
  if (!Number.isInteger(spyCount) || spyCount < 1) {
    return { valid: false, error: 'There must be at least 1 Spy.' };
  }
  if (!Number.isInteger(doctorCount) || doctorCount < 0) {
    return { valid: false, error: 'Doctor count cannot be negative.' };
  }
  if (!Number.isInteger(policeCount) || policeCount < 0) {
    return { valid: false, error: 'Police count cannot be negative.' };
  }
  const nonSpies = playerCount - spyCount;
  if (spyCount >= nonSpies) {
    return { valid: false, error: 'Spies must be fewer than half of the players.' };
  }
  if (spyCount + doctorCount + policeCount > playerCount) {
    return { valid: false, error: 'Total special roles cannot exceed total players.' };
  }
  return { valid: true };
}

export function clampDuration(val: unknown, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(Math.round(n), 1800);
}

export function clampUnit(val: unknown, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

export function createRoom(
  existingCodes: Set<string>,
  hostDisplayName: string,
  joinAsPlayer: boolean,
  options?: { testMode?: boolean }
): { room: ServerRoom; hostToken: string; playerId: string | null } {
  const code = generateRoomCode(existingCodes);
  const hostToken = generateToken();
  const hostTokenHash = hashToken(hostToken);
  const now = Date.now();

  const room: ServerRoom = {
    code,
    testMode: Boolean(options?.testMode),
    createdAt: now,
    hostTokenHash,
    hostIsPlayer: joinAsPlayer,
    hostPlayerId: null,
    phase: 'lobby',
    round: 0,
    paused: false,
    phaseEndsAt: null,
    pausedRemainingMs: null,
    settings: { ...DEFAULT_SETTINGS },
    players: new Map(),
    currentMiniGame: 'memory_grid',
    miniGameSeed: crypto.randomInt(1, 1000000),
    previousMiniGame: null,
    leaderboard: [],
    morningOutcome: null,
    pendingNightDeathId: null,
    pendingDoctorSave: false,
    pendingPoliceCorrectIds: 0,
    currentRoundStats: emptyRoundStats(),
    pendingWinnerAfterMorning: null,
    runoffCandidateIds: [],
    voteResults: null,
    eliminationAnnouncement: null,
    pendingWinnerAfterElimination: null,
    winner: null,
    statistics: emptyStats(),
    deathsCount: 0,
    chatMessages: [],
    spyChatMessages: [],
    botTypingName: null,
    roundSnapshot: null,
    lastActivityAt: now,
  };

  let playerId: string | null = null;
  if (joinAsPlayer) {
    const cleanName = sanitizeName(hostDisplayName) || 'Host';
    playerId = crypto.randomUUID();
    room.hostPlayerId = playerId;
    room.players.set(playerId, {
      id: playerId,
      name: cleanName,
      tokenHash: hostTokenHash,
      connected: true,
      isHost: true,
      isBot: false,
      alive: true,
      role: null,
      roleAcknowledged: false,
      totalScore: 0,
      lastRoundScore: 0,
      miniGameDone: false,
      hasNightActionSubmitted: false,
      spyTargetId: null,
      doctorTargetId: null,
      policeTargetId: null,
      policeHistory: [],
      voteTargetId: null,
      joinedAt: now,
    });
  }

  return { room, hostToken, playerId };
}

export function addPlayer(
  room: ServerRoom,
  rawName: string,
  options?: { asHost?: boolean; existingHostToken?: string; isBot?: boolean }
): { ok: true; player: ServerPlayer; token: string } | { ok: false; error: string } {
  const name = sanitizeName(rawName);
  if (name.length < 1) {
    return { ok: false, error: 'Please enter a display name.' };
  }
  if (room.phase !== 'lobby') {
    return { ok: false, error: 'This game has already started. New players cannot join.' };
  }
  if (room.players.size >= 20) {
    return { ok: false, error: 'This room is full (20 players maximum).' };
  }
  const lower = name.toLowerCase();
  for (const p of room.players.values()) {
    if (p.name.toLowerCase() === lower) {
      return { ok: false, error: `The name "${name}" is already taken in this room.` };
    }
  }

  const token = options?.asHost && options.existingHostToken ? options.existingHostToken : generateToken();
  const id = crypto.randomUUID();
  const player: ServerPlayer = {
    id,
    name,
    tokenHash: hashToken(token),
    connected: true,
    isHost: Boolean(options?.asHost),
    isBot: Boolean(options?.isBot),
    alive: true,
    role: null,
    roleAcknowledged: false,
    totalScore: 0,
    lastRoundScore: 0,
    miniGameDone: false,
    hasNightActionSubmitted: false,
    spyTargetId: null,
    doctorTargetId: null,
    policeTargetId: null,
    policeHistory: [],
    voteTargetId: null,
    joinedAt: Date.now() + (options?.isBot ? Math.floor(Math.random() * 5) : 0),
  };

  room.players.set(id, player);
  if (options?.asHost) {
    room.hostIsPlayer = true;
    room.hostPlayerId = id;
  }
  room.lastActivityAt = Date.now();
  return { ok: true, player, token };
}

export function addChatMessage(
  room: ServerRoom,
  sender: ServerPlayer,
  rawText: unknown,
  channel: 'public' | 'spy'
): ChatMessage | null {
  const text = sanitizeChatText(rawText);
  if (!text) return null;
  const msg: ChatMessage = {
    id: crypto.randomUUID(),
    senderId: sender.id,
    senderName: sender.name,
    text,
    timestamp: Date.now(),
    round: room.round,
    phase: room.phase,
    channel,
  };
  const target = channel === 'spy' ? room.spyChatMessages : room.chatMessages;
  target.push(msg);
  if (target.length > 80) {
    target.splice(0, target.length - 80);
  }
  room.lastActivityAt = Date.now();
  return msg;
}

export function removePlayerFromLobbyOrKick(
  room: ServerRoom,
  targetPlayerId: string
): { ok: boolean; error?: string; kicked?: ServerPlayer } {
  const target = room.players.get(targetPlayerId);
  if (!target) {
    return { ok: false, error: 'Player not found.' };
  }
  if (target.isHost && room.phase !== 'lobby') {
    return { ok: false, error: 'Cannot remove the host during an active game.' };
  }
  room.players.delete(targetPlayerId);
  if (target.isHost) {
    room.hostIsPlayer = false;
    room.hostPlayerId = null;
  }
  room.lastActivityAt = Date.now();

  if (room.phase !== 'lobby' && room.phase !== 'game_over') {
    const win = checkWinner(room);
    if (win) {
      room.winner = win;
      room.phase = 'game_over';
      room.phaseEndsAt = null;
      room.paused = false;
      buildLeaderboard(room);
    }
  }
  return { ok: true, kicked: target };
}

export function updateSettings(room: ServerRoom, patch: Partial<GameSettings>): { ok: boolean; error?: string } {
  const next: GameSettings = {
    ...room.settings,
    spyCount: patch.spyCount !== undefined ? Math.max(1, Math.min(6, Math.round(Number(patch.spyCount) || 1))) : room.settings.spyCount,
    doctorCount: patch.doctorCount !== undefined ? Math.max(0, Math.min(4, Math.round(Number(patch.doctorCount) || 0))) : room.settings.doctorCount,
    policeCount: patch.policeCount !== undefined ? Math.max(0, Math.min(4, Math.round(Number(patch.policeCount) || 0))) : room.settings.policeCount,
    timersEnabled: typeof patch.timersEnabled === 'boolean' ? patch.timersEnabled : room.settings.timersEnabled,
    autoAdvance: typeof patch.autoAdvance === 'boolean' ? patch.autoAdvance : room.settings.autoAdvance,
    discussionDuration: patch.discussionDuration !== undefined ? clampDuration(patch.discussionDuration, room.settings.discussionDuration) : room.settings.discussionDuration,
    nightDuration: patch.nightDuration !== undefined ? clampDuration(patch.nightDuration, room.settings.nightDuration) : room.settings.nightDuration,
    votingDuration: patch.votingDuration !== undefined ? clampDuration(patch.votingDuration, room.settings.votingDuration) : room.settings.votingDuration,
    miniGameDuration: patch.miniGameDuration !== undefined ? clampDuration(patch.miniGameDuration, room.settings.miniGameDuration) : room.settings.miniGameDuration,
    soundEnabled: typeof patch.soundEnabled === 'boolean' ? patch.soundEnabled : room.settings.soundEnabled,
    musicVolume: patch.musicVolume !== undefined ? clampUnit(patch.musicVolume, room.settings.musicVolume) : room.settings.musicVolume,
    sfxVolume: patch.sfxVolume !== undefined ? clampUnit(patch.sfxVolume, room.settings.sfxVolume) : room.settings.sfxVolume,
  };

  if (room.phase === 'lobby' && room.players.size >= 4) {
    const check = validateRoleSettings(room.players.size, next.spyCount, next.doctorCount, next.policeCount);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }
  }

  room.settings = next;

  // Update active timer if host adjusted durations mid-phase
  if (room.phase !== 'lobby' && room.phase !== 'game_over' && !room.paused) {
    if (!next.timersEnabled) {
      room.phaseEndsAt = null;
      room.pausedRemainingMs = null;
    } else if (room.phase === 'night' && patch.nightDuration !== undefined) {
      setPhaseTimer(room, next.nightDuration);
    } else if (room.phase === 'discussion' && patch.discussionDuration !== undefined) {
      setPhaseTimer(room, next.discussionDuration);
    } else if ((room.phase === 'voting' || room.phase === 'runoff_voting') && patch.votingDuration !== undefined) {
      setPhaseTimer(room, next.votingDuration);
    }
  }

  room.lastActivityAt = Date.now();
  return { ok: true };
}

function setPhaseTimer(room: ServerRoom, seconds: number) {
  room.paused = false;
  room.pausedRemainingMs = null;
  if (!room.settings.timersEnabled || seconds <= 0) {
    room.phaseEndsAt = null;
    return;
  }
  room.phaseEndsAt = Date.now() + seconds * 1000;
}

function pickNextMiniGame(room: ServerRoom): MiniGameId {
  const candidates = MINI_GAMES.map((m) => m.id).filter((id) => id !== room.previousMiniGame);
  const chosen = candidates[crypto.randomInt(0, candidates.length)];
  room.previousMiniGame = chosen;
  return chosen;
}

export function startGame(room: ServerRoom): { ok: boolean; error?: string } {
  if (room.phase !== 'lobby') {
    return { ok: false, error: 'Game has already started.' };
  }
  const players = Array.from(room.players.values());
  const valid = validateRoleSettings(
    players.length,
    room.settings.spyCount,
    room.settings.doctorCount,
    room.settings.policeCount
  );
  if (!valid.valid) {
    return { ok: false, error: valid.error };
  }

  const rolePool: Role[] = [];
  for (let i = 0; i < room.settings.spyCount; i++) rolePool.push('spy');
  for (let i = 0; i < room.settings.doctorCount; i++) rolePool.push('doctor');
  for (let i = 0; i < room.settings.policeCount; i++) rolePool.push('police');
  while (rolePool.length < players.length) rolePool.push('citizen');

  const shuffledRoles = cryptoShuffle(rolePool);
  const shuffledPlayers = cryptoShuffle(players);

  shuffledPlayers.forEach((p, idx) => {
    p.role = shuffledRoles[idx];
    p.alive = true;
    p.roleAcknowledged = false;
    p.totalScore = 0;
    p.lastRoundScore = 0;
    p.miniGameDone = false;
    p.hasNightActionSubmitted = false;
    p.spyTargetId = null;
    p.doctorTargetId = null;
    p.policeTargetId = null;
    p.policeHistory = [];
    p.voteTargetId = null;
  });

  room.round = 1;
  room.deathsCount = 0;
  room.leaderboard = [];
  room.morningOutcome = null;
  room.pendingNightDeathId = null;
  room.pendingDoctorSave = false;
  room.pendingPoliceCorrectIds = 0;
  room.currentRoundStats = emptyRoundStats();
  room.pendingWinnerAfterMorning = null;
  room.runoffCandidateIds = [];
  room.voteResults = null;
  room.eliminationAnnouncement = null;
  room.pendingWinnerAfterElimination = null;
  room.winner = null;
  room.statistics = emptyStats();
  room.chatMessages = [];
  room.spyChatMessages = [];
  room.botTypingName = null;
  room.phase = 'role_reveal';
  room.paused = false;
  room.phaseEndsAt = null;
  room.pausedRemainingMs = null;
  room.lastActivityAt = Date.now();
  return { ok: true };
}

export function beginNightPhase(room: ServerRoom) {
  const scoresBeforeRound: Record<string, number> = {};
  const aliveIds: string[] = [];

  for (const p of room.players.values()) {
    scoresBeforeRound[p.id] = p.totalScore;
    if (p.alive) aliveIds.push(p.id);
    p.miniGameDone = false;
    p.lastRoundScore = 0;
    p.hasNightActionSubmitted = false;
    p.spyTargetId = null;
    p.doctorTargetId = null;
    p.policeTargetId = null;
    p.voteTargetId = null;
  }

  room.roundSnapshot = {
    aliveIds,
    deathsCount: room.deathsCount,
    statistics: cloneStats(room.statistics),
    scoresBeforeRound,
  };

  room.phase = 'night';
  room.currentMiniGame = pickNextMiniGame(room);
  room.miniGameSeed = crypto.randomInt(1, 1000000);
  room.morningOutcome = null;
  room.pendingNightDeathId = null;
  room.pendingDoctorSave = false;
  room.pendingPoliceCorrectIds = 0;
  room.currentRoundStats = emptyRoundStats();
  room.pendingWinnerAfterMorning = null;
  room.voteResults = null;
  room.eliminationAnnouncement = null;
  room.pendingWinnerAfterElimination = null;
  room.runoffCandidateIds = [];
  setPhaseTimer(room, room.settings.nightDuration);
  room.lastActivityAt = Date.now();
}

export function restartCurrentRound(room: ServerRoom): { ok: boolean; error?: string } {
  if (room.phase === 'lobby' || room.phase === 'game_over' || room.phase === 'role_reveal') {
    return { ok: false, error: 'Cannot restart round in the current phase.' };
  }
  if (!room.roundSnapshot) {
    beginNightPhase(room);
    return { ok: true };
  }
  const snap = room.roundSnapshot;
  const aliveSet = new Set(snap.aliveIds);
  for (const p of room.players.values()) {
    p.alive = aliveSet.has(p.id);
    p.totalScore = snap.scoresBeforeRound[p.id] ?? 0;
    p.lastRoundScore = 0;
    p.miniGameDone = false;
    p.hasNightActionSubmitted = false;
    p.spyTargetId = null;
    p.doctorTargetId = null;
    p.policeTargetId = null;
    p.voteTargetId = null;
    // Remove police investigations recorded during this restarted round
    p.policeHistory = p.policeHistory.filter((h) => h.round < room.round);
  }
  room.deathsCount = snap.deathsCount;
  room.statistics = cloneStats(snap.statistics);
  beginNightPhase(room);
  return { ok: true };
}

export function resetToLobby(room: ServerRoom) {
  room.phase = 'lobby';
  room.round = 0;
  room.paused = false;
  room.phaseEndsAt = null;
  room.pausedRemainingMs = null;
  room.leaderboard = [];
  room.morningOutcome = null;
  room.pendingNightDeathId = null;
  room.pendingDoctorSave = false;
  room.pendingPoliceCorrectIds = 0;
  room.currentRoundStats = emptyRoundStats();
  room.pendingWinnerAfterMorning = null;
  room.runoffCandidateIds = [];
  room.voteResults = null;
  room.eliminationAnnouncement = null;
  room.pendingWinnerAfterElimination = null;
  room.winner = null;
  room.deathsCount = 0;
  room.statistics = emptyStats();
  room.chatMessages = [];
  room.spyChatMessages = [];
  room.botTypingName = null;
  room.roundSnapshot = null;

  for (const p of room.players.values()) {
    p.alive = true;
    p.role = null;
    p.roleAcknowledged = false;
    p.totalScore = 0;
    p.lastRoundScore = 0;
    p.miniGameDone = false;
    p.hasNightActionSubmitted = false;
    p.spyTargetId = null;
    p.doctorTargetId = null;
    p.policeTargetId = null;
    p.policeHistory = [];
    p.voteTargetId = null;
  }
  room.lastActivityAt = Date.now();
}

export function computeSpyConsensus(room: ServerRoom): {
  status: 'waiting' | 'unanimous' | 'disagree_majority' | 'disagree_tie';
  targetId: string | null;
  selections: SpyVoteView[];
} {
  const livingSpies = Array.from(room.players.values()).filter((p) => p.alive && p.role === 'spy');
  const selections: SpyVoteView[] = livingSpies.map((s) => {
    const tgt = s.spyTargetId ? room.players.get(s.spyTargetId) : undefined;
    return {
      spyId: s.id,
      spyName: s.name,
      targetId: s.spyTargetId,
      targetName: tgt ? tgt.name : null,
    };
  });

  const tally = new Map<string, number>();
  let votesCast = 0;
  for (const spy of livingSpies) {
    if (spy.spyTargetId) {
      const target = room.players.get(spy.spyTargetId);
      if (target && target.alive) {
        tally.set(target.id, (tally.get(target.id) || 0) + 1);
        votesCast++;
      }
    }
  }

  if (votesCast === 0) {
    return { status: 'waiting', targetId: null, selections };
  }

  const entries = Array.from(tally.entries()).sort((a, b) => b[1] - a[1]);
  if (entries.length === 1) {
    if (votesCast === livingSpies.length) {
      return { status: 'unanimous', targetId: entries[0][0], selections };
    }
    return { status: 'disagree_majority', targetId: entries[0][0], selections };
  }

  const [topId, topCount] = entries[0];
  const secondCount = entries[1][1];
  if (topCount === secondCount) {
    return { status: 'disagree_tie', targetId: null, selections };
  }
  return { status: 'disagree_majority', targetId: topId, selections };
}

export function buildLeaderboard(room: ServerRoom): LeaderboardEntry[] {
  const players = Array.from(room.players.values());
  const sorted = [...players].sort((a, b) => {
    if (b.lastRoundScore !== a.lastRoundScore) return b.lastRoundScore - a.lastRoundScore;
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return a.name.localeCompare(b.name);
  });

  let currentRank = 1;
  const entries: LeaderboardEntry[] = sorted.map((p, idx) => {
    if (idx > 0) {
      const prev = sorted[idx - 1];
      if (p.lastRoundScore < prev.lastRoundScore || (p.lastRoundScore === prev.lastRoundScore && p.totalScore < prev.totalScore)) {
        currentRank = idx + 1;
      }
    }
    return {
      playerId: p.id,
      name: p.name,
      roundScore: p.lastRoundScore,
      totalScore: p.totalScore,
      rank: currentRank,
      completed: p.miniGameDone,
    };
  });

  room.leaderboard = entries;
  return entries;
}

export function checkWinner(room: ServerRoom): 'citizens' | 'spies' | null {
  const living = Array.from(room.players.values()).filter((p) => p.alive);
  const spies = living.filter((p) => p.role === 'spy').length;
  const nonSpies = living.length - spies;
  if (spies === 0) return 'citizens';
  if (spies >= nonSpies) return 'spies';
  return null;
}

export function resolveNightToLeaderboard(room: ServerRoom) {
  // Update leaderboard first (displayed BEFORE morning death announcement!)
  buildLeaderboard(room);

  // Resolve Spy consensus
  const consensus = computeSpyConsensus(room);
  const spyVictimId = consensus.targetId;

  // Resolve Doctor protection (if multiple doctors exist, any doctor matching saves the victim)
  const protectedIds = new Set<string>();
  for (const p of room.players.values()) {
    if (p.alive && p.role === 'doctor' && p.doctorTargetId) {
      const t = room.players.get(p.doctorTargetId);
      if (t && t.alive) protectedIds.add(t.id);
    }
  }

  let victim: ServerPlayer | null = null;
  let doctorSaved = false;
  if (spyVictimId) {
    if (protectedIds.has(spyVictimId)) {
      doctorSaved = true;
      victim = null;
    } else {
      const candidate = room.players.get(spyVictimId);
      if (candidate && candidate.alive) {
        victim = candidate;
      }
    }
  }

  // Count Police investigations & correct Spy IDs for this round (committed at morning reveal so leaderboard stays spoiler-free)
  let policeRoundTotal = 0;
  let policeRoundCorrect = 0;
  for (const p of room.players.values()) {
    if (p.role === 'police') {
      for (const h of p.policeHistory) {
        if (h.round === room.round) {
          policeRoundTotal += 1;
          if (h.isSpy) policeRoundCorrect += 1;
        }
      }
    }
  }

  // IMPORTANT: Do NOT mark victim dead or publish save/hit counts while on Leaderboard so players can't deduce death early!
  room.pendingNightDeathId = victim ? victim.id : null;
  room.pendingDoctorSave = doctorSaved;
  room.pendingPoliceCorrectIds = policeRoundCorrect;
  room.currentRoundStats.policeInvestigations = policeRoundTotal;
  room.morningOutcome = victim
    ? {
        victimId: victim.id,
        victimName: victim.name,
        message: `Morning has arrived. ${victim.name} did not survive the night.`,
      }
    : {
        victimId: null,
        victimName: null,
        message: 'Everyone survived the night. Nobody died.',
      };

  room.phase = 'leaderboard';
  room.phaseEndsAt = null;
  room.paused = false;
  room.pausedRemainingMs = null;
  room.lastActivityAt = Date.now();
}

export function revealMorning(room: ServerRoom): { died: boolean; winner: 'citizens' | 'spies' | null } {
  let died = false;
  if (room.pendingDoctorSave) {
    room.statistics.doctorSaves += 1;
    room.currentRoundStats.doctorSaves += 1;
    room.pendingDoctorSave = false;
  }
  if (room.pendingPoliceCorrectIds > 0) {
    room.statistics.policeCorrectIds += room.pendingPoliceCorrectIds;
    room.currentRoundStats.policeCorrectIds += room.pendingPoliceCorrectIds;
    room.pendingPoliceCorrectIds = 0;
  }
  if (room.pendingNightDeathId) {
    const victim = room.players.get(room.pendingNightDeathId);
    if (victim && victim.alive) {
      victim.alive = false;
      room.deathsCount += 1;
      room.statistics.totalEliminations += 1;
      room.statistics.nightDeaths += 1;
      room.currentRoundStats.spyKills += 1;
      died = true;
    }
    room.pendingNightDeathId = null;
  }

  room.statistics.totalRounds = Math.max(room.statistics.totalRounds, room.round);
  room.phase = 'morning';
  room.phaseEndsAt = null;
  room.paused = false;
  room.pausedRemainingMs = null;
  room.pendingWinnerAfterMorning = checkWinner(room);
  room.lastActivityAt = Date.now();
  return { died, winner: room.pendingWinnerAfterMorning };
}

export function beginDiscussion(room: ServerRoom) {
  room.phase = 'discussion';
  setPhaseTimer(room, room.settings.discussionDuration);
  room.lastActivityAt = Date.now();
}

export function beginVoting(room: ServerRoom, isRunoff: boolean, candidateIds: string[] = []) {
  for (const p of room.players.values()) {
    p.voteTargetId = null;
  }
  room.phase = isRunoff ? 'runoff_voting' : 'voting';
  room.runoffCandidateIds = isRunoff ? candidateIds : [];
  room.voteResults = null;
  room.eliminationAnnouncement = null;
  room.pendingWinnerAfterElimination = null;
  setPhaseTimer(room, room.settings.votingDuration);
  room.lastActivityAt = Date.now();
}

export function resolveVotes(room: ServerRoom): VoteResultSummary {
  const isRunoff = room.phase === 'runoff_voting';
  const living = Array.from(room.players.values()).filter((p) => p.alive);
  const eligibleCandidates = isRunoff
    ? living.filter((p) => room.runoffCandidateIds.includes(p.id))
    : living;

  const voteMap = new Map<string, number>();
  for (const c of eligibleCandidates) {
    voteMap.set(c.id, 0);
  }
  let skipVotes = 0;

  for (const voter of living) {
    if (!voter.voteTargetId) continue;
    if (voter.voteTargetId === 'skip') {
      skipVotes++;
    } else if (voteMap.has(voter.voteTargetId)) {
      voteMap.set(voter.voteTargetId, (voteMap.get(voter.voteTargetId) || 0) + 1);
    }
  }

  const tallies = eligibleCandidates
    .map((c) => ({ playerId: c.id, name: c.name, votes: voteMap.get(c.id) || 0 }))
    .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));

  let outcome: VoteResultSummary['outcome'] = 'skipped';
  let tiedPlayerIds: string[] = [];
  let eliminatedId: string | null = null;
  let eliminatedName: string | null = null;

  const eligibleVoters = living.length;
  // Rule: If more than half of the eligible living players choose to skip, nobody is eliminated.
  if (skipVotes > eligibleVoters / 2) {
    outcome = 'skipped';
    room.statistics.skippedVotes += 1;
  } else {
    const topVotes = tallies.length > 0 ? tallies[0].votes : 0;
    if (topVotes === 0) {
      outcome = 'skipped';
      room.statistics.skippedVotes += 1;
    } else {
      const leaders = tallies.filter((t) => t.votes === topVotes);
      if (leaders.length === 1) {
        outcome = 'eliminated';
        eliminatedId = leaders[0].playerId;
        eliminatedName = leaders[0].name;
      } else {
        tiedPlayerIds = leaders.map((l) => l.playerId);
        if (!isRunoff) {
          outcome = 'tie_runoff';
        } else {
          outcome = 'tie_no_elimination';
          room.statistics.skippedVotes += 1;
        }
      }
    }
  }

  const summary: VoteResultSummary = {
    isRunoff,
    roundNumber: room.round,
    tallies,
    skipVotes,
    eligibleVoters,
    outcome,
    tiedPlayerIds,
    eliminatedId,
    eliminatedName,
  };

  room.voteResults = summary;
  room.phase = 'vote_results';
  room.phaseEndsAt = null;
  room.paused = false;
  room.pausedRemainingMs = null;
  room.lastActivityAt = Date.now();
  return summary;
}

export function revealElimination(room: ServerRoom): { eliminated: boolean; winner: 'citizens' | 'spies' | null } {
  const results = room.voteResults;
  if (!results || results.outcome !== 'eliminated' || !results.eliminatedId) {
    // Advance directly to next night
    room.round += 1;
    beginNightPhase(room);
    return { eliminated: false, winner: null };
  }

  const target = room.players.get(results.eliminatedId);
  if (!target) {
    room.round += 1;
    beginNightPhase(room);
    return { eliminated: false, winner: null };
  }

  target.alive = false;
  room.deathsCount += 1;
  room.statistics.totalEliminations += 1;
  room.statistics.voteEliminations += 1;
  room.currentRoundStats.voteEliminations += 1;
  room.statistics.totalRounds = Math.max(room.statistics.totalRounds, room.round);

  const wasSpy = target.role === 'spy';
  room.eliminationAnnouncement = {
    playerId: target.id,
    playerName: target.name,
    wasSpy,
    verdictText: wasSpy ? 'YES, THEY ARE A SPY.' : 'NO, THEY ARE NOT A SPY.',
  };
  room.pendingWinnerAfterElimination = checkWinner(room);
  room.phase = 'elimination';
  room.phaseEndsAt = null;
  room.paused = false;
  room.pausedRemainingMs = null;
  room.lastActivityAt = Date.now();
  return { eliminated: true, winner: room.pendingWinnerAfterElimination };
}

export function advancePhase(room: ServerRoom): { cue: 'phase' | 'vote' | 'death' | 'reveal' | 'win_citizens' | 'win_spies' | 'start' } {
  room.lastActivityAt = Date.now();

  switch (room.phase) {
    case 'lobby': {
      startGame(room);
      return { cue: 'start' };
    }
    case 'role_reveal': {
      beginNightPhase(room);
      return { cue: 'phase' };
    }
    case 'night': {
      resolveNightToLeaderboard(room);
      return { cue: 'reveal' };
    }
    case 'leaderboard': {
      const { died } = revealMorning(room);
      return { cue: died ? 'death' : 'phase' };
    }
    case 'morning': {
      if (room.pendingWinnerAfterMorning) {
        finalizeRoundSummary(room, room.morningOutcome?.victimName ? `${room.morningOutcome.victimName} fell in the night` : 'No night death');
        room.winner = room.pendingWinnerAfterMorning;
        room.phase = 'game_over';
        room.phaseEndsAt = null;
        buildLeaderboard(room);
        return { cue: room.winner === 'citizens' ? 'win_citizens' : 'win_spies' };
      }
      beginDiscussion(room);
      return { cue: 'phase' };
    }
    case 'discussion': {
      beginVoting(room, false);
      return { cue: 'vote' };
    }
    case 'voting':
    case 'runoff_voting': {
      resolveVotes(room);
      return { cue: 'reveal' };
    }
    case 'vote_results': {
      const res = room.voteResults;
      if (!res) {
        finalizeRoundSummary(room, 'Round ended without elimination');
        room.phase = 'round_summary';
        room.phaseEndsAt = null;
        return { cue: 'reveal' };
      }
      if (res.outcome === 'tie_runoff') {
        beginVoting(room, true, res.tiedPlayerIds);
        return { cue: 'vote' };
      }
      if (res.outcome === 'eliminated') {
        revealElimination(room);
        return { cue: 'death' };
      }
      // skipped or second tie — show round scoreboard before advancing
      finalizeRoundSummary(
        room,
        res.outcome === 'tie_no_elimination' ? 'Runoff tied · Nobody eliminated' : 'Vote skipped · Nobody eliminated'
      );
      room.phase = 'round_summary';
      room.phaseEndsAt = null;
      return { cue: 'reveal' };
    }
    case 'elimination': {
      const elimText = room.eliminationAnnouncement
        ? `${room.eliminationAnnouncement.playerName} voted out (${room.eliminationAnnouncement.wasSpy ? 'Spy' : 'Not a Spy'})`
        : 'Vote elimination';
      finalizeRoundSummary(room, elimText);
      if (room.pendingWinnerAfterElimination) {
        room.winner = room.pendingWinnerAfterElimination;
        room.phase = 'game_over';
        room.phaseEndsAt = null;
        buildLeaderboard(room);
        return { cue: room.winner === 'citizens' ? 'win_citizens' : 'win_spies' };
      }
      room.phase = 'round_summary';
      room.phaseEndsAt = null;
      return { cue: 'reveal' };
    }
    case 'round_summary': {
      room.round += 1;
      beginNightPhase(room);
      return { cue: 'phase' };
    }
    case 'game_over': {
      resetToLobby(room);
      return { cue: 'phase' };
    }
  }
}

export function endGameEarly(room: ServerRoom): 'citizens' | 'spies' {
  const living = Array.from(room.players.values()).filter((p) => p.alive);
  const spies = living.filter((p) => p.role === 'spy').length;
  const nonSpies = living.length - spies;
  const winner: 'citizens' | 'spies' = spies === 0 ? 'citizens' : spies >= nonSpies ? 'spies' : 'citizens';
  room.winner = winner;
  room.phase = 'game_over';
  room.phaseEndsAt = null;
  room.paused = false;
  room.pausedRemainingMs = null;
  room.statistics.totalRounds = Math.max(room.statistics.totalRounds, room.round);
  if (room.round > 0 && !room.statistics.roundHistory.some((r) => r.round === room.round)) {
    finalizeRoundSummary(room, 'Ended early by host');
  }
  buildLeaderboard(room);
  room.lastActivityAt = Date.now();
  return winner;
}

export function togglePause(room: ServerRoom) {
  if (room.phase === 'lobby' || room.phase === 'game_over') return;
  if (!room.paused) {
    if (room.phaseEndsAt !== null) {
      room.pausedRemainingMs = Math.max(0, room.phaseEndsAt - Date.now());
      room.phaseEndsAt = null;
    }
    room.paused = true;
  } else {
    if (room.pausedRemainingMs !== null && room.settings.timersEnabled) {
      room.phaseEndsAt = Date.now() + room.pausedRemainingMs;
    }
    room.pausedRemainingMs = null;
    room.paused = false;
  }
  room.lastActivityAt = Date.now();
}

export function checkAllNightComplete(room: ServerRoom): boolean {
  if (room.phase !== 'night') return false;
  const living = Array.from(room.players.values()).filter((p) => p.alive);
  if (living.length === 0) return false;
  for (const p of living) {
    if (!p.miniGameDone) return false;
    if (p.role === 'spy' && !p.spyTargetId) return false;
    if (p.role === 'doctor' && !p.doctorTargetId) return false;
    if (p.role === 'police' && !p.policeTargetId) return false;
  }
  return true;
}

export function checkAllVotesCast(room: ServerRoom): boolean {
  if (room.phase !== 'voting' && room.phase !== 'runoff_voting') return false;
  const living = Array.from(room.players.values()).filter((p) => p.alive);
  if (living.length === 0) return false;
  return living.every((p) => p.voteTargetId !== null);
}

/**
 * Computes a STRICT public projection.
 * NEVER includes roles, spy targets, doctor targets, or police investigations
 * during an active game. Roles are only revealed when phase === 'game_over'.
 */
export function buildPublicState(room: ServerRoom, joinUrlBase?: string): PublicRoomState {
  const isGameOver = room.phase === 'game_over';
  const living = Array.from(room.players.values()).filter((p) => p.alive);
  const cast = living.filter((p) => p.voteTargetId !== null).length;

  const players: PublicPlayer[] = Array.from(room.players.values())
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .map((p) => {
      const pub: PublicPlayer = {
        id: p.id,
        name: p.name,
        connected: p.connected,
        alive: p.alive,
        isHost: p.isHost,
        totalScore: p.totalScore,
        lastRoundScore: p.lastRoundScore,
        miniGameDone: p.miniGameDone,
        hasVoted: p.voteTargetId !== null,
      };
      if (isGameOver && p.role) {
        pub.roleRevealed = p.role;
      }
      return pub;
    });

  const tensionLevel = Math.min(4, room.deathsCount);
  const runoffCandidates = room.runoffCandidateIds
    .map((id) => room.players.get(id))
    .filter((p): p is ServerPlayer => Boolean(p && p.alive))
    .map((p) => ({ id: p.id, name: p.name }));

  return {
    code: room.code,
    testMode: room.testMode,
    phase: room.phase,
    round: room.round,
    paused: room.paused,
    phaseEndsAt: room.phaseEndsAt,
    pausedRemainingMs: room.pausedRemainingMs,
    settings: { ...room.settings },
    players,
    deathsCount: room.deathsCount,
    tensionLevel,
    currentMiniGame: room.currentMiniGame,
    miniGameSeed: room.miniGameSeed,
    leaderboard: room.leaderboard,
    morningOutcome: room.morningOutcome,
    voteProgress: { cast, total: living.length },
    runoffCandidates,
    voteResults: room.voteResults,
    eliminationAnnouncement: room.eliminationAnnouncement,
    winner: room.winner,
    statistics: cloneStats(room.statistics),
    chatMessages: room.chatMessages.slice(-60),
    botTypingName: room.botTypingName,
    joinUrlBase,
  };
}

/**
 * Computes a STRICT private projection for a single authenticated player.
 * Enforces complete isolation:
 * - Spies see fellow spies and spy consensus ONLY.
 * - Doctors see their own protection ONLY.
 * - Police see their own investigation verdict history ONLY.
 * - Citizens see none of the above.
 */
export function buildPrivateState(room: ServerRoom, playerId: string): PrivatePlayerState | null {
  const player = room.players.get(playerId);
  if (!player) return null;

  const isSpy = player.role === 'spy';
  const isDoctor = player.role === 'doctor';
  const isPolice = player.role === 'police';

  let fellowSpies: { id: string; name: string; alive: boolean }[] = [];
  let spySelections: SpyVoteView[] = [];
  let spyConsensusStatus: PrivatePlayerState['spyConsensusStatus'] = 'waiting';
  let spyProjectedTargetName: string | null = null;

  if (isSpy && room.phase !== 'lobby') {
    fellowSpies = Array.from(room.players.values())
      .filter((p) => p.role === 'spy' && p.id !== player.id)
      .map((p) => ({ id: p.id, name: p.name, alive: p.alive }));

    if (room.phase === 'night') {
      const consensus = computeSpyConsensus(room);
      spySelections = consensus.selections;
      spyConsensusStatus = consensus.status;
      if (consensus.targetId) {
        spyProjectedTargetName = room.players.get(consensus.targetId)?.name ?? null;
      }
    }
  }

  const policeHistory = isPolice ? player.policeHistory : [];
  const lastInvestigation = policeHistory.length > 0 ? policeHistory[policeHistory.length - 1] : null;

  return {
    playerId: player.id,
    name: player.name,
    isHost: player.isHost,
    alive: player.alive,
    role: room.phase === 'lobby' ? null : player.role,
    roleAcknowledged: player.roleAcknowledged,
    fellowSpies,
    spySelections,
    spyConsensusStatus,
    spyProjectedTargetName,
    mySpyTargetId: isSpy ? player.spyTargetId : null,
    spyChatMessages: isSpy ? room.spyChatMessages.slice(-50) : [],
    myDoctorTargetId: isDoctor ? player.doctorTargetId : null,
    myPoliceTargetId: isPolice ? player.policeTargetId : null,
    policeHistory,
    lastInvestigation,
    myMiniGameDone: player.miniGameDone,
    myRoundScore: player.lastRoundScore,
    myVoteTargetId: player.voteTargetId,
    myNightActionSubmitted: player.hasNightActionSubmitted,
  };
}
