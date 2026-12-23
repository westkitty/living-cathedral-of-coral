import * as THREE from "three";
import type { CoralPalette } from "../engine/presets";

const VERT = /* glsl */ `
  attribute float aNutrient;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vNutrient;

  void main() {
    vNutrient = aNutrient;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uRimColor;
  uniform vec3 uSssColor;
  uniform vec3 uCausticTint;
  uniform vec3 uLightDir;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vNutrient;

  // Dual-layer procedural underwater caustic pattern
  float causticPattern(vec2 uv, float t) {
    vec2 p = uv * 2.1;
    float w1 = sin(p.x * 2.3 + t * 0.9 + sin(p.y * 1.9 - t * 0.7));
    float w2 = sin(p.y * 2.7 - t * 0.8 + cos(p.x * 2.1 + t * 0.6));
    float w3 = sin((p.x + p.y) * 1.8 + t * 0.5);
    float c = abs(w1 + w2 * 0.7 + w3 * 0.45);
    return pow(clamp(1.0 - c * 0.48, 0.0, 1.0), 3.4);
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uLightDir);
    vec3 L2 = normalize(vec3(-0.65, 0.35, -0.55));

    // Base organic gradient driven by nutrient exposure + height
    float hFactor = clamp((vWorldPos.y + 0.85) * 0.38, 0.0, 1.0);
    float tipFactor = clamp(vNutrient * 0.78 + hFactor * 0.32, 0.0, 1.0);
    vec3 albedo = mix(uCoreColor, uMidColor, smoothstep(0.08, 0.58, tipFactor));
    albedo = mix(albedo, uRimColor, smoothstep(0.55, 0.96, tipFactor));

    // Wrap diffuse lighting for soft organic porcelain-coral feel
    float ndl = dot(N, L);
    float wrapDiff = clamp((ndl + 0.52) / 1.52, 0.0, 1.0);
    float fillDiff = clamp((dot(N, L2) + 0.35) / 1.35, 0.0, 1.0) * 0.32;

    // Backlit subsurface scattering (SSS) approximation
    vec3 backLightDir = normalize(L + N * 0.42);
    float backScatter = pow(clamp(dot(V, -backLightDir), 0.0, 1.0), 2.6);
    float thinness = clamp(0.32 + tipFactor * 0.72, 0.0, 1.0);
    vec3 sss = uSssColor * (backScatter * 0.78 + pow(1.0 - abs(dot(N, V)), 2.2) * 0.28) * thinness;

    // Soft wet specular highlight
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 38.0) * 0.22;

    // Animated underwater caustics shimmering across upward-facing ruffles
    float upMask = smoothstep(-0.15, 0.85, N.y);
    float caust1 = causticPattern(vWorldPos.xz + vWorldPos.y * 0.18, uTime);
    float caust2 = causticPattern(vWorldPos.xz * 1.45 - vec2(0.4, 0.2), -uTime * 0.75);
    float caust = (caust1 * 0.65 + caust2 * 0.35) * upMask;

    // Deep-sea ambient + Fresnel rim
    vec3 ambient = mix(vec3(0.04, 0.11, 0.18), vec3(0.11, 0.26, 0.34), N.y * 0.5 + 0.5) * albedo;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
    vec3 rimGlow = mix(uRimColor, uCausticTint, 0.45) * fresnel * 0.34;

    vec3 color =
      ambient * 0.65 +
      albedo * (wrapDiff * 0.88 + fillDiff) +
      sss +
      vec3(0.75, 0.94, 1.0) * spec +
      uCausticTint * caust * 0.42 +
      rimGlow;

    // Exponential underwater depth fog
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
    color = mix(color, uFogColor, clamp(fogFactor, 0.0, 0.85));

    // Gentle filmic tone curve
    color = color / (color + vec3(0.82));
    color = pow(max(color, vec3(0.0)), vec3(0.95));

    gl_FragColor = vec4(color, 1.0);
  }
`;

export function createCoralMaterial(palette: CoralPalette): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(...palette.core) },
      uMidColor: { value: new THREE.Color(...palette.mid) },
      uRimColor: { value: new THREE.Color(...palette.rim) },
      uSssColor: { value: new THREE.Color(...palette.sss) },
      uCausticTint: { value: new THREE.Color(...palette.causticTint) },
      uLightDir: { value: new THREE.Vector3(0.32, 0.92, 0.38).normalize() },
      uFogColor: { value: new THREE.Color(0x041524) },
      uFogDensity: { value: 0.068 }
    },
    side: THREE.FrontSide
  });
}

export function updateCoralMaterialPalette(mat: THREE.ShaderMaterial, palette: CoralPalette): void {
  (mat.uniforms.uCoreColor.value as THREE.Color).setRGB(...palette.core);
  (mat.uniforms.uMidColor.value as THREE.Color).setRGB(...palette.mid);
  (mat.uniforms.uRimColor.value as THREE.Color).setRGB(...palette.rim);
  (mat.uniforms.uSssColor.value as THREE.Color).setRGB(...palette.sss);
  (mat.uniforms.uCausticTint.value as THREE.Color).setRGB(...palette.causticTint);
}
