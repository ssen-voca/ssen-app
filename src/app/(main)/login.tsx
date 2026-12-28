import { Redirect } from 'expo-router';
import { AuthView, CredentialsForm } from '../../components/CredentialsForm';
import { useAuth } from '../../auth/AuthContext';

export default function LoginScreen() {
  const { status, login } = useAuth();
  if (status === 'authenticated') return <Redirect href="/account" />;
  return (
    <AuthView title="로그인">
      <CredentialsForm submitLabel="로그인" onSubmit={login} linkLabel="회원가입" linkHref="/signup" />
    </AuthView>
  );
}
