'use strict';

// Active un mode JavaScript plus strict.
// Cela aide à éviter certaines erreurs silencieuses,
// par exemple l’utilisation accidentelle de variables non déclarées.

// ─── Canvas setup ────────────────────────────────────────────────────────────

// Récupère le canvas défini dans index.html.
const canvas = document.getElementById('gameCanvas');

// Récupère le contexte de dessin 2D.
// Tout le rendu graphique du jeu se fait via cet objet ctx.
const ctx    = canvas.getContext('2d');

// Dimensions logiques du jeu.
// Même si le canvas est redimensionné visuellement plus tard,
// le jeu est calculé dans un espace fixe de 400 x 600.
const W = canvas.width  = 400;
const H = canvas.height = 600;

// ─── Constants ────────────────────────────────────────────────────────────────

// Force de gravité appliquée au panda à chaque frame.
const GRAVITY       = 0.38;

// Force du saut automatique.
// Valeur négative car l’axe Y descend vers le bas dans un canvas.
const JUMP_FORCE    = -13;

// Vitesse horizontale du panda quand le joueur appuie à gauche ou à droite.
const MOVE_SPEED    = 5;

// Distance minimale entre deux plateformes verticales.
const PLAT_GAP_MIN  = 55;

// Distance maximale entre deux plateformes verticales.
const PLAT_GAP_MAX  = 80;

// ─── Game state ───────────────────────────────────────────────────────────────

// État actuel du jeu.
// menu : écran d’accueil
// playing : partie en cours
// gameover : écran de fin
let state      = 'menu';   // 'menu' | 'playing' | 'gameover'

// Score actuel du joueur.
// Il dépend de la hauteur atteinte.
let score      = 0;

// Nombre de vies restantes pendant la partie.
let lives      = 3;

// Meilleur score de la session.
// Il est conservé tant que la page reste ouverte.
let highScore  = 0;

// Position verticale de la caméra.
// Le monde monte virtuellement, mais visuellement c’est la caméra qui suit le panda.
let cameraY    = 0;

// Zone actuelle du jeu.
// Elle dépend du score.
let zone       = 1;

// Force du vent appliquée horizontalement dans certaines zones.
let windForce  = 0;

// Durée restante avant de recalculer une nouvelle force de vent.
let windTimer  = 0;

// ─── Input ────────────────────────────────────────────────────────────────────

// Objet qui stocke l’état des touches clavier.
// Exemple : keys['ArrowLeft'] vaut true si la touche est enfoncée.
const keys    = {};

// Direction tactile.
// -1 : gauche
//  0 : aucune direction
//  1 : droite
let touchDir  = 0;   // -1 left, 0 none, 1 right

// Gestion des touches enfoncées.
document.addEventListener('keydown', e => {
  // Enregistre que cette touche est actuellement pressée.
  keys[e.code] = true;

  // Espace ou Entrée servent à démarrer ou redémarrer la partie.
  // Pendant une partie, ces touches peuvent aussi déclencher le double saut.
  if (e.code === 'Space' || e.code === 'Enter') {
    if (state === 'menu' || state === 'gameover') startGame();
    if (state === 'playing' && player.doubleJumpReady) doDoubleJump();
  }

  // Flèche haut : autre raccourci pour le double saut.
  if (e.code === 'ArrowUp' && state === 'playing' && player.doubleJumpReady) doDoubleJump();
});

// Gestion des touches relâchées.
document.addEventListener('keyup',  e => { keys[e.code] = false; });

// Touch: left half = move left, right half = move right
// Sur mobile, toucher la moitié gauche du canvas déplace à gauche,
// toucher la moitié droite déplace à droite.
canvas.addEventListener('touchstart', e => {
  e.preventDefault();

  // Si le jeu n’est pas en cours, un toucher démarre la partie.
  if (state !== 'playing') { startGame(); return; }

  // Sinon, on calcule la direction du toucher.
  updateTouch(e.touches);
}, { passive: false });

// Pendant le déplacement du doigt, on met à jour la direction.
canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  updateTouch(e.touches);
}, { passive: false });

// Quand le joueur retire son doigt, on arrête le mouvement tactile
// sauf s’il reste un autre doigt posé.
canvas.addEventListener('touchend', e => {
  e.preventDefault();
  if (e.touches.length === 0) touchDir = 0;
  else updateTouch(e.touches);
}, { passive: false });

// Clic souris : démarre ou redémarre la partie depuis le menu ou l’écran game over.
canvas.addEventListener('click', () => {
  if (state === 'menu' || state === 'gameover') startGame();
});

// Convertit la position tactile en direction gauche/droite.
function updateTouch(touches) {
  // Aucun doigt posé : pas de direction tactile.
  if (!touches.length) { touchDir = 0; return; }

  // Récupère la taille réelle du canvas affiché à l’écran.
  const rect = canvas.getBoundingClientRect();

  // Calcule le rapport entre la largeur logique du canvas et sa largeur affichée.
  const scaleX = W / rect.width;

  // Convertit la position X du toucher en coordonnées internes du jeu.
  const tx = (touches[0].clientX - rect.left) * scaleX;

  // Si le toucher est dans la moitié gauche, direction gauche.
  // Sinon, direction droite.
  touchDir = tx < W / 2 ? -1 : 1;
}

// ─── Player ───────────────────────────────────────────────────────────────────

// Objet représentant le panda.
// Il est initialisé dans resetPlayer().
let player;

// Réinitialise toutes les propriétés du joueur au début d’une partie.
function resetPlayer() {
  player = {
    // Position de départ du panda.
    x: W / 2 - 20,
    y: H - 100,

    // Taille du panda pour les collisions et le rendu.
    w: 40,
    h: 40,

    // Vitesse horizontale et verticale.
    vx: 0,
    vy: 0,

    // Direction du regard du panda.
    facingRight: true,

    // power-ups

    // Jetpack actif ou non.
    hasJetpack:      false,

    // Temps restant du jetpack.
    jetpackTimer:    0,

    // Aimant actif ou non.
    hasMagnet:       false,

    // Temps restant de l’aimant.
    magnetTimer:     0,

    // Double saut disponible ou non.
    doubleJumpReady: false,

    // Temps restant pendant lequel le double saut peut être utilisé.
    doubleJumpTimer: 0,

    // Bouclier actif ou non.
    hasShield:       false,

    // Gestion du choc avec les oiseaux
    // incapacité de mouvement (nombre de frames)
    stunTimer: 0,
    // choc vers le bas
    knockbackVx: 0,

    // animation

    // Frame d’animation du panda.
    frame:      0,

    // Compteur pour changer de frame.
    frameTick:  0,

    // Indique un état de rebond.
    bouncing:   false,
  };
}

