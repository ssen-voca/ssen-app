import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthContext';
import { clearUnread, refreshUnread, useUnread } from '../inquiry/unread';
import { colors, isNarrow } from '../theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

type NavItem = { label: string; icon: IconName; href: '/' | '/study' | '/account' | '/my-voca'; also?: string[] };

const ITEMS: NavItem[] = [
  { label: '홈', icon: 'home', href: '/' },
  { label: '학습', icon: 'study', href: '/study' },
  { label: 'MY VOCA', icon: 'star', href: '/my-voca' },
  { label: '내 정보', icon: 'account', href: '/account', also: ['/login', '/signup', '/profile', '/upload', '/join', '/leave-classroom', '/manage-words', '/manage-classes', '/inquiry'] },
];

export function BottomNav() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const studentId = user?.role === 'STUDENT' ? user.id : null;
  const unread = useUnread();
  // 학생이 로그인하면 새 답변이 있는지 묻는다. 학생이 아니거나 로그아웃하면 점을 끈다.
  useEffect(() => {
    if (studentId === null) {
      clearUnread();
      return;
    }
    void refreshUnread();
    return clearUnread;
  }, [studentId]);
  return (
    <View
      role="navigation"
      accessibilityLabel="주요 메뉴"
      style={[styles.nav, { height: 72 + insets.bottom, paddingBottom: insets.bottom }, isNarrow(width) && styles.navNarrow]}
    >
      {ITEMS.map((item) => {
        const active = pathname === item.href || !!item.also?.includes(pathname);
        const color = active ? colors.accent : '#9aa3af';
        const dot = item.href === '/account' && unread > 0;
        return (
          <Pressable
            key={item.href}
            accessibilityRole="button"
            accessibilityLabel={dot ? `${item.label}, 새 답변 있음` : undefined}
            accessibilityState={{ selected: active }}
            onPress={() => router.navigate(item.href)}
            style={styles.item}
          >
            <View>
              <Icon name={item.icon} size={21} color={color} />
              {dot && <View testID="nav-unread-dot" style={styles.dot} />}
            </View>
            <AppText style={[styles.label, { color }]}>{item.label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: 'row',
    paddingTop: 8,
    paddingHorizontal: 8,
    backgroundColor: 'rgba(255, 254, 252, 0.96)',
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  navNarrow: { paddingHorizontal: 6 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontSize: 11, fontWeight: '700' },
  dot: { position: 'absolute', top: -1, right: -4, width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: '#fffefc', backgroundColor: colors.danger },
});
