import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { NeuCard } from './TactileUI';
import { COLORS, RADII, TABULAR_NUMS } from '../theme/tokens';

function buildSmoothPath(coords) {
  if (!coords.length) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

function SegmentedMetricToggle({ options, value, onChange }) {
  return (
    <View style={styles.toggleWrap}>
      {options.map((opt) => {
        const active = value === opt.key;
        return (
          <Pressable
            key={opt.key}
            onPress={() => onChange(opt.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={opt.label}
            style={styles.toggleItem}
          >
            {active ? (
              <LinearGradient
                colors={COLORS.gradient}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.toggleActivePill}
              >
                <Text style={styles.toggleActiveText}>{opt.label}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.toggleInactivePill}>
                <Text style={styles.toggleInactiveText}>{opt.label}</Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

export function WeightProgressionLineChart({
  weeklyPoints = [],
  exerciseName = 'Lift',
  metric = 'topWeight',
  onMetricChange,
}) {
  const safePoints = useMemo(() => {
    if (weeklyPoints.length > 0) return weeklyPoints;
    return ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'].map((w) => ({
      weekLabel: w,
      topWeightKg: 0,
      repsAtTopWeight: 0,
      estimated1RM: 0,
      exerciseVolumeKg: 0,
      weightDeltaKg: 0,
    }));
  }, [weeklyPoints]);

  const latestActiveIdx = useMemo(() => {
    for (let i = safePoints.length - 1; i >= 0; i--) {
      if ((safePoints[i].topWeightKg || 0) > 0) return i;
    }
    return safePoints.length - 1;
  }, [safePoints]);

  const [selectedIdx, setSelectedIdx] = useState(latestActiveIdx);

  useEffect(() => {
    setSelectedIdx(latestActiveIdx);
  }, [latestActiveIdx, exerciseName]);

  const values = safePoints.map((pt) =>
    metric === 'estimated1RM' ? Number(pt.estimated1RM || 0) : Number(pt.topWeightKg || 0)
  );
  const nonZero = values.filter((v) => v > 0);
  const minVal = nonZero.length > 0 ? Math.max(0, Math.min(...nonZero) - 10) : 0;
  const maxVal = nonZero.length > 0 ? Math.max(...nonZero) + 10 : 100;
  const range = Math.max(10, maxVal - minVal);

  const [chartWidth, setChartWidth] = useState(340);
  const svgW = Math.max(280, chartWidth);
  const svgH = 166;
  const padLeft = 24;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 28;
  const plotW = svgW - padLeft - padRight;
  const plotH = svgH - padTop - padBottom;
  const baselineY = padTop + plotH;

  const coords = safePoints.map((pt, idx) => {
    const x =
      safePoints.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (safePoints.length - 1)) * plotW;
    const val = values[idx];
    const ratio = val > 0 ? (val - minVal) / range : 0;
    const y = baselineY - ratio * plotH;
    return { x, y, val, pt };
  });

  const linePath = buildSmoothPath(coords);
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baselineY} L ${coords[0].x.toFixed(1)} ${baselineY} Z`
      : '';

  const activePoint = safePoints[selectedIdx] || safePoints[safePoints.length - 1];

  return (
    <NeuCard variant="navy" style={styles.chartCard}>
      <View style={styles.chartTopRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>{exerciseName}</Text>
          <Text style={styles.chartTitle}>Weekly Weight Progression</Text>
        </View>
      </View>

      <SegmentedMetricToggle
        value={metric}
        onChange={onMetricChange}
        options={[
          { key: 'topWeight', label: 'Top Weight (kg)' },
          { key: 'estimated1RM', label: 'Est. 1RM (kg)' },
        ]}
      />

      <View style={styles.tooltipPill}>
        <Text style={styles.tooltipWeek}>{activePoint?.weekLabel || 'W6'}</Text>
        <Text style={styles.tooltipText}>
          {activePoint?.topWeightKg > 0
            ? `${activePoint.topWeightKg} kg × ${activePoint.repsAtTopWeight} reps · 1RM ${activePoint.estimated1RM} kg`
            : 'No sets logged in this week'}
        </Text>
      </View>

      <View
        style={styles.svgBox}
        onLayout={(e) => {
          const w = Math.round(e.nativeEvent.layout.width);
          if (w > 100 && w !== chartWidth) setChartWidth(w);
        }}
      >
        <Svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`}>
          <Defs>
            <SvgLinearGradient id="lineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#FF3B4E" />
              <Stop offset="100%" stopColor="#FF9A2E" />
            </SvgLinearGradient>
            <SvgLinearGradient id="fillGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#FF3B4E" stopOpacity="0.34" />
              <Stop offset="100%" stopColor="#FF9A2E" stopOpacity="0.02" />
            </SvgLinearGradient>
          </Defs>

          {[0.25, 0.5, 0.75, 1].map((step) => {
            const y = baselineY - step * plotH;
            return (
              <Line
                key={step}
                x1={padLeft}
                y1={y}
                x2={svgW - padRight}
                y2={y}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
                strokeDasharray="4,4"
              />
            );
          })}

          <Line
            x1={padLeft}
            y1={baselineY}
            x2={svgW - padRight}
            y2={baselineY}
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1"
          />

          {areaPath ? <Path d={areaPath} fill="url(#fillGrad)" /> : null}
          {linePath ? (
            <Path
              d={linePath}
              fill="none"
              stroke="url(#lineGrad)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          ) : null}

          {coords.map((c, idx) => {
            const isSelected = idx === selectedIdx;
            return (
              <React.Fragment key={c.pt.weekLabel}>
                <Circle
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 7 : 5}
                  fill={isSelected ? '#FF9A2E' : '#151828'}
                  stroke="#FF3B4E"
                  strokeWidth={isSelected ? 3 : 2.5}
                />
                {c.val > 0 ? (
                  <SvgText
                    x={c.x}
                    y={c.y - 11}
                    fontSize="10"
                    fontWeight="700"
                    fill={isSelected ? '#FF9A2E' : '#F8FAFC'}
                    textAnchor="middle"
                  >
                    {c.val}
                  </SvgText>
                ) : null}
                <SvgText
                  x={c.x}
                  y={svgH - 6}
                  fontSize="10"
                  fontWeight={isSelected ? '800' : '600'}
                  fill={isSelected ? '#FF9A2E' : '#9CA3B8'}
                  textAnchor="middle"
                >
                  {c.pt.weekLabel}
                </SvgText>
              </React.Fragment>
            );
          })}
        </Svg>
        <View style={styles.hitOverlay}>
          {safePoints.map((pt, idx) => (
            <Pressable
              key={pt.weekLabel}
              style={styles.hitColumn}
              onPress={() => setSelectedIdx(idx)}
              accessibilityRole="button"
              accessibilityLabel={`Select ${pt.weekLabel} data point`}
            />
          ))}
        </View>
      </View>

      <View style={styles.weekSelectorRow}>
        {safePoints.map((pt, idx) => {
          const isSelected = idx === selectedIdx;
          return (
            <Pressable
              key={pt.weekLabel}
              onPress={() => setSelectedIdx(idx)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`Select ${pt.weekLabel}`}
              style={[
                styles.weekChip,
                isSelected && styles.weekChipActive,
              ]}
            >
              <Text
                style={[
                  styles.weekChipText,
                  isSelected && styles.weekChipTextActive,
                ]}
              >
                {pt.weekLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </NeuCard>
  );
}

export function VolumeBarChart({
  weeklyVolume = [],
  metric = 'tonnage',
  onMetricChange,
  selectedWeekIndex,
  onSelectWeek,
}) {
  const safeWeeks = useMemo(() => {
    if (weeklyVolume.length > 0) return weeklyVolume;
    return ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'].map((w) => ({
      weekLabel: w,
      totalTonnageKg: 0,
      totalSets: 0,
      deltaPercent: 0,
    }));
  }, [weeklyVolume]);

  const activeIdx =
    typeof selectedWeekIndex === 'number' && selectedWeekIndex < safeWeeks.length
      ? selectedWeekIndex
      : safeWeeks.length - 1;

  const values = safeWeeks.map((w) =>
    metric === 'sets' ? Number(w.totalSets || 0) : Math.round(Number(w.totalTonnageKg || 0))
  );
  const maxVal = Math.max(1, ...values);

  const [barChartWidth, setBarChartWidth] = useState(340);
  const svgW = Math.max(280, barChartWidth);
  const svgH = 160;
  const padLeft = 16;
  const padRight = 16;
  const padTop = 24;
  const padBottom = 26;
  const plotW = svgW - padLeft - padRight;
  const plotH = svgH - padTop - padBottom;
  const baselineY = padTop + plotH;
  const colW = plotW / safeWeeks.length;
  const barW = Math.min(34, colW * 0.52);

  return (
    <View style={styles.barWrap}>
      <SegmentedMetricToggle
        value={metric}
        onChange={onMetricChange}
        options={[
          { key: 'tonnage', label: 'Tonnage (kg)' },
          { key: 'sets', label: 'Working Sets' },
        ]}
      />

      <View
        style={styles.svgBox}
        onLayout={(e) => {
          const w = Math.round(e.nativeEvent.layout.width);
          if (w > 100 && w !== barChartWidth) setBarChartWidth(w);
        }}
      >
        <Svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`}>
          <Defs>
            <SvgLinearGradient id="barGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#FF3B4E" />
              <Stop offset="100%" stopColor="#FF9A2E" />
            </SvgLinearGradient>
          </Defs>

          {[0.33, 0.66, 1].map((step) => {
            const y = baselineY - step * plotH;
            return (
              <Line
                key={step}
                x1={padLeft}
                y1={y}
                x2={svgW - padRight}
                y2={y}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
                strokeDasharray="4,4"
              />
            );
          })}

          {safeWeeks.map((wk, idx) => {
            const val = values[idx];
            const barH = val > 0 ? Math.max(10, (val / maxVal) * plotH) : 6;
            const centerX = padLeft + colW * idx + colW / 2;
            const x = centerX - barW / 2;
            const y = baselineY - barH;
            const isSelected = idx === activeIdx;

            return (
              <React.Fragment key={wk.weekLabel}>
                <Rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={8}
                  fill={isSelected ? 'url(#barGrad)' : '#2A3048'}
                />
                <SvgText
                  x={centerX}
                  y={y - 7}
                  fontSize="10"
                  fontWeight="700"
                  fill={isSelected ? '#FF9A2E' : '#9CA3B8'}
                  textAnchor="middle"
                >
                  {val}
                </SvgText>
                <SvgText
                  x={centerX}
                  y={svgH - 6}
                  fontSize="10"
                  fontWeight={isSelected ? '800' : '600'}
                  fill={isSelected ? '#F8FAFC' : '#9CA3B8'}
                  textAnchor="middle"
                >
                  {wk.weekLabel}
                </SvgText>
              </React.Fragment>
            );
          })}
        </Svg>
        <View style={styles.hitOverlay}>
          {safeWeeks.map((wk, idx) => (
            <Pressable
              key={wk.weekLabel}
              style={styles.hitColumn}
              onPress={() => onSelectWeek && onSelectWeek(idx)}
              accessibilityRole="button"
              accessibilityLabel={`Select ${wk.weekLabel} bar`}
            />
          ))}
        </View>
      </View>

      <View style={styles.weekSelectorRow}>
        {safeWeeks.map((wk, idx) => {
          const isSelected = idx === activeIdx;
          return (
            <Pressable
              key={wk.weekLabel}
              onPress={() => onSelectWeek && onSelectWeek(idx)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`Select ${wk.weekLabel}`}
              style={[
                styles.weekChip,
                isSelected && styles.weekChipActive,
              ]}
            >
              <Text
                style={[
                  styles.weekChipText,
                  isSelected && styles.weekChipTextActive,
                ]}
              >
                {wk.weekLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chartCard: {
    gap: 12,
  },
  barWrap: {
    gap: 12,
  },
  chartTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.amber,
  },
  chartTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textOnNavy,
    marginTop: 2,
  },
  toggleWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.navySecondary,
    borderRadius: RADII.pill,
    padding: 4,
    gap: 4,
  },
  toggleItem: {
    flex: 1,
    minWidth: 48,
    minHeight: 48,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  toggleActivePill: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  toggleInactivePill: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  toggleActiveText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textOnNavy,
    textAlign: 'center',
  },
  toggleInactiveText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMutedOnNavy,
    textAlign: 'center',
  },
  tooltipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.navySecondary,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: COLORS.navyDashed,
  },
  tooltipWeek: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.coral,
    ...TABULAR_NUMS,
  },
  tooltipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textOnNavy,
    flex: 1,
    ...TABULAR_NUMS,
  },
  svgBox: {
    width: '100%',
    alignItems: 'center',
    position: 'relative',
  },
  hitOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
  },
  hitColumn: {
    flex: 1,
    height: '100%',
  },
  weekSelectorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  weekChip: {
    flex: 1,
    minWidth: 44,
    minHeight: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.navySecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  weekChipActive: {
    borderWidth: 1,
    borderColor: COLORS.coral,
  },
  weekChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMutedOnNavy,
    ...TABULAR_NUMS,
  },
  weekChipTextActive: {
    color: COLORS.amber,
  },
});