// Déclenche le double saut si le bonus est disponible.
function doDoubleJump() {
  if (!player.doubleJumpReady) return;

  // Applique une impulsion verticale vers le haut.
  player.vy = JUMP_FORCE * 2;

  // Consomme le double saut.
  player.doubleJumpReady = false;

  // Ajoute un effet visuel au point de saut.
  spawnParticles(player.x + player.w / 2, player.y + player.h, 'jump');
}

// ─── Platforms ────────────────────────────────────────────────────────────────

// Liste des plateformes présentes dans le monde.
let platforms = [];

// Types de plateformes disponibles.
// normal : stable
// moving : mobile
// breaking : fragile
// disappearing : disparaît progressivement
// spring : fait sauter plus haut
// trap : piège
const PLAT_TYPES = ['normal', 'moving', 'breaking', 'disappearing', 'spring', 'trap'];

// Calcule la largeur d’une plateforme selon la zone.
// Plus la zone augmente, plus les plateformes deviennent petites.
function platWidthForZone() {
  const base = 75 - (zone - 1) * 8;
  return Math.max(45, base) + rand(0, 30);
}

// Choisit le type d’une plateforme selon la zone actuelle.
// Chaque zone augmente la probabilité de plateformes plus difficiles.
function platTypeForZone() {
  const r = Math.random();

  // Zone 1 : principalement des plateformes normales.
  if (zone === 1) {
    if (r < 0.05) return 'spring';
    return 'normal';
  }

  // Zone 2 : introduction des plateformes mobiles.
  if (zone === 2) {
    if (r < 0.35) return 'moving';
    if (r < 0.42) return 'spring';
    return 'normal';
  }

  // Zone 3 : introduction des plateformes fragiles et disparaissantes.
  if (zone === 3) {
    if (r < 0.30) return 'moving';
    if (r < 0.50) return 'breaking';
    if (r < 0.56) return 'spring';
    if (r < 0.62) return 'disappearing';
    return 'normal';
  }

  // Zone 4 : difficulté plus élevée avec apparition des pièges.
  if (zone === 4) {
    if (r < 0.20) return 'moving';
    if (r < 0.38) return 'breaking';
    if (r < 0.52) return 'disappearing';
    if (r < 0.57) return 'spring';
    if (r < 0.63) return 'trap';
    return 'normal';
  }

  // zone 5+
  // Zone infinie : mélange plus difficile de tous les types.
  if (r < 0.18) return 'moving';
  if (r < 0.34) return 'breaking';
  if (r < 0.48) return 'disappearing';
  if (r < 0.56) return 'trap';
  if (r < 0.60) return 'spring';
  return 'normal';
}

// Crée une plateforme à une hauteur donnée.
function makePlatform(y) {
  const type = platTypeForZone();
  const w    = platWidthForZone();

  return {
    // Position horizontale aléatoire.
    x:       rand(0, W - w),

    // Position verticale dans le monde.
    y,

    // Dimensions.
    w,
    h:       14,

    // Type de plateforme.
    type,

    // Vitesse horizontale uniquement pour les plateformes mobiles.
    vx:      type === 'moving' ? (Math.random() < 0.5 ? 1.8 : -1.8) : 0,

    // Indique si une plateforme fragile est cassée.
    broken:  false,

    // Nombre de contacts avant cassure pour les plateformes breaking.
    cracks:  type === 'breaking' ? 1 : 0,  // 2 hits before break

    // Transparence utilisée par les plateformes disparaissantes.
    alpha:   1,

    // Indique si la plateforme commence à disparaître.
    fadeOut: false,
  };
}

// Génère les plateformes initiales au début d’une partie.
function initPlatforms() {
  platforms = [];

  // Solid starting platform
  // Plateforme de départ plus large pour permettre au joueur de commencer facilement.
  platforms.push({ x: W / 2 - 60, y: H - 60, w: 120, h: 14, type: 'normal',
                   vx: 0, broken: false, cracks: 0, alpha: 1, fadeOut: false });

  // Fill screen
  // Remplit l’écran avec des plateformes déjà disponibles au-dessus du joueur.
  let y = H - 60 - PLAT_GAP_MIN;
  while (y > -50) {
    platforms.push(makePlatform(y));
    y -= rand(PLAT_GAP_MIN, PLAT_GAP_MAX);
  }
}

// ─── Bonuses ──────────────────────────────────────────────────────────────────

// Liste des bonus visibles dans le monde.
let bonuses = [];

// Types de bonus disponibles.
const BONUS_TYPES = ['jetpack', 'magnet', 'doubleJump', 'shield'];

// Peut faire apparaître un bonus près d’une plateforme.
// La probabilité est faible pour éviter de surcharger le jeu.
function maybeSpawnBonus(px, py) {
  if (Math.random() > 0.06) return;

  bonuses.push({
    // Position proche de la plateforme.
    x:    px + rand(-20, 20),
    y:    py - 35,

    // Taille de la zone de collision du bonus.
    w:    28,
    h:    28,

    // Type choisi aléatoirement.
    type: BONUS_TYPES[Math.floor(Math.random() * BONUS_TYPES.length)],
  });
}

// ─── Obstacles (birds) ────────────────────────────────────────────────────────

// Liste des oiseaux actuellement présents.
let birds = [];

// Peut faire apparaître un oiseau.
// Plus la zone est avancée, plus la probabilité augmente.
function maybeSpawnBird() {
  if (Math.random() > 0.01 * Math.min(zone, 5)) return;

  // L’oiseau peut venir de gauche ou de droite.
  const fromLeft = Math.random() < 0.5;

  // Sa vitesse augmente avec la zone.
  const speed = 2.5 + zone * 0.4;

  birds.push({
    // Position de départ hors écran.
    x:    fromLeft ? -60 : W + 60,

    // Position verticale relative à la caméra actuelle.
    y:    cameraY + rand(40, H * 0.65),

    // Taille approximative de collision.
    w:    44,
    h:    26,

    // Direction et vitesse.
    vx:   fromLeft ? speed : -speed,

    // Compteur utilisé pour animer les ailes.
    tick: 0,
  });
}

// ─── Particles ────────────────────────────────────────────────────────────────

// Liste des particules visuelles.
// Elles servent aux effets de saut, bonus, casse, bouclier, etc.
let particles = [];

