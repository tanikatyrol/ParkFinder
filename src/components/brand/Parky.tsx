"use client";

import { useId } from "react";

/**
 * Parky, ParkFinder's mascot: a little bubble car with a location pin on the
 * roof. One drawing in eight moods, so he's the same character everywhere.
 * Animations live in globals.css and stop with "reduce motion".
 */
export type Mood = "welcome" | "search" | "guide" | "happy" | "sleepy" | "loading" | "confused" | "excited";

// Parky is a drawing, so his navy and pale blue stay the same in the dark.
const NAVY = "#142d4e";
const DEEP = `color-mix(in srgb, var(--color-blue) 74%, ${NAVY})`;
const SKY = "color-mix(in srgb, var(--color-blue) 64%, var(--color-white))";
const PALE = "#eaf2ff";
const WHITE = "var(--color-white)";
const PINK = "color-mix(in srgb, var(--color-error) 55%, var(--color-white))";

const MOTION: Record<Mood, string> = {
  welcome: "pk-float",
  search: "pk-float",
  guide: "pk-float",
  happy: "pk-bounce",
  sleepy: "pk-doze",
  loading: "pk-drive",
  confused: "pk-tilt",
  excited: "pk-bounce",
};

/** A stubby arm from the side of the car, ending in a mitten. */
function Arm({ d, hand, className, origin }: { d: string; hand: [number, number]; className?: string; origin?: string }) {
  return (
    <g className={className} style={origin ? { transformOrigin: origin } : undefined}>
      <path d={d} fill="none" strokeWidth={13} strokeLinecap="round" style={{ stroke: DEEP }} />
      <circle cx={hand[0]} cy={hand[1]} r={10.5} strokeWidth={3.5} style={{ fill: PALE, stroke: DEEP }} />
    </g>
  );
}

const ARMS: Record<Mood, React.ReactNode> = {
  welcome: (
    <>
      <Arm d="M34 126 Q 18 138 19 153" hand={[19, 156]} />
      <Arm className="pk-wave" d="M166 126 Q 188 116 187 92" hand={[187, 87]} />
    </>
  ),
  search: <Arm d="M34 126 Q 18 138 19 153" hand={[19, 156]} />,
  guide: (
    <>
      <Arm d="M34 126 Q 18 138 19 153" hand={[19, 156]} />
      <Arm className="pk-point" d="M166 128 Q 180 128 190 122" hand={[194, 119]} />
    </>
  ),
  happy: (
    <>
      <Arm d="M34 122 Q 12 112 13 90" hand={[13, 86]} />
      <Arm d="M166 122 Q 188 112 187 90" hand={[187, 86]} />
    </>
  ),
  sleepy: (
    <>
      <Arm d="M34 136 Q 22 148 26 160" hand={[27, 162]} />
      <Arm d="M166 136 Q 178 148 174 160" hand={[173, 162]} />
    </>
  ),
  loading: (
    <>
      <Arm d="M36 130 Q 16 132 14 142" hand={[14, 145]} />
      <Arm d="M164 130 Q 184 132 186 142" hand={[186, 145]} />
    </>
  ),
  confused: (
    <>
      <Arm d="M34 130 Q 14 132 12 114" hand={[12, 110]} />
      <Arm d="M166 130 Q 186 132 188 114" hand={[188, 110]} />
    </>
  ),
  excited: (
    <>
      <Arm className="pk-wave" origin="34px 122px" d="M34 122 Q 10 108 16 82" hand={[17, 78]} />
      <Arm className="pk-wave" origin="166px 122px" d="M166 122 Q 190 108 184 82" hand={[183, 78]} />
    </>
  ),
};

function Eye({ cx, dx = 0, ry = 12.5, sparkle }: { cx: number; dx?: number; ry?: number; sparkle?: boolean }) {
  return (
    <g className="pk-blink">
      <ellipse cx={cx} cy={83} rx={10.5} ry={ry} style={{ fill: NAVY }} />
      <circle cx={cx - 3.2 + dx} cy={78} r={sparkle ? 4.8 : 4} style={{ fill: WHITE }} />
      <circle cx={cx + 3.6 + dx} cy={88} r={sparkle ? 2.6 : 1.8} style={{ fill: WHITE }} />
    </g>
  );
}

