const { ActionRowBuilder, ButtonStyle, escapeMarkdown } = require('discord.js');
const { db, deny, button } = require('./store');

// ---------- LFG ----------
function lfgMessage(member) {
  let content = `Korisnik **${escapeMarkdown(member.displayName)}** traži tim.`;
  const voice = member.voice.channel;
  if (voice) return { content: `${content}\nKorisnik je trenutno u voice chat-u: ${voice.url}`, components: [] };
  const row = new ActionRowBuilder().addComponents(button('lfg:join', 'Pridruži se', ButtonStyle.Primary));
  return { content, components: [row] };
}

async function joinLfg(i) {
  const key = Object.keys(db.lfg).find((k) => db.lfg[k].message === i.message.id);
  if (!key) return deny(i, 'Ova objava više nije aktivna.');
  const author = key.split(':')[1];
  if (author === i.user.id) return deny(i, 'Ne možeš da se pridružiš sam/a sebi.');
  await i.reply({
    content: `<@${author}>, ${i.user} želi da se pridruži tvom timu!`,
    allowedMentions: { users: [author] },
  });
}

module.exports = { lfgMessage, joinLfg };
