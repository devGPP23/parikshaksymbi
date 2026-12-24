import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpenCheck,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Eye,
  FileText,
  GraduationCap,
  Headphones,
  LineChart,
  Mic2,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Star,
  Waves,
  Zap,
} from "lucide-react";
import { AppFooter } from "./layout/Navbar";
import { useFirebase } from "../context/Firebase";
import { MetricCard, ProgressBar, ScoreRing, StatusPill } from "./ui/Primitives";
import {
  AnimatedWaveform,
  AWWWARDS_EASE,
  BlurText,
  BorderBeam,
  MagneticButton,
  NumberTicker,
  Reveal,
  RotatingPhrase,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
  TwilightMotesCanvas,
} from "./ui/MotionPrimitives";
import { getSampleReportPath } from "../lib/sample";
import HeroDusk from "../pictures/hero-dusk.jpg";

const HERO_SEGMENTS = [
  { text: "See", className: "italic text-white/95" },
  { text: "what", className: "italic text-white/95" },
  { text: "makes", className: "italic text-white/95" },
  { text: "teaching", className: "not-italic text-white", breakAfter: true },
  { text: "truly", className: "italic text-amber-100" },
  { text: "effective.", className: "not-italic text-white" },
];

const HERO_PHRASES = [
  "Multimodal Teaching Intelligence",
  "Evidence-Grounded RAG Coaching",
  "Voice, Vision & Pedagogy Unified",
];

const FEATURES = [
  {
    icon: ScanFace,
    title: "Video behaviour tracking",
    description:
      "Tracks gaze, posture, gestures and board work frame by frame with MediaPipe — right inside your browser.",
    tone: "text-sky-700 bg-sky-50 dark:text-sky-300 dark:bg-sky-400/10",
    glow: "rgba(56, 189, 248, 0.14)",
  },
  {
    icon: Waves,
    title: "Audio waveform & pauses",
    description:
      "Maps voice waveform, 3-second wait-time pauses, speaking pace, vocal pitch, and classroom noise spikes.",
    tone: "text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-400/10",
    glow: "rgba(251, 191, 36, 0.16)",
  },
  {
    icon: FileText,
    title: "Semantic & syllabus check",
    description:
      "Transcribes the lecture and compares it against your syllabus PDF to spotlight covered and missing topics.",
    tone: "text-teal-700 bg-teal-50 dark:text-teal-300 dark:bg-teal-400/10",
    glow: "rgba(45, 212, 191, 0.15)",
  },
  {
    icon: BrainCircuit,
    title: "Evidence-grounded RAG coach",
    description:
      "LangGraph + pgvector hybrid retrieval backs every rubric score with verified, timestamped transcript quotes.",
    tone: "text-violet-700 bg-violet-50 dark:text-violet-300 dark:bg-violet-400/10",
    glow: "rgba(167, 139, 250, 0.15)",
  },
  {
    icon: Headphones,
    title: "Indian-English voice coach",
    description:
      "Rehearse your next teaching move out loud with Sarvam AI voice synthesis and Gemini specificity feedback.",
    tone: "text-rose-700 bg-rose-50 dark:text-rose-300 dark:bg-rose-400/10",
    glow: "rgba(251, 113, 133, 0.14)",
  },
  {
    icon: Zap,
    title: "Private webcam studio",
    description:
      "Practise gaze, movement and delivery live on camera with zero uploads and no punitive emotion scoring.",
    tone: "text-indigo-700 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-400/10",
    glow: "rgba(129, 140, 248, 0.15)",
  },
];

