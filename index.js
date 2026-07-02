const path = require('path');
require('dotenv').config({
  // Services often run with pre-set env vars; ensure local .env wins.
  override: true,
  path: path.resolve(__dirname, '.env'),
});
const { Client, GatewayIntentBits } = require('discord.js');
const cron = require('node-cron');

function normalizeEnvValue(value) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

const token = normalizeEnvValue(process.env.DISCORD_BOT_TOKEN);
const guildId = process.env.GUILD_ID;
const userId = process.env.USER_ID;
// Pinned explicitly: containers default to UTC, which would shift both the
// cron fire time and the local-midnight day boundary used below.
const timezone = process.env.TZ || 'Europe/London';
// Runs often (not just once/day) so a missed tick from a network blip
// self-heals within minutes instead of leaving the nickname stale for a day.
const checkSchedule = process.env.CHECK_SCHEDULE || '*/30 * * * *';

if (!token || !guildId || !userId) {
  console.error('❌ Missing required env vars. Need DISCORD_BOT_TOKEN, GUILD_ID, USER_ID (check .env).');
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const startDate = new Date('2003-09-17T00:00:00');

function daysSinceStart() {
  const today = new Date();
  const diffTime = today.setHours(0, 0, 0, 0) - startDate.setHours(0, 0, 0, 0);
  return Math.floor(diffTime / (1000 * 60 * 60 * 24));
}

async function syncNickname() {
  const guild = await client.guilds.fetch(guildId);
  const member = await guild.members.fetch(userId);

  const newName = `${daysSinceStart()} days w/o sex`;
  if (member.nickname === newName) return;

  await member.setNickname(newName);
  console.log(`✅ Nickname updated to: ${newName}`);
}

async function tick() {
  try {
    await syncNickname();
  } catch (error) {
    console.error('❌ Error syncing nickname:', error);
  }
}

async function loginWithRetry() {
  const delaysMs = [5_000, 15_000, 30_000, 60_000, 120_000];
  for (let attempt = 0; ; attempt += 1) {
    try {
      await client.login(token);
      return;
    } catch (error) {
      const delay = delaysMs[Math.min(attempt, delaysMs.length - 1)];
      console.error(`❌ Login failed (attempt ${attempt + 1}): ${error.message}. Retrying in ${delay / 1000}s...`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

client.once('clientReady', () => {
  console.log(`✅ Bot started as ${client.user.tag}`);
  tick();
});

cron.schedule(checkSchedule, tick, { timezone });

// Safety net: a stray rejection (e.g. a transient Discord API hiccup) should
// be logged, not take down the whole process the way it used to.
process.on('unhandledRejection', (error) => {
  console.error('❌ Unhandled promise rejection:', error);
});

process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught exception:', error);
});

loginWithRetry();
