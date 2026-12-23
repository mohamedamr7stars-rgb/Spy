import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  MessageSquare,
  Moon,
  Play,
  Shield,
  Trophy,
  Vote,
  X,
} from 'lucide-react';

interface TutorialModalProps {
  open: boolean;
  /** 'prompt' asks before starting a game; 'guide' jumps directly into the walkthrough slides */
  initialMode?: 'prompt' | 'guide';
  /** Called when user wants to start the game after watching or skipping */
  onStartNow?: () => void;
  /** Called when user closes without starting (e.g. opened from How to Play) */
  onClose: () => void;
  confirmLabel?: string;
}

const SLIDES = [
  {
    icon: Eye,
    title: '1. Secret Roles',
    subtitle: 'Everyone receives one hidden role',
    body: 'At the start of the game, each player privately checks their phone to learn whether they are a Spy, Doctor, Police Officer, or Citizen. Spies know who their fellow spies are. Nobody else knows anyone else’s role.',
    accent: 'text-[#E07C84]',
    tip: 'Keep your screen tilted away from others — the main TV or laptop screen never shows roles.',
  },
  {
    icon: Moon,
    title: '2. Night Mini-Games',
    subtitle: 'Everyone plays so roles stay hidden',
    body: 'Every night, all living players play the exact same mini-game on their phone — memory grids, reaction pulse, pattern locks, number order, symbol matching, and more. Every phone shows the same Activity and Dossier tabs.',
    accent: 'text-[#C8CFD9]',
    tip: 'Because citizens also have personal Field Notes in Dossier, no one can tell who has a special night power.',
  },
  {
    icon: Shield,
    title: '3. Secret Night Actions',
    subtitle: 'Spy · Doctor · Police',
    body: 'While completing their mini-game, Spies coordinate on one target to eliminate (ties mean nobody dies). The Doctor protects one player, including themselves. Police investigate one player to learn privately whether they are a spy.',
    accent: 'text-[#A6D0BC]',
    tip: 'If the Doctor protects the same person the Spies pick, everyone survives the night.',
  },
  {
    icon: Trophy,
    title: '4. Scores Before Morning',
    subtitle: 'Leaderboard comes first',
    body: 'After night ends, the main screen reveals everyone’s mini-game leaderboard first — building suspense before announcing whether anyone died. Then morning arrives with the outcome.',
    accent: 'text-[#D3A85A]',
    tip: 'Eliminated players become spectators and cannot vote or take night actions.',
  },
  {
    icon: MessageSquare,
    title: '5. Discussion & Chat',
    subtitle: 'Find the spies before voting',
    body: 'During Village Discussion, debate who seems suspicious, compare alibis, and share clues carefully. In Test Mode or online play, use the live chat box to question other players directly.',
    accent: 'text-[#9DC0E6]',
    tip: 'As Police, share findings strategically — Spies will try to mislead or blend in.',
  },
  {
    icon: Vote,
    title: '6. Voting, Ties & Winning',
    subtitle: 'How the game ends',
    body: 'Vote privately for a suspect or choose Skip Elimination (more than half skipping cancels elimination). Ties trigger a runoff vote; a second tie means nobody leaves. Eliminations reveal only whether they were a Spy. Citizens win when all spies are gone; Spies win when spies equal or outnumber non-spies.',
    accent: 'text-[#EAE6DF]',
    tip: 'Full roles and complete game statistics are revealed once the game ends.',
  },
];

export const TutorialModal: React.FC<TutorialModalProps> = ({
  open,
  initialMode = 'prompt',
  onStartNow,
  onClose,
  confirmLabel = 'Start Game',
}) => {
  const [step, setStep] = useState<'prompt' | number>(initialMode === 'guide' ? 0 : 'prompt');

  if (!open) return null;

  const isPrompt = step === 'prompt';
  const slideIdx = typeof step === 'number' ? step : 0;
  const slide = SLIDES[slideIdx];
  const Icon = slide.icon;

  const resetAndClose = () => {
    setStep(initialMode === 'guide' ? 0 : 'prompt');
    onClose();
  };

  const resetAndStart = () => {
    setStep(initialMode === 'guide' ? 0 : 'prompt');
    if (onStartNow) {
      onStartNow();
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/78 px-4 py-6 backdrop-blur-sm">
      <div className="animate-reveal relative w-full max-w-lg rounded-xl border border-[#283249] bg-[#080C16]/98 p-6 shadow-2xl sm:p-7">
        <button
          type="button"
          onClick={resetAndClose}
          aria-label="Close tutorial"
          className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-lg border border-[#222B3F] text-[#8E98AB] hover:text-[#EAE6DF]"
        >
          <X className="h-4 w-4" />
        </button>

        {isPrompt ? (
          <div className="space-y-5 pt-1 text-center">
            <p className="text-xs font-medium tracking-wide text-[#B89A9D]">Before You Begin</p>
            <h2 className="font-display text-3xl font-semibold text-[#F2EEE8]">
              Watch a Quick Tutorial?
            </h2>
            <p className="mx-auto max-w-md text-sm leading-relaxed text-[#A8B2C2]">
              Take 30 seconds to see how secret roles, night mini-games, spy coordination, leaderboards, and voting work before the round starts.
            </p>
            <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
              <button
                type="button"
                onClick={() => setStep(0)}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#9F2B34] px-5 text-sm font-semibold text-[#F4F1EC] hover:bg-[#B2333D]"
              >
                <Play className="h-4 w-4" />
                <span>Watch Tutorial</span>
              </button>
              <button
                type="button"
                onClick={resetAndStart}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-lg border border-[#2D3852] bg-[#101624] px-5 text-sm font-medium text-[#EAE6DF] hover:border-[#4B5A7A]"
              >
                <span>Skip & {confirmLabel}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-3 pr-8">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#263047] bg-[#111828]">
                <Icon className={`h-5 w-5 ${slide.accent}`} />
              </div>
              <div>
                <p className="text-xs text-[#98A2B3]">{slide.subtitle}</p>
                <h2 className="font-display text-xl font-semibold text-[#F2EEE8]">
                  {slide.title}
                </h2>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-[#C8CFD9]">{slide.body}</p>

            <div className="rounded-lg border border-[#1E273A] bg-[#0C121E] px-4 py-3 text-xs leading-relaxed text-[#98A2B3]">
              <strong className="text-[#EAE6DF]">Tip:</strong> {slide.tip}
            </div>

            {/* Step progress bars */}
            <div className="flex items-center gap-1.5">
              {SLIDES.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Go to tutorial step ${i + 1}`}
                  onClick={() => setStep(i)}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    i === slideIdx ? 'bg-[#C43E49]' : i < slideIdx ? 'bg-[#5E282F]' : 'bg-[#1D2538]'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center justify-between gap-2.5 pt-1">
              <button
                type="button"
                disabled={slideIdx === 0}
                onClick={() => setStep(Math.max(0, slideIdx - 1))}
                className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#263047] bg-[#0E1422] px-4 text-xs font-medium text-[#C8CFD9] hover:text-[#EAE6DF] disabled:opacity-35"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>

              <span className="font-mono-tabular text-xs text-[#7D8799]">
                {slideIdx + 1} / {SLIDES.length}
              </span>

              {slideIdx < SLIDES.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setStep(slideIdx + 1)}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#9F2B34] px-5 text-xs font-semibold text-[#F4F1EC] hover:bg-[#B2333D]"
                >
                  <span>Next</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={resetAndStart}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#9F2B34] px-5 text-xs font-semibold text-[#F4F1EC] hover:bg-[#B2333D]"
                >
                  <span>{onStartNow ? confirmLabel : 'Got It'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
