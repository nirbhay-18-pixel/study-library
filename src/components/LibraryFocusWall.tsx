import { memo, useEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { RoomBounds } from '../utils/libraryLayout';

export interface StudyChallengePreset {
  id: string;
  label: string;
  detail: string;
}

export interface NoticeBoardItem {
  id: string;
  badge: string;
  title: string;
  body: string;
  pinColor: string;
  paperColor: string;
  tiltRad: number;
}

export interface FocusBoardConfig {
  brandTitle: string;
  roomTitle: string;
  challenges: StudyChallengePreset[];
  notices: NoticeBoardItem[];
}

export const DEFAULT_FOCUS_BOARD_CONFIG: FocusBoardConfig = {
  brandTitle: 'STUDYHUB',
  roomTitle: 'QUIET READING ROOM',
  challenges: [
    {
      id: 'deep-focus',
      label: "TODAY'S STUDY CHALLENGE",
      detail: '2h Deep Focus Sprint — Single Topic, Zero Distractions',
    },
    {
      id: 'pomodoro-block',
      label: "TODAY'S STUDY CHALLENGE",
      detail: '3 × 50m Active Recall Blocks — Physics, Math & Chemistry',
    },
    {
      id: 'evening-revision',
      label: "TODAY'S STUDY CHALLENGE",
      detail: '90m Problem Solving & Error-Log Review',
    },
  ],
  notices: [
    {
      id: 'event-1',
      badge: 'STUDY EVENT',
      title: 'Evening Quiet Sprint',
      body: 'Daily 7:00 PM – 9:00 PM\nShared silent focus session',
      pinColor: '#B83227',
      paperColor: '#FFF9E6',
      tiltRad: -0.028,
    },
    {
      id: 'challenge-1',
      badge: 'WEEKLY CHALLENGE',
      title: '25h Consistency Goal',
      body: 'Log daily blocks across\nall core study subjects',
      pinColor: '#1B7A43',
      paperColor: '#EDF8F1',
      tiltRad: 0.025,
    },
    {
      id: 'announce-1',
      badge: 'ANNOUNCEMENT',
      title: 'Desk Modes & Etiquette',
      body: 'Choose Book or Laptop\nKeep audio muted in room',
      pinColor: '#1F6396',
      paperColor: '#EEF6FC',
      tiltRad: -0.018,
    },
  ],
};

interface AcademicPosterSpec {
  subject: string;
  subtitle: string;
  formula: string;
  bgTop: string;
  bgBottom: string;
  accent: string;
  motif: 'physics' | 'math' | 'chemistry';
}

const ACADEMIC_POSTERS: AcademicPosterSpec[] = [
  {
    subject: 'PHYSICS',
    subtitle: 'Mechanics & Fields',
    formula: 'F = ma   •   E = mc²',
    bgTop: '#162A40',
    bgBottom: '#0D1928',
    accent: '#78CEEF',
    motif: 'physics',
  },
  {
    subject: 'MATHEMATICS',
    subtitle: 'Calculus & Geometry',
    formula: '∫ f(x) dx  •  eⁱπ + 1 = 0',
    bgTop: '#1A352A',
    bgBottom: '#0F211A',
    accent: '#7FE0B0',
    motif: 'math',
  },
  {
    subject: 'CHEMISTRY',
    subtitle: 'Structure & Reactions',
    formula: 'PV = nRT  •  ΔG = ΔH - TΔS',
    bgTop: '#31203D',
    bgBottom: '#1C1124',
    accent: '#D8A6EE',
    motif: 'chemistry',
  },
];

/**
 * Word-wraps text cleanly to fit strictly within `maxWidth` in canvas pixels,
 * returning at most `maxLines` lines without horizontal squeezing or clipping.
 */
export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];

    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
        if (lines.length >= maxLines) break;
      }
    }
    if (lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length >= maxLines) break;
  }

  return lines.slice(0, maxLines);
}

