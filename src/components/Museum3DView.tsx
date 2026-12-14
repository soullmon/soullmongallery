import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Maximize2,
} from 'lucide-react';
import type { Artwork, SystemSettings } from '../../shared/types';
import type { PublicAuction } from '../api';
import { ARTWORK_STATUS_LABEL, formatIdr, getCategoryLabel } from '../assets';
import { createMuseumMaterials } from './museum3d/museumMaterials';
import {
  buildMuseumScene,
  type MuseumColliderBox,
  type MuseumExhibitStop,
} from './museum3d/museumGeometry';

interface Museum3DViewProps {
  artworks: Artwork[];
  auctions: PublicAuction[];
  settings?: SystemSettings;
  onSelectArtwork: (artwork: Artwork) => void;
  onBackToCatalog: () => void;
}

interface CameraTransition {
  targetCamPos: THREE.Vector3;
  targetLookAt: THREE.Vector3;
  active: boolean;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /swiftshader|llvmpipe|mesa|softpipe/i.test(rendererStr);
  } catch {
    return false;
  }
}

function clampWithColliders(
  nextPos: THREE.Vector3,
  prevPos: THREE.Vector3,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  colliders: MuseumColliderBox[]
): THREE.Vector3 {
  const out = nextPos.clone();
  out.x = THREE.MathUtils.clamp(out.x, bounds.minX, bounds.maxX);
  out.z = THREE.MathUtils.clamp(out.z, bounds.minZ, bounds.maxZ);

  const radius = 0.45;
  for (const box of colliders) {
    const insideX = out.x > box.minX - radius && out.x < box.maxX + radius;
    const insideZ = out.z > box.minZ - radius && out.z < box.maxZ + radius;
    if (insideX && insideZ) {
      const prevInsideX = prevPos.x > box.minX - radius && prevPos.x < box.maxX + radius;
      const prevInsideZ = prevPos.z > box.minZ - radius && prevPos.z < box.maxZ + radius;
      if (!prevInsideX) out.x = prevPos.x;
      if (!prevInsideZ) out.z = prevPos.z;
      if (prevInsideX && prevInsideZ) {
        out.x = prevPos.x;
        out.z = prevPos.z;
      }
    }
  }
  return out;
}

