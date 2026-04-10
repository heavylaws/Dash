// ============================================
// DASH — Environment Effects
// Background, fog, skybox, neon grids
// ============================================

import * as THREE from 'three';

// Biome definitions
const BIOMES = [
  {
    name: 'Neon Grid',
    skyTop: new THREE.Color(0x0f0a3a),
    skyMid: new THREE.Color(0x2a1055),
    skyBottom: new THREE.Color(0x3a1040),
    horizonGlow: new THREE.Vector3(0.5, 0.1, 0.8),
    fog: new THREE.Color(0x0f0a1e),
    fogDensity: 0.006,
  },
  {
    name: 'Sunset Highway',
    skyTop: new THREE.Color(0x1a0520),
    skyMid: new THREE.Color(0x5a1a20),
    skyBottom: new THREE.Color(0xff6b2d),
    horizonGlow: new THREE.Vector3(0.6, 0.15, 0.05),
    fog: new THREE.Color(0x1a0a0a),
    fogDensity: 0.006,
  },
  {
    name: 'Deep Ocean',
    skyTop: new THREE.Color(0x020815),
    skyMid: new THREE.Color(0x0a2030),
    skyBottom: new THREE.Color(0x0a1525),
    horizonGlow: new THREE.Vector3(0.0, 0.3, 0.4),
    fog: new THREE.Color(0x050f1a),
    fogDensity: 0.012,
  },
  {
    name: 'Void Storm',
    skyTop: new THREE.Color(0x000000),
    skyMid: new THREE.Color(0x0a0005),
    skyBottom: new THREE.Color(0x200008),
    horizonGlow: new THREE.Vector3(0.5, 0.0, 0.1),
    fog: new THREE.Color(0x050005),
    fogDensity: 0.005,
  },
];

export class EnvironmentFX {
  constructor(scene) {
    this.scene = scene;
    this.objects = [];
    
    // Biome system
    this._currentBiomeIndex = 0;
    this._targetBiomeIndex = 0;
    this._biomeTransition = 1; // 1 = fully transitioned
    this._biomeTransitionSpeed = 0.4; // lerp per second
    this._lastBiomeDistance = 0;
    this._biomeInterval = 500;
    
    // Current interpolated colors
    this._currentSkyTop = BIOMES[0].skyTop.clone();
    this._currentSkyMid = BIOMES[0].skyMid.clone();
    this._currentSkyBottom = BIOMES[0].skyBottom.clone();
    this._currentHorizonGlow = BIOMES[0].horizonGlow.clone();
    this._currentFogColor = BIOMES[0].fog.clone();
    this._currentFogDensity = BIOMES[0].fogDensity;
    
    this._createSkybox();
    this._createStars();
    this._createMountains();
    this._createCityline();
    this._createFog();
  }

  // Call this to check if biome should change based on distance
  checkBiomeTransition(distance) {
    const biomeIndex = Math.min(
      BIOMES.length - 1,
      Math.floor(distance / this._biomeInterval)
    );
    
    if (biomeIndex !== this._targetBiomeIndex) {
      this._currentBiomeIndex = this._targetBiomeIndex;
      this._targetBiomeIndex = biomeIndex;
      this._biomeTransition = 0;
    }
  }

  getCurrentBiomeName() {
    return BIOMES[this._targetBiomeIndex].name;
  }

  _createSkybox() {
    const skyGeom = new THREE.SphereGeometry(400, 32, 32);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTime: { value: 0 },
        uTopColor: { value: this._currentSkyTop },
        uMidColor: { value: this._currentSkyMid },
        uBottomColor: { value: this._currentSkyBottom },
        uBeatIntensity: { value: 0 },
        uHorizonGlow: { value: this._currentHorizonGlow },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uBottomColor;
        uniform float uTime;
        uniform float uBeatIntensity;
        uniform vec3 uHorizonGlow;
        varying vec3 vWorldPosition;
        
        void main() {
          float height = normalize(vWorldPosition).y;
          vec3 color;
          if (height > 0.0) {
            color = mix(uMidColor, uTopColor, height);
          } else {
            color = mix(uMidColor, uBottomColor, -height);
          }
          // Beat pulse
          color += vec3(0.02, 0.0, 0.05) * uBeatIntensity;
          // Horizon glow
          float horizonGlowAmount = exp(-abs(height) * 8.0) * 0.15;
          color += uHorizonGlow * horizonGlowAmount;
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });
    
