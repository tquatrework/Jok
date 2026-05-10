'use strict';

// Active le mode strict de JavaScript.
// Cela permet d’éviter certaines erreurs silencieuses, comme l’utilisation de variables non déclarées.

// ─── Canvas ──────────────────────────────────────────────────────────────────

// Récupère le canvas HTML dans lequel tout le jeu sera dessiné.
const canvas = document.getElementById('gameCanvas');

// Récupère le contexte 2D du canvas.
// C’est cet objet qui permet de dessiner les formes, textes, cercles, murs, balle, etc.
const ctx    = canvas.getContext('2d');

// Dimensions internes du jeu.
// Le jeu est calculé dans une zone fixe de 800 x 520 pixels.
const W = 800, H = 520;

// Applique ces dimensions au canvas.
canvas.width = W; canvas.height = H;

// ─── Constants ───────────────────────────────────────────────────────────────

// Rayon de la balle.
const BALL_R       = 11;

// Rayon du trou principal.
const HOLE_R       = 16;

// Frottement normal appliqué à la balle à chaque frame.
// Plus la valeur est proche de 1, plus la balle ralentit lentement.
const FRICTION     = 0.984;

// Frottement appliqué quand la balle est dans une flaque gluante.
// La balle ralentit beaucoup plus vite.
const FRICTION_MUD = 0.91;

// Vitesse en dessous de laquelle la balle est considérée comme arrêtée.
const STOP_SPEED   = 0.08;

// Distance maximale de tir lorsque le joueur tire la souris ou le doigt.
const MAX_DRAG     = 160;

// Coefficient qui transforme la distance de tir en vitesse de balle.
const SHOT_SCALE   = 0.13;

// ─── State ───────────────────────────────────────────────────────────────────

// État global du jeu.
// menu : écran d’accueil
// playing : niveau en cours
// levelEnd : écran de fin de niveau
// victory : écran de victoire finale
let scene      = 'menu';  // menu|playing|levelEnd|victory

// Index du niveau actuel dans le tableau LEVELS.
let levelIdx   = 0;

// Nombre de coups joués dans le niveau actuel.
let shots      = 0;

// Nombre total d’étoiles gagnées sur toute la partie.
let totalStars = 0;

// Nombre de pièces récupérées dans le niveau actuel.
let coinsLevel = 0;

// Nombre total de pièces récupérées sur toute la partie.
let totalCoins = 0;

// ─── Ball ────────────────────────────────────────────────────────────────────

// Objet représentant la balle.
// x, y : position
// vx, vy : vitesse
// moving : indique si la balle est en mouvement
// inHole : indique si la balle est entrée dans le trou
let ball = { x:0, y:0, vx:0, vy:0, moving:false, inHole:false };

// ─── Drag / aim ──────────────────────────────────────────────────────────────

// Objet utilisé pendant la visée.
// active : le joueur est en train de tirer
// sx, sy : point de départ du clic
// cx, cy : position courante du curseur ou du doigt
let drag = { active:false, sx:0, sy:0, cx:0, cy:0 };

// ─── Live objects (built from level data) ────────────────────────────────────

// Ces tableaux contiennent les objets réellement utilisés pendant le niveau.
// Ils sont reconstruits à chaque chargement de niveau à partir de LEVELS.

// Murs rectangulaires.
let walls    = [];   // {x,y,w,h}

// Monstres mobiles.
let monsters = [];   // {x,y,r,vx,vy,minX,maxX,minY,maxY,type,color}

// Flaques gluantes.
let puddles  = [];   // {x,y,r}

// Projectiles tirés par les canons.
let cballs   = [];   // cannon balls {x,y,vx,vy,r}

// Canons.
let cannons  = [];   // {x,y,angle,speed,fireInterval,timer}

// Téléporteurs.
let teles    = [];   // {ax,ay,bx,by,r,cooldown}

// Plateformes rotatives.
let rplats   = [];   // {cx,cy,len,angle,speed,hw,hh}  (rotating rect)

// Pièces récupérables.
let coins    = [];   // {x,y,r,taken}

// Trou bonus facultatif.
let bonusHole= null; // {x,y,r,taken}

// Trou principal du niveau.
let hole     = { x:0, y:0 };

// Particules visuelles utilisées pour les effets.
let particles= [];

// ─── Level definitions ───────────────────────────────────────────────────────

// Définition complète des niveaux.
// Chaque niveau contient :
// - un thème visuel
// - un par
// - un nombre maximal de coups
// - une position de départ de balle
// - une position de trou
// - des murs, monstres, flaques, canons, téléporteurs, plateformes, pièces, etc.
const LEVELS = [
  // 1 — Forêt — droit
  { theme:'forest', par:2, max:6,
    ball:{x:80,y:260}, hole:{x:700,y:260},
    walls:[
      {x:0,y:60,w:800,h:18},{x:0,y:442,w:800,h:18},
      {x:0,y:60,w:18,h:400},{x:782,y:60,w:18,h:400},
      {x:320,y:140,w:18,h:160},{x:320,y:370,w:18,h:90},
    ],
    monsters:[], puddles:[], cannons:[], teles:[], rplats:[],
    coins:[{x:200,y:260},{x:400,y:180},{x:560,y:340}],
    bonusHole:{x:400,y:420},
  },
  // 2 — Château — rebonds
  { theme:'castle', par:3, max:8,
    ball:{x:80,y:420}, hole:{x:700,y:110},
    walls:[
      {x:0,y:60,w:800,h:18},{x:0,y:442,w:800,h:18},
      {x:0,y:60,w:18,h:400},{x:782,y:60,w:18,h:400},
      {x:200,y:200,w:18,h:242},{x:400,y:60,w:18,h:230},
      {x:600,y:230,w:18,h:212},
    ],
    monsters:[], puddles:[{x:310,y:380,r:42}], cannons:[], teles:[], rplats:[],
    coins:[{x:310,y:430},{x:510,y:140},{x:690,y:300}],
    bonusHole:null,
  },
  // 3 — Forêt — monstres
  { theme:'forest', par:4, max:10,
    ball:{x:80,y:260}, hole:{x:700,y:260},
    walls:[
      {x:0,y:60,w:800,h:18},{x:0,y:442,w:800,h:18},
      {x:0,y:60,w:18,h:400},{x:782,y:60,w:18,h:400},
    ],
    monsters:[
      {x:310,y:260,r:24,vx:0,vy:1.8,minY:110,maxY:410,type:'slime',color:'#55ee55'},
      {x:520,y:200,r:24,vx:1.8,vy:0,minX:460,maxX:700,type:'ghost',color:'#aabbff'},
    ],
    puddles:[{x:200,y:340,r:38}], cannons:[], teles:[], rplats:[],
    coins:[{x:420,y:260},{x:620,y:150}],
    bonusHole:{x:650,y:420},
  },
  // 4 — Volcan — téléporteurs
  { theme:'volcano', par:3, max:8,
    ball:{x:80,y:260}, hole:{x:700,y:260},
    walls:[
      {x:0,y:60,w:800,h:18},{x:0,y:442,w:800,h:18},
      {x:0,y:60,w:18,h:400},{x:782,y:60,w:18,h:400},
      {x:260,y:60,w:18,h:280},{x:520,y:180,w:18,h:262},
    ],
    monsters:[
      {x:390,y:260,r:24,vx:1.3,vy:0,minX:290,maxX:500,type:'fire',color:'#ff6600'},
    ],
    puddles:[], cannons:[],
    teles:[{ax:160,ay:400,bx:570,by:110,r:20,cooldown:0}],
    rplats:[],
    coins:[{x:140,y:390},{x:640,y:260}],
    bonusHole:null,
  },
  // 5 — Espace — plateformes + canon
  { theme:'space', par:4, max:11,
    ball:{x:80,y:260}, hole:{x:700,y:260},
    walls:[
      {x:0,y:60,w:800,h:18},{x:0,y:442,w:800,h:18},
      {x:0,y:60,w:18,h:400},{x:782,y:60,w:18,h:400},
    ],
    monsters:[
      {x:400,y:260,r:26,vx:1.6,vy:1.2,minX:280,maxX:530,minY:130,maxY:390,type:'alien',color:'#00ffaa'},
    ],
    puddles:[],
    cannons:[{x:200,y:442,angle:-1.1,speed:9,fireInterval:170,timer:85}],
    teles:[{ax:650,ay:400,bx:650,by:110,r:20,cooldown:0}],
    rplats:[{cx:420,cy:260,len:120,angle:0,speed:0.016}],
    coins:[{x:310,y:150},{x:590,y:370}],
    bonusHole:{x:130,y:130},
  },
  // 6 — Château — tout ensemble
  { theme:'castle', par:5, max:13,
    ball:{x:80,y:420}, hole:{x:710,y:110},
    walls:[
      {x:0,y:60,w:800,h:18},{x:0,y:442,w:800,h:18},
      {x:0,y:60,w:18,h:400},{x:782,y:60,w:18,h:400},
      {x:170,y:210,w:18,h:232},{x:360,y:60,w:18,h:220},
      {x:560,y:260,w:18,h:182},
    ],
    monsters:[
      {x:260,y:360,r:24,vx:0,vy:1.6,minY:230,maxY:430,type:'slime',color:'#55ee55'},
      {x:460,y:150,r:24,vx:1.6,vy:0,minX:390,maxX:540,type:'ghost',color:'#aabbff'},
    ],
    puddles:[{x:480,y:370,r:36}],
    cannons:[{x:360,y:442,angle:-1.3,speed:7,fireInterval:150,timer:75}],
    teles:[{ax:90,ay:300,bx:630,by:180,r:20,cooldown:0}],
    rplats:[{cx:460,cy:310,len:110,angle:0,speed:0.022}],
    coins:[{x:210,y:130},{x:640,y:390},{x:460,y:250}],
    bonusHole:{x:250,y:420},
  },
];

