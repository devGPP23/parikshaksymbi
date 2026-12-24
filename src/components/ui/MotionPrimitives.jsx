import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useScroll,
  useSpring,
} from "motion/react";
import { cn } from "./Primitives";

export const AWWWARDS_EASE = [0.16, 1, 0.3, 1];

/**
 * Word-by-word editorial blur-to-sharp reveal (React Bits / Awwwards inspired).
 * Accepts an array of segments: { text: string, className?: string, breakAfter?: boolean }
 */
export const BlurText = ({ segments = [], className = "", delay = 0.15, stagger = 0.08 }) => (
  <motion.h1
    initial="hidden"
    animate="visible"
    variants={{
      hidden: {},
      visible: {
        transition: { staggerChildren: stagger, delayChildren: delay },
      },
    }}
    className={className}
  >
    {segments.map((segment, index) => (
      <span key={`${segment.text}-${index}`} className="inline">
        <motion.span
          variants={{
            hidden: { opacity: 0, y: 24, filter: "blur(12px)" },
            visible: {
              opacity: 1,
              y: 0,
              filter: "blur(0px)",
              transition: { duration: 0.85, ease: AWWWARDS_EASE },
            },
          }}
          className={cn("inline-block will-change-transform", segment.className)}
        >
          {segment.text}
        </motion.span>
        {segment.breakAfter ? <br className="hidden sm:inline" /> : null}{" "}
      </span>
    ))}
  </motion.h1>
);

/**
 * Magnetic spring pill/button (Linear / Stripe craft) using GPU motion values
 * with zero React re-renders per mouse move.
 */
export const MagneticButton = ({
  children,
  className = "",
  strength = 0.24,
  onClick,
  type = "button",
  disabled = false,
  ...props
}) => {
  const ref = useRef(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 220, damping: 18, mass: 0.2 });
  const y = useSpring(rawY, { stiffness: 220, damping: 18, mass: 0.2 });

  const handleMouseMove = (event) => {
    if (disabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    rawX.set(dx * strength);
    rawY.set(dy * strength);
  };

  const handleMouseLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={disabled}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ x, y }}
      whileTap={disabled ? undefined : { scale: 0.96 }}
      className={className}
      {...props}
    >
      {children}
    </motion.button>
  );
};

/**
 * Raycast / Linear cursor-tracking spotlight card with zero re-renders on hover.
 */
export const SpotlightCard = ({
  children,
  className = "",
  spotlightColor = "rgba(251, 191, 36, 0.14)",
  secondaryColor = "rgba(45, 212, 191, 0.08)",
}) => {
  const mouseX = useMotionValue(-300);
  const mouseY = useMotionValue(-300);

  const handleMouseMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    mouseX.set(event.clientX - rect.left);
    mouseY.set(event.clientY - rect.top);
  };

  const handleMouseLeave = () => {
    mouseX.set(-300);
    mouseY.set(-300);
  };

  const background = useMotionTemplate`radial-gradient(360px circle at ${mouseX}px ${mouseY}px, ${spotlightColor}, ${secondaryColor} 38%, transparent 72%)`;

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 320, damping: 26 }}
      className={cn("card group relative overflow-hidden", className)}
    >
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-2xl opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  );
};

/**
 * Magic UI inspired luminous perimeter Border Beam (pure GPU CSS mask-composite).
 */
export const BorderBeam = ({ className = "" }) => (
  <div
    aria-hidden="true"
    className={cn(
      "border-beam pointer-events-none absolute inset-0 rounded-[inherit]",
      className
    )}
  />
);

/**
 * Subtle warm-amber & ivory twilight starlight motes floating lazily over hero artwork.
 * Automatically pauses when scrolled out of view or when prefers-reduced-motion is enabled.
 */
export const TwilightMotesCanvas = ({ count = 38, className = "" }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      return undefined;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let rafId = null;
    let visible = true;
    let width = 0;
    let height = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const palette = [
      "rgba(253, 230, 138,", // soft warm amber
      "rgba(255, 251, 235,", // ivory starlight
      "rgba(153, 246, 228,", // subtle twilight teal
    ];

    const motes = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: Math.random() * 1.6 + 0.6,
      vx: (Math.random() - 0.5) * 0.18,
      vy: -(Math.random() * 0.22 + 0.05),
      phase: Math.random() * Math.PI * 2,
      speed: Math.random() * 0.014 + 0.006,
      color: palette[idx % palette.length],
    }));

    const render = () => {
      if (!visible) {
        rafId = null;
        return;
      }
      ctx.clearRect(0, 0, width, height);
      for (const mote of motes) {
        mote.x += mote.vx;
        mote.y += mote.vy;
        mote.phase += mote.speed;

        if (mote.y < -10) {
          mote.y = height + 10;
          mote.x = Math.random() * width;
        }
        if (mote.x < -10) mote.x = width + 10;
        if (mote.x > width + 10) mote.x = -10;

        const alpha = 0.12 + 0.55 * (0.5 + 0.5 * Math.sin(mote.phase));
        ctx.beginPath();
        ctx.arc(mote.x, mote.y, mote.radius, 0, Math.PI * 2);
        ctx.fillStyle = `${mote.color} ${alpha.toFixed(3)})`;
        ctx.shadowBlur = 8;
        ctx.shadowColor = `${mote.color} 0.5)`;
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      rafId = requestAnimationFrame(render);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        visible = Boolean(entries[0]?.isIntersecting);
        if (visible && !rafId) rafId = requestAnimationFrame(render);
      },
      { threshold: 0.01 }
    );
    observer.observe(canvas);

    rafId = requestAnimationFrame(render);
    window.addEventListener("resize", resize);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [count]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 h-full w-full", className)}
    />
  );
};

