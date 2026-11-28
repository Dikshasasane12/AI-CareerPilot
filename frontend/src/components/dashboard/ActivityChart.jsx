import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { weeklyActivity } from "../../data/sampleData";

export default function ActivityChart() {
  return (
    <div className="chart-wrap" role="img" aria-label="Weekly preparation activity chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={weeklyActivity} margin={{ top: 10, right: 4, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="activityBlue" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4169E1" stopOpacity={0.17} />
              <stop offset="100%" stopColor="#4169E1" stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id="activityMint" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#48A88A" stopOpacity={0.15} />
              <stop offset="100%" stopColor="#48A88A" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
          <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--text-muted)", fontSize: 12 }} dy={10} />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
          <Tooltip
            contentStyle={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: 10,
              color: "var(--text)",
              boxShadow: "var(--shadow-soft)",
            }}
            labelStyle={{ color: "var(--text-muted)" }}
          />
          <Area type="monotone" dataKey="analysis" name="Job analysis" stroke="#4169E1" strokeWidth={2.2} fill="url(#activityBlue)" />
          <Area type="monotone" dataKey="practice" name="Interview practice" stroke="#48A88A" strokeWidth={2.2} fill="url(#activityMint)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
