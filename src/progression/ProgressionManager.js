// ============================================
// DASH — Progression Manager
// XP, levels, stats, currency, achievements
// ============================================

const SAVE_KEY = 'dash_save';

const ACHIEVEMENTS = [
  { id: 'first_run', name: 'First Steps', desc: 'Complete your first run', icon: '🏃', check: (s) => s.gamesPlayed >= 1 },
  { id: 'distance_500', name: 'Getting Started', desc: 'Travel 500m in one run', icon: '📏', check: (s) => s.bestDistance >= 500 },
  { id: 'distance_1000', name: 'Marathon Runner', desc: 'Travel 1,000m in one run', icon: '🏅', check: (s) => s.bestDistance >= 1000 },
  { id: 'distance_2500', name: 'Ultra Runner', desc: 'Travel 2,500m in one run', icon: '🏆', check: (s) => s.bestDistance >= 2500 },
  { id: 'distance_5000', name: 'Beyond Limits', desc: 'Travel 5,000m in one run', icon: '⚡', check: (s) => s.bestDistance >= 5000 },
  { id: 'score_5000', name: 'High Scorer', desc: 'Score 5,000 points', icon: '🎯', check: (s) => s.bestScore >= 5000 },
  { id: 'score_25000', name: 'Score King', desc: 'Score 25,000 points', icon: '👑', check: (s) => s.bestScore >= 25000 },
  { id: 'score_100000', name: 'Legend', desc: 'Score 100,000 points', icon: '🌟', check: (s) => s.bestScore >= 100000 },
  { id: 'coins_100', name: 'Coin Collector', desc: 'Collect 100 coins total', icon: '💰', check: (s) => s.totalCoins >= 100 },
  { id: 'coins_1000', name: 'Treasure Hunter', desc: 'Collect 1,000 coins total', icon: '💎', check: (s) => s.totalCoins >= 1000 },
  { id: 'games_10', name: 'Getting Hooked', desc: 'Play 10 games', icon: '🎮', check: (s) => s.gamesPlayed >= 10 },
  { id: 'games_50', name: 'Dedicated', desc: 'Play 50 games', icon: '🔥', check: (s) => s.gamesPlayed >= 50 },
  { id: 'games_100', name: 'Addicted', desc: 'Play 100 games', icon: '💊', check: (s) => s.gamesPlayed >= 100 },
  { id: 'level_5', name: 'Rising Star', desc: 'Reach level 5', icon: '⭐', check: (s) => s.level >= 5 },
  { id: 'level_10', name: 'Veteran', desc: 'Reach level 10', icon: '🌠', check: (s) => s.level >= 10 },
  { id: 'level_25', name: 'Master', desc: 'Reach level 25', icon: '✨', check: (s) => s.level >= 25 },
];

const SHOP_ITEMS = {
  characters: [
    { id: 'default', name: 'Neon Crystal', color: '#00f5ff', price: 0, owned: true },
    { id: 'magenta', name: 'Magenta Pulse', color: '#ff00ff', price: 200 },
    { id: 'solar', name: 'Solar Flare', color: '#ff6b2d', price: 300 },
    { id: 'emerald', name: 'Emerald Rush', color: '#00ff88', price: 300 },
    { id: 'golden', name: 'Golden Hour', color: '#ffe600', price: 500 },
    { id: 'crimson', name: 'Crimson Rage', color: '#ff2d7b', price: 500 },
    { id: 'ice', name: 'Ice Storm', color: '#7bcdff', price: 750 },
    { id: 'void', name: 'Void Walker', color: '#b44dff', price: 1000 },
    { id: 'rainbow', name: 'Spectrum', color: 'rainbow', price: 2500 },
  ],
  trails: [
    { id: 'default_trail', name: 'Standard', price: 0, owned: true },
    { id: 'thick_trail', name: 'Thick Glow', price: 150 },
    { id: 'dotted_trail', name: 'Dotted', price: 250 },
    { id: 'double_trail', name: 'Double Helix', price: 500 },
  ],
  upgrades: [
    { id: 'shield_dur', name: 'Shield Duration+', desc: '+2s shield', price: 400, maxLevel: 3 },
    { id: 'magnet_dur', name: 'Magnet Duration+', desc: '+3s magnet', price: 350, maxLevel: 3 },
    { id: 'coin_value', name: 'Coin Value+', desc: '+50% coin value', price: 500, maxLevel: 2 },
    { id: 'start_speed', name: 'Head Start', desc: 'Start faster, score more', price: 600, maxLevel: 2 },
  ],
};

export class ProgressionManager {
  constructor() {
    this.stats = {
      bestScore: 0,
      bestDistance: 0,
      totalCoins: 0,
      coins: 0, // Spendable currency
      totalDistance: 0,
      gamesPlayed: 0,
      xp: 0,
      level: 1,
      xpToNext: 100,
      leaderboard: [],
    };
    
    this.unlockedAchievements = new Set();
    this.ownedItems = new Set(['default', 'default_trail']);
    this.equippedCharacter = 'default';
    this.equippedTrail = 'default_trail';
    this.upgradeLevels = {};
    
    this.onAchievementUnlocked = null; // callback(achievement)
    
    this._load();
  }

