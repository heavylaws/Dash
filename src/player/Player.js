// ============================================
// DASH — Player
// Player controller with state machine
// ============================================

import * as THREE from 'three';

export const PlayerState = {
  RUNNING: 'running',
  JUMPING: 'jumping',
  SLIDING: 'sliding',
  FALLING: 'falling',
  DEAD: 'dead',
};

export class Player {
  constructor(scene) {
    this.scene = scene;
    this.state = PlayerState.RUNNING;
    
    // Lane system: -1 = left, 0 = center, 1 = right
    this.currentLane = 0;
    this.targetLane = 0;
    this.laneWidth = 2.5;
    this.laneSwitchSpeed = 12;
    
    // Position
    this.position = new THREE.Vector3(0, 0.5, 0);
    this.velocity = new THREE.Vector3(0, 0, 0);
    
    // Jump physics
    this.jumpForce = 14;
    this.gravity = -35;
    this.groundY = 0.5;
    this.isGrounded = true;
    
    // Slide
    this.slideTimer = 0;
    this.slideDuration = 0.6;
    this.normalHeight = 1.0;
    this.slideHeight = 0.3;
    
    // Power-ups
    this.hasShield = false;
    this.hasMagnet = false;
    this.hasMultiplier = false;
    this.speedBoost = 0;
    this.shieldTimer = 0;
    this.magnetTimer = 0;
    this.multiplierTimer = 0;
    this.speedBoostTimer = 0;
    
    // Collision box
    this.collider = new THREE.Box3();
    this.colliderSize = new THREE.Vector3(0.6, 1.0, 0.6);
    
    // Invincibility after hit
    this.invincible = false;
    this.invincibleTimer = 0;
    this.invincibleDuration = 1.5;
    
    // Visual
    this.mesh = null;
    this.trailPoints = [];
    this.trailLine = null;
    this.glowLight = null;
    
    // Color
    this.color = new THREE.Color(0x00f5ff);
    this.emissiveIntensity = 2;
    
    this._createModel();
  }

  _createModel() {
    // Cyber-Glider
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);

    this.primaryMaterial = new THREE.MeshStandardMaterial({
      color: this.color,
      emissive: this.color,
      emissiveIntensity: this.emissiveIntensity,
      metalness: 0.8,
      roughness: 0.2,
      transparent: true,
      opacity: 0.9,
    });
    
