import React from 'react';
import {
  FastForward,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Square,
  UserMinus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { GameSettings, PublicRoomState } from '../shared/types';

interface HostControlDrawerProps {
  open: boolean;
  onClose: () => void;
  room: PublicRoomState;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onAdvance: () => void;
  onTogglePause: () => void;
  onRestartRound: () => void;
  onEndGame: () => void;
  onKickPlayer: (id: string) => void;
}

const DURATION_OPTIONS = [
  { label: 'Unlimited', value: 0 },
  { label: '30s', value: 30 },
  { label: '45s', value: 45 },
  { label: '60s', value: 60 },
  { label: '90s', value: 90 },
  { label: '120s', value: 120 },
  { label: '180s', value: 180 },
  { label: '300s', value: 300 },
];

export const HostControlDrawer: React.FC<HostControlDrawerProps> = ({
  open,
  onClose,
  room,
  onUpdateSettings,
  onAdvance,
  onTogglePause,
  onRestartRound,
  onEndGame,
  onKickPlayer,
}) => {
  if (!open) return null;

  const { settings, phase, players } = room;
  const isLobby = phase === 'lobby';
  const isActive = phase !== 'lobby' && phase !== 'game_over';
  const citizenCount = Math.max(0, players.length - settings.spyCount - settings.doctorCount - settings.policeCount);
  const roleMismatch =
    players.length >= 4 &&
    (settings.spyCount >= players.length - settings.spyCount ||
      settings.spyCount + settings.doctorCount + settings.policeCount > players.length);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col border-l border-[#222B3F] bg-[#080C16]/98 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1D2537] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 text-[#C43E49]" />
            <h2 className="font-display text-lg font-semibold text-[#EAE6DF]">
              Host Controls
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close host controls"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#222B3F] text-[#98A2B3] hover:text-[#EAE6DF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Active Game Actions */}
          {isActive && (
            <section className="space-y-3 border-b border-[#1B2233] pb-5">
              <h3 className="text-xs font-semibold text-[#98A2B3]">Round Management</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onAdvance}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#9F2B34] px-3 py-2 text-sm font-semibold text-[#EAE6DF] hover:bg-[#B2333D] whitespace-nowrap"
                >
                  <FastForward className="h-4 w-4" />
                  <span>Next Phase</span>
                </button>
                <button
                  type="button"
                  onClick={onTogglePause}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#2C364D] bg-[#121826] px-3 py-2 text-sm font-medium text-[#EAE6DF] hover:border-[#495878] whitespace-nowrap"
                >
                  {room.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  <span>{room.paused ? 'Resume' : 'Pause'}</span>
                </button>
                <button
                  type="button"
                  onClick={onRestartRound}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#242D42] bg-[#0E1320] px-3 py-2 text-sm font-medium text-[#C8CFD9] hover:border-[#42506E] whitespace-nowrap"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Restart Round</span>
                </button>
                <button
                  type="button"
                  onClick={onEndGame}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#4D232A] bg-[#1B0E12] px-3 py-2 text-sm font-medium text-[#E09CA2] hover:bg-[#2A1419] whitespace-nowrap"
                >
                  <Square className="h-4 w-4" />
                  <span>End Game</span>
                </button>
              </div>
              <p className="text-xs text-[#7D8799]">
                Phase: <span className="text-[#EAE6DF] capitalize">{phase.replace(/_/g, ' ')}</span> · Round {room.round}. Secret roles stay hidden until the game ends.
              </p>
            </section>
          )}

          {/* Role Distribution (Lobby only) */}
          <section className="space-y-3 border-b border-[#1B2233] pb-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#98A2B3]">Role Distribution</h3>
              <span className="font-mono-tabular text-xs text-[#7D8799]">
                {players.length} joined
              </span>
            </div>

            {([
              { key: 'spyCount', label: 'Spies', min: 1, max: 6 },
              { key: 'doctorCount', label: 'Doctors', min: 0, max: 4 },
              { key: 'policeCount', label: 'Police Officers', min: 0, max: 4 },
            ] as const).map((item) => (
              <div key={item.key} className="flex items-center justify-between py-1">
                <span className="text-sm text-[#EAE6DF]">{item.label}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!isLobby || settings[item.key] <= item.min}
                    onClick={() => onUpdateSettings({ [item.key]: settings[item.key] - 1 })}
                    className="flex h-9 w-9 items-center justify-center rounded-md border border-[#283249] bg-[#111725] text-base text-[#EAE6DF] disabled:opacity-35"
                  >
                    −
                  </button>
                  <span className="w-7 text-center font-mono-tabular text-sm font-semibold text-[#EAE6DF]">
                    {settings[item.key]}
                  </span>
                  <button
                    type="button"
                    disabled={!isLobby || settings[item.key] >= item.max}
                    onClick={() => onUpdateSettings({ [item.key]: settings[item.key] + 1 })}
                    className="flex h-9 w-9 items-center justify-center rounded-md border border-[#283249] bg-[#111725] text-base text-[#EAE6DF] disabled:opacity-35"
                  >
                    +
                  </button>
                </div>
              </div>
            ))}

            <div className="flex items-center justify-between border-t border-[#171E2E] pt-2.5 text-sm">
              <span className="text-[#98A2B3]">Citizens (remaining)</span>
              <span className="font-mono-tabular font-semibold text-[#EAE6DF]">{citizenCount}</span>
            </div>

            {roleMismatch && (
              <p className="text-xs text-[#E08A92]">
                Adjust role counts so Spies are fewer than half of all players.
              </p>
            )}
          </section>

          {/* Timers & Phase Progression */}
          <section className="space-y-3 border-b border-[#1B2233] pb-5">
            <h3 className="text-xs font-semibold text-[#98A2B3]">Timers & Flow</h3>

            <label className="flex cursor-pointer items-center justify-between py-1">
              <span className="text-sm text-[#EAE6DF]">Enable countdown timers</span>
              <input
                type="checkbox"
                checked={settings.timersEnabled}
                onChange={(e) => onUpdateSettings({ timersEnabled: e.target.checked })}
                className="h-5 w-5 accent-[#9F2B34]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between py-1">
              <span className="text-sm text-[#EAE6DF]">Auto-advance phases</span>
              <input
                type="checkbox"
                checked={settings.autoAdvance}
                onChange={(e) => onUpdateSettings({ autoAdvance: e.target.checked })}
                className="h-5 w-5 accent-[#9F2B34]"
              />
            </label>

            <div className="space-y-2.5 pt-2">
              {([
                { key: 'nightDuration', label: 'Night Duration' },
                { key: 'miniGameDuration', label: 'Mini-Game Duration' },
                { key: 'discussionDuration', label: 'Discussion Duration' },
                { key: 'votingDuration', label: 'Voting Duration' },
              ] as const).map((field) => (
                <div key={field.key} className="flex items-center justify-between gap-3">
                  <span className="text-sm text-[#C8CFD9]">{field.label}</span>
                  <select
                    value={settings[field.key]}
                    onChange={(e) => onUpdateSettings({ [field.key]: Number(e.target.value) })}
                    className="rounded-lg border border-[#263047] bg-[#101624] px-3 py-2 text-xs text-[#EAE6DF] outline-none focus:border-[#9F2B34]"
                  >
                    {DURATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </section>

          {/* Audio Controls */}
          <section className="space-y-3 border-b border-[#1B2233] pb-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#98A2B3]">Sound & Atmosphere</h3>
              <button
                type="button"
                onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                className="flex items-center gap-1.5 text-xs font-medium text-[#EAE6DF]"
              >
                {settings.soundEnabled ? <Volume2 className="h-4 w-4 text-[#C43E49]" /> : <VolumeX className="h-4 w-4 text-[#7D8799]" />}
                <span>{settings.soundEnabled ? 'On' : 'Muted'}</span>
              </button>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#98A2B3]">
                <span>Music & Ambience</span>
                <span className="font-mono-tabular">{Math.round(settings.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.musicVolume}
                onChange={(e) => onUpdateSettings({ musicVolume: Number(e.target.value) })}
                className="thriller-slider w-full"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#98A2B3]">
                <span>Sound Effects</span>
                <span className="font-mono-tabular">{Math.round(settings.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
                className="thriller-slider w-full"
              />
            </div>
          </section>

          {/* Players & Disconnection Management */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-[#98A2B3]">Connected Players ({players.length})</h3>
            {players.length === 0 ? (
              <p className="text-xs text-[#7D8799]">No players have joined yet.</p>
            ) : (
              <div className="divide-y divide-[#182032] border-t border-b border-[#182032]">
                {players.map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${p.connected ? 'bg-[#6EA088]' : 'bg-[#647087]'}`}
                        title={p.connected ? 'Connected' : 'Disconnected'}
                      />
                      <span className="truncate text-sm text-[#EAE6DF]">
                        {p.name}
                      </span>
                      <span className="text-xs text-[#7D8799]">
                        {p.isHost ? 'Host' : p.alive ? (p.connected ? 'Online' : 'Offline') : 'Out'}
                      </span>
                    </div>
                    {!p.isHost && (
                      <button
                        type="button"
                        onClick={() => onKickPlayer(p.id)}
                        title={`Remove ${p.name}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#7D8799] hover:bg-[#231418] hover:text-[#E08A92]"
                      >
                        <UserMinus className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
