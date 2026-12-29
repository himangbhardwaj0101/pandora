// Small drawings of things people save, for the papers in a template's folder. All drawn here; the photos are Pandora's covers.
import { COVERS } from './covers';

const R = (x: number, y: number, w: number, h: number, r: number, f: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"/>`;
const L = (d: string, c: string, w = 2) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const TX = (x: number, y: number, z: number, f: string, t: string, e = '') => `<text x="${x}" y="${y}" font-size="${z}" fill="${f}" font-family="Manrope Variable, Manrope, sans-serif" font-weight="700" ${e}>${t}</text>`;
const PH = (n: number) => `<image href="${COVERS[n][1]}" width="80" height="100" preserveAspectRatio="xMidYMid slice"/>`;

const ART: Record<string, (n: number) => [string, string]> = {
 ui:()=>['#fbfaf8',R(8,9,14,4,2,'#1b1a22')+R(56,8,16,6,3,'#6c47ff')+R(8,24,50,6,3,'#1b1a22')+R(8,34,36,6,3,'#1b1a22')+R(8,48,64,46,6,'#e9e3ff')],
 btn:()=>['#17181c',R(12,16,56,18,9,'#f3f3f5')+R(22,23,36,4,2,'#17181c')+R(12,44,30,16,8,'#6c47ff')+'<circle cx="34" cy="52" r="6" fill="#fff"/>'+R(50,44,18,16,8,'#33353c')],
 dash:()=>['#f4f6f5',R(8,8,30,20,5,'#fff')+R(42,8,30,20,5,'#fff')+R(13,14,14,4,2,'#1d2b27')+R(47,14,18,4,2,'#1d2b27')+L('M8 62L22 48L34 54L50 38L72 44','#0f9d78',2.6)],
 type:()=>['#f1e6d6',TX(9,58,50,'#26150d','Ag')], big:()=>['#e8452c',TX(8,34,23,'#fff3e6','Go')+TX(8,56,23,'#fff3e6','out-')+TX(8,78,23,'#fff3e6','side')],
 logo:()=>['#1f3fd6','<path d="M40 14a20 20 0 0 1 0 40zM40 14a20 20 0 0 0 0 40z" fill="#f6f1e4" transform="rotate(90 40 34)"/><circle cx="40" cy="34" r="8" fill="#1f3fd6"/>'],
 pal:()=>['#fff',R(0,0,80,22,0,'#233b36')+R(0,22,80,22,0,'#7a9b83')+R(0,44,80,22,0,'#e6c48f')+R(0,66,80,34,0,'#c8643c')],
 code:()=>['#101316',([[8,12,18,'#c792ea'],[30,12,24,'#e6e9ec'],[14,23,30,'#82aaff'],[14,34,16,'#e6e9ec'],[34,34,28,'#c3e88d'],[14,45,38,'#f78c6c'],[8,56,10,'#c792ea']] as [number, number, number, string][]).map(([x,y,w,c])=>R(x,y,w,4,2,c)).join('')],
 term:()=>['#1c2024','<circle cx="11" cy="11" r="2.6" fill="#ff6058"/><circle cx="19" cy="11" r="2.6" fill="#ffbd2e"/><circle cx="27" cy="11" r="2.6" fill="#28c840"/>'+L('M10 28l7 6-7 6','#9be7b0',2.6)+R(23,38,16,3,1.5,'#e6e9ec')],
 doc:()=>['#fbfaf8',R(9,12,34,6,3,'#1c1c1c')+[26,34,42,50,58].map((y,k)=>R(9,y,[60,54,62,48,58][k],3,1.5,'#b9b6b0')).join('')],
 quote:()=>['#f4ecd8',TX(8,42,46,'#a33b20','“')+[36,46,56].map((y,k)=>R(10,y,[58,50,34][k],3.4,1.7,'#4a3b2a')).join('')],
 post:n=>['#fff',PH(n)+R(0,66,80,34,0,'#fff')],
 photo:n=>['#888',PH(n)], play:n=>['#888',PH(n)+'<circle cx="40" cy="36" r="13" fill="rgb(10 11 12/.72)"/><path d="M36.500 30v12l10-6z" fill="#fff"/>'],
 wave:()=>['#16181d',[6,14,24,12,30,18,34,22,10,26,16,8].map((h,k)=>R(9+k*5.4,36-h/2,2.8,h,1.4,k<6?'#f2a65a':'#5a5f69')).join('')],
 title:()=>['#0c0c0e',TX(40,40,11,'#f4efe4','THE LONG','text-anchor="middle" letter-spacing="1.500"')+TX(40,54,11,'#f4efe4','WAY HOME','text-anchor="middle" letter-spacing="1.500"')],
 room:()=>['#e4d6c3',R(0,64,80,36,0,'#b98d63')+'<path d="M12 64V34a13 13 0 0 1 26 0v30z" fill="#a9c9d6"/>'+L('M60 64V30','#3a2a1e',2)+'<path d="M50 32l4-14h12l4 14z" fill="#d9572b"/>'],
 tiles:()=>['#1c6b57',[0,1,2,3].flatMap(a=>[0,1,2,3,4].map(b=>`<path d="M${a*20+1} ${b*20+1}h18v18a18 18 0 0 1-18-18z" fill="${(a+b)%2?'#f0e7d4':'#58a68d'}"/>`)).join('')],
 plan:()=>['#f7f7f4',L('M10 12h60v52H10zM10 38h26M46 38h24M36 12v14','#2a2f36',2.6)],
 sketch:()=>['#faf6ee',L('M40 72C38 50 40 34 46 14M42 52C28 50 20 42 18 30c12 0 22 8 24 22M43 40c12-2 20-9 22-20-12 0-20 8-22 20','#2b2a28',2)],
 figure:()=>['#f2c9b8','<circle cx="40" cy="24" r="10" fill="#7b2f2a"/><path d="M18 100c0-36 8-60 22-60s22 24 22 60z" fill="#2c3c78"/>'],
 bw:()=>['#c9c9c9','<path d="M0 70L26 34l18 22 12-12 24 26v30H0z" fill="#2b2b2b"/><circle cx="58" cy="20" r="8" fill="#fff"/>'],
 cloth:()=>['#263a5e',[...Array(9)].map((_,k)=>L(`M${-30+k*14} 100L${10+k*14} 0`,k%3?'#3d5688':'#e9dcc0',k%3?3:1.6)).join('')],
 map:()=>['#e7ece4',L('M0 26L80 12M22 0l14 100M0 64l80-10','#fff',6)+L('M12 84C20 60 48 66 56 34','#2467e8',3)+'<circle cx="56" cy="32" r="6" fill="#e6402c"/>'],
 ticket:()=>['#f5b82e',R(9,12,30,5,2.5,'#2a1c00')+TX(9,44,22,'#2a1c00','HAN')+R(9,54,44,3.4,1.7,'#8a6410')],
 note:()=>['#f7efcf',TX(9,24,9.5,'#2b2413','Ideas for')+TX(9,36,9.5,'#2b2413','the launch')+[50,59,68].map((y,k)=>R(9,y,[56,60,34][k],3,1.5,'#b5a672')).join('')],
 swatch:()=>['#ff6b3d',TX(9,24,11,'#2a0d02','#FF6B3D')],
 link:()=>['#eceff5',R(9,12,62,34,6,'#fff')+L('M36 33l8-8M35 26l3-3a5 5 0 0 1 7 7l-3 3M45 32l-3 3a5 5 0 0 1-7-7l3-3','#2f5bea',2.4)+TX(9,60,8,'#1b2233','Good menus')+TX(9,71,6.5,'#6d7687','linear.app')],
 mask:()=>['#1b1e20',[14,24,34].map(y=>[0,1,2,3,4,5].map(k=>`<circle cx="${14+k*10}" cy="${y}" r="2.6" fill="#8b9497"/>`).join('')).join('')],
 invite:()=>['#f8f3ea',L('M28 34a9 9 0 1 0 .1 0M44 34a9 9 0 1 0 .1 0','#b08a3e',1.8)+R(20,62,40,2.6,1.3,'#6d6455')]};

/** One of them as a picture, "photo:7" = the photo with that number. */
export function drawing(name: string) {
  const [n, v] = name.split(':'), [bg, art] = ART[n](+v);
  return `<svg viewBox="0 0 80 100" preserveAspectRatio="xMidYMin slice"><rect width="80" height="100" fill="${bg}"/>${art}</svg>`;
}
