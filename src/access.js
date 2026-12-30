const { PermissionFlagsBits: P } = require('discord.js');
const config = require('../config');

// OWNER_ID iz env-a, a ako nije upisan, vlasnik servera
const isOwner = (i) => i.user.id === (process.env.OWNER_ID || i.guild.ownerId);

const canUseModeration = (i) => isOwner(i)
  || i.user.id === i.guild.ownerId
  || i.memberPermissions.has(P.Administrator)
  || i.member.roles.cache.some((r) => config.modRoles.includes(r.name.toLowerCase()));

module.exports = { isOwner, canUseModeration };
