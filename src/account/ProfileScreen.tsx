import { router } from 'expo-router';
import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';
import { accountProfile } from '../auth/accountProfile';
import { useAuth } from '../auth/AuthContext';
import { AppText } from '../components/AppText';
import { ChoiceView } from '../components/ChoiceView';
import { FormButton } from '../components/FormControls';
import { cardShadow, colors } from '../theme';

// 로그인한 사용자만 온다(AuthGate). 휴대폰 번호 뒤 4자리는 로그인 비밀번호 역할이라 보여주지 않는다.
export default function ProfileScreen() {
  const { user } = useAuth();
  if (!user) return null;
  const { badge, info } = accountProfile(user);
  // 교사의 '수업' 칸은 수업 수라 여기서는 빼고, 학생은 참여한 수업을 보여 준다.
  const rows = [{ label: '이름', value: user.name }, { label: '계정', value: badge }, ...info.filter((row) => user.role === 'STUDENT' || row.label !== '수업')];
  return (
    <ChoiceView kicker="MY ACCOUNT" title="개인정보" description="내 계정에 저장된 정보예요.">
      <View style={styles.card}>
        {rows.map(({ label, value }, i) => (
          <Fragment key={label}>
            {i > 0 && <View style={styles.divider} />}
            <View style={styles.row}>
              <AppText style={styles.label}>{label}</AppText>
              <AppText style={styles.value}>{value}</AppText>
            </View>
          </Fragment>
        ))}
      </View>
      <FormButton label="돌아가기" variant="ghost" onPress={() => router.replace('/account')} />
    </ChoiceView>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 16,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: '#e9e5de',
    borderRadius: 18,
    backgroundColor: colors.surface,
    boxShadow: cardShadow,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 54 },
  label: { width: 44, color: colors.muted, fontSize: 13 },
  value: { flex: 1, textAlign: 'right', fontSize: 15, fontWeight: '600' },
  divider: { height: 1, backgroundColor: colors.line },
});