function Face({ mood }: { mood: Mood }) {
  const line = { stroke: NAVY, fill: "none" } as const;
  const eyes =
    mood === "happy" ? (
      <g strokeWidth={4.5} strokeLinecap="round">
        <path d="M71 87 Q81 73 91 87" style={line} />
        <path d="M109 87 Q119 73 129 87" style={line} />
      </g>
    ) : mood === "sleepy" ? (
      <g strokeWidth={4} strokeLinecap="round">
        <path d="M71 83 Q81 92 91 83" style={line} />
        <path d="M109 83 Q119 92 129 83" style={line} />
      </g>
    ) : mood === "search" || mood === "guide" ? (
      <>
        <Eye cx={83} dx={3} />
        <Eye cx={121} dx={3} />
      </>
    ) : mood === "confused" ? (
      <>
        <Eye cx={81} />
        <Eye cx={119} ry={9} />
      </>
    ) : (
      <>
        <Eye cx={81} sparkle={mood === "excited"} />
        <Eye cx={119} sparkle={mood === "excited"} />
      </>
    );

  const brows: Partial<Record<Mood, [string, string]>> = {
    welcome: ["M72 65 Q80 60 89 64", "M111 64 Q120 60 128 65"],
    search: ["M74 63 Q82 58 91 62", "M113 62 Q122 58 130 63"],
    guide: ["M74 66 Q82 62 91 64", "M113 62 Q122 60 130 65"],
    loading: ["M73 66 L90 68", "M110 68 L127 66"],
    confused: ["M70 63 Q79 55 90 60", "M110 68 L128 66"],
    excited: ["M72 62 Q80 56 89 61", "M111 61 Q120 56 128 62"],
  };

  const mouth =
    mood === "welcome" || mood === "happy" || mood === "excited" ? (
      <>
        <path d="M87 99 Q100 101 113 99 Q111 112 100 112 Q89 112 87 99Z" style={{ fill: NAVY }} />
        <path d="M93 109 Q100 104 107 109 Q104 112 100 112 Q96 112 93 109Z" style={{ fill: PINK }} />
      </>
    ) : mood === "search" ? (
      <circle cx={102} cy={104} r={4} style={{ fill: NAVY }} />
    ) : mood === "sleepy" ? (
      <ellipse cx={100} cy={103} rx={4} ry={3} style={{ fill: NAVY }} />
    ) : mood === "confused" ? (
      <path d="M88 105 q6 -5 12 0 t12 0" strokeWidth={3.5} strokeLinecap="round" style={line} />
    ) : (
      <path d="M90 101 Q100 111 110 101" strokeWidth={3.8} strokeLinecap="round" style={line} />
    );

  return (
    <>
      {eyes}
      {brows[mood]?.map((d) => <path key={d} d={d} strokeWidth={3.2} strokeLinecap="round" style={line} />)}
      <ellipse cx={66} cy={99} rx={6.5} ry={4} style={{ fill: PINK }} opacity={0.65} />
      <ellipse cx={134} cy={99} rx={6.5} ry={4} style={{ fill: PINK }} opacity={0.65} />
      {mouth}
    </>
  );
}

const sparkle = (x: number, y: number, size: number) =>
  `M${x} ${y - size} Q${x} ${y} ${x + size} ${y} Q${x} ${y} ${x} ${y + size} Q${x} ${y} ${x - size} ${y} Q${x} ${y} ${x} ${y - size}Z`;

const delay = (seconds: number) => ({ "--d": `${seconds}s` }) as React.CSSProperties;

/** The magnifying glass, held in front of the car. */
function Magnifier() {
  return (
    <g>
      <path d="M173 126 L179 152" strokeWidth={8} strokeLinecap="round" style={{ stroke: NAVY }} />
      <circle cx={168} cy={108} r={19} strokeWidth={6} style={{ stroke: NAVY, fill: PALE }} fillOpacity={0.55} />
      <path d="M158 102q4-8 12-8" fill="none" strokeWidth={3.5} strokeLinecap="round" style={{ stroke: WHITE }} />
      <path d="M166 130Q168 148 176 152" fill="none" strokeWidth={13} strokeLinecap="round" style={{ stroke: DEEP }} />
      <circle cx={178} cy={153} r={10.5} strokeWidth={3.5} style={{ fill: PALE, stroke: DEEP }} />
    </g>
  );
}

