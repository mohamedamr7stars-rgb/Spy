import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eye, Hash, Layers, Lock, RotateCw, Zap } from 'lucide-react';
import { MINI_GAMES, MiniGameId } from '../shared/types';
import { soundEngine } from '../audio/soundEngine';

interface MiniGameRunnerProps {
  gameId: MiniGameId;
  seed: number;
  durationSeconds: number; // 0 = unlimited
  completed: boolean;
  submittedScore: number;
  onComplete: (score: number) => void;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gameIcon(id: MiniGameId) {
  switch (id) {
    case 'memory_grid': return <Eye className="h-4 w-4" />;
    case 'reaction_pulse': return <Zap className="h-4 w-4" />;
    case 'pattern_lock': return <Lock className="h-4 w-4" />;
    case 'number_sequence': return <Hash className="h-4 w-4" />;
    case 'speed_tap': return <Zap className="h-4 w-4" />;
    case 'symbol_match': return <Layers className="h-4 w-4" />;
    case 'cipher_dial': return <RotateCw className="h-4 w-4" />;
  }
}

export const MiniGameRunner: React.FC<MiniGameRunnerProps> = ({
  gameId,
  seed,
  durationSeconds,
  completed,
  submittedScore,
  onComplete,
}) => {
  const meta = MINI_GAMES.find((m) => m.id === gameId) || MINI_GAMES[0];
  const [finished, setFinished] = useState(completed);
  const [finalScore, setFinalScore] = useState(submittedScore);
  const submittedRef = useRef(completed);

  useEffect(() => {
    if (completed && !submittedRef.current) {
      submittedRef.current = true;
      setFinished(true);
      setFinalScore(submittedScore);
    }
  }, [completed, submittedScore]);

  const finishOnce = (score: number) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    const clamped = Math.max(0, Math.min(1000, Math.round(score)));
    setFinalScore(clamped);
    setFinished(true);
    soundEngine.playMiniTap('done');
    onComplete(clamped);
  };

  if (finished) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-[#242D40] bg-[#0B0F1A]/90 px-6 py-10 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#3B4760] bg-[#131A29] text-[#EAE6DF]">
          <Check className="h-7 w-7 text-[#EAE6DF]" />
        </div>
        <h3 className="font-display text-2xl font-semibold tracking-wide text-[#EAE6DF]">
          Activity Complete
        </h3>
        <p className="mt-1 text-sm text-[#98A2B3]">{meta.title}</p>
        <div className="mt-6 font-mono-tabular text-5xl font-semibold text-[#EAE6DF]">
          {finalScore}
        </div>
        <p className="mt-2 text-xs text-[#7D8799]">
          Score recorded · Waiting for night to conclude
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#20283A] bg-[#0A0E18]/90 p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between border-b border-[#1D2536] pb-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#98A2B3]">
            {gameIcon(gameId)}
            <span>Night Activity</span>
          </div>
          <h3 className="mt-0.5 font-display text-lg font-semibold text-[#EAE6DF]">
            {meta.title}
          </h3>
        </div>
        <span className="text-xs text-[#7D8799] max-w-[160px] text-right leading-snug">
          {meta.shortDesc}
        </span>
      </div>

      {gameId === 'memory_grid' && <MemoryGridGame seed={seed} onFinish={finishOnce} />}
      {gameId === 'reaction_pulse' && <ReactionPulseGame seed={seed} onFinish={finishOnce} />}
      {gameId === 'pattern_lock' && <PatternLockGame seed={seed} onFinish={finishOnce} />}
      {gameId === 'number_sequence' && <NumberSequenceGame seed={seed} onFinish={finishOnce} />}
      {gameId === 'speed_tap' && (
        <SpeedTapGame durationSeconds={durationSeconds > 0 ? Math.min(14, durationSeconds) : 10} onFinish={finishOnce} />
      )}
      {gameId === 'symbol_match' && <SymbolMatchGame seed={seed} onFinish={finishOnce} />}
      {gameId === 'cipher_dial' && <CipherSumGame seed={seed} onFinish={finishOnce} />}
    </div>
  );
};

