import { useWindowDimensions } from 'react-native';
import { WEB_BREAKPOINTS } from '../constants/webTheme';

export default function useResponsive() {
  const { width, height } = useWindowDimensions();
  const isDesktop = width >= WEB_BREAKPOINTS.desktop;
  const isTablet = width >= WEB_BREAKPOINTS.tablet;
  const isWide = width >= WEB_BREAKPOINTS.wide;

  return {
    width,
    height,
    isDesktop,
    isTablet,
    isWide,
    pageGutter: isWide ? 56 : isDesktop ? 36 : isTablet ? 28 : 18,
    contentMaxWidth: 1240,
  };
}
