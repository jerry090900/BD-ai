import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getRegisteredScreens } from '../navigation/screenRegistry';
import { RootStackParamList } from '../navigation/types';
import { PRO_TOOLS_SCREEN } from './useIsProActive';
import { useGetPro } from './useGetPro';

/** Opens the tools screen when this build has mounted one; otherwise says so in place. */
export function useOpenProTools(): () => void {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const getPro = useGetPro();
  return () => {
    const hasProScreen = getRegisteredScreens().some(s => s.name === PRO_TOOLS_SCREEN);
    if (hasProScreen) {
      navigation.navigate(PRO_TOOLS_SCREEN as never);
    } else {
      getPro('pro-tools');
    }
  };
}
