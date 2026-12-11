import { useId } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TooltipProps } from 'recharts';
import type { RevenuePoint } from '@/types';
import { formatCompactCurrency, formatCurrency } from '@/lib/format';

export interface LineChartProps {
  data: RevenuePoint[];
  comparing: boolean;
  /** Mốc thời gian để chọn nhãn trục hoành gọn hơn khi nhiều điểm. */
  dense?: boolean;
  /** Cho đường trượt sang số liệu mới khi đổi kỳ (tắt khi máy bật giảm chuyển động). */
  animate?: boolean;
  /** Giãn hết chiều cao khung cha (khung cạnh bên cao hơn thì biểu đồ cao theo, không để khoảng trắng). */
  fill?: boolean;
  /** Chỉ vẽ "kỳ này" tới điểm này (xem Hôm nay: các giờ chưa tới không vẽ về 0). */
  lastIndex?: number;
  /** Điểm được ghi nhãn ngay trên biểu đồ (vd. "19h · 4,46 tr"). */
  marker?: { index: number; text: string } | null;
}

interface ChartTooltipProps extends TooltipProps<number, string> {
  comparing: boolean;
}

function ChartTooltip({ active, payload, label, comparing }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  const current = payload.find((p) => p.dataKey === 'current');
  const previous = payload.find((p) => p.dataKey === 'previous');

  return (
    <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2 shadow-overlay">
      <p className="mb-1 font-mono text-[12px] font-medium text-[var(--text-muted)]">{label}</p>
      <p className="flex items-baseline gap-2 text-[12.5px]">
        <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--chart-line)]" aria-hidden />
        <span className="text-[var(--text-secondary)]">Kỳ này</span>
        <span className="ml-auto font-mono font-semibold tabular-nums text-[var(--text-primary)]">
          {current?.value == null ? 'Chưa tới giờ' : formatCurrency(Number(current.value))}
        </span>
      </p>
      {comparing ? (
        <p className="mt-1 flex items-baseline gap-2 text-[12.5px]">
          <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--chart-line-previous)]" aria-hidden />
          <span className="text-[var(--text-secondary)]">Kỳ trước</span>
          <span className="ml-auto font-mono font-semibold tabular-nums text-[var(--text-muted)]">
            {formatCurrency(Number(previous?.value ?? 0))}
          </span>
        </p>
      ) : null}
    </div>
  );
}

export function LineChart({ data, comparing, dense = false, animate = false, fill = false, lastIndex, marker }: LineChartProps) {
  const gradientId = `revenue-fill-${useId().replace(/[:]/g, '')}`;
  const tickInterval = data.length > 8 ? Math.ceil(data.length / 6) : 0;
  const rows = lastIndex === undefined ? data : data.map((p, i) => (i > lastIndex ? { ...p, current: null } : p));
  const mark = marker ? data[marker.index] : undefined;

  return (
    <div className={fill ? 'h-full min-h-[248px] w-full min-w-0' : 'h-[248px] w-full min-w-0 sm:h-[292px]'}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 24, right: 12, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-line)" stopOpacity={0.14} />
              <stop offset="100%" stopColor="var(--chart-line)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 4" stroke="var(--chart-grid)" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            interval={tickInterval}
            minTickGap={12}
            tick={{ fill: 'var(--text-muted)', fontSize: dense ? 10 : 11, fontFamily: 'var(--font-mono)' }}
            dy={8}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={58}
            tickFormatter={(value: number) => formatCompactCurrency(value)}
            tick={{ fill: 'var(--text-muted)', fontSize: 12, fontFamily: 'var(--font-mono)' }}
          />
          <Tooltip
            content={<ChartTooltip comparing={comparing} />}
            cursor={{ stroke: 'var(--border-strong)', strokeWidth: 1, strokeDasharray: '3 3' }}
          />
          {comparing ? (
            <Line
              type="linear"
              dataKey="previous"
              name="Kỳ trước"
              stroke="var(--chart-line-previous)"
              strokeWidth={1.6}
              strokeDasharray="5 4"
              dot={false}
              activeDot={{ r: 3, strokeWidth: 0, fill: 'var(--chart-line-previous)' }}
              isAnimationActive={animate}
              animationDuration={450}
            />
          ) : null}
          <Area
            type="linear"
            dataKey="current"
            name="Kỳ này"
            stroke="var(--chart-line)"
            strokeWidth={2.2}
            fill={`url(#${gradientId})`}
            connectNulls={false}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--bg-surface)', fill: 'var(--chart-line)' }}
            isAnimationActive={animate}
            animationDuration={450}
          />
          {mark && marker ? (
            <ReferenceDot
              x={mark.label}
              y={mark.current}
              r={4.5}
              fill="var(--chart-2)"
              stroke="var(--bg-surface)"
              strokeWidth={2}
              ifOverflow="extendDomain"
              label={({ viewBox }: { viewBox?: { x?: number; y?: number } }) => (
                <text
                  x={(viewBox?.x ?? 0) + (marker.index > data.length * 0.7 ? -8 : 8)}
                  y={(viewBox?.y ?? 0) - 10}
                  textAnchor={marker.index > data.length * 0.7 ? 'end' : 'start'}
                  fontSize={12.5}
                  fontWeight={600}
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                  stroke="var(--bg-surface)"
                  strokeWidth={4}
                  paintOrder="stroke"
                >
                  {marker.text}
                </text>
              )}
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
