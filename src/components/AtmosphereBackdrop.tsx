import React, { useState } from 'react';
import { GamePhase } from '../shared/types';

const BACKDROP_IMAGES = {
  lobby: '/src/assets/images/hero_thriller_hall_1797985394557.jpg',
  night: '/src/assets/images/phase_night_city_1797985394765.jpg',
  morning: '/src/assets/images/phase_morning_fog_1797985395081.jpg',
  endgame: '/src/assets/images/phase_endgame_dossier_1797985395314.jpg',
};

interface AtmosphereBackdropProps {
  phase: GamePhase | 'landing';
  tensionLevel: number; // 0..4
}

export const AtmosphereBackdrop: React.FC<AtmosphereBackdropProps> = ({ phase, tensionLevel }) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  let src = BACKDROP_IMAGES.lobby;
  if (phase === 'night' || phase === 'role_reveal' || phase === 'leaderboard') {
    src = BACKDROP_IMAGES.night;
  } else if (
    phase === 'morning' ||
    phase === 'discussion' ||
    phase === 'voting' ||
    phase === 'runoff_voting' ||
    phase === 'vote_results' ||
    phase === 'elimination' ||
    phase === 'round_summary'
  ) {
    src = BACKDROP_IMAGES.morning;
  } else if (phase === 'game_over') {
    src = BACKDROP_IMAGES.endgame;
  }

  // Escalating darkness and crimson atmospheric pressure as citizens die
  const darknessByTension = [0.56, 0.66, 0.74, 0.81, 0.87];
  const baseDarkness = darknessByTension[Math.min(4, Math.max(0, tensionLevel))];
  const phaseDarkOffset = phase === 'night' ? 0.1 : phase === 'elimination' ? 0.08 : 0;
  const overlayOpacity = Math.min(0.92, baseDarkness + phaseDarkOffset);

  const crimsonOpacity =
    phase === 'elimination'
      ? 0.24
      : phase === 'night'
        ? 0.08 + tensionLevel * 0.045
        : tensionLevel * 0.035;

  const isFailed = failedSrc === src;

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#05070B]" aria-hidden="true">
      {!isFailed ? (
        <img
          key={src}
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-cover object-center transition-opacity duration-1000"
          style={{
            filter: `saturate(${Math.max(0.45, 0.9 - tensionLevel * 0.1)}) brightness(${Math.max(0.55, 0.9 - tensionLevel * 0.08)})`,
          }}
        />
      ) : (
        <div
          className="h-full w-full"
          style={{
            background:
              'radial-gradient(circle at 50% 25%, #162038 0%, #090D18 52%, #05070B 100%)',
          }}
        />
      )}

      {/* Atmospheric base darkness scrim */}
      <div
        className="absolute inset-0 transition-opacity duration-1000"
        style={{
          background: `linear-gradient(180deg, rgba(5,7,11,${overlayOpacity * 0.85}) 0%, rgba(8,12,22,${overlayOpacity * 0.72}) 45%, rgba(5,7,11,${Math.min(0.96, overlayOpacity + 0.12)}) 100%)`,
        }}
      />

      {/* Escalating crimson tension haze */}
      <div
        className={`absolute inset-0 transition-opacity duration-1000 ${tensionLevel >= 2 || phase === 'elimination' ? 'animate-vignette-pulse' : ''}`}
        style={{
          background: `radial-gradient(ellipse at 50% 100%, rgba(159,43,52,${crimsonOpacity}) 0%, rgba(159,43,52,${crimsonOpacity * 0.25}) 42%, transparent 72%)`,
        }}
      />

      {/* Drifting fog silhouettes */}
      <div
        className="fog-layer-a absolute -inset-x-20 bottom-0 h-[55vh]"
        style={{
          background:
            'radial-gradient(ellipse 65% 50% at 30% 80%, rgba(36,48,74,0.34), transparent 70%)',
        }}
      />
      <div
        className="fog-layer-b absolute -inset-x-20 top-0 h-[55vh]"
        style={{
          background:
            'radial-gradient(ellipse 60% 45% at 75% 20%, rgba(28,38,58,0.28), transparent 70%)',
        }}
      />

      {/* Deep cinematic radial vignette */}
      <div
        className="absolute inset-0"
        style={{
          boxShadow: `inset 0 0 ${110 + tensionLevel * 35}px rgba(2,4,8,0.92)`,
        }}
      />

      {/* Subtle film grain texture */}
      <div className="film-grain absolute inset-0 opacity-60" />
    </div>
  );
};
