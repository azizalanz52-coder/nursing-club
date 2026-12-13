'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { db } from '../lib/firebase';
import { loadCloudCollection, peekCloudCollection } from '../lib/cloudCache';
import type { StudentAchievement } from './AchievementGallery';

const ORG = 'كلية التمريض — جامعة حفر الباطن';
const SMALL = '(max-width: 819px), (orientation: portrait) and (max-width: 1100px), (orientation: landscape) and (max-height: 500px)';

type Pose = { th: number; r: number; yaw: number; y: number; pitch: number };
type Wall = 'outer' | 'inner';

function namesOf(item: StudentAchievement) {
  const raw = item.studentNames?.length
    ? item.studentNames
    : (item.studentName || '').split(/[,،\n]+/);
  return raw.map((name) => name.trim()).filter((name) => /[\u0600-\u06FFa-zA-Z]/.test(name));
}

function hasPhoto(src?: string) {
  return Boolean(src) && src !== '/logo.png' && !src.endsWith('/logo.png');
}

function formatWhen(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('ar', { calendar: 'gregory', day: 'numeric', month: 'long', year: 'numeric' });
}

function yearOf(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : String(date.getFullYear());
}

export default function HallExperience({
  embedded = false,
  items: externalItems,
}: {
  embedded?: boolean;
  items?: StudentAchievement[];
} = {}) {
  const [items, setItems] = useState<StudentAchievement[] | null>(
    externalItems === undefined ? null : externalItems,
  );

  useEffect(() => {
    if (externalItems !== undefined) {
      setItems(externalItems);
      return;
    }
    const cached = peekCloudCollection<StudentAchievement>('student_achievements');
    if (cached?.length) setItems(cached);
    let live = true;
    void loadCloudCollection<StudentAchievement>(db, 'student_achievements')
      .then((rows) => {
        if (!live) return;
        setItems(rows.length ? rows : cached || []);
      })
      .catch(() => {
        if (live) setItems(cached || []);
      });
    return () => {
      live = false;
    };
  }, [externalItems]);

  if (!items) {
    return <p className={`hall-wait${embedded ? ' is-embedded' : ''}`}>يُضاء الرواق…</p>;
  }
  if (items.length === 0) {
    return <p className={`hall-wait${embedded ? ' is-embedded' : ''}`}>لا لوحات في الرواق بعد.</p>;
  }

  return <HistoricHall items={items} embedded={embedded} />;
}