// ─── Theme palettes ───────────────────────────────────────────────────────────

// Couleurs associées à chaque thème.
// Chaque niveau choisit un thème, puis le rendu utilise cette palette.
const THEMES = {
  forest:  { sky:'#2a6e1a', ground:'#1d4e11', wall:'#7a4010', wallTop:'#a05820', flag:'#ff4444', hole:'#111' },
  castle:  { sky:'#3a3a5a', ground:'#2a2a3a', wall:'#888',    wallTop:'#aaa',    flag:'#ffcc00', hole:'#111' },
  volcano: { sky:'#6a1500', ground:'#3d0d00', wall:'#502000', wallTop:'#8a3010', flag:'#ff8800', hole:'#300' },
  space:   { sky:'#000018', ground:'#0a0a28', wall:'#2a2a5a', wallTop:'#4444aa', flag:'#00ffcc', hole:'#001' },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Renvoie un nombre aléatoire entre a et b.
function rnd(a,b){ return a + Math.random()*(b-a); }

// Limite une valeur entre un minimum et un maximum.
function clamp(v,lo,hi){ return v<lo?lo:v>hi?hi:v; }

// Teste si un cercle touche un rectangle.
// Cette fonction sert à détecter des collisions simples.
function circVsRect(cx,cy,r, rx,ry,rw,rh) {
  // Point du rectangle le plus proche du centre du cercle.
  const nearX = clamp(cx, rx, rx+rw);
  const nearY = clamp(cy, ry, ry+rh);

  // Distance entre le cercle et ce point.
  const dx = cx-nearX, dy = cy-nearY;

  // Collision si la distance est inférieure au rayon.
  return dx*dx + dy*dy < r*r;
}

// Résout une collision entre un cercle et un rectangle.
// Utilisé principalement pour faire rebondir la balle contre les murs.
function resolveCircRect(bx,by,bvx,bvy,r, rx,ry,rw,rh) {
  // Point du rectangle le plus proche de la balle.
  const nearX = clamp(bx, rx, rx+rw);
  const nearY = clamp(by, ry, ry+rh);

  const dx = bx-nearX, dy = by-nearY;
  const dist = Math.hypot(dx,dy);

  // Si la balle ne touche pas le rectangle, il n’y a rien à corriger.
  if (dist === 0 || dist >= r) return null;

  // Normale de collision.
  const nx = dx/dist, ny = dy/dist;

  // push out
  // Déplace légèrement la balle hors du mur pour éviter qu’elle reste coincée.
  const ox = bx + nx*(r-dist+0.5);
  const oy = by + ny*(r-dist+0.5);

  // reflect velocity
  // Réfléchit la vitesse de la balle selon la normale de collision.
  const dot = bvx*nx + bvy*ny;
  const nvx = bvx - 2*dot*nx;
  const nvy = bvy - 2*dot*ny;

  // La vitesse est réduite à 75 % après le rebond.
  return { x:ox, y:oy, vx:nvx*0.75, vy:nvy*0.75 };
}

// Calcule la distance au carré entre un point et un segment.
// Utilisé pour les collisions avec les plateformes rotatives.
function ptSegDistSq(px,py, ax,ay, bx,by) {
  const dx=bx-ax, dy=by-ay;
  const lenSq = dx*dx+dy*dy;

  // Si le segment est réduit à un point.
  if (lenSq===0) return (px-ax)**2+(py-ay)**2;

  // Projection du point sur le segment.
  let t = ((px-ax)*dx+(py-ay)*dy)/lenSq;

  // On limite la projection aux extrémités du segment.
  t = clamp(t,0,1);

  const nx=ax+t*dx, ny=ay+t*dy;

  // Distance au carré entre le point et le point projeté.
  return (px-nx)**2+(py-ny)**2;
}

// ─── Particles ────────────────────────────────────────────────────────────────

// Crée une explosion de particules.
// Utilisé lors des tirs, collisions, collecte de pièces, entrée dans le trou, etc.
function burst(x,y,color,n=8) {
  for (let i=0;i<n;i++) {
    // Direction et vitesse aléatoires de chaque particule.
    const a=rnd(0,Math.PI*2), s=rnd(1.5,5);

    particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,
      r:rnd(2,5), color, life:30+rnd(0,20), max:50});
  }
}

// ─── Load level ───────────────────────────────────────────────────────────────

