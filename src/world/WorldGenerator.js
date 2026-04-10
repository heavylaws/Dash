// ============================================
// DASH — World Generator
// Procedural chunk-based world with obstacles
// ============================================

import * as THREE from 'three';
import { ObjectPool } from '../engine/ObjectPool.js';

// Obstacle types 
const ObstacleType = {
  BARRIER: 'barrier',       // Jump over
  OVERHEAD: 'overhead',     // Slide under
  SIDE_LEFT: 'side_left',   // Blocks left lane
  SIDE_RIGHT: 'side_right', // Blocks right lane
  SIDE_CENTER: 'side_center', // Blocks center lane
  LASER: 'laser',           // Timed gap
  MOVING_WALL: 'moving_wall', // Slides between lanes
  ROTATING_BLADE: 'rotating_blade', // Spinning at ground
};

// Collectible types
const CollectibleType = {
  COIN: 'coin',
  SHIELD: 'shield',
  MAGNET: 'magnet',
  MULTIPLIER: 'multiplier',
  SPEED: 'speed',
};

export class WorldGenerator {
  constructor(scene) {
    this.scene = scene;
    
    // World settings
    this.laneWidth = 2.5;
    this.chunkLength = 30;
    this.viewDistance = 150;
    this.spawnDistance = 120;
    this.despawnDistance = -20;
    
    // Speed
    this.baseSpeed = 25;
    this.currentSpeed = this.baseSpeed;
    this.maxSpeed = 70;
    this.speedIncrement = 0.3; // per second
    
    // Track distance
    this.totalDistance = 0;
    
    // Difficulty
    this.difficulty = 0; // 0 to 1
    this.minObstacleGap = 8;
    this.maxObstacleGap = 20;
    
    // Object arrays
    this.chunks = [];
    this.obstacles = [];
    this.collectibles = [];
    
    // Next spawn position
    this.nextChunkZ = 0;
    this.nextObstacleZ = 15; // Start obstacles a bit ahead
    
    // Shared materials (for performance)
    this._materials = this._createMaterials();
    
    // Shared geometries
    this._geometries = this._createGeometries();
    
    // Object pools
    this._obstaclePool = new ObjectPool(
      () => this._createObstacleMesh(),
      (obj) => { obj.visible = false; },
      30
    );
    
    this._coinPool = new ObjectPool(
      () => this._createCoinMesh(),
      (obj) => { obj.visible = false; },
      50
    );
    
    this._powerupPool = new ObjectPool(
      () => this._createPowerupMesh(),
      (obj) => { obj.visible = false; },
      5
    );
    
    // Ground
    this._createGround();
    
    // Side walls (neon lines)
    this._createSideWalls();
  }

  _createMaterials() {
    return {
      ground: new THREE.MeshStandardMaterial({
        color: 0x14103a,
        metalness: 0.7,
        roughness: 0.3,
        emissive: 0x1a1050,
        emissiveIntensity: 0.4,
      }),
      groundGrid: new THREE.LineBasicMaterial({
        color: 0x5a3dcc,
        transparent: true,
        opacity: 0.6,
      }),
      obstacle: new THREE.MeshStandardMaterial({
        color: 0xff2d7b,
        emissive: 0xff2d7b,
        emissiveIntensity: 2.0,
        metalness: 0.7,
        roughness: 0.3,
        transparent: true,
        opacity: 0.9,
      }),
      obstacleEdge: new THREE.LineBasicMaterial({
        color: 0xff5599,
        transparent: true,
        opacity: 0.9,
      }),
      coin: new THREE.MeshStandardMaterial({
        color: 0xffe600,
        emissive: 0xffe600,
        emissiveIntensity: 3,
        metalness: 0.9,
        roughness: 0.1,
      }),
      powerup: new THREE.MeshStandardMaterial({
        color: 0x00ff88,
        emissive: 0x00ff88,
        emissiveIntensity: 3,
        metalness: 0.7,
        roughness: 0.2,
      }),
      sideWall: new THREE.MeshBasicMaterial({
        color: 0x7b5dff,
        transparent: true,
        opacity: 0.5,
      }),
      neonLine: new THREE.LineBasicMaterial({
        color: 0x00f5ff,
        transparent: true,
        opacity: 0.9,
      }),
    };
  }

