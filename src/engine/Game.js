// ============================================
// DASH — Main Game Class
// Orchestrates all systems
// ============================================

import * as THREE from 'three';
import { Clock } from './Clock.js';
import { InputManager } from './InputManager.js';
import { AudioManager } from './AudioManager.js';
import { Player, PlayerState } from '../player/Player.js';
import { WorldGenerator } from '../world/WorldGenerator.js';
import { EnvironmentFX } from '../vfx/EnvironmentFX.js';
import { ParticleSystem } from '../vfx/ParticleSystem.js';
import { ProgressionManager } from '../progression/ProgressionManager.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export const GameState = {
  LOADING: 'loading',
  MENU: 'menu',
  COUNTDOWN: 'countdown',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAME_OVER: 'game_over',
  SHOP: 'shop',
  ACHIEVEMENTS: 'achievements',
  SETTINGS: 'settings',
};

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = GameState.LOADING;
    
    // Score tracking
    this.score = 0;
    this.displayScore = 0;
    this.coins = 0;
    this.multiplier = 1;
    this.multiplierTimer = 0;
    this.consecutiveNearMisses = 0;
    
    // Camera shake
    this.cameraShake = 0;
    this.cameraShakeDecay = 5;
    
    // Beat tracking
    this.lastBeatIntensity = 0;
    this.beatIntensityDecay = 8;
    
    // Death sequence
    this._deathSequenceActive = false;
    this._deathTimer = 0;
    this._deathSlowMoScale = 1;
    
    // Milestones
    this._lastMilestone = 0;
    this._milestoneInterval = 250;
    
    // Near-miss toast timer
    this._nearMissToastTimer = 0;
    
    // Systems
    this.clock = new Clock();
    this.input = new InputManager();
    this.audio = new AudioManager();
    this.progression = new ProgressionManager();
    
    // Three.js
    this._initScene();
    this._initCamera();
    this._initLighting();
    this._initRenderer();
    
    // Game objects (created when game starts)
    this.player = null;
    this.world = null;
    this.environment = null;
    this.particles = null;
    
    // UI references
    this._cacheUI();
    
    // Bind
    this._update = this._update.bind(this);
    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
    
    // Achievement callback
    this.progression.onAchievementUnlocked = (achievement) => {
      this._showAchievementToast(achievement);
    };
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.5;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    
    // Post-processing
    this.composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);
    
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      1.8, 0.4, 0.7
    );
    this.composer.addPass(this.bloomPass);
    
    // Only enable on high/ultra quality
    const q = document.getElementById('setting-quality');
    if (q) {
      this.bloomPass.enabled = (q.value === 'high' || q.value === 'ultra');
    }
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0a1a);
  }

  _initCamera() {
    this.camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.1,
      500
    );
    
    // Camera position — close behind the player (action-camera style)
    this.cameraOffset = new THREE.Vector3(0, 2.8, -3.5);
    this.cameraLookOffset = new THREE.Vector3(0, 1, 15);
    this.camera.position.set(0, 2.8, -3.5);
    this.camera.lookAt(0, 1, 15);
  }

  _initLighting() {
    // Ambient — brighter, with a warm purple tint
    const ambient = new THREE.AmbientLight(0x3322aa, 1.2);
    this.scene.add(ambient);
    
    // Main directional light (bright moonlight)
    const dirLight = new THREE.DirectionalLight(0x88aaff, 1.0);
    dirLight.position.set(-5, 15, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.camera.near = 0.1;
    dirLight.shadow.camera.far = 50;
    dirLight.shadow.camera.left = -15;
    dirLight.shadow.camera.right = 15;
    dirLight.shadow.camera.top = 15;
    dirLight.shadow.camera.bottom = -15;
    this.scene.add(dirLight);
    this.dirLight = dirLight;
    
    // Hemisphere light — vibrant sky/ground colors
    const hemiLight = new THREE.HemisphereLight(0x4466ff, 0xff2d7b, 0.6);
    this.scene.add(hemiLight);
    
    // Track illumination light (cyan glow from ahead)
    const trackLight = new THREE.PointLight(0x00f5ff, 2, 30);
    trackLight.position.set(0, 3, 20);
    this.scene.add(trackLight);
  }

  _cacheUI() {
    this.ui = {
      // Screens
      loadingScreen: document.getElementById('loading-screen'),
      mainMenu: document.getElementById('main-menu'),
      hud: document.getElementById('hud'),
      pauseMenu: document.getElementById('pause-menu'),
      gameOver: document.getElementById('game-over'),
      shopScreen: document.getElementById('shop-screen'),
      achievementsScreen: document.getElementById('achievements-screen'),
      leaderboardScreen: document.getElementById('leaderboard-screen'),
      settingsScreen: document.getElementById('settings-screen'),
      countdownOverlay: document.getElementById('countdown-overlay'),
      
      // Loading
      loadingBar: document.getElementById('loading-bar'),
      loadingPercent: document.getElementById('loading-percent'),
      loadingTip: document.getElementById('loading-tip'),
      
      // Menu
      menuBestScore: document.getElementById('menu-best-score'),
      menuCoins: document.getElementById('menu-coins'),
      menuLevel: document.getElementById('menu-level'),
      
      // HUD
      hudScore: document.getElementById('hud-score'),
      hudCoins: document.getElementById('hud-coins'),
      hudMultiplier: document.getElementById('hud-multiplier'),
      hudDistance: document.getElementById('hud-distance'),
      hudPowerups: document.getElementById('hud-powerups'),
      beatIndicator: document.getElementById('beat-indicator'),
      
      // Game Over
      gameoverTitle: document.getElementById('gameover-title'),
      gameoverScore: document.getElementById('gameover-score'),
      gameoverDistance: document.getElementById('gameover-distance'),
      gameoverCoins: document.getElementById('gameover-coins'),
      gameoverBest: document.getElementById('gameover-best'),
      gameoverBestContainer: document.getElementById('gameover-best-container'),
      
      // Countdown
      countdownNumber: document.getElementById('countdown-number'),
      
      // Shop
      shopCoins: document.getElementById('shop-coins'),
      shopItems: document.getElementById('shop-items'),
      
      // Achievements
      achievementsList: document.getElementById('achievements-list'),
      
      // Leaderboard
      leaderboardList: document.getElementById('leaderboard-list'),
      
      // Toast
      achievementToast: document.getElementById('achievement-toast'),
      toastName: document.getElementById('toast-achievement-name'),
      
      // Death & feedback effects
      deathFlash: document.getElementById('death-flash'),
      screenVignette: document.getElementById('screen-vignette'),
      nearMissToast: document.getElementById('near-miss-toast'),
      nearMissCombo: document.getElementById('near-miss-combo'),
      milestoneBanner: document.getElementById('milestone-banner'),
      milestoneText: document.getElementById('milestone-text'),
      milestoneBonus: document.getElementById('milestone-bonus'),
    };
  }

  async init() {
    // Show loading progress
    this._setLoadingProgress(10, 'Initializing audio engine...');
    
    await this.audio.init();
    
    this._setLoadingProgress(30, 'Building the world...');
    
    // Create game objects
    this.environment = new EnvironmentFX(this.scene);
    this._setLoadingProgress(50, 'Spawning particles...');
    
    this.particles = new ParticleSystem(this.scene);
    this._setLoadingProgress(60, 'Preparing the grid...');
    
    this.world = new WorldGenerator(this.scene);
    this._setLoadingProgress(75, 'Generating music...');
    
    this.player = new Player(this.scene);
    this._setLoadingProgress(85, 'Almost there...');
    
    // Apply equipped character color
    const charColor = this.progression.getCharacterColor();
    if (charColor !== 'rainbow') {
      this.player.setColor(charColor);
    }
    
    this._setLoadingProgress(100, 'Ready to DASH!');
    
    // Setup button handlers
    this._setupUI();
    
    // Transition to menu after short delay
    await this._delay(800);
    this._showScreen('menu');
    this.state = GameState.MENU;
    
    // Start render loop
    this._update();
  }

  _setupUI() {
    // Menu buttons
    document.getElementById('btn-play').addEventListener('click', () => this._startGame());
    document.getElementById('btn-shop').addEventListener('click', () => this._openShop());
    document.getElementById('btn-achievements').addEventListener('click', () => this._openAchievements());
    const btnLb = document.getElementById('btn-leaderboard');
    if (btnLb) btnLb.addEventListener('click', () => this._openLeaderboard());
    document.getElementById('btn-settings').addEventListener('click', () => this._openSettings());
    
    // Pause buttons
    document.getElementById('btn-pause').addEventListener('click', () => this._togglePause());
    document.getElementById('btn-resume').addEventListener('click', () => this._togglePause());
    document.getElementById('btn-restart').addEventListener('click', () => {
      this._showScreen('hud');
      this._startGame();
    });
    document.getElementById('btn-quit').addEventListener('click', () => this._quitToMenu());
    
    // Game Over buttons
    document.getElementById('btn-retry').addEventListener('click', () => this._startGame());
    document.getElementById('btn-menu').addEventListener('click', () => this._quitToMenu());
    
    // Shop
    document.getElementById('btn-shop-back').addEventListener('click', () => this._showScreen('menu'));
    
    // Shop tabs
    document.querySelectorAll('.shop-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.shop-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this._renderShopItems(tab.dataset.tab);
      });
    });
    
    // Achievements & Leaderboard
    document.getElementById('btn-achievements-back').addEventListener('click', () => this._showScreen('menu'));
    const btnLbBack = document.getElementById('btn-leaderboard-back');
    if (btnLbBack) btnLbBack.addEventListener('click', () => this._showScreen('menu'));
    
    // Settings
    document.getElementById('btn-settings-back').addEventListener('click', () => {
      this.state === GameState.PLAYING ? this._showScreen('pause') : this._showScreen('menu');
    });
    
    // Settings controls
    document.getElementById('setting-music').addEventListener('input', (e) => {
      this.audio.setMusicVolume(e.target.value / 100);
    });
    
    document.getElementById('setting-sfx').addEventListener('input', (e) => {
      this.audio.setSFXVolume(e.target.value / 100);
    });
    
    const qty = document.getElementById('setting-quality');
    if (qty) {
      qty.addEventListener('change', (e) => {
        const q = e.target.value;
        if (this.bloomPass) {
          this.bloomPass.enabled = (q === 'high' || q === 'ultra');
        }
      });
    }
  }

  async _startGame() {
    await this.audio.resume();
    
    // Reset game state
    this.score = 0;
    this.displayScore = 0;
    this.coins = 0;
    this.multiplier = 1;
    this.consecutiveNearMisses = 0;
    this._deathSequenceActive = false;
    this._deathTimer = 0;
    this._deathSlowMoScale = 1;
    this._lastMilestone = 0;
    this._nearMissToastTimer = 0;
    this.clock.reset();
    this.clock.setTimeScale(1);
    
    this.player.reset();
    this.world.reset();
    
    // Apply character color
    const charColor = this.progression.getCharacterColor();
    if (charColor !== 'rainbow') {
      this.player.setColor(charColor);
    }
    
    // Generate and play music (cache it to avoid restart lag)
    if (!this.cachedTrack) {
      this.cachedTrack = this.audio.generateProceduralTrack(128, 300);
    }
    this.audio.playBuffer(this.cachedTrack, true);
    
    // Beat callback
    this.audio.onBeat = (count, intensity) => {
      this.lastBeatIntensity = intensity;
      this.particles.triggerBeatPulse(intensity);
      
      // Flash beat indicator
      if (this.ui.beatIndicator) {
        this.ui.beatIndicator.classList.add('beat');
        setTimeout(() => this.ui.beatIndicator.classList.remove('beat'), 150);
      }
    };
    
    this.input.enable();
    
    // Countdown
    this._showScreen('countdown');
    this.state = GameState.COUNTDOWN;
    
    for (let i = 3; i >= 1; i--) {
      this.ui.countdownNumber.textContent = i;
      this.ui.countdownNumber.style.animation = 'none';
      void this.ui.countdownNumber.offsetWidth; // Force reflow
      this.ui.countdownNumber.style.animation = 'countdownPulse 1s ease-out';
      await this._delay(1000);
    }
    
    this.ui.countdownNumber.textContent = 'GO!';
    this.ui.countdownNumber.style.animation = 'none';
    void this.ui.countdownNumber.offsetWidth;
    this.ui.countdownNumber.style.animation = 'countdownPulse 1s ease-out';
    await this._delay(600);
    
    this._showScreen('hud');
    this.state = GameState.PLAYING;
  }

  _update() {
    requestAnimationFrame(this._update);
    
    const dt = this.clock.update();
    
    switch (this.state) {
      case GameState.PLAYING:
        this._updatePlaying(dt);
        break;
      case GameState.MENU:
      case GameState.COUNTDOWN:
        this._updateMenu(dt);
        break;
      case GameState.PAUSED:
        break;
      case GameState.GAME_OVER:
        this._updateGameOver(dt);
        break;
    }
    
    // Always render
    if (this.composer && this.bloomPass && this.bloomPass.enabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  _updatePlaying(dt) {
    // Process input
    const actions = this.input.consumeActions();
    for (const action of actions) {
      if (action === 'pause') {
        this._togglePause();
        return;
      }
      const result = this.player.handleAction(action);
      if (result === 'jump') this.audio.playSFX('jump');
      if (result === 'slide') this.audio.playSFX('slide');
    }
    
    // Update audio analysis
    this.audio.update(dt);
    
    // Decay beat intensity
    this.lastBeatIntensity = Math.max(0, this.lastBeatIntensity - this.beatIntensityDecay * dt);
    
    // Update world (moves everything toward camera)
    const gameSpeed = this.world.update(dt, this.player.position, this.lastBeatIntensity);
    
    // Update player
    this.player.update(dt, gameSpeed);
    
    // Check collisions
    const collision = this.world.checkCollisions(this.player.collider, this.player.position);
    
    if (collision.hitObstacle) {
      const died = this.player.hit();
      if (died) {
        this._onDeath();
        return;
      } else {
        // Shield absorbed hit — dramatic feedback
        this.audio.playSFX('hit');
        this.cameraShake = 0.5;
        this.consecutiveNearMisses = 0;
        this.multiplier = 1;
        
        // Screen vignette flash
        if (this.ui.screenVignette) {
          this.ui.screenVignette.classList.remove('active');
          void this.ui.screenVignette.offsetWidth;
          this.ui.screenVignette.classList.add('active');
        }
        
        // Shield break particles
        this.particles.triggerBurst(this.player.position.clone(), 0x4d7bff);
      }
    }
    
    // Near-miss detection
    if (collision.nearMiss && !collision.hitObstacle) {
      this.consecutiveNearMisses++;
      const bonus = 50 * this.consecutiveNearMisses;
      this.score += bonus;
      
      this.audio.playSFX('nearmiss');
      this.cameraShake = 0.08;
      
      // Show near-miss toast
      if (this.ui.nearMissToast) {
        this.ui.nearMissCombo.textContent = `×${this.consecutiveNearMisses}`;
        this.ui.nearMissToast.classList.remove('show');
        void this.ui.nearMissToast.offsetWidth;
        this.ui.nearMissToast.classList.add('show');
        this._nearMissToastTimer = 0.8;
      }
    }
    
    if (collision.coinsCollected > 0) {
      const coinValue = this.progression.getUpgradeLevel('coin_value') > 0 ? 2 : 1;
      this.coins += collision.coinsCollected * coinValue;
      this.score += collision.coinsCollected * 10 * this.multiplier;
      this.audio.playSFX('coin');
      this.particles.triggerBurst(this.player.position.clone(), 0xffe600);
    }
    
    if (collision.powerUp) {
      this.player.activatePowerUp(collision.powerUp);
      this.audio.playSFX('powerup');
      this.particles.triggerBurst(this.player.position.clone(), 0x00ff88);
    }
    
    // Milestone check
    const currentDistance = this.world.getDistance();
    if (currentDistance >= this._lastMilestone + this._milestoneInterval) {
      this._lastMilestone = Math.floor(currentDistance / this._milestoneInterval) * this._milestoneInterval;
      this._showMilestone(this._lastMilestone);
    }
    
    // Score increases with distance
    this.score += gameSpeed * dt * this.multiplier * 0.5;
    
    // Smooth score display
    this.displayScore += (this.score - this.displayScore) * Math.min(1, dt * 8);
    
    // Update particles
    this.particles.update(dt, gameSpeed);
    
    // Update environment
    this.environment.update(dt, this.lastBeatIntensity, gameSpeed, currentDistance);
    
    // Camera
    this._updateCamera(dt, gameSpeed);
    
    // Update HUD
    this._updateHUD();
    
    // Rainbow character color
    if (this.progression.equippedCharacter === 'rainbow') {
      const hue = (performance.now() * 0.001) % 1;
      this.player.setColor(new THREE.Color().setHSL(hue, 1, 0.5));
    }
    
    // Dynamic Bloom
    if (this.bloomPass && this.bloomPass.enabled) {
      this.bloomPass.strength = 1.0 + this.lastBeatIntensity * 1.5;
    }
  }

  _updateCamera(dt, gameSpeed) {
    // Dynamic camera — stays close behind player, slight pullback at high speeds
    const speedFactor = gameSpeed / 40;
    const targetY = 2.5 + speedFactor * 0.8;  // Start low, don't climb much
    const targetZ = -3.5 - speedFactor * 0.8;  // Start close, minimal pullback
    
    this.camera.position.x = THREE.MathUtils.lerp(
      this.camera.position.x,
      this.player.position.x * 0.3,
      dt * 3
    );
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, targetY, dt * 2);
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, targetZ, dt * 2);
    
    // Camera shake
    if (this.cameraShake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake = Math.max(0, this.cameraShake - this.cameraShakeDecay * dt);
    }
    
    // Beat-reactive FOV — less aggressive to keep character large
    const targetFOV = 65 + speedFactor * 3 + this.lastBeatIntensity * 2;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFOV, dt * 5);
    this.camera.updateProjectionMatrix();
    
    // Look ahead
    this.camera.lookAt(
      this.player.position.x * 0.5,
      0.8,
      15
    );
  }

  _updateMenu(dt) {
    // Gentle camera animation in menu
    const time = performance.now() * 0.001;
    this.camera.position.x = Math.sin(time * 0.3) * 3;
    this.camera.position.y = 4 + Math.sin(time * 0.2) * 0.5;
    this.camera.position.z = -6;
    this.camera.lookAt(0, 1, 20);
    
    if (this.environment) this.environment.update(dt);
    if (this.particles) this.particles.update(dt, 20);
  }

  _updateGameOver(dt) {
    // Slow rotation
    const time = performance.now() * 0.001;
    this.camera.position.x = Math.sin(time * 0.5) * 2;
    this.camera.position.y = 5 + Math.sin(time * 0.3);
    this.camera.lookAt(0, 1, 10);
    
    if (this.environment) this.environment.update(dt);
  }

  _updateHUD() {
    if (this.ui.hudScore) this.ui.hudScore.textContent = Math.floor(this.displayScore).toLocaleString();
    if (this.ui.hudCoins) this.ui.hudCoins.textContent = this.coins;
    if (this.ui.hudDistance) this.ui.hudDistance.textContent = `${this.world.getDistance()}m`;
    
    if (this.ui.hudMultiplier) {
      this.ui.hudMultiplier.textContent = `x${this.multiplier}`;
      if (this.multiplier > 1) {
        this.ui.hudMultiplier.classList.add('pulse');
      } else {
        this.ui.hudMultiplier.classList.remove('pulse');
      }
    }
    
    // Power-up indicators
    if (this.ui.hudPowerups && this.player) {
      let html = '';
      if (this.player.hasShield) {
        const pct = this.player.shieldTimer / 8;
        html += `<div class="powerup-indicator" title="Shield">🛡<div class="powerup-timer" style="transform:scaleX(${pct})"></div></div>`;
      }
      if (this.player.hasMagnet) {
        const pct = this.player.magnetTimer / 10;
        html += `<div class="powerup-indicator" title="Magnet">🧲<div class="powerup-timer" style="transform:scaleX(${pct})"></div></div>`;
      }
      if (this.player.hasMultiplier) {
        const pct = this.player.multiplierTimer / 12;
        html += `<div class="powerup-indicator" title="Multiplier">✕2<div class="powerup-timer" style="transform:scaleX(${pct})"></div></div>`;
      }
      this.ui.hudPowerups.innerHTML = html;
    }
  }

  _onDeath() {
    this.input.disable();
    this._deathSequenceActive = true;
    this._deathTimer = 0;
    
    // Play death SFX (multi-layered)
    this.audio.playSFX('death');
    
    // Massive camera shake
    this.cameraShake = 0.8;
    
    // Death explosion particles
    this.particles.triggerDeathExplosion(this.player.position.clone());
    
    // Screen flash
    if (this.ui.deathFlash) {
      this.ui.deathFlash.classList.remove('active');
      void this.ui.deathFlash.offsetWidth;
      this.ui.deathFlash.classList.add('active');
    }
    
    // Slow-motion ramp
    this._deathSlowMoScale = 0.15;
    this.clock.setTimeScale(this._deathSlowMoScale);
    
    // Record run data now (before transition)
    const distance = this.world.getDistance();
    const finalScore = Math.floor(this.score);
    this._deathRunResult = this.progression.recordRun(finalScore, distance, this.coins);
    this._deathFinalScore = finalScore;
    this._deathDistance = distance;
    
    // After the slow-mo, show game over
    setTimeout(() => {
      this.clock.setTimeScale(1);
      this._deathSequenceActive = false;
      this.state = GameState.GAME_OVER;
      this.audio.stop();
      
      // Update game over screen
      this.ui.gameoverScore.textContent = this._deathFinalScore.toLocaleString();
      this.ui.gameoverDistance.textContent = `${this._deathDistance}m`;
      this.ui.gameoverCoins.textContent = this.coins;
      
      if (this._deathRunResult.isNewBest) {
        this.ui.gameoverTitle.textContent = '★ NEW BEST ★';
        this.ui.gameoverTitle.classList.add('new-best');
        this.ui.gameoverBestContainer.style.display = 'flex';
        this.ui.gameoverBest.textContent = this._deathFinalScore.toLocaleString();
      } else {
        this.ui.gameoverTitle.textContent = 'GAME OVER';
        this.ui.gameoverTitle.classList.remove('new-best');
        this.ui.gameoverBestContainer.style.display = 'none';
      }
      
      this._showScreen('gameover');
    }, 1200);
  }

  _showMilestone(distance) {
    if (!this.ui.milestoneBanner) return;
    
    this.ui.milestoneText.textContent = `CHECKPOINT: ${distance}m`;
    this.ui.milestoneBonus.textContent = '+50 XP';
    
    this.ui.milestoneBanner.classList.remove('show');
    void this.ui.milestoneBanner.offsetWidth;
    this.ui.milestoneBanner.classList.add('show');
    
    this.audio.playSFX('milestone');
    this.cameraShake = 0.05;
    
    // Award XP bonus
    this.score += 100;
  }

  _togglePause() {
    if (this.state === GameState.PLAYING) {
      this.state = GameState.PAUSED;
      this.clock.setTimeScale(0);
      this._showScreen('pause');
      // Don't stop music, just pause
    } else if (this.state === GameState.PAUSED) {
      this.state = GameState.PLAYING;
      this.clock.setTimeScale(1);
      this._showScreen('hud');
    }
  }

  _quitToMenu() {
    this.state = GameState.MENU;
    this.input.disable();
    this.audio.stop();
    this.clock.setTimeScale(1);
    this._updateMenuStats();
    this._showScreen('menu');
  }

  _openShop() {
    this.state = GameState.SHOP;
    this.ui.shopCoins.textContent = this.progression.stats.coins;
    this._renderShopItems('characters');
    this._showScreen('shop');
  }

  _renderShopItems(tab) {
    const items = this.progression.getShopItems();
    const list = items[tab] || [];
    
    let html = '';
    
    if (tab === 'upgrades') {
      for (const item of list) {
        const stateLabel = item.maxed ? 'MAXED' : `◆ ${item.nextPrice}`;
        const stateClass = item.maxed ? 'owned-label' : '';
        html += `
          <div class="shop-item ${item.maxed ? 'owned' : ''}" data-id="${item.id}" data-tab="${tab}">
            <div class="shop-item-preview" style="background: rgba(0,245,255,0.1)">⬆</div>
            <div class="shop-item-name">${item.name}</div>
            <div class="shop-item-name" style="font-size:10px;color:var(--text-muted)">${item.desc} (Lv${item.currentLevel}/${item.maxLevel})</div>
            <div class="shop-item-price ${stateClass}">${stateLabel}</div>
          </div>
        `;
      }
    } else {
      for (const item of list) {
        const preview = tab === 'characters' 
          ? `style="background: ${item.color === 'rainbow' ? 'linear-gradient(135deg, red, orange, yellow, green, blue, purple)' : item.color}; border-radius: 50%;"`
          : `style="background: rgba(0,245,255,0.1);"`;
        
        const stateLabel = item.equipped ? 'EQUIPPED' : item.owned ? 'OWNED' : `◆ ${item.price}`;
        const stateClass = item.owned ? 'owned-label' : '';
        const itemClass = item.equipped ? 'equipped' : item.owned ? 'owned' : '';
        
        html += `
          <div class="shop-item ${itemClass}" data-id="${item.id}" data-tab="${tab}">
            <div class="shop-item-preview" ${preview}>${tab === 'trails' ? '〰' : ''}</div>
            <div class="shop-item-name">${item.name}</div>
            <div class="shop-item-price ${stateClass}">${stateLabel}</div>
          </div>
        `;
      }
    }
    
    this.ui.shopItems.innerHTML = html;
    
    // Add click handlers
    this.ui.shopItems.querySelectorAll('.shop-item').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.dataset.id;
        const itemTab = el.dataset.tab;
        this._handleShopItemClick(id, itemTab);
      });
    });
  }

  _handleShopItemClick(id, tab) {
    const items = this.progression.getShopItems();
    
    if (tab === 'characters') {
      const item = items.characters.find(i => i.id === id);
      if (!item) return;
      
      if (item.owned) {
        this.progression.equipCharacter(id);
      } else if (this.progression.canAfford(item.price)) {
        this.progression.purchaseItem(id, item.price);
        this.progression.equipCharacter(id);
        this.audio.playSFX('powerup');
      }
    } else if (tab === 'trails') {
      const item = items.trails.find(i => i.id === id);
      if (!item) return;
      
      if (item.owned) {
        this.progression.equipTrail(id);
      } else if (this.progression.canAfford(item.price)) {
        this.progression.purchaseItem(id, item.price);
        this.progression.equipTrail(id);
        this.audio.playSFX('powerup');
      }
    } else if (tab === 'upgrades') {
      this.progression.purchaseUpgrade(id);
      this.audio.playSFX('coin');
    }
    
    this.ui.shopCoins.textContent = this.progression.stats.coins;
    this._renderShopItems(tab);
  }

  _openAchievements() {
    const achievements = this.progression.getAchievements();
    
    let html = '';
    for (const ach of achievements) {
      html += `
        <div class="achievement-item ${ach.unlocked ? 'unlocked' : ''}">
          <div class="achievement-icon">${ach.unlocked ? ach.icon : '🔒'}</div>
          <div class="achievement-info">
            <div class="achievement-name">${ach.unlocked ? ach.name : '???'}</div>
            <div class="achievement-desc">${ach.desc}</div>
          </div>
        </div>
      `;
    }
    
    this.ui.achievementsList.innerHTML = html;
    this._showScreen('achievements');
  }

  _openLeaderboard() {
    const leaderboard = this.progression.stats.leaderboard || [];
    let html = '';
    
    if (leaderboard.length === 0) {
      html = '<div style="text-align:center; padding: 20px; color: var(--text-muted)">No runs yet! Play a game to get on the board.</div>';
    } else {
      leaderboard.forEach((run, index) => {
        const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.`;
        html += `
          <div class="leaderboard-item ${index === 0 ? 'top-score' : ''}">
            <div class="leaderboard-rank">${medal}</div>
            <div class="leaderboard-details">
              <div class="leaderboard-score">${run.score.toLocaleString()}</div>
              <div class="leaderboard-meta">${run.distance}m &bull; ${run.date}</div>
            </div>
          </div>
        `;
      });
    }
    
    if (this.ui.leaderboardList) this.ui.leaderboardList.innerHTML = html;
    this._showScreen('leaderboard');
  }

  _openSettings() {
    this._showScreen('settings');
  }

  _updateMenuStats() {
    this.ui.menuBestScore.textContent = this.progression.stats.bestScore.toLocaleString();
    this.ui.menuCoins.textContent = this.progression.stats.coins;
    this.ui.menuLevel.textContent = this.progression.stats.level;
  }

  _showAchievementToast(achievement) {
    this.ui.toastName.textContent = `${achievement.icon} ${achievement.name}`;
    this.ui.achievementToast.classList.add('show');
    
    setTimeout(() => {
      this.ui.achievementToast.classList.remove('show');
    }, 3000);
  }

  // Screen management
  _showScreen(screen) {
    // Hide all screens
    const allScreens = document.querySelectorAll('.screen');
    allScreens.forEach(s => s.classList.remove('active'));
    
    // Show requested screen
    switch (screen) {
      case 'loading':
        this.ui.loadingScreen.classList.add('active');
        break;
      case 'menu':
        this._updateMenuStats();
        this.ui.mainMenu.classList.add('active');
        break;
      case 'hud':
        this.ui.hud.classList.add('active');
        break;
      case 'pause':
        this.ui.hud.classList.add('active');
        this.ui.pauseMenu.classList.add('active');
        break;
      case 'gameover':
        this.ui.gameOver.classList.add('active');
        break;
      case 'shop':
        this.ui.shopScreen.classList.add('active');
        break;
      case 'achievements':
        this.ui.achievementsScreen.classList.add('active');
        break;
      case 'leaderboard':
        if (this.ui.leaderboardScreen) this.ui.leaderboardScreen.classList.add('active');
        break;
      case 'settings':
        this.ui.settingsScreen.classList.add('active');
        break;
      case 'countdown':
        this.ui.hud.classList.add('active');
        this.ui.countdownOverlay.classList.add('active');
        break;
    }
  }

  _setLoadingProgress(percent, tip) {
    if (this.ui.loadingBar) this.ui.loadingBar.style.width = `${percent}%`;
    if (this.ui.loadingPercent) this.ui.loadingPercent.textContent = `${percent}%`;
    if (this.ui.loadingTip && tip) this.ui.loadingTip.textContent = tip;
  }

  _delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.input.disable();
    this.audio.dispose();
    if (this.player) this.player.dispose();
    if (this.world) this.world.dispose();
    if (this.environment) this.environment.dispose();
    if (this.particles) this.particles.dispose();
    this.renderer.dispose();
  }
}
