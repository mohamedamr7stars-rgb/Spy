export type Role = 'spy' | 'doctor' | 'police' | 'citizen';

export type GamePhase =
  | 'lobby'
  | 'role_reveal'
  | 'night'
  | 'leaderboard'
  | 'morning'
  | 'discussion'
  | 'voting'
  | 'runoff_voting'
  | 'vote_results'
  | 'elimination'
  | 'round_summary'
  | 'game_over';

export type MiniGameId =
  | 'memory_grid'
  | 'reaction_pulse'
  | 'pattern_lock'
  | 'number_sequence'
  | 'speed_tap'
  | 'symbol_match'
  | 'cipher_dial';

export interface MiniGameMeta {
  id: MiniGameId;
  title: string;
  shortDesc: string;
  maxScore: number;
}

export const MINI_GAMES: MiniGameMeta[] = [
  { id: 'memory_grid', title: 'Memory Grid', shortDesc: 'Memorize and recreate the lit pattern.', maxScore: 1000 },
  { id: 'reaction_pulse', title: 'Reaction Pulse', shortDesc: 'Tap the instant the signal turns crimson.', maxScore: 1000 },
  { id: 'pattern_lock', title: 'Pattern Lock', shortDesc: 'Repeat the flashing cipher sequence.', maxScore: 1000 },
  { id: 'number_sequence', title: 'Number Order', shortDesc: 'Tap 1 through 16 in order as fast as possible.', maxScore: 1000 },
  { id: 'speed_tap', title: 'Vault Tap', shortDesc: 'Tap inside the active zone rapidly before time runs out.', maxScore: 1000 },
  { id: 'symbol_match', title: 'Symbol Match', shortDesc: 'Match all hidden dossier symbol pairs.', maxScore: 1000 },
  { id: 'cipher_dial', title: 'Cipher Sum', shortDesc: 'Solve rapid sequence equations under pressure.', maxScore: 1000 },
];

export interface GameSettings {
  spyCount: number;
  doctorCount: number;
  policeCount: number;
  timersEnabled: boolean;
  autoAdvance: boolean;
  discussionDuration: number; // seconds, 0 = unlimited
  nightDuration: number; // seconds, 0 = unlimited
  votingDuration: number; // seconds, 0 = unlimited
  miniGameDuration: number; // seconds, 0 = unlimited
  soundEnabled: boolean;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

export const DEFAULT_SETTINGS: GameSettings = {
  spyCount: 1,
  doctorCount: 1,
  policeCount: 1,
  timersEnabled: true,
  autoAdvance: false,
  discussionDuration: 180,
  nightDuration: 75,
  votingDuration: 60,
  miniGameDuration: 40,
  soundEnabled: true,
  musicVolume: 0.45,
  sfxVolume: 0.7,
};

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
  round: number;
  phase: GamePhase;
  channel: 'public' | 'spy';
}

export interface PublicPlayer {
  id: string;
  name: string;
  connected: boolean;
  alive: boolean;
  isHost: boolean;
  totalScore: number;
  lastRoundScore: number;
  miniGameDone: boolean;
  hasVoted: boolean;
  roleRevealed?: Role; // ONLY populated when phase === 'game_over'
}

export interface LeaderboardEntry {
  playerId: string;
  name: string;
  roundScore: number;
  totalScore: number;
  rank: number;
  completed: boolean;
}

export interface MorningOutcome {
  victimId: string | null;
  victimName: string | null;
  message: string;
}

export interface VoteResultSummary {
  isRunoff: boolean;
  roundNumber: number;
  tallies: { playerId: string; name: string; votes: number }[];
  skipVotes: number;
  eligibleVoters: number;
  outcome: 'eliminated' | 'skipped' | 'tie_runoff' | 'tie_no_elimination';
  tiedPlayerIds: string[];
  eliminatedId: string | null;
  eliminatedName: string | null;
}

export interface EliminationAnnouncement {
  playerId: string;
  playerName: string;
  wasSpy: boolean;
  verdictText: 'YES, THEY ARE A SPY.' | 'NO, THEY ARE NOT A SPY.';
}

export interface RoundStatsEntry {
  round: number;
  doctorSaves: number;
  spyKills: number;
  policeCorrectIds: number;
  policeInvestigations: number;
  voteEliminations: number;
  outcomeSummary: string;
}

export interface GameStatistics {
  totalRounds: number;
  totalEliminations: number;
  nightDeaths: number;
  voteEliminations: number;
  doctorSaves: number;
  policeInvestigations: number;
  policeCorrectIds: number;
  highestSingleScore: number;
  highestSingleScorePlayer: string;
  skippedVotes: number;
  roundHistory: RoundStatsEntry[];
}

export interface PublicRoomState {
  code: string;
  testMode: boolean;
  phase: GamePhase;
  round: number;
  paused: boolean;
  phaseEndsAt: number | null; // epoch ms, null if unlimited or paused
  pausedRemainingMs: number | null;
  settings: GameSettings;
  players: PublicPlayer[];
  deathsCount: number;
  tensionLevel: number; // 0..4 escalating atmosphere
  currentMiniGame: MiniGameId;
  miniGameSeed: number;
  leaderboard: LeaderboardEntry[];
  morningOutcome: MorningOutcome | null;
  voteProgress: { cast: number; total: number };
  runoffCandidates: { id: string; name: string }[];
  voteResults: VoteResultSummary | null;
  eliminationAnnouncement: EliminationAnnouncement | null;
  winner: 'citizens' | 'spies' | null;
  statistics: GameStatistics;
  chatMessages: ChatMessage[];
  botTypingName: string | null;
  joinUrlBase?: string;
}

export interface SpyVoteView {
  spyId: string;
  spyName: string;
  targetId: string | null;
  targetName: string | null;
}

export interface PoliceInvestigationRecord {
  round: number;
  targetId: string;
  targetName: string;
  isSpy: boolean;
  verdict: 'This player IS a spy.' | 'This player IS NOT a spy.';
}

export interface PrivatePlayerState {
  playerId: string;
  name: string;
  isHost: boolean;
  alive: boolean;
  role: Role | null; // null during lobby
  roleAcknowledged: boolean;
  fellowSpies: { id: string; name: string; alive: boolean }[];
  // Spy-only state
  spySelections: SpyVoteView[];
  spyConsensusStatus: 'waiting' | 'unanimous' | 'disagree_majority' | 'disagree_tie';
  spyProjectedTargetName: string | null;
  mySpyTargetId: string | null;
  spyChatMessages: ChatMessage[];
  // Doctor-only state
  myDoctorTargetId: string | null;
  // Police-only state
  myPoliceTargetId: string | null;
  policeHistory: PoliceInvestigationRecord[];
  lastInvestigation: PoliceInvestigationRecord | null;
  // Mini-game
  myMiniGameDone: boolean;
  myRoundScore: number;
  // Voting
  myVoteTargetId: string | null; // playerId or 'skip'
  // Neutral suspicion note (for citizens/everyone so UI chrome stays identical)
  myNightActionSubmitted: boolean;
}

export interface AuthSessionPayload {
  roomCode: string;
  playerId: string;
  isHost: boolean;
  publicState: PublicRoomState;
  privateState: PrivatePlayerState | null;
}

export type ServerToClientEvent =
  | { type: 'room:state'; publicState: PublicRoomState; privateState: PrivatePlayerState | null }
  | { type: 'error'; message: string; code?: string }
  | { type: 'kicked'; reason: string }
  | { type: 'sound:cue'; cue: 'phase' | 'vote' | 'death' | 'reveal' | 'win_citizens' | 'win_spies' | 'start' }
  | { type: 'pong' };