  _createGeometries() {
    return {
      barrierBox: new THREE.BoxGeometry(2.2, 1.2, 0.4),
      overheadBox: new THREE.BoxGeometry(2.2, 0.3, 0.4),
      sideBlock: new THREE.BoxGeometry(2.2, 2, 0.4),
      coin: new THREE.OctahedronGeometry(0.2, 0),
      powerup: new THREE.DodecahedronGeometry(0.35, 0),
      movingWall: new THREE.BoxGeometry(2.4, 2.0, 0.3),
      rotatingBlade: new THREE.CylinderGeometry(1.2, 1.2, 0.15, 8),
    };
  }

  _createGround() {
    // Main ground plane
    const groundGeom = new THREE.PlaneGeometry(this.laneWidth * 3 + 2, 300, 1, 1);
    const ground = new THREE.Mesh(groundGeom, this._materials.ground);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, 100);
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.groundMesh = ground;
    
    // Grid lines
    const gridGroup = new THREE.Group();
    
    // Longitudinal lines (lane dividers)
    for (let x = -this.laneWidth; x <= this.laneWidth; x += this.laneWidth) {
      const points = [
        new THREE.Vector3(x, 0.01, -20),
        new THREE.Vector3(x, 0.01, 200),
      ];
      const lineGeom = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.Line(lineGeom, this._materials.neonLine);
      gridGroup.add(line);
    }
    
    // Side boundary lines
    const boundaryWidth = this.laneWidth * 1.5 + 0.5;
    for (const side of [-1, 1]) {
      const points = [
        new THREE.Vector3(side * boundaryWidth, 0.01, -20),
        new THREE.Vector3(side * boundaryWidth, 0.01, 200),
      ];
      const lineGeom = new THREE.BufferGeometry().setFromPoints(points);
      const lineMat = new THREE.LineBasicMaterial({
        color: 0xcc66ff,
        transparent: true,
        opacity: 0.8,
      });
      const line = new THREE.Line(lineGeom, lineMat);
      gridGroup.add(line);
    }
    
    // Cross lines (horizontal grid) — using instancing-like approach
    for (let z = 0; z < 200; z += 4) {
      const points = [
        new THREE.Vector3(-boundaryWidth, 0.01, z),
        new THREE.Vector3(boundaryWidth, 0.01, z),
      ];
      const lineGeom = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.Line(lineGeom, this._materials.groundGrid);
      gridGroup.add(line);
    }
    
