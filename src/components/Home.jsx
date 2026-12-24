import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  BrainCircuit,
  CheckCircle2,
  Clock3,
  Eye,
  FileText,
  GraduationCap,
  LineChart,
  Mic2,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Star,
  Waves,
  Zap,
} from "lucide-react";
import Navbar, { AppFooter } from "./layout/Navbar";
import { useFirebase } from "../context/Firebase";
import { MetricCard, ProgressBar, ScoreRing, StatusPill } from "./ui/Primitives";
import { getSampleReportPath } from "../lib/sample";

const FEATURES = [
  {
    icon: ScanFace,
    title: "Video behaviour analysis",
    description:
      "Tracks expression, gaze, posture and board work frame by frame to understand how the teacher holds attention.",
    tone: "text-sky-700 bg-sky-50 dark:text-sky-300 dark:bg-sky-500/10",
  },
  {
    icon: Waves,
    title: "Deep audio forensics",
    description:
      "Measures pitch, pace, pauses and classroom noise, then separates teacher explanation from student interaction.",
    tone: "text-violet-700 bg-violet-50 dark:text-violet-300 dark:bg-violet-500/10",
  },
  {
    icon: FileText,
    title: "Content and syllabus check",
    description:
      "Compares the lecture against a syllabus or reference PDF and highlights what was covered, skipped or rushed.",
    tone: "text-teal-700 bg-teal-50 dark:text-teal-300 dark:bg-teal-500/10",
  },
  {
    icon: BrainCircuit,
    title: "Coaching, not just scoring",
    description:
      "Turns every metric into specific, actionable next steps that a teacher can apply in the very next class.",
    tone: "text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-500/10",
  },
  {
    icon: BarChart3,
    title: "Instructor insights",
    description:
      "Live dashboards show rating history, authenticity signals and AI reports across all saved evaluations.",
    tone: "text-indigo-700 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-500/10",
  },
  {
    icon: Zap,
    title: "Real-time live monitor",
    description:
      "Uses the webcam to give instant gaze, emotion and movement nudges while a practice session is running.",
    tone: "text-rose-700 bg-rose-50 dark:text-rose-300 dark:bg-rose-500/10",
  },
];

const STEPS = [
  {
    icon: BookOpenCheck,
    title: "Choose the context",
    description: "Pick the instructor, subject and optional reference syllabus.",
  },
  {
    icon: Mic2,
    title: "Upload the lecture",
    description: "Drop a video or audio recording and let the multimodal pipeline run.",
  },
  {
    icon: LineChart,
    title: "Act on the report",
    description: "Review scores, timelines and coaching tips, then track progress over time.",
  },
];

const STATS = [
  { value: "3-in-1", label: "Video, audio and content analysis" },
  { value: "40+", label: "Signals combined per evaluation" },
  { value: "< 2 min", label: "To a usable coaching report" },
  { value: "5-point", label: "Overall teaching quality score" },
];

