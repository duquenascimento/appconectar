import { Platform, SafeAreaView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAndroidBottomInset } from '../hooks/useAndroidBottomInset';

type PageContainerProps = {
  children: React.ReactNode;
  backgroundColor: 'white' | 'gray';
  // A página tem menu inferior, que passa a reservar sozinho a área do indicador de início no iOS
  // (useBottomMenuInset).
  // eslint-disable-next-line react/require-default-props
  hasBottomMenu?: boolean;
};

const colorMapping = {
  white: '#F9F9F9',
  gray: '#F0F2F6',
};

// children: conteúdo todo da página

export default function PageContainer({
  children,
  backgroundColor,
  hasBottomMenu = false,
}: PageContainerProps) {
  const androidBottomInset = useAndroidBottomInset();
  const insets = useSafeAreaInsets();

  // O SafeAreaView do iOS substitui o padding do estilo pelos recuos do aparelho, nos quatro lados.
  // Aqui reproduzimos o mesmo, menos o de baixo, que fica por conta do menu.
  if (hasBottomMenu && Platform.OS === 'ios') {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colorMapping[backgroundColor],
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        }}
      >
        {children}
      </View>
    );
  }

  return (
    <SafeAreaView
      style={{
        flex: 1,
        backgroundColor: `${colorMapping[backgroundColor]}`,
        paddingTop: 40,
        paddingBottom: 10 + androidBottomInset,
      }}
    >
      {children}
    </SafeAreaView>
  );
}
