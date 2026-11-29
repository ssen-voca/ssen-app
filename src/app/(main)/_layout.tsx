import { Slot } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../../auth/AuthContext';
import { BottomNav } from '../../components/BottomNav';
import { TopBar } from '../../components/TopBar';
import { colors } from '../../theme';

export default function MainLayout() {
  // 로그인 전(로그인·가입 화면)에는 상단바·탭 없이 화면 전체를 쓴다.
  const signedIn = useAuth().status === 'authenticated';
  return (
    <View style={styles.shell}>
      {signedIn && <TopBar />}
      <View style={styles.body}>
        <Slot />
      </View>
      {signedIn && <BottomNav />}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1, minHeight: 0 },
});