    this.scene.add(gridGroup);
    this.gridGroup = gridGroup;
  }

  _createSideWalls() {
    const wallHeight = 6;
    const wallDistance = this.laneWidth * 1.5 + 1;
    const wallGroup = new THREE.Group();
    
    for (const side of [-1, 1]) {
      // Vertical neon strip
      const stripGeom = new THREE.PlaneGeometry(0.05, wallHeight, 1, 1);
      const stripMat = new THREE.MeshBasicMaterial({
        color: 0xcc66ff,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
      });
      
      // Create strip at intervals
      for (let z = -20; z < 200; z += 10) {
        const strip = new THREE.Mesh(stripGeom, stripMat);
        strip.position.set(side * wallDistance, wallHeight / 2, z);
        wallGroup.add(strip);
      }
    }
    
    this.scene.add(wallGroup);
    this.wallGroup = wallGroup;
  }

  _createObstacleMesh() {
    const group = new THREE.Group();
    
    // We'll configure the mesh at spawn time
    const mesh = new THREE.Mesh(this._geometries.barrierBox, this._materials.obstacle.clone());
    mesh.castShadow = true;
    group.add(mesh);
    
    // Edge glow
    const edges = new THREE.EdgesGeometry(this._geometries.barrierBox);
    const edgeLine = new THREE.LineSegments(edges, this._materials.obstacleEdge);
    group.add(edgeLine);
    
    group.visible = false;
    group.userData = { type: null, lane: 0, mesh, edgeLine };
    this.scene.add(group);
    return group;
  }

  _createCoinMesh() {
    const mesh = new THREE.Mesh(this._geometries.coin, this._materials.coin.clone());
    mesh.castShadow = false;
    mesh.visible = false;
    mesh.userData = { type: CollectibleType.COIN, collected: false };
    this.scene.add(mesh);
    return mesh;
  }

  _createPowerupMesh() {
    const mesh = new THREE.Mesh(this._geometries.powerup, this._materials.powerup.clone());
    mesh.castShadow = false;
    mesh.visible = false;
    mesh.userData = { type: null, collected: false };
    this.scene.add(mesh);
    return mesh;
  }

  update(deltaTime, playerPosition, beatIntensity = 0) {
    // Speed increases over time
    this.currentSpeed = Math.min(
      this.maxSpeed,
      this.baseSpeed + this.totalDistance * 0.015
    );
    
    const moveAmount = this.currentSpeed * deltaTime;
    this.totalDistance += moveAmount;
    
    // Update difficulty (0 to 1 over ~2 minutes)
    this.difficulty = Math.min(1, this.totalDistance / 3000);
    
    // Move all objects toward camera
    this._moveObjects(moveAmount);
    
    // Spawn new obstacles/collectibles
    this._spawnContent();
    
    // Despawn passed objects
    this._despawnContent();
    
    // Animate obstacles
    this._animateObjects(deltaTime, beatIntensity);
    
    // Move ground to create infinite illusion
    if (this.groundMesh) {
      this.groundMesh.position.z = playerPosition.z + 100;
    }
    
    // Scroll the infinite groups to simulate forward motion
    if (this.gridGroup) {
      this.gridGroup.position.z -= moveAmount;
      if (this.gridGroup.position.z <= -4) {
        this.gridGroup.position.z += 4;
      }
    }
    
    if (this.wallGroup) {
      this.wallGroup.position.z -= moveAmount;
      if (this.wallGroup.position.z <= -10) {
        this.wallGroup.position.z += 10;
      }
    }
    
    return this.currentSpeed;
  }

  _moveObjects(amount) {
    // Move obstacles
    for (const obs of this.obstacles) {
      obs.position.z -= amount;
    }
    
    // Move collectibles
    for (const col of this.collectibles) {
      col.position.z -= amount;
    }
    
    this.nextChunkZ -= amount;
    this.nextObstacleZ -= amount;
  }

  _spawnContent() {
    // Spawn obstacles
    while (this.nextObstacleZ < this.spawnDistance) {
      this._spawnObstaclePattern();
      
      // Gap between obstacles decreases with difficulty
      const gap = THREE.MathUtils.lerp(
        this.maxObstacleGap,
        this.minObstacleGap,
        this.difficulty
      );
      this.nextObstacleZ += gap + Math.random() * 5;
    }
  }

  _spawnObstaclePattern() {
    const z = this.nextObstacleZ;
    const patternRoll = Math.random();
    
    if (patternRoll < 0.20) {
      // Single lane blocker
      const lane = Math.floor(Math.random() * 3) - 1;
      this._spawnObstacle(ObstacleType.BARRIER, lane, z);
      this._spawnCoinsOnOtherLanes(lane, z);
    } else if (patternRoll < 0.35) {
      // Two lane blocker — must dodge to remaining lane
      const openLane = Math.floor(Math.random() * 3) - 1;
      for (let l = -1; l <= 1; l++) {
        if (l !== openLane) {
          this._spawnObstacle(ObstacleType.BARRIER, l, z);
        }
      }
      this._spawnCoinLine(openLane, z + 2, 5);
    } else if (patternRoll < 0.48) {
      // Overhead — slide under
      const lane = Math.floor(Math.random() * 3) - 1;
      this._spawnObstacle(ObstacleType.OVERHEAD, lane, z);
      this._spawnCoinsOnOtherLanes(lane, z);
    } else if (patternRoll < 0.58) {
      // Jump barrier + coins in air
      for (let l = -1; l <= 1; l++) {
        this._spawnObstacle(ObstacleType.BARRIER, l, z);
      }
      this._spawnCoinArc(0, z);
    } else if (patternRoll < 0.68) {
      // Staggered pattern
      this._spawnObstacle(ObstacleType.BARRIER, -1, z);
      this._spawnObstacle(ObstacleType.BARRIER, 1, z + 6);
      this._spawnCoinLine(0, z, 8);
    } else if (patternRoll < 0.78) {
      // Mixed — barrier + overhead
      const barrierLane = Math.floor(Math.random() * 3) - 1;
      let overheadLane = barrierLane;
      while (overheadLane === barrierLane) {
        overheadLane = Math.floor(Math.random() * 3) - 1;
      }
      this._spawnObstacle(ObstacleType.BARRIER, barrierLane, z);
      this._spawnObstacle(ObstacleType.OVERHEAD, overheadLane, z);
    } else if (patternRoll < 0.88 && this.difficulty > 0.3) {
      // Moving wall — slides between lanes (unlocks at difficulty 0.3)
      const startLane = Math.random() < 0.5 ? -1 : 1;
      this._spawnObstacle(ObstacleType.MOVING_WALL, startLane, z);
      // Coins on the lane it starts away from
      this._spawnCoinLine(-startLane, z - 2, 3);
    } else if (patternRoll < 0.95 && this.difficulty > 0.4) {
      // Rotating blade — must jump over (unlocks at difficulty 0.4)
      const lane = Math.floor(Math.random() * 3) - 1;
      this._spawnObstacle(ObstacleType.ROTATING_BLADE, lane, z);
      this._spawnCoinsOnOtherLanes(lane, z);
    } else {
      // Default: simple single barrier
      const lane = Math.floor(Math.random() * 3) - 1;
      this._spawnObstacle(ObstacleType.BARRIER, lane, z);
      this._spawnCoinsOnOtherLanes(lane, z);
    }
    
    // Chance to spawn a power-up
    if (Math.random() < 0.05) {
      this._spawnPowerUp(z + 5);
    }
  }

  _spawnObstacle(type, lane, z) {
    const obs = this._obstaclePool.get();
    const x = lane * this.laneWidth;
    
    const meshChild = obs.userData.mesh;
    const edgeChild = obs.userData.edgeLine;
    
    obs.userData.type = type;
    obs.userData.lane = lane;
    obs.userData._nearMissed = false;
    
    // Reset any previous moving wall data
    obs.userData._movingDir = 0;
    obs.userData._movingSpeed = 0;
    obs.userData._originX = x;
    
    switch (type) {
      case ObstacleType.BARRIER:
        obs.position.set(x, 0.6, z);
        meshChild.geometry = this._geometries.barrierBox;
        meshChild.scale.set(1, 1, 1);
        meshChild.material.color.set(0xff2d7b);
        meshChild.material.emissive.set(0xff2d7b);
        break;
      case ObstacleType.OVERHEAD:
        obs.position.set(x, 1.8, z);
        meshChild.geometry = this._geometries.overheadBox;
        meshChild.scale.set(1, 1, 1);
        meshChild.material.color.set(0xff2d7b);
        meshChild.material.emissive.set(0xff2d7b);
        break;
      case ObstacleType.MOVING_WALL:
        obs.position.set(x, 1.0, z);
        meshChild.geometry = this._geometries.movingWall;
        meshChild.scale.set(1, 1, 1);
        meshChild.material.color.set(0xb44dff);
        meshChild.material.emissive.set(0xb44dff);
        // Will slide between lanes
        obs.userData._movingDir = lane <= 0 ? 1 : -1;
        obs.userData._movingSpeed = 3 + this.difficulty * 4;
        obs.userData._originX = x;
        break;
      case ObstacleType.ROTATING_BLADE:
        obs.position.set(x, 0.3, z);
        meshChild.geometry = this._geometries.rotatingBlade;
        meshChild.scale.set(1, 1, 1);
        meshChild.material.color.set(0xff6b2d);
        meshChild.material.emissive.set(0xff6b2d);
        meshChild.material.emissiveIntensity = 2;
        break;
    }
    
    // Update edges
    edgeChild.geometry.dispose();
    edgeChild.geometry = new THREE.EdgesGeometry(meshChild.geometry);
    
    obs.visible = true;
    this.obstacles.push(obs);
  }

  _spawnCoinLine(lane, startZ, count) {
    for (let i = 0; i < count; i++) {
      this._spawnCoin(lane, 0.7, startZ + i * 1.5);
    }
  }

  _spawnCoinArc(lane, z) {
    const heights = [0.7, 1.5, 2.2, 2.5, 2.2, 1.5, 0.7];
    for (let i = 0; i < heights.length; i++) {
      this._spawnCoin(lane, heights[i], z + i * 1.2);
    }
  }

  _spawnCoinsOnOtherLanes(blockedLane, z) {
    for (let l = -1; l <= 1; l++) {
      if (l !== blockedLane) {
        this._spawnCoin(l, 0.7, z);
        if (Math.random() < 0.5) {
          this._spawnCoin(l, 0.7, z + 1.5);
        }
      }
    }
  }

  _spawnCoin(lane, y, z) {
    const coin = this._coinPool.get();
    coin.position.set(lane * this.laneWidth, y, z);
    coin.userData.collected = false;
    coin.visible = true;
    this.collectibles.push(coin);
  }

  _spawnPowerUp(z) {
    const powerup = this._powerupPool.get();
    const lane = Math.floor(Math.random() * 3) - 1;
    const types = ['shield', 'magnet', 'multiplier', 'speed'];
    const type = types[Math.floor(Math.random() * types.length)];
    
    powerup.position.set(lane * this.laneWidth, 1, z);
    powerup.userData.type = type;
    powerup.userData.collected = false;
    powerup.visible = true;
    
    // Color based on type
    const colors = {
      shield: 0x4d7bff,
      magnet: 0xb44dff,
      multiplier: 0xffe600,
      speed: 0xff6b2d,
    };
    powerup.material.color.set(colors[type]);
    powerup.material.emissive.set(colors[type]);
    
    this.collectibles.push(powerup);
  }

  _despawnContent() {
    // Despawn obstacles behind camera
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      if (this.obstacles[i].position.z < this.despawnDistance) {
        this._obstaclePool.release(this.obstacles[i]);
        this.obstacles[i].visible = false;
        this.obstacles.splice(i, 1);
      }
    }
    
    // Despawn collectibles
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const col = this.collectibles[i];
      if (col.position.z < this.despawnDistance || col.userData.collected) {
        if (col.userData.type === CollectibleType.COIN) {
          this._coinPool.release(col);
        } else {
          this._powerupPool.release(col);
        }
        col.visible = false;
        this.collectibles.splice(i, 1);
      }
    }
  }

  _animateObjects(deltaTime, beatIntensity) {
    const time = performance.now() * 0.001;
    
    // Animate obstacles - pulse on beat
    for (const obs of this.obstacles) {
      const mesh = obs.userData.mesh;
      if (mesh && mesh.material) {
        mesh.material.emissiveIntensity = 1.0 + beatIntensity * 2;
        // Slight float
        obs.position.y += Math.sin(time * 2 + obs.position.z) * 0.001;
      }
      
      // Moving wall: slide between lanes
      if (obs.userData.type === ObstacleType.MOVING_WALL) {
        const moveRange = this.laneWidth * 2; // Covers all 3 lanes
        const speed = obs.userData._movingSpeed || 4;
        obs.position.x = obs.userData._originX + Math.sin(time * speed + obs.position.z) * moveRange * 0.5;
      }
      
      // Rotating blade: spin
      if (obs.userData.type === ObstacleType.ROTATING_BLADE) {
        obs.rotation.y += deltaTime * 8;
        // Pulsing glow
        if (mesh && mesh.material) {
          mesh.material.emissiveIntensity = 1.5 + Math.sin(time * 6) * 0.8;
        }
      }
    }
    
    // Animate collectibles
    for (const col of this.collectibles) {
      if (col.userData.collected) continue;
      
      // Spinning
      col.rotation.y += deltaTime * 3;
      col.rotation.x += deltaTime * 1.5;
      
      // Floating
      const baseY = col.userData.type === CollectibleType.COIN ? 0.7 : 1;
      col.position.y = col.position.y + Math.sin(time * 3 + col.position.z * 0.5) * 0.003;
    }
  }

  // Check collisions with player
  checkCollisions(playerCollider, playerPosition) {
    const result = {
      hitObstacle: false,
      coinsCollected: 0,
      powerUp: null,
      nearMiss: false,
    };
    
    const playerBox = playerCollider;
    const tempBox = new THREE.Box3();
    const nearMissThreshold = 1.2; // Distance for near-miss detection
    
    // Check obstacle collisions
    for (const obs of this.obstacles) {
      if (obs.position.z > 5 || obs.position.z < -2) continue; // Only check nearby
      
      const mesh = obs.userData.mesh;
      const halfSize = new THREE.Vector3();
      mesh.geometry.boundingBox || mesh.geometry.computeBoundingBox();
      mesh.geometry.boundingBox.getSize(halfSize).multiplyScalar(0.5);
      
      tempBox.setFromCenterAndSize(obs.position, halfSize.multiplyScalar(2));
      
      if (playerBox.intersectsBox(tempBox)) {
        result.hitObstacle = true;
        return result;
      }
      
      // Near-miss detection: obstacle just passed the player (z < 0.5) and was close
      if (obs.position.z < 0.5 && obs.position.z > -0.5 && !obs.userData._nearMissed) {
        const lateralDist = Math.abs(playerPosition.x - obs.position.x);
        const verticalDist = Math.abs(playerPosition.y - obs.position.y);
        const closeDist = Math.sqrt(lateralDist * lateralDist + verticalDist * verticalDist);
        
        if (closeDist < nearMissThreshold && closeDist > 0.3) {
          obs.userData._nearMissed = true;
          result.nearMiss = true;
        }
      }
    }
    
    // Check collectible collisions (larger radius for coins)
    const collectRadius = 1.0;
    const magnetRadius = 5;
    
    for (const col of this.collectibles) {
      if (col.userData.collected) continue;
      if (col.position.z > 5 || col.position.z < -2) continue;
      
      const dist = playerPosition.distanceTo(col.position);
      
      if (dist < collectRadius) {
        col.userData.collected = true;
        col.visible = false;
        
        if (col.userData.type === CollectibleType.COIN || col.userData.type === 'coin') {
          result.coinsCollected++;
        } else {
          result.powerUp = col.userData.type;
        }
      }
    }
    
    return result;
  }

  reset() {
    // Return all objects to pools
    for (const obs of this.obstacles) {
      this._obstaclePool.release(obs);
      obs.visible = false;
    }
    this.obstacles = [];
    
    for (const col of this.collectibles) {
      if (col.userData.type === CollectibleType.COIN || col.userData.type === 'coin') {
        this._coinPool.release(col);
      } else {
        this._powerupPool.release(col);
      }
      col.visible = false;
    }
    this.collectibles = [];
    
    this.totalDistance = 0;
    this.currentSpeed = this.baseSpeed;
    this.difficulty = 0;
    this.nextObstacleZ = 15;
    this.nextChunkZ = 0;
  }

  getSpeed() {
    return this.currentSpeed;
  }

  getDistance() {
    return Math.floor(this.totalDistance);
  }

  dispose() {
    // Clean up all Three.js objects
    this.reset();
    
    // Dispose materials
    Object.values(this._materials).forEach(mat => mat.dispose());
    
    // Dispose geometries  
    Object.values(this._geometries).forEach(geom => geom.dispose());
  }
}
