import { Redirect } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { SessionExpiredError } from '../auth/session';
import { AppText } from '../components/AppText';
import { FormButton, FormError } from '../components/FormControls';
import { Icon } from '../components/Icon';
import { MainScroll } from '../components/MainScroll';
import { useToast } from '../components/Toast';
import { cardShadow, colors, fonts } from '../theme';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  CONTENT_MAX,
  CONTENT_MIN,
  listMyInquiries,
  markRead,
  sendInquiry,
  shortDate,
  studentStatusLabel,
  type Inquiry,
  type InquiryCategory,
} from './api';
import { refreshUnread } from './unread';

const errorText = (e: unknown) => (e instanceof ApiError || e instanceof SessionExpiredError ? e.message : '요청에 실패했어요');

// 학생 문의하기: 위에서 새 문의를 쓰고, 아래 "내 문의"에서 답변을 본다.
export default function InquiryScreen() {
  const { status, user } = useAuth();
  const toast = useToast();
  const [category, setCategory] = useState<InquiryCategory | null>(null);
  const [picking, setPicking] = useState(false);
  const [content, setContent] = useState('');
  const [items, setItems] = useState<Inquiry[] | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [listError, setListError] = useState('');
  const [pending, setPending] = useState(false);
  const mounted = useRef(true);
  const student = status === 'authenticated' && user?.role === 'STUDENT';

  useEffect(() => {
    mounted.current = true;
    if (student) {
      listMyInquiries().then(
        (list) => mounted.current && setItems(list),
        (e) => mounted.current && setListError(errorText(e)),
      );
    }
    return () => {
      mounted.current = false;
    };
  }, [student]);

  if (status === 'loading') return null;
  if (!student) return <Redirect href="/account" />;

  const length = content.trim().length;
  const ready = !!category && length >= CONTENT_MIN && length <= CONTENT_MAX;

  const submit = async () => {
    if (!ready || pending || !category) return;
    setPending(true);
    setError('');
    try {
      const sent = await sendInquiry({ category, content: content.trim() });
      if (!mounted.current) return;
      setItems((list) => [sent, ...(list ?? [])]);
      setCategory(null);
      setContent('');
      toast('문의를 보냈어요');
    } catch (e) {
      if (mounted.current) setError(errorText(e));
    } finally {
      if (mounted.current) setPending(false);
    }
  };

  const toggle = (item: Inquiry) => {
    const opening = openId !== item.id;
    setOpenId(opening ? item.id : null);
    if (opening && item.answer && !item.answerRead) {
      setItems((list) => list?.map((i) => (i.id === item.id ? { ...i, answerRead: true } : i)) ?? list);
      // 읽음 처리가 실패해도 화면은 열어 두고, 다음에 다시 점이 보이게 둔다.
      markRead(item.id).then(() => refreshUnread(), () => {});
    }
  };

  return (
    <MainScroll>
      <View style={styles.view}>
        <AppText role="heading" style={styles.title}>
          문의하기
        </AppText>
        <AppText style={styles.intro}>
          앱을 쓰면서 불편한 점이나 바라는 점, 단어 오류를 알려 주세요. 선생님이 확인하고 답변해 드려요.
        </AppText>

        <View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={category ? `문의 유형: ${CATEGORY_LABELS[category]}. 눌러서 바꾸기` : '문의 유형 선택'}
            accessibilityState={{ expanded: picking }}
            onPress={() => setPicking(!picking)}
            style={styles.select}
          >
            <AppText style={[styles.selectText, !category && styles.placeholder]}>
              {category ? CATEGORY_LABELS[category] : '문의 유형을 선택해 주세요.'}
            </AppText>
            <Icon name="chevronDown" size={18} color={colors.muted} />
          </Pressable>
          {picking && (
            <View role="list" style={styles.options}>
              {CATEGORIES.map((value) => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: value === category }}
                  onPress={() => {
                    setCategory(value);
                    setPicking(false);
                  }}
                  style={styles.option}
                >
                  <AppText style={[styles.optionText, value === category && styles.optionOn]}>{CATEGORY_LABELS[value]}</AppText>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        <View style={styles.textBox}>
          <TextInput
            accessibilityLabel="문의 내용"
            multiline
            maxLength={CONTENT_MAX}
            value={content}
            onChangeText={setContent}
            editable={!pending}
            placeholder={`내용을 입력해 주세요. (최소 ${CONTENT_MIN}자, 최대 ${CONTENT_MAX}자)`}
            placeholderTextColor="#b9b6c4"
            style={styles.textInput}
          />
          <AppText style={styles.counter}>
            {content.length}/{CONTENT_MAX}
          </AppText>
        </View>
        <AppText style={styles.note}>• 이름·휴대폰 번호 같은 개인정보는 적지 않도록 주의해 주세요.</AppText>

        <FormError message={error} />
        <FormButton label={pending ? '보내는 중…' : '보내기'} onPress={() => void submit()} disabled={!ready || pending} style={[styles.submit, !ready && styles.submitOff]} />

        <AppText role="heading" style={styles.section}>
          내 문의
        </AppText>
        {listError ? (
          <AppText style={styles.empty}>{listError}</AppText>
        ) : items === null ? (
          <AppText style={styles.empty}>불러오는 중이에요…</AppText>
        ) : items.length === 0 ? (
          <AppText style={styles.empty}>아직 보낸 문의가 없어요.</AppText>
        ) : (
          <View style={styles.list}>
            {items.map((item) => {
              const open = openId === item.id;
              const unread = !!item.answer && !item.answerRead;
              return (
                <View key={item.id} style={styles.item}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${CATEGORY_LABELS[item.category]} 문의, ${studentStatusLabel(item.status)}${unread ? ', 새 답변' : ''}`}
                    accessibilityState={{ expanded: open }}
                    onPress={() => toggle(item)}
                    style={styles.itemHead}
                  >
                    <View style={styles.itemMain}>
                      <AppText style={styles.itemMeta}>
                        {CATEGORY_LABELS[item.category]} · {shortDate(item.createdAt)}
                      </AppText>
                      <AppText numberOfLines={open ? undefined : 1} style={styles.itemContent}>
                        {item.content}
                      </AppText>
                    </View>
                    <View style={[styles.status, item.status === 'ANSWERED' && styles.statusDone]}>
                      <AppText style={[styles.statusText, item.status === 'ANSWERED' && styles.statusTextDone]}>{studentStatusLabel(item.status)}</AppText>
                    </View>
                    {unread && <View testID="unread-dot" style={styles.dot} />}
                  </Pressable>
                  {open && item.answer && (
                    <View style={styles.answer}>
                      <AppText style={styles.answerLabel}>선생님 답변 · {item.answeredAt ? shortDate(item.answeredAt) : ''}</AppText>
                      <AppText style={styles.answerText}>{item.answer}</AppText>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </View>
    </MainScroll>
  );
}

const styles = StyleSheet.create({
  view: { paddingTop: 18, paddingHorizontal: 2, paddingBottom: 28 },
  title: { textAlign: 'center', fontFamily: fonts.serif, fontSize: 22, fontWeight: '700' },
  intro: { marginTop: 18, marginBottom: 22, color: colors.text, fontSize: 14, lineHeight: 22 },
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#dedad3',
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  selectText: { fontSize: 14, fontWeight: '600' },
  placeholder: { color: colors.text },
  options: { marginTop: 6, borderWidth: 1, borderColor: '#dedad3', borderRadius: 10, backgroundColor: colors.surface, overflow: 'hidden' },
  option: { paddingHorizontal: 16, paddingVertical: 13 },
  optionText: { fontSize: 14 },
  optionOn: { color: colors.accent, fontWeight: '700' },
  textBox: { marginTop: 12, borderWidth: 1, borderColor: '#dedad3', borderRadius: 10, backgroundColor: colors.surface, padding: 16, paddingRight: 64 },
  textInput: { minHeight: 150, color: colors.text, fontFamily: fonts.body, fontSize: 14, lineHeight: 21, textAlignVertical: 'top', outlineWidth: 0, outlineStyle: 'solid' },
  counter: { position: 'absolute', top: 16, right: 16, color: colors.muted, fontSize: 12 },
  note: { marginTop: 12, color: '#a3a0b2', fontSize: 12 },
  submit: { marginTop: 22, borderRadius: 10, minHeight: 50 },
  submitOff: { backgroundColor: '#d9d8de', opacity: 1 },
  section: { marginTop: 36, marginBottom: 12, fontSize: 16, fontWeight: '700' },
  empty: { color: colors.muted, fontSize: 13, paddingVertical: 8 },
  list: { borderWidth: 1, borderColor: '#e9e5de', borderRadius: 14, backgroundColor: colors.surface, boxShadow: cardShadow, overflow: 'hidden' },
  item: { borderTopWidth: 1, borderTopColor: colors.line, marginTop: -1 },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14 },
  itemMain: { flex: 1, minWidth: 0, gap: 4 },
  itemMeta: { color: colors.muted, fontSize: 12 },
  itemContent: { fontSize: 14 },
  status: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: '#f1f0f4' },
  statusDone: { backgroundColor: colors.accentSoft },
  statusText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  statusTextDone: { color: colors.accent },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.danger },
  answer: { marginHorizontal: 16, marginBottom: 14, padding: 14, borderRadius: 10, backgroundColor: colors.accentSoft },
  answerLabel: { color: colors.accent, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  answerText: { fontSize: 14, lineHeight: 21 },
});
