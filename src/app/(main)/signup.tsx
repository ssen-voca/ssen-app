import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { signup, type Credentials } from '../../api/auth';
import { AppText } from '../../components/AppText';
import { AuthView, CredentialsForm } from '../../components/CredentialsForm';
import { FormButton } from '../../components/FormControls';
import { colors } from '../../theme';

export default function SignupScreen() {
  const [done, setDone] = useState(false);
  // 가입만 하고 로그인은 하지 않는다. 돌려받은 토큰은 쓰지 않는다.
  const submit = async (credentials: Credentials) => {
    await signup(credentials);
    setDone(true);
  };
  if (done) {
    return (
      <AuthView title="가입이 완료됐어요">
        <AppText style={styles.done}>이제 로그인해 주세요.</AppText>
        <FormButton label="로그인하러 가기" onPress={() => router.replace('/login')} style={styles.button} />
      </AuthView>
    );
  }
  return (
    <AuthView title="회원가입">
      <CredentialsForm submitLabel="가입하기" onSubmit={submit} linkLabel="이미 계정이 있으신가요? 로그인" linkHref="/login" showValid />
    </AuthView>
  );
}

const styles = StyleSheet.create({
  done: { marginTop: -20, marginBottom: 32, textAlign: 'center', color: colors.muted, fontSize: 14 },
  button: { borderRadius: 10, minHeight: 50 },
});
