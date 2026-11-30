// One robot per lane; each lane is that robot's whole world. The buttons drive it by hand.
const bots = {};
for (const [skin, id] of [['box', '01'], ['pixel', '02'], ['wire', '03'], ['doodle', '04'], ['puppet', '05']]) {
  bots[skin] = BoxNib.create({
    skin, id, container: '#lane-' + skin,
    ink: '#111214', paper: '#ffffff', accent: '#ff5b1f', radius: 3,
    font: 'ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,monospace',
    selectors: 'h2,.chip'
  });
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const bot = bots[b.closest('.lane').dataset.skin], o = bot.observe(), a = b.dataset.a;
  const any = list => list[Math.floor(Math.random() * list.length)];
  if (a === 'walk') bot.act({ act: 'walk', x: o.view.w * (o.self.x > o.view.w / 2 ? 0.15 : 0.85) });
  if (a === 'look' && o.visible.length) bot.act({ act: 'look', id: any(o.visible).id });
  if (a === 'say') bot.act({ act: 'say', text: any(BoxNib.lines.dice) });
  if (a === 'wave' || a === 'jump') bot.act({ act: a });
});
