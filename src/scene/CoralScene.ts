import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { ManifoldCoralMesh } from "../engine/mesh";
import type { CoralPalette } from "../engine/presets";
import { createCoralMaterial, updateCoralMaterialPalette } from "./coralShader";

export class CoralCathedralScene {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly controls: OrbitControls;

  private coralGeo: THREE.BufferGeometry;
  private coralMat: THREE.ShaderMaterial;
  private coralMesh: THREE.Mesh;
  private posAttr: THREE.BufferAttribute;
  private normAttr: THREE.BufferAttribute;
  private nutrAttr: THREE.BufferAttribute;
  private maxVertCapacity = 26000;

  private beamsGroup: THREE.Group;
  private snowGeo: THREE.BufferGeometry;
  private snowPositions: Float32Array;
  private snowSpeeds: Float32Array;
  private snowCount = 460;

  private plinthMat: THREE.ShaderMaterial;
  private currentGroup: THREE.Group;
  private currentLines: THREE.Line[] = [];
  private currentVector = new THREE.Vector3(0.5, 0.7, 0.2);
  private currentHighlight = 0.35;

  private clock = new THREE.Clock();
  private autoOrbit = true;

  constructor(container: HTMLElement, initialPalette: CoralPalette) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x041524);
    this.scene.fog = new THREE.FogExp2(0x041524, 0.068);

    this.camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      80
    );
    this.camera.position.set(0.8, 2.8, 7.8);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.target.set(0, 0.95, 0);
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 18.0;
    this.controls.maxPolarAngle = Math.PI * 0.56;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.75;

    // 1. Deep ocean cathedral gradient backdrop sphere
    this.scene.add(this.createOceanDome());

    // 2. Volumetric-style underwater caustic light shafts
    this.beamsGroup = this.createCausticBeams();
    this.scene.add(this.beamsGroup);

    // 3. Basalt seabed plinth with shimmering caustics
    const { mesh: plinth, mat: plinthMat } = this.createSeabedPlinth();
    this.plinthMat = plinthMat;
    this.scene.add(plinth);

    // 4. Floating marine snow / nutrient plankton
    this.snowPositions = new Float32Array(this.snowCount * 3);
    this.snowSpeeds = new Float32Array(this.snowCount);
    this.snowGeo = new THREE.BufferGeometry();
    this.scene.add(this.createMarineSnow());

    // 5. 3D Current streamlines visualizer
    this.currentGroup = new THREE.Group();
    this.initCurrentStreamlines();
    this.scene.add(this.currentGroup);

    // 6. Coral sculpture dynamic mesh
    this.coralGeo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(this.maxVertCapacity * 3), 3);
    this.normAttr = new THREE.BufferAttribute(new Float32Array(this.maxVertCapacity * 3), 3);
    this.nutrAttr = new THREE.BufferAttribute(new Float32Array(this.maxVertCapacity), 1);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.normAttr.setUsage(THREE.DynamicDrawUsage);
    this.nutrAttr.setUsage(THREE.DynamicDrawUsage);

    this.coralGeo.setAttribute("position", this.posAttr);
    this.coralGeo.setAttribute("normal", this.normAttr);
    this.coralGeo.setAttribute("aNutrient", this.nutrAttr);

    this.coralMat = createCoralMaterial(initialPalette);
    this.coralMesh = new THREE.Mesh(this.coralGeo, this.coralMat);
    this.coralMesh.frustumCulled = false;
    this.scene.add(this.coralMesh);
  }

  private createOceanDome(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(32, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x0c3d59) },
        uMid: { value: new THREE.Color(0x051c30) },
        uBot: { value: new THREE.Color(0x020b14) }
      },
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uBot;
        varying vec3 vPos;
        void main() {
          float h = normalize(vPos).y;
          vec3 col = mix(uBot, uMid, smoothstep(-0.35, 0.12, h));
          col = mix(col, uTop, smoothstep(0.08, 0.88, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    return new THREE.Mesh(geo, mat);
  }

  private createCausticBeams(): THREE.Group {
    const group = new THREE.Group();
    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0x4dd6e8) }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float vertical = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
          float shimmer = 0.65 + 0.35 * sin(vUv.x * 18.0 + uTime * 0.75 + vUv.y * 4.0);
          float alpha = vertical * shimmer * 0.045;
          gl_FragColor = vec4(uColor, alpha);
        }
      `
    });

    const configs = [
      { x: -2.4, z: -1.8, rTop: 0.45, rBot: 1.9, h: 12.5, rz: -0.18, rx: 0.12 },
      { x: 0.2, z: -2.2, rTop: 0.65, rBot: 2.3, h: 13.0, rz: -0.10, rx: 0.14 },
      { x: 2.2, z: -1.4, rTop: 0.4, rBot: 1.8, h: 12.0, rz: -0.22, rx: 0.08 },
      { x: -1.2, z: 1.4, rTop: 0.35, rBot: 1.5, h: 11.5, rz: -0.14, rx: -0.08 },
      { x: 1.5, z: 1.6, rTop: 0.4, rBot: 1.6, h: 11.5, rz: -0.16, rx: -0.1 }
    ];

    for (const c of configs) {
      const geo = new THREE.CylinderGeometry(c.rTop, c.rBot, c.h, 18, 1, true);
      const m = new THREE.Mesh(geo, beamMat);
      m.position.set(c.x, 4.4, c.z);
      m.rotation.set(c.rx, 0, c.rz);
      group.add(m);
    }

    group.userData.beamMat = beamMat;
    return group;
  }

  private createSeabedPlinth(): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
    const geo = new THREE.CircleGeometry(6.8, 64);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 }
      },
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vPos;
        void main() {
          float r = length(vPos.xz);
          float fade = smoothstep(6.6, 1.2, r);
          float wave1 = sin(vPos.x * 2.4 + uTime * 0.8 + sin(vPos.z * 2.1 - uTime * 0.6));
          float wave2 = cos(vPos.z * 2.8 - uTime * 0.7 + sin(vPos.x * 1.8 + uTime * 0.5));
          float caust = pow(clamp(1.0 - abs(wave1 + wave2) * 0.46, 0.0, 1.0), 3.6);
          float ring = smoothstep(0.06, 0.0, abs(r - 1.95)) * 0.22;
          vec3 baseCol = vec3(0.025, 0.085, 0.145);
          vec3 col = baseCol + vec3(0.32, 0.78, 0.88) * (caust * 0.22 + ring);
          gl_FragColor = vec4(col, fade * 0.92);
        }
      `
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = -0.84;
    return { mesh, mat };
  }

  private createMarineSnow(): THREE.Points {
    for (let i = 0; i < this.snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 11;
      this.snowPositions[i * 3 + 1] = Math.random() * 6.5 - 0.7;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 11;
      this.snowSpeeds[i] = 0.25 + Math.random() * 0.65;
    }
    this.snowGeo.setAttribute("position", new THREE.BufferAttribute(this.snowPositions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x9ce9f5,
      size: 0.045,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    return new THREE.Points(this.snowGeo, mat);
  }

  private initCurrentStreamlines(): void {
    const count = 10;
    for (let i = 0; i < count; i++) {
      const geo = new THREE.BufferGeometry();
      const pts = new Float32Array(18 * 3);
      geo.setAttribute("position", new THREE.BufferAttribute(pts, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const line = new THREE.Line(geo, mat);
      this.currentLines.push(line);
      this.currentGroup.add(line);
    }
    this.updateCurrentStreamlines(0);
  }

  private updateCurrentStreamlines(time: number): void {
    const dir = this.currentVector.clone().normalize();
    const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(dir, up).normalize();
    const ortho = new THREE.Vector3().crossVectors(right, dir).normalize();

    const segs = 18;
    for (let i = 0; i < this.currentLines.length; i++) {
      const line = this.currentLines[i];
      const mat = line.material as THREE.LineBasicMaterial;
      mat.opacity = this.currentHighlight;

      const angle = (i / this.currentLines.length) * Math.PI * 2;
      const radius = 1.65 + (i % 3) * 0.42;
      const ox = Math.cos(angle) * radius;
      const oy = Math.sin(angle) * radius;

      const posAttr = line.geometry.getAttribute("position") as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const phase = ((time * 0.42 + i * 0.37) % 1.0) * 2.0 - 1.0;

      for (let s = 0; s < segs; s++) {
        const u = s / (segs - 1);
        const along = (u - 0.5) * 3.4 + phase * 1.1;
        const wave = Math.sin(u * 5.0 - time * 2.4 + i) * 0.16;
        const px = dir.x * along + right.x * (ox + wave) + ortho.x * (oy + wave * 0.5);
        const py = 0.35 + dir.y * along + right.y * (ox + wave) + ortho.y * (oy + wave * 0.5);
        const pz = dir.z * along + right.z * (ox + wave) + ortho.z * (oy + wave * 0.5);
        arr[s * 3] = px;
        arr[s * 3 + 1] = Math.max(-0.75, py);
        arr[s * 3 + 2] = pz;
      }
      posAttr.needsUpdate = true;
    }
  }

  public setPalette(palette: CoralPalette): void {
    updateCoralMaterialPalette(this.coralMat, palette);
  }

  public setCurrentVector(x: number, y: number, z: number): void {
    this.currentVector.set(x, y, z);
  }

  public setCurrentHighlight(active: boolean): void {
    this.currentHighlight = active ? 0.68 : 0.22;
  }

  public setAutoOrbit(enabled: boolean): void {
    this.autoOrbit = enabled;
    this.controls.autoRotate = enabled;
  }

  public setCameraOrbit(azimuth: number, polar: number, distance: number, targetY?: number): void {
    if (targetY !== undefined) this.controls.target.set(0, targetY, 0);
    const target = this.controls.target;
    const sinP = Math.sin(polar);
    this.camera.position.set(
      target.x + distance * sinP * Math.sin(azimuth),
      target.y + distance * Math.cos(polar),
      target.z + distance * sinP * Math.cos(azimuth)
    );
    this.controls.update();
  }

  /**
   * Uploads the current ManifoldCoralMesh buffers to the GPU without reallocating unless needed.
   */
  public syncMesh(mesh: ManifoldCoralMesh): void {
    const vCount = mesh.vertexCount;
    const fCount = mesh.faceCount;

    if (vCount > this.maxVertCapacity) {
      this.maxVertCapacity = Math.max(vCount * 2, 32768);
      this.posAttr = new THREE.BufferAttribute(new Float32Array(this.maxVertCapacity * 3), 3);
      this.normAttr = new THREE.BufferAttribute(new Float32Array(this.maxVertCapacity * 3), 3);
      this.nutrAttr = new THREE.BufferAttribute(new Float32Array(this.maxVertCapacity), 1);
      this.posAttr.setUsage(THREE.DynamicDrawUsage);
      this.normAttr.setUsage(THREE.DynamicDrawUsage);
      this.nutrAttr.setUsage(THREE.DynamicDrawUsage);
      this.coralGeo.setAttribute("position", this.posAttr);
      this.coralGeo.setAttribute("normal", this.normAttr);
      this.coralGeo.setAttribute("aNutrient", this.nutrAttr);
    }

    (this.posAttr.array as Float32Array).set(mesh.positions.subarray(0, vCount * 3));
    (this.normAttr.array as Float32Array).set(mesh.normals.subarray(0, vCount * 3));
    (this.nutrAttr.array as Float32Array).set(mesh.nutrient.subarray(0, vCount));
    this.posAttr.needsUpdate = true;
    this.normAttr.needsUpdate = true;
    this.nutrAttr.needsUpdate = true;

    const idxCount = fCount * 3;
    let indexAttr = this.coralGeo.getIndex();
    if (!indexAttr || indexAttr.array.length < idxCount) {
      const cap = Math.max(idxCount * 2, 65536 * 3);
      indexAttr = new THREE.BufferAttribute(new Uint32Array(cap), 1);
      indexAttr.setUsage(THREE.DynamicDrawUsage);
      this.coralGeo.setIndex(indexAttr);
    }
    const idxArr = indexAttr.array as Uint32Array;
    for (let i = 0; i < idxCount; i++) {
      idxArr[i] = mesh.faces[i];
    }
    indexAttr.needsUpdate = true;
    this.coralGeo.setDrawRange(0, idxCount);
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public renderFrame(): void {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    this.coralMat.uniforms.uTime.value = elapsed;
    this.plinthMat.uniforms.uTime.value = elapsed;
    const beamMat = this.beamsGroup.userData.beamMat as THREE.ShaderMaterial;
    beamMat.uniforms.uTime.value = elapsed;
    this.beamsGroup.rotation.y = Math.sin(elapsed * 0.14) * 0.12;

    // Advect marine snow gently along the live current vector
    const cur = this.currentVector;
    const pos = this.snowPositions;
    for (let i = 0; i < this.snowCount; i++) {
      const i3 = i * 3;
      const spd = this.snowSpeeds[i] * dt * 0.45;
      pos[i3] += cur.x * spd + Math.sin(elapsed * 0.8 + i) * dt * 0.04;
      pos[i3 + 1] += cur.y * spd * 0.65;
      pos[i3 + 2] += cur.z * spd + Math.cos(elapsed * 0.7 + i) * dt * 0.04;

      if (pos[i3] > 5.5) pos[i3] -= 11;
      if (pos[i3] < -5.5) pos[i3] += 11;
      if (pos[i3 + 1] > 5.8) pos[i3 + 1] -= 6.5;
      if (pos[i3 + 1] < -0.7) pos[i3 + 1] += 6.5;
      if (pos[i3 + 2] > 5.5) pos[i3 + 2] -= 11;
      if (pos[i3 + 2] < -5.5) pos[i3 + 2] += 11;
    }
    (this.snowGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;

    this.updateCurrentStreamlines(elapsed);

    this.controls.autoRotate = this.autoOrbit;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