/** Things around Parky that tell the story of the mood. */
function Around({ mood }: { mood: Mood }) {
  switch (mood) {
    case "welcome":
      return (
        <g fill="none" strokeWidth={3.5} strokeLinecap="round" style={{ stroke: SKY }}>
          <path d="M197 68 q9 7 10 18" className="pk-twinkle" />
          <path d="M184 62 q4 -1 8 1" className="pk-twinkle" style={{ ...delay(0.4), stroke: SKY }} />
        </g>
      );
    case "guide":
      return (
        <g fill="none" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--color-blue)" }}>
          {[0, 1].map((i) => (
            <path key={i} d={`M${188 + i * 11} 88 l8 9 l-8 9`} className="pk-twinkle" style={{ ...delay(i * 0.3), stroke: "var(--color-blue)" }} />
          ))}
        </g>
      );
    case "happy":
      return (
        <g style={{ fill: "var(--color-blue)" }}>
          <path d={sparkle(24, 46, 10)} className="pk-twinkle" />
          <path d={sparkle(178, 38, 12)} className="pk-twinkle" style={delay(0.5)} />
          <path d={sparkle(196, 130, 7)} className="pk-twinkle" style={delay(0.9)} />
        </g>
      );
    case "sleepy":
      return (
        <g fill="none" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--color-blue)" }}>
          <path d="M148 40 h11 l-11 12 h11" className="pk-zzz" style={{ stroke: "var(--color-blue)" }} />
          <path d="M166 22 h9 l-9 10 h9" className="pk-zzz" style={{ ...delay(1), stroke: "var(--color-blue)" }} />
          <path d="M182 8 h7 l-7 8 h7" className="pk-zzz" style={{ ...delay(2), stroke: "var(--color-blue)" }} />
        </g>
      );
    case "confused":
      return (
        <g className="pk-twinkle">
          <path d="M160 30 q0 -12 12 -12 q12 0 12 11 q0 7 -7 10 q-5 3 -5 9" fill="none" strokeWidth={6} strokeLinecap="round" style={{ stroke: "var(--color-warning)" }} />
          <circle cx={172} cy={60} r={4} style={{ fill: "var(--color-warning)" }} />
        </g>
      );
    case "excited":
      return (
        <g>
          {[
            [20, 30, "var(--color-blue)", 0],
            [44, 10, "var(--color-warning)", 0.6],
            [160, 8, "var(--color-blue)", 0.3],
            [186, 34, "var(--color-warning)", 0.9],
            [200, 116, SKY, 0.45],
            [0, 122, SKY, 1.2],
            [62, 4, SKY, 1.4],
            [140, 22, NAVY, 1.1],
          ].map(([x, y, colour, wait]) => (
            <rect key={`${x}-${y}`} x={x as number} y={y as number} width={7} height={11} rx={2} className="pk-confetti" style={{ ...delay(wait as number), fill: colour as string }} />
          ))}
        </g>
      );
    default:
      return null;
  }
}

/** Road and speed lines for the driving pose. They sit behind the car. */
function Road({ clip }: { clip: string }) {
  return (
    <>
      <g strokeWidth={4} strokeLinecap="round" style={{ stroke: SKY }}>
        {[
          [-8, 104, 0],
          [-12, 122, 0.25],
          [-6, 168, 0.5],
          [196, 108, 0.15],
          [200, 170, 0.4],
        ].map(([x, y, wait]) => (
          <path key={`${x}-${y}`} d={`M${x} ${y} h16`} className="pk-speed" style={{ ...delay(wait), stroke: SKY }} />
        ))}
      </g>
      <clipPath id={clip}>
        <rect x={4} y={186} width={192} height={10} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <path className="pk-road" d="M0 191 H260" strokeWidth={4} strokeDasharray="20 16" strokeLinecap="round" style={{ stroke: "var(--color-field)" }} />
      </g>
    </>
  );
}

