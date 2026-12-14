import * as THREE from 'three';
import type { AvatarId } from '../types';
import type { CityBuilding } from './cityMap';
import {
  createNameplateTexture,
  createSignboardTexture,
  createWindowFacadeTexture,
} from './threeTextures';

export interface Character3DHandles {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  plumbob?: THREE.Mesh;
  ring?: THREE.Mesh;
}

function getAvatarPalette(avatarId: AvatarId) {
  switch (avatarId) {
    case 'scientist':
      return {
        jacket: 0xf8fafc,
        trim: 0x06b6d4,
        pants: 0x1e293b,
        shoes: 0x0ea5e9,
        cap: 0x06b6d4,
        pack: 0x0284c7,
        skin: 0xf6cfa6,
        hair: 0x3b2417,
      };
    case 'engineer':
      return {
        jacket: 0xf97316,
        trim: 0xfef08a,
        pants: 0x334155,
        shoes: 0xf59e0b,
        cap: 0xfacc15,
        pack: 0x78350f,
        skin: 0xe0ac69,
        hair: 0x1e293b,
      };
    case 'analyst':
      return {
        jacket: 0x8b5cf6,
        trim: 0xfda4af,
        pants: 0x1e1b4b,
        shoes: 0xf43f5e,
        cap: 0xf43f5e,
        pack: 0x4c1d95,
        skin: 0xf6cfa6,
        hair: 0x7c2d12,
      };
    case 'explorer':
    default:
      return {
        jacket: 0x0284c7,
        trim: 0x38bdf8,
        pants: 0x1e293b,
        shoes: 0xef4444,
        cap: 0x0ea5e9,
        pack: 0xb45309,
        skin: 0xe8b98a,
        hair: 0x451a03,
      };
  }
}

export function build3DCharacter(
  avatarId: AvatarId,
  displayName: string,
  subtitle: string,
  isSelf: boolean,
  shadowTex: THREE.Texture
): Character3DHandles {
  const pal = getAvatarPalette(avatarId);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 1.3),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Glowing selection ring for self
  let ring: THREE.Mesh | undefined;
  if (isSelf) {
    ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 32),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    root.add(ring);
  }

  const jacketMat = new THREE.MeshStandardMaterial({ color: pal.jacket, roughness: 0.55, metalness: 0.05 });
  const trimMat = new THREE.MeshStandardMaterial({ color: pal.trim, roughness: 0.35, metalness: 0.25 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pal.pants, roughness: 0.8 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: pal.shoes, roughness: 0.45 });
  const skinMat = new THREE.MeshStandardMaterial({ color: pal.skin, roughness: 0.65 });
  const packMat = new THREE.MeshStandardMaterial({ color: pal.pack, roughness: 0.7 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

  // Pivoted Legs + Chunky Shoes
  const makeLeg = (xOffset: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0.55, 0);
    const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.24), pantsMat);
    legMesh.position.y = -0.24;
    legMesh.castShadow = true;
    legPivot.add(legMesh);

    const shoeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.14, 0.36), shoeMat);
    shoeMesh.position.set(0, -0.48, 0.05);
    shoeMesh.castShadow = true;
    legPivot.add(shoeMesh);
    return legPivot;
  };

  const leftLeg = makeLeg(-0.17);
  const rightLeg = makeLeg(0.17);
  bodyGroup.add(leftLeg, rightLeg);

  // Torso Jacket + Trim Stripe
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.68, 0.38), jacketMat);
  torso.position.y = 0.89;
  torso.castShadow = true;
  bodyGroup.add(torso);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.64, 0.4), trimMat);
  stripe.position.y = 0.89;
  bodyGroup.add(stripe);

  // Backpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.24), packMat);
  pack.position.set(0, 0.92, -0.28);
  pack.castShadow = true;
  bodyGroup.add(pack);

  // Pivoted Arms + Hands
  const makeArm = (xOffset: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOffset, 1.16, 0);
    const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.46, 0.2), jacketMat);
    armMesh.position.y = -0.23;
    armMesh.castShadow = true;
    armPivot.add(armMesh);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), skinMat);
    hand.position.y = -0.48;
    armPivot.add(hand);
    return armPivot;
  };

  const leftArm = makeArm(-0.44);
  const rightArm = makeArm(0.44);
  bodyGroup.add(leftArm, rightArm);

  // Head + Expressive Eyes
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 16), skinMat);
  head.position.y = 1.54;
  head.castShadow = true;
  bodyGroup.add(head);

  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), eyeMat);
  leftEye.position.set(-0.1, 1.56, 0.29);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), eyeMat);
  rightEye.position.set(0.1, 1.56, 0.29);
  bodyGroup.add(leftEye, rightEye);

  // Role-specific Headgear
  if (avatarId === 'engineer') {
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.15 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat);
    dome.position.y = 1.58;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 18), hatMat);
    brim.position.set(0, 1.63, 0.04);
    bodyGroup.add(dome, brim);
  } else if (avatarId === 'scientist') {
    const hairMat = new THREE.MeshStandardMaterial({ color: pal.hair, roughness: 0.8 });
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    hair.position.y = 1.56;
    const goggleMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.6 });
    const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.12), goggleMat);
    goggles.position.set(0, 1.69, 0.28);
    bodyGroup.add(hair, goggles);
  } else {
    const capMat = new THREE.MeshStandardMaterial({ color: pal.cap, roughness: 0.5 });
    const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
    capDome.position.y = 1.57;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.26), capMat);
    visor.position.set(0, 1.62, 0.28);
    bodyGroup.add(capDome, visor);
  }

  // Floating 3D Emerald Plumbob Diamond above active player
  let plumbob: THREE.Mesh | undefined;
  if (isSelf) {
    plumbob = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 0.55,
        roughness: 0.2,
        metalness: 0.3,
      })
    );
    plumbob.scale.set(0.85, 1.4, 0.85);
    plumbob.position.y = 2.55;
    root.add(plumbob);
  }

  // Nameplate Sprite
  const labelTex = createNameplateTexture(displayName, subtitle, isSelf);
  const labelMat = new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(labelMat);
  sprite.scale.set(2.3, 0.56, 1);
  sprite.position.y = isSelf ? 3.15 : 2.3;
  sprite.renderOrder = 20;
  root.add(sprite);

  return { root, bodyGroup, leftArm, rightArm, leftLeg, rightLeg, plumbob, ring };
}

