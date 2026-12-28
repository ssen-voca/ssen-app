import { Redirect, router } from 'expo-router';
import { FormButton } from '../../components/FormControls';
import { AuthView, CredentialsForm } from '../../components/CredentialsForm';
import { useAuth } from '../../auth/AuthContext';

export default function LoginScreen() {
  const { status, login } = useAuth();
  if (status === 'authenticated') return <Redirect href="/account" />;
  return (
    <AuthView title="로그인">
      <CredentialsForm submitLabel="로그인" onSubmit={login} linkLabel="회원가입" linkHref="/signup" />
      <FormButton label="선생님·조교 관리자 로그인" variant="ghost" onPress={() => router.push('/admin-login')} style={{ marginTop: 16 }} />
    </AuthView>
  );
}
