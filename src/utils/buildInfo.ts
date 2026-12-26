export const CLARITY_BUILD_SHA: string =
  typeof __CLARITY_BUILD_SHA__ !== 'undefined' && __CLARITY_BUILD_SHA__
    ? __CLARITY_BUILD_SHA__
    : 'dev';
