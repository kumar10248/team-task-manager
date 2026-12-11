'use client';

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const subscribeReducedMotion = (onChange: () => void) => {
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
};
const getReducedMotion = () => window.matchMedia(REDUCED_MOTION_QUERY).matches;
const getReducedMotionServer = () => false;

/** Font size of the wordmark in SVG user units; the SVG scales to its container width. */
const FONT_SIZE = 200;
const BASELINE = 172;
const HEIGHT = 216;
const PAD = 40;

type Layout = { starts: number[]; width: number };

/**
 * Huge footer wordmark that behaves like floating liquid.
 * - Every letter bobs gently on its own.
 * - Near the pointer, letters drift toward it and swell, and a "gooey" filter
 *   (blur + alpha threshold) melts neighbouring letters into each other.
 * - Pointer speed adds turbulence that settles once the pointer rests.
 * Rendered as glass: a see-through body with a bright rim and a lit bevel.
 * Purely decorative (aria-hidden). Motion is skipped for prefers-reduced-motion.
 */
export default function LiquidWordmark({ text }: { text: string }) {
  const chars = Array.from(text);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const measureRef = useRef<SVGTextElement | null>(null);
  const letterRefs = useRef<Array<SVGGElement | null>>([]);
  const blurRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const displaceRef = useRef<SVGFEDisplacementMapElement | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, getReducedMotionServer);

  // Measure where each glyph starts so letters can be laid out (and moved) individually.
  useLayoutEffect(() => {
    const measure = () => {
      const el = measureRef.current;
      if (!el) return;
      const n = el.getNumberOfChars();
      if (!n) return;
      const starts = Array.from({ length: n }, (_, i) => el.getStartPositionOfChar(i).x);
      setLayout({ starts, width: el.getComputedTextLength() });
    };
    measure();
    void document.fonts?.ready.then(measure);
  }, [text]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !layout || reducedMotion) return;

    const centers = layout.starts.map((x, i) => {
      const next = layout.starts[i + 1] ?? layout.width;
      return (x + next) / 2;
    });
    const n = centers.length;
    const offset = Array.from({ length: n }, () => ({ x: 0, y: 0, s: 1 }));

    const pointer = { x: 0, y: 0 };
    const smooth = { x: 0, y: 0 };
    const last = { x: 0, y: 0 };
    let inside = false;
    let hover = 0; // 0..1, eased presence of the pointer
    let energy = 0; // 0..1, extra turbulence from pointer speed
    let visible = false;
    let frame = 0;
    let t0 = 0;
    let lastBlur = -1;
    let lastScale = -1;

    const toSvg = (clientX: number, clientY: number) => {
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      return new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    };

    // Write filter params only when they change noticeably: every change re-runs the whole filter chain.
    const setFilter = (blur: number, scale: number) => {
      if (Math.abs(blur - lastBlur) > 0.05) {
        lastBlur = blur;
        blurRef.current?.setAttribute('stdDeviation', blur.toFixed(2));
      }
      if (Math.abs(scale - lastScale) > 0.25) {
        lastScale = scale;
        displaceRef.current?.setAttribute('scale', scale.toFixed(2));
      }
    };

    /**
     * Runs only while the pointer is interacting or the letters are still settling.
     * At rest the wordmark is completely static, so the browser renders the filter once
     * and scrolling never pays for it.
     */
    const tick = (now: number) => {
      frame = 0;
      if (!t0) t0 = now;
      const t = (now - t0) / 1000;

      smooth.x += (pointer.x - smooth.x) * 0.12;
      smooth.y += (pointer.y - smooth.y) * 0.12;
      const speed = Math.hypot(smooth.x - last.x, smooth.y - last.y);
      last.x = smooth.x;
      last.y = smooth.y;
      energy = Math.min(1, energy * 0.92 + speed * 0.004);
      hover += ((inside ? 1 : 0) - hover) * 0.1;
      if (!inside && hover < 0.004) hover = 0;
      if (energy < 0.004) energy = 0;

      const sigma = FONT_SIZE * 1.1;
      let moving = false;
      for (let i = 0; i < n; i++) {
        const dx = smooth.x - centers[i];
        const dy = smooth.y - BASELINE * 0.6;
        const influence = hover * Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));

        // Float only while interacting; it fades to zero with hover/energy, so rest is truly still.
        const floatY = Math.sin(t * 1.3 + i * 0.75) * (10 * influence + 14 * energy);
        const floatX = Math.cos(t * 0.9 + i * 1.1) * (6 * energy);
        // Near the pointer: drift toward it and swell, so neighbours overlap and melt.
        const targetX = floatX + dx * 0.22 * influence;
        const targetY = floatY + dy * 0.18 * influence;
        const targetS = 1 + 0.12 * influence;

        const o = offset[i];
        o.x += (targetX - o.x) * 0.16;
        o.y += (targetY - o.y) * 0.16;
        o.s += (targetS - o.s) * 0.16;
        if (Math.abs(o.x) > 0.05 || Math.abs(o.y) > 0.05 || Math.abs(o.s - 1) > 0.0005) moving = true;
        else {
          o.x = 0;
          o.y = 0;
          o.s = 1;
        }

        const g = letterRefs.current[i];
        if (g) {
          if (o.x === 0 && o.y === 0 && o.s === 1) g.removeAttribute('transform');
          else {
            const cx = centers[i];
            g.setAttribute(
              'transform',
              `translate(${(o.x + cx).toFixed(2)} ${(o.y + BASELINE * 0.6).toFixed(2)}) scale(${o.s.toFixed(4)}) translate(${(-cx).toFixed(2)} ${(-BASELINE * 0.6).toFixed(2)})`,
            );
          }
        }
      }

      // More blur under the threshold = letters merge more (gooey). Rest stays crisp.
      setFilter(1.2 + 7 * hover + 4 * energy, 10 + 18 * hover + 30 * energy);

      const active = inside || hover > 0 || energy > 0 || moving;
      if (active && visible) frame = requestAnimationFrame(tick);
      else if (!active) {
        setFilter(1.2, 10);
        t0 = 0;
      }
    };
    const start = () => {
      if (!frame && visible) frame = requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      const p = toSvg(e.clientX, e.clientY);
      if (!p) return;
      pointer.x = p.x;
      pointer.y = p.y;
      if (!inside) {
        inside = true;
        if (hover < 0.01) {
          smooth.x = last.x = p.x;
          smooth.y = last.y = p.y;
        }
      }
      start();
    };
    const onLeave = () => {
      inside = false;
      start();
    };

    // Never animate off screen.
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    });
    io.observe(svg);

    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerdown', onMove);
    svg.addEventListener('pointerleave', onLeave);
    svg.addEventListener('pointercancel', onLeave);
    return () => {
      io.disconnect();
      svg.removeEventListener('pointermove', onMove);
      svg.removeEventListener('pointerdown', onMove);
      svg.removeEventListener('pointerleave', onLeave);
      svg.removeEventListener('pointercancel', onLeave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [layout, reducedMotion]);

  const width = layout?.width ?? FONT_SIZE * 0.55 * chars.length;
  const textProps = {
    fontSize: FONT_SIZE,
    fontWeight: 600,
    letterSpacing: -FONT_SIZE * 0.05,
    fontFamily: 'inherit',
  } as const;

  return (
    <div aria-hidden="true" className="relative mx-auto mt-6 max-w-[100rem] select-none px-2 sm:mt-8">
      <svg
        ref={svgRef}
        viewBox={`${-PAD} 0 ${width + PAD * 2} ${HEIGHT}`}
        className="tf-liquid-wordmark block h-auto w-full touch-pan-y"
        focusable="false"
      >
        <defs>

          {/* Liquid: soft turbulence, then blur + alpha threshold so overlapping letters fuse ("goo"). */}
          <filter id="tf-liquid-goo" x="-10%" y="-30%" width="120%" height="160%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.009 0.02" numOctaves="2" seed="7" result="noise" />
            <feDisplacementMap ref={displaceRef} in="SourceGraphic" in2="noise" scale="10" xChannelSelector="R" yChannelSelector="G" result="wavy" />
            <feGaussianBlur ref={blurRef} in="wavy" stdDeviation="1.2" result="blur" />
            {/* Alpha threshold: overlapping letters fuse into one liquid shape */}
            <feColorMatrix in="blur" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" result="goo" />
            {/* Glass body: mostly see-through */}
            <feColorMatrix in="goo" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.2 0" result="body" />
            {/* Bright rim along every edge */}
            <feMorphology in="goo" operator="erode" radius="2.5" result="inner" />
            <feComposite in="goo" in2="inner" operator="out" result="rimShape" />
            <feColorMatrix in="rimShape" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.85 0" result="rim" />
            {/* Lit bevel: specular light on a softened height map of the letters */}
            <feGaussianBlur in="goo" stdDeviation="7" result="height" />
            <feSpecularLighting in="height" surfaceScale="7" specularConstant="1.15" specularExponent="26" lightingColor="#ffffff" result="spec">
              <fePointLight x={width * 0.3} y={-160} z={260} />
            </feSpecularLighting>
            <feComposite in="spec" in2="goo" operator="in" result="shine" />
            {/* Soft shading toward the bottom of each letter for thickness */}
            <feOffset in="goo" dy="-6" result="up" />
            <feComposite in="goo" in2="up" operator="out" result="lowEdge" />
            <feGaussianBlur in="lowEdge" stdDeviation="3" result="lowSoft" />
            <feColorMatrix in="lowSoft" type="matrix" values="0 0 0 0 0.08  0 0 0 0 0.12  0 0 0 0 0.3  0 0 0 0.35 0" result="shade" />
            <feMerge>
              <feMergeNode in="body" />
              <feMergeNode in="shade" />
              <feMergeNode in="shine" />
              <feMergeNode in="rim" />
            </feMerge>
          </filter>
        </defs>

        {/* Hidden copy used only to measure glyph positions. */}
        <text ref={measureRef} x={0} y={BASELINE} {...textProps} visibility="hidden">
          {text}
        </text>

        <g filter="url(#tf-liquid-goo)" fill="#ffffff">
          {layout
            ? chars.map((ch, i) => (
                <g
                  key={`${ch}-${i}`}
                  ref={(el) => {
                    letterRefs.current[i] = el;
                  }}
                >
                  <text x={layout.starts[i]} y={BASELINE} {...textProps}>
                    {ch}
                  </text>
                </g>
              ))
            : (
              <text x={0} y={BASELINE} {...textProps}>
                {text}
              </text>
            )}
        </g>
      </svg>
    </div>
  );
}