// Crée un petit groupe de particules à une position donnée.
function spawnParticles(x, y, type) {
  // Couleurs utilisées selon le type d’effet.
  const palettes = {
    jump:    ['#a8e6cf', '#dcedc1', '#ffffff'],
    break:   ['#ff8c42', '#ff3c38', '#ffd166'],
    collect: ['#ffd166', '#06d6a0', '#118ab2'],
    shield:  ['#118ab2', '#06d6a0', '#73d2de'],
    trap:    ['#ef476f', '#ffd166', '#ff6b6b'],
    spring:  ['#ffd166', '#ffe066', '#ffffff'],
  };

  const cols = palettes[type] || palettes.jump;

  // Crée plusieurs particules avec des vitesses légèrement différentes.
  for (let i = 0; i < 7; i++) {
    particles.push({
      x, y,
      vx:    (Math.random() - 0.5) * 5,
      vy:    (Math.random() - 0.5) * 5 - 2,
      r:     2 + Math.random() * 3,
      color: cols[Math.floor(Math.random() * cols.length)],
      life:  25 + Math.random() * 20,
      max:   45,
    });
  }
}

// ─── Zone thresholds ──────────────────────────────────────────────────────────

// Scores nécessaires pour changer de zone.
const ZONE_SCORES = [0, 2000, 5000, 9000, 15000];

// Noms affichés pour chaque zone.
const ZONE_NAMES  = ['Bambou', 'Nuages', 'Étoiles', 'Espace', 'Infini'];

// Convertit un score en numéro de zone.
function scoreToZone(s) {
  // On parcourt les seuils depuis le plus élevé.
  for (let i = ZONE_SCORES.length - 1; i >= 0; i--) {
    if (s >= ZONE_SCORES[i]) return i + 1;
  }

  // Par défaut, le jeu commence en zone 1.
  return 1;
}

// Zone background configs
// Couleurs de fond associées à chaque zone.
// const ZONE_BG = [
//   { top: '#87ceeb', bot: '#b5e8a0' },  // 1 Bambou
//   { top: '#b0c8e8', bot: '#e8f4fd' },  // 2 Nuages
//   { top: '#1a1a5e', bot: '#3a3a8e' },  // 3 Étoiles
//   { top: '#000015', bot: '#000035' },  // 4 Espace
//   { top: '#0d0015', bot: '#1a0030' },  // 5 Infini
// ];

const ZONE_BG = [
  { top: '#87ceeb', bot: '#b5e8a0', img: 'assets/level1.png' },   // 1 Bambou
  { top: '#b0c8e8', bot: '#e8f4fd', img: 'assets/level2.png' },   // 2 Nuages
  { top: '#1a1a5e', bot: '#3a3a8e', img: 'assets/level3.png' },  // 3 Étoiles
  { top: '#000015', bot: '#000035', img: 'assets/level4.png' },   // 4 Espace
  { top: '#0d0015', bot: '#1a0030', img: 'assets/level5.png' },   // 5 Infini
];
// préchargement d'image
const bgImages = ZONE_BG.map(bg => {
  const img = new Image();

    img.onload = () => {
      console.log('Image chargée :', bg.img);
    };

    img.onerror = () => {
      console.error('Image non trouvée :', bg.img);
    };

  img.src = bg.img;
  return img;
});
// ─── Helpers ─────────────────────────────────────────────────────────────────

// Renvoie un nombre aléatoire entre min et max.
function rand(min, max) { return min + Math.random() * (max - min); }

// Dessine un rectangle aux coins arrondis.
// Cette fonction prépare seulement le tracé ; le remplissage ou le contour se fait ensuite.
function roundRect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ─── Start / reset ────────────────────────────────────────────────────────────

// Démarre une nouvelle partie.
// Toutes les listes et variables importantes sont réinitialisées.
function startGame() {
  score     = 0;
  lives     = 3;
  cameraY   = 0;
  zone      = 1;
  windForce = 0;
  windTimer = 0;
  particles = [];
  bonuses   = [];
  birds     = [];

  // Replace le panda à son état initial.
  resetPlayer();

  // Génère les plateformes de départ.
  initPlatforms();

  // Passe le jeu en mode partie active.
  state = 'playing';
}

// ─── Update ───────────────────────────────────────────────────────────────────