// Charge un niveau à partir de son index.
function loadLevel(idx) {
  const L = LEVELS[idx];

  // Palette du thème du niveau.
  // Ici T est défini mais n’est pas utilisé directement dans cette fonction.
  const T = THEMES[L.theme];

  // Replace la balle au départ du niveau.
  ball = { x:L.ball.x, y:L.ball.y, vx:0, vy:0, moving:false, inHole:false };

  // Définit la position du trou principal.
  hole = { ...L.hole };

  // Réinitialise les compteurs du niveau.
  shots = 0; coinsLevel = 0;

  // Réinitialise la visée.
  drag  = { active:false, sx:0, sy:0, cx:0, cy:0 };

  // Vide les projectiles et effets visuels.
  cballs = []; particles = [];

  // Copie les données du niveau dans les objets vivants.
  // Les copies évitent de modifier directement les définitions originales dans LEVELS.
  walls    = L.walls.map(w=>({...w}));
  puddles  = (L.puddles||[]).map(p=>({...p}));
  cannons  = (L.cannons||[]).map(c=>({...c, timer:c.timer}));
  teles    = (L.teles||[]).map(t=>({...t, cooldown:0}));
  rplats   = (L.rplats||[]).map(r=>({...r}));
  monsters = (L.monsters||[]).map(m=>({...m}));
  coins    = (L.coins||[]).map(c=>({...c, r:14, taken:false}));

  // Crée le trou bonus si le niveau en possède un.
  bonusHole= L.bonusHole ? {...L.bonusHole, r:14, taken:false} : null;
}

// ─── Shoot ────────────────────────────────────────────────────────────────────

// Déclenche un tir lorsque le joueur relâche la souris ou le doigt.
function shoot() {
  // Impossible de tirer si la balle bouge déjà ou si elle est dans le trou.
  if (ball.moving || ball.inHole) return;

  // La direction du tir est opposée au point où le joueur tire.
  const dx = ball.x - drag.cx;
  const dy = ball.y - drag.cy;

  // Puissance limitée par MAX_DRAG.
  const dist = Math.min(Math.hypot(dx,dy), MAX_DRAG);

  // Si le tir est trop faible, il est ignoré.
  if (dist < 4) return;

  // Calcul initial de la vitesse.
  ball.vx = dx * dist * SHOT_SCALE / MAX_DRAG * (MAX_DRAG / MAX_DRAG);
  ball.vy = dy * dist * SHOT_SCALE / MAX_DRAG * (MAX_DRAG / MAX_DRAG);

  // Remap: power proportional to drag distance
  // Recalcule la vitesse avec une puissance proportionnelle à la distance de tir.
  ball.vx = dx / MAX_DRAG * dist * SHOT_SCALE;
  ball.vy = dy / MAX_DRAG * dist * SHOT_SCALE;

  // La balle entre en mouvement.
  ball.moving = true;

  // Compte un coup.
  shots++;

  // Effet visuel au départ de la balle.
  burst(ball.x, ball.y, '#fff', 5);
}

// ─── Update ───────────────────────────────────────────────────────────────────

