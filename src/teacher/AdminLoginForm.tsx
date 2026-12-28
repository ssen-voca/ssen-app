import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { digitsOnly, validateName, validatePhoneLast4, validateSchool } from '../auth/validate';
import { ChoiceView } from '../components/ChoiceView';
import { Field, FormButton, FormError, FormInput } from '../components/FormControls';

export default function AdminLoginForm() {
  const { status, user, loginTeacher } = useAuth();
  const [school, setSchool] = useState('');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  if (status === 'loading') return null;
  if (status === 'authenticated' && user?.role === 'TEACHER') return <Redirect href="/admin" />;
  async function submit() {
    if (busy.current) return;
    const invalid = validateSchool(school) ?? validateName(name) ?? validatePhoneLast4(pin);
    if (invalid) { setError(invalid); return; }
    busy.current = true; setPending(true); setError('');
    try { await loginTeacher({ school: school.trim(), name: name.trim(), phoneLast4: pin }); }
    catch (e) { setError(e instanceof Error ? e.message : '로그인하지 못했어요. 다시 시도해 주세요.'); }
    finally { busy.current = false; setPending(false); }
  }
  return <ChoiceView kicker="SSEN VOCA / TEACHER" title={'수업 관리자\n로그인'} description="선생님·조교 전용 공간이에요. 등록된 학교·이름·휴대폰 번호 뒤 4자리로 로그인해 주세요.">
    <View style={styles.fields}>
      <Field label="학교"><FormInput label="관리자 학교" value={school} onChangeText={setSchool} placeholder="예: 쎈슬기학원" editable={!pending} onSubmit={() => void submit()} /></Field>
      <Field label="이름"><FormInput label="관리자 이름" value={name} onChangeText={setName} placeholder="예: 김선생" autoComplete="name" editable={!pending} onSubmit={() => void submit()} /></Field>
      <Field label="휴대폰 번호 뒤 4자리"><FormInput label="관리자 휴대폰 번호 뒤 4자리" value={pin} onChangeText={value => setPin(digitsOnly(value))} placeholder="1234" inputMode="numeric" maxLength={4} secureTextEntry editable={!pending} onSubmit={() => void submit()} /></Field>
    </View>
    <FormError message={status === 'authenticated' && user?.role !== 'TEACHER' ? '학생 계정으로는 접근할 수 없어요. 선생님·조교 계정으로 로그인해 주세요.' : ''} />
    <FormError message={error} />
    <FormButton label={pending ? '로그인 중…' : '관리자 로그인'} disabled={pending} onPress={() => void submit()} style={styles.submit} />
    <FormButton label="학생 앱으로 돌아가기" variant="ghost" disabled={pending} onPress={() => router.replace('/')} style={styles.back} />
  </ChoiceView>;
}
const styles = StyleSheet.create({ fields: { gap: 16 }, submit: { marginTop: 24 }, back: { marginTop: 12 } });
