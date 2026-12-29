import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Credentials } from '../api/auth';
import { ApiError } from '../api/client';
import { digitsOnly, validateName, validatePhoneLast4, validateSchool } from '../auth/validate';
import { colors, fonts } from '../theme';
import { AppText } from './AppText';
import { FormButton, FormError } from './FormControls';
import { Icon } from './Icon';
import { MainScroll } from './MainScroll';
import { SchoolSearch } from './SchoolSearch';

const success = '#2f9e5b';
const placeholderColor = '#b9b6c4';

// 로그인·가입 화면 공통 틀: 화면 전체를 쓰고, 가운데 제목 하나와 그 아래 내용.
// centered면 제목과 내용을 화면 세로 가운데에 둔다(가입 완료 안내처럼 짧은 화면).
export function AuthView({ title, children, centered = false }: { title?: string; children: ReactNode; centered?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <MainScroll grow={centered}>
      <View style={[authStyles.view, { paddingTop: 24 + insets.top }, centered && authStyles.centered]}>
        {title && (
          <AppText role="heading" style={authStyles.title}>
            {title}
          </AppText>
        )}
        {children}
      </View>
    </MainScroll>
  );
}

type FieldShellProps = { label: string; invalid: boolean; valid: boolean; focused?: boolean; error: string | null; children: ReactNode };

function FieldShell({ label, invalid, valid, focused, error, children }: FieldShellProps) {
  return (
    <View>
      <AppText style={authStyles.label}>{label}</AppText>
      <View style={[authStyles.inputBox, focused && authStyles.inputFocus, invalid && authStyles.inputInvalid]}>
        {children}
        {valid && (
          <AppText aria-hidden style={authStyles.check}>
            ✓
          </AppText>
        )}
      </View>
      {invalid && (
        <AppText role="alert" style={authStyles.errorText}>
          {error}
        </AppText>
      )}
    </View>
  );
}

type FieldProps = Omit<TextInputProps, 'style' | 'onSubmitEditing' | 'onBlur'> & {
  label: string;
  error: string | null;
  touched: boolean;
  showValid: boolean;
  trailing?: ReactNode;
  onBlur: () => void;
  onSubmit: () => void;
};

export function AuthField({ label, error, touched, showValid, trailing, onBlur, onSubmit, ...rest }: FieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <FieldShell label={label} error={error} invalid={touched && !!error} valid={showValid && !error} focused={focused}>
      <TextInput
        autoComplete="off"
        autoCorrect={false}
        placeholderTextColor={placeholderColor}
        {...rest}
        accessibilityLabel={label}
        aria-invalid={(touched && !!error) || undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          onBlur();
        }}
        onSubmitEditing={onSubmit}
        style={authStyles.input}
      />
      {trailing}
    </FieldShell>
  );
}

type Props = {
  submitLabel: string;
  onSubmit: (credentials: Credentials) => Promise<void>;
  linkLabel: string;
  linkHref: Href;
  // 가입 화면처럼 칸마다 올바르게 입력했는지 체크 표시를 보여 준다.
  showValid?: boolean;
};

type Key = 'school' | 'name' | 'pin';