export interface Building3DHandles {
  group: THREE.Group;
  checkpointId?: 1 | 2 | 3 | 4;
  beaconDiamond?: THREE.Mesh;
  beaconRing?: THREE.Mesh;
  animatedPart?: THREE.Object3D;
  steamPuffs?: THREE.Mesh[];
  clickProxy?: THREE.Mesh;
}

export function build3DBuilding(
  b: CityBuilding,
  anisotropy: number,
  isSoftwareGl: boolean
): Building3DHandles {
  const group = new THREE.Group();
  const wx = (b.tileX - 7.5) * 3;
  const wz = (b.tileY - 7.5) * 3;
  group.position.set(wx, 0, wz);

  const height3d = b.height * 0.048;
  const footprint = b.checkpointId ? 2.65 : 2.35;

  // Sidewalk plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(2.9, 0.14, 2.9),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 })
  );
  plinth.position.y = 0.07;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Main tower with procedural window facade texture
  const litColor = b.checkpointId ? '#fef08a' : '#bae6fd';
  const darkColor = b.checkpointId ? '#475569' : '#334155';
  const facadeTex = createWindowFacadeTexture(b.wallColor, litColor, darkColor, b.floors, anisotropy);
  const wallMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    roughness: 0.65,
    metalness: 0.08,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(footprint, height3d, footprint), wallMat);
  body.position.y = 0.14 + height3d / 2;
  body.castShadow = !isSoftwareGl;
  body.receiveShadow = true;
  group.add(body);

  // Roof parapet trim
  const roofMat = new THREE.MeshStandardMaterial({
    color: b.roofColor,
    roughness: 0.45,
    metalness: 0.15,
  });
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(footprint + 0.18, 0.24, footprint + 0.18), roofMat);
  cornice.position.y = 0.14 + height3d + 0.12;
  cornice.castShadow = !isSoftwareGl;
  group.add(cornice);

  // Ground awning over front entrance
  if (b.hasAwning) {
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.12, 0.65),
      new THREE.MeshStandardMaterial({ color: b.accentColor, roughness: 0.4 })
    );
    awning.position.set(0, 0.95, footprint / 2 + 0.28);
    group.add(awning);
  }

  // House pitched roof
  if (b.style === 'house') {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(footprint * 0.78, 1.35, 4),
      new THREE.MeshStandardMaterial({ color: b.accentColor, roughness: 0.5 })
    );
    cone.rotation.y = Math.PI / 4;
    cone.position.y = 0.14 + height3d + 0.85;
    group.add(cone);
  } else if (b.style === 'clocktower') {
    const spireBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.1, 0.95),
      new THREE.MeshStandardMaterial({ color: b.shadeColor, roughness: 0.5 })
    );
    spireBase.position.y = 0.14 + height3d + 0.7;
    const spireTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.7, 1.25, 4),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
    );
    spireTip.rotation.y = Math.PI / 4;
    spireTip.position.y = 0.14 + height3d + 1.85;
    group.add(spireBase, spireTip);
  }

  let animatedPart: THREE.Object3D | undefined;
  let steamPuffs: THREE.Mesh[] | undefined;
  let beaconDiamond: THREE.Mesh | undefined;
  let beaconRing: THREE.Mesh | undefined;
  let clickProxy: THREE.Mesh | undefined;

  if (b.checkpointId) {
    const roofY = 0.14 + height3d + 0.24;

    if (b.style === 'factory_p1') {
      // Twin smokestacks + rotating amber gear + steam puffs
      const stackMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.4 });
      for (const sx of [-0.6, 0.6]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.3, 12), stackMat);
        stack.position.set(sx, roofY + 0.65, -0.4);
        group.add(stack);
      }
      const gear = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.14, 8, 12),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.6, roughness: 0.25 })
      );
      gear.position.set(0, roofY + 0.65, 0.45);
      group.add(gear);
      animatedPart = gear;

      steamPuffs = [];
      const puffMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 });
      for (let i = 0; i < 4; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), puffMat);
        puff.position.set(i % 2 === 0 ? -0.6 : 0.6, roofY + 1.4 + i * 0.35, -0.4);
        group.add(puff);
        steamPuffs.push(puff);
      }
    } else if (b.style === 'sim_p2') {
      // Arched cyan glass dome roof (inspired by P2 Estación Central in screenshot!)
      const dome = new THREE.Mesh(
        new THREE.CylinderGeometry(1.25, 1.25, 2.5, 20, 1, false, 0, Math.PI),
        new THREE.MeshPhysicalMaterial({
          color: 0x7dd3fc,
          roughness: 0.15,
          metalness: 0.1,
          transparent: true,
          opacity: 0.62,
        })
      );
      dome.rotation.z = Math.PI / 2;
      dome.rotation.y = Math.PI / 2;
      dome.position.y = roofY;
      group.add(dome);

      const radar = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 0.35, 16),
        new THREE.MeshStandardMaterial({ color: 0xe0f2fe, metalness: 0.5, roughness: 0.2 })
      );
      radar.rotation.x = Math.PI * 0.75;
      radar.position.set(0, roofY + 1.35, 0);
      group.add(radar);
      animatedPart = radar;
    } else if (b.style === 'lab_p3') {
      // Glowing glass bio-tech dome + spinning orbital ring
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x059669,
          emissiveIntensity: 0.35,
          roughness: 0.2,
          transparent: true,
          opacity: 0.78,
        })
      );
      dome.position.y = roofY;
      group.add(dome);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.08, 10, 28),
        new THREE.MeshStandardMaterial({ color: 0xa7f3d0, emissive: 0x10b981, emissiveIntensity: 0.6 })
      );
      ring.rotation.x = Math.PI / 2.6;
      ring.position.y = roofY + 0.65;
      group.add(ring);
      animatedPart = ring;
    } else if (b.style === 'obs_p4') {
      // Observatory rotating silver dome + telescope barrel
      const obsTurret = new THREE.Group();
      obsTurret.position.y = roofY;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(1.05, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, metalness: 0.45, roughness: 0.25 })
      );
      const scope = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.18, 1.2, 12),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.2 })
      );
      scope.rotation.z = -Math.PI / 4;
      scope.position.set(0.65, 0.75, 0);
      obsTurret.add(dome, scope);
      group.add(obsTurret);
      animatedPart = obsTurret;
    }

    // Crisp 3D Signboard mounted on front facade
    const signTex = createSignboardTexture(
      `P${b.checkpointId}`,
      b.label?.replace(/^\d+\s*·\s*/, '') || `Estación ${b.checkpointId}`,
      b.accentColor,
      anisotropy
    );
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 0.58),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    signBoard.position.set(0, roofY + 0.55, footprint / 2 + 0.16);
    group.add(signBoard);

    // Entrance Ground Ring + Floating Diamond Beacon (right in front of station!)
    const accentHex = parseInt(b.accentColor.replace('#', ''), 16);
    beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 0.82, 32),
      new THREE.MeshBasicMaterial({ color: accentHex, side: THREE.DoubleSide })
    );
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.set(0, 0.05, footprint / 2 + 1.15);
    group.add(beaconRing);

    beaconDiamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 0.65,
        roughness: 0.2,
      })
    );
    beaconDiamond.scale.set(0.85, 1.35, 0.85);
    beaconDiamond.position.set(0, 0.9, footprint / 2 + 1.15);
    group.add(beaconDiamond);

    // Raycast proxy box for fast station clicking
    clickProxy = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, height3d + 2.2, 3.8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    clickProxy.position.set(0, (height3d + 2.2) / 2, 0.4);
    clickProxy.userData = { checkpointId: b.checkpointId };
    group.add(clickProxy);
  }

  return {
    group,
    checkpointId: b.checkpointId,
    beaconDiamond,
    beaconRing,
    animatedPart,
    steamPuffs,
    clickProxy,
  };
}

