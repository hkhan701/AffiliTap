"use client";

/**
 * @author: @kokonutui
 * @description: Helpful Rating
 * @version: 1.0.0
 * @date: 2026-11-08
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { Check } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  type ComponentProps,
  type KeyboardEvent,
  useId,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";

export interface HelpfulRatingSubmission {
  rating: number;
  reasons: string[];
  note: string;
}

export interface HelpfulRatingProps
  extends Omit<ComponentProps<"div">, "children" | "onSubmit"> {
  question?: string;
  onSubmit?: (feedback: HelpfulRatingSubmission) => void | Promise<void>;
  /** Opens on the thank-you state when feedback was already sent. */
  submitted?: boolean;
  className?: string;
}

interface Level {
  label: string;
  color: string;
  /** How far the mouth bends: below 0 frowns, above 0 smiles. */
  mouth: number;
  /** Brows tilt up in the middle when sad; 0 hides them. */
  brow: number;
  /** Eye height; small when the face is grinning. */
  eye: number;
}

const LEVELS: Level[] = [
  { label: "Awful", color: "#f43f5e", mouth: -13, brow: 6, eye: 6 },
  { label: "Meh", color: "#f97316", mouth: -6, brow: 3, eye: 6 },
  { label: "Okay", color: "#a1a1aa", mouth: 0, brow: 0, eye: 6 },
  { label: "Good", color: "#0ea5e9", mouth: 9, brow: 0, eye: 5.5 },
  { label: "Love it", color: "#10b981", mouth: 17, brow: 0, eye: 3 },
];

const LOW_REASONS = [
  "Product info is wrong",
  "Product image is missing",
  "Affiliate link failed",
  "Link service sign-in issue",
  "Template or preview issue",
  "AI post issue",
];
const HIGH_REASONS = [
  "Product details helped",
  "Affiliate link worked",
  "Template saved time",
  "AI post was useful",
];

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const FACE = { type: "spring", stiffness: 400, damping: 30 } as const;
const SLIDE = { type: "spring", stiffness: 500, damping: 38 } as const;
const MIDDLE = 2;

