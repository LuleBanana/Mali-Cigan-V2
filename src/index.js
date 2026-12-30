const { Client, GatewayIntentBits, Events, MessageFlags, PermissionFlagsBits: P, EmbedBuilder } = require('discord.js');
require('dotenv').config();
const config = require('../config');
const { db, save, cfg, deny } = require('./store');
const { eventModal, submitEvent, joinEvent } = require('./film');
const { lfgMessage, joinLfg } = require('./lfg');
const { commands, setup } = require('./commands');
const { moderate } = require('./moderation');
const { isOwner } = require('./access');
const { socialsCommand, configSocials, startSocials } = require('./socials');

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildVoiceStates],
  allowedMentions: { parse: [] }, // ping samo kad to izričito dozvolimo
});

async function handle(i) {
  if (i.isButton()) {
    if (i.customId === 'event:join') return joinEvent(i);
    if (i.customId === 'lfg:join') return joinLfg(i);
    return;
  }
  if (i.isModalSubmit()) return submitEvent(i);
  if (!i.isChatInputCommand()) return;
  const name = i.commandName;
  if (name === 'config') {
    if (!isOwner(i)) return deny(i, 'Samo vlasnik bota može ovo.');
    return setup(i);
  }
  if (name === 'configsocials') {
    if (!isOwner(i)) return deny(i, 'Samo vlasnik bota može ovo.');
    return configSocials(i);
  }
  if (name === 'film' || name === 'serija') {
    const role = cfg(i.guild).filmmakerRole;
    if (!role) return deny(i, 'Administrator prvo treba da pokrene /config.');
    if (!i.member.roles.cache.has(role)) return deny(i, `Samo <@&${role}> može da koristi ovu komandu.`);
    return i.showModal(eventModal(name));
  }
  if (name === 'lfg') {
    await i.reply(lfgMessage(i.member));
    const msg = await i.fetchReply();
    db.lfg[`${i.guildId}:${i.user.id}`] = { channel: i.channelId, message: msg.id };
    return save();
  }
  return moderate(i);
}

// ---------- Događaji ----------
client.on(Events.InteractionCreate, async (i) => {
  try {
    await handle(i);
  } catch (err) {
    console.error(err);
    const reply = { content: 'Greška. Proveri dozvole bota i uneti podatak.', flags: MessageFlags.Ephemeral };
    await (i.deferred || i.replied ? i.followUp(reply) : i.reply(reply)).catch(() => {});
  }
});

client.on(Events.GuildMemberAdd, async (member) => {
  const channel = member.guild.channels.cache.get(cfg(member.guild).welcomeChannel);
  if (!channel) return;
  const embed = new EmbedBuilder()
    .setTitle('Dobro došao/la!')
    .setDescription(`Ćao ${member}, dobro došao/la na **${member.guild.name}**!\nDrago nam je da si tu. Ti si naš **${member.guild.memberCount}.** član. 🎉`)
    .setThumbnail(member.displayAvatarURL())
    .setColor(config.colors.welcome);
  await channel.send({ content: `${member}`, embeds: [embed], allowedMentions: { users: [member.id] } })
    .catch(console.error);
});

client.on(Events.VoiceStateUpdate, async (before, after) => {
  if (before.channelId === after.channelId || !after.member) return;
  const post = db.lfg[`${after.guild.id}:${after.id}`];
  const channel = post && after.guild.channels.cache.get(post.channel);
  if (channel) await channel.messages.edit(post.message, lfgMessage(after.member)).catch(() => {});
});

client.once(Events.ClientReady, async () => {
  await client.application.commands.set([...commands, socialsCommand], process.env.GUILD_ID || undefined);
  startSocials(client);
  console.log(`Ulogovan kao ${client.user.tag}`);
});

client.login(process.env.DISCORD_TOKEN);