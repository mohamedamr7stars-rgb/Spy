import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { ServerPlayer, ServerRoom } from './gameEngine.js';

const BOT_NAMES_POOL = [
  'Elena',
  'Marcus',
  'Priya',
  'Devon',
  'Sofia',
  'Julian',
  'Nadia',
  'Owen',
  'Clara',
  'Tariq',
  'Maya',
  'Lucas',
  'Hana',
  'Mateo',
  'Chloe',
  'Zain',
  'Iris',
  'Leo',
  'Amina',
  'Victor',
];

const BOT_PERSONALITIES = [
  'calm and analytical; asks short pointed questions before accusing anyone',
  'skeptical and observant; notices contradictions and quiet players',
  'bold and direct; pushes the group to make a clear decision instead of stalling',
  'friendly but cautious; prefers protecting innocents and checking motives',
  'dryly witty and composed; speaks casually like a friend at a party',
  'sharp and concise; keeps messages punchy and reacts naturally to accusations',
];

let cachedAi: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAi;
}

export function pickBotName(existingNames: Set<string>): string {
  const available = BOT_NAMES_POOL.filter((n) => !existingNames.has(n.toLowerCase()));
  if (available.length > 0) {
    return available[crypto.randomInt(0, available.length)];
  }
  for (let i = 1; i <= 50; i++) {
    const candidate = `Guest ${i}`;
    if (!existingNames.has(candidate.toLowerCase())) return candidate;
  }
  return `Player ${crypto.randomInt(100, 999)}`;
}

export function getBotPersonality(playerId: string): string {
  const hash = crypto.createHash('sha256').update(playerId).digest();
  return BOT_PERSONALITIES[hash[0] % BOT_PERSONALITIES.length];
}

export function generateRealisticBotScore(): number {
  // Normal-ish spread between 360 and 950 regardless of role so scores never hint at roles
  const base = 360 + crypto.randomInt(0, 300) + crypto.randomInt(0, 300);
  return Math.min(990, base);
}

export function chooseBotSpyTarget(room: ServerRoom, bot: ServerPlayer): string | null {
  const living = Array.from(room.players.values()).filter((p) => p.alive);
  const nonSpies = living.filter((p) => p.role !== 'spy');
  if (nonSpies.length === 0) return null;

  // Prefer coordinating with a fellow spy's already-selected target (75% chance)
  const fellowChoices = living
    .filter((p) => p.role === 'spy' && p.id !== bot.id && p.spyTargetId)
    .map((p) => p.spyTargetId!)
    .filter((id) => nonSpies.some((ns) => ns.id === id));

  if (fellowChoices.length > 0 && crypto.randomInt(0, 100) < 82) {
    return fellowChoices[0];
  }

  return nonSpies[crypto.randomInt(0, nonSpies.length)].id;
}

export function chooseBotDoctorTarget(room: ServerRoom, bot: ServerPlayer): string | null {
  const living = Array.from(room.players.values()).filter((p) => p.alive);
  if (living.length === 0) return null;
  // 25% chance doctor protects self, otherwise protect another living player
  if (crypto.randomInt(0, 100) < 25) return bot.id;
  const others = living.filter((p) => p.id !== bot.id);
  if (others.length === 0) return bot.id;
  return others[crypto.randomInt(0, others.length)].id;
}

export function chooseBotPoliceTarget(room: ServerRoom, bot: ServerPlayer): string | null {
  const livingOthers = Array.from(room.players.values()).filter((p) => p.alive && p.id !== bot.id);
  if (livingOthers.length === 0) return null;
  const alreadyChecked = new Set(bot.policeHistory.map((h) => h.targetId));
  const unchecked = livingOthers.filter((p) => !alreadyChecked.has(p.id));
  const pool = unchecked.length > 0 ? unchecked : livingOthers;
  return pool[crypto.randomInt(0, pool.length)].id;
}

export function chooseBotVote(room: ServerRoom, bot: ServerPlayer): string {
  const isRunoff = room.phase === 'runoff_voting';
  const living = Array.from(room.players.values()).filter((p) => p.alive && p.id !== bot.id);
  const candidates = isRunoff
    ? living.filter((p) => room.runoffCandidateIds.includes(p.id))
    : living;

  if (candidates.length === 0) return 'skip';

  // Police heavily votes confirmed living spies!
  if (bot.role === 'police') {
    const knownSpy = bot.policeHistory.find(
      (h) => h.isSpy && candidates.some((c) => c.id === h.targetId)
    );
    if (knownSpy) return knownSpy.targetId;
    // Avoid voting players proven innocent
    const safeIds = new Set(bot.policeHistory.filter((h) => !h.isSpy).map((h) => h.targetId));
    const suspectPool = candidates.filter((c) => !safeIds.has(c.id));
    if (suspectPool.length > 0 && crypto.randomInt(0, 100) < 80) {
      return suspectPool[crypto.randomInt(0, suspectPool.length)].id;
    }
  }

  // Spies avoid voting fellow spies unless in runoff with both or rare deflection
  if (bot.role === 'spy') {
    const nonSpies = candidates.filter((c) => c.role !== 'spy');
    if (nonSpies.length > 0) {
      if (!isRunoff && crypto.randomInt(0, 100) < 15) return 'skip';
      return nonSpies[crypto.randomInt(0, nonSpies.length)].id;
    }
  }

  // Round 1 with nobody dead: slightly higher chance to skip
  if (!isRunoff && room.round === 1 && room.deathsCount === 0 && crypto.randomInt(0, 100) < 30) {
    return 'skip';
  }

  if (crypto.randomInt(0, 100) < 12) return 'skip';
  return candidates[crypto.randomInt(0, candidates.length)].id;
}

