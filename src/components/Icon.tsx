import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'bookmark'
  | 'bookmarkFilled'
  | 'star'
  | 'starFilled'
  | 'filter'
  | 'chevronDown'
  | 'account'
  | 'search'
  | 'edit'
  | 'delete'
  | 'study'
  | 'home'
  | 'swap'
  | 'join'
  | 'exit'
  | 'upload'
  | 'list'
  | 'classes'
  | 'admin'
  | 'back'
  | 'inquiry';

const SHAPES: Record<IconName, ReactNode> = {
  bookmark: <Path d="M6 3h12v18l-6-4-6 4z" />,
  bookmarkFilled: <Path fill="currentColor" d="M6 3h12v18l-6-4-6 4z" />,
  star: <Path d="m12 3 2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6-4.4-4.2 6-.9z" />,
  starFilled: <Path fill="currentColor" d="m12 3 2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6-4.4-4.2 6-.9z" />,
  filter: <Path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6" />,
  chevronDown: <Path d="m7 10 5 5 5-5" />,
  back: <Path d="m15 5-7 7 7 7" />,
  // 문의하기: 말풍선 안에 물음표
  inquiry: (
    <>
      <Path d="M5 4.5h14A1.5 1.5 0 0 1 20.5 6v9a1.5 1.5 0 0 1-1.5 1.5h-7.5L7 20v-3.5H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5z" />
      <Path d="M10 8.8a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9v.4M12 14h.01" />
    </>
  ),
  account: (
    <>
      <Circle cx={12} cy={8} r={3} />
      <Path d="M5 20a7 7 0 0 1 14 0" />
    </>
  ),
  search: (
    <>
      <Circle cx={11} cy={11} r={6.5} />
      <Path d="m16 16 4 4" />
    </>
  ),
  edit: <Path d="m4 20 4.2-1 10-10a2.1 2.1 0 0 0-3-3l-10 10zM14 7l3 3" />,
  delete: <Path d="M4 7h16M9 4h6M7 7l1 13h8l1-13M10 11v5M14 11v5" />,
  study: (
    <>
      <Rect x={4} y={4} width={16} height={16} rx={3} />
      <Path d="M8 11h8M8 15h5" />
    </>
  ),
  home: <Path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />,
  swap: <Path d="M4 8h15l-3.5-3.5M20 16H5l3.5 3.5" />,
  join: (
    <>
      <Circle cx={12} cy={12} r={8.5} />
      <Path d="M12 8.5v7M8.5 12h7" />
    </>
  ),
  exit: <Path d="M13 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H13M10 12h10M16.5 8.5 20 12l-3.5 3.5" />,
  upload: <Path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14" />,
  list: <Path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  classes: (
    <>
      <Circle cx={9} cy={8} r={3} />
      <Path d="M3.5 19.5a5.5 5.5 0 0 1 11 0M15.5 5.2a3 3 0 0 1 0 5.6M17 14.2a5.5 5.5 0 0 1 3.5 5.3" />
    </>
  ),
  // 관리자 모드: 컴퓨터 화면
  admin: (
    <>
      <Rect x={3} y={4} width={18} height={12} rx={2} />
      <Path d="M8 20h8M12 16v4" />
    </>
  ),
};

type Props = { name: IconName; size?: number; color: string };

export function Icon({ name, size = 24, color }: Props) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      color={color}
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {SHAPES[name]}
    </Svg>
  );
}
