import { useRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { colors } from '../theme';

// grow: 내용이 짧아도 화면 높이만큼 채워 자식이 세로 가운데 정렬할 수 있게 한다.
export function MainScroll({ children, initialY = 0, onScrollY, stickyHeaderIndices, grow = false }: { children: ReactNode; initialY?: number; onScrollY?: (y: number) => void; stickyHeaderIndices?: number[]; grow?: boolean }) {
  const ref = useRef<ScrollView>(null);
  const restored = useRef(false);
  return (
    <ScrollView ref={ref} stickyHeaderIndices={stickyHeaderIndices} onContentSizeChange={() => { if (!restored.current) { ref.current?.scrollTo({ y: initialY, animated: false }); restored.current = true; } }} onScroll={e => onScrollY?.(e.nativeEvent.contentOffset.y)} scrollEventThrottle={16} style={styles.main} contentContainerStyle={[styles.content, grow && styles.grow]} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  main: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 18 },
  grow: { flexGrow: 1 },
});