export interface BotReplyResult {
  ok: boolean;
  text?: string;
  error?: string;
}

export async function generateBotChatReply(
  room: ServerRoom,
  bot: ServerPlayer,
  channel: 'public' | 'spy',
  triggerContext: string
): Promise<BotReplyResult> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      ok: false,
      error: 'AI chat requires a GEMINI_API_KEY configured in Settings > Secrets.',
    };
  }

  const living = Array.from(room.players.values()).filter((p) => p.alive);
  const dead = Array.from(room.players.values()).filter((p) => !p.alive);
  const personality = getBotPersonality(bot.id);

  let privateKnowledge = '';
  if (channel === 'spy' && bot.role === 'spy') {
    const teammates = living.filter((p) => p.role === 'spy' && p.id !== bot.id).map((p) => p.name);
    const currentPick = bot.spyTargetId ? room.players.get(bot.spyTargetId)?.name : 'nobody yet';
    privateKnowledge = `This is the SECRET SPY-ONLY night chat. Fellow living spies: ${teammates.join(', ') || 'none'}. Your current target pick is: ${currentPick}. Discuss strategy briefly and naturally.`;
  } else if (bot.role === 'spy') {
    const teammates = living.filter((p) => p.role === 'spy' && p.id !== bot.id).map((p) => p.name);
    privateKnowledge = `SECRET ROLE: You are a SPY. Fellow living spies: ${teammates.join(', ') || 'none'}. Blend in as an innocent citizen! Never admit you are a spy, subtly deflect suspicion away from spies, and sound natural.`;
  } else if (bot.role === 'doctor') {
    const protectedName = bot.doctorTargetId ? room.players.get(bot.doctorTargetId)?.name : 'someone';
    privateKnowledge = `SECRET ROLE: You are the DOCTOR. (Do NOT bluntly announce you are the doctor unless strongly accused; play smart and cautious. Last choice: ${protectedName}.)`;
  } else if (bot.role === 'police') {
    const findings =
      bot.policeHistory.length > 0
        ? bot.policeHistory.map((h) => `${h.targetName} (${h.isSpy ? 'IS a spy' : 'NOT a spy'})`).join('; ')
        : 'none yet';
    privateKnowledge = `SECRET ROLE: You are the POLICE. Your real investigations so far: ${findings}. Share clues naturally if helpful, especially if you found a spy, without sounding robotic.`;
  } else {
    privateKnowledge = `SECRET ROLE: You are a CITIZEN. You do not know who the spies are, so reason from what happened and what people say.`;
  }

  const recentMessages = (channel === 'spy' ? room.spyChatMessages : room.chatMessages)
    .slice(-10)
    .map((m) => `${m.senderName}: ${m.text}`)
    .join('\n');

  const topBoard = room.leaderboard
    .slice(0, 3)
    .map((e) => `${e.name} (${e.roundScore})`)
    .join(', ');

  const systemInstruction = [
    `You are ${bot.name}, a human friend playing the social deduction party game "SPY, MAYBE?" in a group chat.`,
    `Your personality: ${personality}.`,
    `CRITICAL: Never mention being an AI, bot, or language model. Never use roleplay asterisks, stage directions, emojis, or quotation marks around your whole message.`,
    `Write EXACTLY ONE short, casual, natural text message (6 to 22 words max), like a real friend typing quickly on their phone.`,
    privateKnowledge,
  ].join('\n');

  const prompt = [
    `Phase: ${room.phase}, Round: ${room.round}.`,
    `Living players: ${living.map((p) => p.name).join(', ')}.`,
    dead.length > 0 ? `Eliminated players: ${dead.map((p) => p.name).join(', ')}.` : '',
    room.morningOutcome ? `Last morning news: ${room.morningOutcome.message}` : '',
    topBoard ? `Top mini-game scores: ${topBoard}.` : '',
    recentMessages ? `Recent chat:\n${recentMessages}` : 'No messages yet in this chat.',
    `Task: ${triggerContext}`,
    `Respond only with ${bot.name}'s message text.`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
    });

    const cleaned = (interaction.output_text || '')
      .trim()
      .replace(/^["'“”]+|["'“”]+$/g, '')
      .replace(new RegExp(`^${bot.name}:\\s*`, 'i'), '')
      .replace(/\s+/g, ' ')
      .slice(0, 220);

    if (!cleaned) {
      return { ok: false, error: 'Bot returned an empty reply.' };
    }
    return { ok: true, text: cleaned };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach Gemini API.';
    return { ok: false, error: message };
  }
}