function configureSharpTexture(tex: THREE.CanvasTexture, anisotropy: number): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function createSmartboardTexture(
  params: {
    brandTitle: string;
    roomTitle: string;
    clockText: string;
    dateText: string;
    challengeLabel: string;
    challengeDetail: string;
    activeStudentsCount: number;
    communityStudyText: string;
  },
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Rich deep matte slate-green chalkboard gradient with strong readability contrast
    const grad = ctx.createLinearGradient(0, 0, 2048, 1024);
    grad.addColorStop(0, '#133426');
    grad.addColorStop(0.5, '#102C20');
    grad.addColorStop(1, '#0D241A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 2048, 1024);

    // Subtle matte chalkboard shading
    ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
    ctx.beginPath();
    ctx.ellipse(680, 440, 520, 210, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(1460, 620, 440, 180, -0.08, 0, Math.PI * 2);
    ctx.fill();

    // Consistent safe margin frame
    const padX = 96;
    ctx.strokeStyle = 'rgba(241, 232, 206, 0.28)';
    ctx.lineWidth = 5;
    ctx.strokeRect(48, 48, 1952, 928);

    // Header Row: Brand & Room Title (left) + Digital Clock Box (right)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FAF3E3';
    ctx.font = '800 84px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.fillText(params.brandTitle, padX, 86, 1180);

    ctx.fillStyle = '#9ED4B7';
    ctx.font = '700 38px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.fillText(params.roomTitle, padX + 4, 184, 1180);

    // Digital clock widget
    const clockBoxX = 1360;
    const clockBoxY = 82;
    const clockBoxW = 588;
    const clockBoxH = 158;
    ctx.fillStyle = 'rgba(7, 20, 14, 0.7)';
    ctx.strokeStyle = 'rgba(158, 212, 183, 0.48)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(clockBoxX, clockBoxY, clockBoxW, clockBoxH, 22);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ECFFF4';
    ctx.font = '700 66px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText(params.clockText, clockBoxX + clockBoxW - 36, clockBoxY + 24, clockBoxW - 72);

    ctx.fillStyle = '#9ED4B7';
    ctx.font = '600 30px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.fillText(params.dateText, clockBoxX + clockBoxW - 36, clockBoxY + 104, clockBoxW - 72);

    // Upper chalk rule
    ctx.strokeStyle = 'rgba(247, 241, 223, 0.24)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(padX, 272);
    ctx.lineTo(2048 - padX, 272);
    ctx.stroke();

    // Middle Focus Section: Multi-line wrapped Today's Study Challenge
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F7D27B';
    ctx.font = '800 36px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.fillText(`★  ${params.challengeLabel}`, padX, 304, 1856);

    ctx.fillStyle = '#FFFDF7';
    ctx.font = '700 56px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    const challengeLines = wrapCanvasText(ctx, params.challengeDetail, 1856, 2);
    challengeLines.forEach((line, idx) => {
      ctx.fillText(line, padX, 366 + idx * 72);
    });

    // Lower chalk rule
    ctx.strokeStyle = 'rgba(247, 210, 123, 0.34)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(padX, 536);
    ctx.lineTo(2048 - padX, 536);
    ctx.stroke();

    // Bottom Section: Anonymous Aggregate Community Stats Cards
    const drawStatCard = (x: number, w: number, label: string, value: string, sub: string) => {
      const y = 576;
      const h = 304;
      ctx.fillStyle = 'rgba(7, 22, 15, 0.62)';
      ctx.strokeStyle = 'rgba(247, 241, 223, 0.24)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 24);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#9ED4B7';
      ctx.font = '700 32px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
      ctx.fillText(label, x + 44, y + 40, w - 88);

      ctx.fillStyle = '#FFFDF7';
      ctx.font = '800 92px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
      ctx.fillText(value, x + 44, y + 104, w - 88);

      ctx.fillStyle = 'rgba(225, 242, 233, 0.78)';
      ctx.font = '600 28px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
      ctx.fillText(sub, x + 44, y + 226, w - 88);
    };

    drawStatCard(
      padX,
      896,
      'ACTIVE STUDENTS IN ROOM',
      String(params.activeStudentsCount),
      'Anonymous live room count'
    );
    drawStatCard(
      padX + 960,
      896,
      'COMMUNITY STUDY HOURS',
      params.communityStudyText,
      'Aggregate shared & room study time'
    );

    // Secondary footer hint inside safe margin
    ctx.fillStyle = 'rgba(220, 238, 228, 0.62)';
    ctx.font = '600 26px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Click board to cycle daily study challenge', 1024, 916, 1800);
  }

  return configureSharpTexture(new THREE.CanvasTexture(canvas), anisotropy);
}

