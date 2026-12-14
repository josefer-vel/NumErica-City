import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CHECKPOINTS } from '../lib/mathValidation';
import type { AvatarId, CheckpointSubmission, PeerPlayer } from '../types';
import {
  CITY_BUILDINGS,
  CITY_TREES,
  createInitialCars,
  GRID_SIZE,
  isWalkable,
} from './cityMap';
import { soundFx } from './soundFx';
import {
  build3DBuilding,
  build3DCharacter,
  build3DTree,
  build3DVehicle,
  buildStreetLamp,
  type Building3DHandles,
  type Character3DHandles,
} from './threeModels';
import { createContactShadowTexture, createGroundGridTexture } from './threeTextures';

interface Props {
  mode: 'title' | 'playing';
  playerName: string;
  avatarId: AvatarId;
  initialX: number;
  initialY: number;
  submissions: CheckpointSubmission[];
  peers: PeerPlayer[];
  isLocked: boolean;
  onMovePosition: (x: number, y: number) => void;
  onSelectCheckpoint: (checkpointId: 1 | 2 | 3 | 4) => void;
  onNearCheckpointChange: (checkpointId: 1 | 2 | 3 | 4 | null) => void;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function gridToWorld(gx: number, gz: number): [number, number] {
  return [(gx - 8) * 3, (gz - 8) * 3];
}

function worldToGrid(wx: number, wz: number): [number, number] {
  return [wx / 3 + 8, wz / 3 + 8];
}

export const City3DViewport: React.FC<Props> = ({
  mode,
  playerName,
  avatarId,
  initialX,
  initialY,
  submissions,
  peers,
  isLocked,
  onMovePosition,
  onSelectCheckpoint,
  onNearCheckpointChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    px: initialX,
    pz: initialY,
    targetX: null as number | null,
    targetZ: null as number | null,
    camYaw: Math.PI * 0.25,
    camDist: 19,
    walkPhase: 0,
    facingYaw: 0,
    nearCp: null as 1 | 2 | 3 | 4 | null,
    lastEmitTime: 0,
    lastStepSound: 0,
  });

  const propsRef = useRef({
    mode,
    playerName,
    avatarId,
    submissions,
    peers,
    isLocked,
    onMovePosition,
    onSelectCheckpoint,
    onNearCheckpointChange,
  });
  propsRef.current = {
    mode,
    playerName,
    avatarId,
    submissions,
    peers,
    isLocked,
    onMovePosition,
    onSelectCheckpoint,
    onNearCheckpointChange,
  };

