import * as THREE from 'three';
import type { Artwork, SystemSettings } from '../../../shared/types';
import { getCategoryLabel, resolveArtworkPreviewMode } from '../../assets';
import {
  createFallbackArtworkTexture,
  createPlaqueTexture,
  type MuseumMaterialSet,
} from './museumMaterials';

export interface MuseumExhibitStop {
  artwork: Artwork;
  kind: 'wall' | 'pedestal';
  worldCenter: THREE.Vector3;
  cameraPosition: THREE.Vector3;
  lookTarget: THREE.Vector3;
  interactiveMeshes: THREE.Object3D[];
}

export interface MuseumColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface MuseumSceneBuild {
  root: THREE.Group;
  exhibits: MuseumExhibitStop[];
  interactiveTargets: THREE.Object3D[];
  floorMesh: THREE.Mesh;
  colliders: MuseumColliderBox[];
  roomBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  dispose: () => void;
}

interface WallSlot {
  x: number;
  y: number;
  z: number;
  rotY: number;
  maxWidth: number;
}

const ROOM_W = 26;
const ROOM_D = 22;
const ROOM_H = 4.7;

/**
 * Generates an organic tapered gnarled trunk / branch / root mesh along a 3D CatmullRomCurve3.
 */
function createTaperedRootGeometry(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegments = 24,
  radialSegments = 10
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const vertex = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const baseRadius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.82));

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const flute = 1 + 0.13 * Math.sin(v * 4 + t * 8.5) + 0.05 * Math.cos(v * 3 - t * 5.0);
      const r = baseRadius * flute;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      normal.x = cos * N.x + sin * B.x;
      normal.y = cos * N.y + sin * B.y;
      normal.z = cos * N.z + sin * B.z;
      normal.normalize();

      vertex.x = p.x + r * normal.x;
      vertex.y = p.y + r * normal.y;
      vertex.z = p.z + r * normal.z;

      positions.push(vertex.x, vertex.y, vertex.z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(j / radialSegments, t * 3);
    }
  }

  for (let j = 1; j <= tubularSegments; j++) {
    for (let i = 1; i <= radialSegments; i++) {
      const a = (radialSegments + 1) * (j - 1) + (i - 1);
      const b = (radialSegments + 1) * j + (i - 1);
      const c = (radialSegments + 1) * j + i;
      const d = (radialSegments + 1) * (j - 1) + i;

      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Botanical curved diamond/teardrop leaf geometry for instanced golden canopy.
 */
function createLeafBladeGeometry(): THREE.BufferGeometry {
  const positions = new Float32Array([
    0.0, 0.0, 0.0,      // stem base
    -0.36, 0.38, 0.08,  // left mid
    0.36, 0.38, 0.08,   // right mid
    0.0, 1.0, -0.06,    // tip curved gently
  ]);
  const indices = [0, 1, 2, 1, 3, 2];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the sculptural Hero Centerpiece Tree: Cobalt Blue Trunk & Branches + Shimmering Golden Leaves.
 */
function buildBlueGoldenCenterTree(
  rootContainer: THREE.Group,
  mats: MuseumMaterialSet,
  geos: THREE.BufferGeometry[],
  colliders: MuseumColliderBox[],
  centerX: number,
  centerZ: number
): void {
  const treeGroup = new THREE.Group();
  treeGroup.position.set(centerX, 0, centerZ);

  // Circular museum stone planter base with brass inlay ring
  const plinthGeo = new THREE.CylinderGeometry(1.18, 1.24, 0.24, 32);
  const rimGeo = new THREE.TorusGeometry(1.18, 0.035, 10, 36);
  const soilGeo = new THREE.CylinderGeometry(1.06, 1.06, 0.04, 28);
  const shadowGeo = new THREE.PlaneGeometry(3.2, 3.2);
  geos.push(plinthGeo, rimGeo, soilGeo, shadowGeo);

  const plinth = new THREE.Mesh(plinthGeo, mats.pillarLower);
  plinth.position.y = 0.12;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  treeGroup.add(plinth);

  const brassRim = new THREE.Mesh(rimGeo, mats.brass);
  brassRim.rotation.x = Math.PI / 2;
  brassRim.position.y = 0.24;
  treeGroup.add(brassRim);

  const soil = new THREE.Mesh(soilGeo, mats.baseboard);
  soil.position.y = 0.23;
  treeGroup.add(soil);

  const cShadow = new THREE.Mesh(shadowGeo, mats.contactShadow);
  cShadow.rotation.x = -Math.PI / 2;
  cShadow.position.y = 0.005;
  treeGroup.add(cShadow);

  // Main Sculptural Blue Trunk
  const trunkGeo = createTaperedRootGeometry(
    [
      new THREE.Vector3(0, 0.2, 0),
      new THREE.Vector3(0.08, 0.85, -0.05),
      new THREE.Vector3(-0.07, 1.6, 0.06),
      new THREE.Vector3(0.02, 2.35, -0.02),
    ],
    0.34,
    0.19,
    24,
    12
  );
  geos.push(trunkGeo);
  const trunkMesh = new THREE.Mesh(trunkGeo, mats.blueTreeBark);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  treeGroup.add(trunkMesh);

  // Exposed Blue Buttress Roots gripping planter edge
  const buttressAngles = [0, 1.1, 2.2, 3.3, 4.4, 5.4];
  buttressAngles.forEach((ang, idx) => {
    const rOuter = 0.88 + (idx % 2) * 0.08;
    const bx = Math.cos(ang) * rOuter;
    const bz = Math.sin(ang) * rOuter;
    const rootGeo = createTaperedRootGeometry(
      [
        new THREE.Vector3(Math.cos(ang) * 0.24, 0.68, Math.sin(ang) * 0.24),
        new THREE.Vector3(Math.cos(ang + 0.15) * 0.56, 0.36, Math.sin(ang + 0.15) * 0.56),
        new THREE.Vector3(bx, 0.22, bz),
      ],
      0.13,
      0.04,
      14,
      8
    );
    geos.push(rootGeo);
    const rootMesh = new THREE.Mesh(rootGeo, mats.blueTreeBark);
    rootMesh.castShadow = true;
    treeGroup.add(rootMesh);
  });

  // Spreading Blue Branches + Canopy Crown Cluster Anchors
  const branchConfigs: Array<{ pts: [number, number, number][]; r0: number; r1: number }> = [
    {
      pts: [
        [0.02, 2.1, -0.02],
        [0.55, 2.65, 0.42],
        [1.25, 3.18, 0.95],
        [1.85, 3.42, 1.28],
      ],
      r0: 0.14,
      r1: 0.035,
    },
    {
      pts: [
        [0.02, 2.15, -0.02],
        [-0.58, 2.68, 0.45],
        [-1.32, 3.22, 0.88],
        [-1.88, 3.45, 1.2],
      ],
      r0: 0.14,
      r1: 0.035,
    },
    {
      pts: [
        [0.02, 2.18, -0.02],
        [0.52, 2.75, -0.58],
        [1.18, 3.3, -1.12],
        [1.76, 3.55, -1.45],
      ],
      r0: 0.13,
      r1: 0.03,
    },
    {
      pts: [
        [0.02, 2.12, -0.02],
        [-0.54, 2.72, -0.52],
        [-1.24, 3.28, -1.04],
        [-1.82, 3.52, -1.35],
      ],
      r0: 0.13,
      r1: 0.03,
    },
    {
      pts: [
        [0.02, 2.28, -0.02],
        [0.12, 2.95, 0.18],
        [-0.08, 3.55, 0.35],
        [0.18, 3.92, 0.52],
      ],
      r0: 0.12,
      r1: 0.03,
    },
    {
      pts: [
        [0.02, 2.28, -0.02],
        [-0.14, 2.98, -0.22],
        [0.08, 3.58, -0.45],
        [-0.16, 3.95, -0.62],
      ],
      r0: 0.12,
      r1: 0.03,
    },
    // Secondary forks for fuller sculpted silhouette
    {
      pts: [
        [0.55, 2.65, 0.42],
        [1.15, 2.95, -0.15],
        [1.68, 3.15, -0.42],
      ],
      r0: 0.075,
      r1: 0.022,
    },
    {
      pts: [
        [-0.58, 2.68, 0.45],
        [-1.18, 2.98, -0.18],
        [-1.72, 3.18, -0.45],
      ],
      r0: 0.075,
      r1: 0.022,
    },
  ];

  const canopyCenters: THREE.Vector3[] = [new THREE.Vector3(0, 3.72, 0)];
  branchConfigs.forEach((b) => {
    const vecs = b.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const bGeo = createTaperedRootGeometry(vecs, b.r0, b.r1, 18, 8);
    geos.push(bGeo);
    const bMesh = new THREE.Mesh(bGeo, mats.blueTreeBark);
    bMesh.castShadow = true;
    treeGroup.add(bMesh);

    canopyCenters.push(vecs[vecs.length - 1].clone());
    if (vecs.length >= 3) {
      canopyCenters.push(vecs[vecs.length - 2].clone().add(new THREE.Vector3(0, 0.12, 0)));
    }
  });

  // Shimmering Golden Leaves InstancedMesh (~440 leaves across branches)
  const leafGeo = createLeafBladeGeometry();
  geos.push(leafGeo);

  const leavesPerCluster = 28;
  const fallingLeavesCount = 18;
  const totalLeaves = canopyCenters.length * leavesPerCluster + fallingLeavesCount;
  const leavesInstanced = new THREE.InstancedMesh(leafGeo, mats.goldLeaf, totalLeaves);
  leavesInstanced.castShadow = false;
  leavesInstanced.receiveShadow = true;

  const dummy = new THREE.Object3D();
  let instanceIdx = 0;

  // Deterministic pseudo-random helper so tree renders identically each visit
  const prng = (seed: number) => {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  };

  canopyCenters.forEach((center, cIdx) => {
    for (let i = 0; i < leavesPerCluster; i++) {
      const s = cIdx * 100 + i + 1;
      const theta = prng(s * 1.1) * Math.PI * 2;
      const phi = prng(s * 2.3) * Math.PI * 0.72;
      const rad = 0.16 + prng(s * 3.7) * 0.68;

      dummy.position.set(
        center.x + Math.sin(phi) * Math.cos(theta) * rad,
        center.y + (Math.cos(phi) - 0.25) * rad * 0.65,
        center.z + Math.sin(phi) * Math.sin(theta) * rad
      );
      dummy.rotation.set(
        (prng(s * 4.1) - 0.5) * 1.5,
        prng(s * 5.3) * Math.PI * 2,
        (prng(s * 6.7) - 0.5) * 1.4
      );
      const scale = 0.2 + prng(s * 7.9) * 0.22;
      dummy.scale.set(scale, scale * 1.25, scale);
      dummy.updateMatrix();
      leavesInstanced.setMatrixAt(instanceIdx++, dummy.matrix);
    }
  });

  // Delicate mid-air floating / drifting golden leaves around the canopy
  for (let i = 0; i < fallingLeavesCount; i++) {
    const s = 9000 + i;
    const ang = prng(s * 1.7) * Math.PI * 2;
    const rad = 0.8 + prng(s * 2.9) * 1.25;
    dummy.position.set(
      Math.cos(ang) * rad,
      1.15 + prng(s * 4.3) * 1.65,
      Math.sin(ang) * rad
    );
    dummy.rotation.set(
      prng(s * 5.1) * Math.PI,
      prng(s * 6.3) * Math.PI,
      prng(s * 7.7) * Math.PI
    );
    const scale = 0.16 + prng(s * 8.3) * 0.12;
    dummy.scale.set(scale, scale * 1.2, scale);
    dummy.updateMatrix();
    leavesInstanced.setMatrixAt(instanceIdx++, dummy.matrix);
  }

  leavesInstanced.instanceMatrix.needsUpdate = true;
  treeGroup.add(leavesInstanced);

  rootContainer.add(treeGroup);

  colliders.push({
    minX: centerX - 1.32,
    maxX: centerX + 1.32,
    minZ: centerZ - 1.32,
    maxZ: centerZ + 1.32,
  });
}

function buildHangingTreeRoots(
  rootContainer: THREE.Group,
  mats: MuseumMaterialSet,
  geos: THREE.BufferGeometry[],
  colliders: MuseumColliderBox[]
): void {
  const clusters: Array<{
    anchor: [number, number];
    reachFloor: boolean;
    mainPaths: Array<{ pts: [number, number, number][]; r0: number; r1: number; isTendril?: boolean }>;
  }> = [
    // Colonnade & Vault Giant Hanging Roots descending from dark ceiling
    {
      anchor: [-3.5, -4.4],
      reachFloor: false,
      mainPaths: [
        {
          pts: [
            [-3.7, ROOM_H + 0.1, -4.4],
            [-3.2, 3.6, -4.1],
            [-3.5, 2.75, -4.35],
            [-3.15, 2.15, -4.2],
          ],
          r0: 0.3,
          r1: 0.04,
        },
        {
          pts: [
            [-3.4, ROOM_H + 0.1, -4.2],
            [-2.5, 3.8, -3.9],
            [-2.1, 3.1, -4.05],
          ],
          r0: 0.15,
          r1: 0.025,
          isTendril: true,
        },
      ],
    },
    {
      anchor: [3.5, -4.4],
      reachFloor: false,
      mainPaths: [
        {
          pts: [
            [3.7, ROOM_H + 0.1, -4.4],
            [3.2, 3.6, -4.1],
            [3.5, 2.75, -4.35],
            [3.15, 2.15, -4.2],
          ],
          r0: 0.3,
          r1: 0.04,
        },
        {
          pts: [
            [3.4, ROOM_H + 0.1, -4.2],
            [2.5, 3.8, -3.9],
            [2.1, 3.1, -4.05],
          ],
          r0: 0.15,
          r1: 0.025,
          isTendril: true,
        },
      ],
    },
    // West & East Wing Giant Root Columns reaching floor
    {
      anchor: [-9.2, -3.8],
      reachFloor: true,
      mainPaths: [
        {
          pts: [
            [-9.2, ROOM_H + 0.1, -3.8],
            [-8.95, 3.3, -3.55],
            [-9.3, 1.85, -3.9],
            [-9.05, 0.7, -3.7],
            [-9.2, 0.0, -3.8],
          ],
          r0: 0.35,
          r1: 0.14,
        },
        {
          pts: [
            [-9.0, ROOM_H + 0.1, -3.6],
            [-8.2, 3.5, -3.3],
            [-7.9, 2.55, -3.45],
            [-8.1, 1.75, -3.2],
          ],
          r0: 0.16,
          r1: 0.025,
          isTendril: true,
        },
      ],
    },
    {
      anchor: [9.2, -3.8],
      reachFloor: true,
      mainPaths: [
        {
          pts: [
            [9.2, ROOM_H + 0.1, -3.8],
            [8.95, 3.3, -3.55],
            [9.3, 1.85, -3.9],
            [9.05, 0.7, -3.7],
            [9.2, 0.0, -3.8],
          ],
          r0: 0.35,
          r1: 0.14,
        },
        {
          pts: [
            [9.0, ROOM_H + 0.1, -3.6],
            [8.2, 3.5, -3.3],
            [7.9, 2.55, -3.45],
            [8.1, 1.75, -3.2],
          ],
          r0: 0.16,
          r1: 0.025,
          isTendril: true,
        },
      ],
    },
    // Dark Ceiling Vault Overhead Arching Roots along South & North Bays
    {
      anchor: [-2.8, 3.8],
      reachFloor: false,
      mainPaths: [
        {
          pts: [
            [-3.5, ROOM_H + 0.1, 3.8],
            [-2.4, 3.85, 3.55],
            [-1.7, 3.2, 3.75],
            [-1.4, 2.55, 3.6],
          ],
          r0: 0.25,
          r1: 0.035,
        },
      ],
    },
    {
      anchor: [2.8, 3.8],
      reachFloor: false,
      mainPaths: [
        {
          pts: [
            [3.5, ROOM_H + 0.1, 3.8],
            [2.4, 3.85, 3.55],
            [1.7, 3.2, 3.75],
            [1.4, 2.55, 3.6],
          ],
          r0: 0.25,
          r1: 0.035,
        },
      ],
    },
    {
      anchor: [-2.8, -8.5],
      reachFloor: false,
      mainPaths: [
        {
          pts: [
            [-3.3, ROOM_H + 0.1, -8.5],
            [-2.2, 3.7, -8.2],
            [-1.5, 3.05, -8.45],
            [-1.3, 2.4, -8.3],
          ],
          r0: 0.24,
          r1: 0.035,
        },
      ],
    },
    {
      anchor: [2.8, -8.5],
      reachFloor: false,
      mainPaths: [
        {
          pts: [
            [3.3, ROOM_H + 0.1, -8.5],
            [2.2, 3.7, -8.2],
            [1.5, 3.05, -8.45],
            [1.3, 2.4, -8.3],
          ],
          r0: 0.24,
          r1: 0.035,
        },
      ],
    },
  ];

  const shadowGeo = new THREE.PlaneGeometry(1.4, 1.4);
  geos.push(shadowGeo);

  clusters.forEach((cluster) => {
    cluster.mainPaths.forEach((p) => {
      const vecs = p.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const geo = createTaperedRootGeometry(vecs, p.r0, p.r1, 22, p.isTendril ? 8 : 10);
      geos.push(geo);
      const mesh = new THREE.Mesh(geo, p.isTendril ? mats.rootTendril : mats.rootBark);
      mesh.castShadow = !p.isTendril;
      mesh.receiveShadow = true;
      rootContainer.add(mesh);
    });

    if (cluster.reachFloor) {
      const [ax, az] = cluster.anchor;
      const cShadow = new THREE.Mesh(shadowGeo, mats.contactShadow);
      cShadow.rotation.x = -Math.PI / 2;
      cShadow.position.set(ax, 0.005, az);
      rootContainer.add(cShadow);

      colliders.push({
        minX: ax - 0.55,
        maxX: ax + 0.55,
        minZ: az - 0.55,
        maxZ: az + 0.55,
      });
    }
  });
}

function createColonnadePillar(
  mats: MuseumMaterialSet,
  geos: THREE.BufferGeometry[]
): THREE.Group {
  const pillar = new THREE.Group();

  const lowerGeo = new THREE.BoxGeometry(0.62, 2.7, 0.62);
  const collarGeo = new THREE.BoxGeometry(0.66, 0.06, 0.66);
  const upperGeo = new THREE.BoxGeometry(0.54, ROOM_H - 2.72, 0.54);
  const shadowGeo = new THREE.PlaneGeometry(1.15, 1.15);
  geos.push(lowerGeo, collarGeo, upperGeo, shadowGeo);

  const lower = new THREE.Mesh(lowerGeo, mats.pillarLower);
  lower.position.y = 1.35;
  lower.castShadow = true;
  lower.receiveShadow = true;
  pillar.add(lower);

  const collar = new THREE.Mesh(collarGeo, mats.brass);
  collar.position.y = 2.71;
  pillar.add(collar);

  const upper = new THREE.Mesh(upperGeo, mats.ceiling);
  upper.position.y = 2.73 + (ROOM_H - 2.72) / 2;
  pillar.add(upper);

  const shadow = new THREE.Mesh(shadowGeo, mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  pillar.add(shadow);

  return pillar;
}

function createTrackLightFixture(
  mats: MuseumMaterialSet,
  geos: THREE.BufferGeometry[],
  withBeam = true
): THREE.Group {
  const group = new THREE.Group();

  const stemGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.18, 8);
  const canGeo = new THREE.CylinderGeometry(0.052, 0.064, 0.16, 12);
  const ringGeo = new THREE.TorusGeometry(0.056, 0.008, 6, 14);
  geos.push(stemGeo, canGeo, ringGeo);

  const stem = new THREE.Mesh(stemGeo, mats.trackMetal);
  stem.position.y = -0.09;
  group.add(stem);

  const can = new THREE.Mesh(canGeo, mats.trackMetal);
  can.position.y = -0.2;
  can.rotation.x = Math.PI / 5;
  group.add(can);

  const trim = new THREE.Mesh(ringGeo, mats.brass);
  trim.position.set(0, -0.25, 0.045);
  trim.rotation.x = Math.PI / 2 + Math.PI / 5;
  group.add(trim);

  if (withBeam) {
    const beamGeo = new THREE.ConeGeometry(0.85, 2.5, 14, 1, true);
    geos.push(beamGeo);
    const beam = new THREE.Mesh(beamGeo, mats.spotBeam);
    beam.position.set(0, -1.5, 0.6);
    beam.rotation.x = Math.PI / 6;
    group.add(beam);
  }

  return group;
}

function createMuseumBench(
  mats: MuseumMaterialSet,
  geos: THREE.BufferGeometry[]
): THREE.Group {
  const bench = new THREE.Group();

  const seatGeo = new THREE.BoxGeometry(1.9, 0.11, 0.58);
  const seamGeo = new THREE.BoxGeometry(1.84, 0.02, 0.02);
  const legGeo = new THREE.BoxGeometry(0.08, 0.36, 0.48);
  const stretcherGeo = new THREE.BoxGeometry(1.6, 0.05, 0.07);
  const shadowGeo = new THREE.PlaneGeometry(2.3, 1.0);
  geos.push(seatGeo, seamGeo, legGeo, stretcherGeo, shadowGeo);

  const seat = new THREE.Mesh(seatGeo, mats.benchLeather);
  seat.position.y = 0.42;
  seat.castShadow = true;
  seat.receiveShadow = true;
  bench.add(seat);

  const seam = new THREE.Mesh(seamGeo, mats.brass);
  seam.position.set(0, 0.355, 0);
  bench.add(seam);

  const leftLeg = new THREE.Mesh(legGeo, mats.walnutFrame);
  leftLeg.position.set(-0.74, 0.18, 0);
  leftLeg.castShadow = true;
  bench.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, mats.walnutFrame);
  rightLeg.position.set(0.74, 0.18, 0);
  rightLeg.castShadow = true;
  bench.add(rightLeg);

  const stretcher = new THREE.Mesh(stretcherGeo, mats.walnutFrame);
  stretcher.position.set(0, 0.16, 0);
  bench.add(stretcher);

  const shadow = new THREE.Mesh(shadowGeo, mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  bench.add(shadow);

  return bench;
}

function computeWallDisplayDimensions(
  art: Artwork,
  maxSlotWidth: number,
  naturalImgW?: number,
  naturalImgH?: number
): { width: number; height: number } {
  const ps = art.previewSettings;
  const mode = ps?.museumSizeMode || 'auto_image';
  const scale = THREE.MathUtils.clamp(ps?.museumScale ?? 1, 0.4, 2.5);

  if (mode === 'custom' && ps?.museumWidthCm && ps?.museumHeightCm) {
    const rawW = (ps.museumWidthCm / 92) * scale;
    const rawH = (ps.museumHeightCm / 92) * scale;
    const factor = Math.min(1, maxSlotWidth / rawW, 2.35 / rawH);
    return {
      width: Math.max(0.45, rawW * factor),
      height: Math.max(0.45, rawH * factor),
    };
  }

  let aspect =
    art.dimensions.heightCm > 0
      ? art.dimensions.widthCm / art.dimensions.heightCm
      : 1;

  if (mode === 'auto_image' && naturalImgW && naturalImgH && naturalImgH > 0) {
    aspect = naturalImgW / naturalImgH;
  }

  const baseExtentCm = Math.max(art.dimensions.widthCm || 100, art.dimensions.heightCm || 100, 75);
  const targetMaxSpan = THREE.MathUtils.clamp((baseExtentCm / 88) * scale, 0.6, maxSlotWidth);

  let width = aspect >= 1 ? targetMaxSpan : targetMaxSpan * aspect;
  let height = width / aspect;

  if (height > 2.25) {
    height = 2.25;
    width = height * aspect;
  }
  if (width > maxSlotWidth) {
    width = maxSlotWidth;
    height = width / aspect;
  }

  return {
    width: Math.max(0.42, width),
    height: Math.max(0.42, height),
  };
}

function computePedestalDisplayDimensions(
  art: Artwork,
  naturalImgW?: number,
  naturalImgH?: number
): { width: number; height: number } {
  const ps = art.previewSettings;
  const mode = ps?.museumSizeMode || 'auto_image';
  const scale = THREE.MathUtils.clamp(ps?.museumScale ?? 1, 0.4, 2.5);

  if (mode === 'custom' && ps?.museumWidthCm && ps?.museumHeightCm) {
    const rawW = (ps.museumWidthCm / 85) * scale;
    const rawH = (ps.museumHeightCm / 85) * scale;
    const factor = Math.min(1, 0.78 / rawW, 0.82 / rawH);
    return {
      width: Math.max(0.28, rawW * factor),
      height: Math.max(0.28, rawH * factor),
    };
  }

  let aspect =
    art.dimensions.heightCm > 0
      ? art.dimensions.widthCm / art.dimensions.heightCm
      : 1;

  if (mode === 'auto_image' && naturalImgW && naturalImgH && naturalImgH > 0) {
    aspect = naturalImgW / naturalImgH;
  }

  const baseH = THREE.MathUtils.clamp(0.62 * scale, 0.34, 0.8);
  let width = baseH * aspect;
  let height = baseH;
  if (width > 0.76) {
    width = 0.76;
    height = width / aspect;
  }

  return {
    width: Math.max(0.28, width),
    height: Math.max(0.28, height),
  };
}

function loadArtworkTexture(
  url: string | undefined,
  title: string,
  accession: string,
  loader: THREE.TextureLoader,
  maxAnisotropy: number,
  ownedTextures: THREE.Texture[],
  targetMaterial: THREE.MeshStandardMaterial,
  onImageLoaded?: (imgW: number, imgH: number) => void
): void {
  const fallback = createFallbackArtworkTexture(title, accession);
  fallback.anisotropy = Math.min(4, maxAnisotropy);
  ownedTextures.push(fallback);

  if (!url) {
    targetMaterial.map = fallback;
    targetMaterial.emissiveMap = fallback;
    targetMaterial.needsUpdate = true;
    return;
  }

  const tex = loader.load(
    url,
    (loaded) => {
      loaded.colorSpace = THREE.SRGBColorSpace;
      loaded.anisotropy = Math.min(8, maxAnisotropy);
      loaded.needsUpdate = true;
      const img = loaded.image as { width?: number; height?: number } | undefined;
      if (img?.width && img?.height && onImageLoaded) {
        onImageLoaded(img.width, img.height);
      }
    },
    undefined,
    () => {
      targetMaterial.map = fallback;
      targetMaterial.emissiveMap = fallback;
      targetMaterial.needsUpdate = true;
    }
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  ownedTextures.push(tex);
  targetMaterial.map = tex;
  targetMaterial.emissiveMap = tex;
  targetMaterial.needsUpdate = true;
}

export function buildMuseumScene(
  artworks: Artwork[],
  settings: SystemSettings | undefined,
  mats: MuseumMaterialSet,
  maxAnisotropy: number
): MuseumSceneBuild {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];
  const interactiveTargets: THREE.Object3D[] = [];
  const exhibits: MuseumExhibitStop[] = [];
  const colliders: MuseumColliderBox[] = [];

  const textureLoader = new THREE.TextureLoader();

  // 1. Warm Honey Oak Floor (26m × 22m)
  const floorGeo = new THREE.PlaneGeometry(ROOM_W, ROOM_D);
  geos.push(floorGeo);
  const floorMesh = new THREE.Mesh(floorGeo, mats.floor);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  floorMesh.name = 'museum-floor';
  root.add(floorMesh);

  // 2. Perimeter Museum Blue Walls + Baseboards
  const wallNorthGeo = new THREE.BoxGeometry(ROOM_W, ROOM_H, 0.28);
  const wallSideGeo = new THREE.BoxGeometry(0.28, ROOM_H, ROOM_D);
  const baseNSGeo = new THREE.BoxGeometry(ROOM_W - 0.1, 0.14, 0.06);
  const baseEWGeo = new THREE.BoxGeometry(0.06, 0.14, ROOM_D - 0.1);
  geos.push(wallNorthGeo, wallSideGeo, baseNSGeo, baseEWGeo);

  const northWall = new THREE.Mesh(wallNorthGeo, mats.wall);
  northWall.position.set(0, ROOM_H / 2, -ROOM_D / 2);
  northWall.receiveShadow = true;
  root.add(northWall);

  const southWall = new THREE.Mesh(wallNorthGeo, mats.wall);
  southWall.position.set(0, ROOM_H / 2, ROOM_D / 2);
  southWall.receiveShadow = true;
  root.add(southWall);

  const westWall = new THREE.Mesh(wallSideGeo, mats.wall);
  westWall.position.set(-ROOM_W / 2, ROOM_H / 2, 0);
  westWall.receiveShadow = true;
  root.add(westWall);

  const eastWall = new THREE.Mesh(wallSideGeo, mats.wall);
  eastWall.position.set(ROOM_W / 2, ROOM_H / 2, 0);
  eastWall.receiveShadow = true;
  root.add(eastWall);

  [
    { x: 0, z: -ROOM_D / 2 + 0.16, geo: baseNSGeo },
    { x: 0, z: ROOM_D / 2 - 0.16, geo: baseNSGeo },
    { x: -ROOM_W / 2 + 0.16, z: 0, geo: baseEWGeo },
    { x: ROOM_W / 2 - 0.16, z: 0, geo: baseEWGeo },
  ].forEach((b) => {
    const mesh = new THREE.Mesh(b.geo, mats.baseboard);
    mesh.position.set(b.x, 0.07, b.z);
    root.add(mesh);
  });

  // 3. Classical Colonnade Pillars framing the grand central oak aisle (matching reference photo)
  const colonnadeCoords = [
    { x: -3.9, z: -4.2 },
    { x: 3.9, z: -4.2 },
    { x: -3.9, z: 0.2 },
    { x: 3.9, z: 0.2 },
    { x: -3.9, z: 4.4 },
    { x: 3.9, z: 4.4 },
  ];
  colonnadeCoords.forEach((pc) => {
    const p = createColonnadePillar(mats, geos);
    p.position.set(pc.x, 0, pc.z);
    root.add(p);
    colliders.push({
      minX: pc.x - 0.42,
      maxX: pc.x + 0.42,
      minZ: pc.z - 0.42,
      maxZ: pc.z + 0.42,
    });
  });

  // 4. Museum Blue Labyrinth Partition Wings & Alcoves
  const mazeWalls: Array<{ cx: number; cz: number; lenX: number; lenZ: number }> = [
    // M1 & M2: NW & NE Gallery Wing Baffles
    { cx: -6.4, cz: -8.1, lenX: 0.32, lenZ: 5.8 },
    { cx: 6.4, cz: -8.1, lenX: 0.32, lenZ: 5.8 },
    // M3: North Center Sanctuary Screen
    { cx: 0, cz: -6.6, lenX: 4.8, lenZ: 0.32 },
    // M4 & M5: West & East Mid Labyrinth Arms
    { cx: -10.2, cz: -1.6, lenX: 5.6, lenZ: 0.32 },
    { cx: 10.2, cz: -1.6, lenX: 5.6, lenZ: 0.32 },
    // M6 & M7: Outer Wing Framing Walls (leaves grand central aisle open!)
    { cx: -6.2, cz: 1.4, lenX: 0.32, lenZ: 5.2 },
    { cx: 6.2, cz: 1.4, lenX: 0.32, lenZ: 5.2 },
    // M8 & M9: SW & SE Maze Arms
    { cx: -9.6, cz: 4.6, lenX: 6.4, lenZ: 0.32 },
    { cx: 9.6, cz: 4.6, lenX: 6.4, lenZ: 0.32 },
    // M10: South Entry Baffle Wall
    { cx: 0, cz: 7.4, lenX: 4.8, lenZ: 0.32 },
  ];

  mazeWalls.forEach((mw) => {
    const wGeo = new THREE.BoxGeometry(mw.lenX, ROOM_H - 0.15, mw.lenZ);
    const bGeo = new THREE.BoxGeometry(mw.lenX + 0.04, 0.14, mw.lenZ + 0.04);
    const sGeo = new THREE.PlaneGeometry(mw.lenX + 0.5, mw.lenZ + 0.5);
    geos.push(wGeo, bGeo, sGeo);

    const wallMesh = new THREE.Mesh(wGeo, mats.partitionWall);
    wallMesh.position.set(mw.cx, (ROOM_H - 0.15) / 2, mw.cz);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    root.add(wallMesh);

    const base = new THREE.Mesh(bGeo, mats.baseboard);
    base.position.set(mw.cx, 0.07, mw.cz);
    root.add(base);

    const shadow = new THREE.Mesh(sGeo, mats.contactShadow);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(mw.cx, 0.004, mw.cz);
    root.add(shadow);

    colliders.push({
      minX: mw.cx - mw.lenX / 2 - 0.06,
      maxX: mw.cx + mw.lenX / 2 + 0.06,
      minZ: mw.cz - mw.lenZ / 2 - 0.06,
      maxZ: mw.cz + mw.lenZ / 2 + 0.06,
    });
  });

  // 5. Dark Ceiling Vault + Circular Recessed Oculi Skylights + Track Rails
  const ceilingGeo = new THREE.PlaneGeometry(ROOM_W, ROOM_D);
  geos.push(ceilingGeo);
  const ceilingMesh = new THREE.Mesh(ceilingGeo, mats.ceiling);
  ceilingMesh.rotation.x = Math.PI / 2;
  ceilingMesh.position.y = ROOM_H;
  root.add(ceilingMesh);

  const oculusRimGeo = new THREE.TorusGeometry(0.95, 0.08, 10, 32);
  const oculusDiscGeo = new THREE.CircleGeometry(0.92, 32);
  geos.push(oculusRimGeo, oculusDiscGeo);

  [-8.6, -4.4, 0, 4.4].forEach((oz) => {
    const rim = new THREE.Mesh(oculusRimGeo, mats.trackMetal);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, ROOM_H - 0.04, oz);
    root.add(rim);

    const disc = new THREE.Mesh(oculusDiscGeo, mats.skylightGlass);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, ROOM_H - 0.06, oz);
    root.add(disc);
  });

  const railEWGeo = new THREE.BoxGeometry(ROOM_W - 4, 0.05, 0.05);
  geos.push(railEWGeo);
  [-8.5, -3.8, 1.4, 6.2].forEach((rz) => {
    const rail = new THREE.Mesh(railEWGeo, mats.trackMetal);
    rail.position.set(0, ROOM_H - 0.16, rz);
    root.add(rail);
  });

  // 6. Hero Centerpiece Blue-Trunk & Gold-Leaf Tree at (0, 0, -0.3)
  buildBlueGoldenCenterTree(root, mats, geos, colliders, 0, -0.3);

  // 7. Large Hanging Tree Roots Descending from Dark Ceiling Vault
  buildHangingTreeRoots(root, mats, geos, colliders);

  // 8. Two Viewing Benches in Central Gallery Aisle
  [
    { x: 0, z: 3.4, rotY: 0 },
    { x: -2.2, z: -0.3, rotY: Math.PI / 2 },
  ].forEach((bc) => {
    const bench = createMuseumBench(mats, geos);
    bench.position.set(bc.x, 0, bc.z);
    bench.rotation.y = bc.rotY;
    root.add(bench);
    const halfX = bc.rotY === 0 ? 1.05 : 0.45;
    const halfZ = bc.rotY === 0 ? 0.45 : 1.05;
    colliders.push({
      minX: bc.x - halfX,
      maxX: bc.x + halfX,
      minZ: bc.z - halfZ,
      maxZ: bc.z + halfZ,
    });
  });

  // 9. Partition Artworks into Wall Works & Pedestal Works
  const publicArtworks = artworks.filter((a) => a.status !== 'draft');
  const wallWorks: Artwork[] = [];
  const pedestalWorks: Artwork[] = [];

  for (const art of publicArtworks) {
    if (resolveArtworkPreviewMode(art, settings) === 'pedestal') {
      pedestalWorks.push(art);
    } else {
      wallWorks.push(art);
    }
  }

  // 18 Blue-Wall Slots with verified corridor clearance
  const wallSlots: WallSlot[] = [
    // M3 South Face (behind the central Blue-Gold Tree)
    { x: 0, y: 1.84, z: -6.43, rotY: 0, maxWidth: 2.35 },
    // North Sanctuary Far Wall
    { x: 0, y: 1.88, z: -ROOM_D / 2 + 0.15, rotY: 0, maxWidth: 2.5 },
    { x: -9.6, y: 1.84, z: -ROOM_D / 2 + 0.15, rotY: 0, maxWidth: 2.3 },
    { x: 9.6, y: 1.84, z: -ROOM_D / 2 + 0.15, rotY: 0, maxWidth: 2.3 },
    // M6 & M7 Wing Walls flanking colonnade
    { x: -6.03, y: 1.82, z: 1.4, rotY: Math.PI / 2, maxWidth: 2.3 },
    { x: 6.03, y: 1.82, z: 1.4, rotY: -Math.PI / 2, maxWidth: 2.3 },
    // M1 & M2 Inner & Outer Faces
    { x: -6.23, y: 1.82, z: -8.2, rotY: Math.PI / 2, maxWidth: 2.1 },
    { x: 6.23, y: 1.82, z: -8.2, rotY: -Math.PI / 2, maxWidth: 2.1 },
    { x: -6.57, y: 1.82, z: -8.2, rotY: -Math.PI / 2, maxWidth: 2.1 },
    { x: 6.57, y: 1.82, z: -8.2, rotY: Math.PI / 2, maxWidth: 2.1 },
    // West & East Perimeter Walls
    { x: -ROOM_W / 2 + 0.15, y: 1.82, z: -6.2, rotY: Math.PI / 2, maxWidth: 2.2 },
    { x: ROOM_W / 2 - 0.15, y: 1.82, z: -6.2, rotY: -Math.PI / 2, maxWidth: 2.2 },
    { x: -ROOM_W / 2 + 0.15, y: 1.82, z: 1.4, rotY: Math.PI / 2, maxWidth: 2.2 },
    { x: ROOM_W / 2 - 0.15, y: 1.82, z: 1.4, rotY: -Math.PI / 2, maxWidth: 2.2 },
    // SW & SE Maze Arms
    { x: -9.6, y: 1.82, z: 4.77, rotY: 0, maxWidth: 2.2 },
    { x: 9.6, y: 1.82, z: 4.77, rotY: 0, maxWidth: 2.2 },
    // South Entry Wall Faces
    { x: 0, y: 1.84, z: 7.23, rotY: Math.PI, maxWidth: 2.2 },
    { x: 0, y: 1.84, z: 7.57, rotY: 0, maxWidth: 2.2 },
  ];

  const unitPlaneGeo = new THREE.PlaneGeometry(1, 1);
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  geos.push(unitPlaneGeo, unitBoxGeo);

  wallWorks.slice(0, wallSlots.length).forEach((art, idx) => {
    const slot = wallSlots[idx];
    const frameTone = art.previewSettings?.defaultFrameTone || 'walnut';
    const frameMat = frameTone === 'oak' ? mats.oakFrame : mats.walnutFrame;
    const showFrame = frameTone !== 'none';

    const frameGroup = new THREE.Group();
    frameGroup.position.set(slot.x, slot.y, slot.z);
    frameGroup.rotation.y = slot.rotY;

    const matBoard = new THREE.Mesh(unitBoxGeo, mats.linenMat);
    matBoard.position.z = 0.02;
    matBoard.castShadow = true;
    frameGroup.add(matBoard);

    const topRail = new THREE.Mesh(unitBoxGeo, frameMat);
    const botRail = new THREE.Mesh(unitBoxGeo, frameMat);
    const leftRail = new THREE.Mesh(unitBoxGeo, frameMat);
    const rightRail = new THREE.Mesh(unitBoxGeo, frameMat);
    topRail.castShadow = true;
    botRail.castShadow = true;
    leftRail.castShadow = true;
    rightRail.castShadow = true;
    topRail.visible = showFrame;
    botRail.visible = showFrame;
    leftRail.visible = showFrame;
    rightRail.visible = showFrame;
    frameGroup.add(topRail, botRail, leftRail, rightRail);

    const artMat = new THREE.MeshStandardMaterial({
      roughness: 0.42,
      metalness: 0.03,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.14,
    });
    ownedMaterials.push(artMat);

    const artMesh = new THREE.Mesh(unitPlaneGeo, artMat);
    artMesh.position.z = 0.042;
    artMesh.userData = { artworkId: art.id };
    frameGroup.add(artMesh);

    const plaqueTex = createPlaqueTexture(
      art.title,
      `${getCategoryLabel(art.category)} · ${art.year}`,
      art.accessionNumber
    );
    ownedTextures.push(plaqueTex);
    const plaqueMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.5,
      metalness: 0.06,
    });
    ownedMaterials.push(plaqueMat);

    const plaqueGeo = new THREE.BoxGeometry(0.42, 0.16, 0.015);
    geos.push(plaqueGeo);
    const plaque = new THREE.Mesh(plaqueGeo, plaqueMat);
    plaque.userData = { artworkId: art.id };
    frameGroup.add(plaque);

    const spotFixture = createTrackLightFixture(mats, geos, true);
    spotFixture.position.set(0, ROOM_H - slot.y - 0.12, 1.05);
    spotFixture.rotation.y = Math.PI;
    frameGroup.add(spotFixture);

    const normal = new THREE.Vector3(0, 0, 1).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      slot.rotY
    );
    const worldCenter = new THREE.Vector3(slot.x, slot.y, slot.z);

    const exhibitEntry: MuseumExhibitStop = {
      artwork: art,
      kind: 'wall',
      worldCenter,
      cameraPosition: worldCenter.clone().add(normal.clone().multiplyScalar(2.4)),
      lookTarget: worldCenter.clone(),
      interactiveMeshes: [artMesh, plaque],
    };

    const applyFrameLayout = (imgW?: number, imgH?: number) => {
      const { width: finalW, height: frameH } = computeWallDisplayDimensions(
        art,
        slot.maxWidth,
        imgW,
        imgH
      );
      const border = showFrame ? 0.062 : 0;
      const matPad = showFrame ? 0.07 : 0.02;
      const outerW = finalW + (border + matPad) * 2;
      const outerH = frameH + (border + matPad) * 2;

      artMesh.scale.set(finalW, frameH, 1);
      matBoard.scale.set(outerW - 0.02, outerH - 0.02, 0.035);

      if (showFrame) {
        topRail.scale.set(outerW, border, 0.07);
        topRail.position.set(0, (outerH - border) / 2, 0.035);

        botRail.scale.set(outerW, border, 0.07);
        botRail.position.set(0, -(outerH - border) / 2, 0.035);

        leftRail.scale.set(border, outerH - border * 2, 0.07);
        leftRail.position.set(-(outerW - border) / 2, 0, 0.035);

        rightRail.scale.set(border, outerH - border * 2, 0.07);
        rightRail.position.set((outerW - border) / 2, 0, 0.035);
      }

      plaque.position.set(outerW / 2 + 0.3, -outerH / 2 + 0.14, 0.012);

      const viewDist = THREE.MathUtils.clamp(Math.max(outerW, outerH) * 1.45, 2.0, 2.9);
      const nextCam = worldCenter.clone().add(normal.clone().multiplyScalar(viewDist));
      nextCam.y = 1.72;
      exhibitEntry.cameraPosition.copy(nextCam);
    };

    applyFrameLayout();

    const imgUrl = art.previewImageUrl || art.images[0];
    loadArtworkTexture(
      imgUrl,
      art.title,
      art.accessionNumber,
      textureLoader,
      maxAnisotropy,
      ownedTextures,
      artMat,
      (naturalW, naturalH) => applyFrameLayout(naturalW, naturalH)
    );

    root.add(frameGroup);
    interactiveTargets.push(artMesh, plaque, matBoard);
    exhibits.push(exhibitEntry);
  });

  // 10. Pedestal Exhibits flanking the Tree & Labyrinth Chambers
  const pedestalCoords = [
    { x: -2.2, z: -3.2 },
    { x: 2.2, z: -3.2 },
    { x: 0, z: -8.8 },
    { x: -9.5, z: -6.4 },
    { x: 9.5, z: -6.4 },
    { x: -10.2, z: 7.4 },
    { x: 10.2, z: 7.4 },
  ];

  pedestalWorks.slice(0, pedestalCoords.length).forEach((art, idx) => {
    const pos = pedestalCoords[idx];
    const pGroup = new THREE.Group();
    pGroup.position.set(pos.x, 0, pos.z);

    const basePlinthGeo = new THREE.BoxGeometry(1.06, 0.08, 1.06);
    const revealGeo = new THREE.BoxGeometry(0.92, 0.05, 0.92);
    const colGeo = new THREE.BoxGeometry(0.94, 0.92, 0.94);
    const capGeo = new THREE.BoxGeometry(1.04, 0.06, 1.04);
    const brassBandGeo = new THREE.BoxGeometry(0.97, 0.022, 0.97);
    const shadowGeo = new THREE.PlaneGeometry(1.75, 1.75);
    geos.push(basePlinthGeo, revealGeo, colGeo, capGeo, brassBandGeo, shadowGeo);

    const basePlinth = new THREE.Mesh(basePlinthGeo, mats.baseboard);
    basePlinth.position.y = 0.04;
    basePlinth.receiveShadow = true;
    pGroup.add(basePlinth);

    const reveal = new THREE.Mesh(revealGeo, mats.pedestalReveal);
    reveal.position.y = 0.105;
    pGroup.add(reveal);

    const column = new THREE.Mesh(colGeo, mats.pedestalStone);
    column.position.y = 0.59;
    column.castShadow = true;
    column.receiveShadow = true;
    column.userData = { artworkId: art.id };
    pGroup.add(column);

    const brassBand = new THREE.Mesh(brassBandGeo, mats.brass);
    brassBand.position.y = 1.06;
    pGroup.add(brassBand);

    const cap = new THREE.Mesh(capGeo, mats.pedestalStone);
    cap.position.y = 1.1;
    cap.castShadow = true;
    cap.receiveShadow = true;
    pGroup.add(cap);

    const contact = new THREE.Mesh(shadowGeo, mats.contactShadow);
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.004;
    pGroup.add(contact);

    const objMat = new THREE.MeshStandardMaterial({
      roughness: 0.36,
      metalness: 0.05,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.14,
    });
    ownedMaterials.push(objMat);

    const riser = new THREE.Mesh(unitBoxGeo, mats.pedestalReveal);
    riser.position.y = 1.16;
    pGroup.add(riser);

    const displayMesh = new THREE.Mesh(unitBoxGeo, objMat);
    displayMesh.castShadow = true;
    displayMesh.userData = { artworkId: art.id };
    pGroup.add(displayMesh);

    const vitrineGeo = new THREE.BoxGeometry(0.9, 0.92, 0.9);
    geos.push(vitrineGeo);
    const vitrine = new THREE.Mesh(vitrineGeo, mats.vitrineGlass);
    vitrine.position.y = 1.13 + 0.46;
    vitrine.userData = { artworkId: art.id };
    pGroup.add(vitrine);

    const pedSpot = createTrackLightFixture(mats, geos, true);
    pedSpot.position.set(0, ROOM_H - 0.14, 0.35);
    pedSpot.rotation.y = Math.PI;
    pGroup.add(pedSpot);

    const plaqueTex = createPlaqueTexture(
      art.title,
      `${getCategoryLabel(art.category)} · ${art.year}`,
      art.accessionNumber
    );
    ownedTextures.push(plaqueTex);
    const plaqueMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.48,
      metalness: 0.08,
    });
    ownedMaterials.push(plaqueMat);

    const pPlaqueGeo = new THREE.BoxGeometry(0.46, 0.18, 0.015);
    geos.push(pPlaqueGeo);
    const plaqueFront = new THREE.Mesh(pPlaqueGeo, plaqueMat);
    plaqueFront.position.set(0, 0.84, 0.478);
    plaqueFront.userData = { artworkId: art.id };
    pGroup.add(plaqueFront);

    const applyPedestalLayout = (imgW?: number, imgH?: number) => {
      const { width: dispW, height: dispH } = computePedestalDisplayDimensions(art, imgW, imgH);
      riser.scale.set(Math.min(0.84, dispW + 0.14), 0.06, 0.34);
      displayMesh.scale.set(dispW, dispH, 0.032);
      displayMesh.position.y = 1.19 + dispH / 2;
    };

    applyPedestalLayout();

    const imgUrl = art.previewImageUrl || art.images[0];
    loadArtworkTexture(
      imgUrl,
      art.title,
      art.accessionNumber,
      textureLoader,
      maxAnisotropy,
      ownedTextures,
      objMat,
      (naturalW, naturalH) => applyPedestalLayout(naturalW, naturalH)
    );

    root.add(pGroup);

    colliders.push({
      minX: pos.x - 0.72,
      maxX: pos.x + 0.72,
      minZ: pos.z - 0.72,
      maxZ: pos.z + 0.72,
    });

    const worldCenter = new THREE.Vector3(pos.x, 1.5, pos.z);
    const cameraPosition = new THREE.Vector3(pos.x + 1.45, 1.72, pos.z + 1.95);

    interactiveTargets.push(displayMesh, vitrine, plaqueFront, column);
    exhibits.push({
      artwork: art,
      kind: 'pedestal',
      worldCenter,
      cameraPosition,
      lookTarget: worldCenter.clone(),
      interactiveMeshes: [displayMesh, vitrine, plaqueFront],
    });
  });

  return {
    root,
    exhibits,
    interactiveTargets,
    floorMesh,
    colliders,
    roomBounds: {
      minX: -ROOM_W / 2 + 0.85,
      maxX: ROOM_W / 2 - 0.85,
      minZ: -ROOM_D / 2 + 0.85,
      maxZ: ROOM_D / 2 - 0.85,
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      ownedMaterials.forEach((m) => m.dispose());
      ownedTextures.forEach((t) => t.dispose());
    },
  };
}