/**
 * Spring-animated number ticker triggered once when scrolled into view.
 */
export const NumberTicker = ({ value, decimals = 0, suffix = "", prefix = "", className = "" }) => {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const [display, setDisplay] = useState(0);
  const spring = useSpring(0, { stiffness: 70, damping: 18, mass: 0.9 });

  useEffect(() => {
    if (inView) spring.set(Number(value) || 0);
  }, [inView, spring, value]);

  useEffect(() => {
    const unsubscribe = spring.on("change", (latest) => {
      setDisplay(latest);
    });
    return () => unsubscribe();
  }, [spring]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString();
  return (
    <span ref={ref} className={className}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

/**
 * Smooth rotating blur-fade phrase (e.g. hero atmospheric subtitle).
 */
export const RotatingPhrase = ({ phrases = [], intervalMs = 3400, className = "" }) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (phrases.length <= 1) return undefined;
    const timer = setInterval(() => {
      setIndex((current) => (current + 1) % phrases.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [phrases.length, intervalMs]);

  return (
    <span className={cn("relative inline-flex overflow-hidden align-bottom", className)}>
      <AnimatePresence mode="wait">
        <motion.span
          key={phrases[index]}
          initial={{ opacity: 0, y: 10, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -10, filter: "blur(6px)" }}
          transition={{ duration: 0.45, ease: AWWWARDS_EASE }}
          className="inline-block"
        >
          {phrases[index]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};

/**
 * Viewport scroll-reveal wrapper (subtle blur + vertical glide).
 */
export const Reveal = ({ children, className = "", delay = 0, y = 26 }) => (
  <motion.div
    initial={{ opacity: 0, y, filter: "blur(8px)" }}
    whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
    viewport={{ once: true, amount: 0.18 }}
    transition={{ duration: 0.72, delay, ease: AWWWARDS_EASE }}
    className={className}
  >
    {children}
  </motion.div>
);

export const StaggerGrid = ({ children, className = "", stagger = 0.08 }) => (
  <motion.div
    initial="hidden"
    whileInView="visible"
    viewport={{ once: true, amount: 0.12 }}
    variants={{
      hidden: {},
      visible: { transition: { staggerChildren: stagger } },
    }}
    className={className}
  >
    {children}
  </motion.div>
);

export const StaggerItem = ({ children, className = "" }) => (
  <motion.div
    variants={{
      hidden: { opacity: 0, y: 24, filter: "blur(6px)" },
      visible: {
        opacity: 1,
        y: 0,
        filter: "blur(0px)",
        transition: { duration: 0.65, ease: AWWWARDS_EASE },
      },
    }}
    className={className}
  >
    {children}
  </motion.div>
);

/**
 * Hairline glowing scroll-progress filament pinned cleanly along the top of the viewport.
 */
export const ScrollProgressBar = () => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px] origin-left bg-gradient-to-r from-amber-300 via-teal-300 to-sky-300 print:hidden"
    />
  );
};

/**
 * Living animated acoustic waveform bars for Parikshak AI showcase.
 */
export const AnimatedWaveform = ({ bars = [], highlightPauses = true, active = true }) => (
  <div className="flex h-11 items-center gap-[3px]">
    {bars.map((height, idx) => {
      const isPause = height <= 18;
      const minScale = isPause ? 0.85 : 0.45;
      const maxScale = isPause ? 1 : 1.05;
      return (
        <motion.span
          key={idx}
          initial={{ scaleY: 0.2, opacity: 0 }}
          whileInView={{ scaleY: 1, opacity: 1 }}
          viewport={{ once: true }}
          animate={
            active && !isPause
              ? {
                  scaleY: [1, minScale + ((idx * 17) % 35) / 100, maxScale, 1],
                }
              : undefined
          }
          transition={
            active && !isPause
              ? {
                  duration: 2.2 + (idx % 5) * 0.35,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: (idx % 8) * 0.12,
                }
              : { duration: 0.5, delay: idx * 0.015 }
          }
          className={cn(
            "flex-1 origin-center rounded-full",
            isPause && highlightPauses
              ? "bg-rose-400/55 dark:bg-rose-400/45"
              : "bg-gradient-to-t from-teal-500/80 to-amber-300/85 dark:from-teal-400/80 dark:to-amber-200/85"
          )}
          style={{ height: `${height}%` }}
        />
      );
    })}
  </div>
);
