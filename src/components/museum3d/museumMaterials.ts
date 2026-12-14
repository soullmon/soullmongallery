import * as THREE from 'three';

export interface MuseumMaterialSet {
  floor: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial;
  partitionWall: THREE.MeshStandardMaterial;
  baseboard: THREE.MeshStandardMaterial;
  pillarLower: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  skylightGlass: THREE.MeshStandardMaterial;
  trackMetal: THREE.MeshStandardMaterial;
  pedestalStone: THREE.MeshStandardMaterial;
  pedestalReveal: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  walnutFrame: THREE.MeshStandardMaterial;
  oakFrame: THREE.MeshStandardMaterial;
  linenMat: THREE.MeshStandardMaterial;
  benchLeather: THREE.MeshStandardMaterial;
  vitrineGlass: THREE.MeshPhysicalMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  rootBark: THREE.MeshStandardMaterial;
  rootTendril: THREE.MeshStandardMaterial;
  blueTreeBark: THREE.MeshStandardMaterial;
  goldLeaf: THREE.MeshStandardMaterial;
  spotBeam: THREE.MeshBasicMaterial;
  textures: THREE.Texture[];
  dispose: () => void;
}

function createWarmOakFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#B88B5D';
  ctx.fillRect(0, 0, size, size);

  const plankRows = 8;
  const plankH = size / plankRows;

  for (let row = 0; row < plankRows; row++) {
    const y = row * plankH;
    const offset = (row % 2) * (size * 0.5);

    for (let col = -1; col <= 2; col++) {
      const x = col * (size * 0.5) + offset;
      const w = size * 0.5;
      const toneShift = ((row * 7 + col * 13) % 5) * 4 - 8;
      const r = 186 + toneShift;
      const g = 141 + toneShift;
      const b = 94 + toneShift;
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(x, y, w, plankH);

      // Warm oak wood grain
      ctx.strokeStyle = 'rgba(115, 76, 40, 0.18)';
      ctx.lineWidth = 1;
      for (let gLine = 0; gLine < 6; gLine++) {
        const gy = y + ((gLine + 0.5) / 6) * plankH;
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(
          x + w * 0.33,
          gy + (gLine % 2 === 0 ? 1.5 : -1.5),
          x + w * 0.66,
          gy + (gLine % 2 === 0 ? -1.5 : 1.5),
          x + w,
          gy
        );
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(92, 62, 34, 0.34)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, plankH);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(10, 8);
  texture.anisotropy = Math.min(8, maxAnisotropy);
  return texture;
}

function createMuseumBlueWallTexture(maxAnisotropy: number, baseHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2000; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    const alpha = i % 4 === 0 ? 0.04 : 0.022;
    ctx.fillStyle = i % 2 === 0 ? `rgba(12,24,42,${alpha})` : `rgba(185,210,235,${alpha})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 2);
  texture.anisotropy = Math.min(4, maxAnisotropy);
  return texture;
}

function createTravertineTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2B303A';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 3) {
    const alpha = ((y * 19) % 10) * 0.01;
    ctx.fillStyle = y % 2 === 0 ? `rgba(14, 18, 26, ${alpha})` : `rgba(105, 118, 138, ${alpha * 0.5})`;
    ctx.fillRect(0, y, size, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.anisotropy = Math.min(4, maxAnisotropy);
  return texture;
}

function createBarkTexture(
  maxAnisotropy: number,
  baseHex: string,
  ridgeBaseRgb: [number, number, number],
  fissureRgba: string,
  mossRgba: string
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 6) {
    const delta = (x * 17) % 28;
    const r = Math.min(255, ridgeBaseRgb[0] + delta);
    const g = Math.min(255, ridgeBaseRgb[1] + delta);
    const b = Math.min(255, ridgeBaseRgb[2] + delta);
    ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.lineWidth = 2 + (x % 3);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= size; y += 32) {
      const wobble = Math.sin(y * 0.035 + x * 0.12) * 5;
      ctx.lineTo(x + wobble, y);
    }
    ctx.stroke();

    if (x % 18 === 0) {
      ctx.strokeStyle = fissureRgba;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 2, 0);
      for (let y = 0; y <= size; y += 32) {
        const wobble = Math.sin(y * 0.035 + x * 0.12) * 5;
        ctx.lineTo(x + 2 + wobble, y);
      }
      ctx.stroke();
    }
  }

  for (let i = 0; i < 360; i++) {
    const mx = (i * 97) % size;
    const my = (i * 193) % size;
    ctx.fillStyle = mossRgba;
    ctx.fillRect(mx, my, 4 + (i % 5), 10 + (i % 12));
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 4);
  texture.anisotropy = Math.min(4, maxAnisotropy);
  return texture;
}

function createSpotBeamTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255, 240, 210, 0.28)');
  grad.addColorStop(0.55, 'rgba(255, 232, 192, 0.08)');
  grad.addColorStop(1, 'rgba(255, 225, 175, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(12, 14, 18, 0.45)');
  grad.addColorStop(0.6, 'rgba(12, 14, 18, 0.16)');
  grad.addColorStop(1, 'rgba(12, 14, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createPlaqueTexture(
  title: string,
  subtitle: string,
  accession: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1E2D40';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#C9A25B';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  ctx.fillStyle = '#DFBA73';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(accession.toUpperCase(), 26, 44);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
  const cleanTitle = title.length > 26 ? `${title.slice(0, 25)}…` : title;
  ctx.fillText(cleanTitle.toUpperCase(), 26, 94);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '400 21px "Plus Jakarta Sans", sans-serif';
  const cleanSub = subtitle.length > 36 ? `${subtitle.slice(0, 35)}…` : subtitle;
  ctx.fillText(cleanSub, 26, 142);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFallbackArtworkTexture(
  title: string,
  accession: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#27394F');
  grad.addColorStop(1, '#192536');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#C9A25B';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 464, 464);

  ctx.fillStyle = '#DFBA73';
  ctx.textAlign = 'center';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(accession.toUpperCase(), 256, 224);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '600 32px "Plus Jakarta Sans", sans-serif';
  const clipped = title.length > 20 ? `${title.slice(0, 19)}…` : title;
  ctx.fillText(clipped.toUpperCase(), 256, 276);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMuseumMaterials(
  maxAnisotropy: number,
  isSoftwareGl: boolean
): MuseumMaterialSet {
  const floorTex = createWarmOakFloorTexture(maxAnisotropy);
  const wallTex = createMuseumBlueWallTexture(maxAnisotropy, '#2E4C6D');
  const partitionTex = createMuseumBlueWallTexture(maxAnisotropy, '#36587D');
  const travertineTex = createTravertineTexture(maxAnisotropy);
  const rootBarkTex = createBarkTexture(
    maxAnisotropy,
    '#291F18',
    [44, 34, 26],
    'rgba(10, 8, 6, 0.7)',
    'rgba(55, 62, 42, 0.2)'
  );
  const blueBarkTex = createBarkTexture(
    maxAnisotropy,
    '#1A4380',
    [32, 86, 158],
    'rgba(9, 25, 58, 0.72)',
    'rgba(110, 168, 238, 0.22)'
  );
  const beamTex = createSpotBeamTexture();
  const contactTex = createContactShadowTexture();

  const floor = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.36,
    metalness: 0.06,
  });

  const wall = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.82,
    metalness: 0.04,
  });

  const partitionWall = new THREE.MeshStandardMaterial({
    map: partitionTex,
    roughness: 0.8,
    metalness: 0.04,
  });

  const baseboard = new THREE.MeshStandardMaterial({
    color: 0x1e2128,
    roughness: 0.48,
    metalness: 0.18,
  });

  const pillarLower = new THREE.MeshStandardMaterial({
    color: 0x161b26,
    roughness: 0.52,
    metalness: 0.14,
  });

  // Dark upper vault ceiling per user request
  const ceiling = new THREE.MeshStandardMaterial({
    color: 0x101216,
    roughness: 0.9,
    metalness: 0.06,
  });

  const skylightGlass = new THREE.MeshStandardMaterial({
    color: 0x262930,
    emissive: 0xffe4be,
    emissiveIntensity: 0.32,
    roughness: 0.38,
    metalness: 0.0,
  });

  const trackMetal = new THREE.MeshStandardMaterial({
    color: 0x1a1c20,
    roughness: 0.4,
    metalness: 0.72,
  });

  const pedestalStone = new THREE.MeshStandardMaterial({
    map: travertineTex,
    roughness: 0.58,
    metalness: 0.08,
  });

  const pedestalReveal = new THREE.MeshStandardMaterial({
    color: 0x14171f,
    roughness: 0.5,
    metalness: 0.3,
  });

  const brass = new THREE.MeshStandardMaterial({
    color: 0xd4ad62,
    roughness: 0.26,
    metalness: 0.88,
  });

  const walnutFrame = new THREE.MeshStandardMaterial({
    color: 0x3b2619,
    roughness: 0.44,
    metalness: 0.08,
  });

  const oakFrame = new THREE.MeshStandardMaterial({
    color: 0x8f6e49,
    roughness: 0.46,
    metalness: 0.06,
  });

  const linenMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe6,
    roughness: 0.9,
    metalness: 0.0,
  });

  const benchLeather = new THREE.MeshStandardMaterial({
    color: 0x1b2029,
    roughness: 0.52,
    metalness: 0.08,
  });

  const vitrineGlass = isSoftwareGl
    ? new THREE.MeshPhysicalMaterial({
        color: 0xe3eef5,
        roughness: 0.12,
        metalness: 0.05,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.06,
        metalness: 0.0,
        transmission: 0.78,
        thickness: 0.05,
        ior: 1.48,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    depthWrite: false,
  });

  const rootBark = new THREE.MeshStandardMaterial({
    map: rootBarkTex,
    roughness: 0.9,
    metalness: 0.03,
  });

  const rootTendril = new THREE.MeshStandardMaterial({
    map: rootBarkTex,
    color: 0xbdaea0,
    roughness: 0.92,
    metalness: 0.02,
  });

  // Hero Sculpted Tree Materials: Cobalt Blue Trunk & Shimmering Gold Leaves
  const blueTreeBark = new THREE.MeshStandardMaterial({
    map: blueBarkTex,
    roughness: 0.68,
    metalness: 0.14,
    emissive: new THREE.Color(0x0b2149),
    emissiveIntensity: 0.22,
  });

  const goldLeaf = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    roughness: 0.24,
    metalness: 0.78,
    emissive: new THREE.Color(0x5a3b00),
    emissiveIntensity: 0.25,
    side: THREE.DoubleSide,
  });

  const spotBeam = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const textures = [
    floorTex,
    wallTex,
    partitionTex,
    travertineTex,
    rootBarkTex,
    blueBarkTex,
    beamTex,
    contactTex,
  ];

  return {
    floor,
    wall,
    partitionWall,
    baseboard,
    pillarLower,
    ceiling,
    skylightGlass,
    trackMetal,
    pedestalStone,
    pedestalReveal,
    brass,
    walnutFrame,
    oakFrame,
    linenMat,
    benchLeather,
    vitrineGlass,
    contactShadow,
    rootBark,
    rootTendril,
    blueTreeBark,
    goldLeaf,
    spotBeam,
    textures,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      floor.dispose();
      wall.dispose();
      partitionWall.dispose();
      baseboard.dispose();
      pillarLower.dispose();
      ceiling.dispose();
      skylightGlass.dispose();
      trackMetal.dispose();
      pedestalStone.dispose();
      pedestalReveal.dispose();
      brass.dispose();
      walnutFrame.dispose();
      oakFrame.dispose();
      linenMat.dispose();
      benchLeather.dispose();
      vitrineGlass.dispose();
      contactShadow.dispose();
      rootBark.dispose();
      rootTendril.dispose();
      blueTreeBark.dispose();
      goldLeaf.dispose();
      spotBeam.dispose();
    },
  };
}
