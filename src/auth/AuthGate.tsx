import { Redirect, usePathname } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { AppText } from '../components/AppText';
import { AuthView } from '../components/CredentialsForm';
import { FormButton } from '../components/FormControls';
import { colors } from '../theme';
import { useAuth } from './AuthContext';

export const AUTH_PATHS = ['/login', '/signup', '/admin-login', '/admin-signup'];

// 로그인 전에는 학생 로그인·가입과 관리자 로그인·가입 화면만 열린다.
export function AuthGate({ children }: { children: ReactNode }) {
  const { status, retry } = useAuth();
  const path = usePathname();
  if (status === 'loading') return null;
  if (status === 'unreachable') {
    return (
      <AuthView title="서버에 연결할 수 없어요">
        <AppText style={styles.text}>인터넷 연결을 확인하고 다시 시도해 주세요.</AppText>
        <FormButton label="다시 시도" onPress={retry} style={styles.button} />
      </AuthView>
    );
  }
  if (status !== 'authenticated' && !AUTH_PATHS.includes(path)) return <Redirect href={path === '/admin' ? '/admin-login' : '/login'} />;
  return children;
}

const styles = StyleSheet.create({
  text: { marginTop: -20, marginBottom: 32, textAlign: 'center', color: colors.muted, fontSize: 14 },
  button: { borderRadius: 10, minHeight: 50 },
});
