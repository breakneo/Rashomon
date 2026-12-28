declare const __ART_VER__: string;
const ART_VER = typeof __ART_VER__ !== 'undefined' ? __ART_VER__ : 'dev';

export const art = (key: string) => `/art/${key}.jpg?v=${ART_VER}`;
export const artWebp = (key: string) => `/art/${key}.webp?v=${ART_VER}`;
