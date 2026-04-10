// ============================================
// DASH — Particle System
// GPU-friendly particle effects
// ============================================

import * as THREE from 'three';

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.systems = [];
    
    // Speed lines
    this._createSpeedLines();
    
    // Beat pulse ring
    this._createBeatRing();
    
    // Coin burst particles (reusable)
    this._burstParticles = [];
    this._createBurstPool();
  }

  _createSpeedLines() {
    const count = 100;
    const positions = new Float32Array(count * 3);
    const velocities = [];
    
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 12;
      positions[i * 3 + 1] = Math.random() * 6;
      positions[i * 3 + 2] = Math.random() * 80;
      
      velocities.push({
        x: 0,
        y: 0,
        z: -(20 + Math.random() * 40),
      });
    }
    
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    
    const mat = new THREE.PointsMaterial({
      color: 0x00f5ff,
      size: 0.15,
      transparent: true,
      opacity: 0.4,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
    });
    
    this.speedLines = new THREE.Points(geom, mat);
    this.speedLines.userData.velocities = velocities;
    this.scene.add(this.speedLines);
  }

  _createBeatRing() {
    const ringGeom = new THREE.RingGeometry(0.5, 0.6, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    
    this.beatRing = new THREE.Mesh(ringGeom, ringMat);
    this.beatRing.rotation.x = -Math.PI / 2;
    this.beatRing.position.y = 0.02;
    this.scene.add(this.beatRing);
    
    this._beatRingScale = 0;
    this._beatRingOpacity = 0;
  }

  _createBurstPool() {
    for (let i = 0; i < 5; i++) {
      const count = 15;
      const positions = new Float32Array(count * 3);
      const velocities = [];
      
      for (let j = 0; j < count; j++) {
        velocities.push(new THREE.Vector3());
      }
      
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      
      const mat = new THREE.PointsMaterial({
        color: 0xffe600,
        size: 0.2,
        transparent: true,
        opacity: 0,
        sizeAttenuation: true,
        blending: THREE.AdditiveBlending,
      });
      
      const points = new THREE.Points(geom, mat);
      points.userData = {
        velocities,
        active: false,
        life: 0,
        maxLife: 0.6,
      };
      
      this.scene.add(points);
      this._burstParticles.push(points);
    }
  }

  // Trigger a coin collection burst
  triggerBurst(position, color = 0xffe600) {
    // Find an inactive burst
    const burst = this._burstParticles.find(b => !b.userData.active);
    if (!burst) return;
    
    burst.userData.active = true;
    burst.userData.life = burst.userData.maxLife;
    burst.material.color.set(color);
    burst.material.opacity = 1;
    
    const positions = burst.geometry.attributes.position.array;
    const velocities = burst.userData.velocities;
    
    for (let i = 0; i < velocities.length; i++) {
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y;
      positions[i * 3 + 2] = position.z;
      
      velocities[i].set(
        (Math.random() - 0.5) * 6,
        Math.random() * 4 + 2,
        (Math.random() - 0.5) * 6
      );
    }
    
    burst.geometry.attributes.position.needsUpdate = true;
  }

  // Trigger a dramatic death explosion — bigger, more particles, longer-lasting
  triggerDeathExplosion(position) {
    // Fire all available bursts at once for a big impact
    for (const burst of this._burstParticles) {
      burst.userData.active = true;
      burst.userData.life = 1.2; // Longer than normal
      burst.userData.maxLife = 1.2;

      // Alternate red and pink
      const colors = [0xff2d7b, 0xff0044, 0xff6b2d, 0xb44dff];
      burst.material.color.set(colors[Math.floor(Math.random() * colors.length)]);
      burst.material.opacity = 1;
      burst.material.size = 0.35;

      const positions = burst.geometry.attributes.position.array;
      const velocities = burst.userData.velocities;

      for (let i = 0; i < velocities.length; i++) {
        positions[i * 3] = position.x;
        positions[i * 3 + 1] = position.y;
        positions[i * 3 + 2] = position.z;

        // Wider, more energetic spread than coin burst
        velocities[i].set(
          (Math.random() - 0.5) * 12,
          Math.random() * 8 + 3,
          (Math.random() - 0.5) * 12
        );
      }

      burst.geometry.attributes.position.needsUpdate = true;
    }
  }

  // Trigger beat pulse ring
  triggerBeatPulse(intensity) {
    this._beatRingScale = 1;
    this._beatRingOpacity = Math.min(intensity, 1);
  }

  update(deltaTime, gameSpeed = 25) {
    // Update speed lines
    if (this.speedLines) {
      const positions = this.speedLines.geometry.attributes.position.array;
      const velocities = this.speedLines.userData.velocities;
      const count = velocities.length;
      
      const speedFactor = gameSpeed / 25;
      this.speedLines.material.opacity = Math.min(0.6, speedFactor * 0.2);
      
      for (let i = 0; i < count; i++) {
        positions[i * 3 + 2] += velocities[i].z * deltaTime * speedFactor;
        
        // Reset if behind camera
        if (positions[i * 3 + 2] < -5) {
          positions[i * 3] = (Math.random() - 0.5) * 12;
          positions[i * 3 + 1] = Math.random() * 6;
          positions[i * 3 + 2] = 60 + Math.random() * 40;
        }
      }
      
      this.speedLines.geometry.attributes.position.needsUpdate = true;
    }
    
    // Update beat ring
    if (this.beatRing) {
      this._beatRingScale += deltaTime * 15;
      this._beatRingOpacity -= deltaTime * 3;
      
      if (this._beatRingOpacity < 0) this._beatRingOpacity = 0;
      
      this.beatRing.scale.setScalar(this._beatRingScale);
      this.beatRing.material.opacity = this._beatRingOpacity;
    }
    
    // Update burst particles
    for (const burst of this._burstParticles) {
      if (!burst.userData.active) continue;
      
      burst.userData.life -= deltaTime;
      if (burst.userData.life <= 0) {
        burst.userData.active = false;
        burst.material.opacity = 0;
        continue;
      }
      
      const lifeRatio = burst.userData.life / burst.userData.maxLife;
      burst.material.opacity = lifeRatio;
      burst.material.size = 0.2 * lifeRatio;
      
      const positions = burst.geometry.attributes.position.array;
      const velocities = burst.userData.velocities;
      
      for (let i = 0; i < velocities.length; i++) {
        velocities[i].y -= 10 * deltaTime; // Gravity
        positions[i * 3] += velocities[i].x * deltaTime;
        positions[i * 3 + 1] += velocities[i].y * deltaTime;
        positions[i * 3 + 2] += velocities[i].z * deltaTime;
      }
      
      burst.geometry.attributes.position.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.speedLines);
    this.scene.remove(this.beatRing);
    this.speedLines.geometry.dispose();
    this.speedLines.material.dispose();
    this.beatRing.geometry.dispose();
    this.beatRing.material.dispose();
    
    for (const burst of this._burstParticles) {
      this.scene.remove(burst);
      burst.geometry.dispose();
      burst.material.dispose();
    }
  }
}
