import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import QRCode from 'qrcode';
import { WebSocket, WebSocketServer } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  addChatMessage,
  addPlayer,
  advancePhase,
  beginNightPhase,
  buildPrivateState,
  buildPublicState,
  checkAllNightComplete,
  checkAllVotesCast,
  createRoom,
  endGameEarly,
  hashToken,
  removePlayerFromLobbyOrKick,
  resetToLobby,
  restartCurrentRound,
  sanitizeRoomCode,
  ServerPlayer,
  ServerRoom,
  startGame,
  togglePause,
  updateSettings,
} from './server/gameEngine.js';
import {
  chooseBotDoctorTarget,
  chooseBotPoliceTarget,
  chooseBotSpyTarget,
  chooseBotVote,
  generateBotChatReply,
  generateRealisticBotScore,
  pickBotName,
} from './server/botEngine.js';
import { ServerToClientEvent } from './src/shared/types.js';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface ClientMeta {
  ws: WebSocket;
  roomCode: string | null;
  playerId: string | null;
  isHost: boolean;
  lastHeartbeat: number;
}

const rooms = new Map<string, ServerRoom>();
const roomBotTimers = new Map<string, Set<NodeJS.Timeout>>();
const roomChatBusy = new Set<string>();
const clients = new Set<ClientMeta>();
const COOKIE_NAME = 'spy_maybe_session';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function parseSafeHttpOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function getRequestOrigin(req: express.Request): string {
  const forwardedHost = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim();
  const forwardedProto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim();
  if (forwardedHost) {
    const proto = forwardedProto === 'http' || forwardedProto === 'https'
      ? forwardedProto
      : forwardedHost.startsWith('localhost') || forwardedHost.startsWith('127.0.0.1')
        ? 'http'
        : 'https';
    return `${proto}://${forwardedHost}`;
  }

  const originHeader = parseSafeHttpOrigin(req.headers.origin);
  if (originHeader) return originHeader;

  const refererOrigin = parseSafeHttpOrigin(req.headers.referer);
  if (refererOrigin) return refererOrigin;

  const hostHeader = req.headers.host?.trim();
  if (hostHeader && !hostHeader.startsWith('0.0.0.0')) {
    const proto = req.secure ? 'https' : hostHeader.startsWith('localhost') || hostHeader.startsWith('127.0.0.1') ? 'http' : 'https';
    return `${proto}://${hostHeader}`;
  }

  const envUrl = parseSafeHttpOrigin(process.env.APP_URL?.trim());
  if (envUrl && !process.env.APP_URL?.includes('MY_APP_URL')) {
    return envUrl;
  }

  return `http://localhost:${PORT}`;
}

function isAllowedWebSocketOrigin(req: http.IncomingMessage): boolean {
  const origin = req.headers.origin;
  // Allow same-origin, non-browser clients, and privacy-restricted mobile QR webviews.
  // Authorization is strictly enforced via per-room 24-byte random tokens in verifyTokenForRoom.
  if (!origin || origin === 'null') return true;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function safeSend(ws: WebSocket, payload: ServerToClientEvent) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: ServerRoom, cue?: Extract<ServerToClientEvent, { type: 'sound:cue' }>['cue']) {
  const pubBase = buildPublicState(room);
  for (const client of clients) {
    if (client.roomCode !== room.code) continue;
    const priv = client.playerId ? buildPrivateState(room, client.playerId) : null;
    safeSend(client.ws, {
      type: 'room:state',
      publicState: pubBase,
      privateState: priv,
    });
    if (cue) {
      safeSend(client.ws, { type: 'sound:cue', cue });
    }
  }
}

function syncPresence(room: ServerRoom) {
  const connectedIds = new Set<string>();
  for (const c of clients) {
    if (c.roomCode === room.code && c.playerId && c.ws.readyState === WebSocket.OPEN) {
      connectedIds.add(c.playerId);
    }
  }
  for (const p of room.players.values()) {
    p.connected = p.isBot || connectedIds.has(p.id);
  }
}

