import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GameSettings,
  PrivatePlayerState,
  PublicRoomState,
  ServerToClientEvent,
} from './shared/types';
import { AtmosphereBackdrop } from './components/AtmosphereBackdrop';
import { LandingView } from './components/LandingView';
import { MainScreenView } from './components/MainScreenView';
import { PlayerMobileView } from './components/PlayerMobileView';
import { HostControlDrawer } from './components/HostControlDrawer';
import { TutorialModal } from './components/TutorialModal';
import { soundEngine } from './audio/soundEngine';

export default function App() {
  const [initialRoomCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  });

  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [publicState, setPublicState] = useState<PublicRoomState | null>(null);
  const [privateState, setPrivateState] = useState<PrivatePlayerState | null>(null);
  const [joinUrl, setJoinUrl] = useState('');
  const [viewMode, setViewMode] = useState<'main' | 'phone'>('phone');
  const [controlsOpen, setControlsOpen] = useState(false);
  const [tutorialState, setTutorialState] = useState<{ open: boolean; mode: 'prompt' | 'guide'; startsGame: boolean }>({
    open: false,
    mode: 'guide',
    startsGame: false,
  });
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [localSoundEnabled, setLocalSoundEnabled] = useState(true);
  const [restoring, setRestoring] = useState(true);

  const wsRef = useRef<WebSocket | null>(null);
  const tokenRef = useRef<string | null>(null);
  const roomCodeRef = useRef<string | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4200);
  }, []);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const connectWebSocket = useCallback(
    (code: string, token: string | null) => {
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore close errors
        }
      }
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const url = `${proto}://${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'auth',
            roomCode: code,
            token: token || undefined,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as ServerToClientEvent;
          if (data.type === 'room:state') {
            setPublicState(data.publicState);
            setPrivateState(data.privateState);
            setError(null);
            soundEngine.setAtmosphere(
              data.publicState.tensionLevel,
              data.publicState.phase === 'night'
            );
          } else if (data.type === 'sound:cue') {
            soundEngine.playCue(data.cue);
          } else if (data.type === 'error') {
            if (data.code === 'ROOM_NOT_FOUND' || data.code === 'UNAUTHORIZED') {
              setRoomCode(null);
              setPublicState(null);
              setPrivateState(null);
              tokenRef.current = null;
              roomCodeRef.current = null;
              setError(data.message);
            } else {
              showToast(data.message);
            }
          } else if (data.type === 'kicked') {
            setRoomCode(null);
            setPublicState(null);
            setPrivateState(null);
            tokenRef.current = null;
            roomCodeRef.current = null;
            setError(data.reason);
          }
        } catch {
          // ignore malformed packet
        }
      };

      ws.onclose = () => {
        if (roomCodeRef.current === code) {
          reconnectTimerRef.current = window.setTimeout(() => {
            connectWebSocket(code, tokenRef.current);
          }, 1600);
        }
      };
    },
    [showToast]
  );

  // Heartbeat keep-alive
  useEffect(() => {
    const id = window.setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 20000);
    return () => window.clearInterval(id);
  }, []);

  // Restore session on browser refresh via HttpOnly cookie
  useEffect(() => {
    let active = true;
    fetch('/api/session/restore', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data.active && (!initialRoomCode || initialRoomCode === data.roomCode)) {
          tokenRef.current = data.token;
          roomCodeRef.current = data.roomCode;
          setRoomCode(data.roomCode);
          setIsHost(Boolean(data.isHost));
          setJoinUrl(`${window.location.origin}/?room=${data.roomCode}`);
          setPublicState(data.publicState);
          setPrivateState(data.privateState);
          setViewMode(data.isHost ? 'main' : 'phone');
          connectWebSocket(data.roomCode, data.token);
        }
      })
      .catch(() => {
        // Silent restore failure; show landing screen
      })
      .finally(() => {
        if (active) setRestoring(false);
      });

    return () => {
      active = false;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [connectWebSocket, initialRoomCode]);

  // Sync audio volume with room settings
  useEffect(() => {
    if (publicState) {
      soundEngine.configure(
        publicState.settings.soundEnabled && localSoundEnabled,
        publicState.settings.musicVolume,
        publicState.settings.sfxVolume
      );
    } else {
      soundEngine.configure(localSoundEnabled, 0.45, 0.7);
    }
  }, [publicState, localSoundEnabled]);

  const handleCreateRoom = async (joinAsPlayer: boolean, hostName: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ joinAsPlayer, hostName }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not create room.');
        return;
      }
      tokenRef.current = data.token;
      roomCodeRef.current = data.roomCode;
      setRoomCode(data.roomCode);
      setIsHost(true);
      setJoinUrl(`${window.location.origin}/?room=${data.roomCode}`);
      setPublicState(data.publicState);
      setPrivateState(data.privateState);
      setViewMode('main');
      connectWebSocket(data.roomCode, data.token);
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTestRoom = async (hostName: string, botCount: number) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/rooms/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ hostName, botCount }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not create Test Mode room.');
        return;
      }
      tokenRef.current = data.token;
      roomCodeRef.current = data.roomCode;
      setRoomCode(data.roomCode);
      setIsHost(true);
      setJoinUrl(`${window.location.origin}/?room=${data.roomCode}`);
      setPublicState(data.publicState);
      setPrivateState(data.privateState);
      // Show main lobby so host can inspect bots/settings & start (with pre-game tutorial prompt!)
      setViewMode('main');
      connectWebSocket(data.roomCode, data.token);
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (code: string, name: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not join room.');
        return;
      }
      tokenRef.current = data.token;
      roomCodeRef.current = data.roomCode;
      setRoomCode(data.roomCode);
      setIsHost(false);
      setJoinUrl(`${window.location.origin}/?room=${data.roomCode}`);
      setPublicState(data.publicState);
      setPrivateState(data.privateState);
      setViewMode('phone');
      connectWebSocket(data.roomCode, data.token);
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    roomCodeRef.current = null;
    tokenRef.current = null;
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setRoomCode(null);
    setIsHost(false);
    setPublicState(null);
    setPrivateState(null);
    setControlsOpen(false);
    setTutorialState({ open: false, mode: 'guide', startsGame: false });
    await fetch('/api/session/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
  };

  const handleToggleSound = () => {
    soundEngine.unlock();
    if (isHost && publicState) {
      sendWs({
        type: 'host:settings',
        settings: { soundEnabled: !publicState.settings.soundEnabled },
      });
    } else {
      setLocalSoundEnabled((v) => !v);
    }
  };

  const handleUpdateSettings = (patch: Partial<GameSettings>) => {
    sendWs({ type: 'host:settings', settings: patch });
  };

  // Always ask whether to watch the tutorial before starting any game (real or Test Mode)
  const requestStartWithTutorial = () => {
    soundEngine.unlock();
    setTutorialState({ open: true, mode: 'prompt', startsGame: true });
  };

  const executeStartGame = () => {
    soundEngine.unlock();
    setTutorialState({ open: false, mode: 'guide', startsGame: false });
    sendWs({ type: 'host:start' });
    // In Test Mode, jump straight into the player view so the user plays right alongside the bots!
    if (publicState?.testMode && privateState) {
      setViewMode('phone');
    }
  };

  const openTutorialGuide = () => {
    setTutorialState({ open: true, mode: 'guide', startsGame: false });
  };

  const phase = publicState?.phase ?? 'landing';
  const tension = publicState?.tensionLevel ?? 0;

  return (
    <div className="relative min-h-screen bg-[#05070B] text-[#EAE6DF]">
      <AtmosphereBackdrop phase={phase} tensionLevel={tension} />

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-[65] -translate-x-1/2 rounded-lg border border-[#6E2A31] bg-[#1D0F13]/95 px-4 py-2.5 text-sm text-[#F2CFD2] shadow-xl">
          {toast}
        </div>
      )}

      <TutorialModal
        key={tutorialState.open ? `open-${tutorialState.mode}-${tutorialState.startsGame}` : 'closed'}
        open={tutorialState.open}
        initialMode={tutorialState.mode}
        confirmLabel="Start Game"
        onStartNow={tutorialState.startsGame ? executeStartGame : undefined}
        onClose={() => setTutorialState({ open: false, mode: 'guide', startsGame: false })}
      />

      {restoring ? (
        <div className="relative z-10 flex min-h-screen items-center justify-center">
          <p className="font-display text-lg tracking-[0.16em] text-[#98A2B3]">SPY, MAYBE?</p>
        </div>
      ) : !roomCode || !publicState ? (
        <LandingView
          initialRoomCode={initialRoomCode}
          soundEnabled={localSoundEnabled}
          onToggleSound={handleToggleSound}
          onOpenTutorial={openTutorialGuide}
          onCreateRoom={handleCreateRoom}
          onCreateTestRoom={handleCreateTestRoom}
          onJoinRoom={handleJoinRoom}
          error={error}
          busy={busy}
        />
      ) : viewMode === 'main' && isHost ? (
        <>
          <MainScreenView
            room={publicState}
            joinUrl={joinUrl}
            isHost={isHost}
            hostHasPlayerSeat={Boolean(privateState)}
            myPlayerId={privateState?.playerId ?? null}
            onSwitchToPhoneView={() => setViewMode('phone')}
            onOpenControls={() => setControlsOpen(true)}
            onOpenTutorial={openTutorialGuide}
            onStartGame={requestStartWithTutorial}
            onAdvance={() => {
              soundEngine.unlock();
              sendWs({ type: 'host:advance' });
            }}
            onTogglePause={() => sendWs({ type: 'host:pause_toggle' })}
            onToggleSound={handleToggleSound}
            onPlayAgain={() => sendWs({ type: 'host:play_again' })}
            onKickPlayer={(targetId) => sendWs({ type: 'host:kick', targetId })}
            onAddBot={() => sendWs({ type: 'host:add_bot' })}
            onSendChat={(text) => sendWs({ type: 'player:chat', text })}
            onHostJoinAsPlayer={(name) =>
              sendWs({
                type: 'host:join_as_player',
                name,
                token: tokenRef.current,
              })
            }
            onLeave={handleLeave}
          />
          <HostControlDrawer
            open={controlsOpen}
            onClose={() => setControlsOpen(false)}
            room={publicState}
            onUpdateSettings={handleUpdateSettings}
            onAdvance={() => sendWs({ type: 'host:advance' })}
            onTogglePause={() => sendWs({ type: 'host:pause_toggle' })}
            onRestartRound={() => sendWs({ type: 'host:restart_round' })}
            onEndGame={() => sendWs({ type: 'host:end_game' })}
            onKickPlayer={(targetId) => sendWs({ type: 'host:kick', targetId })}
          />
        </>
      ) : privateState ? (
        <PlayerMobileView
          room={publicState}
          me={privateState}
          isHost={isHost}
          onSwitchToMainScreen={isHost ? () => setViewMode('main') : undefined}
          onOpenTutorial={openTutorialGuide}
          onHostAdvance={isHost ? () => sendWs({ type: 'host:advance' }) : undefined}
          onToggleSound={handleToggleSound}
          onAckRole={() => sendWs({ type: 'player:ack_role' })}
          onSubmitMiniGameScore={(score) => sendWs({ type: 'player:minigame_score', score })}
          onSubmitNightAction={(targetId) => sendWs({ type: 'player:night_action', targetId })}
          onVote={(targetId) => sendWs({ type: 'player:vote', targetId })}
          onSendChat={(text) => sendWs({ type: 'player:chat', text })}
          onSendSpyChat={(text) => sendWs({ type: 'player:spy_chat', text })}
          onLeave={handleLeave}
        />
      ) : (
        <MainScreenView
          room={publicState}
          joinUrl={joinUrl}
          isHost={isHost}
          hostHasPlayerSeat={false}
          myPlayerId={null}
          onSwitchToPhoneView={() => {}}
          onOpenControls={() => setControlsOpen(true)}
          onOpenTutorial={openTutorialGuide}
          onStartGame={requestStartWithTutorial}
          onAdvance={() => sendWs({ type: 'host:advance' })}
          onTogglePause={() => sendWs({ type: 'host:pause_toggle' })}
          onToggleSound={handleToggleSound}
          onPlayAgain={() => sendWs({ type: 'host:play_again' })}
          onKickPlayer={(targetId) => sendWs({ type: 'host:kick', targetId })}
          onAddBot={() => sendWs({ type: 'host:add_bot' })}
          onSendChat={() => {}}
          onHostJoinAsPlayer={() => {}}
          onLeave={handleLeave}
        />
      )}
    </div>
  );
}
