import React from 'react';
import { Eye, HeartPulse, Skull, Vote, X } from 'lucide-react';
import { PublicRoomState } from '../shared/types';

interface RoundScoreboardProps {
  room: PublicRoomState;
  compact?: boolean;
  showPlayerScores?: boolean;
}

export const RoundScoreboard: React.FC<RoundScoreboardProps> = ({
  room,
  compact = false,
  showPlayerScores = true,
}) => {
  const { statistics, players } = room;
  const sortedPlayers = [...players].sort((a, b) => b.totalScore - a.totalScore || a.name.localeCompare(b.name));
  const latestRound =
    statistics.roundHistory.length > 0
      ? statistics.roundHistory[statistics.roundHistory.length - 1]
      : null;

  return (
    <div className="space-y-5">
      {/* Cumulative Role Action Totals */}
      <div className={`grid gap-3 ${compact ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'}`}>
        <div className="rounded-xl border border-[#222B3F] bg-[#0B101D]/95 p-4 text-center">
          <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg bg-[#122620] text-[#7CE0B8]">
            <HeartPulse className="h-4 w-4" />
          </div>
          <p className="mt-2.5 font-mono-tabular text-3xl font-semibold text-[#F2EEE8]">
            {statistics.doctorSaves}
          </p>
          <p className="mt-1 text-xs text-[#98A2B3]">Doctor Saves</p>
          {latestRound && latestRound.doctorSaves > 0 && (
            <p className="mt-0.5 text-[11px] text-[#7CE0B8]">+{latestRound.doctorSaves} in R{latestRound.round}</p>
          )}
        </div>

        <div className="rounded-xl border border-[#222B3F] bg-[#0B101D]/95 p-4 text-center">
          <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg bg-[#2D1116] text-[#E07C84]">
            <Skull className="h-4 w-4" />
          </div>
          <p className="mt-2.5 font-mono-tabular text-3xl font-semibold text-[#F2EEE8]">
            {statistics.nightDeaths}
          </p>
          <p className="mt-1 text-xs text-[#98A2B3]">Spy Kills</p>
          {latestRound && latestRound.spyKills > 0 && (
            <p className="mt-0.5 text-[11px] text-[#E07C84]">+{latestRound.spyKills} in R{latestRound.round}</p>
          )}
        </div>

        <div className="rounded-xl border border-[#222B3F] bg-[#0B101D]/95 p-4 text-center">
          <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg bg-[#122036] text-[#8BB4F0]">
            <Eye className="h-4 w-4" />
          </div>
          <p className="mt-2.5 font-mono-tabular text-3xl font-semibold text-[#F2EEE8]">
            {statistics.policeCorrectIds}
          </p>
          <p className="mt-1 text-xs text-[#98A2B3]">Police Caught Spies</p>
          {latestRound && latestRound.policeCorrectIds > 0 && (
            <p className="mt-0.5 text-[11px] text-[#8BB4F0]">+{latestRound.policeCorrectIds} in R{latestRound.round}</p>
          )}
        </div>

        <div className="rounded-xl border border-[#222B3F] bg-[#0B101D]/95 p-4 text-center">
          <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg bg-[#1A2030] text-[#C8CFD9]">
            <Vote className="h-4 w-4" />
          </div>
          <p className="mt-2.5 font-mono-tabular text-3xl font-semibold text-[#F2EEE8]">
            {statistics.voteEliminations}
          </p>
          <p className="mt-1 text-xs text-[#98A2B3]">Voted Out</p>
          {latestRound && latestRound.voteEliminations > 0 && (
            <p className="mt-0.5 text-[11px] text-[#C8CFD9]">+{latestRound.voteEliminations} in R{latestRound.round}</p>
          )}
        </div>
      </div>

      {/* Round-by-Round History (always preserves previous rounds) */}
      {statistics.roundHistory.length > 0 && (
        <div className="rounded-xl border border-[#222B3F] bg-[#080C15]/92 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-[#EAE6DF]">
              Round History
            </h3>
            <span className="text-[11px] text-[#8993A6]">
              {statistics.roundHistory.length} {statistics.roundHistory.length === 1 ? 'round' : 'rounds'} recorded
            </span>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[340px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#1E273A] text-[#8993A6]">
                  <th className="py-2 pr-3 font-medium">Round</th>
                  <th className="px-2 py-2 text-center font-medium">Saves</th>
                  <th className="px-2 py-2 text-center font-medium">Spy Kills</th>
                  <th className="px-2 py-2 text-center font-medium">Police Hits</th>
                  <th className="py-2 pl-3 font-medium">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#151C2B]">
                {statistics.roundHistory.map((r) => (
                  <tr key={r.round} className="text-[#C8CFD9]">
                    <td className="py-2.5 pr-3 font-mono-tabular font-semibold text-[#EAE6DF]">
                      R{r.round}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono-tabular text-[#7CE0B8]">
                      {r.doctorSaves}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono-tabular text-[#E07C84]">
                      {r.spyKills}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono-tabular text-[#8BB4F0]">
                      {r.policeCorrectIds}
                    </td>
                    <td className="py-2.5 pl-3 text-[#98A2B3]">{r.outcomeSummary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-[#7D8799]">
            Individual roles stay hidden until the match ends.
          </p>
        </div>
      )}

      {/* Optional mini-game activity standings */}
      {showPlayerScores && !compact && (
        <div className="rounded-xl border border-[#222B3F] bg-[#080C15]/92 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-[#EAE6DF]">
              Total Activity Scores
            </h3>
            <span className="text-[11px] text-[#8993A6]">
              High: {statistics.highestSingleScore} ({statistics.highestSingleScorePlayer})
            </span>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {sortedPlayers.map((p, idx) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-lg border border-[#182032] bg-[#0B101C] px-3.5 py-2 text-sm"
              >
                <span className={`flex items-center gap-2 ${p.alive ? 'text-[#EAE6DF]' : 'text-[#7F899B]'}`}>
                  <span className="font-mono-tabular text-xs text-[#7D8799]">#{idx + 1}</span>
                  <span>{p.name}</span>
                  {!p.alive && <span className="text-[10px] text-[#B89A9D]">Out</span>}
                </span>
                <span className="font-mono-tabular font-semibold text-[#EAE6DF]">{p.totalScore}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface RoundScoreboardModalProps {
  open: boolean;
  onClose: () => void;
  room: PublicRoomState;
}

export const RoundScoreboardModal: React.FC<RoundScoreboardModalProps> = ({ open, onClose, room }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Round Scoreboard"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-[#253047] bg-[#070B14] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1A2234] px-5 py-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#F2EEE8]">
              Scoreboard · Through Round {Math.max(1, room.statistics.roundHistory.length)}
            </h2>
            <p className="text-xs text-[#8993A6]">
              Stats from all previous rounds stay saved here.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scoreboard"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#242E42] text-[#A8B2C2] hover:text-[#EAE6DF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">
          <RoundScoreboard room={room} showPlayerScores />
        </div>
      </div>
    </div>
  );
};