function clearBotTimers(roomCode: string) {
  const timers = roomBotTimers.get(roomCode);
  if (timers) {
    for (const t of timers) clearTimeout(t);
    timers.clear();
  }
}

function scheduleBotTimer(room: ServerRoom, ms: number, fn: () => void) {
  let set = roomBotTimers.get(room.code);
  if (!set) {
    set = new Set();
    roomBotTimers.set(room.code, set);
  }
  const timer = setTimeout(() => {
    set?.delete(timer);
    if (!rooms.has(room.code)) return;
    fn();
  }, ms);
  set.add(timer);
}

function sendErrorToRoomHostOrSender(roomCode: string, message: string, senderWs?: WebSocket) {
  if (senderWs && senderWs.readyState === WebSocket.OPEN) {
    safeSend(senderWs, { type: 'error', message });
    return;
  }
  for (const c of clients) {
    if (c.roomCode === roomCode && c.isHost && c.ws.readyState === WebSocket.OPEN) {
      safeSend(c.ws, { type: 'error', message });
    }
  }
}

async function runBotChatSequence(
  room: ServerRoom,
  bots: ServerPlayer[],
  channel: 'public' | 'spy',
  triggerContext: string,
  expectedPhase: string,
  senderWs?: WebSocket
) {
  if (bots.length === 0 || roomChatBusy.has(`${room.code}:${channel}`)) return;
  const key = `${room.code}:${channel}`;
  roomChatBusy.add(key);
  try {
    for (const bot of bots) {
      const canSpeak = bot.alive || expectedPhase === 'lobby' || expectedPhase === 'game_over';
      if (!rooms.has(room.code) || room.phase !== expectedPhase || !canSpeak) break;
      room.botTypingName = channel === 'public' ? bot.name : null;
      if (channel === 'public') broadcastRoom(room);

      const reply = await generateBotChatReply(room, bot, channel, triggerContext);
      room.botTypingName = null;

      if (!rooms.has(room.code) || room.phase !== expectedPhase || !canSpeak) {
        broadcastRoom(room);
        break;
      }

      if (!reply.ok || !reply.text) {
        broadcastRoom(room);
        sendErrorToRoomHostOrSender(room.code, reply.error || 'AI bot chat unavailable.', senderWs);
        break;
      }

      addChatMessage(room, bot, reply.text, channel);
      broadcastRoom(room);
      await new Promise((r) => setTimeout(r, 950 + Math.floor(Math.random() * 800)));
    }
  } finally {
    room.botTypingName = null;
    roomChatBusy.delete(key);
    if (rooms.has(room.code)) broadcastRoom(room);
  }
}

