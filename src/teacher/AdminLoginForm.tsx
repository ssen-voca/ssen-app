import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { digitsOnly, validateName, validatePhoneLast4 } from '../auth/validate';
import { AppText } from '../components/AppText';
import { AuthField, AuthView, authStyles } from '../components/CredentialsForm';
import { FormButton, FormError } from '../components/FormControls';

type Key = 'name' | 'pin' | 'password';

// 학생 로그인과 같은 모양. 이름·번호는 사람마다, 관리자 비밀번호는 선생님·조교 모두 같은 값이다.
export default function AdminLoginForm() {
  const { status, user, loginTeacher } = useAuth();
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState<Record<Key, boolean>>({ name: false, pin: false, password: false });
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  if (status === 'loading') return null;
  if (status === 'authenticated' && user?.role === 'TEACHER') return <Redirect href="/admin" />;

  const errors: Record<Key, string | null> = {
    name: validateName(name),
    pin: validatePhoneLast4(pin),
    password: password ? null : '관리자 비밀번호를 입력해 주세요',
  };
  const complete = !errors.name && !errors.pin && !errors.password;
  const touch = (key: Key) => () => setTouched((t) => ({ ...t, [key]: true }));

  async function submit() {
    if (busy.current) return;
    if (!complete) { setTouched({ name: true, pin: true, password: true }); return; }
    busy.current = true; setPending(true); setError('');
    try { await loginTeacher({ name: name.trim(), phoneLast4: pin, adminPassword: password }); }
    catch (e) { setError(e instanceof Error ? e.message : '로그인하지 못했어요. 다시 시도해 주세요.'); }
    finally { busy.current = false; setPending(false); }
  }

  return (
    <AuthView title="관리자 로그인">
      <View style={authStyles.fields}>
        <AuthField label="이름" value={name} onChangeText={setName} placeholder="예: 김선생" editable={!pending}
          error={errors.name} touched={touched.name} showValid={false} onBlur={touch('name')} onSubmit={() => void submit()} />
        <AuthField label="휴대폰 번호 뒤 4자리" value={pin} onChangeText={(v) => setPin(digitsOnly(v))} placeholder="예: 1234"
          inputMode="numeric" maxLength={4} secureTextEntry={!showPin} editable={!pending}
          error={errors.pin} touched={touched.pin} showValid={false} onBlur={touch('pin')} onSubmit={() => void submit()}
          trailing={
            <Pressable accessibilityRole="button" accessibilityLabel={showPin ? '번호 숨기기' : '번호 보기'} onPress={() => setShowPin(!showPin)} hitSlop={8} style={authStyles.eye}>
              <AppText style={authStyles.eyeText}>{showPin ? '숨기기' : '보기'}</AppText>
            </Pressable>
          } />
        <AuthField label="관리자 비밀번호" value={password} onChangeText={setPassword} placeholder="공통 관리자 비밀번호" secureTextEntry
          autoCapitalize="none" editable={!pending}
          error={errors.password} touched={touched.password} showValid={false} onBlur={touch('password')} onSubmit={() => void submit()} />
      </View>
      <FormError message={status === 'authenticated' && user?.role !== 'TEACHER' ? '학생 계정으로는 접근할 수 없어요. 선생님·조교 계정으로 로그인해 주세요.' : ''} />
      <FormError message={error} />
      <FormButton label={pending ? '로그인 중…' : '로그인'} onPress={() => void submit()} disabled={!complete || pending}
        style={[authStyles.submit, !complete && authStyles.submitOff]} />
      <Pressable accessibilityRole="link" disabled={pending} onPress={() => router.replace('/login')} style={authStyles.link}>
        <AppText style={authStyles.linkText}>학생 로그인으로 돌아가기</AppText>
      </Pressable>
    </AuthView>
  );
}