function createPosterTexture(spec: AcademicPosterSpec, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Warm archival cream matboard
    ctx.fillStyle = '#F3EAD8';
    ctx.fillRect(0, 0, 768, 1024);

    // Inner mat bevel line
    ctx.strokeStyle = '#C9B79A';
    ctx.lineWidth = 6;
    ctx.strokeRect(50, 50, 668, 924);

    // Poster field
    const grad = ctx.createLinearGradient(58, 58, 58, 966);
    grad.addColorStop(0, spec.bgTop);
    grad.addColorStop(1, spec.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(58, 58, 652, 908);

    ctx.strokeStyle = spec.accent;
    ctx.lineWidth = 5;
    ctx.strokeRect(84, 84, 600, 856);

    // Scientific illustration
    ctx.save();
    ctx.translate(384, 390);
    ctx.strokeStyle = spec.accent;
    ctx.lineWidth = 6;
    if (spec.motif === 'physics') {
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.ellipse(0, 0, 170, 62, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = spec.accent;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
    } else if (spec.motif === 'math') {
      ctx.beginPath();
      ctx.arc(0, 0, 140, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-175, 0);
      ctx.lineTo(175, 0);
      ctx.moveTo(0, -175);
      ctx.lineTo(0, 175);
      ctx.stroke();
      ctx.strokeStyle = '#FAF3E3';
      ctx.lineWidth = 7;
      ctx.beginPath();
      for (let x = -148; x <= 148; x += 6) {
        const y = -0.0068 * x * x + 90;
        if (x === -148) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const px = Math.cos(a) * 132;
        const py = Math.sin(a) * 132;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Crisp poster typography safely inside inner rule
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFDF7';
    ctx.font = '800 66px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.fillText(spec.subject, 384, 695, 560);

    ctx.fillStyle = spec.accent;
    ctx.font = '700 34px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.fillText(spec.subtitle, 384, 764, 560);

    ctx.strokeStyle = 'rgba(255, 253, 247, 0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(140, 814);
    ctx.lineTo(628, 814);
    ctx.stroke();

    ctx.fillStyle = '#F7F0DF';
    ctx.font = '700 34px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText(spec.formula, 384, 868, 560);
  }
  return configureSharpTexture(new THREE.CanvasTexture(canvas), anisotropy);
}

function createCorkTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#B88B5D';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2200; i++) {
      const x = (i * 97) % 512;
      const y = (i * 193) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(110, 72, 36, 0.2)' : 'rgba(235, 206, 168, 0.18)';
      ctx.fillRect(x, y, 4, 3);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  return tex;
}

function createNoticeCardTexture(item: NoticeBoardItem, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Paper sheet with clean margin & subtle ruled lines
    ctx.fillStyle = item.paperColor;
    ctx.fillRect(0, 0, 640, 512);

    ctx.strokeStyle = 'rgba(72, 56, 38, 0.24)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 632, 504);

    // Subtle notebook lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 2;
    for (let y = 248; y <= 460; y += 52) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(600, y);
      ctx.stroke();
    }

    // Category header banner below pushpin clearance
    ctx.fillStyle = item.pinColor;
    ctx.beginPath();
    ctx.roundRect(40, 68, 560, 60, 10);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 30px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.badge, 320, 99, 520);

    // Large wrapped title
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '800 42px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    const titleLines = wrapCanvasText(ctx, item.title, 560, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, 40, 152 + idx * 48);
    });

    // Supporting body wrapped cleanly inside the card
    const bodyStartY = 160 + titleLines.length * 48 + 18;
    ctx.fillStyle = '#334155';
    ctx.font = '600 32px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    const bodyLines = wrapCanvasText(ctx, item.body, 560, 4);
    bodyLines.forEach((line, idx) => {
      ctx.fillText(line, 40, bodyStartY + idx * 44);
    });
  }
  return configureSharpTexture(new THREE.CanvasTexture(canvas), anisotropy);
}