function scheduleBotActionsForPhase(room: ServerRoom) {
  clearBotTimers(room.code);
  room.botTypingName = null;

  const livingBots = Array.from(room.players.values()).filter((p) => p.isBot && p.alive);
  if (livingBots.length === 0) return;

  if (room.phase === 'role_reveal') {
    for (const bot of livingBots) {
      scheduleBotTimer(room, 700 + Math.floor(Math.random() * 1400), () => {
        if (room.phase !== 'role_reveal') return;
        bot.roleAcknowledged = true;
        broadcastRoom(room);
      });
    }
    return;
  }

  if (room.phase === 'night') {
    for (const bot of livingBots) {
      // Bot completes mini-game with natural delay and realistic score
      const delay = 2200 + Math.floor(Math.random() * 4800);
      scheduleBotTimer(room, delay, () => {
        if (room.phase !== 'night' || !bot.alive) return;
        if (!bot.miniGameDone) {
          const score = generateRealisticBotScore();
          bot.lastRoundScore = score;
          bot.totalScore += score;
          bot.miniGameDone = true;
          if (score > room.statistics.highestSingleScore) {
            room.statistics.highestSingleScore = score;
            room.statistics.highestSingleScorePlayer = bot.name;
          }
        }

        // Bot performs secret night role action
        if (bot.role === 'spy') {
          const targetId = chooseBotSpyTarget(room, bot);
          if (targetId) {
            bot.spyTargetId = targetId;
            bot.hasNightActionSubmitted = true;
          }
        } else if (bot.role === 'doctor') {
          const targetId = chooseBotDoctorTarget(room, bot);
          if (targetId) {
            bot.doctorTargetId = targetId;
            bot.hasNightActionSubmitted = true;
          }
        } else if (bot.role === 'police' && bot.policeTargetId === null) {
          const targetId = chooseBotPoliceTarget(room, bot);
          const target = targetId ? room.players.get(targetId) : undefined;
          if (target) {
            const isSpy = target.role === 'spy';
            bot.policeTargetId = target.id;
            bot.policeHistory.push({
              round: room.round,
              targetId: target.id,
              targetName: target.name,
              isSpy,
              verdict: isSpy ? 'This player IS a spy.' : 'This player IS NOT a spy.',
            });
            bot.hasNightActionSubmitted = true;
            room.statistics.policeInvestigations += 1;
          }
        }

        if (room.settings.autoAdvance && checkAllNightComplete(room)) {
          const { cue } = advancePhase(room);
          broadcastRoom(room, cue);
          scheduleBotActionsForPhase(room);
          return;
        }
        broadcastRoom(room);
      });
    }

    // If a living human is a Spy and has fellow Spy bots, let a bot drop a quick strategy line in Spy Chat
    const humanSpies = Array.from(room.players.values()).filter((p) => !p.isBot && p.alive && p.role === 'spy');
    const spyBots = livingBots.filter((b) => b.role === 'spy');
    if (humanSpies.length > 0 && spyBots.length > 0) {
      scheduleBotTimer(room, 1800, () => {
        if (room.phase !== 'night') return;
        const starter = spyBots[Math.floor(Math.random() * spyBots.length)];
        void runBotChatSequence(
          room,
          [starter],
          'spy',
          'Start the secret spy chat for this night by suggesting who the spies should consider targeting.',
          'night'
        );
      });
    }
    return;
  }

  if (room.phase === 'discussion') {
    // Pick 2 living bots to kick off discussion naturally
    const shuffled = [...livingBots].sort(() => Math.random() - 0.5).slice(0, Math.min(2, livingBots.length));
    scheduleBotTimer(room, 1300, () => {
      if (room.phase !== 'discussion') return;
      void runBotChatSequence(
        room,
        shuffled,
        'public',
        'Discussion just opened after the morning announcement. Share a short opening reaction or suspicion.',
        'discussion'
      );
    });
    return;
  }

  if (room.phase === 'voting' || room.phase === 'runoff_voting') {
    for (const bot of livingBots) {
      scheduleBotTimer(room, 1200 + Math.floor(Math.random() * 2800), () => {
        if ((room.phase !== 'voting' && room.phase !== 'runoff_voting') || !bot.alive) return;
        bot.voteTargetId = chooseBotVote(room, bot);
        if (checkAllVotesCast(room)) {
          advancePhase(room);
          broadcastRoom(room, 'reveal');
          scheduleBotActionsForPhase(room);
          return;
        }
        broadcastRoom(room, 'vote');
      });
    }
  }
}

function verifyTokenForRoom(
  room: ServerRoom,
  token: string | undefined
): { isHost: boolean; playerId: string | null } | null {
  if (!token || typeof token !== 'string' || token.length < 8) return null;
  const tHash = hashToken(token);
  const hostBuf = Buffer.from(room.hostTokenHash, 'hex');
  const candBuf = Buffer.from(tHash, 'hex');
  if (hostBuf.length === candBuf.length && crypto.timingSafeEqual(hostBuf, candBuf)) {
    return { isHost: true, playerId: room.hostPlayerId };
  }
  for (const p of room.players.values()) {
    const pBuf = Buffer.from(p.tokenHash, 'hex');
    if (pBuf.length === candBuf.length && crypto.timingSafeEqual(pBuf, candBuf)) {
      return { isHost: false, playerId: p.id };
    }
  }
  return null;
}

function encodeCookieValue(roomCode: string, token: string): string {
  return `${roomCode}.${token}`;
}

