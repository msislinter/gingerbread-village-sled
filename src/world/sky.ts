import * as THREE from 'three';
import { getZoneForDistance, LAP_DISTANCE, VILLAGE_ZONES } from '../game/constants';

function palette(top: number, middle: number, horizon: number, light: number, aurora = 0) {
  return {
    top: new THREE.Color(top), middle: new THREE.Color(middle),
    horizon: new THREE.Color(horizon), light: new THREE.Color(light), aurora,
  };
}

const skies = {
  summit_cottages: palette(0x102862, 0x3269b8, 0xb1d7ff, 0x8bb8ff),
  candy_lane: palette(0x63368e, 0xd467a1, 0xffd4b5, 0xffbfd3),
  chocolate_bridge: palette(0x452951, 0xd05c44, 0xffbf58, 0xffc78c),
  gingerbread_plaza: palette(0x171344, 0x673e94, 0xf8988c, 0xe1abff),
  starlight_valley: palette(0x050f34, 0x123561, 0x4e98ab, 0x589ecd, 1),
};

export function skyBlend(distance: number) {
  const radius = 18;
  const near = getZoneForDistance(distance - radius).id;
  const ahead = getZoneForDistance(distance + radius);
  const next = VILLAGE_ZONES.find(zone => zone.id === ahead.id)!;
  const boundary = (ahead.lap - 1 + next.startProgress) * LAP_DISTANCE;
  const mix = THREE.MathUtils.smoothstep(distance, boundary - radius, boundary + radius);
  return { near, far: ahead.id, mix };
}

export class VillageSky {
  readonly fog = new THREE.FogExp2(0x6b96d6, 0.009);
  private readonly hemi = new THREE.HemisphereLight(0x8bb8ff, 0xdceaff, 1.22);
  private readonly uniforms = {
    topColor: { value: new THREE.Color() },
    midColor: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    aurora: { value: 0 },
    time: { value: 0 },
  };

  constructor(scene: THREE.Scene) {
    scene.fog = this.fog;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(245, 32, 20), new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 direction;
        void main() {
          direction = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }
      `,
      fragmentShader: `
        varying vec3 direction;
        uniform vec3 topColor, midColor, horizon;
        uniform float aurora, time;
        void main() {
          vec3 n = normalize(direction);
          float y = n.y;
          vec3 sky = mix(horizon, midColor, smoothstep(-.04, .13, y));
          sky = mix(sky, topColor, smoothstep(.09, .32, y));
          if (aurora > 0.) {
            float x = n.x + time * .02;
            float wave = y - .14 - .044 * sin(10. * x) - .02 * cos(21. * x + time * .38);
            float glow = exp(-abs(wave) * 18.) * smoothstep(-.026, .005, wave);
            float rays = .74 + .15 * sin(x * 180.) + .11 * sin(x * 93. + y * 12.);
            sky += aurora * rays * glow * mix(vec3(.02,.86,.57), vec3(.32,.14,.94), smoothstep(.01,.12,wave));
          }
          gl_FragColor = vec4(sky, 1.);
          #include <colorspace_fragment>
        }
      `,
    }));
    scene.add(sky, this.hemi);
  }

  update(distance: number, time: number): void {
    const { near, far, mix: t } = skyBlend(distance);
    const a = skies[near];
    const b = skies[far];
    const u = this.uniforms;
    u.time.value = time;
    u.aurora.value = THREE.MathUtils.lerp(a.aurora, b.aurora, t);
    u.topColor.value.lerpColors(a.top, b.top, t);
    u.midColor.value.lerpColors(a.middle, b.middle, t);
    u.horizon.value.lerpColors(a.horizon, b.horizon, t);
    this.hemi.color.lerpColors(a.light, b.light, t);
    this.fog.color.copy(u.midColor.value);
  }
}