  useEffect(() => {
    stateRef.current.px = initialX;
    stateRef.current.pz = initialY;
  }, [initialX, initialY]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fogColor = 0x22304a;
    scene.background = new THREE.Color(fogColor);
    scene.fog = new THREE.FogExp2(fogColor, 0.0115);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.5, 220);
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    // Balanced 3-point warm/cool outdoor studio lighting rig
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x334155, 0.85);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 1.55);
    sun.position.set(22, 34, 18);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 110;
    const d = 32;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0x60a5fa, 0.55);
    rim.position.set(-24, 16, -20);
    scene.add(rim);

    // Extended infinite ground apron so outdoor world never ends in an empty box
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 260),
      new THREE.MeshStandardMaterial({ color: 0x273549, roughness: 0.95 })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.04;
    outerGround.receiveShadow = true;
    scene.add(outerGround);

    // Main 48x48 city plaza paving grid
    const gridTex = createGroundGridTexture(maxAnisotropy);
    const cityGround = new THREE.Mesh(
      new THREE.PlaneGeometry(48, 48),
      new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.85, metalness: 0.05 })
    );
    cityGround.rotation.x = -Math.PI / 2;
    cityGround.position.y = 0;
    cityGround.receiveShadow = true;
    scene.add(cityGround);

    // Asphalt avenues (tiles 5 and 10 -> world coords -7.5 and +7.5)
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const laneCoords = [-7.5, 7.5];
    for (const c of laneCoords) {
      const roadX = new THREE.Mesh(new THREE.PlaneGeometry(48, 3.0), roadMat);
      roadX.rotation.x = -Math.PI / 2;
      roadX.position.set(0, 0.02, c);
      roadX.receiveShadow = true;
      scene.add(roadX);

      const roadZ = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 48), roadMat);
      roadZ.rotation.x = -Math.PI / 2;
      roadZ.position.set(c, 0.02, 0);
      roadZ.receiveShadow = true;
      scene.add(roadZ);

      // Dashed yellow centerlines
      const dashMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      for (let t = -22.5; t <= 22.5; t += 2.6) {
        const dx = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.12), dashMat);
        dx.rotation.x = -Math.PI / 2;
        dx.position.set(t, 0.035, c);
        scene.add(dx);

        const dz = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.2), dashMat);
        dz.rotation.x = -Math.PI / 2;
        dz.position.set(c, 0.035, t);
        scene.add(dz);
      }
    }

    // Glowing decorative blue central canal strip (inspired by reference screenshot!)
    const canal = new THREE.Mesh(
      new THREE.PlaneGeometry(48, 1.15),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x1d4ed8, emissiveIntensity: 0.35, roughness: 0.2 })
    );
    canal.rotation.x = -Math.PI / 2;
    canal.position.set(0, 0.015, 0);
    scene.add(canal);

    // Streetlamps along avenues
    for (const c of laneCoords) {
      for (let t = -21; t <= 21; t += 7) {
        const lamp1 = buildStreetLamp();
        lamp1.position.set(t, 0, c - 1.9);
        scene.add(lamp1);
        const lamp2 = buildStreetLamp();
        lamp2.position.set(c + 1.9, 0, t);
        scene.add(lamp2);
      }
    }

    // Buildings & 4 Checkpoint Stations
    const buildingHandles: Building3DHandles[] = [];
    const clickableProxies: THREE.Object3D[] = [];
    for (const b of CITY_BUILDINGS) {
      const bh = build3DBuilding(b, maxAnisotropy, isSoftwareGl);
      scene.add(bh.group);
      buildingHandles.push(bh);
      if (bh.clickProxy) clickableProxies.push(bh.clickProxy);
    }

    // Trees & flowerbeds
    for (const t of CITY_TREES) {
      const tree = build3DTree(t.variant, t.scale);
      const [wx, wz] = gridToWorld(t.tileX + 0.5, t.tileY + 0.5);
      tree.position.set(wx, 0, wz);
      scene.add(tree);
    }

    // Animated 3D Vehicles
    const rawCars = createInitialCars();
    const carMeshes = rawCars.map((c) => {
      const m = build3DVehicle(c.color, c.kind);
      scene.add(m);
      return { data: c, mesh: m };
    });

    // Contact shadow texture shared across all characters
    const shadowTex = createContactShadowTexture();

    // Self Player 3D Character
    let currentBuiltAvatar: AvatarId = propsRef.current.avatarId;
    let currentBuiltName = propsRef.current.playerName;
    let selfChar: Character3DHandles = build3DCharacter(
      currentBuiltAvatar,
      currentBuiltName.split(' ')[0] || 'Tú',
      'Jugador',
      true,
      shadowTex
    );
    scene.add(selfChar.root);

    // Multiplayer Peer 3D Characters cache
    const peerMap = new Map<string, { handles: Character3DHandles; avatarId: AvatarId }>();

    // Input handling (WASD/Arrows, Q/R camera rotation, Right-click drag orbit, Wheel zoom, Left-click walk/station)
    const heldKeys = new Set<string>();
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isRightDragging = false;
    let lastDragX = 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (propsRef.current.mode !== 'playing') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'r', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        heldKeys.add(k);
        if (k !== 'q' && k !== 'r') {
          stateRef.current.targetX = null;
          stateRef.current.targetZ = null;
        }
      } else if ((k === 'e' || k === ' ' || k === 'enter') && stateRef.current.nearCp) {
        e.preventDefault();
        soundFx.playStationOpen();
        propsRef.current.onSelectCheckpoint(stateRef.current.nearCp);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => heldKeys.delete(e.key.toLowerCase());
    const handleBlur = () => {
      heldKeys.clear();
      isRightDragging = false;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (propsRef.current.mode !== 'playing') return;
      if (e.button === 2) {
        isRightDragging = true;
        lastDragX = e.clientX;
        return;
      }
      if (e.button !== 0 || propsRef.current.isLocked) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hitStations = raycaster.intersectObjects(clickableProxies, false);
      if (hitStations.length > 0) {
        const cpId = hitStations[0].object.userData.checkpointId as 1 | 2 | 3 | 4;
        const cpObj = CHECKPOINTS.find((c) => c.id === cpId)!;
        const dist = Math.hypot(stateRef.current.px - (cpObj.tileX + 0.5), stateRef.current.pz - (cpObj.tileY + 0.5));
        if (dist < 2.9) {
          soundFx.playStationOpen();
          propsRef.current.onSelectCheckpoint(cpId);
        } else {
          stateRef.current.targetX = cpObj.tileX + 0.5;
          stateRef.current.targetZ = cpObj.tileY + 1.5;
        }
        return;
      }

      if (raycaster.ray.intersectPlane(_groundPlane, _vec3A)) {
        const [gx, gz] = worldToGrid(_vec3A.x, _vec3A.z);
        if (gx >= 0.4 && gx <= GRID_SIZE - 0.4 && gz >= 0.4 && gz <= GRID_SIZE - 0.4) {
          stateRef.current.targetX = gx;
          stateRef.current.targetZ = gz;
        }
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isRightDragging) return;
      const dx = e.clientX - lastDragX;
      lastDragX = e.clientX;
      stateRef.current.camYaw -= dx * 0.008;
    };

    const handlePointerUp = () => {
      isRightDragging = false;
    };

    const handleWheel = (e: WheelEvent) => {
      stateRef.current.camDist = THREE.MathUtils.clamp(stateRef.current.camDist + e.deltaY * 0.012, 11, 34);
    };

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();

    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    const handleContextLost = (e: Event) => e.preventDefault();

    const dom = renderer.domElement;
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('resize', handleResize);
    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    dom.addEventListener('wheel', handleWheel, { passive: true });
    dom.addEventListener('contextmenu', handleContextMenu);
    dom.addEventListener('webglcontextlost', handleContextLost);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let prevTime = performance.now();
    const startTime = prevTime;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      const now = performance.now();
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      prevTime = now;
      const elapsed = (now - startTime) / 1000;

      const st = stateRef.current;
      const props = propsRef.current;

      // Rebuild self character if avatar or name changed
      if (props.avatarId !== currentBuiltAvatar || props.playerName !== currentBuiltName) {
        scene.remove(selfChar.root);
        currentBuiltAvatar = props.avatarId;
        currentBuiltName = props.playerName;
        selfChar = build3DCharacter(
          currentBuiltAvatar,
          currentBuiltName.split(' ')[0] || 'Tú',
          'Jugador',
          true,
          shadowTex
        );
        scene.add(selfChar.root);
      }

      // Sync multiplayer peers
      const activeIds = new Set(props.peers.map((p) => p.id));
      for (const [id, entry] of peerMap.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(entry.handles.root);
          peerMap.delete(id);
        }
      }
      for (const peer of props.peers) {
        let entry = peerMap.get(peer.id);
        if (!entry || entry.avatarId !== peer.avatarId) {
          if (entry) scene.remove(entry.handles.root);
          const handles = build3DCharacter(
            peer.avatarId,
            peer.fullName.split(' ')[0] || 'Jugador',
            `${peer.completedCount}/4`,
            false,
            shadowTex
          );
          scene.add(handles.root);
          entry = { handles, avatarId: peer.avatarId };
          peerMap.set(peer.id, entry);
        }
        const [wx, wz] = gridToWorld(peer.posX, peer.posY);
        entry.handles.root.position.x = THREE.MathUtils.damp(entry.handles.root.position.x, wx, 10, dt);
        entry.handles.root.position.z = THREE.MathUtils.damp(entry.handles.root.position.z, wz, 10, dt);
      }

      // Animate vehicles
      for (const car of carMeshes) {
        car.data.x += car.data.vx * dt;
        car.data.y += car.data.vy * dt;
        if (car.data.x > GRID_SIZE - 0.3) car.data.x = 0.3;
        if (car.data.x < 0.3) car.data.x = GRID_SIZE - 0.3;
        if (car.data.y > GRID_SIZE - 0.3) car.data.y = 0.3;
        if (car.data.y < 0.3) car.data.y = GRID_SIZE - 0.3;
        const [cx, cz] = gridToWorld(car.data.x, car.data.y);
        car.mesh.position.set(cx, 0, cz);
        car.mesh.rotation.y = Math.atan2(-car.data.vy, car.data.vx);
      }

      // Animate 4 checkpoint landmarks & completion colors
      const completedSet = new Set(props.submissions.filter((s) => s.isValidated).map((s) => s.checkpointId));
      for (const bh of buildingHandles) {
        if (bh.beaconDiamond) {
          bh.beaconDiamond.rotation.y += dt * 1.8;
          bh.beaconDiamond.position.y = 0.95 + Math.sin(elapsed * 3.2 + (bh.checkpointId || 0)) * 0.16;
          if (bh.checkpointId && completedSet.has(bh.checkpointId)) {
            (bh.beaconDiamond.material as THREE.MeshStandardMaterial).color.setHex(0x10b981);
            (bh.beaconDiamond.material as THREE.MeshStandardMaterial).emissive.setHex(0x10b981);
            if (bh.beaconRing) (bh.beaconRing.material as THREE.MeshBasicMaterial).color.setHex(0x10b981);
          }
        }
        if (bh.animatedPart) {
          bh.animatedPart.rotation.y += dt * 0.9;
        }
        if (bh.steamPuffs) {
          bh.steamPuffs.forEach((puff, idx) => {
            const pT = (elapsed * 0.7 + idx * 0.25) % 1;
            puff.position.y = 5.4 + pT * 1.4;
            puff.scale.setScalar(0.8 + pT * 0.8);
          });
        }
      }

      // Camera rotation keys Q / R
      if (heldKeys.has('q')) st.camYaw += dt * 1.8;
      if (heldKeys.has('r')) st.camYaw -= dt * 1.8;

      // Player Movement relative to 3D camera yaw
      let isMoving = false;
      if (props.mode === 'playing' && !props.isLocked) {
        let forwardInput = 0;
        let strafeInput = 0;
        if (heldKeys.has('w') || heldKeys.has('arrowup')) forwardInput += 1;
        if (heldKeys.has('s') || heldKeys.has('arrowdown')) forwardInput -= 1;
        if (heldKeys.has('a') || heldKeys.has('arrowleft')) strafeInput -= 1;
        if (heldKeys.has('d') || heldKeys.has('arrowright')) strafeInput += 1;

        if (forwardInput !== 0 || strafeInput !== 0) {
          // Camera looks toward player from (+sin(yaw), +cos(yaw)), so forward is (-sin(yaw), -cos(yaw))
          const fwdX = -Math.sin(st.camYaw);
          const fwdZ = -Math.cos(st.camYaw);
          const rightX = Math.cos(st.camYaw);
          const rightZ = -Math.sin(st.camYaw);

          const mx = fwdX * forwardInput + rightX * strafeInput;
          const mz = fwdZ * forwardInput + rightZ * strafeInput;
          const len = Math.hypot(mx, mz) || 1;
          const speed = 4.4;
          const nx = st.px + (mx / len) * speed * dt;
          const nz = st.pz + (mz / len) * speed * dt;

          if (isWalkable(nx, st.pz)) st.px = nx;
          if (isWalkable(st.px, nz)) st.pz = nz;
          st.facingYaw = Math.atan2(mx, mz);
          isMoving = true;
        } else if (st.targetX !== null && st.targetZ !== null) {
          const tdx = st.targetX - st.px;
          const tdz = st.targetZ - st.pz;
          const dist = Math.hypot(tdx, tdz);
          if (dist < 0.14) {
            st.targetX = null;
            st.targetZ = null;
          } else {
            const speed = 4.4;
            const nx = st.px + (tdx / dist) * speed * dt;
            const nz = st.pz + (tdz / dist) * speed * dt;
            let moved = false;
            if (isWalkable(nx, st.pz)) {
              st.px = nx;
              moved = true;
            }
            if (isWalkable(st.px, nz)) {
              st.pz = nz;
              moved = true;
            }
            if (!moved) {
              st.targetX = null;
              st.targetZ = null;
            } else {
              st.facingYaw = Math.atan2(tdx, tdz);
              isMoving = true;
            }
          }
        }

        if (isMoving) {
          st.walkPhase += dt * 13;
          if (now - st.lastStepSound > 270) {
            soundFx.playStep();
            st.lastStepSound = now;
          }
        }

        if (now - st.lastEmitTime > 120) {
          props.onMovePosition(st.px, st.pz);
          st.lastEmitTime = now;
        }

        // Check proximity to 4 stations
        let closestCp: 1 | 2 | 3 | 4 | null = null;
        let closestDist = 2.6;
        for (const cp of CHECKPOINTS) {
          const dist = Math.hypot(st.px - (cp.tileX + 0.5), st.pz - (cp.tileY + 1.0));
          if (dist < closestDist) {
            closestDist = dist;
            closestCp = cp.id;
          }
        }
        if (closestCp !== st.nearCp) {
          st.nearCp = closestCp;
          props.onNearCheckpointChange(closestCp);
        }
      }

      // Position & animate Self 3D Character
      selfChar.root.visible = props.mode === 'playing';
      if (props.mode === 'playing') {
        const [wx, wz] = gridToWorld(st.px, st.pz);
        selfChar.root.position.set(wx, 0, wz);

        // Shortest-angle yaw damping
        let diff = st.facingYaw - selfChar.bodyGroup.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        selfChar.bodyGroup.rotation.y += diff * Math.min(1, dt * 12);

        const swing = isMoving ? Math.sin(st.walkPhase) * 0.65 : 0;
        selfChar.leftLeg.rotation.x = swing;
        selfChar.rightLeg.rotation.x = -swing;
        selfChar.leftArm.rotation.x = -swing * 0.85;
        selfChar.rightArm.rotation.x = swing * 0.85;
        selfChar.bodyGroup.position.y = isMoving ? Math.abs(Math.sin(st.walkPhase)) * 0.08 : 0;

        if (selfChar.plumbob) {
          selfChar.plumbob.rotation.y += dt * 2.2;
          selfChar.plumbob.position.y = 2.55 + Math.sin(elapsed * 3.5) * 0.1;
        }
      }

      // Smooth 3D Camera Orbit / Follow
      if (props.mode === 'title') {
        const angle = elapsed * 0.18;
        _vec3A.set(Math.cos(angle) * 26, 17, Math.sin(angle) * 26);
        _vec3B.set(0, 1.5, 0);
        camera.position.lerp(_vec3A, 0.08);
        camera.lookAt(_vec3B);
      } else {
        const [pxWorld, pzWorld] = gridToWorld(st.px, st.pz);
        const camOffsetX = Math.sin(st.camYaw) * st.camDist;
        const camOffsetZ = Math.cos(st.camYaw) * st.camDist;
        const camHeight = st.camDist * 0.68;

        _vec3A.set(pxWorld + camOffsetX, camHeight, pzWorld + camOffsetZ);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _vec3A.x, 8, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _vec3A.y, 8, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _vec3A.z, 8, dt);
        _vec3B.set(pxWorld, 1.2, pzWorld);
        camera.lookAt(_vec3B);
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) tick();
    else frameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('resize', handleResize);
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      dom.removeEventListener('wheel', handleWheel);
      dom.removeEventListener('contextmenu', handleContextMenu);
      dom.removeEventListener('webglcontextlost', handleContextLost);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      envTex.dispose();
      shadowTex.dispose();
      gridTex.dispose();
      renderer.dispose();
      if (dom.parentElement === container) {
        container.removeChild(dom);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 w-full h-full cursor-pointer select-none touch-none"
      aria-label="Ciudad 3D interactiva de Numérica City"
    />
  );
};