export function CredentialsForm({ submitLabel, onSubmit, linkLabel, linkHref, showValid = false }: Props) {
  const [school, setSchool] = useState('');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [touched, setTouched] = useState<Record<Key, boolean>>({ school: false, name: false, pin: false });
  const [searching, setSearching] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const errors: Record<Key, string | null> = {
    school: validateSchool(school),
    name: validateName(name),
    pin: validatePhoneLast4(pin),
  };
  const complete = !errors.school && !errors.name && !errors.pin;
  const touch = (key: Key) => () => setTouched((t) => ({ ...t, [key]: true }));

  const submit = async () => {
    if (busy.current) return;
    if (!complete) {
      setTouched({ school: true, name: true, pin: true });
      return;
    }
    busy.current = true;
    setPending(true);
    setError('');
    try {
      await onSubmit({ school, name, phoneLast4: pin });
    } catch (e) {
      if (mounted.current) setError(e instanceof ApiError ? e.message : '요청에 실패했어요');
    } finally {
      busy.current = false;
      if (mounted.current) setPending(false);
    }
  };

  if (searching) {
    const close = () => {
      setSearching(false);
      touch('school')();
    };
    return (
      <SchoolSearch
        initial={school}
        onClose={close}
        onPick={(picked) => {
          setSchool(picked);
          close();
        }}
      />
    );
  }

  return (
    <View>
      <View style={authStyles.fields}>
        <FieldShell label="학교" error={errors.school} invalid={touched.school && !!errors.school} valid={showValid && !errors.school}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={school ? `학교: ${school}. 눌러서 바꾸기` : '학교 검색하기'}
            onPress={() => setSearching(true)}
            style={authStyles.schoolButton}
          >
            <AppText numberOfLines={1} style={[authStyles.schoolText, !school && authStyles.placeholder]}>
              {school || '학교를 검색해 주세요'}
            </AppText>
            {!school && <Icon name="search" size={18} color={placeholderColor} />}
          </Pressable>
        </FieldShell>
        <AuthField
          label="이름"
          value={name}
          onChangeText={setName}
          placeholder="예: 홍길동"
          error={errors.name}
          touched={touched.name}
          showValid={showValid}
          onBlur={touch('name')}
          onSubmit={submit}
        />
        <AuthField
          label="휴대폰 번호 뒤 4자리"
          value={pin}
          onChangeText={(value) => setPin(digitsOnly(value))}
          placeholder="예: 1234"
          inputMode="numeric"
          maxLength={4}
          secureTextEntry={!showPin}
          error={errors.pin}
          touched={touched.pin}
          showValid={showValid}
          onBlur={touch('pin')}
          onSubmit={submit}
          trailing={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={showPin ? '번호 숨기기' : '번호 보기'}
              onPress={() => setShowPin(!showPin)}
              hitSlop={8}
              style={authStyles.eye}
            >
              <AppText style={authStyles.eyeText}>{showPin ? '숨기기' : '보기'}</AppText>
            </Pressable>
          }
        />
      </View>
      <FormError message={error} />
      <FormButton label={submitLabel} onPress={submit} disabled={!complete || pending} style={[authStyles.submit, !complete && authStyles.submitOff]} />
      <Pressable accessibilityRole="link" onPress={() => router.replace(linkHref)} style={authStyles.link}>
        <AppText style={authStyles.linkText}>{linkLabel}</AppText>
      </Pressable>
    </View>
  );
}

// 관리자 로그인도 같은 모양을 쓰도록 내보낸다.
export const authStyles = StyleSheet.create({
  view: { paddingHorizontal: 6, paddingBottom: 20 },
  centered: { flex: 1, justifyContent: 'center' },
  title: { marginBottom: 36, textAlign: 'center', fontFamily: fonts.serif, fontSize: 22, fontWeight: '700' },
  fields: { rowGap: 20 },
  label: { marginBottom: 8, marginLeft: 2, fontSize: 13, fontWeight: '700' },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderWidth: 1,
    borderColor: '#f1f0f4',
    borderRadius: 10,
    backgroundColor: '#f1f0f4',
    paddingHorizontal: 14,
    columnGap: 8,
  },
  inputFocus: { borderColor: colors.accent, backgroundColor: '#fff' },
  inputInvalid: { borderColor: colors.danger, backgroundColor: '#fff' },
  input: { flex: 1, minWidth: 0, height: '100%', color: colors.text, fontFamily: fonts.body, fontSize: 14, outlineWidth: 0, outlineStyle: 'solid' },
  schoolButton: { flex: 1, minWidth: 0, height: '100%', flexDirection: 'row', alignItems: 'center', columnGap: 8 },
  schoolText: { flex: 1, color: colors.text, fontSize: 14 },
  placeholder: { color: placeholderColor },
  check: { color: success, fontSize: 15, fontWeight: '700' },
  eye: { paddingVertical: 4 },
  eyeText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  errorText: { marginTop: 6, marginLeft: 2, color: colors.danger, fontSize: 11.5 },
  submit: { marginTop: 32, borderRadius: 10, minHeight: 50 },
  // 다 입력하기 전에는 회색으로 꺼 둔다.
  submitOff: { backgroundColor: '#d9d8de', opacity: 1 },
  link: { alignSelf: 'center', marginTop: 12, paddingVertical: 8, paddingHorizontal: 8 },
  linkText: { color: colors.muted, fontSize: 13, textDecorationLine: 'underline' },
});