function createHeaderPlaqueTexture(text: string, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#402715';
    ctx.fillRect(0, 0, 1024, 160);
    ctx.strokeStyle = '#C9A258';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, 1000, 136);
    ctx.fillStyle = '#F7E7C4';
    ctx.font = '800 50px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 512, 82, 940);
  }
  return configureSharpTexture(new THREE.CanvasTexture(canvas), anisotropy);
}

function WallSconce({
  position,
  brassMat,
  shadeMat,
  bulbMat,
}: {
  position: [number, number, number];
  brassMat: THREE.MeshStandardMaterial;
  shadeMat: THREE.MeshStandardMaterial;
  bulbMat: THREE.MeshStandardMaterial;
}) {
  return (
    <group position={position}>
      <mesh position={[0, 0, 0.015]} rotation={[Math.PI / 2, 0, 0]} material={brassMat}>
        <cylinderGeometry args={[0.095, 0.095, 0.03, 16]} />
      </mesh>
      <mesh position={[0, 0, 0.1]} material={brassMat}>
        <boxGeometry args={[0.035, 0.035, 0.16]} />
      </mesh>
      <mesh position={[0, 0.09, 0.16]} material={shadeMat}>
        <cylinderGeometry args={[0.085, 0.15, 0.18, 18, 1, true]} />
      </mesh>
      <mesh position={[0, 0.07, 0.16]} material={bulbMat}>
        <sphereGeometry args={[0.048, 10, 8]} />
      </mesh>
    </group>
  );
}

function MiniLedgePlant({
  position,
  potColor = '#B56B4E',
}: {
  position: [number, number, number];
  potColor?: string;
}) {
  return (
    <group position={position}>
      <mesh position={[0, 0.08, 0]} castShadow>
        <cylinderGeometry args={[0.085, 0.065, 0.16, 12]} />
        <meshStandardMaterial color={potColor} roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.21, 0]}>
        <sphereGeometry args={[0.095, 10, 8]} />
        <meshStandardMaterial color="#44764B" roughness={0.88} />
      </mesh>
      <mesh position={[0.06, 0.18, 0.02]}>
        <sphereGeometry args={[0.065, 8, 8]} />
        <meshStandardMaterial color="#588C5A" roughness={0.88} />
      </mesh>
      <mesh position={[-0.06, 0.19, -0.02]}>
        <sphereGeometry args={[0.065, 8, 8]} />
        <meshStandardMaterial color="#37643E" roughness={0.88} />
      </mesh>
    </group>
  );
}

export interface StudyHubFocusWallProps {
  roomBounds: RoomBounds;
  activeStudentsCount: number;
  communityHoursTotal: number;
  boardConfig?: FocusBoardConfig;
}

/**
 * 3D "StudyHub Focus Wall" mounted flush on the front wall (z = roomBounds.maxZ)
 * facing seated students (-Z). Uses zero extra dynamic GPU lights and disposes
 * all textures and materials cleanly on update and unmount.
 */
