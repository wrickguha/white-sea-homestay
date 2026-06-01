import { Injectable, ElementRef, PLATFORM_ID, Inject, NgZone, effect } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import * as THREE from 'three';
import { ThemeService, DayNightTheme } from './theme.service';

@Injectable({
  providedIn: 'root'
})
export class ThreeService {
  private canvas: HTMLCanvasElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  
  // Lights
  private ambientLight: THREE.AmbientLight | null = null;
  private sunLight: THREE.DirectionalLight | null = null;
  private moonLight: THREE.DirectionalLight | null = null;
  
  // Objects
  private terrain: THREE.Mesh | null = null;
  private forest: THREE.InstancedMesh | null = null;
  private clouds: THREE.Group | null = null;
  private particles: THREE.Points | null = null;
  
  // Interaction
  private mouse = { x: 0, y: 0 };
  private targetMouse = { x: 0, y: 0 };
  
  // Animation ID
  private animationFrameId: number | null = null;

  constructor(
    private themeService: ThemeService,
    private ngZone: NgZone,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    if (isPlatformBrowser(this.platformId)) {
      // Set up responsive transition triggers when the Day/Night theme updates
      effect(() => {
        const theme = this.themeService.theme();
        this.transitionTheme(theme);
      });
    }
  }

  /**
   * Initializes the WebGL canvas and scene.
   */
  init(canvasRef: ElementRef<HTMLCanvasElement>) {
    if (!isPlatformBrowser(this.platformId)) return;
    
    this.canvas = canvasRef.nativeElement;
    
    this.ngZone.runOutsideAngular(() => {
      this.createScene();
      this.animate();
    });
    
    window.addEventListener('resize', this.onResize);
    window.addEventListener('mousemove', this.onMouseMove);
  }

  /**
   * Destroys the WebGL context and releases resources.
   */
  destroy() {
    if (!isPlatformBrowser(this.platformId)) return;
    
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('mousemove', this.onMouseMove);
    
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
    }
    