const DashboardPreview = () => (
  <div className="relative">
    <div className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-br from-teal-200/50 via-sky-100/40 to-transparent blur-2xl dark:from-teal-500/20 dark:via-sky-500/10" />
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <span className="ml-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            Evaluation report
          </span>
        </div>
        <StatusPill tone="teal">
          <Sparkles className="h-3.5 w-3.5" /> AI ready
        </StatusPill>
      </div>

      <div className="space-y-5 p-5">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-sm font-bold text-white dark:bg-white dark:text-slate-900">
            AS
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
              Dr. Ananya Sharma
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Physics · Rotational motion</p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
            <Star className="h-3.5 w-3.5 fill-current" /> 4.5
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-1 flex items-center justify-center rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
            <ScoreRing value={87} size={96} stroke={8} label="Quality" />
          </div>
          <div className="col-span-2 space-y-3">
            {[
              { label: "Engagement", value: 89, tone: "teal" },
              { label: "Clarity", value: 91, tone: "sky" },
              { label: "Body language", value: 84, tone: "violet" },
            ].map((metric) => (
              <div key={metric.label}>
                <div className="mb-1 flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-slate-500 dark:text-slate-400">{metric.label}</span>
                  <span className="text-slate-800 dark:text-slate-200">{metric.value}%</span>
                </div>
                <ProgressBar value={metric.value} tone={metric.tone} />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Coaching highlight
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            Strong board-to-speech balance. Add a three-second pause after questions to increase student
            responses.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <StatusPill tone="teal">
            <CheckCircle2 className="h-3.5 w-3.5" /> Syllabus 80%
          </StatusPill>
          <StatusPill tone="sky">
            <Eye className="h-3.5 w-3.5" /> Focused
          </StatusPill>
          <StatusPill tone="amber">
            <Clock3 className="h-3.5 w-3.5" /> 42 min
          </StatusPill>
        </div>
      </div>
    </div>

    <div className="absolute -bottom-5 -left-4 hidden rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-lg sm:block dark:border-slate-800 dark:bg-slate-900">
      <p className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
        <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-300" /> Analysis complete
      </p>
      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
        Multimodal report saved
      </p>
    </div>
  </div>
);

const Home = ({ userRole }) => {
  const navigate = useNavigate();
  const { demoMode } = useFirebase();
  const [sampleBusy, setSampleBusy] = useState(false);

  const openSampleReport = async () => {
    setSampleBusy(true);
    const path = await getSampleReportPath();
    if (path) navigate(path);
    else navigate("/insights");
    setSampleBusy(false);
  };

  return (
    <div className="page">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[620px] bg-gradient-to-b from-teal-50/80 via-sky-50/50 to-transparent dark:from-teal-950/30 dark:via-sky-950/20 dark:to-transparent" />
      <div className="hero-grid pointer-events-none absolute inset-x-0 top-0 -z-0 h-[520px] opacity-60" />
      <Navbar userRole={userRole} />

      <main className="relative">
        <section className="container-page pb-20 pt-14 lg:pt-20">
          <div className="grid items-center gap-14 lg:grid-cols-2">
            <div className="animate-fade-up">
              <span className="eyebrow">
                <Sparkles className="h-3.5 w-3.5" /> AI pedagogical coach
              </span>
              <h1 className="mt-5 text-4xl font-black leading-[1.05] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl dark:text-white">
                See what makes teaching{" "}
                <span className="text-gradient">truly effective.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600 dark:text-slate-400">
                Parikshak AI watches, listens and reads a classroom session the way an expert mentor
                would — then gives teachers a clear, practical report they can act on.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate("/textanalysis")}
                  className="btn btn-primary px-6 py-3.5 text-base"
                >
                  {userRole === "teacher" ? "Review my lecture" : "Start an evaluation"}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={openSampleReport}
                  disabled={sampleBusy}
                  className="btn btn-secondary px-6 py-3.5 text-base"
                >
                  <Eye className="h-4 w-4" /> {sampleBusy ? "Opening…" : "View sample report"}
                </button>
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-300" /> No setup needed
                </span>
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-300" /> Demo data included
                </span>
                {demoMode ? (
                  <span className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-500" /> Runs locally
                  </span>
                ) : null}
              </div>
            </div>

            <div className="animate-fade-up delay-200">
              <DashboardPreview />
            </div>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-white/70 backdrop-blur dark:border-slate-800 dark:bg-slate-900/40">
          <div className="container-page grid grid-cols-2 gap-6 py-10 lg:grid-cols-4">
            {STATS.map((stat) => (
              <div key={stat.label}>
                <p className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-500 sm:text-sm dark:text-slate-400">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="container-page py-20">
          <div className="mx-auto max-w-2xl text-center">
            <span className="eyebrow">
              <GraduationCap className="h-3.5 w-3.5" /> Complete feedback loop
            </span>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              One lecture in. A full coaching picture out.
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              Six analysis layers work together so you never have to guess why a class worked or where it
              lost momentum.
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <article
                key={feature.title}
                className="card group p-6 transition duration-300 hover:-translate-y-1 hover:border-teal-300 hover:shadow-md dark:hover:border-teal-500/40"
              >
                <div className={`inline-flex rounded-xl p-2.5 ${feature.tone}`}>
                  <feature.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {feature.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="container-page pb-20">
          <div className="card overflow-hidden">
            <div className="grid lg:grid-cols-2">
              <div className="p-8 sm:p-10">
                <span className="eyebrow">How it works</span>
                <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Three steps to a better next class
                </h2>
                <div className="mt-8 space-y-6">
                  {STEPS.map((step, index) => (
                    <div key={step.title} className="flex gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-sm font-black text-white dark:bg-teal-400 dark:text-slate-950">
                        {index + 1}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{step.title}</h3>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                          {step.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/textanalysis")}
                  className="btn btn-primary mt-8"
                >
                  Open the analyser <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              <div className="relative flex items-center justify-center border-t border-slate-200 bg-slate-50 p-8 lg:border-l lg:border-t-0 dark:border-slate-800 dark:bg-slate-950/50">
                <div className="w-full max-w-sm space-y-3">
                  <MetricCard label="Engagement" value="89" suffix="/100" tone="teal" hint="Gestures + focus" />
                  <MetricCard label="Clarity" value="91" suffix="/100" tone="sky" hint="Speech + examples" />
                  <MetricCard
                    label="Syllabus coverage"
                    value="80"
                    suffix="%"
                    tone="amber"
                    hint="Compared with reference"
                  />
                  <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs font-semibold text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-300">
                    <Zap className="h-4 w-4" /> Coaching tip generated automatically
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="container-page pb-8">
          <div className="relative overflow-hidden rounded-3xl bg-slate-900 px-6 py-12 text-center sm:px-12 dark:bg-slate-900">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(35rem_18rem_at_50%_0%,rgba(45,212,191,0.22),transparent)]" />
            <div className="relative">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-teal-200">
                <Sparkles className="h-3.5 w-3.5" /> Start today
              </span>
              <h2 className="mx-auto mt-5 max-w-2xl text-3xl font-black tracking-tight text-white sm:text-4xl">
                Better teaching starts with better feedback.
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300">
                Upload a lecture recording for an evidence-grounded coaching report, or rehearse
                privately in the live webcam studio.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate("/textanalysis")}
                  className="btn bg-teal-400 text-slate-950 hover:bg-teal-300"
                >
                  <BookOpenCheck className="h-4 w-4" /> Upload a lecture
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/live")}
                  className="btn border border-white/20 bg-white/10 text-white hover:bg-white/20"
                >
                  <Zap className="h-4 w-4" /> Open live studio
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <AppFooter />
    </div>
  );
};

export default Home;
