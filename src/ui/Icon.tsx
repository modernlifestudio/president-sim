import React from 'react';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
export type IconName = 'lock' | 'check' | 'medal' | 'alert' | 'dot' | 'clock' | 'arrow' | 'star' | 'inbox' | 'building' | 'map' | 'paper' | 'grid' | 'back' | 'dice';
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
    {name === 'inbox' ? <><Path d="M3 13l3-8h12l3 8v6H3z" stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" /><Path d="M3 13h5l1 3h6l1-3h5" stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" /></> : null}
    {name === 'building' ? <><Path d="M3 9l9-5 9 5" stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" /><Path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" stroke={color} strokeWidth={2} strokeLinecap="round" /></> : null}
    {name === 'map' ? <><Path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" /><Path d="M9 4v14M15 6v14" stroke={color} strokeWidth={2} /></> : null}
    {name === 'paper' ? <><Rect x={4} y={4} width={16} height={16} rx={2} stroke={color} strokeWidth={2} fill="none" /><Path d="M8 9h8M8 13h8M8 17h5" stroke={color} strokeWidth={2} strokeLinecap="round" /></> : null}
    {name === 'grid' ? <><Rect x={4} y={4} width={6.5} height={6.5} rx={1.5} stroke={color} strokeWidth={2} fill="none" /><Rect x={13.5} y={4} width={6.5} height={6.5} rx={1.5} stroke={color} strokeWidth={2} fill="none" /><Rect x={4} y={13.5} width={6.5} height={6.5} rx={1.5} stroke={color} strokeWidth={2} fill="none" /><Rect x={13.5} y={13.5} width={6.5} height={6.5} rx={1.5} stroke={color} strokeWidth={2} fill="none" /></> : null}
    {name === 'back' ? <Path d="M15 5l-7 7 7 7" stroke={color} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
    {name === 'dice' ? <><Rect x={4} y={4} width={16} height={16} rx={3} stroke={color} strokeWidth={2} fill="none" /><Circle cx={9} cy={9} r={1.5} fill={color} /><Circle cx={15} cy={15} r={1.5} fill={color} /><Circle cx={15} cy={9} r={1.5} fill={color} /><Circle cx={9} cy={15} r={1.5} fill={color} /></> : null}
  </Svg>);
}
