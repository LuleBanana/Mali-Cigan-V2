const { SlashCommandBuilder, InteractionContextType, PermissionFlagsBits: P, ChannelType, MessageFlags } = require('discord.js');
const Parser = require('rss-parser');
const { db, save, deny } = require('./store');
const config = require('../config');

const rss = new Parser({ timeout: 15000 });
const HEADERS = { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en', Cookie: 'SOCS=CAI' };
const NAMES = { youtube: 'YouTube', twitch: 'Twitch', tiktok: 'TikTok (live)', tiktokrss: 'TikTok (video, RSS link)' };
db.socials ??= [];

async function page(url) {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

// ---------- YouTube ----------
async function youtubeId(input) {
  const id = input.match(/UC[\w-]{22}/);
  if (id) return id[0];
  const handle = input.replace(/^.*youtube\.com\//, '').replace(/^@/, '').split(/[/?]/)[0];
  const html = await page(`https://www.youtube.com/@${encodeURIComponent(handle)}`);
  const found = html.match(/"externalId":"(UC[\w-]{22})"/);
  if (!found) throw new Error('YouTube kanal nije pronađen');
  return found[1];
}

async function youtube(s) {
  const items = [];
  const html = await page(`https://www.youtube.com/channel/${s.account}/live`);
  const live = html.includes('"isLiveNow":true')
    && html.match(/rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})/);
  if (live) items.push({ id: `yt:${live[1]}`, live: true, url: `https://youtu.be/${live[1]}` });
  const feed = await rss.parseURL(`https://www.youtube.com/feeds/videos.xml?channel_id=${s.account}`)
    .catch((e) => (console.error('YouTube RSS:', e.message), { items: [] }));
  for (const v of feed.items.slice(0, 5)) {
    const id = `yt:${v.id.split(':').pop()}`;
    if (!items.some((x) => x.id === id)) items.push({ id, url: v.link, title: v.title });
  }
  return items;
}

// ---------- Twitch ----------
let token = { value: null, expires: 0 };
async function helix(path) {
  const { TWITCH_CLIENT_ID: id, TWITCH_CLIENT_SECRET: secret } = process.env;
  if (!id || !secret) throw new Error('Nedostaju TWITCH_CLIENT_ID i TWITCH_CLIENT_SECRET');
  if (Date.now() > token.expires) {
    const res = await fetch('https://id.twitch.tv/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'client_credentials' }),
    });
    if (!res.ok) throw new Error('Twitch prijava nije uspela');
    const data = await res.json();
    token = { value: data.access_token, expires: Date.now() + (data.expires_in - 60) * 1000 };
  }
  const res = await fetch(`https://api.twitch.tv/helix/${path}`, {
    headers: { 'Client-Id': id, Authorization: `Bearer ${token.value}` },
  });
  if (res.status === 401) token.expires = 0;
  if (!res.ok) throw new Error(`Twitch ${res.status}`);
  return (await res.json()).data;
}

async function twitch(s) {
  const [user] = await helix(`users?login=${s.account}`);
  if (!user) throw new Error('Twitch nalog nije pronađen');
  const [stream] = await helix(`streams?user_id=${user.id}`);
  const videos = await helix(`videos?user_id=${user.id}&type=upload&first=5`);
  const items = videos.map((v) => ({ id: `tw:${v.id}`, url: v.url, title: v.title }));
  if (stream) items.push({ id: `tw:live:${stream.id}`, live: true, url: `https://twitch.tv/${s.account}`, title: stream.title });
  return items;
}

// ---------- TikTok ----------
async function tiktok(s) {
  const mod = await import('tiktok-live-connector');
  const Connection = mod.TikTokLiveConnection ?? mod.default.TikTokLiveConnection;
  const live = await new Connection(s.account).fetchIsLive();
  // nema ID strima, pa pamtimo samo da li je uživo
  if (!live) { s.wasLive = false; return []; }
  if (!s.wasLive) s.liveId = `tt:live:${Date.now()}`;
  s.wasLive = true;
  return [{ id: s.liveId, live: true, url: `https://www.tiktok.com/@${s.account}/live` }];
}

async function tiktokrss(s) {
  const feed = await rss.parseURL(s.account);
  return feed.items.slice(0, 5).map((v) => ({ id: v.guid ?? v.link, url: v.link, title: v.title }));
}