    this.sky = new THREE.Mesh(skyGeom, skyMat);
    this.scene.add(this.sky);
  }

  _createStars() {
    const count = 500;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.8 + 0.2);
      const r = 300 + Math.random() * 50;
      
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      
      sizes[i] = Math.random() * 2 + 0.5;
    }
    
    const starGeom = new THREE.BufferGeometry();
    starGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeom.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    
    const starMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 1.5,
      transparent: true,
      opacity: 0.6,
      sizeAttenuation: true,
    });
    
    this.stars = new THREE.Points(starGeom, starMat);
    this.scene.add(this.stars);
  }

  _createMountains() {
    const mountainGroup = new THREE.Group();
    
    const createMountainRange = (distance, height, color, opacity) => {
      const count = 15;
      const spread = 300;
      
      for (let i = 0; i < count; i++) {
        const w = 20 + Math.random() * 30;
        const h = height * (0.5 + Math.random() * 0.5);
        
        const shape = new THREE.Shape();
        shape.moveTo(-w / 2, 0);
        shape.lineTo(0, h);
        shape.lineTo(w / 2, 0);
        shape.closePath();
        
        const geom = new THREE.ShapeGeometry(shape);
        const mat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          side: THREE.DoubleSide,
        });
        
        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.set(
          (i / count - 0.5) * spread,
          0,
          distance
        );
        mountainGroup.add(mesh);
      }
    };
    
    createMountainRange(200, 40, 0x0f0f3a, 0.8);
    createMountainRange(150, 30, 0x15153e, 0.6);
    createMountainRange(120, 20, 0x1a1a4a, 0.4);
    
    this.mountains = mountainGroup;
    this.scene.add(mountainGroup);
  }

  _createCityline() {
    const cityGroup = new THREE.Group();
    const buildingCount = 30;
    
    for (let i = 0; i < buildingCount; i++) {
      const w = 3 + Math.random() * 6;
      const h = 8 + Math.random() * 25;
      const d = 3 + Math.random() * 4;
      
      const buildingGeom = new THREE.BoxGeometry(w, h, d);
      const buildingMat = new THREE.MeshBasicMaterial({
        color: 0x0a0a20,
        transparent: true,
        opacity: 0.9,
      });
      
      const building = new THREE.Mesh(buildingGeom, buildingMat);
      building.position.set(
        (i / buildingCount - 0.5) * 200,
        h / 2,
        100 + Math.random() * 30
      );
      cityGroup.add(building);
      
      const windowRows = Math.floor(h / 2);
      const windowCols = Math.floor(w / 1.5);
      for (let row = 0; row < windowRows; row++) {
        for (let col = 0; col < windowCols; col++) {
          if (Math.random() > 0.4) continue;
          
          const windowGeom = new THREE.PlaneGeometry(0.6, 0.8);
          const windowColors = [0x00f5ff, 0xb44dff, 0xff2d7b, 0xffe600];
          const windowMat = new THREE.MeshBasicMaterial({
            color: windowColors[Math.floor(Math.random() * windowColors.length)],
            transparent: true,
            opacity: 0.3 + Math.random() * 0.4,
          });
          
          const windowMesh = new THREE.Mesh(windowGeom, windowMat);
          windowMesh.position.set(
            (col / windowCols - 0.5) * w * 0.8,
            (row / windowRows - 0.5) * h * 0.8,
            d / 2 + 0.01
          );
          building.add(windowMesh);
        }
      }
    }
    
    cityGroup.position.z = 80;
    this.city = cityGroup;
    this.scene.add(cityGroup);
  }

  _createFog() {
    this.scene.fog = new THREE.FogExp2(0x0a0a1a, 0.008);
  }

  update(deltaTime, beatIntensity = 0, playerSpeed = 0, distance = 0) {
    const time = performance.now() * 0.001;
    
    // Check biome transition
    if (distance > 0) {
      this.checkBiomeTransition(distance);
    }
    
    // Animate biome transition
    if (this._biomeTransition < 1) {
      this._biomeTransition = Math.min(1, this._biomeTransition + this._biomeTransitionSpeed * deltaTime);
      
      const from = BIOMES[this._currentBiomeIndex];
      const to = BIOMES[this._targetBiomeIndex];
      const t = this._biomeTransition;
      
      // Smooth easing
      const eased = t * t * (3 - 2 * t); // smoothstep
      
      // Lerp sky colors
      this._currentSkyTop.lerpColors(from.skyTop, to.skyTop, eased);
      this._currentSkyMid.lerpColors(from.skyMid, to.skyMid, eased);
      this._currentSkyBottom.lerpColors(from.skyBottom, to.skyBottom, eased);
      this._currentHorizonGlow.lerpVectors(from.horizonGlow, to.horizonGlow, eased);
      this._currentFogColor.lerpColors(from.fog, to.fog, eased);
      this._currentFogDensity = from.fogDensity + (to.fogDensity - from.fogDensity) * eased;
      
      // Apply fog
      if (this.scene.fog) {
        this.scene.fog.color.copy(this._currentFogColor);
        this.scene.fog.density = this._currentFogDensity;
      }
      
      // Update scene background to match fog
      this.scene.background = this._currentFogColor.clone();
    }
    
    // Update sky shader
    if (this.sky) {
      this.sky.material.uniforms.uTime.value = time;
      this.sky.material.uniforms.uBeatIntensity.value = beatIntensity;
      this.sky.material.uniforms.uTopColor.value = this._currentSkyTop;
      this.sky.material.uniforms.uMidColor.value = this._currentSkyMid;
      this.sky.material.uniforms.uBottomColor.value = this._currentSkyBottom;
      this.sky.material.uniforms.uHorizonGlow.value = this._currentHorizonGlow;
    }
    
    // Twinkle stars
    if (this.stars) {
      this.stars.rotation.y += deltaTime * 0.01;
      this.stars.material.opacity = 0.4 + 0.2 * Math.sin(time * 0.5);
    }
    
    // Parallax
    if (this.mountains) {
      this.mountains.rotation.y += deltaTime * 0.002;
    }
  }

  dispose() {
    this.scene.remove(this.sky);
    this.scene.remove(this.stars);
    this.scene.remove(this.mountains);
    this.scene.remove(this.city);
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.stars.geometry.dispose();
    this.stars.material.dispose();
  }
}
