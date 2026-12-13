import { View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import { Muted, Row } from '@/components/Controls';
import { dayLabel } from '@/domain/calendar';
import { type DailyFocus, focusLabel } from '@/domain/progress';
import { useAppearance } from '@/theme/Appearance';

export function FocusChart({ days }: { days: DailyFocus[] }) {
  const { colors } = useAppearance();
  const chartWidth = 320;
  const axis = 114;
  const max = Math.max(60, ...days.map(item => item.seconds));
  const slot = chartWidth / days.length;
  const barWidth = slot * 0.65;

  return (
    <View>
      <Svg
        accessible accessibilityRole="image" accessibilityLabel={days.map(item =>
          `${dayLabel(item.study_date, { month: 'short', day: 'numeric' })}: ${focusLabel(item.seconds)}`,
        ).join(', ')}
        width="100%" height={128} viewBox={`0 0 ${chartWidth} 128`} preserveAspectRatio="none"
      >
        <Line x1={0} x2={chartWidth} y1={axis} y2={axis} stroke={colors.line} />
        <Line x1={0} x2={chartWidth} y1={axis / 2} y2={axis / 2} stroke={colors.line} strokeDasharray="4 4" />
        {days.map((item, index) => {
          const height = item.seconds ? Math.max(2, item.seconds / max * 106) : 0;
          return <Rect key={item.study_date} x={slot * index + (slot - barWidth) / 2} y={axis - height}
            width={barWidth} height={height} rx={Math.min(5, barWidth / 3)} fill={colors.accent} />;
        })}
      </Svg>
      <Row>
        <View style={{ flex: 1 }}><Muted>{dayLabel(days[0].study_date, { month: 'short', day: 'numeric' })}</Muted></View>
        <Muted>{dayLabel(days[days.length - 1].study_date, { month: 'short', day: 'numeric' })}</Muted>
      </Row>
    </View>
  );
}