export const Museum3DView: React.FC<Museum3DViewProps> = ({
  artworks,
  auctions,
  settings,
  onSelectArtwork,
  onBackToCatalog,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const transitionRef = useRef<CameraTransition | null>(null);
  const exhibitsRef = useRef<MuseumExhibitStop[]>([]);
  const overviewPoseRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 }>({
    pos: new THREE.Vector3(0, 1.88, 5.45),
    target: new THREE.Vector3(0, 1.9, -0.6),
  });

  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const [hoveredTitle, setHoveredTitle] = useState<string>('');
  const [exhibitCount, setExhibitCount] = useState<number>(0);

  const auctionByArtwork = useMemo(() => {
    const map = new Map<string, PublicAuction>();
    for (const a of auctions) {
      if (a.status === 'active' || a.status === 'scheduled' || a.status === 'paused') {
        map.set(a.artworkId, a);
      }
    }
    return map;
  }, [auctions]);

  const focusedExhibit =
    focusedIndex >= 0 && focusedIndex < exhibitsRef.current.length
      ? exhibitsRef.current[focusedIndex]
      : null;

  const focusedArtwork = focusedExhibit?.artwork || null;
  const focusedAuction = focusedArtwork ? auctionByArtwork.get(focusedArtwork.id) : undefined;

  const jumpToExhibit = (idx: number) => {
    const list = exhibitsRef.current;
    if (list.length === 0) return;
    const wrapped = ((idx % list.length) + list.length) % list.length;
    const ex = list[wrapped];
    setFocusedIndex(wrapped);
    transitionRef.current = {
      targetCamPos: ex.cameraPosition.clone(),
      targetLookAt: ex.lookTarget.clone(),
      active: true,
    };
  };

  const resetToOverview = () => {
    setFocusedIndex(-1);
    transitionRef.current = {
      targetCamPos: overviewPoseRef.current.pos.clone(),
      targetLookAt: overviewPoseRef.current.target.clone(),
      active: true,
    };
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: isSoftwareGl ? 'default' : 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 560;

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x162230);
    scene.fog = new THREE.Fog(0x162230, 18, 42);

    // Procedural IBL environment for rich gold leaf & oak floor reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.52;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(56, width / height, 0.1, 60);
    camera.position.copy(overviewPoseRef.current.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(overviewPoseRef.current.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 0.6;
    controls.maxDistance = 12.5;
    controls.minPolarAngle = 0.28;
    controls.maxPolarAngle = Math.PI * 0.49;

    // Cancel camera glide immediately when visitor interacts
    const cancelTransition = () => {
      transitionRef.current = null;
    };
    controls.addEventListener('start', cancelTransition);

    // Luminous Gallery Illumination (matches reference museum clarity + dramatic dark ceiling)
    const hemiLight = new THREE.HemisphereLight(0xf6f0e6, 0x5c4733, 0.96);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.15);
    keyLight.position.set(4.5, 9.2, 5.5);
    keyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 28;
      keyLight.shadow.camera.left = -14;
      keyLight.shadow.camera.right = 14;
      keyLight.shadow.camera.top = 12;
      keyLight.shadow.camera.bottom = -12;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rotundaGlow = new THREE.PointLight(0xffe1b8, 14, 18, 1.6);
    rotundaGlow.position.set(0, 3.85, -0.3);
    scene.add(rotundaGlow);

    const northGlow = new THREE.PointLight(0xffe1b8, 10, 16, 1.6);
    northGlow.position.set(0, 3.85, -8.6);
    scene.add(northGlow);

    const westWingGlow = new THREE.PointLight(0xffdfb5, 8.5, 16, 1.6);
    westWingGlow.position.set(-8.6, 3.85, -1.5);
    scene.add(westWingGlow);

    const eastWingGlow = new THREE.PointLight(0xffdfb5, 8.5, 16, 1.6);
    eastWingGlow.position.set(8.6, 3.85, -1.5);
    scene.add(eastWingGlow);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const materials = createMuseumMaterials(maxAnisotropy, isSoftwareGl);
    const museumBuild = buildMuseumScene(artworks, settings, materials, maxAnisotropy);
    scene.add(museumBuild.root);
    exhibitsRef.current = museumBuild.exhibits;
    setExhibitCount(museumBuild.exhibits.length);

    // Floor teleport target indicator ring
    const markerGeo = new THREE.RingGeometry(0.18, 0.25, 24);
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0xc29b57,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    const floorMarker = new THREE.Mesh(markerGeo, markerMat);
    floorMarker.rotation.x = -Math.PI / 2;
    floorMarker.position.y = 0.015;
    scene.add(floorMarker);
    let markerFade = 0;

    // Input state for WASD / Arrow smooth gallery walk
    const keysPressed = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
          e.code
        )
      ) {
        keysPressed.add(e.code);
        cancelTransition();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Raycasting for Click Exhibit / Click Floor Walk / Hover Highlight
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverCheck = 0;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 45) return;
      lastHoverCheck = now;

      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(museumBuild.interactiveTargets, false);
      if (hits.length > 0) {
        const artId = hits[0].object.userData?.artworkId;
        const found = museumBuild.exhibits.find((ex) => ex.artwork.id === artId);
        if (found) {
          renderer.domElement.style.cursor = 'pointer';
          setHoveredTitle(found.artwork.title);
          return;
        }
      }
      renderer.domElement.style.cursor = 'grab';
      setHoveredTitle('');
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist > 6) return; // Dragged camera, not a click

      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);

      const artHits = raycaster.intersectObjects(museumBuild.interactiveTargets, false);
      if (artHits.length > 0) {
        const artId = artHits[0].object.userData?.artworkId;
        const idx = museumBuild.exhibits.findIndex((ex) => ex.artwork.id === artId);
        if (idx >= 0) {
          jumpToExhibit(idx);
          return;
        }
      }

      // Otherwise check floor click-to-walk
      const floorHits = raycaster.intersectObject(museumBuild.floorMesh, false);
      if (floorHits.length > 0) {
        const pt = floorHits[0].point;
        const clampedSpot = clampWithColliders(
          new THREE.Vector3(pt.x, 1.72, pt.z),
          camera.position,
          museumBuild.roomBounds,
          museumBuild.colliders
        );
        const lookDir = new THREE.Vector3();
        camera.getWorldDirection(lookDir);
        lookDir.y = 0;
        if (lookDir.lengthSq() < 0.001) lookDir.set(0, 0, -1);
        lookDir.normalize();

        // Step slightly back from clicked spot so look target stays comfortable
        const nextCamPos = clampWithColliders(
          clampedSpot.clone().addScaledVector(lookDir, -0.4),
          camera.position,
          museumBuild.roomBounds,
          museumBuild.colliders
        );
        nextCamPos.y = 1.72;

        const nextTarget = nextCamPos.clone().addScaledVector(lookDir, 2.2);
        nextTarget.y = 1.55;

        transitionRef.current = {
          targetCamPos: nextCamPos,
          targetLookAt: nextTarget,
          active: true,
        };
        floorMarker.position.set(clampedSpot.x, 0.015, clampedSpot.z);
        markerFade = 0.85;
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', handleResize);

    // Animation Loop with frame-rate-independent damping
    let rafId = 0;
    let pacingTimeout: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;
    const clock = new THREE.Clock();
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    const moveDelta = new THREE.Vector3();

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);

      // Handle WASD / Arrow movement
      if (keysPressed.size > 0) {
        camera.getWorldDirection(forward);
        forward.y = 0;
        forward.normalize();
        right.crossVectors(forward, camera.up).normalize();

        moveDelta.set(0, 0, 0);
        if (keysPressed.has('KeyW') || keysPressed.has('ArrowUp')) moveDelta.add(forward);
        if (keysPressed.has('KeyS') || keysPressed.has('ArrowDown')) moveDelta.sub(forward);
        if (keysPressed.has('KeyD') || keysPressed.has('ArrowRight')) moveDelta.add(right);
        if (keysPressed.has('KeyA') || keysPressed.has('ArrowLeft')) moveDelta.sub(right);

        if (moveDelta.lengthSq() > 0) {
          moveDelta.normalize().multiplyScalar(4.4 * dt);
          const candidate = camera.position.clone().add(moveDelta);
          const valid = clampWithColliders(
            candidate,
            camera.position,
            museumBuild.roomBounds,
            museumBuild.colliders
          );
          const actualDelta = valid.clone().sub(camera.position);
          camera.position.add(actualDelta);
          controls.target.add(actualDelta);
        }
      }

      // Smooth curated tour / floor walk interpolation
      if (transitionRef.current && transitionRef.current.active) {
        const { targetCamPos, targetLookAt } = transitionRef.current;
        const lambda = 5.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamPos.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamPos.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamPos.z, lambda, dt);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, targetLookAt.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, targetLookAt.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, targetLookAt.z, lambda, dt);

        if (
          camera.position.distanceTo(targetCamPos) < 0.03 &&
          controls.target.distanceTo(targetLookAt) < 0.03
        ) {
          transitionRef.current = null;
        }
      }

      // Keep camera comfortably inside the gallery room
      camera.position.x = THREE.MathUtils.clamp(
        camera.position.x,
        museumBuild.roomBounds.minX,
        museumBuild.roomBounds.maxX
      );
      camera.position.z = THREE.MathUtils.clamp(
        camera.position.z,
        museumBuild.roomBounds.minZ,
        museumBuild.roomBounds.maxZ
      );
      camera.position.y = THREE.MathUtils.clamp(camera.position.y, 1.15, 3.6);

      if (markerFade > 0) {
        markerFade = Math.max(0, markerFade - dt * 1.1);
        markerMat.opacity = markerFade;
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        pacingTimeout = setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(tick);
        }, 32);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (pacingTimeout) clearTimeout(pacingTimeout);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', handleResize);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelTransition);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      controls.dispose();
      markerGeo.dispose();
      markerMat.dispose();
      museumBuild.dispose();
      materials.dispose();
      envRT.dispose();
      renderer.dispose();
    };
  }, [artworks, settings]);

  if (webglUnavailable) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-4">
        <h1 className="font-serif-display uppercase text-2xl font-semibold text-stone-900">
          3D Museum Room Unavailable
        </h1>
        <p className="text-sm text-stone-600">
          Your browser environment does not support WebGL rendering right now. Please continue exploring our artworks in the Catalog view.
        </p>
        <button
          type="button"
          onClick={onBackToCatalog}
          className="bg-[#1C1917] text-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wider"
        >
          Back to Catalog
        </button>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[calc(100vh-4rem)] min-h-[540px] bg-[#0D0C0B] overflow-hidden select-none">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Minimal Top-Left Navigation Exit */}
      <div className="absolute top-4 left-4 z-10 flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={onBackToCatalog}
          className="inline-flex items-center gap-1.5 bg-[#161412] border border-[#3B352F] px-3.5 py-2 text-xs font-medium text-[#F5F2EB] shadow-sm hover:bg-[#231F1C] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Exit 3D Museum
        </button>
        {hoveredTitle && (
          <div className="hidden sm:block bg-[#C29B57] text-[#141210] px-3 py-2 text-xs font-semibold shadow-sm">
            Click to focus: {hoveredTitle}
          </div>
        )}
      </div>

      {/* WebGL Context Lost Banner */}
      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0D0C0B]/95 p-6">
          <div className="bg-[#161412] border border-[#3B352F] p-6 max-w-sm text-center space-y-3 text-[#F5F2EB]">
            <p className="font-serif-display uppercase text-lg font-semibold">
              3D View Paused
            </p>
            <p className="text-xs text-stone-300">
              Graphics context was interrupted. Reload the museum room or return to the catalog.
            </p>
            <button
              type="button"
              onClick={onBackToCatalog}
              className="bg-[#C29B57] text-[#141210] px-4 py-2 text-xs font-semibold"
            >
              Return to Catalog
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Bottom Museum HUD Dock (No backdrop-blur over WebGL) */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-10 w-[calc(100%-2rem)] max-w-2xl pointer-events-auto">
        {hudCollapsed ? (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setHudCollapsed(false)}
              className="inline-flex items-center gap-2 bg-[#161412] border border-[#3B352F] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#F5F2EB] shadow-md hover:bg-[#231F1C]"
            >
              <Eye className="w-3.5 h-3.5" />
              Show Museum Guide ({exhibitCount} Exhibits)
            </button>
          </div>
        ) : (
          <div className="bg-[#161412] border border-[#3B352F] text-[#F5F2EB] shadow-xl">
            {/* Top Bar of Dock */}
            <div className="px-4 py-2.5 border-b border-[#2D2823] flex flex-wrap items-center justify-between gap-2 bg-[#1D1A17]">
              <div className="flex items-center gap-2 min-w-0">
                <Compass className="w-4 h-4 text-[#C29B57] shrink-0" />
                <span className="font-serif-display uppercase text-sm font-semibold text-[#F5F2EB] truncate">
                  {focusedArtwork
                    ? `${focusedIndex + 1}/${exhibitCount} · ${focusedArtwork.title}`
                    : `Soullmon Labyrinth Museum · ${exhibitCount} Works`}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => jumpToExhibit(focusedIndex <= 0 ? exhibitCount - 1 : focusedIndex - 1)}
                  disabled={exhibitCount === 0}
                  aria-label="Previous exhibit"
                  className="p-1.5 border border-[#3B352F] bg-[#161412] text-[#F5F2EB] hover:bg-[#2A2521] disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToExhibit(focusedIndex + 1)}
                  disabled={exhibitCount === 0}
                  aria-label="Next exhibit"
                  className="p-1.5 border border-[#3B352F] bg-[#161412] text-[#F5F2EB] hover:bg-[#2A2521] disabled:opacity-40"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={resetToOverview}
                  className="px-2.5 py-1.5 border border-[#3B352F] bg-[#161412] text-[11px] font-medium text-[#F5F2EB] hover:bg-[#2A2521]"
                >
                  Overview
                </button>
                <button
                  type="button"
                  onClick={() => setHudCollapsed(true)}
                  aria-label="Hide museum guide"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#3B352F] bg-[#161412] text-[11px] font-medium text-stone-300 hover:text-white"
                >
                  <EyeOff className="w-3 h-3" />
                  <span className="hidden sm:inline">Hide</span>
                </button>
              </div>
            </div>

            {/* Body of Dock */}
            {focusedArtwork ? (
              <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={focusedArtwork.images[0]}
                    alt={focusedArtwork.title}
                    className="w-12 h-12 object-cover bg-[#26221E] border border-[#3B352F] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] text-stone-400 truncate">
                      {getCategoryLabel(focusedArtwork.category)} · {focusedArtwork.year} ·{' '}
                      {ARTWORK_STATUS_LABEL[focusedArtwork.status] || focusedArtwork.status}
                    </p>
                    <p className="font-sans text-sm font-semibold text-[#F5F2EB] tabular-nums mt-0.5">
                      {focusedAuction
                        ? `${focusedAuction.bidCount > 0 ? 'Current Bid' : 'Opening Bid'}: ${formatIdr(
                            focusedAuction.bidCount > 0
                              ? focusedAuction.currentBid
                              : focusedAuction.openingBid
                          )}`
                        : formatIdr(focusedArtwork.priceIdr)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectArtwork(focusedArtwork)}
                    className="bg-[#C29B57] text-[#141210] px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-[#d4ae6a] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Inspect & Acquire
                  </button>
                </div>
              </div>
            ) : (
              <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-stone-300">
                <p>
                  Drag to look around · Use <strong className="text-white">WASD</strong> / Arrow keys or click the floor to explore the labyrinth · Click any artwork to focus.
                </p>
                {exhibitCount > 0 && (
                  <button
                    type="button"
                    onClick={() => jumpToExhibit(0)}
                    className="bg-[#C29B57] text-[#141210] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-[#d4ae6a] transition-colors whitespace-nowrap shrink-0"
                  >
                    Start Guided Tour
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
