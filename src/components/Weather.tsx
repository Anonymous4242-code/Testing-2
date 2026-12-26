import { useEffect, useRef } from 'react';
import {
  CloudFog,
  CloudHail,
  CloudLightning,
  CloudOff,
  CloudRain,
  CloudSnow,
  Snowflake,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import {
  activeEffect,
  type RealWeather,
  type WeatherEffect,
  type WeatherSettings,
} from '../lib/weather';

interface Particle {
  x: number;
  y: number;
  z: number;
  phase: number;
}

interface SnowSpec {
  count: number;
  minSpeed: number;
  maxSpeed: number;
  wind: number;
  swing: number;
  minSize: number;
  maxSize: number;
}

interface RainSpec {
  count: number;
  minSpeed: number;
  maxSpeed: number;
  drift: number;
  minLen: number;
  maxLen: number;
  minWidth: number;
  maxWidth: number;
  alpha: number;
  color: string;
}

interface HailSpec {
  count: number;
  minSpeed: number;
  maxSpeed: number;
  drift: number;
  minR: number;
  maxR: number;
}

interface EffectConfig {
  snow?: SnowSpec;
  rain?: RainSpec;
  hail?: HailSpec;
  fog?: boolean;
  lightning?: boolean;
  frost?: boolean;
}

// Counts are tuned for a 1440 x 900 window and scale with the real window area.
const EFFECT_CONFIG: Record<WeatherEffect, EffectConfig> = {
  'light-snow': {
    snow: { count: 70, minSpeed: 18, maxSpeed: 46, wind: 4, swing: 8, minSize: 0.6, maxSize: 2.0 },
  },
  snow: {
    snow: { count: 170, minSpeed: 26, maxSpeed: 82, wind: 7, swing: 12, minSize: 0.8, maxSize: 3.2 },
  },
  blizzard: {
    snow: { count: 420, minSpeed: 85, maxSpeed: 210, wind: 240, swing: 10, minSize: 1.2, maxSize: 4.4 },
  },
  frost: {
    snow: { count: 34, minSpeed: 5, maxSpeed: 15, wind: 2, swing: 5, minSize: 0.6, maxSize: 1.8 },
    frost: true,
  },
  'freezing-rain': {
    rain: {
      count: 190,
      minSpeed: 520,
      maxSpeed: 880,
      drift: 80,
      minLen: 12,
      maxLen: 26,
      minWidth: 0.8,
      maxWidth: 1.4,
      alpha: 0.42,
      color: '176, 218, 255',
    },
    hail: { count: 36, minSpeed: 380, maxSpeed: 620, drift: 45, minR: 1.2, maxR: 2.4 },
  },
  hail: {
    hail: { count: 95, minSpeed: 560, maxSpeed: 920, drift: 70, minR: 2.0, maxR: 4.6 },
  },
  rain: {
    rain: {
      count: 230,
      minSpeed: 620,
      maxSpeed: 1120,
      drift: 110,
      minLen: 10,
      maxLen: 26,
      minWidth: 0.8,
      maxWidth: 1.6,
      alpha: 0.44,
      color: '150, 205, 255',
    },
  },
  'heavy-rain': {
    rain: {
      count: 430,
      minSpeed: 900,
      maxSpeed: 1550,
      drift: 165,
      minLen: 16,
      maxLen: 36,
      minWidth: 1.0,
      maxWidth: 2.0,
      alpha: 0.5,
      color: '140, 198, 250',
    },
  },
  thunderstorm: {
    rain: {
      count: 360,
      minSpeed: 880,
      maxSpeed: 1500,
      drift: 160,
      minLen: 16,
      maxLen: 34,
      minWidth: 1.0,
      maxWidth: 2.0,
      alpha: 0.48,
      color: '150, 200, 250',
    },
    lightning: true,
  },
  fog: { fog: true },
  clear: {},
};

const SNOW_TONES = ['235, 244, 255', '210, 230, 255', '255, 255, 255'];
const REF_AREA = 1440 * 900;

const EFFECT_ICON: Record<WeatherEffect, LucideIcon> = {
  'light-snow': CloudSnow,
  snow: Snowflake,
  blizzard: CloudSnow,
  frost: Snowflake,
  'freezing-rain': CloudHail,
  hail: CloudHail,
  rain: CloudRain,
  'heavy-rain': CloudRain,
  thunderstorm: CloudLightning,
  fog: CloudFog,
  clear: Sun,
};

export function weatherIcon(effect: WeatherEffect, weatherOn: boolean): LucideIcon {
  if (!weatherOn) return CloudOff;
  return EFFECT_ICON[effect];
}

function makeParticles(count: number, width: number, height: number): Particle[] {
  const list: Particle[] = [];
  for (let index = 0; index < count; index += 1) {
    list.push({
      x: Math.random() * width,
      y: Math.random() * height,
      z: Math.random(),
      phase: Math.random() * Math.PI * 2,
    });
  }
  return list;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const CHARACTERS = [
  { emoji: '🎅', size: 34, duration: 54, delay: 0 },
  { emoji: '🦌', size: 30, duration: 66, delay: -19 },
  { emoji: '🧝', size: 30, duration: 60, delay: -36 },
  { emoji: '🐦', size: 22, duration: 47, delay: -9 },
  { emoji: '⛄', size: 30, duration: 74, delay: -52 },
];

interface WeatherProps {
  settings: WeatherSettings;
  real: RealWeather | null;
}

/**
 * Full-screen weather layer. The canvas and characters sit above the topbar and
 * sidebar (z-index 60-61) and below dialogs, and they never take clicks.
 */
export function Weather({ settings, real }: WeatherProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const effect = activeEffect(settings, real);
  const config = EFFECT_CONFIG[effect];
  const hasCanvas = Boolean(
    config.snow || config.rain || config.hail || config.fog || config.lightning || config.frost,
  );
  const reduced = prefersReducedMotion();

  useEffect(() => {
    if (!hasCanvas || reduced) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let scale = 1;
    let snow: Particle[] = [];
    let rain: Particle[] = [];
    let hail: Particle[] = [];
    let fogBlobs: Array<{ x: number; y: number; r: number; speed: number; phase: number }> = [];
    let flash = 0;
    let frame = 0;
    let last = performance.now();

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      scale = Math.min(1.45, Math.max(0.45, (width * height) / REF_AREA));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (config.snow) snow = makeParticles(Math.round(config.snow.count * scale), width, height);
      if (config.rain) rain = makeParticles(Math.round(config.rain.count * scale), width, height + 80);
      if (config.hail) hail = makeParticles(Math.round(config.hail.count * scale), width, height);
      if (config.fog) {
        // Fog blobs stay at a fixed height band with slow overlap drift.
        fogBlobs = Array.from({ length: 9 }, (_, index) => ({
          x: (index / 8) * (width + 500) - 250 + Math.random() * 120,
          y: height * (0.1 + Math.random() * 0.8),
          r: 220 + Math.random() * 210,
          speed: (14 + Math.random() * 22) * (index % 2 === 0 ? 1 : -1),
          phase: Math.random() * Math.PI * 2,
        }));
      }
    };
    resize();

    const drawSnow = (dt: number) => {
      const spec = config.snow;
      if (!spec) return;
      for (const p of snow) {
        const speed = spec.minSpeed + p.z * (spec.maxSpeed - spec.minSpeed);
        p.y += speed * dt;
        p.phase += (0.5 + p.z) * dt;
        p.x += (spec.wind + Math.sin(p.phase) * spec.swing * (0.4 + p.z)) * dt;
        const margin = 12;
        if (p.y > height + margin) {
          p.y = -margin;
          p.x = Math.random() * width;
        }
        if (p.x > width + margin) p.x = -margin;
        if (p.x < -margin) p.x = width + margin;
        const radius = (spec.minSize + p.z * (spec.maxSize - spec.minSize)) * 0.5 + 0.4;
        const tone = SNOW_TONES[p.z > 0.66 ? 2 : p.z > 0.33 ? 0 : 1];
        const alpha = 0.32 + p.z * 0.52;
        // Big flakes get a soft halo so they look like real snow, not dots.
        if (radius > 1.7) {
          ctx.beginPath();
          ctx.fillStyle = `rgba(${tone}, ${(alpha * 0.28).toFixed(2)})`;
          ctx.arc(p.x, p.y, radius * 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.fillStyle = `rgba(${tone}, ${alpha.toFixed(2)})`;
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawRain = (dt: number) => {
      const spec = config.rain;
      if (!spec) return;
      ctx.lineCap = 'round';
      const slant = spec.drift / ((spec.minSpeed + spec.maxSpeed) / 2);
      for (const p of rain) {
        const speed = spec.minSpeed + p.z * (spec.maxSpeed - spec.minSpeed);
        const length = spec.minLen + p.z * (spec.maxLen - spec.minLen);
        p.y += speed * dt;
        p.x -= spec.drift * (0.6 + p.z * 0.6) * dt;
        if (p.y > height + 30) {
          p.y = -30 - Math.random() * 40;
          p.x = Math.random() * (width + 160);
        }
        if (p.x < -30) p.x = width + 40;
        ctx.beginPath();
        ctx.strokeStyle = `rgba(${spec.color}, ${(spec.alpha * (0.45 + p.z * 0.75)).toFixed(2)})`;
        ctx.lineWidth = spec.minWidth + p.z * (spec.maxWidth - spec.minWidth);
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + length * slant, p.y - length);
        ctx.stroke();
      }
    };

    const drawHail = (dt: number) => {
      const spec = config.hail;
      if (!spec) return;
      for (const p of hail) {
        const speed = spec.minSpeed + p.z * (spec.maxSpeed - spec.minSpeed);
        const radius = spec.minR + p.z * (spec.maxR - spec.minR);
        p.y += speed * dt;
        p.x -= spec.drift * (0.5 + p.z * 0.5) * dt;
        p.x += Math.sin(p.phase + p.y * 0.01) * 10 * dt;
        if (p.y > height + 10) {
          p.y = -10;
          p.x = Math.random() * (width + 80);
        }
        if (p.x < -10) p.x = width + 10;
        ctx.beginPath();
        ctx.fillStyle = `rgba(214, 235, 255, ${(0.5 + p.z * 0.4).toFixed(2)})`;
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.arc(p.x - radius * 0.3, p.y - radius * 0.3, radius * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawFog = (dt: number) => {
      for (const blob of fogBlobs) {
        blob.x += blob.speed * dt;
        blob.phase += dt * 0.25;
        if (blob.x - blob.r > width) blob.x = -blob.r;
        if (blob.x + blob.r < 0) blob.x = width + blob.r;
        const y = blob.y + Math.sin(blob.phase) * 26;
        const gradient = ctx.createRadialGradient(blob.x, y, 0, blob.x, y, blob.r);
        gradient.addColorStop(0, 'rgba(176, 198, 220, 0.085)');
        gradient.addColorStop(0.6, 'rgba(176, 198, 220, 0.045)');
        gradient.addColorStop(1, 'rgba(176, 198, 220, 0)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(blob.x, y, blob.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      if (!document.hidden) {
        ctx.clearRect(0, 0, width, height);
        if (config.fog) drawFog(dt);
        if (config.snow) drawSnow(dt);
        if (config.rain) drawRain(dt);
        if (config.hail) drawHail(dt);
        if (config.lightning) {
          if (Math.random() < dt * 0.22) flash = 1;
          if (flash > 0) {
            flash = Math.max(0, flash - dt * 2.4);
            // Short double pulse reads as lightning, not a screen flash.
            const strength = flash > 0.55 ? (1 - flash) * 2.2 : flash * 1.1;
            ctx.fillStyle = `rgba(206, 226, 255, ${Math.min(0.34, Math.max(0, strength) * 0.34).toFixed(3)})`;
            ctx.fillRect(0, 0, width, height);
          }
        }
      }
      frame = window.requestAnimationFrame(tick);
    };

    frame = window.requestAnimationFrame(tick);
    window.addEventListener('resize', resize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, [effect, hasCanvas, reduced, config]);

  return (
    <>
      {hasCanvas && !reduced && <canvas ref={canvasRef} className="weather-canvas" aria-hidden="true" />}
      {config.frost && !reduced && <div className="weather-frost" aria-hidden="true" />}
      {settings.charactersOn && !reduced && (
        <div className="weather-characters" aria-hidden="true">
          {CHARACTERS.map((character) => (
            <span
              key={character.emoji}
              style={{
                fontSize: `${character.size}px`,
                animationDuration: `${character.duration}s`,
                animationDelay: `${character.delay}s`,
              }}
            >
              {character.emoji}
            </span>
          ))}
        </div>
      )}
    </>
  );
}
