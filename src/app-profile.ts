export const appLabels = {gestao:'Gestão',zelador:'Zelador',limpeza:'Limpeza',morador:'Morador'};
export type AppProfile = keyof typeof appLabels;

export function appRoot(profile: AppProfile) { return '/app/'+profile; }
const matched = /^\/app\/(gestao|zelador|limpeza|morador)(?:\/|$)/.exec(window.location.pathname);
export const appProfile = matched ? matched[1] as AppProfile : null;
const root = appProfile ? appRoot(appProfile) : '';

export const appUrl = (path: string) => root+path;
export const appLocation = () => (window.location.pathname.slice(root.length)||'/')+window.location.search;
export const apiUrl = (path: string) => '/api'+root+path;
