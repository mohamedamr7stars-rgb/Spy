import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Check,
  Copy,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Trophy,
  UserMinus,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import QRCode from 'qrcode';
import { MINI_GAMES, PublicRoomState, Role } from '../shared/types';
import { VillageChat } from './VillageChat';
import { RoundScoreboard, RoundScoreboardModal } from './RoundScoreboard';

interface MainScreenViewProps {
  room: PublicRoomState;
  joinUrl: string;
  isHost: boolean;
  hostHasPlayerSeat: boolean;
  onSwitchToPhoneView: () => void;
  onOpenControls: () => void;
  onStartGame: () => void;
  onAdvance: () => void;
  onTogglePause: () => void;
  onToggleSound: () => void;
  onPlayAgain: () => void;
  onKickPlayer: (id: string) => void;
  onAddBot: () => void;
  onOpenTutorial: () => void;
  onSendChat: (text: string) => void;
  myPlayerId?: string | null;
  onHostJoinAsPlayer: (name: string) => void;
  onLeave: () => void;
}

function formatTimer(ms: number | null, paused: boolean, pausedRem: number | null, enabled: boolean): string {
  if (!enabled) return 'Unlimited';
  const remaining = paused ? pausedRem : ms !== null ? Math.max(0, ms - Date.now()) : null;
  if (remaining === null) return 'Unlimited';
  const totalSec = Math.ceil(remaining / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function roleLabel(role: Role): string {
  switch (role) {
    case 'spy': return 'Spy';
    case 'doctor': return 'Doctor';
    case 'police': return 'Police';
    case 'citizen': return 'Citizen';
  }
}

export const MainScreenView: React.FC<MainScreenViewProps> = ({
  room,
  joinUrl,
  isHost,
  hostHasPlayerSeat,
  onSwitchToPhoneView,
  onOpenControls,
  onStartGame,
  onAdvance,
  onTogglePause,
  onToggleSound,
  onPlayAgain,
  onKickPlayer,
  onAddBot,
  onOpenTutorial,
  onSendChat,
  myPlayerId,
  onHostJoinAsPlayer,
  onLeave,
}) => {
  const [, setTick] = useState(0);
  const [copied, setCopied] = useState(false);
  const [hostQuickName, setHostQuickName] = useState('');
  const [showHostJoinInput, setShowHostJoinInput] = useState(false);
  const [showScoreboardModal, setShowScoreboardModal] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    const targetUrl = joinUrl || `${window.location.origin}/?room=${encodeURIComponent(room.code)}`;
    QRCode.toDataURL(targetUrl, {
      margin: 1,
      width: 280,
      color: {
        dark: '#080C16',
        light: '#EAE6DF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [joinUrl, room.code]);

  const timerText = formatTimer(
    room.phaseEndsAt,
    room.paused,
    room.pausedRemainingMs,
    room.settings.timersEnabled
  );

  const livingPlayers = room.players.filter((p) => p.alive);
  const citizenCount = Math.max(
    0,
    room.players.length - room.settings.spyCount - room.settings.doctorCount - room.settings.policeCount
  );
  const canStart =
    room.players.length >= 4 &&
    room.settings.spyCount >= 1 &&
    room.settings.spyCount < room.players.length - room.settings.spyCount &&
    room.settings.spyCount + room.settings.doctorCount + room.settings.policeCount <= room.players.length;

  const miniGameMeta = MINI_GAMES.find((m) => m.id === room.currentMiniGame) || MINI_GAMES[0];
  const topScore = room.leaderboard.length > 0 ? Math.max(...room.leaderboard.map((e) => e.roundScore)) : 0;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored inside restricted iframes
    }
  };

  return (
    <div className="relative z-10 flex min-h-screen flex-col">
      {/* Clean single-row top bar */}
      <header className="flex items-center justify-between gap-4 border-b border-[#1E2638]/70 bg-[#05070B]/45 px-6 py-4 backdrop-blur-sm sm:px-10">
        <button
          type="button"
          onClick={onLeave}
          className="font-display text-base font-semibold tracking-[0.14em] text-[#EAE6DF] hover:text-white whitespace-nowrap shrink-0 sm:text-lg"
        >
          SPY, MAYBE?
        </button>

        <div className="hidden items-center gap-3 text-sm text-[#A1AAB9] sm:flex">
          <span>Room <strong className="font-mono-tabular text-[#EAE6DF]">{room.code}</strong></span>
          {room.round > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>Round {room.round}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{livingPlayers.length} Alive</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isHost && hostHasPlayerSeat && (
            <button
              type="button"
              onClick={onSwitchToPhoneView}
              className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#2C364E] bg-[#101624] px-3 text-xs font-medium text-[#EAE6DF] hover:border-[#4B5A7A] whitespace-nowrap"
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">My Role View</span>
            </button>
          )}
          {room.statistics.roundHistory.length > 0 &&
            room.phase !== 'round_summary' &&
            room.phase !== 'game_over' && (
              <button
                type="button"
                onClick={() => setShowScoreboardModal(true)}
                aria-label="Round Scoreboard"
                className="flex h-10 items-center gap-1.5 rounded-lg border border-[#2B3750] bg-[#0D1424] px-3 text-xs font-medium text-[#EAE6DF] hover:border-[#9F2B34] whitespace-nowrap"
              >
                <BarChart3 className="h-3.5 w-3.5 text-[#8BB4F0]" />
                <span className="hidden md:inline">Scoreboard</span>
              </button>
            )}
          <button
            type="button"
            onClick={onOpenTutorial}
            aria-label="How to Play"
            className="flex h-10 items-center gap-1.5 rounded-lg border border-[#242E42] bg-[#0C111E] px-3 text-xs font-medium text-[#C8CFD9] hover:border-[#455370] hover:text-[#EAE6DF] whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden md:inline">How to Play</span>
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={room.settings.soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#242E42] bg-[#0C111E] text-[#C8CFD9] hover:border-[#455370]"
          >
            {room.settings.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          {isHost && (
            <button
              type="button"
              onClick={onOpenControls}
              className="flex min-h-[40px] items-center gap-2 rounded-lg border border-[#2C364E] bg-[#101624] px-3.5 text-xs font-medium text-[#EAE6DF] hover:border-[#9F2B34] whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Controls</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-8 sm:px-10">
        {/* LOBBY */}
        {room.phase === 'lobby' && (
          <div className="animate-reveal grid gap-8 lg:grid-cols-12 lg:items-start">
            {/* Left: Room Code + QR */}
            <div className="flex flex-col items-center rounded-xl border border-[#212A3E] bg-[#090D17]/88 p-8 text-center lg:col-span-5">
              <p className="text-xs font-medium text-[#98A2B3]">Scan with your phone to join</p>
              <div className="mt-5 rounded-xl bg-[#EAE6DF] p-3 shadow-lg">
                <img
                  src={qrDataUrl || `/api/qr?room=${encodeURIComponent(room.code)}`}
                  alt={`QR code to join room ${room.code}`}
                  className="h-52 w-52 sm:h-60 sm:w-60"
                />
              </div>
              <div className="mt-6">
                <p className="text-xs text-[#98A2B3]">Room Code</p>
                <p className="mt-1 font-mono-tabular text-5xl font-semibold tracking-[0.22em] text-[#EAE6DF]">
                  {room.code}
                </p>
              </div>
              <button
                type="button"
                onClick={copyLink}
                className="mt-5 flex min-h-[42px] items-center gap-2 rounded-lg border border-[#2C364E] bg-[#111725] px-4 text-xs font-medium text-[#EAE6DF] hover:border-[#495776]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#7BB89B]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Join Link Copied' : 'Copy Join Link'}</span>
              </button>
            </div>

            {/* Right: Players & Start */}
            <div className="flex flex-col rounded-xl border border-[#212A3E] bg-[#090D17]/88 p-6 sm:p-8 lg:col-span-7">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#1B2335] pb-4">
                <h1 className="font-display text-3xl font-semibold text-[#EAE6DF]">
                  Waiting for Players
                </h1>
                <span className="font-mono-tabular text-sm text-[#98A2B3]">
                  {room.players.length} / 20 joined
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#98A2B3]">
                <span>{room.settings.spyCount} Spy{room.settings.spyCount > 1 ? 's' : ''}</span>
                <span aria-hidden="true">·</span>
                <span>{room.settings.doctorCount} Doctor{room.settings.doctorCount !== 1 ? 's' : ''}</span>
                <span aria-hidden="true">·</span>
                <span>{room.settings.policeCount} Police</span>
                <span aria-hidden="true">·</span>
                <span>{citizenCount} Citizen{citizenCount !== 1 ? 's' : ''}</span>
              </div>

              {/* Player Roster */}
              <div className="mt-6 min-h-[200px]">
                {room.players.length === 0 ? (
                  <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-[#242E44] text-sm text-[#7D8799]">
                    Waiting for friends to scan the QR code or enter {room.code}...
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {room.players.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-lg border border-[#20293C] bg-[#0E1422] px-3.5 py-3"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${p.connected ? 'bg-[#6EA088]' : 'bg-[#647087]'}`}
                            title={p.connected ? 'Connected' : 'Reconnecting'}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#EAE6DF]">{p.name}</p>
                            {p.isHost && (
                              <p className="text-[11px] text-[#B89A9D]">Host</p>
                            )}
                          </div>
                        </div>
                        {isHost && !p.isHost && (
                          <button
                            type="button"
                            onClick={() => onKickPlayer(p.id)}
                            aria-label={`Remove ${p.name}`}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#6F798F] hover:text-[#E08A92]"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Host Actions */}
              {isHost && (
                <div className="mt-6 space-y-3 border-t border-[#1B2335] pt-5">
                  {!hostHasPlayerSeat && (
                    !showHostJoinInput ? (
                      <button
                        type="button"
                        onClick={() => setShowHostJoinInput(true)}
                        className="text-xs font-medium text-[#B8C1D1] underline decoration-[#424E66] underline-offset-4 hover:text-[#EAE6DF]"
                      >
                        Want to play too? Join this room as a player
                      </button>
                    ) : (
                      <form
                        className="flex gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (hostQuickName.trim()) {
                            onHostJoinAsPlayer(hostQuickName.trim());
                            setShowHostJoinInput(false);
                          }
                        }}
                      >
                        <input
                          type="text"
                          maxLength={22}
                          value={hostQuickName}
                          onChange={(e) => setHostQuickName(e.target.value)}
                          placeholder="Your player name"
                          className="min-h-[42px] flex-1 rounded-lg border border-[#283249] bg-[#0D1320] px-3 text-sm text-[#EAE6DF] outline-none focus:border-[#9F2B34]"
                        />
                        <button
                          type="submit"
                          className="min-h-[42px] rounded-lg border border-[#36425C] bg-[#161F31] px-4 text-xs font-semibold text-[#EAE6DF]"
                        >
                          Join
                        </button>
                      </form>
                    )
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={!canStart}
                      onClick={onStartGame}
                      className="flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#9F2B34] px-6 text-sm font-semibold text-[#F4F1EC] transition-colors hover:bg-[#B2333D] disabled:opacity-40"
                    >
                      <Play className="h-4 w-4" />
                      <span>Start Game</span>
                    </button>
                    <button
                      type="button"
                      disabled={room.players.length >= 20}
                      onClick={onAddBot}
                      className="flex min-h-[50px] items-center justify-center gap-2 rounded-lg border border-[#2C364E] bg-[#111725] px-4 text-sm font-medium text-[#EAE6DF] hover:border-[#495776] disabled:opacity-40"
                    >
                      <UserPlus className="h-4 w-4" />
                      <span>Add Bot</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenControls}
                      className="flex min-h-[50px] items-center justify-center gap-2 rounded-lg border border-[#2C364E] bg-[#111725] px-4 text-sm font-medium text-[#EAE6DF] hover:border-[#495776]"
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                      <span>Settings</span>
                    </button>
                  </div>
                  {!canStart && (
                    <p className="text-xs text-[#98A2B3]">
                      Need at least 4 players and valid role counts to begin.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ROLE REVEAL */}
        {room.phase === 'role_reveal' && (
          <div className="animate-reveal mx-auto max-w-2xl text-center">
            <p className="text-sm font-medium text-[#B89A9D]">Round 1</p>
            <h1 className="mt-3 font-display text-4xl font-semibold text-[#F2EEE8] sm:text-6xl" style={{ textWrap: 'balance' }}>
              Check Your Phones
            </h1>
            <p className="mt-5 text-lg text-[#B5BDCB]">
              Secret roles have been distributed privately. Keep your screen hidden from everyone else in the room.
            </p>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg border border-[#222B3F] bg-[#0B0F1A]/85 px-4 py-2.5 text-sm text-[#EAE6DF]"
                >
                  {p.name}
                </div>
              ))}
            </div>
            {isHost && (
              <div className="mt-10">
                <button
                  type="button"
                  onClick={onAdvance}
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-lg bg-[#9F2B34] px-8 text-sm font-semibold text-[#F4F1EC] hover:bg-[#B2333D]"
                >
                  <span>Begin First Night</span>
                  <FastForward className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* NIGHTTIME */}
        {room.phase === 'night' && (
          <div className="animate-reveal mx-auto w-full max-w-4xl text-center">
            <p className="text-sm text-[#B89A9D]">
              Night {room.round} · {miniGameMeta.title}
            </p>
            <h1 className="mt-2 font-display text-5xl font-semibold tracking-[0.06em] text-[#F2EEE8] sm:text-6xl">
              Night Has Fallen
            </h1>
            <p className="mt-4 text-base text-[#B2BAC8] sm:text-lg">
              Every player is completing tonight&apos;s activity on their phone. Keep eyes down and stay silent.
            </p>

            {/* Large readable timer */}
            <div className="mt-8 font-mono-tabular text-6xl font-semibold text-[#EAE6DF] sm:text-7xl">
              {room.paused ? 'PAUSED' : timerText}
            </div>

            {/* Neutral completion progress (never reveals roles!) */}
            <div className="mx-auto mt-10 max-w-2xl rounded-xl border border-[#1E273A] bg-[#080C15]/85 p-6">
              <div className="flex items-center justify-between text-xs text-[#98A2B3]">
                <span>Activity Progress</span>
                <span className="font-mono-tabular">
                  {livingPlayers.filter((p) => p.miniGameDone).length} / {livingPlayers.length} complete
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {livingPlayers.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm ${
                      p.miniGameDone
                        ? 'border-[#3C4B66] bg-[#141D2E] text-[#EAE6DF]'
                        : 'border-[#1C2436] bg-[#0C101B] text-[#8E98AB]'
                    }`}
                  >
                    <span className="truncate">{p.name}</span>
                    <span className="text-xs">{p.miniGameDone ? 'Done' : '…'}</span>
                  </div>
                ))}
              </div>
            </div>

            {isHost && (
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onTogglePause}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg border border-[#2C364E] bg-[#101624] px-5 text-sm font-medium text-[#EAE6DF]"
                >
                  {room.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  <span>{room.paused ? 'Resume' : 'Pause'}</span>
                </button>
                <button
                  type="button"
                  onClick={onAdvance}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-[#9F2B34] px-6 text-sm font-semibold text-[#F4F1EC] hover:bg-[#B2333D]"
                >
                  <span>End Night & Show Scores</span>
                  <FastForward className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* MINI-GAME LEADERBOARD (ALWAYS shown BEFORE Morning death announcement) */}
        {room.phase === 'leaderboard' && (
          <div className="animate-reveal mx-auto w-full max-w-3xl">
            <div className="text-center">
              <p className="text-sm text-[#B89A9D]">Night {room.round} · {miniGameMeta.title}</p>
              <h1 className="mt-2 font-display text-4xl font-semibold text-[#F2EEE8] sm:text-5xl">
                Activity Leaderboard
              </h1>
              <div className="mt-3 flex items-center justify-center gap-4 text-sm text-[#98A2B3]">
                <span>Highest Score: <strong className="font-mono-tabular text-[#EAE6DF]">{topScore}</strong></span>
                <span aria-hidden="true">·</span>
                <span>{room.leaderboard.length} Participants</span>
              </div>
            </div>

            <div className="mt-8 overflow-hidden rounded-xl border border-[#222C40] bg-[#080C15]/90">
              <div className="grid grid-cols-12 border-b border-[#1D2538] px-5 py-3 text-xs font-medium text-[#8C96A9]">
                <span className="col-span-2">Rank</span>
                <span className="col-span-5">Player</span>
                <span className="col-span-3 text-right">Round</span>
                <span className="col-span-2 text-right">Total</span>
              </div>
              <div className="divide-y divide-[#171E2E]">
                {room.leaderboard.map((entry) => (
                  <div key={entry.playerId} className="grid grid-cols-12 items-center px-5 py-3.5 text-sm">
                    <span className="col-span-2 flex items-center gap-1.5 font-mono-tabular font-semibold text-[#EAE6DF]">
                      {entry.rank === 1 && <Trophy className="h-4 w-4 text-[#D3A85A]" />}
                      #{entry.rank}
                    </span>
                    <span className="col-span-5 truncate font-medium text-[#EAE6DF]">{entry.name}</span>
                    <span className="col-span-3 text-right font-mono-tabular text-base font-semibold text-[#EAE6DF]">
                      {entry.roundScore}
                    </span>
                    <span className="col-span-2 text-right font-mono-tabular text-[#98A2B3]">
                      {entry.totalScore}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {isHost && (
              <div className="mt-8 text-center">
                <button
                  type="button"
                  onClick={onAdvance}
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-lg bg-[#9F2B34] px-8 text-sm font-semibold text-[#F4F1EC] hover:bg-[#B2333D]"
                >
                  <span>Reveal Morning Announcement</span>
                  <FastForward className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* MORNING ANNOUNCEMENT */}
        {room.phase === 'morning' && (
          <div className="animate-reveal mx-auto max-w-3xl text-center">
            <p className="text-sm text-[#B89A9D]">Morning · Round {room.round}</p>
            <h1
              className="mt-4 font-display text-4xl font-semibold leading-tight text-[#F2EEE8] sm:text-6xl"
              style={{ textWrap: 'balance' }}
            >
              {room.morningOutcome?.message || 'Morning has arrived.'}
            </h1>
            {room.morningOutcome?.victimName && (
              <p className="mt-5 text-base text-[#C48F94]">
                They are now a spectator for the remainder of the game.
              </p>
            )}
            {isHost && (
              <div className="mt-10">
                <button
                  type="button"
                  onClick={onAdvance}
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-lg bg-[#9F2B34] px-8 text-sm font-semibold text-[#F4F1EC] hover:bg-[#B2333D]"
                >
                  <span>Start Village Discussion</span>
                  <FastForward className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* DISCUSSION */}
        {room.phase === 'discussion' && (
          <div className="animate-reveal mx-auto w-full max-w-4xl text-center">
            <p className="text-sm text-[#B89A9D]">Village Discussion · Round {room.round}</p>
            <h1 className="mt-2 font-display text-4xl font-semibold text-[#F2EEE8] sm:text-5xl">
              Speak Carefully
            </h1>
            <div className="mt-7 font-mono-tabular text-7xl font-semibold text-[#EAE6DF] sm:text-8xl">
              {room.paused ? 'PAUSED' : timerText}
            </div>
            <p className="mt-4 text-sm text-[#A1AAB9]">
              Compare stories. Watch who hesitates. Decide whom you suspect before voting begins.
            </p>

            <div className="mt-10 flex flex-wrap justify-center gap-2.5">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className={`rounded-lg border px-4 py-2 text-sm ${
                    p.alive
                      ? 'border-[#273248] bg-[#0E1422]/90 text-[#EAE6DF]'
                      : 'border-[#1B1F29] bg-[#080A10]/70 text-[#5B6475] line-through'
                  }`}
                >
                  {p.name}
                </div>
              ))}
            </div>

            <div className="mx-auto mt-8 max-w-xl text-left">
              <VillageChat
                title="Village Discussion"
                subtitle={`${livingPlayers.length} speaking`}
                messages={room.chatMessages}
                myPlayerId={myPlayerId}
                typingName={room.botTypingName}
                disabled={!myPlayerId}
                placeholder={myPlayerId ? 'Send a message to the group...' : 'Players can chat from their phones'}
                onSend={onSendChat}
              />
            </div>

            {isHost && (
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onTogglePause}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-[#2C364E] bg-[#101624] px-5 text-sm font-medium text-[#EAE6DF]"
                >
                  {room.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  <span>{room.paused ? 'Resume' : 'Pause'}</span>
                </button>
                <button
                  type="button"
                  onClick={onAdvance}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#9F2B34] px-8 text-sm font-semibold text-[#F4F1EC] hover:bg-[#B2333D]"
                >
                  <span>Begin Voting</span>
                  <FastForward className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* VOTING & RUNOFF VOTING */}
        {(room.phase === 'voting' || room.phase === 'runoff_voting') && (
          <div className="animate-reveal mx-auto w-full max-w-3xl text-center">
            <p className="text-sm text-[#B89A9D]">
              {room.phase === 'runoff_voting' ? 'Tie-Breaker Runoff Vote' : 'Private Vote'} · Round {room.round}
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold text-[#F2EEE8] sm:text-5xl">
              {room.phase === 'runoff_voting' ? 'Vote Between Tied Suspects' : 'Cast Your Vote'}
            </h1>
            <p className="mt-3 text-base text-[#A8B2C2]">
              Submit your choice privately on your phone. Votes remain hidden until everyone finishes.
            </p>

            <div className="mt-7 font-mono-tabular text-6xl font-semibold text-[#EAE6DF]">
              {room.paused ? 'PAUSED' : timerText}
            </div>

            {room.phase === 'runoff_voting' && room.runoffCandidates.length > 0 && (
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {room.runoffCandidates.map((c) => (
                  <span
                    key={c.id}
                    className="rounded-lg border border-[#7A3138] bg-[#221014] px-5 py-2.5 font-display text-lg text-[#EAE6DF]"
                  >
                    {c.name}
                  </span>
                ))}
              </div>
            )}

            <div className="mx-auto mt-8 max-w-lg rounded-xl border border-[#222B3F] bg-[#080C15]/88 p-5">
              <div className="flex items-center justify-between text-xs text-[#98A2B3]">
                <span>Votes Cast</span>
                <span className="font-mono-tabular text-sm font-semibold text-[#EAE6DF]">
                  {room.voteProgress.cast} of {room.voteProgress.total}
                </span>
              </div>
              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#151C2B]">
                <div
                  className="h-full bg-[#9F2B34] transition-all duration-300"
                  style={{
                    width: `${room.voteProgress.total > 0 ? (room.voteProgress.cast / room.voteProgress.total) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>

            {isHost && (
              <div className="mt-8 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={onAdvance}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#9F2B34] px-7 text-sm font-semibold text-[#F4F1EC] hover:bg-[#B2333D]"
                >
                  <span>Close Voting & Show Results</span>
                  <FastForward className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* VOTE RESULTS */}
        {room.phase === 'vote_results' && room.voteResults && (
          <div className="animate-reveal mx-auto w-full max-w-3xl">
            <div className="text-center">
              <p className="text-sm text-[#B89A9D]">
                {room.voteResults.isRunoff ? 'Runoff Results' : 'Voting Results'} · Round {room.round}
              </p>
              <h1 className="mt-2 font-display text-4xl font-semibold text-[#F2EEE8] sm:text-5xl">
                {room.voteResults.outcome === 'eliminated'
                  ? `${room.voteResults.eliminatedName} Chosen`
                  : room.voteResults.outcome === 'tie_runoff'
                    ? 'It Is a Tie'
                    : room.voteResults.outcome === 'tie_no_elimination'
                      ? 'Deadlock — No Elimination'
                      : 'Elimination Skipped'}
              </h1>
            </div>

            <div className="mt-8 space-y-3 rounded-xl border border-[#222B3F] bg-[#080C15]/90 p-6">
              {room.voteResults.tallies.map((t) => {
                const maxVotes = Math.max(1, room.voteResults!.eligibleVoters);
                const pct = (t.votes / maxVotes) * 100;
                const isWinner = room.voteResults!.eliminatedId === t.playerId;
                return (
                  <div key={t.playerId} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className={isWinner ? 'font-semibold text-[#F2EEE8]' : 'text-[#C8CFD9]'}>
                        {t.name}
                      </span>
                      <span className="font-mono-tabular font-semibold text-[#EAE6DF]">
                        {t.votes} vote{t.votes !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-[#151D2C]">
                      <div
                        className={`h-full transition-all duration-500 ${isWinner ? 'bg-[#9F2B34]' : 'bg-[#455573]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="border-t border-[#1A2233] pt-3">
                <div className="flex items-center justify-between text-sm text-[#98A2B3]">
                  <span>Skip Elimination</span>
                  <span className="font-mono-tabular">{room.voteResults.skipVotes} vote{room.voteResults.skipVotes !== 1 ? 's' : ''}</span>
                </div>
              </div>
            </div>

            {isHost && (
              <div className="mt-8 text-center">
                <button
                  type="button"
                  onClick={onAdvance}
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-lg bg-[#9F2B34] px-8 text-sm font-semibold text-[#F4F1EC] hover:bg-[#B2333D]"
                >
                  <span>
                    {room.voteResults.outcome === 'tie_runoff'
                      ? 'Begin Runoff Vote'
                      : room.voteResults.outcome === 'eliminated'
                        ? 'Reveal Verdict'
                        : 'View Round Scoreboard'}
                  </span>
                  <FastForward className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* ELIMINATION ANNOUNCEMENT */}
        {room.phase === 'elimination' && room.eliminationAnnouncement && (
          <div className="animate-reveal mx-auto max-w-3xl text-center">
            <p className="text-sm text-[#B89A9D]">Eliminated</p>
            <h1 className="mt-2 font-display text-5xl font-semibold text-[#F2EEE8] sm:text-6xl">
              {room.eliminationAnnouncement.playerName}
            </h1>
            <div
              className={`mx-auto mt-8 inline-block rounded-xl border px-10 py-6 font-display text-3xl font-semibold tracking-wide sm:text-4xl ${
                room.eliminationAnnouncement.wasSpy
                  ? 'border-[#B83B45] bg-[#2D1014]/90 text-[#F2D5D7]'
                  : 'border-[#3A4862] bg-[#101726]/90 text-[#EAE6DF]'
              }`}
            >
              {room.eliminationAnnouncement.verdictText}
            </div>
            <p className="mt-6 text-sm text-[#98A2B3]">
              Their exact role remains confidential until the game concludes.
            </p>
            {isHost && (
              <div className="mt-10">
                <button
                  type="button"
                  onClick={onAdvance}
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-lg bg-[#9F2B34] px-8 text-sm font-semibold text-[#F4F1EC] hover:bg-[#B2333D]"
                >
                  <span>View Round Scoreboard</span>
                  <FastForward className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* ROUND SUMMARY SCOREBOARD */}
        {room.phase === 'round_summary' && (
          <div className="animate-reveal mx-auto w-full max-w-5xl space-y-6">
            <div className="text-center">
              <p className="text-sm font-medium text-[#B89A9D]">End of Round {room.round}</p>
              <h1 className="mt-2 font-display text-4xl font-semibold tracking-wide text-[#F2EEE8] sm:text-5xl">
                Round {room.round} Scoreboard
              </h1>
              <p className="mt-2 text-sm text-[#98A2B3]">
                {livingPlayers.length} players remain. Previous round stats stay visible as the game continues.
              </p>
            </div>

            <RoundScoreboard room={room} showPlayerScores />

            {isHost ? (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={onAdvance}
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-lg bg-[#9F2B34] px-8 text-sm font-semibold text-[#F4F1EC] hover:bg-[#B2333D]"
                >
                  <span>Advance to Round {room.round + 1}</span>
                  <FastForward className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <p className="text-center text-xs text-[#8993A6]">
                Waiting for the host to start Round {room.round + 1}...
              </p>
            )}
          </div>
        )}

        {/* GAME OVER — Full Role Reveal, Final Leaderboard & Stats */}
        {room.phase === 'game_over' && (
          <div className="animate-reveal mx-auto w-full max-w-5xl space-y-8">
            <div className="text-center">
              <p className="text-sm font-medium text-[#B89A9D]">Case Closed</p>
              <h1 className="mt-2 font-display text-5xl font-semibold tracking-wide text-[#F2EEE8] sm:text-6xl">
                {room.winner === 'spies' ? 'Spies Win' : 'Citizens Win'}
              </h1>
              <p className="mt-2 text-sm text-[#98A2B3]">
                Played {room.statistics.totalRounds} {room.statistics.totalRounds === 1 ? 'round' : 'rounds'} · Starting a new game reshuffles all roles completely at random.
              </p>
            </div>

            <RoundScoreboard room={room} showPlayerScores={false} />

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Revealed Roles */}
              <div className="rounded-xl border border-[#222B3F] bg-[#080C15]/90 p-6">
                <h2 className="font-display text-xl font-semibold text-[#EAE6DF]">Full Role Reveal</h2>
                <div className="mt-4 divide-y divide-[#182032]">
                  {room.players.map((p) => (
                    <div key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                      <span className={p.alive ? 'text-[#EAE6DF]' : 'text-[#848E9F]'}>
                        {p.name} {!p.alive ? '· Eliminated' : ''}
                      </span>
                      <span
                        className={`font-semibold ${
                          p.roleRevealed === 'spy' ? 'text-[#E07C84]' : 'text-[#BFC7D5]'
                        }`}
                      >
                        {p.roleRevealed ? roleLabel(p.roleRevealed) : 'Unknown'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Final Mini-Game Leaderboard */}
              <div className="rounded-xl border border-[#222B3F] bg-[#080C15]/90 p-6">
                <h2 className="font-display text-xl font-semibold text-[#EAE6DF]">Final Activity Scores</h2>
                <p className="mt-1 text-xs text-[#98A2B3]">
                  Highest Single Round: {room.statistics.highestSingleScore} ({room.statistics.highestSingleScorePlayer})
                </p>
                <div className="mt-4 divide-y divide-[#182032]">
                  {[...room.players]
                    .sort((a, b) => b.totalScore - a.totalScore)
                    .map((p, idx) => (
                      <div key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                        <span className="flex items-center gap-2 text-[#EAE6DF]">
                          <span className="font-mono-tabular text-xs text-[#7D8799]">#{idx + 1}</span>
                          <span>{p.name}</span>
                        </span>
                        <span className="font-mono-tabular font-semibold text-[#EAE6DF]">{p.totalScore}</span>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            {isHost && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={onPlayAgain}
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-lg bg-[#9F2B34] px-8 text-sm font-semibold text-[#F4F1EC] hover:bg-[#B2333D]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Play Again</span>
                </button>
              </div>
            )}
          </div>
        )}
      </main>
      <RoundScoreboardModal
        open={showScoreboardModal}
        onClose={() => setShowScoreboardModal(false)}
        room={room}
      />
    </div>
  );
};
