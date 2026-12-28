import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';

// Responsive sizing lives in public/index.html. Existing headers and navigation
// handle top/bottom insets; this container protects the sides in landscape.
export function PhoneCanvas({ children }: { children: ReactNode }) {
  return (
    <View nativeID="ssen-phone-page" style={styles.page}>
      <SafeAreaView nativeID="ssen-phone-frame" edges={['left', 'right']} style={styles.frame}>
        {children}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  frame: { backgroundColor: colors.bg, overflow: 'hidden', boxSizing: 'border-box' },
});