export function build3DVehicle(colorHex: string, kind: 'sedan' | 'bus' | 'van'): THREE.Group {
  const g = new THREE.Group();
  const bodyColor = parseInt(colorHex.replace('#', ''), 16);
  const len = kind === 'bus' ? 2.1 : 1.35;
  const h = kind === 'bus' ? 0.65 : 0.42;

  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(len, h, 0.78),
    new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.35, metalness: 0.25 })
  );
  chassis.position.y = 0.28 + h / 2;
  chassis.castShadow = true;
  g.add(chassis);

  if (kind !== 'bus') {
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(len * 0.56, 0.32, 0.68),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.15, metalness: 0.35 })
    );
    cabin.position.set(-0.06, 0.28 + h + 0.15, 0);
    g.add(cabin);
  } else {
    const glassBand = new THREE.Mesh(
      new THREE.BoxGeometry(len * 0.85, 0.24, 0.8),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.15 })
    );
    glassBand.position.y = 0.28 + h * 0.65;
    g.add(glassBand);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
  const wheelOffsets = [
    [-len * 0.3, 0.16, 0.38],
    [len * 0.3, 0.16, 0.38],
    [-len * 0.3, 0.16, -0.38],
    [len * 0.3, 0.16, -0.38],
  ];
  for (const [wx, wy, wz] of wheelOffsets) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.x = Math.PI / 2;
    w.position.set(wx, wy, wz);
    g.add(w);
  }

  return g;
}

