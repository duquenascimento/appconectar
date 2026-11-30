import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// No iOS o menu inferior ocupa a área do indicador de início para que o fundo dele chegue até a
// borda da tela; o PageContainer com `hasBottomMenu` deixa de reservar esse espaço. No Android o
// recuo continua no PageContainer (useAndroidBottomInset).
export const useBottomMenuInset = (): number => {
  const { bottom } = useSafeAreaInsets();
  return Platform.OS === 'ios' ? bottom : 0;
};
