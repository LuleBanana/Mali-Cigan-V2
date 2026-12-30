// Ovde menja imena i boje. Token ide u .env, ne ovde!
module.exports = {
  modRoles: ['moderator', 'admin', 'owner'],
  checkMinutes: 3,
  roles: { filmmaker: 'FilmMaker', film: 'film' },
  channels: { welcome: 'dobrodošlica', film: 'filmovi-i-serije' },
  colors: { welcome: 0x5865f2, event: 0xf1c40f, done: 0x2ecc71 },
};