// Met à jour toute la logique du jeu pour une frame.
// Cette fonction est appelée à chaque image pendant l’état playing.
function update() {
  // Met à jour la zone en fonction du score.
  zone = scoreToZone(score);

  // Gravity (reduced in zone 4+)
  // La gravité est réduite dans l’espace pour donner une sensation de flottement.
  let gravity = GRAVITY;
  if (zone >= 4) gravity *= 0.55;

  // Jetpack overrides gravity
  // Si le jetpack est actif, il réduit fortement la gravité et pousse le joueur vers le haut.
  if (player.hasJetpack) {
    gravity = GRAVITY * 0.25;
    player.vy -= 0.6;
    player.jetpackTimer--;

    // Quand le timer arrive à zéro, le jetpack s’arrête.
    if (player.jetpackTimer <= 0) { player.hasJetpack = false; }
  }

  // Magnet timer
  // Réduit la durée restante du bonus aimant.
  if (player.hasMagnet) {
    player.magnetTimer--;
    if (player.magnetTimer <= 0) { player.hasMagnet = false; }
  }

  // Double-jump timer
  // Le double saut n’est disponible que pendant une durée limitée.
  if (player.doubleJumpTimer > 0) {
    player.doubleJumpTimer--;
    if (player.doubleJumpTimer <= 0) player.doubleJumpReady = false;
  }

  // Horizontal input
  // Lecture des contrôles clavier et tactile.
  let dx = 0;

  if (player.stunTimer > 0) {
    player.stunTimer--;

    // Pendant le stun, le joueur ne contrôle plus le panda.
    // Le panda garde une vitesse imposée par le choc.
    player.vx = player.knockbackVx;

    // Le knockback diminue progressivement.
    player.knockbackVx *= 0.92;
  } else {
    if (keys['ArrowLeft']  || keys['KeyA']) dx = -1;
    if (keys['ArrowRight'] || keys['KeyD']) dx =  1;
    if (touchDir !== 0) dx = touchDir;

    if (dx !== 0) player.facingRight = dx > 0;

    player.vx = dx * MOVE_SPEED;
  }

  // Wind in zone 3+
  // À partir de la zone 3, le vent ajoute une force latérale temporaire.
  if (zone >= 3) {
    windTimer--;

    // Quand le timer expire, une nouvelle force de vent est calculée.
    if (windTimer <= 0) {
      windForce = (Math.random() - 0.5) * 1.5 * (zone - 2);
      windTimer = rand(60, 180);
    }

    // Le vent s’ajoute à la vitesse horizontale du joueur.
    player.vx += windForce;
  }

  // Physics
  // Applique la gravité et met à jour la position du joueur.
  player.vy += gravity;

  // Limite la vitesse de chute maximale pour éviter une chute trop rapide.
  player.vy  = Math.min(player.vy, 20);  // terminal velocity

  // Met à jour la position du panda.
  player.x  += player.vx;
  player.y  += player.vy;

  // Wrap horizontally
  // Si le panda sort d’un côté de l’écran, il réapparaît de l’autre côté.
  if (player.x + player.w < 0) player.x = W;
  if (player.x > W)            player.x = -player.w;

  // Camera: follow upward only
  // La caméra ne suit le panda que lorsqu’il monte suffisamment haut dans l’écran.
  const screenY = player.y - cameraY;
  if (screenY < H * 0.38) {
    cameraY -= H * 0.38 - screenY;

    // Le score correspond à la hauteur maximale atteinte.
    score = Math.max(score, Math.floor(-cameraY / 8));

    // Met à jour le meilleur score de la session.
    highScore = Math.max(highScore, score);
  }

  // ── Platform collisions ───────────────────────────────────────────────────

  // Variable indiquant si le joueur vient d’atterrir sur une plateforme.
  let landed = false;

  // Parcours des plateformes à l’envers pour pouvoir supprimer des éléments avec splice().
  for (let i = platforms.length - 1; i >= 0; i--) {
    const p = platforms[i];

    // Move moving platforms
    // Les plateformes mobiles se déplacent horizontalement et rebondissent sur les bords.
    if (p.type === 'moving') {
      p.x += p.vx;
      if (p.x <= 0 || p.x + p.w >= W) p.vx *= -1;
    }

    // Fade disappearing
    // Les plateformes disparaissantes perdent progressivement leur opacité.
    if (p.fadeOut) {
      p.alpha -= 0.04;
      if (p.alpha <= 0) { platforms.splice(i, 1); continue; }
    }

    // Remove broken
    // Supprime les plateformes cassées.
    if (p.broken) { platforms.splice(i, 1); continue; }

    // Remove far below
    // Supprime les plateformes trop loin sous l’écran pour économiser des ressources.
    if (p.y - cameraY > H + 80) { platforms.splice(i, 1); continue; }

    // Collision: only when falling, only top surface
    // Le joueur ne rebondit que lorsqu’il descend et touche le dessus d’une plateforme.
    if (player.vy > 0 && p.alpha > 0.05) {
      // Position du bas du joueur à la frame précédente.
      const prevBottom = player.y + player.h - player.vy;

      // Position actuelle du bas du joueur.
      const curBottom  = player.y + player.h;

      // Test de chevauchement horizontal et de contact vertical par le dessus.
      if (
        player.x + player.w > p.x + 4 &&
        player.x < p.x + p.w - 4 &&
        prevBottom <= p.y + 2 &&
        curBottom  >= p.y
      ) {
        if (p.type === 'trap') {
          // Trap bounces player down hard
          // Une plateforme piège renvoie le joueur vers le bas.
          player.vy = 14;
          spawnParticles(player.x + player.w / 2, p.y, 'trap');
        } else {
          // Replace le joueur exactement au-dessus de la plateforme.
          player.y  = p.y - player.h;

          if (keys[‘ArrowDown’]) {
            // Flèche bas : le panda reste posé sans rebondir.
            player.vy = 0;
          } else {
            // Le ressort propulse plus haut qu’une plateforme normale.
            player.vy = p.type === ‘spring’ ? JUMP_FORCE * 1.75 : JUMP_FORCE;

            landed = true;

            // Reset double jump
            // Si le bonus double saut est actif, il redevient disponible après un atterrissage.
            if (player.doubleJumpTimer > 0) { player.doubleJumpReady = true; }

            // Effet visuel de rebond.
            spawnParticles(player.x + player.w / 2, p.y, p.type === ‘spring’ ? ‘spring’ : ‘jump’);

            // Gestion des plateformes fragiles.
            if (p.type === ‘breaking’) {
              p.cracks--;
              if (p.cracks <= 0) p.broken = true;
              spawnParticles(p.x + p.w / 2, p.y, ‘break’);
            }

            // Gestion des plateformes qui disparaissent.
            if (p.type === ‘disappearing’) {
              p.fadeOut = true;
            }
          }
        }
      }
    }
  }

  // Cette ligne évite un avertissement éventuel si landed n’est pas exploité ailleurs.
  void landed;

  // ── Generate new platforms ─────────────────────────────────────────────────

  // Trouve la plateforme la plus haute actuellement générée.
  const topmost = Math.min(...platforms.map(p => p.y), 0);

  // Si la caméra approche du haut des plateformes existantes,
  // on en génère une nouvelle plus haut.
  if (topmost > cameraY - 60) {
    const gap = rand(PLAT_GAP_MIN + (zone - 1) * 4, PLAT_GAP_MAX + (zone - 1) * 4);
    const p = makePlatform(topmost - gap);
    platforms.push(p);

    // Peut faire apparaître un bonus près de cette nouvelle plateforme.
    maybeSpawnBonus(p.x + p.w / 2, p.y);
  }

  // ── Bonus collection ──────────────────────────────────────────────────────

  // Si l’aimant est actif, les bonus proches sont attirés vers le panda.
  if (player.hasMagnet) {
    bonuses.forEach(b => {
      const bx = b.x + b.w / 2, by = b.y + b.h / 2;
      const px = player.x + player.w / 2, py = player.y + player.h / 2;
      const dist = Math.hypot(bx - px, by - py);

      // Rayon d’attraction de l’aimant.
      if (dist < 160) {
        b.x += (px - bx) / dist * 4;
        b.y += (py - by) / dist * 4;
      }
    });
  }

  // Vérifie la collecte ou la suppression des bonus.
  for (let i = bonuses.length - 1; i >= 0; i--) {
    const b = bonuses[i];

    // Supprime les bonus trop bas par rapport à la caméra.
    if (b.y - cameraY > H + 40) { bonuses.splice(i, 1); continue; }

    // Collision rectangle contre rectangle entre le panda et le bonus.
    if (
      player.x < b.x + b.w && player.x + player.w > b.x &&
      player.y < b.y + b.h && player.y + player.h > b.y
    ) {
      // Applique l’effet du bonus.
      applyBonus(b.type);

      // Effet visuel de collecte.
      spawnParticles(b.x + b.w / 2, b.y + b.h / 2, 'collect');

      // Supprime le bonus collecté.
      bonuses.splice(i, 1);
    }
  }

  // ── Birds ─────────────────────────────────────────────────────────────────

  // Peut faire apparaître un nouvel oiseau.
  maybeSpawnBird();

  // Met à jour les oiseaux existants.
  for (let i = birds.length - 1; i >= 0; i--) {
    const b = birds[i];

    // Déplacement horizontal de l’oiseau.
    b.x += b.vx;

    // Compteur d’animation des ailes.
    b.tick++;

    // Supprime les oiseaux sortis de l’écran.
    if (b.x < -80 || b.x > W + 80) { birds.splice(i, 1); continue; }

    // Collision
    // Test de collision entre le panda et l’oiseau.
    // Les marges de 6 pixels rendent la collision un peu moins punitive.
    if (
      player.x + 6 < b.x + b.w - 6 && player.x + player.w - 6 > b.x + 6 &&
      player.y + 6 < b.y + b.h - 6 && player.y + player.h - 6 > b.y + 6
    ) {
      if (player.hasShield) {
        // Le bouclier absorbe le choc et détruit l’oiseau.
        player.hasShield = false;
        spawnParticles(b.x + b.w / 2, b.y, 'shield');
        birds.splice(i, 1);
      } else {
        // Sans bouclier, l’oiseau étourdit le panda temporairement.
        player.stunTimer = 10;

        // Le panda est projeté dans le sens de déplacement de l’oiseau.
        player.knockbackVx = b.vx * 4;

        // Le panda est poussé vers le bas.
        // Valeur positive = vers le bas dans un canvas.
        player.vy = 9;

        spawnParticles(b.x + b.w / 2, b.y, 'trap');
      }
    }
  }

  // ── Particles ─────────────────────────────────────────────────────────────

  // Met à jour les particules visuelles.
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];

    // Déplacement de la particule.
    p.x += p.vx;
    p.y += p.vy;

    // Petite gravité appliquée aux particules.
    p.vy += 0.12;

    // Réduit leur durée de vie.
    p.life--;

    // Supprime les particules mortes.
    if (p.life <= 0) particles.splice(i, 1);
  }

  // ── Fall death ────────────────────────────────────────────────────────────

  // Si le panda tombe sous l’écran, la partie est perdue.
  if (player.y - cameraY > H + 60) {
    if (player.hasShield) {
      // Le bouclier sauve le joueur une fois.
      player.hasShield = false;
      player.y = cameraY + H * 0.55;
      player.vy = JUMP_FORCE;
      spawnParticles(player.x + player.w / 2, player.y, 'shield');
    } else {
      // Sans bouclier, on retire une vie puis on réapparaît
      // tant qu'il reste des vies.
      lives--;

      if (lives > 0) {
        // Réapparition dans une zone visible avec une impulsion vers le haut.
        player.x = W / 2 - player.w / 2;
        player.y = cameraY + H * 0.6;
        player.vx = 0;
        player.vy = JUMP_FORCE;

        // Supprime les effets négatifs de collision à la reprise.
        player.stunTimer = 0;
        player.knockbackVx = 0;

        // Perd les power-ups actifs au moment de la chute.
        player.hasJetpack      = false;
        player.jetpackTimer    = 0;
        player.hasMagnet       = false;
        player.magnetTimer     = 0;
        player.doubleJumpReady = false;
        player.doubleJumpTimer = 0;
        player.hasShield       = false;

        spawnParticles(player.x + player.w / 2, player.y + player.h / 2, 'shield');
      } else {
        // Plus de vie : fin de partie.
        state = 'gameover';
      }
    }
  }

  // ── Player animation ──────────────────────────────────────────────────────

  // Met à jour les variables d’animation du panda.
  player.frameTick++;
  if (player.frameTick > 7) { player.frame = (player.frame + 1) % 4; player.frameTick = 0; }
}

