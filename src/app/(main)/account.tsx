import { router } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { accountProfile } from '../../auth/accountProfile';
import { useAuth } from '../../auth/AuthContext';
import { AppText } from '../../components/AppText';
import { FormButton } from '../../components/FormControls';
import { Icon, type IconName } from '../../components/Icon';
import { MainScroll } from '../../components/MainScroll';
import { useToast } from '../../components/Toast';
import { refreshUnread, useUnread } from '../../inquiry/unread';
import { listClassrooms } from '../../teacher/api';
import { cardShadow, colors } from '../../theme';

type Item = { icon: IconName; label: string; onPress: () => void; dot?: boolean };

// 로그인 전에는 AuthGate가 로그인 화면으로 보내서 여기에는 로그인한 사용자만 온다.
export default function AccountScreen() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [classroomCount, setClassroomCount] = useState<number | null>(null);
  const teacher = user?.role === 'TEACHER';
  const isStudent = user?.role === 'STUDENT';
  const unread = useUnread();
  // 내 정보에 들어올 때마다 새 답변이 있는지 다시 묻는다.
  useEffect(() => {
    if (isStudent) void refreshUnread();
  }, [isStudent]);
  // 교사 프로필 카드의 '수업' 칸. 못 불러오면 '-'로 둔다.
  useEffect(() => {
    if (!teacher) return;
    let alive = true;
    listClassrooms().then(
      (list) => alive && setClassroomCount(list.length),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [teacher]);
  if (!user) return null;
  const student = user.role === 'STUDENT';
  const { badge, info } = accountProfile(user, classroomCount);
  const go = (path: Parameters<typeof router.push>[0]) => () => router.push(path);

  const menu: Item[] = student
    ? [
        { icon: user.classroom ? 'swap' : 'join', label: user.classroom ? '수업 바꾸기' : '수업 참여하기', onPress: go('/join') },
        ...(user.classroom ? [{ icon: 'exit', label: '수업 나가기', onPress: go('/leave-classroom') } as Item] : []),
        { icon: 'inquiry', label: '문의하기', onPress: go('/inquiry'), dot: unread > 0 },
      ]
    : [
        { icon: 'classes', label: '수업 관리', onPress: go('/manage-classes') },
        { icon: 'upload', label: '단어 올리기', onPress: go('/upload') },
        { icon: 'list', label: '단어 관리', onPress: go('/manage-words') },
        { icon: 'admin', label: '관리자 모드', onPress: go('/admin') },
      ];

  const rows = [
    { label: '개인정보', hint: student ? '이름·학교·수업' : '이름·학교', onPress: go('/profile') },
    {
      label: '로그아웃',
      hint: '이 기기에서',
      onPress: () => setConfirmingLogout(true),
    },
  ];

  return (
    <MainScroll>
      <View style={styles.view}>
        <View style={styles.card}>
          <View style={styles.profile}>
            <View style={styles.avatar}>
              <Icon name="account" size={30} color={colors.accent} />
            </View>
            <View style={styles.who}>
              <AppText role="heading" numberOfLines={1} style={styles.name}>
                {user.name}
              </AppText>
              <View style={styles.badge}>
                <AppText style={styles.badgeText}>{badge}</AppText>
              </View>
            </View>
          </View>
          <View style={styles.info}>
            {info.map(({ label, value }) => (
              <View key={label} style={styles.infoCell}>
                <AppText numberOfLines={1} style={styles.infoValue}>
                  {value}
                </AppText>
                <AppText style={styles.infoLabel}>{label}</AppText>
              </View>
            ))}
          </View>
        </View>

        <View style={[styles.card, styles.grid]}>
          {menu.map(({ icon, label, onPress, dot }) => (
            <Pressable key={label} accessibilityRole="button" accessibilityLabel={dot ? `${label}, 새 답변 있음` : undefined} onPress={onPress} style={styles.gridItem}>
              <View>
                <Icon name={icon} size={26} color={colors.accent} />
                {dot && <View testID="menu-unread-dot" style={styles.dot} />}
              </View>
              <AppText style={styles.gridLabel}>{label}</AppText>
            </Pressable>
          ))}
        </View>

        <View style={[styles.card, styles.list]}>
          {rows.map(({ label, hint, onPress }, i) => (
            <Fragment key={label}>
              {i > 0 && <View style={styles.divider} />}
              <Pressable accessibilityRole="button" onPress={onPress} style={styles.row}>
                <AppText style={styles.rowLabel}>{label}</AppText>
                <AppText style={styles.rowHint}>{hint}</AppText>
                <AppText aria-hidden style={styles.chevron}>
                  ›
                </AppText>
              </Pressable>
            </Fragment>
          ))}
        </View>
      </View>
      <Modal transparent animationType="fade" visible={confirmingLogout} onRequestClose={() => setConfirmingLogout(false)}>
        <View style={styles.backdrop}>
          <View role="alertdialog" aria-label="로그아웃 확인" style={styles.dialog}>
            <AppText style={styles.dialogText}>로그아웃하시겠습니까?</AppText>
            <View style={styles.dialogActions}>
              <FormButton label="취소" variant="ghost" onPress={() => setConfirmingLogout(false)} style={styles.dialogButton} />
              <FormButton
                label="로그아웃"
                onPress={() => {
                  setConfirmingLogout(false);
                  void logout();
                  toast('로그아웃했어요');
                }}
                style={styles.dialogButton}
              />
            </View>
          </View>
        </View>
      </Modal>
    </MainScroll>
  );
}

const styles = StyleSheet.create({
  view: { paddingTop: 14, paddingHorizontal: 2, paddingBottom: 20 },
  card: {
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e9e5de',
    borderRadius: 18,
    backgroundColor: colors.surface,
    boxShadow: cardShadow,
  },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 20, paddingBottom: 18 },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  who: { flex: 1, alignItems: 'flex-start', gap: 8 },
  name: { fontSize: 20, fontWeight: '700' },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.accent },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  info: { flexDirection: 'row', marginHorizontal: 20, paddingVertical: 16, borderTopWidth: 1, borderTopColor: colors.line },
  infoCell: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  infoValue: { fontSize: 15, fontWeight: '700' },
  infoLabel: { marginTop: 4, color: colors.muted, fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 8 },
  gridItem: { width: '25%', alignItems: 'center', gap: 8, paddingVertical: 14 },
  gridLabel: { fontSize: 12, textAlign: 'center' },
  dot: { position: 'absolute', top: -1, right: -3, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger },
  list: { paddingHorizontal: 20 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 58 },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: '600' },
  rowHint: { color: colors.muted, fontSize: 12 },
  chevron: { marginLeft: 8, color: '#a3a0b2', fontSize: 20 },
  divider: { height: 1, backgroundColor: colors.line },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: 'rgba(39, 36, 58, 0.4)' },
  dialog: { width: '100%', maxWidth: 320, padding: 22, borderRadius: 18, backgroundColor: colors.surface, boxShadow: cardShadow },
  dialogText: { marginTop: 6, marginBottom: 22, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  dialogActions: { flexDirection: 'row', gap: 10 },
  dialogButton: { flex: 1 },
});
