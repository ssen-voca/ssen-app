import { Redirect } from 'expo-router';
import { useAuth } from '../auth/AuthContext';
import { ChoiceView } from '../components/ChoiceView';

export default function AdminScreen() {
  const { status, user } = useAuth();
  if (status === 'loading') return null;
  if (status !== 'authenticated' || user?.role !== 'TEACHER') return <Redirect href="/admin-login" />;
  return <ChoiceView kicker="TEACHER" title="수업 관리자" description="컴퓨터 웹 브라우저에서 열면 표 편집과 앱 미리보기를 함께 사용할 수 있어요." />;
}
