import { useEffect, useRef } from 'react';

/**
 * A small burst of paper inside the card, about a second and a half, drawn on a canvas. Self-written (no package).
 * With prefers-reduced-motion (or where it cannot be checked) it draws nothing at all.
 */
export function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const mq = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (!canvas || !mq || mq.matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = (canvas.width = canvas.offsetWidth * devicePixelRatio);
    const h = (canvas.height = canvas.offsetHeight * devicePixelRatio);
    const colours = ['#1f5a52', '#c98a1b', '#6b3f5c', '#7fa89f', '#e3b866'];
    const bits = Array.from({ length: 70 }, (_, i) => ({
      x: w * (0.2 + 0.6 * Math.random()), y: h * 0.35, vx: (Math.random() - 0.5) * w * 0.012, vy: -(0.006 + Math.random() * 0.012) * h,
      size: (5 + Math.random() * 5) * devicePixelRatio, spin: Math.random() * Math.PI, vs: (Math.random() - 0.5) * 0.3, colour: colours[i % colours.length],
    }));
    const start = performance.now();
    let frame = 0;
    const tick = (t: number) => {
      const age = (t - start) / 1600;
      ctx.clearRect(0, 0, w, h);
      if (age >= 1) return;
      ctx.globalAlpha = 1 - age * age;
      for (const b of bits) {
        b.vy += h * 0.0006; b.x += b.vx; b.y += b.vy; b.spin += b.vs;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.spin); ctx.fillStyle = b.colour;
        ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2); ctx.restore();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={ref} className="growth-confetti" aria-hidden="true" data-testid="growth-confetti" />;
}
