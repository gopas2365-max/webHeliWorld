import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import type { SeasonalTheme, SiteColorScheme } from '../types/heliworld';

interface SeasonalBackdropProps {
  theme: SeasonalTheme;
  colorScheme: SiteColorScheme;
  enabled: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  rotation: number;
  vRot: number;
  swayPhase: number;
  color: string;
}

function pickColor(theme: SeasonalTheme, isDark: boolean): string {
  switch (theme) {
    case 'newyear':
      return isDark ? '224, 242, 254' : '14, 116, 144';
    case 'halloween':
      return Math.random() > 0.35 ? '251, 146, 60' : '239, 68, 68';
    case 'summer':
      return isDark ? '253, 224, 71' : '217, 119, 6';
    case 'spring':
      return Math.random() > 0.3 ? '244, 114, 182' : '251, 207, 232';
    case 'autumn': {
      const palette = ['234, 88, 12', '217, 119, 6', '185, 28, 28'];
      return palette[Math.floor(Math.random() * palette.length)];
    }
    default:
      return '212, 168, 83';
  }
}

export const SeasonalBackdrop: React.FC<SeasonalBackdropProps> = ({
  theme,
  colorScheme,
  enabled,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!enabled || theme === 'default' || prefersReduced) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const isDark = colorScheme === 'dark';
    const count = theme === 'summer' ? 28 : 42;
    const particles: Particle[] = [];

    const spawn = (randomY: boolean): Particle => {
      const upward = theme === 'halloween' || theme === 'summer';
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : upward ? height + 16 : -16,
        vx: (Math.random() - 0.5) * (theme === 'autumn' ? 0.9 : 0.45),
        vy: upward
          ? -(0.35 + Math.random() * 0.7)
          : 0.45 + Math.random() * (theme === 'newyear' ? 0.95 : 0.8),
        size:
          theme === 'autumn' || theme === 'spring'
            ? 4 + Math.random() * 4.5
            : 1.8 + Math.random() * 2.8,
        alpha: 0.25 + Math.random() * 0.45,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.03,
        swayPhase: Math.random() * Math.PI * 2,
        color: pickColor(theme, isDark),
      };
    };

    for (let i = 0; i < count; i++) {
      particles.push(spawn(true));
    }

    const tick = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.swayPhase += 0.02;
        p.x += p.vx + Math.sin(p.swayPhase) * 0.3;
        p.y += p.vy;
        p.rotation += p.vRot;

        const upward = theme === 'halloween' || theme === 'summer';
        if (upward && p.y < -20) {
          particles[i] = spawn(false);
          continue;
        }
        if (!upward && p.y > height + 20) {
          particles[i] = spawn(false);
          continue;
        }
        if (p.x < -20) p.x = width + 15;
        if (p.x > width + 20) p.x = -15;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = `rgba(${p.color}, ${p.alpha})`;

        if (theme === 'spring' || theme === 'autumn') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, [theme, colorScheme, enabled, prefersReduced]);

  if (!enabled || theme === 'default' || prefersReduced) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 h-full w-full"
    />
  );
};