export const StudyHubFocusWall = memo(function StudyHubFocusWall({
  roomBounds,
  activeStudentsCount,
  communityHoursTotal,
  boardConfig = DEFAULT_FOCUS_BOARD_CONFIG,
}: StudyHubFocusWallProps) {
  const { gl } = useThree();
  const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy?.() ?? 4);

  const [challengeIndex, setChallengeIndex] = useState(0);
  const [minuteKey, setMinuteKey] = useState(() => {
    const d = new Date();
    return `${d.getHours()}:${d.getMinutes()}:${d.getDate()}`;
  });

  useEffect(() => {
    const id = window.setInterval(() => {
      const d = new Date();
      setMinuteKey(`${d.getHours()}:${d.getMinutes()}:${d.getDate()}`);
    }, 15_000);
    return () => clearInterval(id);
  }, []);

  const sharedMats = useMemo(() => {
    const corkTex = createCorkTexture(anisotropy);
    const headerTex = createHeaderPlaqueTexture(
      `${boardConfig.brandTitle}  •  ${boardConfig.roomTitle}`,
      anisotropy
    );
    const posterTextures = ACADEMIC_POSTERS.map((p) => createPosterTexture(p, anisotropy));
    const noticeTextures = boardConfig.notices.map((n) => createNoticeCardTexture(n, anisotropy));

    return {
      oakFrameMat: new THREE.MeshStandardMaterial({ color: '#4B2F1A', roughness: 0.68 }),
      oakTrimMat: new THREE.MeshStandardMaterial({ color: '#6E482A', roughness: 0.72 }),
      wainscotPanelMat: new THREE.MeshStandardMaterial({ color: '#7D5332', roughness: 0.78 }),
      brassMat: new THREE.MeshStandardMaterial({ color: '#B88D3E', metalness: 0.65, roughness: 0.3 }),
      shadeMat: new THREE.MeshStandardMaterial({
        color: '#F7E7C6',
        emissive: '#FFDA94',
        emissiveIntensity: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.55,
      }),
      bulbMat: new THREE.MeshStandardMaterial({
        color: '#FFF6DF',
        emissive: '#FFE4A0',
        emissiveIntensity: 0.92,
      }),
      corkMat: new THREE.MeshStandardMaterial({ map: corkTex, roughness: 0.92 }),
      headerMat: new THREE.MeshStandardMaterial({ map: headerTex, roughness: 0.55 }),
      chalkWhiteMat: new THREE.MeshStandardMaterial({ color: '#F5F2EB', roughness: 0.95 }),
      chalkYellowMat: new THREE.MeshStandardMaterial({ color: '#F5DA7A', roughness: 0.95 }),
      eraserWoodMat: new THREE.MeshStandardMaterial({ color: '#7A4F2B', roughness: 0.8 }),
      eraserFeltMat: new THREE.MeshStandardMaterial({ color: '#2E343B', roughness: 0.95 }),
      cardShadowMat: new THREE.MeshStandardMaterial({ color: '#5A3E25', roughness: 0.95 }),
      posterMats: posterTextures.map(
        (tex) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.46 })
      ),
      noticeMats: noticeTextures.map(
        (tex) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86 })
      ),
      dispose: () => {
        corkTex.dispose();
        headerTex.dispose();
        posterTextures.forEach((t) => t.dispose());
        noticeTextures.forEach((t) => t.dispose());
      },
    };
  }, [boardConfig, anisotropy]);

  useEffect(() => {
    return () => {
      sharedMats.oakFrameMat.dispose();
      sharedMats.oakTrimMat.dispose();
      sharedMats.wainscotPanelMat.dispose();
      sharedMats.brassMat.dispose();
      sharedMats.shadeMat.dispose();
      sharedMats.bulbMat.dispose();
      sharedMats.corkMat.dispose();
      sharedMats.headerMat.dispose();
      sharedMats.chalkWhiteMat.dispose();
      sharedMats.chalkYellowMat.dispose();
      sharedMats.eraserWoodMat.dispose();
      sharedMats.eraserFeltMat.dispose();
      sharedMats.cardShadowMat.dispose();
      sharedMats.posterMats.forEach((m) => m.dispose());
      sharedMats.noticeMats.forEach((m) => m.dispose());
      sharedMats.dispose();
    };
  }, [sharedMats]);

  const activeChallenge =
    boardConfig.challenges[challengeIndex % Math.max(1, boardConfig.challenges.length)] ?? {
      id: 'default',
      label: "TODAY'S STUDY CHALLENGE",
      detail: '2h Deep Focus Sprint',
    };

  const formattedCommunityHours = `${Math.max(0, communityHoursTotal).toFixed(1)} hrs`;

  const smartboardTexture = useMemo(() => {
    const now = new Date();
    const clockText = now.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
    const dateText = now
      .toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      })
      .toUpperCase();

    return createSmartboardTexture(
      {
        brandTitle: boardConfig.brandTitle,
        roomTitle: boardConfig.roomTitle,
        clockText,
        dateText,
        challengeLabel: activeChallenge.label,
        challengeDetail: activeChallenge.detail,
        activeStudentsCount,
        communityStudyText: formattedCommunityHours,
      },
      anisotropy
    );
  }, [
    boardConfig.brandTitle,
    boardConfig.roomTitle,
    activeChallenge.label,
    activeChallenge.detail,
    activeStudentsCount,
    formattedCommunityHours,
    minuteKey,
    anisotropy,
  ]);

  useEffect(() => () => smartboardTexture.dispose(), [smartboardTexture]);

  const wallWidth = roomBounds.halfWidth * 2;

  return (
    <group position={[0, 0, roomBounds.maxZ - 0.1]} rotation={[0, Math.PI, 0]}>
      {/* Lower oak wainscoting & architectural molding */}
      <mesh position={[0, 0.46, 0.015]} material={sharedMats.wainscotPanelMat} receiveShadow>
        <boxGeometry args={[wallWidth - 0.24, 0.92, 0.03]} />
      </mesh>
      <mesh position={[0, 0.94, 0.035]} material={sharedMats.oakFrameMat} castShadow>
        <boxGeometry args={[wallWidth - 0.2, 0.06, 0.07]} />
      </mesh>
      {[-4.35, -3.05, -1.65, 0, 1.65, 3.05, 4.35].map((x) => (
        <mesh key={`wainscot-${x}`} position={[x, 0.46, 0.036]} material={sharedMats.oakTrimMat}>
          <boxGeometry args={[1.02, 0.64, 0.018]} />
        </mesh>
      ))}
      {[-5.25, -2.26, 2.26, 5.25].map((x) => (
        <mesh key={`pilaster-${x}`} position={[x, 2.4, 0.025]} material={sharedMats.oakTrimMat} castShadow>
          <boxGeometry args={[0.14, 4.6, 0.05]} />
        </mesh>
      ))}
      <mesh position={[0, 4.7, 0.035]} material={sharedMats.oakFrameMat}>
        <boxGeometry args={[wallWidth - 0.2, 0.12, 0.07]} />
      </mesh>

      {/* 1. CENTRAL INTERACTIVE CHALKBOARD / SMARTBOARD */}
      <group
        position={[0, 2.68, 0.02]}
        onClick={(e) => {
          e.stopPropagation();
          setChallengeIndex((prev) => (prev + 1) % Math.max(1, boardConfig.challenges.length));
        }}
      >
        {/* Top wooden header plaque */}
        <mesh position={[0, 1.24, 0.025]} material={sharedMats.oakFrameMat} castShadow>
          <boxGeometry args={[3.3, 0.34, 0.05]} />
        </mesh>
        <mesh position={[0, 1.24, 0.052]} material={sharedMats.headerMat}>
          <planeGeometry args={[3.16, 0.28]} />
        </mesh>

        {/* Rich multi-stepped oak outer frame & inner bevel */}
        <mesh position={[0, 0, 0.015]} material={sharedMats.oakFrameMat} castShadow>
          <boxGeometry args={[4.22, 2.14, 0.04]} />
        </mesh>
        <mesh position={[0, 1.01, 0.048]} material={sharedMats.oakTrimMat} castShadow>
          <boxGeometry args={[4.26, 0.12, 0.082]} />
        </mesh>
        <mesh position={[0, -1.01, 0.048]} material={sharedMats.oakTrimMat} castShadow>
          <boxGeometry args={[4.26, 0.12, 0.082]} />
        </mesh>
        <mesh position={[-2.07, 0, 0.048]} material={sharedMats.oakTrimMat} castShadow>
          <boxGeometry args={[0.12, 2.14, 0.082]} />
        </mesh>
        <mesh position={[2.07, 0, 0.048]} material={sharedMats.oakTrimMat} castShadow>
          <boxGeometry args={[0.12, 2.14, 0.082]} />
        </mesh>

        {/* Inner dark trim lip for crisp frame depth */}
        <mesh position={[0, 0.94, 0.045]} material={sharedMats.oakFrameMat}>
          <boxGeometry args={[4.02, 0.035, 0.03]} />
        </mesh>
        <mesh position={[0, -0.94, 0.045]} material={sharedMats.oakFrameMat}>
          <boxGeometry args={[4.02, 0.035, 0.03]} />
        </mesh>

        {/* Brass corner brackets */}
        {[
          [-2.06, 1.0],
          [2.06, 1.0],
          [-2.06, -1.0],
          [2.06, -1.0],
        ].map(([bx, by], i) => (
          <mesh key={`brass-${i}`} position={[bx, by, 0.092]} material={sharedMats.brassMat}>
            <boxGeometry args={[0.12, 0.12, 0.012]} />
          </mesh>
        ))}

        {/* Deep matte green chalkboard surface (low specular washout) */}
        <mesh position={[0, 0, 0.042]}>
          <planeGeometry args={[3.96, 1.86]} />
          <meshStandardMaterial
            map={smartboardTexture}
            roughness={0.93}
            metalness={0.01}
            envMapIntensity={0.25}
          />
        </mesh>

        {/* 3D chalk & eraser tray */}
        <mesh position={[0, -1.08, 0.095]} material={sharedMats.oakFrameMat} castShadow>
          <boxGeometry args={[4.14, 0.045, 0.15]} />
        </mesh>
        <mesh position={[-1.2, -1.046, 0.12]} rotation={[0, 0.12, Math.PI / 2]} material={sharedMats.chalkWhiteMat}>
          <cylinderGeometry args={[0.012, 0.012, 0.12, 8]} />
        </mesh>
        <mesh position={[-1.02, -1.046, 0.115]} rotation={[0, -0.08, Math.PI / 2]} material={sharedMats.chalkYellowMat}>
          <cylinderGeometry args={[0.012, 0.012, 0.11, 8]} />
        </mesh>
        <group position={[1.15, -1.035, 0.12]}>
          <mesh position={[0, 0.012, 0]} material={sharedMats.eraserWoodMat} castShadow>
            <boxGeometry args={[0.18, 0.024, 0.065]} />
          </mesh>
          <mesh position={[0, -0.006, 0]} material={sharedMats.eraserFeltMat}>
            <boxGeometry args={[0.175, 0.014, 0.062]} />
          </mesh>
        </group>
      </group>

      {/* 2. THREE FRAMED ACADEMIC POSTERS (LEFT BAY: PHYSICS, MATHEMATICS, CHEMISTRY) */}
      {ACADEMIC_POSTERS.map((poster, index) => {
        const px = -4.64 + index * 0.96;
        return (
          <group key={poster.subject} position={[px, 2.68, 0.025]}>
            {/* Backing & molded 3D frame rails */}
            <mesh position={[0, 0, 0]} material={sharedMats.oakFrameMat} castShadow>
              <boxGeometry args={[0.84, 1.12, 0.032]} />
            </mesh>
            <mesh position={[0, 0.54, 0.024]} material={sharedMats.oakTrimMat}>
              <boxGeometry args={[0.86, 0.045, 0.036]} />
            </mesh>
            <mesh position={[0, -0.54, 0.024]} material={sharedMats.oakTrimMat}>
              <boxGeometry args={[0.86, 0.045, 0.036]} />
            </mesh>
            <mesh position={[-0.41, 0, 0.024]} material={sharedMats.oakTrimMat}>
              <boxGeometry args={[0.045, 1.12, 0.036]} />
            </mesh>
            <mesh position={[0.41, 0, 0.024]} material={sharedMats.oakTrimMat}>
              <boxGeometry args={[0.045, 1.12, 0.036]} />
            </mesh>
            <mesh position={[0, 0, 0.02]} material={sharedMats.posterMats[index]}>
              <planeGeometry args={[0.76, 1.02]} />
            </mesh>
          </group>
        );
      })}

      <group position={[-3.68, 1.38, 0.11]}>
        <mesh material={sharedMats.oakTrimMat} castShadow receiveShadow>
          <boxGeometry args={[2.55, 0.05, 0.22]} />
        </mesh>
        <mesh position={[-1.05, -0.08, -0.03]} material={sharedMats.oakFrameMat}>
          <boxGeometry args={[0.06, 0.12, 0.14]} />
        </mesh>
        <mesh position={[1.05, -0.08, -0.03]} material={sharedMats.oakFrameMat}>
          <boxGeometry args={[0.06, 0.12, 0.14]} />
        </mesh>
        <MiniLedgePlant position={[-0.95, 0.025, 0.01]} potColor="#B56B4E" />
        <MiniLedgePlant position={[0.92, 0.025, 0.01]} potColor="#5B7E74" />
        <mesh position={[-0.08, 0.055, 0]} castShadow>
          <boxGeometry args={[0.32, 0.06, 0.18]} />
          <meshStandardMaterial color="#355C7D" roughness={0.78} />
        </mesh>
        <mesh position={[-0.04, 0.11, 0]} rotation={[0, 0.08, 0]} castShadow>
          <boxGeometry args={[0.28, 0.05, 0.16]} />
          <meshStandardMaterial color="#9B3F45" roughness={0.78} />
        </mesh>
      </group>

      {/* 3. WOODEN COMMUNITY NOTICEBOARD (RIGHT BAY) */}
      <group position={[3.74, 2.66, 0.025]}>
        <mesh position={[0, 0, 0.01]} material={sharedMats.oakFrameMat} castShadow>
          <boxGeometry args={[2.72, 1.56, 0.04]} />
        </mesh>
        <mesh position={[0, 0, 0.032]} material={sharedMats.corkMat}>
          <planeGeometry args={[2.52, 1.36]} />
        </mesh>
        <mesh position={[0, 0.78, 0.042]} material={sharedMats.oakTrimMat} castShadow>
          <boxGeometry args={[2.74, 0.1, 0.07]} />
        </mesh>
        <mesh position={[0, -0.78, 0.042]} material={sharedMats.oakTrimMat} castShadow>
          <boxGeometry args={[2.74, 0.09, 0.07]} />
        </mesh>
        <mesh position={[-1.32, 0, 0.042]} material={sharedMats.oakTrimMat} castShadow>
          <boxGeometry args={[0.09, 1.56, 0.07]} />
        </mesh>
        <mesh position={[1.32, 0, 0.042]} material={sharedMats.oakTrimMat} castShadow>
          <boxGeometry args={[0.09, 1.56, 0.07]} />
        </mesh>

        {/* Pinned 3D printed notice cards with contact shadow & pushpin */}
        {boardConfig.notices.slice(0, 3).map((item, idx) => {
          const nx = -0.82 + idx * 0.82;
          return (
            <group key={item.id} position={[nx, -0.01, 0.046]} rotation={[0, 0, item.tiltRad]}>
              <mesh position={[0.012, -0.014, -0.008]} material={sharedMats.cardShadowMat}>
                <planeGeometry args={[0.74, 0.92]} />
              </mesh>
              <mesh castShadow>
                <boxGeometry args={[0.74, 0.92, 0.012]} />
                <meshStandardMaterial color={item.paperColor} roughness={0.9} />
              </mesh>
              <mesh position={[0, 0, 0.007]} material={sharedMats.noticeMats[idx]}>
                <planeGeometry args={[0.72, 0.9]} />
              </mesh>
              {/* Metallic pushpin stem + colored head */}
              <mesh position={[0, 0.39, 0.014]} rotation={[Math.PI / 2, 0, 0]} material={sharedMats.brassMat}>
                <cylinderGeometry args={[0.006, 0.006, 0.014, 8]} />
              </mesh>
              <mesh position={[0, 0.39, 0.024]}>
                <sphereGeometry args={[0.024, 10, 8]} />
                <meshStandardMaterial color={item.pinColor} roughness={0.32} />
              </mesh>
            </group>
          );
        })}
      </group>

      <group position={[3.74, 1.38, 0.11]}>
        <mesh material={sharedMats.oakTrimMat} castShadow receiveShadow>
          <boxGeometry args={[2.35, 0.05, 0.22]} />
        </mesh>
        <MiniLedgePlant position={[-0.88, 0.025, 0.01]} potColor="#6B8E78" />
        <MiniLedgePlant position={[0.88, 0.025, 0.01]} potColor="#C27D56" />
      </group>

      {/* 4. WARM WALL SCONCES */}
      {[-4.85, -2.05, 2.05, 4.85].map((lx) => (
        <WallSconce
          key={`sconce-${lx}`}
          position={[lx, 3.92, 0.02]}
          brassMat={sharedMats.brassMat}
          shadeMat={sharedMats.shadeMat}
          bulbMat={sharedMats.bulbMat}
        />
      ))}
    </group>
  );
});
