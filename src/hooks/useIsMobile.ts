import { useEffect, useState } from 'react';

const MOBILE_QUERY = '(max-width: 899px)';
const COARSE_POINTER_QUERY = '(pointer: coarse)';

function readIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(MOBILE_QUERY).matches;
}

function readIsTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(COARSE_POINTER_QUERY).matches || navigator.maxTouchPoints > 0;
}

export function useIsMobile(): { isMobile: boolean; isTouch: boolean } {
  const [state, setState] = useState(() => ({
    isMobile: readIsMobile(),
    isTouch: readIsTouchDevice(),
  }));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mqMobile = window.matchMedia(MOBILE_QUERY);
    const mqCoarse = window.matchMedia(COARSE_POINTER_QUERY);

    const update = (): void => {
      setState({
        isMobile: mqMobile.matches,
        isTouch: mqCoarse.matches || navigator.maxTouchPoints > 0,
      });
    };

    update();
    mqMobile.addEventListener('change', update);
    mqCoarse.addEventListener('change', update);
    window.addEventListener('resize', update);
    return () => {
      mqMobile.removeEventListener('change', update);
      mqCoarse.removeEventListener('change', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return state;
}
