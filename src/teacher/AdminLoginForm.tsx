import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { adminSignup } from '../api/auth';
import { useAuth } from '../auth/AuthContext';
import { digitsOnly, validateName, validatePhoneLast4 } from '../auth/validate';
import { AppText } from '../components/AppText';
import { AuthField, AuthView, authStyles } from '../components/CredentialsForm';
import { FormButton, FormError } from '../components/FormControls';
import { colors } from '../theme';

type Key = 'name' | 'pin' | 'password';

// 학생 로그인과 같은 모양. 이름·번호는 사람마다, 관리자 비밀번호는 선생님·조교 모두 같은 값이다.
// signup이면 학생 회원가입처럼 이름·번호만 받아 가입하고, 공통 비밀번호는 로그인할 때만 받는다.
export default function AdminLoginForm({ signup = false }: { signup?: boolean }) {
  const { status, user, loginTeacher } = useAuth();
  const [done, setDone] = useState(false);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState<Record<Key, boolean>>({ name: false, pin: false, password: false });
  const [showPin, setShowPin] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  if (status === 'loading') return null;
  if (status === 'authenticated' && user?.role === 'TEACHER') return <Redirect href="/admin" />;

  const errors: Record<Key, string | null> = {
    name: validateName(name),
    pin: validatePhoneLast4(pin),
    password: signup || password ? null : '관리자 비밀번호를 입력해 주세요',
  };
  const complete = !errors.name && !errors.pin && !errors.password;
  const touch = (key: Key) => () => setTouched((t) => ({ ...t, [key]: true }));

  async function submit() {
    if (busy.current) return;
    if (!complete) { setTouched({ name: true, pin: true, password: true }); return; }
    busy.current = true; setPending(true); setError('');
    try {
      if (signup) { await adminSignup({ name: name.trim(), phoneLast4: pin }); setDone(true); }
      else await loginTeacher({ name: name.trim(), phoneLast4: pin, adminPassword: password });
    }
    catch (e) { setError(e instanceof Error ? e.message : signup ? '가입하지 못했어요. 다시 시도해 주세요.' : '로그인하지 못했어요. 다시 시도해 주세요.'); }
    finally { busy.current = false; setPending(false); }
  }

  if (done) {
    return (
      <AuthView title="가입이 완료됐어요" centered>
        <AppText style={styles.done}>공통 관리자 비밀번호로 로그인해 주세요.</AppText>
        <FormButton label="로그인하러 가기" onPress={() => router.replace('/admin-login')} style={styles.button} />
      </AuthView>
    );
  }

  return (
    <AuthView title={signup ? '관리자 회원가입' : '관리자 로그인'}>
      <View style={authStyles.fields}>
        <AuthField label="이름" value={name} onChangeText={setName} placeholder="예: 김선생" editable={!pending}
          error={errors.name} touched={touched.name} showValid={signup} onBlur={touch('name')} onSubmit={() => void submit()} />
        <AuthField label="휴대폰 번호 뒤 4자리" value={pin} onChangeText={(v) => setPin(digitsOnly(v))} placeholder="예: 1234"
          inputMode="numeric" maxLength={4} secureTextEntry={!showPin} editable={!pending}
          error={errors.pin} touched={touched.pin} showValid={signup} onBlur={touch('pin')} onSubmit={() => void submit()}
          trailing={
            <Pressable accessibilityRole="button" accessibilityLabel={showPin ? '번호 숨기기' : '번호 보기'} onPress={() => setShowPin(!showPin)} hitSlop={8} style={authStyles.eye}>
              <AppText style={authStyles.eyeText}>{showPin ? '숨기기' : '보기'}</AppText>
            </Pressable>
          } />
        {!signup && <AuthField label="관리자 비밀번호" value={password} onChangeText={setPassword} placeholder="공통 관리자 비밀번호" secureTextEntry={!showPassword}
          autoCapitalize="none" editable={!pending}
          error={errors.password} touched={touched.password} showValid={false} onBlur={touch('password')} onSubmit={() => void submit()}
          trailing={
            <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'} onPress={() => setShowPassword(!showPassword)} hitSlop={8} style={authStyles.eye}>
              <AppText style={authStyles.eyeText}>{showPassword ? '숨기기' : '보기'}</AppText>
            </Pressable>
          } />}
      </View>
      <FormError message={status === 'authenticated' && user?.role !== 'TEACHER' ? '학생 계정으로는 접근할 수 없어요. 선생님·조교 계정으로 로그인해 주세요.' : ''} />
      <FormError message={error} />
      <FormButton label={signup ? (pending ? '가입 중…' : '가입하기') : pending ? '로그인 중…' : '로그인'} onPress={() => void submit()} disabled={!complete || pending}
        style={[authStyles.submit, !complete && authStyles.submitOff]} />
      {signup ? (
        <Pressable accessibilityRole="link" disabled={pending} onPress={() => router.replace('/admin-login')} style={authStyles.link}>
          <AppText style={authStyles.linkText}>이미 계정이 있으신가요? 로그인</AppText>
        </Pressable>
      ) : (
        <>
          <Pressable accessibilityRole="link" disabled={pending} onPress={() => router.replace('/admin-signup')} style={authStyles.link}>
            <AppText style={authStyles.linkText}>회원가입</AppText>
          </Pressable>
          <Pressable accessibilityRole="link" disabled={pending} onPress={() => router.replace('/login')} style={authStyles.link}>
            <AppText style={authStyles.linkText}>학생 로그인으로 돌아가기</AppText>
          </Pressable>
        </>
      )}
    </AuthView>
  );
}

// 학생 회원가입 완료 화면과 같은 모양.
const styles = StyleSheet.create({
  done: { marginTop: -20, marginBottom: 32, textAlign: 'center', color: colors.muted, fontSize: 14 },
  button: { borderRadius: 10, minHeight: 50 },
});
