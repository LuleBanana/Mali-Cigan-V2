const { MessageFlags, ChannelType, PermissionFlagsBits: P, SlashCommandBuilder, InteractionContextType } = require('discord.js');
const config = require('../config');
const { save, cfg } = require('./store');

// ---------- Komande ----------
const command = (name, description, permission) => {
  const c = new SlashCommandBuilder().setName(name).setDescription(description)
    .setContexts(InteractionContextType.Guild);
  return permission ? c.setDefaultMemberPermissions(permission) : c;
};
const target = (c) => c.addUserOption((o) => o.setName('korisnik').setDescription('Korisnik').setRequired(true));
const reason = (c) => c.addStringOption((o) => o.setName('razlog').setDescription('Razlog').setMaxLength(400));
const channelOption = (name, description) => (o) =>
  o.setName(name).setDescription(description).addChannelTypes(ChannelType.GuildText);
const roleOption = (name, description) => (o) => o.setName(name).setDescription(description);

const commands = [
  command('config', 'Podesi kanale i uloge', P.Administrator)
    .addChannelOption(channelOption('dobrodoslica', 'Kanal za dobrodošlicu'))
    .addChannelOption(channelOption('filmovi', 'Kanal za filmove i serije'))
    .addRoleOption(roleOption('filmmaker', 'Uloga za /film i /serija'))
    .addRoleOption(roleOption('film', 'Uloga koja dobija ping')),
  command('film', 'Zakaži gledanje filma'),
  command('serija', 'Zakaži gledanje serije'),
  command('lfg', 'Potraži tim'),
  reason(target(command('kick', 'Izbaci korisnika'))),
  reason(target(command('ban', 'Banuj korisnika'))),
  command('unban', 'Skini ban')
    .addStringOption((o) => o.setName('id').setDescription('ID korisnika').setRequired(true)),
  reason(target(command('timeout', 'Utišaj korisnika'))
    .addIntegerOption((o) => o.setName('minuti').setDescription('Trajanje u minutima')
      .setMinValue(1).setMaxValue(40320).setRequired(true))),
  target(command('untimeout', 'Skini timeout')),
];

async function setup(i) {
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const { guild, options } = i;
  const c = cfg(guild);
  // Izabrano > sačuvano > postojeće po imenu > napravi novo
  for (const [key, option, name] of [['filmmakerRole', 'filmmaker', config.roles.filmmaker], ['filmRole', 'film', config.roles.film]]) {
    const role = options.getRole(option) ?? guild.roles.cache.get(c[key])
      ?? guild.roles.cache.find((r) => r.name.toLowerCase() === name.toLowerCase())
      ?? await guild.roles.create({ name, mentionable: true });
    c[key] = role.id;
  }
  for (const [key, option, name] of [['welcomeChannel', 'dobrodoslica', config.channels.welcome], ['filmChannel', 'filmovi', config.channels.film]]) {
    const channel = options.getChannel(option) ?? guild.channels.cache.get(c[key])
      ?? guild.channels.cache.find((x) => x.name === name && x.type === ChannelType.GuildText)
      ?? await guild.channels.create({ name, type: ChannelType.GuildText });
    c[key] = channel.id;
  }
  save();
  await i.editReply(`Sačuvano!\nDobrodošlica: <#${c.welcomeChannel}>\nFilmovi i serije: <#${c.filmChannel}>\nFilmMaker: <@&${c.filmmakerRole}>\nPing uloga: <@&${c.filmRole}>`);
}

module.exports = { commands, setup };