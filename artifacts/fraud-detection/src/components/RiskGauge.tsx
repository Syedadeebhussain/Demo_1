interface RiskGaugeProps {
  score: number;
  level: "safe" | "warning" | "critical";
  size?: number;
}

const LEVEL_COLORS = {
  safe: "#16a34a",
  warning: "#d97706",
  critical: "#dc2626",
};

const LEVEL_LABELS = {
  safe: "SAFE",
  warning: "WARNING",
  critical: "CRITICAL",
};

export function RiskGauge({ score, level, size = 120 }: RiskGaugeProps) {
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (score / 100) * circumference;
  const color = LEVEL_COLORS[level];

  return (
    <div className="flex flex-col items-center gap-2">
      <svg width={size} height={size} viewBox="0 0 100 100">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="hsl(214 13% 88%)"
          strokeWidth="8"
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 50 50)"
          style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(0.4, 0, 0.2, 1)" }}
        />
        <text x="50" y="46" textAnchor="middle" fontSize="22" fontWeight="700" fill={color}>
          {score}
        </text>
        <text x="50" y="60" textAnchor="middle" fontSize="8" fill="hsl(215 16% 47%)" fontWeight="500">
          RISK SCORE
        </text>
      </svg>
      <span
        className="text-xs font-semibold tracking-widest px-3 py-1 rounded-full"
        style={{ color, backgroundColor: color + "15" }}
      >
        {LEVEL_LABELS[level]}
      </span>
    </div>
  );
}