    // Dispose resources
    this.scene?.traverse((obj: any) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((mat: any) => mat.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    
    this.renderer?.dispose();
  }

  /**
   * Procedural terrain height function using a combination of sine/cosine waves.
   */
  private getTerrainHeight(x: number, z: number): number {
    return (
      Math.sin(x * 0.04) * Math.cos(z * 0.04) * 8 +
      Math.sin(x * 0.015) * Math.sin(z * 0.015) * 18 +
      Math.cos(x * 0.08) * Math.sin(z * 0.08) * 3
    );
  }

  private createScene() {
    if (!this.canvas) return;

    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;

    // 1. Scene & Setup
    this.scene = new THREE.Scene();
    
    // Initial color matches current theme
    const isNight = this.themeService.theme() === 'night';
    const initBgColor = isNight ? 0x0a120f : 0xe3ebe7;
    
    this.scene.background = new THREE.Color(initBgColor);
    this.scene.fog = new THREE.FogExp2(initBgColor, 0.007);

    // 2. Camera
    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    this.camera.position.set(0, 25, 80);
    this.camera.lookAt(0, 10, 0);

    // 3. Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    // 4. Lights
    this.ambientLight = new THREE.AmbientLight(0xffffff, isNight ? 0.15 : 0.8);
    this.scene.add(this.ambientLight);

    // Sun (Day Light)
    this.sunLight = new THREE.DirectionalLight(0xfff7e6, isNight ? 0 : 1.2);
    this.sunLight.position.set(50, 40, 20);
    this.scene.add(this.sunLight);

    // Moon (Night Light)
    this.moonLight = new THREE.DirectionalLight(0xa5c5e8, isNight ? 0.6 : 0);
    this.moonLight.position.set(-50, 30, -20);
    this.scene.add(this.moonLight);

    // 5. Procedural Mountain Terrain
    const terrainGeo = new THREE.PlaneGeometry(300, 300, 100, 100);
    terrainGeo.rotateX(-Math.PI / 2); // Make horizontal

    const posAttr = terrainGeo.attributes['position'];
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = this.getTerrainHeight(x, z);
      posAttr.setY(i, y);
    }
    terrainGeo.computeVertexNormals();

    // Custom dark-green mountain material
    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0x182c23,
      roughness: 0.9,
      metalness: 0.1,
      flatShading: true
    });
    this.terrain = new THREE.Mesh(terrainGeo, terrainMat);
    this.scene.add(this.terrain);

    // 6. Instanced Forest (Pine Trees)
    this.createForest();

    // 7. Volumetric Floating Clouds
    this.createClouds();

    // 8. Particle System (Embers / Floating Needles)
    this.createParticles(isNight);
  }

  private createForest() {
    if (!this.scene) return;

    // Single Tree design (Trunk + 3 Conical Layers)
    const treeGeo = new THREE.ConeGeometry(2, 6, 5);
    treeGeo.translate(0, 3, 0); // Center at base

    const treeMat = new THREE.MeshStandardMaterial({
      color: 0x0f2017,
      roughness: 0.8,
      flatShading: true
    });

    const forestCount = 180;
    this.forest = new THREE.InstancedMesh(treeGeo, treeMat, forestCount);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < forestCount; i++) {
      // Distribute randomly in a circular area
      const angle = Math.random() * Math.PI * 2;
      const radius = 30 + Math.random() * 90;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      
      const y = this.getTerrainHeight(x, z) - 0.5; // Slightly embed trunk

      dummy.position.set(x, y, z);
      
      // Random scaling for natural variance
      const scale = 0.5 + Math.random() * 1.5;
      dummy.scale.set(scale, scale * (0.8 + Math.random() * 0.4), scale);
      dummy.rotation.y = Math.random() * Math.PI;

      dummy.updateMatrix();
      this.forest.setMatrixAt(i, dummy.matrix);
    }
    this.forest.instanceMatrix.needsUpdate = true;
    this.scene.add(this.forest);
  }

  private createClouds() {
    if (!this.scene) return;

    this.clouds = new THREE.Group();
    const cloudGeo = new THREE.DodecahedronGeometry(8, 1);
    
    // Smooth white cloud material
    const cloudMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.35
    });

    const cloudCount = 8;
    for (let i = 0; i < cloudCount; i++) {
      const cloud = new THREE.Mesh(cloudGeo, cloudMat);
      
      // Position high in the sky
      const x = -100 + Math.random() * 200;
      const y = 30 + Math.random() * 15;
      const z = -60 + Math.random() * 80;
      
      cloud.position.set(x, y, z);
      
      // Flatten cloud
      cloud.scale.set(2 + Math.random() * 2, 0.6 + Math.random() * 0.4, 1.2 + Math.random() * 0.8);
      this.clouds.add(cloud);
    }
    this.scene.add(this.clouds);
  }

  private createParticles(isNight: boolean) {
    if (!this.scene) return;

    const particleCount = 200;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const speeds = new Float32Array(particleCount);

    for (let i = 0; i < particleCount * 3; i += 3) {
      positions[i] = (Math.random() - 0.5) * 200; // x
      positions[i + 1] = 5 + Math.random() * 45;   // y
      positions[i + 2] = (Math.random() - 0.5) * 200; // z
      speeds[i / 3] = 0.05 + Math.random() * 0.08;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    // Custom glowing particle canvas
    const pColor = isNight ? 0xd4af37 : 0x6e9384; // Golden embers at night, green needles in day
    const material = new THREE.PointsMaterial({
      color: pColor,
      size: isNight ? 0.8 : 0.4,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending
    });

    this.particles = new THREE.Points(geometry, material);
    (this.particles as any).userData = { speeds };
    this.scene.add(this.particles);
  }

  /**
   * Animates the rendering loop, moving particles, clouds, and adapting camera to mouse.
   */
  private animate = () => {
    this.animationFrameId = requestAnimationFrame(this.animate);

    if (!this.renderer || !this.scene || !this.camera) return;

    const time = Date.now() * 0.001;

    // 1. Move Clouds slowly across the sky
    if (this.clouds) {
      this.clouds.children.forEach((cloud, index) => {
        cloud.position.x += 0.02 * (1 + (index % 3) * 0.2);
        // Reset if drifted past screen boundary
        if (cloud.position.x > 150) {
          cloud.position.x = -150;
        }
        // Micro floating height
        cloud.position.y += Math.sin(time + index) * 0.005;
      });
    }

    // 2. Animate Particles
    if (this.particles) {
      const positions = this.particles.geometry.attributes['position'].array as Float32Array;
      const speeds = (this.particles as any).userData.speeds;
      
      for (let i = 0; i < positions.length; i += 3) {
        positions[i + 1] -= speeds[i / 3]; // Float down
        positions[i] += Math.sin(time + i) * 0.02; // Sway left/right

        // Reset particle if it hits ground level
        if (positions[i + 1] < 0) {
          positions[i + 1] = 50;
          positions[i] = (Math.random() - 0.5) * 200;
        }
      }
      this.particles.geometry.attributes['position'].needsUpdate = true;
    }

    // 3. Smooth Camera easing towards user's mouse position (ambient spotlight effect)
    this.mouse.x += (this.targetMouse.x - this.mouse.x) * 0.05;
    this.mouse.y += (this.targetMouse.y - this.mouse.y) * 0.05;

    this.camera.position.x = this.mouse.x * 20;
    this.camera.position.y = 25 - this.mouse.y * 10;
    this.camera.lookAt(0, 10, 0);

    this.renderer.render(this.scene, this.camera);
  };

  /**
   * Resizes viewport when browser dimensions change.
   */
  private onResize = () => {
    if (!this.canvas || !this.renderer || !this.camera) return;
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    
    this.renderer.setSize(width, height, false);
  };

  private onMouseMove = (e: MouseEvent) => {
    // Normalise mouse between -1 and 1
    this.targetMouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.targetMouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  };

  /**
   * interpolates lighting and fog colors when Day/Night theme toggles.
   */
  private transitionTheme(theme: DayNightTheme) {
    if (!this.scene || !this.ambientLight || !this.sunLight || !this.moonLight) return;

    const isNight = theme === 'night';
    const targetBg = new THREE.Color(isNight ? 0x0a120f : 0xe3ebe7);
    
    // We can use GSAP inside the service to smoothly animate these values
    import('gsap').then(({ default: gsap }) => {
      // 1. Sky Background and Fog color crossfade
      gsap.to(this.scene!.background as THREE.Color, {
        r: targetBg.r,
        g: targetBg.g,
        b: targetBg.b,
        duration: 2.0,
        ease: 'power2.out'
      });
      
      const fogColor = (this.scene!.fog as THREE.FogExp2).color;
      gsap.to(fogColor, {
        r: targetBg.r,
        g: targetBg.g,
        b: targetBg.b,
        duration: 2.0,
        ease: 'power2.out'
      });

      // 2. Light Intensities fading
      gsap.to(this.ambientLight!, {
        intensity: isNight ? 0.15 : 0.8,
        duration: 2.0,
        ease: 'power2.out'
      });

      gsap.to(this.sunLight!, {
        intensity: isNight ? 0.0 : 1.2,
        duration: 2.0,
        ease: 'power2.out'
      });

      gsap.to(this.moonLight!, {
        intensity: isNight ? 0.6 : 0.0,
        duration: 2.0,
        ease: 'power2.out'
      });

      // 3. Update particle color & size
      if (this.particles) {
        const mat = this.particles.material as THREE.PointsMaterial;
        const targetColor = new THREE.Color(isNight ? 0xd4af37 : 0x6e9384);
        
        gsap.to(mat.color, {
          r: targetColor.r,
          g: targetColor.g,
          b: targetColor.b,
          duration: 2.0
        });
        
        gsap.to(mat, {
          size: isNight ? 0.8 : 0.4,
          duration: 2.0
        });
      }
    });
  }
}