  // Record a completed run
  recordRun(score, distance, coins) {
    const isNewBest = score > this.stats.bestScore;
    
    this.stats.gamesPlayed++;
    this.stats.bestScore = Math.max(this.stats.bestScore, score);
    this.stats.bestDistance = Math.max(this.stats.bestDistance, distance);
    this.stats.totalCoins += coins;
    this.stats.coins += coins;
    this.stats.totalDistance += distance;
    
    // XP from the run
    const xpGained = Math.floor(score * 0.1 + distance * 0.05 + coins * 2);
    this._addXP(xpGained);
    
    // Check achievements
    this._checkAchievements();
    
    // Update leaderboard
    const date = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    this.stats.leaderboard.push({ score, distance, date });
    this.stats.leaderboard.sort((a, b) => b.score - a.score);
    if (this.stats.leaderboard.length > 10) {
      this.stats.leaderboard.length = 10;
    }
    
    this._save();
    
    return { isNewBest, xpGained };
  }

  _addXP(amount) {
    this.stats.xp += amount;
    
    while (this.stats.xp >= this.stats.xpToNext) {
      this.stats.xp -= this.stats.xpToNext;
      this.stats.level++;
      this.stats.xpToNext = Math.floor(100 * Math.pow(1.3, this.stats.level - 1));
    }
  }

  _checkAchievements() {
    for (const achievement of ACHIEVEMENTS) {
      if (this.unlockedAchievements.has(achievement.id)) continue;
      
      if (achievement.check(this.stats)) {
        this.unlockedAchievements.add(achievement.id);
        if (this.onAchievementUnlocked) {
          this.onAchievementUnlocked(achievement);
        }
      }
    }
  }

  // Shop operations
  canAfford(price) {
    return this.stats.coins >= price;
  }

  purchaseItem(itemId, price) {
    if (!this.canAfford(price)) return false;
    
    this.stats.coins -= price;
    this.ownedItems.add(itemId);
    this._save();
    return true;
  }

  equipCharacter(id) {
    if (!this.ownedItems.has(id)) return false;
    this.equippedCharacter = id;
    this._save();
    return true;
  }

  equipTrail(id) {
    if (!this.ownedItems.has(id)) return false;
    this.equippedTrail = id;
    this._save();
    return true;
  }

  purchaseUpgrade(id) {
    const upgrade = SHOP_ITEMS.upgrades.find(u => u.id === id);
    if (!upgrade) return false;
    
    const currentLevel = this.upgradeLevels[id] || 0;
    if (currentLevel >= upgrade.maxLevel) return false;
    
    const price = upgrade.price * (currentLevel + 1);
    if (!this.canAfford(price)) return false;
    
    this.stats.coins -= price;
    this.upgradeLevels[id] = currentLevel + 1;
    this._save();
    return true;
  }

  getUpgradeLevel(id) {
    return this.upgradeLevels[id] || 0;
  }

  getCharacterColor() {
    const char = SHOP_ITEMS.characters.find(c => c.id === this.equippedCharacter);
    return char ? char.color : '#00f5ff';
  }

  getAchievements() {
    return ACHIEVEMENTS.map(a => ({
      ...a,
      unlocked: this.unlockedAchievements.has(a.id),
    }));
  }

  getShopItems() {
    return {
      characters: SHOP_ITEMS.characters.map(item => ({
        ...item,
        owned: this.ownedItems.has(item.id),
        equipped: this.equippedCharacter === item.id,
      })),
      trails: SHOP_ITEMS.trails.map(item => ({
        ...item,
        owned: this.ownedItems.has(item.id),
        equipped: this.equippedTrail === item.id,
      })),
      upgrades: SHOP_ITEMS.upgrades.map(item => ({
        ...item,
        currentLevel: this.upgradeLevels[item.id] || 0,
        nextPrice: item.price * ((this.upgradeLevels[item.id] || 0) + 1),
        maxed: (this.upgradeLevels[item.id] || 0) >= item.maxLevel,
      })),
    };
  }

  _save() {
    const data = {
      stats: this.stats,
      achievements: [...this.unlockedAchievements],
      ownedItems: [...this.ownedItems],
      equippedCharacter: this.equippedCharacter,
      equippedTrail: this.equippedTrail,
      upgradeLevels: this.upgradeLevels,
    };
    
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (e) {
      console.warn('Failed to save progress:', e);
    }
  }

  _load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      
      const data = JSON.parse(raw);
      if (data.stats) {
        Object.assign(this.stats, data.stats);
        if (!this.stats.leaderboard) this.stats.leaderboard = [];
      }
      if (data.achievements) this.unlockedAchievements = new Set(data.achievements);
      if (data.ownedItems) this.ownedItems = new Set(data.ownedItems);
      if (data.equippedCharacter) this.equippedCharacter = data.equippedCharacter;
      if (data.equippedTrail) this.equippedTrail = data.equippedTrail;
      if (data.upgradeLevels) this.upgradeLevels = data.upgradeLevels;
    } catch (e) {
      console.warn('Failed to load progress:', e);
    }
  }

  reset() {
    localStorage.removeItem(SAVE_KEY);
    this.stats = {
      bestScore: 0,
      bestDistance: 0,
      totalCoins: 0,
      coins: 0,
      totalDistance: 0,
      gamesPlayed: 0,
      xp: 0,
      level: 1,
      xpToNext: 100,
      leaderboard: [],
    };
    this.unlockedAchievements = new Set();
    this.ownedItems = new Set(['default', 'default_trail']);
    this.equippedCharacter = 'default';
    this.equippedTrail = 'default_trail';
    this.upgradeLevels = {};
  }
}