const UNIFIED_PILLARS = [
  {
    id: "video",
    num: "01",
    label: "Video layer",
    title: "MediaPipe Face & Pose",
    detail: "Gaze focus, posture stability, gesture cadence & board-work ratio.",
    accent: "text-sky-600 dark:text-sky-300",
    quote:
      "74% focused class gaze with clear board transitions at 0:30 and 3:40. Shorten the 18-second note-reading dip midway through derivations.",
  },
  {
    id: "audio",
    num: "02",
    label: "Audio layer",
    title: "Waveform & Pause Forensics",
    detail: "Speech/silence balance, 3s wait-time inventory, pace & noise spikes.",
    accent: "text-amber-600 dark:text-amber-300",
    quote:
      "122 bpm steady pace with 3.4s average wait time after questions and zero noise spikes. Add one more 3s pause before numerical practice.",
  },
  {
    id: "semantic",
    num: "03",
    label: "Semantic layer",
    title: "LangGraph RAG + Gemini",
    detail: "Verbatim transcript, syllabus PDF diff, verified citations & voice drill.",
    accent: "text-teal-600 dark:text-teal-300",
    quote:
      "10/10 citations verified across 6 rubric dimensions. Door-hinge torque analogy nailed; reinforce conservation of angular momentum next class.",
  },
];

const STEPS = [
  {
    num: "01",
    icon: BookOpenCheck,
    title: "Set the classroom context",
    description: "Pick the instructor, subject, and optional reference syllabus PDF or outline.",
  },
  {
    num: "02",
    icon: Mic2,
    title: "Upload one recording",
    description:
      "Drop a video or audio clip — video, acoustics and semantic RAG run together in one place.",
  },
  {
    num: "03",
    icon: LineChart,
    title: "Act on grounded coaching",
    description:
      "Inspect verified citations, rehearse with the voice coach, and track weekly progress.",
  },
];

const STATS = [
  { value: 3, suffix: "-in-1", label: "Video, audio & semantic engine" },
  { value: 768, suffix: "-d", label: "Hybrid pgvector + BM25 RAG" },
  { value: 6, suffix: "", label: "Research-backed rubric dimensions" },
  { value: 100, suffix: "%", label: "Citation-verified coaching claims" },
];

const MINI_WAVE = [
  28, 46, 62, 34, 18, 72, 86, 54, 40, 22, 12, 10, 68, 92, 76, 48, 36, 58, 80, 64, 24, 14, 16, 70,
  84, 52, 42, 66, 78, 44, 30, 56,
];