// Applique l’effet d’un bonus selon son type.
function applyBonus(type) {
  switch (type) {
    case 'jetpack':
      // Active le jetpack pendant une durée fixe.
      player.hasJetpack   = true;
      player.jetpackTimer = 60;
      break;

    case 'magnet':
      // Active l’aimant pendant une durée fixe.
      player.hasMagnet   = true;
      player.magnetTimer = 300;
      break;

    case 'doubleJump':
      // Rend le double saut disponible pendant une durée fixe.
      player.doubleJumpReady = true;
      player.doubleJumpTimer = 600;
      break;

    case 'shield':
      // Active un bouclier qui protège une fois.
      player.hasShield = true;
      break;
  }
}

// ─── Draw ─────────────────────────────────────────────────────────────────────

// Dessine le fond selon la zone actuelle.
function drawBg() {
  // Récupère la configuration de couleur correspondant à la zone.
  const zi  = Math.min(zone - 1, ZONE_BG.length - 1);
  const bg  = ZONE_BG[zi];

  // Fond de secours : dégradé coloré.
  // Il s’affiche si l’image n’est pas encore chargée.
  const grd = ctx.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, bg.top);
  grd.addColorStop(1, bg.bot);
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);

  // Image de fond de la zone.
  const img = bgImages[zi];

  if (img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, 0, 0, W, H);
  }

  // Stars in zone 3+
  // À partir de la zone 3, le fond affiche des étoiles.
  if (zone >= 3) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 60; i++) {
      // Positions pseudo-aléatoires mais déterministes des étoiles.
      const sx = (i * 139 + 17)  % W;
      const sy = (i * 233 + 41)  % H;
      const r  = i % 5 === 0 ? 1.8 : 1;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Clouds in zone 1-2
  // Dans les deux premières zones, le fond affiche des nuages.
  if (zone <= 2) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 4; i++) {
      // Les nuages bougent lentement en fonction de cameraY.
      const cx = ((i * 127 - cameraY * 0.12) % (W + 120) + W + 120) % (W + 120) - 60;
      const cy = ((i * 89  - cameraY * 0.07) % (H + 80)  + H + 80)  % (H + 80);
      drawCloud(cx, cy);
    }
  }

  // Bamboo in zone 1
  // En zone 1, ajoute des bambous en arrière-plan.
  if (zone === 1) {
    for (let i = 0; i < 5; i++) {
      const bx = (i * 83 + 20) % W;
      const by = H - 20 + cameraY % 160;
      drawBamboo(bx, by);
    }
  }
}

// Dessine un nuage composé de plusieurs cercles.
function drawCloud(cx, cy) {
  ctx.beginPath();
  ctx.arc(cx,      cy,      26, 0, Math.PI * 2);
  ctx.arc(cx + 22, cy - 12, 20, 0, Math.PI * 2);
  ctx.arc(cx + 44, cy,      26, 0, Math.PI * 2);
  ctx.arc(cx + 22, cy + 10, 18, 0, Math.PI * 2);
  ctx.fill();
}

// Dessine un bambou stylisé en arrière-plan.
function drawBamboo(x, y) {
  ctx.strokeStyle = 'rgba(60,130,40,0.35)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 200);
  ctx.stroke();

  // Petites branches ou segments du bambou.
  ctx.strokeStyle = 'rgba(60,130,40,0.2)';
  ctx.lineWidth = 1;
  for (let j = 0; j < 4; j++) {
    ctx.beginPath();
    ctx.moveTo(x, y - 40 * j - 20);
    ctx.lineTo(x, y - 40 * j - 50);
    ctx.stroke();
  }
}

