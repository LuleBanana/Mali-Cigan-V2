// Samo bog zna sta radi ovo
const { MessageFlags, EmbedBuilder, ActionRowBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const config = require('../config');
const { db, save, cfg, deny, button } = require('./store');

// ---------- Film / serija ----------
function eventMessage(e) {
  const done = e.users.length >= e.goal;
  const embed = new EmbedBuilder()
    .setTitle(`${e.kind === 'film' ? '🎬' : '📺'} ${e.title}`)
    .setDescription(`Novo gledanje je zakazano! Ako želiš da se pridružiš, klikni na dugme ispod.\n\nOrganizator: <@${e.author}>`)
    .setColor(done ? config.colors.done : config.colors.event)
    .addFields(
      { name: 'Vreme', value: e.time, inline: true },
      { name: 'Zainteresovani', value: `${e.users.length}/${e.goal}`, inline: true },
    )
    .setFooter({ text: e.kind === 'film' ? 'Film' : 'Serija' });
  if (done) embed.addFields({ name: 'Status', value: 'Skupilo se dovoljno ljudi!' });
  const join = button('event:join', `Zainteresovan/a (${e.users.length})`, ButtonStyle.Success)
    .setEmoji('🍿').setDisabled(done);
  return { embeds: [embed], components: [new ActionRowBuilder().addComponents(join)] };
}

function eventModal(kind) {
  const film = kind === 'film';
  const input = (id, label, placeholder, max) => new ActionRowBuilder().addComponents(
    new TextInputBuilder().setCustomId(id).setLabel(label).setPlaceholder(placeholder)
      .setMaxLength(max).setStyle(TextInputStyle.Short).setRequired(true));
  return new ModalBuilder()
    .setCustomId(`modal:${kind}`)
    .setTitle(film ? 'Novi film' : 'Nova serija')
    .addComponents(
      input('naziv', film ? 'Koji film je u pitanju:' : 'Koja serija je u pitanju:',
        film ? 'Upiši naziv, npr. Interstellar' : 'Upiši naziv i epizodu, npr. Dark S01E01', 200),
      input('vreme', 'U koje vreme:', 'Upiši dan i vreme, npr. petak u 21:00', 100),
      input('broj', 'Koliko zainteresovanih treba da ima:', 'Upiši samo broj, npr. 5', 3),
    );
}

async function submitEvent(i) {
  const goal = Number(i.fields.getTextInputValue('broj').trim());
  if (!Number.isInteger(goal) || goal < 1) return deny(i, 'Broj mora biti ceo broj veći od 0. Pokušaj ponovo.');
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const c = cfg(i.guild);
  const channel = i.guild.channels.cache.get(c.filmChannel) ?? i.channel;
  if (!i.guild.roles.cache.has(c.filmRole)) return i.editReply('Uloga za film nije podešena. Pokrenite /config.');
  const e = {
    kind: i.customId.split(':')[1], title: i.fields.getTextInputValue('naziv'),
    time: i.fields.getTextInputValue('vreme'), goal, author: i.user.id, users: [],
  };
  const msg = await channel.send({
    content: `<@&${c.filmRole}> Nova objava za gledanje!`,
    allowedMentions: { roles: [c.filmRole] },
    ...eventMessage(e),
  });
  db.events[msg.id] = e;
  save();
  await i.editReply(`Objavljeno: ${msg.url}`);
}
// KO  ZNA STA JE OVO NEKA FUNCIJA
async function joinEvent(i) {
  const e = db.events[i.message.id];
  if (!e || e.users.length >= e.goal) return deny(i, 'Ova prijava je zatvorena.');
  const at = e.users.indexOf(i.user.id);
  if (at === -1) e.users.push(i.user.id); else e.users.splice(at, 1); // ponovni klik = odjava
  save();
  const done = e.users.length >= e.goal;
  await i.update(eventMessage(e));
  if (!done) return;
  await i.followUp({
    content: `<@${e.author}>, skupilo se dovoljno ljudi za **${e.title}**! Vreme: **${e.time}**`,
    allowedMentions: { users: [e.author] },
  });
  for (let n = 0; n < e.users.length; n += 80) {
    const users = e.users.slice(n, n + 80);
    await i.followUp({ content: users.map((u) => `<@${u}>`).join(' '), allowedMentions: { users } });
  }
}

module.exports = { eventModal, submitEvent, joinEvent };