// Met à jour toute la logique du niveau.
// Cette fonction est appelée à chaque frame quand scene vaut "playing".
function update() {
  // Si on n’est pas en train de jouer, aucune logique de niveau n’est mise à jour.
  if (scene !== 'playing') return;

  // Monsters
  // Déplace les monstres selon leur vitesse et les fait rebondir dans leurs limites.
  monsters.forEach(m => {
    if (m.vx !== 0) {
      m.x += m.vx;
      if (m.minX !== undefined && (m.x < m.minX || m.x > m.maxX)) m.vx *= -1;
    }
    if (m.vy !== 0) {
      m.y += m.vy;
      if (m.minY !== undefined && (m.y < m.minY || m.y > m.maxY)) m.vy *= -1;
    }
  });

  // Rotating platforms
  // Fait tourner les plateformes rotatives.
  rplats.forEach(p => { p.angle += p.speed; });

  // Cannons
  // Met à jour les canons et crée des projectiles quand leur timer expire.
  cannons.forEach(c => {
    c.timer--;
    if (c.timer <= 0) {
      c.timer = c.fireInterval;
      cballs.push({ x:c.x, y:c.y,
        vx: Math.cos(c.angle)*c.speed, vy: Math.sin(c.angle)*c.speed, r:8 });
    }
  });

  // Cannon balls
  // Met à jour les projectiles des canons.
  for (let i=cballs.length-1;i>=0;i--) {
    const cb = cballs[i];

    // Déplace le projectile.
    cb.x += cb.vx; cb.y += cb.vy;

    // Bounce off boundary walls
    // Les projectiles rebondissent sur les limites du terrain.
    if (cb.x<18+cb.r||cb.x>W-18-cb.r) cb.vx*=-1;
    if (cb.y<78+cb.r||cb.y>H-18-cb.r) cb.vy*=-1;

    // Remove if stuck / out of bounds
    // Supprime un projectile s’il sort complètement du canvas.
    if (cb.x<0||cb.x>W||cb.y<0||cb.y>H) { cballs.splice(i,1); continue; }

    // Hit ball
    // Si un projectile touche la balle, il la propulse.
    const d = Math.hypot(ball.x-cb.x, ball.y-cb.y);
    if (d < BALL_R+cb.r) {
      const nx=(ball.x-cb.x)/d, ny=(ball.y-cb.y)/d;
      ball.vx = nx*cb.speed*1.2; ball.vy = ny*cb.speed*1.2;
      ball.moving = true;
      burst(cb.x,cb.y,'#ff9900',7);
      cballs.splice(i,1);
    }
  }

  // Si la balle ne bouge pas, on arrête ici.
  // Les obstacles continuent donc de bouger, mais la physique de la balle n’est pas recalculée.
  if (!ball.moving) return;

  // Physics
  // Récupère la définition du niveau actuel.
  const L = LEVELS[levelIdx];

  // Vérifie si la balle est dans une flaque.
  let inMud = false;
  puddles.forEach(p => {
    if (Math.hypot(ball.x-p.x, ball.y-p.y) < p.r+BALL_R) inMud=true;
  });

  // Choisit le frottement normal ou le frottement de flaque.
  const fr = inMud ? FRICTION_MUD : FRICTION;

  // Applique le frottement à la vitesse.
  ball.vx *= fr; ball.vy *= fr;

  // Met à jour la position.
  ball.x  += ball.vx; ball.y += ball.vy;

  // Wall collisions
  // Résout les collisions avec chaque mur.
  walls.forEach(w => {
    const res = resolveCircRect(ball.x,ball.y,ball.vx,ball.vy,BALL_R, w.x,w.y,w.w,w.h);
    if (res) { ball.x=res.x; ball.y=res.y; ball.vx=res.vx; ball.vy=res.vy; }
  });

  // Rotating platform collision (segment)
  // Collision de la balle avec les plateformes rotatives, traitées comme des segments épais.
  rplats.forEach(p => {
    const hw = p.len/2;

    // Calcule les deux extrémités de la plateforme selon son angle.
    const ax = p.cx + Math.cos(p.angle)*hw, ay = p.cy + Math.sin(p.angle)*hw;
    const bx = p.cx - Math.cos(p.angle)*hw, by = p.cy - Math.sin(p.angle)*hw;

    const thick = 10;

    // Distance entre la balle et le segment de plateforme.
    const dSq = ptSegDistSq(ball.x,ball.y, ax,ay, bx,by);

    if (dSq < (BALL_R+thick/2)**2) {
      // Normal = perpendicular to platform
      // Calcule une normale perpendiculaire à la plateforme.
      const pdx=bx-ax, pdy=by-ay, plen=Math.hypot(pdx,pdy);
      const nx=-pdy/plen, ny=pdx/plen;

      // Réflexion de la vitesse.
      const dot=ball.vx*nx+ball.vy*ny;
      ball.vx -= 2*dot*nx*0.7; ball.vy -= 2*dot*ny*0.7;

      // Petit déplacement pour éviter que la balle reste collée.
      ball.x += nx*2; ball.y += ny*2;
    }
  });

  // Monster push
  // Les monstres repoussent la balle lorsqu’elle les touche.
  monsters.forEach(m => {
    const d = Math.hypot(ball.x-m.x, ball.y-m.y);
    if (d < BALL_R+m.r+2) {
      const nx=(ball.x-m.x)/d, ny=(ball.y-m.y)/d;
      const speed = Math.hypot(ball.vx,ball.vy);

      // La balle repart dans la direction opposée au monstre.
      ball.vx = nx*(speed+2); ball.vy = ny*(speed+2);

      // Replace la balle juste à l’extérieur du monstre.
      ball.x  = m.x+nx*(BALL_R+m.r+2);
      ball.y  = m.y+ny*(BALL_R+m.r+2);

      // Effet visuel sur le monstre.
      burst(m.x,m.y,m.color,5);
    }
  });

  // Teleporters
  // Téléporte la balle entre deux points liés.
  teles.forEach(t => {
    // Le cooldown évite que la balle se retéléporte immédiatement en boucle.
    if (t.cooldown>0) { t.cooldown--; return; }

    const da = Math.hypot(ball.x-t.ax, ball.y-t.ay);
    const db = Math.hypot(ball.x-t.bx, ball.y-t.by);

    // Entrée par le portail A, sortie par le portail B.
    if (da < t.r+BALL_R-2) {
      ball.x=t.bx; ball.y=t.by;
      t.cooldown=60;
      burst(t.bx,t.by,'#ff00ff',10);

    // Entrée par le portail B, sortie par le portail A.
    } else if (db < t.r+BALL_R-2) {
      ball.x=t.ax; ball.y=t.ay;
      t.cooldown=60;
      burst(t.ax,t.ay,'#ff00ff',10);
    }
  });

  // Coins
  // Vérifie la collecte des pièces.
  coins.forEach(c => {
    if (!c.taken && Math.hypot(ball.x-c.x, ball.y-c.y) < BALL_R+c.r) {
      c.taken=true; coinsLevel++; totalCoins++;
      burst(c.x,c.y,'#ffd700',8);
    }
  });

  // Bonus hole
  // Le trou bonus donne des pièces supplémentaires.
  if (bonusHole && !bonusHole.taken && Math.hypot(ball.x-bonusHole.x, ball.y-bonusHole.y) < BALL_R+bonusHole.r) {
    bonusHole.taken=true; totalCoins+=3;
    burst(bonusHole.x,bonusHole.y,'#ffffaa',12);
  }

  // Hole detection
  // Vérifie si la balle atteint le trou principal.
  const hd = Math.hypot(ball.x-hole.x, ball.y-hole.y);
  if (hd < HOLE_R) {
    // Arrête la balle et marque le trou comme terminé.
    ball.vx=0; ball.vy=0; ball.moving=false; ball.inHole=true;

    // Effet visuel d’entrée dans le trou.
    burst(hole.x,hole.y,'#ffffff',16);

    // Attend un court instant avant de passer à l’écran de fin de niveau.
    setTimeout(() => {
      const par = LEVELS[levelIdx].par;
      const diff = shots - par;

      // Calcul des étoiles :
      // 3 étoiles si le joueur fait le par ou mieux
      // 2 étoiles si le joueur dépasse le par de 1 coup
      // 1 étoile sinon
      const s = diff<=0 ? 3 : diff===1 ? 2 : 1;

      totalStars += s;

      // Si c’était le dernier niveau, victoire finale.
      // Sinon, écran de fin de niveau.
      scene = levelIdx+1 >= LEVELS.length ? 'victory' : 'levelEnd';
    }, 900);
    return;
  }

  // Max shots check
  // Si le joueur atteint le nombre maximal de coups et que la balle est arrêtée,
  // la balle est replacée au départ.
  if (shots >= LEVELS[levelIdx].max && !ball.moving) {
    // Reset ball to start, keep shot count
    ball.x=LEVELS[levelIdx].ball.x; ball.y=LEVELS[levelIdx].ball.y;
    ball.vx=0; ball.vy=0;
  }

  // Stop
  // Si la balle est suffisamment lente, elle est considérée comme arrêtée.
  if (Math.hypot(ball.vx,ball.vy) < STOP_SPEED) {
    ball.vx=0; ball.vy=0; ball.moving=false;
  }

  // Particles
  // Met à jour les particules.
  for (let i=particles.length-1;i>=0;i--) {
    const p=particles[i];

    // Déplacement.
    p.x+=p.vx; p.y+=p.vy;

    // Petite gravité sur les particules.
    p.vy+=0.15;

    // Durée de vie.
    p.life--;

    // Suppression quand la particule est terminée.
    if (p.life<=0) particles.splice(i,1);
  }
}

// ─── Draw ─────────────────────────────────────────────────────────────────────