const FETCH = { youtube, twitch, tiktok, tiktokrss };

// ---------- Provera ----------
async function check(client, s) {
  const items = await FETCH[s.platform](s);
  const channel = client.channels.cache.get(s.channel);
  const first = !s.seen; // prva provera samo pamti, da ne spamuje stare objave
  s.seen ??= [];
  for (const item of items.reverse()) {
    if (s.seen.includes(item.id)) continue;
    if (!first || item.live) {
      if (!channel) return;
      const platform = NAMES[s.platform].split(' ')[0];
      const text = item.live ? `**${s.label}** je uživo na ${platform}-u!` : `**${s.label}** ima novi video na ${platform}-u!`;
      await channel.send({
        content: `${s.role ? `<@&${s.role}> ` : ''}${text}\n${item.title ? `${item.title}\n` : ''}${item.url}`,
        allowedMentions: { parse: [], roles: s.role ? [s.role] : [] },
      });
    }
    s.seen.push(item.id);
  }
  s.seen = s.seen.slice(-50);
}

let busy = false;
function startSocials(client) {
  const run = async () => {
    if (busy) return;
    busy = true;
    for (const s of [...db.socials]) {
      await check(client, s).catch((e) => console.error(`${s.platform} ${s.label}: ${e.message}`));
      save();
    }
    busy = false;
  };
  run();
  setInterval(run, config.checkMinutes * 60_000);
}

// ---------- /configsocials ----------
const platform = (o) => o.setName('platforma').setDescription('Platforma').setRequired(true)
  .addChoices(...Object.entries(NAMES).map(([value, name]) => ({ name, value })));
const account = (o) => o.setName('nalog').setDescription('Ime naloga, @handle ili RSS link').setRequired(true);

const socialsCommand = new SlashCommandBuilder()
  .setName('configsocials').setDescription('Podesi praćenje naloga')
  .setContexts(InteractionContextType.Guild).setDefaultMemberPermissions(P.Administrator)
  .addSubcommand((c) => c.setName('dodaj').setDescription('Prati nalog')
    .addStringOption(platform).addStringOption(account)
    .addChannelOption((o) => o.setName('kanal').setDescription('Gde idu notifikacije').setRequired(true)
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addRoleOption((o) => o.setName('ping').setDescription('Uloga za ping')))
  .addSubcommand((c) => c.setName('ukloni').setDescription('Prestani da pratiš')
    .addStringOption(platform).addStringOption(account))
  .addSubcommand((c) => c.setName('lista').setDescription('Svi praćeni nalozi'));

async function configSocials(i) {
  const sub = i.options.getSubcommand();
  const mine = db.socials.filter((s) => s.guild === i.guildId);
  if (sub === 'lista') {
    const list = mine.map((s) => `• ${NAMES[s.platform]}: **${s.label}** → <#${s.channel}>`).join('\n');
    return deny(i, (list || 'Još ne pratiš nijedan nalog.').slice(0, 2000));
  }
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const p = i.options.getString('platforma');
  const label = i.options.getString('nalog').trim();
  const same = (s) => s.guild === i.guildId && s.platform === p && s.label.toLowerCase() === label.toLowerCase();
  if (sub === 'ukloni') {
    const before = db.socials.length;
    db.socials = db.socials.filter((s) => !same(s));
    save();
    return i.editReply(db.socials.length < before ? 'Uklonjeno.' : 'Taj nalog nije na listi.');
  }
  let id = label.replace(/^@/, '').toLowerCase();
  if (p === 'youtube') id = await youtubeId(label);
  if (p === 'tiktokrss') id = label;
  const entry = { guild: i.guildId, platform: p, label, account: id,
    channel: i.options.getChannel('kanal').id, role: i.options.getRole('ping')?.id };
  try {
    await FETCH[p]({ ...entry }); // probna provera
  } catch (e) {
    return i.editReply(` Ne mogu da proverim nalog: ${e.message}`.slice(0, 2000));
  }
  db.socials = db.socials.filter((s) => !same(s)).concat(entry);
  save();
  await i.editReply(`Pratim **${label}** (${NAMES[p]}). Notifikacije idu u <#${entry.channel}>.`);
}

module.exports = { socialsCommand, configSocials, startSocials };