function HistoricHall({ items, embedded = false }: { items: StudentAchievement[]; embedded?: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const projectRef = useRef<(() => { left: number; top: number; width: number; height: number } | null) | null>(null);
  const focusedItemRef = useRef<StudentAchievement | null>(null);
  const frozenRef = useRef(false);
  const apiRef = useRef({
    escape: () => false,
    open: (_item: StudentAchievement) => {},
  });
  const [ready, setReady] = useState(false);
  const [panel, setPanel] = useState<StudentAchievement | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const covered = Boolean(panel || listOpen);

  apiRef.current.escape = () => {
    if (panel) {
      setPanel(null);
      return true;
    }
    if (listOpen) {
      setListOpen(false);
      return true;
    }
    return false;
  };
  apiRef.current.open = (item) => setPanel(item);
  frozenRef.current = covered;

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    let dead = false;
    let raf = 0;
    let renderer: import('three').WebGLRenderer | null = null;
    const cleaners: Array<() => void> = [];
    const shutdown = () => {
      if (dead && renderer === null && cleaners.length === 0) return;
      cancelAnimationFrame(raf);
      cleaners.splice(0).forEach((fn) => fn());
      renderer?.dispose();
      renderer = null;
    };

    const boot = async () => {
      const THREE = await import('three');
      if (dead) return;

      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const small = () => embedded || window.matchMedia(SMALL).matches;
      const PW = 1.36;
      const PH = 1.36 * (4 / 3);
      const PY = 1.95;
      const STEP = (Math.PI * 2) / 36;
      const walkOffset = () => (small() ? 0.14 + 0.9 * STEP : 0.14);
      const walkBase = (): Omit<Pose, 'th'> => (
        small()
          ? { r: 15.4, yaw: -0.42, y: 1.9, pitch: -0.1 }
          : { r: 15.6, yaw: -0.3, y: 1.92, pitch: -0.12 }
      );

      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      } catch {
        return;
      }
      if (dead || !renderer) return;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setClearColor(0x1a0c0e, 1);
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x1a0c0e);
      scene.fog = new THREE.Fog(0x1a0c0e, 10, 46);
      const world = new THREE.Group();
      scene.add(world);
      const camera = new THREE.PerspectiveCamera(56, 1, 0.05, 100);
      const textures = new Set<import('three').Texture>();
      const geometries = new Set<import('three').BufferGeometry>();

      const trackGeo = (geo: import('three').BufferGeometry) => {
        geometries.add(geo);
        return geo;
      };
      const trackTex = (tex: import('three').Texture) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        textures.add(tex);
        return tex;
      };

      const vertical = (stops: Array<[number, string]>) => {
        const board = document.createElement('canvas');
        board.width = 4;
        board.height = 256;
        const ctx = board.getContext('2d');
        if (!ctx) return trackTex(new THREE.CanvasTexture(board));
        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        stops.forEach(([stop, color]) => grad.addColorStop(stop, color));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 4, 256);
        return trackTex(new THREE.CanvasTexture(board));
      };

      const outerWall = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(18, 18, 6.2, 160, 1, true)),
        new THREE.MeshBasicMaterial({
          map: vertical([[0, '#140308'], [0.2, '#3A1518'], [0.6, '#3A1518'], [0.86, '#2A1014'], [1, '#100206']]),
          side: THREE.BackSide,
          fog: true,
        }),
      );
      outerWall.position.y = 3.1;
      world.add(outerWall);

      const innerWall = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(12.2, 12.2, 6.2, 120, 1, true)),
        new THREE.MeshBasicMaterial({
          map: vertical([[0, '#1A080C'], [0.3, '#4A1A1E'], [0.8, '#321014'], [1, '#140308']]),
          side: THREE.FrontSide,
          fog: true,
        }),
      );
      innerWall.position.y = 3.1;
      world.add(innerWall);

      const floorBoard = document.createElement('canvas');
      floorBoard.width = 1024;
      floorBoard.height = 1024;
      const floorCtx = floorBoard.getContext('2d');
      if (floorCtx) {
        const grad = floorCtx.createRadialGradient(512, 512, 512 * 12.2 / 18, 512, 512, 512);
        grad.addColorStop(0, '#1A100C');
        grad.addColorStop(0.55, '#2A1812');
        grad.addColorStop(1, '#140C0A');
        floorCtx.fillStyle = grad;
        floorCtx.fillRect(0, 0, 1024, 1024);
      }
      const floor = new THREE.Mesh(
        trackGeo(new THREE.CircleGeometry(18, 160)),
        new THREE.MeshBasicMaterial({ map: trackTex(new THREE.CanvasTexture(floorBoard)), fog: true }),
      );
      floor.rotation.x = -Math.PI / 2;
      world.add(floor);

      const ceiling = new THREE.Mesh(
        trackGeo(new THREE.CircleGeometry(18, 160)),
        new THREE.MeshBasicMaterial({ color: 0x1c0a0c, side: THREE.BackSide, fog: true }),
      );
      ceiling.rotation.x = -Math.PI / 2;
      ceiling.position.y = 6.2;
      world.add(ceiling);

      const glowBoard = document.createElement('canvas');
      glowBoard.width = 256;
      glowBoard.height = 512;
      const glowCtx = glowBoard.getContext('2d');
      if (glowCtx) {
        glowCtx.clearRect(0, 0, 256, 512);
        glowCtx.save();
        glowCtx.translate(128, 186);
        glowCtx.scale(1, 1.3);
        const glow = glowCtx.createRadialGradient(0, 0, 0, 0, 0, 128);
        glow.addColorStop(0, 'rgba(245,208,97,0.95)');
        glow.addColorStop(0.32, 'rgba(198,161,91,0.59)');
        glow.addColorStop(0.66, 'rgba(198,161,91,0.19)');
        glow.addColorStop(1, 'rgba(198,161,91,0)');
        glowCtx.fillStyle = glow;
        glowCtx.fillRect(-128, -160, 256, 320);
        glowCtx.restore();
        glowCtx.globalCompositeOperation = 'destination-in';
        const mask = glowCtx.createLinearGradient(0, 0, 0, 512);
        mask.addColorStop(0, 'rgba(0,0,0,1)');
        mask.addColorStop(0.4, 'rgba(0,0,0,1)');
        mask.addColorStop(0.7, 'rgba(0,0,0,0.16)');
        mask.addColorStop(0.9, 'rgba(0,0,0,0)');
        mask.addColorStop(1, 'rgba(0,0,0,0)');
        glowCtx.fillStyle = mask;
        glowCtx.fillRect(0, 0, 256, 512);
      }
      const glowMap = trackTex(new THREE.CanvasTexture(glowBoard));
      const glowMat = new THREE.MeshBasicMaterial({
        map: glowMap,
        transparent: true,
        depthWrite: false,
        fog: true,
      });

      const shadowBoard = document.createElement('canvas');
      shadowBoard.width = 256;
      shadowBoard.height = 256;
      const shadowCtx = shadowBoard.getContext('2d');
      if (shadowCtx) {
        const shadow = shadowCtx.createRadialGradient(128, 128, 0, 128, 128, 128);
        shadow.addColorStop(0, 'rgba(0,0,0,0.5)');
        shadow.addColorStop(0.25, 'rgba(0,0,0,0.5)');
        shadow.addColorStop(1, 'rgba(0,0,0,0)');
        shadowCtx.fillStyle = shadow;
        shadowCtx.fillRect(0, 0, 256, 256);
      }
      const shadowMat = new THREE.MeshBasicMaterial({
        map: trackTex(new THREE.CanvasTexture(shadowBoard)),
        transparent: true,
        depthWrite: false,
        fog: true,
      });

      const bend = (geo: import('three').PlaneGeometry, rr: number, sign: number) => {
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i += 1) {
          const x = pos.getX(i);
          pos.setZ(i, sign * (rr - Math.sqrt(Math.max(rr * rr - x * x, 0))));
        }
        pos.needsUpdate = true;
        return geo;
      };
      const glowOuter = trackGeo(bend(new THREE.PlaneGeometry(PW * 1.75, PH * 1.6, 32, 1), 17.98, 1));
      const glowInner = trackGeo(bend(new THREE.PlaneGeometry(PW * 1.75, PH * 1.6, 32, 1), 12.22, -1));
      const shadowGeo = trackGeo(new THREE.PlaneGeometry(PW * 1.25, PH * 1.18));
      const frameGeo = trackGeo(new THREE.BoxGeometry(PW + 0.07, PH + 0.07, 0.06));
      const printGeo = trackGeo(new THREE.PlaneGeometry(PW, PH));
      const labelH = 0.92 * (260 / 640);
      const labelGeo = trackGeo(new THREE.PlaneGeometry(0.92, labelH));
      const frameMat = new THREE.MeshBasicMaterial({ color: 0xc6a15b, fog: true });

      const bodyFont = getComputedStyle(document.body).fontFamily || 'var(--font-readex), sans-serif';
      await document.fonts.ready;
      if (dead) return;

      const photoCache = new Map<string, import('three').Texture>();
      const labelCache = new Map<string, import('three').Texture>();

      const plaque = (title: string) => {
        const board = document.createElement('canvas');
        board.width = 768;
        board.height = 1024;
        const ctx = board.getContext('2d');
        if (!ctx) return trackTex(new THREE.CanvasTexture(board));
        ctx.fillStyle = '#3A1216';
        ctx.fillRect(0, 0, 768, 1024);
        ctx.strokeStyle = '#C6A15B';
        ctx.lineWidth = 18;
        ctx.strokeRect(54, 54, 660, 916);
        ctx.fillStyle = '#F3E6D0';
        ctx.direction = 'rtl';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `700 58px ${bodyFont}`;
        const words = title.split(' ');
        const lines: string[] = [];
        let line = '';
        words.forEach((word) => {
          const next = line ? `${line} ${word}` : word;
          if (ctx.measureText(next).width > 520 && line) {
            lines.push(line);
            line = word;
          } else {
            line = next;
          }
        });
        if (line) lines.push(line);
        const shown = lines.slice(0, 4);
        shown.forEach((row, index) => {
          ctx.fillText(row, 384, 512 + (index - (shown.length - 1) / 2) * 78);
        });
        return trackTex(new THREE.CanvasTexture(board));
      };

      const loadPhoto = (item: StudentAchievement) => new Promise<import('three').Texture>((resolve) => {
        const cachedTex = photoCache.get(item.id);
        if (cachedTex) {
          resolve(cachedTex);
          return;
        }
        if (!hasPhoto(item.image)) {
          const tex = plaque(item.awardName);
          photoCache.set(item.id, tex);
          resolve(tex);
          return;
        }
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        loader.load(item.image, (tex) => {
          const image = tex.image as { width: number; height: number };
          const imageAspect = image.width / Math.max(1, image.height);
          const frameAspect = PW / PH;
          if (imageAspect > frameAspect) {
            const repeat = frameAspect / imageAspect;
            tex.repeat.set(repeat, 1);
            tex.offset.set((1 - repeat) / 2, 0);
          } else {
            const repeat = imageAspect / frameAspect;
            tex.repeat.set(1, repeat);
            tex.offset.set(0, (1 - repeat) / 2);
          }
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          trackTex(tex);
          photoCache.set(item.id, tex);
          resolve(tex);
        }, undefined, () => {
          const tex = plaque(item.awardName);
          photoCache.set(item.id, tex);
          resolve(tex);
        });
      });

      const labelFor = (item: StudentAchievement) => {
        const cachedTex = labelCache.get(item.id);
        if (cachedTex) return cachedTex;
        const board = document.createElement('canvas');
        board.width = 640;
        board.height = 260;
        const ctx = board.getContext('2d');
        const tex = new THREE.CanvasTexture(board);
        if (ctx) {
          ctx.clearRect(0, 0, 640, 260);
          ctx.direction = 'rtl';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#F3E6D0';
          ctx.font = `500 28px ${bodyFont}`;
          ctx.fillText('كلية التمريض', 320, 70);
          ctx.font = `700 36px ${bodyFont}`;
          let title = item.awardName;
          while (title.length > 1 && ctx.measureText(title).width > 580) title = title.slice(0, -1);
          if (title !== item.awardName) title = `${title.slice(0, -1)}…`;
          ctx.fillText(title, 320, 138);
          ctx.globalAlpha = 0.7;
          ctx.font = `600 22px ${bodyFont}`;
          const year = yearOf(item.createdAt);
          ctx.fillText(year ? `${year}  ·  إنجاز` : 'إنجاز', 320, 200);
        }
        trackTex(tex);
        labelCache.set(item.id, tex);
        return tex;
      };

      const photos = await Promise.all(items.map((item) => loadPhoto(item)));
      if (dead) return;

      const prints: import('three').Mesh[] = [];
      const place = (count: number, radius: number, wall: Wall, angleAt: (index: number) => number, itemAt: (index: number) => number) => {
        for (let index = 0; index < count; index += 1) {
          const angle = angleAt(index);
          const itemIndex = itemAt(index) % items.length;
          const item = items[itemIndex];
          const group = new THREE.Group();
          group.position.set(radius * Math.cos(angle), 0, radius * Math.sin(angle));
          if (wall === 'outer') group.lookAt(0, 0, 0);
          else group.lookAt(radius * 2 * Math.cos(angle), 0, radius * 2 * Math.sin(angle));

          const glow = new THREE.Mesh(wall === 'outer' ? glowOuter : glowInner, glowMat);
          glow.position.set(0, PY + PH * 0.276, 0.005);
          group.add(glow);

          const shadow = new THREE.Mesh(shadowGeo, shadowMat);
          shadow.position.set(0.05, PY - 0.06, 0.01);
          group.add(shadow);

          const frame = new THREE.Mesh(frameGeo, frameMat);
          frame.position.set(0, PY, 0.045);
          group.add(frame);

          const print = new THREE.Mesh(
            printGeo,
            new THREE.MeshBasicMaterial({ map: photos[itemIndex], fog: true }),
          );
          print.position.set(0, PY, 0.077);
          print.userData = { item, angle, wall };
          group.add(print);
          prints.push(print);

          const label = new THREE.Mesh(
            labelGeo,
            new THREE.MeshBasicMaterial({ map: labelFor(item), transparent: true, fog: true }),
          );
          label.position.set(0, PY - PH / 2 - 0.12 - labelH / 2, 0.04);
          group.add(label);
          world.add(group);
        }
      };

      place(36, 17.98, 'outer', (index) => index * STEP, (index) => index % items.length);
      place(24, 12.22, 'inner', (index) => (index + 0.5) * ((Math.PI * 2) / 24), (index) => (index + 4) % items.length);

      const passing = root.querySelector<HTMLElement>('[data-passing]');
      const hintA = root.querySelector<HTMLElement>('[data-hint-a]');
      const hintB = root.querySelector<HTMLElement>('[data-hint-b]');
      const pill = root.querySelector<HTMLElement>('[data-pill]');
      const placePill = (clientX: number, clientY: number, visible: boolean) => {
        if (!pill) return;
        if (!visible) {
          pill.style.opacity = '0';
          pill.classList.remove('is-on');
          return;
        }
        if (embedded) {
          const rect = root.getBoundingClientRect();
          pill.style.left = `${clientX - rect.left}px`;
          pill.style.top = `${clientY - rect.top}px`;
        } else {
          pill.style.left = `${clientX}px`;
          pill.style.top = `${clientY}px`;
        }
        pill.style.opacity = '1';
        pill.classList.add('is-on');
      };

      const setHint = (focused: boolean) => {
        if (!hintA || !hintB) return;
        if (embedded) {
          hintA.textContent = focused ? 'اختر الإنجاز لعرض تفاصيله' : '';
          hintB.textContent = focused ? 'اضغط خارج اللوحة للرجوع' : '';
          return;
        }
        hintA.textContent = focused ? 'اختر الإنجاز لعرض تفاصيله' : 'مرّر أو اسحب للتنقّل داخل الرواق';
        hintB.textContent = focused ? 'اضغط خارج اللوحة أو Esc للرجوع' : 'اختر إنجازاً للاقتراب منه';
      };
      setHint(false);

      const D = walkOffset();
      const pose: Pose = { ...walkBase(), th: D + (reduce ? 0 : 0.16), r: walkBase().r - (reduce ? 0 : 0.35) };
      let targetTh = D;
      let mode: 'intro' | 'walk' | 'glide' | 'focus' = 'intro';
      let focusMesh: import('three').Mesh | null = null;
      let glideFrom = { ...pose };
      let glideTo = { ...walkBase(), th: D };
      let glideStart = 0;
      let glideNext: 'walk' | 'focus' = 'walk';
      let introStart = 0;
      const glideMs = reduce ? 0 : 950;
      const introMs = reduce ? 0 : 1400;
      const CRUISE = 0.42;
      let motionPaused = false;
      let motionTh = D;
      let displayTh = D;
      let motionMark = performance.now();
      let resumeTimer = 0;
      const pauseMotion = () => {
        displayTh = currentViewTh();
        motionTh = displayTh;
        targetTh = displayTh;
        motionPaused = true;
        root.classList.add('is-manual');
        window.clearTimeout(resumeTimer);
        resumeTimer = window.setTimeout(() => {
          if (dead || frozenRef.current || mode === 'focus' || mode === 'glide' || mode === 'intro') return;
          resumeMotion();
        }, 8000);
      };
      const resumeMotion = () => {
        motionPaused = false;
        motionTh = displayTh;
        targetTh = displayTh;
        motionMark = performance.now();
        root.classList.remove('is-manual');
      };
      const setManual = (manual: boolean) => {
        if (manual) pauseMotion();
        else resumeMotion();
      };
      cleaners.push(() => window.clearTimeout(resumeTimer));
      Object.defineProperty(root, '__hall', {
        configurable: true,
        value: {
          get mode() { return mode; },
          get paused() { return motionPaused; },
          get th() { return pose.th; },
          get frozen() { return frozenRef.current; },
          pause: pauseMotion,
          resume: resumeMotion,
        },
      });

      const apply = (next: Pose) => {
        camera.position.set(next.r * Math.cos(next.th), next.y, next.r * Math.sin(next.th));
        const tx = Math.sin(next.th);
        const tz = -Math.cos(next.th);
        const nx = Math.cos(next.th);
        const nz = Math.sin(next.th);
        const dx = Math.cos(next.yaw) * tx + Math.sin(next.yaw) * nx;
        const dz = Math.cos(next.yaw) * tz + Math.sin(next.yaw) * nz;
        camera.lookAt(camera.position.x + dx, camera.position.y + next.pitch, camera.position.z + dz);
      };

      const approach = (from: number, angle: number) => {
        let next = angle;
        while (next - from > Math.PI) next -= Math.PI * 2;
        while (from - next > Math.PI) next += Math.PI * 2;
        return next;
      };

      const startGlide = (to: Pose, next: 'walk' | 'focus') => {
        glideFrom = { ...pose };
        glideTo = to;
        glideStart = performance.now();
        glideNext = next;
        mode = 'glide';
      };

      const currentViewTh = () => (
        !motionPaused && mode === 'walk' && !frozenRef.current
          ? motionTh + ((performance.now() - motionMark) / 1000) * CRUISE
          : displayTh
      );

      const stepBack = () => {
        const back = walkOffset();
        const walk = walkBase();
        world.rotation.y = 0;
        targetTh = pose.th + back;
        motionTh = targetTh;
        motionMark = performance.now();
        focusMesh = null;
        focusedItemRef.current = null;
        setHint(false);
        startGlide({ ...walk, th: targetTh }, 'walk');
        placePill(0, 0, false);
      };

      const focusOn = (mesh: import('three').Mesh) => {
        const data = mesh.userData as { item: StudentAchievement; angle: number; wall: Wall };
        const portrait = small();
        const outer = data.wall === 'outer';
        pauseMotion();
        const viewTh = currentViewTh();
        world.rotation.y = 0;
        pose.th = viewTh;
        const to: Pose = {
          th: approach(viewTh, data.angle),
          r: outer ? (portrait ? 18 - 5.2 : 18 - 4.26) : (portrait ? 12.2 + 5.2 : 12.2 + 4.26),
          yaw: outer ? Math.PI / 2 : -Math.PI / 2,
          y: portrait ? PY - 1.05 : PY - 0.52,
          pitch: 0,
        };
        focusMesh = mesh;
        focusedItemRef.current = data.item;
        targetTh = to.th;
        setHint(true);
        if (passing) passing.textContent = data.item.awardName;
        startGlide(to, 'focus');
      };

      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      const pick = (event: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        return raycaster.intersectObjects(prints, false)[0] || null;
      };

      const projectMesh = (mesh: import('three').Mesh) => {
        const rect = canvas.getBoundingClientRect();
        mesh.updateWorldMatrix(true, false);
        const corners = [
          new THREE.Vector3(-PW / 2, -PH / 2, 0),
          new THREE.Vector3(PW / 2, -PH / 2, 0),
          new THREE.Vector3(PW / 2, PH / 2, 0),
          new THREE.Vector3(-PW / 2, PH / 2, 0),
        ];
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        corners.forEach((corner) => {
          corner.applyMatrix4(mesh.matrixWorld);
          corner.project(camera);
          const x = rect.left + (corner.x * 0.5 + 0.5) * rect.width;
          const y = rect.top + (-corner.y * 0.5 + 0.5) * rect.height;
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        });
        if (!Number.isFinite(minX) || maxX - minX < 8) return null;
        return { left: minX, top: minY, width: maxX - minX, height: maxY - minY };
      };
      projectRef.current = () => (focusMesh ? projectMesh(focusMesh) : null);

      let downX = 0;
      let downY = 0;
      let downTh = 0;
      let dragging = false;
      let activePointer = -1;

      const onPointerDown = (event: PointerEvent) => {
        if (frozenRef.current) return;
        if ((event.target as HTMLElement | null)?.closest('button, a')) return;
        activePointer = event.pointerId;
        downX = event.clientX;
        downY = event.clientY;
        downTh = currentViewTh();
        dragging = false;
      };
      const onPointerMove = (event: PointerEvent) => {
        if (mode === 'focus' && pill && !small()) {
          const hit = pick(event);
          const over = Boolean(hit && hit.object === focusMesh);
          placePill(event.clientX, event.clientY, over);
        }
        if (event.pointerId !== activePointer) return;
        const dx = event.clientX - downX;
        const dy = event.clientY - downY;
        if (!dragging && Math.hypot(dx, dy) < 8) return;
        if (mode === 'focus') {
          dragging = true;
          return;
        }
        if (mode !== 'walk') return;
        if (embedded && Math.abs(dy) > Math.abs(dx)) {
          activePointer = -1;
          root.classList.remove('is-grabbing');
          dragging = false;
          return;
        }
        if (!dragging) setManual(true);
        dragging = true;
        root.classList.add('is-grabbing');
        const delta = embedded || Math.abs(dx) > Math.abs(dy) ? dx : dy;
        targetTh = downTh + delta * (small() || embedded ? 0.0042 : 0.0022);
        displayTh = targetTh;
      };
      const onPointerUp = (event: PointerEvent) => {
        if (event.pointerId !== activePointer) return;
        activePointer = -1;
        root.classList.remove('is-grabbing');
        if (frozenRef.current || mode === 'intro' || mode === 'glide') {
          dragging = false;
          return;
        }
        if (mode === 'focus') {
          const wasDrag = dragging;
          dragging = false;
          if (wasDrag) {
            stepBack();
            return;
          }
          const hit = pick(event);
          if (hit && hit.object === focusMesh) {
            apiRef.current.open(hit.object.userData.item as StudentAchievement);
          } else if (hit) {
            focusOn(hit.object as import('three').Mesh);
          } else {
            stepBack();
          }
          return;
        }
        if (dragging) {
          dragging = false;
          return;
        }
        setManual(true);
        const hit = pick(event);
        if (hit) focusOn(hit.object as import('three').Mesh);
      };
      const onWheel = (event: WheelEvent) => {
        if (frozenRef.current) return;
        const rawX = event.deltaMode === 1 ? event.deltaX * 33 : event.deltaX;
        const rawY = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
        if (embedded) {
          if (Math.abs(rawY) >= Math.abs(rawX) && !event.shiftKey) return;
          event.preventDefault();
          setManual(true);
          if (mode === 'focus') {
            stepBack();
            return;
          }
          if (mode !== 'walk') return;
          const delta = Math.abs(rawX) > Math.abs(rawY) ? rawX : rawY;
          targetTh += -delta * 0.0016;
          return;
        }
        event.preventDefault();
        setManual(true);
        if (mode === 'focus') {
          stepBack();
          return;
        }
        if (mode !== 'walk') return;
        targetTh += -rawY * 0.0016;
      };
      const nudge = (direction: number) => {
        if (frozenRef.current || mode === 'intro' || mode === 'glide') return;
        setManual(true);
        if (mode === 'focus') {
          stepBack();
          return;
        }
        const back = walkOffset();
        const from = currentViewTh();
        targetTh = (Math.round((from - back) / STEP) - direction) * STEP + back;
        displayTh = targetTh;
      };
      const onKey = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          if (apiRef.current.escape()) return;
          if (mode === 'focus') stepBack();
          return;
        }
        if (event.key === 'ArrowRight' || (!embedded && event.key === 'ArrowDown')) nudge(1);
        if (event.key === 'ArrowLeft' || (!embedded && event.key === 'ArrowUp')) nudge(-1);
      };

      root.addEventListener('pointerdown', onPointerDown);
      root.addEventListener('pointermove', onPointerMove);
      root.addEventListener('pointerup', onPointerUp);
      root.addEventListener('wheel', onWheel, { passive: false });
      window.addEventListener('keydown', onKey);
      cleaners.push(() => {
        root.removeEventListener('pointerdown', onPointerDown);
        root.removeEventListener('pointermove', onPointerMove);
        root.removeEventListener('pointerup', onPointerUp);
        root.removeEventListener('wheel', onWheel);
        window.removeEventListener('keydown', onKey);
      });

      const prevBtn = root.querySelector<HTMLButtonElement>('[data-prev]');
      const nextBtn = root.querySelector<HTMLButtonElement>('[data-next]');
      const onPrev = () => nudge(-1);
      const onNext = () => nudge(1);
      prevBtn?.addEventListener('click', onPrev);
      nextBtn?.addEventListener('click', onNext);
      cleaners.push(() => {
        prevBtn?.removeEventListener('click', onPrev);
        nextBtn?.removeEventListener('click', onNext);
      });

      const resize = () => {
        const width = root.clientWidth || 1;
        const height = root.clientHeight || 1;
        camera.aspect = width / height;
        camera.fov = width >= height ? 56 : 70;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
      };
      resize();
      window.addEventListener('resize', resize);
      cleaners.push(() => window.removeEventListener('resize', resize));
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => resize());
        ro.observe(root);
        cleaners.push(() => ro.disconnect());
      }

      const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
      const easeOutQuad = (t: number) => 1 - (1 - t) ** 2;
      const easeOutQuart = (t: number) => 1 - (1 - t) ** 4;
      const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));
      const mix = (a: number, b: number, t: number) => a + (b - a) * t;

      let last = performance.now();
      let revealed = false;
      const reveal = () => {
        if (revealed || dead) return;
        revealed = true;
        introStart = performance.now();
        setReady(true);
      };
      const failsafe = window.setTimeout(reveal, 4000);
      cleaners.push(() => window.clearTimeout(failsafe));

      const loop = (now: number) => {
        if (dead) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        try {
          if (mode === 'intro') {
            const t = introMs === 0 ? 1 : Math.min(1, (now - introStart) / introMs);
            const k = easeOutExpo(t);
            const walk = walkBase();
            pose.th = mix(D + 0.16, D, k);
            pose.r = mix(walk.r - 0.35, walk.r, k);
            pose.yaw = walk.yaw;
            pose.y = walk.y;
            pose.pitch = walk.pitch;
            if (t >= 1) {
              mode = 'walk';
              displayTh = D;
              motionTh = D;
              targetTh = D;
              motionMark = now;
              motionPaused = false;
              world.rotation.y = 0;
              root.classList.remove('is-manual');
            }
          } else if (mode === 'glide') {
            const t = glideMs === 0 ? 1 : Math.min(1, (now - glideStart) / glideMs);
            pose.th = mix(glideFrom.th, glideTo.th, easeOutQuart(t));
            pose.yaw = mix(glideFrom.yaw, glideTo.yaw, easeOutQuad(t));
            pose.r = mix(glideFrom.r, glideTo.r, easeOutCubic(t));
            pose.y = mix(glideFrom.y, glideTo.y, easeOutCubic(t));
            pose.pitch = mix(glideFrom.pitch, glideTo.pitch, easeOutCubic(t));
            if (t >= 1) {
              pose.th = glideTo.th;
              pose.yaw = glideTo.yaw;
              pose.r = glideTo.r;
              pose.y = glideTo.y;
              pose.pitch = glideTo.pitch;
              mode = glideNext;
              if (glideNext === 'walk' && !motionPaused) {
                motionTh = pose.th;
                motionMark = now;
                targetTh = pose.th;
              }
            }
          } else if (mode === 'walk') {
            if (!motionPaused && !frozenRef.current) {
              displayTh = motionTh + ((now - motionMark) / 1000) * CRUISE;
              targetTh = displayTh;
            } else {
              const k = reduce ? 1 : 1 - Math.exp(-dt / 0.22);
              displayTh += (targetTh - displayTh) * k;
            }
            const walk = walkBase();
            // Park the camera and spin the hall around it — clear, continuous motion.
            pose.th = D;
            pose.r = walk.r;
            pose.yaw = walk.yaw;
            pose.y = walk.y;
            pose.pitch = walk.pitch;
            world.rotation.y = D - displayTh;
            if (passing) {
              let best = 0;
              let bestAbs = Infinity;
              for (let index = 0; index < 36; index += 1) {
                const delta = Math.atan2(Math.sin(index * STEP - displayTh), Math.cos(index * STEP - displayTh));
                const distance = Math.abs(delta);
                if (distance < bestAbs) {
                  bestAbs = distance;
                  best = index;
                }
              }
              passing.textContent = items[best % items.length].awardName;
            }
          } else if (mode === 'focus') {
            world.rotation.y = 0;
            if (pill && small() && focusMesh) {
              const box = projectMesh(focusMesh);
              if (box) {
                placePill(box.left + box.width / 2, box.top + box.height * 0.52, true);
              }
            }
          }
          apply(pose);
          if (renderer) renderer.render(scene, camera);
        } catch {
          /* keep the loop alive */
        }
        raf = requestAnimationFrame(loop);
      };

      cleaners.push(() => {
        prints.forEach((print) => {
          const material = print.material;
          if (!Array.isArray(material)) material.dispose();
        });
        geometries.forEach((geo) => geo.dispose());
        textures.forEach((tex) => tex.dispose());
        scene.traverse((obj) => {
          const mesh = obj as import('three').Mesh;
          if (!mesh.material) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((material) => material.dispose());
        });
        projectRef.current = null;
      });
      if (dead) return;
      reveal();
      raf = requestAnimationFrame(loop);
    };

    void boot();
    return () => {
      dead = true;
      shutdown();
    };
  }, [items, embedded]);

  return (
    <div
      ref={rootRef}
      className={`hall${embedded ? ' is-embedded' : ''} ${ready ? 'is-in' : ''} ${covered ? 'is-covered' : ''}`}
      dir="rtl"
    >
      <style>{HALL_CSS}</style>
      <canvas ref={canvasRef} className="hall-canvas" />
      <div className="hall-veil" />
      <div className="hall-ui">
        {!embedded ? (
          <Link href="/discover" className="hall-back">
            العودة إلى اكتشف
          </Link>
        ) : null}
        <div className="hall-arrows">
          <button type="button" data-prev aria-label="الإنجاز السابق">→</button>
          <button type="button" data-next aria-label="الإنجاز التالي">←</button>
        </div>
        <div className="hall-hint">
          <p><span className="rise" style={{ animationDelay: '250ms' }}><span data-hint-a>{embedded ? '' : 'مرّر أو اسحب للتنقّل داخل الرواق'}</span></span></p>
          <p><span className="rise" style={{ animationDelay: '310ms' }}><span data-hint-b>{embedded ? '' : 'اختر إنجازاً للاقتراب منه'}</span></span></p>
        </div>
        {!embedded ? (
          <div className="hall-toggle">
            <button type="button" className={listOpen ? '' : 'is-on'} onClick={() => { setListOpen(false); setPanel(null); }}>الرواق</button>
            <button type="button" className={listOpen ? 'is-on' : ''} onClick={() => setListOpen(true)}>السجل</button>
          </div>
        ) : null}
        <div className="hall-caption">
          <p className="hall-kicker"><span className="rise" style={{ animationDelay: '370ms' }}><span>عرض الإنجاز الحالي</span></span></p>
          {embedded ? (
            <p className="hall-title hall-title-embed"><span className="rise" style={{ animationDelay: '430ms' }}><span>رواق الإنجازات</span></span></p>
          ) : (
            <h1 className="hall-title"><span className="rise" style={{ animationDelay: '430ms' }}><span>رواق الإنجازات</span></span></h1>
          )}
          <p className="hall-passing" data-passing />
          {!embedded ? (
            <button type="button" className="hall-enter" onClick={() => setListOpen(true)}>
              <span className="rise" style={{ animationDelay: '490ms' }}><span>عرض السجل الكامل ←</span></span>
            </button>
          ) : null}
        </div>
      </div>
      <button
        type="button"
        className="hall-pill"
        data-pill
        aria-label="عرض التفاصيل"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          const item = focusedItemRef.current;
          if (item) setPanel(item);
        }}
      >
        عرض التفاصيل
      </button>
      {panel ? (
        <Plaque
          item={panel}
          onClose={() => setPanel(null)}
          project={() => projectRef.current?.() || null}
        />
      ) : null}
      {!embedded && listOpen ? (
        <section className="hall-list" aria-label="سجل الإنجازات">
          <div className="hall-list-bar">
            <button type="button" className="hall-list-back" onClick={() => setListOpen(false)}>
              العودة إلى الرواق
            </button>
            <Link href="/discover" className="hall-list-discover">
              اكتشف النادي
            </Link>
          </div>
          <h2>سجل الإنجازات</h2>
          <div className="hall-cards">
            {items.map((item) => (
              <button key={item.id} type="button" className="hall-card" onClick={() => setPanel(item)}>
                {hasPhoto(item.image) ? <img src={item.image} alt="" /> : <span className="hall-card-empty">{item.awardName}</span>}
                <strong>{item.awardName}</strong>
                <em>{ORG}</em>
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function Plaque({
  item,
  onClose,
  project,
}: {
  item: StudentAchievement;
  onClose: () => void;
  project: () => { left: number; top: number; width: number; height: number } | null;
}) {
  const titleId = useId();
  const photoRef = useRef<HTMLImageElement>(null);
  const revealRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const names = namesOf(item);
  const when = formatWhen(item.createdAt);
  const photo = hasPhoto(item.image);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let flyer: HTMLImageElement | null = null;
    let frame = 0;
    const finish = () => setShown(true);
    if (reduce || !photo) {
      finish();
      return undefined;
    }
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const from = project();
        const img = photoRef.current;
        if (!from || !img) {
          finish();
          return;
        }
        const to = img.getBoundingClientRect();
        if (to.width < 8) {
          finish();
          return;
        }
        flyer = document.createElement('img');
        flyer.src = item.image;
        flyer.alt = '';
        flyer.style.cssText = `position:fixed;z-index:80;pointer-events:none;object-fit:cover;border-radius:18px;left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px;box-shadow:0 18px 40px rgba(0,0,0,.35);`;
        document.body.appendChild(flyer);
        const anim = flyer.animate(
          [
            { transform: 'translate(0px, 0px) scale(1, 1)' },
            {
              transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width}, ${to.height / from.height})`,
            },
          ],
          { duration: 320, easing: 'cubic-bezier(.22,.8,.2,1)', fill: 'forwards' },
        );
        anim.onfinish = () => {
          flyer?.remove();
          flyer = null;
          finish();
        };
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      flyer?.remove();
    };
  }, [item, photo, project]);

  useEffect(() => {
    if (!shown) return undefined;
    const root = scrollerRef.current;
    const box = revealRef.current;
    if (!root || !box) return undefined;
    const nodes = [...box.querySelectorAll('[data-reveal]')];
    const reveal = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-in');
          reveal.unobserve(entry.target);
        });
      },
      { root, threshold: 0.35, rootMargin: '0px 0px -12% 0px' },
    );
    nodes.forEach((node) => reveal.observe(node));
    return () => reveal.disconnect();
  }, [shown, names]);

  return (
    <div className="hall-overlay" role="presentation" onClick={onClose}>
      <div
        ref={scrollerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="hall-sheet"
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="hall-close" onClick={onClose}>إغلاق</button>
        {photo ? (
          <img
            ref={photoRef}
            src={item.image}
            alt={item.awardName}
            className="hall-photo"
            style={{ visibility: shown ? 'visible' : 'hidden' }}
          />
        ) : (
          <div className="hall-photo hall-photo-empty">{item.awardName}</div>
        )}
        <div className="hall-copy" ref={revealRef} style={{ opacity: shown ? 1 : 0 }}>
          <h2 id={titleId} data-reveal="title" className="from-down">{item.awardName}</h2>
          {names.length > 0 ? (
            <ul className="hall-names">
              {names.map((name, index) => (
                <li
                  key={`${name}-${index}`}
                  data-reveal="name"
                  className={index % 2 === 0 ? 'from-right' : 'from-left'}
                  style={{ animationDelay: `${index * 80}ms` }}
                >
                  {name}
                </li>
              ))}
            </ul>
          ) : null}
          {item.description ? (
            <p data-reveal="story" className="hall-story from-down" style={{ animationDelay: '120ms' }}>
              {item.description}
            </p>
          ) : null}
          <p data-reveal="meta" className="hall-meta from-down" style={{ animationDelay: '180ms' }}>
            {when ? `${when} · ` : ''}{ORG}
          </p>
        </div>
      </div>
    </div>
  );
}

const HALL_CSS = `
.hall-wait {
  min-height: calc(100dvh - 5rem);
  display: grid;
  place-items: center;
  background: #140308;
  color: #fff6d6;
  font-family: var(--font-readex), "Segoe UI", Tahoma, sans-serif;
  font-size: 1.15rem;
  font-weight: 700;
}
.hall-wait.is-embedded {
  width: min(100%, 42rem);
  height: min(82dvh, 54rem);
  min-height: 32rem;
  margin-inline: auto;
  border-radius: 1.35rem;
  border: 1px solid rgba(245,208,97,.28);
}
.hall {
  position: fixed;
  z-index: 30;
  top: 5rem;
  right: 0;
  left: 0;
  bottom: 0;
  overflow: hidden;
  background: #140308;
  color: #fff6d6;
  font-family: var(--font-readex), "Segoe UI", Tahoma, sans-serif;
  container-type: size;
  --u: min(100cqw / 1440, 100cqh / 820);
  touch-action: none;
  cursor: grab;
  user-select: none;
}
.hall.is-embedded {
  position: relative;
  z-index: 1;
  inset: auto;
  top: auto;
  right: auto;
  left: auto;
  bottom: auto;
  width: min(100%, 42rem);
  height: min(82dvh, 54rem);
  min-height: 32rem;
  margin-inline: auto;
  border-radius: 1.35rem;
  border: 1px solid rgba(245,208,97,.28);
  box-shadow: 0 28px 60px rgba(0,0,0,.35);
  touch-action: pan-y;
  --u: 1px;
}
@media (min-width: 768px) {
  .hall.is-embedded,
  .hall-wait.is-embedded {
    width: min(94vw, 48rem);
    height: min(84dvh, 58rem);
  }
}
@media (min-width: 1024px) {
  .hall.is-embedded,
  .hall-wait.is-embedded {
    width: min(72vw, 52rem);
    height: min(86dvh, 62rem);
  }
}
.hall.is-grabbing { cursor: grabbing; }
.hall-canvas { width: 100%; height: 100%; display: block; }
.hall-veil {
  position: absolute;
  inset: 0;
  background: #1a070a;
  opacity: 1;
  transition: opacity .9s ease-out;
  pointer-events: none;
}
.hall.is-in .hall-veil { opacity: 0; }
.hall-ui {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  transition: opacity .3s ease;
}
.hall-ui button, .hall-ui a { pointer-events: auto; }
.hall.is-covered .hall-ui { opacity: 0; visibility: hidden; }
.hall-back {
  position: absolute;
  top: calc(18 * var(--u));
  right: calc(24 * var(--u));
  z-index: 3;
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 0 14px;
  border: 1px solid rgba(245,208,97,.45);
  border-radius: 999px;
  background: rgba(20,3,8,.55);
  color: #f5d061;
  font-size: max(12px, calc(13 * var(--u)));
  font-weight: 800;
  text-decoration: none;
  backdrop-filter: blur(8px);
}
.hall-arrows {
  position: absolute;
  top: calc(180 * var(--u));
  right: calc(28 * var(--u));
  display: flex;
  flex-direction: column;
  gap: calc(10 * var(--u));
  opacity: 0;
  visibility: hidden;
  transform: translateY(6px);
  pointer-events: none;
  transition: opacity .28s ease, transform .28s ease, visibility .28s ease;
}
.hall.is-manual .hall-arrows {
  opacity: 1;
  visibility: visible;
  transform: none;
  pointer-events: auto;
}
.hall-arrows button, .hall-toggle button, .hall-enter, .hall-close, .hall-card, .hall-more button, .hall-list-back {
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.hall-arrows button {
  width: max(44px, calc(50 * var(--u)));
  height: max(44px, calc(50 * var(--u)));
  border-radius: 999px;
  border: 1.5px solid #f3e6d0;
  font-size: calc(20 * var(--u));
  transition: background .25s ease, color .25s ease;
}
.hall-arrows button:hover { background: #f3e6d0; color: #1a070a; }
.hall-hint {
  position: absolute;
  left: calc(28 * var(--u));
  bottom: calc(150 * var(--u));
  text-align: left;
  font-size: max(11px, calc(11 * var(--u)));
  letter-spacing: .12em;
  line-height: 1.7;
  opacity: .8;
}
.hall-toggle {
  position: absolute;
  left: calc(28 * var(--u));
  bottom: calc(96 * var(--u));
  display: flex;
  gap: calc(4 * var(--u));
  padding: calc(3 * var(--u));
  border: 1px solid rgba(243,230,208,.35);
  border-radius: 999px;
}
.hall-toggle button {
  min-height: max(28px, calc(26 * var(--u)));
  padding: 0 calc(14 * var(--u));
  border-radius: 999px;
  font-size: max(11px, calc(12 * var(--u)));
  letter-spacing: .08em;
}
.hall-toggle button.is-on { background: #f3e6d0; color: #1a070a; }
.hall-caption {
  position: absolute;
  right: calc(28 * var(--u));
  bottom: calc(24 * var(--u));
  left: calc(200 * var(--u));
  max-width: min(42rem, calc(100% - 220 * var(--u)));
}
.hall-kicker {
  margin: 0 0 calc(8 * var(--u));
  font-size: max(11px, calc(12 * var(--u)));
  font-weight: 700;
  letter-spacing: .08em;
  color: #f5d061;
}
.hall-title {
  margin: 0;
  max-width: 100%;
  font-size: clamp(2rem, calc(56 * var(--u)), 4.2rem);
  font-weight: 900;
  line-height: 1.15;
  color: #fff;
  letter-spacing: -.01em;
  overflow-wrap: anywhere;
}
.hall-passing {
  margin: calc(10 * var(--u)) 0 0;
  max-width: 100%;
  font-size: max(12px, calc(15 * var(--u)));
  font-weight: 600;
  line-height: 1.7;
  opacity: .9;
  overflow-wrap: anywhere;
}
.hall-enter {
  display: inline-block;
  margin-top: calc(12 * var(--u));
  font-size: max(11px, calc(13 * var(--u)));
  font-weight: 800;
  letter-spacing: .02em;
  border-bottom: 1px solid rgba(245,208,97,.75);
  color: #f5d061;
  padding-bottom: calc(3 * var(--u));
}
.rise {
  display: block;
  overflow: hidden;
  padding-block: .08em;
}
.rise > span { display: block; }
.hall:not(.is-in) .rise > span { transform: translateY(110%); }
.hall.is-in .rise > span {
  animation: hall-rise 1s cubic-bezier(.2,.7,.2,1) both;
}
@keyframes hall-rise {
  from { transform: translateY(110%); }
  to { transform: none; }
}
.hall-pill {
  position: fixed;
  z-index: 5;
  transform: translate(-50%, -50%);
  opacity: 0;
  pointer-events: none;
  border: 0;
  background: #f5d061;
  color: #140308;
  border-radius: 999px;
  padding: 5px 10px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: .03em;
  white-space: nowrap;
  box-shadow: 0 8px 18px rgba(0,0,0,.28);
  transition: opacity .12s linear;
  cursor: pointer;
}
.hall-pill.is-on { pointer-events: auto; }
.hall.is-embedded .hall-pill {
  position: absolute;
  padding: 4px 9px;
  font-size: 10px;
}
.hall.is-embedded .hall-title-embed {
  margin: 0;
  font-size: clamp(1.7rem, 4.2vw, 2.5rem);
  font-weight: 900;
  line-height: 1.25;
  color: #fff;
}
.hall.is-embedded .hall-arrows {
  top: auto;
  bottom: 20px;
  right: 14px;
  flex-direction: row;
}
.hall.is-embedded .hall-hint { display: none; }
.hall.is-embedded .hall-caption {
  left: 18px;
  right: 18px;
  bottom: 88px;
  max-width: none;
}
.hall-overlay {
  position: absolute;
  inset: 0;
  z-index: 6;
  background: rgba(20, 3, 8, .78);
  backdrop-filter: blur(8px);
  display: flex;
  justify-content: center;
  align-items: flex-end;
}
.hall-sheet {
  width: min(640px, 100%);
  max-height: 100%;
  overflow: auto;
  background: #fffaf3;
  color: #3a020c;
  border-radius: 24px 24px 0 0;
  padding: 1.1rem 1.15rem 1.7rem;
  box-shadow: 0 28px 70px rgba(0,0,0,.4);
}
.hall-close {
  border: 0;
  background: #630517;
  color: #f5d061;
  border-radius: 999px;
  min-height: 34px;
  padding: 0 1rem;
  font-weight: 800;
  cursor: pointer;
}
.hall-photo {
  display: block;
  width: auto;
  max-width: min(100%, 420px);
  height: auto;
  max-height: 48vh;
  margin: .85rem auto 0;
  border-radius: 18px;
  box-shadow: 0 16px 36px rgba(99,5,23,.18);
}
.hall-photo-empty {
  display: grid;
  place-items: center;
  width: min(100%, 280px);
  aspect-ratio: 3 / 4;
  margin-inline: auto;
  border-radius: 18px;
  background: linear-gradient(160deg, #630517, #3a020c);
  color: #f5d061;
  text-align: center;
  padding: 1rem;
  font-size: 1.15rem;
  font-weight: 900;
}
.hall-copy { transition: opacity .2s ease; }
.hall-copy h2 {
  margin: 1.1rem 0 0;
  text-align: center;
  font-size: clamp(1.45rem, 4vw, 2.1rem);
  font-weight: 900;
  line-height: 1.45;
  opacity: 0;
}
.hall-names {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  column-gap: .75rem;
  row-gap: .15rem;
  margin: .85rem 0 0;
  padding: 0;
  list-style: none;
}
.hall-names li {
  color: #3a020c;
  font-size: .95rem;
  font-weight: 800;
  line-height: 1.55;
  opacity: 0;
}
.hall-story {
  margin: 1.05rem 0 0;
  padding: 0;
  background: none;
  border: 0;
  color: #4a1a22;
  line-height: 2;
  font-size: .98rem;
  font-weight: 600;
  text-align: center;
  opacity: 0;
}
.hall-meta {
  margin: .85rem 0 0;
  text-align: center;
  color: #8a6230;
  font-size: .78rem;
  font-weight: 800;
  opacity: 0;
}
.hall-more { margin-top: 1.25rem; opacity: 0; }
.hall-more p {
  margin: 0 0 .55rem;
  color: #8a6230;
  font-size: .72rem;
  font-weight: 800;
  letter-spacing: .08em;
  text-align: center;
}
.hall-more div { display: flex; flex-wrap: wrap; justify-content: center; gap: .55rem; }
.hall-more button {
  border: 1px solid rgba(99,5,23,.18);
  background: #fff;
  color: #3a020c;
  border-radius: 999px;
  padding: .4rem .85rem;
  cursor: pointer;
  font: inherit;
  font-size: .82rem;
  font-weight: 700;
}
[data-reveal].is-in.from-right { animation: hall-in-right .55s cubic-bezier(.16,1,.3,1) both; }
[data-reveal].is-in.from-left { animation: hall-in-left .55s cubic-bezier(.16,1,.3,1) both; }
[data-reveal].is-in.from-down { animation: hall-in-down .55s cubic-bezier(.16,1,.3,1) both; }
@keyframes hall-in-right { from { opacity: 0; transform: translate3d(28px, 8px, 0); } to { opacity: 1; transform: none; } }
@keyframes hall-in-left { from { opacity: 0; transform: translate3d(-28px, 8px, 0); } to { opacity: 1; transform: none; } }
@keyframes hall-in-down { from { opacity: 0; transform: translate3d(0, 16px, 0); } to { opacity: 1; transform: none; } }
.hall-list {
  position: absolute;
  inset: 0;
  z-index: 4;
  overflow: auto;
  background: linear-gradient(180deg, #140308, #3a020c);
  color: #fff6d6;
  padding: calc(24 * var(--u)) calc(28 * var(--u)) calc(48 * var(--u));
  scrollbar-width: none;
}
.hall-list::-webkit-scrollbar { display: none; }
.hall-list-bar {
  display: flex;
  flex-wrap: wrap;
  gap: .65rem;
  margin-bottom: 1.1rem;
}
.hall-list-back, .hall-list-discover {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  font-size: .85rem;
  font-weight: 800;
  text-decoration: none;
}
.hall-list-back {
  border: 1px solid rgba(245,208,97,.45);
  background: rgba(255,246,214,.08);
  color: #f5d061;
}
.hall-list-discover {
  background: #f5d061;
  color: #140308;
}
.hall-list h2 {
  margin: 0 0 1.2rem;
  font-size: clamp(1.5rem, 4vw, 2.2rem);
  font-weight: 900;
  line-height: 1.35;
  color: #f5d061;
}
.hall-cards { display: flex; flex-wrap: wrap; gap: 1.4rem 1rem; }
.hall-card {
  width: min(100%, 180px);
  text-align: right;
  cursor: pointer;
}
.hall-card img, .hall-card-empty {
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  border-radius: 16px;
  border: 1px solid rgba(245,208,97,.35);
  background: #3a1216;
}
.hall-card-empty { display: grid; place-items: center; padding: .6rem; color: #f5d061; font-weight: 800; }
.hall-card strong, .hall-card em { display: block; margin-top: .45rem; }
.hall-card strong { font-size: .95rem; font-style: normal; font-weight: 800; }
.hall-card em { font-size: .8rem; opacity: .75; font-style: normal; }
@media (min-width: 800px) {
  .hall-overlay { align-items: center; padding: 1.5rem; }
  .hall-sheet { border-radius: 24px; max-height: 92%; }
}
@media (max-width: 819px), (orientation: portrait) and (max-width: 1100px), (orientation: landscape) and (max-height: 500px) {
  .hall { --u: 1px; }
  .hall-back { top: 12px; right: 12px; }
  .hall-arrows { top: auto; bottom: 24px; right: 16px; flex-direction: row; }
  .hall-hint { top: 56px; bottom: auto; left: 16px; right: 16px; text-align: right; }
  .hall-toggle { left: 16px; bottom: 30px; }
  .hall-caption { left: 16px; right: 16px; bottom: 92px; max-width: none; }
  .hall-title { font-size: clamp(1.7rem, 9vw, 2.6rem); line-height: 1.25; }
  .hall-list { padding: 18px 16px 40px; }
  .hall-cards { display: grid; grid-template-columns: 1fr 1fr; }
  .hall-card { width: auto; }
}
@media (orientation: landscape) and (max-height: 500px) {
  .hall-hint { display: none; }
  .hall-caption { bottom: 16px; }
  .hall-title { font-size: min(7vh, 34px); }
  .hall-arrows { left: 16px; right: auto; }
  .hall-toggle { top: 12px; bottom: auto; left: auto; right: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  .hall-veil, .hall-ui, .hall-copy { transition: none; }
  .rise > span, [data-reveal] { transform: none !important; opacity: 1 !important; animation: none !important; }
}
`;
