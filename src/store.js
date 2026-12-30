const { Client, GatewayIntentBits, MessageFlags, ButtonBuilder } = require('discord.js');
const fs = require('fs');
const path = require('path');

// ---------- Čuvanje podataka ----------
const FILE = path.join(__dirname, '..', 'data.json');
const db = { config: {}, events: {}, lfg: {} };
if (fs.existsSync(FILE)) Object.assign(db, JSON.parse(fs.readFileSync(FILE, 'utf8')));
const save = () => {
  fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(db, null, 2));
  fs.renameSync(`${FILE}.tmp`, FILE);
};
const cfg = (guild) => (db.config[guild.id] ??= {});

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildVoiceStates],
  allowedMentions: { parse: [] }, // ping samo kad to izričito dozvolimo
});

const deny = (i, content) => i.reply({ content, flags: MessageFlags.Ephemeral });
const button = (id, label, style) =>
  new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);

module.exports = { db, save, cfg, deny, button };