// Dessine la scène complète du niveau actuel.
function drawScene() {
  const L = LEVELS[levelIdx];
  const T = THEMES[L.theme];

  // Background
  // Fond du niveau selon le thème.
  ctx.fillStyle = T.sky;
  ctx.fillRect(0,0,W,H);

  // Ground fill (inner area)
  // Zone de jeu intérieure.
  ctx.fillStyle = T.ground;
  ctx.fillRect(18,78,W-36,H-96);

  // Stars in space theme
  // Décor d’étoiles pour le thème espace.
  if (L.theme==='space') {
    ctx.fillStyle='rgba(255,255,255,0.7)';
    for (let i=0;i<50;i++) {
      const sx=(i*137+11)%(W-40)+20, sy=(i*211+7)%(H-100)+80;
      ctx.beginPath(); ctx.arc(sx,sy,1,0,Math.PI*2); ctx.fill();
    }
  }

  // Lava bubbles in volcano
  // Bulles de lave décoratives dans le thème volcan.
  if (L.theme==='volcano') {
    const t=Date.now()*0.001;
    ctx.fillStyle='rgba(255,120,0,0.18)';
    for (let i=0;i<5;i++) {
      const bx=120+i*140, by=H-30+Math.sin(t*1.2+i)*10;
      ctx.beginPath(); ctx.arc(bx,by,28,0,Math.PI*2); ctx.fill();
    }
  }

  // Walls
  // Dessine tous les murs du niveau.
  walls.forEach(w => {
    ctx.fillStyle=T.wall;
    ctx.fillRect(w.x,w.y,w.w,w.h);
    ctx.fillStyle=T.wallTop;
    ctx.fillRect(w.x,w.y,w.w,4);
  });

  // Rotating platforms
  // Dessine les plateformes rotatives comme des segments épais.
  rplats.forEach(p => {
    const hw=p.len/2;
    const ax=p.cx+Math.cos(p.angle)*hw, ay=p.cy+Math.sin(p.angle)*hw;
    const bx=p.cx-Math.cos(p.angle)*hw, by=p.cy-Math.sin(p.angle)*hw;
    ctx.strokeStyle='#ffcc44'; ctx.lineWidth=10; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(bx,by); ctx.stroke();
    ctx.strokeStyle='#ffee99'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(bx,by); ctx.stroke();
    ctx.lineWidth=1;
  });

  // Puddles
  // Dessine les flaques gluantes.
  puddles.forEach(p => {
    const g=ctx.createRadialGradient(p.x,p.y,2,p.x,p.y,p.r);
    g.addColorStop(0,'rgba(80,200,80,0.7)');
    g.addColorStop(1,'rgba(40,140,40,0.2)');
    ctx.fillStyle=g;
    ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle='rgba(60,180,60,0.5)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2); ctx.stroke();
    ctx.lineWidth=1;
  });

  // Teleporters
  // Dessine chaque paire de téléporteurs.
  teles.forEach(t => {
    const ta=Date.now()*0.004;

    // Les deux extrémités du téléporteur sont dessinées avec le même style.
    [['a',t.ax,t.ay],['b',t.bx,t.by]].forEach(([,x,y]) => {
      const g=ctx.createRadialGradient(x,y,2,x,y,t.r+8);
      g.addColorStop(0,'rgba(220,80,255,0.9)');
      g.addColorStop(1,'rgba(100,0,200,0)');
      ctx.fillStyle=g;
      ctx.beginPath(); ctx.arc(x,y,t.r+8+Math.sin(ta)*3,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#cc44ff';
      ctx.beginPath(); ctx.arc(x,y,t.r,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#ffffff';
      ctx.font='bold 14px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText('✦',x,y);
    });
  });

  // Cannons
  // Dessine les canons selon leur angle.
  cannons.forEach(c => {
    ctx.save();
    ctx.translate(c.x,c.y);
    ctx.rotate(c.angle);
    ctx.fillStyle='#666';
    ctx.fillRect(0,-8,36,16);
    ctx.fillStyle='#888';
    ctx.fillRect(30,-5,12,10);
    ctx.restore();
    ctx.fillStyle='#555';
    ctx.beginPath(); ctx.arc(c.x,c.y,14,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#777';
    ctx.beginPath(); ctx.arc(c.x,c.y,10,0,Math.PI*2); ctx.fill();
  });

  // Cannon balls
  // Dessine les projectiles des canons.
  cballs.forEach(cb => {
    ctx.fillStyle='#ff6600';
    ctx.beginPath(); ctx.arc(cb.x,cb.y,cb.r,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#ffaa44';
    ctx.beginPath(); ctx.arc(cb.x-2,cb.y-2,3,0,Math.PI*2); ctx.fill();
  });

  // Monsters
  // Dessine tous les monstres.
  monsters.forEach(m => drawMonster(m));

  // Coins
  // Dessine les pièces non récupérées.
  coins.forEach(c => {
    if (c.taken) return;

    // Animation de flottement.
    const bob=Math.sin(Date.now()*0.004+c.x)*3;

    ctx.fillStyle='#ffd700';
    ctx.beginPath(); ctx.arc(c.x,c.y+bob,c.r,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#ffe866';
    ctx.beginPath(); ctx.arc(c.x-3,c.y+bob-3,5,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle='#cc9900'; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.arc(c.x,c.y+bob,c.r,0,Math.PI*2); ctx.stroke();
    ctx.lineWidth=1;
  });

  // Bonus hole
  // Dessine le trou bonus s’il est présent et pas encore récupéré.
  if (bonusHole && !bonusHole.taken) {
    const t=Date.now()*0.003;
    ctx.fillStyle='rgba(255,255,100,0.25)';
    ctx.beginPath(); ctx.arc(bonusHole.x,bonusHole.y,bonusHole.r+8+Math.sin(t)*4,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#eeee00';
    ctx.beginPath(); ctx.arc(bonusHole.x,bonusHole.y,bonusHole.r,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#333'; ctx.font='12px serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText('⭐',bonusHole.x,bonusHole.y);
  }

  // Hole
  // Dessine le trou principal.
  drawHole(hole.x, hole.y, T.flag, T.hole);

  // Particles
  // Dessine les particules au-dessus du décor.
  particles.forEach(p => {
    ctx.save(); ctx.globalAlpha=p.life/p.max;
    ctx.fillStyle=p.color;
    ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2); ctx.fill();
    ctx.restore();
  });

  // Ball (unless in hole)
  // Dessine la balle seulement si elle n’est pas déjà entrée dans le trou.
  if (!ball.inHole) drawBall();

  // Aim arrow
  // Dessine l’aide à la visée uniquement pendant que le joueur tire.
  if (drag.active && !ball.moving && !ball.inHole) drawAim();

  // HUD
  // Dessine l’interface du haut.
  drawHUD();
}

// Dessine le trou principal avec son drapeau.
function drawHole(x,y,flagColor,holeColor) {
  // Hole shadow
  // Ombre du trou.
  ctx.fillStyle='rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.ellipse(x,y+4,HOLE_R+2,8,0,0,Math.PI*2); ctx.fill();

  // Hole
  // Trou lui-même.
  ctx.fillStyle=holeColor;
  ctx.beginPath(); ctx.arc(x,y,HOLE_R,0,Math.PI*2); ctx.fill();

  // Contour léger du trou.
  ctx.strokeStyle='rgba(255,255,255,0.3)'; ctx.lineWidth=1.5;
  ctx.beginPath(); ctx.arc(x,y,HOLE_R,0,Math.PI*2); ctx.stroke();
  ctx.lineWidth=1;

  // Pole
  // Mât du drapeau.
  ctx.strokeStyle='#aaa'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x,y-40); ctx.stroke();
  ctx.lineWidth=1;

  // Flag
  // Drapeau.
  ctx.fillStyle=flagColor;
  ctx.beginPath(); ctx.moveTo(x,y-40); ctx.lineTo(x+22,y-31); ctx.lineTo(x,y-22); ctx.fill();
}

// Dessine la balle de golf.
function drawBall() {
  // Shadow
  // Ombre sous la balle.
  ctx.fillStyle='rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(ball.x+3,ball.y+5,BALL_R,6,0,0,Math.PI*2); ctx.fill();

  // Ball
  // Balle avec dégradé pour donner un effet de volume.
  const g=ctx.createRadialGradient(ball.x-4,ball.y-4,2,ball.x,ball.y,BALL_R);
  g.addColorStop(0,'#ffffff'); g.addColorStop(0.4,'#eeeeee'); g.addColorStop(1,'#bbbbbb');
  ctx.fillStyle=g;
  ctx.beginPath(); ctx.arc(ball.x,ball.y,BALL_R,0,Math.PI*2); ctx.fill();

  // Contour de la balle.
  ctx.strokeStyle='#999'; ctx.lineWidth=1;
  ctx.beginPath(); ctx.arc(ball.x,ball.y,BALL_R,0,Math.PI*2); ctx.stroke();
  ctx.lineWidth=1;

  // Dimples hint
  // Petits détails pour suggérer les alvéoles d’une balle de golf.
  ctx.fillStyle='rgba(0,0,0,0.12)';
  ctx.beginPath(); ctx.arc(ball.x+3,ball.y+3,3,0,Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x-2,ball.y+5,2,0,Math.PI*2); ctx.fill();
}

// Dessine l’aide à la visée pendant que le joueur tire.
function drawAim() {
  // Direction de tir, opposée à la position du curseur.
  const dx=ball.x-drag.cx, dy=ball.y-drag.cy;

  // Distance de tir limitée.
  const dist=Math.min(Math.hypot(dx,dy),MAX_DRAG);

  // Angle du tir.
  const angle=Math.atan2(dy,dx);

  // Puissance entre 0 et 1.
  const power=dist/MAX_DRAG;

  // Trajectory dots
  // Prévisualisation approximative de la trajectoire avec des points.
  const sx=ball.vx + Math.cos(angle)*dist*SHOT_SCALE;
  const sy=ball.vy + Math.sin(angle)*dist*SHOT_SCALE;
  let tx=ball.x, ty=ball.y, tvx=sx, tvy=sy;
  ctx.fillStyle='rgba(255,255,255,0.45)';
  for (let i=0;i<28;i++) {
    tvx*=FRICTION; tvy*=FRICTION;
    tx+=tvx; ty+=tvy;
    if (i%3===0) {
      ctx.beginPath(); ctx.arc(tx,ty,2,0,Math.PI*2); ctx.fill();
    }
  }

  // Power bar
  // Barre de puissance affichée sous la balle.
  const barW=80, barH=10;
  const bx=ball.x-barW/2, by=ball.y+BALL_R+10;
  ctx.fillStyle='rgba(0,0,0,0.4)';
  ctx.beginPath(); roundRect(ctx,bx,by,barW,barH,4); ctx.fill();

  // Couleur de la barre selon la puissance du tir.
  const col=power<0.4?'#55ee55':power<0.7?'#ffcc00':'#ff4444';
  ctx.fillStyle=col;
  ctx.beginPath(); roundRect(ctx,bx,by,barW*power,barH,4); ctx.fill();

  // Arrow head
  // Flèche indiquant la direction du tir.
  ctx.save();
  ctx.translate(ball.x,ball.y);
  ctx.rotate(angle+Math.PI);
  ctx.fillStyle=`rgba(255,255,255,${0.4+power*0.5})`;
  ctx.beginPath(); ctx.moveTo(dist+8,0); ctx.lineTo(dist-4,-7); ctx.lineTo(dist-4,7); ctx.closePath(); ctx.fill();
  ctx.restore();
}

// Dessine un monstre selon son type.
function drawMonster(m) {
  const t=Date.now()*0.003;

  // Petit mouvement vertical pour rendre le monstre vivant.
  const bob=Math.sin(t+m.x)*3;

  ctx.save();
  ctx.translate(m.x, m.y+bob);

  if (m.type==='slime') {
    // Body
    // Corps du slime.
    ctx.fillStyle=m.color;
    ctx.beginPath(); ctx.ellipse(0,4,m.r,m.r*0.85,0,0,Math.PI*2); ctx.fill();

    // Eyes
    // Yeux.
    ctx.fillStyle='#fff';
    ctx.beginPath(); ctx.arc(-8,-2,6,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(8,-2,6,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#222';
    ctx.beginPath(); ctx.arc(-7,-1,3,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(9,-1,3,0,Math.PI*2); ctx.fill();

    // Smile
    // Sourire.
    ctx.strokeStyle='#335533'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(0,4,8,0.2,Math.PI-0.2); ctx.stroke();

  } else if (m.type==='ghost') {
    // Fantôme semi-transparent.
    ctx.globalAlpha=0.82;
    ctx.fillStyle=m.color;
    ctx.beginPath();
    ctx.arc(0,-4,m.r,Math.PI,0);
    ctx.lineTo(m.r, m.r*0.6);

    // Wavy bottom
    // Bas ondulé du fantôme.
    for (let i=0;i<4;i++) {
      const wx=m.r - i*(m.r*2/4);
      ctx.quadraticCurveTo(wx-m.r/4, m.r+(i%2===0?6:-6), wx-m.r*2/4, m.r*0.6);
    }

    ctx.closePath(); ctx.fill();
    ctx.globalAlpha=1;

    // Yeux.
    ctx.fillStyle='#223';
    ctx.beginPath(); ctx.arc(-8,-8,4,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(8,-8,4,0,Math.PI*2); ctx.fill();

  } else if (m.type==='fire') {
    // Flame body
    // Monstre de feu avec couleur animée.
    const fc=`hsl(${20+Math.sin(t)*15},100%,${50+Math.sin(t*2)*10}%)`;
    ctx.fillStyle=fc;
    ctx.beginPath(); ctx.ellipse(0,4,m.r*0.8,m.r,0,0,Math.PI*2); ctx.fill();

    // Cœur de flamme.
    ctx.fillStyle='#ffee44';
    ctx.beginPath(); ctx.ellipse(0,2,m.r*0.5,m.r*0.65,0,0,Math.PI*2); ctx.fill();

    // Yeux.
    ctx.fillStyle='#222';
    ctx.beginPath(); ctx.arc(-7,-4,4,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(7,-4,4,0,Math.PI*2); ctx.fill();

  } else if (m.type==='alien') {
    // Corps de l’alien.
    ctx.fillStyle=m.color;
    ctx.beginPath(); ctx.ellipse(0,0,m.r,m.r*0.75,0,0,Math.PI*2); ctx.fill();

    // Antennae
    // Antennes.
    ctx.strokeStyle=m.color; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(-8,-m.r+4); ctx.lineTo(-12,-m.r-10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8,-m.r+4); ctx.lineTo(12,-m.r-10); ctx.stroke();

    // Boules au bout des antennes.
    ctx.fillStyle='#fff';
    ctx.beginPath(); ctx.arc(-12,-m.r-10,3,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(12,-m.r-10,3,0,Math.PI*2); ctx.fill();

    // Eyes (big)
    // Grands yeux noirs.
    ctx.fillStyle='#111';
    ctx.beginPath(); ctx.ellipse(-9,-2,6,8,0,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(9,-2,6,8,0,0,Math.PI*2); ctx.fill();

    // Pupilles vertes.
    ctx.fillStyle='#0f0';
    ctx.beginPath(); ctx.arc(-9,-2,3,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(9,-2,3,0,Math.PI*2); ctx.fill();
  }

  ctx.restore();
}

// Dessine l’interface en haut de l’écran.
function drawHUD() {
  const L=LEVELS[levelIdx];

  // Top bar bg
  // Fond de la barre supérieure.
  ctx.fillStyle='rgba(0,0,0,0.55)';
  ctx.fillRect(0,0,W,58);

  ctx.fillStyle='#fff'; ctx.textBaseline='middle';

  // Back link
  // Faux lien de retour vers l’accueil Jok.
  ctx.font='13px Arial'; ctx.textAlign='left';
  ctx.fillStyle='rgba(255,255,255,0.5)';
  ctx.fillText('← Jok', 14, 18);

  // Level
  // Affiche le niveau courant.
  ctx.fillStyle='#fff'; ctx.font='bold 18px Arial'; ctx.textAlign='left';
  ctx.fillText(`Niveau ${levelIdx+1} / ${LEVELS.length}`, 14, 40);

  // Theme name
  // Affiche le nom du thème au centre.
  const themes={forest:'🌲 Forêt',castle:'🏰 Château',volcano:'🌋 Volcan',space:'🚀 Espace'};
  ctx.font='13px Arial'; ctx.textAlign='center';
  ctx.fillStyle='#ccc';
  ctx.fillText(themes[L.theme]||L.theme, W/2, 20);

  // Shots / par
  // Affiche les coups joués par rapport au par.
  ctx.font='bold 18px Arial'; ctx.textAlign='center';

  // Couleur selon la performance.
  const shotColor = shots<=L.par ? '#55ee55' : shots<=L.par+1 ? '#ffcc00' : '#ff6644';
  ctx.fillStyle=shotColor;
  ctx.fillText(`⛳ ${shots} / par ${L.par}`, W/2, 40);

  // Coins
  // Affiche pièces et étoiles totales.
  ctx.font='15px Arial'; ctx.textAlign='right'; ctx.fillStyle='#ffd700';
  ctx.fillText(`🪙 ${totalCoins}`, W-14, 22);
  ctx.fillStyle='#aaa'; ctx.font='12px Arial';
  ctx.fillText(`⭐ ${totalStars}`, W-14, 42);

  // Max shots warning
  // Avertissement si le joueur approche du nombre maximal de coups.
  if (shots >= L.max-1 && !ball.inHole) {
    ctx.fillStyle='rgba(255,60,60,0.85)';
    ctx.font='bold 14px Arial'; ctx.textAlign='center';
    ctx.fillText('⚠️  Dernier(s) coup(s) !', W/2, H-12);
  }
}

// Trace un rectangle arrondi dans un contexte donné.
// Cette fonction ne remplit pas automatiquement le rectangle : elle crée seulement le chemin.
function roundRect(c,x,y,w,h,r) {
  r=Math.min(r,w/2,h/2);
  c.moveTo(x+r,y);
  c.lineTo(x+w-r,y); c.quadraticCurveTo(x+w,y,x+w,y+r);
  c.lineTo(x+w,y+h-r); c.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  c.lineTo(x+r,y+h); c.quadraticCurveTo(x,y+h,x,y+h-r);
  c.lineTo(x,y+r); c.quadraticCurveTo(x,y,x+r,y);
  c.closePath();
}

// ─── Menu screen ─────────────────────────────────────────────────────────────

// Dessine l’écran d’accueil du jeu.
function drawMenu() {
  // Fond en dégradé.
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'#1a0a2e'); g.addColorStop(1,'#0a1a0a');
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H);

  // Petites étoiles décoratives.
  ctx.fillStyle='rgba(255,255,255,0.7)';
  for (let i=0;i<60;i++) {
    const sx=(i*137+11)%W, sy=(i*211+7)%(H-80)+40;
    ctx.beginPath(); ctx.arc(sx,sy,i%7===0?2:1,0,Math.PI*2); ctx.fill();
  }

  // Titre.
  ctx.save();
  ctx.shadowColor='#ff88ff'; ctx.shadowBlur=20;
  ctx.fillStyle='#fff'; ctx.font='bold 48px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText('Mini Golf', W/2, 130);
  ctx.fillStyle='#ff88ff';
  ctx.fillText('Monsters 👾', W/2, 190);
  ctx.restore();

  // Bloc d’instructions.
  ctx.fillStyle='rgba(255,255,255,0.08)';
  ctx.beginPath(); roundRect(ctx,W/2-260,230,520,170,16); ctx.fill();

  // Textes explicatifs.
  ctx.fillStyle='#ddd'; ctx.font='15px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText('🖱️  Clique sur la balle et tire en arrière pour viser', W/2, 262);
  ctx.fillText('🎯  Atteins le trou avec le moins de coups possible', W/2, 292);
  ctx.fillText('🪙  Collecte les pièces · ⭐ Attrape le trou bonus', W/2, 322);
  ctx.fillText(`${LEVELS.length} niveaux · 4 mondes · monstres & pièges`, W/2, 358);

  // Bouton Jouer.
  const t=Date.now()*0.002;
  ctx.fillStyle=`rgba(100,255,120,${0.8+Math.sin(t)*0.2})`;
  ctx.beginPath(); roundRect(ctx,W/2-120,420,240,52,12); ctx.fill();
  ctx.fillStyle='#111'; ctx.font='bold 22px Arial';
  ctx.fillText('Jouer !', W/2, 448);

  // Indication de démarrage.
  ctx.fillStyle='rgba(255,255,255,0.35)'; ctx.font='12px Arial';
  ctx.fillText('Clic ou toucher pour commencer', W/2, 492);
}

// ─── Level end screen ─────────────────────────────────────────────────────────

// Dessine l’écran affiché après avoir réussi un trou.
function drawLevelEnd() {
  // Assombrit la scène.
  ctx.fillStyle='rgba(0,0,0,0.72)'; ctx.fillRect(0,0,W,H);

  // Panneau central.
  ctx.fillStyle='rgba(20,20,50,0.95)';
  ctx.beginPath(); roundRect(ctx,W/2-200,110,400,300,18); ctx.fill();
  ctx.strokeStyle='#6644cc'; ctx.lineWidth=2;
  ctx.beginPath(); roundRect(ctx,W/2-200,110,400,300,18); ctx.stroke();
  ctx.lineWidth=1;

  // Calcul des étoiles du niveau.
  const par=LEVELS[levelIdx].par;
  const diff=shots-par;
  const s=diff<=0?3:diff===1?2:1;

  // Titre.
  ctx.fillStyle='#fff'; ctx.font='bold 28px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText('Trou réussi !  ⛳', W/2, 155);

  // Stars
  // Affiche les étoiles gagnées.
  ctx.font='40px serif';
  const starStr='⭐'.repeat(s)+'☆'.repeat(3-s);
  ctx.fillText(starStr, W/2, 215);

  // Résumé des coups.
  ctx.fillStyle='#ccc'; ctx.font='18px Arial';
  ctx.fillText(`Coups : ${shots}  ·  Par : ${par}`, W/2, 265);

  // Pièces du niveau.
  ctx.fillStyle='#ffd700'; ctx.font='15px Arial';
  ctx.fillText(`🪙 Pièces ce niveau : ${coinsLevel}`, W/2, 298);

  // Message de performance selon l’écart au par.
  const msg=['Hole in one !!','Eagle !','Birdie !','Par','Bogey','Double Bogey','Aïe…'];
  const mi=clamp(diff+2,0,msg.length-1);
  ctx.fillStyle='#aef'; ctx.font='bold 16px Arial';
  ctx.fillText(msg[mi], W/2, 330);

  // Bouton pour passer au niveau suivant.
  ctx.fillStyle='#55ee55';
  ctx.beginPath(); roundRect(ctx,W/2-110,360,220,48,10); ctx.fill();
  ctx.fillStyle='#111'; ctx.font='bold 20px Arial';
  ctx.fillText('Niveau suivant →', W/2, 386);
}

// ─── Victory screen ───────────────────────────────────────────────────────────

// Dessine l’écran final quand tous les niveaux sont terminés.
function drawVictory() {
  // Fond en dégradé.
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'#0a0a20'); g.addColorStop(1,'#1a0030');
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H);

  // Emojis décoratifs animés.
  const t=Date.now()*0.002;
  ctx.font='48px serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
  for (let i=0;i<10;i++) {
    ctx.globalAlpha=0.4+Math.sin(t+i)*0.3;
    const ex=100+i*60+Math.sin(t+i*1.3)*15;
    const ey=80+i*40+Math.cos(t*0.7+i)*20;
    ctx.fillText(['⭐','🎉','🪙','✨','🎊'][i%5],ex,ey);
  }
  ctx.globalAlpha=1;

  // Message principal.
  ctx.fillStyle='#fff'; ctx.font='bold 42px Arial';
  ctx.fillText('Félicitations !', W/2, 180);
  ctx.fillStyle='#ffcc00'; ctx.font='28px Arial';
  ctx.fillText('Tous les niveaux terminés !', W/2, 230);

  // Résumé final.
  ctx.fillStyle='rgba(255,255,255,0.1)';
  ctx.beginPath(); roundRect(ctx,W/2-180,270,360,120,14); ctx.fill();
  ctx.fillStyle='#fff'; ctx.font='22px Arial';
  ctx.fillText(`⭐ Total étoiles : ${totalStars} / ${LEVELS.length*3}`, W/2, 310);
  ctx.fillStyle='#ffd700'; ctx.font='20px Arial';
  ctx.fillText(`🪙 Pièces collectées : ${totalCoins}`, W/2, 346);

  // Bouton rejouer.
  ctx.fillStyle='#55ee55';
  ctx.beginPath(); roundRect(ctx,W/2-110,420,220,50,10); ctx.fill();
  ctx.fillStyle='#111'; ctx.font='bold 20px Arial';
  ctx.fillText('Rejouer', W/2, 447);
}

// ─── Main loop ────────────────────────────────────────────────────────────────

// Boucle principale du jeu.
// Elle est appelée continuellement par requestAnimationFrame.
function loop() {
  // Efface tout le canvas avant de redessiner la frame.
  ctx.clearRect(0,0,W,H);

  // Dessine l’écran correspondant à l’état actuel du jeu.
  if      (scene==='menu')     drawMenu();
  else if (scene==='playing')  { update(); drawScene(); }
  else if (scene==='levelEnd') { drawScene(); drawLevelEnd(); }
  else if (scene==='victory')  drawVictory();

  // Demande au navigateur de rappeler loop à la prochaine image.
  requestAnimationFrame(loop);
}

// ─── Input ────────────────────────────────────────────────────────────────────

// Convertit une position souris ou tactile en coordonnées internes du canvas.
// Important car le canvas peut être redimensionné visuellement.
function getPos(e) {
  const rect=canvas.getBoundingClientRect();

  // Rapports entre dimensions logiques et dimensions affichées.
  const sx=W/rect.width, sy=H/rect.height;

  // Cas tactile.
  if (e.touches) return { x:(e.touches[0].clientX-rect.left)*sx, y:(e.touches[0].clientY-rect.top)*sy };

  // Cas souris.
  return { x:(e.clientX-rect.left)*sx, y:(e.clientY-rect.top)*sy };
}

// Début d’un clic souris.
canvas.addEventListener('mousedown', e => {
  const p=getPos(e);

  // Depuis le menu, un clic démarre une nouvelle partie.
  if (scene==='menu') { scene='playing'; levelIdx=0; totalStars=0; totalCoins=0; loadLevel(0); return; }

  // Depuis l’écran de fin de niveau, clic sur le bouton niveau suivant.
  if (scene==='levelEnd') {
    // Check button area
    // Vérifie si le clic est dans la zone du bouton.
    if (p.x>W/2-110&&p.x<W/2+110&&p.y>360&&p.y<408) {
      levelIdx++;
      loadLevel(levelIdx);
      scene='playing';
    }
    return;
  }

  // Depuis l’écran de victoire, clic sur le bouton rejouer.
  if (scene==='victory') {
    if (p.x>W/2-110&&p.x<W/2+110&&p.y>420&&p.y<470) {
      scene='playing'; levelIdx=0; totalStars=0; totalCoins=0; loadLevel(0);
    }
    return;
  }

  // En dehors du mode playing, on ne fait rien.
  if (scene!=='playing') return;

  // Impossible de viser si la balle bouge ou est déjà dans le trou.
  if (ball.moving||ball.inHole) return;

  // Vérifie que le clic est proche de la balle.
  const d=Math.hypot(p.x-ball.x, p.y-ball.y);

  // Si le joueur clique près de la balle, la visée commence.
  if (d < BALL_R+16) { drag.active=true; drag.sx=p.x; drag.sy=p.y; drag.cx=p.x; drag.cy=p.y; }
});

// Déplacement de souris pendant la visée.
canvas.addEventListener('mousemove', e => {
  // Si on ne vise pas, rien à faire.
  if (!drag.active) return;

  // Met à jour la position courante de visée.
  const p=getPos(e);
  drag.cx=p.x; drag.cy=p.y;
});

// Relâchement de la souris.
// C’est à ce moment que le tir est effectué.
canvas.addEventListener('mouseup', e => {
  if (!drag.active) return;
  drag.active=false;
  shoot();
});

// Les événements tactiles sont convertis en événements souris.
// Cela permet de réutiliser la même logique pour ordinateur et mobile.
canvas.addEventListener('touchstart', e => { e.preventDefault(); canvas.dispatchEvent(new MouseEvent('mousedown',{clientX:e.touches[0].clientX,clientY:e.touches[0].clientY})); }, {passive:false});
canvas.addEventListener('touchmove',  e => { e.preventDefault(); canvas.dispatchEvent(new MouseEvent('mousemove',{clientX:e.touches[0].clientX,clientY:e.touches[0].clientY})); }, {passive:false});
canvas.addEventListener('touchend',   e => { e.preventDefault(); canvas.dispatchEvent(new MouseEvent('mouseup',{})); }, {passive:false});

// Back to Jok home
// Clic sur la zone "← Jok" pour revenir à l’accueil.
canvas.addEventListener('click', e => {
  if (scene!=='playing') return;
  const p=getPos(e);
  if (p.x<80 && p.y<30) window.location.href='/';
});

// ─── Responsive ───────────────────────────────────────────────────────────────

// Adapte la taille affichée du canvas à la fenêtre,
// sans changer les coordonnées internes du jeu.
function fit() {
  const s=Math.min(window.innerWidth/W, window.innerHeight/H);
  canvas.style.width=`${W*s}px`; canvas.style.height=`${H*s}px`;
}

// Recalcule la taille du canvas quand la fenêtre change.
window.addEventListener('resize', fit);

// Premier ajustement au chargement.
fit();

// ─── Boot ─────────────────────────────────────────────────────────────────────

// Lance la boucle principale.
// Le jeu démarre sur le menu car scene vaut "menu" au départ.
loop();