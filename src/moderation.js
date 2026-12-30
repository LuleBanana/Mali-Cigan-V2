const { PermissionFlagsBits: P } = require('discord.js');
const { deny } = require('./store');
const { canUseModeration } = require('./access');

async function moderate(i) {
  const name = i.commandName;
  if (!canUseModeration(i)) return deny(i, 'Nemaš dozvolu za ovu komandu.');
  if (name === 'unban') {
    const id = i.options.getString('id');
    await i.guild.members.unban(id);
    return i.reply(`Ban je skinut za <@${id}>.`);
  }
  const user = i.options.getUser('korisnik');
  const member = i.options.getMember('korisnik');
  const why = i.options.getString('razlog') ?? 'Nije naveden';
  const higher = (a) => a.roles.highest.comparePositionTo(member.roles.highest) > 0;
  if ([i.user.id, i.client.user.id, i.guild.ownerId].includes(user.id)
    || (member && !((i.user.id === i.guild.ownerId || higher(i.member)) && higher(i.guild.members.me)))) {
    return deny(i, 'Ne možeš to da uradiš ovom korisniku (provera uloga).');
  }
  if (!member && name !== 'ban') return deny(i, 'Korisnik nije na serveru.');
  await i.deferReply();
  let text;
  if (name === 'kick') {
    await member.kick(why);
    text = `${user} je izbačen/a. Razlog: ${why}`;
  } else if (name === 'ban') {
    await i.guild.members.ban(user, { reason: why });
    text = `${user} je banovan/a. Razlog: ${why}`;
  } else if (name === 'timeout') {
    const min = i.options.getInteger('minuti');
    await member.timeout(min * 60_000, why);
    text = `${user} je utišan/a na ${min} min. Razlog: ${why}`;
  } else {
    await member.timeout(null);
    text = `Timeout je skinut za ${user}.`;
  }
  await i.editReply(text);
}

module.exports = { moderate };