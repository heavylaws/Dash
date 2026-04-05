// ============================================
// DASH — Entry Point
// ============================================

import { Game } from './engine/Game.js';

// Prevent scrolling and bouncing on mobile
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());

// Initialize game
const canvas = document.getElementById('game-canvas');
const game = new Game(canvas);

game.init().catch(err => {
  console.error('Failed to initialize DASH:', err);
});

// Expose for debugging
if (import.meta.env.DEV) {
  window.__DASH = game;
}