export function build3DTree(variant: 'round' | 'pine' | 'flower', scale: number): THREE.Group {
  const g = new THREE.Group();
  if (variant === 'flower') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.65, 0.2, 12),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 })
    );
    base.position.y = 0.1;
    g.add(base);
    const colors = [0xf43f5e, 0xfacc15, 0x38bdf8, 0xfb923c];
    for (let i = 0; i < 4; i++) {
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.4 })
      );
      fl.position.set(Math.cos(i * 1.57) * 0.3, 0.24, Math.sin(i * 1.57) * 0.3);
      g.add(fl);
    }
    return g;
  }

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12 * scale, 0.16 * scale, 0.85 * scale, 8),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
  );
  trunk.position.y = 0.42 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  if (variant === 'pine') {
    const cone1 = new THREE.Mesh(
      new THREE.ConeGeometry(0.68 * scale, 1.35 * scale, 10),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75 })
    );
    cone1.position.y = 1.25 * scale;
    cone1.castShadow = true;
    const cone2 = new THREE.Mesh(
      new THREE.ConeGeometry(0.5 * scale, 1.0 * scale, 10),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.7 })
    );
    cone2.position.y = 1.85 * scale;
    g.add(cone1, cone2);
  } else {
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.62 * scale, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.75 })
    );
    crown.position.y = 1.2 * scale;
    crown.castShadow = true;
    g.add(crown);
  }
  return g;
}

export function buildStreetLamp(): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.07, 1.8, 8),
    new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.4 })
  );
  pole.position.y = 0.9;
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfde047, emissiveIntensity: 0.9 })
  );
  bulb.position.y = 1.85;
  g.add(pole, bulb);
  return g;
}
