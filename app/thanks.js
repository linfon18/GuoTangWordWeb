const blue = '#3b71a4';
const cyan = '#258a9e';
const orange = '#dc7315';
const indigo = '#61519d';
const pink = '#aa416b';

const soda = '工作台多了一瓶橘子汽水，翻页的时候，还有气泡冒出来。';
const coast = '果糖把你的心意盖进了这枚海岸邮戳。';
const lamp = '画桌上的小灯又亮起来了，下一页的故事正要开始。';
const lighthouse = '远处亮起了一盏灯。谢谢你帮果糖看清下一段路。';

function design(group, index, total, name, source, motif, ink, message) {
  return {
    group, name, source, motif, ink, message, label: '赞助感谢票',
    serial: `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`
  };
}

export const offeredThanks = [
  ['soda', '橘子汽水', 'soda', orange, soda],
  ['coast', '海岸邮戳', '\u26f5', cyan, coast],
  ['lamp', '星灯小站', 'lamp', indigo, lamp],
  ['lighthouse', '潮汐灯塔', '\u224b', blue, lighthouse],
  ['voyage', '月亮邮航', '\u263e', indigo, '果糖把下一本故事装进了邮袋。谢谢你陪这艘小船，从今夜的月光里启航。']
].map(([id, name, motif, ink, message], i) => design(id, i, 5, name, `thank-${id}`, motif, ink, message));

const custom = design('custom', 4, 5, '寄给明天', 'thank-custom', '\u2709', pink, '果糖收到了你的心意。');
const originals = [
  ['纸飞机', 'sponsor-postbox', '\u27a4', blue, '小小的纸飞机，已经飞到了果糖的桌上。'],
  ['橘子汽水', 'school-a5ad89565607', 'soda', orange, soda, 'soda'],
  ['风铃来信', 'school-f683740cded6', '\u{1f514}', cyan, '窗边的风铃响了，原来是你的来信。'],
  ['海岸邮戳', 'junior-01', '\u26f5', cyan, coast, 'coast'],
  ['星灯小站', 'sponsor-bindery', 'lamp', indigo, lamp, 'lamp'],
  ['云端列车', 'school-116f54c41d04', '\u{1f68b}', indigo, '下一趟列车出发时，会带上你送来的这份勇气。'],
  ['花房手记', 'school-greenhouse', '\u{1f343}', '#3c8956', '谢谢你一起照料这间花房，让新的想法慢慢长大。'],
  ['潮汐灯塔', 'school-e5d5b971139e', '\u224b', blue, lighthouse, 'lighthouse'],
  ['环月航班', 'school-9e78b43ea00e', '\u263e', indigo, '今晚的月亮留了一扇小窗，果糖想把最好的风景寄给你。'],
  ['银河长旅', 'school-525eca1d5089', '\u2726', pink, '这张星图里，也留下了你陪我们走过的一段路。']
].map(([name, source, motif, ink, message, group], i) =>
  design(group || `legacy-${i}`, i, 10, name, source, motif, ink, message));

export function thanksDesign(letter) {
  if (letter?.choice === 'custom') return custom;
  const offered = offeredThanks.find(face => face.group === letter?.choice);
  const tier = Math.min(9, Math.max(0, Math.trunc(Number(letter?.tier) || 0)));
  return offered || originals[tier];
}
