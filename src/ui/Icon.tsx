import React from 'react';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
export type IconName = 'lock' | 'check' | 'medal' | 'alert' | 'dot' | 'clock' | 'arrow' | 'star';
/** Small vector icons used in chrome instead of emoji. */
export function Icon({ name, size = 16, color = '#14213D' }: { name: IconName; size?: number; color?: string }) {
  return (<Svg width={size} height={size} viewBox="0 0 24 24">
    {name === 'lock' ? <><Rect x={5} y={11} width={14} height={10} rx={2} fill={color} /><Path d="M8 11V8a4 4 0 0 1 8 0v3" stroke={color} strokeWidth={2.2} fill="none" /></> : null}
    {name === 'check' ? <Path d="M4 12.5l5 5L20 6.5" stroke={color} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
    {name === 'medal' ? <><Path d="M8 2h3l1 6-3 1zM16 2h-3l-1 6 3 1z" fill={color} /><Circle cx={12} cy={15} r={6} fill={color} /><Circle cx={12} cy={15} r={3} fill="#FFFDF7" /></> : null}
    {name === 'alert' ? <><Path d="M12 3L2 21h20z" fill={color} /><Rect x={11} y={9} width={2} height={6} fill="#B03A2E" /><Rect x={11} y={17} width={2} height={2} fill="#B03A2E" /></> : null}
    {name === 'dot' ? <Circle cx={12} cy={12} r={5} stroke={color} strokeWidth={2.5} fill="none" /> : null}
    {name === 'clock' ? <><Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={2.2} fill="none" /><Path d="M12 7v5l3 3" stroke={color} strokeWidth={2.2} fill="none" strokeLinecap="round" /></> : null}
    {name === 'arrow' ? <Path d="M5 12h13M13 6l6 6-6 6" stroke={color} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
    {name === 'star' ? <Path d="M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8 5.7 21.5l1.6-7.2L2 9.6 9 9z" fill={color} /> : null}
  </Svg>);
}