export default function HelpfulRating({
  question = "Was this page helpful?",
  onSubmit,
  submitted = false,
  className,
  ...props
}: HelpfulRatingProps) {
  const uid = useId();
  const [rating, setRating] = useState<number | null>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const [reasons, setReasons] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(submitted);
  const [celebrate, setCelebrate] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const shown = preview ?? rating ?? MIDDLE;
  // Once sent, the face stays the green thank-you smile.
  const level = sent ? LEVELS[4] : LEVELS[shown];
  const low = rating !== null && rating < MIDDLE;
  const choices = low ? LOW_REASONS : HIGH_REASONS;

  const pick = (index: number) => {
    if (rating !== null && index < MIDDLE !== rating < MIDDLE) {
      setReasons([]);
    }
    setRating(index);
  };

  // Arrow keys move between answers like a radio group.
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[
      event.key
    ];
    if (step) {
      event.preventDefault();
      const next = (i + step + LEVELS.length) % LEVELS.length;
      buttons.current[next]?.focus();
      pick(next);
    }
  };

  const toggle = (reason: string) =>
    setReasons((all) =>
      all.includes(reason) ? all.filter((r) => r !== reason) : [...all, reason]
    );

  const submitFeedback = async () => {
    const selectedRating = rating;
    if (selectedRating === null || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit?.({ rating: selectedRating + 1, reasons, note });
      setPreview(null);
      setCelebrate(true);
      setSent(true);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Feedback could not be sent. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const reset = () => {
    setRating(null);
    setPreview(null);
    setReasons([]);
    setNote("");
    setSent(false);
    setCelebrate(false);
    setSubmitError(null);
  };

  const focusable = rating ?? MIDDLE;

  return (
    <MotionConfig reducedMotion="user">
      <div
        {...props}
        className={cn(
          "w-full overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 text-slate-900",
          className
        )}
      >
        <div className="flex flex-col items-center text-center">
          <Face level={level} look={shown - MIDDLE} sent={celebrate} />
          <div className="relative mt-3 h-6 w-full">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.p
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                className="font-semibold text-[16px] tracking-tight"
                exit={{ opacity: 0, y: -6, filter: "blur(2px)" }}
                initial={{ opacity: 0, y: 6, filter: "blur(2px)" }}
                key={sent ? "sent" : "ask"}
                transition={{ duration: 0.22, ease: EASE_OUT }}
              >
                {sent ? "Thanks, that helps" : question}
              </motion.p>
            </AnimatePresence>
          </div>
          <div className="relative mt-0.5 h-5 w-full text-[13px] text-slate-600">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.p
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                initial={{ opacity: 0, y: 4 }}
                key={sent ? "sent" : level.label}
                transition={{ duration: 0.15, ease: EASE_OUT }}
              >
                {sent ? "Thanks for sharing." : level.label}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {!sent && (
            <motion.div
              animate={{ height: "auto", opacity: 1 }}
              className="-mx-1 overflow-hidden px-1"
              exit={{
                height: 0,
                opacity: 0,
                transition: {
                  height: { duration: 0.3, ease: EASE_OUT },
                  opacity: { duration: 0.15 },
                },
              }}
              initial={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: EASE_OUT }}
            >
              <div
                aria-label={question}
                className="mt-4 grid grid-cols-5 gap-1.5"
                onPointerLeave={() => setPreview(null)}
                role="radiogroup"
              >
                {LEVELS.map((l, i) => {
                  const selected = rating === i;
                  return (
                    // biome-ignore lint/a11y/useSemanticElements: face buttons acting as a radio group, with arrow keys handled here
                    <button
                      aria-checked={selected}
                      aria-label={l.label}
                      className={cn(
                        "relative flex h-10 items-center justify-center rounded-xl bg-slate-100 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-blue-500/50",
                        selected
                          ? "text-white"
                          : "text-slate-500 hover:bg-blue-50 hover:text-blue-800 active:bg-blue-100"
                      )}
                      key={l.label}
                      onBlur={() => setPreview(null)}
                      onClick={() => pick(i)}
                      onFocus={() => setPreview(i)}
                      onKeyDown={(event) => onKeyDown(event, i)}
                      onPointerEnter={(event) => {
                        if (event.pointerType === "mouse") {
                          setPreview(i);
                        }
                      }}
                      ref={(el) => {
                        buttons.current[i] = el;
                      }}
                      role="radio"
                      tabIndex={i === focusable ? 0 : -1}
                      type="button"
                    >
                      {/* One pill slides to the answer and takes its color. */}
                      {selected && (
                        <motion.span
                          aria-hidden="true"
                          className="absolute inset-0 rounded-xl"
                          layoutId={`${uid}-picked`}
                          style={{
                            backgroundColor: l.color,
                            transition: "background-color 200ms ease-out",
                          }}
                          transition={SLIDE}
                        />
                      )}
                      <MiniFace bend={l.mouth} />
                    </button>
                  );
                })}
              </div>

              <AnimatePresence initial={false}>
                {rating !== null && (
                  <motion.div
                    animate={{ height: "auto", opacity: 1 }}
                    className="-mx-1 overflow-hidden px-1 pb-1"
                    exit={{ height: 0, opacity: 0 }}
                    initial={{ height: 0, opacity: 0 }}
                    transition={{
                      height: { duration: 0.3, ease: EASE_OUT },
                      opacity: { duration: 0.2, delay: 0.05 },
                    }}
                  >
                    <div className="relative h-9">
                      <AnimatePresence initial={false} mode="popLayout">
                        <motion.p
                          animate={{ opacity: 1, y: 0 }}
                          className="pt-4 text-[13px] text-slate-600"
                          exit={{ opacity: 0, y: -4 }}
                          initial={{ opacity: 0, y: 4 }}
                          key={low ? "low" : "high"}
                          transition={{ duration: 0.18, ease: EASE_OUT }}
                        >
                          {low ? "What went wrong?" : "What helped most?"}
                        </motion.p>
                      </AnimatePresence>
                    </div>
                    <motion.div
                      animate="shown"
                      className="mt-2 flex min-h-[72px] flex-wrap content-start gap-1.5"
                      initial="hidden"
                      key={low ? "low" : "high"}
                      transition={{ staggerChildren: 0.035 }}
                    >
                      {choices.map((reason) => (
                        <Chip
                          key={reason}
                          on={reasons.includes(reason)}
                          onClick={() => toggle(reason)}
                          reason={reason}
                        />
                      ))}
                    </motion.div>
                    <textarea
                      aria-label="Anything else?"
                      className="mt-1 block h-20 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[14px] text-slate-900 outline-none placeholder:text-slate-400 focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/50 [@media(pointer:coarse)]:text-base"
                      onChange={(event) => setNote(event.target.value)}
                      placeholder="Anything else? (optional)"
                      value={note}
                    />
                    {submitError && (
                      <p role="alert" className="mt-2 text-xs text-red-700">
                        {submitError}
                      </p>
                    )}
                    <button
                      className="mt-3 h-10 w-full rounded-xl bg-blue-700 font-medium text-[14px] text-white outline-none transition-colors duration-150 hover:bg-blue-800 focus-visible:ring-2 focus-visible:ring-blue-500/50 active:bg-blue-900 disabled:cursor-wait disabled:opacity-60"
                      disabled={isSubmitting}
                      onClick={submitFeedback}
                      type="button"
                    >
                      {isSubmitting ? "Sending..." : "Send feedback"}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {sent && (
            <motion.button
              animate={{ opacity: 1 }}
              className="mx-auto mt-3 block text-[12.5px] text-slate-600 underline-offset-4 outline-none hover:text-blue-800 hover:underline focus-visible:underline"
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              initial={{ opacity: 0 }}
              onClick={reset}
              transition={{ duration: 0.2, delay: 0.3 }}
              type="button"
            >
              Change my answer
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

const CHIP = {
  hidden: { opacity: 0, y: 4, filter: "blur(2px)" },
  shown: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.22, ease: EASE_OUT },
  },
};

function Chip({
  reason,
  on,
  onClick,
}: {
  reason: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <motion.button
      aria-pressed={on}
      className={cn(
        "flex h-8 items-center gap-1 rounded-full border px-3 text-[12.5px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-blue-500/50",
        on
          ? "border-blue-700 bg-blue-700 text-white"
          : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50"
      )}
      layout
      onClick={onClick}
      style={{ borderRadius: 999 }}
      transition={{ layout: { type: "spring", stiffness: 500, damping: 40 } }}
      type="button"
      variants={CHIP}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {on && (
          <motion.span
            animate={{ opacity: 1, scale: 1 }}
            className="-ml-0.5 flex"
            exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.1 } }}
            initial={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
          >
            <Check aria-hidden="true" className="size-3.5" />
          </motion.span>
        )}
      </AnimatePresence>
      <motion.span layout="position">{reason}</motion.span>
    </motion.button>
  );
}

const mouthPath = (bend: number) => `M33 64 Q50 ${64 + bend} 67 64`;
const browPath = (side: -1 | 1, tilt: number) => {
  const outer = side === -1 ? 26 : 74;
  const inner = side === -1 ? 42 : 58;
  return `M${outer} ${30 + tilt * 0.4} L${inner} ${30 - tilt}`;
};

/**
 * One face that bends its mouth, brows and eyes toward the answer, and
 * glances and leans toward the one under the pointer.
 */
function Face({
  level,
  look,
  sent,
}: {
  level: Level;
  look: number;
  sent: boolean;
}) {
  return (
    <motion.div
      animate={sent ? { y: [0, -8, 0] } : { y: 0 }}
      className="size-20"
      transition={
        sent ? { duration: 0.45, times: [0, 0.4, 1], ease: EASE_OUT } : FACE
      }
    >
      <motion.svg
        animate={{ rotate: look * 3 }}
        aria-hidden="true"
        className="size-20"
        initial={false}
        transition={FACE}
        viewBox="0 0 100 100"
      >
        <circle
          cx={50}
          cy={50}
          r={47}
          style={{ fill: level.color, transition: "fill 200ms ease-out" }}
        />
        <motion.g animate={{ x: look * 2.5 }} initial={false} transition={FACE}>
          {([-1, 1] as const).map((side) => (
            <motion.path
              animate={{
                d: browPath(side, level.brow),
                opacity: level.brow ? 1 : 0,
              }}
              fill="none"
              initial={false}
              key={`brow${side}`}
              stroke="white"
              strokeLinecap="round"
              strokeWidth={4}
              transition={FACE}
            />
          ))}
          {[36, 64].map((cx) => (
            <motion.ellipse
              animate={{ ry: level.eye }}
              cx={cx}
              cy={44}
              fill="white"
              initial={false}
              key={cx}
              rx={5}
              transition={FACE}
            />
          ))}
          <motion.path
            animate={{ d: mouthPath(level.mouth) }}
            fill="none"
            initial={false}
            stroke="white"
            strokeLinecap="round"
            strokeWidth={5}
            transition={FACE}
          />
        </motion.g>
      </motion.svg>
    </motion.div>
  );
}

function MiniFace({ bend }: { bend: number }) {
  return (
    <svg
      aria-hidden="true"
      className="relative size-6"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle cx={8.5} cy={9} fill="currentColor" r={1.8} />
      <circle cx={15.5} cy={9} fill="currentColor" r={1.8} />
      <path
        d={`M7 15 Q12 ${15 + bend * 0.35} 17 15`}
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth={2.4}
      />
    </svg>
  );
}