// Platform colours
// Couleur principale de chaque type de plateforme.
const PLAT_COLOR = {
  normal:       '#5cb85c',
  moving:       '#3b9ecf',
  breaking:     '#e8943a',
  disappearing: '#9b59b6',
  spring:       '#f0c040',
  trap:         '#e74c3c',
};

// Dessine une plateforme.
function drawPlatform(p) {
  // Convertit la position monde en position écran.
  const sy = p.y - cameraY;

  // Ne dessine pas les plateformes hors écran.
  if (sy > H + 20 || sy < -30) return;

  ctx.save();

  // Applique la transparence de la plateforme.
  ctx.globalAlpha = p.alpha;

  // Shadow
  // Ombre sous la plateforme pour donner du relief.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  roundRect(p.x + 3, sy + 6, p.w, p.h, 6);
  ctx.fill();

  // Body
  // Corps principal de la plateforme.
  ctx.fillStyle = PLAT_COLOR[p.type] || PLAT_COLOR.normal;

  // Darken breaking platforms that are about to break
  // Les plateformes fragiles deviennent rouges quand elles sont proches de casser.
  if (p.type === 'breaking' && p.cracks <= 1) ctx.fillStyle = '#c0392b';

  roundRect(p.x, sy, p.w, p.h, 6);
  ctx.fill();

  // Shine
  // Reflet léger sur le dessus.
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundRect(p.x + 5, sy + 2, p.w - 10, 4, 2);
  ctx.fill();

  // Spring bump
  // Dessine le ressort sur les plateformes spring.
  if (p.type === 'spring') {
    ctx.fillStyle = '#e0a800';
    roundRect(p.x + p.w / 2 - 6, sy - 9, 12, 10, 3);
    ctx.fill();
    ctx.fillStyle = '#ffd600';
    roundRect(p.x + p.w / 2 - 8, sy - 14, 16, 7, 3);
    ctx.fill();
  }

  // Cracks on breaking
  // Dessine des fissures si la plateforme fragile est presque cassée.
  if (p.type === 'breaking' && p.cracks <= 1) {
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p.x + p.w * 0.3, sy + 1);
    ctx.lineTo(p.x + p.w * 0.5, sy + p.h - 1);
    ctx.moveTo(p.x + p.w * 0.65, sy + 1);
    ctx.lineTo(p.x + p.w * 0.45, sy + p.h - 1);
    ctx.stroke();
  }

  // X on trap
  // Dessine une croix sur les plateformes pièges.
  if (p.type === 'trap') {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x + 8, sy + 2);
    ctx.lineTo(p.x + p.w - 8, sy + p.h - 2);
    ctx.moveTo(p.x + p.w - 8, sy + 2);
    ctx.lineTo(p.x + 8, sy + p.h - 2);
    ctx.stroke();
  }

  ctx.restore();
}