    // Tripo3D Knight Model
    Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js')
    ]).then(([{ GLTFLoader }, { MeshoptDecoder }]) => {
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      
      loader.load('/models/knight.glb', (gltf) => {
        const model = gltf.scene;
        
        // Scale up BIG — the character must be clearly visible on screen
        model.scale.set(2.5, 2.5, 2.5);
        model.rotation.y = Math.PI; // Face forward (away from camera)
        model.position.y = -0.6; // Plant feet on the ground
        
        // Keep native materials but prepare them for transparency
        this.modelMaterials = [];
        model.traverse((child) => {
          if (child.isMesh && child.material) {
            child.castShadow = true;
            child.material.transparent = true;
            child.material.opacity = 0.95;
            this.modelMaterials.push(child.material);
          }
        });
        
        this.knightModel = model;
        this.mesh.add(model);
      });
    });
    // Trail
    const trailGeom = new THREE.BufferGeometry();
    const trailPositions = new Float32Array(60 * 3); // 60 points
    trailGeom.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: this.color,
      transparent: true,
      opacity: 0.5,
      linewidth: 2,
    });
    this.trailLine = new THREE.Line(trailGeom, trailMat);
    this.scene.add(this.trailLine);
    
    // Initialize trail points
    for (let i = 0; i < 60; i++) {
      this.trailPoints.push(new THREE.Vector3(0, this.groundY, i * -0.3));
    }
    
    // Point light on player
    this.glowLight = new THREE.PointLight(this.color, 3, 8);
    this.mesh.add(this.glowLight);
  }

  update(deltaTime, gameSpeed) {
    if (this.state === PlayerState.DEAD) return;
    
    // Lane switching
    const targetX = this.targetLane * this.laneWidth;
    this.position.x += (targetX - this.position.x) * Math.min(1, this.laneSwitchSpeed * deltaTime);
    
    // Snap when close enough
    if (Math.abs(this.position.x - targetX) < 0.01) {
      this.position.x = targetX;
      this.currentLane = this.targetLane;
    }
    
    // Vertical physics
    if (!this.isGrounded) {
      this.velocity.y += this.gravity * deltaTime;
      this.position.y += this.velocity.y * deltaTime;
      
      // Landing
      if (this.position.y <= this.groundY) {
        this.position.y = this.groundY;
        this.velocity.y = 0;
        this.isGrounded = true;
        if (this.state === PlayerState.JUMPING || this.state === PlayerState.FALLING) {
          this.state = PlayerState.RUNNING;
        }
      }
    }
    
    // Slide timer
    if (this.state === PlayerState.SLIDING) {
      this.slideTimer -= deltaTime;
      if (this.slideTimer <= 0) {
        this.state = PlayerState.RUNNING;
        this.colliderSize.y = this.normalHeight;
      }
    }
    
    // Power-up timers
    if (this.shieldTimer > 0) {
      this.shieldTimer -= deltaTime;
      if (this.shieldTimer <= 0) this.hasShield = false;
    }
    if (this.magnetTimer > 0) {
      this.magnetTimer -= deltaTime;
      if (this.magnetTimer <= 0) this.hasMagnet = false;
    }
    if (this.multiplierTimer > 0) {
      this.multiplierTimer -= deltaTime;
      if (this.multiplierTimer <= 0) this.hasMultiplier = false;
    }
    if (this.speedBoostTimer > 0) {
      this.speedBoostTimer -= deltaTime;
      if (this.speedBoostTimer <= 0) this.speedBoost = 0;
    }
    
    // Helper to sync opacities
    const setOpacity = (val) => {
      this.primaryMaterial.opacity = val;
      if (this.modelMaterials) {
        this.modelMaterials.forEach(m => m.opacity = val);
      }
    };
    
    // Invincibility timer
    if (this.invincible) {
      this.invincibleTimer -= deltaTime;
      if (this.invincibleTimer <= 0) {
        this.invincible = false;
        setOpacity(0.9);
      } else {
        // Flashing effect
        setOpacity(0.3 + 0.6 * Math.sin(this.invincibleTimer * 15));
      }
    }
    
    // Update collider
    const halfSize = this.colliderSize.clone().multiplyScalar(0.5);
    this.collider.setFromCenterAndSize(this.position, this.colliderSize);
    
    // Update visual
    this._updateVisual(deltaTime, gameSpeed);
  }

  _updateVisual(deltaTime, gameSpeed) {
    // Position
    this.mesh.position.copy(this.position);
    
    const time = performance.now() * 0.001;
    const speedFactor = Math.min(gameSpeed / 60, 1);
    
    // --- Procedural animation based on state ---
    if (this.knightModel) {
      // Stop the old constant spin — keep facing forward
      this.knightModel.rotation.y = Math.PI;
      
      if (this.state === PlayerState.RUNNING) {
        // Run animation: vertical bob + slight forward/back tilt
        const runSpeed = 8 + speedFactor * 6; // Faster bob at higher speed
        const bobAmount = 0.08 + speedFactor * 0.04;
        this.knightModel.position.y = -0.5 + Math.abs(Math.sin(time * runSpeed)) * bobAmount;
        
        // Slight forward lean that increases with speed
        this.knightModel.rotation.x = -(0.05 + speedFactor * 0.1);
        
        // Subtle arm/body sway
        this.knightModel.rotation.z = Math.sin(time * runSpeed * 0.5) * 0.03;
        
      } else if (this.state === PlayerState.JUMPING) {
        // Jump: tuck up, slight backward lean
        this.knightModel.position.y = -0.3;
        this.knightModel.rotation.x = 0.15; // Lean back slightly
        this.knightModel.rotation.z = 0;
        
      } else if (this.state === PlayerState.SLIDING) {
        // Slide: low crouch, strong forward lean
        this.knightModel.position.y = -0.6;
        this.knightModel.rotation.x = -0.8; // Strong forward lean (ducking)
        this.knightModel.rotation.z = 0;
      }
    } else {
      // Fallback for when model hasn't loaded: no spin
    }
    
    // Lean into lane changes (roll the whole group)
    const targetX = this.targetLane * this.laneWidth;
    const leanAmount = (targetX - this.position.x) * 0.3;
    this.mesh.rotation.z = THREE.MathUtils.lerp(this.mesh.rotation.z, leanAmount, deltaTime * 5);
    
    // Don't spin the whole mesh group
    this.mesh.rotation.y = 0;
    
    // Scale based on state
    let targetScale = 1;
    if (this.state === PlayerState.SLIDING) {
      targetScale = 0.7;
      this.mesh.position.y = this.groundY - 0.2;
    } else if (this.state === PlayerState.JUMPING) {
      targetScale = 1.05;
    }
    
    const s = THREE.MathUtils.lerp(this.mesh.scale.x, targetScale, deltaTime * 10);
    this.mesh.scale.set(s, this.state === PlayerState.SLIDING ? 0.5 : s, s);
    
    // Glow intensity based on speed
    this.primaryMaterial.emissiveIntensity = 1.5 + speedFactor * 2;
    this.glowLight.intensity = 2 + speedFactor * 3;
    
    // Update trail
    this.trailPoints.unshift(this.mesh.position.clone());
    if (this.trailPoints.length > 60) this.trailPoints.pop();
    
    const positions = this.trailLine.geometry.attributes.position.array;
    for (let i = 0; i < this.trailPoints.length && i < 60; i++) {
      positions[i * 3] = this.trailPoints[i].x;
      positions[i * 3 + 1] = this.trailPoints[i].y;
      positions[i * 3 + 2] = this.trailPoints[i].z;
    }
    this.trailLine.geometry.attributes.position.needsUpdate = true;
    this.trailLine.geometry.setDrawRange(0, this.trailPoints.length);
  }

  handleAction(action) {
    if (this.state === PlayerState.DEAD) return;
    
    switch (action) {
      case 'left':
        if (this.targetLane < 1) { // Left is +X
          this.targetLane++;
          return 'lane_switch';
        }
        break;
      case 'right':
        if (this.targetLane > -1) { // Right is -X
          this.targetLane--;
          return 'lane_switch';
        }
        break;
      case 'jump':
        if (this.isGrounded) {
          this.velocity.y = this.jumpForce;
          this.isGrounded = false;
          this.state = PlayerState.JUMPING;
          return 'jump';
        }
        break;
      case 'slide':
        if (this.isGrounded && this.state !== PlayerState.SLIDING) {
          this.state = PlayerState.SLIDING;
          this.slideTimer = this.slideDuration;
          this.colliderSize.y = this.slideHeight;
          return 'slide';
        }
        break;
    }
    return null;
  }

  hit() {
    if (this.invincible) return false;
    
    if (this.hasShield) {
      this.hasShield = false;
      this.shieldTimer = 0;
      this.invincible = true;
      this.invincibleTimer = this.invincibleDuration;
      return false; // Shield absorbed the hit
    }
    
    this.state = PlayerState.DEAD;
    return true; // Player died
  }

  activatePowerUp(type) {
    switch (type) {
      case 'shield':
        this.hasShield = true;
        this.shieldTimer = 8;
        break;
      case 'magnet':
        this.hasMagnet = true;
        this.magnetTimer = 10;
        break;
      case 'multiplier':
        this.hasMultiplier = true;
        this.multiplierTimer = 12;
        break;
      case 'speed':
        this.speedBoost = 15;
        this.speedBoostTimer = 5;
        break;
    }
  }

  reset() {
    this.state = PlayerState.RUNNING;
    this.currentLane = 0;
    this.targetLane = 0;
    this.position.set(0, this.groundY, 0);
    this.velocity.set(0, 0, 0);
    this.isGrounded = true;
    this.slideTimer = 0;
    this.invincible = false;
    this.invincibleTimer = 0;
    this.hasShield = false;
    this.hasMagnet = false;
    this.hasMultiplier = false;
    this.speedBoost = 0;
    this.shieldTimer = 0;
    this.magnetTimer = 0;
    this.multiplierTimer = 0;
    this.speedBoostTimer = 0;
    this.colliderSize.y = this.normalHeight;
    this.primaryMaterial.opacity = 0.9;
    if (this.modelMaterials) this.modelMaterials.forEach(m => m.opacity = 0.9);
    this.mesh.scale.set(1, 1, 1);
    this.trailPoints = [];
    for (let i = 0; i < 60; i++) {
      this.trailPoints.push(new THREE.Vector3(0, this.groundY, i * -0.3));
    }
  }

  setColor(hexColor) {
    this.color.set(hexColor);
    this.primaryMaterial.color.set(this.color);
    this.primaryMaterial.emissive.set(this.color);
    this.trailLine.material.color.set(this.color);
    this.glowLight.color.set(this.color);
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.scene.remove(this.trailLine);
    // Dispose group children geometries
    this.mesh.children.forEach(child => {
      if (child.geometry) child.geometry.dispose();
    });
    this.primaryMaterial.dispose();
    this.trailLine.geometry.dispose();
    this.trailLine.material.dispose();
  }
}
