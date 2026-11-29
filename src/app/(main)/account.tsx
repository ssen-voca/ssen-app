import { router } from 'expo-router';
import { accountHeading } from '../../auth/accountHeading';
import { useAuth } from '../../auth/AuthContext';
import { ChoiceCard } from '../../components/ChoiceCard';
import { ChoiceView } from '../../components/ChoiceView';
import { useToast } from '../../components/Toast';

// 로그인 전에는 AuthGate가 로그인 화면으로 보내서 여기에는 로그인한 사용자만 온다.
export default function AccountScreen() {
  const { user, logout } = useAuth();
  const toast = useToast();
  if (!user) return null;
  const teacher = user.role === 'TEACHER';
  const { title, description } = accountHeading(user);
  return (
    <ChoiceView kicker="MY ACCOUNT" title={title} description={description}>
      {teacher && <ChoiceCard icon="↑" title="단어 엑셀 올리기" sub="수업에 단어를 한꺼번에 올려요" onPress={() => router.push('/upload')} />}
      {teacher && <ChoiceCard icon="≡" title="올린 단어 관리" sub="올린 단어를 보고 고치거나 지워요" onPress={() => router.push('/manage-words')} />}
      {teacher && <ChoiceCard icon="◎" title="수업 관리" sub="이름·참여·학생을 관리해요" onPress={() => router.push('/manage-classes')} />}
      {user.role === 'STUDENT' && (
        <ChoiceCard
          icon="＋"
          title={user.classroom ? '수업 바꾸기' : '수업 참여하기'}
          sub={user.classroom ? '다른 참여코드로 옮겨요' : '선생님께 받은 참여코드로 들어가요'}
          onPress={() => router.push('/join')}
        />
      )}
      {user.role === 'STUDENT' && user.classroom && (
        <ChoiceCard icon="−" title="수업 나가기" sub="선생님이 올린 단어가 보이지 않게 돼요" onPress={() => router.push('/leave-classroom')} />
      )}
      <ChoiceCard
        icon="↩"
        title="로그아웃"
        sub="이 기기에서 로그아웃"
        onPress={() => {
          void logout();
          toast('로그아웃했어요');
        }}
      />
      {user.role === 'STUDENT' && (
        <ChoiceCard icon="✕" title="회원 탈퇴" sub="계정과 내가 만든 단어를 지워요" onPress={() => router.push('/withdraw')} />
      )}
    </ChoiceView>
  );
}
