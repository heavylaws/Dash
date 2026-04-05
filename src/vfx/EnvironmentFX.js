// ============================================
// DASH — Environment Effects
// Background, fog, skybox, neon grids
// ============================================

import * as THREE from 'three';

export class EnvironmentFX {
  constructor(scene) {
    this.scene = scene;
    this.objects = [];
    
    this._createSkybox();
    this._createStars();
    this._createMountains();
    this._createCityline();
    this._createFog();
  }

  _createSkybox() {
    // Gradient sky using a large sphere
    const skyGeom = new THREE.SphereGeometry(400, 32, 32);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTime: { value: 0 },
        uTopColor: { value: new THREE.Color(0x0a0a2e) },
        uMidColor: { value: new THREE.Color(0x1a0a3e) },
        uBottomColor: { value: new THREE.Color(0x2a0a1e) },
        uBeatIntensity: { value: 0 },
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
          // Subtle horizon glow
          float horizonGlow = exp(-abs(height) * 8.0) * 0.15;
          color += vec3(0.3, 0.0, 0.5) * horizonGlow;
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
      const phi = Math.acos(Math.random() * 0.8 + 0.2); // Mostly above horizon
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
    // Parallax distant mountains (simple triangles)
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
    // Distant city silhouette with glowing windows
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
      
      // Glowing windows (small emissive planes)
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
    
    // Position city far back
    cityGroup.position.z = 80;
    this.city = cityGroup;
    this.scene.add(cityGroup);
  }

  _createFog() {
    // Use scene fog for depth
    this.scene.fog = new THREE.FogExp2(0x0a0a1a, 0.008);
  }

  update(deltaTime, beatIntensity = 0, playerSpeed = 0) {
    const time = performance.now() * 0.001;
    
    // Update sky shader
    if (this.sky) {
      this.sky.material.uniforms.uTime.value = time;
      this.sky.material.uniforms.uBeatIntensity.value = beatIntensity;
    }
    
    // Twinkle stars
    if (this.stars) {
      this.stars.rotation.y += deltaTime * 0.01;
      this.stars.material.opacity = 0.4 + 0.2 * Math.sin(time * 0.5);
    }
    
    // Parallax - slow movement of background elements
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