/* 1. MEMORY GRID */
const MemoryGridGame: React.FC<{ seed: number; onFinish: (score: number) => void }> = ({ seed, onFinish }) => {
  const [stage, setStage] = useState(0); // 0..2 (3 rounds)
  const [showing, setShowing] = useState(true);
  const [picked, setPicked] = useState<number[]>([]);
  const [score, setScore] = useState(0);

  const stages = useMemo(() => {
    const rng = mulberry32(seed + 11);
    const makeSet = (count: number) => {
      const s = new Set<number>();
      while (s.size < count) s.add(Math.floor(rng() * 16));
      return Array.from(s);
    };
    return [makeSet(4), makeSet(5), makeSet(6)];
  }, [seed]);

  const currentTargets = stages[stage];

  useEffect(() => {
    setShowing(true);
    setPicked([]);
    const t = window.setTimeout(() => setShowing(false), 1850);
    return () => window.clearTimeout(t);
  }, [stage]);

  const handleTap = (idx: number) => {
    if (showing || picked.includes(idx)) return;
    const next = [...picked, idx];
    setPicked(next);
    const hit = currentTargets.includes(idx);
    soundEngine.playMiniTap(hit ? 'good' : 'bad');

    if (next.length === currentTargets.length) {
      const correctCount = next.filter((n) => currentTargets.includes(n)).length;
      const stagePoints = Math.round((correctCount / currentTargets.length) * 333);
      const nextScore = score + stagePoints;
      setScore(nextScore);
      window.setTimeout(() => {
        if (stage >= 2) {
          onFinish(nextScore);
        } else {
          setStage(stage + 1);
        }
      }, 420);
    }
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-xs text-[#98A2B3]">
        <span>Stage {stage + 1} of 3</span>
        <span>{showing ? 'Memorize lit tiles' : `Select ${currentTargets.length - picked.length} more`}</span>
      </div>
      <div className="mx-auto grid max-w-[280px] grid-cols-4 gap-2.5">
        {Array.from({ length: 16 }).map((_, idx) => {
          const isLit = showing && currentTargets.includes(idx);
          const isPicked = picked.includes(idx);
          const isWrong = !showing && isPicked && !currentTargets.includes(idx);
          const isRight = !showing && isPicked && currentTargets.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleTap(idx)}
              className={`aspect-square min-h-[54px] rounded-lg border transition-all duration-150 ${
                isLit
                  ? 'border-[#C43E49] bg-[#9F2B34] shadow-[0_0_16px_rgba(196,62,73,0.45)]'
                  : isRight
                    ? 'border-[#9BA6B8] bg-[#2D3A52]'
                    : isWrong
                      ? 'border-[#9F2B34] bg-[#3B171D]'
                      : 'border-[#222B3E] bg-[#121826] hover:border-[#3A4763]'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};

/* 2. REACTION PULSE */
const ReactionPulseGame: React.FC<{ seed: number; onFinish: (score: number) => void }> = ({ seed, onFinish }) => {
  const [attempt, setAttempt] = useState(0); // 0..2
  const [state, setState] = useState<'wait' | 'ready' | 'early' | 'hit'>('wait');
  const [times, setTimes] = useState<number[]>([]);
  const goAtRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  const delays = useMemo(() => {
    const rng = mulberry32(seed + 23);
    return [1400 + rng() * 2000, 1200 + rng() * 2400, 1500 + rng() * 2200];
  }, [seed]);

  useEffect(() => {
    setState('wait');
    timerRef.current = window.setTimeout(() => {
      goAtRef.current = performance.now();
      setState('ready');
      soundEngine.playMiniTap('tap');
    }, delays[attempt]);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [attempt, delays]);

  const handlePress = () => {
    if (state === 'wait') {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      soundEngine.playMiniTap('bad');
      setState('early');
      const nextTimes = [...times, 900];
      setTimes(nextTimes);
      window.setTimeout(() => {
        if (attempt >= 2) {
          onFinish(calcScore(nextTimes));
        } else {
          setAttempt(attempt + 1);
        }
      }, 650);
    } else if (state === 'ready') {
      const rt = Math.round(performance.now() - goAtRef.current);
      soundEngine.playMiniTap('good');
      setState('hit');
      const nextTimes = [...times, rt];
      setTimes(nextTimes);
      window.setTimeout(() => {
        if (attempt >= 2) {
          onFinish(calcScore(nextTimes));
        } else {
          setAttempt(attempt + 1);
        }
      }, 650);
    }
  };

  const calcScore = (list: number[]) => {
    const avg = list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
    return Math.max(120, Math.min(1000, Math.round(1080 - avg * 1.15)));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-[#98A2B3]">
        <span>Attempt {attempt + 1} of 3</span>
        <span className="font-mono-tabular">
          {times.length > 0 ? `Last: ${times[times.length - 1]}ms` : 'Wait for crimson'}
        </span>
      </div>
      <button
        type="button"
        onClick={handlePress}
        className={`flex h-48 w-full flex-col items-center justify-center rounded-xl border text-center transition-colors duration-100 select-none ${
          state === 'ready'
            ? 'border-[#EAE6DF] bg-[#9F2B34] text-[#EAE6DF]'
            : state === 'early'
              ? 'border-[#6E2A31] bg-[#241216] text-[#D8949A]'
              : state === 'hit'
                ? 'border-[#3A4864] bg-[#161F31] text-[#EAE6DF]'
                : 'border-[#222B3E] bg-[#0F1421] text-[#98A2B3]'
        }`}
      >
        <span className="font-display text-2xl font-semibold tracking-wide">
          {state === 'ready'
            ? 'TAP NOW'
            : state === 'early'
              ? 'Too Early'
              : state === 'hit'
                ? `${times[times.length - 1]} ms`
                : 'Hold Steady...'}
        </span>
      </button>
    </div>
  );
};

/* 3. PATTERN LOCK */
const PATTERN_SYMBOLS = ['◆', '▲', '●', '■'];
const PatternLockGame: React.FC<{ seed: number; onFinish: (score: number) => void }> = ({ seed, onFinish }) => {
  const sequence = useMemo(() => {
    const rng = mulberry32(seed + 37);
    return Array.from({ length: 6 }, () => Math.floor(rng() * 4));
  }, [seed]);

  const [stepLen, setStepLen] = useState(3); // 3 -> 4 -> 5 -> 6
  const [litIdx, setLitIdx] = useState<number | null>(null);
  const [showing, setShowing] = useState(true);
  const [input, setInput] = useState<number[]>([]);
  const [score, setScore] = useState(0);

  useEffect(() => {
    setShowing(true);
    setInput([]);
    let i = 0;
    const timeouts: number[] = [];
    const playStep = () => {
      if (i >= stepLen) {
        setLitIdx(null);
        setShowing(false);
        return;
      }
      setLitIdx(sequence[i]);
      soundEngine.playMiniTap('tap');
      timeouts.push(window.setTimeout(() => setLitIdx(null), 380));
      i++;
      timeouts.push(window.setTimeout(playStep, 560));
    };
    timeouts.push(window.setTimeout(playStep, 350));
    return () => timeouts.forEach((t) => window.clearTimeout(t));
  }, [stepLen, sequence]);

  const handlePress = (pad: number) => {
    if (showing) return;
    const pos = input.length;
    const next = [...input, pad];
    setInput(next);

    if (pad !== sequence[pos]) {
      soundEngine.playMiniTap('bad');
      onFinish(score + Math.round((pos / 6) * 200));
      return;
    }

    soundEngine.playMiniTap('good');
    if (next.length === stepLen) {
      const gained = 250;
      const nextScore = score + gained;
      setScore(nextScore);
      if (stepLen >= 6) {
        onFinish(1000);
      } else {
        window.setTimeout(() => setStepLen(stepLen + 1), 400);
      }
    }
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-xs text-[#98A2B3]">
        <span>Sequence {stepLen - 2} of 4 ({stepLen} steps)</span>
        <span>{showing ? 'Watch pattern' : `${input.length} / ${stepLen}`}</span>
      </div>
      <div className="mx-auto grid max-w-[260px] grid-cols-2 gap-3">
        {PATTERN_SYMBOLS.map((sym, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handlePress(idx)}
            className={`flex h-24 items-center justify-center rounded-xl border text-3xl transition-all duration-150 ${
              litIdx === idx
                ? 'scale-[0.98] border-[#EAE6DF] bg-[#9F2B34] text-[#EAE6DF]'
                : 'border-[#232D42] bg-[#121826] text-[#B8C0CF] hover:border-[#42506E] active:bg-[#1E283D]'
            }`}
          >
            {sym}
          </button>
        ))}
      </div>
    </div>
  );
};

/* 4. NUMBER ORDER */
const NumberSequenceGame: React.FC<{ seed: number; onFinish: (score: number) => void }> = ({ seed, onFinish }) => {
  const numbers = useMemo(() => {
    const rng = mulberry32(seed + 53);
    const arr = Array.from({ length: 16 }, (_, i) => i + 1);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [seed]);

  const [nextNum, setNextNum] = useState(1);
  const [mistakes, setMistakes] = useState(0);
  const startRef = useRef<number>(performance.now());

  const handleTap = (n: number) => {
    if (n === nextNum) {
      soundEngine.playMiniTap('good');
      if (n === 16) {
        const elapsedSec = (performance.now() - startRef.current) / 1000;
        const speedScore = Math.max(150, Math.round(1000 - Math.max(0, elapsedSec - 6) * 32 - mistakes * 40));
        onFinish(speedScore);
      } else {
        setNextNum(nextNum + 1);
      }
    } else {
      soundEngine.playMiniTap('bad');
      setMistakes((m) => m + 1);
    }
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-xs text-[#98A2B3]">
        <span>Find next: <strong className="font-mono-tabular text-sm text-[#EAE6DF]">{nextNum}</strong></span>
        <span className="font-mono-tabular">{mistakes} misses</span>
      </div>
      <div className="mx-auto grid max-w-[280px] grid-cols-4 gap-2">
        {numbers.map((n) => {
          const done = n < nextNum;
          return (
            <button
              key={n}
              type="button"
              disabled={done}
              onClick={() => handleTap(n)}
              className={`aspect-square min-h-[54px] rounded-lg border font-mono-tabular text-lg font-semibold transition-all duration-150 ${
                done
                  ? 'border-[#182030] bg-[#0B0F1A] text-[#3B4457]'
                  : 'border-[#253047] bg-[#131A29] text-[#EAE6DF] hover:border-[#4A597A] active:bg-[#9F2B34]'
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* 5. SPEED TAP */
const SpeedTapGame: React.FC<{ durationSeconds: number; onFinish: (score: number) => void }> = ({ durationSeconds, onFinish }) => {
  const [started, setStarted] = useState(false);
  const [timeLeft, setTimeLeft] = useState(durationSeconds);
  const [taps, setTaps] = useState(0);
  const tapsRef = useRef(0);

  useEffect(() => {
    if (!started) return;
    const endAt = performance.now() + durationSeconds * 1000;
    const id = window.setInterval(() => {
      const rem = Math.max(0, (endAt - performance.now()) / 1000);
      setTimeLeft(rem);
      if (rem <= 0) {
        window.clearInterval(id);
        const tps = tapsRef.current / Math.max(1, durationSeconds);
        onFinish(Math.min(1000, Math.round(tps * 125)));
      }
    }, 60);
    return () => window.clearInterval(id);
  }, [started, durationSeconds, onFinish]);

  const handleTap = () => {
    if (!started) setStarted(true);
    tapsRef.current += 1;
    setTaps(tapsRef.current);
    soundEngine.playMiniTap('tap');
  };

  return (
    <div className="space-y-4 text-center">
      <div className="flex items-center justify-between text-xs text-[#98A2B3]">
        <span className="font-mono-tabular">Time: {timeLeft.toFixed(1)}s</span>
        <span className="font-mono-tabular">Taps: {taps}</span>
      </div>
      <button
        type="button"
        onClick={handleTap}
        className="flex h-48 w-full flex-col items-center justify-center rounded-xl border border-[#3B4866] bg-[#131B2C] text-[#EAE6DF] transition-transform duration-75 active:scale-[0.97] active:bg-[#9F2B34]"
      >
        <span className="font-mono-tabular text-5xl font-semibold">{taps}</span>
        <span className="mt-2 text-xs text-[#98A2B3]">
          {started ? 'Keep tapping fast' : 'Tap to begin countdown'}
        </span>
      </button>
    </div>
  );
};

/* 6. SYMBOL MATCH */
const MATCH_ICONS = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const SymbolMatchGame: React.FC<{ seed: number; onFinish: (score: number) => void }> = ({ seed, onFinish }) => {
  const deck = useMemo(() => {
    const rng = mulberry32(seed + 71);
    const items = [...MATCH_ICONS, ...MATCH_ICONS];
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }, [seed]);

  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const lockedRef = useRef(false);

  const handleFlip = (idx: number) => {
    if (lockedRef.current || flipped.includes(idx) || matched.includes(idx)) return;
    soundEngine.playMiniTap('tap');
    const next = [...flipped, idx];
    setFlipped(next);

    if (next.length === 2) {
      lockedRef.current = true;
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const [a, b] = next;
      if (deck[a] === deck[b]) {
        soundEngine.playMiniTap('good');
        const nextMatched = [...matched, a, b];
        setMatched(nextMatched);
        setFlipped([]);
        lockedRef.current = false;
        if (nextMatched.length === deck.length) {
          const score = Math.max(200, Math.min(1000, Math.round(1000 - Math.max(0, nextMoves - 6) * 65)));
          onFinish(score);
        }
      } else {
        soundEngine.playMiniTap('bad');
        window.setTimeout(() => {
          setFlipped([]);
          lockedRef.current = false;
        }, 550);
      }
    }
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-xs text-[#98A2B3]">
        <span>Pairs: {matched.length / 2} / 6</span>
        <span className="font-mono-tabular">Moves: {moves}</span>
      </div>
      <div className="mx-auto grid max-w-[300px] grid-cols-4 gap-2">
        {deck.map((sym, idx) => {
          const revealed = flipped.includes(idx) || matched.includes(idx);
          const isMatched = matched.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleFlip(idx)}
              className={`aspect-square min-h-[58px] rounded-lg border font-display text-lg font-semibold transition-all duration-150 ${
                isMatched
                  ? 'border-[#506080] bg-[#1E2940] text-[#EAE6DF]'
                  : revealed
                    ? 'border-[#C43E49] bg-[#9F2B34]/85 text-[#EAE6DF]'
                    : 'border-[#222B3E] bg-[#111725] text-transparent hover:border-[#3C4966]'
              }`}
            >
              {revealed ? sym : '·'}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* 7. CIPHER SUM */
const CipherSumGame: React.FC<{ seed: number; onFinish: (score: number) => void }> = ({ seed, onFinish }) => {
  const problems = useMemo(() => {
    const rng = mulberry32(seed + 89);
    return Array.from({ length: 5 }, () => {
      const a = 4 + Math.floor(rng() * 14);
      const b = 3 + Math.floor(rng() * 12);
      const op = rng() > 0.45 ? '+' : '-';
      const big = Math.max(a, b);
      const small = Math.min(a, b);
      const ans = op === '+' ? big + small : big - small;
      const opts = new Set<number>([ans]);
      while (opts.size < 4) {
        opts.add(ans + (Math.floor(rng() * 9) - 4 || 2));
      }
      const choices = Array.from(opts).sort(() => rng() - 0.5);
      return { text: `${big} ${op} ${small}`, ans, choices };
    });
  }, [seed]);

  const [idx, setIdx] = useState(0);
  const [correct, setCorrect] = useState(0);
  const startRef = useRef<number>(performance.now());

  const handlePick = (val: number) => {
    const isRight = val === problems[idx].ans;
    soundEngine.playMiniTap(isRight ? 'good' : 'bad');
    const nextCorrect = correct + (isRight ? 1 : 0);
    setCorrect(nextCorrect);
    if (idx >= problems.length - 1) {
      const elapsed = (performance.now() - startRef.current) / 1000;
      const accuracyScore = nextCorrect * 165;
      const speedBonus = Math.max(0, Math.round(175 - elapsed * 9));
      onFinish(Math.min(1000, accuracyScore + speedBonus));
    } else {
      setIdx(idx + 1);
    }
  };

  const p = problems[idx];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-[#98A2B3]">
        <span>Equation {idx + 1} of {problems.length}</span>
        <span className="font-mono-tabular">{correct} correct</span>
      </div>
      <div className="rounded-xl border border-[#222C40] bg-[#0D1320] py-7 text-center font-mono-tabular text-4xl font-semibold text-[#EAE6DF]">
        {p.text} = ?
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {p.choices.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => handlePick(c)}
            className="min-h-[52px] rounded-lg border border-[#26324A] bg-[#131B2B] font-mono-tabular text-xl font-semibold text-[#EAE6DF] transition-colors hover:border-[#4A5A7D] active:bg-[#9F2B34]"
          >
            {c}
          </button>
        ))}
      </div>
    </div>
  );
};
