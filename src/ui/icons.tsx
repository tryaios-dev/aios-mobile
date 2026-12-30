// The app's own icons: simple 2 dp strokes on a 24-unit grid, rounded ends, one colour from
// props. Decorative by themselves: the button that holds one carries the accessible label.

import { memo } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from './theme';

export type IconName =
  | 'menu'
  | 'compose'
  | 'send'
  | 'stop'
  | 'copy'
  | 'check'
  | 'search'
  | 'settings'
  | 'chevronLeft'
  | 'chevronRight'
  | 'chevronDown'
  | 'folder'
  | 'chat'
  | 'lock'
  | 'link'
  | 'wifi'
  | 'close'
  | 'book'
  | 'retry'
  | 'alert'
  | 'phone'
  | 'shield'
  | 'plus'
  | 'home';

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export const Icon = memo(function Icon({ name, size = 24, color = colors.ink, strokeWidth = 2 }: IconProps) {
  const s = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shape(name, s, color)}
    </Svg>
  );
});

type Stroke = {
  stroke: string;
  strokeWidth: number;
  strokeLinecap: 'round';
  strokeLinejoin: 'round';
  fill: string;
};

function shape(name: IconName, s: Stroke, color: string) {
  switch (name) {
    case 'menu':
      return <Path {...s} d="M4 7h16M4 12h16M4 17h10" />;
    case 'compose':
      return (
        <>
          <Path {...s} d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6" />
          <Path {...s} d="M17.5 3.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z" />
        </>
      );
    case 'send':
      return <Path {...s} d="M12 19V5M6 11l6-6 6 6" />;
    case 'stop':
      return <Rect x={7} y={7} width={10} height={10} rx={2} fill={color} />;
    case 'copy':
      return (
        <>
          <Rect {...s} x={8} y={8} width={12} height={12} rx={2.5} />
          <Path {...s} d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
        </>
      );
    case 'check':
      return <Path {...s} d="M5 12.5l4.5 4.5L19 7.5" />;
    case 'search':
      return (
        <>
          <Circle {...s} cx={11} cy={11} r={6.5} />
          <Path {...s} d="M20 20l-4.2-4.2" />
        </>
      );
    case 'settings':
      return (
        <>
          <Circle {...s} cx={12} cy={12} r={3} />
          <Path
            {...s}
            d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"
          />
        </>
      );
    case 'chevronLeft':
      return <Path {...s} d="M15 5l-7 7 7 7" />;
    case 'chevronRight':
      return <Path {...s} d="M9 5l7 7-7 7" />;
    case 'chevronDown':
      return <Path {...s} d="M5 9l7 7 7-7" />;
    case 'home':
      return <Path {...s} d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-6h-6v6H5.5A1.5 1.5 0 0 1 4 19z" />;
    case 'folder':
      return <Path {...s} d="M3.5 7.5A2 2 0 0 1 5.5 5.5h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />;
    case 'chat':
      return <Path {...s} d="M20 12a7.5 7.5 0 0 1-11 6.6L4.5 20l1.3-4A7.5 7.5 0 1 1 20 12z" />;
    case 'lock':
      return (
        <>
          <Rect {...s} x={5} y={11} width={14} height={9} rx={2} />
          <Path {...s} d="M8 11V8a4 4 0 0 1 8 0v3" />
        </>
      );
    case 'link':
      return (
        <>
          <Path {...s} d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
          <Path {...s} d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
        </>
      );
    case 'wifi':
      return (
        <>
          <Path {...s} d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 16a5 5 0 0 1 6.4 0" />
          <Circle cx={12} cy={19.2} r={1.2} fill={color} />
        </>
      );
    case 'close':
      return <Path {...s} d="M6 6l12 12M18 6L6 18" />;
    case 'book':
      return (
        <>
          <Path {...s} d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z" />
          <Path {...s} d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z" />
        </>
      );
    case 'retry':
      return (
        <>
          <Path {...s} d="M4.5 12a7.5 7.5 0 0 1 13-5.1L20 9.5" />
          <Path {...s} d="M20 4.5v5h-5" />
          <Path {...s} d="M19.5 12a7.5 7.5 0 0 1-13 5.1L4 14.5" />
          <Path {...s} d="M4 19.5v-5h5" />
        </>
      );
    case 'alert':
      return (
        <>
          <Circle {...s} cx={12} cy={12} r={8.5} />
          <Path {...s} d="M12 7.5v5.5" />
          <Circle cx={12} cy={16.3} r={1.2} fill={color} />
        </>
      );
    case 'phone':
      return (
        <>
          <Rect {...s} x={6.5} y={2.5} width={11} height={19} rx={2.5} />
          <Path {...s} d="M10.5 18.5h3" />
        </>
      );
    case 'shield':
      return <Path {...s} d="M12 3l7.5 3v5.5c0 4.5-3.2 8.2-7.5 9.5-4.3-1.3-7.5-5-7.5-9.5V6z" />;
    case 'plus':
      return <Path {...s} d="M12 5v14M5 12h14" />;
  }
}