export function Parky({
  mood,
  className = "size-32",
  still = false,
}: {
  mood: Mood;
  className?: string;
  /** No looping movement: for icons and tiny sizes. */
  still?: boolean;
}) {
  const id = useId().replace(/[^\w-]/g, "");
  const body = `pk-body-${id}`;
  const glass = `pk-glass-${id}`;
  const road = `pk-road-${id}`;

  return (
    <svg
      viewBox="-12 -12 224 208"
      className={`${still ? "pk-still" : ""} ${className}`}
      aria-hidden
      focusable="false"
      data-mood={mood}
    >
      <defs>
        <linearGradient id={body} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: SKY }} />
          <stop offset="0.55" style={{ stopColor: "var(--color-blue)" }} />
          <stop offset="1" style={{ stopColor: DEEP }} />
        </linearGradient>
        <linearGradient id={glass} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: WHITE }} />
          <stop offset="1" style={{ stopColor: PALE }} />
        </linearGradient>
      </defs>

      <ellipse cx={100} cy={188} rx={66} ry={6} className={mood === "happy" || mood === "excited" ? "" : "pk-shadow"} style={{ fill: NAVY }} opacity={0.12} />
      {mood === "loading" && <Road clip={road} />}

      <g className={MOTION[mood]}>
        {ARMS[mood]}

        {/* Tyres peeking out underneath. */}
        <rect x={44} y={160} width={28} height={24} rx={10} style={{ fill: NAVY }} />
        <rect x={128} y={160} width={28} height={24} rx={10} style={{ fill: NAVY }} />

        {/* The pin on the roof. */}
        <rect x={98} y={36} width={4} height={12} style={{ fill: NAVY }} />
        <path d="M100 40 C96 34 87 29 87 20 C87 12.8 92.8 7 100 7 C107.2 7 113 12.8 113 20 C113 29 104 34 100 40Z" strokeWidth={3} style={{ fill: NAVY, stroke: PALE }} />
        <path d="M95 13h6.2a6 6 0 0 1 0 12H99v5h-4z M99 17v4h2a2 2 0 0 0 0-4z" fillRule="evenodd" style={{ fill: WHITE }} />

        {/* Mirrors, like little ears. */}
        <ellipse cx={33} cy={101} rx={11} ry={8.5} style={{ fill: DEEP }} />
        <ellipse cx={167} cy={101} rx={11} ry={8.5} style={{ fill: DEEP }} />

        {/* Body, with a soft shine and a shaded skirt. */}
        <path
          d="M100 44C134 44 150 62 157 90L160 100C170 106 172 116 172 128V150C172 164 162 172 148 172H52C38 172 28 164 28 150V128C28 116 30 106 40 100L43 90C50 62 66 44 100 44Z"
          fill={`url(#${body})`}
        />
        <path d="M30 150C30 164 40 172 52 172H148C160 172 170 164 170 150C160 161 134 165 100 165C66 165 40 161 30 150Z" style={{ fill: NAVY }} opacity={0.2} />
        <ellipse cx={55} cy={66} rx={5.5} ry={13} transform="rotate(38 55 66)" style={{ fill: WHITE }} opacity={0.45} />
        <path d="M46 121C74 115 126 115 154 121" fill="none" strokeWidth={3} strokeLinecap="round" style={{ stroke: WHITE }} opacity={0.3} />

        {/* The windscreen is Parky's face. */}
        <path d="M100 55C128 55 141 71 147 95C150 106 145 116 134 116H66C55 116 50 106 53 95C59 71 72 55 100 55Z" fill={`url(#${glass})`} />
        <Face mood={mood} />

        {/* Headlights and number plate. */}
        {[53, 147].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy={139} r={11} strokeWidth={3} style={{ fill: PALE, stroke: WHITE }} />
            <circle cx={cx - 3} cy={136} r={3.5} style={{ fill: WHITE }} />
          </g>
        ))}
        <rect x={78} y={134} width={44} height={17} rx={5} style={{ fill: WHITE }} />
        <text x={100} y={146} textAnchor="middle" fontSize={9.5} fontWeight={800} letterSpacing={1} style={{ fill: NAVY }}>
          PARKY
        </text>
        {mood === "search" && <Magnifier />}
      </g>

      <Around mood={mood} />
    </svg>
  );
}