const UnifiedShowcase = () => {
  const [activePillarId, setActivePillarId] = useState("semantic");
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "center center"],
  });
  const rotateX = useTransform(scrollYProgress, [0, 1], [7, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.96, 1]);
  const activePillar =
    UNIFIED_PILLARS.find((item) => item.id === activePillarId) || UNIFIED_PILLARS[2];

  return (
    <div ref={containerRef} style={{ perspective: "1200px" }} className="relative">
      <div className="pointer-events-none absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-r from-amber-500/15 via-teal-500/15 to-sky-500/15 blur-3xl dark:from-amber-400/15 dark:via-teal-400/15 dark:to-indigo-500/15" />

      <motion.div
        style={{ rotateX, scale }}
        className="card relative overflow-hidden will-change-transform"
      >
        <BorderBeam />

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-6 py-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400/85" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/85" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/85" />
            <span className="ml-2 text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
              Unified Multimodal Coaching Workspace
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone="teal">
              <ShieldCheck className="h-3.5 w-3.5" /> 10/10 citations verified
            </StatusPill>
            <StatusPill tone="amber">
              <Sparkles className="h-3.5 w-3.5" /> LangGraph + Gemini
            </StatusPill>
          </div>
        </div>

        <div className="grid lg:grid-cols-[1.25fr_1fr]">
          <div className="space-y-5 p-6 sm:p-8">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-sm font-bold text-white dark:bg-gradient-to-br dark:from-amber-200 dark:to-teal-200 dark:text-slate-950">
                AS
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  Dr. Ananya Sharma
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Physics · Rotational Motion · 42 min lecture
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300">
                <Star className="h-3.5 w-3.5 fill-current" /> 4.5 / 5
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-1 flex items-center justify-center rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.07] dark:bg-white/[0.02]">
                <ScoreRing value={87} size={94} stroke={8} label="Quality" />
              </div>
              <div className="col-span-2 flex flex-col justify-center space-y-3">
                {[
                  { label: "Student engagement", value: 89, tone: "teal" },
                  { label: "Explanation clarity", value: 91, tone: "sky" },
                  { label: "Body language & gaze", value: 87, tone: "amber" },
                ].map((metric) => (
                  <div key={metric.label}>
                    <div className="mb-1 flex items-center justify-between text-[11px] font-semibold">
                      <span className="text-slate-500 dark:text-slate-400">{metric.label}</span>
                      <span className="text-slate-800 dark:text-slate-200">
                        <NumberTicker value={metric.value} suffix="%" />
                      </span>
                    </div>
                    <ProgressBar value={metric.value} tone={metric.tone} />
                  </div>
                ))}
              </div>
            </div>

            {/* Living animated voice waveform & pause bands */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/[0.07] dark:bg-white/[0.02]">
              <div className="mb-2.5 flex items-center justify-between text-[11px] font-semibold">
                <span className="flex items-center gap-1.5 uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Waves className="h-3.5 w-3.5 text-teal-600 dark:text-teal-300" /> Live acoustic
                  waveform &amp; 3s pauses
                </span>
                <span className="font-mono text-teal-700 dark:text-teal-300">122 bpm · 178 Hz</span>
              </div>
              <AnimatedWaveform bars={MINI_WAVE} />
            </div>

            <div className="flex flex-wrap gap-2">
              <StatusPill tone="teal">
                <CheckCircle2 className="h-3.5 w-3.5" /> Syllabus 80%
              </StatusPill>
              <StatusPill tone="sky">
                <Eye className="h-3.5 w-3.5" /> 74% class gaze
              </StatusPill>
              <StatusPill tone="amber">
                <Clock3 className="h-3.5 w-3.5" /> 3.4s avg wait time
              </StatusPill>
            </div>
          </div>

          <div className="flex flex-col justify-between border-t border-slate-200/80 bg-slate-50/70 p-6 sm:p-8 lg:border-l lg:border-t-0 dark:border-white/[0.08] dark:bg-white/[0.02]">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500 dark:text-amber-200/80">
                Inspect each modality
              </p>
              <div className="mt-4 space-y-2.5">
                {UNIFIED_PILLARS.map((pillar) => {
                  const selected = pillar.id === activePillarId;
                  return (
                    <button
                      key={pillar.id}
                      type="button"
                      onClick={() => setActivePillarId(pillar.id)}
                      className="relative w-full cursor-pointer rounded-2xl p-4 text-left transition"
                    >
                      {selected ? (
                        <motion.div
                          layoutId="showcase-active-pillar"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                          className="absolute inset-0 rounded-2xl border border-amber-400/50 bg-white shadow-sm dark:border-amber-300/35 dark:bg-slate-950/90"
                        />
                      ) : (
                        <div className="absolute inset-0 rounded-2xl border border-slate-200/75 bg-white/50 transition hover:bg-white/80 dark:border-white/[0.06] dark:bg-slate-950/35 dark:hover:bg-slate-950/55" />
                      )}
                      <div className="relative z-10">
                        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider">
                          <span className={pillar.accent}>{pillar.label}</span>
                          <span className="font-mono text-slate-400">{pillar.num}</span>
                        </div>
                        <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                          {pillar.title}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          {pillar.detail}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 min-h-[82px] rounded-xl border border-amber-200/80 bg-amber-50/80 px-4 py-3 text-xs leading-relaxed text-amber-950 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-100">
              <AnimatePresence mode="wait">
                <motion.p
                  key={activePillar.id}
                  initial={{ opacity: 0, y: 6, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -6, filter: "blur(4px)" }}
                  transition={{ duration: 0.3, ease: AWWWARDS_EASE }}
                >
                  <span className="font-bold">{activePillar.label} insight:</span>{" "}
                  {activePillar.quote}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

const Home = ({ userRole }) => {
  const navigate = useNavigate();
  const { demoMode } = useFirebase();
  const [sampleBusy, setSampleBusy] = useState(false);

  const heroRef = useRef(null);
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const bgY = useTransform(heroScroll, [0, 1], ["0%", "18%"]);
  const bgScale = useTransform(heroScroll, [0, 1], [1.02, 1.12]);
  const contentY = useTransform(heroScroll, [0, 1], ["0%", "-18%"]);
  const contentOpacity = useTransform(heroScroll, [0, 0.78], [1, 0]);

  const openSampleReport = async () => {
    setSampleBusy(true);
    const path = await getSampleReportPath();
    if (path) navigate(path);
    else navigate("/insights");
    setSampleBusy(false);
  };

  return (
    <div className="page">
      <main className="relative">
        {/* Full-viewport cinematic parallax twilight hero */}
        <section
          ref={heroRef}
          className="relative flex min-h-[98vh] flex-col justify-between overflow-hidden bg-[#07090f] px-4 pb-10 pt-28 text-white sm:px-6 lg:px-8"
        >
          <motion.img
            src={HeroDusk}
            alt=""
            style={{ y: bgY, scale: bgScale }}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center will-change-transform"
          />

          {/* Ambient twilight fireflies / starlight motes */}
          <TwilightMotesCanvas count={42} className="z-[1]" />

          {/* Balanced atmospheric scrim */}
          <div className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-b from-[#07090f]/60 via-[#07090f]/22 to-[#07090f]/88" />
          <div className="pointer-events-none absolute inset-0 z-[2] bg-[radial-gradient(50rem_24rem_at_50%_50%,rgba(7,9,15,0.54),transparent_75%)]" />

          <div className="h-4" />

          {/* Editorial centerpiece with scroll-linked lift + BlurText reveal */}
          <motion.div
            style={{ y: contentY, opacity: contentOpacity }}
            className="relative z-10 mx-auto max-w-4xl text-center will-change-transform"
          >
            <motion.div
              initial={{ opacity: 0, y: -12, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 0.7, ease: AWWWARDS_EASE }}
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.08] px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-amber-100/95 backdrop-blur-md"
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]" />
              Video · Audio · Semantic RAG Coach
            </motion.div>

            <BlurText
              segments={HERO_SEGMENTS}
              className="font-editorial mt-7 text-5xl font-normal leading-[1.03] tracking-tight text-white drop-shadow-[0_6px_32px_rgba(0,0,0,0.55)] sm:text-7xl lg:text-[5.35rem]"
            />

            <motion.p
              initial={{ opacity: 0, y: 18, filter: "blur(8px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 0.85, delay: 0.58, ease: AWWWARDS_EASE }}
              className="mx-auto mt-6 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base"
            >
              Upload one classroom recording. Parikshak AI unifies body language, voice acoustics,
              and evidence-grounded pedagogy into coaching teachers can act on tomorrow.
            </motion.p>

            {/* Signature magnetic frosted-glass CTA pill + quiet secondary link */}
            <motion.div
              initial={{ opacity: 0, y: 20, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 0.85, delay: 0.75, ease: AWWWARDS_EASE }}
              className="mt-9 flex flex-wrap items-center justify-center gap-5"
            >
              <MagneticButton
                onClick={() => navigate("/textanalysis")}
                className="glass-cta group cursor-pointer"
              >
                <span>{userRole === "teacher" ? "Review My Lecture" : "Start Evaluation"}</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-950 transition-transform duration-300 group-hover:scale-105 group-hover:bg-amber-100">
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </span>
              </MagneticButton>

              <button
                type="button"
                onClick={openSampleReport}
                disabled={sampleBusy}
                className="group inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-white/80 transition hover:text-amber-200"
              >
                {sampleBusy ? "Opening sample…" : "View Sample Report"}
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
            </motion.div>
          </motion.div>

          {/* Bottom atmospheric rotating tagline + scroll prompt */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.9, delay: 1.0 }}
            className="relative z-10 mx-auto flex flex-col items-center gap-3 pt-12 text-center"
          >
            <p className="text-xs tracking-wide text-white/75 sm:text-sm">
              Welcome to <span className="font-semibold text-white">Parikshak AI</span> —{" "}
              <RotatingPhrase
                phrases={HERO_PHRASES}
                className="font-semibold text-amber-100"
              />
              {demoMode ? <span className="ml-1 text-amber-200/80">(Demo)</span> : null}
              <span className="animate-cursor ml-0.5 inline-block font-bold text-amber-300">_</span>
            </p>
            <motion.a
              href="#workspace-preview"
              aria-label="Scroll to preview"
              animate={{ y: [0, 5, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/18 bg-white/[0.06] text-white/70 backdrop-blur-md transition hover:border-white/35 hover:text-white"
            >
              <ChevronDown className="h-4 w-4" />
            </motion.a>
          </motion.div>
        </section>

        {/* Unified Interactive Workspace Showcase */}
        <section id="workspace-preview" className="container-page relative z-10 py-24">
          <Reveal className="mx-auto mb-12 max-w-2xl text-center">
            <span className="eyebrow">
              <BarChart3 className="h-3.5 w-3.5" /> Unified intelligence
            </span>
            <h2 className="font-editorial mt-4 text-4xl font-normal tracking-tight text-slate-900 sm:text-5xl dark:text-white">
              One recording. <span className="italic">Every signal aligned.</span>
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              No jumping between tools — video behaviour, acoustic pauses, syllabus diffs and
              verified transcript citations live in a single report.
            </p>
          </Reveal>
          <UnifiedShowcase />
        </section>

        {/* Spring-Animated Metrics Strip */}
        <section className="border-y border-slate-200/80 bg-white/70 backdrop-blur dark:border-white/[0.08] dark:bg-white/[0.02]">
          <div className="container-page grid grid-cols-2 gap-6 py-12 lg:grid-cols-4">
            {STATS.map((stat) => (
              <div key={stat.label} className="text-center lg:text-left">
                <p className="font-editorial text-4xl font-normal tracking-tight text-slate-900 sm:text-5xl dark:text-amber-100">
                  <NumberTicker value={stat.value} suffix={stat.suffix} />
                </p>
                <p className="mt-1.5 text-xs font-medium text-slate-500 sm:text-sm dark:text-slate-400">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Raycast Spotlight Feature Grid */}
        <section className="container-page py-24">
          <Reveal className="mx-auto max-w-2xl text-center">
            <span className="eyebrow">
              <GraduationCap className="h-3.5 w-3.5" /> Complete feedback loop
            </span>
            <h2 className="font-editorial mt-4 text-4xl font-normal tracking-tight text-slate-900 sm:text-5xl dark:text-white">
              Built for real classrooms, <span className="italic">not vanity scores.</span>
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              Six layers work together so teachers understand why a lesson clicked — and what single
              move will elevate the next one.
            </p>
          </Reveal>

          <StaggerGrid className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <StaggerItem key={feature.title}>
                <SpotlightCard
                  spotlightColor={feature.glow}
                  className="h-full p-6 transition-colors duration-300 hover:border-amber-300/60 dark:hover:border-amber-300/30"
                >
                  <div className={`inline-flex rounded-xl p-2.5 ${feature.tone}`}>
                    <feature.icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 text-base font-bold text-slate-900 dark:text-white">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {feature.description}
                  </p>
                </SpotlightCard>
              </StaggerItem>
            ))}
          </StaggerGrid>
        </section>

        {/* 3-Step Workflow */}
        <section className="container-page pb-24">
          <Reveal>
            <div className="card overflow-hidden">
              <div className="grid lg:grid-cols-2">
                <div className="p-8 sm:p-12">
                  <span className="eyebrow">How it works</span>
                  <h2 className="font-editorial mt-4 text-4xl font-normal tracking-tight text-slate-900 sm:text-5xl dark:text-white">
                    Three steps to a <span className="italic">stronger</span> next class.
                  </h2>
                  <div className="mt-8 space-y-6">
                    {STEPS.map((step) => (
                      <div key={step.title} className="flex gap-4">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-900 font-mono text-xs font-bold text-white dark:border-amber-300/30 dark:bg-amber-300/15 dark:text-amber-200">
                          {step.num}
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {step.title}
                          </h3>
                          <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                            {step.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate("/textanalysis")}
                    className="btn btn-primary mt-9"
                  >
                    Open Unified Analyser <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
                <div className="relative flex items-center justify-center border-t border-slate-200/80 bg-slate-50/80 p-8 lg:border-l lg:border-t-0 dark:border-white/[0.08] dark:bg-white/[0.02]">
                  <div className="w-full max-w-sm space-y-3">
                    <MetricCard
                      label="Engagement"
                      value="89"
                      suffix="/100"
                      tone="teal"
                      hint="Gestures + class gaze"
                    />
                    <MetricCard
                      label="Clarity"
                      value="91"
                      suffix="/100"
                      tone="sky"
                      hint="Transcript + worked examples"
                    />
                    <MetricCard
                      label="Syllabus coverage"
                      value="80"
                      suffix="%"
                      tone="amber"
                      hint="Matched against PDF outline"
                    />
                    <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/90 p-3.5 text-xs font-semibold text-teal-900 dark:border-amber-300/25 dark:bg-amber-300/10 dark:text-amber-100">
                      <Sparkles className="h-4 w-4 shrink-0 text-amber-500 dark:text-amber-300" />
                      Evidence-grounded coaching + voice rehearsal ready
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </section>

        {/* Cinematic Closing CTA */}
        <section className="container-page pb-8">
          <Reveal>
            <div className="relative overflow-hidden rounded-[2rem] border border-white/15 bg-[#07090f] px-6 py-16 text-center text-white shadow-2xl sm:px-14">
              <img
                src={HeroDusk}
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover object-bottom opacity-45 blur-[2px]"
              />
              <TwilightMotesCanvas count={22} className="z-[1]" />
              <div className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-t from-[#07090f]/95 via-[#07090f]/70 to-[#07090f]/80" />
              <div className="relative z-10">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-200 backdrop-blur-md">
                  <Sparkles className="h-3.5 w-3.5" /> Start today
                </span>
                <h2 className="font-editorial mx-auto mt-5 max-w-2xl text-4xl font-normal tracking-tight text-white sm:text-6xl">
                  Better teaching starts with <span className="italic text-amber-100">honest,</span>{" "}
                  grounded feedback.
                </h2>
                <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-white/75">
                  Upload a recording for unified video, audio and semantic coaching — or warm up
                  privately in the live webcam studio.
                </p>
                <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
                  <MagneticButton
                    onClick={() => navigate("/textanalysis")}
                    className="glass-cta group cursor-pointer"
                  >
                    <span>Upload a Lecture</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-950 transition-transform duration-300 group-hover:scale-105">
                      <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </span>
                  </MagneticButton>
                  <button
                    type="button"
                    onClick={() => navigate("/live")}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/20 bg-white/[0.07] px-5 py-3 text-sm font-medium text-white/90 backdrop-blur-md transition hover:border-white/35 hover:bg-white/[0.14]"
                  >
                    <Zap className="h-4 w-4 text-amber-300" /> Open Live Studio
                  </button>
                </div>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <AppFooter />
    </div>
  );
};

export default Home;
