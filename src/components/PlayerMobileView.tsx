import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  FastForward,
  Monitor,
  Search,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PrivatePlayerState, PublicRoomState, Role } from '../shared/types';
import { MiniGameRunner } from './MiniGames';
import { VillageChat } from './VillageChat';
import { RoundScoreboard, RoundScoreboardModal } from './RoundScoreboard';
import { soundEngine } from '../audio/soundEngine';

interface PlayerMobileViewProps {
  room: PublicRoomState;
  me: PrivatePlayerState;
  isHost: boolean;
  onSwitchToMainScreen?: () => void;
  onOpenTutorial: () => void;
  onHostAdvance?: () => void;
  onToggleSound: () => void;
  onAckRole: () => void;
  onSubmitMiniGameScore: (score: number) => void;
  onSubmitNightAction: (targetId: string) => void;
  onVote: (targetId: string) => void;
  onSendChat: (text: string) => void;
  onSendSpyChat: (text: string) => void;
  onLeave: () => void;
}

const ROLE_INFO: Record<Role, { title: string; summary: string; accent: string }> = {
  spy: {
    title: 'Spy',
    summary: 'Coordinate with your fellow spies each night to eliminate one player without being caught.',
    accent: 'text-[#E07C84]',
  },
  doctor: {
    title: 'Doctor',
    summary: 'Each night, secretly protect one living player (including yourself) from the spies.',
    accent: 'text-[#A6D0BC]',
  },
  police: {
    title: 'Police Officer',
    summary: 'Each night, secretly investigate one player to learn whether they are a spy.',
    accent: 'text-[#9DC0E6]',
  },
  citizen: {
    title: 'Citizen',
    summary: 'Stay observant, complete night activities, discuss carefully, and vote out the spies.',
    accent: 'text-[#D6DCE6]',
  },
};