// Dessine le panda.
function drawPanda(px, py) {
  // Convertit la position verticale monde en position écran.
  const sy = py - cameraY;
  ctx.save();

  // Centre du panda.
  const cx = px + player.w / 2;
  const cy = sy + player.h / 2;

  // Flip if facing left
  // Retourne le dessin horizontalement si le panda regarde vers la gauche.
  if (!player.facingRight) {
    ctx.translate(cx * 2, 0);
    ctx.scale(-1, 1);
  }

  // Jetpack
  // Dessine le jetpack et sa flamme si le bonus est actif.
  if (player.hasJetpack) {
    ctx.fillStyle = '#e74c3c';
    roundRect(cx + 14, sy + 4, 14, 28, 3);
    ctx.fill();
    ctx.fillStyle = '#c0392b';
    roundRect(cx + 16, sy + 7, 10, 22, 2);
    ctx.fill();

    // Flame
    // Flamme animée du jetpack.
    const flicker = Math.sin(Date.now() * 0.025) * 4;
    const grd = ctx.createRadialGradient(cx + 21, sy + 36, 0, cx + 21, sy + 36, 12);
    grd.addColorStop(0, '#fff176');
    grd.addColorStop(0.4, '#ff9800');
    grd.addColorStop(1, 'rgba(244,67,54,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.ellipse(cx + 21, sy + 36 + flicker / 2, 7, 12 + flicker, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shield aura
  // Dessine un cercle protecteur autour du panda si le bouclier est actif.
  if (player.hasShield) {
    const t = Date.now() * 0.003;
    ctx.strokeStyle = `hsla(${200 + Math.sin(t) * 20}, 80%, 65%, 0.75)`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Body (white belly)
  // Ventre du panda.
  ctx.fillStyle = '#f0f0f0';
  ctx.beginPath();
  ctx.ellipse(cx, sy + 30, 13, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Head
  // Tête du panda.
  ctx.fillStyle = '#f8f8f8';
  ctx.beginPath();
  ctx.arc(cx, sy + 14, 16, 0, Math.PI * 2);
  ctx.fill();

  // Ears (black)
  // Oreilles noires.
  ctx.fillStyle = '#2c2c2c';
  ctx.beginPath(); ctx.arc(cx - 11, sy + 3, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 11, sy + 3, 6.5, 0, Math.PI * 2); ctx.fill();

  // Inner ears (pink)
  // Intérieur des oreilles.
  ctx.fillStyle = '#f48fb1';
  ctx.beginPath(); ctx.arc(cx - 11, sy + 3, 3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 11, sy + 3, 3, 0, Math.PI * 2); ctx.fill();

  // Eye patches
  // Taches noires autour des yeux.
  ctx.fillStyle = '#2c2c2c';
  ctx.beginPath(); ctx.ellipse(cx - 6,  sy + 11, 5.5, 5, -0.25, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 6,  sy + 11, 5.5, 5,  0.25, 0, Math.PI * 2); ctx.fill();

  // Eyes (white)
  // Blanc des yeux.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(cx - 5.5, sy + 11, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 5.5, sy + 11, 3.2, 0, Math.PI * 2); ctx.fill();

  // Pupils
  // Pupilles.
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(cx - 4.5, sy + 11.5, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 6.5, sy + 11.5, 1.6, 0, Math.PI * 2); ctx.fill();

  // Shine in eyes
  // Reflet dans les yeux.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(cx - 3.5, sy + 10.5, 0.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 7.5, sy + 10.5, 0.8, 0, Math.PI * 2); ctx.fill();

  // Nose
  // Nez du panda.
  ctx.fillStyle = '#f48fb1';
  ctx.beginPath(); ctx.arc(cx, sy + 18, 2.5, 0, Math.PI * 2); ctx.fill();

  // Smile
  // Sourire.
  ctx.strokeStyle = '#333';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, sy + 19, 4, 0.15, Math.PI - 0.15);
  ctx.stroke();

  // Blush
  // Joues roses.
  ctx.fillStyle = 'rgba(255,150,150,0.35)';
  ctx.beginPath(); ctx.ellipse(cx - 11, sy + 17, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 11, sy + 17, 5, 3, 0, 0, Math.PI * 2); ctx.fill();

  // Legs (bounce animation)
  // Petites jambes animées avec un mouvement sinusoïdal.
  const legOff = Math.sin(Date.now() * 0.01) * 2;
  ctx.fillStyle = '#2c2c2c';
  ctx.beginPath(); ctx.ellipse(cx - 7, sy + 38 + legOff, 5, 4, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 7, sy + 38 - legOff, 5, 4,  0.3, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
}

// Dessine un bonus.
function drawBonus(b) {
  // Convertit la position monde en position écran.
  const sy = b.y - cameraY;

  // Ne dessine pas les bonus hors écran.
  if (sy > H + 10 || sy < -40) return;

  ctx.save();

  // Animation de flottement vertical du bonus.
  const t = Date.now() * 0.003;
  const bob = Math.sin(t + b.x) * 4;

  // Glow
  // Halo coloré autour du bonus.
  const glowColors = { jetpack: '#ff5722', magnet: '#9c27b0', doubleJump: '#00bcd4', shield: '#1976d2' };
  const grd = ctx.createRadialGradient(b.x + b.w / 2, sy + b.h / 2 + bob, 2,
                                        b.x + b.w / 2, sy + b.h / 2 + bob, 22);
  grd.addColorStop(0, glowColors[b.type] || '#ffd700');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grd;
  ctx.beginPath();
  ctx.arc(b.x + b.w / 2, sy + b.h / 2 + bob, 22, 0, Math.PI * 2);
  ctx.fill();

  // Icon
  // Icône correspondant au type de bonus.
  const icons = { jetpack: '🚀', magnet: '🧲', doubleJump: '✌️', shield: '🛡️' };
  ctx.font = '20px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(icons[b.type] || '⭐', b.x + b.w / 2, sy + b.h / 2 + bob);

  ctx.restore();
}

// Dessine un oiseau obstacle.
function drawBird(b) {
  // Convertit la position monde en position écran.
  const sy = b.y - cameraY;

  // Ne dessine pas les oiseaux hors écran.
  if (sy > H + 10 || sy < -50) return;

  ctx.save();

  // Mouvement de battement des ailes.
  const flap = Math.sin(b.tick * 0.18) * 7;

  // Détermine si l’oiseau va vers la droite.
  const facing = b.vx > 0;

  // Place l’origine du dessin au centre de l’oiseau.
  ctx.translate(b.x + b.w / 2, sy + b.h / 2);

  // Retourne l’oiseau s’il vole vers la gauche.
  if (!facing) ctx.scale(-1, 1);

  // Body
  // Corps de l’oiseau.
  ctx.fillStyle = '#e67e22';
  ctx.beginPath();
  ctx.ellipse(0, 0, 18, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wing top
  // Aile supérieure.
  ctx.fillStyle = '#f39c12';
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  ctx.quadraticCurveTo(-8, -14 - flap, 4, -8 - flap);
  ctx.quadraticCurveTo(8, -4, -2, -2);
  ctx.fill();

  // Wing bottom
  // Aile inférieure.
  ctx.fillStyle = '#d35400';
  ctx.beginPath();
  ctx.moveTo(-10, 2);
  ctx.quadraticCurveTo(-8, 12 + flap, 4, 8 + flap);
  ctx.quadraticCurveTo(8, 4, -2, 2);
  ctx.fill();

  // Eye
  // Œil.
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(11, -3, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#111';
  ctx.beginPath(); ctx.arc(12, -3, 2, 0, Math.PI * 2); ctx.fill();

  // Beak
  // Bec.
  ctx.fillStyle = '#f1c40f';
  ctx.beginPath();
  ctx.moveTo(16, -2);
  ctx.lineTo(22,  0);
  ctx.lineTo(16,  4);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

// Dessine toutes les particules actives.
function drawParticles() {
  particles.forEach(p => {
    // Convertit la position monde en position écran.
    const sy = p.y - cameraY;

    ctx.save();

    // La particule devient progressivement transparente.
    ctx.globalAlpha = p.life / p.max;

    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, sy, p.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  });
}

// Dessine l’interface pendant la partie.
function drawHUD() {
  // Score box
  // Bloc du score en haut à gauche.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  roundRect(6, 6, 140, 80, 8);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px Arial';
  ctx.textAlign = 'left';
  ctx.fillText(`Score : ${score}`, 14, 27);

  ctx.font = '14px Arial';
  ctx.fillStyle = '#ffe082';
  ctx.fillText(`Meilleur : ${highScore}`, 14, 50);

  // Nombre de vies restantes.
  ctx.fillStyle = '#ffb3b3';
  ctx.fillText(`Vies : ${'❤️'.repeat(Math.max(0, lives))}`, 14, 73);

  // Zone box
  // Bloc de zone en haut à droite.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  roundRect(W - 125, 6, 119, 30, 8);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Arial';
  ctx.textAlign = 'right';
  ctx.fillText(`Zone ${zone} · ${ZONE_NAMES[zone - 1] || 'Infini'}`, W - 10, 26);

  // Active power-up bars
  // Barres affichant les bonus actuellement actifs.
  let barY = 44;
  const bars = [];

  if (player.hasJetpack)    bars.push({ label: '🚀', frac: player.jetpackTimer / 280 });
  if (player.hasMagnet)     bars.push({ label: '🧲', frac: player.magnetTimer / 420 });
  if (player.doubleJumpReady) bars.push({ label: '✌️', frac: player.doubleJumpTimer / 600 });
  if (player.hasShield)     bars.push({ label: '🛡️', frac: 1 });

  bars.forEach(bar => {
    // Fond de la barre.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    roundRect(W - 125, barY, 119, 20, 5);
    ctx.fill();

    // Remplissage proportionnel au temps restant.
    ctx.fillStyle = '#66bb6a';
    roundRect(W - 123, barY + 2, Math.max(4, 115 * bar.frac), 16, 4);
    ctx.fill();

    // Icône du bonus.
    ctx.font = '13px serif';
    ctx.textAlign = 'right';
    ctx.fillText(bar.label, W - 10, barY + 14);

    barY += 24;
  });

  // Wind indicator in zone 3+
  // Indique la direction du vent si elle est significative.
  if (zone >= 3 && Math.abs(windForce) > 0.2) {
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '13px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(windForce > 0 ? '💨→' : '←💨', W / 2, H - 10);
  }
}

// ─── Menu / Game-over screens ─────────────────────────────────────────────────

// Dessine l’écran d’accueil.
function drawMenu() {
  // Sky gradient
  // Fond du menu.
  const grd = ctx.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#5dade2');
  grd.addColorStop(1, '#abebc6');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);

  // Clouds
  // Nuages décoratifs.
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  drawCloud(30, 80); drawCloud(260, 110); drawCloud(150, 50);

  // Title shadow
  // Titre du jeu avec ombre.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('Sky Jump', W / 2, 155);
  ctx.fillStyle = '#2ecc71';
  ctx.fillText('Panda 🐼', W / 2, 202);
  ctx.restore();

  // Controls card
  // Carte explicative des contrôles et bonus.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(30, 230, W - 60, 185, 14);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px Arial';
  ctx.fillText('← → ou A/D  ·  le panda saute seul !', W / 2, 258);

  ctx.font = '14px Arial';
  ctx.fillStyle = '#ffe082';
  ctx.fillText('Bonus à attraper :', W / 2, 286);

  ctx.font = '18px serif';
  ctx.fillText('🚀 Jetpack    🧲 Aimant', W / 2, 312);
  ctx.fillText('✌️ Double saut    🛡️ Bouclier', W / 2, 340);

  ctx.font = '13px Arial';
  ctx.fillStyle = '#f1948a';
  ctx.fillText('Attention aux 🐦 oiseaux et plateformes piégées !', W / 2, 372);

  ctx.fillStyle = '#aed6f1';
  ctx.font = '12px Arial';
  ctx.fillText('5 zones · Bambou → Espace → Infini', W / 2, 396);

  // Start button
  // Bouton visuel de démarrage.
  ctx.fillStyle = '#27ae60';
  roundRect(W / 2 - 110, 440, 220, 54, 12);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px Arial';
  ctx.fillText('Jouer !', W / 2, 474);

  // Blink hint
  // Texte clignotant invitant à commencer.
  if (Math.floor(Date.now() / 550) % 2 === 0) {
    ctx.fillStyle = '#f9e79f';
    ctx.font = '13px Arial';
    ctx.fillText('Appuie sur ESPACE ou clique', W / 2, 524);
  }
}

// Dessine l’écran de fin.
function drawGameOver() {
  // Dim gameplay
  // Assombrit la dernière image du jeu.
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(0, 0, W, H);

  // Panel
  // Panneau central de game over.
  ctx.fillStyle = 'rgba(20,20,50,0.9)';
  roundRect(30, 130, W - 60, 310, 18);
  ctx.fill();

  ctx.strokeStyle = '#5dade2';
  ctx.lineWidth = 2;
  roundRect(30, 130, W - 60, 310, 18);
  ctx.stroke();

  // Titre Game Over.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e74c3c';
  ctx.font = 'bold 38px Arial';
  ctx.fillText('Game Over !', W / 2, 185);

  // Score final.
  ctx.fillStyle = '#ecf0f1';
  ctx.font = '24px Arial';
  ctx.fillText(`Score : ${score}`, W / 2, 228);

  // Affichage du record.
  if (score > 0 && score >= highScore) {
    ctx.fillStyle = '#f1c40f';
    ctx.font = 'bold 20px Arial';
    ctx.fillText('🏆 Nouveau record !', W / 2, 264);
  } else {
    ctx.fillStyle = '#95a5a6';
    ctx.font = '18px Arial';
    ctx.fillText(`Record : ${highScore}`, W / 2, 264);
  }

  // Zone atteinte.
  ctx.fillStyle = '#85c1e9';
  ctx.font = '16px Arial';
  ctx.fillText(`Zone atteinte : ${ZONE_NAMES[zone - 1] || 'Infini'}`, W / 2, 298);

  // Hauteur approximative atteinte.
  ctx.fillStyle = '#abebc6';
  ctx.font = '14px Arial';
  ctx.fillText(`Hauteur : ${score * 8} m`, W / 2, 326);

  // Retry button
  // Bouton visuel pour rejouer.
  ctx.fillStyle = '#27ae60';
  roundRect(W / 2 - 115, 368, 230, 56, 12);
  ctx.fill();

  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px Arial';
  ctx.fillText('Rejouer !  🐼', W / 2, 403);

  // Indication de redémarrage clignotante.
  if (Math.floor(Date.now() / 600) % 2 === 0) {
    ctx.fillStyle = '#f9e79f';
    ctx.font = '13px Arial';
    ctx.fillText('ESPACE · Entrée · Clic', W / 2, 448);
  }
}

// ─── Main loop ────────────────────────────────────────────────────────────────

// Boucle principale du jeu.
// Elle est appelée en continu par requestAnimationFrame().
function loop() {
  // Nettoie le canvas avant de redessiner la frame.
  ctx.clearRect(0, 0, W, H);

  if (state === 'menu') {
    // Écran d’accueil.
    drawMenu();
  } else if (state === 'playing') {
    // Partie en cours :
    // 1. mise à jour de la logique
    // 2. dessin des éléments dans l’ordre du fond vers l’avant-plan
    update();
    drawBg();
    drawParticles();
    platforms.forEach(drawPlatform);
    bonuses.forEach(drawBonus);
    birds.forEach(drawBird);
    drawPanda(player.x, player.y);
    drawHUD();
  } else {
    // gameover: show last game frame beneath overlay
    // Écran de fin :
    // on redessine le dernier état du jeu sous le panneau Game Over.
    drawBg();
    platforms.forEach(drawPlatform);
    drawPanda(player.x, player.y);
    drawGameOver();
  }

  // Demande au navigateur d’appeler loop() à la prochaine frame.
  requestAnimationFrame(loop);
}

// ─── Responsive scaling ───────────────────────────────────────────────────────

// Adapte visuellement la taille du canvas à la fenêtre,
// tout en gardant les coordonnées internes du jeu en 400 x 600.
function fitCanvas() {
  // Calcule le plus grand facteur d’échelle possible sans dépasser l’écran.
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);

  // Applique la taille CSS calculée.
  canvas.style.width  = `${W * scale}px`;
  canvas.style.height = `${H * scale}px`;
}

// Quand la fenêtre change de taille, on recalcule l’échelle.
window.addEventListener('resize', fitCanvas);

// Premier ajustement de taille au chargement.
fitCanvas();

// ─── Boot ─────────────────────────────────────────────────────────────────────

// Initialise le joueur pour que le menu puisse déjà dessiner correctement si nécessaire.
resetPlayer();

// Lance la boucle principale du jeu.
loop();