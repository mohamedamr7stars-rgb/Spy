import React, { useState } from 'react';
import { ArrowRight, BookOpen, Monitor, Smartphone, Users, Volume2, VolumeX } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';

interface LandingViewProps {
  initialRoomCode: string;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenTutorial: () => void;
  onCreateRoom: (joinAsPlayer: boolean, hostName: string) => Promise<void>;
  onCreateTestRoom: (hostName: string, botCount: number) => Promise<void>;
  onJoinRoom: (roomCode: string, name: string) => Promise<void>;
  error: string | null;
  busy: boolean;
}

export const LandingView: React.FC<LandingViewProps> = ({
  initialRoomCode,
  soundEnabled,
  onToggleSound,
  onOpenTutorial,
  onCreateRoom,
  onCreateTestRoom,
  onJoinRoom,
  error,
  busy,
}) => {
  const [mode, setMode] = useState<'join' | 'host' | 'test'>(initialRoomCode ? 'join' : 'host');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [playerName, setPlayerName] = useState('');
  const [hostAlsoPlays, setHostAlsoPlays] = useState(false);
  const [hostName, setHostName] = useState('');
  const [testName, setTestName] = useState('');
  const [botCount, setBotCount] = useState(5);

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.unlock();
    await onJoinRoom(roomCode.trim().toUpperCase(), playerName.trim());
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.unlock();
    await onCreateRoom(hostAlsoPlays, hostName.trim());
  };

  const handleTestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.unlock();
    await onCreateTestRoom(testName.trim() || 'You', botCount);
  };

  return (
    <div className="relative z-10 flex min-h-screen flex-col">
      {/* Minimal clean header */}
      <header className="flex items-center justify-between gap-4 px-6 py-5 sm:px-10">
        <span className="font-display text-lg font-semibold tracking-[0.14em] text-[#EAE6DF] whitespace-nowrap shrink-0">
          SPY, MAYBE?
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenTutorial}
            className="flex h-10 items-center gap-1.5 rounded-lg border border-[#242D40] bg-[#0B0F1A]/75 px-3 text-xs font-medium text-[#C8CFD9] transition-colors hover:border-[#495776] hover:text-[#EAE6DF] whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>How to Play</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              onToggleSound();
            }}
            aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#242D40] bg-[#0B0F1A]/75 text-[#C8CFD9] transition-colors hover:border-[#495776] hover:text-[#EAE6DF]"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main split presence */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-8 sm:px-10 lg:grid lg:grid-cols-12 lg:items-center lg:gap-14">
        {/* Left editorial hero */}
        <div className="animate-reveal lg:col-span-7">
          <p className="text-xs font-medium tracking-wide text-[#B89A9D]">
            4 to 20 Players · Same Room · Private Phones
          </p>
          <h1
            className="mt-4 font-display text-4xl font-semibold leading-[1.08] tracking-[0.04em] text-[#F2EEE8] sm:text-6xl"
            style={{ textWrap: 'balance' }}
          >
            Trust no one at the table.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#B2BAC8] sm:text-lg">
            Put one screen on your laptop or TV. Every friend scans the code on their phone to receive a secret role, play night mini-games together, and vote out the spies before dawn runs out.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#1E2638] pt-6 text-sm text-[#98A2B3]">
            <span>Spy</span>
            <span aria-hidden="true">·</span>
            <span>Doctor</span>
            <span aria-hidden="true">·</span>
            <span>Police</span>
            <span aria-hidden="true">·</span>
            <span>Citizen</span>
          </div>
        </div>

        {/* Right single-elevation action surface */}
        <div className="animate-reveal mt-10 w-full max-w-md lg:col-span-5 lg:mt-0 lg:justify-self-end">
          <div className="rounded-xl border border-[#232C40] bg-[#090D17]/92 p-6 backdrop-blur-md">
            {/* Segmented control: Host | Join | Test Mode */}
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0E1422] p-1">
              <button
                type="button"
                onClick={() => setMode('host')}
                className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'host'
                    ? 'bg-[#1B2438] text-[#EAE6DF]'
                    : 'text-[#8C96A9] hover:text-[#EAE6DF]'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span>Host</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('join')}
                className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'join'
                    ? 'bg-[#1B2438] text-[#EAE6DF]'
                    : 'text-[#8C96A9] hover:text-[#EAE6DF]'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>Join</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('test')}
                className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'test'
                    ? 'bg-[#1B2438] text-[#EAE6DF]'
                    : 'text-[#8C96A9] hover:text-[#EAE6DF]'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Test Mode</span>
              </button>
            </div>

            {mode === 'host' && (
              <form onSubmit={handleCreateSubmit} className="mt-6 space-y-4">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#EAE6DF]">
                    Start a Main Screen
                  </h2>
                  <p className="mt-1 text-sm text-[#98A2B3]">
                    Creates a private room code and QR code for everyone to join.
                  </p>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#1E2638] bg-[#0D1320] px-4 py-3">
                  <span className="text-sm text-[#DCE1E8]">Also join as a player on this device</span>
                  <input
                    type="checkbox"
                    checked={hostAlsoPlays}
                    onChange={(e) => setHostAlsoPlays(e.target.checked)}
                    className="h-5 w-5 accent-[#9F2B34]"
                  />
                </label>

                {hostAlsoPlays && (
                  <div>
                    <label htmlFor="host-name" className="mb-1.5 block text-xs font-medium text-[#98A2B3]">
                      Your Display Name
                    </label>
                    <input
                      id="host-name"
                      type="text"
                      maxLength={22}
                      required
                      value={hostName}
                      onChange={(e) => setHostName(e.target.value)}
                      placeholder="Enter your name"
                      className="min-h-[46px] w-full rounded-lg border border-[#283248] bg-[#0D1320] px-4 text-sm text-[#EAE6DF] placeholder:text-[#5F6A80] outline-none focus:border-[#9F2B34]"
                    />
                  </div>
                )}

                {error && (
                  <p className="rounded-lg border border-[#5B252C] bg-[#221014] px-3.5 py-2.5 text-xs text-[#E7A2A8]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#9F2B34] px-5 text-sm font-semibold text-[#F4F1EC] transition-colors hover:bg-[#B2333D] disabled:opacity-50"
                >
                  <span>{busy ? 'Creating Room...' : 'Create Room'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {mode === 'join' && (
              <form onSubmit={handleJoinSubmit} className="mt-6 space-y-4">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#EAE6DF]">
                    Enter a Room
                  </h2>
                  <p className="mt-1 text-sm text-[#98A2B3]">
                    Type the code shown on the main screen.
                  </p>
                </div>

                <div>
                  <label htmlFor="room-code" className="mb-1.5 block text-xs font-medium text-[#98A2B3]">
                    Room Code
                  </label>
                  <input
                    id="room-code"
                    type="text"
                    required
                    maxLength={6}
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="K7M9P"
                    className="min-h-[48px] w-full rounded-lg border border-[#283248] bg-[#0D1320] px-4 font-mono-tabular text-lg font-semibold tracking-[0.22em] text-[#EAE6DF] placeholder:text-[#4F596E] outline-none focus:border-[#9F2B34]"
                  />
                </div>

                <div>
                  <label htmlFor="player-name" className="mb-1.5 block text-xs font-medium text-[#98A2B3]">
                    Display Name
                  </label>
                  <input
                    id="player-name"
                    type="text"
                    required
                    maxLength={22}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Enter your name"
                    className="min-h-[46px] w-full rounded-lg border border-[#283248] bg-[#0D1320] px-4 text-sm text-[#EAE6DF] placeholder:text-[#5F6A80] outline-none focus:border-[#9F2B34]"
                  />
                </div>

                {error && (
                  <p className="rounded-lg border border-[#5B252C] bg-[#221014] px-3.5 py-2.5 text-xs text-[#E7A2A8]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy || roomCode.trim().length < 4 || playerName.trim().length < 1}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#9F2B34] px-5 text-sm font-semibold text-[#F4F1EC] transition-colors hover:bg-[#B2333D] disabled:opacity-50"
                >
                  <span>{busy ? 'Joining...' : 'Join Game'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {mode === 'test' && (
              <form onSubmit={handleTestSubmit} className="mt-6 space-y-4">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#EAE6DF]">
                    Test Mode
                  </h2>
                  <p className="mt-1 text-sm text-[#98A2B3]">
                    Play a full match solo with AI players who have real names, complete mini-games, vote, and chat with you just like a real game.
                  </p>
                </div>

                <div>
                  <label htmlFor="test-name" className="mb-1.5 block text-xs font-medium text-[#98A2B3]">
                    Your Display Name
                  </label>
                  <input
                    id="test-name"
                    type="text"
                    maxLength={22}
                    value={testName}
                    onChange={(e) => setTestName(e.target.value)}
                    placeholder="You"
                    className="min-h-[46px] w-full rounded-lg border border-[#283248] bg-[#0D1320] px-4 text-sm text-[#EAE6DF] placeholder:text-[#5F6A80] outline-none focus:border-[#9F2B34]"
                  />
                </div>

                <div className="space-y-2 rounded-lg border border-[#1E2638] bg-[#0D1320] px-4 py-3">
                  <div className="flex items-center justify-between text-xs text-[#98A2B3]">
                    <span>AI Players to Add</span>
                    <span className="font-mono-tabular text-sm font-semibold text-[#EAE6DF]">
                      {botCount} ({botCount + 1} total)
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={11}
                    step={1}
                    value={botCount}
                    onChange={(e) => setBotCount(Number(e.target.value))}
                    className="thriller-slider w-full"
                  />
                </div>

                {error && (
                  <p className="rounded-lg border border-[#5B252C] bg-[#221014] px-3.5 py-2.5 text-xs text-[#E7A2A8]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#9F2B34] px-5 text-sm font-semibold text-[#F4F1EC] transition-colors hover:bg-[#B2333D] disabled:opacity-50"
                >
                  <span>{busy ? 'Setting Up Match...' : 'Enter Test Lobby'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