export const PlayerMobileView: React.FC<PlayerMobileViewProps> = ({
  room,
  me,
  isHost,
  onSwitchToMainScreen,
  onOpenTutorial,
  onHostAdvance,
  onToggleSound,
  onAckRole,
  onSubmitMiniGameScore,
  onSubmitNightAction,
  onVote,
  onSendChat,
  onSendSpyChat,
  onLeave,
}) => {
  const [roleVisible, setRoleVisible] = useState(false);
  const [showScoreboardModal, setShowScoreboardModal] = useState(false);
  const [nightTab, setNightTab] = useState<'activity' | 'private'>('activity');
  // Local-only suspicion checklist for Citizens so every player has identical chrome & interactions
  const [citizenNotes, setCitizenNotes] = useState<Record<string, 'unsure' | 'suspect' | 'trust'>>({});

  const livingPlayers = room.players.filter((p) => p.alive);
  const votablePlayers =
    room.phase === 'runoff_voting'
      ? room.runoffCandidates.filter((c) => c.id !== me.playerId)
      : livingPlayers.filter((p) => p.id !== me.playerId);

  const roleMeta = me.role ? ROLE_INFO[me.role] : null;
  const isSpectator = !me.alive && room.phase !== 'lobby' && room.phase !== 'game_over';

  return (
    <div className="relative z-10 flex min-h-screen flex-col">
      {/* Compact mobile header (< 15% viewport height) */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#1D2638] bg-[#060912]/90 px-4 backdrop-blur-md">
        <button
          type="button"
          onClick={onLeave}
          className="font-display text-sm font-semibold tracking-[0.12em] text-[#EAE6DF] whitespace-nowrap"
        >
          SPY, MAYBE?
        </button>
        <div className="flex items-center gap-2">
          <span className="font-mono-tabular text-xs text-[#98A2B3]">{room.code}</span>
          {isHost && onSwitchToMainScreen && (
            <button
              type="button"
              onClick={onSwitchToMainScreen}
              aria-label="Switch to Main Screen"
              className="flex h-9 items-center gap-1 rounded-md border border-[#2A344B] bg-[#111725] px-2.5 text-xs text-[#EAE6DF]"
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>Screen</span>
            </button>
          )}
          {room.statistics.roundHistory.length > 0 &&
            room.phase !== 'round_summary' &&
            room.phase !== 'game_over' && (
              <button
                type="button"
                onClick={() => setShowScoreboardModal(true)}
                aria-label="Scoreboard"
                className="flex h-9 w-9 items-center justify-center rounded-md border border-[#2B3750] bg-[#0D1424] text-[#8BB4F0]"
              >
                <BarChart3 className="h-4 w-4" />
              </button>
            )}
          <button
            type="button"
            onClick={onOpenTutorial}
            aria-label="How to Play"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-[#242D42] bg-[#0E1320] text-[#C8CFD9]"
          >
            <BookOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              onToggleSound();
            }}
            aria-label="Toggle sound"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-[#242D42] bg-[#0E1320] text-[#C8CFD9]"
          >
            {room.settings.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-5">
        {/* Identity row */}
        <div className="mb-4 flex items-center justify-between text-xs text-[#98A2B3]">
          <span className="font-medium text-[#EAE6DF]">{me.name}</span>
          <span>
            {room.phase === 'lobby'
              ? 'Waiting'
              : isSpectator
                ? 'Spectator'
                : `Round ${room.round}`}
          </span>
        </div>

        {/* LOBBY */}
        {room.phase === 'lobby' && (
          <div className="flex flex-1 flex-col justify-center space-y-4">
            <div className="rounded-xl border border-[#20293C] bg-[#090D17]/90 p-6 text-center">
              <h1 className="font-display text-3xl font-semibold text-[#EAE6DF]">You&apos;re In</h1>
              <p className="mt-2 text-sm text-[#A1AAB9]">
                Room <strong className="font-mono-tabular text-[#EAE6DF]">{room.code}</strong> · {room.players.length} connected
              </p>
              <p className="mt-4 text-xs text-[#8993A6]">
                Watch the main screen while the host sets up the game. Keep this tab open on your phone.
              </p>
            </div>
            <VillageChat
              title="Lobby Chat"
              messages={room.chatMessages}
              myPlayerId={me.playerId}
              typingName={room.botTypingName}
              placeholder="Say hi to the group..."
              onSend={onSendChat}
              compact
            />
          </div>
        )}

        {/* ROLE REVEAL */}
        {room.phase === 'role_reveal' && roleMeta && (
          <div className="flex flex-1 flex-col justify-center space-y-5">
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                setRoleVisible((v) => !v);
              }}
              className="flex min-h-[290px] w-full flex-col items-center justify-center rounded-xl border border-[#2B354D] bg-[#0A0E19]/95 p-6 text-center transition-colors active:bg-[#111726]"
            >
              {!roleVisible ? (
                <>
                  <Eye className="h-9 w-9 text-[#98A2B3]" />
                  <h2 className="mt-4 font-display text-2xl font-semibold text-[#EAE6DF]">
                    Tap to Reveal Role
                  </h2>
                  <p className="mt-2 text-xs text-[#8993A6]">
                    Make sure nobody else can see your screen.
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs text-[#98A2B3]">Your Secret Role</p>
                  <h2 className={`mt-2 font-display text-4xl font-semibold ${roleMeta.accent}`}>
                    {roleMeta.title}
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-[#C8CFD9]">
                    {roleMeta.summary}
                  </p>

                  {me.role === 'spy' && (
                    <div className="mt-5 w-full rounded-lg border border-[#4D252B] bg-[#1B0E12] p-3 text-xs text-[#E4BCC0]">
                      {me.fellowSpies.length > 0 ? (
                        <>
                          Fellow {me.fellowSpies.length === 1 ? 'Spy' : 'Spies'}:{' '}
                          <strong className="text-[#F5E4E6]">
                            {me.fellowSpies.map((s) => s.name).join(', ')}
                          </strong>
                        </>
                      ) : (
                        'You are the only Spy.'
                      )}
                    </div>
                  )}

                  <span className="mt-6 inline-flex items-center gap-1.5 text-xs text-[#8993A6]">
                    <EyeOff className="h-3.5 w-3.5" />
                    Tap to hide again
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setRoleVisible(false);
                onAckRole();
              }}
              className={`min-h-[48px] w-full rounded-lg text-sm font-semibold transition-colors ${
                me.roleAcknowledged
                  ? 'border border-[#384660] bg-[#141C2B] text-[#C8CFD9]'
                  : 'bg-[#9F2B34] text-[#F4F1EC] hover:bg-[#B2333D]'
              }`}
            >
              {me.roleAcknowledged ? 'Ready — Waiting for Night' : 'I Have Seen My Role'}
            </button>
          </div>
        )}

        {/* SPECTATOR STATE (during Night/Voting/Discussion) */}
        {isSpectator && (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-[#222838] bg-[#080B12]/90 p-7 text-center">
            <h2 className="font-display text-2xl font-semibold text-[#C8CFD9]">
              You Are a Spectator
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#8C96A9]">
              You have been eliminated and can no longer vote or take night actions. Watch the main screen to follow the rest of the game.
            </p>
            {room.phase === 'leaderboard' && (
              <p className="mt-5 text-xs text-[#B89A9D]">Check the main screen for Night {room.round} scores.</p>
            )}
          </div>
        )}

        {/* NIGHT PHASE (Living players) */}
        {room.phase === 'night' && me.alive && (
          <div className="flex flex-1 flex-col space-y-4">
            {/* Identical two-tab layout for ALL roles so phone activity never exposes special roles */}
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#1E2638] bg-[#0B0F1A] p-1">
              <button
                type="button"
                onClick={() => setNightTab('activity')}
                className={`min-h-[42px] rounded-md text-xs font-semibold transition-colors ${
                  nightTab === 'activity'
                    ? 'bg-[#1A2438] text-[#EAE6DF]'
                    : 'text-[#8993A6] hover:text-[#EAE6DF]'
                }`}
              >
                Activity {me.myMiniGameDone ? '· Done' : ''}
              </button>
              <button
                type="button"
                onClick={() => setNightTab('private')}
                className={`min-h-[42px] rounded-md text-xs font-semibold transition-colors ${
                  nightTab === 'private'
                    ? 'bg-[#1A2438] text-[#EAE6DF]'
                    : 'text-[#8993A6] hover:text-[#EAE6DF]'
                }`}
              >
                Dossier
              </button>
            </div>

            {nightTab === 'activity' ? (
              <MiniGameRunner
                key={`${room.round}-${room.currentMiniGame}-${room.miniGameSeed}`}
                gameId={room.currentMiniGame}
                seed={room.miniGameSeed}
                durationSeconds={room.settings.miniGameDuration}
                completed={me.myMiniGameDone}
                submittedScore={me.myRoundScore}
                onComplete={onSubmitMiniGameScore}
              />
            ) : (
              <div className="space-y-4 rounded-xl border border-[#20283A] bg-[#0A0E18]/92 p-4">
                {/* SPY INTERFACE */}
                {me.role === 'spy' && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="font-display text-lg font-semibold text-[#E07C84]">
                        Spy Coordination
                      </h3>
                      <p className="mt-1 text-xs text-[#98A2B3]">
                        Select a target to eliminate tonight. Agree together — ties result in no elimination.
                      </p>
                    </div>

                    {/* Team consensus status */}
                    <div className="rounded-lg border border-[#3B2127] bg-[#160D11] p-3 text-xs">
                      <p className="font-medium text-[#E4C2C5]">
                        {me.spyConsensusStatus === 'unanimous' && `Agreed target: ${me.spyProjectedTargetName}`}
                        {me.spyConsensusStatus === 'disagree_majority' && `Spies disagree — majority currently favors ${me.spyProjectedTargetName}`}
                        {me.spyConsensusStatus === 'disagree_tie' && 'Spies disagree — currently tied (nobody will die)'}
                        {me.spyConsensusStatus === 'waiting' && 'No spy target selected yet.'}
                      </p>
                      <div className="mt-2 space-y-1 text-[#B79DA0]">
                        {me.spySelections.map((s) => (
                          <div key={s.spyId} className="flex justify-between">
                            <span>{s.spyName}</span>
                            <span className="text-[#EAE6DF]">{s.targetName || 'Not selected'}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      {livingPlayers.map((p) => {
                        const selected = me.mySpyTargetId === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onSubmitNightAction(p.id)}
                            className={`flex min-h-[48px] w-full items-center justify-between rounded-lg border px-4 text-sm transition-colors ${
                              selected
                                ? 'border-[#C43E49] bg-[#3B171D] font-semibold text-[#F4E8E9]'
                                : 'border-[#232C40] bg-[#101624] text-[#EAE6DF] hover:border-[#495776]'
                            }`}
                          >
                            <span>{p.name}</span>
                            {selected && <Check className="h-4 w-4 text-[#E07C84]" />}
                          </button>
                        );
                      })}
                    </div>

                    {me.fellowSpies.some((s) => s.alive) && (
                      <div className="pt-2">
                        <VillageChat
                          title="Private Spy Chat"
                          subtitle="Spies only"
                          messages={me.spyChatMessages}
                          myPlayerId={me.playerId}
                          placeholder="Coordinate tonight's target..."
                          onSend={onSendSpyChat}
                          compact
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* DOCTOR INTERFACE */}
                {me.role === 'doctor' && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-[#A6D0BC]">
                        <Shield className="h-4 w-4" />
                        <span>Protect a Player</span>
                      </h3>
                      <p className="mt-1 text-xs text-[#98A2B3]">
                        Choose one player to save tonight. You may protect yourself or repeat a past choice.
                      </p>
                    </div>
                    <div className="space-y-2">
                      {livingPlayers.map((p) => {
                        const selected = me.myDoctorTargetId === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onSubmitNightAction(p.id)}
                            className={`flex min-h-[48px] w-full items-center justify-between rounded-lg border px-4 text-sm transition-colors ${
                              selected
                                ? 'border-[#6EA088] bg-[#152822] font-semibold text-[#E8F5EF]'
                                : 'border-[#232C40] bg-[#101624] text-[#EAE6DF] hover:border-[#495776]'
                            }`}
                          >
                            <span>{p.name}{p.id === me.playerId ? ' (You)' : ''}</span>
                            {selected && <Check className="h-4 w-4 text-[#A6D0BC]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* POLICE INTERFACE */}
                {me.role === 'police' && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-[#9DC0E6]">
                        <Search className="h-4 w-4" />
                        <span>Investigate a Player</span>
                      </h3>
                      <p className="mt-1 text-xs text-[#98A2B3]">
                        Choose one player tonight to learn privately whether they are a spy.
                      </p>
                    </div>

                    {me.myPoliceTargetId && me.lastInvestigation && (
                      <div
                        className={`rounded-lg border p-3.5 text-sm ${
                          me.lastInvestigation.isSpy
                            ? 'border-[#9F2B34] bg-[#241014] text-[#F2CFD2]'
                            : 'border-[#3A4D6B] bg-[#111B2D] text-[#D8E2F0]'
                        }`}
                      >
                        <p className="text-xs text-[#A6B0C0]">{me.lastInvestigation.targetName}</p>
                        <p className="mt-1 font-semibold">{me.lastInvestigation.verdict}</p>
                      </div>
                    )}

                    <div className="space-y-2">
                      {livingPlayers.map((p) => {
                        const selected = me.myPoliceTargetId === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            disabled={me.myPoliceTargetId !== null}
                            onClick={() => onSubmitNightAction(p.id)}
                            className={`flex min-h-[48px] w-full items-center justify-between rounded-lg border px-4 text-sm transition-colors disabled:opacity-60 ${
                              selected
                                ? 'border-[#648AB8] bg-[#142033] font-semibold text-[#EAE6DF]'
                                : 'border-[#232C40] bg-[#101624] text-[#EAE6DF] hover:border-[#495776]'
                            }`}
                          >
                            <span>{p.name}</span>
                            {selected && <Check className="h-4 w-4 text-[#9DC0E6]" />}
                          </button>
                        );
                      })}
                    </div>

                    {me.policeHistory.length > 0 && (
                      <div className="border-t border-[#1D2638] pt-3">
                        <p className="mb-2 text-xs text-[#8993A6]">Previous Investigations</p>
                        <div className="space-y-1.5 text-xs">
                          {me.policeHistory.map((h, i) => (
                            <div key={i} className="flex justify-between text-[#C8CFD9]">
                              <span>R{h.round} · {h.targetName}</span>
                              <span className={h.isSpy ? 'text-[#E07C84]' : 'text-[#9DC0E6]'}>
                                {h.isSpy ? 'SPY' : 'Not Spy'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* CITIZEN INTERFACE — Identical layout so onlookers cannot distinguish roles */}
                {me.role === 'citizen' && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="font-display text-lg font-semibold text-[#EAE6DF]">
                        Field Notes
                      </h3>
                      <p className="mt-1 text-xs text-[#98A2B3]">
                        Track your personal suspicions privately while waiting for morning.
                      </p>
                    </div>
                    <div className="space-y-2">
                      {livingPlayers.map((p) => {
                        const mark = citizenNotes[p.id] || 'unsure';
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              const next = mark === 'unsure' ? 'suspect' : mark === 'suspect' ? 'trust' : 'unsure';
                              setCitizenNotes((prev) => ({ ...prev, [p.id]: next }));
                            }}
                            className={`flex min-h-[48px] w-full items-center justify-between rounded-lg border px-4 text-sm transition-colors ${
                              mark === 'suspect'
                                ? 'border-[#6E3036] bg-[#1E1014] text-[#E6BEC2]'
                                : mark === 'trust'
                                  ? 'border-[#385247] bg-[#101C18] text-[#CFE6DA]'
                                  : 'border-[#232C40] bg-[#101624] text-[#EAE6DF]'
                            }`}
                          >
                            <span>{p.name}</span>
                            <span className="text-xs text-[#98A2B3]">
                              {mark === 'suspect' ? 'Suspect' : mark === 'trust' ? 'Trusted' : 'Tap to mark'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* LEADERBOARD / MORNING / DISCUSSION / VOTE RESULTS / ELIMINATION */}
        {me.alive &&
          (room.phase === 'leaderboard' ||
            room.phase === 'morning' ||
            room.phase === 'discussion' ||
            room.phase === 'vote_results' ||
            room.phase === 'elimination') && (
            <div className="flex flex-1 flex-col space-y-4">
              <div className="flex flex-col items-center justify-center rounded-xl border border-[#20293C] bg-[#090D17]/90 p-6 text-center">
                <p className="text-xs text-[#B89A9D]">
                  {room.phase === 'discussion' ? 'Discuss with everyone' : 'Look at the main screen'}
                </p>
                <h2 className="mt-1.5 font-display text-2xl font-semibold text-[#EAE6DF]">
                  {room.phase === 'leaderboard' && 'Night Scores Revealed'}
                  {room.phase === 'morning' && 'Morning Announcement'}
                  {room.phase === 'discussion' && 'Village Discussion'}
                  {room.phase === 'vote_results' && 'Voting Results'}
                  {room.phase === 'elimination' && 'Verdict Announced'}
                </h2>
                {room.phase === 'morning' && room.morningOutcome && (
                  <p className="mt-3 text-sm text-[#C8CFD9]">{room.morningOutcome.message}</p>
                )}
                {room.phase === 'leaderboard' && room.leaderboard.length > 0 && (
                  <div className="mt-4 w-full divide-y divide-[#171E2E] rounded-lg border border-[#1E2638] bg-[#0C111D] text-xs">
                    {room.leaderboard.slice(0, 6).map((entry) => (
                      <div key={entry.playerId} className="flex items-center justify-between px-3 py-2">
                        <span className="text-[#EAE6DF]">
                          <strong className="mr-1.5 font-mono-tabular text-[#8993A6]">#{entry.rank}</strong>
                          {entry.name}
                        </span>
                        <span className="font-mono-tabular font-semibold text-[#EAE6DF]">{entry.roundScore}</span>
                      </div>
                    ))}
                  </div>
                )}
                {room.phase === 'vote_results' && room.voteResults && (
                  <p className="mt-3 text-xs text-[#C8CFD9]">
                    {room.voteResults.outcome === 'eliminated'
                      ? `${room.voteResults.eliminatedName} received the most votes.`
                      : room.voteResults.outcome === 'tie_runoff'
                        ? 'Tie! Prepare for a runoff vote.'
                        : room.voteResults.outcome === 'tie_no_elimination'
                          ? 'Second tie — nobody eliminated.'
                          : 'Majority skipped elimination.'}
                  </p>
                )}
                {room.phase === 'elimination' && room.eliminationAnnouncement && (
                  <p className="mt-3 font-display text-lg text-[#EAE6DF]">
                    {room.eliminationAnnouncement.playerName}: {room.eliminationAnnouncement.verdictText}
                  </p>
                )}
                {roleMeta && (
                  <button
                    type="button"
                    onClick={() => setRoleVisible((v) => !v)}
                    className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#293349] bg-[#111725] px-4 text-xs text-[#BFC7D5]"
                  >
                    {roleVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{roleVisible ? `${roleMeta.title} (Tap to hide)` : 'Peek at my role'}</span>
                  </button>
                )}
              </div>

              {(room.phase === 'discussion' || room.phase === 'morning') && (
                <VillageChat
                  title="Village Chat"
                  subtitle={`${livingPlayers.length} alive`}
                  messages={room.chatMessages}
                  myPlayerId={me.playerId}
                  typingName={room.botTypingName}
                  placeholder="Share clues or accuse someone..."
                  onSend={onSendChat}
                />
              )}
            </div>
          )}

        {/* VOTING & RUNOFF VOTING */}
        {me.alive && (room.phase === 'voting' || room.phase === 'runoff_voting') && (
          <div className="flex flex-1 flex-col space-y-4">
            <div className="text-center">
              <p className="text-xs text-[#B89A9D]">
                {room.phase === 'runoff_voting' ? 'Runoff Tie-Breaker' : 'Private Ballot'}
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-[#EAE6DF]">
                Who Do You Suspect?
              </h2>
              <p className="mt-1 text-xs text-[#98A2B3]">
                {me.myVoteTargetId ? 'Vote recorded. You may change it until voting closes.' : 'Your vote stays completely secret.'}
              </p>
            </div>

            <div className="space-y-2.5">
              {votablePlayers.map((p) => {
                const selected = me.myVoteTargetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      soundEngine.unlock();
                      onVote(p.id);
                    }}
                    className={`flex min-h-[52px] w-full items-center justify-between rounded-lg border px-4 text-sm font-medium transition-colors ${
                      selected
                        ? 'border-[#C43E49] bg-[#3B171D] text-[#F4E8E9]'
                        : 'border-[#232C40] bg-[#101624] text-[#EAE6DF] hover:border-[#4A597A]'
                    }`}
                  >
                    <span>{p.name}</span>
                    {selected && <Check className="h-4 w-4 text-[#E07C84]" />}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  onVote('skip');
                }}
                className={`mt-2 flex min-h-[52px] w-full items-center justify-between rounded-lg border px-4 text-sm font-medium transition-colors ${
                  me.myVoteTargetId === 'skip'
                    ? 'border-[#6D7C99] bg-[#1B2436] text-[#EAE6DF]'
                    : 'border-[#232C40] bg-[#0B0F1A] text-[#A8B2C2] hover:border-[#465572]'
                }`}
              >
                <span>Skip Elimination</span>
                {me.myVoteTargetId === 'skip' && <Check className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}

        {/* ROUND SUMMARY SCOREBOARD (visible to living players & spectators) */}
        {room.phase === 'round_summary' && (
          <div className="flex flex-1 flex-col space-y-4">
            <div className="rounded-xl border border-[#222B3F] bg-[#090D17]/92 p-5 text-center">
              <p className="text-xs text-[#B89A9D]">End of Round {room.round}</p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-[#F2EEE8]">
                Round {room.round} Scoreboard
              </h2>
              <p className="mt-1 text-xs text-[#98A2B3]">
                {livingPlayers.length} players still alive. Stats from all previous rounds stay saved.
              </p>
            </div>
            <RoundScoreboard room={room} compact showPlayerScores={false} />
            <VillageChat
              title="Between-Round Chat"
              messages={room.chatMessages}
              myPlayerId={me.playerId}
              typingName={room.botTypingName}
              placeholder="React to the round..."
              onSend={onSendChat}
              compact
            />
          </div>
        )}

        {/* GAME OVER */}
        {room.phase === 'game_over' && (
          <div className="flex flex-1 flex-col space-y-4">
            <div className="rounded-xl border border-[#222B3F] bg-[#090D17]/92 p-6 text-center">
              <p className="text-xs text-[#B89A9D]">Game Over</p>
              <h2 className="mt-1.5 font-display text-4xl font-semibold text-[#F2EEE8]">
                {room.winner === 'spies' ? 'Spies Win' : 'Citizens Win'}
              </h2>
              {roleMeta && (
                <p className="mt-2.5 text-sm text-[#C8CFD9]">
                  Your role was <strong className={roleMeta.accent}>{roleMeta.title}</strong>
                </p>
              )}
              <p className="mt-3 font-mono-tabular text-xs text-[#98A2B3]">
                Total Activity Score: {room.players.find((p) => p.id === me.playerId)?.totalScore ?? 0}
              </p>
              <div className="mt-4 divide-y divide-[#182032] border-t border-[#182032] text-left text-xs">
                {room.players.map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-2">
                    <span className={p.alive ? 'text-[#EAE6DF]' : 'text-[#7F899B]'}>{p.name}</span>
                    <span className={p.roleRevealed === 'spy' ? 'font-semibold text-[#E07C84]' : 'text-[#B8C0CF]'}>
                      {p.roleRevealed ? ROLE_INFO[p.roleRevealed].title : 'Unknown'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <RoundScoreboard room={room} compact showPlayerScores={false} />
            <VillageChat
              title="Post-Game Chat"
              messages={room.chatMessages}
              myPlayerId={me.playerId}
              typingName={room.botTypingName}
              placeholder="Say GG or ask a player..."
              onSend={onSendChat}
              compact
            />
          </div>
        )}

        {/* Convenient host advance strip when playing solo in Test Mode or hosting on phone */}
        {isHost && onHostAdvance && room.phase !== 'lobby' && room.phase !== 'game_over' && (
          <div className="mt-4 pt-2">
            <button
              type="button"
              onClick={onHostAdvance}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#323E58] bg-[#101726]/95 px-4 text-xs font-semibold text-[#EAE6DF] hover:border-[#9F2B34]"
            >
              <FastForward className="h-3.5 w-3.5" />
              <span>
                {room.phase === 'role_reveal' && 'Begin Night'}
                {room.phase === 'night' && 'End Night & Show Scores'}
                {room.phase === 'leaderboard' && 'Reveal Morning'}
                {room.phase === 'morning' && 'Start Discussion'}
                {room.phase === 'discussion' && 'Begin Voting'}
                {(room.phase === 'voting' || room.phase === 'runoff_voting') && 'Close Voting & Results'}
                {room.phase === 'vote_results' && 'Continue'}
                {room.phase === 'elimination' && 'View Round Scoreboard'}
                {room.phase === 'round_summary' && `Advance to Round ${room.round + 1}`}
              </span>
            </button>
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