function decodeCookieValue(raw: string | undefined): { roomCode: string; token: string } | null {
  if (!raw) return null;
  const dot = raw.indexOf('.');
  if (dot <= 0) return null;
  return {
    roomCode: sanitizeRoomCode(raw.slice(0, dot)),
    token: raw.slice(dot + 1),
  };
}

function setSessionCookie(res: express.Response, req: express.Request, roomCode: string, token: string) {
  const isSecure = req.secure || (req.headers['x-forwarded-proto'] as string)?.includes('https') || process.env.NODE_ENV === 'production';
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(encodeCookieValue(roomCode, token))}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${60 * 60 * 12}`,
  ];
  if (isSecure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: express.Response, req: express.Request) {
  const isSecure = req.secure || (req.headers['x-forwarded-proto'] as string)?.includes('https') || process.env.NODE_ENV === 'production';
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isSecure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  // Check if room code exists before joining
  app.get('/api/rooms/:code/info', (req, res) => {
    const code = sanitizeRoomCode(req.params.code);
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found. Check the code and try again.' });
      return;
    }
    res.json({
      code: room.code,
      phase: room.phase,
      playerCount: room.players.size,
      joinable: room.phase === 'lobby' && room.players.size < 20,
    });
  });

  // Generate QR Code SVG cleanly on the server (free, offline, zero external services)
  app.get('/api/qr', async (req, res) => {
    const code = sanitizeRoomCode(req.query.room);
    if (!code || !rooms.has(code)) {
      res.status(400).json({ error: 'Invalid room code' });
      return;
    }
    const base = getRequestOrigin(req);
    const joinUrl = `${base}/?room=${encodeURIComponent(code)}`;
    try {
      const svg = await QRCode.toString(joinUrl, {
        type: 'svg',
        margin: 1,
        width: 280,
        color: {
          dark: '#080C16',
          light: '#EAE6DF',
        },
      });
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Cache-Control', 'no-store');
      res.send(svg);
    } catch {
      res.status(500).json({ error: 'Failed to generate QR code' });
    }
  });

  // Create room
  app.post('/api/rooms', (req, res) => {
    const joinAsPlayer = Boolean(req.body?.joinAsPlayer);
    const hostName = typeof req.body?.hostName === 'string' ? req.body.hostName : '';
    const { room, hostToken, playerId } = createRoom(new Set(rooms.keys()), hostName, joinAsPlayer);
    rooms.set(room.code, room);

    const joinUrlBase = `${getRequestOrigin(req)}/?room=${encodeURIComponent(room.code)}`;
    setSessionCookie(res, req, room.code, hostToken);
    res.status(201).json({
      roomCode: room.code,
      token: hostToken,
      playerId,
      isHost: true,
      joinUrl: joinUrlBase,
      publicState: buildPublicState(room, joinUrlBase),
      privateState: playerId ? buildPrivateState(room, playerId) : null,
    });
  });

  // Create Test Mode room populated with realistic named AI bots
  app.post('/api/rooms/test', (req, res) => {
    const rawName = typeof req.body?.hostName === 'string' ? req.body.hostName : 'You';
    const requestedBots = Math.max(3, Math.min(11, Math.round(Number(req.body?.botCount) || 5)));
    const { room, hostToken, playerId } = createRoom(new Set(rooms.keys()), rawName || 'You', true, { testMode: true });
    rooms.set(room.code, room);

    const existingNames = new Set(Array.from(room.players.values()).map((p) => p.name.toLowerCase()));
    for (let i = 0; i < requestedBots; i++) {
      const botName = pickBotName(existingNames);
      existingNames.add(botName.toLowerCase());
      addPlayer(room, botName, { isBot: true });
    }

    // Balance default spies cleanly for larger bot lobbies
    const total = room.players.size;
    room.settings.spyCount = total >= 9 ? 2 : 1;
    room.settings.doctorCount = 1;
    room.settings.policeCount = 1;

    const joinUrlBase = `${getRequestOrigin(req)}/?room=${encodeURIComponent(room.code)}`;
    setSessionCookie(res, req, room.code, hostToken);
    res.status(201).json({
      roomCode: room.code,
      token: hostToken,
      playerId,
      isHost: true,
      joinUrl: joinUrlBase,
      publicState: buildPublicState(room, joinUrlBase),
      privateState: playerId ? buildPrivateState(room, playerId) : null,
    });
  });

  // Join existing room
  app.post('/api/rooms/:code/join', (req, res) => {
    const code = sanitizeRoomCode(req.params.code);
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found. Double-check the room code.' });
      return;
    }
    const displayName = typeof req.body?.name === 'string' ? req.body.name : '';
    const result = addPlayer(room, displayName);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    const joinUrlBase = `${getRequestOrigin(req)}/?room=${encodeURIComponent(room.code)}`;
    setSessionCookie(res, req, room.code, result.token);
    broadcastRoom(room);

    res.status(200).json({
      roomCode: room.code,
      token: result.token,
      playerId: result.player.id,
      isHost: false,
      joinUrl: joinUrlBase,
      publicState: buildPublicState(room, joinUrlBase),
      privateState: buildPrivateState(room, result.player.id),
    });
  });

  // Reconnect session from HttpOnly cookie after browser refresh
  app.get('/api/session/restore', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const parsed = decodeCookieValue(cookies[COOKIE_NAME]);
    if (!parsed) {
      res.json({ active: false });
      return;
    }
    const room = rooms.get(parsed.roomCode);
    if (!room) {
      clearSessionCookie(res, req);
      res.json({ active: false });
      return;
    }
    const auth = verifyTokenForRoom(room, parsed.token);
    if (!auth) {
      clearSessionCookie(res, req);
      res.json({ active: false });
      return;
    }
    const joinUrlBase = `${getRequestOrigin(req)}/?room=${encodeURIComponent(room.code)}`;
    res.json({
      active: true,
      roomCode: room.code,
      token: parsed.token,
      playerId: auth.playerId,
      isHost: auth.isHost,
      joinUrl: joinUrlBase,
      publicState: buildPublicState(room, joinUrlBase),
      privateState: auth.playerId ? buildPrivateState(room, auth.playerId) : null,
    });
  });

  app.post('/api/session/logout', (req, res) => {
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    if (!isAllowedWebSocketOrigin(req)) {
      ws.close(1008, 'Forbidden origin');
      return;
    }
    const meta: ClientMeta = {
      ws,
      roomCode: null,
      playerId: null,
      isHost: false,
      lastHeartbeat: Date.now(),
    };
    clients.add(meta);

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        const str = typeof raw === 'string' ? raw : raw.toString('utf8');
        if (str.length > 16384) return;
        msg = JSON.parse(str);
      } catch {
        safeSend(ws, { type: 'error', message: 'Invalid message format.' });
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';
      if (type === 'ping') {
        meta.lastHeartbeat = Date.now();
        safeSend(ws, { type: 'pong' });
        return;
      }

      // Authenticate socket with room + opaque token (or cookie fallback)
      if (type === 'auth') {
        const code = sanitizeRoomCode(msg.roomCode);
        const room = rooms.get(code);
        if (!room) {
          safeSend(ws, { type: 'error', message: 'Room no longer exists.', code: 'ROOM_NOT_FOUND' });
          return;
        }
        const cookies = parseCookies(req.headers.cookie);
        const cookieData = decodeCookieValue(cookies[COOKIE_NAME]);
        const token = typeof msg.token === 'string'
          ? msg.token
          : cookieData && cookieData.roomCode === code
            ? cookieData.token
            : undefined;

        const auth = verifyTokenForRoom(room, token);
        if (!auth) {
          safeSend(ws, { type: 'error', message: 'Session expired or unauthorized.', code: 'UNAUTHORIZED' });
          return;
        }

        meta.roomCode = room.code;
        meta.playerId = auth.playerId;
        meta.isHost = auth.isHost;
        meta.lastHeartbeat = Date.now();
        syncPresence(room);
        broadcastRoom(room);
        return;
      }

      // All subsequent messages require authenticated socket
      if (!meta.roomCode) {
        safeSend(ws, { type: 'error', message: 'Not connected to a room.' });
        return;
      }
      const room = rooms.get(meta.roomCode);
      if (!room) {
        safeSend(ws, { type: 'error', message: 'Room not found.', code: 'ROOM_NOT_FOUND' });
        return;
      }

      // HOST ONLY ACTIONS
      if (type.startsWith('host:')) {
        if (!meta.isHost) {
          safeSend(ws, { type: 'error', message: 'Only the host can perform this action.' });
          return;
        }

        switch (type) {
          case 'host:settings': {
            const patch = (msg.settings && typeof msg.settings === 'object') ? msg.settings : {};
            const res = updateSettings(room, patch as Record<string, unknown>);
            if (!res.ok) {
              safeSend(ws, { type: 'error', message: res.error || 'Invalid settings.' });
              return;
            }
            broadcastRoom(room);
            return;
          }
          case 'host:join_as_player': {
            if (room.hostPlayerId) {
              safeSend(ws, { type: 'error', message: 'Host is already joined as a player.' });
              return;
            }
            const name = typeof msg.name === 'string' ? msg.name : '';
            const token = typeof msg.token === 'string' ? msg.token : undefined;
            const auth = verifyTokenForRoom(room, token);
            if (!auth || !auth.isHost || !token) {
              safeSend(ws, { type: 'error', message: 'Unable to verify host session.' });
              return;
            }
            const added = addPlayer(room, name, { asHost: true, existingHostToken: token });
            if (!added.ok) {
              safeSend(ws, { type: 'error', message: added.error });
              return;
            }
            meta.playerId = added.player.id;
            syncPresence(room);
            broadcastRoom(room);
            return;
          }
          case 'host:add_bot': {
            if (room.phase !== 'lobby') {
              safeSend(ws, { type: 'error', message: 'Bots can only be added in the lobby.' });
              return;
            }
            const existingNames = new Set(Array.from(room.players.values()).map((p) => p.name.toLowerCase()));
            const botName = pickBotName(existingNames);
            const added = addPlayer(room, botName, { isBot: true });
            if (!added.ok) {
              safeSend(ws, { type: 'error', message: added.error });
              return;
            }
            room.testMode = true;
            broadcastRoom(room);
            return;
          }
          case 'host:start': {
            const res = startGame(room);
            if (!res.ok) {
              safeSend(ws, { type: 'error', message: res.error || 'Cannot start game.' });
              return;
            }
            broadcastRoom(room, 'start');
            scheduleBotActionsForPhase(room);
            return;
          }
          case 'host:advance': {
            const { cue } = advancePhase(room);
            broadcastRoom(room, cue);
            scheduleBotActionsForPhase(room);
            return;
          }
          case 'host:pause_toggle': {
            togglePause(room);
            broadcastRoom(room);
            return;
          }
          case 'host:restart_round': {
            const res = restartCurrentRound(room);
            if (!res.ok) {
              safeSend(ws, { type: 'error', message: res.error || 'Cannot restart round.' });
              return;
            }
            broadcastRoom(room, 'phase');
            scheduleBotActionsForPhase(room);
            return;
          }
          case 'host:end_game': {
            clearBotTimers(room.code);
            const winner = endGameEarly(room);
            broadcastRoom(room, winner === 'citizens' ? 'win_citizens' : 'win_spies');
            return;
          }
          case 'host:play_again': {
            clearBotTimers(room.code);
            resetToLobby(room);
            broadcastRoom(room, 'phase');
            return;
          }
          case 'host:kick': {
            const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
            const res = removePlayerFromLobbyOrKick(room, targetId);
            if (!res.ok) {
              safeSend(ws, { type: 'error', message: res.error || 'Could not remove player.' });
              return;
            }
            for (const c of clients) {
              if (c.roomCode === room.code && c.playerId === targetId) {
                safeSend(c.ws, { type: 'kicked', reason: 'Removed by the host.' });
                c.roomCode = null;
                c.playerId = null;
                c.isHost = false;
              }
            }
            syncPresence(room);
            broadcastRoom(room);
            return;
          }
        }
        return;
      }

      // PLAYER ONLY ACTIONS
      if (!meta.playerId) {
        safeSend(ws, { type: 'error', message: 'You must join as a player to do that.' });
        return;
      }
      const player = room.players.get(meta.playerId);
      if (!player) {
        safeSend(ws, { type: 'error', message: 'Player record not found.' });
        return;
      }

      switch (type) {
        case 'player:ack_role': {
          if (room.phase !== 'role_reveal') return;
          player.roleAcknowledged = true;
          broadcastRoom(room);
          return;
        }
        case 'player:minigame_score': {
          if (room.phase !== 'night') return;
          if (!player.alive) {
            safeSend(ws, { type: 'error', message: 'Spectators cannot submit scores.' });
            return;
          }
          if (player.miniGameDone) return; // Prevent duplicate score submission
          const rawScore = Number(msg.score);
          const safeScore = Number.isFinite(rawScore) ? Math.max(0, Math.min(1000, Math.round(rawScore))) : 0;
          player.lastRoundScore = safeScore;
          player.totalScore += safeScore;
          player.miniGameDone = true;
          if (safeScore > room.statistics.highestSingleScore) {
            room.statistics.highestSingleScore = safeScore;
            room.statistics.highestSingleScorePlayer = player.name;
          }
          if (room.settings.autoAdvance && checkAllNightComplete(room)) {
            advancePhase(room);
            broadcastRoom(room, 'reveal');
            return;
          }
          broadcastRoom(room);
          return;
        }
        case 'player:night_action': {
          if (room.phase !== 'night') return;
          if (!player.alive) {
            safeSend(ws, { type: 'error', message: 'Eliminated players cannot perform night actions.' });
            return;
          }
          const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
          const target = room.players.get(targetId);
          if (!target || !target.alive) {
            safeSend(ws, { type: 'error', message: 'Please select a valid living player.' });
            return;
          }

          if (player.role === 'spy') {
            // Spies can change their selection until night ends
            player.spyTargetId = target.id;
            player.hasNightActionSubmitted = true;
          } else if (player.role === 'doctor') {
            // Doctor can protect themselves or anyone else, including consecutive nights
            player.doctorTargetId = target.id;
            player.hasNightActionSubmitted = true;
          } else if (player.role === 'police') {
            // Police can investigate once per night; prevent changing target mid-night to prevent scanning everyone!
            if (player.policeTargetId !== null) {
              safeSend(ws, { type: 'error', message: 'You have already investigated a player tonight.' });
              return;
            }
            const isSpy = target.role === 'spy';
            const record = {
              round: room.round,
              targetId: target.id,
              targetName: target.name,
              isSpy,
              verdict: isSpy ? ('This player IS a spy.' as const) : ('This player IS NOT a spy.' as const),
            };
            player.policeTargetId = target.id;
            player.policeHistory.push(record);
            player.hasNightActionSubmitted = true;
            room.statistics.policeInvestigations += 1;
          } else {
            // Citizen: harmless local note acknowledgment ignored securely on server
            return;
          }

          if (room.settings.autoAdvance && checkAllNightComplete(room)) {
            advancePhase(room);
            broadcastRoom(room, 'reveal');
            return;
          }
          broadcastRoom(room);
          return;
        }
        case 'player:vote': {
          if (room.phase !== 'voting' && room.phase !== 'runoff_voting') return;
          if (!player.alive) {
            safeSend(ws, { type: 'error', message: 'Eliminated players are spectators and cannot vote.' });
            return;
          }
          const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
          if (targetId === 'skip') {
            player.voteTargetId = 'skip';
          } else {
            const target = room.players.get(targetId);
            if (!target || !target.alive) {
              safeSend(ws, { type: 'error', message: 'Select a valid living player or skip.' });
              return;
            }
            if (target.id === player.id) {
              safeSend(ws, { type: 'error', message: 'You cannot vote for yourself.' });
              return;
            }
            if (room.phase === 'runoff_voting' && !room.runoffCandidateIds.includes(target.id)) {
              safeSend(ws, { type: 'error', message: 'In a runoff, vote for one of the tied players or skip.' });
              return;
            }
            player.voteTargetId = target.id;
          }

          if (checkAllVotesCast(room)) {
            advancePhase(room);
            broadcastRoom(room, 'reveal');
            scheduleBotActionsForPhase(room);
            return;
          }
          broadcastRoom(room, 'vote');
          return;
        }
        case 'player:chat': {
          const allowedPhases = ['lobby', 'discussion', 'morning', 'voting', 'runoff_voting', 'round_summary', 'game_over'];
          if (!allowedPhases.includes(room.phase)) return;
          if (!player.alive && room.phase !== 'lobby' && room.phase !== 'game_over') {
            safeSend(ws, { type: 'error', message: 'Spectators cannot chat during active rounds.' });
            return;
          }
          const msgObj = addChatMessage(room, player, msg.text, 'public');
          if (!msgObj) return;
          broadcastRoom(room);

          // In Test Mode (or rooms with bots), trigger realistic Gemini bot replies!
          const livingBots = Array.from(room.players.values()).filter(
            (p) => p.isBot && (p.alive || room.phase === 'lobby' || room.phase === 'game_over')
          );
          if (livingBots.length > 0) {
            const lower = msgObj.text.toLowerCase();
            const mentioned = livingBots.filter((b) => lower.includes(b.name.toLowerCase()));
            const responders =
              mentioned.length > 0
                ? mentioned.slice(0, 2)
                : [...livingBots].sort(() => Math.random() - 0.5).slice(0, Math.min(room.phase === 'discussion' ? 2 : 1, livingBots.length));
            void runBotChatSequence(
              room,
              responders,
              'public',
              `${player.name} just said: "${msgObj.text}". Reply naturally to them.`,
              room.phase,
              ws
            );
          }
          return;
        }
        case 'player:spy_chat': {
          if (room.phase !== 'night' || !player.alive || player.role !== 'spy') {
            safeSend(ws, { type: 'error', message: 'Spy chat is only available to living spies at night.' });
            return;
          }
          const msgObj = addChatMessage(room, player, msg.text, 'spy');
          if (!msgObj) return;
          broadcastRoom(room);

          const fellowSpyBots = Array.from(room.players.values()).filter(
            (p) => p.isBot && p.alive && p.role === 'spy' && p.id !== player.id
          );
          if (fellowSpyBots.length > 0) {
            const responder = fellowSpyBots[Math.floor(Math.random() * fellowSpyBots.length)];
            void runBotChatSequence(
              room,
              [responder],
              'spy',
              `Fellow spy ${player.name} just said: "${msgObj.text}". Reply briefly to coordinate tonight's target.`,
              'night',
              ws
            );
          }
          return;
        }
      }
    });

    ws.on('close', () => {
      clients.delete(meta);
      if (meta.roomCode) {
        const room = rooms.get(meta.roomCode);
        if (room) {
          syncPresence(room);
          broadcastRoom(room);
        }
      }
    });
  });

  // Server tick for phase countdowns & room cleanup
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      // Auto-clean abandoned rooms after 6 hours
      if (now - room.lastActivityAt > 6 * 60 * 60 * 1000) {
        clearBotTimers(code);
        rooms.delete(code);
        continue;
      }

      if (
        room.settings.timersEnabled &&
        !room.paused &&
        room.phaseEndsAt !== null &&
        now >= room.phaseEndsAt
      ) {
        if (room.settings.autoAdvance || room.phase === 'night' || room.phase === 'voting' || room.phase === 'runoff_voting') {
          if (room.settings.autoAdvance) {
            const { cue } = advancePhase(room);
            broadcastRoom(room, cue);
            scheduleBotActionsForPhase(room);
          } else {
            // Stop timer cleanly at 0 and let host advance manually
            room.phaseEndsAt = null;
            broadcastRoom(room);
          }
        }
      }
    }
  }, 500);

  // Vite dev middleware or static dist serving
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SPY, MAYBE? server running on http://0.0.0.0:${PORT}`);
  });
}

// Keep beginNightPhase referenced cleanly if needed
void beginNightPhase;

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
